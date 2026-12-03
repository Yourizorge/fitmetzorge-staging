'use strict';
// Actual plan renderer + accepted pure domain transitions. No browser, HTTP, Auth or DB.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const D=require('./domain.cjs'),T=require('../../training-rules-demo/model.js');
const display=require('./display.js'),raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
function section(start,end){const a=raw.indexOf(start),b=raw.indexOf(end,a);assert.ok(a>=0&&b>a);return raw.slice(a,b);}
const renderer=section('function planSummary(', 'function reflection(');
function freeze(value){if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function render(plan,language){
 const original=JSON.stringify(plan),ctx=vm.createContext({language,FMZDisplay:display,plan:freeze(plan)});
 // Reuse actual escaping, language table and caption lookup; no app initialization.
 vm.runInContext("'use strict';"+section('const $=', 'let language=')+
  section('const extraWords=', 'function weight(')+renderer+';globalThis.summary=planSummary(plan);',ctx);
 assert.equal(JSON.stringify(plan),original,'render never changes source values or versions');
 return ctx.summary;
}
function go(state,action,data={},role='member'){
 const original=JSON.stringify(state),next=D.transition(freeze(state),{action,data},role);
 assert.equal(JSON.stringify(state),original,'transition preserves its input snapshot');return next;
}
function apply(state){let next=go(state,'confirm');if(state.route==='A')next=go(next,'approve',{},'trainer');return go(next,'apply');}
function configuredB(rir=true,rpe=true){
 const state=D.initial('B'),training=structuredClone(state.pair.training.fixture.intake);
 training.rir=rir;training.rpe=rpe;
 return apply(go(go(state,'intake',{training,nutrition:structuredClone(state.pair.nutrition.fixture.intake)}),'build'));
}
function effortEdit(state,overrides={}){
 const row=state.active.training.sessions[0].exercises[0];
 const rule=T.selectRule(state.pair.training.fixture.catalog,state.pair.training.fixture.intake,row.role);
 return {domain:'training_exercise',value:{session:0,index:0,exercise:row.exercise,sets:row.sets,reps:row.reps,rest:row.rest,
  rir:rule.rir.min,rpe:rule.rpe.max,...overrides}};
}
function values(html,key){return [...html.matchAll(new RegExp('<span data-plan-effort="'+key+'">'+key.toUpperCase()+': ([^<]*)</span>','g'))].map(m=>m[1]);}
function exactEfforts(plan,language){
 const html=render(plan,language),rows=plan.training.sessions?plan.training.sessions.flatMap(s=>s.exercises):plan.training.exercises.flatMap(e=>e.sets),missing=['Ontbreekt','Missing','Fehlt'][language];
 for(const key of ['rir','rpe'])assert.deepEqual(values(html,key),rows.map(e=>String(e[key]??missing)));
 return html;
}
for(const language of [0,1,2]){
 for(const [rir,rpe] of [[false,false],[true,false],[false,true],[true,true]])test(`language ${language}: independent effort settings ${rir}/${rpe}`,()=>{
  const state=configuredB(rir,rpe),before=JSON.stringify(state);
  exactEfforts(state.active,language);assert.equal(JSON.stringify(state),before);
 });
 test(`language ${language}: B edit, separate confirmation/application and restore show exact old/new effort`,()=>{
  const start=configuredB(),old=structuredClone(start.active),oldHistory=structuredClone(start.history),edit=effortEdit(start);
  assert.equal(edit.value.rir,0);let state=go(start,'edit',edit);
  assert.deepEqual(state.active,old);assert.equal(state.review.member,false);assert.equal(state.review.trainer,false);
  exactEfforts(state.active,language);const proposed=exactEfforts(state.review.target,language);
  assert.equal(values(proposed,'rir')[0],'0');assert.equal(values(proposed,'rpe')[0],String(edit.value.rpe));
  assert.throws(()=>go(state,'apply'),/approvals/);assert.throws(()=>go(state,'approve',{},'trainer'),/actor/);
  state=go(state,'confirm');assert.deepEqual(state.active,old);state=go(state,'apply');
  assert.equal(state.active.version,old.version+1);assert.deepEqual(state.history.slice(0,-1),oldHistory);
  exactEfforts(state.active,language);const editedHistory=structuredClone(state.history);
  state=go(state,'restore',{version:old.version});assert.equal(state.review.member,false);assert.equal(state.review.trainer,false);
  assert.throws(()=>go(state,'apply'),/approvals/);assert.deepEqual(state.review.target.training,old.training);
  exactEfforts(state.review.target,language);state=apply(state);
  assert.equal(state.active.version,old.version+2);assert.equal(state.history.at(-1).restores,old.version);
  assert.deepEqual(state.history.slice(0,-1),editedHistory);assert.deepEqual(state.active.training,old.training);
  for(const plan of state.history)exactEfforts(plan,language);
  assert.throws(()=>go(state,'apply'),/version_conflict/);
 });
 test(`language ${language}: A keeps trainer authority and original effort through time-edit/restore`,()=>{
  const start=D.initial('A'),originalTraining=structuredClone(start.active.training),row=start.recovery.rows.at(-1);
  let state=apply(go(start,'recovery',{id:row.id,version:row.version,value:6}));
  const exercise=state.active.training.exercises[0];
  assert.throws(()=>go(state,'edit',{domain:'training_exercise',value:{session:0,index:0,exercise:exercise.exercise_id,
   sets:exercise.sets.length,reps:exercise.sets[0].reps.min,rest:null,rir:0,rpe:null}}),/edit_scope/);
  const restoreVersion=state.active.version;assert.ok(state.recovery.agenda.allowedTimes.includes('20:00'));
  state=go(state,'edit',{domain:'time',value:'20:00'});exactEfforts(state.review.target,language);
  state=go(state,'confirm');assert.throws(()=>go(state,'apply'),/approvals/);
  assert.throws(()=>go(state,'approve'),/actor/);state=go(go(state,'approve',{},'trainer'),'apply');
  const history=structuredClone(state.history);state=go(state,'restore',{version:restoreVersion});
  assert.equal(state.review.member,false);assert.equal(state.review.trainer,false);exactEfforts(state.review.target,language);
  state=go(state,'confirm');assert.throws(()=>go(state,'apply'),/approvals/);
  state=go(go(state,'approve',{},'trainer'),'apply');
  assert.equal(state.active.version,restoreVersion+2);assert.deepEqual(state.history.slice(0,-1),history);
  assert.deepEqual(state.active.training,originalTraining);for(const plan of state.history)exactEfforts(plan,language);
 });
 test(`language ${language}: missing is not RIR zero; no effort inference or unit conversion`,()=>{
  const state=configuredB(true,false),edit=effortEdit(state,{rpe:null});
  const next=go(state,'edit',edit),plan=structuredClone(next.review.target);
  // Presentation-only original-unit fixture: no authority or valid-plan claim for injected load.
  plan.training.sessions[0].exercises[0].load=20;plan.training.sessions[0].exercises[0].requestedUnit='lb';
  const html=exactEfforts(plan,language);assert.equal(values(html,'rir')[0],'0');
  assert.equal(values(html,'rpe')[0],['Ontbreekt','Missing','Fehlt'][language]);assert.match(html,/20 lb/);
  const absent=structuredClone(plan);delete absent.training.sessions[0].exercises[0].rir;
  assert.equal(values(exactEfforts(absent,language),'rir')[0],['Ontbreekt','Missing','Fehlt'][language]);
 });
 test(`language ${language}: actual A set snapshot shows exact rep ranges, weights and missing rest`,()=>{
  const plan=D.initial('A').active,html=exactEfforts(plan,language);
  const missing=['Ontbreekt','Missing','Fehlt'][language],load=['Gewicht','Weight','Gewicht'][language],rest=['Rust (s)','Rest (s)','Pause (s)'][language];
  const reps=['REPS','REPS','WDH'][language];
  for(const exercise of plan.training.exercises){
   assert.ok(html.includes(exercise.labels[['nl','en','de'][language]]));
   for(const set of exercise.sets){assert.ok(html.includes(`${reps}: ${set.reps.min}–${set.reps.max}`));
    assert.ok(html.includes(`${load}: ${set.load.value} ${set.load.unit}`));
    assert.equal(set.rest,undefined);assert.ok(html.includes(`${rest}: ${missing}`));}
  }
  assert.doesNotMatch(html,/\[object Object\]/);
 });
 test(`language ${language}: per-set presentation keeps zero, lb, missing and separate effort values`,()=>{
  // Display-only boundary fixture, never passed off as an authorized trainer change.
  const plan=structuredClone(D.initial('A').active),sets=plan.training.exercises[0].sets;
  Object.assign(sets[0],{reps:{min:0,max:10},load:{value:0,unit:'lb'},rest:0,rir:0,rpe:8});
  Object.assign(sets[1],{reps:null,load:null,rest:null,rir:null,rpe:6});
  const html=exactEfforts(plan,language),missing=['Ontbreekt','Missing','Fehlt'][language];
  assert.equal(values(html,'rir')[0],'0');assert.equal(values(html,'rpe')[0],'8');
  assert.equal(values(html,'rir')[1],missing);assert.equal(values(html,'rpe')[1],'6');
  assert.ok(html.includes(`${['REPS','REPS','WDH'][language]}: 0–10`));assert.ok(html.includes('0 lb'));
  assert.ok(html.includes(`${['Rust (s)','Rest (s)','Pause (s)'][language]}: 0`));
  assert.ok(html.includes(`${missing}–${missing}`));
 });
}
for(const [name,mutate,error] of [
 ['RPE zero',d=>d.value.rpe=0,/effort/],['RIR beyond existing maximum',d=>d.value.rir=999,/effort/],
 ['unknown exercise',d=>d.value.exercise='not-in-catalog',/excluded/]
])test(name+' rejected by original validator without changing plan/history',()=>{
 const state=configuredB(),before=JSON.stringify(state),data=effortEdit(state);mutate(data);
 assert.throws(()=>go(state,'edit',data),error);assert.equal(JSON.stringify(state),before);
});
for(const [name,change,error] of [
 ['consent',s=>go(s,'revoke'),/consent/],['health',s=>go(s,'health',{value:'current'}),/safety/],
 ['expired source',s=>({...structuredClone(s),clock:s.pair.training.expires}),/expired_source/]
])test(name+' still blocks edit and restore, while old snapshot stays renderable',()=>{
 const start=configuredB(),applied=apply(go(start,'edit',effortEdit(start))),state=change(applied),before=JSON.stringify(state);
 assert.throws(()=>go(state,'edit',effortEdit(state)),error);assert.throws(()=>go(state,'restore',{version:2}),error);
 exactEfforts(state.history[1],0);assert.equal(JSON.stringify(state),before);
});
test('only the shared summary supplies effort output to Today, proposal comparison and history',()=>{
 assert.match(raw,/planSummary\(s\.active\)/);assert.match(raw,/planSummary\(p\.target\)/);assert.match(raw,/planSummary\(p\)/);
 assert.doesNotMatch(renderer,/act\(|transition\(|fetch\(|localStorage|Math\.|FMZDisplay\.weight/);
});
test('both source shapes escape displayed values without mutating or interpreting them',()=>{
 const marker='<img src=x onerror=alert(1)>',a=structuredClone(D.initial('A').active),b=structuredClone(D.initial('B').active);
 Object.assign(a.training.exercises[0].sets[0],{load:{value:marker,unit:marker},rest:marker,rir:marker});
 Object.assign(b.training.sessions[0].exercises[0],{load:marker,rir:marker,rpe:marker});
 for(const plan of [a,b]){const html=render(plan,0);assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));assert.ok(!html.includes(marker));}
});
