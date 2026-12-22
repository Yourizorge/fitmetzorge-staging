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
// - Weekupdate van Youri AI (2026-12-22): the payload may also carry a fixed topic ('weekupdate'), so the phone
//   says "Je weekupdate staat klaar". Real Web Push is READY but off: fromEnv() turns it on only when the
//   env vars FMZ_VAPID_PUBLIC and FMZ_VAPID_PRIVATE (base64url, P-256) are set. Then deliver() sends with
//   VAPID (RFC 8292) and aes128gcm (RFC 8291) using node:crypto only (no npm package). No keys are made here.
//   Subscriptions (testklanten 2026-12-22): kept in process memory AND, with `keep`, in durable storage (the member
//   document, the owner's own document for the owner), so a server restart no longer switches push off for members and
//   for Youri. keep={load:async()=>[{actor,list}],save:async(actor,list)=>{}}; signing out removes the device as before.
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const B64URL=/^[A-Za-z0-9_-]+={0,2}$/;
const LANGS=new Set(['nl','en','de']),TOPICS=new Set(['weekupdate','checkin','eten','training','afspraak','eigenaar']);
// Wens-meldingen (2026-12-22, youri_coach_v1/meldingen.cjs): eten, training and afspraak; an appointment reminder is a
// service message: it does not count for, and is not stopped by, the daily cap.
// 'eigenaar' (owner_v1/eigenaar_meldingen.cjs): only to the owner's own phone, with one short line of counts and a first
// name (never an e-mail address: a text with @ is dropped); also outside the daily cap.
const SERVICE=new Set(['afspraak','eigenaar']);
const ownerText=t=>typeof t==='string'&&t.trim()&&!t.includes('@')?t.trim().slice(0,180):null;
const crypto=require('node:crypto');
const MAX_DEVICES=5,DAILY_CAP=3,QUIET_FROM=22,QUIET_TO=7;
// VAPID subject (RFC 8292): a mailto: or https: contact; without one real push stays off (review 2026-12-22).
const subjectOk=s=>typeof s==='string'&&(/^mailto:[^\s@]+@[^\s@]+$/.test(s)||/^https:\/\/[^\s]+$/.test(s));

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

