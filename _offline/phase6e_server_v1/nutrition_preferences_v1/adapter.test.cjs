'use strict';
require('../parallel_nutrition_v1/offline_guard.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const D=require('../domain.cjs');
const N=require('../../../nutrition-rules-demo/model.js');
const A=require('./adapter.cjs');
const base=D.initial('B');
const clone=structuredClone;
function context(state=base) {
  return {view:{actor:'syn-preferences-member',workspace:'syn-preferences-workspace',role:'member',
    version:state.revision,state:D.view(clone(state)),capabilities:{registration12:false,full_day21:false},
    hosted:false,durable:false},session:'syn-preferences-server-session'};
}
function input(ctx,selection={favorites:['rice'],excluded:['tofu']}) {
  const b=A.bind(ctx);assert.equal(b.ok,true,JSON.stringify(b));
  return {actor:ctx.view.actor,workspace:ctx.view.workspace,session:ctx.session,binding:b.binding,selection:clone(selection)};
}
function rejected(result,reason) {
  assert.equal(result.ok,false);
  if(reason)assert.equal(result.reason,reason);
  assert.deepEqual(Object.keys(result).sort(),['label','ok','reason']);
  assert.equal(typeof result.label,'string');
}
function freeze(value) {
  if(value&&typeof value==='object'){Object.freeze(value);for(const v of Object.values(value))freeze(v);}
  return value;
}
test('bind exposes only bounded catalog identities/names and exact original preference states',()=>{
  const ctx=context(),before=clone(ctx),r=A.bind(ctx);
  assert.equal(r.ok,true);assert.equal(r.synthetic_only,true);
  assert.deepEqual(r.current,{favorites:{status:'not_applicable',value:null},excluded:{status:'not_applicable',value:null}});
  assert.equal(r.foods.length,base.pair.nutrition.fixture.catalog.foods.length);
  for(const row of r.foods){
    assert.deepEqual(Object.keys(row).sort(),['id','name','version']);
    assert.equal(row.name.length,3);assert.ok(row.name.every(x=>typeof x==='string'));
    assert.equal(row.version,1);
  }
  assert.deepEqual(Object.keys(r.binding).sort(),['actor','catalogHash','catalogId','catalogVersion','session','sourceHash','viewVersion','workspace']);
  assert.deepEqual(ctx,before);
});
test('in-process and JSON-transported views have identical source bindings',()=>{
  const ctx=context();assert.deepEqual(A.bind(ctx),A.bind(JSON.parse(JSON.stringify(ctx))));
});
test('bind outputs are detached from inputs and each other',()=>{
  const ctx=context(),first=A.bind(ctx);
  first.foods[0].name[0]='changed';first.current.favorites.value=['rice'];first.binding.actor='foreign';
  assert.deepEqual(A.bind(ctx),A.bind(context()));
});
for(const selection of [
  {favorites:['rice'],excluded:['tofu']},
  {favorites:['beans'],excluded:[]},
  {favorites:['lentils'],excluded:[]},
  {favorites:['beans','rice'],excluded:['peanut','tofu']},
  {favorites:[],excluded:['peanut']},
  {favorites:[],excluded:[]}
])test('prepare accepts frozen valid preferences '+JSON.stringify(selection),()=>{
  const ctx=freeze(context()),request=freeze(input(ctx,selection));
  const result=A.prepare(ctx,request);
  assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.request.action,'intake');
  assert.deepEqual(result.binding,request.binding);
  assert.deepEqual(result.request.data.training,ctx.view.state.pair.training.fixture.intake);
  const expected=clone(ctx.view.state.pair.nutrition.fixture.intake);
  for(const key of ['favorites','excluded'])expected[key]={status:'known',value:selection[key]};
  assert.deepEqual(result.request.data.nutrition,expected);
  assert.deepEqual(A.prepare(ctx,request),result);
});
test('prepare detaches payloads and preserves selection order without mutation',()=>{
  const ctx=context(),arg=input(ctx,{favorites:['beans','rice'],excluded:['tofu','peanut']});
  const old=clone(ctx),oldArg=clone(arg),r=A.prepare(ctx,arg);
  assert.equal(r.ok,true);assert.deepEqual(r.request.data.nutrition.favorites.value,['beans','rice']);
  r.request.data.training.days.push('invalid');r.request.data.nutrition.favorites.value.pop();
  assert.deepEqual(ctx,old);assert.deepEqual(arg,oldArg);
});
test('explicit empty differs from not applicable; repeated exact known-empty save is unchanged',()=>{
  const ctx=context(),r=A.prepare(ctx,input(ctx,{favorites:[],excluded:[]}));
  assert.equal(r.ok,true);const next=D.transition(base,r.request,'member');
  const after=context(next);
  assert.deepEqual(A.bind(after).current,{favorites:{status:'known',value:[]},excluded:{status:'known',value:[]}});
  rejected(A.prepare(after,input(after,{favorites:[],excluded:[]})),'unchanged');
});
for(const [name,selection,reason] of [
  ['opposite favorite/exclusion',{favorites:['rice'],excluded:['rice']},'conflict'],
  ['potato catalog product absent from eligible recipes',{favorites:['potato'],excluded:[]},'blocked'],
  ['all recipes excluded',{favorites:[],excluded:['rice']},'blocked'],
  ['all proteins excluded',{favorites:[],excluded:['beans','lentils','tofu','peanut']},'blocked'],
  ['existing target bounds forbid peanut recipe',{favorites:['peanut'],excluded:[]},'blocked']
])test(name,()=>{
  const ctx=context(),old=clone(ctx),arg=input(ctx,selection),oldArg=clone(arg);
  rejected(A.prepare(ctx,arg),reason);assert.deepEqual(ctx,old);assert.deepEqual(arg,oldArg);
});
test('potato rejection comes from frozen context, not a new adapter restriction',()=>{
  const ctx=context();assert.ok(A.bind(ctx).foods.some(f=>f.id==='potato'));
  const i=clone(base.pair.nutrition.fixture.intake);i.favorites={status:'known',value:['potato']};
  assert.throws(()=>N.context(i,base.pair.nutrition.fixture.catalog,base.clock),/preference_unavailable/);
});
for(const [allergen,food] of [['peanut','peanut'],['soy','tofu']])test('existing '+allergen+' allergy blocks '+food+' favorite',()=>{
  const s=clone(base);s.pair.nutrition.fixture.intake.allergies={status:'known',value:[allergen]};
  const ctx=context(s),arg=input(ctx,{favorites:[food],excluded:[]});
  rejected(A.prepare(ctx,arg),'conflict');
});
for(const key of ['actor','workspace','session'])test('foreign caller '+key+' is rejected without source disclosure',()=>{
  const ctx=context(),arg=input(ctx);arg[key]='foreign-private-value';
  const r=A.prepare(ctx,arg);rejected(r,'actor');assert.ok(!JSON.stringify(r).includes('foreign'));
});
for(const key of ['actor','workspace','session','viewVersion','sourceHash','catalogId','catalogVersion','catalogHash'])test('stale binding '+key,()=>{
  const ctx=context(),arg=input(ctx);arg.binding[key]=typeof arg.binding[key]==='number'?arg.binding[key]+1:'stale';
  rejected(A.prepare(ctx,arg),'stale');
});
for(const [name,mutate] of [
  ['session replacement',c=>{c.session+='-new';}],
  ['actor replacement',c=>{c.view.actor+='-new';}],
  ['workspace replacement',c=>{c.view.workspace+='-new';}],
  ['revision replacement',c=>{c.view.version++;c.view.state.revision++;}],
  ['same-version source change',c=>{c.view.state.pair.nutrition.fixture.intake.excluded={status:'known',value:['tofu']};}],
  ['review changed',c=>{c.view.state.review={kind:'joint_plan',member:false};}],
  ['catalog version changed',c=>{c.view.state.pair.nutrition.fixture.catalog.version++;}],
  ['catalog content changed',c=>{c.view.state.pair.nutrition.fixture.catalog.foods[0].name[0]+=' changed';}]
])test('old binding fails after '+name,()=>{
  const ctx=context(),arg=input(ctx);mutate(ctx);
  // Current server identities must still not make an older binding valid.
  Object.assign(arg,{actor:ctx.view.actor,workspace:ctx.view.workspace,session:ctx.session});
  rejected(A.prepare(ctx,arg),'stale');
});
for(const [name,mutate,reason] of [
  ['trainer',c=>{c.view.role='trainer';},'scope'],
  ['historical workspace',c=>{c.view.capabilities.registration12=true;},'scope'],
  ['missing capability',c=>{delete c.view.capabilities;},'scope'],
  ['route A',c=>{c.view.state.route='A';},'scope'],
  ['hosted',c=>{c.view.hosted=true;},'scope'],
  ['durable',c=>{c.view.durable=true;},'scope'],
  ['not synthetic',c=>{c.view.state.synthetic_only=false;},'scope'],
  ['wrong person',c=>{c.view.state.person='someone-else';},'scope'],
  ['missing session',c=>{delete c.session;},'scope'],
  ['negative clock',c=>{c.view.state.clock=-1;},'scope'],
  ['revision conflict',c=>{c.view.version++;},'scope'],
  ['consent revoked',c=>{c.view.state.consent=false;},'consent'],
  ['consent expiry',c=>{c.view.state.consentExpires=c.view.state.clock;},'consent'],
  ['health latch',c=>{c.view.state.healthLatch=true;},'blocked'],
  ['missing catalog',c=>{delete c.view.state.pair.nutrition.fixture.catalog;},'source_invalid'],
  ['wrong link',c=>{c.view.state.link.nutrition='foreign';},'source_invalid'],
  ['expired recovery',c=>{c.view.state.recovery.sources.expires=c.view.state.clock;},'expired'],
  ['expired nutrition',c=>{c.view.state.pair.nutrition.expires=c.view.state.clock;},'expired'],
  ['future nutrition',c=>{c.view.state.pair.nutrition.at=c.view.state.clock+1;},'expired'],
  ['expired catalog (frozen generic source error)',c=>{c.view.state.pair.nutrition.fixture.catalog.expires=c.view.state.clock;},'source_invalid'],
  ['missing allergy',c=>{c.view.state.pair.nutrition.fixture.intake.allergies={status:'missing',value:null};},'source_invalid'],
  ['missing favorites',c=>{c.view.state.pair.nutrition.fixture.intake.favorites={status:'missing',value:null};},'source_invalid'],
  ['missing excluded',c=>{c.view.state.pair.nutrition.fixture.intake.excluded={status:'missing',value:null};},'source_invalid'],
  ['unknown favorites state',c=>{c.view.state.pair.nutrition.fixture.intake.favorites={status:'unknown',value:null};},'source_invalid'],
  ['conflicting existing preferences',c=>{for(const k of ['favorites','excluded'])c.view.state.pair.nutrition.fixture.intake[k]={status:'known',value:['rice']};},'conflict']
])test('fail closed: '+name,()=>{
  const ctx=context(),arg=input(ctx);mutate(ctx);const before=clone(ctx);
  rejected(A.bind(ctx),reason);rejected(A.prepare(ctx,arg),reason);assert.deepEqual(ctx,before);
});
for(const [name,mutate] of [
  ['additional actor override',x=>{x.user='foreign';}],
  ['additional selection field',x=>{x.selection.allergies=[];}],
  ['missing selection field',x=>{delete x.selection.excluded;}],
  ['null selection',x=>{x.selection=null;}],
  ['nonarray',x=>{x.selection.favorites='rice';}],
  ['null array',x=>{x.selection.excluded=null;}],
  ['alias',x=>{x.selection.favorites=['Rijst'];}],
  ['unknown product',x=>{x.selection.favorites=['unregistered'];}],
  ['duplicate product',x=>{x.selection.favorites=['rice','rice'];}],
  ['number product',x=>{x.selection.favorites=[1];}],
  ['object product',x=>{x.selection.favorites=[{id:'rice'}];}],
  ['sparse array',x=>{x.selection.favorites=new Array(1);}],
  ['oversize array',x=>{x.selection.favorites=new Array(65).fill('rice');}],
  ['decorated array',x=>{x.selection.favorites.extra='rice';}]
])test('reject malformed '+name,()=>{
  const ctx=context(),arg=input(ctx);mutate(arg);const old=clone(arg);
  rejected(A.prepare(ctx,arg),'payload');assert.deepEqual(arg,old);
});
test('invalid inputs never throw or disclose state',()=>{
  for(const ctx of [undefined,null,{}, {view:{}}])rejected(A.bind(ctx),'scope');
  for(const arg of [null,undefined,{},[],{selection:{}}])rejected(A.prepare(context(),arg),'payload');
});
test('binding with extra/missing fields is stale',()=>{
  for(const modify of [b=>{b.extra=1;},b=>{delete b.sourceHash;}]) {
    const ctx=context(),arg=input(ctx);modify(arg.binding);rejected(A.prepare(ctx,arg),'stale');
  }
});
test('existing intake transition saves only preference fields, preserves plan/history/records and invalidates approvals',()=>{
  let s=D.transition(base,{action:'build',data:{}},'member');
  s=D.transition(s,{action:'confirm',data:{}},'member');assert.equal(s.review.member,true);
  const ctx=context(s),old=clone(s),arg=input(ctx),r=A.prepare(ctx,arg);
  assert.equal(r.ok,true);assert.deepEqual(s,old);
  const next=D.transition(s,r.request,'member');
  for(const key of ['active','history','records','recordHistory','preferences','closed','dayClose'])
    assert.deepEqual(next[key],s[key],key+' preserved');
  assert.deepEqual(next.pair.training.fixture.intake,s.pair.training.fixture.intake);
  for(const key of Object.keys(s.pair.nutrition.fixture.intake))
    if(!['favorites','excluded'].includes(key))assert.deepEqual(next.pair.nutrition.fixture.intake[key],s.pair.nutrition.fixture.intake[key],key);
  assert.equal(next.review,null);assert.equal(next.proposal,null);
  assert.equal(next.member,false);assert.equal(next.trainer,false);assert.equal(next.status,'reassess');
  assert.equal(next.revision,s.revision+1);assert.equal(next.pair.revision,s.pair.revision+1);
  assert.equal(next.intakeHistory.length,s.intakeHistory.length+1);
  assert.deepEqual(next.intakeHistory.slice(0,-1),s.intakeHistory);
  assert.deepEqual(next.intakeHistory.at(-1),next.pair);assert.notEqual(next.sourceHash,s.sourceHash);
  assert.equal(A.bind(context(next)).ok,true);
  assert.deepEqual(A.bind(context(next)).current,{favorites:{status:'known',value:['rice']},excluded:{status:'known',value:['tofu']}});
  rejected(A.prepare(context(next),arg),'stale');
});
test('same explicit preferences are unchanged after saved readback',()=>{
  const ctx=context(),r=A.prepare(ctx,input(ctx)),next=D.transition(base,r.request,'member');
  const after=context(next);rejected(A.prepare(after,input(after)),'unchanged');
});
for(const lang of ['nl','en','de'])test('localized safe labels for '+lang,()=>{
  const ctx=context();ctx.view.state.preferences.language=lang;
  const r=A.bind(ctx);assert.equal(r.label,A.label('ok',lang));
  const p=A.prepare(ctx,input(ctx,{favorites:['rice'],excluded:['rice']}));
  rejected(p,'conflict');assert.equal(p.label,A.label('conflict',lang));
});

