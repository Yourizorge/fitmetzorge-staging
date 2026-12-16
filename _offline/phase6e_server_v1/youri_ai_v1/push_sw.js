'use strict';
// Youri AI web-push service worker, served at /youri-push/sw.js with its own scope
// /youri-push/ so it never replaces the existing offline shell worker on '/'.
// It only DISPLAYS notifications: no fetch handler, no caching, no network calls.
// - 'push':    a real Web Push message (later, from a server-side sender).
// - 'message': a LOCAL simulated delivery posted by this app's own page.
// Payload: {title, body, tag:'youri-...', url:'/...', lang}. Never medical or chat content.
const LIMITS={title:60,body:240};
const FALLBACK={title:'Youri AI',body:'Open de app voor je bericht.',tag:'youri-message',url:'/',lang:'nl'};
function safeUrl(x){return typeof x==='string'&&x.startsWith('/')&&!x.startsWith('//')&&x.length<=200&&!/[\\\s]/.test(x)?x:'/';}
function payloadOf(data){
 if(!data||typeof data!=='object'||Array.isArray(data))return null;
 const {title,body,tag,url,lang}=data;
 if(typeof title!=='string'||!title.trim()||title.length>LIMITS.title)return null;
 if(typeof body!=='string'||!body.trim()||body.length>LIMITS.body)return null;
 if(typeof tag!=='string'||!/^youri-[a-z_-]{1,40}$/.test(tag))return null;
 return {title,body,tag,url:safeUrl(url),lang:['nl','en','de'].includes(lang)?lang:'nl'};
}
function show(registration,p){
 return registration.showNotification(p.title,{body:p.body,tag:p.tag,lang:p.lang,icon:'/youri-ai-avatar.webp',data:{url:p.url}});
}
if(typeof self==='object'&&self&&typeof self.addEventListener==='function'){
 self.addEventListener('install',()=>self.skipWaiting());
 self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
 self.addEventListener('push',event=>{
  let data=null;try{data=event.data?event.data.json():null;}catch{data=null;}
  // userVisibleOnly: a push must always show something; invalid content gets a neutral text.
  event.waitUntil(show(self.registration,payloadOf(data)||FALLBACK));
 });
 self.addEventListener('message',event=>{
  const d=event.data;
  if(!d||d.type!=='fmz_youri_local_push'||event.origin!==self.location.origin)return;
  const p=payloadOf(d.payload);if(p)event.waitUntil(show(self.registration,p));
 });
 self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const url=safeUrl(event.notification.data?.url);
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
   const same=list.find(c=>{try{return new URL(c.url).origin===self.location.origin;}catch{return false;}});
   return same?same.focus():self.clients.openWindow(url);
  }));
 });
}
if(typeof module==='object'&&module.exports)module.exports={payloadOf,safeUrl,FALLBACK,LIMITS};
