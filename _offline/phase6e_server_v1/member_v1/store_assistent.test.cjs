'use strict';
// PT-assistent (2026-12-22): concepts for Youri live in the member document, behind exact() checks.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs');
const A='19000000-0000-4000-8000-000000000001';
const CONSENT={version:'2026-12-20',at:Date.UTC(2026,11,1),photos:false};
const AT=Date.UTC(2026,11,22,12);
const draft=(x={})=>({id:'d1',key:'week:2026-W51',kind:'checkin',at:AT,week:'2026-W51',lang:'nl',summary:'Samenvatting.',message:'Hoi! Goed bezig.',msg:'open',adjust:[],...x});
const adj={soort:'licht',kind:'adjust_training',data:{plan:{id:'bs-licht-x'},explanation:'Lichter.',texts:{nl:'Lichter.',en:'Lighter.',de:'Leichter.'},bijsturen:'licht',basis:'own-t1'},state:'open'};

test('pt_draft_put: exact shape, known kinds, valid key, limits',()=>{
 const ok=m=>{S.check(m);return true;},bad=m=>assert.throws(()=>S.check(m),/mutation_invalid/);
 assert.ok(ok({op:'pt_draft_put',record:draft()}));
 assert.ok(ok({op:'pt_draft_put',record:draft({kind:'chat',key:'chat:m1-2',week:null,message:null,msg:'none',adjust:[adj]})}));
 bad({op:'pt_draft_put',record:{...draft(),extra:1}});
 bad({op:'pt_draft_put',record:draft({kind:'iets'})});
 bad({op:'pt_draft_put',record:draft({key:'week 51'})});
 bad({op:'pt_draft_put',record:draft({message:'x'.repeat(1001)})});
 bad({op:'pt_draft_put',record:draft({summary:'x'.repeat(901)})});
 bad({op:'pt_draft_put',record:draft({msg:'sent'})}); // a new concept is open (or has no message)
 bad({op:'pt_draft_put',record:draft({message:null,msg:'open'})});
 bad({op:'pt_draft_put',record:draft({adjust:[adj,adj,adj]})});
 bad({op:'pt_draft_put',record:draft({adjust:[{...adj,kind:'training'}]})});
 bad({op:'pt_draft_put',record:draft({adjust:[{...adj,state:'accepted'}]})});
 bad({op:'pt_draft_put',record:draft({lang:'fr'})});
 assert.ok(ok({op:'pt_draft_state',id:'d1',part:'msg',index:null,from:'open',to:'sent'}));
 assert.ok(ok({op:'pt_draft_state',id:'d1',part:'adjust',index:1,from:'open',to:'accepted'}));
 bad({op:'pt_draft_state',id:'d1',part:'msg',index:0,from:'open',to:'sent'});
 bad({op:'pt_draft_state',id:'d1',part:'adjust',index:null,from:'open',to:'accepted'});
 bad({op:'pt_draft_state',id:'d1',part:'msg',index:null,from:'open',to:'accepted'});
 assert.ok(ok({op:'youri_cost',month:'2026-12',micro:12000}));
 bad({op:'youri_cost',month:'2026-13',micro:1});bad({op:'youri_cost',month:'2026-12',micro:-1});
});

test('apply: one concept per key, states move only from the expected state, cost is kept',async()=>{
 const store=S.memory();
 await store.apply(A,0,[{op:'ai_consent',consent:CONSENT}]);
 await store.apply(A,1,[{op:'pt_draft_put',record:draft({adjust:[adj]})},{op:'youri_cost',month:'2026-12',micro:500}]);
 let d=await store.load(A);
 assert.equal(d.assistent.drafts.length,1);assert.deepEqual(d.youriCost,{month:'2026-12',micro:500});
 await assert.rejects(store.apply(A,d.revision,[{op:'pt_draft_put',record:draft({id:'d2'})}]),/store_conflict/); // same key
 await assert.rejects(store.apply(A,d.revision,[{op:'pt_draft_put',record:draft({key:'week:2026-W52'})}]),/store_conflict/); // same id
 await store.apply(A,d.revision,[{op:'pt_draft_state',id:'d1',part:'msg',index:null,from:'open',to:'sent'},{op:'pt_draft_state',id:'d1',part:'adjust',index:0,from:'open',to:'accepted'}]);
 d=await store.load(A);
 assert.equal(d.assistent.drafts[0].msg,'sent');assert.equal(d.assistent.drafts[0].adjust[0].state,'accepted');
 await assert.rejects(store.apply(A,d.revision,[{op:'pt_draft_state',id:'d1',part:'msg',index:null,from:'open',to:'discarded'}]),/store_conflict/);
 await assert.rejects(store.apply(A,d.revision,[{op:'pt_draft_state',id:'nope',part:'msg',index:null,from:'open',to:'sent'}]),/store_conflict/);
});

test('at most 30 concepts: the oldest handled ones go first',async()=>{
 const store=S.memory();
 await store.apply(A,0,[{op:'ai_consent',consent:CONSENT}]);
 for(let i=0;i<31;i++){const d=await store.load(A);
  await store.apply(A,d.revision,[{op:'pt_draft_put',record:draft({id:'d'+i,key:'chat:m'+i,kind:'chat',week:null})},...(i===3?[{op:'pt_draft_state',id:'d3',part:'msg',index:null,from:'open',to:'sent'}]:[])]);}
 const d=await store.load(A);
 assert.equal(d.assistent.drafts.length,30);assert.ok(!d.assistent.drafts.some(x=>x.id==='d3'));assert.ok(d.assistent.drafts.some(x=>x.id==='d0'));
});

test('consent withdrawn: every concept is gone (the month cost stays)',async()=>{
 const store=S.memory();
 await store.apply(A,0,[{op:'ai_consent',consent:CONSENT},{op:'pt_draft_put',record:draft()},{op:'youri_cost',month:'2026-12',micro:9}]);
 await store.apply(A,1,[{op:'ai_consent',consent:null}]);
 const d=await store.load(A);
 assert.deepEqual(d.assistent.drafts,[]);assert.deepEqual(d.youriCost,{month:'2026-12',micro:9});
 // without consent a concept cannot be written at all
 await assert.rejects(store.apply(A,d.revision,[{op:'pt_draft_put',record:draft()}]),/store_conflict/);
});

test('youri_cost adds up within a month and starts again in a new month',async()=>{
 const store=S.memory();
 await store.apply(A,0,[{op:'youri_cost',month:'2026-12',micro:100},{op:'youri_cost',month:'2026-12',micro:50}]);
 assert.deepEqual((await store.load(A)).youriCost,{month:'2026-12',micro:150});
 await store.apply(A,1,[{op:'youri_cost',month:'2027-01',micro:7}]);
 assert.deepEqual((await store.load(A)).youriCost,{month:'2027-01',micro:7});
});
