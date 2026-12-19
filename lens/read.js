/* 趕得切 • Only public scripts are fetched. Pixels live in this job only.
   A WebView which refuses workers can use the same reader on the page. */
(() => {
  'use strict';
  const worker=typeof document==='undefined';
  const base=new URL('.',worker?self.location.href:document.currentScript?.src||new URL('./lens/',document.baseURI));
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
  // Connected strokes at both polarities. Keep glyph-sized components only.
  function shapes(gray,w,h,low,bright){
    const minH=Math.max(9,Math.floor(Math.min(w,h)/80)),maxH=Math.min(h/6,w/7);
    const mark=new Uint8Array(w*h),work=new Int32Array(w*h);
    for(let j=0;j<mark.length;j++)mark[j]=bright?gray[j]>low:gray[j]<low;
    const list=[];
    for(let i=0;i<mark.length;i++){
      if(!mark[i])continue;
      let l=w,t=h,r=0,b=0,tail=1,head=0;
      work[0]=i;mark[i]=0;
      while(head<tail){
        const q=work[head++],x=q%w,y=(q/w)|0;
        if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
        if(x>0&&mark[q-1]){mark[q-1]=0;work[tail++]=q-1}
        if(x<w-1&&mark[q+1]){mark[q+1]=0;work[tail++]=q+1}
        if(mark[q-w]){mark[q-w]=0;work[tail++]=q-w}
        if(mark[q+w]){mark[q+w]=0;work[tail++]=q+w}
      }
      const a=r-l+1,d=b-t+1;
      if(d>=minH&&d<=maxH&&a>=d*.11&&a<=d*5.7&&tail>d*a*.075&&tail>d*1.5)
        list.push({l,t,r:r+1,b:b+1,h:d,w:a,area:tail,mid:(t+b+1)/2});
    }
    return list;
  }


  function bands(gray,w,h){
    const regions=[];
    for(const bright of [false,true]){
      const chars=shapes(gray,w,h,bright?168:142,bright);
      if(chars.length>4300)continue;
      const byLine=[];
      for(const c of chars.sort((a,b)=>b.h-a.h)){
        const row=byLine.find(r=>c.h>=r.h*.69&&Math.abs(c.mid-r.mid)<Math.min(c.h,r.h)*.255);
        if(row)row.g.push(c);
        else byLine.push({h:c.h,mid:c.mid,g:[c]});
      }
      for(const row of byLine){
        let set=[],edge=0;
        function flush(){
          let g=set;set=[];
          if(g.length<3)return;
          if(g.length>=4&&g[1].l-g[0].r>=row.h*.38&&g[0].w>row.h*.59)g=g.slice(1);
          let l=g[0].l,r=Math.max(...g.map(c=>c.r)),t=Math.min(...g.map(c=>c.t)),b=Math.max(...g.map(c=>c.b));
          const dh=b-t;
          if(r-l<dh*2.5)return;
          // Extend into broken strokes adjacent to the last whole glyph.
          // Ignore separated icons, vertical rules and neighbouring columns.
          const count=x=>{let n=0;for(let y=t;y<b;y++)if(bright?gray[y*w+x]>168:gray[y*w+x]<142)n++;return n};
          for(let x=r,stop=Math.min(w,r+Math.ceil(dh*1.2));x<stop&&x-r<dh*.29;x++)
            if(count(x)>=dh*.12)r=x+1;
          for(let x=l-1,stop=Math.max(0,l-Math.ceil(dh*1.2));x>=stop&&l-x<=dh*.29;x--)
            if(count(x)>=dh*.12)l=x;
          const narrow=g.filter(c=>c.w<=c.h*.9).length;
          const same=g.filter(c=>Math.abs(c.h-g[0].h)<=Math.max(2,g[0].h*.08)).length;
          regions.push({l,t,r,b,bright,h:dh,w:r-l,n:g.length,narrow,same,ink:Math.round(100*g.reduce((x,c)=>x+c.area,0)/(dh*(r-l)))});
        }
        for(const c of row.g.sort((a,b)=>a.l-b.l)){
          if(c.l>edge+row.h*1.06)flush();
          set.push(c);edge=Math.max(edge,c.r);
        }
        flush();
      }
    }
    return regions.sort((a,b)=>a.t-b.t);
  }
  function slope(gray,w,box){
    const {l,t,r,b,bright}=box;
    const dh=b-t,ink=v=>bright?v>168:v<142;
    let best=-1,slant=0;
    for(let i=-2;i<=9;i++){
      const dx=i*.045,projection=new Int32Array(r-l+dh*2+2);
      for(let y=t;y<b;y++){
        const shift=dh+Math.round((y-(t+b)*.5)*dx);
        for(let x=l;x<r;x++)if(ink(gray[y*w+x]))projection[x-l+shift]++;
      }
      let score=0;
      for(let j=1;j<projection.length;j++)score+=projection[j]*projection[j]+.4*(projection[j]-projection[j-1])**2;
      if(score>best){best=score;slant=dx}
    }
    return slant
  }

  // Isolate a single line on white, undo a measured lean, and enlarge small
  // glyphs. Coordinates are inferred from the connected strokes of this image.
  function lineImage(gray,w,h,q,room=0,enhance=false){
    const pad=24,dx=slope(gray,w,q);
    const skew=dx<.09?0:dx<.25?.18:.30;
    const scale=Math.max(1,Math.min(3,Math.round(48/q.h)));
    const mx=Math.max(3,Math.min(7,Math.round(q.h*.30))),my=Math.max(2,Math.min(4,Math.round(q.h*.17)));
    const right=q.r+mx+Math.round(room*q.h);
    const left=q.l-mx,top=q.t-my;
    const width=(right-left)*scale+2*pad,height=(q.h+2*my)*scale+2*pad;
    const a=new Uint8Array(width*height).fill(255);
    for(let y=pad;y<height-pad;y++){
      const sy=Math.round((y-pad)/scale+top);
      if(sy<0||sy>=h)continue;
      const shift=skew*((y-height/2)/scale);
      for(let x=pad;x<width-pad;x++){
        const sx=Math.round((x-pad)/scale+left-shift);
        if(sx<0||sx>=w)continue;
        let value=gray[sy*w+sx];
        if(enhance){
          // Interpolate before increasing contrast. With compressed, slanted
          // small print, rounding first can close a one-pixel gap in a glyph.
          const xx=(x-pad+.5)/scale+left-shift-.5,yy=(y-pad+.5)/scale+top-.5;
          const x0=Math.floor(xx),y0=Math.floor(yy);
          if(x0>=0&&y0>=0&&x0+1<w&&y0+1<h){
            const off=y0*w+x0,u=xx-x0,v=yy-y0;
            value=Math.round((1-v)*((1-u)*gray[off]+u*gray[off+1])+v*((1-u)*gray[off+w]+u*gray[off+w+1]));
          }
          value=Math.max(0,Math.min(255,Math.round((value-130)*1.8+128)));
        }
        a[y*width+x]=q.bright?255-value:value;
      }
    }
    return [a,width,height]
  }
  // A high-confidence date next to a large event heading can be read much
  // more reliably than running page segmentation over photographs and logos.
  // Leave ordinary screenshots and uncertain layouts to normal text OCR.
  function readPoster(gray,w,h,scan,quick=false){
    const areas=bands(gray,w,h);
    const line=(a,kind,gap=0,enhance=false)=>{
      const args=lineImage(gray,w,h,a,gap,enhance||quick);
      const em=a.h*Math.max(1,Math.min(3,Math.round(48/a.h)));
      return scan(...args,kind,em);
    };
    const dates=areas.filter(q=>q.n>=6&&q.n<=14&&q.narrow>=q.n*.70&&q.same>=q.n*.65&&q.w>=q.h*4&&q.w<q.h*14)
      .sort((a,b)=>b.same/b.n-a.same/a.n||b.h-a.h);
    for(const d of dates.slice(0,4)){
      const row=line(d,'date'),m=row.text.replace(/\s/g,'').match(/^[^\d]{0,2}(20\d\d)[.年/-](\d\d?)[.月/-](\d\d?)日?$/);
      if(!m||row.confidence<69)continue;
      const date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
      const dt=new Date(date+'T00:00:00Z');
      if(!Number.isFinite(+dt)||dt.toISOString().slice(0,10)!==date)continue;
      const headings=areas.filter(q=>q.h>d.h*1.15&&q.n>=4&&q.w>=d.w&&q.b<=d.t+d.h*.2&&d.t-q.b<h*.18)
        .sort((a,b)=>b.b-a.b);
      let title;
      findTitle: for(const q of headings.slice(0,2))for(const enhance of quick?[true]:[true,false]){
        const candidate=line(q,'title',0,enhance);
        const s=candidate.text.replace(/[\s.。·，,]+$/u,'').trim();
        if(candidate.confidence<65||!/[\u3400-\u9fff]{2,}(?:[賽赛]|馬拉松|马拉松|健行|徒步|嘉年華|嘉年华|音樂節|音乐节|演唱會|演唱会|展覽|展览)$/.test(s))continue;
        if(/(?:取消|改期|延期|[報报]名|截止)/.test(s)||/\d{4}/.test(s)&&!s.includes(m[1]))continue;
        title={text:s,confidence:candidate.confidence};break findTitle;
      }
      if(!title)continue;
      const lines=[title.text,date];
      const neighbours=areas.filter(q=>q.l>d.r&&Math.abs((q.t+q.b)-(d.t+d.b))<=d.h*.65&&q.h>d.h*.62&&q.h<d.h*1.6&&q.n>=3)
        .sort((a,b)=>a.l-b.l);
      if(neighbours.length){
        const place=line(neighbours[0],'place');
        const label=place.text.trim().replace(/^(?:地[點点]|地址)[：: ]*/,'');
        if(place.confidence>=74&&/^[\u3400-\u9fff]{2,18}$/.test(label)&&!/(?:報名|报名|截止|日期|時間|时间|起[跑點点])/.test(label))
          lines.push('地點：'+label);
      }
      // Additional month/day captions in separate columns are optional.
      const captions=areas.filter(q=>q.t>d.b&&q.n>=6&&q.same>=q.n*.46&&q.narrow>=3&&q.narrow<q.n*.88&&q.w>=q.h*5&&q.w<=q.h*19&&
        areas.some(p=>p!==q&&p.n>=6&&p.narrow>=3&&Math.abs(p.t-q.t)<q.h*.38&&Math.abs(p.h-q.h)<q.h*.3&&Math.abs(p.w-q.w)<q.w*.38));
      for(const q of captions.slice(0,6)){
        for(const [room,enhance] of [[0,true],[.85,false],[.38,true]]){
          const item=line(q,'caption',room,enhance);
          if(/\d\s*(?:km|kg|m)\s*\+?$/i.test(item.text.trim()))break;
          if(item.confidence<61)continue;
          const event=item.text.replace(/\s/g,'').match(/^(\d{1,2})[.月/-](\d{1,2})日?(早上?|上午|中午|下午|晚上?)[^\u3400-\u9fff]{0,3}([\u3400-\u9fff]{1,10}(?:[會会]|活動|活动|演出|表演|聚餐|領物|领物|音樂節|音乐节))$/);
          if(!event)continue;
          const entry=event[1]+'.'+event[2]+' '+event[3]+' '+event[4];
          if(!lines.includes(entry))lines.push(entry);
          break;
        }
      }
      return {text:lines.join('\n'),confidence:Math.min(row.confidence,title.confidence),poster:true};
    }
  }

  // Never share a recognizer, its heap or its results between two photos.
  async function read({width,height,gray,code,wasm,data,colourful},report,stopped=()=>false){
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
      function readLine(image,w,h){
        if(image.length>gray.length)return {text:'',confidence:0};
        engine.HEAPU8.set(image,ptr);
        try{return run(7,w,h)}finally{image.fill(0)}
      }
      function run(psm,w=width,h=height){
        api.SetPageSegMode(psm);
        api.SetImage(ptr,w,h,1,w);api.SetSourceResolution(240);
        if(api.Recognize(null)!==0)throw Error('ocr');
        const text=clean(api.GetUTF8Text()),confidence=api.MeanTextConf();
        api.Clear();
        return {text,confidence};
      }
      if(colourful&&code!=='eng'&&width>=360&&height>=320){
        begin=.42;span=.06;
        const poster=readPoster(gray,width,height,readLine);
        if(poster){report(.98);return poster}
        begin=.49;span=.42;
      }
      engine.HEAPU8.set(gray,ptr);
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
  if(!worker){self.InTimeRead={boot,read,readPoster};return}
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
