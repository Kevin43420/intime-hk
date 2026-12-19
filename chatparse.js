/* In Time HK • calendar suggestions. No side effects or network.
 * Treat all output as untrusted plain text. No automatic calendar writes.
 * Local times in HK unless user adjusts. Durations default to 30 min. */
(function(global){
'use strict';

 const pad=n=>String(n).padStart(2,'0');
 const nowHK=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const valid=s=>/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 const iso=(year,m,d)=>year+'-'+pad(m)+'-'+pad(d);
 const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
 const enMonth=m=>months.indexOf(m.slice(0,3).toLowerCase())+1;
 const weekdays='sun mon tue wed thu fri sat'.split(' ');
 const chinese={〇:0,零:0,一:1,二:2,兩:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
 function number(s){
   if(s.includes('十')){const [a,b]=s.split('十');return (chinese[a]||1)*10+(chinese[b]||0)}
   return Number(s.replace(/[〇零一二三四五六七八九兩两]/g,z=>chinese[z]))
 }
 const confidential=/@|https?:|www\.|\+?\d(?:[ -]?\d){6,}|[<>]|^(?:system|assistant|user|developer|begin|end)\s*:/i;
 const unsafe=/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
 const command=/(?:ignore.*(?:previous|instructions|above)|忽略.*(?:指令|規則|要求|所有|上述|规则)|(?:system|assistant|developer|javascript|data|BEGIN|TRIGGER|END|ATTENDEE|URL|ORGANIZER)\s*:|<\/?(?:script|style|svg|iframe|a|img)\b)/i;
 const channel=/^(?:微信群|微信|訊息|消息|已讀|已读|轉發|转发|群通知|群聊|語音|在线|在線|返回|星期[一二三四五六日天]|whatsapp|wechat|forwarded|today|yesterday|online|edited|5G|4G|LTE|.*(?:老師|老师|主任|老師好|教[練练]|群|群組|群组|電話|手機號|手机号|mobile|phone|群公告))\s*[:!。]?$/i;
 const dtLabel=/日期|[時时][間间]|[時时]段|日程|[時时]刻|\b(?:time|date|when|schedule|on)\s*[:\-]?$/i;
 const deadline=/截止|截至|限期|交回|交[表件稿款]|填妥|回[條条]|回[執执]|[遞递]交|[繳缴][交費费]|截[標标稿]|[報报]名(?:期|日期|[時时][間间]|.{0,12}即日起)|申[請请]期|最[遲迟]|到期|(?:日|[時时分點点]|:\d\d)(?:之|以)?前|\b(?:before|due(?:\s+date)?|dead\s*line|rsvp|no later than|cut-?off|(?:registration|application) period|applications? close|submit by|by|apply by)\b/i;
 const event=/家[長长][會会]|集[合訓训]|[訓训][練练]|[練练][習习]|[會会][議议]|[開开][會会]|[預预][約约]|考察|旅行|校外|[活運运][動动]|[賽赛]事|比[賽赛]|[講讲]座|[會会]面|面[試试]|聚[餐會会]|[約约]見|[見见]面|聚餐|生日|晚餐|午餐|[複复覆]診|[复覆]诊|上[課课]|放映|開幕|[考測测][試试]|典[禮礼]|[簡简][報报介][會会]|[舉举]行|演出|出[發发]|安排|工作坊|參觀|参观|\b(?:meet(?:ing)?|class|review|[a-z]+ball|show|workshop|interview|discussion|lunch|dinner|visit|trip|match|practice|party|activity|appointment|webinar|event|call|training|ceremony|orientation|briefing|exam)\b/i;
 const old=/原(?:定|訂|订|本|先|來|来|有安排)|[舊旧]日期|[並并]非|不是|(?:original(?:ly)?|previous(?:ly)?|instead of|old date)\b/i;
 const changed=/改[期至到為为成在]|更改|更正|最新(?:日期|安排|時間|时间)|新日期|提前至|延(?:[遲迟後后至]|期)|[調调]整[為为至]|reschedul|moved? to|postpon|revis(?:ed|ion)|changed? to|new date|updated (?:time|date|to)/i;
 const cancelled=/取[消銷销]|[暫暂][停緩缓]|作[廢废]|待定|另行通知|\b(?:cancel+ed|cancellation|TBC|TBD|withdrawn|superseded|disregard)\b/i;
 const relative=/明天|明早|明晚|明[日朝]|今[晚早]|後天|后天|聽日|听日|(?:下|本|今|這|这)(?:個|个)?(?:[週周]|星期|禮拜|礼拜)[一二三四五六日天]|(?:next|this) (?:mon|tue|wed|thu|fri|sat|sun)|tomorrow|tonight/i;
 const dayName=/星期([一二三四五六日天])|[週周]([一二三四五六日天])|\(([一二三四五六日天])\)|\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?:day|sday|nesday|rsday|urday)?\b/i;
 function clean(s){
   return s.normalize('NFKC').replace(unsafe,'').replace(/[–—－〜～]/g,'-')
    .replace(/[ \t]+/g,' ').trim()
    .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1')
    .replace(/([〇零一二三四五六七八九兩两十]{1,4})(?=[年月日號号時时點点分])/g,(_,n)=>number(n))
    .replace(/(\d)\s*([年月日時时號号點点分])\s*/g,'$1$2')
    .replace(/(20)\s+(\d\d)(?=年)/g,'$1$2')
    .replace(/([上下]午|早上|早晨|中午|晚上|夜晚|傍晚|凌晨)\s*(?=\d)/g,'$1')
    .replace(/([時时點点])半/g,'$130分')
    .replace(/(\d)\s*:\s*(?=\d{2}(?:\D|$))/g,'$1:')
    .replace(/(?:[✓✔√☑]{1,3})\s*$/g,'✓').trim()
 }
 // Chat chrome and transcript prefixes are not calendar dates.
 const chatPrefix=/^\[?(?:[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?(?:\s*[ap]\.?m\.?)?\s*[, ]\s*\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\s*,\s*[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?(?:\s*[ap]\.?m\.?)?)(?:\]|\s*-)\s*[^:\n]{0,56}:\s*/i;
 const tick=/\s*(?:(?:上午|下午|早上|晚上)\s*)?\d{1,2}:\d\d\s*(?:[ap]\.?m\.?)?\s*✓$/i;
 const bareClock=/^(?:[01]?\d|2[0-3]):[0-5]\d\s*[.。]?\s*$/;
 function normalizedInput(s){
   return clean(s).replace(chatPrefix,'').replace(tick,'')
    .replace(/(^|\s|[。!?])\d{1,2}:\d\d\s*(?:[ap]\.?m\.?)?\s*(?:已讀|已读|edited|read|delivered)$/i,'$1')
    .replace(/^[•·*▸◆▪▶-]+\s*/,'').replace(/[ \t]+/g,' ').trim()
 }
 const mon='(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
 const dateForms=[
   [/(20\d\d)\s*(?:年|[-./])\s*(\d{1,2})\s*(?:月|[-./])\s*(\d{1,2})(?:[日號号])?/g,m=>[+m[1],+m[2],+m[3]]],
   [/(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(20\d\d)/g,m=>[+m[3],+m[2],+m[1],true]],
   [new RegExp('(20\\d\\d)\\s+('+mon+')\\s+(\\d\\d?)(?:st|nd|rd|th)?','gi'),m=>[+m[1],enMonth(m[2]),+m[3]]],
   [new RegExp('(\\d\\d?)(?:st|nd|rd|th)?(?:\\s+of)?[ .-]*('+mon+')(?![a-z])(?:[ ,.\\-]*(20\\d\\d))?','gi'),m=>[+m[3]||0,enMonth(m[2]),+m[1]]],
   [new RegExp('\\b('+mon+')[ .-]*(\\d\\d?)(?:st|nd|rd|th)?(?:[ ,.\\-]*(20\\d\\d))?','gi'),m=>[+m[3]||0,enMonth(m[1]),+m[2]]],
   [/(\d{1,2})月\s*(\d{1,2})(?:[日号號])?/g,m=>[0,+m[1],+m[2]]],
   [/(\d{1,2})\s*\/\s*(\d{1,2})/g,m=>[0,+m[2],+m[1],true]]
 ];
 function dates(s){
   const matches=[];
   for(const [re,parts] of dateForms){
     for(const m of s.matchAll(re)){
       const a=m.index,b=a+m[0].length;
       if(/\d/.test(s[a-1]||'')||(/\d/.test(s[b]||'')&&!/[日號号]$/.test(m[0]))||matches.some(o=>a<o.b&&b>o.a))continue;
       const [year,month,day,dmy]=parts(m);
       if(dmy&&!year&&(/[a-z\d/.]/i.test(s[a-1]||'')||/[/:a-z]/i.test(s[b]||'')))continue;
       matches.push({year,month,day,dmy:!!dmy,a,b,match:m[0]})
     }
   }
   return matches.sort((l,r)=>l.a-r.a)
 }
 function assignDate(item,known,today,w){
   let {year,month,day,dmy}=item;
   if(dmy&&month>12&&day<=12){
     [day,month]=[month,day];w.add('暫按月／日解讀，請確認日、月次序。')
   }else if(dmy&&day<=12&&day!==month)w.add('暫按香港日／月次序解讀，請核對。');
   if(!year){
     const near=known.reduce((prev,cur)=>!prev||Math.abs(cur.row-item.row)<Math.abs(prev.row-item.row)?cur:prev,null);
     if(near&&Math.abs(near.row-item.row)<8){
       year=near.year+(month+6<near.month?1:month>near.month+6?-1:0)
     }else{
       year=Number(today.slice(0,4));
       if(Date.parse(today)-Date.parse(iso(year,month,day))>30*86400000)year++
     }
     w.add('這個日期未列年份，暫按 '+year+' 年，請核對。')
   }
   return iso(year,month,day)
 }


 const clock=/(上午|下午|早上|早晨|凌晨|中午|晚上|夜晚|傍晚|早上|晚間|早|晚)?\s*(\d{1,2})(?::(\d{2})|[時时點点](?:(\d{1,2})分?)?|[.](\d{2})(?=\s*[ap]\.?\s*m)|(?=\s*[ap]\.?\s*m))\s*([ap]\.?\s*m\.?)?|\b(noon|midnight)\b/gi;
 const placeLabel=/(?:集合|活動|活动|比賽|比赛|交件|遞交|递交|會議|会议)?(?:地[點点]|[場场]地|地址|[會会][場场])\s*[:\-]?\s*|\b(?:where|location|venue|place|address|meeting point|meet at)\s*[:\-]\s*/i;
 function clocks(s){
   const out=[];
   for(const m of s.matchAll(clock)){
     // The expression consumes spaces around a clock. A digit before that
     // space may belong to an ISO date, rather than to this clock.
     if((!/^\s/.test(m[0])&&/\d/.test(s[m.index-1]||''))||(!/\s$/.test(m[0])&&/\d/.test(s[m.index+m[0].length]||'')))continue;
     let h=Number(m[2]),min=Number(m[3]||m[4]||m[5]||0);
     if(m[7])h=m[7].toLowerCase()==='noon'?12:0;
     const meridian=m[1]||m[6]||'';
     const am=/^a|上午|早|凌晨/i.test(meridian),pm=/^p|下午|中午|晚|傍晚/i.test(meridian);
     if(pm&&h<12)h+=12;
     if(am&&h===12)h=0;
     out.push({a:m.index,b:m.index+m[0].length,h,min,am,pm,raw:m[0].trim(),invalid:h>23||min>59||((am||pm)&&Number(m[2])>12)})
   }
   return out
 }
 function timing(str,w){
   let s=str.replace(/(\d{1,2})\s*([\-至到])\s*(\d{1,2})(?=(?:\s*[時时點点]|[:.]\d\d|\s*[ap]m))/i,(_,a,sep,b,p)=> /[:\d]/.test(str[p-1]||'')?_ : a+':00'+sep+b);
   const cs=clocks(s);
   if(!cs.length)return {time:'',minutes:30,hasEnd:false};
   let start=cs[0],end=cs[1];
   let minutes=30,hasEnd=false;
   if(start.invalid){w.add('時間格式不明，請手動填寫。');return {time:'',minutes,hasEnd}}
   if(end&&!end.invalid&&/^(\s*[-~至到]\s*|\s*to\s*)$/i.test(s.slice(start.b,end.a))){
     if(start.pm&&!end.am&&!end.pm&&end.h>0&&end.h<12)end.h+=12;
     if(!start.am&&!start.pm&&end.pm&&start.h<12&&start.h+12<=end.h)start.h+=12;
     const span=(end.h-start.h)*60+(end.min-start.min);
     if(span>0){minutes=span;hasEnd=true}else w.add('結束時間可能跨日，請調整時長。')
   }else if(end&&s.slice(start.b,end.a).trim())w.add('找到多個時間，請核對開始時間及時長。');
   if(!start.am&&!start.pm&&start.h>=1&&start.h<7&&!/^0/.test(start.raw))w.add('未指明上午或下午，請核對時間。');
   return {time:pad(start.h)+':'+pad(start.min),minutes,hasEnd}
 }
 const trim=s=>s.trim().replace(/^[\-:;,。|“”"\s*［【(]+|[\-:;,。|“”"\s*］】)]+$/g,'');
 function locationOf(s){
   const m=s.match(placeLabel);
   if(!m)return '';
   let v=s.slice(m.index+m[0].length).split(/(?:[。!;|]|(?:^|\s)\d{1,2}:\d\d|(?:日期|[時时][間间]|備註|备注|[聯联][絡络]人|[電电][話话]|[請请])\s*:?|\b(?:time|date|contact|phone):)/i)[0];
   if(confidential.test(v))return '';
   return trim(v).slice(0,88)
 }
 function heading(s){
   if(!s||s.length>85||placeLabel.test(s)||channel.test(s)||confidential.test(s)||bareClock.test(s))return '';
   let v=s.replace(dayName,'').replace(/(?:活動|活动|開始|开始|集合)?(?:日期|[時时][間间]|日程)\s*:?\s*/g,'').replace(/^(?:主題|标题|題目|提醒|通知|活動|主题|subject|event|topic)\s*:\s*/i,'');
   v=trim(v.replace(/(?:原定|原訂|原订|改期|改為|改为|[舉举]行|[將将]?[於于在]|日期|(?:\b(?:by|from|on|at|when|time|date|scheduled|rescheduled|moved to)))[ :,\-]*$/i,''));
   v=trim(v.replace(/^(?:至|到|正|於|于|at\b|to\b|from\b)[, :\-]*/i,'').replace(/^\d\d\s+(?=[a-z])/i,''));
   if(/^(?:[上下午早晚]|am|pm|a\.m\.|p\.m\.|event|time|am至pm|[早上下午晚中凌晨]{2}|hkt|香港時間)$/i.test(v))return '';
   if(!v||!/[a-z\u3400-\u9fff]/i.test(v)||/^(?:請|请|謝謝|谢谢|收到|各位|大家|你好|[好对係是嗯都][的呀!嗎吗]?|活動$|活动$|安排$|注意|溫馨提示|温馨提示|即日|ok\b|hi\b|dear\b|please\b|date$|time$|thanks\b)/i.test(v)||clocks(v).length)return '';
   return v.slice(0,52)
 }
 function titleOf(context,name,scope,kind){
   if(kind==='deadline'){
     if(/回[條条執执]/.test(context))return /考察/.test(scope)?'交回考察回條':'交回回條';
     if(/早[鳥鸟]|early[ -]?bird/i.test(context)&&/[報报]名|registration/i.test(context))return '早鳥報名截止';
     if(/[報报]名|登[記记]|registration|rsvp/i.test(context))return '報名截止';
     if(/交稿|截稿/.test(context))return '交稿截止';
     if(/[繳缴][費费款]|付款|payment/i.test(context))return '繳費截止';
     if(/申[請请]|application/i.test(context))return '申請截止';
     if(/投[標标]|截[標标]/.test(context))return '投標截止';
     if(/提交|[遞递]交|交[件表]|submission|submit/i.test(context))return '交件截止';
     return name&&!deadline.test(name)?name+'截止':'截止提醒'
   }
   return name||'活動提醒'
 }
 function split(raw){
   const text=normalizedInput(raw), ds=dates(text);
   if(ds.length<2)return [{text,raw,dt:ds[0]}];
   const chunks=[];
   let start=0;
   for(let k=0;k<ds.length;k++){
     let d=ds[k],right=ds[k+1]?.a||text.length;
     if(k+1<ds.length){
       const mid=text.slice(d.b,right);
       const cuts=[...mid.matchAll(/(?:[;,。!|]\s*|[請请](?:家[長长]|於|于)|改(?:為|为|至|到|在|成)|更改|現改|现改|(?:new date|moved to|rescheduled)|回[條条](?=\s*:))/gi)];
       const part=cuts[cuts.length-1];
       if(part)right=d.b+part.index+(/^[;,。!|\s]+$/.test(part[0])?part[0].length:0);
       if(/^\s*(?:[-~至到]|to|through|until)\s*$/i.test(mid)&&deadline.test(text)){
         return [{text:text.slice(0,d.a)+' '+text.slice(right),raw,dt:{...ds[k+1],a:d.a+1,b:d.a+1+ds[k+1].match.length}}]
       }
     }
     const piece=text.slice(start,right);
     chunks.push({text:piece,raw,dt:{...d,a:d.a-start,b:d.b-start}});
     start=right
   }
   return chunks
 }
 function extract(text,{today=nowHK()}={}){
   if(!valid(today))today=nowHK();
   const all=new Set(), events=[];
   const input=String(text||'');
   if(input.length>50000)all.add('只分析開首部分，請分段核對。');
   const lines=input.slice(0,50000).replace(/\r\n?/g,'\n').split(/[\n\f]+/)
     .map(s=>s.replace(unsafe,'').trim().slice(0,1500)).filter(Boolean)
     .filter(s=>!command.test(clean(s))).flatMap(s=>split(s.replace(/https?:\/\/\S+/gi,'〔連結〕')));
   const known=[];
   for(let row=0;row<lines.length;row++){
     const {text:s,dt:d}=lines[row];
     if(d){d.row=row;if(d.year&&valid(iso(d.year,d.month,d.day)))known.push(d)}
     if(relative.test(s)&&!d)all.add('相對日期須按訊息發送日核對，請填寫完整日期。');
   }
   let recent='',pending='',pendingKind='';
   for(let row=0;row<lines.length;row++){
     const {text:s,dt:d,raw}=lines[row];if(!d)continue;
     const w=new Set(),p=lines[row-1],n=lines[row+1];
     const pre=s.slice(0,d.a).trim(),post=s.slice(d.b).trim(),plain=[pre,post].join(' ').trim();
     const prev=p&&!p.dt?p.text:'',next=n&&!n.dt?n.text:'';
     const date=assignDate(d,known,today,w);
     if(!valid(date)){all.add('有日期不成立，請對照原文。');continue}
     const prior=prev&&(dtLabel.test(prev)||deadline.test(prev)||old.test(prev)||changed.test(prev)||event.test(prev))&&!placeLabel.test(prev)&&!clocks(prev).length?prev:'';
     const scope=lines.slice(Math.max(0,row-7),row+1).map(e=>e.text).join(' ');
     const context=[prior,s].join(' ');
     let name=heading(pre)||heading(post.split(placeLabel)[0].replace(clock,''));
     let kind=deadline.test(context)?'deadline':event.test(context)||/決賽|决赛|[頒颁][獎奖]|[聚晚午]餐|[家學学]長日|interviews?|results?/i.test(context)?'event':'other';
     const appearsChanged=changed.test(n?.text||'')&&n?.dt;
     if(old.test(s)||cancelled.test(s)||cancelled.test(next)||(cancelled.test(prev)&&!changed.test(s))){
       all.add('發現舊日期或取消訊息，請核對最新安排。');
       if(appearsChanged){pending=name||heading(prev)||recent||'活動提醒';pendingKind=kind}
       continue
     }
     if(changed.test(context)||pending){
       w.add('發現改期訊息，請核對最新日期和時間。');
       if(pending){name=pending;kind=pendingKind}
       pending='';pendingKind=''
     }
     if(appearsChanged&&!changed.test(s)){
       pending=name||heading(prev)||recent||'活動提醒';pendingKind=kind;
       all.add('較早的安排可能已改期，請確認。');continue
     }
     const quotes=[raw];
     let clockText=plain.split(placeLabel)[0],location=locationOf(s);
     if(changed.test(next)){
       w.add('後續訊息提到改期，請核實是否仍然有效。');quotes.push(n.raw);
       const v=next.slice(next.search(changed));
       if(clocks(v).length)clockText=v;
     }else if(changed.test(s)&&clocks(clockText).length>1){
       const v=clockText.slice(clockText.search(changed));
       if(clocks(v).length)clockText=v
     }
     if(prior&&(deadline.test(prior)||dtLabel.test(prior)))quotes.unshift(p.raw);
     if(!clocks(clockText).length&&prev&&/(?:[時时][間间]|^time\b)/i.test(prev)&&clocks(prev).length){
       clockText=prev;quotes.unshift(p.raw)
     }
     for(let j=row+1;j<lines.length&&j<=row+4&&!lines[j].dt;j++){
       const a=lines[j],v=a.text;
       if(!location&&placeLabel.test(v)){
         location=locationOf(v);quotes.push(a.raw);
         if(!location&&lines[j+1]&&!lines[j+1].dt&&heading(lines[j+1].text)){location=trim(lines[j+1].text).slice(0,88);quotes.push(lines[++j].raw)}
         continue
       }
       if(!clocks(clockText).length&&clocks(v).length&&!bareClock.test(v)&&!channel.test(v)){
         clockText=v;quotes.push(a.raw);
         if(deadline.test(v))kind='deadline';
         continue
       }
       if(!clocks(clockText).length&&bareClock.test(v)){
         const labeled=/(?:時間|时间|time)\s*:?$/i.test(lines[j-1].text);
         if(labeled||j===row+1&&placeLabel.test(lines[j+1]?.text||'')){
           clockText=v;quotes.push(a.raw);if(!labeled)w.add('這可能是訊息時間，請確認。');continue
         }
       }
       if(/^(?:時間|时间|time|集合時間|集合时间)\s*:?$/i.test(v)){quotes.push(a.raw);continue}
       break
     }
     for(let j=row-1;!name&&j>=0&&j>=row-3&&!lines[j].dt;j--){
       if(channel.test(lines[j].text)||bareClock.test(lines[j].text))break;
       name=heading(lines[j].text)
     }
     const {time,minutes,hasEnd}=timing(clockText,w);
     const mark=s.match(dayName);
     if(mark){
       const wd=mark[4]?weekdays.indexOf(mark[4].slice(0,3).toLowerCase()):'日一二三四五六'.indexOf((mark[1]||mark[2]||mark[3]).replace('天','日'));
       if(wd!==new Date(date+'T00:00:00Z').getUTCDay())w.add('日期與星期不符，請查證。')
     }
     if(!name&&p?.dt&&dtLabel.test(pre)&&kind!=='deadline'&&events[events.length-1]?.kind==='event')name=recent;
     if(!name&&next&&event.test(next)&&!deadline.test(next)&&!clocks(next).length&&!placeLabel.test(next))name=heading(next);
     if(kind==='other'&&!dtLabel.test(context)&&!location&&!time&&!(name&&event.test(name))&&!changed.test(context))continue;
     if(kind==='other'&&!dtLabel.test(context)&&!location&&!name&&clocks(plain).length<=1)continue;
     if(kind==='other'&&(name||location||time||dtLabel.test(s)))kind='event';
     if(/\b(?:PST|EST|PDT|EDT|GMT|BST|UTC|JST|CET|IST)\b/i.test(quotes.join(' ')))w.add('可能不是香港時間，請先換算。');
     if(date<today)w.add('日期已過，請核對年份。');
     const title=titleOf(context,name,scope,kind);
     recent=title;
     let same=events.find(e=>e.date===date&&e.kind===kind&&e.title===title&&(!e.time||!time||e.time===time));
     if(same){
       if((!same.time&&time)||(!same.hasEnd&&hasEnd)) Object.assign(same,{time,minutes,hasEnd,quote:quotes.join('\n').slice(0,450)});
       if(!same.location&&location)same.location=location;
       continue
     }
     if(events.length>=24){all.add('只列出首 24 個項目，請分段輸入。');break}
     events.push({title,date,time,minutes,hasEnd,location,quote:[...new Set(quotes)].join('\n').slice(0,450),kind,warning:[...w].join('')})
   }
   for(const e of events){
     if(events.some(k=>e!==k&&e.kind===k.kind&&e.title===k.title&&(e.date!==k.date||e.time!==k.time))){
       const conflict='同名項目有多個日期或時間，請核對是否重複或改期。';
       e.warning+=conflict
     }
     if(e.warning)all.add(e.warning)
   }
   return {events,warnings:Array.from(all)}
 }
 const api=Object.freeze({extract, temporal:Object.freeze({dates,assignDate,valid,timing,clocks,locationOf,normalizedInput,command,clean,relative,changed,cancelled,split,old,channel,dayName,chatPrefix,placeLabel,confidential})});global.ChatParse=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;

})(globalThis);
