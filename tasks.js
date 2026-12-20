/* Receipt-aware task planning. The same local pipeline is used for OCR,
   pasted notices and examples. A receipt is evidence about a specific action,
   not permission to follow links, send messages or create calendar entries. */
(function (root) {
'use strict';
const T = (root.ChatParse || require('./chatparse.js')).temporal;
const work = root.Gan || require('./engine.js');

const signUp = /[報报]名|[註注][冊册]|\bregist(?:ration|er(?:ing|ed)?)\b|\bsign(?:ed|ing)?[ -]?up\b/i;
const resource = /算力|[優优]惠券|代金券|comput(?:e|ing|ational)\s+(?:resources?|benefits?|credit|voucher)|scnet\.ai/i;
const doc = /建[議议][書书]|[計计][畫劃划][書书]|提案|方案|作品|項目書|项目书|參賽材料|参赛材料|[補补]交材料|申[請请]材料|proposals?\b|project\s+(?:submission|plan)|competition entry\b/i;
const send = /交件|交稿|提交|[遞递]交|[繳缴]交|交作品|上[傳传]|送交|呈交|交[齊齐]|截稿|\bsubmi(?:t(?:ted|ting)?|ssions?)\b|\bupload\b/i;
const due = /截止|截至|前(?:完成|提交|交|上[傳传]|[遞递]交|$)|限期|最[後后遲迟]|到期|截稿|\b(?:dead\s*line|due|by|before|until|no later than|closes?)\b/i;
const registrationForm = /[報报]名表|[註注][冊册]表|registration form/i;
const refNo = /(?:[參参][賽赛賣]|[報报]名|申[請请])[編编][號号]|participant reference number|registration (?:id|number)|application (?:id|number)/i;
const brief = /[簡简]介[會会][簡简][報报]|[簡简][報报](?:文件|[會会]資料)|briefing (?:deck|materials)/i;
const titleByRole = {entry:'報名', apply:'申請', submit:'提交作品', quote:'發送報價單', form:'交回回條',
 bill:'繳費', online:'網上辦理登機', sale:'購票', check:'到院報到'};
const receipts = {
 entry: /(?:已(?:[經经])?(?:成功)?(?:[辦办]妥|完成|[辦办]理)?(?:[報报]名|[註注][冊册])|成功(?:完成)?(?:[報报]名|[註注][冊册])|[報报]名(?:手[續续]|表|申[請请])?(?:已(?:[經经])?)?(?:[獲获]批|[確确][認认]成功|成功|完成|[辦办]妥|[獲获]接[納纳]|已[獲获]?[確确][認认]|已[經经]?收到|已[獲获]?接收)|(?:已|[業业]已)(?:成功)?(?:收到|接收|接[獲获]|[確确][認认])(?:[您你貴贵本該该隊队校的]{0,7})(?:[報报]名|[註注][冊册])|已(?:[經经])?(?:提交|交回|[遞递]交)[報报]名表|\b(?:thank(?:s| you) for (?:registering|signing up)|(?:registration|sign[ -]up)(?: (?:form|request))? (?:has been |was |is )?(?:successfully |already )?(?:received|confirmed|completed|successful|accepted|complete)\b|(?:received|confirmed) (?:your |the |our |team's |team’s ){0,4}registration\b|(?:successfully|already|have|you are|you.re|you.ve) registered\b|registered successfully\b))/i,
 submit: /(?:已(?:[經经])?(?:成功|完成)?(?:提交|[遞递]交|[繳缴]交|送交|上[傳传]|交[齊齐]|[發发]送|交件|交稿)(?:了)?(?![報报]名|[註注][冊册])|已(?:[經经])?(?:收到|接[獲获]|接收|[確确][認认])[您你貴贵隊队的]{0,6}(?:參賽|参赛)?(?:建[議议][書书]|[計计][畫劃划][書书]|提案|作品|方案)|(?:作品|提案|交件|建[議议][書书]|[計计][畫劃划][書书]|方案)(?:上[傳传]|提交)?(?:成功|已(?:[經经])?(?:提交|送出|交[齊齐]|[繳缴]交|上[傳传]|收妥|收到|[獲获]?接收|完成提交))|\b(?:proposal|project|submission|entry)(?: submission)? (?:has been |is |was )?(?:successfully |already )?(?:submitted|uploaded|received|accepted|complete[d]?)\b|\b(?:already |successfully |have )?(?:submitted|uploaded|received) (?:your |the |my |our |a )?(?:proposal|project|entry)\b)/i,
 quote: /(?:[報报][價价](?:[單单]|[書书])?(?:已(?:[經经])?)?(?:成功)?(?:[發发]出|[發发]送(?:完[畢毕])?|提交成功|已提交|寄出|送達|送出|交妥|已交)|已(?:[經经])?(?:[發发](?:送|出)?|寄出|送交|交|提交|收到)(?:了)?[報报][價价]|\b(?:quote|quotation)(?: has been| was| is)? (?:already |successfully )?(?:sent|submitted|received)\b|\b(?:sent|submitted) (?:the |my |your )?(?:quote|quotation)\b)/i,
 form: /(?:已(?:[經经])?(?:交回|提交|交|上[傳传]|收到)(?:了)?(?:考察|家[長长])?回[條条執执]|回[條条執执]已(?:[經经])?(?:交回|交[妥齊齐]?|提交|收到|上[傳传])|reply slip (?:has been |was )?(?:received|returned|submitted))/i,
 bill: /(?:已(?:[經经])?(?:成功|完成)?(?:[繳缴](?:清|費|费|款)|付清|付款|支付)|(?:[繳缴][費费款]|付款|支付)(?:已(?:[經经])?)?(?:成功|完成)|[賬帐帳][單单]已(?:結清|结清|付清)|\b(?:payment (?:has been |was |is )?(?:received|successful|completed|confirmed)|(?:bill|invoice|already|have|has been|is) (?:fully )?paid|paid in full)\b)/i,
 online: /(?:已(?:[經经])?(?:完成|[辦办]妥|[辦办]理)?(?:網上登機|网上登机|值[機机]|網上辦理登機)|(?:值[機机]|網上登機|网上登机)(?:已)?(?:成功|完成)|\b(?:you.re |have |already |successfully )checked[ -]in\b|\bcheck[ -]in (?:is )?complete[d]?\b)/i,
 sale: /(?:已(?:[經经])?(?:[買买]到票|[購购]票|成功[購购]票|[訂订]票成功)|[購购]票(?:已)?成功|tickets? (?:successfully |already )?(?:purchased|booked))/i,
 check: /已(?:[經经])?(?:完成|成功)?(?:到院)?[報报]到/
};
// Do not interpret a conditional example or an instruction as a receipt.
const hypothetical = /(?:如果|假如|如(?:果)?[您你貴贵各尚已]|若|除非|倘|一旦|待[您你]|是否|[嗎吗]|[？?]|(?:完成|成功)[報报]名[後后]|[報报]名(?:已)?成功[後后]|[請请]先完成|\b(?:if|once|whether|after you|when you|please check|please confirm|make sure|example)\b)/i;
const negative = /(?:[並并還还尚仍暂暫未都]?[未没有沒無无不](?:有|能|曾|成功)?(?:完成|收到|[獲获]|提交|交件|[遞递]交|[報报]名|[發发]送|付款|[繳缴]|支付|[辦办]理|[確确][認认]|上[傳传]|[被]?[接受])|[失敗败]{2}|遭拒|被拒|撤回|已撤[銷销]|\b(?:not|never|pending|unsuccessful|incomplete|declined|rejected|failed|not yet|awaiting|hasn.t|haven.t|wasn.t|isn.t|didn.t)\b)/i;
const needAgain = /(?:需|須|须|請|请|要|[仍尚]待|待)(?:要|再|另)?(?:重新|再次|重)[報报交提]|[補补]交|[補补]件|重新提交|重交|再(?:次)?提交|resubmi|re-submit|re-register/i;
const workToSend = /(?:[報报][價价]|回[條条執执]|[報报]名表|[註注][冊册]表|[報报]名申[請请]|費用|[繳缴]費|[結结]算|付款|上[傳传]資料[證证]明|payment|quotation|registration form|reply slip)/i;


// Scope changes to an action before the clock parser looks at adjacent lines.
// Otherwise "meeting cancelled, quote still due" can cancel the nearby quote.
// The original notice stays available to the user. This pass never changes it.
const waived = /(?:無[須需]|无[须需]|毋[須需]|不用|不必|不再需要|免[交繳缴]|不[須需]要?|no (?:further |longer )?(?:need|payment|action)|no longer (?:required|needed)|not required|need not|(?:do not|don.t) (?:need|have) to)/i;
const conditional = /(?:如(?:果|若|遇|有|需|已|要|會|会|活動|活动)|若|假如|倘|一旦|以防|萬一|万一|是否|[嗎吗？?]|取消(?:政策|[條条]款|手[續续]|費|费|方法|申請|申请)|取[消銷销]或更改|可能取消|\b(?:if|whether|unless|in case|might|may be|cancellation (?:terms|policy|fee))\b)/i;
const notCancelled = /(?:[並并]?[沒没]有|[尚仍]未|[並并]未|未曾|不[會会]?|[無无]意|[無无毋][須须需]|不用|不必|未|[別别]|不可)(?:被)?取[消銷销]|取[消銷销](?:失[敗败]|不成功)|(?:\bnot|\bnever|n.t)\s+(?:been )?cancel(?:l?ed)?\b/i;
const activeAgain = /照常|如期|照[舊旧]|[維维]持|不[變变]|仍(?:要|需|[須须]|請|请|按)|恢[復复]|重新安排|(?:still|remains?) (?:on\b|due|required|scheduled|unchanged)|reinstated/i;
const cancelledAction = /取[消銷销]|作[廢废]|暫停|暂停|另行通知|待定|cancel(?:led|ed|lation)\b|called off|\b(?:TBC|TBD|withdrawn|postponed indefinitely)\b/i;
const subjects = [
 ['form',/回[條条執执]|reply slip/i],
 ['quote',/[報报][價价]|\b(?:quote|quotation)\b/i],
 ['meet',/[會会][議议]|[開开][會会]|[見见]面|[會会]面|面[談谈試试]|通[話话]|\b(?:meet(?:ing)?|call|interview)\b/i],
 ['trip',/[參参][觀观]|考察|[戶户]外|校外|[旅出]行|[活運运][動动]|集合|郊[遊游]|\b(?:trip|outing|excursion|gathering)\b/i],
 ['bill',/[繳缴][費费清款付]|付款|[賬帳账][單单]|[還还]款|payment|invoice|\bbill\b/i],
 ['submit',/提案|作品|交件|建[議议][書书]|[計计][劃划畫][書书]|[重補补]交|提交|proposal|submission|resubmit/i],
 ['entry',signUp],['visit',/[覆复複][診诊]|[門门][診诊]|[預预][約约]|appointment/i],
 ['sale',/售票|[發发]售|[開开]票|[賣卖]票|ticket sale/i],['show',/演出|演唱[會会]|音[樂乐][會会]|concert|performance/i]
];
function changes(input, key) {
 const omitted=new Map(), confirmed=new Set();
 if(!cancelledAction.test(input)&&!waived.test(input)&&!notCancelled.test(input))return {input,omitted};
 const cleaned=[];
 // Keep dates like "Apr 12, 2027" and ranges in their original sentences.
 for(const source of input.split(/\r?\n/)){
   const raw=T.normalizedInput(source.slice(0,1500));
   if(!raw||T.command.test(raw)||T.channel.test(raw))continue;
   if(!cancelledAction.test(raw)&&!waived.test(raw)&&!activeAgain.test(raw)){cleaned.push(source);continue}
   let previous=[],condition=false;
   for(const clause of raw.replace(/([。!！;；?？])/g,'$1\n').split(/\n|\.\s+(?=[A-Z])|,(?!\s*20\d\d\b)|\s+(?:but|however|while)\s+|(?:但是|但|然而)/i)){
     const s=clause.trim();
     if(!s)continue;
     if(condition){
       if(/[。!！;；?？]$/.test(s))condition=false;
       if(T.dates(s).length)cleaned.push(s.replace(/取[消銷销]|cancel(?:led|ed|lation)\b/gi,''));
       continue;
     }
     const roles=subjects.filter(([,re])=>re.test(s)).map(([r])=>r);
     const stop=cancelledAction.test(s),skip=waived.test(s);
     if(!stop&&!skip){
       if(conditional.test(s)&&!/[。!！;；?？]$/.test(s))condition=true;
       if(activeAgain.test(s))for(const r of roles){confirmed.add(r);omitted.delete(r)}
       if(roles.length)previous=roles;
       cleaned.push(s);
       continue
     }
     const dated=T.dates(s).length||T.clocks(s).length;
     if(conditional.test(s)||notCancelled.test(s)){
       // A future possibility or negated status must not erase a real date.
       if(dated)cleaned.push(s.replace(/取[消銷销]|cancel(?:led|ed|lation)\b/gi,''));
       condition=conditional.test(s)&&!/[。!！;；?？]$/.test(s);
       continue
     }
     if(!roles.length&&!dated&&previous.length&&/^(?:[時时][間间]|日期|現|现|已|[臨临][時时])?(?:取消|另行通知|待定|作[廢废])/.test(s))roles.push(...previous);
     if(!roles.length){
       // Retain legacy handling for an anonymous cancellation. Negative
       // resubmission instructions cannot undo a valid receipt.
       if(stop||dated)cleaned.push(s);
       continue
     }
     // Waiving a duplicate upload is not evidence the first one succeeded.
     if(skip&&!stop&&needAgain.test(s)&&roles.every(r=>r==='submit'||r==='entry'))continue;
     // A waived reference number or attachment does not cancel the submission.
     if(skip&&!stop&&/(?:填[寫写報报]?|提供|附上|提交|上[傳传]).{0,6}(?:[編编][號号]|[證证]明|附件)|(?:number|id|attachment) (?:is )?(?:not required|optional)/i.test(s)){
       if(dated)cleaned.push(s);
       continue
     }
     if(stop&&/改[為为至到]|延至|reschedul\w* (?:for|to)|moved to/i.test(s)&&dated){
       cleaned.push(s.replace(/取[消銷销]|cancel(?:led|ed|lation)\b/gi,''));continue
     }
     const why=/待定|另行通知|TBC|TBD|postponed/i.test(s)?'待定':stop?'已取消':'毋須辦理';
     const date=T.dates(s)[0];
     for(const r of roles){
       confirmed.delete(r);
       if(why!=='毋須辦理'||!omitted.has(r))omitted.set(r,{why,source:s,date});
       if(r==='trip'&&stop&&key==='family'&&!/集合/.test(s)&&!confirmed.has('form'))omitted.set('form',{why,source:s});
       if(r==='visit'&&stop&&key==='clinic')omitted.set('check',{why,source:s});
       if(r==='show'&&stop&&key==='tickets')for(const related of ['sale','presale'])omitted.set(related,{why,source:s});
     }
     if(dated)cleaned.push(s.replace(/取[消銷销]|另行通知|待定|作[廢废]|cancel(?:led|ed|lation)\b/gi,''));
     previous=roles;
   }
 }
 return {input:cleaned.join('\n'),omitted};
}

function submissionTitle(s) {
 if (/\bpaper proposals?\b/i.test(s))return '論文提案截止';
 if (/建[議议][書书]|proposals?\b/i.test(s)) return '提交建議書';
 if (/[計计][畫劃划][書书]/.test(s)) return '提交計劃書';
 if (/提案/.test(s)) return '提交提案';
 if (/方案/.test(s)) return '提交方案';
 if (/申[請请]材料/.test(s)) return '提交申請材料';
 if (/[參参][賽赛]材料/.test(s)) return '提交參賽材料';
 if (/作品/.test(s)) return '提交作品';
 return '交件';
}

function normalizeMail(input) {
 const clean = String(input||'').slice(0,24000)
   .replace(/&(?:#x(?:20|a0)|#(?:32|160)|nbsp);/gi,' ').replace(/&amp;/gi,'&')
   .replace(/(?:\*\*|__|`)/g,'').replace(/\r\n?/g,'\n')
   .replace(/(?:https?:\/\/|www\.)[^\s]+/gi,'〔連結〕');
 const rows = clean.split('\n').map(s=>T.normalizedInput(s.slice(0,1500)))
   .filter(s=>s&&!T.command.test(s)&&!T.channel.test(s));
 // Match wrapped text from an email or narrow screenshot. Do not carry
 // status from one task to the next just because their lines are adjacent.
 return rows.map((s,i)=>{
   const next=rows[i+1]||'';
   // A complete receipt ends its clause even when a screenshot drops the full
   // stop before the next task. Keep broken-up words and conjunctions intact.
   if(!/[。！？!?.；;]$/.test(s)&&receipts.entry.test(s)&&!receipts.submit.test(s)&&
      /^(?:提交|[遞递]交|交件|上[傳传]|建[議议][書书]|作品|提案|方案|[計计][劃划][書书]|(?:proposal|submission)\b)/i.test(next))return s+'。';
   return s;
 }).join('\n')
   .replace(/([建議议書书劃划案品名日])\n(?=(?:[議议][書书]|[書书]|及提交|提交|截止|限期|最[遲迟]|[日时時]期|[（(]星期))/g,'$1')
   .replace(/(已|[報报]名已|成功|完成|提交|交件|[報报]名及提交)\n(?=(?:[報报]名|[參参][賽赛]|已?成功|完成|建[議议]|提案|作品|提交))/g,'$1')
   .replace(/(\d{1,2})\n(?=(?:[年月日]|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec))/gi,'$1 ')
   .replace(/([報报]名及?|建[議议]|[已]成功|成功完成|已完成|報|报|交|[確确]|建[議议][書书]截|日[期]?:|截止(?:日期)?:?)[ \t]*\n(?=[名提案交書书日止成報报確确註注]|20\d{2}年)/g,'$1')
   .replace(/(\b(?:registration|successfully|has|been|proposal|submission|deadline:?|received your|registration &|thank you for|registration and))\n(?=[a-z0-9&])/gi,'$1 ')
   .replace(/(\d{1,2}:\d{2})\n([AP]\.?M\.?\b)/gi,'$1 $2')
   .replace(/(20\d\d年\d{1,2}月)\n(\d{1,2}日)/g,'$1$2')
   .replace(/(20\d\d年\d{1,2}月\d{1,2}日(?:\([^)]+\))?|20\d\d(?: \([A-Za-z]+\))?,?)\n(?=(?:晚上|下午|上午)?\d\d?:\d\d)/g,'$1 ')
   .replace(/([。；;！!])\s*/g,'$1\n')
   .replace(/\.(?:\s+)(?=(?:competition|registration|proposal|your|please|you|the|submit|we|if|deadline|a proposal|our|my|no need|no further|there is no need|do not|don.t)\b)/gi,'.\n')
   .replace(/(\d{1,2}:\d\d(?:\s*[ap]m)?)\s+(?=(?:[報报]名|提交|交件|[遞递]交|proposal|submission).{0,18}(?:截止|限期|deadline|due))/gi,'$1\n')
   .split('\n').flatMap(line=>{
     // Give each date a separate source quotation. Otherwise a two-date
     // sentence looks like two copies of the same combined deadline.
     const rows=T.split(line);
     if(rows.length<2 || rows.some(r=>!r.dt) || T.changed.test(line))return [line];
     return rows.map(r=>r.text);
   }).join('\n');
}

function read(input) {
 const text = normalizeMail(input);
 const completed = new Set(), unresolved = new Set();
 const rows = text.split(/\n+/).filter(Boolean);
 const inScope = rows.map(line=>resource.test(line)?line.split(/[,，]/).filter(s=>!resource.test(s)).join(','):line)
   .filter(Boolean);
 const main = inScope.join('\n');
 const isApplication = signUp.test(main) || doc.test(main) || refNo.test(main) ||
   /[比競竞][賽赛]|[參参][賽赛]|挑[戰战][賽赛]|\b(?:competition|challenge|contest)\b/i.test(main);
 const hasSubmission = doc.test(main) || (isApplication && inScope.some(l=>send.test(l)&&!registrationForm.test(l)&&!workToSend.test(l)));
 const target = submissionTitle(main);
 for (const line of inScope) {
   let condition = false;
   for (const part of line.split(/[,，]|但(?:是)?|然而|\b(?:but|however)\b|(?=且已|並已|并已|而已)|(?:\band\s+(?=(?:we|you|your|my|our|already|have|the proposal)\s))/i)) {
     const clause = part.trim()
       .replace(/已(?:[經经])?(?:全(?:部|[數数額额])|悉[數数]|一[併并]|足[額额])(?:成功)?(?=[繳缴付結结支])/g,'已')
       .replace(/已[經经]?(?:收妥|[簽签]收|接[獲获])(?:了)?/g,'已收到')
       .replace(/已(?:[經经])?[結结]清/g,'已付清')
       .replace(/(?:已[經经]?(?:成功)?(?:完成|[辦办]妥)|成功完成)了?(?:本次|本屆|本届|本次比[賽赛]|[賽赛]事|[參参][賽赛]|比[賽赛])?(?=[報报]名|[註注][冊册])/g,'已完成')
       .replace(/([報报]名)(?:申[請请]|[資资]料|信息|[資资]訊)?已(?:[經经])?(?:受理|收妥|被接受|收到)/g,'$1已收到')
       .replace(/\bhas already been\b/gi,'has been');
     if (!clause) continue;
     if (hypothetical.test(clause)) { condition = true; continue; }
     if (condition) continue;
     // A receipt for a previous bill, a deposit or a draft does not cover
     // the current balance or the final submission.
     if (/(?:上(?:一)?[期月]|前期|last (?:bill|month)|previous (?:bill|invoice))/.test(clause)&&receipts.bill.test(clause)) continue;
     if (/(?:[繳缴]費|[繳缴]费|付款|支付|款[項项]|payment|transaction)/i.test(clause)&&
         /退回|拒[付絕绝]|[沖冲]正|重新|尚未|未[結结清]|失[敗败]|仍需|仍[須须]|reversed|refunded|declined|failed|still due|outstanding/i.test(clause))unresolved.add('bill');
     if (waived.test(clause)&&needAgain.test(clause)||/^(?:please )?(?:do not|don.t) (?:re-?submit|submit (?:it )?again)/i.test(clause))continue;
     const roles = Object.entries(receipts).filter(([,pattern])=>pattern.test(clause)).map(([k])=>k);
     if(/^(?:我|本人)?(?:(?:今[日天])|(?:20\d\d年\d\d?月\d\d?日))?(?:已[經经]?)(?:交[妥回了]?|提交了?)[。.!！]?$/.test(clause)&&
        /我|本人|(?:不用|不必|毋須|無須|无需)重交/.test(line)&&
        /回[條条執执]/.test(main)&&!/[報报]名|交件|提案|[報报][價价]|[作產产]品|作[業业]|[繳缴][費费]|逾期|[補补]交|重交/.test(main.replace(/(?:不用|不必|毋須|無須|无需)重交/g,'')))roles.push('form');
     if (/感[謝谢](?:您|你|貴隊|贵队|各位)?(?:的)?[報报]名(?!意向|信息|[資资]料|費|费)/.test(clause)) roles.push('entry');
     if(!negative.test(clause)&&!needAgain.test(clause)&&!/(?:將|将|預計|预计|可於|可于|[尚還还]未|撤[銷销]|待|一旦|[若如]已|after|once|will|when)/i.test(clause)){
       if(/(?:[您你我]|^|隊伍|队伍)已(?:[經经])?(?:收到|取得|獲發|获发|領取|领取|拿到)(?:了)?(?:[參参][賽赛]|申[請请]|[報报]名)[編编][號号]|(?:we|i|you) (?:have )?(?:already )?received (?:the |my |our |your )?(?:application|registration) (?:number|id)\b/i.test(clause))roles.push('entry');
       if(/申[請请]已(?:[經经])?(?:成功)?(?:[遞递]交|提交|受理|完成|批[准核])|已(?:[經经])?(?:成功)?(?:[遞递]交|提交|完成)(?:了)?申[請请](?![編编][號号])|application (?:has been |was |is )?(?:successfully )?(?:submitted|received|approved)/i.test(clause))roles.push('apply');
     }
     const registerHere=signUp.test(clause);
     const submitHere=doc.test(clause)||send.test(clause)&&!registrationForm.test(clause)&&!workToSend.test(clause);
     if (negative.test(clause) || needAgain.test(clause)) {
       if (registerHere) unresolved.add('entry');
       if (submitHere || needAgain.test(clause)) unresolved.add('submit');
       for (const k of roles) unresolved.add(k);
       continue;
     }
     for (const k of roles) {
       if (k==='submit' && (!isApplication || !hasSubmission || workToSend.test(clause) && !doc.test(clause) ||
          /草稿|初稿|[初预預][審审]|草案|初版|draft|preliminary/i.test(clause))) continue;
       if (k==='entry' && /[報报]名(?:[後后]|手[續续][後后])|[報报]名(?:費|费)(?!用)|(?:account|benefit|webinar) registration/i.test(clause)) continue;
       if (k==='quote' && /尚[未有]|未(?:曾|有)?[發发]送|[還还]沒|還没|沒有|没有/.test(clause)) continue;
       if (k==='bill' && /定金|訂金|押金|部分|尾款|[預预]付|deposit|part(?:ial|ly)\b/i.test(clause)) continue;
       completed.add(k);
     }
     if (isApplication && hasSubmission) {
       if (/已[經经]?(?:完成|成功)?[報报]名(?:及|和|並|并|與|与)(?:已)?(?:提交|交件|[遞递]交|上[傳传])/.test(clause) ||
           /(?:建[議议][書书]|提案|作品|方案|[計计][劃划][書书])已交(?:妥|[齊齐]|了|$)/.test(clause)) completed.add('submit');
       if (/(?:[報报]名(?:及|與|与|和|、).{0,10}(?:提交|[書书]|案|作品|交件)(?:均|都|皆)已(?:[經经])?(?:完成|提交|交妥|收妥)|registration (?:and|&) (?:proposal(?: submission)?|project submission|submission) (?:are |have been )?(?:both |already )?(?:completed?|received))/i.test(clause)) {
         completed.add('entry');completed.add('submit');
       }
     }
   }
 }
 for (const role of unresolved) completed.delete(role);
 return {text, main, completed, hasSubmission, target,
   proof: refNo.test(main), briefing: brief.test(text), resource: resource.test(text),
   application: isApplication && (completed.has('entry') || completed.has('submit') || hasSubmission || signUp.test(main) && due.test(main))};
}

// Identify the actual deadline clause, independent of any date on the email,
// the salutation or a different action acknowledged earlier in that line.
function intent(raw) {
 const clauses = raw.split(/[,，;；。!\n]+/).map(x=>x.trim()).filter(Boolean);
 const found = clauses.filter(c=>due.test(c)||T.dates(c).length);
 const actionable = found.filter(c=>signUp.test(c)||doc.test(c)||send.test(c));
 return (actionable.length ? actionable : clauses.filter(c=>!receipts.entry.test(c)&&!receipts.submit.test(c))).join(' ');
}

function refine(facts, key, candidates) {
 if (!facts.application || key!=='contest') return candidates;
 const out = [];
 for (const e of candidates) {
   const raw = e.quote || e.title;
   if (resource.test(raw) && !doc.test(raw)) continue;
   const q = intent(raw);
   const joint = signUp.test(q) && (doc.test(q) || send.test(q) && !registrationForm.test(q)) &&
     !/(?:[報报]名(?:費|费)|申[請请][編编][號号]|registration (?:fee|id)|application (?:number|id))/i.test(q);
   const title = submissionTitle(q);
   const submit = doc.test(q) || send.test(q) && !workToSend.test(q) && !registrationForm.test(q);
   const named = due.test(q) || e.kind==='deadline' || joint || submit && !receipts.submit.test(q);
   if (named && (signUp.test(q) || submit || e.role==='entry' || e.role==='submit')) {
     const basic = {...e,kind:'deadline',location:''};
     if (signUp.test(q) || !submit && e.role==='entry') out.push({...basic,title:'報名截止',role:'entry'});
     if (submit || !signUp.test(q) && e.role==='submit') {
       const t = title==='交件' && facts.target!=='交件' ? facts.target : title;
       out.push({...basic,title:['交件','提交作品'].includes(t)?t+'截止':t,role:'submit'});
     }
   } else if (!(receipts.entry.test(raw) || receipts.submit.test(raw)) || due.test(raw)) {
     out.push(e);
   }
 }
 return out;
}

function partition(events,facts,key) {
 const active = events.slice(), completed = [], info = [];
 const labels = {...titleByRole,meet:'客戶會議',trip:'校外活動',visit:'覆診',show:'演出',presale:'優先訂票',submit:facts.target};
 const applicable = {
   entry:['contest',''], apply:['contest',''], submit:['contest',''], quote:['client'], bill:['bill'], form:['family'],
   online:['flight'], check:['clinic'], sale:['tickets']
 };
 for (const role of facts.completed) {
   if (!applicable[role]?.includes(key)) continue;
   const matches = active.filter(e=>e.role===role || role==='sale'&&e.role==='presale'||
     (role==='entry'||role==='apply')&&e.role===role+'Start');
   // Two translations of the same joint deadline can disagree on the time.
   // The registration receipt still applies, while submission needs review.
   const translations = matches.length===2 && matches.every(e=>signUp.test(e.quote)&&doc.test(e.quote)) &&
     matches.some(e=>/[報报]名/.test(e.quote)) && matches.some(e=>/registration/i.test(e.quote));
   const windowPair=matches.length===2&&matches.some(e=>e.opens)&&matches.some(e=>!e.opens&&e.kind==='deadline');
   if (role!=='sale' && matches.length>1 && !translations&&!windowPair) {
     for(const e of matches) {
       e.selected=false;
       e.warning+='通知提到已完成，但有多個限期，請核對適用項目。';
     }
     continue;
   }
   for(const e of matches) {
     if(translations)e.selected=false;
     active.splice(active.indexOf(e),1);
   }
   completed.push({role,title:labels[role],items:matches,automatic:true});
 }
 for(const [role,status] of facts.omitted||[]){
   if(completed.some(x=>x.role===role))continue;
   const off=active.filter(e=>(e.role===role||e.opens&&e.role===role+'Start')&&(!status.date||
     +e.date.slice(5,7)===status.date.month&&+e.date.slice(8)===status.date.day&&
       (!status.date.year||status.date.year===+e.date.slice(0,4))));
   if(!off.length)continue;
   if(off.length>1&&!status.date&&!off.every(e=>e.slotGroup)){
     for(const e of off){e.selected=false;e.warning+='有多個相近項目，請核對哪一項已取消。'}
     continue
   }
   for(const e of off)active.splice(active.indexOf(e),1);
   completed.push({role,title:labels[role]||off[0].title,items:off,automatic:true,status:status.why,source:status.source})
 }
 if (key==='contest' && facts.application) {
   if (facts.resource) info.push('算力申請另行處理，未加入日曆。');
   if (active.length && facts.proof && facts.completed.has('entry')) info.push('請保留參賽編號，日後聯絡主辦方時使用。');
 }
 const missing = key==='contest' && facts.hasSubmission && facts.application &&
   !active.some(e=>e.role==='submit') && !facts.completed.has('submit') && !facts.omitted?.has('submit') &&
   !T.cancelled.test(facts.main) && (due.test(facts.main) || send.test(facts.main)) ? facts.target : '';
 return {events:active,completed,info,missing};
}


// An opt-in preparation plan. Proposed steps never become reminders until
// the user explicitly chooses a date. Work in Hong Kong civil dates.
function stepsFor(event, facts, today) {
 if (!event || event.role!=='submit' || !T.valid(event.date) || event.date<=today) return [];
 const item = (event.title||'').replace(/^提交/,'').replace(/截止$/,'');
 const proposal = /建議書|計劃書|提案|方案/.test(item);
 const tasks = [
   {id:'rules',title:facts.briefing?'對照簡報核對交件要求':'核對交件要求',lead:5},
   {id:'draft',title:proposal?'完成'+item+'初稿':'整理提交材料',lead:3},
   {id:'check',title:'檢查附件及連結',lead:1}
 ];
 const skip = {
   rules: /(?:已核[對对]|已[閱阅]).{0,10}(?:[簡简][報报]|交件要求)|(?:[簡简][報报]|交件要求).{0,5}已(?:核[對对]|[閱阅]讀)/i,
   draft: /(?:已完成|已[寫写]好).{0,9}(?:初稿|草稿)|(?:初稿|草稿)已(?:完成|[寫写]好|提交)|draft (?:is |has been )?(?:complete|ready|submitted)/i,
   check: /(?:已核[對对]|已[檢检]查).{0,6}(?:附件|[連链]結|[链連]接)|附件已(?:確認|檢查)|attachments (?:have been |already )?checked/i
 };
 const upcoming=tasks.filter(s=>!skip[s.id].test(facts.main)).map(s=>({...s,date:work.shift(event.date,-s.lead)}));
 return upcoming.filter(s=>s.date>=today && s.date<event.date);
}
const api = Object.freeze({read,refine,partition,stepsFor,changes});
root.TaskFlow=api;
if(typeof module==='object') module.exports=api;
})(globalThis);
