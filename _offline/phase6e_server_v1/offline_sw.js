'use strict';
// Cache only this generic, account-free document and its two dependencies.
const CACHE='fmz-local-offline-shell-v1';
const ASSETS=new Map([['/offline_shell.html','text/html'],['/offline_shell.css','text/css'],['/offline_shell.js','javascript']]);
const allowed=url=>url.origin===self.location.origin&&!url.search&&ASSETS.has(url.pathname);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const entries=await Promise.all([...ASSETS].map(async([path,mime])=>{
  const response=await fetch(path,{credentials:'omit',cache:'no-store',redirect:'error'});
  if(!response.ok||!response.headers.get('Content-Type')?.includes(mime))throw Error('shell_asset');
  return [path,response];
 }));
 const cache=await caches.open(CACHE);
 for(const [path,response] of entries)await cache.put(path,response);
 // Existing open documents keep their worker until their next navigation.
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('fmz-local-offline-shell-')&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 // Fase 12: the installed app starts at /?bron=beginscherm (manifest start_url): same root.
 if(request.mode==='navigate'&&url.pathname==='/'&&(!url.search||url.search==='?bron=beginscherm')){
  event.respondWith((async()=>{
   // Offline is a blocking signal, never permission to recover account HTML.
   if(self.navigator.onLine!==false){
    try{const response=await fetch(request,{cache:'no-store'});if(response.ok)return response;}catch(_){}
   }
   return (await caches.open(CACHE)).match('/offline_shell.html').then(r=>r||Response.error());
  })());
 }else if(allowed(url)){
  event.respondWith((async()=> (await (await caches.open(CACHE)).match(url.pathname))||fetch(request,{cache:'no-store'}))());
 }
 // API, login, authenticated HTML, app scripts and all other URLs are never cached.
});
// Fase 12 push hook (mock only, see pwa_v1/push_hook.cjs): whatever arrives, show only a
// generic notice. Details stay in the app behind sign-in; the payload text is never shown.
const PUSH_BODY={nl:'Je hebt een nieuwe melding.',en:'You have a new notification.',de:'Du hast eine neue Mitteilung.'};
const INBOX='/#lid/meldingen';
self.addEventListener('push',event=>{
 let lang='nl';try{const l=event.data&&event.data.json().lang;if(Object.hasOwn(PUSH_BODY,l))lang=l;}catch(_){}
 event.waitUntil(self.registration.showNotification('Fit Met Zorge',{body:PUSH_BODY[lang],icon:'/pwa/icons/icon-192.png',badge:'/pwa/icons/icon-192.png',tag:'fmz-melding',data:{url:INBOX}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  // Only ever our own inbox route, whatever the notice data says.
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   if(new URL(client.url).origin===self.location.origin){await client.focus();if(client.navigate)await client.navigate(INBOX);return;}
  }
  await self.clients.openWindow(INBOX);
 })());
});
