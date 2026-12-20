(function(root){
'use strict';
/* Domain-aware date and reminder policy. Neither the example catalogue nor
 * event outcomes are inputs. Only the notice and the local clock are used. */
const Core=root.ChatParse||(typeof module==='object'?require('./chatparse.js'):null);
const Work=root.Gan||(typeof module==='object'?require('./engine.js'):null);
const Flow=root.TaskFlow||(typeof module==='object'?require('./tasks.js'):null);
const T=Core.temporal, pad=n=>String(n).padStart(2,'0');
const hkNow=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
const unique=a=>[...new Set(a.filter(Boolean))];
const workQuote=/[報报][價价]|quotation|submit (?:the )?quote|quote (?:due|by)/i;
const workMeeting=/客[戶户]|[會会][議议]|[開开][會会]|[會会]面|[見见]面|面[談谈試试]|通[話话]|電話|\b(?:meeting|meet|client|review|call|zoom|teams)\b/i;
const member=/[會会][員员]|[優优]先|[預预]售|pre[ -]?sale|priority (?:booking|sale)|early bird|members? (?:sale|access)/i;
const publicSale=/公[開开].{0,4}(?:[發发開开]售|售票|[訂订购購]票)|[開开]票|[搶抢]票|[開开]售|售票[開开]始|正式[發发]售|[門门]票[發发]售|公售|general (?:on[ -]?)?sale|public (?:sale|booking)|tickets? (?:go |goes )?on sale/i;
const show=/演唱[會会]|音[樂乐][會会]|演出|[開开][場场]|[開开]演|[開开]唱|[場场]次|concert|show(?:time)?\b|performance|gig\b/i;
const takeoff=/航班|航[機机]|起[飛飞]|[離离]港|\bflight\b|\bdeparts?\b|departure/i;
const checkin=/登[機机]|值[機机]|check[ -]?in/i;
const bag=/[寄託托][艙舱運运]|行李|bag(?:gage)? drop/i;
const board=/登[機机](?:[門门口閘闸]|[時时][間间])|[開开]始登[機机]|boarding|gate clos/i;
const clinic=/[覆複复][診诊]|[門门][診诊]|[醫医]院|就[醫医診诊]|[診诊]所|看[醫医]生|[診诊]症|[牙眼]科|clinic|hospital|medical appointment|doctor'?s? appointment/i;
const bill=/[發发出][單单]日|[帳账賬][单單]|[繳缴][費费款]|付款|[還还]款|電費|水[費费]|電訊費|payment due|bill(?:ing)? date|statement date|internet bill/i;
const issue=/[發发出][單单](?:日期|日|時間)?|[結结][帳帐賬]日|[帳账賬][單单](?:日|期)|[賬帳账]期|statement date|bill(?:ing)? date|invoice date|issued on/i;
const register=/[報报]名|[註注][冊册]|registration|register by/i;
const delivery=/交件|交稿|[遞递]交|提交|[繳缴]交|上[傳传]作品|交作品|截稿|submission|submit(?: by)?/i;
const contest=/[賽赛]事|比[賽赛]|挑[戰战][賽赛]|徵[文集]|征[文集]|[獎奖][學学]金|申[請请][編编][號号]|competition|contest|application number/i;
const friends=/[練练]球|踢球|打球|[訓训][練练]|[練练][習习]|[籃篮足排網网羽毛乒乓]球|聚[會会餐]|聚一聚|[晚午]餐|聚[飲饮]|燒烤|行山|hiking|dinner|lunch|football|basketball|badminton|practice|team training/i;
const zone=/\b(?:PST|EST|PDT|EDT|GMT|BST|UTC|JST|KST|AEST|CET|IST)\b|(?:[東东]京|[當当]地|日本|海外|[紐纽][約约]|首[爾尔]|[倫伦]敦|[歐欧]洲|巴黎|美國|美国)[時时][間间]|local time/i;
const cutoff=/截止|限期|到期|最[遲迟]|[關关][閉闭門门]|前(?:要|[繳缴]|完成|提交|\s|$)|dead\s*line|clos(?:e|es|ing)|before|\bdue\b|\bby\b/i;
const optionalTime=/可[選选]|可[以否]?(?:約|约)|[二選选]一|或(?:者)?|[擇择揀挑]一|[任選选]一|either|\bor\b|options?|choose one|available times/i;
const checkAhead=/(?:提前|早到|提早|(?:[預预][約约]|[覆复複][診诊]|[門门][診诊]|看[診诊])(?:[時时][間间])?前)\s*(\d{1,3})\s*分[鐘钟]?(?:[到達达院]|\s)*(?:[報报]到|[登註注][記记冊册]|取[籌筹]|到場|抵達)|(?:arrive|check[ -]?in)\s*(\d{1,3})\s*(?:min(?:ute)?s?)\s*(?:early|before)/i;
const moved=/改[為为至到期成作]|改在|延[後后遲迟至]|推[遲迟]|提前[至到]|[調调]整[至到为為]|更改[到至為为]?|moved? from|reschedul\w*(?: (?:to|for))?|moved? to|changed? to|postponed to/i;
const spec={
 entryStart:['開始報名','event',10,[10,30,60]],
 applyStart:['開放申請','event',10,[10,30,60]],
 siteCheck:['活動現場登記','event',30,[15,30,60]],
 quote:['發送報價單','deadline',30,[30,60,120]],
 meet:['與客戶開會','event',15,[15,30,60]],
 presale:['會員優先訂票','event',10,[10,30,60]],
 sale:['公開發售','event',10,[10,30,60]],
 show:['演唱會開場','event',60,[30,60,120]],
 online:['網上辦理登機','event',30,[10,30,60]],
 drop:['行李寄艙截止','deadline',60,[30,60,120]],
 counter:['辦理登機截止','deadline',60,[30,60,120]],
 boarding:['登機','event',30,[15,30,60]],
 gate:['登機閘口關閉','deadline',30,[15,30,60]],
 flight:['航班起飛','event',120,[60,120,180]],
 arrival:['航班抵達','event',0,[0,15,30]],
 check:['到院報到','event',60,[30,60,120]],
 visit:['覆診預約','event',30,[15,30,60]],
 bill:['繳費截止','deadline',1440,[60,1440,2880]],
 entry:['報名截止','deadline',1440,[60,1440,2880]],
 apply:['申請截止','deadline',1440,[60,1440,2880]],
 submit:['提交作品截止','deadline',1440,[60,1440,2880]],
 meetup:['集合','event',30,[15,30,60]],
 play:['足球練習','event',15,[15,30,60]],
 meal:['朋友聚餐','event',30,[15,30,60]],
 form:['交回回條','deadline',1440,[60,1440,2880]],
 trip:['校外考察','event',30,[15,30,60]]
};
function category(text){
 if((member.test(text)||publicSale.test(text)) && (show.test(text)||/[票售]|sale|booking/i.test(text)))return 'tickets';
 if(takeoff.test(text)||board.test(text)||bag.test(text)&&checkin.test(text))return 'flight';
 if(clinic.test(text))return 'clinic';
 if(workQuote.test(text)||workMeeting.test(text)&&(/客[戶户]|client/i.test(text)||moved.test(text)))return 'client';
 if(bill.test(text)&&!contest.test(text)&&!register.test(text))return 'bill';
 if(contest.test(text)||/馬拉松|马拉松|越野[跑賽赛]|路跑[賽赛]|\bmarathon\b/i.test(text)||register.test(text)&&delivery.test(text))return 'contest';
 if(/回[條条執执]|[家校]長通告|家[長长]群|校外考察/.test(text))return 'family';
 if(friends.test(text))return 'friends';
 return '';
}
function roleOf(key,s){
 switch(key){
 case 'client':
   if(workQuote.test(s))return 'quote';
   if(workMeeting.test(s)||moved.test(s))return 'meet';break;
 case 'tickets':
   if(member.test(s))return 'presale';
   if(publicSale.test(s)||/[發发]售|售票|[賣卖]票|[購购]票/.test(s))return 'sale';
   if(show.test(s))return 'show';break;
 case 'flight':
   if(bag.test(s))return 'drop';
   if(board.test(s))return cutoff.test(s)?'gate':'boarding';
   if(checkin.test(s))return cutoff.test(s)?'counter':'online';
   if(/抵達|抵达|到港|arriv/i.test(s))return 'arrival';
   if(takeoff.test(s))return 'flight';break;
 case 'clinic':
   if(/[報报]到|[登註注][記记冊册]|到[達达]|抵[達达]|到[診诊]|取[籌筹]|arriv|check[ -]?in|registration/i.test(s))return 'check';
   if(clinic.test(s)||/[預预][約约]|appointment/i.test(s))return 'visit';break;
 case 'bill':
   if(/付款|[繳缴]|到期|[還还]款|限期|due|dead\s*line|pay by/i.test(s))return 'bill';
   if(issue.test(s))return 'ignore';break;
 case 'contest':
   if(delivery.test(s)&&!/申[請请][編编][號号]/.test(s))return 'submit';
   if(register.test(s)&&!/[個个]?工作[日天]/.test(s))return 'entry';
   if(/申[請请]/.test(s)&&cutoff.test(s))return 'apply';break;
 case 'friends':
   if(/聚[會会餐]|午[餐飯饭]|晚[餐飯饭]|聚[飲饮]|[燒烧]烤|dinner|lunch/i.test(s))return 'meal';
   if(/集合|[會会]合|[見见]面|meet(?:ing)? (?:at|point)|gather/i.test(s))return 'meetup';
   if(friends.test(s))return 'play';break;
 case 'family':
   if(/回[條条執执]/.test(s))return 'form';
   if(/考察|校外|旅行|[參参][觀观]|集合|活[動动]日期/.test(s))return 'trip';break;
 }
 return '';
}


// Narrow screenshots can break a year or a rescheduling phrase at the edge.
// Rejoin structured dates, times, actions and explicit change cues. Ordinary
// line breaks still delimit unrelated notices and contact details.
function restoreCalendarLines(input){
 if(!/[\r\n]/.test(input)||input.length>24000)return input;
 const full=/(^|[^\d])2\s{0,4}0\s{0,4}\d\s{0,4}\d\s{0,4}(?:年\s{0,4}\d(?:\s{0,4}\d)?\s{0,4}月\s{0,4}\d(?:\s{0,4}\d)?\s{0,4}[日号號]|[./-]\s{0,4}\d(?:\s{0,4}\d)?\s{0,4}[./-]\s{0,4}(?:0[ \t]*\n[ \t]*[1-9](?![.:：/時时點点])|[1-3][ \t]*\n[ \t]*\d(?=[日号號]|[ \t]*(?:[上下]午|早上|晚上|\d{1,2}[:：]\d\d))|\d{1,2})(?!\d))/g;
 return input.replace(/\r\n?/g,'\n')
   // Keep the verb and its object on the same side of a date boundary.
   .replace(/(取)[ \t]*\n[ \t]*(?=[消銷销])/g,'$1')
   .replace(/(回)[ \t]*\n[ \t]*(?=[條条執执])/g,'$1')
   .replace(/(交回|交[還还]|[簽签]妥|[遞递]交|提交|填妥|[時时]前|:\d\d前)[ \t]*\n[ \t]*(?=(?:交回|提交|交)?(?:回[條条執执]|[報报][價价][單单]|[報报]名表|作品|提案|建[議议][書书]))/g,'$1')
   .replace(full,(m,prefix)=>prefix+m.slice(prefix.length).replace(/[ \t]*\n[ \t]*/g,''))
   .replace(/(改|延|調整|调整)[ \t]*\n[ \t]*(?=[至到為为成][：: ]*(?:\d|[上下]午|早上|晚上))/g,'$1')
   .replace(/((?:改[至到為为成]|延至|調整至|调整至|moved to|rescheduled to)[：: ]*)\n[ \t]*(?=(?:20\d\d[年./-]|\d{1,2}月|\d{1,2}[:時时點点]|[上下]午|早上|晚上))/gi,'$1')
   .replace(/((?:改[至到為为成]|延至|調整至|调整至|moved to|rescheduled to)[：: ]*20\d\d[年./-]\d{1,2}[月./-]\d{1,2}[日号號]?)[ \t]*\n[ \t]*(?=\d{1,2}[:：]\d\d)/gi,'$1 ')
   .replace(/(\d[日号號])[ \t]*\n[ \t]*(?=(?:[上下]午|早上|晚上)?\d{1,2}[時时點点]|(?:[上下]午|早上|晚上)\d{1,2}[:：]\d\d)/g,'$1')
   .replace(/([上下]午|早上|晚上)[ \t]*\n[ \t]*(?=\d{1,2}[:：時时點点])/g,'$1')
   .replace(/([上下])[ \t]*\n[ \t]*午(?=\s*\d{1,2}[:：時时點点])/g,'$1午')
   .replace(/((?:[上下]午|早上|晚上|[日号號]|[至到])\d{1,2})[ \t]*\n[ \t]*(?=[時时點点]|[:：]\d\d)/g,'$1')
   .replace(/(\d{1,2}[時时點点]\d?)[ \t]*\n[ \t]*(?=\d{1,2}分)/g,'$1')
   .replace(/(\d{1,2})[ \t]*\n[ \t]*(?=[:：]\d\d)/g,'$1')
   .replace(/((?:[日号號]|[上下]午|早上|晚上|\d[./-]\d{1,2} )\d)[ \t]*\n[ \t]*(?=\d[時时點点:：])/g,'$1')
   .replace(/(\d{1,2}[:：]\d?)[ \t]*\n[ \t]*(?=\d{1,2}(?!\d))/g,'$1');
}

function cleanText(raw){
 return String(raw||'').slice(0,24000).split(/\r?\n/).map(s=>s.slice(0,1500))
  .filter(s=>!T.command.test(T.clean(s)))
  .map(s=>T.normalizedInput(s.replace(/https?:\/\/\S+/gi,'〔連結〕')))
  .filter(s=>s&&!T.channel.test(s)&&!/^\d\d?:\d\d(?:\s*(?:am|pm|✓+))?$/i.test(s)).join('\n')
}
function naturalTitle(role,line,key){
 if(role==='play'){
   const name=line.match(/(足球|[籃篮]球|排球|羽毛球|[網网]球|乒乓球|行山|跑步|打球|球[隊队]|[A-Z ]{2,20} training)([訓训][練练]|[練练][習习]|比[賽赛]|友[誼谊][賽赛])?/i);
   return name?name[0].trim():'運動安排'
 }
 if(role==='meal')return /午[餐飯饭]|lunch/i.test(line)?'朋友午餐':/聚[會会]/.test(line)?'朋友聚會':'朋友聚餐';
 if(role==='meet'&&!/客[戶户]|client|[報报][價价]/i.test(key))return /面[試试]/.test(line)?'面試':'會議';
 if(role==='meet'&&/通[話话]|致電|電話|打給|電話|phone call/i.test(line))return '聯絡客戶';
 if(role==='presale'&&!/[會会][員员]|member/i.test(line))return '優先訂票';
 if(role==='show'&&!/演唱[會会]|音[樂乐][會会]|concert/i.test(key))return '演出開始';
 if(role==='submit'&&!/作品/.test(key))return '交件截止';
 if(role==='visit'&&!/[覆复複][診诊]/.test(key))return '門診預約';
 return spec[role]?.[0]||'活動提醒'
}
function rowsFor(text,key){
 const rows=[];
 // Clause boundaries retain an explicitly mentioned day for later times.
 for(const line of text.replace(/\.\s*(?=(?:(?:the|your|our)\s+)?(?:Quotation|Quote|Please|Submit|Public|Concert|Payment|Meet(?:ing)?|Flight|Billing|Deadline|Check|Boarding|Tickets?|General sale|Sale)\b)/gi,'.\n').split(/[\n;。!！]+/)){
   let current='';
   const add=()=>{if(!current)return;for(const piece of T.split(current))rows.push({s:piece.text.trim(),d:piece.dt,raw:piece.raw});current=''};
   for(const fragment of line.split(/,(?!\s*20\d\d(?:$|\D))/)){
     const a=fragment.trim();if(!a)continue;
     if(current&&((T.clocks(current).length&&T.clocks(a).length&&!moved.test(a)&&!(key==='client'&&optionalTime.test(current+a)&&!workQuote.test(a)))||(T.dates(current).length&&T.dates(a).length)||T.placeLabel.test(a)))add();
     current+=(current?', ':'')+a
   }
   add()
 }
 return rows
}
function specialize(text,key,today){
 // A venue change alone does not change the day or the clock.
 if(key==='client')text=text.replace(/(地[點点]|地址|[場场]地|[會会][議议]室)\s*(?:更?改[至到為为]|調整至|调整至)\s*/g,'$1:');
 const rows=rowsFor(text,key),known=[],warnings=[],list=[],info=[];
 let current,previousRole='',previousPart='',before,skip=false;
 rows.forEach(({d},row)=>{if(d){d.row=row;if(d.year&&T.valid(`${d.year}-${pad(d.month)}-${pad(d.day)}`))known.push(d)}});
 const note=t=>warnings.push(t);
 for(let j=0;j<rows.length&&list.length<24;j++){
   const {s,raw,d}=rows[j],next=rows[j+1];
   if(!s)continue;
   if(T.relative.test(s)&&!d){
     if(key==='client'&&moved.test(s)){
       const role=roleOf(key,s)||previousRole||before?.role||list[list.length-1]?.role;
       for(const e of list)if(e.role===role&&e.date===current?.date)e.obsolete=true;
       before=null;previousRole='';previousPart='';
     }
     note('相對日期須核對原訊息發送日。請補上完整日期。');current=null;continue
   }
   let own=roleOf(key,s);
   if(key==='client'){
     // A meeting-minutes heading does not turn a completed draft into a meeting.
     if(!d&&/[會会][議议](?:紀要|纪要|記錄|记录|摘要)|minutes of (?:the )?meeting/i.test(s))own='';
     if(d&&!own&&/(?:已(?:[經经])?(?:提交|[發发]送|交付|交[齊齐]|完成)(?:了)?(?:初稿|草稿|[報报]告|文件)|(?:first )?draft (?:sent|submitted|delivered))/i.test(s)){
       previousRole='';previousPart='';current=null;continue
     }
   }
   const matches=T.clocks(s),location=T.locationOf(s);
   if(key==='clinic'&&matches.length&&checkAhead.test(s))own='visit';
   if(T.cancelled.test(s)&&!/取消(?:政策|條款|条款)/.test(s)){
     if(own||!d){
       for(const x of list)if(!own||x.role===own)x.obsolete=true;
       if(!d&&!own)skip=true
     }
     current=null;previousRole='';note('發現取消或待定的安排，請在原文核實。');continue;
   }
   if(d){
     const issueWarnings=new Set();
     const date=T.assignDate(d,known,today,issueWarnings);
     if(!T.valid(date)){current=null;note('通知有不成立的日期，請對照原文。');continue}
     current={date,issueWarnings,raw,at:j};
   }
   if(location&&!d&&!matches.length){
     const last=list[list.length-1];
     if(last&&!last.location){last.location=location;last.quote+='\n'+raw}
     continue
   }
   if(own==='ignore'){
     if(current&&d)info.push(`${+current.date.slice(5,7)} 月 ${+current.date.slice(8)} 日是發單日，未列為繳費限期。`);
     current=null;previousRole='';previousPart='';continue
   }
   if(!d&&!matches.length){
     if(key==='client'&&current&&/(?:改至|改到|改期|延期|推[遲迟]|延[後后]|[調调]整至|moved to|rescheduled|postponed)\s*[:：]?\s*[\d./-]*$/i.test(s)
       &&!/(?:地[點点]|[場场]地|[會会][議议]室|地址|樓層|楼层|venue|room|address)/i.test(s)&&!next?.d&&!T.clocks(next?.s||'').length){
       const role=own||previousRole||before?.role||list[list.length-1]?.role;
       for(const a of list)if(a.role===role&&a.date===current.date)a.obsolete=true;
       note('新時間未列明，請對照原文補充。舊安排不會加入。');
       current=null;before=null;previousRole='';previousPart='';continue
     }
     previousRole=own;previousPart=own?s:'';
     if(own&&current&&current.at+1===j&&!next?.d&&!T.clocks(next?.s||'').length&&T.clocks(current.raw).length){
       const last=list[list.length-1];if(last&&last.date===current.date&&last.role===own)last.quote+='\n'+raw
     }
     continue
   }
   let role=own||previousRole;
   // A date heading or a notice broken across lines by a camera.
   const nextTime=next&&!next.d&&T.clocks(next.s).length>0;
   if(!role&&d&&next&&!next.d&&!nextTime)role=roleOf(key,next.s);
   if(!matches.length&&d&&nextTime){previousRole=role;previousPart=s;continue}
   if(!role&&moved.test(s)&&before)role=before.role;
   if(!role&&moved.test(s)&&list.length)role=list[list.length-1].role;
   if(!role&&key==='tickets'&&d&&/演出|開場|演唱會/.test(previousPart))role='show';
   if(!current||j-current.at>9||!role||role==='ignore')continue;
   const context=[previousPart,s].filter(Boolean).join(' ');
   if(!matches.length&&!d)continue;
   if(skip&&!moved.test(s)){skip=false;continue}
   if(!matches.length && (T.old.test(s)||T.cancelled.test(next?.s||'')) && !moved.test(s)){before={role,date:current.date};continue}
   const warn=new Set(current.issueWarnings);
   const order=s.search(moved);
   if(key==='client'&&order>=0){
     const after=s.slice(order),hasNewDate=T.dates(after).length>0;
     const relative=T.relative.test(after)&&!hasNewDate;
     const incomplete=!hasNewDate&&!T.clocks(after).length&&
       (T.old.test(s)||T.dates(s.slice(0,order)).length||T.clocks(s.slice(0,order)).length||/(?:至|為|为|到|成|to)[:：\s\d]*$/i.test(after));
     if(relative||incomplete){
       for(const a of list)if(a.role===role&&a.date===current.date)a.obsolete=true;
       note('通知提到改期，但未能確認新日期或時間。請對照原文補充，舊安排不會加入。');
       previousRole='';previousPart='';before=null;current=null;continue;
     }
   }
   let target=s,from='',priorDate='';
   if(order>=0&&matches.length>=2&&/(?:moved?|rescheduled|changed|postponed)\s+from/i.test(s)&&/\bto\b/i.test(s.slice(matches[0].b,matches[1].a))){
     from=T.timing(matches[0].raw,new Set()).time;
     if(!matches[0].am&&!matches[0].pm&&matches[1].pm&&matches[0].h<12)from=pad(matches[0].h+12)+':'+pad(matches[0].min);
     target=s.slice(matches[1].a);
   }else if(order>=0&&T.clocks(s.slice(order)).length){
     const old=s.slice(0,order);
     if(T.clocks(old).length)from=T.timing(old,new Set()).time;
     target=s.slice(order);
     if(/下午|晚上|夜晚/.test(old)&&!/(上午|早上|下午|晚上|[ap]m)/i.test(target)&&T.clocks(target)[0]?.h<12)target='下午'+target.slice(target.search(/\d/))
   }
   const val=T.timing(target,warn);
   if((T.old.test(s)||next?.d&&moved.test(next.s)&&(!roleOf(key,next.s)||roleOf(key,next.s)===role))&&order<0){
      before={role,time:val.time,date:current.date,raw};
      if(!moved.test(next?.s||''))note('有原定時間，請檢查改期通知。');
      previousRole=role;continue;
   }
   if(order>=0){
     const original=list.filter(x=>!x.obsolete&&x.role===role).slice(-1)[0];
     if(before?.role===role){from=before.time||from;priorDate=before.date;before=null}
     if(original&&(!from||from===original.time)){from=from||original.time;priorDate=original.date;original.obsolete=true}
     if(!val.time&&matches.length)continue;
   }
   if(next&&T.cancelled.test(next.s)&&!next.d&&!roleOf(key,next.s)){note(/待定|另行通知|未確定|to be confirmed/i.test(next.s)?'原安排有變，時間待定。請等候確認。':'收到取消訊息，沒有加入舊時間。');continue}
   let quote=unique([current.raw,previousPart,raw]).join('\n').slice(0,450);
   const places=location||(next&&!next.d?T.locationOf(next.s):'');
   if(places&&next&&!location)quote+='\n'+next.raw;
   const mark=s.match(T.dayName);
   if(mark){let dow=mark[4]?'sun mon tue wed thu fri sat'.split(' ').indexOf(mark[4].slice(0,3).toLowerCase()):'日一二三四五六'.indexOf((mark[1]||mark[2]||mark[3]).replace('天','日'));
     if(dow!==new Date(current.date+'T00:00:00Z').getUTCDay())warn.add('日期與星期不符，請查證。')}
   if(!d&&current.at!==j&&!/(當天|当天|同日|當日|当日)/.test(s)&&!T.dates(current.raw).length)warn.add('請核對同日的安排。');
   const title=naturalTitle(role,context,text);
   const obj={role,title,kind:spec[role][1],date:current.date,...val,quote,location:places,warning:[...warn].join(''),from,priorDate,changed:order>=0,unchanged:/不[變变]|照[常舊旧]|仍|unchanged|still/i.test(s)};
   if(order>=0&&!from)obj.warning+='發現改期，請核對最新時間。';

   if(role==='meet'&&!obj.changed&&matches.length>=2&&optionalTime.test(s)&&!matches.some(m=>m.invalid)){
     const groupID='pick-'+j;
     const alternatives=matches.slice(0,6);
     for(let k=0;k<alternatives.length;k++){
       const m=alternatives[k],pre=alternatives[k-1],w=new Set(current.issueWarnings);
       let time=m.raw;
       if(!m.am&&!m.pm&&m.h<12&&(pre?.pm||matches[0].pm))time='下午'+time;
       const value=T.timing(time,w);
       list.push({...obj,...value,title,slotGroup:groupID,warning:[...w].join('')})
     }
     info.push('客戶提供多個會議時段。先確認其中一個，選取後會取消同組其他時段。');
   }else list.push(obj);

   previousRole='';previousPart='';
 }
 // Disambiguate multiple appointment times and keep the full transfer visible.
 const all=list.filter(x=>!x.obsolete);
 if(key==='clinic'){
   
   const loc=all.find(x=>x.location)?.location;
   const advise=text.split(/[。；;、\n]/).filter(x=>!/(?:不必|[無无]需|不用|毋須|不需要|取消|do not|no need|not required)/i.test(x)).join('\n').match(checkAhead),visit=all.find(x=>x.role==='visit');
   if(advise&&visit?.time&&all.filter(x=>x.role==='visit').length===1&&!all.some(x=>x.role==='check')){
     const n=Number(advise[1]||advise[2]);
     if(n>0&&n<=240){
       const start=new Date(Date.parse(visit.date+'T'+visit.time+':00Z')-n*60000).toISOString();
       all.push({...visit,role:'check',date:start.slice(0,10),time:start.slice(11,16),title:'到院報到',hasEnd:false,minutes:Math.min(n,10),warning:(visit.warning||'')+'按通知提前 '+n+' 分鐘推算，請核對。',quote:unique([visit.quote,advise[0]]).join('\n'),changed:false,from:'',priorDate:''});
       info.push('已按通知從預約時間倒推 '+n+' 分鐘，請確認報到時間。')
     }
   }

   if(loc)for(const x of all)if(!x.location)x.location=loc
 }
 return {events:all,info,warnings};
}


// Keep the inferred action separate from both published deadlines. Rebuild
// the suggestion when a source date is edited, preserving a manual opt-out.
function syncEarly(events,plan,now=hkNow()){
 const old=events.find(a=>a.isEarly);
 const discard=()=>{if(old)events.splice(events.indexOf(old),1)};
 if(!plan||!plan.date||plan.past||plan.date>=plan.reg.date||plan.reg.completed||plan.sub.completed)return discard();
 const {reg,sub,date,lead}=plan;
 const stamp=[reg.date,sub.date,lead].join('/');
 if(old?.basis===stamp)return old;
 // Never preselect a target whose eligibility depends on conflicting dates.
 const uncertain=plan.unknown||[reg,sub].some(a=>!a.selected&&!old||/不符|時區|多個|未能|格式不明/.test(a.warning||''));
 let time='09:00';
 if(date===now.slice(0,10)&&time<=now.slice(11,16)){
   const next=new Date(Date.parse(now.slice(0,16)+':00Z')+10*60000).toISOString();
   if(next.slice(0,10)!==date){plan.past=true;return discard()}
   time=next.slice(11,16)
 }
 const e={isEarly:true,role:'early',kind:'prep',basis:stamp,title:'提早報名 · 預留取號時間',
   date,time,alarm:0,options:[0,30,60,1440],minutes:15,hasEnd:false,location:'',notes:'',
   warning:uncertain?'這是推算日期，請先核對兩個期限及假期。':'',
   quote:'交件日 '+sub.date+'，倒推 '+lead+' 個工作日。報名截止日為 '+reg.date+'。時間可自行調整。',
   selected:!uncertain&&(old?old.selected:true)};
 if(old?.edited){
   // An earlier personal reminder is still useful after an extension.
   if(old.date<=date&&old.date+'T'+old.time>=now.slice(0,16)){
     e.date=old.date;e.time=old.time;e.alarm=old.alarm;e.title=old.title;e.edited=true;
     e.minutes=old.minutes;e.hasEnd=old.hasEnd;e.location=old.location;e.notes=old.notes;
   }else e.warning+='原有提早提醒已不適用，請確認重新推算的日期。'
 }
 discard();events.push(e);events.sort(byPriority);return e;
}

function suggest(events,raw,today){
 const reg=events.find(x=>x.role==='entry'),sub=events.find(x=>x.role==='submit');
 if(!reg||!sub||events.filter(e=>e.role==='entry'||e.role==='submit').length!==2||
   !/(申請|申请|報名|报名)?[編编][號号]|(?:application|registration|reference) (?:number|id)/i.test(raw))return null;
 if(/(?:不需|[無无毋][需須须]|不用|不必).{0,12}[編编][號号]|(?:[編编][號号]).{0,8}(?:非必[須须填]|可免填)|(?:number|id) (?:is )?(?:not required|optional)/i.test(raw))return null;
 const nums={'一':1,'二':2,'兩':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
 const days=raw.normalize('NFKC').replace(/([一二兩两三四五六七八九十])(?=\s*[個个]?\s*工作[日天])/g,s=>nums[s]);
 const spans=[...days.matchAll(/(?:^|\D)(\d{1,3})\s*(?:個|个)?\s*(?:工作[天日]|(?:working|business)\s+days?\b)/gi)];
 if(!spans.length)return null;
 const relevant=spans.filter(m=>/[編编][號号]|(?:application|registration|reference) (?:number|id)/i.test(days.slice(Math.max(0,m.index-55),m.index+m[0].length+55).split(/[。\n；;]/).find(s=>s.includes(m[0].trim()))||''));
 const group=relevant.length?relevant:spans;
 if(new Set(group.map(s=>s[1])).size>1)return null;
 const m=group[0];
 const lead=m?Number(m[1]):0;
 if(lead<1||lead>30)return null;
 // If submission falls on a closed day, the number must arrive by
 // the previous working day. Only then count back the processing time.
 const usable=Work.isWorkday(sub.date)?sub.date:Work.shift(sub.date,-1);
 const date=Work.shift(usable,-lead);
 if(!date)return null;
 const latest=date<reg.date?date:reg.date;
 const target=Work.isWorkday(latest)?latest:Work.shift(latest,-1);
 if(!target)return null;
 const actual=Work.shift(reg.date,lead);
 const risk=actual>sub.date?'late':actual===sub.date?'same':'safe';
 return {date:target,reg,sub,actual,risk,lead,past:target<today,unknown:![reg.date,sub.date,target].every(s=>/^202[67]-/.test(s))}
}
// A dated poster is an event, not a registration deadline. Its other
// month/day captions may be across New Year. Keep them opt-in and preserve
// the printed period of day without assigning an unconfirmed start time.
function posterPlan(input,today){
 if(input.length>1800)return;
 const lines=input.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length<2||lines.length>10)return;
 const [title,stamp,...details]=lines;
 if(title.length>90||!/[\u3400-\u9fff]{2,}(?:[賽赛]|馬拉松|马拉松|健行|徒步|嘉年華|嘉年华|音樂節|音乐节|演唱會|演唱会|展覽|展览)$/.test(title))return;
 if(/取消|延期|更改|改期|[報报]名|截止|已完成|已[結结]束/.test(input))return;
 const m=stamp.match(/^(20\d{2})[.年/-](\d\d?)[.月/-](\d\d?)日?$/);
 if(!m||/\d{4}/.test(title)&&!title.includes(m[1]))return;
 const anchor=m[1]+'-'+pad(m[2])+'-'+pad(m[3]);
 if(!T.valid(anchor))return;
 const side=[],summary=[],year=Number(m[1]);
 let location='';
 for(const row of details){
   const place=row.match(/^(?:地[點点]|地址)[：:]\s*([\u3400-\u9fff]{2,32})$/);
   if(place&&!location){location=place[1];continue}
   const sub=row.match(/^(\d{1,2})[.月/-](\d{1,2})日?\s*(早上?|上午|中午|下午|晚上?)\s*[|｜]?\s*([\u3400-\u9fff]{2,16})$/);
   if(!sub)return;
   const choices=[year,year-1,year+1].map(y=>y+'-'+pad(sub[1])+'-'+pad(sub[2])).filter(T.valid);
   const gap=d=>Math.abs(Date.parse(d)-Date.parse(anchor))/86400000;
   const nearest=choices.sort((a,b)=>gap(a)-gap(b))[0];
   if(!nearest||gap(nearest)>31){
     summary.push('部分配套活動日期與主活動相隔較遠或無效，請核對原圖。');continue
   }
   const period=({早:'早上',晚:'晚上'})[sub[3]]||sub[3];
   if(!side.some(s=>s.title===sub[4]&&s.date===nearest&&s.period===period))
     side.push({title:sub[4],date:nearest,period,quote:row});
 }
 const events=[{title,date:anchor,location,quote:[title,stamp,location].filter(Boolean).join('\n')},
   ...side.sort((a,b)=>a.date.localeCompare(b.date))].map((a,i)=>{
   const past=a.date<today;
   return {...a,role:i?'posterExtra':'posterMain',kind:'event',time:'',minutes:30,hasEnd:false,
     alarm:null,options:[15,30,60],location:a.location||'',selected:!i&&!past,
     notes:i?'海報標示'+a.period+'，年份按主活動日期推算。':'',
     warning:past?'日期已過，請核對。':''}
 });
 if(side.length)summary.push('配套活動的年份按主活動推算，請核對後再勾選。');
 return {key:'poster',events,info:summary,warnings:[],plan:null,completed:[],missing:'',stepsFor:()=>[]}
}

// A dated headline and a more precise start on the same race day are
// one appointment. Keep packet pickup and registration as separate actions.
function prioritizeRace(items,text,info,registered){
 if(!/(?:馬拉松|马拉松|越野|路跑|長跑|长跑|跑步|起跑|鳴槍|鸣枪|marathon|trail run)/i.test(text))return items;
 const start=/起跑|出[發发]鳴槍|[鳴鸣][槍枪]|[開开]跑|race start|start of (?:the )?race/i;
 const raceTitle=/馬拉松|马拉松|越野|路跑|長跑|长跑|挑[戰战][賽赛]|[競竞][賽赛]日|比[賽赛]日|[賽赛]事日期|^比[賽赛]$|marathon|trail run|race day/i;
 const discount=/早[鳥鸟]|早[報报]優惠|early[ -]?bird/i;
 const later=items.filter(a=>a.role==='entry'&&!discount.test(a.quote)&&cutoff.test(a.quote));
 const hidden=new Set();
 for(const a of items){
   if(a.kind==='deadline'&&discount.test(a.quote)&&later.some(e=>e.date+e.time>a.date+a.time)){
     if(registered&&later.length===1){hidden.add(a);continue}
     a.role='earlyBird';a.title='早鳥優惠截止';a.optional=true;
     info.push('另有正式報名限期，早鳥優惠可按需要勾選。')
   }
 }
 for(const a of items.filter(e=>e.kind==='event'&&e.time&&start.test(e.quote)&&!e.role)){
   const heads=items.filter(b=>b.kind==='event'&&!b.role&&!b.time&&a.date===b.date&&raceTitle.test(b.title)&&!start.test(b.title)&&!/[領领]取|物[資资]|接[駁驳]|[組组]別|集合|[頒颁][獎奖]|[報报]到|派[發发]|取消|改期/.test(b.title));
   if(heads.length!==1)continue;
   const main=heads[0],starts=items.filter(b=>b.date===a.date&&b.kind==='event'&&b.time&&start.test(b.quote));
   if(starts.length!==1||/\d\s*(?:km|公里)|[組组][別别]|分[組组]/i.test(a.quote)){
     main.optional=true;a.optional=true;
     info.push('請按參賽組別選擇起跑時間，或只勾選比賽日期。');continue
   }
   if(a.location&&main.location&&a.location!==main.location)continue;
   a.title=main.title+' · 起跑';a.location=a.location||main.location;
   a.quote=unique([main.quote,a.quote]).join('\n').slice(0,450);
   a.warning=unique([main.warning,a.warning]).join('');
   hidden.add(main);
   info.push('比賽日期和起跑時間已合併為一項。')
 }
 return items.filter(a=>!hidden.has(a));
}


// Resolve deictic language only against a date the user supplies. A screenshot
// can be months older than the device clock. Weeks start on Monday in this UI.
const relativeCue=/(?:大[後后]天|[聽听]日|明[天日早晚朝]|今[天日早晚]|[後后][天日])|(?:下|本|今|這|这)(?:個|个)?(?:[週周]|星期|禮拜|礼拜)[一二三四五六日天]|(?:明年|今年)(?=\s*[\d一二三四五六七八九十]{1,2}\s*月)|\b(?:the day after tomorrow|day after tomorrow|tomorrow|today|tonight|(?:next|this) (?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?))\b/gi;
const calDay=s=>s.slice(0,4)+'年'+Number(s.slice(5,7))+'月'+Number(s.slice(8))+'日';
function translateDay(cue,base){
 const d=new Date(base+'T00:00:00Z');
 if(/年$/.test(cue))return {label:(d.getUTCFullYear()+(cue[0]==='明'?1:0))+'年'};
 let days=0,weekly=false;
 if(/(?:[週周]|星期|[禮礼]拜)|^(?:this|next) /i.test(cue)){
   weekly=true;
   let n='日一二三四五六'.indexOf(cue.slice(-1).replace('天','日'));
   if(n<0)n=['sun','mon','tue','wed','thu','fri','sat'].indexOf(cue.split(' ')[1].slice(0,3).toLowerCase());
   days=(n+6)%7-(d.getUTCDay()+6)%7+(/^(?:下|next)/i.test(cue)?7:0)
 }else days=/^大/.test(cue)?3:/^[後后]|day after/i.test(cue)?2:/^明|[聽听]|^tomorrow/i.test(cue)?1:0;
 d.setUTCDate(d.getUTCDate()+days);
 const date=d.toISOString().slice(0,10);
 return {date,weekly,label:calDay(date)+(/[早朝]$/.test(cue)?'早上':/晚$|tonight/i.test(cue)?'晚上':'')};
}
function references(input,sent='',today=hkNow().slice(0,10)){
 const base=T.valid(sent)&&sent<=today?sent:'';
 const map=new Map();
 const text=input.split(/\r?\n/).map(line=>{
   if(T.command.test(T.clean(line))||T.channel.test(line.trim())||/^\s*(?:today|今天|今日)\s*$/i.test(line))return line;
   const src=T.clean(line);
   relativeCue.lastIndex=0;
   if(!relativeCue.test(line))return line;
   if(!T.clocks(src).length&&!T.dates(src).length&&!/報名|报名|提交|交件|申[請请]|截止|集合|開會|开会|會議|会议|覆診|活动|活動|演出|[約约]|取件|領取|上[課课]|售票|[開开]票|[繳缴]費|deadline|meeting|appointment|due|workshop/i.test(src))return line;
   return line.replace(relativeCue,(word,at,s)=>{
     const left=s.slice(0,at),right=s.slice(at+word.length);
     if(/^之/.test(right)&&/日$/.test(word))return word;
     if(/(?:直至?|截|到)$/.test(left)&&/^今[天日]$/.test(word)&&!/\d|[時时點点]/.test(right))return word;
     if(/^[（(]?\s*(?:20\d\d年)?\d{1,2}月\d{1,2}[日号號]/.test(right)&&!word.endsWith('年'))return word;
     if(/^(?:今|明|後|后)日$/.test(word)&&/(?:明|之|最|截|落|事|日|以|生|報|报)$/.test(left))return word;
     const r=base?translateDay(word,base):{};
     if(!map.has(word)&&map.size<16)map.set(word,{cue:word,...r});
     if(!base)return word;
     return r.label+(/^[a-z]/i.test(word)?' ':'')
   })
 }).join('\n');
 return {text,base:map.size?base:'',matches:[...map.values()]};
}

// A time range for an application has a different purpose from a sales
// opening or a class duration. Keep the original line for human verification.
function closingLines(input,today){
 let invalid=false;
 const ranges=[];
 const text=input.split('\n').map(line=>{
   if(!/(?:[報报]名|申[請请]|[遞递]交|交件|提交|registration|enrol+ment|application|submission)/i.test(line))return line;
   const s=T.normalizedInput(line);
   if(T.command.test(s)||/開票|[發发]售|售票|開售|开售|普[通遍]票|presale|on sale|繳費|缴费|付款|改[至為为期到]|延[期至]|postpone|reschedul|延期/i.test(s))return line;
   const ds=T.dates(s);
   if(ds.length===1){
     const short=s.slice(ds[0].b).match(/^\s*(?:至|到|~|-)\s*(\d{1,2})[日號号]/);
     if(short&&/月/.test(ds[0].match)){
       const part=short[0].match(/\d{1,2}[日號号]$/)[0],b=ds[0].b+short[0].length;
       ds.push({...ds[0],a:b-part.length,b,match:part,day:+short[1]})
     }
   }
   if(ds.length!==2)return line;
   const [a,b]=ds,head=s.slice(0,a.a);
   if(!/(?:[報报]名|申[請请]|交件|[遞递]交|提交)(?:[日时時期段間间為为由自從从起止]|[開开]始|[開开]放|[作產产品資资料冊册]{1,5}(?:期|日期|時|时))|(?:registration|enrol+ment|application|submission)(?:s)?\s*(?:period|window|dates?|from|open|:)/i.test(head))return line;
   const sep=s.slice(a.b,b.a);
   if(!/^\s*(?:\([^)]{1,20}\))?\s*(?:(?:at\s*)?(?:上午|下午|中午|晚上)?\s*\d\d?(?:[:時时點点]\d{0,2}分?)?\s*(?:[ap]m)?)?\s*(?:起\s*)?(?:-|~|至|到|until|to|through)\s*$/i.test(sep))return line;
   const caution=new Set();
   const from=T.assignDate(a,[],today,caution);
   if(!b.year&&a.year)b.year=a.year+(a.month-b.month>6?1:0);
   const to=T.assignDate(b,[],today,caution);
   if(!T.valid(from)||!T.valid(to)||to<from){invalid=true;return ''}
   const tail=s.slice(b.b),kind=/submission|[遞递]交|提交|交件/i.test(head)?'submit':/申[請请]|application/i.test(head)?'apply':'entry';
   const title=kind==='entry'?'報名截止':kind==='apply'?'申請截止':/作品/.test(head)?'提交作品截止':'交件截止';
   const label=title+'：'+calDay(to)+tail;
   ranges.push({from,to,kind,source:line,title,note:[...caution].join('')});
   return label
 }).join('\n');
 return {text,ranges,invalid}
}
function cleanRoleWarnings(arr,key){
 if(key!=='contest')return;
 for(const e of arr){
   if(!['entry','submit'].includes(e.role)||arr.some(z=>z!==e&&e.role===z.role))continue;
   if(!e.warning||!e.warning.includes('同名項目')||!arr.some(a=>a!==e&&['entry','submit'].includes(a.role)&&a.role!==e.role&&a.warning?.includes('同名項目')))continue;
   if(!arr.some(a=>a.role==='submit'&&/交件|提交|[遞递]交/.test(a.quote)&&/延至|改至|更新|最新/.test(a.quote)))continue;
   if(!arr.some(a=>a.role==='entry'&&/[報报]名/.test(a.quote)))continue;
   e._distinct=true;
 }
 for(const a of arr)if(a._distinct){delete a._distinct;a.warning=a.warning.replace(/同名項目有多個日期或時間，請核對是否重複或改期。/g,'')}
}



// Compact event listings often use separate rows for Date, Time and Venue.
// Restrict HHMM expansion to a named time field, never a year, a fee or a phone.
function programmeRows(input){
 const lines=input.split('\n'),out=[];
 const tag=/^(?:date|日期|時間|时间|time|venue|地點|地点)\s*[:：]?\s*$/i;
 for(let i=0;i<lines.length;i++){
   let row=lines[i].trim();
   if(tag.test(row)&&i+1<lines.length&&!tag.test(lines[i+1])&&!T.command.test(lines[i+1])&&lines[i+1].trim()){
     row=row.replace(/\s*[:：]$/,'')+': '+lines[++i].trim();
   }
   if(/^(?:time|時間|时间)\s*[:：]/i.test(row)){
     row=row.replace(/([:：]\s*|[-–—~至到]\s*)([01]\d|2[0-3])([0-5]\d)(?=\s*(?:[-–—~至到]|$|[ap]\.?m\.?\b))/gi,'$1$2:$3')
        .replace(/\b(1[3-9]|2[0-3]):([0-5]\d)\s*p\.?m\.?$/i,'$1:$2');
     const previous=out[out.length-1]||'';
     if(/^(?:date|日期)\s*[:：]/i.test(previous)&&T.dates(T.clean(previous)).length===1&&
        !T.clocks(T.clean(previous)).length&&!T.command.test(row)&&!T.dates(T.clean(row)).length&&
        T.clocks(T.clean(row)).length&&/^(?:time|時間|时间)\s*[:：]\s*(?:[0-9]|上下|上午|下午|早上|晚上|中午)/i.test(row)&&
        !/(?:至|到|~|-)\s*(?:\d{1,2}月)?\d{1,2}日/.test(previous)){
       out[out.length-1]=previous.replace(/^(?:date|日期)\s*[:：]/i,'Date & Time:')+' '+row.replace(/^.*?[:：]\s*/,'');
       continue
     }
   }
   out.push(row)
 }
 for(let i=0;i<out.length-1;i++){
    const t=out[i],d=out[i+1];
    if(/^time\s*:\s*\d\d?:\d\d\s*(?:(?:am|pm)\b)?\s*(?:[-–—]\s*\d\d?:\d\d\s*(?:am|pm)?)?$/i.test(t)&&
      /^date\s*:\s*\d/i.test(d)&&T.dates(T.clean(d)).length===1&&!T.clocks(T.clean(d)).length&&!T.command.test(d)){
       out.splice(i,2,d.replace(/^date\s*:/i,'Date & Time:')+' '+t.replace(/^time\s*:\s*/i,''))
    }
 }
 return out.join('\n')
}
const eventName=/故事(?:[時时][間间]|[會会])|[講讲]故事|[讀读][書书][會会]|[體体][驗验]日|座[談谈][會会]|嘉年華|嘉年华|市集|展覽|展览|攤位|講座|讲座|書展|书展|研討|研讨|分享會|分享会|活動|活动|工作坊|開放日|开放日|音樂會|音乐会|工作營|節慶|workshop|lecture|training|seminar|concert|conference|festival|class|symposium|session|webinar|gathering|exhibition/i;
function recoverLabels(items,input){
 const lines=input.split('\n');
 for(const e of items){
   if(e.role||e.kind==='deadline'||!e.quote)continue;
   const row=e.quote.split('\n').find(s=>/^(?:date\s*(?:&|and)\s*time|日期\s*[\/及和與]\s*[時时][間间]|日期|時間|time|date)\s*[:：]/i.test(s.trim()))||'';
   if(!row)continue;
   const idx=lines.findIndex(s=>T.normalizedInput(s)===T.normalizedInput(row));
   const heading=idx>0?lines[idx-1].trim():'';
   if(heading&&heading.length<=72&&eventName.test(heading)&&!T.dates(heading).length&&!T.command.test(heading)&&!T.confidential.test(heading)&&!/https?:|@|<|>/.test(heading)){
     e.title=heading
   }else if(/^[\s():;：、,至到~./-]+$/.test(e.title)||/^Date &$/i.test(e.title))e.title='活動';
   if(idx>=0&&e.location){
     const value=(lines.slice(idx+1,idx+4).find(s=>/^(?:地[點点]|場地|venue|location)\s*[:：]/i.test(s))||'').replace(/^.*?[:：]\s*/,'');
     if(value&&value.length<88&&!T.confidential.test(value)&&!T.command.test(value)&&!/[<>@]|https?:/i.test(value)&&
         T.normalizedInput(value).replace(/[()]/g,'')===T.normalizedInput(e.location).replace(/[()]/g,''))e.location=value
   }
 }
}
// Distinguish a chance to sign up from a deadline or an arrival on site.
// The date and time must already be supported by the notice.
function registrationStarts(items,key){
 if(!['','contest','family'].includes(key))return;
 for(const e of items){
   if(!e.quote||e.role&&!['entry','apply'].includes(e.role)||e.slotGroup||e.changed||e.hasEnd)continue;
   const row=e.quote.split('\n').map(q=>T.normalizedInput(q.trim())).find(q=>T.dates(q).length);
   if(!row||row.length>330||T.command.test(row)||T.cancelled.test(row)||T.dates(row).length!==1||
      /截止|截至|限期|到期|最[遲迟]|[額额][滿满]|[時时點点分日號号\d)]\s*(?:之|以)?前|結束|结束|不接受|不再|尚未|毋須|無需|无需|無須|毋须|不用|未[開开]放|暫不|暂不|deadline|clos(?:e|es|ed|ing)|\b(?:by|until|before|not|never)\b/i.test(row))continue;
   const v=row.replace(/\s+/g,'');
   const apply=/申[請请]|application/i.test(row);
   if(!apply&&!/[報报]名|留座|[預预][約约]留位|registration|enrol+ment/i.test(row))continue;
   if(!/(?:[開开]始|[開开]放|啟動|启动)(?:接受|受理|網上|网上|[線线]上)?(?:[報报]名|申[請请]|留座)|(?:[報报]名|申[請请]|留座)(?:[開开]始|[開开]放|啟動|启动)|(?:[時时日號号分點点]|\d|\))起[,，]?(?:可|接受|受理|[開开]放|經|经|透過|通过|[報报]名|申[請请])[^。；;]{0,20}(?:[報报]名|留座|申[請请])|(?:[報报]名|申[請请])(?:日期|時間|时间|期)?(?:由|自|從|从|:)[^。；;]{3,43}(?:起|[開开]始)(?:[,。;]|$)|(?:[時时日號号分點点]|\d|\))起(?:[報报]名|申[請请])|(?:registration|enrol+ment|applications?)(?:window|period)?(?:opens?on|opens?at|opens?[:0-9]|begins?|starts?|openingdate)/i.test(v))continue;
   e.title=apply?'開放申請':/留座/.test(v)?'開放報名留座':'開始報名';
   e.role=apply?'applyStart':'entryStart';
   e.kind='event';e.minutes=10;e.hasEnd=false;e.opens=true;
   if(!e.time)e.warning=(e.warning||'')+'通知只列開始日期，已設為全天。如需指定時刻提醒，請點鉛筆補上時間。';
   e.reason='原文指開始受理的日期。'+(!e.time?'沒有列出時間，暫作全天。':'');
 }
}
function inPersonRegistration(items,input,info,key,facts){
 if(!['','contest','family'].includes(key)||T.cancelled.test(input)||zone.test(input)||facts.completed.has('entry')||facts.omitted?.has('entry'))return;
 const slots=items.filter(e=>e.kind==='event'&&!e.opens&&e.time);
 if(slots.length!==1||slots[0].slotGroup||slots[0].changed||slots[0].optional||!T.valid(slots[0].date))return;
 const main=slots[0];
 if(!eventName.test(input)&&!/(?:活動|活动|節目|节目)[開开]始前/.test(input))return;
 const hints=[];
 for(const line of input.split(/\n|[。；;]/)){
   if(!line||line.length>260||T.command.test(line)||T.confidential.test(line))continue;
   const s=T.normalizedInput(line).replace(/\s+/g,'');
   if(/取消|免[報报]名|不用|不必|毋[須须]|[無无不][須须需]|自[願愿]|建[議议]|如(?:有|需)|若(?:有|需)|非必[須需须]|[選选][擇择填]|[歡欢]迎|[視视]乎|可按|可(?:提前|提早|[於于]|自行|到場|到场|以)|或(?:提早|提前)|酌情|[線线]上|[網网]上|[網网][頁页]|[電电][話话]|截止|[關关][閉闭]|[額额][滿满]|前往.{0,8}網站|optional|online|notrequired|noneed|cancel|clos(?:es|ed|ing)|deadline|recommended|suggest/i.test(s))continue;
   if((s.match(/\d{1,3}分[鐘钟]|minutes?/gi)||[]).length>1||/optional|you may|if (?:needed|you|desired)/i.test(line))continue;
   const cue=s.replace(/([開开]始|[開开][場场])(\d{1,3}分[鐘钟])前/,'$1前$2');
   const zh=cue.match(/(?:[開开]始前(?:的)?|[開开]場前|[開开]场前|提前|提早)(\d{1,3})分[鐘钟]?(?:前往|到|[於于]|進行|进行|辦理|办理)?[^。；;，,\d]{0,16}([報报]名|[報报]到|登[記记]|[簽签]到)/);
   const en=line.match(/(?:register (?:on[ -]?site|in person)|check[ -]?in(?: at the venue)?)\s+(\d{1,3})\s+min(?:utes?)?\s+(?:early|before (?:the )?(?:event|start|session|workshop|class))/i);
   if(!zh&&!en)continue;
   if(zh&&/(?:可|免|不必)/.test(zh[0]))continue;
   if(zh&&zh[2].endsWith('名')&&!/(?:前往|到場|到场|現場|现场|到[^，,。]{0,10}(?:室|[館馆]|[處处]|[臺台]|[站廳厅]))/.test(zh[0]))continue;
   const n=Number((zh||en)[1]);
   if(n>0&&n<=180)hints.push({n,line:line.trim()});
 }
 if(hints.length!==1)return;
 const {n,line}=hints[0];
 const start=new Date(Date.parse(main.date+'T'+main.time+':00Z')-n*60000).toISOString();
 const date=start.slice(0,10),time=start.slice(11,16);
 if(items.some(e=>e.date===date&&e.time===time))return;
 items.push({...main,kind:'event',role:'siteCheck',title:'活動現場登記',date,time,hasEnd:false,minutes:Math.min(10,n),quote:unique([main.quote,line]).join('\n'),
   reason:'按通知從活動開始時間倒推 '+n+' 分鐘。',warning:(main.warning||'')+'現場登記時間按原文推算，請核對。'});
 info.push('活動開始前 '+n+' 分鐘須到場登記，已列出推算時間。')
}

