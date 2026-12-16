'use strict';
// Youri AI onboarding intake (claude/youri-intake): engine, adaptation, flow and access.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const D=require('../domain.cjs'),O=require('./onboarding.cjs'),S=require('./onboarding_sidecar.cjs');
const {createModel}=require('../meal_moment_preview.cjs');
const fresh=()=>D.view(D.initial('B'));
const base=()=>({goal:'fitness',experience:'beginner',frequency:2,days:['mon','tue','thu','fri'],minutes:30,equipment:['mat','dumbbell','band'],
 favorites:[],excluded:[],avoid:[],health:'none',body:{age:null,height:null,weight:null}});

test('proposal is exactly the plan the existing intake -> build transitions produce',()=>{
 const st=fresh(),p=O.propose(st,base(),'nl');
 assert.equal(p.status,'proposal');
 let s=D.transition(D.initial('B'),p.request,'member');s=D.transition(s,{action:'build',data:{}},'member');
 assert.deepEqual(s.review.target.training,p.plan);assert.equal(D.hash(s.review.target.training),p.plan_hash);
 assert.equal(p.plan.catalogId,'syn16-training-rules');assert.equal(p.plan.catalogVersion,1);
 assert.equal(p.request.action,'intake');assert.deepEqual(p.then,['build','confirm','apply']);
 assert.equal(p.automatic_apply,false);assert.equal(p.external_ai,false);
 // every exercise carries its catalog rule binding and a "why"
 for(const sess of p.sessions)for(const x of sess.exercises){assert.match(x.rule,/^syn16-fitness-beginner-(main|support)$/);assert.ok(x.why.length>=4);}
 assert.equal(p.reasons.length,4);
});
test('deterministic: same answers give the same proposal; the input is not mutated',()=>{
 const st=fresh(),a=base(),before=JSON.stringify(st),ab=JSON.stringify(a);
 assert.deepEqual(O.propose(st,a,'en'),O.propose(st,a,'en'));
 assert.equal(JSON.stringify(st),before);assert.equal(JSON.stringify(a),ab);
});
test('answers map onto existing intake fields; days spread with rest; avoid excludes catalog constraints',()=>{
 const a={...base(),avoid:['deep_knee'],excluded:['row'],favorites:['press']};
 const p=O.propose(fresh(),a,'nl');
 assert.equal(p.status,'proposal');
 const t=p.request.data.training;
 assert.deepEqual(t.days.slice(0,2),['mon','thu']);assert.deepEqual([...t.days].sort(),[...a.days].sort());
 assert.deepEqual(t.excluded,['squat','row']);assert.deepEqual(t.favorites,['press']);
 assert.equal(p.request.data.nutrition.trainingFrequency.value,2);
 assert.ok(p.sessions.every(s=>s.exercises[0].id==='press'));
 assert.ok(p.sessions[0].exercises[0].why.some(x=>/Goblet squat/.test(x)));
 assert.deepEqual(O.spreadDays(['mon','tue','thu','fri','sat'],4).slice(0,4),['mon','tue','thu','sat']);
});
test('optional body data goes to the nutrition intake only when given; minors get no schema',()=>{
 const withBody=O.propose(fresh(),{...base(),body:{age:34,height:180,weight:78}},'nl');
 assert.deepEqual(withBody.request.data.nutrition.age,{status:'known',value:34});
 assert.deepEqual(withBody.request.data.nutrition.weight,{status:'known',value:{value:78,unit:'kg'}});
 const skipped=O.propose(fresh(),base(),'nl'),st=fresh();
 assert.deepEqual(skipped.request.data.nutrition.age,st.pair.nutrition.fixture.intake.age);
 const minor=O.propose(fresh(),{...base(),body:{age:16,height:null,weight:null}},'nl');
 assert.equal(minor.status,'audience');assert.equal(minor.plan,undefined);
});
test('missing or conflicting rules are explained and asked, never a fake plan',()=>{
 const st=fresh(),cases=[
  [{...base(),goal:'muscle'},'goal_link',{field:'goal',value:'fitness'}],
  [{...base(),frequency:4,days:['mon','tue']},'conflict',{field:'frequency',value:2}],
  [{...base(),experience:'experienced',goal:'fitness',minutes:10},'no_fit',{field:'minutes',value:15}],
  [{...base(),equipment:['band'],excluded:['bandpull']},'no_equipment',null],
  [{...base(),minutes:null},'needs_input',null],
  [{...base(),health:'current'},'safety',null]];
 for(const [a,status,suggestion] of cases){
  const p=O.propose(st,a,'nl');
  assert.equal(p.status,status,JSON.stringify(a));
  assert.equal(p.plan,undefined);assert.equal(p.request,undefined);assert.equal(p.sessions,undefined);
  assert.ok(p.explanation.length>10);
  if(suggestion)assert.ok(p.suggestions.some(s=>s.field===suggestion.field&&JSON.stringify(s.value)===JSON.stringify(suggestion.value)),status);
 }
 const safety=O.propose(st,{...base(),health:'unclassified'},'en');
 assert.ok(safety.safety.some(x=>/emergency help/.test(x)));assert.ok(safety.safety.some(x=>/112/.test(x)));
});
test('malformed answers are rejected as request errors',()=>{
 const st=fresh();
 for(const bad of [{...base(),goal:'yoga'},{...base(),days:['mon','mon']},{...base(),favorites:['row'],excluded:['row']},{...base(),extra:1},{...base(),body:{age:'x',height:null,weight:null}}])
  assert.throws(()=>O.propose(st,bad,'nl'),/fixture_request/);
 assert.throws(()=>O.propose(st,base(),'fr'),/fixture_request/);
});
test('Samen met Youri chips adapt within catalog rules and explain what changed and why',()=>{
 const st=fresh(),a=base();
 const legs=O.adjust(st,a,'focus_legs','nl',{ai:true});
 assert.equal(legs.status,'adjusted');assert.equal(legs.proposal.status,'proposal');
 assert.ok(legs.proposal.sessions.every(s=>s.exercises[0].muscle==='legs'));
 assert.ok(legs.changes.some(c=>/Heupbrug|Goblet/.test(c.text)));assert.ok(legs.why.length>10);
 const bare=O.adjust(st,a,'no_equipment','nl',{ai:true});
 assert.deepEqual(bare.answers.equipment,['mat']);
 assert.ok(bare.proposal.sessions.every(s=>s.exercises.every(x=>x.equipment==='mat')));
 const more=O.adjust(st,a,'more_days','en',{ai:true});
 assert.equal(more.answers.frequency,4);assert.equal(more.proposal.sessions.length,4);assert.match(more.why,/only has 2 \/ 4/);
 const fewer=O.adjust(st,a,'fewer_days','nl',{ai:true});
 assert.equal(fewer.status,'unchanged');assert.deepEqual(fewer.answers,a);
 const shorter=O.adjust(st,a,'shorter','nl',{ai:true});
 assert.equal(shorter.answers.minutes,15);assert.match(shorter.why,/blijven gelijk/);
 // more days with too few available days: explained conflict, no plan
 const conflict=O.adjust(st,{...a,days:['mon','wed','fri']},'more_days','nl',{ai:true});
 assert.equal(conflict.proposal.status,'conflict');assert.equal(conflict.proposal.plan,undefined);
 // every adjusted proposal is still a valid catalog plan for its own answers
 for(const r of [legs,bare,more,shorter]){let s=D.transition(D.initial('B'),r.proposal.request,'member');s=D.transition(s,{action:'build',data:{}},'member');assert.deepEqual(s.review.target.training,r.proposal.plan);}
 const chips=O.chips(st,a,'nl');assert.deepEqual(chips.map(c=>c.id),[...O.CHIPS]);assert.equal(chips.find(c=>c.id==='fewer_days').available,false);
});
test('adjust is refused without AI entitlement; coaching only with AI',()=>{
 assert.throws(()=>O.adjust(fresh(),base(),'shorter','nl',{ai:false}),/youri_locked/);
 assert.equal(O.propose(fresh(),base(),'nl',{ai:false}).coaching,null);
 assert.equal(O.propose(fresh(),base(),'nl',{ai:true}).coaching.external_ai,false);
});
test('phase follows the member state: intake -> intake_saved -> proposal_saved -> confirmed -> active; safety and consent',()=>{
 let s=D.initial('B');const v=()=>({role:'member',capabilities:{registration12:false},state:D.view(s)});
 assert.equal(O.phase(v()),'intake');
 const p=O.propose(D.view(s),base(),'nl');
 s=D.transition(s,p.request,'member');assert.equal(O.phase(v()),'intake_saved');
 s=D.transition(s,{action:'build',data:{}},'member');assert.equal(O.phase(v()),'proposal_saved');
 s=D.transition(s,{action:'confirm',data:{}},'member');assert.equal(O.phase(v()),'confirmed');
 assert.equal(s.active.version,1);
 s=D.transition(s,{action:'apply',data:{}},'member');assert.equal(O.phase(v()),'active');assert.equal(s.active.version,2);
 let h=D.transition(D.initial('B'),{action:'health',data:{value:'current'}},'member');
 assert.equal(O.phase({role:'member',capabilities:{},state:D.view(h)}),'safety');
 let r=D.transition(D.initial('B'),{action:'revoke',data:{}},'member');
 assert.equal(O.phase({role:'member',capabilities:{},state:D.view(r)}),'consent');
 assert.equal(O.phase({role:'trainer',capabilities:{},state:D.view(D.initial('A'))}),'not_applicable');
});

