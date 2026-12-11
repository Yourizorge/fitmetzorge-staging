'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),M=require('./meal_moment_preview.cjs'),R=require('./decision_review.js');
const wire=x=>JSON.parse(JSON.stringify(x));
function setup(name,action){
 const model=M.createModel('cohesion'),go=(who,a,data={})=>{const v=model.view(who),p={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:a,data}};model.execute(who,p);return p;};
 if(name==='coach1')go('trainee1','confirm');
 const before=wire(model.view(name)),b=R.binding(before,action,7),payload={workspace:before.workspace,version:before.version,request_id:crypto.randomUUID(),request:{action,data:{}}};
 return {model,go,b,before,payload,run(){assert.ok(b);assert.equal(R.request(b,payload),true);model.execute(name,payload);return wire(model.view(name));}};
}
for(const [name,action]of [['notice1','confirm'],['notice1','reject'],['trainee1','confirm'],['trainee1','reject'],['coach1','approve'],['coach1','block']])test('original synthetic domain matches exact decision readback: '+name+'/'+action,async()=>{
 const f=setup(name,action),after=f.run();assert.equal(await R.confirmed(f.b,after,7),true);
 assert.deepEqual(after.state.active,f.before.state.active);if(after.state.history)assert.deepEqual(after.state.history,f.before.state.history);
 assert.equal(after.version,f.before.version+1);assert.equal(R.current(f.b,after,7),false);
});
for(const mutate of ['actor','workspace','role','version','epoch','active','review_target','review_approval','history','records','audit','source','consent','health','notices','reminders','capabilities','extra'])test('wrong readback never claims confirmation: '+mutate,async()=>{
 const f=setup('notice1','confirm'),v=f.run();
 ({actor:()=>v.actor='other',workspace:()=>v.workspace='other',role:()=>v.role='trainer',version:()=>v.version++,epoch:()=>{},active:()=>v.state.active.version++,review_target:()=>v.state.review.target.cadence.at='23:59',review_approval:()=>v.state.review.member=false,history:()=>v.state.history=[],records:()=>v.state.records=[],audit:()=>v.state.audit.pop(),source:()=>v.state.sourceHash='0'.repeat(64),consent:()=>v.state.consent=false,health:()=>v.state.healthLatch=true,notices:()=>v.notices.pop(),reminders:()=>v.reminders=null,capabilities:()=>v.capabilities.full_day21=true,extra:()=>v.unexpected=true})[mutate]();
 assert.equal(await R.confirmed(f.b,v,mutate==='epoch'?8:7),false);
});
test('role and approval prerequisites fail before request',()=>{
 const m=M.createModel('cohesion'),member=wire(m.view('trainee1')),trainer=wire(m.view('coach1'));
 for(const a of ['approve','block'])assert.equal(R.binding(member,a,1),null);
 for(const a of ['confirm','reject','approve'])assert.equal(R.binding(trainer,a,1),null);
 const f=setup('notice1','confirm');f.run();assert.equal(R.binding(wire(f.model.view('notice1')),'confirm',7),null);
});
test('unbound sources, safety, stale and package21 denied',()=>{
 for(const mutate of [v=>v.state.consent=false,v=>v.state.healthLatch=true,v=>v.state.review.source='0'.repeat(64),v=>v.state.review.base++,v=>v.state.pair.link.expires=v.state.clock,v=>v.capabilities.full_day21=true,v=>v.capabilities.registration12=true]){
  const f=setup('notice1','confirm');mutate(f.before);assert.equal(R.binding(f.before,'confirm',7),null);
 }
});
test('same request may replay but action, payload, version or id may not change',()=>{
 const f=setup('notice1','confirm');assert.equal(R.request(f.b,f.payload),true);assert.equal(R.request(f.b,wire(f.payload)),true);
 for(const mutate of [p=>p.request_id=crypto.randomUUID(),p=>p.version++,p=>p.request.action='apply',p=>p.request.data.force=true,p=>p.role='trainer']){
  const p=wire(f.payload);mutate(p);assert.equal(R.request(f.b,p),false);
 }
});
test('before source cannot mutate or migrate to another epoch',()=>{
 const f=setup('notice1','confirm');assert.equal(R.current(f.b,f.before,7),true);assert.equal(R.current(f.b,f.before,8),false);f.before.state.review.target.cadence.at='23:00';assert.equal(R.current(f.b,f.before,7),false);
});
test('trainer reply may not carry private member source data',async()=>{
 const f=setup('coach1','approve'),v=f.run();v.state.recovery={private:true};assert.equal(await R.confirmed(f.b,v,7),false);
});
test('reject restores original editor source, preserving all history and records',async()=>{
 const m=M.createModel('cohesion');let v=m.view('member'),p={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'edit',data:{domain:'nutrition_moment',value:'08:30'}}};
 // Choose the actual allowed source option rather than invent a time.
 p.request.data.value='20:00';m.execute('member',p);
 v=wire(m.view('member'));const b=R.binding(v,'reject',1),request={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'reject',data:{}}};
 assert.ok(b);assert.ok(R.request(b,request));m.execute('member',request);assert.equal(await R.confirmed(b,wire(m.view('member')),1),true);
});
test('forged outbox transition and request attribution rejected',async()=>{
 for(const mutate of [v=>v.notices.find(n=>n.history.length>1).history.at(-1).request_id=crypto.randomUUID(),v=>v.notices.find(n=>n.status==='declined').status='applied']){
  const f=setup('notice1','reject'),v=f.run();mutate(v);assert.equal(await R.confirmed(f.b,v,7),false);
 }
});

test('complete readback scope cannot add another actor or change a sibling workout',()=>{
 const f=setup('notice1','confirm'),before=wire(f.model.views('notice1'));f.run();const after=wire(f.model.views('notice1'));
 assert.equal(R.scope(before,after,f.b),true);assert.equal(R.scope(before,[...after].reverse(),f.b),true);
 for(const change of [v=>v.push({...v[0],actor:'other',workspace:'foreign'}),v=>v[1].actor='other',v=>v[1].version++,v=>v.push(v[0]),v=>v.pop(),v=>v[1].role='trainer']){
  const bad=wire(after);change(bad);assert.equal(R.scope(before,bad,f.b),false);
 }
});

test('accepted intake with 75.5 kg preserves decimal through build and confirmation',async()=>{
 const model=M.createModel('cohesion');
 const go=(action,data={})=>{const v=model.view('member'),p={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action,data}};model.execute('member',p);return p;};
 const initial=model.view('member'),data={training:wire(initial.state.pair.training.fixture.intake),nutrition:wire(initial.state.pair.nutrition.fixture.intake)};
 data.nutrition.weight.value.value=75.5;go('intake',data);go('build');
 const before=wire(model.view('member')),binding=R.binding(before,'confirm',7),p={workspace:before.workspace,version:before.version,request_id:crypto.randomUUID(),request:{action:'confirm',data:{}}};
 assert.ok(binding);assert.ok(R.request(binding,p));model.execute('member',p);
 const after=wire(model.view('member'));assert.equal(after.state.pair.nutrition.fixture.intake.weight.value.value,75.5);
 assert.equal(await R.confirmed(binding,after,7),true);assert.deepEqual(after.state.active,before.state.active);
});
