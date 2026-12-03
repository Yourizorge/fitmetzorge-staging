'use strict';
// Pure existing domain/model + readback helper. No browser, HTTP, Auth or DB.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const D=require('./domain.cjs'),T=require('../../training-rules-demo/model.js'),H=require('./training_edit_review.js');
const initial=D.initial('B'),view=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',
 // Match the existing server JSON representation (derived undefined fields are
 // omitted on that wire); no HTTP is performed by this pure fixture.
 version:s.revision,state:JSON.parse(JSON.stringify(D.view(s))),capabilities:{full_day21:false}});
const exercise={domain:'training_exercise',session:0,index:0},session={domain:'training_session',session:0};
const go=(s,action,data={})=>D.transition(s,{action,data},'member');
function configured(rir=true,rpe=true){
 let s=D.initial('B'),training=structuredClone(s.pair.training.fixture.intake);
 training.rir=rir;training.rpe=rpe;
 const unused=T.days.find(d=>!training.days.includes(d));if(unused)training.days.push(unused);
 s=go(s,'intake',{training,nutrition:structuredClone(s.pair.nutrition.fixture.intake)});
 return go(go(go(s,'build'),'confirm'),'apply');
}
function fields(b,extra={}){return {exercise:b.row.exercise,sets:String(b.row.sets),reps:String(b.row.reps),
 rest:String(b.row.rest),rir:b.row.rir===null?'':String(b.row.rir),rpe:b.row.rpe===null?'':String(b.row.rpe),...extra};}
function proposal(s=configured(),select=exercise){
 const v=view(s),b=H.binding(v,select,7);assert.ok(b);
 const raw=select.domain==='training_session'?{day:b.days.find(d=>!s.active.training.sessions.some(w=>w.day===d))}:
  fields(b,{rir:'0',rpe:String(b.rule.rpe.max)});
 const data=H.input(b,raw);assert.ok(data);
 const after=view(go(s,'edit',data));return {s,v,b,data,after};
}

test('frozen rules, catalog, safety registry and domain pins unchanged',()=>{
 const pins={
  '../../training-rules-demo/model.js':'ca345fa6f73d215cd625a0534ddee101ea85196486937b3a4e1782dd2814c736',
  '../../training-rules-demo/catalog.js':'450c25900acb8fe7594e2d02ace169d46f527065a73a4b50777d85540b633ee3',
  '../../independent-intake-demo/data.js':'c757bfffde8d88644c5dd9730028cda86acb8edcba3b9bc9ae8db63e8fb2f9bc',
  '../../coach-review-demo/catalog.js':'e5c30f57e88edcb3b4e8205dbfd8b90ca0397e2bb9117fc4db348bbc1fe83479',
  './domain.cjs':'cc9647a2beab3fdf8c0fa9e25746a70e93ee2a4f91f8d56930d1c183d08ddd11'};
 for(const [p,hash]of Object.entries(pins))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,p))).digest('hex'),hash);
});
for(const select of [exercise,session])test(select.domain+' accepted existing domain target, no active-plan apply',async()=>{
 const {v,b,data,after}=proposal(configured(),select);
 assert.equal(await H.confirmed(b,after,7,data),true);
 for(const k of ['active','history','records','recordHistory','completion','closed','dayClose','dayHistory'])assert.deepEqual(after.state[k],v.state[k]);
 assert.equal(after.state.review.member,false);assert.equal(after.state.review.trainer,false);
 assert.deepEqual(after.state.review.target.nutrition,(v.state.review?.target||v.state.active).nutrition);
});
test('editing confirmed draft resets approvals and retains other draft fields',async()=>{
 const p=proposal();let s=go(go(p.s,'edit',p.data),'confirm');
 const v=view(s),b=H.binding(v,session,7),day=b.days.find(d=>!s.review.target.training.sessions.some(w=>w.day===d));
 const data=H.input(b,{day}),after=view(go(s,'edit',data));
 assert.equal(await H.confirmed(b,after,7,data),true);assert.equal(after.state.review.member,false);
 assert.deepEqual(after.state.review.target.training.sessions[0].exercises,s.review.target.training.sessions[0].exercises);
 assert.deepEqual(after.state.active,s.active);
});
for(const [rir,rpe]of [[false,false],[true,false],[false,true],[true,true]])test('independent RIR/RPE null and zero '+rir+'/'+rpe,async()=>{
 const s=configured(rir,rpe),b=H.binding(view(s),exercise,7);
 const data=H.input(b,fields(b,{rir:rir?'0':'',rpe:rpe?String(b.rule.rpe.max):''}));assert.ok(data);
 assert.equal(data.value.rir,rir?0:null);assert.equal(data.value.rpe,rpe?b.rule.rpe.max:null);
 assert.equal(await H.confirmed(b,view(go(s,'edit',data)),7,data),true);
 const wrong=fields(b,{rir:rir?'':'0'});assert.equal(H.input(b,wrong),null);
 assert.equal(H.input(b,fields(b,{rpe:'0'})),null);
});
for(const [field,value]of [['sets',''],['sets',null],['sets',true],['reps',' '],['reps','1.5'],['rest','Infinity'],['rir','NaN'],['rpe',false],['rpe','7.5']])
 test('no missing/invalid numeric coercion '+field+'/'+String(value),()=>{
  const b=H.binding(view(configured()),exercise,7);assert.equal(H.input(b,fields(b,{[field]:value})),null);
 });
