/* 趕得切 • Network requests are exclusively for published, same-origin OCR tools.
   The binary cache below has no API for persisting pictures or recognized text. */
(() => {
  'use strict';
  const base=new URL('.',document.currentScript?.src||new URL('./lens/',document.baseURI));
  const script=new URL('read.js?v=scan2',base).href;
  const version='intime-hk-ocr-v1';
  const files={
    'simd-lstm':[1066823,'2393b30a00c64951c544791d9d9a90d830479d578f891614109f4e0f6839b33d'],
    lstm:[1066700,'dede3a993505e034e65b308ceca91a18d9a0e95bb2aa08580660768d3214180b'],
    chi_tra:[1656239,'11fe2610dab05d8a880d02f193ce70203f4c4bbe061b987d5529a2c038a22743'],
    chi_sim:[1718768,'b8a23f10c7de500891eb458a8adc9cc58ab7f242f08b7d149f5e9aea4ad5db7c'],
    eng:[2952873,'45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91']
  };
  const memory=new Map();
  const fail=code=>Object.assign(new Error(code),{reason:code});
  const aborted=()=>new DOMException('已取消辨識。','AbortError');
  const delay=n=>new Promise(r=>setTimeout(r,n));
  const sameOrigin=/^https?:$/.test(base.protocol)&&location.origin===base.origin;
  const codes={tra:'chi_tra',sim:'chi_sim',eng:'eng'};
  function variant(){
    // v128 probe adapted from wasm-feature-detect (Apache-2.0).
    try{
      if(WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11])))return 'simd-lstm';
    }catch{}
    return 'lstm';
  }
  const build=variant();
  function file(name){
    if(!memory.has(name)){
      const [size,hash]=files[name],url=new URL(name+'.bin',base).href;
      memory.set(name,{url,size,hash,key:url+'?sha256='+hash,n:0,valid:false,bytes:new Uint8Array(size)});
    }
    return memory.get(name);
  }
  async function valid(f,bytes){
    if(bytes.length!==f.size||bytes[0]!==31||bytes[1]!==139)return false;
    if(!self.crypto?.subtle)return true;
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===f.hash;
  }
  // Storage may be absent, denied, full or stuck inside a private WebView.
  async function cached(f){
    try{
      if(!self.crypto?.subtle||!self.caches)return;
      const c=await caches.open(version),r=await c.match(f.key);
      if(!r)return;
      const bytes=new Uint8Array(await r.arrayBuffer());
      if(await valid(f,bytes))return bytes;
      await c.delete(f.key);
    }catch{}
  }
  async function save(f){
    try{
      if(self.crypto?.subtle&&self.caches)await (await caches.open(version)).put(f.key,new Response(f.bytes));
    }catch{}
  }
  // Enforce an idle timeout even in older WebKit builds without AbortController.
  function transfer(f,job,notify,retry,chunked){
    return new Promise((resolve,reject)=>{
      let reader,timer,done=false;
      const controller=self.AbortController?new AbortController():null;
      function finish(error){
        if(done)return;
        done=true;clearTimeout(timer);job.stops.delete(stop);
        if(error){
          controller?.abort();
          try{reader?.cancel().catch(()=>{})}catch{}
          reject(error);
        }else resolve();
      }
      const stop=()=>finish(aborted());
      const beat=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(fail('stall')),5500)};
      const invalid=()=>{f.n=0;throw fail('invalid')};
      job.stops.add(stop);
      async function run(){
        beat();
        const offset=f.n;
        // When a proxy buffers large files, switch to short, verifiable ranges.
        let until=chunked?Math.min(offset+393216,f.size):f.size;
        const headers=offset||chunked?{Range:'bytes='+offset+'-'+(until<f.size?until-1:'')}:{};
        const response=await fetch(f.url,{mode:'same-origin',credentials:'omit',headers,redirect:'error',
          cache:offset||retry?'no-store':'default',signal:controller?.signal});
        if(done)return;
        if(response.status===416)invalid();
        if(response.status!==200&&response.status!==206)throw fail('network');
        if(/text\/html|application\/json/i.test(response.headers.get('Content-Type')||''))invalid();
        if(response.status===206){
          const range=(response.headers.get('Content-Range')||'').match(/^bytes (\d+)-(\d+)\/(\d+)$/i);
          if(!range||+range[1]!==offset||+range[2]!==until-1||+range[3]!==f.size)invalid();
        }else{f.n=0;until=f.size} // The server may send the full file instead.
        function add(part){
          if(done||!part?.length)return;
          if(f.n+part.length>until)invalid();
          f.bytes.set(part,f.n);f.n+=part.length;
          if(f.n>=2&&(f.bytes[0]!==31||f.bytes[1]!==139))invalid();
          beat();notify();
        }
        if(response.body?.getReader){
          reader=response.body.getReader();
          while(!done){
            const {value,done:end}=await reader.read();
            if(end)break;
            add(value);
          }
        }else add(new Uint8Array(await response.arrayBuffer()));
        if(done)return;
        if(f.n!==until)throw fail('network');
        if(f.n<f.size)return;
        const ok=await valid(f,f.bytes);
        if(done)return;
        if(!ok)invalid();
        f.valid=true;save(f);
      }
      run().then(()=>finish(),e=>finish(e.reason?e:fail('network')));
    });
  }
  async function acquire(f,job,notify){
    if(f.valid)return f.bytes;
    if(f.n===0){
      const bytes=await Promise.race([cached(f),delay(220)]);
      if(job.dead)throw aborted();
      if(bytes){f.bytes=bytes;f.n=f.size;f.valid=true;notify();return bytes}
    }
    let chunked=false;
    for(let attempt=0;attempt<2;attempt++){
      if(job.dead)throw aborted();
      if(f.n>=f.size)f.n=0;
      try{
        do{
          if(job.dead)throw aborted();
          await transfer(f,job,notify,attempt,chunked);
        }while(!f.valid);
        return f.bytes;
      }
      catch(e){
        if(job.dead)throw aborted();
        if(attempt===1||navigator.onLine===false)throw e;
        chunked=e.reason==='stall'&&f.n===0;
        job.retries++;notify();await delay(280);job.retries--;
      }
    }
  }

  // Start the small JS loader in parallel with the system photo picker.
  // Workers get a new WASM instance per job, then idle briefly for a second scan.
  let engineReady,mainScript,idle,running,warming;
  function workerReader(){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(script);
      const end=()=>{
        clearTimeout(timer);worker.terminate();reject(fail('loader'));
      };
      const timer=setTimeout(end,6300);
      worker.onmessage=({data})=>{
        if(data.kind!=='ready')return end();
        clearTimeout(timer);worker.onmessage=null;
        worker.onerror=()=>discard();
        resolve(worker);
      };
      worker.onerror=e=>{e.preventDefault();end()};
      worker.onmessageerror=end;
      try{worker.postMessage({kind:'boot',variant:build})}catch{end()}
    });
  }
  function discard(){
    clearTimeout(idle);
    if(engineReady)engineReady.then(w=>w?.terminate(),()=>{});
    engineReady=null;
  }
  function rest(){
    clearTimeout(idle);
    idle=setTimeout(()=>{if(!running)discard()},75000);
  }
  function pageReader(){
    if(!mainScript){
      mainScript=new Promise((resolve,reject)=>{
        if(self.InTimeRead)return resolve();
        const s=document.createElement('script');
        s.onload=()=>{s.remove();resolve()};
        s.onerror=()=>{s.remove();reject(fail('loader'))};
        s.src=script;document.head.append(s);
      });
      mainScript.catch(()=>mainScript=null);
    }
    return mainScript.then(()=>self.InTimeRead.boot(build)).then(()=>null);
  }
  function prime(){
    if(!sameOrigin||!self.WebAssembly||!self.fetch)return;
    if(!engineReady){
      const p=workerReader().catch(()=>pageReader());
      engineReady=p;
      p.then(rest,()=>{if(engineReady===p)engineReady=null});
    }
    return engineReady;
  }
  // A phone photo can be many megapixels. Resize before reading pixels and
  // transfer one byte per pixel, not a full RGBA image, to the recognizer.
  function pixels(canvas,small){
    const w=canvas.width,h=canvas.height;
    const scale=Math.min((small?1750:2750)/Math.max(w,h),Math.sqrt((small?1250000:2440000)/(w*h)),Math.max(1,920/Math.min(w,h)));
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    let view=canvas;
    try{
      if(width!==w||height!==h){
        view=document.createElement('canvas');view.width=width;view.height=height;
        const ctx=view.getContext('2d');
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(canvas,0,0,width,height);
      }
      const rgba=view.getContext('2d').getImageData(0,0,width,height).data,gray=new Uint8Array(width*height);
      let dark=0;
      for(let i=0,j=0;i<gray.length;i++,j+=4){
        const y=(rgba[j]+2*rgba[j+1]+rgba[j+2]+2)>>2;
        gray[i]=rgba[j+3]===255?y:255-Math.round((255-y)*rgba[j+3]/255);
        if(gray[i]<108)dark++;
      }
      if(dark>gray.length*.61)for(let i=0;i<gray.length;i++)gray[i]=255-gray[i];
      return {width,height,gray};
    }catch{throw fail('image')}
    finally{if(view!==canvas)view.width=view.height=1}
  }
  function cancel(keepWarm=false){
    if(running)running.end(aborted());
    if(!keepWarm&&warming)warming.close();
  }
  // A Wi-Fi picker can spend several seconds open. Use that time only for
  // public, immutable assets. Never wait on preloading to open the picker.
  function warm(lang){
    if(running||!Object.prototype.hasOwnProperty.call(codes,lang)||!prime())return;
    if(warming?.lang===lang)return;
    if(warming)warming.close();
    const job={lang,dead:false,retries:0,stops:new Set(),notify:()=>{},close};
    warming=job;
    function close(){
      if(job.dead)return;
      job.dead=true;
      clearTimeout(expire);
      if(warming===job)warming=null;
      for(const stop of job.stops)stop();
    }
    const expire=setTimeout(close,32000);
    job.take=notify=>{clearTimeout(expire);job.notify=notify;warming=null;return job.promise};
    job.promise=Promise.all([file(build),file(codes[lang])].map(f=>acquire(f,job,()=>job.notify())));
    job.promise.then(close,close);
  }
  function recognize(canvas,{lang='tra',onProgress=()=>{},light=false}={}){
    cancel(warming?.lang===lang);
    return new Promise((resolve,reject)=>{
      if(!sameOrigin||!self.WebAssembly||!self.fetch||!Object.prototype.hasOwnProperty.call(codes,lang))return reject(fail('unsupported'));
      if(!canvas?.width||!canvas.height)return reject(fail('image'));
      const job={dead:false,retries:0,stops:new Set(),end};
      running=job;
      let phase='assets',timer,limit,worker,last=-1,sent=false;
      const pair=[file(build),file(codes[lang])],total=pair[0].size+pair[1].size;
      function emit(n,extra={}){
        if(job.dead)return;
        try{onProgress(n,{phase,...extra})}catch{}
      }
      function download(){
        const bytes=pair[0].n+pair[1].n;
        const meter=Math.floor(bytes*100/total)+':'+job.retries;
        if(last===meter)return;
        last=meter;emit(.04+.28*bytes/total,{bytes,total,retry:job.retries>0});
      }
      function end(err,result){
        if(job.dead)return;
        job.dead=true;running=null;clearTimeout(timer);clearTimeout(limit);
        for(const stop of job.stops)stop();
        if(worker){worker.onmessage=null;worker.onmessageerror=null;worker.onerror=()=>discard()}
        if(err&&(sent||err.reason==='loader'))discard();else rest();
        if(err)reject(err);else resolve(result);
      }
      function watch(ms,code){
        clearTimeout(timer);timer=setTimeout(()=>end(fail(code)),ms);
      }
      function progress(n){
        if(job.dead||n<=last)return;
        last=n;
        if(n>=.42){phase=n>=.92?'refine':'reading';watch(13500,'timeout')}
        emit(n,{compact:!worker||light});
      }
      function finish(result){
        if(job.dead)return;
        phase='plan';emit(1);end(null,{text:result.text,confidence:result.confidence});
      }
      async function perform(){
        download();
        watch(11500,'loader');
        const ready=prime().then(w=>{if(!job.dead)clearTimeout(timer);return w},()=>{throw fail('loader')});
        // Allow slow but active transfers; a tap resumes from retained offsets.
        limit=setTimeout(()=>end(fail('slow')),32000);
        let pairReady;
        if(warming?.lang===lang){
          const started=warming;
          job.stops.add(started.close);
          pairReady=started.take(()=>{job.retries=started.retries;download()});
        }else pairReady=Promise.all(pair.map(f=>acquire(f,job,download)));
        const [w,[wasm,data]]=await Promise.all([ready,pairReady]);
        if(job.dead)return;
        worker=w;clearTimeout(limit);clearTimeout(idle);
        limit=setTimeout(()=>end(fail('timeout')),32000);
        phase='start';last=0;emit(.34,{compact:!worker||light});watch(7800,'init');
        // Give WebKit a paint before potentially expensive canvas work.
        await delay(20);
        if(job.dead)return;
        const packet={...pixels(canvas,!worker||light),code:codes[lang],wasm,data};
        sent=true;
        if(worker){
          worker.onerror=e=>{e.preventDefault();end(fail('init'))};
          worker.onmessageerror=()=>end(fail('init'));
          worker.onmessage=({data:m})=>{
            if(m.kind==='progress')progress(m.n);
            if(m.kind==='failure')end(fail(m.stage));
            if(m.kind==='ok')finish(m);
          };
          worker.postMessage(packet,[packet.gray.buffer]);
        }else{
          const result=await self.InTimeRead.read(packet,progress,()=>job.dead);
          finish(result);
        }
      }
      perform().catch(e=>end(e.reason?e:fail(phase==='assets'?'network':phase==='start'?'init':'ocr')));
    });
  }
  self.Lens=Object.freeze({recognize,cancel,prime,warm});
})();