function create({mode='mock',now=()=>Date.now(),vapid=null,send=(url,init)=>fetch(url,init),keep=null}={}){
 if(mode!=='mock'&&mode!=='real')throw Error('push_mode');
 const devices=new Map(),sent=new Map(),box=[],pending=new Set();
 const real=mode==='real'&&vapid&&typeof vapid.publicKey==='string'&&typeof vapid.privateKey==='string'&&subjectOk(vapid.subject)?vapid:null;
 // Durable copy: loaded once at start and merged with what changed meanwhile (a device signed out before the load stays
 // out; a phone that moved to another member stays with that member); saved per member, in order, after the load.
 let loaded=!keep;const early=new Map(); // actor -> endpoints removed before the load
 const ready=keep?Promise.resolve().then(()=>keep.load()).then(rows=>{
  const mem=new Map([...devices].map(([a,l])=>[a,l.map(d=>d.endpoint)])),fix=[];
  for(const r of rows||[]){if(!KEY.test(String(r?.actor))||!Array.isArray(r.list))continue;
   const have=devices.get(r.actor)||[],gone=early.get(r.actor);
   const more=r.list.filter(d=>!validSubscription(d)&&!have.some(x=>x.endpoint===d.endpoint)&&!gone?.has(String(d.endpoint))
    &&![...mem].some(([a,l])=>a!==r.actor&&l.includes(String(d.endpoint)))).map(d=>({endpoint:String(d.endpoint),keys:{p256dh:d.keys.p256dh,auth:d.keys.auth}}));
   const list=[...have,...more].slice(0,MAX_DEVICES);if(list.length)devices.set(r.actor,list);
   if(have.length+r.list.length!==list.length)fix.push(r.actor);} // something was dropped: save the cleaned list
  for(const a of fix)persist(a);
 }).catch(()=>{}).finally(()=>{loaded=true;early.clear();}):Promise.resolve();
 const chain=new Map();
 function persist(actor){
  if(!keep)return;
  const job=(chain.get(actor)||ready).then(()=>keep.save(actor,(devices.get(actor)||[]).map(d=>({endpoint:d.endpoint,keys:{...d.keys}})))).catch(()=>{});
  chain.set(actor,job);pending.add(job);job.finally(()=>{pending.delete(job);if(chain.get(actor)===job)chain.delete(actor);});
 }
 function subscribe(actor,sub){
  if(!KEY.test(String(actor)))return {ok:false,code:'actor'};
  const bad=validSubscription(sub);if(bad)return {ok:false,code:bad};
  // One phone belongs to one member at a time: the same endpoint goes away at every other member (review 2026-12-22).
  for(const [other,l] of devices)if(other!==actor&&l.some(d=>d.endpoint===sub.endpoint))unsubscribe(other,sub.endpoint);
  const list=devices.get(actor)||[];
  const same=list.find(d=>d.endpoint===String(sub.endpoint));
  if(same&&same.keys.p256dh===sub.keys.p256dh&&same.keys.auth===sub.keys.auth)return {ok:true,devices:list.length}; // the app re-sends it on every open
  const rest=list.filter(d=>d.endpoint!==sub.endpoint);
  if(rest.length>=MAX_DEVICES)return {ok:false,code:'too_many_devices'};
  rest.push({endpoint:String(sub.endpoint),keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}});
  devices.set(actor,rest);persist(actor);return {ok:true,devices:rest.length};
 }
 function unsubscribe(actor,endpoint){
  const rest=(devices.get(actor)||[]).filter(d=>d.endpoint!==endpoint);
  if(rest.length)devices.set(actor,rest);else devices.delete(actor);
  if(!loaded){if(!early.has(actor))early.set(actor,new Set());early.get(actor).add(String(endpoint));}
  persist(actor);
  return {ok:true,devices:rest.length};
 }
 function deliver(actor,notice={}){
  const list=devices.get(actor)||[];
  if(!list.length)return {ok:false,code:'no_device'};
  const at=amsterdam(now());
  if(at.hour>=QUIET_FROM||at.hour<QUIET_TO)return {ok:false,code:'quiet_hours'};
  const key=actor+'|'+at.day,count=sent.get(key)||0;
  const service=SERVICE.has(notice.topic);
  if(!service&&count>=DAILY_CAP)return {ok:false,code:'daily_cap'};
  if(mode==='real'&&!real)return {ok:false,code:'provider_not_configured'};
  const payload={lang:LANGS.has(notice.lang)?notice.lang:'nl',...(TOPICS.has(notice.topic)?{topic:notice.topic}:{}),
   ...(notice.topic==='eigenaar'&&ownerText(notice.text)?{text:ownerText(notice.text)}:{})}; // nothing else, by design
  if(real){
   for(const d of list){const job=webPush(d,payload).then(r=>{if(r.status===404||r.status===410)unsubscribe(actor,d.endpoint);}).catch(()=>{}).finally(()=>pending.delete(job));pending.add(job);}
  }else for(const d of list)box.push({endpoint:d.endpoint,payload:{...payload}});
  if(!service)sent.set(key,count+1);
  return {ok:true,sent:list.length,mode};
 }
 // One Web Push message: VAPID JWT (ES256) + aes128gcm body. Only {lang,topic} is ever encrypted and sent.
 async function webPush(d,payload){
  const b=x=>Buffer.from(x,'base64url'),pub=b(real.publicKey),ua=b(d.keys.p256dh),auth=b(d.keys.auth);
  const key=crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',d:real.privateKey,x:pub.subarray(1,33).toString('base64url'),y:pub.subarray(33).toString('base64url')},format:'jwk'});
  const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),head=enc({typ:'JWT',alg:'ES256'})+'.'+enc({aud:new URL(d.endpoint).origin,exp:Math.floor(now()/1000)+12*3600,sub:real.subject});
  const jwt=head+'.'+crypto.sign('sha256',Buffer.from(head),{key,dsaEncoding:'ieee-p1363'}).toString('base64url');
  const ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();const as=ecdh.getPublicKey(),shared=ecdh.computeSecret(ua);
  const hmac=(k,x)=>crypto.createHmac('sha256',k).update(x).digest(),salt=crypto.randomBytes(16);
  const ikm=hmac(hmac(auth,shared),Buffer.concat([Buffer.from('WebPush: info\0'),ua,as,Buffer.from([1])]));
  const prk=hmac(salt,ikm),cek=hmac(prk,Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0,16),nonce=hmac(prk,Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0,12);
  const c=crypto.createCipheriv('aes-128-gcm',cek,nonce),ct=Buffer.concat([c.update(Buffer.concat([Buffer.from(JSON.stringify(payload)),Buffer.from([2])])),c.final(),c.getAuthTag()]);
  const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
  const body=Buffer.concat([salt,rs,Buffer.from([as.length]),as,ct]);
  return send(d.endpoint,{method:'POST',headers:{Authorization:'vapid t='+jwt+', k='+real.publicKey,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'86400',Urgency:'normal'},body});
 }
 return Object.freeze({subscribe,unsubscribe,deliver,publicKey:real?real.publicKey:null,ready,settled:()=>Promise.allSettled([...pending]),
  devices:actor=>(devices.get(actor)||[]).length,outbox:()=>box.map(m=>({endpoint:m.endpoint,payload:{...m.payload}}))});
}
// Real push only when BOTH keys are in the environment (Youri sets them on the server; nothing is generated here).
function fromEnv(env=process.env){
 if(!env?.FMZ_VAPID_PUBLIC||!env?.FMZ_VAPID_PRIVATE)return {mode:'mock',vapid:null};
 const subject=String(env.FMZ_VAPID_SUBJECT||env.FMZ_PUBLIC_ORIGIN||'');
 if(!subjectOk(subject))return {mode:'mock',vapid:null};
 return {mode:'real',vapid:{publicKey:String(env.FMZ_VAPID_PUBLIC),privateKey:String(env.FMZ_VAPID_PRIVATE),subject}};
}
module.exports=Object.freeze({create,fromEnv,MAX_DEVICES,DAILY_CAP});