test('catalog eligibility and source bounds enforced by existing model',async()=>{
 const s=configured(),b=H.binding(view(s),exercise,7);
 for(const choice of b.choices){
  const data=H.input(b,fields(b,{exercise:choice.id}));assert.ok(data);
  assert.equal(await H.confirmed(b,view(go(s,'edit',data)),7,data),true);
 }
 assert.equal(H.input(b,fields(b,{exercise:'not-in-catalog'})),null);
 for(const key of ['sets','reps','rest'])assert.equal(H.input(b,fields(b,{[key]:String(b.rule[key].max+b.rule[key].step)})),null);
 const day=H.binding(view(s),session,7);
 assert.equal(H.input(day,{day:s.active.training.sessions[1].day}),null);
 assert.equal(H.input(day,{day:'not-a-day'}),null);
});
for(const [name,mutate]of Object.entries({
 role:v=>v.role='trainer',route:v=>v.state.route='A',consent:v=>v.state.consent=false,health:v=>v.state.healthLatch=true,
 day21:v=>v.capabilities.full_day21=true,registration:v=>v.capabilities.registration12=true,version:v=>v.version++,
 actor:v=>v.actor='',workspace:v=>v.workspace='',catalog:v=>v.state.pair.training.fixture.catalog.version++,
 missing:v=>delete v.state.pair.training.fixture.catalog,source:v=>v.state.active.training.source='{}',
 expired:v=>v.state.clock=v.state.pair.training.fixture.catalog.expires,clock:v=>v.state.clock=NaN,
 generation:v=>v.state.sourceGeneration=null
}))test('binding refuses '+name,()=>{
 const v=view(initial);mutate(v);assert.equal(H.binding(v,exercise,7),null);
});
test('opaque immutable binding, exact selection and full refresh/session epoch',()=>{
 const v=view(initial),before=JSON.stringify(v),b=H.binding(v,exercise,7);assert.ok(b);
 assert.equal(H.current(b,v,7),true);assert.equal(H.current(b,v,8),false);
 assert.equal(H.current(structuredClone(b),v,7),false);assert.equal(H.input({},{}),null);
 assert.throws(()=>{b.selection.session=1;},TypeError);
 for(const mutation of [x=>x.actor='other',x=>x.workspace='other',x=>x.state.preferences.theme='dark',x=>x.state.sourceRevision++]){
  const changed=structuredClone(v);mutation(changed);assert.equal(H.current(b,changed,7),false);
 }
 for(const selection of [{domain:'training_session',session:-1},{...exercise,index:99},{...exercise,session:'0'},{...exercise,extra:true}])
  assert.equal(H.binding(v,selection,7),null);
 assert.equal(H.binding(v,exercise,NaN),null);assert.equal(JSON.stringify(v),before);
});
test('unchanged form identifiable without fabricating a saved response',()=>{
 const b=H.binding(view(initial),exercise,7),data=H.input(b,fields(b));assert.ok(data);
 assert.equal(H.changed(b,data),false);assert.equal(H.changed(b,{domain:'other',value:{}}),null);
});
for(const [name,mutate]of Object.entries({
 actor:v=>v.actor='other',workspace:v=>v.workspace='other',version:v=>v.version++,role:v=>v.role='trainer',
 consent:v=>v.state.consent=false,active:v=>v.state.active.version++,history:v=>v.state.history.push({}),
 records:v=>v.state.records[0].revision++,completion:v=>v.state.completion={wrong:true},unknown:v=>v.state.extra=true,
 generation:v=>v.state.sourceGeneration++,source:v=>{v.state.sourceHash='0'.repeat(64);v.state.review.source=v.state.sourceHash;},
 reviewKind:v=>v.state.review.kind='training_session',reviewBase:v=>v.state.review.base++,
 approval:v=>v.state.review.member=true,trainer:v=>v.state.review.trainer=true,
 calories:v=>v.state.review.target.nutrition.total.energy++,otherSession:v=>v.state.review.target.training.sessions.pop(),
 unrequestedReps:v=>v.state.review.target.training.sessions[0].exercises[0].reps++,
 timing:v=>v.state.review.target.training.sessions[0].seconds++,audit:v=>v.state.audit.pop(),
 rowHistory:v=>v.state.review.target.training.sessions[0].exercises[0].history={},
 cadence:v=>v.state.review.target.cadence.at='01:01'
}))test('independent received snapshot rejects '+name,async()=>{
 const {b,data,after}=proposal();mutate(after);assert.equal(await H.confirmed(b,after,7,data),false);
});
test('mismatched payload, epoch, clone binding and incomplete response never confirm',async()=>{
 const {b,data,after}=proposal();assert.equal(await H.confirmed(b,after,8,data),false);
 assert.equal(await H.confirmed(structuredClone(b),after,7,data),false);
 assert.equal(await H.confirmed(b,{},7,data),false);
 const other=structuredClone(data);other.value.index=1;assert.equal(await H.confirmed(b,after,7,other),false);
 assert.equal(await H.confirmed(b,after,7,{domain:'training_session',value:{session:0,day:'mon'}}),false);
});
test('received snapshot copied before crypto awaits; live epoch recheck remains caller duty',async()=>{
 const {b,data,after}=proposal();const check=H.confirmed(b,after,7,data);
 after.state.active.version=999;data.value.sets=999;
 assert.equal(await check,true); // result concerns the captured snapshot only
 assert.equal(await H.confirmed(b,after,7,data),false);
});
test('browser global reuses exact frozen model; absent dependency or crypto fails closed',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'training_edit_review.js'),'utf8'),p=proposal();
 function browser(model,cryptoAPI){const ctx=vm.createContext({structuredClone,TextEncoder,FMZ16Model:model,crypto:cryptoAPI});vm.runInContext(source,ctx);return ctx.FMZTrainingEditReview;}
 const good=browser(T,crypto.webcrypto),b=good.binding(p.v,exercise,7);assert.ok(b);
 assert.equal(await good.confirmed(b,p.after,7,p.data),true);
 assert.equal(browser(undefined,crypto.webcrypto).binding(p.v,exercise,7),null);
 const noCrypto=browser(T,undefined),other=noCrypto.binding(p.v,exercise,7);
 assert.equal(await noCrypto.confirmed(other,p.after,7,p.data),false);
});
test('actual frozen browser dependency chain exports FMZ16Model and confirms domain result',async()=>{
 const ctx=vm.createContext({structuredClone,TextEncoder,crypto:crypto.webcrypto});
 for(const name of ['../../coach-review-demo/catalog.js','../../training-rules-demo/catalog.js',
  '../../independent-intake-demo/data.js','../../training-rules-demo/model.js','./training_edit_review.js'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,name),'utf8'),ctx,{filename:name});
 assert.equal(typeof ctx.FMZ16Model.validatePlan,'function');
 const p=proposal(),h=ctx.FMZTrainingEditReview,b=h.binding(p.v,exercise,7);assert.ok(b);
 assert.equal(await h.confirmed(b,p.after,7,p.data),true);
});
