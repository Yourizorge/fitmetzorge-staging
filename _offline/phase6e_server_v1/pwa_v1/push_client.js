'use strict';
// R6 push (2026-12-23): turning push on in the browser, one way for the members (Herinneringen, weekupdate) and the
// owner (Meldingen). Before this, online nothing registered a service worker (offline_shell.js only does that on
// 127.0.0.1), so serviceWorker.ready never resolved, the subscription never reached the server and the errors were
// swallowed: "aan" on screen, nothing on the phone.
// - check(win): why push cannot work here (iPhone in a Safari tab, old iOS, no support, blocked) or null.
// - enable({win,key,save}): asks permission FIRST and synchronously inside the tap (iOS refuses a later ask), registers
//   /offline_sw.js on scope '/' when there is no worker, subscribes with userVisibleOnly (iOS shows every push), replaces a
//   subscription made for another server key, and is {ok:true} only after save() (the server) said ok.
// - sync({win,key,save}): on app start, re-send an existing subscription; never asks and never registers.
// - iPhone app from the App Store / TestFlight (2026-12-26): no Web Push there, but the Capacitor plugin PushNotifications.
//   check/enable/sync work the same; the device is {endpoint:'apns:<Apple token>',keys:{p256dh:'',auth:''}} (pwa_v1/apns.cjs).
//   appSub(win): undefined outside that app, null when push is off on this phone, else {endpoint,unsubscribe()}.
//   listen(win): a tap on a notification opens only our own two screens.
// - errorText(code,lang) / testText(result,lang): the NL/EN/DE texts (lang = 0 nl, 1 en, 2 de).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZPushClient=api;})(globalThis,()=>{
 const SW_URL='/offline_sw.js',SCOPE='/';
 const E={
  ios_home:['Op een iPhone werken pushberichten alleen vanuit de app op je beginscherm. Open deze pagina in Safari, tik op Deel (het vierkantje met de pijl) → Zet op beginscherm, open Fit Met Zorge daarna vanaf het icoon en zet het hier aan.',
   'On an iPhone, push messages only work from the app on your home screen. Open this page in Safari, tap Share (the square with the arrow) → Add to Home Screen, then open Fit Met Zorge from the icon and turn it on here.',
   'Auf dem iPhone funktionieren Push-Mitteilungen nur aus der App auf deinem Home-Bildschirm. Öffne diese Seite in Safari, tippe auf Teilen (das Quadrat mit dem Pfeil) → Zum Home-Bildschirm, öffne Fit Met Zorge danach über das Symbol und schalte es hier ein.'],
  ios_old:['Je iPhone heeft iOS 16.4 of nieuwer nodig voor pushberichten. Werk hem bij via Instellingen → Algemeen → Software-update.',
   'Your iPhone needs iOS 16.4 or newer for push messages. Update it in Settings → General → Software Update.',
   'Dein iPhone braucht iOS 16.4 oder neuer für Push-Mitteilungen. Aktualisiere es unter Einstellungen → Allgemein → Softwareupdate.'],
  unsupported:['Deze browser ondersteunt geen pushberichten. Probeer Chrome, Edge, Firefox of Safari (iPhone: vanaf het beginscherm).',
   'This browser does not support push messages. Try Chrome, Edge, Firefox or Safari (iPhone: from the home screen).',
   'Dieser Browser unterstützt keine Push-Mitteilungen. Versuch Chrome, Edge, Firefox oder Safari (iPhone: vom Home-Bildschirm).'],
  denied:['Meldingen voor deze app staan uit. Zet ze aan in de instellingen van je telefoon (iPhone: Instellingen → Meldingen → Fit Met Zorge) en probeer het opnieuw.',
   'Notifications for this app are off. Turn them on in your phone\'s settings (iPhone: Settings → Notifications → Fit Met Zorge) and try again.',
   'Mitteilungen für diese App sind aus. Schalte sie in den Einstellungen deines Handys ein (iPhone: Einstellungen → Mitteilungen → Fit Met Zorge) und versuch es noch einmal.'],
  no_key:['Pushberichten zijn nog niet ingesteld op de server. Je ziet je meldingen wel in de app.',
   'Push messages are not set up on the server yet. You still see your notifications in the app.',
   'Push-Mitteilungen sind auf dem Server noch nicht eingerichtet. In der App siehst du deine Mitteilungen trotzdem.'],
  sw:['De app kon de meldingenhulp op je telefoon niet starten. Sluit de app helemaal af, open hem opnieuw en probeer het nog eens.',
   'The app could not start the notification helper on your phone. Close the app completely, open it again and try once more.',
   'Die App konnte den Mitteilungs-Helfer auf deinem Handy nicht starten. Schließ die App ganz, öffne sie neu und versuch es noch einmal.'],
  subscribe:['Je telefoon gaf geen pushadres. Controleer je internet, sluit de app af en probeer het opnieuw.',
   'Your phone did not give a push address. Check your internet, close the app and try again.',
   'Dein Handy hat keine Push-Adresse geliefert. Prüf dein Internet, schließ die App und versuch es noch einmal.'],
  server:['Opslaan op de server lukte niet, dus pushberichten staan nog uit. Probeer het opnieuw.',
   'Saving on the server did not work, so push messages are still off. Try again.',
   'Speichern auf dem Server hat nicht geklappt, Push-Mitteilungen sind also noch aus. Versuch es noch einmal.'],
  too_many_devices:['Je hebt al 5 apparaten met pushberichten. Log eerst uit op een apparaat dat je niet meer gebruikt.',
   'You already have 5 devices with push messages. First sign out on a device you no longer use.',
   'Du hast schon 5 Geräte mit Push-Mitteilungen. Melde dich zuerst auf einem Gerät ab, das du nicht mehr nutzt.'],
  test_limit:['Je hebt vandaag al 5 testmeldingen gestuurd. Morgen kan het weer.',
   'You already sent 5 test notifications today. You can again tomorrow.',
   'Du hast heute schon 5 Testmitteilungen geschickt. Morgen geht es wieder.'],
  no_device:['Er staat nog geen apparaat aangemeld voor pushberichten. Zet ze eerst aan op deze telefoon.',
   'No device is signed up for push messages yet. First turn them on on this phone.',
   'Noch kein Gerät ist für Push-Mitteilungen angemeldet. Schalte sie zuerst auf diesem Handy ein.'],
  // R11 security: the server only accepts the push services of the big browsers.
  endpoint:['Deze browser gebruikt een pushdienst die de app niet kent. Probeer Chrome, Edge, Firefox of Safari (iPhone: vanaf het beginscherm).',
   'This browser uses a push service the app does not know. Try Chrome, Edge, Firefox or Safari (iPhone: from the home screen).',
   'Dieser Browser nutzt einen Push-Dienst, den die App nicht kennt. Versuch Chrome, Edge, Firefox oder Safari (iPhone: vom Home-Bildschirm).']};
 E.app_old=['Pushberichten werken vanaf de nieuwste versie van de app. Werk Fit Met Zorge bij en probeer het opnieuw.',
  'Push messages work from the newest version of the app. Update Fit Met Zorge and try again.',
  'Push-Mitteilungen funktionieren ab der neuesten Version der App. Aktualisiere Fit Met Zorge und versuch es noch einmal.'];
 E.provider_not_configured=E.no_key;E.push_unavailable=E.no_key;
 const STATUS={0:['pushdienst niet bereikbaar','push service not reachable','Push-Dienst nicht erreichbar'],
  400:['ongeldig verzoek','invalid request','ungültige Anfrage'],
  403:['sleutel klopt niet','key does not match','Schlüssel passt nicht'],
  410:['abonnement verlopen, opgeruimd: zet push opnieuw aan','subscription expired, removed: turn push on again','Abo abgelaufen, entfernt: Push neu einschalten'],
  413:['bericht te groot','message too large','Nachricht zu groß'],
  429:['te veel berichten, probeer het later','too many messages, try later','zu viele Nachrichten, versuch es später'],
  500:['storing bij de pushdienst','push service outage','Störung beim Push-Dienst'],
  1:['onbekende fout','unknown error','unbekannter Fehler']};
 const statusWord=(s,l)=>(STATUS[s===401?403:s===404?410:s>=500&&s<600?500:s]||STATUS[1])[l];
 const W={sent:['Testmelding verstuurd naar','Test notification sent to','Testmitteilung geschickt an'],
  dev:[['apparaat','apparaten'],['device','devices'],['Gerät','Geräte']],ok:['gelukt','worked','geklappt'],
  bad:['Niet gelukt','Failed','Nicht geklappt'],
  look:['Zie je niets? Kijk of meldingen aan staan in de instellingen van je telefoon en of Niet storen uit staat.',
   'Nothing showing? Check that notifications are on in your phone\'s settings and that Do Not Disturb is off.',
   'Nichts zu sehen? Prüf, ob Mitteilungen in den Einstellungen deines Handys an sind und Nicht stören aus ist.'],
  button:['Stuur testmelding','Send test notification','Testmitteilung senden'],
  sending:['Testmelding wordt verstuurd…','Sending test notification…','Testmitteilung wird geschickt…']};
 const li=l=>[0,1,2].includes(l)?l:0;
 const errorText=(code,l)=>(E[code]||E.server)[li(l)];
 // failed: a list with statuses (owner) or only a number (member, R11 security).
 const failCount=r=>Array.isArray(r?.failed)?r.failed.length:Number(r?.failed)||0;
 const testOk=r=>!!r?.ok&&r.devices>0&&failCount(r)===0;
 function testText(r,l){
  l=li(l);const n=r.devices,f=r.failed||[],k=failCount(r);
  let s=W.sent[l]+' '+n+' '+W.dev[l][n===1?0:1]+': '+r.delivered+' '+W.ok[l]+'.';
  if(Array.isArray(f)&&f.length)s+=' '+W.bad[l]+': '+f.map(x=>x.status+' ('+statusWord(x.status,l)+')').join(', ')+'.';
  else if(k)s+=' '+W.bad[l]+': '+k+' '+W.dev[l][k===1?0:1]+'.';
  else s+=' '+W.look[l];
  return s;
 }
 const isIos=nav=>/iPhone|iPad|iPod/.test(String(nav.userAgent||''))||(/Macintosh/.test(String(nav.userAgent||''))&&nav.maxTouchPoints>1);
 function standalone(win){try{return win.navigator.standalone===true||!!win.matchMedia?.('(display-mode: standalone)').matches;}catch{return false;}}
 // iPhone app: undefined = not that app, null = an app version without the push plugin.
 function plugin(win){try{const C=win?.Capacitor;if(!C?.isNativePlatform?.()||C.getPlatform?.()!=='ios')return undefined;return C.Plugins?.PushNotifications||null;}catch{return undefined;}}
 const APP_KEY='fmz-push-app',ROUTES=['#lid/meldingen','#eigenaar/instellingen'];
 const remember=(win,v)=>{try{if(v)win.localStorage.setItem(APP_KEY,v);else win.localStorage.removeItem(APP_KEY);}catch{}};
 function appSub(win){
  const PN=plugin(win);if(PN===undefined)return undefined;
  let endpoint=null;try{endpoint=win.localStorage.getItem(APP_KEY);}catch{}
  return PN&&endpoint?{endpoint,unsubscribe:async()=>{remember(win,null);try{await within(win,PN.unregister(),3000);}catch{}return true;}}:null;
 }
 // Apple's token for this phone, as a device for the server.
 async function appDevice(win,PN,ms){
  const subs=[];
  try{const token=await within(win,new Promise((ok,no)=>{
    subs.push(PN.addListener('registration',t=>ok(t?.value)),PN.addListener('registrationError',()=>no(Error('apns'))));
    PN.register().catch(no);}),ms);
   if(!/^[0-9a-f]{64,200}$/i.test(String(token)))throw Error('token');
   return {endpoint:'apns:'+token.toLowerCase(),keys:{p256dh:'',auth:''}};
  }finally{for(const s of subs)Promise.resolve(s).then(x=>x?.remove?.()).catch(()=>{});}
 }
 async function appStore(win,PN,save,ms){
  let d;try{d=await appDevice(win,PN,ms);}catch{return {ok:false,code:'subscribe'};}
  const code=await answer(save,d);if(code)return {ok:false,code};
  remember(win,d.endpoint);return {ok:true};
 }
 function listen(win){
  try{plugin(win)?.addListener('pushNotificationActionPerformed',e=>{const r=e?.notification?.data?.route;if(ROUTES.includes(r))win.location.hash=r;});}catch{}
 }
 function check(win){
  const PN=plugin(win);if(PN!==undefined)return PN?null:'app_old';
  const nav=win?.navigator||{},ios=isIos(nav),home=standalone(win);
  if(ios&&!home)return 'ios_home';
  const can=typeof win?.Notification==='function'&&!!nav.serviceWorker&&typeof win.PushManager==='function';
  if(!can)return ios?'ios_old':'unsupported';
  if(win.Notification.permission==='denied')return 'denied';
  return null;
 }
 const keyBytes=(win,k)=>{const s=(win.atob||globalThis.atob)(k.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-k.length%4)%4));return Uint8Array.from(s,ch=>ch.charCodeAt(0));};
 const sameKey=(buf,bytes)=>{if(!buf)return true;const a=new Uint8Array(buf);return a.length===bytes.length&&a.every((x,i)=>x===bytes[i]);};
 function within(win,p,ms){return new Promise((ok,no)=>{const t=(win.setTimeout||setTimeout)(()=>no(Error('timeout')),ms);p.then(v=>{(win.clearTimeout||clearTimeout)(t);ok(v);},e=>{(win.clearTimeout||clearTimeout)(t);no(e);});});}
 // Permission: the modern promise form and the old Safari callback form.
 function ask(win){try{return new Promise(res=>{const r=win.Notification.requestPermission(res);if(r&&typeof r.then==='function')r.then(res,()=>res('denied'));});}catch{return Promise.resolve('denied');}}
 async function worker(win,ms){
  const sw=win.navigator.serviceWorker;
  let reg=await sw.getRegistration(SCOPE);
  if(!reg)reg=await sw.register(SW_URL,{scope:SCOPE,updateViaCache:'none'});
  return await within(win,sw.ready,ms);
 }
 const toSave=sub=>{const j=sub.toJSON();return {endpoint:j.endpoint,keys:{p256dh:j.keys.p256dh,auth:j.keys.auth}};};
 const SAID=['too_many_devices','provider_not_configured'];
 async function answer(save,device){let r=null;try{r=await save(device);}catch(e){r=e;}return r?.ok?null:(SAID.includes(r?.code)?r.code:'server');}
 const stored=(save,sub)=>answer(save,toSave(sub));
 // Not async on purpose: requestPermission runs inside the tap, before any await.
 function enable({win=globalThis,key,save,timeout=15000}){
  const bad=check(win);if(bad)return Promise.resolve({ok:false,code:bad});
  const PN=plugin(win);
  if(PN)return Promise.resolve(PN.requestPermissions()).then(p=>p?.receive==='granted'?appStore(win,PN,save,timeout):{ok:false,code:'denied'},()=>({ok:false,code:'denied'}));
  if(!key)return Promise.resolve({ok:false,code:'no_key'});
  const asked=ask(win);
  return (async()=>{
   if(await asked!=='granted')return {ok:false,code:'denied'};
   let reg;try{reg=await worker(win,timeout);}catch{return {ok:false,code:'sw'};}
   let sub;
   try{const want=keyBytes(win,key);sub=await reg.pushManager.getSubscription();
    if(sub&&!sameKey(sub.options?.applicationServerKey,want)){await sub.unsubscribe();sub=null;}
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});}
   catch{return {ok:false,code:'subscribe'};}
   const code=await stored(save,sub);
   return code?{ok:false,code}:{ok:true};
  })();
 }
 async function sync({win=globalThis,key,save}){
  const PN=plugin(win);
  if(PN)try{
   if(!appSub(win))return false;
   if((await PN.checkPermissions())?.receive!=='granted'){remember(win,null);return false;} // turned off in iOS Settings
   const r=await appStore(win,PN,save,15000);if(SAID.includes(r.code))remember(win,null); // the server refused: not on
   return r.ok;}catch{return false;}
  try{if(!key||check(win)||win.Notification.permission!=='granted')return false;
   const reg=await win.navigator.serviceWorker.getRegistration(SCOPE);if(!reg?.pushManager)return false;
   const sub=await reg.pushManager.getSubscription();if(!sub||!sameKey(sub.options?.applicationServerKey,keyBytes(win,key)))return false;
   return !(await stored(save,sub));}catch{return false;}
 }
 listen(globalThis);
 return Object.freeze({appSub,listen,check,enable,sync,errorText,testText,testOk,statusWord,W,E,SW_URL,SCOPE});
});
