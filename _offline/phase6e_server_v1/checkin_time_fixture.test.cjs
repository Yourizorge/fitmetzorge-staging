'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const M=require('./meal_moment_preview.cjs'),D=require('./domain.cjs'),progress=require('./progress_view.js');
const req=(v,action,data)=>({workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action,data}});
for(const name of ['next1','trainee1'])test('explicit '+name+' comparison executes domain; no initial fabricated facts and correction invalidates',()=>{
 const m=M.createModel('cohesion'),v=m.view(name);assert.equal(v.state.comparison,null);assert.ok(v.state.comparisonExample);
 // domain.view adds the independently verified row.source projection. The
 // domain/window input uses original records, not that presentation field.
 const original=structuredClone(v.state);original.records=original.records.map(({source,...row})=>{assert.equal(source,D.hash({planned:row.planned,planVersion:row.planVersion,unit:row.unit}));return row;});
 const p=req(v,'compare_window',{bundle:v.state.comparisonExample}),expected=D.transition(original,{action:p.request.action,data:p.request.data},'member');
 m.execute(name,p);const after=m.view(name);assert.deepEqual(after.state.comparison,expected.comparison);assert.ok(after.state.comparison.facts.length);
 assert.deepEqual(after.state.active,v.state.active);assert.deepEqual(after.state.records,v.state.records);
 assert.equal(m.execute(name,p).idempotent,true);assert.deepEqual(m.view(name),after);
 const row=after.state.recovery.rows.at(-1),value=row.value===8?7:8;m.execute(name,req(after,'recovery',{id:row.id,version:row.version,value}));
 assert.equal(m.view(name).state.comparison,null);assert.doesNotMatch(progress.render(m.view(name),0),/data-progress-metric=/);
});
for(const name of ['trainer','coach1'])test('trainer cannot request member comparison '+name,()=>{
 const m=M.createModel('cohesion'),member=m.view(name==='trainer'?'routea':'trainee1'),v=m.view(name);assert.throws(()=>m.execute(name,req(v,'compare_window',{bundle:member.state.comparisonExample})),/fixture_scope|actor/);assert.deepEqual(m.view(name),v);
});
for(const profile of ['meal','consent','workout'])test('comparison and time/session stay unavailable outside cohesion '+profile,()=>{
 const m=M.createModel(profile),v=m.view('member');
 for(const [action,data]of [['compare_window',{bundle:v.state.comparisonExample}],['edit',{domain:'time',value:'20:00'}],['edit',{domain:'training_session',value:{session:0,day:'fri'}}]])assert.throws(()=>m.execute('member',req(v,action,data)),/fixture_scope/);
 assert.deepEqual(m.view('member'),v);
});
test('comparison exact bundle-only payload; unchanged domain rejects bad source',()=>{
 const m=M.createModel('cohesion'),v=m.view('next1'),bad=structuredClone(v.state.comparisonExample);bad.source='unbound';
 assert.throws(()=>m.execute('next1',req(v,'compare_window',{bundle:v.state.comparisonExample,extra:true})),/fixture_scope/);
 assert.throws(()=>m.execute('next1',req(v,'compare_window',{bundle:bad})),/comparison/);
 assert.deepEqual(m.view('next1'),v);
});
for(const name of ['notice1','trainee1'])test('existing time edit makes only pending source-bound proposal '+name,()=>{
 const m=M.createModel('cohesion'),v=m.view(name),p=req(v,'edit',{domain:'time',value:'20:00'});m.execute(name,p);const after=m.view(name);
 assert.equal(after.state.review.kind,'time');assert.deepEqual(after.state.review.target.cadence,{option:v.state.recovery.rule.option,at:'20:00'});assert.equal(after.state.review.source,after.state.sourceHash);
 assert.equal(after.state.review.sourceRevision,after.state.sourceRevision);assert.equal(after.state.review.base,v.state.active.version);assert.equal(after.state.review.member,false);assert.equal(after.state.review.trainer,false);
 assert.deepEqual(after.state.active,v.state.active);assert.deepEqual(after.state.records,v.state.records);assert.deepEqual(after.state.history,v.state.history);
});
test('incomplete recovery/time outside existing allowedTimes cannot be accepted',()=>{
 const m=M.createModel('cohesion'),v=m.view('next1');assert.throws(()=>m.execute('next1',req(v,'edit',{domain:'time',value:'20:00'})),/missing|incomplete/);assert.deepEqual(m.view('next1'),v);
 const saved=m.view('notice1');assert.throws(()=>m.execute('notice1',req(saved,'edit',{domain:'time',value:'99:99'})),/time/);assert.deepEqual(m.view('notice1'),saved);
});
test('Route B training_session reuses domain; Route A has no physical training edit authority',()=>{
 const m=M.createModel('cohesion'),v=m.view('next1');m.execute('next1',req(v,'edit',{domain:'training_session',value:{session:0,day:'fri'}}));const after=m.view('next1');assert.equal(after.state.review.target.training.sessions[0].day,'fri');assert.deepEqual(after.state.active,v.state.active);
 for(const name of ['trainee1','coach1']){const a=m.view(name);assert.throws(()=>m.execute(name,req(a,'edit',{domain:'training_session',value:{session:0,day:'fri'}})),/fixture_scope|actor/);assert.deepEqual(m.view(name),a);}
});
test('trainer time edit and member health/21 expansion remain denied',()=>{
 const m=M.createModel('cohesion'),v=m.view('coach1');assert.throws(()=>m.execute('coach1',req(v,'edit',{domain:'time',value:'20:00'})),/actor/);assert.deepEqual(m.view('coach1'),v);
 const member=m.view('next1');for(const action of ['health','finish21'])assert.throws(()=>m.execute('next1',req(member,action,{})),/fixture_scope/);assert.deepEqual(m.view('next1'),member);
});
function panels(renderer){const context=vm.createContext({structuredClone,FMZProgressView:renderer});vm.runInContext(fs.readFileSync(path.join(__dirname,'panels.js'),'utf8')+'\nglobalThis.exported=FMZPanels;',context);return context.exported;}
const helpers=l=>({esc:s=>s,t:s=>s,label:s=>s,num:()=>'',language:l,views:[]});
for(const l of [0,1,2])test('progress delegates exact view/language and exposes explicit source action '+l,()=>{
 const m=M.createModel('cohesion'),v=m.view('next1'),calls=[],P=panels({render:(view,language)=>{calls.push([view,language]);return '<section data-test-progress>rendered</section>';}});
 const html=P.panel(v.state,v,'progress',helpers(l));assert.equal(calls.length,1);assert.equal(calls[0][0],v);assert.equal(calls[0][1],l);assert.match(html,/data-test-progress/);assert.match(html,/data-compare/);assert.ok(html.includes(['Vergelijk beschikbare bronregistraties','Compare available source records','Verfügbare Quelleinträge vergleichen'][l]));
});
test('missing renderer produces unavailable, never fallback unvalidated comparison values',()=>{const v=M.createModel('cohesion').view('next1');v.state.comparison={facts:[{metric:'forged-secret-value'}]};const html=panels(undefined).panel(v.state,v,'progress',helpers(1));assert.match(html,/Progress display unavailable/);assert.doesNotMatch(html,/forged-secret-value/);});
for(const kind of ['trainer','revoked','missingSource'])test('comparison button absent '+kind,()=>{const v=M.createModel('cohesion').view('next1');if(kind==='trainer')v.role='trainer';if(kind==='revoked')v.state.consent=false;if(kind==='missingSource')delete v.state.comparisonExample;assert.doesNotMatch(panels(progress).panel(v.state,v,'progress',helpers(0)),/data-compare/);});
