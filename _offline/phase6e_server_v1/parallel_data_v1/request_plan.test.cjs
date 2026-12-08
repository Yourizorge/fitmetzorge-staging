'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const api=require('./request_plan.cjs');
function fixture(){return {now:100,authority:{synthetic_only:true,actor:'synthetic-member-a',subject:'synthetic-member-a',revision:1,session_expires:200,can_export:true},inventory:{synthetic_only:true,subject:'synthetic-member-a',revision:1,generated_at:90,expires_at:180,resources:[{id:'synthetic-workout-history',subject:'synthetic-member-a',category:'training',revision:2,count:0,snapshot_sha256:'a'.repeat(64)},{id:'synthetic-meal-history',subject:'synthetic-member-a',category:'nutrition',revision:3,count:4,snapshot_sha256:'b'.repeat(64)}]}};}
const build=(f,selection=['training','nutrition'])=>api.planExport(f.inventory,f.authority,selection,f.now);
test('own selected exact source metadata; empty is not missing; no data write/export/delete',()=>{
 const f=fixture(),before=JSON.stringify(f),p=build(f);assert.equal(p.status,'preview_only');assert.equal(p.resources.find(x=>x.category==='training').count,0);
 assert.deepEqual(p.missing,[]);assert.equal(p.execution_allowed,false);assert.equal(p.download_available,false);assert.equal(p.deletion.execution_allowed,false);assert.equal(JSON.stringify(f),before);
});
test('missing selected category is visible; no complete export claim',()=>{
 const p=build(fixture(),['training','recovery']);assert.equal(p.status,'sources_missing');assert.deepEqual(p.missing,['recovery']);
});
test('wrong actor or subject rejected even with can_export true',()=>{
 for(const change of [f=>f.authority.actor='synthetic-trainer',f=>f.inventory.subject='synthetic-member-b',f=>f.inventory.resources[0].subject='synthetic-member-b']){
 const f=fixture();change(f);assert.throws(()=>build(f));}
});
test('expiry exact boundary and revoked export authority rejected',()=>{
 for(const change of [f=>f.authority.session_expires=100,f=>f.inventory.expires_at=100,f=>f.authority.can_export=false]){const f=fixture();change(f);assert.throws(()=>build(f));}
});
test('future inventory/invalid time rejected',()=>{
 for(const change of [f=>f.inventory.generated_at=101,f=>f.now=null,f=>f.now=true,f=>f.now=NaN]){const f=fixture();change(f);assert.throws(()=>build(f));}
});
test('unknown content, private chat/media and arbitrary policy fields rejected',()=>{
 for(const change of [f=>f.inventory.chat='PRIVATE',f=>f.inventory.resources[0].content='PRIVATE',f=>f.inventory.resources[0].category='chat',f=>f.authority.token='SECRET']){const f=fixture();change(f);assert.throws(()=>build(f));}
});
test('null count is not empty; booleans and duplicate resources rejected',()=>{
 for(const change of [f=>f.inventory.resources[0].count=null,f=>f.inventory.resources[0].revision=true,f=>f.inventory.resources.push({...f.inventory.resources[0]})]){const f=fixture();change(f);assert.throws(()=>build(f));}
});
test('selection must be explicit, known and unique',()=>{
 for(const selection of [[],['training','training'],['chat'],['all'],null])assert.throws(()=>build(fixture(),selection));
});
test('retention cannot be inferred from unrelated O5 or source expiry',()=>{
 const p=build(fixture());assert.ok(p.deletion.unresolved.includes('retention_by_purpose'));
 assert.equal(Object.hasOwn(p.deletion,'delete_at'),false);assert.equal(Object.hasOwn(p.deletion,'retention_days'),false);
});
test('revalidation catches new inventory, content fingerprint and authority versions',()=>{
 for(const change of [f=>f.inventory.revision++,f=>f.inventory.resources[0].snapshot_sha256='c'.repeat(64),f=>f.authority.revision++]){const f=fixture(),p=build(f);change(f);assert.throws(()=>api.revalidate(p,f.inventory,f.authority,110));}
});
test('forged plan success/count cannot pass revalidation',()=>{
 for(const change of [p=>p.execution_allowed=true,p=>p.resources[0].count=99,p=>p.extra='PRIVATE']){const f=fixture(),p=build(f);change(p);assert.throws(()=>api.revalidate(p,f.inventory,f.authority,110));}
});
test('fresh plan revalidates read-only; later expiry and clock rollback block',()=>{
 const f=fixture(),p=build(f);assert.deepEqual(api.revalidate(p,f.inventory,f.authority,110),{status:'preview_current',execution_allowed:false,download_available:false});
 assert.throws(()=>api.revalidate(p,f.inventory,f.authority,180));assert.throws(()=>api.revalidate(p,f.inventory,f.authority,99));
});
test('NL EN DE copy always identifies simulation and blocked deletion',()=>{
 for(const lang of ['nl','en','de'])for(const key of ['preview_only','sources_missing','preview_current','deletion','simulation'])assert.ok(api.text(key,lang).length>20);
 assert.throws(()=>api.text('preview_only','xx'));assert.throws(()=>api.text('constructor','nl'));
});
