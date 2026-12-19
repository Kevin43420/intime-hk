/* Receipt-aware task planning. The same local pipeline is used for OCR,
   pasted notices and examples. A receipt is evidence about a specific action,
   not permission to follow links, send messages or create calendar entries. */
(function (root) {
'use strict';
const T = (root.ChatParse || require('./chatparse.js')).temporal;
const work = root.Gan || require('./engine.js');

const signUp = /[報报]名|[註注][冊册]|\bregist(?:ration|er(?:ing|ed)?)\b|\bsign(?:ed|ing)?[ -]?up\b/i;
const resource = /算力|[優优]惠券|代金券|comput(?:e|ing|ational)\s+(?:resources?|benefits?|credit|voucher)|scnet\.ai/i;
const doc = /建[議议][書书]|[計计][畫劃划][書书]|提案|方案|作品|項目書|项目书|參賽材料|参赛材料|[補补]交材料|申[請请]材料|proposal\b|project\s+(?:submission|plan)|competition entry\b/i;
const send = /交件|交稿|提交|[遞递]交|[繳缴]交|交作品|上[傳传]|送交|呈交|交[齊齐]|截稿|\bsubmi(?:t(?:ted|ting)?|ssions?)\b|\bupload\b/i;
const due = /截止|截至|前(?:完成|提交|交|上[傳传]|[遞递]交|$)|限期|最[後后遲迟]|到期|截稿|\b(?:dead\s*line|due|by|before|until|no later than|closes?)\b/i;
const registrationForm = /[報报]名表|[註注][冊册]表|registration form/i;
const refNo = /(?:[參参][賽赛賣]|[報报]名|申[請请])[編编][號号]|participant reference number|registration (?:id|number)|application (?:id|number)/i;
const brief = /[簡简]介[會会][簡简][報报]|[簡简][報报](?:文件|[會会]資料)|briefing (?:deck|materials)/i;
const titleByRole = {entry:'報名', submit:'提交作品', quote:'發送報價單', form:'交回回條',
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

function submissionTitle(s) {
 if (/建[議议][書书]|proposal\b/i.test(s)) return '提交建議書';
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
   .replace(/\.(?:\s+)(?=(?:competition|registration|proposal|your|please|you|the|submit|we|if|deadline|a proposal|our|my)\b)/gi,'.\n')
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
       .replace(/(?:已[經经]?(?:成功)?(?:完成|[辦办]妥)|成功完成)了?(?:本次|本屆|本届|本次比[賽赛]|[賽赛]事|[參参][賽赛]|比[賽赛])?(?=[報报]名|[註注][冊册])/g,'已完成')
       .replace(/([報报]名)(?:申[請请]|[資资]料|信息|[資资]訊)?已(?:[經经])?(?:受理|收妥|被接受|收到)/g,'$1已收到')
       .replace(/\bhas already been\b/gi,'has been');
     if (!clause) continue;
     if (hypothetical.test(clause)) { condition = true; continue; }
     if (condition) continue;
     const roles = Object.entries(receipts).filter(([,pattern])=>pattern.test(clause)).map(([k])=>k);
     if (/感[謝谢](?:您|你|貴隊|贵队|各位)?(?:的)?[報报]名(?!意向|信息|[資资]料|費|费)/.test(clause)) roles.push('entry');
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
 const labels = {...titleByRole,submit:facts.target};
 const applicable = {
   entry:['contest',''], submit:['contest',''], quote:['client'], bill:['bill'], form:['family'],
   online:['flight'], check:['clinic'], sale:['tickets']
 };
 for (const role of facts.completed) {
   if (!applicable[role]?.includes(key)) continue;
   const matches = active.filter(e=>e.role===role || role==='sale'&&e.role==='presale');
   // Two translations of the same joint deadline can disagree on the time.
   // The registration receipt still applies, while submission needs review.
   const translations = matches.length===2 && matches.every(e=>signUp.test(e.quote)&&doc.test(e.quote)) &&
     matches.some(e=>/[報报]名/.test(e.quote)) && matches.some(e=>/registration/i.test(e.quote));
   if (role!=='sale' && matches.length>1 && !translations) {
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
 if (key==='contest' && facts.application) {
   if (facts.resource) info.push('算力申請另行處理，未加入日曆。');
   if (active.length && facts.proof && facts.completed.has('entry')) info.push('請保留參賽編號，日後聯絡主辦方時使用。');
 }
 const missing = key==='contest' && facts.hasSubmission && facts.application &&
   !active.some(e=>e.role==='submit') && !facts.completed.has('submit') &&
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
const api = Object.freeze({read,refine,partition,stepsFor});
root.TaskFlow=api;
if(typeof module==='object') module.exports=api;
})(globalThis);
