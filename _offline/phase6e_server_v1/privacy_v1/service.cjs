'use strict';
// privacy_v1 (R7 wissen, 2026-12-23): AVG art. 15/17/20 for the member app.
// - privacy_export: one JSON file with all of the member's OWN data (never other people's data, never keys, tokens,
//   Stripe numbers or push addresses).
// - privacy_delete: the member deletes the account (typed confirmation word). A running subscription is cancelled
//   first through billing_v1's own routes (withdrawal refund only while the withdrawal period still runs), then every
//   app store is emptied, the classic-app workspace and the login are removed (privacy pipe, privacy_store.py) and the
//   sessions end. Payments, subscriptions and consent proof stay in billing_v1 for the 7-year administration, linked
//   only to the anonymous account number.
// - owner_privacy_*: Youri handles an e-mailed request with the same logic (extra confirmation).
// - R11 security (2026-12-24, scan F2+F3): the owner's export never holds fotocheck photos (promised to the member:
//   "Alleen jij ziet ze. Youri en andere mensen niet"): only counts and dates, no photo is read or decrypted on that path.
//   The photos are only in the member's own export (actor from the session). Like delete, the owner export needs
//   request:true (the tick "Dit lid heeft hier zelf om gevraagd"), and at most 10 an hour.
// - tick(): daily clean-up of accounts without access and without an app day for INACTIVE_DAYS (privacy statement
//   h. 13: "binnen drie maanden"), with an in-app notice WARN_DAYS before. The owner account is never touched.
// - R8 klein (2026-12-23): the same warning also by e-mail: a member mail in the billing_v1 outbox (fixed id per cycle,
//   'm-privacy-<last app day>', so never twice), sent by billing_v1/mailer.cjs only when that mailer is on (key, sender
//   and company details). In the member's language (langFor, or the one saved on the last app day). Never for an
//   account that was already wiped (it is in the owner's privacy log).
const DAY=86400000,INACTIVE_DAYS=90,WARN_DAYS=14,HOUR=3600000,LANGS=['nl','en','de'];
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MEMBER_OPS=Object.freeze(['privacy_export','privacy_delete']);
const OWNER_OPS=Object.freeze(['owner_privacy_export','owner_privacy_delete','owner_privacy_log']);
const OPS=Object.freeze([...MEMBER_OPS,...OWNER_OPS]);
// The confirmation word, per app language; any of the three is accepted (a member may switch language halfway).
const WORDS=Object.freeze(['VERWIJDER','DELETE','LÖSCHEN']);
const LIMITS=Object.freeze({export:3,delete:5,owner:30,owner_export:10}); // per actor per hour
const STEPS=Object.freeze(['stripe','database','login','fotos','app','meldingen']);
// Keys that never leave in an export, wherever they sit: secrets, Stripe numbers, push addresses, session links.
const SECRET=new Set(['endpoint','keys','p256dh','auth','csrf','token','access_token','refresh_token','secret','stripe_id','customer','session','url','hash','blob']);
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
const fail=code=>{throw Error(code);};
function scrub(x){
 if(Array.isArray(x))return x.map(scrub);
 if(!x||typeof x!=='object')return x;
 const out={};for(const [k,v] of Object.entries(x))if(!SECRET.has(k))out[k]=scrub(v);return out;
}
const confirmed=w=>typeof w==='string'&&WORDS.includes(w.trim().toLocaleUpperCase('nl'));

