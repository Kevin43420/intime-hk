/* Only source material lives in the catalogue. Dates, times, selections
   and reminders are computed by the same analyser used for user input. */
(function(root){
'use strict';
const catalogue=[
 {id:'family',icon:'GraduationCap',name:'家長群組',ask:'哪天交回條？哪天集合？',from:'微信家長群組',media:'MessageSquareText',cut:'01-08',lines:[
 '濕地校外考察',
 '活動日期：{年}年1月20日',
 '集合時間：上午8時30分',
 '集合地點：學校正門',
 '請家長簽妥紙本回條，',
 '1月8日上午9時前交回。'
 ]},
 {id:'client',icon:'BriefcaseBusiness',name:'客戶改期',ask:'會議時間改了，報價期限也改嗎？',from:'WhatsApp 訊息',media:'MessageSquareText',cut:'02-18',lines:[
 '{年}年2月18日的客戶會議',
 '由15:00改至16:30。',
 '報價單仍請在當天14:00前',
 '傳給我，謝謝！'
 ]},
 {id:'tickets',icon:'Ticket',name:'演唱會開票',ask:'提前多久提醒我買票？',from:'售票公告',media:'Ticket',cut:'02-10',lines:[
 '海風音樂會',
 '{年}年3月6日晚上8時演出',
 '2月10日上午10時會員優先訂票',
 '2月12日上午10時公開發售'
 ]},
 {id:'flight',icon:'Plane',name:'旅行與航班',ask:'何時辦理登機？幾點起飛？',from:'航班通知',media:'Plane',cut:'02-22',lines:[
 '香港出發，以下均為香港時間',
 '網上辦理登機開放',
 '{年}年2月22日 12:45',
 '行李寄艙截止',
 '2月24日 11:45',
 '航班起飛',
 '2月24日 12:45',
 '地點：香港國際機場一號客運大樓'
 ]},
 {id:'clinic',icon:'Hospital',name:'醫院覆診',ask:'預約前先登記，幾點到？',from:'門診預約',media:'Hospital',cut:'03-03',lines:[
 '海灣門診預約通知',
 '{年}年3月3日',
 '09:10 到接待處報到',
 '09:30 覆診',
 '地點：海灣門診二樓'
 ]},
 {id:'bill',icon:'ReceiptText',name:'帳單與繳費',ask:'分清發單日和繳費限期',from:'電子帳單',media:'ReceiptText',cut:'03-01',lines:[
 '流動電話費帳單',
 '發單日期：{年}年3月1日',
 '繳費截止：3月19日 17:00',
 '請於限期前完成付款。'
 ]},
 {id:'contest',icon:'Trophy',name:'比賽與申請',ask:'要等申請編號，最遲哪天報名？',from:'比賽簡章',media:'Trophy',cut:'03-08',lines:[
 '校園創意挑戰賽',
 '報名截止：{年}年3月12日 17:00',
 '報名後需3個工作日取得申請編號。',
 '交件截止：3月15日 17:00',
 '提交作品時須填寫申請編號。'
 ]},
 {id:'friends',icon:'Volleyball',name:'運動與聚會',ask:'集合、練球、聚餐，選哪幾項？',from:'朋友群組',media:'MessageSquareText',cut:'03-20',lines:[
 '週末相約踢球',
 '{年}年3月20日',
 '14:30 球隊集合',
 '地點：球場正門',
 '15:00 至 17:00 足球練習',
 '地點：九龍公園',
 '18:30 朋友聚餐',
 '地點：尖沙咀'
 ]}
];
const get=id=>catalogue.find(x=>x.id===id);
function content(id,today){
 const s=get(id);
 if(!s)throw Error('請選擇情境。');
 // Roll only the simulated year, retaining the same dates for each step.
 let year=Math.max(2027,Number(today.slice(0,4)));
 if(year+'-'+s.cut<=today)year++;
 const lines=s.lines.map(t=>t.replace(/{年}/g,String(year)));
 return {...s,year,lines,text:lines.join('\n')}
}

function alternate(id,today){
 const year=content(id,today).year;
 if(id==='client')return `${year}年2月18日的客戶會議\n15:00 或 16:30，請選一個時段。\n報價單仍請在當天14:00前傳給我。`;
 if(id==='clinic')return `海灣門診預約通知\n${year}年3月3日 09:30 覆診\n請提前20分鐘報到。\n地點：海灣門診二樓`;
 return ''
}
// Anonymous receipt, a second example under competitions and applications.
// No registration identifiers, real names, links or expected results.
function receipt(today){
 let year=Math.max(2027,Number(today.slice(0,4)));
 if(year+'-01-03'<today)year++;
 return [
  '創意挑戰賽',
  '貴隊已成功完成報名。',
  '請保留參賽編號。',
  '隨信附上簡介會簡報。',
  '有需要可申請算力資源。',
  '報名及提交建議書截止日期：',
  year+'年1月3日晚上11:59（香港時間）'
 ].join('\n');
}
const api={list:catalogue,get,content,alternate,receipt};

root.Scenarios=Object.freeze(api);
if(typeof module==='object')module.exports=api
})(globalThis);
