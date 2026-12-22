'use strict';
// Stappen en slaap automatisch: VOORBEREID, niet aan (spec docs/superpowers/specs/2026-12-22-gezondheid-koppeling.md).
// Every steps/sleep day has a source; what the member typed is never overwritten by a link; the server operation is
// behind FMZ_GEZONDHEID_KOPPELING (default off -> refused).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f';
const T=Date.UTC(2026,11,22,11);
function make(koppeling){
 const store=S.memory();
 const svc=Svc.create({store,ownerActor:O,isMember:()=>true,now:()=>T,...(koppeling===undefined?{}:{koppeling})});
 return {store,call:(actor,operation,input={})=>svc.handle(actor,{operation,...input})};
}

test('sources: zelf, apple, google, opdracht',()=>{
 assert.deepEqual(S.SOURCES,['zelf','apple','google','opdracht']);
});

test('the link operation is off by default and refuses',async()=>{
 const {call}=make();
 const r=await call(A,'member_health_sync',{source:'apple',days:[{day:'2026-12-22',steps:9000}]});
 assert.deepEqual(r,{ok:false,code:'koppeling_uit'});
 assert.deepEqual((await call(A,'member_read')).steps,{});
});

test('with the flag on: link values are saved with their source; own values are never overwritten',async()=>{
 const {call}=make(true);
 await call(A,'member_steps',{day:'2026-12-21',steps:5000}); // typed by the member
 let r=await call(A,'member_health_sync',{source:'apple',days:[{day:'2026-12-21',steps:9000,sleep:420},{day:'2026-12-22',steps:3000}]});
 assert.equal(r.ok,true);assert.equal(r.synced,2);assert.equal(r.kept,1);
 assert.deepEqual(r.steps,{'2026-12-21':5000,'2026-12-22':3000});
 assert.deepEqual(r.sleep,{'2026-12-21':420});
 assert.deepEqual(r.bron,{steps:{'2026-12-22':'apple'},sleep:{'2026-12-21':'apple'}});
 // a later link value replaces an earlier link value
 r=await call(A,'member_health_sync',{source:'google',days:[{day:'2026-12-22',steps:6400}]});
 assert.equal(r.steps['2026-12-22'],6400);assert.equal(r.bron.steps['2026-12-22'],'google');
 // the member types the day: it becomes 'zelf' and the link keeps away from it
 await call(A,'member_steps',{day:'2026-12-22',steps:7000});
 r=await call(A,'member_health_sync',{source:'apple',days:[{day:'2026-12-22',steps:12000}]});
 assert.equal(r.steps['2026-12-22'],7000);assert.equal(r.bron.steps['2026-12-22'],undefined);assert.equal(r.kept,1);
 await call(A,'member_sleep',{day:'2026-12-21',minutes:450});
 r=await call(A,'member_read');assert.deepEqual(r.bron.sleep,{});assert.equal(r.sleep['2026-12-21'],450);
});

test('with the flag on: bad input refused (source, future days, older than 14 days, unknown fields, ranges)',async()=>{
 const {call}=make(true);
 for(const input of [{source:'opdracht',days:[{day:'2026-12-22',steps:1}]},{source:'fitbit',days:[{day:'2026-12-22',steps:1}]},
  {source:'apple',days:[{day:'2026-12-23',steps:1}]},{source:'apple',days:[{day:'2026-12-01',steps:1}]},{source:'apple',days:[{day:'2026-12-22',steps:1,water:2}]},
  {source:'apple',days:[{day:'2026-12-22'}]},{source:'apple',days:[{day:'2026-12-22',steps:-1}]},{source:'apple',days:[{day:'2026-12-22',sleep:2000}]},
  {source:'apple',days:[]},{source:'apple',days:Array.from({length:15},()=>({day:'2026-12-22',steps:1}))}])
  assert.equal((await call(A,'member_health_sync',input)).code,'request_invalid',JSON.stringify(input));
});

test('store: health_put shape and sources',()=>{
 S.check({op:'health_put',kind:'steps',day:'2026-12-22',value:100,source:'opdracht'});
 assert.throws(()=>S.check({op:'health_put',kind:'steps',day:'2026-12-22',value:100,source:'zelf'}));
 assert.throws(()=>S.check({op:'health_put',kind:'water',day:'2026-12-22',value:100,source:'apple'}));
 const doc=S.apply(S.empty(),A,[{op:'health_put',kind:'steps',day:'2026-12-22',value:100,source:'opdracht'}]);
 assert.deepEqual(doc.bron,{steps:{'2026-12-22':'opdracht'}});
});
