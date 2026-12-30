'use strict';
// Herinneringen (wens-meldingen 2026-12-22): the member's own switches on the Meldingen screen.
// Eten (around 19:30), trainingsdag (own time) and PT-afspraak (24 h and 2 h before); quiet 21:30-08:00, max 1 a day.
// The server (youri_coach_v1/meldingen.cjs) decides when; this card only shows and saves the choices. Push uses the
// same opt-in as the weekupdate; without push keys on the server the reminders show in the app only.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberHerinneringen=api;})(globalThis,()=>{
 const T={
  title:['Herinneringen','Reminders','Erinnerungen'],
  sub:['Een seintje als het je helpt. Nooit tussen 21:30 en 8:00, en hooguit één per dag (afspraken tellen niet mee).',
   'A nudge when it helps. Never between 21:30 and 8:00, and at most one a day (appointments don\'t count).',
   'Ein Hinweis, wenn er dir hilft. Nie zwischen 21:30 und 8:00 und höchstens einer pro Tag (Termine zählen nicht).'],
  eten:['Eten bijhouden','Logging food','Essen eintragen'],etenSub:['Rond 19:30 als je vandaag nog niets hebt gelogd','Around 19:30 if you haven\'t logged anything today','Gegen 19:30, wenn du heute noch nichts eingetragen hast'],
  training:['Trainingsdag','Training day','Trainingstag'],trainingSub:['In de ochtend van een geplande trainingsdag','On the morning of a planned training day','Am Morgen eines geplanten Trainingstags'],
  trainingLos:['Alleen als je vaste trainingsdagen aan hebt staan','Only when your fixed training days are on','Nur wenn deine festen Trainingstage an sind'],
  tijd:['Hoe laat?','What time?','Um wie viel Uhr?'],
  afspraak:['Afspraak met Youri','Appointment with Youri','Termin mit Youri'],afspraakSub:['24 uur en 2 uur van tevoren','24 hours and 2 hours before','24 Stunden und 2 Stunden vorher'],
  pushOn:['Je krijgt ze ook als pushbericht op je telefoon.','You also get them as a push message on your phone.','Du bekommst sie auch als Push-Mitteilung aufs Handy.'],
  pushAsk:['Pushberichten op deze telefoon aanzetten','Turn on push messages on this phone','Push-Mitteilungen auf diesem Handy einschalten'],
  push:['Pushberichten','Push messages','Push-Mitteilungen'],pushSub:['Ook als melding op deze telefoon','Also as a notification on this phone','Auch als Mitteilung auf diesem Handy'],
  pushSubOn:['Staan aan op deze telefoon','On for this phone','Auf diesem Handy an'],
  pushOffDone:['Pushberichten staan uit op deze telefoon.','Push messages are off on this phone.','Push-Mitteilungen sind auf diesem Handy aus.'],
  pushElsewhere:['Uit op deze telefoon, aan op een ander apparaat','Off on this phone, on for another device','Auf diesem Handy aus, auf einem anderen Gerät an'],
  pushAllOff:['Uit op al mijn apparaten','Off on all my devices','Auf allen meinen Geräten aus'],
  pushAllOffDone:['Pushberichten staan uit op al je apparaten.','Push messages are off on all your devices.','Push-Mitteilungen sind auf allen deinen Geräten aus.'],
  inApp:['Je ziet ze in je meldingen in de app.','You see them in your notifications in the app.','Du siehst sie in deinen Mitteilungen in der App.'],
  saved:['Opgeslagen.','Saved.','Gespeichert.'],failed:['Opslaan lukte niet. Probeer het opnieuw.','Saving didn\'t work. Try again.','Speichern hat nicht geklappt. Versuch es noch einmal.'],
  denied:['Je telefoon staat geen meldingen toe. Je ziet ze wel in de app.','Your phone doesn\'t allow notifications. You still see them in the app.','Dein Handy erlaubt keine Mitteilungen. In der App siehst du sie trotzdem.']
 };
 const KINDS=['eten','training','afspraak'];
 // The body the server wants after flipping one switch or picking a time.
 const next=(prefs,change)=>({eten:prefs.eten,training:prefs.training,afspraak:prefs.afspraak,tijd:prefs.tijd,...change});
 // R6 push (2026-12-23): turning push on via pwa_v1/push_client.js (worker on scope '/', permission first in the tap, a
 // clear reason when it fails); the member's push setting goes on only AFTER the server stored this phone.
 const pc=c=>c.pushClient||globalThis.FMZPushClient||(typeof require==='function'?require('../pwa_v1/push_client.js'):null);
 const LANG=['nl','en','de'];
 function pushEnable(c,key,m){
  const save=sub=>c.req('weekupdate_push',{subscription:sub});
  const job=pc(c).enable({win:c.win||globalThis,key,save}); // first, inside the tap (iOS)
  m.pushBusy=true;m.pushErr=null;c.rerender();
  return job.then(async r=>{
   if(r.ok){try{const a=await c.req('achieve_read',{});const ok=a?.settings?(a.settings.push?{ok:true}:await c.req('achieve_settings',{settings:{...a.settings,push:true}})):null;
     if(!ok?.ok)r={ok:false,code:'server'};}catch{r={ok:false,code:'server'};}}
   m.pushBusy=false;m.pushErr=r.ok?null:r.code;
   if(r.ok){m.here=true;c.toast(T.pushOn[c.lang]);c.load?.(['meldingen','achieve']);}
   c.rerender();return r.ok;
  });
 }
 async function pushTest(c,m){
  if(m.testBusy)return;m.testBusy=true;m.testMsg=pc(c).W.sending[c.lang];m.testOk=null;c.rerender();
  let r;try{r=await c.req('push_test',{lang:LANG[c.lang]||'nl'});}catch(e){r={ok:false,code:e?.code||'server'};}
  const P=pc(c);m.testBusy=false;
  if(r?.ok){m.testMsg=P.testText(r,c.lang);m.testOk=P.testOk(r);if(r.removed)c.load?.(['meldingen']);}
  else{m.testMsg=P.errorText(r?.code,c.lang);m.testOk=false;if(r?.code==='no_device')c.load?.(['meldingen']);}
  c.rerender();
 }
 // R8 klein (2026-12-23): a member can have push on several phones. The switch is about THIS phone: it is on only when
 // the server has a phone for this member AND this browser has a push subscription (unknown = the server's answer).
 const localSub=async c=>{const app=pc(c)?.appSub?.(c.win||globalThis);if(app!==undefined)return app; // iPhone app
  const nav=(c.win||globalThis).navigator,sw=nav?.serviceWorker;
  if(typeof sw?.getRegistration!=='function')return undefined;
  const reg=await sw.getRegistration('/');if(typeof reg?.pushManager?.getSubscription!=='function')return reg?null:undefined;
  return await reg.pushManager.getSubscription()||null;};
 function checkHere(c,m){
  if(m.here!==undefined||m.hereBusy)return;m.hereBusy=true;
  localSub(c).then(sub=>{m.here=sub===undefined?null:!!sub;},()=>{m.here=null;}).finally(()=>{m.hereBusy=false;if(m.here!==null)c.rerender();});
 }
 // "Uit op al mijn apparaten": every phone of this member on the server, and this browser's subscription.
 async function pushAllOff(c,m){
  if(m.pushBusy)return;m.pushBusy=true;m.pushErr=null;c.rerender();
  let ok=false;
  try{const r=await c.req('weekupdate_push_off_all',{}).catch(()=>null);ok=!!r?.ok;
   if(ok){const sub=await localSub(c).catch(()=>null);if(sub)try{await sub.unsubscribe();}catch{}}}catch{ok=false;}
  m.pushBusy=false;if(ok)m.here=false;
  if(ok){c.toast(T.pushAllOffDone[c.lang]);c.load?.(['meldingen']);}else c.toast(T.failed[c.lang],true);
  c.rerender();
 }
 // 2026-12-23 Youri: push is a switch in the list (like the other reminders) instead of a loose button.
 async function pushDisable(c,m){
  if(m.pushBusy)return;m.pushBusy=true;m.pushErr=null;c.rerender();
  let ok=false;
  try{const sub=await localSub(c);
   if(sub){const r=await c.req('weekupdate_push_off',{endpoint:sub.endpoint}).catch(()=>null);ok=!!r?.ok;try{await sub.unsubscribe();}catch{}}
   else{ok=true;}}catch{ok=false;}
  m.pushBusy=false;if(ok)m.here=false;
  if(ok){c.toast(T.pushOffDone[c.lang]);c.load?.(['meldingen']);}else c.toast(T.failed[c.lang],true);
  c.rerender();
 }
 function pushRow(c,d,m){
  checkHere(c,m);
  const {h}=c,l=c.lang,P=pc(c),any=d.push.on===true,on=any&&m.here!==false,why=on?null:P.check(c.win||globalThis);
  return h('div','r',h('span','t',h('b',{id:'hr-push'},T.push[l]),h('span',null,(on?T.pushSubOn:any?T.pushElsewhere:T.pushSub)[l])),
   h('button',{type:'button',class:'toggle',role:'switch','aria-checked':String(on),'aria-labelledby':'hr-push',disabled:!!(m.pushBusy||why),
    on:{click:()=>on?pushDisable(c,m):pushEnable(c,d.push.key,m)}}));
 }
 function pushPart(c,d,m){
  const {h}=c,l=c.lang,P=pc(c);
  if(!d.push?.key)return h('p','label',T.inApp[l]);
  const allOff=(d.push.devices||0)>0?h('button',{type:'button',class:'pil',disabled:!!m.pushBusy,on:{click:()=>pushAllOff(c,m)}},T.pushAllOff[l]):null;
  if(d.push.on)return h('div','push-aan',
   h('button',{type:'button',class:'pil',disabled:!!m.testBusy,'aria-describedby':'hr-test',on:{click:()=>pushTest(c,m)}},P.W.button[l]),allOff,
   h('p',{id:'hr-test',class:'label'+(m.testOk===false?' fout':''),role:'status','aria-live':'polite'},m.testMsg||null));
  const why=P.check(c.win||globalThis);
  if(why)return h('div','push-uit',h('p','label',T.inApp[l]),h('p',{class:'label uitleg',role:'note'},P.errorText(why,l)),allOff);
  return m.pushErr||allOff?h('div','push-uit',m.pushErr?h('p',{class:'label fout',role:'alert'},P.errorText(m.pushErr,l)):null,allOff):null;
 }
 function card(c){
  const {h}=c,l=c.lang,d=c.d.meldingen;
  if(!d||!d.prefs)return null;
  const m=c.mem('herinneringen');
  const save=async change=>{if(m.busy)return;m.busy=true;const body=next(d.prefs,change);d.prefs=body;c.rerender();
   const r=await c.req('meldingen_set',body).catch(()=>null);m.busy=false;
   if(r?.ok){c.d.meldingen=r;c.toast(T.saved[l]);}else{c.toast(T.failed[l],true);c.load?.(['meldingen']);}
   c.rerender();};
  const row=(k)=>h('div','r',h('span','t',h('b',{id:'hr-'+k},T[k][l]),h('span',null,(k==='training'&&c.d.member?.losseDagen&&c.d.member.plans?.training?T.trainingLos:T[k+'Sub'])[l])),
   h('button',{type:'button',class:'toggle',role:'switch','aria-checked':String(d.prefs[k]===true),'aria-labelledby':'hr-'+k,disabled:!!m.busy,on:{click:()=>save({[k]:!d.prefs[k]})}}));
  return h('section',{class:'kaart herinneringen','aria-labelledby':'hr-titel'},
   h('h2',{id:'hr-titel'},T.title[l]),h('p','label',T.sub[l]),
   h('div','lijst',row('eten'),row('training'),
    d.prefs.training?h('div','r',h('span','t',h('b',{id:'hr-tijd'},T.tijd[l])),
     h('select',{'aria-labelledby':'hr-tijd',disabled:!!m.busy,on:{change:ev=>save({tijd:ev.target.value})}},...(d.times||[]).map(x=>h('option',{value:x,selected:x===d.prefs.tijd},x)))):null,
    row('afspraak'),
    d.push?.key?pushRow(c,d,m):null),
   pushPart(c,d,m));
 }
 return Object.freeze({T,KINDS,next,card});
});
