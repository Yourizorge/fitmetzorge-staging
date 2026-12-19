'use strict';
// fotocheck_v1 service: member-only ops. Spec docs/superpowers/specs/2026-12-18-fotocheck-youri-ai-design.md
const crypto=require('node:crypto');
const R=require('./rules.cjs'),C=require('./crypto.cjs'),P=require('./provider.cjs');
const OPS=Object.freeze(['fotocheck_read','fotocheck_consent','fotocheck_put','fotocheck_photo','fotocheck_review','fotocheck_wipe']);
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SET=/^fs-[0-9a-z-]{6,64}$/;
const MAGIC={'image/jpeg':b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,'image/png':b=>b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])),
 'image/webp':b=>b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP'};
const KNOWN=new Set(['member_only','not_ai','not_eligible','no_consent','fotocheck_unavailable','photo_invalid','no_set','not_found','request_invalid','review_unavailable','store_unavailable','store_conflict']);
class Fail extends Error{constructor(code,extra={}){super(code);this.code=code;this.extra=extra;}}
const fail=(code,extra)=>{throw new Fail(code,extra);};

function create({store,billing,key,now,ownerActor,provider=P.deterministic}){
 const chains=new Map();
 const serial=(actor,f)=>{const p=(chains.get(actor)||Promise.resolve()).then(f,f);const done=p.catch(()=>{});chains.set(actor,done);
  done.then(()=>{if(chains.get(actor)===done)chains.delete(actor);});return p;};
 const need=async(r)=>{const x=await store.call(r);if(!x||x.ok!==true)fail(x?.code==='too_soon'?'too_soon':KNOWN.has(x?.code)?x.code:'store_unavailable',x?.code==='too_soon'?{next:x.next}:{});return x;};
 const eligibility=async actor=>R.eligible(await billing.store.load(actor),now());
 const gate=async(actor,{consent=true}={})=>{const e=await eligibility(actor);if(!e.ok)fail(e.code);if(!key)fail('fotocheck_unavailable');
  if(consent&&!(await need({op:'consent_get',member:actor})).consent)fail('no_consent');};
 const sets=async actor=>(await need({op:'set_list',member:actor})).sets;
 const reviews=async actor=>(await need({op:'review_list',member:actor})).reviews;
 const loader=(actor,id)=>async()=>Promise.all(R.POSES.map(async pose=>{const p=await need({op:'photo_get',member:actor,set:id,pose});
  return {pose,mime:p.mime,data:C.open(key,actor,Buffer.from(p.blob,'base64')).toString('base64')};}));

 const ops={
  async fotocheck_read(actor){
   const eligible=await eligibility(actor);
   const base={ok:true,now:now(),eligible,available:!!key,consentVersion:R.CONSENT,consent:null,hasData:false,sets:[],reviews:[],nextReviewAt:null};
   const consent=(await need({op:'consent_get',member:actor})).consent;
   // Not eligible any more (PT client, Youri AI ended): still show that photos exist so they can be deleted.
   if(!eligible.ok||!consent)return {...base,hasData:!!consent};
   const last=(await need({op:'mark_get',member:actor})).at;
   return {...base,consent,hasData:true,sets:await sets(actor),reviews:await reviews(actor),nextReviewAt:R.nextReviewAt(last)};
  },
  async fotocheck_consent(actor,b){
   if(b.give===false){await need({op:'consent_set',member:actor,version:null});return {ok:true};} // withdrawing always works
   if(b.give!==true)fail('request_invalid');
   await gate(actor,{consent:false});await need({op:'consent_set',member:actor,version:R.CONSENT,at:now()});return {ok:true};
  },
  async fotocheck_put(actor,b){
   await gate(actor);
   const ph=b.photos;
   if(!Array.isArray(ph)||ph.length!==3||new Set(ph.map(p=>p?.pose)).size!==3)fail('photo_invalid');
   const out=ph.map(p=>{
    if(!p||!R.POSES.includes(p.pose)||!Object.hasOwn(MAGIC,p.mime)||typeof p.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.data))fail('photo_invalid');
    const bytes=Buffer.from(p.data,'base64');
    if(!bytes.length||bytes.length>R.LIMITS.bytes||!MAGIC[p.mime](bytes))fail('photo_invalid');
    return {pose:p.pose,mime:p.mime,blob:C.seal(key,actor,bytes).toString('base64')};});
   const set='fs-'+crypto.randomUUID();
   await need({op:'set_put',member:actor,set,at:now(),photos:out});return {ok:true,set};
  },
  async fotocheck_photo(actor,b){
   await gate(actor);
   if(typeof b.set!=='string'||!SET.test(b.set)||!R.POSES.includes(b.pose))fail('request_invalid');
   const p=await need({op:'photo_get',member:actor,set:b.set,pose:b.pose});
   let data;try{data=C.open(key,actor,Buffer.from(p.blob,'base64')).toString('base64');}catch{fail('not_found');}
   return {ok:true,mime:p.mime,data};
  },
  async fotocheck_review(actor,b){
   await gate(actor);
   const rv=await reviews(actor),next=R.nextReviewAt((await need({op:'mark_get',member:actor})).at);
   if(next!==null&&now()<next)fail('too_soon',{next});
   const all=await sets(actor),done=new Set(rv.map(x=>x.set));
   const cur=all.find(s=>!done.has(s.id));if(!cur)fail('no_set');
   const prev=all.find(s=>s.at<cur.at||s.at===cur.at&&s.id<cur.id)||null;
   const lang=['nl','en','de'].includes(b.lang)?b.lang:'nl';
   let reply;try{reply=await provider.review({prev:prev?{id:prev.id,photos:loader(actor,prev.id)}:null,cur:{id:cur.id,photos:loader(actor,cur.id)},lang,actor});}
   catch{fail('review_unavailable');}
   const c=R.checkReview(reply);if(!c.ok)fail('review_unavailable');
   const at=now();
   await need({op:'review_put',member:actor,set:cur.id,prev:prev?prev.id:null,at,review:c.review});
   return {ok:true,set:cur.id,prev:prev?prev.id:null,at,review:c.review,nextReviewAt:R.nextReviewAt(at)};
  },
  async fotocheck_wipe(actor){await need({op:'wipe',member:actor});return {ok:true};}
 };

 async function handle(actor,body){
  const op=body?.operation;
  if(!OPS.includes(op))return {ok:false,code:'request_invalid'};
  if(actor===ownerActor||!KEY.test(actor||''))return {ok:false,code:'member_only'};
  try{return await serial(actor,()=>ops[op](actor,body||{}));}
  catch(e){if(e instanceof Fail)return {ok:false,code:e.code,...e.extra};return {ok:false,code:'store_unavailable'};}
 }
 // Hourly: remove everything of members whose Youri AI ended 30+ days ago.
 async function sweep(){
  const ms=(await store.call({op:'members'}))?.members||[];const due=[];
  for(const m of ms){try{if(R.sweepDue(await billing.store.load(m),now()))due.push(m);}catch{}}
  if(due.length)await store.call({op:'sweep',members:due});
  return due.length;
 }
 return Object.freeze({OPS,handle,sweep});
}
module.exports=Object.freeze({OPS,create});
