'use strict';
// Eigenaar-meldingen (Youri 2026-12-22): a push on Youri's OWN phone when the app grows, so he knows when to raise his
// Anthropic credit/limit. Setting "Melding bij nieuwe accounts" (Eigenaar → Instellingen):
//  - 'direct' (default): one push per new account, trial started or paid subscription started;
//  - 'dag': one overview a day at his time (default 20:00): "Vandaag 3 nieuwe accounts, 1 proef gestart, 1 betaald";
//  - 'uit': no push (the events still show on the settings card).
// Every push also says how many members have Youri AI and this month's AI cost against the total cap
// (FMZ_AI_MAX_EUR_TOTAL), e.g. "Nieuw lid: Sanne · 12 leden met Youri AI · AI-kosten deze maand €3,40 van €150".
// Separately, once a month each: a push when the AI cost reaches 50%, 80% and 100% of that cap (also with mode 'uit').
// Push only after Youri allowed it on his own phone (prefs.push + his device subscription); without VAPID keys the push
// hook is in mock mode and the events only show in the app. Never an e-mail address: first name or "Nieuw lid".
// Push hook quiet hours (22:00-07:00) apply: what came in at night goes out as one push in the morning.
// State: the owner's own member document (member_v1 op eigenaar_state). Polls every few minutes (no billing hooks).
const S=require('../member_v1/store.cjs'),CR=require('../cijfers_v1/rules.cjs');
const OPS=Object.freeze(['eigenaar_meldingen_read','eigenaar_meldingen_set']);
const DAY=864e5,STEPS=[50,80,100],TIMES=Object.freeze(['07:00','08:00','09:00','12:00','17:00','18:00','19:00','20:00','21:00']);
const KIND={account:'Nieuw lid',proef:'Proef gestart',betaald:'Betaald abonnement'};
const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const refused=code=>({ok:false,code});
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function ams(ms){const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));return {day:`${p.year}-${p.month}-${p.day}`,hhmm:`${p.hour}:${p.minute}`,month:`${p.year}-${p.month}`};}
const quiet=hhmm=>hhmm>='22:00'||hhmm<'07:00';
const euro=micro=>'€'+(Math.round(micro/1e4)/100).toFixed(2).replace('.',',');
const euroCap=micro=>'€'+(micro%1e6===0?String(micro/1e6):(micro/1e6).toFixed(2).replace('.',','));
// First name only, never (a part of) an e-mail address; else "Nieuw lid".
function firstName(n){
 const s=String(n||'').trim();
 if(!s||s.includes('@')||/^(lid|member)\s+[0-9a-f]{1,8}$/i.test(s))return null;
 const w=s.split(/\s+/)[0].slice(0,30);return w.charAt(0).toUpperCase()+w.slice(1);
}
const fresh=()=>({prefs:{mode:'direct',tijd:'20:00',push:false},seen:[],since:null,day:{day:null,account:0,proef:0,betaald:0},pending:[],steps:{month:null,done:[]},log:[],digest:null});
const stateOf=doc=>{const e=doc?.eigenaar;return e&&typeof e==='object'?{...fresh(),...structuredClone(e)}:fresh();};
const plural=(n,one,many)=>n+' '+(n===1?one:many);
function countsLine(c){
 const parts=[];if(c.account)parts.push(plural(c.account,'nieuw account','nieuwe accounts'));if(c.proef)parts.push(c.proef+' proef gestart');if(c.betaald)parts.push(c.betaald+' betaald');
 return parts.join(', ');
}
// The stats line in every push: members with Youri AI and this month's AI cost against the cap.
// Youri AI as on every owner screen (cijfers_v1/rules.cjs pakket): paid, trial or gift, without PT clients and without Youri.
const statsLine=s=>plural(s.ai,'lid','leden')+' met Youri AI'+(s.trial?` (waarvan ${s.trial} in proef)`:'')+' · AI-kosten deze maand '+euro(s.micro)+(s.capMicro?' van '+euroCap(s.capMicro):'');
function eventLine(evs){
 if(evs.length===1){const e=evs[0];return KIND[e.kind]+(e.name?': '+e.name:'');}
 const c={account:0,proef:0,betaald:0};for(const e of evs)c[e.kind]++;return countsLine(c).replace(/^./,x=>x.toUpperCase());
}

