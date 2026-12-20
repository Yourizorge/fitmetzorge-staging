'use strict';
// Youri AI onboarding intake (claude/youri-intake): engine, adaptation, flow and access.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const D=require('../domain.cjs'),O=require('./onboarding.cjs'),S=require('./onboarding_sidecar.cjs');
const {createModel}=require('../meal_moment_preview.cjs');
const fresh=()=>D.view(D.initial('B'));
const base=()=>({goal:'fitness',experience:'beginner',frequency:2,days:['mon','tue','thu','fri'],minutes:30,equipment:['mat','dumbbell','band'],
 favorites:[],excluded:[],avoid:[],health:'none',body:{age:34,height:null,weight:null}});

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
 assert.deepEqual(skipped.request.data.nutrition.height,st.pair.nutrition.fixture.intake.height);
 assert.deepEqual(skipped.request.data.nutrition.weight,st.pair.nutrition.fixture.intake.weight);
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
 // more days with too few available days: refused with the reason, the current schema stays
 const conflict=O.adjust(st,{...a,days:['mon','wed','fri']},'more_days','nl',{ai:true});
 assert.equal(conflict.status,'unchanged');assert.equal(conflict.proposal.status,'proposal');assert.match(conflict.reason,/3 beschikbare dag/);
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
// ---- E2E findings (16 Dec 2026): regression tests
const adult={age:34,height:null,weight:null};
const tight=()=>({...base(),frequency:2,days:['mon','wed'],minutes:10,equipment:['mat'],body:{...adult}});
test('bug 1: a chip whose result is no valid schema is disabled with a reason, and adjust keeps the previous proposal',()=>{
 const st=fresh();
 for(const lang of ['nl','en','de']){
  const more=O.chips(st,tight(),lang).find(c=>c.id==='more_days');
  assert.equal(more.available,false,lang);assert.ok(more.reason&&more.reason.length>10,lang);
 }
 assert.match(O.chips(st,tight(),'nl').find(c=>c.id==='more_days').reason,/2 beschikbare dag/);
 const r=O.adjust(st,tight(),'more_days','nl',{ai:true});
 assert.equal(r.status,'unchanged');assert.equal(r.proposal.status,'proposal');assert.deepEqual(r.answers,tight());assert.ok(r.reason.length>10);
 // "Geen apparaten" that leaves part of the workout without an exercise
 const eq={...tight(),equipment:['dumbbell','mat'],excluded:['deadbug']};
 assert.equal(O.propose(st,eq,'nl').status,'proposal');
 const chip=O.chips(st,eq,'en').find(c=>c.id==='no_equipment');
 assert.equal(chip.available,false);assert.ok(chip.reason.length>10);
 const r2=O.adjust(st,eq,'no_equipment','en',{ai:true});
 assert.equal(r2.status,'unchanged');assert.equal(r2.proposal.status,'proposal');
 // every chip that is offered as available really yields a proposal
 for(const a of [base(),tight(),eq,{...base(),days:['mon','wed','fri']}])for(const c of O.chips(st,a,'nl'))
  if(c.available)assert.equal(O.adjust(st,a,c.id,'nl',{ai:true}).proposal.status,'proposal',c.id+' '+JSON.stringify(a));
});
test('bug 2: recurring complaints get their own safety text (not "klachten voorbij"), NL/EN/DE, no plan',()=>{
 const st=fresh(),words={nl:/trainer|arts/,en:/trainer|doctor/,de:/Trainer|Arzt/};
 for(const lang of ['nl','en','de']){
  const p=O.propose(st,{...base(),health:'recurring'},lang);
  assert.equal(p.status,'safety');assert.equal(p.plan,undefined);
  const text=p.safety.join(' ');
  assert.doesNotMatch(text,/voorbij|have ended|vorbei/,lang);
  assert.match(text,words[lang],lang);assert.match(text,/112/);
  assert.match(text,/geen medisch advies|not medical advice|keine medizinische Beratung/,lang);
 }
 // other choices keep the shared registry copy
 assert.match(O.propose(st,{...base(),health:'current'},'nl').safety[0],/zorgprofessional/);
});
test('bug 3: out-of-range body values get their own clear message, and the ranges are offered to the client',()=>{
 const st=fresh();
 const age=O.propose(st,{...base(),body:{age:200,height:20,weight:null}},'nl');
 assert.equal(age.status,'needs_input');assert.equal(age.field,'body');
 assert.doesNotMatch(age.explanation,/ontbreekt/);assert.match(age.explanation,/leeftijd tussen \d+ en \d+/);
 const h=O.propose(st,{...base(),body:{age:34,height:20,weight:null}},'en');
 assert.match(h.explanation,/height between \d+ and \d+ cm/);
 const wgt=O.propose(st,{...base(),body:{age:34,height:180,weight:900}},'de');
 assert.match(wgt.explanation,/Gewicht zwischen \d+ und \d+ kg/);
 assert.ok(age.suggestions.some(s=>s.field==='body'));
 const r=O.options(st).body;
 for(const k of ['age','height','weight'])assert.ok(Number.isFinite(r[k].min)&&r[k].max>r[k].min,k);
 assert.equal(O.propose(st,{...base(),body:{age:34,height:180,weight:78}},'nl').status,'proposal');
});
test('bug 6: age is required, so a minor cannot clear it and still get a plan',()=>{
 const st=fresh();
 const p=O.propose(st,{...base(),body:{age:null,height:170,weight:60}},'nl');
 assert.equal(p.status,'needs_input');assert.equal(p.plan,undefined);assert.match(p.explanation,/leeftijd/);
 assert.equal(O.propose(st,{...base(),body:{age:17,height:null,weight:null}},'nl').status,'audience');
});

