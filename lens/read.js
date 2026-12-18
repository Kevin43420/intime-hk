/* A separate, disposable worker per photo. No photo or text is sent over HTTP. */
'use strict';
const report=n=>postMessage({kind:'progress',n});
async function binary(name,progress){
  const response=await fetch('./'+name+'.bin',{mode:'same-origin',credentials:'same-origin'});
  if(!response.ok)throw Error('asset');
  let bytes;
  const size=Number(response.headers.get('Content-Length'));
  if(size>0 && size<8000000 && response.body?.getReader){
    const reader=response.body.getReader(),parts=[];
    let length=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      length+=value.length;
      parts.push(value);
      progress(Math.min(.99,length/size));
    }
    bytes=new Uint8Array(length);
    let offset=0;
    for(const part of parts){bytes.set(part,offset);offset+=part.length}
  }else bytes=new Uint8Array(await response.arrayBuffer());
  progress(1);
  if(bytes[0]!==31||bytes[1]!==139)return bytes;
  if(typeof DecompressionStream==='function'){
    try {
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }catch{ /* Use bundled fallback on older WebKit. */ }
  }
  if(!self.Zlib) importScripts('./gunzip.min.js');
  return new self.Zlib.Gunzip(bytes).decompress();
}
function prepare(pixels,w,h){
  const rgba=new Uint8Array(pixels), gray=new Uint8Array(w*h);
  let dark=0;
  for(let i=0,j=0;i<gray.length;i++,j+=4){
    const y=Math.round((rgba[j]+2*rgba[j+1]+rgba[j+2])/4);
    gray[i]=255-Math.round((255-y)*rgba[j+3]/255);
    if(gray[i]<108)dark++;
  }
  if(dark>gray.length*.61)for(let i=0;i<gray.length;i++)gray[i]=255-gray[i];
  return gray;
}
function clean(t){
  return t.replace(/([\u3400-\u9fff])[ \t]+(?=[\u3400-\u9fff])/g,'$1')
          .split(/\r?\n/).map(line=>line.trim()).filter(Boolean).join('\n');
}
self.onmessage=async ({data:{width,height,pixels,lang}})=>{
  let message='未能載入辨識字庫。請確認網絡連線後再試，或直接貼上文字。';
  try {
    const code=lang==='eng'?'eng':lang==='sim'?'chi_sim':'chi_tra';
    // wasm-feature-detect (Apache-2.0). Tiny v128 module, never executed.
    const simd=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
    const variant=simd?'simd-lstm':'lstm';
    const loaded=[0,0];
    let last=0;
    const got=i=>value=>{
      loaded[i]=value;
      const percent=Math.floor(5+11*(loaded[0]+loaded[1]));
      if(percent>last){last=percent;report(percent/100)}
    };
    // Start all same-origin requests together. No image data is part of a request.
    const assets=Promise.all([binary(variant,got(0)),binary(code,got(1)),
      Promise.resolve().then(()=>importScripts('./tesseract-core-'+variant+'.js'))]);
    report(.05);
    const gray=prepare(pixels,width,height);
    const [wasmBinary,model]=await assets;
    let begin=.37,span=.57;
    const engine=await TesseractCore({wasmBinary,printErr(){},print(){},
      TesseractProgress(p){report(begin+span*Math.max(0,Math.min(1,(p-30)/70)))}
    });
    report(.31);
    engine.FS.writeFile(code+'.traineddata',model);
    const api=new engine.TessBaseAPI();
    if(api.Init(null,code,1)!==0)throw Error('init');
    engine.FS.unlink(code+'.traineddata');
    message='未能辨識這張圖片。請放大、裁剪通知，或改用文字。';
    report(begin);
    const ptr=engine._malloc(gray.length);
    engine.HEAPU8.set(gray,ptr);
    function run(psm){
      api.SetPageSegMode(psm);
      api.SetImage(ptr,width,height,1,width);api.SetSourceResolution(240);
      if(api.Recognize(null)!==0)throw Error('ocr');
      const text=clean(api.GetUTF8Text()),confidence=api.MeanTextConf();
      api.Clear();
      return {text,confidence};
    }
    let result=run(3);
    // A block split into columns can leave dangling separators and very short rows.
    const fragments=t=>t.split(/\n/).filter(line=>line.trim().length<=4||/(?:[|︱_\-]|(?:^|\D)20\d{3})$/.test(line)).length;
    if(!result.text || result.confidence<32 || (result.confidence<90&&fragments(result.text)>=2)){
      begin=.95;span=.04;report(begin);
      const retry=run(6);
      if(retry.text&&(!result.text||retry.confidence>result.confidence && (result.confidence<32 || (retry.text.length>=result.text.length*.65 && fragments(retry.text)<fragments(result.text)))))result=retry;
    }
    engine._free(ptr);api.End();
    postMessage({kind:'ok',...result});
  }catch{postMessage({kind:'failure',message})}
};
