'use strict';
// Built into the public page. No survey network request is made before an explicit submit or withdrawal.
const TrialFeedback = (() => {
  const survey=__INTIME_SURVEY__;
  const target='https://intime-hk-survey.citrus-basil-0266.chatgpt.site/api/respond';
  const questions=survey.steps.flatMap(s=>s.questions);
  const storageKey='intime.trial.v'+survey.version;
  const el=document.createElement('section');
  el.id='trialSurvey';
  el.setAttribute('role','dialog');
  el.setAttribute('aria-modal','true');
  el.setAttribute('aria-labelledby','trialTitle');
  el.hidden=true;
  document.body.appendChild(el);
  const get=selector=>el.querySelector(selector);
  let step=0, choices={}, receipt=null, saved=false, inFlight=false, phase='', error='', origin=null, pushed=false;
  let pendingView=false, demoLink=false, locked=[], oldY=0;
  const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  const draftKey=storageKey+'.draft';
  const hkDay=()=>Math.floor((Date.now()+28800000)/86400000);
  const answerList=()=>questions.map(q=>choices[q.key]);
  function valid(a){
    return Array.isArray(a)&&a.length===questions.length&&questions.every((q,i)=>Number.isInteger(a[i])&&a[i]>=0&&a[i]<q.options.length);
  }
  function restore(a){
    choices={};questions.forEach((q,i)=>{if(Number.isInteger(a[i])&&a[i]>=0&&a[i]<q.options.length)choices[q.key]=a[i]})
  }
  function saveDraft(){
    try{sessionStorage.setItem(draftKey,JSON.stringify({step,day:hkDay(),answers:answerList()}))}catch{}
  }
  function clearDraft(){try{sessionStorage.removeItem(draftKey)}catch{}}
  function resumeDraft(){
    if(Object.keys(choices).length)return;
    try{
      const d=JSON.parse(sessionStorage.getItem(draftKey));
      if(d&&d.day>=hkDay()-1&&Array.isArray(d.answers)&&Number.isInteger(d.step)&&d.step>=0&&d.step<survey.steps.length){
        restore(d.answers);step=d.step;
        for(let j=0;j<step;j++)if(survey.steps[j].questions.some(q=>choices[q.key]===undefined)){step=j;break}
      }
    }catch{}
  }
  // The code contains a one-way receipt ID. Only the original browser retains the key used for withdrawal.
  // Bytes 0–31 receipt, 32–36 answers, 37–38 HK day, 39–41 checksum for transcription errors.
  async function transferCode(r){
    const id=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('intime:'+survey.version+':'+r.key)));
    const bytes=new Uint8Array(42);
    bytes.set(id);for(let i=0;i<5;i++)bytes[32+i]=(r.answers[2*i]<<4)|r.answers[2*i+1];
    bytes[37]=r.day>>8;bytes[38]=r.day&255;
    const check=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.slice(0,39)));
    bytes.set(check.slice(0,3),39);
    return 'IT1-'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_')
  }
  function hasPending(r=receipt){
    return !!r&&!r.done&&valid(r.answers)&&Number.isInteger(r.day)&&r.day>=hkDay()-7&&r.day<=hkDay()+1
  }
  let code='',copyOnly=false;
  function resetForm(){
    step=0;choices={};pendingView=false;error='';code='';copyOnly=false;clearDraft();
  }
  function updateButtons(){
    const label=receipt?.done?'已交回饋':hasPending()?'繼續交卷':'試用回饋';
    document.querySelectorAll('.trialHeader,.trialDock').forEach(b=>{if(b.lastChild?.nodeType===3)b.lastChild.nodeValue=label});
    document.querySelectorAll('.trialCard span').forEach(s=>s.textContent=label)
  }
  function load(){
    try{
      const v=JSON.parse(localStorage.getItem(storageKey));
      if(v&&typeof v.key==='string'&&/^[a-f0-9]{64}$/.test(v.key)&&typeof v.done==='boolean'){
        receipt=v;saved=true;
        if(!v.done&&v.answers&&!hasPending(v)){store({key:v.key,done:false});clearDraft()}
      }
      else if(saved){receipt=null;saved=false}
    }catch{}
  }
  function store(v){
    receipt=v;saved=false;
    try{
      if(v){localStorage.setItem(storageKey,JSON.stringify(v));saved=true}
      else localStorage.removeItem(storageKey);
    }catch{}
    updateButtons()
  }
  function restorePending(){
    step=survey.steps.length-1;restore(receipt.answers);pendingView=true;phase='pending';error='';copyOnly=!!receipt.copyOnly;
    generateCode(receipt)
  }
  async function generateCode(current){
    code='';
    try{
      const result=await transferCode(current);
      if(current.key===receipt?.key&&!receipt.done){
        code=result;
        if(phase==='pending'&&!el.hidden){const link=get('#tfCode');if(link){link.value=code;get('[data-feedback=copy]').disabled=false}}
      }
    }catch{
      if(current.key===receipt?.key&&phase==='pending'){code=null;if(!el.hidden)render(true)}
    }
  }
  async function copyCode(){
    const field=get('#tfCode'),note=get('#tfCopyResult');
    if(!field||!note)return;
    const message=field.value;
    let ok=false;
    try{await Promise.race([navigator.clipboard.writeText(message),new Promise((_,reject)=>setTimeout(()=>reject(Error('manual')),1100))]);ok=true}catch{}
    if(!ok){
      try{field.focus();field.select();field.setSelectionRange(0,message.length);ok=!!document.execCommand('copy')}catch{}
    }
    note.textContent=ok?'已複製。請私訊給邀請人，由對方匯入。':'請長按上方文字選取並複製，或把這頁截圖私訊給邀請人。';
    if(ok&&get('[data-feedback=copy]'))get('[data-feedback=copy]').textContent='已複製 · 再複製';
    note.scrollIntoView({block:'nearest'})
  }
  function recovery(){
    const summary=questions.map((q,i)=>'<li><span>'+q.title+'</span><b>'+q.options[receipt.answers[i]]+'</b></li>').join('');
    const plain=questions.map((q,i)=>(i+1)+'. '+q.options[receipt.answers[i]]).join('\n');
    const manual=code===null||!window.crypto?.subtle;
    const tag=manual?'回覆摘要':'答卷碼';
    const ready=manual||!!code;
    const storage=saved?'10 題已暫存。7 天內可在原瀏覽器繼續。':'這個瀏覽器未能保存答案。離開前請先複製'+tag+'。';
    const body='<section class="tfRecovery"><h2 tabindex="-1" id="trialTitle">'+(copyOnly?'用'+tag+'交回問卷':'未能確認收件')+'</h2>'+
      '<p class="tfSaved">'+storage+'</p>'+
      '<div class="tfSlip"><strong>'+tag+' · '+(copyOnly?'尚未送出':'待確認')+'</strong><p>請把下方內容私訊給邀請人。'+(manual?'請對方按摘要記錄。':'由對方在後台匯入，同一份只計一次。')+'</p>'+
      '<textarea readonly spellcheck="false" autocomplete="off" autocapitalize="none" id="tfCode" aria-label="'+tag+'" rows="'+(manual?6:3)+'">'+(manual?plain:code||'正在產生答卷碼…')+'</textarea>'+
      '<button data-feedback="copy" type="button" class="tfMain" '+(ready?'':'disabled')+'>複製'+tag+'</button>'+
      '<p id="tfCopyResult" role="status">複製後仍須自行傳送，請勿貼到群組。</p></div>'+
      '<p class="tfShareNote">'+tag+'包含所選答案，不含相片或通知。用微信私訊時，對方會看見你的微信身份。也可稍後直接重試。</p>'+
      '<details class="tfCheck"><summary>核對 10 題答案</summary><ol>'+summary+'</ol>'+button('edit','返回修改答案','tfLink')+'</details>'+
      '<button type="button" data-feedback="confirm" class="tfLink">撤回或清除待交答卷</button></section>';
    const actions='<div class="tfNav">'+button('close','稍後再交','tfPrev')+button('retry',inFlight?'正在送出…':copyOnly?'直接送出':'重新送出','tfRetry')+'</div>';
    return [body,actions];
  }
  const button=(action,label,cls='')=>'<button type="button" class="'+cls+'" data-feedback="'+action+'">'+label+'</button>';
  function entry(style='card'){
    if(location.protocol==='file:')return '';
    const symbol=icon('MessageSquareText',18);
    if(style==='dock')return btn('feedback',symbol+'試用回饋','trialDock');
    if(style==='plain')return btn('feedback',symbol+'填寫試用回饋','trialPlain');
    return btn('feedback',symbol+'<span>試用回饋</span><small>匿名問卷 · 約 1 分鐘</small>'+icon('ChevronRight',17),'trialCard');
  }
  function open(){
    if(!el.hidden)return;
    load();
    if(!inFlight){
      if(receipt?.done){phase='thanks';error=''}
      else if(hasPending()){restorePending()}
      else{phase='';resumeDraft()}
    }
    demoLink=screenName==='home';
    origin=document.activeElement;oldY=window.scrollY;
    locked=Array.from(document.querySelectorAll('body>header,body>main')).map(node=>[node,node.getAttribute('aria-hidden'),node.hasAttribute('inert')]);
    locked.forEach(([node])=>{node.setAttribute('inert','');node.setAttribute('aria-hidden','true')});
    document.documentElement.classList.add('trialOpen');el.hidden=false;
    try{history.pushState({intimeSurvey:true},'',location.href);pushed=true}catch{pushed=false}
    render();
  }
  function close(fromHistory=false){
    if(el.hidden)return;
    el.hidden=true;el.textContent='';document.documentElement.classList.remove('trialOpen');
    locked.forEach(([node,aria,inert])=>{
      if(!inert)node.removeAttribute('inert');
      if(aria===null)node.removeAttribute('aria-hidden');else node.setAttribute('aria-hidden',aria)
    });
    if(origin?.isConnected)origin.focus({preventScroll:true});
    window.scrollTo(0,oldY);
    if(pushed&&!fromHistory&&history.state?.intimeSurvey)history.back();
    pushed=false
  }
  window.addEventListener('popstate',()=>{if(!el.hidden)close(true)});
  window.addEventListener('storage',e=>{
    if(e.key!==storageKey||inFlight)return;
    load();
    updateButtons();
    if(el.hidden)return;
    if(receipt?.done){resetForm();phase='thanks';render()}
    else if(hasPending()){restorePending();render()}
    else if(phase){resetForm();phase='';render()}
  });
  function radioList(q){
    const n=questions.indexOf(q)+1;
    const list=q.key==='outcome';
    const items=q.options.map((s,i)=>'<label><input type="radio" name="trial-'+q.key+'" value="'+i+'" '+(choices[q.key]===i?'checked':'')+'><span><i aria-hidden="true"></i>'+s+'</span></label>').join('');
    return '<fieldset data-key="'+q.key+'"><legend><b>'+n+'</b>'+q.title.replace(/「趕得切」/g,'<span class="tfKeep">「趕得切」</span>')+'</legend><div class="tfOptions'+(list?' tfList':'')+'">'+items+'</div></fieldset>';
  }
  function render(scroll=false){
    if(el.hidden)return;
    const oldScroll=get('.tfBody')?.scrollTop||0;
    const current=survey.steps[step],last=step===survey.steps.length-1;
    const outgoing=inFlight?' disabled aria-busy="true"':'';
    const closeBtn='<button type="button" data-feedback="close" aria-label="關閉問卷">'+ic('close')+'</button>';
    const notice='<p role="alert" id="tfError" '+(error?'':'hidden')+'>'+error+'</p>';
    let body='',actions='',count='',progress='';
    if(phase==='pending'){
      if(inFlight){
        body='<div class="tfResult"><div class="tfSymbol">'+icon('RefreshCw',32)+'</div><h2 id="trialTitle" tabindex="-1" role="status">正在確認收件…</h2><p>'+(saved?'十題已暫存在這部手機。':'請保留這個頁面。')+'如連線不成功，可改用答卷碼。</p></div>';
        actions=button('close','返回趕得切','tfLink')
      }else [body,actions]=recovery()
    }else if(phase){
      let heading='',copy='';
      if(phase==='thanks'){
        heading='已收到你的回饋';
        copy='謝謝你試用「趕得切」。這份問卷已計入統計。'+(saved?'如需撤回，可在同一瀏覽器重新開啟問卷。':'瀏覽器未能保存收據。要撤回答卷，請在離開本頁前操作。');
        actions=button('close','返回趕得切','tfMain')+button('confirm','撤回這份答卷','tfLink')
      }else if(phase==='confirm'){
        heading=hasPending()?'如何處理待交答卷？':'要撤回答卷嗎？';
        copy='確認後，這份答卷會從後台刪除，不再計入統計。手機上的日程不受影響。';
        actions='<button class="tfMain tfDelete" type="button" data-feedback="withdraw"'+outgoing+'>'+(inFlight?'正在撤回…':'確認撤回')+'</button><button class="tfLink" type="button" data-feedback="cancel"'+outgoing+'>保留答卷</button>'
        if(hasPending()){
          copy='「確認撤回」會連線刪除已收的答案並停用此答卷碼。「只清除本機答案」不會撤回已交的答卷，也不會停用已分享的碼。';
          actions+=button('purge','只清除本機答案','tfLink');
        }
      }else if(phase==='discarded'){
        heading='已清除本機答案';copy='只保留隨機收據以免重複計算。如已交卷，可待網絡恢復後在同一瀏覽器重新確認。';actions=button('close','返回趕得切','tfMain')
      }else{
        heading='答卷已撤回';copy='這份答卷已從後台刪除。你可以關閉問卷，繼續使用趕得切。';
        actions=button('close','返回趕得切','tfMain')+button('restart','重新填寫','tfLink')
      }
      body='<div class="tfResult"><div class="tfSymbol">'+(phase==='confirm'?ic('info'):ic('check'))+'</div><h2 tabindex="-1" id="trialTitle">'+heading+'</h2><p>'+copy+'</p></div>';
    }else{
      count='<span>第 '+(step+1)+' / '+survey.steps.length+' 步</span>';
      progress='<div class="tfProgress" aria-hidden="true">'+survey.steps.map((_,i)=>'<i class="'+(step>=i?'on':'')+'"></i>').join('')+'</div>';
      let intro='';
      if(step===0){
        intro='<p class="tfIntro">約 1 分鐘 · 10 題單選 · 自願匿名填寫</p>';
        if(demoLink)intro+='<button class="tfDemo" type="button" data-feedback="demo">還沒試用？先試演唱會開售提醒 '+icon('ArrowRight',15)+'</button>';
      }
      body='<h2 tabindex="-1" id="trialTitle">'+current.title+'</h2>'+intro+current.questions.map(radioList).join('');
      if(step===0)body+='<p class="tfPrivacy">'+icon('LockKeyhole',15)+'<span>草稿暫存在此瀏覽器。只交回選項、隨機編號及日期，不傳送相片、通知或日曆內容。</span></p>';
      const next=inFlight?'正在送出…':last?(pendingView?'重新送出':'送出匿名問卷'):'下一步 '+icon('ArrowRight',17);
      actions=(last?'<p class="tfConsent">回饋用於改善產品及參賽研究，可在本機撤回。</p>':'')+'<div class="tfNav"><button type="button" data-feedback="'+(step?'back':'close')+'" class="tfPrev"'+outgoing+'>'+(step?'上一步':'稍後再填')+'</button><button type="button" data-feedback="next" class="tfMain"'+outgoing+'>'+next+'</button></div>'+(last?button('code','網絡不穩？直接取得答卷碼','tfAltCode'):'');
    }
    el.innerHTML='<div class="tfPanel" data-step="'+(phase?'result':step)+'"><div class="tfTop"><div class="tfBar"><strong>'+icon('MessageSquareText',19)+'試用回饋</strong>'+count+closeBtn+'</div>'+progress+'</div><div class="tfBody">'+body+'</div><div class="tfFoot">'+notice+actions+'</div></div>';
    get('.tfBody').scrollTop=scroll?oldScroll:0;
    if(inFlight)el.querySelectorAll('input').forEach(node=>node.disabled=true);
    if(!scroll)get('#trialTitle').focus({preventScroll:true});
  }
  function warn(message){
    const block=get('#tfError');if(!block)return;
    block.textContent=message;block.hidden=!message;
  }
  // Read current controls as well as change events to accommodate embedded WebViews.
  function syncCurrent(){
    el.querySelectorAll('fieldset[data-key] input:checked').forEach(r=>{choices[r.closest('fieldset').dataset.key]=Number(r.value)})
  }
  el.addEventListener('change',event=>{
    const radio=event.target;
    if(inFlight||!radio.matches('input[type=radio]'))return;
    const field=radio.closest('fieldset');
    choices[field.dataset.key]=Number(radio.value);
    field.classList.remove('tfMissing');warn('');error='';saveDraft();
    const viewport=get('.tfBody'),rect=field.getBoundingClientRect(),view=viewport.getBoundingClientRect();
    if(rect.bottom>view.bottom&&rect.height<view.height)viewport.scrollTop+=rect.bottom-view.bottom+8
  });
  function advance(viaCode=false){
    syncCurrent();
    const missing=survey.steps[step].questions.find(q=>choices[q.key]===undefined);
    if(missing){
      const field=get('[data-key="'+missing.key+'"]');
      field.classList.add('tfMissing');
      warn('請先回答第 '+(questions.indexOf(missing)+1)+' 題。');
      field.querySelector('input').focus({preventScroll:true});
      field.scrollIntoView({block:'center'});return;
    }
    error='';
    if(step<survey.steps.length-1){step++;saveDraft();render();return}
    if(!valid(answerList())){
      step=survey.steps.findIndex(s=>s.questions.some(q=>choices[q.key]===undefined));
      if(step<0)step=0;
      error='請核對這一步的答案後再送出。';render();return
    }
    transmit('answer',viaCode);
  }
  function requestViaXhr(body,ms){
    return new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();
      xhr.open('POST',target,true);xhr.timeout=ms;xhr.withCredentials=false;
      xhr.setRequestHeader('Content-Type','text/plain;charset=UTF-8');
      xhr.onerror=xhr.onabort=xhr.ontimeout=()=>reject(Error('offline'));
      xhr.onload=()=>{try{resolve({status:xhr.status,result:JSON.parse(xhr.responseText)})}catch{reject(Error('unreadable'))}};
      xhr.send(body)
    })
  }
  async function send(payload){
    const body=JSON.stringify(payload);
    if(navigator.onLine===false)throw Error('offline');
    const controller=typeof AbortController==='function'?new AbortController():null;
    let clock;
    try{
      const fail=new Promise((_,reject)=>{clock=setTimeout(()=>{controller?.abort();reject(Error('timeout'))},3400)});
      const run=fetch(target,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        headers:{'Content-Type':'text/plain;charset=UTF-8'},body,signal:controller?.signal,cache:'no-store'})
        .then(async response=>({status:response.status,result:await response.json()}));
      return await Promise.race([run,fail]);
    }catch{
      if(navigator.onLine===false)throw Error('offline');
      // Same address and receipt. A lost acknowledgement must not create a second entry.
      return await requestViaXhr(body,3600)
    }finally{clearTimeout(clock)}
  }
  async function transmit(op,viaCode=false){
    if(inFlight)return;
    const removing=op==='withdraw';
    load();
    if(!removing&&receipt?.done){resetForm();phase='thanks';render();return}
    if(removing&&!receipt){resetForm();phase='removed';render();return}
    const answers=answerList();
    if(!removing&&!valid(answers)){error='請核對答案後再送出。';render();return}
    let key=receipt?.key;
    if(!key){
      try{key=randomKey()}catch{error='目前無法建立匿名收據。請用手機瀏覽器開啟。';render(true);return}
    }
    if(!removing){
      const day=hasPending()?receipt.day:hkDay();
      copyOnly=viaCode;
      store({key,done:false,answers,day,copyOnly});saveDraft();
      phase='pending';pendingView=true;error='';
      generateCode(receipt);
      if(viaCode){render();return}
    }
    const payload={version:survey.version,op,key};
    if(!removing)payload.answers=answers;
    inFlight=true;error='';render();
    try{
      const {status,result}=await send(payload);
      if(result.version!==survey.version)throw Error('version');
      if((removing&&status===200&&result.code==='withdrawn')||(status===410&&result.code==='revoked')){
        store(null);resetForm();phase='removed'
      }else if(!removing&&((status===200&&result.code==='recorded')||(status===409&&result.code==='existing'))){
        store({key,done:true});resetForm();phase='thanks';
        if(status===409)error='此瀏覽器已有一份答卷。已保留先前提交的選項，未重複計算。'
      }else throw Error('response')
    }catch{
      if(removing)error='未能確認撤回。請先保留收據，連線後重試。';
      else{phase='pending';pendingView=true;copyOnly=false}
    }finally{
      inFlight=false;render()
    }
  }
  el.addEventListener('click',event=>{
    const control=event.target.closest('[data-feedback]');
    if(!control||control.disabled)return;
    const action=control.dataset.feedback;
    if(action==='close'){close();return}
    if(inFlight)return;
    if(action==='demo'&&screenName==='home'){close();trial('tickets');return}
    if(action==='next'){advance();return}
    if(action==='code'){advance(true);return}
    if(action==='copy'){copyCode();return}
    if(action==='retry'){transmit('answer');return}
    if(action==='withdraw'){transmit('withdraw');return}
    if(action==='back'&&step>0){step--;saveDraft()}
    if(action==='confirm')phase='confirm';
    if(action==='cancel')phase=hasPending()?'pending':'thanks';
    if(action==='restart')phase='';
    if(action==='edit'){phase='';step=0;saveDraft()}
    if(action==='purge'){
      if(receipt&&!receipt.done){store({key:receipt.key,done:false});resetForm();phase='discarded';render();return}
    }
    error='';render()
  });
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.key!=='Tab')return;
    const controls=[...el.querySelectorAll('button:not(:disabled), input:not(:disabled)')].filter(x=>x.type!=='radio'||x.checked||(!x.closest('fieldset').querySelector('input:checked')&&x.value==='0'));
    if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1]?.focus()}
    else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus()}
  });
  load();
  return {entry,open,updateButtons,active:()=>!el.hidden};
})();
