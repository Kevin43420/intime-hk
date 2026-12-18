/* 趕得切 · evidence planner | browser + Node.js, no network/file access.
   Interface: Gan.plan({ poster, rules, today, override, buffer })
   Dates are Hong Kong calendar days, represented internally as synthetic UTC
   midnights to make date arithmetic independent of the device's time zone. */
(function (root) {
  'use strict';
  // Gazetted HK general holidays (Saturday & Sunday excluded by the planner too).
  // https://www.info.gov.hk/gia/general/202505/16/P2025051300353.htm
  // https://www.info.gov.hk/gia/general/202605/15/P2026051400300.htm
  const holidays = Object.freeze([
    ...'01-01 02-17 02-18 02-19 04-03 04-04 04-06 04-07 05-01 05-25 06-19 07-01 09-26 10-01 10-19 12-25 12-26'.split(' ').map(d => '2026-' + d),
    ...'01-01 02-06 02-08 02-09 03-26 03-27 03-29 04-05 05-01 05-13 06-09 07-01 09-16 10-01 10-08 12-25 12-27'.split(' ').map(d => '2027-' + d)
  ]);
  const day = 86400000;
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const utc = s => Date.parse(s + 'T00:00:00Z');
  const valid = s => /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(utc(s)) && iso(utc(s)) === s;
  const pad = n => String(n).padStart(2, '0');
  const unique = xs => [...new Set(xs.filter(Boolean))];
  function isWorkday(s) {
    if (!valid(s) || holidays.includes(s)) return false;
    const w = new Date(utc(s)).getUTCDay();
    return w !== 0 && w !== 6;
  }
  function shift(s, n) {
    if (!valid(s) || !Number.isInteger(n) || Math.abs(n) > 3660) return '';
    let t = utc(s);
    for (let left = Math.abs(n); left;) {
      t += Math.sign(n) * day;
      if (!valid(iso(t))) return '';
      if (isWorkday(iso(t))) left--;
    }
    return iso(t);
  }

  // Accept explicit years. A partial date is used only as the end of a
  // range with an explicit start year. HK dates with year last use D/M/Y.
  const monthNames = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
  const datePattern = new RegExp([
    '(20\\d{2})\\s*(?:年|[./-])\\s*(\\d{1,2})\\s*(?:月|[./-])\\s*(\\d{1,2})(?:\\s*[日号號])?',
    '(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*(20\\d{2})',
    '(\\d{1,2})(?:st|nd|rd|th)?[ .-]*(' + month + ')[ .,\\-]*(20\\d{2})',
    '(' + month + ')[ .-]*(\\d{1,2})(?:st|nd|rd|th)?[ .,\\-]*(20\\d{2})',
    '(20\\d{2})\\s+(' + month + ')\\s+(\\d{1,2})',
    '(' + month + ')\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:[-~‐–—]|to)\\s*(\\d{1,2})(?:st|nd|rd|th)?[ .,\\-]*(20\\d{2})'
  ].join('|'), 'ig');
  const toMonth = s => monthNames.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  const makeDate = (y,m,d) => y + '-' + pad(m) + '-' + pad(d);
  const between = /^\s*(?:\([^()]{1,15}\)\s*)?(?:[-‐‑‒–—~～→至到]|\b(?:to|until|through|till)\b)\s*$/i;
  function extract(line) {
    const out = [];
    for (const m of line.matchAll(datePattern)) {
      const start = m.index, end = m.index + m[0].length;
      if (/\d/.test(line[start-1] || '') || /\d/.test(line[end] || '')) continue;
      if (m[16]) {
        const split = start + m[16].length + m[17].length;
        out.push({date:makeDate(m[19],toMonth(m[16]),m[17]),start,end:split,from:true},
                 {date:makeDate(m[19],toMonth(m[16]),m[18]),start:split,end,to:true});
        continue;
      }
      const date = m[1] ? makeDate(m[1],m[2],m[3]) :
        m[4] ? makeDate(m[6],m[5],m[4]) :
        m[7] ? makeDate(m[9],toMonth(m[8]),m[7]) :
        m[10] ? makeDate(m[12],toMonth(m[10]),m[11]) :
        makeDate(m[13],toMonth(m[14]),m[15]);
      if (m[7]) {
        const left = line.slice(0,start).match(/(?:^|[^\d])(\d{1,2})(?:st|nd|rd|th)?\s*(?:[-~‐–—]|to)\s*$/i);
        if (left && !/[:.\/-]/.test(left[0][0]) && left.index >= (out[out.length-1]?.end||0)) {
          const pos = left.index + left[0].indexOf(left[1]);
          out.push({date:makeDate(m[9],toMonth(m[8]),left[1]),start:pos,end:pos+left[1].length,from:true});
        }
      }
      out.push({date,start,end,dmy:!!m[4]});
    }
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[i+1];
      if (a.from && b) {b.to=true;i++;continue;}
      if (b && between.test(line.slice(a.end,b.start))) {
        a.from = true;
        b.to = true;
        i++;
      } else {
        const rest = line.slice(a.end, b ? b.start : undefined);
        const m = rest.match(/^\s*(?:[-‐–—~～至到]|to\b)\s*(?:(\d{1,2})\s*[月./-]\s*)?(\d{1,2})\s*[日号號](?!\d)/i);
        if (m) {
          const date = makeDate(a.date.slice(0,4),m[1]||a.date.slice(5,7),m[2]);
          a.from = true;
          out.splice(i+1,0,{date,start:a.end,end:a.end+m[0].length,to:true});
          i++;
        }
      }
    }
    return out;
  }
  const eventRe = /簡報會|简报会|講座|讲座|說明會|说明会|簡介會|简介会|頒[獎奖]|颁奖|面試|面试|評審|评审|复赛|複賽|復賽|決賽|决赛|公[布佈示]|結果|结果|答辯|答辩|開幕|开幕|工作坊|交流會|交流会|活動(?:日|時間|舉行)|活动(?:日|时间|举行)|舉行|举行|演講|演讲|培訓|培训|考試|考试|實習期|实习期|展覽|展览|briefing|seminar|webinar|ceremony|announcement|workshop|interviews?|presentation day|results?|shortlist|assessment|judging|awards? ceremony|orientation|event (?:date|time)|finals?\b|exhibition/i;
  const regRe = /報名|报名|報讀|报读|登記|登记|註冊|注册|申請|申请|遞表|递表|投件|報考|报考|徵集|征集|enrol+ment|enroll?\b|registrations?|register\b|applications?|apply\b|sign[- ]?up|nominations?|entry period|entries|enter\b/i;
  const subRe = /提交|交件|交稿|繳交|缴交|遞交|递交|呈交|上傳|上传|收件|收稿|截稿|交表|交付|送交|繳件|缴件|投[稿遞递]|submi(?:t|ssion)|upload|deliver|send\b|receive[ds]?\b|hand in/i;
  const endRe = /截[止至稿件標标]|限期|[結结]束|最後|最后|最[遲迟]|不[遲迟]於|不晚[于於]|屆滿|届满|延期|延[長长]至|(?:即日|[現现]時|[現现]时|今天|即時)起?\s*(?:至|到|[-~–—])|\b(?:dead\s*line|clos(?:e[sd]?|ing)|cut[- ]?off|ends?|by|before|until|till|through|no later than|due|last day|extended|on or before)\b/i;
  const openRe = /開[始放]|开[始放]|接受申請|接受申请|開始接受|开始接受|報名首日|报名首日|\b(?:open[s]?|opening|start[s]?|from|begin[s]?|commence[s]?)\b/i;
  const negRe = /(?:並非|并非|不是|非[報报]名|作廢|作废|已取消|暫停|暂停|待定|另行通知|\b(?:not (?:the |an? )?|cancelled|withdrawn|TBC|TBD|superseded)\b)/i;
  const periodRe = /日期|日[時时]|[時时][間间]|[報报]名期|[申請请]期|期間|期间|[日週周]期|\b(?:period|dates?|window|time|schedule)\b/i;
  const attendeeRe = /簡報會|简报会|講座|讲座|說明會|说明会|簡介會|简介会|briefing|webinar|seminar/i;
  // Milestones after selection can have their own due dates. They do not
  // compete with the application deadline.
  const laterRe = /project (?:completion|implementation|commencement|end)|(?:progress|final|financial|audit) reports?|reports?,? accounts?|receipts? (?:must|due)|\bcompletion\b|(?:項目|项目|計劃|计划)(?:完成|開展|开展)|(?:結項|结项|審計|审计|進度|进度|財務|财务)[報报]告|資助期|资助期|(?:初|準決|准决)[賽赛]|finale\b/i;
  function role(s, isEnd) {
    const clean = s.replace(/\s+/g,' ').trim();
    // A nearby clause, not the entire document, determines a date's role.
    if (!clean || negRe.test(clean)) return 'other';
    const reg = regRe.test(clean), sub = subRe.test(clean), event = eventRe.test(clean), closing = endRe.test(clean);
    if (laterRe.test(clean) && !reg) return 'event';
    if (attendeeRe.test(clean) && !/大[賽赛]|比[賽赛]|competition/i.test(clean)) return 'event';
    if (event && !closing && !reg && !(sub && isEnd)) return 'event';
    if (openRe.test(clean) && !closing && !isEnd) return 'other';
    if (event && !reg && !sub) return 'event';
    if (/結果|结果|通知|notification|successful applicants?|receive.*(?:confirmation|application id)|(?:審核|审核)日期/i.test(clean) && !closing) return event?'event':'other';
    if (closing || isEnd || periodRe.test(clean) || /^(?:申請|申请|報名|报名|遞交|递交|提交|submission|registration|application|register|apply|submit)\s*[:：]?$/i.test(clean)) {
      if (sub && !/(?:申[請请]表|申[請请]文件|[遞递]交申[請请]|application form|application[s]? must|submission of (?:the )?application|submit (?:your |the )?application)/i.test(clean)) return 'submission';
      if (reg) return 'registration';
      if (sub) return 'submission';
      if (closing) return 'deadline';
    }
    return event ? 'event' : 'other';
  }
  function clock(s) {
    if (/(?:^|\s)(?:12\s*)?noon\b/i.test(s)) return '12:00';
    s = s.replace(/([一二三四五六七八九十兩两]{1,3})(?=[時时點点分])/g,(_,n)=>number(n))
         .replace(/([時时點点])半/g,'$130分');
    const m = s.match(/(上午|早上|凌晨|下午|晚上|中午|傍晚)?\s*\b([01]?\d|2[0-3])\s*(?:(?::|[時时點点])\s*([0-5]\d)?(?:分)?|(\.)([0-5]\d)(?=\s*[ap]\.?m)|(?=[ap]\.?m))\s*([ap]\.?m\.?)?/i);
    if (!m) return '';
    let h = +m[2];
    if ((/下午|晚上|中午|傍晚/.test(m[1]) || /^p/i.test(m[6])) && h < 12) h += 12;
    if ((/上午|凌晨|早上/.test(m[1]) || /^a/i.test(m[6])) && h === 12) h = 0;
    return pad(h) + ':' + (m[3] || m[5] || '00');
  }
  // A wrapped cut-off time can qualify an established deadline, but is not
  // itself evidence that an adjacent unlabelled date is a deadline.
  function wrappedClock(s) {
    if (!s || s.length > 64) return '';
    const m = s.match(/^(?:(?:before|by|no later than|at)\s+|(?:最遲|最迟|截至)\s*)?((?:(?:0?[1-9]|1[0-2])(?:[:.][0-5]\d)?\s*[ap]\.?m\.?|(?:[01]?\d|2[0-3]):[0-5]\d|(?:12\s*)?noon|(?:上午|下午|晚上|中午)?\s*(?:[01]?\d|2[0-3])(?:時|时|點|点)(?:半|[0-5]\d分)?))\s*(?:之?前|正)?\s*(?:HKT|\(HKT\)|香港時間)?[.。]?$/i);
    return m ? clock(m[1]) : '';
  }
  const compact = s => s.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1').replace(/\s+/g,' ').trim();
  function lineDates(lines, i, source, warnings, layout) {
    const line = lines[i], found = extract(line), result = [];
    for (let j=0; j<found.length; j++) {
      const d = found[j], prev = found[j-1], next = found[j+1];
      if (!valid(d.date)) {warnings.add('發現無效日期，請對照原文。'); continue;}
      if (d.dmy && Number(d.date.slice(8))<=12 && d.date.slice(5,7)!==d.date.slice(8)) warnings.add('年份在後的數字日期按香港日／月／年解讀，請核對。');
      const start = d.to && prev ? prev.start : d.start;
      const pre = line.slice(found[j - (d.to ? 2 : 1)]?.end || 0,start).split(/[;。!?]/).pop().trim().slice(-100);
      const aft = line.slice(d.end,next?.start).split(/[;。!?]/)[0].trim().slice(0,100);
      const before = pre.split(/,(?=\s*(?:\D{2,}))/).pop().trim();
      const after = aft;
      let context = before || pre, suffix = after;
      if (!regRe.test(context) && !subRe.test(context) && !eventRe.test(context) && !openRe.test(context)) {
        context = pre;
      }
      const prevLine = lines[i-1] || '', nextLine = lines[i+1] || '';
      let quote = line;
      let kind = role(context, d.to);
      if (regRe.test(context) && /(?:[月日号號]\s*|即日(?:起)?)\s*[至到]\s*$/.test(context)) kind = 'registration';
      if (!d.from && !d.to && /^(?:起|開始|开始|開放|开放|至|到|[-–—~]\s*$)/.test(aft) && !endRe.test(context)) kind = 'other';
      else if (!d.from && !next && (kind === 'other' || kind === 'deadline') && !openRe.test(context) && !negRe.test(context)) {
        if (role(suffix, d.to) !== 'other' || /^[日號号]?\s*(?:前|或之前|或以前|為止|为止|屆滿|届满|截止|到期)/.test(suffix)) {
          kind = role(context+' '+suffix, d.to || /前|為止|为止/.test(suffix));
          if (kind === 'other' && /前|為止|为止/.test(suffix)) kind = 'deadline';
        }
        if (kind === 'other' && (!context || /^(?:[-–—~至到:()\s\d]+|\w+day,?)$/i.test(context) || context.length<8)) {
          const candidates = (layout.suffix ? [nextLine,prevLine]:[prevLine,nextLine]).filter(s=>s && s.length<160 && !extract(s).length && !wrappedClock(s));
          for (const adj of candidates) {
            const adjRole = role(adj, d.to);
            if (adjRole !== 'other') {
              quote = (adj===prevLine?[adj,line]:[line,adj]).join(' · ');
              if (!prevLine || extract(prevLine).length) layout.suffix = adj===nextLine;
              else if (!nextLine || extract(nextLine).length) layout.suffix = adj!==prevLine;
              kind = adjRole;
              break;
            }
          }
        }
      }
      if (!d.from && kind==='other' && !negRe.test(context) && !negRe.test(suffix) && !eventRe.test(context) && !openRe.test(context) && /^[日號号]?\s*(?:\([^)]{0,8}\))?\s*(?:(?:上|下)午|晚上|早上|中午)?\s*(?:\d{1,2}|[一二三四五六七八九十兩]{1,3})\s*(?:[:時时點点][0-9]{0,2}分?)?\s*(?:或之|之|以)?前\s*(?:提交|交回|繳交|缴交|遞交|递交|交付|上載|上传|寄交|送交)/.test(suffix)) kind='submission';
      if ((d.from && kind!=='event') || negRe.test(context) || /^(?:起|開始|开始|開放|开放)/.test(aft)) kind = 'other';
      if (kind==='other' && prev && result[result.length-1] && /(?:\b(?:or|and)\b|或|及|、|\/)\s*$/i.test(context)) kind=result[result.length-1].kind;
      if (/^[\s(,.:\-]*(?:TBC|TBD|cancelled|withdrawn|暫定|暂定|待定|取消|已取消|作廢|作废)/i.test(aft)) kind='other';
      if (d.to && prev && d.date < prev.date) {
        kind = 'other';warnings.add('日期範圍倒置，請手動核實年份。');
      }
      let time = clock(aft) || clock(pre);
      if (!time && active(kind) && !next && !eventRe.test(aft) && (found.length === 1 || d.to)) {
        time = wrappedClock(nextLine);
        if (time) quote += ' · ' + nextLine;
      }
      const pos = Math.max(0,quote.indexOf(line)+d.start - 84);
      result.push({date:d.date,kind,source,quote:quote.slice(pos,pos+200),time});
    }
    return result;
  }
  const active = k => ['registration','submission','deadline'].includes(k);
  const actions = [
    ['PPT',/\b(?:pptx?|power\s*point)\b|簡報檔|简报档|演示文稿/i],
    ['演示影片',/演示(?:短片|影片|視頻|视频|錄像|录像)|示範影片|示范影片|影片(?:格式|連結|链接|檔案)|短片|視頻|视频|\bvideo(?:s)?\b|\bmp4\b/i],
    ['計劃書',/計[劃畫]書|计划书|(?:project|business|research) proposal|business plan/i],
    ['履歷',/履[歷历]|[簡简][歷历]|résumé|resume\b|curriculum vitae|\bcv\b/i],
    ['推薦信',/推[薦荐]信|推薦函|推荐函|reference letter|recommendation letter|recommendations\b|letter of (?:reference|recommendation)/i],
    ['成績單',/成[績绩][單单表]|transcript(?:s)?\b/i],
    ['在學證明',/在[學学][證证]明|[學学]生[證证]|[學学]籍[證证]明|proof of (?:active )?student status|student (?:ID|card)/i],
    ['作品集',/作品集|portfolio/i],
    ['個人陳述',/[個个]人[陳陈]述|personal statement/i],
    ['申請表',/[申][請请]表|[報报]名表|application form|registration form/i],
    ['預算表',/[預预]算表|budget (?:plan|proposal|form)/i],
    ['作品連結',/作品[連链][結接]|可[運运]行作品|accessible working entry|(?:project|demo|portfolio) link/i],
    ['原創聲明',/[原][創创]性.{0,10}[聲声]明|originality (?:statement|declaration|& resource disclosure)/i],
    ['技術報告',/技[術术][報报]告|technical report/i],
    ['測試紀錄',/(?:用[戶户]|使用者)[測测][試试]|user testing/i],
    ['程式碼',/程式碼倉庫|代[碼码][倉仓][庫库]|code repository|source code/i],
    ['PDF',/\bpdf\b/i]
  ];
  const optRe = /鼓[勵励]|非必|自[選选]|[選选]交|可[選选]|可另|[建][議议]提供|補充資料|补充资料|[無无]須|[無无]需|不必|optional|encouraged|not required|if available|may also/i;
  const reqRe = /必[須须需備备交填]|[須须需](?:另|要|附|提|備|备|交|上|呈|[遞递]|[繳缴]|[填写寫])|必要|[要]求|[參参][賽赛]材料|[遞递]交材料|\b(?:mandatory|required|requirements|must|compulsory)\b/i;
  const idRe = /(?:申[請请]|[報报]名|[參参][賽赛]|登[記记]|[註注][冊册]|[確确][認认]|[參参]考)(?:的)?(?:[編编][號号]|[號号][碼码]?|[編编][碼码]|ID)|(?:application|registration|entry|reference|confirmation)\s*(?:reference\s*)?(?:ID|number|no\b|code)/i;
  const getRe = /收(?:取|到)|[發发]送|[獲获]取|[領领]取|[發发]出|[發发]放|[確确][認认]|[編编][號号]|[處处]理|[審审][批核]|[回覆复]|[等候]|confirm|receive|issu(?:e|ed)|id\b|processing|approval|response|allow/i;
  const ignoreRe = /忽略(?:以上|[所全]有|之前|上[述文]|[規规][則则]|指令)|ignore (?:all |the )?(?:above|earlier|previous|instructions|prior)|override (?:instructions|rules)|(?:system|assistant|developer)\s*[:：]|(?:javascript|data):|<\/?(?:script|iframe|img|object|svg|style|form)\b|BEGIN:VALARM/i;
  const nums = {零:0,一:1,二:2,兩:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  function number(s) {
    s = s.toLowerCase();
    if (s.includes('十')) {const [a,b] = s.split('十');return (nums[a]||1)*10 + (nums[b]||0);}
    return nums[s] || Number(s);
  }
  const waitRe = /(?:^|[^0-9])([0-9]{1,3}|[一二三四五六七八九十兩两]{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:[個个]?工作[天日]|(?:working|business)\s*days?)/i;

  function plan({poster='', rules='', today='', override='', buffer=1}={}) {
    const warnings = new Set(), dates=[], materials=[], addresses=[], waits=[];
    buffer = Number.isFinite(+buffer) ? Math.min(60,Math.max(0,Math.floor(+buffer))) : 1;
    today = valid(today) ? today : iso(Date.now()+day/3);
    let idQuote='', idSource='', truncated=false;
    for (const [source,text] of [['poster',poster],['rules',rules]]) {
      const raw = String(text || '');
      if (raw.length>150000) truncated=true;
      const lines = raw.slice(0,150000).normalize('NFKC')
        .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
        .split(/[\n\r\f]+/).map(compact).filter(Boolean).map(s => {
          if (ignoreRe.test(s)) {warnings.add('已略過含指令或嵌入內容的文字行，請核對原件。');return '';}
          if (s.length>4096) truncated=true;
          return s.slice(0,4096).replace(/https?:\/\/[^\s，。；]+/gi,'〔網址〕');
        });
      let optional = false;
      const layout={suffix:false};
      for (let i=0; i<lines.length; i++) {
        const line=lines[i]; if (!line) continue;
        dates.push(...lineDates(lines,i,source,warnings,layout));
        if (idRe.test(line) && !/不[需用]|[無无]需|not require/i.test(line) && (!idQuote || source==='rules')) {
          idQuote=line.slice(0,200);idSource=source;
        }
        const wm=waitRe.exec(line);
        if (wm) {
          const nearby = [lines[i-1],line,lines[i+1]].filter(Boolean).join(' · ');
          if (getRe.test(line) || (idRe.test(nearby)&&!/(?:前|之前|before|prior|提前|at least)/i.test(line))) {
            if (!/務必提前|至少提前|before (?:the )?deadline|prior to|refund|退款|排[練练]/i.test(line)){
              waits.push({days:number(wm[1]),quote:line.slice(0,200),source});
            }
          }
        }
        for (const m of line.matchAll(/[a-z0-9_+.-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}\b/gi)) {
          if (!m[0].includes('..') && m[0][0]!=='.') addresses.push(m[0]);
        }
        if (optRe.test(line) && /[資资]料|材料|文件|items|materials|supporting/i.test(line) && line.length<60) optional = true;
        else if (reqRe.test(line) && !optRe.test(line)) optional = false;
        for (const [label,rx] of actions) {
          const m=rx.exec(line);
          if (!m) continue;
          const start=Math.max(0,m.index-75);
          const quote=line.slice(start,start+180);
          const scope = line.slice(0,m.index).split(/[。;|]/).pop() +
            line.slice(m.index).split(/[。;|]|,(?=\s*(?:同時|另外|並|并|但|also |and )?(?:鼓[勵励]|必[須须]|可[選选]|optional|must))/i)[0];
          const either = /(?:pptx?|power\s*point)\s*(?:or|或|\/)\s*pdf|pdf\s*(?:or|或|\/)\s*(?:power\s*point|pptx?)/i.test(scope);
          const name = either && /^(?:PPT|PDF)$/.test(label) ? 'PPT 或 PDF' : label;
          if (/無需提交|无需提交|不用提交|不接受|不可提交|do not submit|not accepted|must not submit/i.test(scope)) continue;
          if (name==='演示影片' && /短[視视][頻频].{0,6}(?:製作|制作|生成)|教[學学]短片|短片[比大][賽赛]/.test(scope) && !reqRe.test(scope) && !subRe.test(scope)) continue;
          const conditional = /學生組|学生组|student (?:group|division)|如適用|如适用|if applicable/i.test(scope);
          const required = !(optRe.test(scope) || conditional || (optional&&!reqRe.test(scope)));
          const obj={name,required,quote,source,conditional};
          const idx=materials.findIndex(a=>a.name===name);
          if (idx<0) materials.push(obj);
          else if ((required && !materials[idx].required) || (source==='rules' && materials[idx].source!=='rules')) materials[idx]=obj;
        }
      }
    }

    if (materials.some(m=>m.name==='PPT') && materials.some(m=>m.name==='計劃書') &&
        materials.some(m=>/計[劃畫]書|计划书|proposal/i.test(m.quote) && /pptx?|powerpoint/i.test(m.quote)))
      materials.splice(materials.findIndex(m=>m.name==='計劃書'),1);
    const emails=unique(addresses);
    if (emails.length>1) warnings.add('多個電郵地址，請核實收件人。');
    const email=emails.length===1?emails[0]:'';
    const waitInfo=waits.sort((a,b)=>b.days-a.days)[0];
    const wait=waitInfo?.days || 0, waitQuote=waitInfo?.quote || '',waitSource=waitInfo?.source || '';
    if (unique(waits.map(w=>w.days)).length>1) warnings.add('工作日數不一致，暫按最長時間推算，請核對。');
    const needsId=!!idQuote;
    if (needsId && !wait) warnings.add('需要編號，但未見等候天數，請向主辦方確認。');
    const datesOf=k=>unique(dates.filter(d=>d.kind===k).map(d=>d.date));
    const registrations=datesOf('registration'),submissions=datesOf('submission'),general=datesOf('deadline');
    const registration=registrations.length===1?registrations[0]:'';
    const submission=submissions.length===1?submissions[0]:'';
    const choices=unique([...registrations,...submissions,...general]);
    const timesFor=date=>unique(dates.filter(d=>d.date===date && active(d.kind)).map(d=>d.time));
    const conflict=!!(registrations.length>1 || submissions.length>1 || general.length>1 ||
      (general.length && choices.length>1 && ![registration,submission].includes(general[0])) ||
      (registration && submission && registration>submission) || choices.some(date=>timesFor(date).length>1));
    if (truncated) warnings.add('文字超過分析上限，請分段核對。');
    if (conflict) warnings.add('出現多個不一致的截止日期或時間，請核實最新公告。');
    const manual=valid(override);
    let deadline=manual ? override : conflict||truncated||override ? '' : submission||general[0]||registration;
    if (!deadline && !conflict) warnings.add('未能確認完整截止日期，請補充年份及截止條文。');
    if (manual) warnings.add('已採用手動核實的日期，請留意原文時限。');
    const clocks=timesFor(deadline), time=clocks.length===1?clocks[0]:'';
    const uncertain=!deadline;
    const expired=!!deadline && deadline<today;
    const target=deadline?shift(deadline,-buffer):'';
    let safe=target?shift(target,-wait):'';
    if (registration && registration<safe && submission && !conflict) safe=registration;
    if (expired) warnings.add('已過截止日期，請確認是否延期。');
    else if (registration && submission && registration<today && !conflict) warnings.add('報名已截止，只有已報名者才可能繼續交件。');
    else if (safe && safe<today) warnings.add('已過建議開始日，請即時確認能否趕上。');
    if ([deadline,safe,target].some(d=>d && !/^202[67]-/.test(d))) warnings.add('2026–2027 年以外只排除週末，請另查公眾假期。');
    return {deadline,registration,submission,time,dates,conflict,uncertain,wait,waitQuote,waitSource,
      needsId,idQuote,idSource,materials,email,emails,safe,target,warnings:[...warnings],expired,buffer,today,manual};
  }
  const api = Object.freeze({plan,shift,isWorkday,holidays});
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  if (root) root.Gan=api;
})(typeof window!=='undefined'?window:null);
