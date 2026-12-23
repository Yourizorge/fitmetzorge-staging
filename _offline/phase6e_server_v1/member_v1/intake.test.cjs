'use strict';
const test=require('node:test'),assert=require('node:assert');
const IN=require('./intake.js');
const ctx=(tier,extra={})=>({d:{member:{intake:null},billing:{tier}},isOwner:false,mem:()=>({}),...extra});
test('welcome intake opens only for Youri AI members, not free/Pro or the owner (Youri 2026-12-22)',()=>{
 assert.equal(IN.blocking(ctx('ai')),true);
 assert.equal(IN.blocking(ctx('free')),false);
 assert.equal(IN.blocking(ctx('pro')),false);
 assert.equal(IN.blocking(ctx('ai',{isOwner:true})),false);
 assert.equal(IN.blocking({...ctx('ai'),d:{member:{intake:{goal:'fitter'}},billing:{tier:'ai'}}}),false);
});
test('answers become Youri AI forms; severe pain gives no training form, diet goes to the blocked foods',()=>{
 const C=require('./coach.js');
 const a={goal:'spieren',level:'beetje',days:4,minutes:60,place:'sportschool',food:'vegetarisch',meals:5,allergies:'noten',sex:'m',age:'30',height:'182',weight:'78,5',
  pain:true,injury:{area:'knie',severe:true,seen:null,advice:'',consent:false},wish:''};
 const f=IN.forms(a,0,C);
 assert.equal(f.length,1);assert.equal(f[0].form.kind,'nutrition');assert.equal(f[0].form.answers.weight,78.5);
 assert.deepEqual(IN.excluded(a),['noten','vlees','vis']);
 const g=IN.forms({...a,pain:false},0,C);assert.deepEqual(g.map(x=>x.form.kind),['training','nutrition']);
});
test('intake: the target weight goes into the nutrition form (Youri 2026-12-22)',()=>{
 const Coach=require('./coach.js');
 const a={goal:'afvallen',level:'beginner',days:3,place:'sportschool',minutes:45,food:'alles',meals:4,wish:'',sex:'v',age:'31',height:'170',weight:'80',target:'70',pain:false,injury:{},allergies:''};
 const list=IN.forms(a,0,Coach);
 assert.equal(list.find(x=>x.form.kind==='nutrition').form.answers.target,70);
});
// ---- Review 2026-12-22 (browsertest "Marieke" + gezondheidscheck + PT-klanten) ----
const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
test('health check: a step after pain, all five questions must be answered; any yes is flagged',()=>{
 assert.ok(IN.STEPS.indexOf('health')===IN.STEPS.indexOf('pain')+1);
 assert.equal(IN.READY.health({healthOk:true,health:{...H,bp:null}}),false); // R7: with the consent box ticked
 assert.equal(IN.READY.health({healthOk:true,health:H}),true);
 assert.equal(IN.healthFlag(H),false);assert.equal(IN.healthFlag({...H,meds:true}),true);assert.equal(IN.healthFlag(null),false);
});
test('body step: a clear message instead of a grey button without explanation (age 4, weight, height)',()=>{
 const a={age:'4',weight:'70',height:'',target:''};
 assert.match(IN.bodyProblem(a,0),/18/);
 assert.equal(IN.bodyProblem({...a,age:'30'},0),'');
 assert.match(IN.bodyProblem({...a,age:'30',weight:'7'},0),/30 en 300/);
 assert.match(IN.bodyProblem({...a,age:'30',height:'20'},1),/100/);
 assert.equal(IN.bodyProblem({...a,age:''},0),'','nothing typed yet: no message');
});
test('PT client: the intake answers (also the health check) become one message to Youri, in the member\'s language',()=>{
 const a={goal:'afvallen',level:'beginner',weekdays:['tue','thu'],days:2,minutes:45,place:'thuis_niets',food:'alles',meals:3,allergies:'noten',sex:'v',age:'40',height:'168',weight:'82',target:'75',
  pain:true,injury:{area:'knie',severe:false,seen:false,advice:'',consent:true},health:{...H,bp:true},wish:'Meer energie',healthOk:true};
 const nl=IN.ptMessage(a,0);
 assert.match(nl,/intake/i);assert.match(nl,/Afvallen/);assert.match(nl,/knie/);assert.match(nl,/hoge bloeddruk/i);assert.match(nl,/Meer energie/);
 assert.ok(nl.length<=1000);
 assert.match(IN.ptMessage(a,1),/high blood pressure/i);assert.match(IN.ptMessage(a,2),/Bluthochdruck/i);
 assert.match(IN.ptMessage({...a,health:H},0),/geen/i);
});
test('PT client sees Youri (the person) in the intake texts, an AI member sees Youri AI',()=>{
 const pt={d:{member:{client:true},billing:{tier:'ai'}},isOwner:false,lang:0},ai={d:{member:{client:false},billing:{tier:'ai'}},isOwner:false,lang:0};
 assert.doesNotMatch(IN.text(pt,'hiText'),/Youri AI/);assert.match(IN.text(pt,'hiText'),/Youri/);
 assert.match(IN.text(ai,'hiText'),/Youri AI/);
});
// ---- Youri 2026-12-22: the health check is "purely so Youri AI knows what to keep in mind and builds a safe schema" ----
test('health check: a yes is no stop any more; the text says Youri AI builds a safe schema (nl/en/de), GP as advice, no caffeine line',()=>{
 assert.equal(IN.T.healthStop,undefined,'no stop text any more');
 for(const [i,re] of [[0,/Youri AI houdt hier rekening mee.*veilig/],[1,/Youri AI takes this into account.*safe/],[2,/Youri AI berücksichtigt das.*sicher/]]){
  const s=IN.T.healthYes[i];
  assert.match(s,re);assert.match(s,[/huisarts/,/GP/,/Hausarzt/][i]);
  assert.doesNotMatch(s,/cafe|caffeine|Koffein|pre-workout|geen schema|no schema|keinen Plan/i);
 }
});
test('health check: an AI member with a yes still gets the schema advice (training and nutrition forms go to Youri AI)',async()=>{
 const Coach=require('./coach.js');globalThis.FMZMemberCoach=Coach;
 const calls=[],toasts=[],m={};
 const c={lang:0,isOwner:false,d:{member:{intake:null,client:false},billing:{tier:'ai'},coach:{consent:true}},mem:()=>m,rerender(){},toast:(t,bad)=>toasts.push([t,!!bad]),go:p=>calls.push('go:'+p),load:async()=>{},
  req:async(op,body)=>{calls.push(op);if(op==='member_intake_save')return {ok:true,client:false,intake:{goal:'fitter',health:body.health},body:[],today:'2026-12-22'};
   if(op==='member_body')return {ok:true,client:false,body:[]};return {ok:true,consent:true};}};
 m.a={goal:'fitter',level:'beginner',days:3,weekdays:['mon','wed','fri'],minutes:45,place:'sportschool',food:'alles',meals:4,allergies:'',sex:'v',age:'45',height:'168',weight:'80',target:'',
  pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H,bp:true,meds:true},wish:'',aiConsent:true};m.step='summary';
 await IN.save(c,{ai:true});
 const sends=calls.filter(x=>x==='coach_send');
 assert.equal(sends.length,2,JSON.stringify(calls));
 assert.ok(calls.includes('go:ai'),'goes to Youri AI, not back to Vandaag with a stop');
 assert.ok(!toasts.some(([,bad])=>bad),JSON.stringify(toasts));
});
// ---- Browsertest nepklanten 2026-12-22 (Kees 67 sportschool "Gezond en fit blijven"; Sophie net bevallen, vegetarisch) ----
const NEPA=(o={})=>({healthOk:true,goal:'gezond',level:'beginner',days:3,weekdays:['mon','wed','fri'],minutes:45,place:'sportschool',food:'vegetarisch',meals:4,allergies:'Noten',sex:'v',age:'34',height:'168',weight:'60',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H,pregnant:true},postpartum:{state:'bevallen',weeks:'12',diastase:true,pelvic:null},wish:'Ik wil sterker worden voor het tillen van de baby',...o});
test('nepklanten: every intake answer lands in the right field of the AI request',()=>{
 const C=require('./coach.js'),list=IN.forms(NEPA(),0,C),t=list.find(x=>x.form.kind==='training'),n=list.find(x=>x.form.kind==='nutrition');
 // goal and place stay what the member chose
 assert.equal(t.form.answers.goal,'Gezond en fit blijven');assert.equal(t.form.answers.place,'Sportschool');assert.equal(t.form.answers.minutes,45);
 // the note for Youri is no "Leuk / lekker"
 assert.equal(t.form.answers.likes,null);assert.equal(n.form.answers.likes,null);
 assert.doesNotMatch(t.text,/Leuk \/ lekker: Ik wil/);assert.match(t.text,/Voor Youri: Ik wil sterker worden/);
 // vegetarian: only as foods they do not eat, not also as "lekker"
 assert.equal(n.form.answers.allergies,'Noten, vlees, vis');assert.doesNotMatch(n.text,/Leuk \/ lekker: vegetarisch/);assert.match(n.text,/Eten: Vegetarisch/);
 // the health answer (with the after-birth details) is in the list for the AI
 for(const x of [t,n]){assert.match(x.text,/Gezondheid: zwanger of net bevallen/);assert.match(x.text,/Net bevallen, 12 weken geleden; buikspieren \(diastase\): ja; bekkenbodemklachten: weet ik niet/);}
 assert.match(IN.forms(NEPA({health:H,postpartum:undefined,sex:'m'}),0,C)[0].text,/Gezondheid: geen van de gezondheidsvragen/);
 assert.equal(IN.forms(NEPA({goal:'balans'}),0,C)[0].form.answers.goal,'Vallen voorkomen / balans');
 // testronde 3: "meestal vegetarisch" = no meat or fish in the schema
 assert.equal(IN.forms(NEPA({food:'flexitarisch'}),0,C).find(x=>x.form.kind==='nutrition').form.answers.allergies,'Noten, vlees, vis');
});
test('nepklanten: a man gets no pregnancy question; after a pregnancy yes the follow-up questions must be answered',()=>{
 const man={healthOk:true,sex:'m',health:{bp:false,heart:false,diabetes:false,meds:false,pregnant:null},postpartum:{state:null,weeks:'',diastase:null,pelvic:null}};
 assert.equal(IN.READY.health(man),true);
 const woman={healthOk:true,sex:'v',health:{...H,pregnant:true},postpartum:{state:null,weeks:'',diastase:null,pelvic:null}};
 assert.equal(IN.READY.health(woman),false,'zwanger or bevallen first');
 assert.equal(IN.READY.health({...woman,postpartum:{...woman.postpartum,state:'bevallen'}}),true,'weeks may stay empty');
 assert.equal(IN.READY.health({...woman,postpartum:{...woman.postpartum,state:'bevallen',weeks:'abc'}}),false);
});
test('nepklanten: new intake options: goal balans, 15 and 20 minutes, mostly vegetarian',()=>{
 assert.ok(IN.T.goals.balans);assert.ok(IN.T.foods.flexitarisch);
 assert.match(IN.T.goals.balans[0][0],/Vallen voorkomen/);assert.match(IN.T.foods.flexitarisch[0][0],/Meestal vegetarisch/);
});
test('nepklanten: the intake saves health for a man without a pregnancy answer, and the after-birth details',async()=>{
 const Coach=require('./coach.js');globalThis.FMZMemberCoach=Coach;
 const bodies={},m={};
 const c={lang:0,isOwner:false,d:{member:{intake:null,client:false},billing:{tier:'ai'},coach:{consent:true}},mem:()=>m,rerender(){},toast(){},go(){},load:async()=>{},
  req:async(op,body)=>{bodies[op]=body;if(op==='member_intake_save')return {ok:true,client:false,intake:{},body:[],today:'2026-12-22'};return {ok:true,consent:true};}};
 m.a={...NEPA(),aiConsent:true};m.step='summary';
 await IN.save(c,{ai:false});
 assert.deepEqual(bodies.member_intake_save.postpartum,{state:'bevallen',weeks:12,diastase:true,pelvic:null});
 m.a={...NEPA({sex:'m',health:{bp:true,heart:false,diabetes:false,meds:true,pregnant:null}}),aiConsent:true};
 await IN.save(c,{ai:false});
 assert.equal(bodies.member_intake_save.health.pregnant,false);assert.equal(Object.hasOwn(bodies.member_intake_save,'postpartum'),false);
});
