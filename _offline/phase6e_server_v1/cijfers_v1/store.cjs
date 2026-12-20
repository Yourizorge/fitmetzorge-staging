'use strict';
// Storage contract for cijfers_v1 (fase 11): ONE owner document (key OWNER_KEY). The mutation
// contract and its pure apply() live HERE; cijfers_v1/cijfers_store.py stores whole documents with
// an optimistic revision check (pipe tag {"cijfers":1}).
// Privacy (spec 2026-12-18): finished weeks keep only counts. The running week keeps HMAC codes
// (weekly secret) so a member counts once; those codes and the secret are dropped one week later.
const R=require('./rules.cjs');
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OWNER_KEY='00000000-0000-4000-8000-0000000c1f00';
const LIMITS=Object.freeze({weeks:160,active:5000,months:120});
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const hex=(x,n)=>typeof x==='string'&&new RegExp(`^[0-9a-f]{${n}}$`).test(x);
const monday=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'))&&R.weekOf(x)===x;
const month=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const addWeeks=(w,n)=>new Date(Date.parse(w+'T00:00:00Z')+n*7*86400000).toISOString().slice(0,10);

function empty(){return {revision:0,week:null,prev:null,weeks:[],reasons:{}};}
function check(m){
 const ok=m&&typeof m==='object'&&(m.op==='use_mark'?exact(m,['op','week','secret','feature','code','prev_code'])&&monday(m.week)&&hex(m.secret,64)
  &&R.isFeature(m.feature)&&hex(m.code,32)&&(m.prev_code===null||hex(m.prev_code,32))
  :m.op==='roll'?exact(m,['op','week'])&&monday(m.week)
  :m.op==='limit_set'?exact(m,['op','cents'])&&(m.cents===null||Number.isSafeInteger(m.cents)&&m.cents>=0&&m.cents<=1000000)
  :m.op==='reason_add'?exact(m,['op','month','reason'])&&month(m.month)&&R.isReason(m.reason):false);
 if(!ok)fail('mutation_invalid');
}
const counts=w=>Object.fromEntries(Object.entries(w.seen).map(([k,v])=>[k,v.length]));
function apply(doc,key,mutations){
 if(key!==OWNER_KEY)fail('request_invalid');
 if(!Array.isArray(mutations)||!mutations.length)fail('mutation_invalid');
 for(const m of mutations)check(m);
 const s=structuredClone(doc);
 const finish=week=>{ // close the running week: keep counts; its codes/secret stay one more week as prev
  s.weeks.push({week:s.week.id,active:s.week.active.length,f:counts(s.week)});if(s.weeks.length>LIMITS.weeks)s.weeks.shift();
  s.prev=s.week.id===addWeeks(week,-1)?{id:s.week.id,secret:s.week.secret,active:s.week.active}:null;s.week=null;};
 const dropOldPrev=week=>{if(s.prev&&s.prev.id!==addWeeks(week,-1))s.prev=null;};
 for(const m of mutations){
  if(m.op==='roll'){ // purge without a visit (read/tick): never keeps codes longer than one extra week
   if(s.week&&s.week.id<m.week)finish(m.week);else if(!s.week)dropOldPrev(m.week);
   continue;}
  if(m.op==='limit_set'){s.anthropic_limit=m.cents;continue;}
  if(m.op==='reason_add'){
   const r=s.reasons[m.month]||(s.reasons[m.month]={});r[m.reason]=(r[m.reason]||0)+1;
   const keys=Object.keys(s.reasons).sort();while(keys.length>LIMITS.months)delete s.reasons[keys.shift()];
   continue;}
  if(!s.week||s.week.id!==m.week){
   if(s.week&&m.week<s.week.id)fail('store_conflict'); // never go back in time
   if(s.week)finish(m.week);else dropOldPrev(m.week);
   s.week={id:m.week,secret:m.secret,active:[],seen:{},fresh:0};
  }else if(s.week.secret!==m.secret)fail('store_conflict');
  const w=s.week;
  if(!w.active.includes(m.code)){if(w.active.length>=LIMITS.active)fail('store_capacity');w.active.push(m.code);
   if(!(m.prev_code&&s.prev&&s.prev.active.includes(m.prev_code)))w.fresh++;}
  if(m.feature!=='open'){const a=w.seen[m.feature]||(w.seen[m.feature]=[]);if(!a.includes(m.code))a.push(m.code);}
 }
 s.revision=doc.revision+1;
 return s;
}
function memory(){
 const docs=new Map();
 return Object.freeze({kind:'process_memory',
  async load(key){if(!KEY.test(key))fail('request_invalid');return structuredClone(docs.get(key)||empty());},
  async apply(key,revision,mutations){const cur=docs.get(key)||empty();if(cur.revision!==revision)fail('store_conflict');
   const next=apply(cur,key,mutations);docs.set(key,next);return next.revision;}});
}
// call(request) -> Promise<reply>; requests as in cijfers_v1/cijfers_store.py.
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async key=>{if(!KEY.test(key))fail('request_invalid');const r=need(await call({op:'load',key}));return r.doc?{...empty(),...r.doc}:empty();};
 return Object.freeze({kind:'postgresql',load,
  // Whole database size in bytes (pg_database_size), for the 'database almost full' warning.
  async size(){const r=need(await call({op:'db_size'}));return Number.isSafeInteger(r.bytes)?r.bytes:null;},
  async apply(key,revision,mutations){const cur=await load(key);if(cur.revision!==revision)fail('store_conflict');
   const next=apply(cur,key,mutations);need(await call({op:'put',key,revision,doc:next}));return next.revision;}});
}
module.exports=Object.freeze({KEY,OWNER_KEY,LIMITS,empty,check,apply,addWeeks,memory,remote});