function create({ownerActor,now=()=>Date.now(),stores,billing,fotocheck=null,sql=null,push=null,unseal=null,profile=async()=>({}),
 notice=async()=>{},knownActors=()=>[],activeFor=async()=>true,afterWipe=async()=>{},log=()=>{},langFor=async()=>null,mailer=null}){
 if(typeof ownerActor!=='string'||!stores?.member||!billing)fail('privacy_config');
 const hits=new Map();
 function allow(kind,actor){
  const t=now(),k=kind+'|'+actor,list=(hits.get(k)||[]).filter(x=>t-x<HOUR);
  if(list.length>=LIMITS[kind]){hits.set(k,list);return false;}
  list.push(t);hits.set(k,list);if(hits.size>5000)hits.delete(hits.keys().next().value);return true;
 }
 // load -> mutations -> apply, retried on a revision race (same pattern as every store user).
 async function change(store,key,mutations){
  for(let i=0;i<4;i++){const d=await store.load(key),list=typeof mutations==='function'?mutations(d):mutations;if(!list)return;
   try{await store.apply(key,d.revision,list);return;}catch(e){if(e?.message!=='store_conflict')throw e;}}
  fail('store_conflict');
 }
 const sqlCall=async r=>{if(!sql)return null;const x=await sql(r);if(!x||x.ok!==true)fail(x?.code||'store_unavailable');return x;};

 // ---------- export (AVG art. 15 + 20) ----------
 // photos: true only for the member's own export; the owner's export gets counts and dates (photoSummary).
 async function exportFor(actor,{photos=false}={}){
  const safe=async f=>{try{return await f();}catch{return null;}};
  const [m,a,g,b,acct,db,coachDoc,fc]=await Promise.all([
   stores.member.load(actor),safe(()=>stores.achieve?.load(actor)),safe(()=>stores.growth?.load(actor)),safe(()=>stores.billing?.load(actor)),
   safe(()=>profile(actor)),safe(()=>sqlCall({op:'export',actor})),safe(()=>stores.coach?.load(ownerActor)),safe(()=>photos?photosFor(actor):photoSummary(actor))]);
  // Member document: the owner's own lists, Youri's cost and the PT-assistent's concepts for Youri are not the member's.
  const {push:_p,privacyLog:_l,eigenaar:_e,youriCost:_c,assistent:_a,revision:_r,...own}=m||{};
  const rel=coachDoc?.relations?.[actor]||null;
  const sub=b?{trial:b.trial,subscriptions:(b.subscriptions||[]).map(s=>({plan:s.plan,interval:s.interval,status:s.status,period_start:s.period_start,period_end:s.period_end,
    cancel_at:s.cancel_at??null,first_paid_at:s.first_paid_at??null})),grants:(b.grants||[]).map(x=>({kind:x.kind,tier:x.tier,start:x.start,end:x.end,revoked:x.revoked})),
   consents:(b.consents||[]).map(x=>({kind:x.kind,text_version:x.text_version,at:x.at})),requests:(b.requests||[]).map(x=>scrub(x)),
   mails:(b.mails||[]).filter(x=>x.to==='member').map(x=>({kind:x.kind,subject:x.subject,body:x.body,at:x.at})),
   gratis_dagen:(b.day_bank||[]).map(x=>({source:x.source,tier:x.tier,days:x.days,status:x.status,at:x.at})),
   credits:(b.credits||[]).map(x=>({cents:x.cents,at:x.at})),ai_usage:(b.ai_usage||[]).map(x=>({month:x.month,actions:x.actions||0})),
   ai_packs:(b.ai_packs||[]).map(x=>({actions:x.actions,used:x.used,at:x.at,expires_at:x.expires_at,amount:x.amount}))}:null;
  return {
   format:'fitmetzorge-gegevens-v1',created_at:new Date(now()).toISOString(),
   about:'Alle gegevens die de FitMetZorge-app over jou bewaart (AVG artikel 15 en 20). Tijden zijn milliseconden sinds 1970 (UTC). Vragen: info@fitmetzorge.com.',
   account:{id:actor,name:acct?.name??db?.profile?.name??null,email:acct?.email??db?.profile?.email??null,username:acct?.username??db?.profile?.username??null},
   app:scrub(own),
   classic_app:db?scrub(db.workspaces||[]):null,
   notification_settings:a?{settings:a.settings,notifications:scrub(a.notifications||[])}:null,
   achievements:a?{achievements:a.achievements,pauses:a.pauses,health_weeks:a.health}:null,
   growth:g?{training_days:g.days,invite_code:g.code,rewards:(g.rewards||[]).map(({friend:_f,...x})=>x)}:null, // never who invited whom
   subscription:sub,
   personal_coaching:rel?scrub({active:rel.active,since:rel.since??null,consent:rel.consent,consent_at:rel.consent_at??null,notes:rel.notes||[],plan:rel.plan?.published??null,events:rel.events||[]}):null,
   appointments:db?scrub(db.appointments||[]):null,coach_photos:db?db.coach_photos||[]:null,
   youri_ai_notifications:db?scrub(db.notifications||[]):null,
   photo_check:fc,
   consents:{youri_ai:own.ai?.consent??null,data_sharing_with_youri:rel?{on:!!rel.consent,at:rel.consent_at??null}:null,photo_check:fc?.consent??null,
    payment:sub?sub.consents:[]}
  };
 }
 async function photosFor(actor){
  if(!fotocheck)return null;
  const c=await fotocheck({op:'consent_get',member:actor}),sets=await fotocheck({op:'set_list',member:actor}),reviews=await fotocheck({op:'review_list',member:actor});
  const out=[];
  for(const s of sets?.sets||[]){const photos=[];
   for(const pose of s.poses||[]){const p=await fotocheck({op:'photo_get',member:actor,set:s.id,pose});
    let data=null;try{data=p?.ok&&unseal?unseal(actor,p.blob):null;}catch{data=null;}photos.push({pose,mime:p?.mime||null,data_base64:data});}
   out.push({id:s.id,at:s.at,photos});}
  return {consent:c?.consent||null,sets:out,reviews:scrub(reviews?.reviews||[])};
 }

 // Owner path: what exists, never the photos themselves (no photo_get, no unseal) and no review texts.
 async function photoSummary(actor){
  if(!fotocheck)return null;
  const c=await fotocheck({op:'consent_get',member:actor}),sets=(await fotocheck({op:'set_list',member:actor}))?.sets||[],reviews=await fotocheck({op:'review_list',member:actor});
  return {consent:c?.consent||null,sets:sets.length,photos:sets.reduce((n,s)=>n+(s.poses||[]).length,0),dates:sets.map(s=>s.at),
   reviews:(reviews?.reviews||[]).length,
   note:'De foto\'s van de fotocheck zitten niet in dit bestand: die kan alleen het lid zelf downloaden (Profiel → Mijn gegevens).'};
 }

 // ---------- delete (AVG art. 17) ----------
 // Stripe first: a deletion never leaves a running paid subscription behind. Failure here stops everything.
 async function stopPaid(actor){
  // Billing unreadable: we cannot know whether a subscription runs, so stop (a wiped account must never keep paying).
  const r=await billing.handle(actor,{operation:'billing_read'});
  if(!r||r.ok!==true)fail('stripe');
  // A payment still being confirmed (iDEAL -> SEPA, 'incomplete') or a Stripe payment page that can still be paid: billing_v1
  // has no route to cancel or expire those safely, so stop and wipe nothing; the member can try again once it settled.
  if(r.pendingPayment===true||r.openCheckout===true)fail('payment_open');
  const sub=r.subscription;if(!sub)return 'none';
 // Via de App Store / Google Play: dat abonnement kunnen alleen het lid (en Apple/Google) stoppen; niets bij Stripe opzeggen.
 if(sub.store)return 'store';
  if(r.canWithdraw){const w=await billing.handle(actor,{operation:'billing_withdraw',input:{}});if(w?.ok)return 'withdrawn';if(w?.code!=='withdraw_expired')fail('stripe');}
  if(sub.cancelAtPeriodEnd)return 'already';
  const c=await billing.handle(actor,{operation:'billing_cancel',input:{}});
  if(c?.ok||['already_cancelled','no_subscription'].includes(c?.code))return 'cancelled';
  fail('stripe');
 }
 async function wipe(actor,by){
  if(!KEY.test(actor)||actor===ownerActor)fail('owner_protected');
  let paid;try{paid=await stopPaid(actor);}catch(e){return {ok:false,code:e?.message==='payment_open'?'payment_open':'stripe_failed'};}
  const missing=[];
  const step=async(name,f)=>{try{await f();}catch(e){if(!missing.includes(name))missing.push(name);log('privacy step failed: '+name+' '+String(e?.message||e).slice(0,60));}};
  // Database + login (classic-app workspace, sessions, member list, coach photos/appointments, notifications, auth user).
  // One transaction: when it fails, the login was not removed either.
  if(sql)await step('database',async()=>{let x;try{x=await sqlCall({op:'wipe',actor});}catch(e){missing.push('login');throw e;}if(x.login===false)missing.push('login');});
  else missing.push('database','login'); // memory mode (tests, no backend pipe): nothing to remove there, but say so
  await step('meldingen',async()=>{if(push){push.forget(actor);await push.settled?.();}});
  await step('fotos',async()=>{if(fotocheck){const x=await fotocheck({op:'sweep',members:[actor]});if(x?.ok===false)fail(x.code);}});
  await step('app',async()=>{
   await change(stores.member,actor,[{op:'privacy_wipe'}]);
   if(stores.achieve)await change(stores.achieve,actor,[{op:'privacy_wipe'}]);
   if(stores.growth)await change(stores.growth,actor,[{op:'privacy_wipe'}]);
   if(stores.coach)await change(stores.coach,ownerActor,d=>d.relations?.[actor]||Object.keys({...d.snoozed,...d.inbox_done}).some(k=>k.includes(actor))?[{op:'relation_forget',member:actor}]:null);
   if(stores.billing)await change(stores.billing,actor,[{op:'privacy_strip'}]);
  });
  try{await change(stores.member,ownerActor,[{op:'privacy_log',record:{at:now(),actor,by,missing:STEPS.filter(s=>missing.includes(s))}}]);}catch{}
  try{await afterWipe(actor);}catch{}
  return {ok:true,paid,complete:missing.length===0,missing:STEPS.filter(s=>missing.includes(s))};
 }

 // ---------- requests ----------
 async function handle(actor,body){
  const op=body?.operation,input=body?.input&&typeof body.input==='object'?body.input:{};
  try{
   if(MEMBER_OPS.includes(op)){
    if(actor===ownerActor)fail('owner_protected'); // the owner account is never exported/deleted from the member screen
    if(op==='privacy_export'){if(!allow('export',actor))fail('rate_limited');return {ok:true,file:fileName(actor),data:await exportFor(actor,{photos:true})};}
    if(!allow('delete',actor))fail('rate_limited');
    if(!confirmed(input.confirm))fail('confirm_needed');
    // Signed out only when the login and its sessions are really gone (the database step removes both).
    const r=await wipe(actor,'lid');return r.ok?{...r,loggedOut:!r.missing.includes('login')}:r;
   }
   if(OWNER_OPS.includes(op)){
    if(actor!==ownerActor)fail('owner_only');
    if(op==='owner_privacy_log'){const d=await stores.member.load(ownerActor);return {ok:true,rows:[...(d.privacyLog||[])].reverse()};}
    if(!allow(op==='owner_privacy_export'?'owner_export':'owner',actor))fail('rate_limited');
    const member=input.member;if(typeof member!=='string'||!KEY.test(member))fail('request_invalid');
    if(member===ownerActor)fail('owner_protected');
    // R11: only when the member asked for it himself (the tick), and never with the fotocheck photos.
    if(op==='owner_privacy_export'){if(input.request!==true)fail('confirm_needed');return {ok:true,file:fileName(member),data:await exportFor(member,{photos:false})};}
    // Extra for the owner: the confirmation word AND the tick that the member asked for it himself.
    if(!confirmed(input.confirm)||input.request!==true)fail('confirm_needed');
    return await wipe(member,'eigenaar');
   }
   fail('request_invalid');
  }catch(e){return {ok:false,code:['rate_limited','confirm_needed','owner_only','owner_protected','request_invalid'].includes(e.message)?e.message:'request_failed'};}
 }
 const fileName=actor=>'fitmetzorge-gegevens-'+amsDay(now())+'-'+actor.slice(-4)+'.json';

 // ---------- last app day + daily clean-up ----------
 const seenCache=new Map();
 async function seen(actor){
  if(!KEY.test(actor)||actor===ownerActor)return;
  const today=amsDay(now());if(seenCache.get(actor)===today)return;
  let lang=null;try{lang=await langFor(actor);}catch{}if(!LANGS.includes(lang))lang=null;
  await change(stores.member,actor,d=>d.privacy?.seen===today&&!d.privacy?.warned&&(!lang||d.privacy?.lang===lang)?null:[{op:'privacy_seen',day:today,...(lang?{lang}:{})}]);seenCache.set(actor,today);
  if(seenCache.size>20000)seenCache.clear();
 }
 let lastRun=null;
 async function tick({force=false}={}){
  const today=amsDay(now());if(!force&&lastRun===today)return {skipped:true};lastRun=today;
  const out={warned:[],wiped:[],started:0};
  let actors=[];try{actors=[...new Set(await knownActors())];}catch{return out;}
  let gone=null; // accounts already wiped (owner's privacy log); unreadable: no warnings this round
  try{gone=new Set(((await stores.member.load(ownerActor)).privacyLog||[]).map(r=>r.actor));}catch{}
  for(const actor of actors){
   if(!KEY.test(actor)||actor===ownerActor)continue;
   try{
    const d=await stores.member.load(actor),p=d.privacy||{};
    // No app day known yet (older accounts, before this version): the clock starts today, never earlier.
    if(!p.seen){await change(stores.member,actor,[{op:'privacy_seen',day:today}]);out.started++;continue;}
    // Paying, trial, free access from Youri or PT: never. The clock then follows along (weekly), so it starts again when access ends.
    if(await activeFor(actor).catch(()=>true)){if(p.warned||daysBetween(p.seen,today)>=7)await change(stores.member,actor,[{op:'privacy_seen',day:today}]);continue;}
    const idle=daysBetween(p.seen,today);
    if(p.warned&&idle>=INACTIVE_DAYS&&daysBetween(p.warned,today)>=WARN_DAYS){const r=await wipe(actor,'automatisch');if(r.ok)out.wiped.push(actor);continue;}
    // Owner log unreadable (gone=null): no warning this round, so tomorrow the mail is tried again with the notice.
    if(!p.warned&&idle>=INACTIVE_DAYS-WARN_DAYS&&gone){
     await notice(actor,{key:'privacy-opruimen-'+p.seen,category:'abonnement',title:'Je account wordt over 14 dagen verwijderd',
      body:'Je hebt de app al lang niet geopend en hebt geen abonnement. Volgens onze privacyverklaring verwijderen we je gegevens dan. Open de app om je account te houden; downloaden kan bij Profiel → Mijn gegevens.'});
     if(gone&&!gone.has(actor))await warnMail(actor,p,today).catch(e=>log('privacy mail failed for one account: '+String(e?.message||e).slice(0,60)));
     await change(stores.member,actor,[{op:'privacy_warned',day:today}]);out.warned.push(actor);
    }
   }catch(e){log('privacy tick failed for one account: '+String(e?.message||e).slice(0,60));}
  }
  return out;
 }
 // The warning by e-mail: one per cycle (fixed id), deletion day = the later of notice + WARN_DAYS and last app day + INACTIVE_DAYS.
 async function warnMail(actor,p,today){
  if(!stores.billing)return;
  const plus=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
  const a=plus(today,WARN_DAYS),b=plus(p.seen,INACTIVE_DAYS),day=a>b?a:b;
  let lang=null;try{lang=await langFor(actor);}catch{}
  if(!LANGS.includes(lang))lang=LANGS.includes(p.lang)?p.lang:'nl';
  const m=require('../billing_v1/copy.cjs').mail('privacy_cleanup',{at:Date.parse(day+'T12:00:00Z')},lang),id='m-privacy-'+p.seen;
  let put=false;
  await change(stores.billing,actor,s=>s.mails.some(x=>x.id===id)?null:(put=true,[{op:'mail_put',record:{id,kind:'privacy_cleanup',to:'member',subject:m.subject,body:m.body,at:now(),lang}}]));
  if(put&&mailer)Promise.resolve().then(()=>mailer.kick(actor)).catch(()=>{});
 }
 return Object.freeze({OPS,MEMBER_OPS,OWNER_OPS,handle,exportFor,wipe,seen,tick});
}
module.exports=Object.freeze({OPS,WORDS,STEPS,INACTIVE_DAYS,WARN_DAYS,SECRET,scrub,confirmed,amsDay,create});