// For short runs of opening days, construct options but leave the choice
// to the visitor. Do not treat an application window as daily attendance.
function openingDays(items,input,info,warnings){
 if(items.length!==1||items[0].role||items[0].kind==='deadline'||/截止|[報报]名|申[請请]|開票|期限|交件|提交|改[至期為为]|取消|延期|daily except|休[息館馆]|不開放/i.test(input))return;
 const e=items[0],s=T.normalizedInput(e.quote||'');
 const match=s.match(/(?:活動|活动|舉辦|展覽|開放)?日期\s*:\s*(20\d\d)年(\d{1,2})月(\d{1,2})日\s*(?:至|到|[-~])\s*(?:(20\d\d)年)?(?:(\d{1,2})月)?(\d{1,2})日/);
 if(!match)return;
 const end=(match[4]||match[1])+'-'+pad(+(match[5]||match[2]))+'-'+pad(+match[6]);
 const days=Math.round((Date.parse(end)-Date.parse(e.date))/86400000)+1;
 if(!e.time||!e.hasEnd){
   const hours=input.split('\n').map(t=>T.normalizedInput(t)).filter(v=>/^(?:每日|每天)?(?:開放|开放|活動|活动)?[時时][間间]:/.test(v)&&!T.command.test(v));
   if(hours.length===1&&T.clocks(hours[0]).length===2&&!T.dates(hours[0]).length){
     const flags=new Set(),period=T.timing(hours[0],flags);
     if(period.hasEnd&&!flags.size){Object.assign(e,period);if(!e.quote.includes(hours[0]))e.quote+='\n'+hours[0]}
   }
 }
 if(!T.valid(end)||days<2||days>10||!e.hasEnd||!e.time||e.minutes<=0||e.minutes>=1440||
   !/嘉年[華华]|市集|展[覽览]|書展|书展|開放日|开放日|每天|每日|每[天日][開开]放|festival|exhibition/i.test(input)){
   e.optional=true;e.warning=(e.warning||'')+'活動跨日，這裡只列首日，請查閱各日安排。';return
 }
 const map=Array.from({length:days},(_,i)=>new Date(Date.parse(e.date)+i*86400000).toISOString().slice(0,10));
 const known=s.match(/\((?:星期|週|周)([一二三四五六日天、,及和]+)\)/);
 const seq=map.map(x=>'日一二三四五六'[new Date(x+'T00:00:00Z').getUTCDay()]).join('');
 if(known&&known[1].replace(/[、,及和]/g,'').replace(/天/g,'日')!==seq){
   e.optional=true;e.warning=(e.warning||'')+'日期與星期未能逐一配對，請確認活動日期。';return
 }
 const note='活動橫跨 '+days+' 天。請核對每日開放時間，只勾選會到場的日期。';
 info.push(note);
 items.splice(0,1,...map.map(date=>({...e,date,role:'openDay',optional:true,reason:'按公告的日期範圍與開放時段列出，日期由你選擇。'})))
}


