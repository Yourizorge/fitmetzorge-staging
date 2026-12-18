'use strict';
// Fase 12: the push-to-phone hook, designed but MOCK ONLY. No provider, no VAPID keys, no network.
//
// Design (for a later, separately approved step):
// - The browser subscription ({endpoint, keys}) is stored per member, at most 5 devices.
// - deliver() is called by the existing notification services (achieve_v1 / Youri AI notify)
//   AFTER their own consent, category and shared daily cap checks; this hook adds quiet hours
//   (22:00-07:00 Europe/Amsterdam) and its own cap of 3 pushes a day as a second safety net.
// - The payload is only {lang}: the phone shows "Je hebt een nieuwe melding." (offline_sw.js)
//   and the member reads the real content in the app after sign-in. No health or personal data
//   ever leaves the server through a push service.
// - mode 'mock' records what would be sent (outbox, process memory). mode 'real' refuses until a
//   provider is chosen and approved by Youri ('provider_not_configured').
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const B64URL=/^[A-Za-z0-9_-]+={0,2}$/;
const LANGS=new Set(['nl','en','de']);
const MAX_DEVICES=5,DAILY_CAP=3,QUIET_FROM=22,QUIET_TO=7;

function amsterdam(ms){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms));
 const get=t=>parts.find(p=>p.type===t).value;
 return {day:get('year')+'-'+get('month')+'-'+get('day'),hour:Number(get('hour'))};
}
function validSubscription(s){
 if(!s||typeof s!=='object')return 'endpoint';
 let url;try{url=new URL(String(s.endpoint));}catch{return 'endpoint';}
 if(url.protocol!=='https:'||String(s.endpoint).length>1000)return 'endpoint';
 const k=s.keys||{};
 if(typeof k.p256dh!=='string'||!B64URL.test(k.p256dh)||k.p256dh.length<80||k.p256dh.length>100)return 'keys';
 if(typeof k.auth!=='string'||!B64URL.test(k.auth)||k.auth.length<16||k.auth.length>32)return 'keys';
 return null;
}

function create({mode='mock',now=()=>Date.now()}={}){
 if(mode!=='mock'&&mode!=='real')throw Error('push_mode');
 const devices=new Map(),sent=new Map(),box=[];
 function subscribe(actor,sub){
  if(!KEY.test(String(actor)))return {ok:false,code:'actor'};
  const bad=validSubscription(sub);if(bad)return {ok:false,code:bad};
  const list=devices.get(actor)||[];
  const rest=list.filter(d=>d.endpoint!==sub.endpoint);
  if(rest.length>=MAX_DEVICES)return {ok:false,code:'too_many_devices'};
  rest.push({endpoint:String(sub.endpoint),keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}});
  devices.set(actor,rest);return {ok:true,devices:rest.length};
 }
 function unsubscribe(actor,endpoint){
  const rest=(devices.get(actor)||[]).filter(d=>d.endpoint!==endpoint);
  if(rest.length)devices.set(actor,rest);else devices.delete(actor);
  return {ok:true,devices:rest.length};
 }
 function deliver(actor,notice={}){
  const list=devices.get(actor)||[];
  if(!list.length)return {ok:false,code:'no_device'};
  const at=amsterdam(now());
  if(at.hour>=QUIET_FROM||at.hour<QUIET_TO)return {ok:false,code:'quiet_hours'};
  const key=actor+'|'+at.day,count=sent.get(key)||0;
  if(count>=DAILY_CAP)return {ok:false,code:'daily_cap'};
  if(mode==='real')return {ok:false,code:'provider_not_configured'};
  const payload={lang:LANGS.has(notice.lang)?notice.lang:'nl'}; // nothing else, by design
  for(const d of list)box.push({endpoint:d.endpoint,payload:{...payload}});
  sent.set(key,count+1);
  return {ok:true,sent:list.length,mode};
 }
 return Object.freeze({subscribe,unsubscribe,deliver,devices:actor=>(devices.get(actor)||[]).length,outbox:()=>box.map(m=>({endpoint:m.endpoint,payload:{...m.payload}}))});
}
module.exports=Object.freeze({create,MAX_DEVICES,DAILY_CAP});
