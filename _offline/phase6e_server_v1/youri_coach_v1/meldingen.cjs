'use strict';
// Herinneringen (wens-meldingen, approved by Youri 2026-12-22). Fixed texts in Youri's voice, no AI, no guilt.
//  (a) eten:     around 19:30, for a member who logs food but has nothing for today yet;
//  (b) training: on the morning of a planned training day (schema days), at the member's own time (default 08:30);
//  (c) afspraak: a PT appointment, 24 hours and 2 hours before (coach_v1 agenda).
// Rules: the member switches each kind on/off (Meldingen; member doc op melding_prefs), never between 21:30 and 08:00,
// at most 1 a day for eten/training together; an appointment reminder is a service message outside that cap.
// Delivered in the bell (achieve_v1: category 'herinnering', appointments 'afspraak') and, when the member has push on
// (the same opt-in as the weekupdate), as a push with only {lang,topic}. Without VAPID keys (online now) the push hook
// is in mock mode: nothing leaves the server and the reminder is only in the app. What was sent: op melding_sent.
const S=require('../member_v1/store.cjs'),D=require('./duwtjes.cjs'),G=require('../coach_v1/agenda.cjs');
const OPS=Object.freeze(['meldingen_read','meldingen_set']);
const LANGS=['nl','en','de'],HOUR=3600000,QUIET_FROM='21:30',QUIET_TO='08:00',EAT_AT='19:30',TRAIN_WINDOW_MIN=180;
const DEFAULTS=Object.freeze({eten:true,training:true,afspraak:true,tijd:'08:30'});
// Times the member can pick for the training-day reminder (morning, after the quiet hours).
const TIMES=Object.freeze(['08:00','08:30','09:00','09:30','10:00','10:30','11:00','11:30','12:00']);
const T={
 eten:{title:['Nog niets gegeten gelogd vandaag','No food logged yet today','Heute noch nichts gegessen eingetragen'],
  body:['Geen stress, het hoeft niet perfect. Zet even neer wat je vandaag hebt gegeten, dan klopt je overzicht weer.',
   'No stress, it doesn\'t have to be perfect. Just note what you ate today, so your overview is right again.',
   'Kein Stress, es muss nicht perfekt sein. Trag kurz ein, was du heute gegessen hast, dann stimmt dein Überblick wieder.']},
 training:{title:['Vandaag is je trainingsdag','Today is your training day','Heute ist dein Trainingstag'],
  body:['Je training staat klaar. Lukt het vandaag niet helemaal? Een korte versie telt ook.',
   'Your workout is ready. Can\'t do it all today? A short version counts too.',
   'Dein Training ist bereit. Klappt es heute nicht ganz? Eine kurze Version zählt auch.']},
 afspraak:{title:['Herinnering: {type} met Youri','Reminder: {type} with Youri','Erinnerung: {type} mit Youri'],
  body:['{when} om {time}{loc}. Tot dan!','{when} at {time}{loc}. See you then!','{when} um {time}{loc}. Bis dann!']},
 today:['Vandaag','Today','Heute'],tomorrow:['Morgen','Tomorrow','Morgen']
};
const li=l=>Math.max(0,LANGS.indexOf(l));
const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function ams(ms){const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));return {day:`${p.year}-${p.month}-${p.day}`,hhmm:`${p.hour}:${p.minute}`};}
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const WEEK=['mon','tue','wed','thu','fri','sat','sun'],weekday=d=>WEEK[(new Date(d+'T00:00:00Z').getUTCDay()+6)%7];
const plusMin=(hhmm,n)=>{const m=Math.min(1439,Number(hhmm.slice(0,2))*60+Number(hhmm.slice(3))+n);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const quiet=hhmm=>hhmm>=QUIET_FROM||hhmm<QUIET_TO;
const prefsOf=doc=>{const p=doc?.meldingen?.prefs;return p&&typeof p==='object'?{...DEFAULTS,...p}:{...DEFAULTS};};
const sentList=doc=>Array.isArray(doc?.meldingen?.sent)?doc.meldingen.sent:[];
const trained=e=>!!e&&((e.done||[]).length>0||Object.keys(e.sets||{}).length>0);
const ate=e=>!!e&&(Object.values(e.meals||{}).some(m=>m?.state==='eaten')||(e.extra||[]).length>0);

// Pure: the one eten/training reminder for this member now, or null.
function daily(doc,now,prefs=prefsOf(doc)){
 const {day,hhmm}=ams(now);
 if(quiet(hhmm))return null;
 if(sentList(doc).some(x=>x.kind!=='afspraak'&&ams(x.at).day===day))return null; // max 1 a day
 // Loose training days (Youri 2026-12-30): no planned day, so no "today is your training day".
 if(prefs.training&&!(doc?.losseDagen===true&&doc.plans?.training)&&D.trainingDays(doc).includes(weekday(day))&&!trained(doc.log?.[day])){
  const from=prefs.tijd>QUIET_TO?prefs.tijd:QUIET_TO;
  if(hhmm>=from&&hhmm<plusMin(from,TRAIN_WINDOW_MIN))return {kind:'training',key:'training-'+day};
 }
 if(prefs.eten&&hhmm>=EAT_AT&&!ate(doc.log?.[day])){
  let logs=false;for(let i=1;i<=14&&!logs;i++)logs=ate(doc.log?.[addDays(day,-i)]);
  if(logs)return {kind:'eten',key:'eten-'+day};
 }
 return null;
}
// Pure: which appointment reminder is due now ('24' or '2'), or null. Not when the appointment was made inside that
// window (the "Nieuwe afspraak" notice was the reminder then), not for cancelled or past appointments.
function afspraakDue(a,now){
 if(!a||a.status!=='planned'||!G.validDate(a.date)||!G.validTime(a.time))return null;
 const start=G.startMs(a.date,a.time),made=Number.isFinite(a.created_at)?a.created_at:0;
 for(const [k,from,to] of [['24',start-24*HOUR,start-2*HOUR],['2',start-2*HOUR,start]])
  if(now>=from&&now<to)return made<from?k:null;
 return null;
}
function afspraakText(a,lang,now){
 const i=li(lang),today=ams(now).day;
 const when=a.date===today?T.today[i]:a.date===addDays(today,1)?T.tomorrow[i]:
  new Intl.DateTimeFormat(['nl-NL','en-GB','de-DE'][i],{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(a.date+'T12:00:00Z'));
 const v={type:a.type,when,time:a.time,loc:a.location?' · '+a.location:''};
 return {title:fill(T.afspraak.title[i],v).slice(0,120),body:fill(T.afspraak.body[i],v).slice(0,400)};
}

function create({store,notice=async()=>null,push=null,pushOn=async()=>false,appointments=async()=>[],langFor=()=>'nl',ownerActor=null,now=()=>Date.now()}){
 const lang=a=>{const l=langFor(a);return LANGS.includes(l)?l:'nl';};
 async function write(actor,build){
  for(let i=0;;i++){const d=await store.load(actor),muts=build(d);if(!muts.length)return false;
   try{await store.apply(actor,d.revision,muts);return true;}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}
 }
 // Bell (unless bell:false) + push (only with the member's push opt-in); then remembered, also when the bell was full.
 async function send(actor,{kind,key,title,body,category,bell=true}){
  if(bell)await notice(actor,{key,title,body,category}).catch(()=>null);
  let pushed=false;
  if(push&&await pushOn(actor).catch(()=>false))try{pushed=push.deliver(actor,{lang:lang(actor),topic:kind})?.ok===true;}catch{}
  await write(actor,d=>sentList(d).some(x=>x.key===key)?[]:[{op:'melding_sent',kind,key,at:now()}]);
  return {kind,key,pushed};
 }
 async function tick(){
  const t=now(),out=[];
  if(quiet(ams(t).hhmm))return out;
  // (c) appointments from today up to 2 days ahead (the 24-hour reminder looks one day ahead)
  let rows=[];try{rows=await appointments(ams(t).day,addDays(ams(t).day,2));}catch{rows=[];}
  for(const a of rows){
   try{
    if(!S.KEY.test(String(a?.member))||a.member===ownerActor)continue;
    const k=afspraakDue(a,t);if(!k)continue;
    const key=`afspraak-${k}-${a.id}-${a.date}-${a.time}`,d=await store.load(a.member);
    if(!prefsOf(d).afspraak||sentList(d).some(x=>x.key===key))continue;
    // The appointment's own reminder (1 day / 1 hour, set by Youri) is already in the bell: then only the push.
    const bell=!(k==='24'&&a.reminder===1440||k==='2'&&a.reminder===60);
    out.push({actor:a.member,...await send(a.member,{kind:'afspraak',key,category:'afspraak',bell,...afspraakText(a,lang(a.member),t)})});
   }catch{}
  }
  // (a) eten and (b) training
  for(const {key:actor,doc} of await store.list()){
   try{
    if(!S.KEY.test(String(actor))||actor===ownerActor)continue;
    const c=daily(doc,t);if(!c)continue;
    const i=li(lang(actor));
    out.push({actor,...await send(actor,{kind:c.kind,key:c.key,category:'herinnering',title:T[c.kind].title[i],body:T[c.kind].body[i]})});
   }catch{}
  }
  return out;
 }
 async function read(actor){
  const d=await store.load(actor);
  return {ok:true,prefs:prefsOf(d),times:TIMES,quiet:{from:QUIET_FROM,to:QUIET_TO},
   push:{on:await pushOn(actor).catch(()=>false)===true&&(push?.devices?.(actor)||0)>0,devices:push?.devices?.(actor)||0,key:push?.publicKey||null}}; // R6: 'aan' only with a stored device
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  if(!OPS.includes(op)||!S.KEY.test(String(actor)))return refused('request_invalid');
  try{
   if(op==='meldingen_read'){if(!exact(input,[]))return refused('request_invalid');return await read(actor);}
   const prefs={eten:input.eten,training:input.training,afspraak:input.afspraak,tijd:input.tijd};
   if(!exact(input,['eten','training','afspraak','tijd'])||!TIMES.includes(input.tijd))return refused('request_invalid');
   try{S.check({op:'melding_prefs',prefs});}catch{return refused('request_invalid');}
   await write(actor,()=>[{op:'melding_prefs',prefs}]);
   return await read(actor);
  }catch(e){return refused(e.message==='store_conflict'?'store_conflict':'store_unavailable');}
 }
 return Object.freeze({OPS,handle,tick,read});
}
module.exports=Object.freeze({create,daily,afspraakDue,afspraakText,prefsOf,DEFAULTS,TIMES,OPS,T,QUIET_FROM,QUIET_TO});
