// Shared schedules contain public labels and dates only. The date parser never
// receives the host's title, a URL, executable content, or an arbitrary note.
(function(global){
'use strict';
const types=Object.freeze({
 contest:['比賽','報名截止','交件截止','尚未報名','已報名，只看交件'],
 activity:['活動','報名截止','活動開始','尚未報名','已報名，只看活動'],
 tickets:['售票','公開發售','演出開始','提醒我買票','已購票，只看演出']
});
const txt=s=>s.slice(0,4)+'年'+(+s.slice(5,7))+'月'+(+s.slice(8,10))+'日 '+s.slice(11);
const hk=()=>new Date(Date.now()+28800000).toISOString().slice(0,16);
const stamp=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)&&
 Number.isFinite(Date.parse(s+'Z'))&&new Date(s+'Z').toISOString().slice(0,16)===s;
const typeOf=k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(types,k)?types[k]:null;
function validate(x,create=false){
 if(!Array.isArray(x)||x.length!==8||x[0]!==1)throw Error('這個連結並不完整，請向主辦方索取最新版本。');
 const [,kind,title,a,b,lead,version,sample]=x;
 if(!typeOf(kind))throw Error('請選擇活動類型。');
 if(typeof title!=='string'||title!==title.trim()||!/^[\u3400-\u9fffA-Za-z0-9 ·・「」『』（）()《》&＋+\-，、]{2,32}$/.test(title)||!/[a-z\u3400-\u9fff]/i.test(title)||/\d{7}|[0-9][0-9 -]{6,}[0-9]/.test(title))throw Error('請用 2 至 32 個字填寫公開活動名稱，勿填電話、網址或個人資料。');
 if(!stamp(a)||!stamp(b))throw Error('請填妥兩個香港日期和時間，精確至分鐘。');
 if(a>=b)throw Error('第二個時間須晚於第一個。');
 if(create&&b<=hk())throw Error('第二個時間已過，請核對日期。');
 if(create&&a<=hk()&&version===1)throw Error('首個時間已過，請核對日期。');
 if(!Number.isInteger(lead)||lead<0||lead>30||kind!=='contest'&&lead!==0)throw Error('取號時間須為 0 至 30 個工作日。');
 if(!Number.isInteger(version)||version<1||version>99||typeof sample!=='boolean')throw Error('版本不正確，請向主辦方索取新連結。');
 return Object.freeze({kind,title,a,b,lead,version,sample,labels:typeOf(kind)});
}
function hash(x){
 validate(x,true);
 return '#plan='+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(x)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function parse(s){
 if(!/^#plan=[\w-]{20,512}$/.test(s))return null;
 try{
   const bin=atob(s.slice(6).replace(/-/g,'+').replace(/_/g,'/'));
   const json=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)));
   return validate(JSON.parse(json))
 }catch(_){return null}
}
function notice(obj,done=false){
 const {kind,a,b,labels,lead}=obj;
 const lines=[kind==='tickets'?'門票安排':labels[0]+'通知',labels[1]+'：'+txt(a),labels[2]+'：'+txt(b)];
 if(lead)lines.push('報名後 '+lead+' 個工作日才有參賽編號。交件要填參賽編號。');
 if(done)lines.push(kind==='tickets'?'已成功購票。':'報名已完成。');
 return lines.join('\n')
}
function share(obj,href){
 const {sample,title,version}=obj;
 return (sample?'【模擬示範】':'')+'《'+title+'》'+(version>1?'更新':'')+'第 '+version+' 版（香港時間）\n'+
   notice(obj).split('\n').slice(1).join('\n')+'\n'+
   (version>1?'請核對並手動更改日曆中的舊安排。':'')+'請按正式公告核對，再選擇提醒。\n'+href;
}
const api=Object.freeze({types,stamp,txt,hk,validate,parse,hash,notice,share});
global.InTimeInvite=api;if(typeof module==='object')module.exports=api
})(typeof window==='object'?window:globalThis);

