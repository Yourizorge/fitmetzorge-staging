'use strict';
// achieve_v1 service (LOCAL durable app): week streak with pause, lasting achievements
// and one notification inbox for every member. Sources: the growth_v1 training log and
// loyalty, billing (trial end, planned cancellation), the member view's health switch.
// Spec: docs/superpowers/specs/2026-12-17-prestaties-streak-meldingen-design.md
const R=require('./rules.cjs'),S=require('./store.cjs');
const DAY=R.DAY,WARN_DAYS=3,CAP=3;
const OPS=Object.freeze(['achieve_read','achieve_settings','achieve_pause','achieve_pause_cancel','achieve_seen','achieve_owner_overview']);
const MESSAGES=Object.freeze({pause_past:'Een pauze kan alleen voor deze of een volgende week.',pause_limit:'Je hebt dit jaar al 4 pauzeweken gebruikt.',
 pause_exists:'Die week staat al op pauze.',pause_started:'Een week die al begonnen is kun je niet meer intrekken.'});
const isActor=x=>typeof x==='string'&&S.KEY.test(x);
const refused=code=>({ok:false,code,...(MESSAGES[code]?{message:MESSAGES[code]}:{})});
function rewardText(r){
 if(r.form==='credit')return r.percent===100?'Gefeliciteerd! Je hebt een gratis maand verdiend.':`Gefeliciteerd! Je hebt ${r.percent??50}% korting verdiend op je volgende maand.`;
 if(r.form==='extend')return `Gefeliciteerd! Je abonnement loopt ${r.days} dagen langer, gratis.`;
 return `Je hebt ${r.days??14} dagen Youri AI gekregen. Heb je al een abonnement op Youri AI? Dan staan ze klaar voor als dat stopt.`;
}

