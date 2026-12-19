'use strict';
// Built into the public page. Only an explicit submit, withdrawal, retry of either, receipt check or connectivity test contacts the service.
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
  let demoLink=false, locked=[], oldY=0;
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
  // Unsubmitted choices stay in session storage. The outbox exists only
  // after an explicit submit. A legacy copy-only choice never opts into retry.
  const week=7*86400000;
  const backupKey=storageKey+'.tab';
  const validKey=r=>!!r&&typeof r.key==='string'&&/^[a-f0-9]{64}$/.test(r.key)&&typeof r.done==='boolean';
  const activeDay=r=>Number.isInteger(r?.day)&&r.day>=hkDay()-7&&r.day<=hkDay()+1&&
    (!Number.isFinite(r.until)||r.until>Date.now());
  const hasPending=(r=receipt)=>validKey(r)&&!r.done&&!r.revoke&&valid(r.answers)&&activeDay(r);
  const automatic=(r=receipt)=>hasPending(r)&&(r.auto===true||r.copyOnly===false);
  const pendingRemoval=(r=receipt)=>validKey(r)&&r.revoke===true&&!r.done;
  const retryable=()=>automatic()||(pendingRemoval()&&activeDay(receipt));
  let retryTimer=0,attempts=0,tabOnly=false,skipReload=false,revision=0;
  function resetForm(){
    step=0;choices={};error='';clearDraft()
  }
  function updateButtons(){
    const label=receipt?.done?'已交回饋':pendingRemoval()?'待撤回':automatic()?'待送出':hasPending()?'繼續交卷':'試用回饋';
    document.querySelectorAll('.trialHeader,.trialDock').forEach(b=>{if(b.lastChild?.nodeType===3)b.lastChild.nodeValue=label});
    document.querySelectorAll('.trialCard span').forEach(s=>s.textContent=label);
    document.querySelectorAll('.trialCard small').forEach(s=>s.textContent=receipt?.done?'核對收件狀態':pendingRemoval()?'等待確認':automatic()?'連線後自動送出':hasPending()?'核對後送出':'匿名問卷 · 約 1 分鐘')
  }
  function store(v){
    receipt=v;saved=tabOnly=skipReload=false;revision++;
    try{
      if(v){localStorage.setItem(storageKey,JSON.stringify(v));saved=true}
      else localStorage.removeItem(storageKey)
    }catch{skipReload=true}
    try{
      if(!saved&&v){sessionStorage.setItem(backupKey,JSON.stringify(v));tabOnly=true}
      else sessionStorage.removeItem(backupKey)
    }catch{}
    updateButtons()
  }
  function load(){
    if(skipReload){
      if(receipt?.answers&&!hasPending())expire();
      return
    }
    let v;
    try{v=JSON.parse(sessionStorage.getItem(backupKey))}catch{}
    const backup=validKey(v);
    if(!backup){try{v=JSON.parse(localStorage.getItem(storageKey))}catch{return}}
    if(!validKey(v)){if(saved||tabOnly){receipt=null;saved=tabOnly=false;revision++}return}
    if(JSON.stringify(v)!==JSON.stringify(receipt))revision++;
    receipt=v;saved=!backup;tabOnly=backup;
    if(!v.done&&v.answers&&!hasPending(v)){
      expire()
    }
  }
  function expire(){
    store({key:receipt.key,done:false,expired:true});resetForm()
  }
  function pendingScreen(){
    if(receipt?.done){phase='stored';return}
    if(pendingRemoval()){phase='revoking';return}
    if(hasPending()){
      step=survey.steps.length-1;restore(receipt.answers);phase='pending';return
    }
    phase='';resumeDraft();
    if(receipt?.expired)error='先前的待交答案已到期並清除，請重新填寫。'
  }
  function recovery(){
    const revoking=pendingRemoval(),auto=retryable();
    const title=revoking?'等待確認撤回':auto?(saved||tabOnly?'已暫存，等待送出':'等待送出'):'請確認送出問卷';
    const text=revoking?'這份問卷已停止送出，尚未確認從後台撤回。':
      auto?'尚未收到確認，暫時不用重新填寫。':'上次的 10 題答案已保留。按下「送出匿名問卷」即可直接提交。';
    const hint=auto?firstHint():revoking?'自動重試已到期，請點「重新撤回」。':'';
    const status=auto?'<p class="tfLinkStatus" data-net-hint role="status">正在檢查收件連線…</p>':'';
    const summary=revoking?'':'<details class="tfCheck"><summary>核對 10 題答案</summary><ol>'+questions.map((q,i)=>'<li><span>'+q.title+'</span><b>'+q.options[receipt.answers[i]]+'</b></li>').join('')+'</ol></details>';
    const body='<section class="tfRecovery"><div class="tfSymbol">'+icon('RefreshCw',32)+'</div><h2 id="trialTitle" tabindex="-1">'+title+'</h2><p>'+text+'</p>'+
      status+(hint?'<p class="tfWait">'+hint+'</p>':'')+summary+
      (!revoking?button('confirm',auto?'停止送出或撤回':'清除此答卷','tfLink'):'')+'</section>';
    const actions=auto?(saved?button('page',revoking?'在新頁撤回':'在新頁送出','tfMain')+
      '<div class="tfPair">'+button('retry','立即重試','tfLink')+button('close','返回趕得切','tfLink')+'</div>':
      button('retry','立即重試','tfMain')+button('close','返回趕得切','tfLink')):
      button('retry',revoking?'重新撤回':'送出匿名問卷','tfMain')+button('close','返回趕得切','tfLink');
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
  function open(checkOnly=false){
    if(!el.hidden)return;
    testing=checkOnly===true||checkOnly==='status';
    if(!inFlight&&!testing){load();error='';pendingScreen();if(returned)phase=returned;if(returnedError)error=returnedError;returned=returnedError=''}
    demoLink=screenName==='home';
    origin=document.activeElement;oldY=window.scrollY;
    locked=Array.from(document.querySelectorAll('body>header,body>main')).map(node=>[node,node.getAttribute('aria-hidden'),node.hasAttribute('inert')]);
    locked.forEach(([node])=>{node.setAttribute('inert','');node.setAttribute('aria-hidden','true')});
    document.documentElement.classList.add('trialOpen');el.hidden=false;
    try{history.pushState({intimeSurvey:true},'',location.href);pushed=true}catch{pushed=false}
    if(checkOnly==='status')verify();else if(testing)probe();else{render();schedule(100)}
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
    pushed=false;testing=readOnlyPage;testId++;cancelLookup?.();cancelLookup=null;lookupKey='';schedule()
  }
  window.addEventListener('popstate',()=>{if(!el.hidden)close(true)});
  window.addEventListener('storage',e=>{
    if((e.key!==null&&e.key!==storageKey)||skipReload)return;
    const before=revision,wasPending=hasPending();
    load();updateButtons();
    if(testing&&phase.startsWith('lookup')&&lookupKey!==receipt?.key&&before!==revision&&!el.hidden){
      testId++;cancelLookup?.();cancelLookup=null;phase='lookupchanged';render();return
    }
    if(before===revision||testing)return;
    pageLock=false;
    cancelPending?.();
    if(!el.hidden){
      if(receipt?.done||pendingRemoval()||!receipt)resetForm();
      pendingScreen();if(wasPending&&receipt?.done)phase='thanks';render()
    }
    schedule(2000)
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
    if(phase.startsWith('lookup')){
      [body,actions]=lookupView()
    }else if(phase==='pending'||phase==='revoking'){
      if(inFlight&&!silent){
        const msg=phase==='pending'?'正在確認收件…':'正在確認撤回…';
        body='<div class="tfResult"><div class="tfSymbol">'+icon('RefreshCw',32)+'</div><h2 id="trialTitle" tabindex="-1" role="status">'+msg+'</h2><p>'+(saved?'你可以繼續使用趕得切，連線中斷時會自動重試。':'請保留這個頁面，連線中斷時會自動重試。')+'</p></div>';
        actions=button('close','返回趕得切','tfLink')
      }else [body,actions]=recovery()
    }else if(phase){
      let heading='',copy='',symbol=ic('check');
      if(testing){
        const running=phase==='testing',ready=phase==='ready';
        symbol=running?icon('RefreshCw',32):ready?ic('check'):ic('info');
        heading=running?'正在測試問卷連線…':ready?'可以直接提交':'暫時未能連上收件服務';
        copy=running?'正在檢查這部手機能否收到回覆，不會提交答卷。':
          ready?'收件服務已回覆。這次只測試連線，沒有增加問卷份數。':'可切換 Wi-Fi 或流動數據再試。已按送出的答卷會在原瀏覽器等候重試。';
        if(!running&&!ready)copy='<span data-net-hint>正在核對收件服務…</span>';
        actions=running?button('close','返回趕得切','tfLink'):
          (ready?'':button('test','再測一次','tfMain'))+button('survey','前往問卷',ready?'tfMain':'tfLink')
      }else if(phase==='unverified'){
        symbol=ic('info');heading='請返回原問卷頁面';
        copy='這個分頁沒有相符的收據，無法核對提交結果。請在原來的微信頁面查看，暫時不用重填。';
        actions=button('close','返回趕得切','tfMain')
      }else if(phase==='stored'||phase==='thanks'){
        const stored=phase==='stored',repeat=receipt?.result==='duplicate'||receipt?.result==='existing';
        if(stored){
          heading='本機已保存收據';symbol=ic('info');
          copy='這是上次交卷的收據。你可以向後台核對這份答卷是否仍在統計內，無需再次送出。'
        }else if(repeat){
          heading='這份答卷已收過';
          copy='後台已經有這份答卷，保留首次收到的選項。這次沒有增加問卷份數。'
        }else{
          heading='已收到你的回饋';
          copy='謝謝你試用「趕得切」。這份問卷已計入統計。'+(saved?'可在同一瀏覽器核對或撤回。':'瀏覽器未能長期保存收據，如需撤回請在離開本頁前操作。')
        }
        actions=button('verify','核對收件狀態','tfMain')+
          '<div class="tfPair">'+button('close','返回趕得切','tfLink')+button('confirm','撤回這份答卷','tfLink')+'</div>'
      }else if(phase==='confirm'){
        symbol=ic('info');
        heading=hasPending()?'停止送出並撤回？':'要撤回答卷嗎？';
        copy=hasPending()?'確認後會清除本機答案，並在連線後撤回已送達的問卷。':'確認後，這份答卷會從後台刪除，不再計入統計。手機上的日程不受影響。';
        actions=button('withdraw','確認撤回','tfMain tfDelete')+button('cancel','保留答卷','tfLink')
      }else{
        heading='答卷已撤回';copy='這份答卷不會計入統計。你可以關閉問卷，繼續使用趕得切。';
        actions=button('close','返回趕得切','tfMain')+button('restart','重新填寫','tfLink')
      }
      body='<div class="tfResult"><div class="tfSymbol">'+symbol+'</div><h2 tabindex="-1" role="status" id="trialTitle">'+heading+'</h2><p>'+copy+'</p></div>';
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
      const next=inFlight?'正在送出…':last?'送出匿名問卷':'下一步 '+icon('ArrowRight',17);
      actions=(last?'<p class="tfConsent">送出即同意回饋用於改善產品及參賽研究。連線中斷時會暫存並自動重試，可撤回。</p>':'')+'<div class="tfNav"><button type="button" data-feedback="'+(step?'back':'close')+'" class="tfPrev"'+outgoing+'>'+(step?'上一步':'稍後再填')+'</button><button type="button" data-feedback="next" class="tfMain"'+outgoing+'>'+next+'</button></div>';
    }
    el.innerHTML='<div class="tfPanel" data-step="'+(phase?'result':step)+'"><div class="tfTop"><div class="tfBar"><strong>'+icon('MessageSquareText',19)+'試用回饋</strong>'+count+closeBtn+'</div>'+progress+'</div><div class="tfBody">'+body+'</div><div class="tfFoot">'+notice+actions+'</div></div>';
    paintRetry();
    if(get('[data-net-hint]'))inspectLink(testing);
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
  function advance(){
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
    transmit('answer');
  }
  // Only the expected acknowledgement for this operation can change the receipt.
  // Both POSTs have the same body key. A native form can succeed even when
  // the host web view refuses to let JavaScript read a cross-origin response.
  const codes={check:{ready:200},status:{counted:200,imported:200,absent:200,cancelled:200},
    answer:{recorded:200,duplicate:200,existing:409,revoked:410},withdraw:{withdrawn:200}};
  function formDelivery(body,op,done,failed){
    const attempt=randomKey().slice(0,32);
    const frame=document.createElement('iframe');
    frame.hidden=true;frame.style.display='none';frame.tabIndex=-1;
    frame.setAttribute('aria-hidden','true');
    frame.setAttribute('sandbox','allow-forms allow-same-origin');
    frame.referrerPolicy='origin';
    let posted=false;
    frame.onload=()=>{
      try{
        const u=new URL(frame.contentWindow.location.href);
        if(!posted){
          if(u.href!=='about:srcdoc')return;
          posted=true;
          const doc=frame.contentDocument;
          const form=doc.createElement('form');
          form.method='POST';form.action=target.replace('/api/respond','/api/submit');
          for(const [name,value] of [['attempt',attempt],['packet',body]]){
            const field=doc.createElement('input');
            field.type='hidden';field.name=name;field.value=value;form.appendChild(field)
          }
          doc.body.appendChild(form);form.submit();return
        }
        const code=u.hash.slice(34);
        if(u.origin===location.origin&&u.pathname==='/intime-hk/receipt.html'&&!u.search&&
          u.hash==='#'+attempt+'.'+code&&Object.hasOwnProperty.call(codes[op],code)&&
          frame.contentDocument.querySelector('meta[name="intime-receipt"]')?.content===String(survey.version)){
          done(code);return
        }
      }catch{}
      failed()
    };
    frame.onerror=failed;
    // Origin only. The top page, including its fragment, is never a referrer.
    frame.srcdoc='<!doctype html><html><head><meta name="referrer" content="origin"></head><body></body></html>';
    document.body.appendChild(frame);
    return ()=>{frame.onload=frame.onerror=null;frame.remove()}
  }
  function send(payload,bind){
    const op=payload.op,body=JSON.stringify(payload);
    return new Promise((resolve,reject)=>{
      const controller=typeof AbortController==='function'?new AbortController():null;
      let complete=false,directFailed=false,posted=false,formFailed=false,release,hedge,xhr;
      const limit=setTimeout(()=>finish(),7600);
      function finish(code){
        if(complete)return;
        complete=true;clearTimeout(limit);clearTimeout(hedge);
        release?.();controller?.abort();xhr?.abort();
        if(code)resolve(code);else reject(Error('unconfirmed'))
      }
      function formError(){formFailed=true;if(directFailed)finish()}
      function startForm(){
        if(complete||posted)return;
        posted=true;
        try{release=formDelivery(body,op,finish,formError)}catch{formError()}
      }
      function directError(){
        if(complete)return;
        directFailed=true;
        if(formFailed)finish();else startForm()
      }
      function read(status,result){
        if(result?.version===survey.version&&typeof result.code==='string'&&
          Object.hasOwnProperty.call(codes[op],result.code)&&codes[op][result.code]===status)finish(result.code);
        else directError()
      }
      if(bind)bind(()=>finish());
      hedge=setTimeout(startForm,1300);
      try{
        if(typeof fetch==='function'){
          fetch(target,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
            headers:{'Content-Type':'text/plain;charset=UTF-8'},body,signal:controller?.signal,cache:'no-store',keepalive:true})
            .then(async response=>read(response.status,await response.json())).catch(directError);
        }else{
          xhr=new XMLHttpRequest();
          xhr.open('POST',target,true);xhr.timeout=7200;xhr.withCredentials=false;
          xhr.setRequestHeader('Content-Type','text/plain;charset=UTF-8');
          xhr.onerror=xhr.ontimeout=directError;
          xhr.onload=()=>{try{read(xhr.status,JSON.parse(xhr.responseText))}catch{directError()}};
          xhr.send(body)
        }
      }catch{directError()}
    })
  }
  const readOnlyPage=location.hash==='#verify';
  let silent=false,cancelPending=null,testing=readOnlyPage||location.hash==='#delivery-test',testId=0;
  // Open a real browser document only on a deliberate tap. A bound one-time
  // attempt identifies the redirect; choice values and the key are POST-only.
  let returned='',returnedError='',pageLock=false;
  function standalone(){
    if(pageLock||!saved||!retryable()||testing)return;
    const stamp=revision;
    load();
    if(stamp!==revision||!saved||!retryable()){pendingScreen();render();schedule();return}
    cancelPending?.();clearTimeout(retryTimer);
    const op=pendingRemoval()?'withdraw':'answer';
    const packet={version:survey.version,op,key:receipt.key};
    if(op==='answer'){packet.answers=receipt.answers;packet.detail=1}
    const attempt=randomKey().slice(0,32);
    const pass={attempt,op,expires:Date.now()+10*60000};
    store({...receipt,pass});
    if(!saved){render();schedule();return}
    try{
      pageLock=attempt;
      sendWindow(packet,attempt);
      const option=get('[data-feedback="page"]');if(option)option.disabled=true;
      setHint('正在等候收件頁回覆。如新頁未能開啟，請留在這裏，切換網絡後會自動重試。')
    }catch{setHint('未能開啟新頁。請留在這裏，切換網絡後會自動重試。')}
    finally{
      setTimeout(()=>{if(pageLock!==attempt)return;pageLock=false;const option=get('[data-feedback="page"]');if(option)option.disabled=false},3500);
      schedule(12000)
    }
  }
  function sendWindow(packet,attempt){
    const form=document.createElement('form');
    form.action=target.replace('/api/respond','/api/submit');
    form.method='post';form.target='_blank';form.rel='noopener';form.hidden=true;
    for(const [name,value] of [['view','page'],['attempt',attempt],['packet',JSON.stringify(packet)]]){
      const field=document.createElement('input');
      field.type='hidden';field.name=name;field.value=value;form.appendChild(field)
    }
    document.body.appendChild(form);
    const meta=document.querySelector('meta[name="referrer"]'),prior=meta?.content;
    try{
      // Safari sends Origin: null for a non-CORS form under no-referrer.
      // Apply origin only to this one navigation to our fixed receiver.
      if(meta)meta.content='origin';
      form.submit();
    }finally{
      if(meta)meta.content=prior;
      form.remove()
    }
  }
  function takeReturn(){
    const match=/^#delivery\.([a-f0-9]{32})\.([a-z]+)$/.exec(location.hash);
    if(!match)return;
    try{history.replaceState(null,'',location.pathname+location.search+'#feedback')}catch{}
    const pass=receipt?.pass,code=match[2],op=pendingRemoval()?'withdraw':'answer';
    if(receipt?.done)return;
    // Never infer success from a page load or from an unrelated URL.
    if(!retryable()||pass?.attempt!==match[1]||pass.op!==op||!Number.isFinite(pass.expires)||pass.expires<=Date.now()){
      if(!retryable())returned='unverified';
      return
    }
    if(!Object.hasOwnProperty.call(codes[op],code)){
      returnedError='收件頁仍未確認，請稍後再試。';return
    }
    if(code==='withdrawn'||code==='revoked'){
      store(null);resetForm();returned='removed'
    }else{
      store({key:receipt.key,done:true,result:code});resetForm();returned='thanks';
      if(code==='existing')returnedError='已保留先前的選項，同一份答卷只計一次。'
    }
  }
  let diagRun=0,lastCheck=0,lastResult='',lastKey='';
  const firstHint=()=>saved?'本頁會自動重試。若已關閉，請於 7 天內用同一瀏覽器再打開，無需重填。':
    tabOnly?'請保留這個分頁。網絡恢復後會自動重試，關閉分頁後可能無法找回。':
    '瀏覽器無法保存，請保留此頁。網絡恢復後會自動重試。';
  function setHint(message){
    const line=get('[data-net-hint]');
    if(line)line.textContent=message
  }
  async function inspectLink(forTest=false){
    if(!forTest&&(!retryable()||el.hidden||pageLock||phase==='confirm'))return;
    if(!forTest&&lastKey===receipt.key&&Date.now()-lastCheck<25000){
      if(lastResult)setHint(lastResult);return
    }
    const run=++diagRun,stamp=revision;
    if(!forTest){lastKey=receipt.key;lastCheck=Date.now();lastResult=''}
    // No answer, receipt, image or identifier is attached to either read.
    async function getStatus(url,local){
      const ctrl=typeof AbortController==='function'?new AbortController():null;
      let clock;
      try{
        const late=new Promise(resolve=>{clock=setTimeout(()=>{ctrl?.abort();resolve('timeout')},5500)});
        const request=fetch(url,{method:'GET',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
          redirect:'error',signal:ctrl?.signal,mode:local?'same-origin':'cors'}).then(async r=>{
          if(local)return r.ok&&(await r.text()).includes('name="intime-receipt"')?'ready':'unexpected';
          const data=await r.json().catch(()=>null);
          if(r.ok&&data?.version===survey.version&&data.code==='ready')return 'ready';
          if(data?.code==='unavailable')return 'busy';
          return 'unexpected'
        });
        return await Promise.race([request,late])
      }catch{return 'offline'}finally{clearTimeout(clock)}
    }
    const [site,service]=await Promise.all([getStatus('./receipt.html',true),getStatus(target,false)]);
    if(run!==diagRun||el.hidden||pageLock||stamp!==revision||forTest!==testing)return;
    let result;
    if(service==='ready')result=forTest?'可以連到收件頁，但提交測試未成功。':'收件服務在線，但未收到提交確認。'+(saved?'可點下方按鈕，在新頁繼續。':'請保留此頁，稍後會自動重試。');
    else if(service==='busy')result='收件服務暫時繁忙，請稍後再試。';
    else if(service==='unexpected')result='收件頁沒有傳回有效回覆，請切換網絡再試。';
    else if(site==='ready')result='可連上趕得切，但未能連上收件服務。請切換 Wi-Fi 或流動數據再試。';
    else result='暫時無法確認網絡連線。請檢查網絡，然後再試。';
    if(!forTest){
      if(!retryable()||phase==='confirm')return;
      lastResult=result;
    }
    setHint(result)
  }
  // The receipt lookup never replays a submission or includes any choices.
  let lookupKey='',cancelLookup=null;
  function verify(){
    if(inFlight)return;
    cancelLookup?.();cancelLookup=null;
    testing=true;clearTimeout(retryTimer);error='';
    const id=++testId;
    load();updateButtons();
    lookupKey=validKey(receipt)?receipt.key:'';
    if(!lookupKey){phase='lookuplocal';render();return}
    phase='lookupwait';render();
    const finish=code=>{
      if(id!==testId||el.hidden||phase!=='lookupwait')return;
      cancelLookup=null;load();
      phase=receipt?.key===lookupKey?'lookup'+code:'lookupchanged';
      render()
    };
    send({op:'status',version:survey.version,key:lookupKey},cancel=>{cancelLookup=cancel})
      .then(code=>finish(code),()=>finish('offline'))
  }
  function lookupWindow(){
    load();
    if(!lookupKey||receipt?.key!==lookupKey){phase='lookupchanged';render();return}
    try{
      sendWindow({op:'status',version:survey.version,key:lookupKey},randomKey().slice(0,32));
      warn('請在新頁查看核對結果。核對不會增加問卷份數。')
    }catch{warn('未能開啟新頁，請在此頁再核對。')}
  }
  function lookupView(){
    const found=phase==='lookupcounted'||phase==='lookupimported';
    const waiting=phase==='lookupwait';
    const texts={
      lookupwait:['正在核對收件…','只會使用本機的匿名收據，不會重新送出答案。'],
      lookupcounted:['已核實，答卷已計入統計','後台找到了與本機收據相符的答卷。首次收件方式為直接送出，同一份只計一次。'],
      lookupimported:['已核實，答卷已計入統計','後台找到了相符的答卷。首次收件方式為匯入，之後再送出也只計一次。'],
      lookupcancelled:['這份答卷已撤回','後台已確認撤回，這份答卷目前沒有計入統計。'],
      lookupabsent:['未找到相符的答卷','收件服務已回覆，目前沒有與這張收據相符的答卷。如剛剛送出，請稍後再核對。'],
      lookuplocal:['此處沒有收據','請用填寫問卷時的手機和瀏覽器開啟。若當時用微信掃碼，請回到同一部手機的微信核對。'],
      lookupchanged:['本機收據已變更','請再次核對最新的收據。'],
      lookupoffline:['暫時無法核實','未能收到後台回覆。可在新頁核對，或切換網絡再試。']
    };
    const [heading,copy]=texts[phase]||texts.lookupoffline;
    const symbol=waiting?icon('RefreshCw',32):found?ic('check'):ic('info');
    const close=button('close','返回趕得切',found||phase==='lookuplocal'?'tfMain':'tfLink');
    const page=waiting||phase==='lookupoffline'?button('verifyPage','在新頁核對',waiting?'tfLink':'tfMain'):'';
    const again=found||waiting||phase==='lookuplocal'?'':button('verify','再核對一次',page?'tfLink':'tfMain');
    const body='<div class="tfResult"><div class="tfSymbol">'+symbol+'</div><h2 tabindex="-1" role="status" id="trialTitle">'+heading+'</h2><p>'+copy+'</p>'+
      (found?'<p class="tfWait">本次核對不會送出或更改答案。</p>':'')+'</div>';
    return [body,page+again+close]
  }
  function probe(){
    phase='testing';error='';render();
    const id=++testId;
    const finish=ok=>{
      if(id!==testId||el.hidden||phase!=='testing')return;
      phase=ok?'ready':'unavailable';render()
    };
    send({version:survey.version,op:'check'}).then(()=>finish(true),()=>finish(false))
  }
  function paintRetry(){
    const btn=get('[data-feedback="retry"]');
    if(!btn||!retryable())return;
    btn.disabled=inFlight;
    btn.textContent=inFlight?'正在重試…':'立即重試';
    btn.setAttribute('aria-busy',String(inFlight))
  }
  function schedule(delay){
    clearTimeout(retryTimer);
    if(testing||inFlight||(!el.hidden&&phase==='confirm')||!retryable())return;
    const waits=[12000,35000,90000,180000,300000];
    retryTimer=setTimeout(()=>{
      if(document.visibilityState==='hidden'||inFlight||testing||(!el.hidden&&phase==='confirm'))return;
      load();updateButtons();
      if(retryable())transmit(pendingRemoval()?'withdraw':'answer',true);
      else if(!el.hidden){pendingScreen();render()}
    },delay??waits[Math.max(0,Math.min(attempts-1,waits.length-1))])
  }
  function resume(){
    if(document.visibilityState==='hidden'||testing||inFlight||(!el.hidden&&phase==='confirm'))return;
    const before=revision;
    load();updateButtons();
    if(before!==revision&&!el.hidden){pendingScreen();render()}
    if(retryable())schedule(250)
  }
  function reconnected(){lastCheck=0;resume()}
  window.addEventListener('online',reconnected);
  navigator.connection?.addEventListener?.('change',reconnected);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',resume);
  async function transmit(op,background=false){
    if(inFlight||testing)return;
    const removing=op==='withdraw';
    const before=revision;
    load();
    if(before!==revision||(background&&!retryable())||(!removing&&(receipt?.done||pendingRemoval()))){
      pendingScreen();render();schedule();return
    }
    if(removing&&!receipt){resetForm();phase='removed';render();return}
    const answers=hasPending()?receipt.answers:answerList();
    if(!removing&&!valid(answers)){error='請核對答案後再送出。';render();return}
    let key=receipt?.key;
    if(!key){
      try{key=randomKey()}catch{error='目前無法建立匿名收據。請用手機瀏覽器開啟。';render(true);return}
    }
    clearTimeout(retryTimer);
    if(removing&&!pendingRemoval())pageLock=false;
    if(!background&&!retryable()){
      // Persist the user's intent before any I/O. A queued removal replaces
      // the answers immediately, even if the device is offline.
      const day=hkDay(),until=Date.now()+week;
      store(removing?{key,done:false,revoke:true,day,until}:{key,done:false,auto:true,answers,day,until});
      attempts=0;clearDraft()
    }else if(removing&&!pendingRemoval()){
      store({key,done:false,revoke:true,day:hkDay(),until:Date.now()+week});attempts=0
    }
    if(removing)resetForm();else clearDraft();
    const payload={version:survey.version,op,key};
    if(!removing){payload.answers=answers;payload.detail=1}
    phase=removing?'revoking':'pending';
    const stamp=revision;
    inFlight=true;silent=background;error='';
    if(!silent)render();else paintRetry();
    let confirmed=false,cancelled=false;
    const slow=setTimeout(()=>{
      if(!silent&&stamp===revision){silent=true;render()}
    },2700);
    try{
      const code=await send(payload,cancel=>{cancelPending=()=>{
        cancelled=true;inFlight=silent=false;cancelPending=null;clearTimeout(slow);cancel()
      }});
      if(cancelled)return;
      load();
      if(stamp!==revision)return;
      confirmed=true;
      if(code==='withdrawn'||code==='revoked'){
        store(null);resetForm();phase='removed'
      }else{
        store({key,done:true,result:code});resetForm();phase='thanks';
        if(code==='existing')error='此瀏覽器已有一份答卷。已保留先前提交的選項，未重複計算。'
      }
    }catch{
      if(!cancelled&&stamp===revision)attempts++;
    }finally{
      if(cancelled)return;
      cancelPending=null;clearTimeout(slow);
      const changed=stamp!==revision&&!confirmed;
      inFlight=silent=false;
      if(changed)pendingScreen();
      if(confirmed||changed||!background)render();else paintRetry();
      if(confirmed){attempts=0;lastResult='';lastKey=''}
      else if(background&&!changed)inspectLink();
      schedule()
    }
  }
  el.addEventListener('click',event=>{
    const control=event.target.closest('[data-feedback]');
    if(!control||control.disabled)return;
    const action=control.dataset.feedback;
    if(action==='close'){close();return}
    if(action==='verify'){verify();return}
    if(action==='verifyPage'){lookupWindow();return}
    if(action==='test'){probe();return}
    if(action==='survey'){
      testing=false;
      try{history.replaceState(history.state,'','#feedback')}catch{}
      load();pendingScreen();render();schedule(50);return
    }
    if(action==='page'){standalone();return}
    if(action==='confirm'&&silent){cancelPending?.()}
    if(inFlight)return;
    if(action==='demo'&&screenName==='home'){close();trial('tickets');return}
    if(action==='next'){advance();return}
    if(action==='retry'){lastCheck=0;transmit(pendingRemoval()?'withdraw':'answer');return}
    if(action==='withdraw'){transmit('withdraw');return}
    if(action==='back'&&step>0){step--;saveDraft()}
    if(action==='confirm'){clearTimeout(retryTimer);phase='confirm'}
    if(action==='cancel'){pendingScreen();schedule()}
    if(action==='restart')phase='';
    error='';render()
  });
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(e.key!=='Tab')return;
    const controls=[...el.querySelectorAll('button:not(:disabled), input:not(:disabled), summary')].filter(x=>x.type!=='radio'||x.checked||(!x.closest('fieldset').querySelector('input:checked')&&x.value==='0'));
    if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1]?.focus()}
    else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus()}
  });
  if(!testing){load();takeReturn();schedule(500)}
  return {entry,open,check:()=>open(true),verify:()=>open('status'),updateButtons,active:()=>!el.hidden};
})();
