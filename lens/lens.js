
/* 趕得切 | On-device OCR. No image leaves the tab and its worker. */
(() => {
  'use strict';
  const base = new URL('.', document.currentScript?.src || new URL('./lens/',document.baseURI));
  let running;
  function cancel() {
    if (running) running.stop(new DOMException('已取消辨識。','AbortError'));
  }
  function recognize(canvas, {lang='tra',onProgress=()=>{}}={}) {
    cancel();
    return new Promise((resolve,reject) => {
      if(!['tra','sim','eng'].includes(lang)) return reject(Error('請選擇繁體、簡體或英文。'));
      if(!globalThis.Worker || !globalThis.WebAssembly || !/^https?:$/.test(base.protocol) || base.origin!==location.origin) {
        return reject(Error('請用手機瀏覽器開啟網站，或直接貼上文字。'));
      }
      const w=canvas?.width,h=canvas?.height;
      if (!w||!h) return reject(Error('未能讀取圖片。請重新選取。'));
      const scale=Math.min(2800/Math.max(w,h),Math.sqrt(2800000/(w*h)),Math.max(1,920/Math.min(w,h)));
      const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
      let view=canvas;
      if (width!==w||height!==h) {
        view=document.createElement('canvas'); view.width=width;view.height=height;
        const ctx=view.getContext('2d');
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(canvas,0,0,width,height);
      }
      let data;
      try { data=view.getContext('2d').getImageData(0,0,width,height).data; }
      catch { return reject(Error('圖片無法在此裝置上解碼。請使用截圖或貼上文字。')); }
      if(view!==canvas)view.width=view.height=1;
      const worker=new Worker(new URL('read.js',base).href);
      const token={stop};
      running=token;
      let last=-1;
      function progress(n){
        if(n>last && running===token) {last=n;try{onProgress(n)} catch { /* UI callbacks cannot alter recognition. */ }}
      }
      function stop(error,result){
        if(running!==token)return;
        running=undefined;clearTimeout(timer);worker.terminate();
        if(error)reject(error);else resolve(result);
      }
      const timer=setTimeout(()=>stop(Error('辨識逾時。試試裁剪到通知範圍，或貼上文字。')),90000);
      worker.onmessage=({data:msg})=>{
        if(msg.kind==='progress')progress(msg.n);
        if(msg.kind==='failure')stop(Error(msg.message));
        if(msg.kind==='ok'){progress(1);stop(null,{text:msg.text,confidence:msg.confidence});}
      };
      worker.onerror=e=>{e.preventDefault();stop(Error('未能載入本機辨識工具。請重新整理網頁，或貼上文字。'))};
      worker.onmessageerror=()=>stop(Error('辨識中斷。請重新選取圖片。'));
      try{worker.postMessage({width,height,pixels:data.buffer,lang},[data.buffer]);progress(.015);}
      catch {stop(Error('無法啟動本機辨識。請貼上文字。'))}
    });
  }
  globalThis.Lens=Object.freeze({recognize,cancel});
})();

