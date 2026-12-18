/* In Time HK. Pure data conversion only, no navigation or I/O.
 * event = {title, date:'YYYY-MM-DD', time:'HH:MM' or '' (all day),
 *          minutes:30, alarm:null or minutes before start, notes, location}.
 * Timed events use contemporary Hong Kong time. All-day dates float.
 */
(function (root) {
  'use strict';
  const MINUTE = 60000;
  const DAY = 1440 * MINUTE;
  const ZONE = 'Asia/Hong_Kong';
  const encoder = new TextEncoder();

  function clean(value, multiline = false) {
    const str = String(value ?? '')
      .replace(/\r\n?|\u0085|\u2028|\u2029/g, '\n')
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .trim();
    return multiline ? str : str.replace(/\n+/g, ' ');
  }

  function integer(n, minimum) {
    if (typeof n === 'string' && /^\d+$/.test(n)) n = Number(n);
    if (!Number.isSafeInteger(n) || n < minimum || n > 2147483647) {
      throw new RangeError('請核對活動時長和提醒分鐘數。');
    }
    return n;
  }

  function format(ms, allDay = false) {
    const iso = new Date(ms).toISOString();
    if (iso[0] === '+' || iso[0] === '-') throw new RangeError('日期超出日曆範圍。');
    return allDay
      ? iso.slice(0, 10).replace(/-/g, '')
      : iso.slice(0, 19).replace(/[-:]/g, '') + 'Z';
  }

  function normalize(event) {
    if (!event || typeof event !== 'object') throw new TypeError('請選擇要加入的日程。');
    const title = clean(event.title);
    if (!title) throw new TypeError('請填寫日程名稱。');
    const {date} = event;
    const midnight = Date.parse(`${date}T00:00:00Z`);
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0,10) !== date) {
      throw new RangeError('請核對完整年、月、日。');
    }
    const time = event.time ?? '';
    const allDay = time === '';
    let start = midnight, end = midnight + DAY;
    if (!allDay) {
      if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
        throw new RangeError('請核對香港時間，格式為 HH:MM。');
      }
      // Explicit +08:00 prevents the device's time zone from shifting Hong Kong input.
      start = Date.parse(`${date}T${time}:00+08:00`);
      end = start + integer(event.minutes ?? 30, 1) * MINUTE;
    }
    const alarm = event.alarm == null || event.alarm === '' ? null : integer(event.alarm, 0);
    return {title, start:format(start,allDay), end:format(end,allDay), allDay,
      alarm, notes:clean(event.notes,true), location:clean(event.location)};
  }

  // RFC 5545 TEXT and CRLF line folding. Count UTF-8 octets, not UTF-16 units.
  const escapeText = s => s.replace(/[\\,;]/g, '\\$&').replace(/\n/g, '\\n');
  function fold(line) {
    let out = '', bytes = 0;
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      const width = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      if (bytes + width > 75) { out += '\r\n '; bytes = 1; }
      bytes += width;
      out += ch;
    }
    return out;
  }

  // Stable event IDs across repeat downloads, without embedding the user's text.
  function uid(key) {
    let hash = 0x6c62272e07bb014262b821756295c58dn;
    for (const octet of encoder.encode(key)) {
      hash = BigInt.asUintN(128, (hash ^ BigInt(octet)) * 0x1000000000000000000013bn);
    }
    return hash.toString(16).padStart(32,'0') + '@intimehk.local';
  }

  function trigger(n) {
    if (!n) return 'PT0M';
    if (n % 1440 === 0) return `-P${n/1440}D`;
    if (n % 60 === 0) return `-PT${n/60}H`;
    return `-PT${n}M`;
  }

  function ics(events) {
    if (!Array.isArray(events) || events.length === 0) throw new TypeError('請選擇至少一項日程。');
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0',
      'PRODID:-//In Time HK//Mobile Planner//ZH','CALSCALE:GREGORIAN'];
    const stamp = format(Date.now());
    const seen = new Set();
    for (const source of events) {
      const e = normalize(source);
      const key = JSON.stringify(e);
      if (seen.has(key)) continue;
      seen.add(key);
      const type = e.allDay ? ';VALUE=DATE:' : ':';
      const title = escapeText(e.title);
      lines.push('BEGIN:VEVENT','UID:' + uid(key),'DTSTAMP:' + stamp,
        'DTSTART' + type + e.start,'DTEND' + type + e.end,'SUMMARY:' + title,
        'CLASS:PRIVATE','TRANSP:TRANSPARENT');
      if (e.location) lines.push('LOCATION:' + escapeText(e.location));
      if (e.notes) lines.push('DESCRIPTION:' + escapeText(e.notes));
      if (e.alarm !== null) lines.push('BEGIN:VALARM','ACTION:DISPLAY',
        'DESCRIPTION:' + title,'TRIGGER:' + trigger(e.alarm),'END:VALARM');
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  // This returns a pre-filled URL. The caller decides when to open Google.
  // Notification settings must be reviewed by the user in Google Calendar.
  function google(event) {
    const e = normalize(event);
    const params = new URLSearchParams({action:'TEMPLATE',dates:e.start+'/'+e.end,text:e.title});
    if (!e.allDay) { params.set('stz',ZONE); params.set('etz',ZONE); }
    if (e.location) params.set('location',e.location);
    if (e.notes) params.set('details',e.notes);
    return 'https://calendar.google.com/calendar/r/eventedit?' + params.toString();
  }

  // Optional installed Apple shortcut. Only the title and two ISO timestamps
  // are passed, never the original picture, text, location or notes.
  function shortcut(event) {
    const e = normalize(event);
    if (e.allDay) throw new RangeError('請先設定時間，或用日曆檔案加入全天事件。');
    const start = event.date + 'T' + event.time + ':00+08:00';
    const duration = integer(event.minutes ?? 30, 1);
    const end = new Date(Date.parse(start) + (duration + 480) * MINUTE)
      .toISOString().slice(0,19) + '+08:00';
    const payload = JSON.stringify({title:e.title,start,end});
    return 'shortcuts://run-shortcut?name=InTimeHK&input=text&text=' + encodeURIComponent(payload);
  }

  const api = Object.freeze({ics,google,shortcut});
  root.MobileCalendar = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
