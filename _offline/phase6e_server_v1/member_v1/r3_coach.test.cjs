'use strict';
// Testronde 3 (nepklanten): intake and Youri AI screens in the member's language, honest about the advice, small text fixes.
const test=require('node:test'),assert=require('node:assert/strict');
const IN=require('./intake.js'),C=require('./coach.js'),R=require('../youri_coach_v1/rules.cjs');
const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
const base={goal:'spieren',level:'gevorderd',days:4,weekdays:['mon','tue','thu','fri'],minutes:60,place:'sportschool',food:'alles',meals:4,allergies:'',sex:'m',age:'29',height:'182',weight:'88',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H},postpartum:{state:null,weeks:'',diastase:null,pelvic:null},wish:''};

test('4: an English member\'s intake answers go to Youri AI in English (goal, level, place, nutrition goal)',()=>{
 const [t,n]=IN.forms(base,1,C);
 assert.equal(t.form.answers.goal,'Build muscle');assert.equal(t.form.answers.level,'Advanced');assert.equal(t.form.answers.place,'Gym');
 assert.equal(n.form.answers.goal,'Gain (bulk)');
 assert.doesNotMatch(t.text+n.text,/Spieropbouw|Gevorderd|Sportschool|Aankomen|schema/);
 const [td]=IN.forms(base,2,C);assert.equal(td.form.answers.goal,'Muskelaufbau');assert.equal(td.form.answers.place,'Fitnessstudio');
 assert.equal(IN.forms(base,0,C)[0].form.answers.goal,'Spieropbouw','Dutch stays Dutch');
});
test('4: years after the age in the member\'s language (no "jr" in English or German)',()=>{
 assert.match(IN.ptMessage(base,1),/29 yrs/);assert.doesNotMatch(IN.ptMessage(base,1),/\bjr\b/);
 assert.match(IN.ptMessage(base,2),/29 J\./);assert.match(IN.ptMessage(base,0),/29 jr/);
});
test('4: in English the app says plan, not schema (intake and Youri AI texts)',()=>{
 const en=v=>Array.isArray(v)&&v.length===3&&typeof v[1]==='string'?[v[1]]:v&&typeof v==='object'?Object.values(v).flatMap(en):[];
 for(const [name,T] of [['intake',IN.T],['coach',C.T]])for(const s of en(T))assert.doesNotMatch(s,/schema/i,name+': '+s);
});
test('6: no pregnancy question for a woman of 50 or older; the summary shows the after-birth details',()=>{
 const ingrid={...base,sex:'v',age:'67',health:{...H,bp:true,meds:true,pregnant:null}};
 assert.equal(IN.askPregnant(ingrid),false);assert.equal(IN.READY.health(ingrid),true,'no pregnancy answer needed');
 assert.equal(IN.askPregnant({...base,sex:'v',age:'34'}),true);assert.equal(IN.askPregnant({...base,sex:'v',age:'50'}),false);
 const fleur={...base,sex:'v',age:'31',health:{...H,pregnant:true},postpartum:{state:'bevallen',weeks:'10',diastase:true,pelvic:false}};
 assert.equal(IN.healthLine(fleur,0),'Net bevallen, 10 weken geleden; buikspieren (diastase): ja; bekkenbodemklachten: nee');
 assert.match(IN.healthLine({...fleur,health:{...H,pregnant:true,bp:true}},1),/high blood pressure, Recently gave birth, 10 weeks ago/);
});
test('6: weight in the chat message with a decimal comma in Dutch and German',()=>{
 const a={goal:'Afvallen',meals:4,allergies:'',likes:'',dislikes:'',sex:'v',age:'40',height:'170',weight:'72.5',target:''};
 assert.match(C.formOut(0,'nutrition',a).text,/Gewicht: 72,5 kg/);assert.match(C.formOut(2,'nutrition',a).text,/Gewicht: 72,5 kg/);
 assert.match(C.formOut(1,'nutrition',a).text,/Weight: 72\.5 kg/);
 assert.equal(C.formOut(0,'nutrition',a).form.answers.weight,72.5,'the server still gets a number');
});
test('6: "het schema" (not "hem") after using a schema',()=>{
 for(const k of ['training','nutrition']){assert.match(C.T.doneText[k][0],/^Je vindt het nu/);assert.doesNotMatch(C.T.popWhere[k][0],/\bhem\b|\bhij\b/);}
});
test('2: an exercise you hold shows seconds; the screen list is the same as the server\'s',()=>{
 assert.deepEqual([...C.TIMED].sort(),[...R.TIMED].sort());
 assert.equal(C.repsOf({slug:'plank',reps:{min:20,max:30}},0),'20–30 sec');assert.equal(C.repsOf({slug:'plank',reps:{min:30,max:30}},2),'30 Sek.');
 assert.equal(C.repsOf({slug:'barbell-squat',reps:{min:6,max:10}},1),'6–10');
});
test('1: the intake promises exactly the flow: advice (2), then the button that exists, then the schemas (5 + 5)',()=>{
 for(const L of [0,1,2]){assert.ok(IN.T.costs[L].includes(C.T.agreeAdvice[L]),IN.T.costs[L]);assert.ok(IN.T.ready[L].includes(C.T.agreeAdvice[L]),IN.T.ready[L]);}
});
test('extra: the gentle 15-minute home workout (high blood pressure, heart, pregnancy, joints) has no plank or other hold',()=>{
 const W=require('./wensen.js');
 assert.equal(W.lowImpact({health:{...H,bp:true}}),true);
 const g=W.homeWorkout({gentle:true}),all=[...g.warmup,...g.circuit,...g.cooldown];
 assert.ok(all.every(x=>!R.isTimed(x.slug)&&!/plank|side-bridge|wall-sit/.test(x.slug)&&!x.hold),all.map(x=>x.slug).join());
 assert.ok(g.circuit.some(x=>x.slug==='dead-bug'),'a slow dead bug instead of the plank');
 assert.equal(new Set(g.circuit.map(x=>x.slug)).size,g.circuit.length,'no exercise twice');
 assert.ok(W.homeWorkout({gentle:false}).circuit.some(x=>x.slug==='plank'),'the normal version keeps its plank');
 assert.doesNotMatch(W.T.homeBtnSub.join(' '),/sportschool|gym|Studio/,'neutral text, also for someone who trains at home');
});
