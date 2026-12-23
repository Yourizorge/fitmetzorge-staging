'use strict';
// Storage contract for achieve_v1 (LOCAL durable app): one JSON document per member
// (key = actor uuid). The mutation contract and its pure apply() live HERE only; the
// PostgreSQL driver (achieve_v1/achieve_store.py, private stdin pipe, tag
// {"achieve":1}) stores whole documents with an optimistic revision check.
const R=require('./rules.cjs');
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY=R.DAY;
const LIMITS=Object.freeze({notifications:500,achievements:50,weeks:400,done:2000});
const CATEGORIES=Object.freeze(['afspraak','abonnement','weekupdate','herinnering','streak','beloning','prestatie','duwtjes']); // also the priority order; 'afspraak' (9C) has no setting
const SETTINGS=Object.freeze(['prestatie','streak','beloning','abonnement','push']);
// Newer switches (2026-12-22): weekupdate and duwtjes of Youri AI. Documents and apps from before may leave them out (then on).
// Herinneringen (wens-meldingen 2026-12-22): eten/trainingsdag; the member switches them per kind in Meldingen (member doc), this stays on.
const EXTRA=Object.freeze(['weekupdate','duwtjes','herinnering']);
const SETTINGS_ALL=Object.freeze([...SETTINGS,...EXTRA]);
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=946684800000&&x<4133980800000;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'));
const week=x=>day(x)&&R.weekOf(x)===x;
const text=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max;
const NOTE=['key','category','day','show_at','title','body','status','push'];

const defaults=()=>({prestatie:true,streak:true,beloning:true,abonnement:true,push:false,weekupdate:true,duwtjes:true,herinnering:true});
// A document from before a new setting gets its default.
const withDefaults=doc=>({...empty(),...doc,settings:{...defaults(),...(doc.settings||{})}});
// latch: last known member health switch, used when the member view is not known (after a restart).
function empty(){return {revision:0,started:false,achievements:[],pauses:[],health:[],latch:false,settings:defaults(),notifications:[],done:[]};}

function check(m){
 if(!m||typeof m!=='object')fail('mutation_invalid');
 const r=m.record;
 const ok=(()=>{switch(m.op){
  case 'start':return exact(m,['op']);
  case 'achievement_put':return exact(m,['op','record'])&&exact(r,['id','at','silent'])&&Object.hasOwn(R.TITLES,r.id)&&ms(r.at)&&typeof r.silent==='boolean';
  case 'pause_add':case 'pause_remove':case 'health_add':return exact(m,['op','week'])&&week(m.week);
  case 'settings':return exact(m,['op','settings'])&&SETTINGS.every(k=>Object.hasOwn(m.settings,k))&&Object.keys(m.settings).every(k=>SETTINGS_ALL.includes(k))&&Object.values(m.settings).every(v=>typeof v==='boolean');
  case 'notification_put':return exact(m,['op','record'])&&exact(r,NOTE)&&id(r.key)&&CATEGORIES.includes(r.category)&&day(r.day)&&ms(r.show_at)
   &&text(r.title,120)&&text(r.body,400)&&r.status==='new'&&typeof r.push==='boolean';
  case 'notification_seen':return exact(m,['op','key'])&&id(m.key);
  case 'done_add':return exact(m,['op','key'])&&id(m.key);
  case 'latch':return exact(m,['op','on'])&&typeof m.on==='boolean';
  case 'sim_shift':return exact(m,['op','ms'])&&Number.isSafeInteger(m.ms)&&m.ms>0;
  case 'privacy_wipe':return exact(m,['op']); // AVG: account deleted (privacy_v1)
  default:return false;
 }})();
 if(!ok)fail('mutation_invalid');
}

const shiftDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')-n*DAY).toISOString().slice(0,10);
const addSorted=(list,x,max)=>{if(!list.includes(x)){if(list.length>=max)list.shift();list.push(x);list.sort();}};
// Pure: returns the next document. Throws store_conflict on a broken invariant.
function apply(doc,key,mutations){
 if(!KEY.test(key))fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length||mutations.length>50)fail('mutation_invalid');
 const s=structuredClone(doc);
 for(const m of mutations){
  check(m);const r=m.record?structuredClone(m.record):null;
  switch(m.op){
   case 'start':s.started=true;break;
   case 'privacy_wipe':for(const k of Object.keys(s))delete s[k];Object.assign(s,empty());break;
   case 'latch':s.latch=m.on;break;
   case 'achievement_put':if(s.achievements.some(x=>x.id===r.id))fail('store_conflict');if(s.achievements.length>=LIMITS.achievements)fail('store_capacity');s.achievements.push(r);break;
   case 'pause_add':addSorted(s.pauses,m.week,LIMITS.weeks);break;
   case 'pause_remove':s.pauses=s.pauses.filter(w=>w!==m.week);break;
   case 'health_add':addSorted(s.health,m.week,LIMITS.weeks);break;
   case 'settings':s.settings={...s.settings,...m.settings};break;
   case 'notification_put':
    if(s.notifications.some(x=>x.key===r.key))fail('store_conflict');
    if(s.notifications.length>=LIMITS.notifications){const i=s.notifications.findIndex(x=>x.status==='seen');s.notifications.splice(i<0?0:i,1);}
    s.notifications.push(r);break;
   case 'notification_seen':{const x=s.notifications.find(y=>y.key===m.key);if(!x)fail('not_found');x.status='seen';break;}
   case 'done_add':if(!s.done.includes(m.key)){if(s.done.length>=LIMITS.done)s.done.shift();s.done.push(m.key);}break;
   case 'sim_shift':{
    // Map a week by its Thursday, so an 8-day shift follows where most of its days went (review I2).
    const n=Math.round(m.ms/DAY),wk=w=>R.weekOf(shiftDay(shiftDay(w,-3),n));
    s.pauses=[...new Set(s.pauses.map(wk))].sort();s.health=[...new Set(s.health.map(wk))].sort();
    for(const a of s.achievements)a.at-=m.ms;
    for(const x of s.notifications){x.show_at-=m.ms;x.day=shiftDay(x.day,n);}
    // Trigger keys that carry a billing time (trial end, planned cancel) move with billing.
    s.done=s.done.map(k=>k.replace(/^(trial|cancel)-(\d+)$/,(_,a,b)=>a+'-'+(Number(b)-m.ms)));
    break;}
  }
 }
 s.revision=doc.revision+1;
 return s;
}

function memory(){
 const docs=new Map();
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty());},
  async apply(key,revision,mutations){
   const current=docs.get(key)||empty();if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);docs.set(key,next);return next.revision;},
  async list(){return [...docs.entries()].map(([key,doc])=>({key,doc:structuredClone(doc)}));}
 });
}
// call(request) -> Promise<reply>; requests as in achieve_v1/achieve_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?withDefaults(r.doc):empty();};
 return Object.freeze({kind:'postgresql',load,
  async apply(key,revision,mutations){
   const current=await load(key);if(current.revision!==revision)fail('store_conflict');
   const next=apply(current,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;},
  async list(){return need(await call({op:'list'})).docs.map(d=>({key:d.key,doc:withDefaults(d.doc)}));}
 });
}
module.exports=Object.freeze({KEY,DAY,LIMITS,CATEGORIES,SETTINGS,SETTINGS_ALL,EXTRA,defaults,empty,check,apply,memory,remote});
