'use strict';
// Existing pure domain/queue contracts only; no HTTP/Auth/PG or fixture server.
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('./domain.cjs'),R=require('./registration12.cjs'),W=require('./workout12.cjs');
const Q=require('./draft_queue.js'),Review=require('./draft_review.js'),P=require('./panels.js');
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const step=(s,action,data={},role='member')=>D.transition(s,{action,data},role);
const view=s=>({actor:id(1),workspace:id(10),role:'member',version:s.revision,
 state:D.view(s),capabilities:{registration12:false,full_day21:false}});
const recovery=s=>{const r=s.recovery.rows.at(-1);return step(s,'recovery',{id:r.id,version:r.version,value:6});};

for(const route of ['A','B'])test(`${route}: source correction invalidates approval; restore is a newly approved version`,()=>{
 let state=recovery(D.initial(route));const original=structuredClone(state.active);
 state=step(state,'confirm');if(route==='A')state=step(state,'approve',{},'trainer');
 const row=state.recovery.rows.at(-1);
 state=step(state,'recovery',{id:row.id,version:row.version,value:5});
 assert.deepEqual(state.active,original);
 assert.throws(()=>step(state,'apply'),/approvals|version_conflict/);
 state=step(state,'confirm');if(route==='A')state=step(state,'approve',{},'trainer');
 state=step(state,'apply');
 assert.throws(()=>step(state,'restore',{version:1}),/restore_source/);
 state=step(state,'edit',{domain:'time',value:'20:00'});
 state=step(state,'confirm');if(route==='A')state=step(state,'approve',{},'trainer');
 state=step(state,'apply');const history=structuredClone(state.history);
 state=step(state,'restore',{version:2});
 assert.deepEqual(state.history,history);assert.equal(state.active.version,3);
 assert.throws(()=>step(state,'apply'),/approvals/);
 state=step(state,'confirm');if(route==='A')state=step(state,'approve',{},'trainer');
 state=step(state,'apply');assert.equal(state.active.version,4);
 assert.deepEqual(state.history.slice(0,3),history);assert.equal(state.history.at(-1).restores,2);
});

test('meal proposal is not applied training/nutrition and consent withdrawal retains original history',()=>{
 let s=D.initial('B');const active=structuredClone(s.active),history=structuredClone(s.history);
 s=step(s,'edit',{domain:'nutrition_moment',value:'20:00'});
 assert.deepEqual(s.active,active);assert.equal(s.review.target.nutrition.meals[0].moment,'20:00');
 s=step(s,'confirm');assert.deepEqual(s.active,active);
 s=step(s,'revoke');assert.throws(()=>step(s,'apply'),/consent/);
 assert.deepEqual(s.history,history);assert.deepEqual(D.view(s).active,active);
});

test('new health followed by reported recovery does not enable physical plan application',()=>{
 let s=step(recovery(D.initial('A')),'confirm');s=step(s,'approve',{},'trainer');
 s=step(s,'health',{value:'current'});s=step(s,'health',{value:'reported_resolved'});
 assert.equal(s.healthLatch,true);assert.equal(s.review,null);
 assert.throws(()=>step(s,'build'),/safety/);assert.throws(()=>step(s,'apply'));
 assert.equal(s.history.length,1);
});

test('queued recovery remains bound to account/workspace and cannot become a plan apply request',async()=>{
 const s=D.initial('B'),v=view(s),row=s.recovery.rows.at(-1);
 const request={workspace:v.workspace,request_id:id(20),version:v.version,
  request:{action:'recovery',data:{id:row.id,version:row.version,value:0}}};
 // Zero is a valid transport value; semantic metric bounds remain the domain's job.
 const envelope=await Q.create(v,request);assert.equal(await Q.inspect(envelope,v),'pending');
 await assert.rejects(Q.inspect(envelope,{...v,actor:id(2)}));
 await assert.rejects(Q.inspect(envelope,{...v,workspace:id(11)}));
 await assert.rejects(Q.checked({...envelope,payload:{...request,request:{action:'apply',data:{}}}}));
 const revoked=view(step(s,'revoke'));assert.equal(await Q.inspect(envelope,revoked),'consent');
 assert.equal(envelope.payload.request_id,id(20));assert.equal(envelope.payload.request.data.value,0);
});

test('new GET alone never proves old POST rejected; only exact confirmed conflict permits rebase',async()=>{
 const s=D.initial('B'),v=view(s),row=s.recovery.rows.find(r=>r.metric==='sleep');
 const envelope=await Q.create(v,{workspace:v.workspace,request_id:id(20),version:v.version,
  request:{action:'recovery',data:{id:row.id,version:row.version,value:400}}});
 const newer=view(step(s,'recovery',{id:row.id,version:row.version,value:410}));
 assert.equal(await Q.inspect(envelope,newer),'changed');
 for(const error of [Error('network'),Object.assign(Error('version_conflict'),{confirmed:false}),
  Object.assign(Error('consent'),{confirmed:true})])assert.equal(await Review.conflict(envelope,error),null);
 await assert.rejects(Review.compare(envelope,newer,{}),/unconfirmed/);
 const grant=await Review.conflict(envelope,Object.assign(Error('version_conflict'),{confirmed:true}));
 const plan=await Review.compare(envelope,newer,grant);
 assert.equal(plan.stored,410);assert.equal(plan.draft,400);
 const rebased=await Review.rebase(plan,newer,id(21));
 assert.equal(rebased.payload.request_id,id(21));assert.equal(rebased.payload.version,newer.version);
 assert.equal(envelope.payload.version,v.version);assert.equal(envelope.payload.request_id,id(20));
 await assert.rejects(Review.rebase(plan,{...newer,actor:id(2)},id(22)));
});

test('historical workout completion stays separate from current plan proposal and frozen snapshot',()=>{
 let historical=W.transition(R.initial(),{action:'start12',data:{}});
 const original=structuredClone(historical.original),input=W.view(historical).draft;
 for(const set of input.sets)set.completed=false;
 Object.assign(input.sets[0],{completed:true,reps:0,rir:0,rpe:null});input.sets[0].load.value=0;
 historical=W.transition(historical,{action:'register12',data:{input}});
 const current=step(D.initial('B'),'edit',{domain:'nutrition_moment',value:'20:00'});
 const before=JSON.stringify(current);
 historical=W.transition(historical,{action:'finish12',data:{}});
 assert.equal(JSON.stringify(current),before);assert.deepEqual(historical.original,original);
 const v=W.view(historical);assert.equal(v.session12.closures[0].completed,1);
 assert.equal(v.session12.closures[0].physical_advice_authorized,false);
 const h={actor:id(1),workspace:id(12),version:historical.revision,role:'member',state:v,
  capabilities:{registration12:true,journey12:true,full_day21:false}};
 assert.equal(P.historyDetail(h,1,1).ok,true);
 historical=W.transition(historical,{action:'revoke',data:{}});
 assert.equal(P.historyDetail({...h,version:historical.revision,state:W.view(historical)},1,1).ok,true);
 assert.throws(()=>W.transition(historical,{action:'start12',data:{}}),/consent/);
});

test('workout/approval commands never become automatically synchronized offline drafts',async()=>{
 let s=W.transition(R.initial(),{action:'start12',data:{}});
 const v={actor:id(1),workspace:id(12),version:s.revision,role:'member',state:W.view(s),
  capabilities:{registration12:true,journey12:true,full_day21:false}};
 for(const action of ['start12','finish12','confirm','approve','apply','restore','revoke']){
  await assert.rejects(Q.create(v,{workspace:v.workspace,request_id:id(20),version:v.version,
   request:{action,data:{}}}));
 }
});
