'use strict';
require('./parallel_nutrition_v1/offline_guard.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const P=require('./panels.js');
const D=require('./domain.cjs');
const source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
const queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8');
function section(raw,start,end) {
  const a=raw.indexOf(start),b=raw.indexOf(end,a);
  assert.ok(a>=0&&b>a,'actual source function boundaries exist: '+start);
  return raw.slice(a,b);
}
const actual=section(queue,'function acceptRecoveryReadAccess(','globalThis.FMZQueueSession')+
  section(source,'async function refresh(','async function act(');
const base=D.initial('B');
const clone=structuredClone;
function fixture(action='intake') {
  const state=clone(base);
  const v={actor:'syn-intake-readback-member',workspace:'syn-intake-readback-workspace',
    role:'member',version:state.revision,state:D.view(state),
    capabilities:{registration12:false,full_day21:false},durable:false,hosted:false};
  const data=action==='build'?{}:{
    training:clone(state.pair.training.fixture.intake),nutrition:clone(state.pair.nutrition.fixture.intake)};
  if(action==='intake') {
    data.nutrition.favorites={status:'known',value:['beans']};
    data.nutrition.excluded={status:'known',value:['tofu']};
  }
  const next=D.transition(state,{action,data},'member');
  return {v,data,action,after:{...v,version:next.revision,state:D.view(next)},binding:P.intakeBinding(v,7)};
}
function harness(action='intake') {
  const f=fixture(action),fields={favorites:['beans'],excluded:['tofu'],otherInput:'175'},messages=[],calls=[],nodes=new Map();
  let epoch=7,reply={views:[f.after],csrf:'next-csrf'},renders=0,readGate=null,actionFailure=null;
  const node=key=>{if(!nodes.has(key))nodes.set(key,{append(value){this.child=value;}});return nodes.get(key);};
  const ctx=vm.createContext({
    current:f.v,views:[f.v],csrf:'old-csrf',tab:'nutrition',language:0,
    busy:false,pendingRequest:null,FMZPanels:P,FMZDraftQueue:require('./draft_queue.js'),structuredClone,
    uiSessionEpoch:()=>epoch,
    checkUiSession:e=>{if(e!==epoch)throw Object.assign(Error('stale'),{staleSession:true});},
    uiFailureEpoch:(error,e)=>error.staleSession||e!==epoch?null:epoch,
    api:async(name,payload)=>{calls.push({name,payload});if(name==='today'){if(readGate)await readGate;return reply;}
      assert.equal(name,'action');if(actionFailure)throw actionFailure;return {};},
    render:()=>{renders++;fields.favorites=[];fields.excluded=[];fields.otherInput='';},
    message:(...args)=>messages.push(args),error:error=>messages.push([error.message,true]),t:key=>key,$:node,
    document:{documentElement:{},body:{dataset:{}},createElement:()=>({dataset:{}})}
  });
  vm.runInContext(actual,ctx,{filename:'extracted-intake-ui.js'});
  return {...f,ctx,fields,messages,calls,renders:()=>renders,
    reply:value=>{reply=value;},advance:()=>++epoch,
    hold:()=>{let resolve;readGate=new Promise(r=>resolve=r);return resolve;},
    actionFailure:error=>{actionFailure=error;},
    refresh:()=>ctx.refresh({intakeReadback:{binding:f.binding,data:f.data,action:f.action}}),
    submit:()=>ctx.submitRequest({workspace:f.v.workspace,version:f.v.version,
      request_id:'00000000-0000-4000-8000-000000000001',request:{action:f.action,data:f.data}})
  };
}
function retained(h,view=h.v) {
  assert.equal(h.ctx.current,view);
  assert.equal(h.renders(),0);
  assert.equal(h.ctx.csrf,'old-csrf');
  assert.deepEqual(h.fields,{favorites:['beans'],excluded:['tofu'],otherInput:'175'});
}
test('real refresh adopts matching changed preferences only after existing Panels validation',async()=>{
  const h=harness(),before=JSON.stringify(h.v);
  assert.notDeepEqual(h.after.state.pair.nutrition.fixture.intake,h.v.state.pair.nutrition.fixture.intake);
  assert.equal(P.intakeConfirmed(h.binding,h.after,7,h.data,'intake'),true);
  assert.equal(await h.refresh(),undefined);
  assert.equal(h.ctx.current,h.after);assert.equal(h.renders(),1);assert.equal(h.ctx.csrf,'next-csrf');
  assert.equal(JSON.stringify(h.v),before);assert.deepEqual(h.ctx.current.state.active,h.v.state.active);
  assert.deepEqual(h.calls.map(x=>x.name),['today']);
});
for(const [name,mutate] of [
  ['stale revision',v=>{v.version--;}],
  ['wrong favorites',v=>{v.state.pair.nutrition.fixture.intake.favorites.value=['rice'];}],
  ['wrong exclusions',v=>{v.state.pair.nutrition.fixture.intake.excluded.value=[];}],
  ['wrong training source',v=>{v.state.pair.training.fixture.intake.days=['sun'];}],
  ['wrong source revision',v=>{v.state.pair.revision++;}],
  ['wrong source hash',v=>{v.state.sourceHash='0'.repeat(64);}],
  ['wrong history prefix',v=>{v.state.intakeHistory[0].revision++;}],
  ['wrong current history source',v=>{v.state.intakeHistory.at(-1).nutrition.revision++;}],
  ['active plan changed',v=>{v.state.active.version++;}],
  ['prior plan history changed',v=>{v.state.history=[];}],
  ['old review remains',v=>{v.state.review={kind:'joint_plan',member:true};}]
])test('real refresh rejects '+name+' before replacing current or rendering',async()=>{
  const h=harness(),bad=clone(h.after);mutate(bad);h.reply({views:[bad],csrf:'bad-csrf'});
  assert.equal(await h.refresh(),false);retained(h);
});
test('same-version local source change invalidates the captured binding',async()=>{
  const h=harness();h.ctx.current.state.pair.nutrition.fixture.intake.excluded={status:'known',value:['peanut']};
  const raw=JSON.stringify(h.ctx.current);
  assert.equal(await h.refresh(),false);retained(h);assert.equal(JSON.stringify(h.ctx.current),raw);
});
test('old session binding fails closed without rendering the still-current view',async()=>{
  const h=harness();h.advance();
  assert.equal(await h.refresh(),false);retained(h);
});
test('late response after session change cannot replace the new current view',async()=>{
  const h=harness(),release=h.hold(),pending=h.refresh();
  h.advance();const replacement={actor:'new-session-member',workspace:'new-workspace'};h.ctx.current=replacement;
  release();await assert.rejects(pending,/stale/);retained(h,replacement);
});
for(const kind of ['consent','missing','actor','workspace','role'])test('real access handler clears inaccessible '+kind+' editor before intake verification',async()=>{
  const h=harness(),bad=clone(h.after);
  if(kind==='consent')bad.state.consent=false;
  if(kind==='actor')bad.actor='other-member';
  if(kind==='workspace')bad.workspace='other-workspace';
  if(kind==='role')bad.role='trainer';
  h.reply({views:kind==='missing'?[]:[bad],csrf:'access-csrf'});
  assert.equal(await h.refresh(),'access_lost');
  assert.equal(h.renders(),1);assert.notEqual(h.ctx.current,h.v);
  assert.equal(h.ctx.csrf,'access-csrf');assert.deepEqual(h.fields,{favorites:[],excluded:[],otherInput:''});
  if(kind==='consent'){assert.equal(h.ctx.current,bad);assert.equal(h.ctx.current.state.consent,false);}
  else assert.equal(h.ctx.current,null);
  assert.equal(h.messages.at(-1)[0],P.recoveryWords.unavailable[0]);
});
test('real submit routes intake through pre-render readback validation',async()=>{
  const h=harness();
  assert.equal(await h.submit(),'confirmed');assert.equal(h.ctx.current,h.after);assert.equal(h.renders(),1);
  assert.deepEqual(h.calls.map(x=>x.name),['action','today']);
  assert.deepEqual(h.calls[0].payload.request,{action:'intake',data:h.data});
  assert.equal(h.messages.at(-1)[0],P.intakeWords.saved[0]);
});
test('real submit returns unverified and retains selections on wrong preference readback',async()=>{
  const h=harness(),bad=clone(h.after);bad.state.pair.nutrition.fixture.intake.favorites.value=['rice'];
  h.reply({views:[bad],csrf:'bad-csrf'});
  assert.equal(await h.submit(),'unverified');retained(h);
  assert.equal(h.messages.at(-1)[0],P.intakeWords.unverified[0]);
  assert.equal(h.ctx.pendingRequest,null);assert.equal(h.calls.filter(x=>x.name==='action').length,1);
});
test('real submit treats consent loss in readback as auth, never confirmed',async()=>{
  const h=harness(),bad=clone(h.after);bad.state.consent=false;h.reply({views:[bad],csrf:'revoked'});
  assert.equal(await h.submit(),'auth');assert.equal(h.ctx.current.state.consent,false);assert.equal(h.renders(),1);
  assert.ok(!h.messages.some(x=>x[0]===P.intakeWords.saved[0]));
});
for(const reason of ['consent','workspace_denied'])test('real submit revocation catch clears editor for '+reason,async()=>{
  const h=harness();h.actionFailure(Object.assign(Error(reason),{confirmed:true}));
  assert.equal(await h.submit(),'auth');assert.equal(h.ctx.current,null);assert.equal(h.ctx.pendingRequest,null);
  assert.equal(h.renders(),1);assert.deepEqual(h.calls.map(x=>x.name),['action']);
});
test('existing build readback still renders a proposal without changing active plan',async()=>{
  const h=harness('build');
  assert.equal(await h.refresh(),undefined);assert.equal(h.ctx.current,h.after);assert.equal(h.renders(),1);
  assert.equal(h.after.state.review.kind,'joint_plan');assert.equal(h.after.state.review.member,false);
  assert.deepEqual(h.after.state.active,h.v.state.active);assert.deepEqual(h.after.state.history,h.v.state.history);
});
test('real submit keeps build distinct from apply',async()=>{
  const h=harness('build');
  assert.equal(await h.submit(),'confirmed');assert.equal(h.renders(),1);
  assert.equal(h.calls[0].payload.request.action,'build');assert.equal(h.messages.at(-1)[0],P.intakeWords.built[0]);
  assert.deepEqual(h.after.state.active,h.v.state.active);
});
test('wrong build source does not replace view or wipe selections',async()=>{
  const h=harness('build'),bad=clone(h.after);bad.state.review.source='0'.repeat(64);
  h.reply({views:[bad],csrf:'bad-csrf'});assert.equal(await h.refresh(),false);retained(h);
});