// ---- sidecar through the preview model (same model the HTTP preview uses)
function sidecar(){const model=createModel('cohesion');return {model,sc:S.create(model)};}
const body=(v,operation,input={})=>({workspace:v.workspace,version:v.version,operation,input});
test('access: AI trial gets coaching + chips; Free gets the standard plan + trial offer; unknown is locked without offer',()=>{
 const {model,sc}=sidecar();
 const ai=model.view('member3'),free=model.view('member4');
 const r3=sc.read('member3',body(ai,'youri_onboarding_read'));
 assert.equal(r3.eligible,true);assert.equal(r3.phase,'intake');assert.equal(r3.access.ai,true);assert.equal(r3.access.offer,null);assert.ok(r3.options.goals.length===3);
 const p3=sc.read('member3',body(ai,'youri_onboarding_propose',{answers:base(),language:'nl'}));
 assert.ok(p3.proposal.coaching);assert.equal(p3.chips.length,6);
 const r4=sc.read('member4',body(free,'youri_onboarding_read'));
 assert.equal(r4.access.ai,false);assert.equal(r4.access.tier,'free');assert.deepEqual(r4.access.offer,{kind:'trial_30_days',creates_trial:false,payment:false});
 const p4=sc.read('member4',body(free,'youri_onboarding_propose',{answers:base(),language:'nl'}));
 assert.equal(p4.proposal.status,'proposal');assert.equal(p4.proposal.coaching,null);assert.deepEqual(p4.chips,[]);
 assert.throws(()=>sc.read('member4',body(free,'youri_onboarding_adjust',{answers:base(),chip:'shorter',language:'nl'})),/youri_locked/);
 // unknown entitlement: an onboarding account without any source
 const unknown=S.create(model,{entitlementFor:()=>null});
 const ru=unknown.read('member3',body(ai,'youri_onboarding_read'));
 assert.equal(ru.access.ai,false);assert.equal(ru.access.tier,null);assert.equal(ru.access.offer,null);assert.equal(ru.access.reason,'entitlement_unknown');
 assert.throws(()=>unknown.read('member3',body(ai,'youri_onboarding_adjust',{answers:base(),chip:'shorter',language:'nl'})),/youri_locked/);
});
test('only explicit new accounts are onboarded; binding and request shape are enforced',()=>{
 const {model,sc}=sidecar(),m=model.view('member');
 const r=sc.read('member',body(m,'youri_onboarding_read'));
 assert.equal(r.eligible,false);assert.equal(r.phase,'not_new_account');assert.equal(r.options,null);
 assert.throws(()=>sc.read('member',body(m,'youri_onboarding_propose',{answers:base(),language:'nl'})),/fixture_scope/);
 const v=model.view('member3');
 assert.throws(()=>sc.read('member3',{...body(v,'youri_onboarding_read'),version:v.version+1}),/version_conflict/);
 assert.throws(()=>sc.read('member3',body(model.view('member'),'youri_onboarding_read')),/version_conflict|fixture_request/);
 assert.throws(()=>sc.read('nobody',body(v,'youri_onboarding_read')),/login_required/);
 assert.throws(()=>sc.read('member3',body(v,'youri_onboarding_propose',{answers:base()})),/fixture_request/);
});
test('full preview flow: propose -> existing intake/build -> confirm -> separate apply; nothing applied before apply',()=>{
 const {model,sc}=sidecar();const uuid=()=>require('node:crypto').randomUUID();
 const act=(action,data={})=>{const v=model.view('member3');return model.execute('member3',{workspace:v.workspace,request_id:uuid(),version:v.version,request:{action,data}});};
 const v0=model.view('member3');
 const adj=sc.read('member3',body(v0,'youri_onboarding_adjust',{answers:base(),chip:'focus_legs',language:'de'}));
 assert.equal(model.view('member3').version,v0.version,'propose/adjust never write');
 act('intake',adj.proposal.request.data);act('build');
 const v1=model.view('member3');
 assert.equal(v1.state.active.version,1);assert.equal(D.hash(v1.state.review.target.training),adj.proposal.plan_hash);
 assert.equal(sc.read('member3',body(v1,'youri_onboarding_read')).phase,'proposal_saved');
 act('confirm');assert.equal(model.view('member3').state.active.version,1);
 assert.equal(sc.read('member3',body(model.view('member3'),'youri_onboarding_read')).phase,'confirmed');
 act('apply');const v2=model.view('member3');
 assert.equal(v2.state.active.version,2);assert.deepEqual(v2.state.active.training,adj.proposal.plan);
 assert.equal(sc.read('member3',body(v2,'youri_onboarding_read')).phase,'active');
});
test('no network, keys or LLM calls in the onboarding files; UI module and assets are wired',()=>{
 for(const f of ['onboarding.cjs','onboarding_sidecar.cjs','onboarding_ui.js']){
  const src=fs.readFileSync(path.join(__dirname,f),'utf8');
  assert.doesNotMatch(src,/https?:\/\/|OPENAI|api[_-]?key|require\(['"]node:(https?|net)['"]\)|\bfetch\(/i,f);
 }
 const ui=require('./onboarding_ui.js');assert.equal(typeof ui.create,'function');assert.equal(ui.QUESTIONS.length,10);
 for(const [k,v] of Object.entries(ui.words.q))assert.equal(v.length,3,k);
 const X=require('../product_extensions.cjs');
 assert.ok(X.ASSETS.indexOf('youri_ai_v1/onboarding_ui.js')<X.ASSETS.indexOf('product_extensions_ui.js'));
 assert.ok(X.ASSETS.includes('youri_ai_v1/onboarding.css'));
});