function create({store,growth,billing,healthFor=()=>false,isMember=()=>true,youriCount=async()=>0,ownerActor,nameFor=()=>null,now}){
 const cache=new Map(); // actor -> last seen document (sync countFor for Youri AI's shared cap)
 const remember=(actor,doc)=>{cache.set(actor,doc);return doc;};
 const load=async actor=>remember(actor,await store.load(actor));
 async function change(actor,build){
  for(let i=0;i<4;i++){
   const doc=await load(actor),muts=await build(doc);
   if(!muts||!muts.length)return doc;
   try{await store.apply(actor,doc.revision,muts);return await load(actor);}catch(e){if(e.message!=='store_conflict')throw e;}
  }
  throw Error('store_conflict');
 }
 const skip=actor=>!isActor(actor)||actor===ownerActor||isMember(actor)===false;
 async function sources(actor){
  let g;try{g=await growth.summary(actor);}catch{g={days:[],monthsCounted:0,rewardsUsed:[]};}
  let e;try{e=await billing.endingFor(actor);}catch{e={trialEnd:null,cancelAt:null};}
  return {g,e};
 }

 // One member, now: health week, achievements, notification candidates, placement.
 // extra: one-shot notices from other modules (coach_v1), placed as 'abonnement' (or 'beloning' for Youri's AI gift) under the same rules.
 async function touch(actor,extra=[]){
  if(skip(actor))return null;
  const t=now(),today=R.amsDay(t),week=R.weekOf(today),known=healthFor(actor); // true/false, or null when unknown
  const {g,e}=await sources(actor);
  let youri=0;try{youri=Number(await youriCount(actor,R.amsDay(R.showAt(t))))||0;}catch{youri=0;}
  return change(actor,doc=>{
   const muts=[],done=new Set(doc.done),healthWeeks=[...doc.health];
   const health=typeof known==='boolean'?known:doc.latch===true;
   if(typeof known==='boolean'&&known!==(doc.latch===true))muts.push({op:'latch',on:known});
   if(health&&!healthWeeks.includes(week)){muts.push({op:'health_add',week});healthWeeks.push(week);}
   const st=R.streak({days:g.days,pauses:doc.pauses,health:healthWeeks,today});
   const fresh=R.earned({trainings:g.days.length,best:st.best,monthsCounted:g.monthsCounted}).filter(id=>!doc.achievements.some(a=>a.id===id));
   const silent=!doc.started;
   if(silent)muts.push({op:'start'});
   for(const id of fresh)muts.push({op:'achievement_put',record:{id,at:t,silent}});
   const cand=[]; // {category,key,title,body}
   const once=(key,c)=>{if(done.has(key))return;done.add(key);muts.push({op:'done_add',key});if(c)cand.push({...c,key});};
   for(const x of extra)once(x.key,{category:['afspraak','beloning','weekupdate','duwtjes','herinnering'].includes(x.category)?x.category:'abonnement',title:x.title,body:x.body});
   for(const r of g.rewardsUsed)once('rw-'+r.id,silent?null:{category:'beloning',title:r.id.startsWith('loy-')?'Je hebt loyaliteitskorting verdiend':'Je hebt een beloning gekregen',body:rewardText(r)});
   if(!silent&&fresh.length){const last=fresh.at(-1);cand.push({category:'prestatie',key:'ach-'+last,title:'Nieuwe prestatie: '+R.TITLES[last],body:'Mooi werk. Dit heb je zelf neergezet.'});}
   if(e.trialEnd!==null&&e.trialEnd>t&&e.trialEnd-t<=WARN_DAYS*DAY)once('trial-'+e.trialEnd,{category:'abonnement',title:'Je proefperiode loopt over 3 dagen af',body:'Wil je Youri AI houden? Kies een abonnement bij Instellingen.'});
   if(e.cancelAt!==null&&e.cancelAt>t&&e.cancelAt-t<=WARN_DAYS*DAY)once('cancel-'+e.cancelAt,{category:'abonnement',title:'Je abonnement stopt over 3 dagen',body:'Toch doorgaan? Bij Instellingen zet je je opzegging terug.'});
   const p=R.amsParts(t);
   if(p.weekday===7&&p.hhmm>='18:00'&&p.hhmm<'22:00'&&!st.trainedThisWeek&&!st.pausedThisWeek&&st.current>=2)
    once('streak-'+week,{category:'streak',title:'Je reeks loopt gevaar',body:`Je traint al ${st.current} weken op rij. Eén training deze week houdt hem in stand. Geen tijd of geblesseerd? Zet Pauze aan bij Instellingen.`});
   // Placement: priority order, category on, one per category per day, shared cap of 3.
   const show=R.showAt(t),day=R.amsDay(show),placed=[...doc.notifications];
   cand.sort((a,b)=>S.CATEGORIES.indexOf(a.category)-S.CATEGORIES.indexOf(b.category));
   for(const c of cand){
    // Appointment messages (9C) are service messages: no setting, no one-per-day, outside the cap.
    if(c.category!=='afspraak'){
     if(!{...S.defaults(),...doc.settings}[c.category])continue; // weekupdate: on when an older document has no setting yet
     if(placed.some(n=>n.day===day&&n.category===c.category))continue;
     if(placed.filter(n=>n.day===day&&n.category!=='afspraak').length+youri>=CAP)continue;}
    // Appointment notices (9C) show at once, also in quiet hours: a reminder at 07:00 can be after the session.
    const now=c.category==='afspraak',d0=now?R.amsDay(t):day;
    const record={key:(c.category+'-'+d0+'-'+c.key).slice(0,128),category:c.category,day:d0,show_at:now?t:show,title:c.title,body:c.body,status:'new',push:doc.settings.push};
    if(placed.some(n=>n.key===record.key))continue;
    placed.push(record);muts.push({op:'notification_put',record});
   }
   return muts;
  });
 }

 function view(doc,t,g){
  const today=R.amsDay(t),week=R.weekOf(today);
  const st=R.streak({days:g.days,pauses:doc.pauses,health:doc.health,today});
  const shown=doc.notifications.filter(n=>n.show_at<=t).sort((a,b)=>b.show_at-a.show_at);
  const year=week.slice(0,4),earned=new Set(doc.achievements.map(a=>a.id));
  return {ok:true,
   streak:{current:st.current,best:st.best,trainedThisWeek:st.trainedThisWeek,paused:doc.pauses.includes(week),health:doc.health.includes(week)},
   pausesLeft:Math.max(0,R.PAUSES_PER_YEAR-doc.pauses.filter(w=>w.slice(0,4)===year).length),
   pauses:doc.pauses.filter(w=>w>=week),thisWeek:week,
   achievements:[...doc.achievements].sort((a,b)=>R.ORDER.indexOf(a.id)-R.ORDER.indexOf(b.id)).map(a=>({id:a.id,title:R.TITLES[a.id],at:a.at})),
   next:R.ORDER.filter(id=>!earned.has(id)).map(id=>({id,title:R.TITLES[id]})),
   settings:{...S.defaults(),...doc.settings},
   notifications:shown.slice(0,20).map(n=>({key:n.key,category:n.category,day:n.day,title:n.title,body:n.body,status:n.status,push:n.push})),
   unseen:shown.filter(n=>n.status==='new').length};
 }
 async function read(actor){
  if(skip(actor))return {ok:false,code:'members_only'};
  const doc=await touch(actor),{g}=await sources(actor);
  return view(doc,now(),g);
 }
 async function pause(actor,which){
  if(which!=='this'&&which!=='next')return refused('request_invalid');
  const today=R.amsDay(now()),week=R.addWeeks(R.weekOf(today),which==='next'?1:0);
  let code='ok';
  await change(actor,d=>{code=R.canPause({pauses:d.pauses,week,today});return code==='ok'?[{op:'pause_add',week}]:null;});
  return code==='ok'?read(actor):refused(code);
 }
 async function pauseCancel(actor,week){
  if(typeof week!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(week))return refused('request_invalid');
  if(week<=R.weekOf(R.amsDay(now())))return refused('pause_started');
  let found=true;
  await change(actor,d=>{found=d.pauses.includes(week);return found?[{op:'pause_remove',week}]:null;});
  return found?read(actor):refused('not_found');
 }
 async function settings(actor,s){
  // Older screens may leave out the newer switches (weekupdate, duwtjes): keep the member's current choice.
  if(s&&typeof s==='object'&&!Array.isArray(s)){const cur=(await load(actor)).settings;for(const k of S.EXTRA)if(!Object.hasOwn(s,k))s={...s,[k]:cur[k]!==false};}
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).sort().join()!==[...S.SETTINGS_ALL].sort().join()||!Object.values(s).every(v=>typeof v==='boolean'))return refused('request_invalid');
  await change(actor,()=>[{op:'settings',settings:{...s}}]);
  return read(actor);
 }
 async function seen(actor,key){
  if(typeof key!=='string')return refused('request_invalid');
  let found=true;
  await change(actor,d=>{const n=d.notifications.find(x=>x.key===key);found=!!n;return n&&n.status==='new'?[{op:'notification_seen',key}]:null;});
  return found?read(actor):refused('not_found');
 }
 async function actors(){
  const keys=new Set((await store.list()).map(x=>x.key));
  try{for(const x of await growth.store.list())keys.add(x.key);}catch{}
  return [...keys].filter(a=>!skip(a));
 }
 async function overview(){
  const t=now(),rows=[];
  for(const actor of await actors()){
   const doc=await load(actor),{g}=await sources(actor),st=R.streak({days:g.days,pauses:doc.pauses,health:doc.health,today:R.amsDay(t)});
   rows.push({actor,name:nameFor(actor)||'Lid '+actor.slice(-4),current:st.current,best:st.best,lastTraining:g.days.at(-1)??null,achievements:doc.achievements.length});
  }
  return {ok:true,members:rows.sort((a,b)=>a.current-b.current||a.name.localeCompare(b.name))};
 }

 async function tick(){for(const a of await actors()){try{await touch(a);}catch{}}}
 async function simShift(ms){for(const {key} of await store.list())await change(key,()=>[{op:'sim_shift',ms}]);}
 // Youri AI's shared cap asks synchronously: answer from the last document seen.
 function countFor(actor,day){return (cache.get(actor)?.notifications||[]).filter(n=>n.day===day&&n.category!=='afspraak').length;}

 async function handle(actor,body){
  const op=body?.operation;
  try{
   if(op==='achieve_owner_overview')return actor===ownerActor?await overview():refused('owner_only');
   if(!OPS.includes(op))return refused('request_invalid');
   if(skip(actor))return refused('members_only');
   if(op==='achieve_read')return await read(actor);
   if(op==='achieve_settings')return await settings(actor,body.settings);
   if(op==='achieve_pause')return await pause(actor,body.week);
   if(op==='achieve_pause_cancel')return await pauseCancel(actor,body.week);
   return await seen(actor,body.key);
  }catch{return refused('store_unavailable');}
 }
 const notice=(actor,{key,title,body,category})=>touch(actor,[{key,title,body,category}]);
 // A badge earned outside the training log (habit-7: gewoonte van de week 7/7). Once; tells the member.
 async function award(actor,id){
  if(skip(actor)||!Object.hasOwn(R.TITLES,id)||R.earned({trainings:1e9,best:1e9,monthsCounted:1e9}).includes(id))return false;
  let fresh=false;
  await change(actor,d=>{if(d.achievements.some(a=>a.id===id))return null;fresh=true;return [{op:'achievement_put',record:{id,at:now(),silent:false}}];});
  if(fresh)await touch(actor,[{key:'award-'+id,category:'beloning',title:'Nieuwe prestatie: '+R.TITLES[id],body:'Zeven dagen op rij volgehouden. Zo bouw je het op.'}]);
  return fresh;
 }
 return Object.freeze({OPS,handle,touch,tick,simShift,countFor,notice,award,store});
}
module.exports=Object.freeze({create,OPS});
