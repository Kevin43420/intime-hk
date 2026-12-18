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
const checkAhead=/(?:提前|早到|提早)\s*(\d{1,3})\s*分[鐘钟]?(?:[到達达院]|\s)*(?:[報报]到|[登註注][記记冊册]|取[籌筹]|到場|抵達)|(?:arrive|check[ -]?in)\s*(\d{1,3})\s*(?:min(?:ute)?s?)\s*(?:early|before)/i;
const moved=/改[為为至到期成作]|改在|延[後后遲迟至]|推[遲迟]|提前[至到]|[調调]整[至到为為]|更改[到至為为]?|moved? from|reschedul\w*(?: (?:to|for))?|moved? to|changed? to|postponed to/i;
const spec={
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
 if(contest.test(text)||register.test(text)&&delivery.test(text))return 'contest';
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
   if(/考察|校外|旅行/.test(s))return 'trip';break;
 }
 return '';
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
 for(const line of text.replace(/\.\s+(?=(?:Quotation|Quote|Please|Submit|Public|Concert|Payment|Meet|Flight|Billing|Deadline|Check|Boarding|Tickets?|General sale|Sale)\b)/gi,'.\n').split(/[\n;。!！]+/)){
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
 const rows=rowsFor(text,key),known=[],warnings=[],list=[],info=[];
 let current,previousRole='',previousPart='',before,skip=false;
 rows.forEach(({d},row)=>{if(d){d.row=row;if(d.year&&T.valid(`${d.year}-${pad(d.month)}-${pad(d.day)}`))known.push(d)}});
 const note=t=>warnings.push(t);
 for(let j=0;j<rows.length&&list.length<24;j++){
   const {s,raw,d}=rows[j],next=rows[j+1];
   if(!s)continue;
   if(T.relative.test(s)&&!d){note('相對日期須核對原訊息發送日。請補上完整日期。');current=null;continue}
   let own=roleOf(key,s);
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
   if(next&&T.cancelled.test(next.s)&&!next.d&&!roleOf(key,next.s)){note('收到取消訊息，沒有加入舊時間。');continue}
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
   const advise=text.match(checkAhead),visit=all.find(x=>x.role==='visit');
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


function suggest(events,raw,today){
 const reg=events.find(x=>x.role==='entry'),sub=events.find(x=>x.role==='submit');
 if(!reg||!sub||!/(申請|申请|報名|报名)?[編编][號号]|application (?:number|id)/i.test(raw))return null;
 const m=raw.match(/(?:需要|需|預留|预留|約|约|後|后|within|takes)?\s*(\d{1,2})\s*(?:個|个)?\s*(?:工作[天日]|working days|business days)/i);
 const lead=m?Number(m[1]):0;
 if(lead<1||lead>30)return null;
 const date=Work.shift(sub.date,-lead);
 if(!date)return null;
 const latest=date<reg.date?date:reg.date;
 const target=Work.isWorkday(latest)?latest:Work.shift(latest,-1);
 const actual=Work.shift(reg.date,lead);
 const risk=actual>sub.date?'late':actual===sub.date?'same':'safe';
 return {date:target,reg,sub,actual,risk,lead,past:target<today,unknown:!/^202[67]/.test(sub.date)}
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

function build(input,opts={}){
 input=String(input||'');
 const now=opts.now||hkNow(),today=opts.today||now.slice(0,10),text=cleanText(input);
 const poster=posterPlan(input,today);
 if(poster)return poster;
 const facts=Flow.read(input);
 let key=category(text);
 if(facts.application&&(!key||key==='contest'||facts.hasSubmission&&facts.completed.has('entry')))key='contest';
 const original=Core.extract(key==='contest'&&facts.application?facts.text:input,{today});
 const info=[],warnings=[];
 const use=['client','tickets','flight','clinic','bill','friends'].includes(key);
 const special=use?specialize(text,key,today):{events:[],warnings:[],info:[]};
 const blocked=T.cancelled.test(text)||T.relative.test(text)&&!T.dates(text).length;
 let candidates=special.events;
 if(!use||(!candidates.length&&!blocked&&!special.warnings.length&&key!=='bill')){
   candidates=original.events.map(a=>({...a,role:roleOf(key,a.title)||roleOf(key,a.quote)})).filter(a=>a.role!=='ignore');
   warnings.push(...original.warnings.filter(w=>!candidates.some(a=>a.warning?.includes(w))));
 }
 if(key==='contest'){
   for(const x of candidates){
    const t=x.quote||x.title;
    if(x.role==='entry'&&/報名|报名|register|registration/i.test(t))x.title='報名截止';
    if(x.role==='submit')x.title=naturalTitle('submit',t,text)
   }
 }
 candidates=Flow.refine(facts,key,candidates);
 if(key==='bill'&&issue.test(text)&&!candidates.length)warnings.push('未找到明確的繳費限期。請核對帳單，發單日不能當作到期日。');
 info.push(...special.info);warnings.push(...special.warnings);
 if(zone.test(text))warnings.push('通知可能使用其他時區。請先把時間換算為香港時間，再在「編輯日程」核對。');
 if(input.length>24000||input.split('\n').some(t=>t.length>1500))warnings.push('通知較長，請分段輸入並核對有否遺漏。');
 if(T.relative.test(text)&&!warnings.some(m=>m.includes('相對日期')))warnings.push('通知有相對日期，請按原發送日核對。');
 let events=[];
 for(const c of candidates){
   if(!T.valid(c.date))continue;
   const a={...c,role:c.role||'',notes:'',warning:c.warning||'',location:c.location||''};
   const rule=spec[a.role];
   if(!a.hasEnd && a.kind==='deadline')a.minutes=1;
   if(!a.hasEnd && ['sale','presale'].includes(a.role))a.minutes=10;
   if(!a.hasEnd && a.role==='check')a.minutes=Math.min(10,a.minutes);
   a.alarm=a.time?(rule?.[2]??(a.kind==='deadline'?1440:30)):null;
   a.options=rule?.[3]||[15,30,60];
   const past=a.date<today||(a.date===today&&a.time&&a.date+'T'+a.time<now);
   if(!past&&a.time&&a.alarm&&a.kind==='deadline'){
     const left=(Date.parse(a.date+'T'+a.time+':00Z')-Date.parse(now.slice(0,16)+':00Z'))/60000;
     if(left<a.alarm)a.alarm=[720,180,60,30,15,5,0].find(n=>n<=left)??0;
   }
   if(past&&!a.warning.includes('日期已過'))a.warning+='時間已過，請核對日期。';
   a.selected=!past&&!a.slotGroup&&!/時間格式不明|找到多個時間|同名項目/.test(a.warning);
   if(key==='tickets'&&['presale','show'].includes(a.role))a.selected=false;
   if(key==='friends'&&a.role==='meal'&&candidates.length>1)a.selected=false;
   if(zone.test(text)&&key==='flight')a.selected=false;
   const duplicate=events.find(x=>x.date===a.date&&x.time===a.time&&x.title===a.title);
   if(duplicate){if(!duplicate.location)duplicate.location=a.location;continue}
   if(events.length>=24){warnings.push('只列出首 24 個項目，請分段輸入。');break}
   events.push(a)
 }
 const state=Flow.partition(events,facts,key);
 events=state.events;
 info.push(...state.info);
 for(const a of events){
   if(!a.slotGroup&&events.some(b=>b!==a&&a.title===b.title)&&!a.warning.includes('同名')){a.warning+='同名項目有不同日期或時間，請查證是否改期。';a.selected=false}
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
 events.sort((x,y)=>(x.date+x.time).localeCompare(y.date+y.time));
 return {key,events,info:unique(info),warnings:unique(warnings),plan:suggest(events,text,today),
   completed:state.completed,missing:state.missing,stepsFor:event=>Flow.stepsFor(event,facts,today)}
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
const api=Object.freeze({build,alarmAt,suggest,hkNow,exportRows});
root.Agenda=api;
if(typeof module==='object')module.exports=api;


})(globalThis);
