'use strict';
// instroom_v1 storage: ONE document with daily counters, kept in the existing cijfers store
// (cijfers_v1/cijfers_store.py, pipe tag {"cijfers":1}, table fmz_cijfers_local.docs) under its own key.
// That store keeps whole documents with an optimistic revision check; the contract lives in rules.cjs.
// No new table, no new database.
const R=require('./rules.cjs');
const KEY='00000000-0000-4000-8000-00000000a1f0';
const fail=code=>{throw Error(code);};
const norm=d=>d&&typeof d==='object'?{revision:Number.isSafeInteger(d.revision)?d.revision:0,since:R.isDay(d.since)?d.since:null,days:d.days&&typeof d.days==='object'?d.days:{}}:R.empty();
function memory(){
 let doc=R.empty();
 return Object.freeze({kind:'process_memory',
  async load(){return structuredClone(doc);},
  async apply(revision,mutations){if(doc.revision!==revision)fail('store_conflict');doc=R.apply(doc,mutations);return doc.revision;}});
}
// call(request) -> Promise<reply>; the cijfers pipe (load / put).
function remote(call){
 if(typeof call!=='function')fail('store_transport');
 const need=r=>{if(!r||r.ok!==true)fail(r?.code==='store_conflict'?'store_conflict':'store_unavailable');return r;};
 const load=async()=>norm(need(await call({op:'load',key:KEY})).doc);
 return Object.freeze({kind:'postgresql',load,
  async apply(revision,mutations){const cur=await load();if(cur.revision!==revision)fail('store_conflict');
   const next=R.apply(cur,mutations);need(await call({op:'put',key:KEY,revision,doc:next}));return next.revision;}});
}
module.exports=Object.freeze({KEY,memory,remote});
