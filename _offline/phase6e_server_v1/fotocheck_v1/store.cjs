'use strict';
// fotocheck_v1 storage: one call({op,member,...}) contract, same replies as fotocheck_store.py.
// memory() mirrors the PostgreSQL driver for tests; remote(pipe) talks to it over the private pipe.
const MAX_SETS=12,CADENCE=14*86400000;
const POSES=['front','side','back'];
function memory(){
 const db={consents:{},sets:{},reviews:{}},marks={}; // marks: last review time, survives wipe/withdraw
 const ok=(x={})=>({ok:true,...x}),no=code=>({ok:false,code});
 const setsOf=m=>Object.values(db.sets).filter(s=>s.member===m).sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1));
 const drop=id=>{delete db.sets[id];delete db.reviews[id];};
 const ops={
  consent_get:r=>ok({consent:db.consents[r.member]?{...db.consents[r.member]}:null}),
  consent_set:r=>{if(r.version===null){delete db.consents[r.member];for(const s of setsOf(r.member))drop(s.id);}
   else db.consents[r.member]={version:r.version,at:r.at};return ok();},
  set_put:r=>{if(!db.consents[r.member])return no('no_consent');
   if(!Array.isArray(r.photos)||r.photos.length!==3||new Set(r.photos.map(p=>p.pose)).size!==3||!r.photos.every(p=>POSES.includes(p.pose)))return no('photo_invalid');
   if(db.sets[r.set])return no('store_conflict');
   const have=setsOf(r.member);for(const s of have.slice(0,Math.max(0,have.length-MAX_SETS+1)))drop(s.id);
   db.sets[r.set]={id:r.set,member:r.member,at:r.at,photos:Object.fromEntries(r.photos.map(p=>[p.pose,{mime:p.mime,blob:p.blob}]))};return ok();},
  set_list:r=>ok({sets:setsOf(r.member).reverse().map(s=>({id:s.id,at:s.at,poses:Object.keys(s.photos).sort()}))}),
  photo_get:r=>{const s=db.sets[r.set];const p=s&&s.member===r.member&&s.photos[r.pose];return p?ok({mime:p.mime,blob:p.blob}):no('not_found');},
  review_put:r=>{const s=db.sets[r.set];if(!s||s.member!==r.member)return no('not_found');
   const last=marks[r.member];
   if(last!==undefined&&r.at<last+CADENCE)return {ok:false,code:'too_soon',next:last+CADENCE};
   if(db.reviews[r.set])return no('store_conflict');marks[r.member]=r.at;
   db.reviews[r.set]={set:r.set,member:r.member,prev:r.prev,at:r.at,review:structuredClone(r.review)};return ok();},
  mark_get:r=>ok({at:marks[r.member]??null}),
  review_list:r=>ok({reviews:Object.values(db.reviews).filter(x=>x.member===r.member).sort((a,b)=>b.at-a.at).map(({member:_,...x})=>structuredClone(x))}),
  wipe:r=>{for(const s of setsOf(r.member))drop(s.id);return ok();},
  members:()=>ok({members:[...new Set([...Object.keys(db.consents),...Object.keys(marks)])].sort()}),
  sweep:r=>{for(const m of r.members){ops.consent_set({member:m,version:null});delete marks[m];}return ok({removed:r.members.length});}
 };
 return Object.freeze({kind:'memory',async call(r){const f=Object.hasOwn(ops,r.op)&&ops[r.op];return f?f(r):no('request_invalid');},
  dump:()=>JSON.stringify({consents:db.consents,sets:db.sets,reviews:db.reviews})});
}
function remote(pipe){
 if(typeof pipe!=='function')throw Error('store_transport');
 return Object.freeze({kind:'postgresql',async call(r){try{return await pipe(r);}catch{return {ok:false,code:'store_unavailable'};}},dump:()=>''});
}
module.exports=Object.freeze({memory,remote});
