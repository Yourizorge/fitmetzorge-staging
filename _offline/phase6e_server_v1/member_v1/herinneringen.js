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
  tijd:['Hoe laat?','What time?','Um wie viel Uhr?'],
  afspraak:['Afspraak met Youri','Appointment with Youri','Termin mit Youri'],afspraakSub:['24 uur en 2 uur van tevoren','24 hours and 2 hours before','24 Stunden und 2 Stunden vorher'],
  pushOn:['Je krijgt ze ook als pushbericht op je telefoon.','You also get them as a push message on your phone.','Du bekommst sie auch als Push-Mitteilung aufs Handy.'],
  pushAsk:['Pushberichten op deze telefoon aanzetten','Turn on push messages on this phone','Push-Mitteilungen auf diesem Handy einschalten'],
  inApp:['Je ziet ze in je meldingen in de app.','You see them in your notifications in the app.','Du siehst sie in deinen Mitteilungen in der App.'],
  saved:['Opgeslagen.','Saved.','Gespeichert.'],failed:['Opslaan lukte niet. Probeer het opnieuw.','Saving didn\'t work. Try again.','Speichern hat nicht geklappt. Versuch es noch einmal.'],
  denied:['Je telefoon staat geen meldingen toe. Je ziet ze wel in de app.','Your phone doesn\'t allow notifications. You still see them in the app.','Dein Handy erlaubt keine Mitteilungen. In der App siehst du sie trotzdem.']
 };
 const KINDS=['eten','training','afspraak'];
 // The body the server wants after flipping one switch or picking a time.
 const next=(prefs,change)=>({eten:prefs.eten,training:prefs.training,afspraak:prefs.afspraak,tijd:prefs.tijd,...change});
 const keyBytes=k=>{const s=atob(k.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-k.length%4)%4));return Uint8Array.from(s,ch=>ch.charCodeAt(0));};
 async function pushEnable(c,key){
  const l=c.lang;let p='denied';try{p=await globalThis.Notification.requestPermission();}catch{}
  if(p!=='granted'){c.toast(T.denied[l],true);return false;}
  try{const a=await c.req('achieve_read',{});if(a?.settings&&!a.settings.push)await c.req('achieve_settings',{settings:{...a.settings,push:true}});}catch{}
  try{const reg=await globalThis.navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
   if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(key)});
   const j=sub.toJSON();await c.req('weekupdate_push',{subscription:{endpoint:j.endpoint,keys:{p256dh:j.keys.p256dh,auth:j.keys.auth}}});}catch{}
  return true;
 }
 function card(c){
  const {h}=c,l=c.lang,d=c.d.meldingen;
  if(!d||!d.prefs)return null;
  const m=c.mem('herinneringen');
  const save=async change=>{if(m.busy)return;m.busy=true;const body=next(d.prefs,change);d.prefs=body;c.rerender();
   const r=await c.req('meldingen_set',body).catch(()=>null);m.busy=false;
   if(r?.ok){c.d.meldingen=r;c.toast(T.saved[l]);}else{c.toast(T.failed[l],true);c.load?.(['meldingen']);}
   c.rerender();};
  const row=(k)=>h('div','r',h('span','t',h('b',{id:'hr-'+k},T[k][l]),h('span',null,T[k+'Sub'][l])),
   h('button',{type:'button',class:'toggle',role:'switch','aria-checked':String(d.prefs[k]===true),'aria-labelledby':'hr-'+k,disabled:!!m.busy,on:{click:()=>save({[k]:!d.prefs[k]})}}));
  const canPush=!!d.push?.key&&typeof globalThis.Notification==='function'&&'serviceWorker' in (globalThis.navigator||{});
  return h('section',{class:'kaart herinneringen','aria-labelledby':'hr-titel'},
   h('h2',{id:'hr-titel'},T.title[l]),h('p','label',T.sub[l]),
   h('div','lijst',row('eten'),row('training'),
    d.prefs.training?h('div','r',h('span','t',h('b',{id:'hr-tijd'},T.tijd[l])),
     h('select',{'aria-labelledby':'hr-tijd',disabled:!!m.busy,on:{change:ev=>save({tijd:ev.target.value})}},...(d.times||[]).map(x=>h('option',{value:x,selected:x===d.prefs.tijd},x)))):null,
    row('afspraak')),
   d.push?.on?h('p','label',T.pushOn[l])
    :canPush?h('button',{type:'button',class:'pil',on:{click:async()=>{if(await pushEnable(c,d.push.key)){c.toast(T.pushOn[l]);c.load?.(['meldingen','achieve']);}}}},T.pushAsk[l])
    :h('p','label',T.inApp[l]));
 }
 return Object.freeze({T,KINDS,next,card});
});
