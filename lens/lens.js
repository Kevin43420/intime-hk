/* 趕得切 • Network requests are exclusively for published, same-origin OCR tools.
   The binary cache below has no API for persisting pictures or recognized text. */
(() => {
  'use strict';
  const base=new URL('.',document.currentScript?.src||new URL('./lens/',document.baseURI));
  const script=new URL('read.js?v=scan7',base).href;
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
  // A WebKit connection can queue one file behind another. Count the whole
  // transfer as active whenever either file progresses. If the first request
  // has produced no bytes, try a small range without killing the original.
  function transfer(f,job,notify,retry,chunked){
    return new Promise((resolve,reject)=>{
      const offset=f.n,open=new Set();
      const probe=!offset&&!chunked&&!retry&&self.AbortController&&!navigator.connection?.saveData;
      let timer,backup,won,done=false,raced=false,waiting=false;
      function drop(request){
        open.delete(request);
        try{request.control?.abort();request.reader?.cancel().catch(()=>{})}catch{}
      }
      function finish(error){
        if(done)return;
        done=true;timer?.();backup?.();job.stops.delete(stop);
        if(waiting)job.retries--;
        if(error){
          for(const req of open)drop(req);
          if(raced)error.retried=true;
          reject(error);
        }else resolve();
      }
      const stop=()=>finish(aborted());
      job.stops.add(stop);
      function watch(interval,callback){
        const started=performance.now();
        let id=setTimeout(check,interval);
        function check(){
          if(done)return;
          const left=interval-(performance.now()-Math.max(started,job.traffic||0));
          if(left<=1)callback();else id=setTimeout(check,left);
        }
        return ()=>clearTimeout(id);
      }
      const timeout=()=>finish(fail('stall'));
      function beat(){
        job.traffic=performance.now();
        timer?.();timer=watch(5700,timeout);
      }
      function launch(partial){
        const req={control:self.AbortController?new AbortController():null};
        open.add(req);
        read(req,partial).catch(e=>{
          if(done||won&&won!==req)return;
          drop(req);
          if(!open.size){
            if(e.reason==='invalid')f.n=0;
            finish(e.reason?e:fail('network'));
          }
        });
      }
      async function read(req,partial){
        let until=partial?Math.min(offset+393216,f.size):f.size;
        const headers=offset||partial?{Range:'bytes='+offset+'-'+(until<f.size?until-1:'')}:{};
        const response=await fetch(f.url,{mode:'same-origin',credentials:'omit',headers,redirect:'error',
          cache:offset||partial||retry?'no-store':'default',signal:req.control?.signal});
        if(done||won)return;
        if(response.status===416)throw fail('invalid');
        if(response.status!==200&&response.status!==206)throw fail('network');
        if(/text\/html|application\/json/i.test(response.headers.get('Content-Type')||''))throw fail('invalid');
        if(response.status===206){
          const range=(response.headers.get('Content-Range')||'').match(/^bytes (\d+)-(\d+)\/(\d+)$/i);
          if(!range||+range[1]!==offset||+range[2]!==until-1||+range[3]!==f.size)throw fail('invalid');
        }else until=f.size;
        function add(part){
          if(done||won&&won!==req||!part?.length)return;
          if(!won){
            won=req;backup?.();
            for(const other of open)if(other!==req)drop(other);
            if(response.status===200)f.n=0;
            if(waiting){waiting=false;job.retries--}
          }
          if(f.n+part.length>until)throw fail('invalid');
          f.bytes.set(part,f.n);f.n+=part.length;
          if(f.n>=2&&(f.bytes[0]!==31||f.bytes[1]!==139))throw fail('invalid');
          beat();notify();
        }
        if(response.body?.getReader){
          req.reader=response.body.getReader();
          while(!done&&(!won||won===req)){
            const {value,done:end}=await req.reader.read();
            if(end)break;
            add(value);
          }
        }else add(new Uint8Array(await response.arrayBuffer()));
        if(done||won&&won!==req)return;
        if(!won||f.n!==until)throw fail('network');
        if(f.n===f.size){
          const ok=await valid(f,f.bytes);
          if(done)return;
          if(!ok)throw fail('invalid');
          f.valid=true;save(f);
        }
        finish();
      }
      timer=watch(probe?11200:5700,timeout);
      if(probe)backup=watch(3800,()=>{
        if(won||done)return;
        raced=waiting=true;
        job.retries++;notify();launch(true);
      });
      launch(chunked);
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
          if(!f.valid)chunked=true;
        }while(!f.valid);
        return f.bytes;
      }
      catch(e){
        if(job.dead)throw aborted();
        if(attempt===1||e.retried||navigator.onLine===false)throw e;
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
      const timer=setTimeout(end,26000);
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
        // Do not let a WebView coalesce this with a stalled worker request.
        s.src=script+'&context=page';document.head.append(s);
      });
      mainScript.catch(()=>mainScript=null);
    }
    return mainScript.then(()=>self.InTimeRead.boot(build)).then(()=>null);
  }
  function loadReader(){
    return new Promise((resolve,reject)=>{
      let settled=false,secondary=false,errors=0;
      const deferred=setTimeout(fallback,4200);
      function ready(w){
        if(settled){w?.terminate();return}
        settled=true;clearTimeout(deferred);resolve(w);
      }
      function unavailable(){
        if(++errors===2)reject(fail('loader'));
      }
      function fallback(){
        if(settled||secondary)return;
        secondary=true;
        pageReader().then(ready,unavailable);
      }
      workerReader().then(ready,()=>{unavailable();fallback()});
    });
  }
  function prime(){
    if(!sameOrigin||!self.WebAssembly||!self.fetch)return;
    if(!engineReady){
      const p=loadReader();
      engineReady=p;
      p.then(rest,()=>{if(engineReady===p)engineReady=null});
    }
    return engineReady;
  }
  // A phone photo can be many megapixels. Resize before reading pixels and
  // transfer one byte per pixel, not a full RGBA image, to the recognizer.
  function pixels(canvas,small,shortEdge=920){
    const w=canvas.width,h=canvas.height;
    const scale=Math.min((small?1750:2750)/Math.max(w,h),Math.sqrt((small?1250000:2440000)/(w*h)),Math.max(1,shortEdge/Math.min(w,h)));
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
      let dark=0,chromatic=0;
      for(let i=0,j=0;i<gray.length;i++,j+=4){
        const y=(rgba[j]+2*rgba[j+1]+rgba[j+2]+2)>>2;
        gray[i]=rgba[j+3]===255?y:255-Math.round((255-y)*rgba[j+3]/255);
        if(gray[i]<108)dark++;
        if(!(i&7)&&Math.max(rgba[j],rgba[j+1],rgba[j+2])-Math.min(rgba[j],rgba[j+1],rgba[j+2])>65)chromatic++;
      }
      if(dark>gray.length*.61)for(let i=0;i<gray.length;i++)gray[i]=255-gray[i];
      return {width,height,gray,colourful:chromatic*8>gray.length*.18};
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
      if(warming===job)warming=null;
      for(const stop of job.stops)stop();
    }
    // The picker may stay open for a while. A live transfer is governed by
    // its inactivity timer; closing the picker explicitly still cancels it.
    job.take=notify=>{job.notify=notify;warming=null;return job.promise};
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
      let phase='assets',timer,ocrLimit,worker,last=-1,sent=false,loaderPending=true,received=0;
      const pair=[file(build),file(codes[lang])],total=pair[0].size+pair[1].size;
      function emit(n,extra={}){
        if(job.dead)return;
        try{onProgress(n,{phase,...extra})}catch{}
      }
      function download(){
        const bytes=pair[0].n+pair[1].n;
        // WebKit may queue importScripts behind the larger files. Keep a
        // loader deadline, renewed while this scan still receives data.
        if(loaderPending&&bytes>received)watch(12000,'loader');
        received=bytes;
        // Show byte movement even on links slower than one percent per second.
        const meter=Math.floor(bytes/5000)+':'+job.retries+':'+(bytes===total);
        if(last===meter)return;
        last=meter;emit(.04+.28*bytes/total,{bytes,total,retry:job.retries>0});
      }
      function end(err,result){
        if(job.dead)return;
        job.dead=true;running=null;clearTimeout(timer);clearTimeout(ocrLimit);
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
        phase='plan';emit(1);end(null,{text:result.text,confidence:result.confidence,columns:job.columns});
      }
      async function perform(){
        download();
        watch(12000,'loader');
        const ready=prime().then(w=>{loaderPending=false;if(!job.dead)clearTimeout(timer);return w},()=>{throw fail('loader')});
        // A download may take minutes on a weak link. No wall-clock cap:
        // transfer() already checks inactivity and retries interrupted loads.
        let pairReady;
        if(warming?.lang===lang){
          const started=warming;
          job.stops.add(started.close);
          pairReady=started.take(()=>{job.retries=started.retries;download()});
        }else pairReady=Promise.all(pair.map(f=>acquire(f,job,download)));
        const [w,[wasm,data]]=await Promise.all([ready,pairReady.then(data=>{
          if(!job.dead&&loaderPending){phase='loader';emit(.33)}
          return data;
        })]);
        if(job.dead)return;
        worker=w;clearTimeout(idle);
        // Protect only the CPU-bound OCR job, once the downloads are over.
        ocrLimit=setTimeout(()=>end(fail('timeout')),32000);
        phase='start';last=0;emit(.34,{compact:!worker||light});watch(7800,'init');
        // Give WebKit a paint before potentially expensive canvas work.
        await delay(20);
        if(job.dead)return;
        const packet={...pixels(canvas,!worker||light),code:codes[lang],wasm,data};
        try { self.QuickReader?.repack?.(packet) } catch { /* keep original page layout */ }
        job.columns=!!packet.columns;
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
  // Quick recognition requires no network, model binary or WebAssembly.
  function first(canvas,lang,parser){
    if(!self.QuickReader)return;
    let packet;
    try{
      packet=pixels(canvas,false);
      const first=QuickReader.recognize(packet,lang,parser);
      // Small, recompressed posters may lose a column of tiny captions.
      // Re-read them at a different scale. Do not change the primary date,
      // location or title, or combine disagreeing readings.
      if(first?.poster&&Math.min(canvas.width,canvas.height)<920){
        const lines=first.text.split('\n');
        const extras=rows=>rows.filter(s=>/^\d{1,2}\.\d{1,2} /.test(s));
        const current=extras(lines);
        if(current.length<2){
          let more;
          try{
            more=pixels(canvas,false,1200);
            const alt=QuickReader.recognize(more,lang,parser,true);
            const rows=alt?.poster?alt.text.split('\n'):[];
            if(rows[0]===lines[0]&&rows[1]===lines[1]&&current.every(x=>rows.includes(x))){
              const extra=extras(rows).filter(x=>!lines.includes(x));
              const text=lines.concat(extra).join('\n');
              if(extra.length&&parser.build(text).key==='poster')return {...first,text};
            }
          }catch{ /* The lower-resolution reading remains available. */ }
          finally{more?.gray.fill(0)}
        }
      }
      return first;
    }catch{
      // Fonts, text decoders and canvas support vary across WebViews.
      // An unavailable fast path is handled by the full reader.
    }finally{packet?.gray.fill(0)}
  }
  self.Lens=Object.freeze({recognize,cancel,prime,warm,first});
})();