function build(input,opts={}){
 input=restoreCalendarLines(String(input||'').slice(0,24000).replace(/([\u3400-\u9fff])[ \t]*\.[ \t]*(?=[\u3400-\u9fff])/g,'$1。'));
 const now=opts.now||hkNow(),today=opts.today||now.slice(0,10);
 const ref=references(input,opts.sent,today);
 const inputSource=ref.base?input.split('\n'):[];
 if(ref.matches.length&&!ref.base)return {
   key:category(cleanText(input)),events:[],completed:[],info:[],plan:null,missing:'',ranges:[],
   warnings:['相對日期須核對原訊息發送日。請補上完整日期。'],
   reference:{base:'',matches:ref.matches},stepsFor:()=>[]
 };
 // Narrow line wraps can separate a change verb from its new date.
 // Join only a dangling verb and the date/time at the very next line.
 const linked=ref.text.replace(/((?:改[為为至到]|延[至到]|[遷迁]至|(?:rescheduled|moved|extended)\s+(?:to|for)))[ \t:：]*\r?\n[ \t]*(?=(?:(?:20\d{2}[年./-])?\d{1,2}[\-月./:：]\d{1,2}|(?:上午|下午|晚上|中午)?\d{1,2}[時时點点]|[0-3]?\d +(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)))/gi,'$1 ');
 const split=closingLines(programmeRows(linked),today);
 input=split.text;
 const poster=posterPlan(input,today);
 if(poster)return {...poster,reference:{base:ref.base,matches:ref.matches},ranges:split.ranges};
 let key=category(cleanText(input));
 const changes=Flow.changes(input,key);
 const text=cleanText(changes.input),facts=Flow.read(input);
 facts.omitted=changes.omitted;
 if(facts.application&&(!key||key==='contest'||facts.hasSubmission&&facts.completed.has('entry')))key='contest';
 const temporalText=key==='contest'&&facts.application?
   (changes.input===input?facts.text:Flow.read(changes.input).text):changes.input;
 const original=Core.extract(temporalText,{today});
 const info=[],warnings=[];
 const use=['client','tickets','flight','clinic','bill','friends'].includes(key);
 if(split.invalid)warnings.push('辦理時段的開始或結束日期有誤，已略過該行，請核對。');
 const special=use?specialize(text,key,today):{events:[],warnings:[],info:[]};
 const blocked=T.cancelled.test(text)||T.relative.test(text)&&!T.dates(text).length;
 let candidates=special.events;
 if(!use||(!candidates.length&&!blocked&&!special.warnings.length&&key!=='bill')){
   candidates=original.events.map(a=>({...a,role:roleOf(key,a.title)||roleOf(key,a.quote)})).filter(a=>a.role!=='ignore');
   warnings.push(...original.warnings.filter(w=>!candidates.some(a=>a.warning?.includes(w))));
 }
 if(key==='family')for(const e of candidates){
   if(e.role==='trip'&&/集合/.test(e.quote)&&/^(?:原[為为定訂]|改[至為为]|原日期|活動提醒|活動|集合時間|家[長长]通告|學校通告|学校通告)$/.test(e.title))e.title='活動集合'
 }
 if(key==='contest'){
   for(const x of candidates){
    const t=x.quote||x.title;
    if(x.role==='entry'&&/報名|报名|register|registration/i.test(t))x.title='報名截止';
    if(x.role==='submit')x.title=naturalTitle('submit',t,text)
   }
 }
 candidates=Flow.refine(facts,key,candidates);
 cleanRoleWarnings(candidates,key);
 for(const item of candidates){
   if(!item.role&&(!key||key==='contest')&&
      (/^申[請请](?:限期|截止|到期)$/.test(item.title)||item.kind==='deadline'&&/(?:申[請请](?:限期|截止|到期)|application deadline)/i.test(item.quote))){
     item.role='apply';item.kind='deadline';item.title='申請截止';
   }
   const span=split.ranges.find(w=>w.to===item.date&&item.kind==='deadline'&&
     (item.role===w.kind||item.title===w.title||item.quote?.includes(w.title)));
   if(span){
     item.title=span.title;item.role=span.kind;item.quote=span.source;item.warning=(item.warning||'')+span.note;
     item.reason='通知列出辦理時段，取結束日作限期。';
   }
 }
 registrationStarts(candidates,key);
 recoverLabels(candidates,input);
 openingDays(candidates,input,info,warnings);
 inPersonRegistration(candidates,changes.input,info,key,facts);
 if(key==='contest')candidates=prioritizeRace(candidates,text,info,facts.completed.has('entry'));
 if(key==='family')candidates=candidates.filter(a=>!(/^(?:[發发]出日期|通知日期|通告日期|印[發发]日期|[發发]文日期|issued on)\s*[:：]/i.test(a.quote)&&!a.role&&!a.time));
 if(key==='bill'&&issue.test(text)&&!candidates.length)warnings.push('未找到明確的繳費限期。請核對帳單，發單日不能當作到期日。');
 info.push(...special.info);warnings.push(...special.warnings);
 if(zone.test(text))warnings.push('通知可能使用其他時區。請先把時間換算為香港時間，再在「編輯日程」核對。');
 if(input.length>24000||input.split('\n').some(t=>t.length>1500))warnings.push('通知較長，請分段輸入並核對有否遺漏。');
 if(/待定|另行通知|未確定|to be confirmed/i.test(text)&&!/取消|cancel/i.test(text)&&!candidates.length){
    for(let i=warnings.length-1;i>=0;--i)if(/取消訊息|取消通知|待定|另行通知|未確定/.test(warnings[i]))warnings.splice(i,1);
    warnings.push('時間待定，請等候確認，暫不設定提醒。')
 }
 if(T.relative.test(text)&&!warnings.some(m=>m.includes('相對日期')))warnings.push('通知有相對日期，請按原發送日核對。');
 let events=[];
 for(const c of candidates){
   if(!T.valid(c.date))continue;
   const a={...c,role:c.role||'',notes:'',warning:c.warning||'',location:c.location||''};
   if(ref.base&&a.quote){
     for(const match of ref.matches){
       if(!a.quote.includes(match.label))continue;
       const line=inputSource.find(t=>t.includes(match.cue));
       if(line&&line.length<=240&&inputSource.filter(t=>t.includes(match.cue)).length===1){a.originalEvidence=line;break}
     }
   }
   const rule=spec[a.role];
   if(!a.hasEnd && a.kind==='deadline')a.minutes=1;
   if(!a.hasEnd && ['sale','presale'].includes(a.role))a.minutes=10;
   if(!a.hasEnd && a.role==='check')a.minutes=Math.min(10,a.minutes);
   a.alarm=a.time?(rule?.[2]??(a.kind==='deadline'?1440:30)):null;
   a.options=rule?.[3]||[15,30,60];
   const past=a.date<today||(a.date===today&&a.time&&a.date+'T'+a.time<now);
   if(!past&&a.time&&a.alarm){
     const left=(Date.parse(a.date+'T'+a.time+':00Z')-Date.parse(now.slice(0,16)+':00Z'))/60000;
     if(left<a.alarm){
       a.alarm=[720,180,60,30,15,10,5,0].find(n=>n<=left)??0;
       if(!a.options.includes(a.alarm))a.options=[a.alarm,...a.options];
       a.reason=(a.reason||'')+'預設提醒時間已過，已按剩餘時間調整。'
     }
   }
   if(past&&!a.warning.includes('日期已過'))a.warning+='時間已過，請核對日期。';
   a.selected=!past&&!a.slotGroup&&!a.optional&&!/時間格式不明|找到多個時間|同名項目/.test(a.warning);
   if(key==='tickets'&&['presale','show'].includes(a.role))a.selected=false;
   if(key==='friends'&&a.role==='meal'&&candidates.length>1)a.selected=false;
   if(zone.test(text)&&(key==='flight'||zone.test(a.quote)||!events.length&&candidates.length===1||!candidates.some(k=>zone.test(k.quote)))){
     a.selected=false;if(!/時區|先換算/.test(a.warning))a.warning+='通知涉及其他時區，先核對香港時間，再決定是否加入。'
   }
   if(/星期不符|日期不符/.test(a.warning))a.selected=false;
   const duplicate=events.find(x=>x.date===a.date&&x.time===a.time&&x.title===a.title);
   if(duplicate){if(!duplicate.location)duplicate.location=a.location;continue}
   if(events.length>=24){warnings.push('只列出首 24 個項目，請分段輸入。');break}
   events.push(a)
 }
 const state=Flow.partition(events,facts,key);
 events=state.events;
 info.push(...state.info);
 for(const a of events){
   if(a.role!=='openDay'&&!a.slotGroup&&events.some(b=>b!==a&&a.title===b.title)&&!a.warning.includes('同名')){a.warning+='同名項目有不同日期或時間，請查證是否改期。';a.selected=false}
 }
 if(key==='tickets'&&!events.some(a=>a.role==='sale'))info.push('未找到公開發售時間。請確認優先訂票資格或另行填寫。');
 if(key==='flight'&&zone.test(text))info.push('遇到其他時區，暫不勾選航班。請確認後自行選取。');
 if(key==='clinic'){
   const reg=events.find(a=>a.role==='check'),visit=events.find(a=>a.role==='visit');
   if(reg?.time&&visit?.time&&reg.date===visit.date){
     const diff=Date.parse(visit.date+'T'+visit.time+'Z')-Date.parse(reg.date+'T'+reg.time+'Z');
     if(diff<=0)warnings.push('報到時間不早於預約時間，請再次核對。')
   }
 }
 if(key==='flight'){
   const takes=events.find(a=>a.role==='flight');
   if(takes?.time&&events.some(a=>['drop','boarding','gate','counter'].includes(a.role)&&a.time&&(a.date+a.time)>(takes.date+takes.time)))warnings.push('登機或寄艙時間遲於起飛時間，請核對日期及時區。')
 }
 events.sort(byPriority);
 const plan=suggest(events,facts.main,today);
 syncEarly(events,plan,now);
 return {key,events,info:unique(info),warnings:unique(warnings),plan,
   reference:{base:ref.base,matches:ref.matches},ranges:split.ranges,
   completed:state.completed,missing:state.missing,stepsFor:event=>Flow.stepsFor(event,facts,today)}
}
function byPriority(x,y){
 return Number(!!x.optional)-Number(!!y.optional)||(x.date+x.time).localeCompare(y.date+y.time);
}
function alarmAt(a){
 if(!a.time||a.alarm==null)return '';
 const dt=new Date(Date.parse(a.date+'T'+a.time+':00Z')-a.alarm*60000);
 if(!Number.isFinite(dt.getTime()))return '';
 const v=dt.toISOString();
 return (v.slice(0,10)===a.date?'':`${+v.slice(5,7)} 月 ${+v.slice(8,10)} 日 `)+v.slice(11,16)
}
function exportRows(events,privateVisit=false){
 return events.filter(a=>a.selected&&!a.completed&&!a.parent?.completed).map(a=>privateVisit&&['check','visit'].includes(a.role)?
   {...a,title:a.role==='check'?'私人安排 · 報到':'私人預約',location:'',notes:''}:a)
}
const api=Object.freeze({build,references,alarmAt,suggest,hkNow,exportRows,byPriority,syncEarly});
root.Agenda=api;
if(typeof module==='object')module.exports=api;


})(globalThis);
