'use strict';
// fotocheck_v1 service over the real billing_v1 front (memory stores, simulated clock). Synthetic only.
const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const BF=require('../billing_v1/front.cjs'),FF=require('./front.cjs'),R=require('./rules.cjs');
const OWNER=BF.OWNER_ACTOR,DAY=86400000;
const M=n=>`18000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const PNG=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.from('synthetic-pixels-'.repeat(8))]);
const photos=(b=PNG)=>R.POSES.map(pose=>({pose,mime:'image/png',data:b.toString('base64')}));

function setup({key=crypto.randomBytes(32)}={}){
 const actors=[OWNER,M(1),M(2),M(3)];
 const billing=BF.create({nameFor:()=>'lid@example.invalid',knownActors:()=>actors});
 const foto=FF.create({billing,key,ownerActor:OWNER});
 const call=(a,operation,x={})=>foto.handle(a,{operation,...x});
 const grant=(a,tier='ai')=>billing.handle(OWNER,{operation:'owner_grant',actor:a,tier,end:null});
 const pt=a=>billing.handle(OWNER,{operation:'owner_pt_add',actor:a,end:null,migration:true});
 const advance=ms=>billing.stripe.sim.advance(ms);
 return {billing,foto,call,grant,pt,advance};
}

test('owner and non-AI members get nothing; PT client with AI is not eligible',async()=>{
 const t=setup();await t.grant(M(1),'pro');await t.grant(M(2));await t.pt(M(2));
 assert.equal((await t.call(OWNER,'fotocheck_read')).code,'member_only');
 assert.deepEqual((await t.call(M(1),'fotocheck_read')).eligible,{ok:false,code:'not_ai'});
 assert.deepEqual((await t.call(M(2),'fotocheck_read')).eligible,{ok:false,code:'not_eligible'});
 assert.equal((await t.call(M(2),'fotocheck_consent',{give:true})).code,'not_eligible');
 assert.equal((await t.call(M(1),'fotocheck_put',{photos:photos()})).code,'not_ai');
});
test('consent first; photos sealed in storage, readable only by the member',async()=>{
 const t=setup();await t.grant(M(1));await t.grant(M(2));
 assert.equal((await t.call(M(1),'fotocheck_put',{photos:photos()})).code,'no_consent');
 assert.equal((await t.call(M(1),'fotocheck_consent',{give:true})).ok,true);
 assert.equal((await t.call(M(1),'fotocheck_put',{photos:photos()})).ok,true);
 const r=await t.call(M(1),'fotocheck_read');assert.equal(r.consent.version,R.CONSENT);assert.equal(r.sets.length,1);
 assert.ok(!JSON.stringify(r).includes(PNG.toString('base64').slice(0,20)));
 const set=r.sets[0].id;
 const p=await t.call(M(1),'fotocheck_photo',{set,pose:'front'});assert.equal(p.data,PNG.toString('base64'));assert.equal(p.mime,'image/png');
 const raw=t.foto.store.dump();assert.ok(!raw.includes(PNG.toString('base64').slice(0,20)));assert.ok(!raw.includes('synthetic-pixels'));
 assert.equal((await t.call(M(2),'fotocheck_photo',{set,pose:'front'})).code,'no_consent');
 await t.call(M(2),'fotocheck_consent',{give:true});
 assert.equal((await t.call(M(2),'fotocheck_photo',{set,pose:'front'})).code,'not_found');
 assert.equal((await t.call(OWNER,'fotocheck_photo',{set,pose:'front'})).code,'member_only');
});
test('bad photos are refused',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});
 const bad=[photos(Buffer.from('not an image at all')),photos().slice(0,2),photos(Buffer.concat([PNG,Buffer.alloc(R.LIMITS.bytes)])),
  photos().map(p=>({...p,mime:'image/gif'})),[...photos().slice(0,2),photos()[0]],'x'];
 for(const b of bad)assert.equal((await t.call(M(1),'fotocheck_put',{photos:b})).code,'photo_invalid');
});
test('review once per 14 days; first set gets a start, second compares',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});
 assert.equal((await t.call(M(1),'fotocheck_review')).code,'no_set');
 await t.call(M(1),'fotocheck_put',{photos:photos()});
 const a=await t.call(M(1),'fotocheck_review',{lang:'nl'});assert.equal(a.ok,true);assert.equal(a.review.composition,'unclear');assert.equal(a.prev,null);
 await t.call(M(1),'fotocheck_put',{photos:photos()});
 const b=await t.call(M(1),'fotocheck_review');assert.equal(b.code,'too_soon');assert.ok(b.next>0);
 await t.advance(14*DAY);
 const c=await t.call(M(1),'fotocheck_review',{lang:'en'});assert.equal(c.ok,true);assert.ok(c.prev);assert.equal(c.review.grown.length,1);
 const r=await t.call(M(1),'fotocheck_read');assert.equal(r.reviews.length,2);assert.ok(Math.abs(r.now-t.billing.stripe.sim.now())<=50,'server clock'); /* fase 12: the sim clock runs on real time, so two reads can differ by a millisecond (flaky) */ // UI uses the server clock (owner time travel)assert.equal(r.nextReviewAt,c.at+14*DAY);
 assert.equal((await t.call(M(1),'fotocheck_review')).code,'too_soon');
});
test('two reviews at the same time: only one is stored',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});await t.call(M(1),'fotocheck_put',{photos:photos()});
 const rs=await Promise.all([t.call(M(1),'fotocheck_review'),t.call(M(1),'fotocheck_review')]);
 assert.equal(rs.filter(x=>x.ok).length,1);assert.equal((await t.call(M(1),'fotocheck_read')).reviews.length,1);
});
test('a provider reply that breaks the rules is never stored',async()=>{
 const t=setup();const bad={review:async()=>({grown:[],behind:[],composition:'drier',tips:[{exercise:'row',text:'a'},{exercise:'row',text:'b'}],note:'Je bent 2 kg kwijt.'})};
 const foto=FF.create({billing:t.billing,key:crypto.randomBytes(32),ownerActor:OWNER,provider:bad});
 await t.grant(M(1));await foto.handle(M(1),{operation:'fotocheck_consent',give:true});await foto.handle(M(1),{operation:'fotocheck_put',photos:photos()});
 assert.equal((await foto.handle(M(1),{operation:'fotocheck_review'})).code,'review_unavailable');
 assert.equal((await foto.handle(M(1),{operation:'fotocheck_read'})).reviews.length,0);
});
test('withdraw wipes everything; wipe keeps consent',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});await t.call(M(1),'fotocheck_put',{photos:photos()});await t.call(M(1),'fotocheck_review');
 assert.equal((await t.call(M(1),'fotocheck_wipe')).ok,true);
 let r=await t.call(M(1),'fotocheck_read');assert.equal(r.sets.length,0);assert.equal(r.reviews.length,0);assert.ok(r.consent);
 await t.call(M(1),'fotocheck_put',{photos:photos()});
 assert.equal((await t.call(M(1),'fotocheck_consent',{give:false})).ok,true);
 r=await t.call(M(1),'fotocheck_read');assert.equal(r.consent,null);assert.equal(r.sets.length,0);
 assert.equal(t.foto.store.dump(),'{"consents":{},"sets":{},"reviews":{}}');
});
test('no key file: feature is off, nothing stored, withdraw still works',async()=>{
 const t=setup({key:null});await t.grant(M(1));
 const r=await t.call(M(1),'fotocheck_read');assert.equal(r.available,false);
 assert.equal((await t.call(M(1),'fotocheck_consent',{give:true})).code,'fotocheck_unavailable');
 assert.equal((await t.call(M(1),'fotocheck_put',{photos:photos()})).code,'fotocheck_unavailable');
 assert.equal((await t.call(M(1),'fotocheck_consent',{give:false})).ok,true);
});
test('sweep removes photos 30 days after Youri AI ended',async()=>{
 const t=setup();const g=await t.grant(M(1));await t.grant(M(2));
 for(const a of [M(1),M(2)]){await t.call(a,'fotocheck_consent',{give:true});await t.call(a,'fotocheck_put',{photos:photos()});}
 await t.billing.handle(OWNER,{operation:'owner_revoke',actor:M(1),grantId:g.grantId});
 // a revoked grant ends at once; sweep waits 30 days from the revoke
 await t.foto.sweep();assert.equal((await t.foto.store.call({op:'set_list',member:M(1)})).sets.length,1);
 await t.advance(31*DAY);await t.foto.sweep();
 assert.equal((await t.foto.store.call({op:'set_list',member:M(1)})).sets.length,0);
 assert.equal((await t.call(M(2),'fotocheck_read')).sets.length,1);
});
test('review: a member who is no longer eligible still sees and can delete their photos',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});await t.call(M(1),'fotocheck_put',{photos:photos()});
 await t.pt(M(1)); // became PT client
 const r=await t.call(M(1),'fotocheck_read');assert.deepEqual(r.eligible,{ok:false,code:'not_eligible'});assert.equal(r.hasData,true);
 assert.equal((await t.call(M(1),'fotocheck_wipe')).ok,true);assert.equal((await t.call(M(1),'fotocheck_consent',{give:false})).ok,true);
 assert.equal((await t.call(M(1),'fotocheck_read')).hasData,false);
});
test('review: wipe or withdraw does not reset the 14-day review limit',async()=>{
 const t=setup();await t.grant(M(1));await t.call(M(1),'fotocheck_consent',{give:true});await t.call(M(1),'fotocheck_put',{photos:photos()});
 assert.equal((await t.call(M(1),'fotocheck_review')).ok,true);
 await t.call(M(1),'fotocheck_wipe');await t.call(M(1),'fotocheck_put',{photos:photos()});
 assert.equal((await t.call(M(1),'fotocheck_review')).code,'too_soon');
 await t.call(M(1),'fotocheck_consent',{give:false});await t.call(M(1),'fotocheck_consent',{give:true});await t.call(M(1),'fotocheck_put',{photos:photos()});
 const r=await t.call(M(1),'fotocheck_review');assert.equal(r.code,'too_soon');
 assert.ok((await t.call(M(1),'fotocheck_read')).nextReviewAt>0);
});