// knownActors(): every account id; billing: {store:{list()}, aiTotal()}; push: the shared push hook.
function create({store,billing,knownActors=()=>[],nameFor=()=>null,push=null,ownerActor,now=()=>Date.now()}){
 async function save(build){
  for(let i=0;;i++){const d=await store.load(ownerActor),cur=stateOf(d),next=build(cur);if(!next)return cur;
   try{await store.apply(ownerActor,d.revision,[{op:'eigenaar_state',record:next}]);return next;}catch(e){if(e.message!=='store_conflict'||i>=2)throw e;}}
 }
 async function stats(){
  const states=[];for(const {actor,state} of await billing.store.list())if(actor!==ownerActor)states.push(state);
  let n={n:0,trial:0};try{n=CR.aiLeden(states,now());}catch{}
  const t=await billing.aiTotal().catch(()=>({micro:0,capMicro:null}));
  return {ai:n.n,trial:n.trial,micro:t.micro||0,capMicro:t.capMicro||null};
 }
 // Trials started and first payments made on Amsterdam day d, counted from the billing documents (not only from events
 // seen by a tick: those miss what happened before the first tick or while the server was down).
 const fromData=(bills,d)=>{let proef=0,betaald=0;for(const {actor,state} of bills){if(actor===ownerActor)continue;
  if(Number.isFinite(state?.trial?.start)&&ams(state.trial.start).day===d)proef++;
  for(const sub of state?.subscriptions||[])if(Number.isFinite(sub.first_paid_at)&&ams(sub.first_paid_at).day===d)betaald++;}return {proef,betaald};};
 const send=(st,text)=>{if(!push||!st.prefs.push)return false;try{return push.deliver(ownerActor,{lang:'nl',topic:'eigenaar',text})?.ok===true;}catch{return false;}};
 async function tick(){
  const t=now(),a=ams(t),out=[];
  let actors=[...new Set(knownActors())].filter(x=>S.KEY.test(String(x))&&x!==ownerActor);
  const bills=await billing.store.list().catch(()=>[]);
  let st=stateOf(await store.load(ownerActor));
  // The member list is not loaded yet (start-up) or failed: never take that as 'everyone is new' or 'everyone left'.
  if(!actors.length){if(st.since===null)return {events:0,pushed:out};actors=[...st.seen];}
  const first=st.since===null; // first run: what exists now is the starting point, nothing is announced
  const evs=[];
  if(!first){
   const seen=new Set(st.seen),nm=x=>firstName(nameFor(x))||'';
   for(const x of actors)if(!seen.has(x))evs.push({kind:'account',name:nm(x),at:t});
   for(const {actor,state} of bills){
    if(actor===ownerActor)continue;
    if(Number.isFinite(state?.trial?.start)&&state.trial.start>st.since&&state.trial.start<=t)evs.push({kind:'proef',name:nm(actor),at:state.trial.start});
    for(const sub of state?.subscriptions||[])if(Number.isFinite(sub.first_paid_at)&&sub.first_paid_at>st.since&&sub.first_paid_at<=t)evs.push({kind:'betaald',name:nm(actor),at:sub.first_paid_at});
   }
  }
  const s=await stats();
  // Pushes (only when allowed and outside the quiet hours; at night they wait).
  const day=st.day.day===a.day?{...st.day}:{day:a.day,account:0,proef:0,betaald:0};
  for(const e of evs)day[e.kind]++;
  Object.assign(day,fromData(bills,a.day));
  let pending=[...st.pending,...evs].slice(-50),digest=st.digest;
  if(st.prefs.mode==='direct'&&pending.length&&!quiet(a.hhmm)){if(send(st,eventLine(pending)+' · '+statsLine(s)))out.push('direct');pending=[];}
  if(st.prefs.mode!=='direct')pending=[];
  if(st.prefs.mode==='dag'&&digest!==a.day&&a.hhmm>=st.prefs.tijd&&!quiet(a.hhmm)){
   const line=countsLine(day);send(st,'Vandaag '+(line||'geen nieuwe accounts')+' · '+statsLine(s));out.push('dag');digest=a.day;}
  // AI cost steps: 50%, 80%, 100% of the total cap, each once a month (the highest reached when several at once).
  let steps=st.steps.month===a.month?{...st.steps,done:[...st.steps.done]}:{month:a.month,done:[]};
  if(s.capMicro&&!quiet(a.hhmm)){
   const pct=s.micro/s.capMicro*100,hit=STEPS.filter(p=>pct>=p&&!steps.done.includes(p));
   if(hit.length){const p=hit.at(-1);
    send(st,`AI-kosten op ${p}% van je plafond: ${euro(s.micro)} van ${euroCap(s.capMicro)}. `+(p>=100?'De AI-hulp van leden staat nu op pauze; verhoog je plafond en je Anthropic-tegoed.':'Check of je Anthropic-tegoed nog genoeg is.')+' · '+plural(s.ai,'lid','leden')+' met Youri AI');
    out.push('ai-'+p);steps.done=[...new Set([...steps.done,...STEPS.filter(x=>x<=p)])].sort((x,y)=>x-y);}
  }
  const seen=[...new Set([...st.seen.filter(x=>actors.includes(x)),...actors])].slice(-S.EIGENAAR.seen);
  const log=[...st.log,...evs].sort((x,y)=>x.at-y.at).slice(-50);
  await save(()=>({...st,seen,since:t,day,pending,steps,log,digest}));
  return {events:evs.length,pushed:out};
 }
 async function read(){
  const st=stateOf(await store.load(ownerActor)),s=await stats();
  const d=ams(now()).day,base=st.day.day===d?st.day:{day:d,account:0,proef:0,betaald:0};
  const bills=await billing.store.list().catch(()=>[]);
  return {ok:true,prefs:st.prefs,times:TIMES,today:{...base,...fromData(bills,d)},
   log:[...st.log].reverse().slice(0,20).map(e=>({kind:e.kind,label:KIND[e.kind],name:e.name||null,at:e.at})),stats:{...s,line:statsLine(s)},
   push:{key:push?.publicKey||null,devices:push?push.devices(ownerActor):0}};
 }
 async function handle(actor,body){
  const op=body?.operation,input=body?.input??{};
  if(!OPS.includes(op))return refused('request_invalid');
  if(actor!==ownerActor)return refused('owner_only');
  try{
   if(op==='eigenaar_meldingen_read')return exact(input,[])?await read():refused('request_invalid');
   if(!exact(input,['mode','tijd','push'])||!S.EIGENAAR.modes.includes(input.mode)||!TIMES.includes(input.tijd)||typeof input.push!=='boolean')return refused('request_invalid');
   await save(st=>({...st,prefs:{mode:input.mode,tijd:input.tijd,push:input.push}}));
   return await read();
  }catch(e){return refused(e.message==='store_conflict'?'store_conflict':'store_unavailable');}
 }
 return Object.freeze({OPS,handle,tick,read});
}
module.exports=Object.freeze({create,OPS,TIMES,firstName,statsLine,eventLine,countsLine});
