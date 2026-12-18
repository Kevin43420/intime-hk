/* 趕得切 • Only public scripts are fetched. Pixels live in this job only.
   A WebView which refuses workers can use the same reader on the page. */
(() => {
  'use strict';
  const worker=typeof document==='undefined';
  const base=new URL('.',worker?self.location.href:document.currentScript.src);
  const loaded=new Map();
  function dependency(path){
    if(worker){importScripts(new URL(path,base).href);return}
    if(!loaded.has(path)){
      const promise=new Promise((resolve,reject)=>{
        const s=document.createElement('script');
        s.src=new URL(path,base).href+'?context=page';
        s.onload=()=>{s.remove();resolve()};
        s.onerror=()=>{s.remove();reject(Error('loader'))};
        document.head.append(s);
      });
      loaded.set(path,promise);
      promise.catch(()=>loaded.delete(path));
    }
    return loaded.get(path);
  }
  async function boot(variant){
    if(variant!=='simd-lstm'&&variant!=='lstm')throw Error('variant');
    if(!self.TesseractCore)await dependency('tesseract-core-'+variant+'.js');
    if(!self.TesseractCore)throw Error('loader');
  }
  async function unzip(bytes){
    if(typeof DecompressionStream==='function'){
      try{
        const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      }catch{ /* Some WebViews have an incomplete streams implementation. */ }
    }
    if(!self.Zlib)await dependency('gunzip.min.js');
    return new self.Zlib.Gunzip(bytes).decompress();
  }
  function clean(t){
    return t.replace(/([\u3400-\u9fff])[ \t]+(?=[\u3400-\u9fff])/g,'$1')
      .split(/\r?\n/).map(line=>line.trim()).filter(Boolean).join('\n');
  }
  // Never share a recognizer, its heap or its results between two photos.
  async function read({width,height,gray,code,wasm,data},report,stopped=()=>false){
    let engine,api,ptr;
    let begin=.42,span=.49;
    try{
      const [wasmBinary,model]=await Promise.all([unzip(wasm),unzip(data)]);
      if(stopped())return;
      engine=await self.TesseractCore({wasmBinary,printErr(){},print(){},
        TesseractProgress(p){report(begin+span*Math.max(0,Math.min(1,(p-30)/70)))}
      });
      if(stopped())return;
      report(.38);
      engine.FS.writeFile(code+'.traineddata',model);
      api=new engine.TessBaseAPI();
      if(api.Init(null,code,1)!==0)throw Error('init');
      engine.FS.unlink(code+'.traineddata');
      report(begin);
      ptr=engine._malloc(gray.length);
      if(!ptr)throw Error('memory');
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
      // Retry page segmentation only when there is evidence of fragmented text.
      const fragments=t=>t.split(/\n/).filter(s=>s.trim().length<=4||/(?:[|︱_\-]|(?:^|\D)20\d{3})$/.test(s)).length;
      if(!result.text||result.confidence<32||(result.confidence<90&&fragments(result.text)>=2)){
        begin=.92;span=.06;report(begin);
        if(!worker)await new Promise(r=>setTimeout(r,16));
        if(stopped())return;
        const retry=run(6);
        if(retry.text&&(!result.text||retry.confidence>result.confidence&&(result.confidence<32||
          (retry.text.length>=result.text.length*.65&&fragments(retry.text)<fragments(result.text)))))result=retry;
      }
      return result;
    }finally{
      gray.fill(0);
      try{if(ptr){engine.HEAPU8.fill(0,ptr,ptr+gray.length);engine._free(ptr)}}catch{}
      try{if(api){api.End();engine.destroy?.(api)}}catch{}
    }
  }
  if(!worker){self.InTimeRead={boot,read};return}
  self.onmessage=async({data})=>{
    let stage=data.kind==='boot'?'loader':'init';
    try{
      if(stage==='loader'){
        await boot(data.variant);self.postMessage({kind:'ready'});return;
      }
      const result=await read(data,n=>{
        if(n>=.42)stage='ocr';
        self.postMessage({kind:'progress',n});
      });
      self.postMessage({kind:'ok',...result});
    }catch{self.postMessage({kind:'failure',stage})}
  };
})();
