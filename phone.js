'use strict';
const $=id=>document.getElementById(id),main=$('app'),dialog=$('modal');
const wxWeb=/MicroMessenger/i.test(navigator.userAgent);
// Keep the home screen and review actions usable in WebViews without native <dialog>.
if(typeof dialog.showModal!=='function'||typeof dialog.close!=='function'){
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.classList.add('legacyModal');
 if(!('open' in dialog))Object.defineProperty(dialog,'open',{get(){return this.hasAttribute('open')}});
 dialog.showModal=()=>{dialog.setAttribute('open','');document.body.classList.add('modalOpen')};
 dialog.close=()=>{dialog.removeAttribute('open');document.body.classList.remove('modalOpen')};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dialog.open)dialog.close()});
}
const icons={
 arrow:'M5 12h14m-6-6 6 6-6 6',
 camera:'M3 8Q3 6 5 6H8L10 3H14L16 6H19Q21 6 21 8V18Q21 20 19 20H5Q3 20 3 18Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 album:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3 M3 17l6-6 4 4 3-3 5 5 M18 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 paste:'M8 5H6Q4 5 4 7V20Q4 21 6 21H18Q20 21 20 19V7Q20 5 18 5H16M8 3h8v4H8zM8 12h8M8 16h5',
 globe:'M22 12A10 10 0 1 1 2 12 10 10 0 1 1 22 12M2 12h20M12 2C7 7 7 17 12 22C17 17 17 7 12 2',
 lock:'M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10M7 10V7a5 5 0 1 1 10 0v3M12 14v3',
 info:'M22 12A10 10 0 1 1 2 12 10 10 0 1 1 22 12 M12 11v6M12 7v.2',
 scan:'M3 8V5Q3 3 5 3H8M16 3H19Q21 3 21 5V8M3 16V19Q3 21 5 21H8M16 21H19Q21 21 21 19V16M2 12h20M8 8h8M8 16h8',
 cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4M17 3v4M3 10h18M12 13v5M9.5 15.5h5',
 close:'M6 6l12 12M6 18L18 6',plus:'M4 12h16M12 4v16',check:'M4 12l5 5 11-11',edit:'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
 download:'M12 3v12M6 10l6 6 6-6M4 16v3q0 2 2 2h12q2 0 2-2v-3',share:'M12 15V3M7 8l5-5 5 5M7 10H4v11h16V10h-3'
};
const ic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
const btn=(action,txt,cls='',i='')=>`<button type="button" data-do="${action}" data-i="${i}" class="${cls}">${txt}</button>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const langs={tra:'繁體中文',sim:'简体中文',eng:'English'};
const samples=[['school','tra','家長群組 · 微信','哪天交回條？哪天集合？'],['meeting','eng','項目團隊 · WhatsApp','設計會議幾點開始？'],['team','sim','球隊通知 · 微信','週六去哪裡練球？']];
let screenName='',lang='tra',userLang='tra',timer,session=0,source=null,crop=null,preview='',raw='',conf=100,events=[],warnings=[],sample='',err='',sourceName='',handoff='',proposed=false;
let scene='',mode='',group='',notes=[],plan=null,privateVisit=false,dirty=false,returnList=false,expanded=new Set(),inputKind='',sourceText='',noticeTag='',scanningExample=false;
let completed=[],missing='',stepsFor=()=>[],receiptSample=false;
const icon=(k,s=20,w=1.9)=>`<svg width="${s}" height="${s}" style="width:${s}px;height:${s}px" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${UIIcons[k]||''}</svg>`;
const trialButton=document.querySelector('.trialHeader');
if(trialButton){if(location.protocol==='file:')trialButton.remove();else trialButton.innerHTML=icon('MessageSquareText',16)+'試用回饋'}
document.querySelector('.guide').innerHTML=icon('CircleHelp',18)+'使用說明';
function modal(title,body){
 if(dialog.open)dialog.close();dialog.innerHTML=`<div class="heading"><h2 id="mTitle" tabindex="-1">${esc(title)}</h2><button aria-label="關閉" data-do="close">${ic('close')}</button></div>${body}`;
 dialog.showModal();dialog.scrollTop=0;$('mTitle').focus({preventScroll:true})
}
function toast(text){$('toast').textContent=text;$('toast').className='open';clearTimeout(timer);timer=setTimeout(()=>$('toast').className='',2800)}
function page(name,html,noScroll=false){screenName=name;document.body.dataset.view=name;main.innerHTML=html;TrialFeedback.updateButtons();if(!noScroll){window.scrollTo(0,0);const first=main.querySelector('h1');if(first){first.tabIndex=-1;first.focus({preventScroll:true})}}}
function clearData(keepInput=false){
 clearTimeout(timer);$('toast').className='';$('toast').textContent='';
 completed=[];missing='';stepsFor=()=>[];receiptSample=false;
 session++;stopScan(keepInput);failedImage=null;lastIssue='';fastMode=false;rescanPending=false;scene=mode=group=inputKind=sourceText=noticeTag='';scanningExample=privateVisit=dirty=false;expanded.clear();notes=[];plan=null;if(source)source.width=source.height=1;source=null;crop=null;
 timingRef=null;fromPanels=false;preview=sample=err=raw=sourceName=handoff='';conf=100;events=[];warnings=[];proposed=false;
 if(!keepInput)$('cameraFile').value=$('albumFile').value='';dialog.close();dialog.replaceChildren()
}


function topic(x){
 return btn('scenario',`<span class="glyph">${icon(x.icon,24,1.8)}</span><span class="topicText"><strong>${esc(x.name)}</strong><span>${esc(x.ask)}</span></span>${icon('ChevronRight',18)}`,'topic sample',x.id)
}
function receiptLink(){
 return btn('receipt',`<span class="mailIcon">${icon('ListChecks',23)}</span><span><b>試試報名確認信</b><small>報名已完成，還要做甚麼？</small></span>${icon('ArrowRight',19)}`,'mailDemo')
}
function receiptDemo(){trial('contest',Scenarios.receipt(today()),true)}
// A shared link opens a public preview first. Never download or submit from a URL.
let sharedPlan=null,arrivedWith='';
function keepPlan(){try{history.replaceState(null,'',location.pathname+location.search+arrivedWith)}catch{}dialog.close()}
function leavePlan(){
 if(location.hash.startsWith('#plan=')){
   try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 }
 sharedPlan=null;arrivedWith=''
}
const publicName=()=>sharedPlan?(sharedPlan.sample?'【示範】':'')+sharedPlan.title:'';
function sharedPreview(){
 arrivedWith=location.hash;
 const invite=InTimeInvite.parse(arrivedWith);
 clearData();
 if(!invite){page('invite','<section class="narrow invite"><h1>無法讀取這份日程</h1><p>連結可能缺少部分內容。請向分享者索取完整連結，或貼上正式公告文字分析。</p>'+btn('reset','回趕得切首頁','solid wide')+'</section>');return}
 sharedPlan=invite;
 const {labels,version,a,b,lead,sample}=invite;
 const now=InTimeInvite.hk();
 const lines=[a,b].map((stamp,i)=>'<div class="inviteTime"><span>'+esc(labels[i+1])+(stamp<=now?' · 已過':'')+'</span><b>'+esc(fmtDate(stamp.slice(0,10)))+' '+stamp.slice(11)+'</b></div>').join('');
 const old=version>1?'<p class="warn">這是更新版，舊日曆不會自動更改。如已儲存，請核對並修改原來的日程，避免重複加入。</p>':'';
 const start=btn('usePlan',esc(labels[3]),'solid wide','start');
 const done=btn('usePlan',esc(labels[4]),a<=now?'solid wide':'outline wide','done');
 page('invite','<section class="narrow invite"><div class="shareLine">'+icon('CalendarDays',19)+'<b>分享日程 · 第 '+version+' 版</b></div><h1>'+esc(publicName())+'</h1>'+
 '<p class="intro">'+(sample?'虛構範例，只供體驗。':'內容由分享者提供，未經平台認證。')+'請對照正式公告及香港時間。</p>'+
 '<div class="inviteDates">'+lines+(lead?'<p>取號需 '+lead+' 個工作日，交件時須提供參賽編號。</p>':'')+'</div>'+old+
 (b<=now?'<p class="warn">這份日程的兩個時間均已過，請向主辦方查詢。</p>':
 '<h2>想設定哪些提醒？</h2><div class="stack">'+(a<=now?done+btn('usePlan','查看兩個時間','outline wide','start'):start+done)+'</div><p class="hint">下一步可編輯和取消勾選。確認後才可匯出。</p>')+
 btn('reset','回趕得切首頁','subtle wide')+'</section>')
}
function usePlan(state){
 if(!sharedPlan)return;
 const {a,b,kind,lead}=sharedPlan;
 const done=state==='done';
 raw=InTimeInvite.notice(sharedPlan,done);sourceName=publicName();inputKind='shared';mode='text';
 analyze();
 const promised=done?[b]:[a,b];
 const actual=events.filter(e=>!e.isEarly).map(e=>e.date+'T'+e.time).sort();
 if(actual.join(',')!==promised.join(',')){
    for(const e of events)e.selected=false;
    warnings.push('未能逐一對應分享時間，請先對照原公告並核對各項日期。')
 }else{
    if(done&&kind==='tickets'){
      const show=events.find(e=>e.role==='show');
      if(show&&!show.warning&&b>InTimeInvite.hk())show.selected=true;
    }
    if(lead&&!done&&!plan&&a>InTimeInvite.hk())warnings.push('取號需 '+lead+' 個工作日，請自行預留時間。')
 }
 review()
}
function sharedText(){
 const {version,sample}=sharedPlan;
 return '<section class="shareOrigin"><div class="shareLine">'+icon('CalendarDays',17)+'<b>'+esc(publicName())+' · 第 '+version+' 版</b></div><p>'+
   (sample?'模擬通知，只供體驗。':'分享者提供，請對照正式公告。')+(version>1?'本版不會改動原有日程。':'')+
   '匯出時會附上活動名稱。</p><details class="transcript"><summary>查看分享日期</summary><p>'+esc(raw)+'</p></details></section>'
}
function changePlan(){
 if(!dirty){sharedPreview();return}
 modal('重新選擇提醒？','<p>重新選擇會取代本頁的修改，已儲存的日程不受影響。</p><div class="bottom">'+btn('close','繼續核對','outline')+btn('showPlan','重新選擇','solid')+'</div>')
}

function home(){
 leavePlan();clearData();lang=userLang;returnList=false;
 page('home',`<section class="hero">
  <img src="./art.svg" class="graphic" alt="">
  <div class="lead"><h1>拍下通知<em>加入日曆</em></h1><p>支援微信、WhatsApp 截圖、電郵及紙本通告。</p></div>
  <div class="controls"><div class="flex">
  ${btn('album',icon('Images',22)+'選擇截圖','action')}${btn('camera',icon('Camera',21)+'拍照','action alt')}</div>
  <div class="under">${btn('paste',icon('ClipboardPaste',17)+'貼上文字')}${btn('lang',icon('Languages',18)+langs[lang]+icon('ChevronDown',14))}</div></div>
 </section>
 <p class="privacy">${icon('LockKeyhole',15)}免登入，圖片及文字只在本機分析。</p>
 <section class="samples"><div class="sectionHead"><h2>試用情境</h2>${btn('quick','文字快試'+icon('ArrowRight',17),'quick')}</div>
 ${receiptLink()}
 <div class="list">${Scenarios.list.slice(0,3).map(topic).join('')}${btn('catalog','查看全部 8 個情境'+icon('ChevronRight',18),'all')}</div></section>
 ${wxWeb?'<div class="wxGuide">'+btn('wxHelp',icon('CircleHelp',17)+'微信內選相或儲存有困難？','wxLink')+'</div>':''}
 ${TrialFeedback.entry()}
 <div class="support">${btn('help',icon('MessageSquareText',18)+'如何從群組加到日曆？'+icon('ChevronRight',18),'faq')}</div>
 ${location.protocol==='https:'||location.protocol==='http:'?'<a class="hostLink" href="./host/">'+icon('CalendarClock',18)+'主辦方工具 · 製作分享日程'+icon('ChevronRight',16)+'</a>':''}
 <footer>${btn('legacy','試掃中英文截圖','subtle')}${btn('privacy',icon('ShieldCheck',16)+'辨識與私隱','subtle')}</footer>`)
}
function nav(title,right,go='leave'){
 return `<div class="subnav">${btn(go,icon('ArrowLeft',19)+'返回','navBack')}<h1>${esc(title)}</h1>${right||'<span></span>'}</div>`
}
function catalog(){
 clearData();lang=userLang;returnList=true;
 page('catalog',`<div class="narrow">${nav('全部 8 個情境',btn('quick','文字快試','quick'),'reset')}<p class="guideLine">點選模擬通知，試改時間或辨識截圖。</p>
 <section class="list catalogue">${Scenarios.list.map(topic).join('')}</section>
 <div class="support">${btn('legacy',icon('ScanText',18)+'試掃繁體、簡體和英文截圖'+icon('ChevronRight',16),'faq')}</div>
 <div class="bottomNav">${btn('reset',icon('Images',18)+'使用自己的通知','outline wide')}</div></div>`)
}
function wxHelp(){
 const entry=new URL('./',location.href);
 entry.search='';entry.hash='';
 const link=/^https?:$/.test(entry.protocol)?'<label class="field">公開網址<input id="wxURL" readonly value="'+esc(entry.href)+'"></label><div class="bottom">'+btn('copyURL','複製網址','outline')+btn('close','繼續試用','solid')+'</div>':btn('close','繼續試用','solid wide');
 modal('微信內使用',`<p>這個網頁可直接使用，開啟和辨識均毋須帳戶。想先體驗，可點首頁的「客戶改期」。</p><p>如未能辨識，可先把相片截圖，或改用貼上文字。如果無法選相或下載日曆檔，可按微信右上角的「⋯」，選擇用手機瀏覽器開啟，或複製下方網址到 Safari 或 Chrome。</p><p class="small">新瀏覽器會從首頁開始。圖片及修改不會隨網址帶走，請在新頁重新選圖。也可以留在這裏，貼上通知文字或複製已核對的日程。</p>${link}`);
}
async function copyVisible(id){
 const el=$(id);if(!el)return;
 try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(el.value);toast(id==='wxURL'?'已複製公開網址':'已複製所選日程')}
 catch{el.focus();el.select();el.setSelectionRange(0,el.value.length);let ok=false;try{ok=document.execCommand('copy')}catch{}toast(ok?'已複製':'請長按所選文字，選擇複製。')}
}
function wxCards(){
 const s=picked().map(a=>[a.title,a.date+' '+(a.time||'全天'),a.location,a.alarm!=null&&a.time?'提醒 '+Agenda.alarmAt(a):''].filter(Boolean).join('\n')).join('\n\n');
 modal('所選日程',`<p>以下是香港時間。複製後可在手機日曆手動加入。請在日曆內核對提示。</p><textarea id="wxText" readonly aria-label="所選日程" rows="8">${esc(s)}</textarea><p class="small">只列本次勾選的資料。複製後，內容會存入系統剪貼簿。</p><div class="bottom">${btn('close','返回','outline')}${btn('copyWX','複製日程','solid')}</div>`);
}
function help(){
 modal('從群組通知加入日曆',`<ol><li>先在微信或 WhatsApp 把訊息截圖存到相簿。也可複製文字，或直接拍攝紙本通知。</li><li>選擇繁體、簡體或英文，再按「選擇截圖」。清晰的文字可直接在手機辨識。遇到複雜版面，會連線下載完整字庫。長時間沒有進度可貼上文字。</li><li>已完成的項目會列在待辦事項上方。若判斷有誤，可按「改為待辦」。準備步驟由你選擇加入。</li><li>點日程名稱以勾選，按鉛筆改時間、地點和時長。點鈴鐺調整提醒。</li><li>按「加入日曆」，開啟日曆檔或逐項填入 Google 日曆。請在日曆內再確認儲存和提醒。</li></ol>
 <div class="info">所有時間按香港時間處理。其他時區須先換算。標記完成只影響本次匯出，舊日曆的提醒須自行移除。</div>
 <p>未有相片時可選首頁任一情境，先分析模擬文字，再按「試掃截圖」實際辨識。嫌網絡慢可以只試文字。</p>
 <p>如微信內無法開相機或下載，請先用手機拍照，改在 Safari 或 Chrome 選相。</p>
 <div class="stack">${btn('legacy',icon('ScanText',18)+'試掃三種語言','ghost wide')}${btn('privacy','資料與權限','outline wide')}</div>`)
}
function legacy(){
 modal('試掃中英文截圖',`<p>以下為模擬對話，會在裝置上實際辨識。讀不清的圖片可能需要下載完整字庫。</p>
 <div class="stack">${samples.map(([key,l,a,t],i)=>btn('example',`<img width="48" height="67" src="./examples/${key}-small.jpg" alt=""><span>${esc(a)}<small>${esc(t)}</small></span>${icon('ScanText',19)}`,'legacy',i)).join('')}</div>`)
}
function askHome(){
 if(screenName==='home')return;
 if(screenName==='catalog'||screenName==='invite')return home();
 if((scene||sample)&&!dirty)return home();
 modal('重新開始？',`<p>會清除本頁的圖片、文字與修改。已下載的檔案和已儲存的日程不受影響。</p><div class="bottom">${btn('close','取消','outline')}${btn('reset','重新開始','solid')}</div>`)
}
function leave(){
 if(sharedPlan)return changePlan();
 if(dirty||(!scene&&!sample)){
   modal('返回並清除本次資料？',`<p>本次的圖片、通知與修改只存在本頁。返回會清除它們。</p><div class="bottom">${btn('close','繼續核對','outline')}${btn(returnList?'catalog':'reset','確認返回','solid')}</div>`)
 }else if(returnList)catalog();else home()
}
function variationFor(id){return ['client','clinic'].includes(id)?btn('variant',icon('RefreshCw',15)+(id==='client'?'改試兩個可選會議時段':'改試提早報到通知'),'subtle',id):''}
function paste(){
 modal(scene?'修改範例文字':raw?'核對辨識文字':'貼上通知文字',`<p class="muted">保留日期、時間和完成狀態。可貼上整段電郵，請先移除私人資料。${events.length||completed.length?'重新分析將取代本次的手動修改。':''}</p>
 <textarea id="raw" rows="9" maxlength="24000" aria-label="通知文字" placeholder="例如&#10;家長會&#10;2027年1月22日下午3時&#10;地點：學校禮堂">${esc(raw)}</textarea>
 ${scene?variationFor(scene):''}<div class="bottom">${btn('close','取消','outline')}${btn('analyze','分析日程','solid')}</div>`);
 if(!raw)$('raw').focus()
}
function quick(){
 const demo=Scenarios.content('family',today());
 modal('文字快試',`<p class="muted">選擇一段模擬通知。你可以先改時間或地點，然後查看分析結果。</p>
 <label class="field">試用情境<select id="caseType">${Scenarios.list.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
 <textarea id="raw" aria-label="模擬通知" rows="8" maxlength="24000">${esc(demo.text)}</textarea><div id="switchCase"></div>
 <div class="bottom">${btn('close','取消','outline')}${btn('runText','分析日程','solid')}</div>`);
 $('caseType').onchange=()=>{$('raw').value=Scenarios.content($('caseType').value,today()).text;$('switchCase').innerHTML=variationFor($('caseType').value)}
}
function trial(id,text,receipt=false){
 const content=Scenarios.content(id,today());clearData();scene=id;inputKind='demo';raw=(text||content.text).trim();
 receiptSample=receipt;mode='text';dirty=!receipt&&raw!==content.text;sourceName=receipt?'報名確認信':content.name;lang='tra';analyze()
}
function useText(){
 return (sample||scene)&&!crop?btn('instead','改用範例文字分析','ghost wide'):''
}
function useInstead(){
 if(scene){trial(scene,sourceText||Scenarios.content(scene,today()).text,receiptSample);return}
 const id=sample;if(id==='school'){trial('family');return}
 const example=id==='meeting'?'Design review\nFriday, 22 January 2027\n3:00 PM - 4:30 PM\nVenue: Studio 3, Central\nPlease bring the latest draft.':'足球训练\n日期：2027年1月16日\n时间：下午3时至5时\n地点：九龙公园\n请自备球鞋和饮用水。';
 clearData();sample=id;sourceName='模擬對話文字';raw=example;mode='text';analyze()
}

function privacy(){
 modal('圖片與日程由你掌握',`<p>只讀取你這次選取的圖片或貼上的文字。網站不會登入微信或 WhatsApp，也不會上傳原圖或辨識結果。快速辨識使用手機字體，不用另下載字庫。若讀不清，完整辨識會下載相應工具和字庫，手機可快取以供下次使用。圖片和辨識文字不會寫入該快取。</p><p>「重新開始」會清除本頁的圖片及日程。選用 Google 日曆會把該項的標題、時間、地點及你填寫的備註送交 Google。分享和下載的檔案也含日程資料，請自行保管。</p><p>日曆未授權此頁讀取儲存結果。請在手機日曆內確認，避免重複加入。</p><p>「試用回饋」自願填寫，草稿留在此分頁。點送出後，問卷只交回選項和隨機收據，後台按香港日期統計，不會收到相片、通知文字或日程。彙總結果用於改善產品及參賽研究。未確認收件時，答案在本機暫存，7 天內在本頁或同一瀏覽器再次開啟時自動重試。收到確認或過期後再開啟時會清除答案。可在原瀏覽器停止送出並撤回。撤回後保留短期停用記錄以防重交。清除瀏覽器資料會遺失收據和待交答案。</p><p class="small">完整辨識使用 <a href="./lens/NOTICE.txt" target="_blank" rel="noopener">Tesseract OCR 及其語言資料</a>。<a href="./lens/apache-2.0.txt" target="_blank" rel="noopener">Apache 2.0</a> · <a href="./lens/zlib-license.txt" target="_blank" rel="noopener">解壓縮程式授權</a> · <a href="./lucide.txt" target="_blank" rel="noopener">Lucide 圖示</a></p>${btn('close','知道了','solid wide')}`)
}
function language(){
 modal('通知主要用哪種語言？',`<p>選擇圖片中的主要語言，可提高日期及地點的辨識準確度。</p><div class="stack">${Object.keys(langs).map(k=>btn('language',(lang===k?ic('check'):'')+langs[k],lang===k?'ghost':'outline',k)).join('')}</div>${source?'<p class="small">選擇後會重新辨識，取代目前修改。</p>':''}`)
}
let fastMode=false,rescanPending=false,explicitLanguage=false;
const appleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent);
const pasteTip=appleMobile?'如「相片」能選取文字，可長按通知內容複製，再回來貼上。':'也可在微信長按圖片，選「提取文字」後複製貼上。';
let decodeStop=null,slowTimer,failedImage=null,lastIssue='';
function stopScan(keepWarm=false){
 clearTimeout(slowTimer);
 if(decodeStop)decodeStop();
 window.Lens?.cancel(keepWarm)
}
function pickImage(id){
 const input=$(id);input.value='';
 // Do not wait on a promise before invoking the iOS system picker.
 input.click();
}
function busy(){
 clearTimeout(slowTimer);
 page('busy',`<div class="narrow scanner"><div class="stepTitle"><h1>正在讀取通知</h1></div>
 <section class="panel scanPanel">
 <div class="preview"><div class="thumb" id="thumb">${icon('Images',26)}</div>
 <div><h3>${esc(sourceName)}</h3><small>${langs[lang]} · 圖片只在本機處理</small></div></div>
 <div class="proc"><div class="row"><b id="job" role="status">正在打開圖片</b><span id="pct"></span></div>
 <div class="progress" id="meter" role="progressbar" aria-labelledby="job" aria-valuemin="0" aria-valuemax="100"><i id="bar" style="width:2%"></i></div>
 <small id="phaseNote">正在準備適合手機辨識的尺寸。</small></div></section>
 <div id="slowNote" class="info" role="status" hidden></div>
 <div class="stack">${useText()}${btn('scanPaste',icon('ClipboardPaste',18)+'改用貼上文字','ghost wide')}
 ${btn('cancel',rescanPending?'返回快速結果':'取消辨識','outline wide')}</div></div>`);
 progress(.02,{phase:'decode'})
}
function progress(n,detail={}){
 if(!$('bar'))return;
 const phase=detail.phase||'reading';
 const isFile=phase==='assets';
 const val=isFile?(detail.total?Math.floor(100*detail.bytes/detail.total):0):
   phase==='decode'||phase==='start'?0:Math.min(100,Math.round(Math.max(0,n-.4)*100/.6));
 const labels={decode:'正在打開圖片',fast:'正在核對日期和時間',assets:detail.retry?'正在嘗試接續下載':'正在準備完整辨識',loader:'正在載入辨識程式',start:'正在啟動辨識',reading:'正在辨識文字',refine:'正在複核文字',plan:'正在整理日程'};
 const old=$('meter').dataset.phase;
 $('meter').hidden=['start','decode','loader','fast'].includes(phase);
 if(old!==phase){
  clearTimeout(slowTimer);$('slowNote').hidden=true;
  $('meter').dataset.phase=phase;
  const ticket=session;
  slowTimer=setTimeout(()=>{
   if(ticket!==session||!$('slowNote'))return;
   let tip='相片打開較慢，可先把通知截圖。';
   if(phase==='assets'||phase==='loader')tip='相片已讀取。請保持本頁開啟，工具載入後會自動辨識。';
   else if(phase!=='decode')tip='文字較多，請保持畫面開啟。';
   $('slowNote').textContent=tip;$('slowNote').hidden=false
  },3800)
 }
 const heading=isFile&&val===100?'正在核對辨識工具':labels[phase];
 if($('job').textContent!==heading)$('job').textContent=heading;
 let note='正在準備適合手機辨識的尺寸。';
 if(phase==='assets'){
  const mb=b=>(b/1000000).toFixed(2);
  note=detail.bytes===detail.total?'辨識工具已準備好。':`${mb(detail.bytes)} / ${mb(detail.total)} MB · ${detail.retry?'嘗試接續下載。':'只下載工具和字庫。'}`
 }else if(phase==='fast')note='先在手機辨識清晰文字，圖片不會上傳。';
 else if(phase==='loader')note='字庫已準備好，正在啟動手機辨識工具。';
 else if(phase!=='decode'){
  note=detail.compact?'已切換至輕量辨識。請保持畫面開啟。':'圖片會在手機上辨識。完成後可核對文字和時間。'
 }
 $('phaseNote').textContent=note;
 $('bar').style.width=val+'%';$('pct').textContent=$('meter').hidden?'':val+'%';$('meter').setAttribute('aria-valuenow',val)
}
const scanIssues={
 network:['辨識工具未載入','請檢查網絡或切換至 Wi-Fi。相片仍在本頁，可直接重試。'],
 stall:['網絡暫時沒有回應','已自動重試。請換個網絡，再從本頁繼續，無須重新選相。'],
 invalid:['字庫未能通過檢查','網絡傳回的檔案不完整或格式不符。請切換網絡後重試。'],
 loader:['辨識工具未能啟動','請檢查網絡後重試。如微信限制載入，可在手機瀏覽器開啟。'],
 unsupported:['目前的瀏覽器無法辨識相片','可直接貼上文字，或用手機瀏覽器打開本頁再選相。'],
 image:['相片太大或未能讀取','請截取有日期和時間的部分，再選擇該截圖。'],
 decode:['未能開啟相片','請改選 PNG 或 JPEG，或先把相片截圖。'],
 waiting:['相片尚未讀取完成','請先在「相片」開啟原圖，待顯示清晰後重試，或改選截圖。'],
 format:['請選另一張相片','請選擇 30 MB 以內的照片或截圖，例如 PNG 或 JPEG。'],
 init:['手機未能啟動辨識','可重試輕量辨識，或只框選有日期和時間的部分。'],
 timeout:['這張相片辨識較久','可重試輕量辨識，或只框選通知內容，減少要處理的文字。'],
 ocr:['未能辨識這張圖片','請先框選通知範圍，或重試輕量辨識。'],
 blank:['圖片接近空白','請改選有清晰文字的截圖，或重新拍照。'],
 empty:['未讀到清晰文字','請框選有日期和時間的部分，或改選清晰的圖片。'],
 paused:['已暫停辨識','可以繼續使用這張圖片，或直接貼上通知文字。']
};
function errorPage(message,issue='empty'){
 clearTimeout(slowTimer);lastIssue=issue;
 const [title,why]=scanIssues[issue]||scanIssues.ocr;
 err=message||why;
 const again=source&&!['unsupported','empty','blank'].includes(issue)||failedImage&&['waiting','paused'].includes(issue);
 const retryLabel=['stall','network'].includes(issue)?'繼續載入並辨識':['ocr','init','timeout'].includes(issue)?'改用輕量辨識':'重試這張相片';
 page('error',`<div class="narrow scanner" data-error="${esc(issue)}">
 <div class="stepTitle"><h1>${esc(title)}</h1></div><p class="warn" role="status">${esc(err)}</p>
 ${source&&!['unsupported','blank'].includes(issue)?overview(true):''}<div class="stack">
 ${again?btn('retryScan',icon('RefreshCw',18)+retryLabel,'solid wide'):''}
 ${source&&issue==='empty'?btn('crop',ic('scan')+'框選通知重掃','solid wide'):''}
 ${useText()}${issue==='unsupported'?'':btn('album',ic('album')+'換一張圖片',(source&&issue!=='blank')||again?'outline wide':'solid wide')}
 ${btn('paste',icon('ClipboardPaste',18)+'貼上通知文字',issue==='unsupported'?'solid wide':'ghost wide')}
 </div><p class="scanTip">${esc(pasteTip)}</p>
 <div class="inline">${btn('manual',ic('plus')+'自行填寫日程')}
 ${wxWeb?btn('wxHelp',appleMobile?'在 Safari 開啟的方法':'如何在瀏覽器開啟？'):''}</div>${TrialFeedback.entry('plain')}</div>`)
}
function pausePaste(){
 if(rescanPending){restoreFast();paste();return}
 session++;stopScan();errorPage('','paused');paste()
}
function retryScan(){
 if(source)return scan(['init','ocr','timeout'].includes(lastIssue));
 if(failedImage)return openPicture(...failedImage)
}

function scaledImage(img,limit=3650000,longest=3160){
 const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
 if(!w||!h)throw Error('decode');
 const scale=Math.min(1,longest/Math.max(w,h),Math.sqrt(limit/w/h));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
 try{
  const g=c.getContext('2d',{alpha:false});
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.imageSmoothingQuality='high';g.drawImage(img,0,0,c.width,c.height);return c
 }catch{c.width=c.height=1;throw Error('image')}
}
function thumbnail(canvas,max=290){
 let small;
 try{
  small=scaledImage(canvas,max*max,max);
  const out=small.toDataURL('image/jpeg',.88);return out.length>10?out:''
 }catch{return ''}
 finally{if(small)small.width=small.height=1}
}
function loadPhoto(file,example){
 return new Promise((resolve,reject)=>{
  const img=new Image();
  let closed=false,reader,url,alternate=false;
  const deadline=setTimeout(()=>finish(null,'waiting'),8500);
  function finish(canvas,issue){
   if(closed)return;
   closed=true;clearTimeout(deadline);decodeStop=null;
   img.onload=img.onerror=null;img.removeAttribute('src');
   if(reader?.readyState===1)reader.abort();
   if(url)URL.revokeObjectURL(url);
   if(issue)reject(Error(issue));else resolve(canvas)
  }
  decodeStop=()=>finish(null,'cancel');
  function fallback(){
   if(closed)return;
   // Some iOS pickers expose a File but its blob URL cannot be loaded.
   if(example||alternate||file.size>12000000||!window.FileReader)return finish(null,'decode');
   alternate=true;
   try{
    reader=new FileReader();
    reader.onerror=()=>finish(null,'decode');
    reader.onload=()=>{if(!closed)img.src=reader.result};
    reader.readAsDataURL(file)
   }catch{finish(null,'decode')}
  }
  img.onerror=fallback;
  img.onload=()=>{
   if(closed)return;
   try{finish(scaledImage(img))}
   catch{try{finish(scaledImage(img,1500000,1900))}catch{finish(null,'image')}}
  };
  try{img.src=example||(url=URL.createObjectURL(file))}
  catch{fallback()}
 })
}
async function openPicture(file,ex=-1,fromCamera=false){
 const pref=lang;clearData(true);const ticket=session;
 if(ex!==-1){sample=samples[ex][0];lang=samples[ex][1];sourceName='模擬截圖 · '+samples[ex][2]}else{lang=pref;sourceName=fromCamera?'相機拍攝':'相簿圖片'}
 busy();
 try{
  if(file&&(!file.size||file.size>30000000||/svg|pdf/i.test(file.type)||/\.svgz?$/i.test(file.name)))throw Error('format');
  failedImage=[file,ex,fromCamera];
  const canvas=await loadPhoto(file,ex===-1?'':'./examples/'+sample+'.png');
  if(ticket!==session){canvas.width=canvas.height=1;return}
  source=canvas;failedImage=null;
  $('cameraFile').value=$('albumFile').value='';
  await scan()
 }catch(e){
  if(ticket!==session)return;
  window.Lens?.cancel();
  const kind=['waiting','format','image'].includes(e.message)?e.message:'decode';
  if(kind!=='waiting')failedImage=null;
  const hint=ex!==-1?'未能載入模擬截圖。可直接分析範例文字，或連線後再試。':kind==='decode'&&appleMobile?'請先在「相片」把通知截圖，再選取截圖。也可改用 JPEG 或 PNG。':'';
  errorPage(hint,kind)
 }
}
function sectionImage(){
 if(!crop)return source;
 const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(source.width*crop.w));cv.height=Math.max(1,Math.round(source.height*crop.h));cv.getContext('2d').drawImage(source,source.width*crop.x,source.height*crop.y,cv.width,cv.height,0,0,cv.width,cv.height);return cv
}
function showPhoto(){
 if(!source)return;
 const cv=sectionImage();
 try{modal('原圖核對',`<img class="orig" src="${thumbnail(cv,3000)||preview}" alt="選取的圖片"><div class="bottom">${btn('crop','裁剪重掃','outline')}${btn('close','返回','solid')}</div>`)}
 finally{if(cv!==source)cv.width=cv.height=1}
}
function noContrast(cv){
 let check;
 try{
  check=scaledImage(cv,70000,360);
  const a=check.getContext('2d').getImageData(0,0,check.width,check.height).data;
  let min=765,max=0;
  for(let i=0;i<a.length;i+=4){
   const s=a[i]+a[i+1]+a[i+2];min=Math.min(min,s);max=Math.max(max,s);
   if(max-min>20)return false
  }
  return true
 }catch{return false}
 finally{if(check)check.width=check.height=1}
}
async function scan(light=false,full=false){
 dialog.close();const ticket=++session;
 if(!rescanPending){fastMode=false;raw='';err='';events=[];warnings=[];proposed=false;mode='image';preview='';completed=[];missing='';plan=null}
 if(screenName!=='busy')busy();
 let cv;
 try{
  cv=sectionImage();preview=thumbnail(cv);
  if(preview&&$('thumb'))$('thumb').innerHTML=`<img src="${preview}" alt="選取的通知">`;
  if(noContrast(cv)){window.Lens?.cancel();errorPage('','blank');return}
  if(!window.Lens){errorPage('','loader');return}
  let res;
  if(!full&&!light&&Lens.first){
    progress(.04,{phase:'fast'});
    await new Promise(r=>setTimeout(r,24));
    if(ticket!==session)return;
    res=Lens.first(cv,lang,Agenda);
  }
  const quick=!!res;
  if(!res)res=await Lens.recognize(cv,{lang,light,onProgress:(n,d)=>{if(ticket===session)progress(n,d)}});
  if(ticket!==session)return;
  clearTimeout(slowTimer);
  if(rescanPending){
    const alternative=res.text&&Agenda.build(res.text);
    if(!alternative||!alternative.events.length&&!alternative.completed.length&&!alternative.reference?.matches.length)return restoreFast('未讀到更多日程，已保留快速結果。');
    if(alternative.events.some(a=>a.selected&&!a.time&&events.some(e=>e.role===a.role&&e.time))){
      return restoreFast('完整辨識漏讀時間，已保留快速結果。請核對原圖。')
    }
  }
  rescanPending=false;fastMode=quick;
  if(quick&&!explicitLanguage&&res.language==='eng')lang='eng';
  raw=res.text.trim().slice(0,24000);conf=res.confidence;analyze(res.columns===true)
 }catch(e){
  if(ticket===session&&e.name!=='AbortError'){
    if(rescanPending)return restoreFast('完整辨識未能完成，已保留快速結果。');
    errorPage('',e.reason||'ocr')
  }
 }finally{if(cv&&cv!==source)cv.width=cv.height=1}
}

function deepScan(){
 modal('完整辨識',`<p>如有錯字、漏項或複雜排版，可用完整字庫再讀一次。首次下載約 3 至 4 MB，需時視乎網絡。圖片只在手機處理。</p><p>成功後會重新分析，取代現有勾選和修改。</p><div class="bottom">${btn('close','保留結果','outline')}${btn('readFull','重新辨識','solid')}</div>`)
}
function restoreFast(message){
  session++;stopScan();rescanPending=false;review();if(message)toast(message)
}
function turnCanvas(image,quarter){
 const c=document.createElement('canvas');
 c.width=quarter%2?image.height:image.width;c.height=quarter%2?image.width:image.height;
 const g=c.getContext('2d',{alpha:false});g.translate(c.width/2,c.height/2);g.rotate(quarter*Math.PI/2);
 g.drawImage(image,-image.width/2,-image.height/2);return c
}
function cropPicture(){
 if(!source)return;
 modal('框選通知範圍',`<p class="small">在圖上由一角拖到對角，只框住需要的訊息。重新辨識會取代本次修改。</p><div class="cropArea" id="cropArea"><img alt="原圖" id="editor"><i id="picked"></i></div><div class="turnRow"><p id="cropInfo" class="small">目前為整張圖片</p>${btn('rotateScan',icon('RotateCcw',17)+'向左轉','turn')}</div><div class="bottom">${btn('uncrop','重設全圖','outline')}${btn('recrop','重新辨識','solid')}</div>`);
 $('editor').src=thumbnail(source,1280);let start=null,chosen=crop,quarter=0;
 const area=$('cropArea');
 function point(e){const b=area.getBoundingClientRect(),clip=a=>Math.max(0,Math.min(1,a));return{x:clip((e.clientX-b.left)/b.width),y:clip((e.clientY-b.top)/b.height)}}
 function display(){
 const r=chosen||{x:0,y:0,w:1,h:1};
 $('picked').style.cssText=`left:${r.x*100}%;top:${r.y*100}%;width:${r.w*100}%;height:${r.h*100}%`;
 const okay=r.w*(quarter%2?source.height:source.width)>=55&&r.h*(quarter%2?source.width:source.height)>=25;
 $('cropInfo').textContent=!okay?'範圍太小，請再框選。':chosen?`已選 ${Math.round(r.w*100)}% 闊、${Math.round(r.h*100)}% 高。`:'目前為整張圖片';
 area.parentElement.querySelector('[data-do="recrop"]').disabled=!okay;
 }
 area.onpointerdown=e=>{start=point(e);area.setPointerCapture(e.pointerId);e.preventDefault()};
 area.onpointermove=e=>{if(!start)return;let q=point(e);chosen={x:Math.min(q.x,start.x),y:Math.min(q.y,start.y),w:Math.abs(start.x-q.x),h:Math.abs(start.y-q.y)};display()};
 area.onpointerup=area.onpointercancel=()=>{start=null};
 dialog.querySelector('[data-do="uncrop"]').onclick=()=>{chosen=null;display()};
 dialog.querySelector('[data-do="rotateScan"]').onclick=()=>{
  const next=(quarter+3)%4;
  let small,view;
  try{
   small=scaledImage(source,1650000,1280);view=turnCanvas(small,next);
   $('editor').src=view.toDataURL('image/jpeg',.88);quarter=next;chosen=null;display()
  }catch{$('cropInfo').textContent='請先把相片截圖，再試旋轉。'}
  finally{if(small)small.width=small.height=1;if(view)view.width=view.height=1}
 };
 dialog.querySelector('[data-do="recrop"]').onclick=()=>{
  if(quarter){
   try{const old=source;source=turnCanvas(old,quarter);old.width=old.height=1}
   catch{$('cropInfo').textContent='記憶體不足，請改選截圖。';return}
  }
  crop=chosen;scan()
 };
 display()
}


const fmtDate=s=>s?`${s.slice(0,4)} 年 ${+s.slice(5,7)} 月 ${+s.slice(8)} 日（${'日一二三四五六'[new Date(s+'T00:00:00Z').getUTCDay()]}）`:'請填日期';
function fmtTime(a){
 if(!a.time)return '全天';
 if(a.kind==='deadline'&&a.minutes===1)return a.time+' 截止';
 if(!a.hasEnd&&a.kind==='event'&&a.minutes===30)return a.time+' 開始';
 const d=new Date(a.date+'T'+a.time+':00Z');if(Number.isNaN(+d))return a.time;
 d.setUTCMinutes(d.getUTCMinutes()+Number(a.minutes));const end=d.toISOString();
 return a.time+' – '+(end.slice(0,10)===a.date?'':'翌日 ')+end.slice(11,16)
}


const alarms={0:'準時',5:'提前 5 分鐘',10:'提前 10 分鐘',15:'提前 15 分鐘',30:'提前 30 分鐘',45:'提前 45 分鐘',60:'提前 1 小時',90:'提前 90 分鐘',120:'提前 2 小時',180:'提前 3 小時',720:'提前 12 小時',1440:'提前 1 天',2880:'提前 2 天',4320:'提前 3 天'};
const picked=()=>{const selected=Agenda.exportRows(events,privateVisit);
 return sharedPlan?selected.map(a=>({...a,title:publicName()+' · '+a.title})):selected
};
const pendingCheck=()=>!!(plan&&events.some(e=>e.isEarly))||picked().some(a=>a.warning||a.role==='posterExtra'&&!a.edited)||warnings.length>0;

// A relative date belongs to a message, not to the moment it was scanned.
let timingRef=null,fromPanels=false;
const mappingList=items=>items.map(m=>'<span>'+esc(m.cue)+' → <b>'+esc(m.date?fmtDate(m.date):m.label)+'</b></span>').join('');
function refCard(){
 const ctx=timingRef;
 if(!ctx?.matches.length||!ctx.base&&events.length)return '';
 if(ctx.base)return '<section class="refCard solved"><div class="refHead"><b>'+icon('CalendarClock',18)+'發送日 '+esc(fmtDate(ctx.base))+'</b>'+btn('pickSent','改日期','subtle')+'</div><div class="refMap">'+mappingList(ctx.matches)+'</div></section>';
 return '<section class="refCard" aria-label="核對發送日"><h2>原訊息是哪天發出的？</h2>'+
 '<p>要推算「'+esc(ctx.matches[0].cue)+'」，請先查看原訊息的發送日期。</p>'+
 '<div class="quickSent">'+btn('pickSent','今天','outline','now')+btn('pickSent','昨天','outline','prev')+btn('pickSent','選日期','solid','choose')+'</div>'+
 '<small>多天對話請分開處理。日期不明可自行填寫日程。</small></section>'
}
function pickSent(key){
 const previous=timingRef?.base;
 const t=today(),date=key==='now'?t:key==='prev'?new Date(Date.parse(t)-86400000).toISOString().slice(0,10):previous||'';
 modal('核對原訊息日期','<p>請查看訊息發送日。轉發或截圖的日期可能不同。</p><label class="field">發送日期<input type="date" id="sentOn" value="'+date+'" min="2000-01-01" max="'+t+'"></label>'+
 '<div id="whenMap" class="refMap" role="status"></div><div id="dayError" class="danger" role="alert"></div>'+
 '<p class="small">'+(previous?'重新分析會取代這次的手動修改。':'請將發送日不同的訊息分開處理。')+'</p><div class="bottom">'+btn('close','返回','outline')+btn('applySent','確認並重算','solid')+'</div>');
 const field=$('sentOn');
 const refresh=()=>{
   $('dayError').textContent='';field.removeAttribute('aria-invalid');
   const m=Agenda.references(raw,field.value,today());
   $('whenMap').innerHTML=m.base?mappingList(m.matches)+(m.matches.some(q=>q.weekly)?'<small>以星期一為每週的第一天。</small>':''):'';
 };
 field.oninput=refresh;refresh();
 if(!date)field.focus();
}
function applySent(){
 const el=$('sentOn');if(!el)return;
 if(!el.value||!el.checkValidity()||el.value>today()||!Agenda.references(raw,el.value,today()).base){
   $('dayError').textContent='選擇原本發出訊息的日期，最遲為今天。';el.setAttribute('aria-invalid','true');el.focus();return
 }
 dirty=true;analyze(fromPanels,el.value)
}
function evidence(){
 if(!events.length&&!completed.length)return '';
 const role={apply:'申請與後續面試分開處理。',entry:'報名和交件分開處理。',quote:'報價與會議的安排分開判斷。',sale:'一般購票以公開發售時間為準。',bill:'只取繳費期限，略過發單日。',form:'回條期限和集合時間分開處理。',check:'先到場報到，再按時覆診。'};
 let detail=events.filter(e=>!e.parent).map(a=>{
   const tip=a.edited?'已按你的修改更新。':a.why||a.reason||(a.changed?'採用通知中的新安排。':a.slotGroup?'幾個時段只選一個。':a.isEarly?'按取號需時從交件日倒推。':role[a.role]||'');
   return '<li><b>'+esc(a.title)+'</b> '+esc(a.selected?'已勾選':'未勾選')+'<span>'+esc(fmtDate(a.date)+' '+(a.time||'全天'))+'</span>'+(tip?'<small>'+esc(tip)+'</small>':'')+(a.quote?'<div class="piece">'+esc(a.originalEvidence||a.quote)+'</div>':'')+'</li>'
 }).join('');
 for(const x of completed)detail+='<li><b>'+esc(x.title)+'</b> '+esc(x.status||'已完成')+' · 不提醒'+(x.source?'<div class="piece">'+esc(x.source)+'</div>':'')+'</li>';
 return '<details class="evidence"><summary>查看判斷依據</summary><p>請對照原通知核實。辨識片段可能有錯字。</p><ul>'+detail+'</ul></details>'
}

function analyze(columns=false,sent=""){
 dialog.close();
 clearTimeout(timer);$('toast').className='';
 if(!raw){errorPage('找不到文字。請換個角度拍照，或裁剪至只剩通知內容。');return}
 const result=Agenda.build(raw,{sent});proposed=false;timingRef=result.reference||null;fromPanels=columns;
 if(timingRef?.matches.length&&!timingRef.base)result.warnings=result.warnings.filter(t=>!t.includes('相對日期'));
 if(timingRef?.base)result.warnings=result.warnings.filter(t=>!t.includes('相對日期'));
 completed=result.completed;missing=result.missing;stepsFor=result.stepsFor;
 events=result.events;group=result.key;notes=result.info;warnings=result.warnings;plan=result.plan;privateVisit=group==='clinic';
 if(columns&&mode==='image'){
   notes.unshift('已分區讀取，請對照原圖核對每個日期和時間。');
   let suspect=false;
   for(const a of events){
     if(!a.selected||a.isEarly)continue;
     if(!a.time&&/\d{1,2}[:：]\d\d/.test(raw)||a.role==='bill'&&/[發发出][單单]日|invoice date|issue date/i.test(a.quote)||conf<56){
       a.selected=false;a.warning+='欄位或時間未能確認，核對後再勾選。';suspect=true
     }
   }
   if(suspect){warnings.push('部分欄位未能配對，已暫停勾選。請核對或裁剪重掃。');for(const a of events)if(a.isEarly)a.selected=false}
 }
 if(source&&mode==='image'&&conf<65)warnings.push('部分文字較模糊，請特別核對日期、時間和地點。');
 expanded.clear();
 const focus=events.find(a=>a.selected&&['meet','sale'].includes(a.role));
 if(focus)expanded.add(focus);
 review()
}
function demoCanvas(text){
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false}),font='500 46px "PingFang TC","Microsoft JhengHei","Noto Sans CJK TC",sans-serif';
 ctx.font=font;
 const lines=[];
 for(const row of text.split(/\n/)){
   let t='';
   for(const ch of row){
     if(ctx.measureText(t+ch).width>960){lines.push(t);t=''}
     t+=ch
   }
   if(t.trim())lines.push(t)
 }
 if(lines.length>20)throw Error('這段文字較長，請縮短後再試掃。');
 c.width=1080;c.height=90+lines.length*82;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);
 ctx.fillStyle='#142d26';ctx.font=font;ctx.textBaseline='middle';
 lines.forEach((t,i)=>ctx.fillText(t,55,83+82*i));
 return c
}
async function sampleScan(){
 if(!scene)return;
 const val=mode==='image'&&sourceText?sourceText:raw;
 const c=demoCanvas(val);
 if(source)source.width=source.height=1;
 sourceText=val;source=c;crop=null;lang='tra';sourceName='模擬截圖 · '+(receiptSample?'報名確認信':Scenarios.get(scene).name);
 await scan()
}
function overview(failed=false){
 return `<div class="panel preview">
 ${preview?btn('photo',`<img src="${preview}" alt="查看通知原圖">`,'imageButton'):''}
 <div><h3>${esc(sourceName||'貼上的通知')}${fastMode&&mode==='image'?' · 快速辨識':''}</h3>
 <small>${source?langs[lang]+' · '+(crop?'已裁剪':'按圖放大'):'只在本機處理'}</small>
 <div class="inline">${failed||fastMode&&mode==='image'?'':btn('paste',raw?'核對文字':'貼上文字')}${source?((failed&&lastIssue==='empty')?'':btn('crop','裁剪重掃'))+btn('lang','切換語言')+(fastMode&&mode==='image'?btn('deepScan','完整辨識'):''):''}</div></div></div>`
}
function origin(){
 if(sharedPlan)return sharedText();
 if(!scene||source&&mode==='image'){
   return overview()+(source&&mode==='image'?(useText()?'<div class="scanned">'+useText()+'</div>':''):
   raw?`<details class="transcript"><summary>查看通知原文</summary><p>${esc(raw)}</p></details>`:'')
 }
 const s=Scenarios.get(scene);
 const short=raw.length<175&&raw.split('\n').length<=9;
 const parts=raw.split(/\n/);
 const display=parts.map(t=>esc(t.replace(/([\u3400-\u9fff])(?=\d)/g,'$1 ').replace(/(\d)(?=[\u3400-\u9fff])/g,'$1 ')).replace(/\d{1,2}:\d\d|\d{1,2} 月 \d{1,2} 日/g,t=>'<span class="unbroken">'+t+'</span>')).join(scene==='client'?'':scene==='tickets'?'<br>':'　');
 return `<div class="origin"><div class="source">${icon(receiptSample?'FileText':s.media,17)}<span>模擬 ${esc(receiptSample?'報名確認信':s.from)}</span>${btn('scanDemo',icon('ScanLine',16)+'試掃截圖','scanBtn')}</div>
 ${short?`<p>${display}</p>`:`<details><summary>查看範例原文</summary><p>${esc(raw)}</p></details>`}</div>`
}
const briefDate=s=>`${+s.slice(5,7)} 月 ${+s.slice(8)} 日（${'日一二三四五六'[new Date(s+'T00:00:00Z').getUTCDay()]}）`;
function alarmBar(a,i){
 if(!a.time||!a.selected)return '';
 const open=expanded.has(a),opts=a.options||[15,30,60],v=Agenda.alarmAt(a);
 const active=a.alarm==null?'設定提醒':a.kind==='deadline'&&a.alarm>=1440?v+' 提醒':`${v} 提醒${a.alarm>0?'，'+alarms[a.alarm]:''}`;
 return `<div class="alarmBox"><button type="button" class="rem" data-do="expand" data-i="${i}" aria-expanded="${open}">${icon('Bell',15)}<span>${active}</span>${icon(open?'ChevronUp':'ChevronDown',14)}</button>
 ${open?`<div class="choices">${opts.map(n=>`<button type="button" class="choice ${a.alarm===n?'active':''}" aria-pressed="${a.alarm===n}" data-do="alarm" data-i="${i}-${n}">${alarms[n].replace('提前 ','')}</button>`).join('')}</div>`:''}</div>`
}
function rowLine(a,i){
 const status=a.isEarly?(a.edited?'已調整':'推算'):a.slotGroup?(a.selected?'已選時段':'選一個時段'):a.edited?'已編輯':a.changed?'已改期':a.unchanged?'期限不變':a.role==='presale'?'只限會員':a.role==='sale'&&a.selected?'已選取':a.role==='show'&&!a.selected?'購票後再加':a.optional&&!a.selected?'可選':a.role==='posterExtra'?'可選':a.role==='meal'&&!a.selected?'可選':a.kind==='prep'?'自訂準備':'';
 const changedDay=a.changed&&a.priorDate&&a.priorDate!==a.date;
 const changed=a.changed&&!changedDay&&a.from&&a.time&&a.from!==a.time;
 const day=events.some(e=>e.date.slice(0,4)!==a.date.slice(0,4))?fmtDate(a.date):briefDate(a.date);
 const clock=changed?`<span class="change"><del>${esc(a.from)}</del>${icon('ArrowRight',16)}<strong>${esc(a.time)}</strong></span>`:
  `<strong>${!a.time?(a.period||'全天'):a.kind==='deadline'&&a.minutes===1?a.time+' 前':a.hasEnd?fmtTime(a):a.time}</strong>`;
 return `<article class="line ${a.selected?'on':''} ${a.role==='sale'?'onSale':''} ${a.isEarly?'earlyAction':''}">
 <div class="topLine"><label class="selection"><input type="checkbox" data-pick="${i}" ${a.selected?'checked':''} aria-label="${esc(a.role==='openDay'?a.title+' '+day:a.title)}"><b>${esc(a.title)}</b>${status?`<span class="state ${a.changed?'edit':!a.selected?'other':''}">${status}</span>`:''}</label>
 <button type="button" class="pencil" data-do="edit" data-i="${i}" aria-label="編輯${esc(a.title)}">${icon('Pencil',17)}</button></div>
 <div class="date"><span>${day}</span>${clock}</div>
 ${changedDay?`<div class="where">原定 <del>${esc(a.priorDate.slice(0,4)===a.date.slice(0,4)?briefDate(a.priorDate):fmtDate(a.priorDate))} ${esc(a.from||'')}</del></div>`:''}
 ${a.location?`<div class="where">${icon('MapPin',15)}${esc(a.location)}</div>`:''}
 ${['submit','entry','apply','entryStart','applyStart','siteCheck','bill','form','quote'].includes(a.role)||a.kind==='prep'? `<div class="taskFoot">${alarmBar(a,i)}${btn('complete','標記完成','complete',i)}</div>`:alarmBar(a,i)}
 ${a.warning&&!/^這個日期未列年份，暫按 \d+ 年，請核對。$/.test(a.warning)?`<div class="warn">${esc(a.warning)}</div>`:''}
 </article>`
}
function planning(){
 if(!plan)return '';
 const {date,reg,actual,risk,lead,past,unknown}=plan;
 const early=events.find(a=>a.isEarly);
 const mark=early?.selected;
 const when=briefDate(date);
 const title=past?'建議報名日已過':early?'建議最遲 '+when+' 報名':'預留 '+lead+' 個工作日等編號';
 const tip=risk==='late'?'，已過交件限期。':risk==='same'?'，剛好是交件日。':'，仍在交件限期內。';
 const detail='若在 '+briefDate(reg.date)+' 才報名，推算 '+briefDate(actual)+' 收到編號'+tip;
 const basis='由交件日倒推 '+lead+' 個工作日，略過週末'+(unknown?'。未能核對該年假期。':'及已知香港公眾假期。')+'實際以主辦方為準，最好再早一天。';
 const action=past?'建議日期為 '+when+'，請盡快聯絡主辦方。':
    early?(mark?'已勾選提早報名，可調整時間或取消勾選。':'未勾選提早報名，請留意等候時間。'):'最遲 '+when+' 報名。';
 return `<section class="plan workback ${past?'expired':''}">
 <h3>${icon('CalendarClock',19)}${esc(title)}</h3>
 <p>取編號需 ${lead} 個工作日。${esc(action)}</p>
 <details><summary>查看推算依據</summary><p>${esc(detail)}</p><small>${esc(basis)}</small></details>
 </section>`
}
// Completed items sit outside the selectable event list. Never restore an
// automatically inferred task to the calendar without an explicit correction.
function doneList(){
 if(!completed.length)return '';
 return '<section class="doneList" aria-label="不加入日曆的項目">'+completed.map((x,i)=>
   `<div class="doneItem ${x.status?'offItem':''}"><span class="doneTick">${icon(x.status?'X':'Check',14,2.5)}</span>
    <span><b>${esc(x.title)}</b>${esc(x.status||'已完成')}，不提醒</span>
    ${x.items.length&&!x.items[0].parent?.completed?btn('undoDone',x.automatic?'改為待辦':'復原','undo',i):''}</div>`).join('')+'</section>'
}
function updateStatus(){
 events.sort(Agenda.byPriority);
 plan=Agenda.suggest(events,raw,today());Agenda.syncEarly(events,plan);dirty=true;dialog.close();review(true)
}
function complete(i){
 const event=events[i];if(!event)return;
 if(event.isEarly){const parent=events.findIndex(a=>a.role==='entry');if(parent>=0)return complete(parent)}
 // Store the parent first even when its preparation steps sort before it.
 const related=events.filter(a=>a!==event&&(a.parent===event||
   a.isEarly&&['entry','submit'].includes(event.role)||event.slotGroup&&a.slotGroup===event.slotGroup));
 const items=[event,...related];
 for(const a of items){a.completed=true;expanded.delete(a)}
 events=events.filter(a=>!a.completed);
 completed.push({role:event.role,title:event.title.replace(/截止$/,''),items,automatic:false});
 updateStatus();toast('已從本次日程移除，可按「復原」取消。')
}
function undoDone(i){
 const item=completed[i];if(!item||!item.items.length)return;
 completed.splice(i,1);
 for(const a of item.items){a.completed=false;events.push(a)}
 updateStatus();toast('已放回待辦清單，請核對日期。')
}
function availableSteps(a){
 return stepsFor(a).filter(s=>!completed.some(item=>item.items.some(e=>e.parent===a&&e.step===s.id)))
}
function stepPlan(){
 if(plan)return '';
 const a=events.find(e=>e.role==='submit'&&!e.warning&&e.selected);
 if(!a||events.filter(e=>e.role==='submit').length>1)return '';
 const steps=availableSteps(a);
 if(!steps.length)return '';
 return `<section class="workSteps">
  <div class="stepsHead"><h3>${icon('ListChecks',19)}建議準備步驟</h3><span>${steps[0].date.slice(0,4)!==a.date.slice(0,4)?steps[0].date.slice(0,4)+' 年 · ':''}按需加入</span></div>
  <ol>${steps.map(s=>{
    const added=events.find(q=>q.parent===a&&q.step===s.id);
    const d=added?added.date:s.date;
    const action=added?(added.selected?'已選':'編輯'):'加提醒';
    return '<li>'+btn('step',`<time datetime="${esc(d)}">${+d.slice(5,7)} 月 ${+d.slice(8)} 日</time><b>${esc(added?added.title:s.title)}</b><span>${added?icon(added.selected?'Check':'Pencil',14):icon('Plus',15)}${action}</span>`,'stepRow',s.id)+'</li>'
  }).join('')}</ol>
  <p>按工作日倒推，略過週末${/^202[67]-/.test(a.date)?'及已知香港公眾假期':''}。只會提醒你選取的項目。</p>
 </section>`
}
function chooseStep(id){
 const a=events.find(e=>e.role==='submit'&&e.selected);if(!a)return;
 const existing=events.findIndex(q=>q.parent===a&&q.step===id);
 if(existing>=0)return edit(existing);
 const step=availableSteps(a).find(s=>s.id===id);if(step)edit(-1,events.indexOf(a),false,step)
}
function emptyState(){
 if(timingRef?.matches.length&&!timingRef.base)return '';
 if(missing)return '';
 if(!completed.length&&warnings.some(t=>t.includes('時間待定')))return '';
 if(source&&mode==='image'&&!completed.length)return `<section class="panel empty"><h3>讀到文字，未找到日程</h3><p>請核對日期和時間。相片若是橫放或內容較多，可旋轉或框選有關部分。</p><div class="stack">${btn('crop',ic('scan')+'旋轉或裁剪重掃','ghost wide')}${btn('paste','核對辨識文字','outline wide')}</div></section>`;
 if(completed.length)return `<section class="panel empty doneEmpty">${icon('ListChecks',32)}<h3>目前沒有待提醒的日程</h3><p>${completed.some(x=>x.status)?'以上項目已略過，可按「改為待辦」修正。':'已完成的事項不會加入日曆。'}</p></section>`;
 return `<section class="panel empty"><h3>未找到可加入的日程</h3><p>核對日期和時間，試試補上完整年份。若遇到取消通知，請先確認新安排。</p>${btn('paste','補充通知文字','outline wide')}</section>`
}
function review(stay=false){
 const meta=Scenarios.get(scene)||Scenarios.get(group);
 if(timingRef?.matches.length&&!timingRef.base&&!events.length&&!completed.length){
    page('review','<div class="narrow detail">'+nav('核對通知',btn('paste','改原文','navEdit'))+origin()+refCard()+
     '<div class="rowExtras">'+btn('manual',icon('Plus',17)+'自行填寫日程','manual')+'</div></div>',stay);return
 }
 const old=events.find(a=>a.changed&&a.from&&(a.from!==a.time||a.priorDate&&a.priorDate!==a.date));
 const info={client:'只提醒自己，不會向客戶發送報價。',tickets:'只提醒你準時買票，不會代為購票。',flight:'請核對出發地時區、客運大樓和航空公司的最新通知。',clinic:'請以院方的最新預約通知為準。',bill:'只作到期提醒，不會代你付款。',friends:'未確定的安排可取消勾選。',family:'回條限期和活動日可分開加入。',contest:'推算日期只供安排時間。'}[group];
 const y=[...new Set(events.map(a=>a.date.slice(0,4)))];
 const tip=y.length===1?y[0]+' 年 · 香港時間':'香港時間';
 const title=completed.length&&!events.length&&!missing?'處理結果':completed.length||events.some(a=>a.role==='submit')?'待辦事項':group==='tickets'?'選擇想收到的提醒':events.length===2?'核對兩項安排':events.length?'核對日程':'核對通知';
 const steps=stepPlan();
 const prep=events.map((a,i)=>(a.kind==='deadline'&&(!a.optional||a.selected)&&!(a.role==='submit'&&steps)&&!events.some(q=>q.parent===a))?
 btn('prep',icon('NotebookPen',18)+esc(a.role==='quote'?'另設準備報價的時間':events.filter(z=>z.kind==='deadline').length>1?'為「'+a.title+'」加準備日':'另設準備日')+icon('ChevronRight',17),'timeprep',i):'').join('');
 const metaName=receiptSample?'比賽與申請':group==='poster'?'活動海報':meta?meta.name:source?'辨識結果':'通知內容';
 const button=sharedPlan?btn('changePlan','重選','navEdit'):btn(raw||source?'paste':'manual',fastMode&&mode==='image'?'核對文字':raw||source?'改原文':'新增','navEdit');
 const privacy=group==='clinic'?`<div class="plan private"><label><input type="checkbox" id="private" ${privateVisit?'checked':''}>匯出時隱藏覆診資料</label><p>${privateVisit?'報到及覆診改用「私人安排 · 報到」和「私人預約」，略去地點及備註。':'匯出會包含報到及覆診名稱、地點與備註。'}自行新增的日程保留原文。</p></div>`:'';
 page('review',`<div class="narrow detail">${nav(metaName,button)}
 ${origin()}
 ${refCard()}
 ${group==='poster'&&events.some(a=>!a.time)?`<div class="bar">${icon('Info',16)}<span>未列時間，先存為全天。按鉛筆可補時間和提醒。</span></div>`:''}
 ${doneList()}
 ${planning()}
 <div class="head"><h2>${title}</h2><span>${tip}</span></div>
 ${warnings.map(t=>`<div class="warn">${esc(t)}</div>`).join('')}
 ${events.some(e=>e.role==='openDay')?'<div class="bar">'+icon('CalendarDays',18)+'<span>這是多日活動。請核對每日開放時間，只選你會到場的日期，可選多天。</span></div>':''}
 ${events.length?`<section class="result">${events.map(rowLine).join('')}${old?`<div class="alert">${icon('CircleAlert',18)}<span>${old.priorDate&&old.priorDate!==old.date?'只會匯出新安排。':'原定 '+esc(old.from)+' 的安排不會匯出。'}若早前已加入日曆，請一併更改舊日程。</span></div>`:''}</section>`:
 emptyState()}
 ${missing&&(!timingRef?.matches.length||timingRef.base)?`<section class="plan noTime"><h3>${esc(missing)}</h3><p>未能確認交件日期，先不設提醒。</p>${btn('missing','補上日期','outline wide')}</section>`:''}
 ${privacy}${steps}${evidence()}
 <div class="rowExtras">${prep}${btn('manual',icon('Plus',17)+'新增一項','manual')}</div>
 ${scene==='contest'&&!receiptSample&&!dirty?btn('receipt',icon('FileText',16)+'改試已完成報名的確認信','variantLink'):''}
 ${scene==='client'&&!events.some(a=>a.slotGroup)&&!dirty?btn('alternate',icon('RefreshCw',15)+'試試客戶提供兩個時段','variantLink',scene):''}
 ${[...notes.filter(t=>!t.startsWith('活動橫跨')),group==='contest'&&!plan?'':info].filter(Boolean).map(t=>`<div class="bar">${icon('Info',16)}<span>${esc(t)}</span></div>`).join('')}
 ${events.length||completed.length?`<div class="dock">${completed.length&&!events.length&&!missing?btn('home',icon('ArrowRight',18)+'處理下一則通知','add'):`<button type="button" data-do="continue" class="add" ${picked().length?'':'disabled'}>${icon('CalendarPlus',21)}<span aria-live="polite">${picked().length?'加入日曆 · '+picked().length+' 項':'請先勾選日程'}</span></button>
 <div class="trialFoot"><p>${picked().some(e=>e.isEarly)?'含 1 項推算提醒，請核對後儲存。':group==='tickets'?'請在手機日曆核對提醒時間。':'請在手機日曆確認儲存。'}</p>${TrialFeedback.entry('dock')}</div>`}${completed.length&&!events.length&&!missing?TrialFeedback.entry('plain'):''}</div>`:''}</div>`,stay)
}
function redraw(target){
 const y=window.scrollY;review(true);window.scrollTo(0,y);
 if(target){const n=main.querySelector(target);n?.focus({preventScroll:true})}
}

function edit(i=-1,prepFor=-1,early=false,step=null,noDate=false){
 if(early)i=events.findIndex(a=>a.isEarly);
 early=!!events[i]?.isEarly;
 const b=events[prepFor];
 const a=events[i]||{title:b?'準備 · '+b.title:'',date:b?Gan.shift(b.date,-2):'',time:b?'09:00':'',minutes:30,notes:'',location:'',kind:b?'prep':'event',selected:true,alarm:b?0:null,quote:b?'預設從 '+b.date+' 倒推兩個工作日，這是可調整的建議。':'',parent:b};
 if(noDate)Object.assign(a,{title:missing,role:'submit',kind:'deadline',minutes:1,alarm:1440,options:[60,1440,2880]});
 if(step)Object.assign(a,{title:step.title,date:step.date,time:'10:00',step:step.id,quote:'按交件日期倒推 '+step.lead+' 個工作日，時間可自行修改。'});
 modal(i<0?b?'另設準備日':'新增日程':'編輯日程',`
 ${b?`<div class="info">從 ${b.date} 倒推工作日，略過週末與已知的 2026、2027 年香港公眾假期。</div><div class="tabs" id="leads">${[1,2,3,5,7].map(n=>btn('shift',n+' 天',n===(step?.lead||2)?'on':'',n)).join('')}</div>`:''}
 ${a.warning?`<div class="warn">${esc(a.warning)}</div>`:''}
 <label class="field">日程名稱<input id="title" value="${esc(a.title)}" maxlength="110" autocomplete="off" placeholder="例如　考察集合"></label>
 <div class="pair"><label class="field">日期<input type="date" id="day" value="${esc(a.date)}" min="2000-01-01" max="2099-12-31"></label>
 <label class="field">香港時間<input type="time" id="time" value="${esc(a.time)}"></label></div>
 <div class="row"><small>${a.kind==='deadline'?'限期預設以一分鐘標記。':'沒有時間會當作全天。'}</small>${btn('allDay','設為全天','quiet')}</div>
 <div id="timing" class="pair"><label class="field">時長（分鐘）<input id="length" type="number" step="1" min="1" max="1440" inputmode="numeric" value="${a.minutes||30}"></label>
 <label class="field">日曆檔提醒<select id="alarm"><option value="">不設定</option>${Object.entries(alarms).map(([k,t])=>`<option value="${k}" ${String(a.alarm)===k?'selected':''}>${t}</option>`).join('')}</select></label></div>
 <label class="field">地點<input id="place" autocomplete="off" value="${esc(a.location)}" maxlength="120" placeholder="可留空"></label>
 <details ${a.notes?'open':''}><summary>日程備註</summary><textarea id="notes" aria-label="日程備註" rows="2" maxlength="400">${esc(a.notes)}</textarea></details>
 ${a.quote?`<details><summary>原文與依據</summary><div class="info" style="white-space:pre-line">${esc(a.quote)}</div></details>`:''}
 <div class="danger" id="invalid" role="alert"></div>
 <div class="bottom">${btn('close','取消','outline')}${btn('save','確認日程','solid')}</div>${i>=0?btn('complete',icon('Check',17)+'已完成，不再提醒','subtle wide',i):''}`);
 const timing=()=>{$('timing').style.display=$('time').value?'grid':'none'};timing();
 $('time').oninput=timing;dialog.querySelector('[data-do="allDay"]').onclick=()=>{$('time').value='';timing()};
 let lead=b?step?.lead||2:0;
 if(b){$('leads').onclick=e=>{const x=e.target.closest('button');if(!x)return;
 lead=Number(x.dataset.i);$('day').value=Gan.shift(b.date,-lead);$('leads').querySelectorAll('button').forEach(n=>n.classList.toggle('on',n===x))}}
 dialog.querySelector('[data-do="save"]').onclick=()=>{
 const title=$('title').value.trim(),date=$('day').value,time=$('time').value,minutes=Number($('length').value);
 if(!title||!date||!$('day').checkValidity()||time&&(!$('length').checkValidity()||!minutes)){$('invalid').textContent='請填妥名稱、日期及有效時長。';return}
 const c={...a,edited:i>=0,hasEnd:!!time&&(a.hasEnd||a.minutes!==minutes||i<0),title,date,time,minutes:time?minutes:30,notes:$('notes').value.trim(),location:$('place').value.trim(),alarm:time&&$('alarm').value!==''?Number($('alarm').value):null,warning:date<today()?'此日期已過，請再核對。':'',selected:true};
 if((b||early||noDate)&&(date<today()||time&&date+'T'+time<Agenda.hkNow())){$('invalid').textContent='這個時間已過，請選擇未來的時間。';return}
 if(b){if(date>=b.date){$('invalid').textContent='準備日要早於截止日。';return}
 c.quote=date===Gan.shift(b.date,-lead)?`從 ${b.date} 提前 ${lead} 個工作日，屬自訂準備建議。`:'由你指定的準備日期。'}
 if(early&&plan&&(date>plan.date||!time||c.alarm===null)){$('invalid').textContent='請選 '+briefDate(plan.date)+' 或之前的日期，並設定時間和提醒。';return}
 if(noDate)missing='';
 if(i<0){if(timingRef?.matches.length&&!timingRef.base)timingRef=null;events.push(c)}else{if(a.date!==c.date)events.filter(q=>q.parent===a).forEach(q=>{q.warning='原截止日已變動，請重新核對準備日。';q.selected=false});Object.assign(a,c)}
 if(i>=0&&a.slotGroup)events.filter(q=>q!==a&&q.slotGroup===a.slotGroup).forEach(q=>q.selected=false);dirty=true;plan=Agenda.suggest(events,raw,today());Agenda.syncEarly(events,plan);
 if(!sourceName)sourceName='自行填寫';
 events.sort(Agenda.byPriority);dialog.close();review(i>=0)
 }
}
function planConfirm(){
 if(!plan)return '';
 const a=events.find(e=>e.isEarly);
 if(plan.past)return '<p class="warn">推算的最遲報名日已過，請先聯絡主辦方。</p>';
 if(!a)return '';
 const one=briefDate(a.date)+' '+a.time;
 return a.selected?'<div class="planCheck"><b>已包括提早報名</b><p>'+esc(one)+' · '+esc(alarms[a.alarm]||'請核對提醒')+'</p><small>按 '+plan.lead+' 個工作日推算，兩個公告期限不變。</small></div>':
 '<div class="warn">不含提早報名。建議最遲 '+esc(briefDate(plan.date))+' 報名，等候編號需 '+plan.lead+' 個工作日。</div>'
}
function chooseOutput(){
 if(!picked().length)return;
 if(pendingCheck()){
 const early=events.find(e=>e.isEarly);
 modal(early?'確認提早報名安排':'請確認日期',`${planConfirm()}${early?'':'<p>以下安排有推算或待確認的資料。請對照原文核對。</p>'}
 ${warnings.length?`<div class="warn">${esc(warnings.join(' '))}</div>`:''}
 ${picked().filter(a=>a.role==='posterExtra'&&!a.edited).map(a=>`<h3>${esc(a.title)}</h3><p>${fmtDate(a.date)} ${esc(a.period)} · 年份為推算，將以全天儲存。</p>`).join('')}
 ${picked().filter(a=>a.warning).map(a=>`<h3>${esc(a.title)}</h3><p>${fmtDate(a.date)} ${a.time||'全天'}</p><div class="warn">${esc(a.warning)}</div>`).join('')}
 <div class="bottom">${btn('close','返回核對','outline')}${btn('confirmed',early?'確認 '+picked().length+' 項':'日期正確','solid')}</div>
 ${early&&picked().some(e=>!e.isEarly)?btn('switchEarly',early.selected?'不加入提早提醒':'一併加入提早提醒','subtle wide'):''}`)
 }else deliver()
}


function calBlob(){return new File([MobileCalendar.ics(picked())],'InTimeHK-'+picked()[0].date+'.ics',{type:'text/calendar'})}
function canShare(){try{return !!(navigator.share&&navigator.canShare?.({files:[calBlob()]}))}catch{return false}}
function deliver(){
 dialog.close();const list=picked(),ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const google=`<section class="panel"><h3>Google 日曆</h3><p class="box">逐項開啟預填表單。在 Google 日曆另設提醒，再按「儲存」。只在你按下開啟時，將該項的名稱、時間、地點和備註交給 Google。</p>${list.map((a,i)=>`<div class="eventOut"><div style="flex:1"><strong>${esc(a.title)}</strong><small>${a.date}　${a.time||'全天'} ${esc(a.location)}${Agenda.alarmAt(a)?`<br>另設 ${Agenda.alarmAt(a)} 提醒`:''}</small></div>${btn('google','開啟 Google','solid small',i)}</div>`).join('')}</section>`;
 const ics=`<section class="panel"><div class="row"><h3>日曆檔案 · ${list.length} 項</h3>${ic('cal')}</div><p class="box">把所選日程一起加入支援 .ics 的日曆。開啟檔案後確認加入，並核對提示設定。日曆程式可能忽略檔案內的提醒。</p>
 <div class="buttons">${btn('download',ic('download')+'下載日曆檔 .ics','solid wide')}${canShare()?btn('share',ic('share')+'分享至其他 App','outline wide'):''}</div>
 <small>iPhone 若只顯示預覽，可經「郵件」開啟自己收到的 .ics 附件。Google 手機版建議逐項開啟。</small></section>`;
 const apple=`<section class="panel"><div class="row"><h3>iPhone 捷徑</h3><small>試用</small></div>
 <p class="box">首次使用請在 Safari 開啟下方檔案，檢查並加入捷徑，保留名稱 InTimeHK。之後按「用捷徑」，在系統日曆中確認。</p>
 <a class="button ghost wide" href="./InTimeHK.shortcut" download="InTimeHK.shortcut">${ic('download')}下載 InTimeHK 捷徑</a>
 <p class="box">捷徑只帶入標題和起訖時間。請自行補上地點及提醒。無法開啟時，可用日曆檔案。</p>
 ${list.filter(a=>a.time).length?list.map((a,i)=>!a.time?'':`<div class="eventOut"><div style="flex:1"><strong>${esc(a.title)}</strong><small>${a.date}　${a.time}</small></div>${btn('shortcut','用捷徑','solid small',i)}</div>`).join(''):'<div class="info">全天日程請使用日曆檔案，或返回設定時間。</div>'}</section>`;
 page('out',`<div class="narrow"><div class="stepTitle"><h1>選擇日曆</h1>${btn('back','返回編輯','quiet')}</div>
 <p class="box">已選 ${list.length} 項。最後一步要在日曆內儲存，請勿重複加入。</p>
 <div id="handoff" role="status"></div>
 ${ics}
 ${TrialFeedback.entry()}
 ${wxWeb?'<section class="panel wxPanel"><h3>微信內無法下載？</h3><p class="box">可複製所選日程，或在手機瀏覽器重新選圖並下載。只想試用可在這裏完成，毋須登入下方的日曆服務。</p><div class="stack">'+btn('wxCards','查看及複製日程','outline wide')+btn('wxHelp','用手機瀏覽器開啟','wxLink wide')+'</div></section>':''}
 ${google+(ios?apple:'<details><summary>iPhone 捷徑使用說明</summary>'+apple+'</details>')}
 ${btn('home','重新開始','outline wide')}<p class="footnote">本頁不會讀取日曆或確認儲存結果。</p></div>`)
}
function indicate(s){
 const area=$('handoff');if(!area)return;area.className='info';area.textContent=s;area.scrollIntoView({behavior:'smooth',block:'nearest'})
}
function downloadCal(){
 const file=calBlob(),url=URL.createObjectURL(file),link=document.createElement('a');
 link.href=url;link.download=file.name;link.rel='noopener';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
 indicate(wxWeb?'已嘗試下載。如沒有反應，可在下方複製日程，或改用手機瀏覽器。':'已產生日曆檔。開啟下載的 .ics 並確認加入，然後在日曆核對日期和提醒。')
}
async function shareCal(){
 try{await navigator.share({files:[calBlob()]});indicate('請在接收檔案的 App 完成加入，再核對日曆。')}
 catch(e){if(e.name!=='AbortError')indicate('這部裝置不支援分享日曆檔，請使用下載或逐項開啟。')}
}

const actions={
 feedback:TrialFeedback.open,
 keepPlan,changePlan,showPlan:sharedPreview,usePlan,pickSent,applySent,home:askHome,reset:home,cancel:()=>rescanPending?restoreFast():home,deepScan,readFull:()=>{rescanPending=true;scan(false,true)},help,privacy,close:()=>dialog.close(),lang:language,paste,
 camera:()=>pickImage('cameraFile'),album:()=>pickImage('albumFile'),retryScan,scanPaste:pausePaste,
 receipt:receiptDemo,complete:i=>complete(Number(i)),undoDone:i=>undoDone(Number(i)),step:chooseStep,missing:()=>edit(-1,-1,false,null,true),
 quick,variant:id=>{$('raw').value=Scenarios.alternate(id,today());$('raw').focus()},alternate:id=>{trial(id,Scenarios.alternate(id,today()));dirty=false},instead:useInstead,catalog,leave,legacy,scenario:id=>trial(id),scanDemo:sampleScan,
 runText:()=>{const value=$('raw').value.trim();if(!value){$('raw').focus();return}trial($('caseType').value,value)},
 early:()=>edit(-1,-1,true),
 switchEarly:()=>{const a=events.find(e=>e.isEarly);if(!a||!picked().some(e=>e!==a))return;
  a.selected=!a.selected;dirty=true;dialog.close();review(true);chooseOutput()},
 expand:i=>{const a=events[i];if(expanded.has(a))expanded.delete(a);else expanded.add(a);redraw('[data-do="expand"][data-i="'+i+'"]')},
 alarm:k=>{const [i,n]=k.split('-');events[i].alarm=Number(n);dirty=true;redraw('[data-do="alarm"][data-i="'+k+'"]')},
 example:n=>openPicture(null,Number(n)),language:k=>{if(!(k in langs))return;lang=k;userLang=k;explicitLanguage=true;dialog.close();if(source)scan();else home()},
 analyze:()=>{const value=$('raw').value.trim();if(!value){$('raw').focus();return}dirty=true;raw=value;conf=100;mode='text';failedImage=null;$('cameraFile').value=$('albumFile').value='';if(!source&&!scene&&!sample)sourceName='貼上的通知';analyze()},
 photo:showPhoto,
 crop:cropPicture,manual:()=>edit(),edit:i=>edit(Number(i)),prep:i=>edit(-1,Number(i)),continue:chooseOutput,confirmed:deliver,back:()=>review(),
 download:downloadCal,share:shareCal,wxHelp,wxCards,copyWX:()=>copyVisible('wxText'),copyURL:()=>copyVisible('wxURL'),
 google:i=>{const u=MobileCalendar.google(picked()[Number(i)]);indicate('請在 Google 日曆確認時間、提醒和帳戶，再按「儲存」。');window.open(u,'_blank','noopener,noreferrer')},
 shortcut:i=>{const u=MobileCalendar.shortcut(picked()[Number(i)]);indicate('若已安裝 InTimeHK，請按系統提示核對並儲存。未能開啟時，請改用 .ics。');window.location.href=u}
};
document.addEventListener('click',e=>{const a=e.target.closest('[data-do]');if(!a||a.disabled)return;const cb=actions[a.dataset.do];if(typeof cb==='function'){try{cb(a.dataset.i)}catch(e){toast(e.message||'操作未能完成，請重試。')}}});
main.addEventListener('change',e=>{
 if(e.target.id==='private'){privateVisit=e.target.checked;dirty=true;redraw('#private');return}
 const i=e.target.dataset.pick;if(i===undefined)return;if(events[i].slotGroup&&e.target.checked)events.filter(q=>q.slotGroup===events[i].slotGroup).forEach(q=>q.selected=false);events[i].selected=e.target.checked;dirty=true;redraw('[data-pick="'+i+'"]')
});
for(const id of ['cameraFile','albumFile']){
 $(id).onchange=e=>{const f=e.target.files?.[0];if(f)openPicture(f,-1,id==='cameraFile');else window.Lens?.cancel()};
 $(id).oncancel=()=>{if(screenName!=='busy')window.Lens?.cancel()}
}
document.addEventListener('paste',e=>{if(screenName!=='home'||dialog.open||TrialFeedback.active())return;const image=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(image){e.preventDefault();openPicture(image)}});
if(location.hash.startsWith('#plan='))sharedPreview();else if(location.hash==='#receipt')receiptDemo();else home();
window.addEventListener('hashchange',()=>{
 if(location.hash.startsWith('#plan=')){
   if(screenName==='home'||screenName==='invite')sharedPreview();
   else modal('開啟另一份分享日程？','<p>本頁未儲存的修改會清除。已下載的日曆檔不受影響。</p><div class="bottom">'+btn('keepPlan','保留本頁','outline')+btn('showPlan','開啟日程','solid')+'</div>')
 }
});
if(location.hash==='#feedback'&&location.protocol!=='file:')TrialFeedback.open();
else if(location.hash==='#delivery-test'&&location.protocol!=='file:')TrialFeedback.check();
else if(location.hash==='#verify'&&location.protocol!=='file:')TrialFeedback.verify();
// Use the installed fonts first. Request full OCR assets only when needed.
