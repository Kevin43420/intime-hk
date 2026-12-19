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
  function load(){
    try{
      const v=JSON.parse(localStorage.getItem(storageKey));
      if(v&&typeof v.key==='string'&&/^[a-f0-9]{64}$/.test(v.key)&&typeof v.done==='boolean'){receipt=v;saved=true}
      else if(saved){receipt=null;saved=false}
    }catch{}
  }
  function store(v){
    receipt=v;saved=false;
    try{
      if(v){localStorage.setItem(storageKey,JSON.stringify(v));saved=true}
      else localStorage.removeItem(storageKey);
    }catch{}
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
    if(receipt?.done)phase='thanks';
    else if(phase==='thanks'||phase==='confirm')phase='';
    if(phase==='removed')phase='';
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
    if(el.hidden)return;
    if(receipt?.done){phase='thanks';error='';render()}
    else if(phase==='thanks'||phase==='confirm'){phase='';choices={};step=0;render()}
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
    if(phase){
      let heading='',copy='';
      if(phase==='thanks'){
        heading='已收到你的回饋';
        copy='謝謝你試用「趕得切」。這份問卷已計入統計。'+(saved?'如需撤回，可在同一瀏覽器重新開啟問卷。':'瀏覽器未能保存收據。要撤回答卷，請在離開本頁前操作。');
        actions=button('close','返回趕得切','tfMain')+button('confirm','撤回這份答卷','tfLink')
      }else if(phase==='confirm'){
        heading='要撤回答卷嗎？';
        copy='確認後，這份答卷會從後台刪除，不再計入統計。手機上的日程不受影響。';
        actions='<button class="tfMain tfDelete" type="button" data-feedback="withdraw"'+outgoing+'>'+(inFlight?'正在撤回…':'確認撤回')+'</button><button class="tfLink" type="button" data-feedback="cancel"'+outgoing+'>保留答卷</button>'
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
      if(step===0)body+='<p class="tfPrivacy">'+icon('LockKeyhole',15)+'<span>只提交選項和隨機收據編號，記錄提交日期。不傳送相片、通知或日曆內容。</span></p>';
      const next=inFlight?'正在送出…':last?(pendingView?'重新送出':'送出匿名問卷'):'下一步 '+icon('ArrowRight',17);
      actions=(last?'<p class="tfConsent">送出即同意彙總結果用於改善產品及參賽研究。可用此瀏覽器保存的收據撤回。</p>':'')+'<div class="tfNav"><button type="button" data-feedback="'+(step?'back':'close')+'" class="tfPrev"'+outgoing+'>'+(step?'上一步':'稍後再填')+'</button><button type="button" data-feedback="next" class="tfMain"'+outgoing+'>'+next+'</button></div>';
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
  el.addEventListener('change',event=>{
    const radio=event.target;
    if(inFlight||!radio.matches('input[type=radio]'))return;
    const field=radio.closest('fieldset');
    choices[field.dataset.key]=Number(radio.value);
    field.classList.remove('tfMissing');warn('');error='';
  });
  function advance(){
    const current=survey.steps[step];
    const missing=current.questions.find(q=>choices[q.key]===undefined);
    if(missing){
      const field=get('[data-key="'+missing.key+'"]');
      field.classList.add('tfMissing');
      warn('請先回答第 '+(questions.indexOf(missing)+1)+' 題。');
      field.querySelector('input').focus({preventScroll:true});
      field.scrollIntoView({block:'center'});return;
    }
    error='';
    if(step<survey.steps.length-1){step++;render();return}
    transmit('answer');
  }
  async function transmit(op){
    if(inFlight)return;
    const removing=op==='withdraw';
    load();
    if(!removing&&receipt?.done){phase='thanks';render();return}
    if(removing&&!receipt){phase='removed';render();return}
    if(!receipt){
      try{store({key:randomKey(),done:false})}catch{error='目前無法建立匿名收據。請用手機瀏覽器開啟。';render(true);return}
    }
    const payload={version:survey.version,op,key:receipt.key};
    if(!removing)payload.answers=questions.map(q=>choices[q.key]);
    inFlight=true;error='';render(true);
    let timer;
    try{
      const controller=typeof AbortController==='function'?new AbortController():null;
      const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(Error('timeout'))},9500)});
      const task=fetch(target,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(payload),signal:controller?.signal,cache:'no-store'})
        .then(async response=>({status:response.status,result:await response.json()}));
      const {status,result}=await Promise.race([task,deadline]);
      if(result.version!==survey.version)throw Error('version');
      if(removing&&status===200&&result.code==='withdrawn'){
        store(null);phase='removed';
      }else if(!removing&&((status===200&&result.code==='recorded')||(status===409&&result.code==='existing'))){
        store({key:payload.key,done:true});phase='thanks';
        if(status===409)error='此瀏覽器已有一份答卷。已保留先前提交的選項，未重複計算。';
      }else throw Error('response');
      choices={};step=0;pendingView=false;
    }catch{
      if(removing)error='未能確認撤回。請檢查網絡後重試。';
      else{pendingView=true;error='未能確認收件。選項仍在本頁，請檢查網絡後重試，重送不會重複計算。'}
    }finally{
      clearTimeout(timer);inFlight=false;render(!!error)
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
    if(action==='withdraw'){transmit('withdraw');return}
    if(action==='back'&&step>0)step--;
    if(action==='confirm')phase='confirm';
    if(action==='cancel')phase='thanks';
    if(action==='restart')phase='';
    error='';render()
  });
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.key!=='Tab')return;
    const controls=[...el.querySelectorAll('button:not(:disabled), input:not(:disabled)')].filter(x=>x.type!=='radio'||x.checked||(!x.closest('fieldset').querySelector('input:checked')&&x.value==='0'));
    if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1]?.focus()}
    else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus()}
  });
  return {entry,open,active:()=>!el.hidden};
})();