// Minimal DOM for the browser module (no network, no real browser).
class FakeNode{
 constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.attributes={};this.listeners={};this.dataset={};this._text='';this.className='';this.hidden=false;this.disabled=false;this.value='';this.checked=false;
  const self=this;this.classList={toggle(c,on){const s=new Set(self.className.split(' ').filter(Boolean));if(on)s.add(c);else s.delete(c);self.className=[...s].join(' ');}};}
 set textContent(v){this.children=[];this._text=String(v);}get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 set id(v){this.attributes.id=v;}get id(){return this.attributes.id;}
 setAttribute(k,v){this.attributes[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}removeAttribute(k){delete this.attributes[k];}
 append(...n){for(const x of n){x.parent=this;this.children.push(x);}}replaceChildren(){this.children=[];this._text='';}remove(){}
 addEventListener(k,f){(this.listeners[k]||=[]).push(f);}
 click(){for(const f of this.listeners.click||[])f({preventDefault(){}});}
 fire(k){for(const f of this.listeners[k]||[])f({preventDefault(){}});}
 focus(){}
 all(){return [this,...this.children.flatMap(c=>c.all())];}
 querySelector(sel){const m=/^#(.+)$/.exec(sel),c=/^\.(.+)$/.exec(sel);return this.all().slice(1).find(n=>m?n.id===m[1]:c?n.className.split(' ').includes(c[1]):false)||null;}
}
const tick=()=>new Promise(r=>setImmediate(r));
async function mountUI({propose,adjust,allergies}={}){
 const UI=require('./onboarding_ui.js');UI.reset();
 const st=fresh(),host=new FakeNode('div'),content=new FakeNode('div');
 const document={getElementById:id=>id==='content'?content:null,createElement:tag=>new FakeNode(tag)};
 const read=async()=>({eligible:true,phase:'intake',access:{ai:true,offer:null},options:O.options(st),answers:O.blankAnswers(),review:null});
 const h={host,st};
 h.ui=UI.create({document,host,key:'member3|ws|1',language:()=>0,read,allergies,
  propose:propose||(async({answers,language})=>({proposal:O.propose(st,answers,language,{ai:true}),chips:O.chips(st,answers,language)})),
  adjust:adjust||(async({answers,chip,language})=>{const r=O.adjust(st,answers,chip,language,{ai:true});return {...r,chips:r.proposal.status==='proposal'?O.chips(st,r.answers,language):[]};}),
  save:async()=>'confirmed',build:async()=>'confirmed',openReview(){}});
 await tick();
 h.find=pred=>host.all().find(pred);
 h.button=text=>h.find(n=>n.tagName==='BUTTON'&&n.textContent===text);
 h.inputs=name=>host.all().filter(n=>n.tagName==='INPUT'&&n.getAttribute('name')===name);
 h.title=()=>h.find(n=>n.id==='yo-title')?.textContent;
 h.text=()=>host.textContent;
 return h;
}
test('bug 1 (UI): an adjust result that is no proposal keeps the current proposal and shows the reason',async()=>{
 const st=fresh();
 const h=await mountUI({adjust:async({answers,chip,language})=>({status:'adjusted',chip,answers:{...answers,frequency:4},why:'Van 2 naar 4 trainingen per week.',changes:[],
  proposal:O.propose(st,{...answers,frequency:4},language,{ai:true}),chips:[]})});
 // fill the answers through the screens
 const pickRadio=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 const tickBox=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 h.button('Start').click();
 pickRadio('goal','fitness');h.button('Volgende').click();
 pickRadio('experience','beginner');h.button('Volgende').click();
 pickRadio('frequency',2);h.button('Volgende').click();
 tickBox('days','mon');tickBox('days','wed');h.button('Volgende').click();
 pickRadio('minutes',10);h.button('Volgende').click();
 tickBox('equipment','mat');h.button('Volgende').click();
 h.button('Volgende').click();h.button('Volgende').click();
 pickRadio('health','none');h.button('Volgende').click();h.button('Volgende').click();
 const age=h.inputs('yo-age')[0];age.value='34';age.fire('input');h.button('Volgende').click();
 h.button('Laat Youri een voorstel maken').click();await tick();
 assert.equal(h.title(),'Youri\'s voorstel voor jou');
 const chip=h.find(n=>n.dataset?.chip==='more_days');chip.click();await tick();
 assert.equal(h.title(),'Youri\'s voorstel voor jou','proposal must stay');
 assert.ok(h.find(n=>n.dataset?.session==='0'),'sessions still shown');
 assert.match(h.text(),/4 keer per week/);
});
test('bug 4/5/3/6 (UI): skip clears the step, days need at least the frequency, body inputs carry ranges, age is required',async()=>{
 const h=await mountUI();
 const pickRadio=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 const tickBox=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 h.button('Start').click();
 pickRadio('goal','fitness');h.button('Volgende').click();
 pickRadio('experience','beginner');h.button('Volgende').click();
 pickRadio('frequency',4);h.button('Volgende').click();
 // bug 5: 4x per week needs 4 days
 tickBox('days','mon');tickBox('days','wed');
 assert.equal(h.button('Volgende').disabled,true,'2 days for 4x/week');
 tickBox('days','fri');tickBox('days','sat');
 assert.equal(h.button('Volgende').disabled,false);h.button('Volgende').click();
 pickRadio('minutes',30);h.button('Volgende').click();
 tickBox('equipment','mat');h.button('Volgende').click();
 // bug 4: preferences skip clears favourites/exclusions
 const sel=h.find(n=>n.tagName==='SELECT'&&n.getAttribute('name')==='yo-pref-bridge');sel.value='favorite';sel.fire('change');
 h.button('Overslaan').click();
 h.button('Terug').click();
 assert.equal(h.find(n=>n.tagName==='SELECT'&&n.getAttribute('name')==='yo-pref-bridge').children.find(o=>o.selected).getAttribute('value'),'neutral');
 h.button('Volgende').click();
 tickBox('avoid','deep_knee');h.button('Overslaan').click();h.button('Terug').click();
 assert.equal(h.inputs('yo-avoid').find(x=>x.getAttribute('value')==='deep_knee').checked,false);
 h.button('Volgende').click();
 pickRadio('health','none');h.button('Volgende').click();h.button('Volgende').click();
 // bug 3: ranges on the inputs; bug 6: age required (no skip, Next disabled without age)
 const age=h.inputs('yo-age')[0],height=h.inputs('yo-height')[0];
 assert.equal(age.getAttribute('min'),'18');assert.equal(age.getAttribute('max'),'120');
 assert.ok(Number(height.getAttribute('min'))>=50&&Number(height.getAttribute('max'))<=300);
 assert.equal(h.button('Overslaan'),undefined);
 assert.equal(h.button('Volgende').disabled,true);
 age.value='34';age.fire('input');
 const next=h.find(n=>n.tagName==='BUTTON'&&n.textContent==='Volgende');
 assert.equal(next.disabled,false,'enabled after typing an age');
});
// Re-test findings (16 Dec 2026).
async function walkToBody(h,age){
 const pickRadio=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 const tickBox=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 h.button('Start').click();
 pickRadio('goal','fitness');h.button('Volgende').click();
 pickRadio('experience','beginner');h.button('Volgende').click();
 pickRadio('frequency',2);h.button('Volgende').click();
 tickBox('days','mon');tickBox('days','thu');h.button('Volgende').click();
 pickRadio('minutes',30);h.button('Volgende').click();
 tickBox('equipment','mat');h.button('Volgende').click();
 h.button('Volgende').click();h.button('Volgende').click();
 pickRadio('health','none');h.button('Volgende').click();h.button('Volgende').click();
 if(age!==undefined){const a=h.inputs('yo-age')[0];a.value=String(age);a.fire('input');h.button('Volgende').click();}
}
test('C: the age range is 18-120 (adults only); under 18 keeps the clear 18+ message',()=>{
 const st=fresh();
 assert.deepEqual(O.options(st).body.age,{min:18,max:120});
 for(const [age,lang,re] of [[0,'nl',/leeftijd tussen 18 en 120 jaar/],[150,'en',/age between 18 and 120 years/],[34.5,'de',/Alter zwischen 18 und 120 Jahren/],[-3,'nl',/tussen 18 en 120/]]){
  const p=O.propose(st,{...base(),body:{age,height:null,weight:null}},lang);
  assert.equal(p.status,'needs_input',String(age));assert.match(p.explanation,re);assert.doesNotMatch(p.explanation,/tussen 1 en|between 1 and|zwischen 1 und/);
 }
 for(const age of [1,16,17])assert.equal(O.propose(st,{...base(),body:{age,height:null,weight:null}},'nl').status,'audience',String(age));
 assert.equal(O.propose(st,{...base(),body:{age:18,height:null,weight:null}},'nl').status,'proposal');
});
test('C (UI): an error result is not headed "Klopt dit?" but gets a fitting heading',async()=>{
 const h=await mountUI();await walkToBody(h,150);
 h.button('Laat Youri een voorstel maken').click();await tick();
 assert.notEqual(h.title(),'Klopt dit?');assert.equal(h.title(),'Pas dit nog aan');
 assert.match(h.text(),/tussen 18 en 120/);
 const minor=await mountUI();await walkToBody(minor,16);
 minor.button('Laat Youri een voorstel maken').click();await tick();
 assert.equal(minor.title(),'Alleen voor volwassenen (18+)');
 const UI=require('./onboarding_ui.js');for(const k of Object.keys(UI.words.statusTitle))assert.equal(UI.words.statusTitle[k].length,3,k);
});
test('D (UI): the preferences step shows no mat for wall push-ups',async()=>{
 const h=await mountUI();await walkToBody(h);
 for(let i=0;i<4;i++)h.button('Terug').click(); // body -> allergies -> health -> limits -> preferences
 const wall=h.find(n=>n.tagName==='SELECT'&&n.getAttribute('name')==='yo-pref-wallpress').parent;
 assert.doesNotMatch(wall.textContent,/Mat/);assert.match(wall.textContent,/Muurdrukken · Geen materiaal/);
 const bridge=h.find(n=>n.tagName==='SELECT'&&n.getAttribute('name')==='yo-pref-bridge').parent;
 assert.match(bridge.textContent,/Heupbrug · Mat/,'other mat exercises unchanged');
});
test('no network, keys or LLM calls in the onboarding files; UI module and assets are wired',()=>{
 for(const f of ['onboarding.cjs','onboarding_sidecar.cjs','onboarding_ui.js']){
  const src=fs.readFileSync(path.join(__dirname,f),'utf8');
  assert.doesNotMatch(src,/https?:\/\/|OPENAI|api[_-]?key|require\(['"]node:(https?|net)['"]\)|\bfetch\(/i,f);
 }
 const ui=require('./onboarding_ui.js');assert.equal(typeof ui.create,'function');assert.equal(ui.QUESTIONS.length,11);assert.ok(ui.QUESTIONS.includes('allergies'));
 for(const [k,v] of Object.entries(ui.words.q))assert.equal(v.length,3,k);
 const X=require('../product_extensions.cjs');
 assert.ok(X.ASSETS.indexOf('youri_ai_v1/onboarding_ui.js')<X.ASSETS.indexOf('product_extensions_ui.js'));
 assert.ok(X.ASSETS.includes('youri_ai_v1/onboarding.css'));
});

test('intake: the allergy step passes the chosen allergies to Youri AI when moving on',async()=>{
 const got=[];const h=await mountUI({allergies:async x=>{got.push(x);return {ok:true};}});
 const pickRadio=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 const tickBox=(name,v)=>{const i=h.inputs('yo-'+name).find(x=>x.getAttribute('value')===String(v));i.checked=true;i.fire('change');};
 h.button('Start').click();
 pickRadio('goal','fitness');h.button('Volgende').click();pickRadio('experience','beginner');h.button('Volgende').click();
 pickRadio('frequency',2);h.button('Volgende').click();tickBox('days','mon');tickBox('days','thu');h.button('Volgende').click();
 pickRadio('minutes',30);h.button('Volgende').click();tickBox('equipment','mat');h.button('Volgende').click();
 h.button('Volgende').click();h.button('Volgende').click();pickRadio('health','none');h.button('Volgende').click();
 tickBox('allergies','peanut');tickBox('allergies','milk');
 const other=h.inputs('yo-allergy-other')[0];other.value='koriander';other.fire('input');
 h.button('Volgende').click();
 assert.deepEqual(got,[{codes:['peanut','milk'],other:'koriander'}]);
});

// Online (eindreview 2026-12-20): real sign-ups have no fixture name; the front says which accounts are new.
test('online: an account the front marks as new gets the intake without a fixture name',()=>{
 const model=createModel('cohesion'),v=model.view('member3');
 const sc=S.create(model,{accountName:()=>null,isNewAccount:a=>a==='member3'});
 const r=sc.read('member3',body(v,'youri_onboarding_read'));
 assert.equal(r.eligible,true);assert.equal(r.phase,'intake');assert.ok(r.options.goals.length===3);
 const p=sc.read('member3',body(v,'youri_onboarding_propose',{answers:base(),language:'nl'}));
 assert.equal(p.proposal.status,'proposal');
 const m=model.view('member');
 assert.equal(sc.read('member',body(m,'youri_onboarding_read')).eligible,false);
});
