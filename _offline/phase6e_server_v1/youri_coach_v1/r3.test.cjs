'use strict';
// Testronde 3 (nepklanten Ingrid 67, Mo 29 Engelstalig, Fleur net bevallen): advies eerst, schema's pas na akkoord,
// schema's die bij de persoon passen, meestal vegetarisch zonder vlees en vis, alles in de taal van het lid.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./claude_chat.cjs'),Sim=require('./sim.cjs'),R=require('./rules.cjs'),S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const IN=require('../member_v1/intake.js'),Coach=require('../member_v1/coach.js');
const catalog=require('../oefeningen_v1/catalog.json');
const H={bp:false,heart:false,diabetes:false,meds:false,pregnant:false};
const A='16000000-0000-4000-8000-000000000031',OWNER='16000000-0000-4000-8000-0000000000ff',T0=Date.UTC(2026,11,22,12);
const NOW=Date.UTC(2026,11,22,12);
const INGRID={goal:'balans',level:'beginner',days:2,weekdays:['tue','fri'],minutes:20,place:'thuis_niets',food:'alles',meals:4,allergies:'',sex:'v',age:'67',height:'165',weight:'70',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H,bp:true,meds:true},postpartum:{state:null,weeks:'',diastase:null,pelvic:null},wish:'',healthOk:true};
const MO={goal:'spieren',level:'gevorderd',days:4,weekdays:['mon','tue','thu','fri'],minutes:60,place:'sportschool',food:'alles',meals:4,allergies:'',sex:'m',age:'29',height:'182',weight:'88',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H},postpartum:{state:null,weeks:'',diastase:null,pelvic:null},wish:'',healthOk:true};
const FLEUR={goal:'fitter',level:'beetje',days:3,weekdays:['mon','wed','fri'],minutes:45,place:'sportschool',food:'flexitarisch',meals:4,allergies:'',sex:'v',age:'31',height:'170',weight:'68',target:'',
 pain:false,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:{...H,pregnant:true},postpartum:{state:'bevallen',weeks:'10',diastase:true,pelvic:false},wish:'',healthOk:true};
const intakeRecord=a=>({goal:a.goal,level:a.level,days:a.weekdays.length,weekdays:[...a.weekdays],place:a.place,minutes:a.minutes,food:a.food,meals:a.meals,wish:'',
 health:Object.fromEntries(Object.keys(H).map(k=>[k,a.health[k]===true])),...(a.postpartum.state?{postpartum:{state:a.postpartum.state,weeks:Number(a.postpartum.weeks)||null,diastase:a.postpartum.diastase,pelvic:a.postpartum.pelvic}}:{}),at:T0});
// The whole route as the app does it: intake forms -> coach_send (twice) -> "Klinkt goed, maak het maar" -> proposals.
async function run(a,lang){
 const store=S.memory(),spent=[],COST={coach_chat:1,coach_adjust:1,coach_training:5,coach_nutrition:5};let left=30;
 const co=C.create({client:Sim.create({catalog}),model:'sim',catalog});
 const svc=Svc.create({store,coach:co,mode:'sim',slugs:new Set(catalog.map(c=>c.slug)),ownerActor:OWNER,now:()=>NOW,
  check:async(x,op)=>left>=COST[op]?{ok:true}:{ok:false,code:'ai_credit_empty'},
  spend:async(x,op)=>{if(left<COST[op])return {ok:false};left-=COST[op];spent.push(op);return {ok:true,cost:COST[op],left};},
  personFor:async()=>({})});
 const op=(operation,input={})=>svc.handle(A,{operation,input});
 const d=await store.load(A);await store.apply(A,d.revision,[{op:'intake_put',record:intakeRecord(a)},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000},{op:'body_put',record:{day:'2026-12-22',weight:Number(a.weight),waist:null,chest:null,hips:null}}]);
 assert.equal((await op('coach_consent',{consent:true,photos:false})).ok,true);
 const L=['nl','en','de'].indexOf(lang);
 assert.equal((await op('coach_profile',{sex:a.sex,age:Number(a.age),height:Number(a.height),excluded:IN.excluded(a)})).ok,true);
 let v;for(const f of IN.forms(a,L,Coach)){v=await op('coach_send',{text:f.text,language:lang,form:f.form});assert.equal(v.ok,true,JSON.stringify(v));}
 const afterAdvice={spent:[...spent],left,proposals:v.proposals.length,chat:v.chat};
 assert.equal(Coach.adviceWaiting(v),true,'the "sounds good" button shows after the advice');
 v=await op('coach_send',{text:Coach.T.agreeAdvice[L],language:lang});
 return {afterAdvice,v,spent,left,store};
}
const planOf=(v,k)=>v.proposals.find(p=>p.kind===k)?.data;

test('1: intake advice costs 2 AI actions; the schemas come only after the yes and cost 5 + 5',async()=>{
 const r=await run(INGRID,'nl');
 assert.deepEqual(r.afterAdvice.spent,['coach_chat','coach_chat']);assert.equal(r.afterAdvice.left,28);assert.equal(r.afterAdvice.proposals,0,'no schema before the yes');
 assert.ok(r.afterAdvice.chat.filter(m=>m.from==='ai').every(m=>/\?\s*$/.test(m.text)),'every advice asks whether it sounds good');
 assert.deepEqual(r.spent.slice(2).sort(),['coach_nutrition','coach_training']);assert.equal(r.left,18);
 assert.deepEqual(r.v.proposals.map(p=>p.kind).sort(),['nutrition','training']);
 // the texts promise exactly this and name the button that exists
 const btn=Coach.T.agreeAdvice[0];
 assert.ok(IN.T.ready[0].includes(btn),IN.T.ready[0]);assert.match(IN.T.costs[0],/2 AI-acties/);assert.match(IN.T.costs[0],/12 AI-acties/);
 for(const L of [1,2])assert.ok(IN.T.ready[L].includes(Coach.T.agreeAdvice[L]),IN.T.ready[L]);
});
test('1: a propose tool in the form turn is refused: advice first (also with real Claude)',async()=>{
 const calls=[];const script=[{stop_reason:'tool_use',content:[{type:'tool_use',id:'a',name:'schema_voorstel',input:{name:'X',explanation:'x',cardio:'x',pain_checked:true,days:[{day:'mon',exercises:[{slug:'bodyweight-squat',sets:3,reps:{min:8,max:12},rest:60,load:null}]}]}}],usage:{}},
  {stop_reason:'end_turn',content:[{type:'text',text:'Mijn advies: ... Klinkt dat goed?'}],usage:{}}];
 const client={beta:{messages:{create:async req=>{calls.push(structuredClone(req));return script.shift();}}}};
 const out=await C.create({client,model:'m',catalog}).talk({form:'training',history:[{from:'lid',text:'Mijn antwoorden voor een nieuw trainingsschema:'}],summary:'{}',language:'nl',limits:{training:3,nutrition:3},
  person:{sex:'v',age:40,height:170,weight:60,excluded:[]},now:NOW,prefs:{training:null,nutrition:null}});
 assert.equal(out.ok,true);assert.equal(out.proposals.length,0);
 const res=calls[1].messages.at(-1).content[0];assert.equal(res.is_error,true);assert.match(res.content,/advice first/i);
});
test('2: Ingrid (67, beginner, blood pressure, balance, home 2x20) gets a gentle home schema with real balance work',async()=>{
 const {v}=await run(INGRID,'nl'),p=planOf(v,'training'),plan=p.plan,all=plan.days.flatMap(d=>d.exercises.map(e=>e.slug));
 assert.ok(!all.some(s=>/(^|-)push-ups?$/.test(s)&&!/^(incline|wall)-/.test(s)),'push-ups against the wall or counter: '+all);
 assert.ok(!all.some(s=>/lunge|single-leg-glute-bridge|split-squat|plank/.test(s)),all.join());
 assert.ok(plan.days.every(d=>d.exercises.some(e=>R.isBalance(e.slug))),'standing balance work every day');
 assert.match(plan.name,/thuis/i);assert.doesNotMatch(plan.name+plan.about,/buiten/i);
 assert.match(p.explanation,/één been/);
 assert.deepEqual(R.fitsChoices('training',plan,{prefs:{training:{level:'Beginner',weekdays:['tue','fri'],minutes:20,goal:'Vallen voorkomen / balans'}},health:{...H,bp:true,meds:true},age:67,minutes:20}),[]);
});
test('2: Mo (advanced, gym 4x60, muscle) gets barbell basics in an upper/lower split, not 4x the same full body',async()=>{
 const {v}=await run(MO,'en'),p=planOf(v,'training'),plan=p.plan,all=plan.days.flatMap(d=>d.exercises);
 assert.ok(all.some(e=>R.isBarbell(e.slug)),'barbell lifts');
 for(const s of ['barbell-squat','barbell-bench-press'])assert.ok(all.some(e=>e.slug===s),s);
 assert.ok(all.some(e=>/deadlift/.test(e.slug)),'a deadlift');
 assert.ok(new Set(plan.days.map(d=>d.exercises.map(e=>e.slug).join())).size>1,'not 4x the same day');
 assert.ok(plan.days.every(d=>!R.fullBodyDay(d)),'upper/lower days');
 assert.doesNotMatch(plan.name+p.explanation,/short workouts|building up calmly|korte|rustig opbouwen/i);
 for(const e of all)if(R.isTimed(e.slug))assert.ok(e.reps.min>=10,'seconds: '+e.slug);
 assert.deepEqual(R.fitsChoices('training',plan,{prefs:{training:{level:'Advanced',place:'Gym',weekdays:['mon','tue','thu','fri'],minutes:60}},age:29,minutes:60}),[]);
});
test('2+7: Fleur (after birth, 45 min) gets holds in seconds, fitting her time, and the view says max 7 of 10',async()=>{
 const {v}=await run(FLEUR,'nl'),plan=planOf(v,'training').plan,all=plan.days.flatMap(d=>d.exercises);
 for(const e of all)if(R.isTimed(e.slug))assert.ok(e.reps.min>=10,'seconds: '+e.slug);
 for(const d of plan.days){const m=R.sessionMinutes(d.exercises);assert.ok(m<=45*1.1&&m>=45*0.7,String(m));}
 assert.equal(v.maxRpe,7);
 assert.equal(R.maxRpe({health:{...H,heart:true}}),6);assert.equal(R.maxRpe({health:H,age:30}),null);assert.equal(R.maxRpe({health:H,age:70}),7);
});
test('3: "meestal vegetarisch" = no meat or fish, and the text does not promise something else',async()=>{
 const {v}=await run(FLEUR,'nl'),p=planOf(v,'nutrition'),names=p.plan.meals.flatMap(m=>m.items.map(i=>i.name)).join(' ').toLowerCase();
 assert.doesNotMatch(names,/kip|zalm|vis|vlees/);
 assert.deepEqual(IN.excluded(FLEUR),['vlees','vis']);
});
test('3: the nutrition check catches meat and fish also in English and German names, and "kip" blocks "Kipfilet"',()=>{
 const plan=n=>({id:'x',name:'Food',kcal:2000,meals:[{name:'Lunch',moment:'12:00',items:[{name:n,grams:100,kcal:2000,protein:20,carbs:0,fat:2}]}]});
 const p={sex:'m',age:30,height:180,weight:80};
 for(const [n,w] of [['Chicken breast','vlees'],['Salmon fillet','vis'],['Hähnchenbrust','vlees'],['Kipfilet','kip'],['Lachsfilet','vis'],['Peanut butter','pinda']])
  assert.ok(R.checkNutrition(plan(n),{...p,excluded:[w]}).problems?.includes('excluded:'+w),n+' / '+w);
 assert.equal(R.checkNutrition(plan('Peanut butter'),{...p,excluded:['melk']}).ok,true,'peanut butter is no dairy');
 assert.equal(R.checkNutrition(plan('Chickpeas'),{...p,excluded:['kip']}).ok,true,'chickpeas are no chicken');
});
test('3: a change request "zonder kip en vis" really changes the nutrition schema, as an adjustment (1 action, not 5)',async()=>{
 const r=await run(MO,'nl'),store=r.store;
 const p=r.v.proposals.find(x=>x.kind==='nutrition');assert.match(JSON.stringify(p.data.plan),/Kipfilet|Zalm/i);
 const d=await store.load(A);await store.apply(A,d.revision,[{op:'plan_put',kind:'nutrition',plan:p.data.plan,source:'ai',at:NOW}]);
 const co=C.create({client:Sim.create({catalog}),model:'sim',catalog});
 const sum=JSON.stringify({own_nutrition:p.data.plan,member_prefs:{nutrition:{meals:4}},person:{sex:'m',age:29,height_cm:182,weight_kg:88},excluded_foods:[]});
 const out=await co.talk({history:[{from:'lid',text:'Kun je mijn voeding zonder kip en vis maken?'}],summary:sum,language:'nl',limits:{training:3,nutrition:3},
  person:{sex:'m',age:29,height:182,weight:88,excluded:[]},current:{training:null,nutrition:p.data.plan},now:NOW,prefs:{training:null,nutrition:{meals:4}}});
 const q=out.proposals[0];assert.equal(q?.kind,'adjust_nutrition',JSON.stringify(out));
 assert.doesNotMatch(q.data.plan.meals.flatMap(m=>m.items.map(i=>i.name)).join(' '),/Kip|Zalm/);
 // an "adjustment" that changes nothing is sent back to Claude
 const same=C.create({client:{beta:{messages:{create:async()=>({stop_reason:'end_turn',content:[]})}}},model:'m',catalog}).propose('voeding_aanpassen',{...structuredClone(p.data.plan),explanation:'x'},
  {current:{nutrition:p.data.plan},person:{sex:'m',age:29,height:182,weight:88,excluded:[]},prefs:{training:null,nutrition:null},limits:{nutrition:3},now:NOW});
 assert.equal(same.ok,false);assert.match(same.message,/changes nothing/);
});
test('4: an English member gets everything in English (advice, schema, cardio, food, practice line), plans not schemas',async()=>{
 const {v,afterAdvice}=await run(MO,'en');
 const texts=[...afterAdvice.chat.map(m=>m.text),...v.chat.map(m=>m.text),...v.proposals.flatMap(p=>[p.data.plan.name,p.data.plan.about||'',p.data.plan.cardio||'',p.data.explanation,
  ...(p.data.plan.meals||[]).flatMap(m=>[m.name,...m.items.map(i=>i.name)])])].join('\n');
 assert.doesNotMatch(texts,/Spieropbouw|Gevorderd|Sportschool|Hele lichaam|Havermout|Kipfilet|Gezond eten|Ontbijt|Avondeten|Oefenmodus|Ja, gebruiken|dagen|keer per week|\bjr\b|Claude/,texts);
 assert.doesNotMatch(texts,/schema/i,'"plan" in English');
 assert.match(texts,/Yes, use it|Sounds good, make it/);
});
test('4: German member: the practice line and schema in German',async()=>{
 const {v}=await run({...MO,level:'beetje'},'de');
 const t=v.proposals.map(p=>p.data.plan.name+' '+p.data.explanation).join(' ');
 assert.doesNotMatch(t,/Hele lichaam|Gezond eten|Oefenmodus|sportschool/i,t);
 assert.match(v.chat.at(-1).text,/Ja, verwenden/);
});
test('5: AI text is never cut in the middle of a word',()=>{
 const long='Rek na afloop rustig. '.repeat(40)+'Houd elke rekoefening 20-30 seconden vast.';
 const out=R.cutText(long,600);assert.ok(out.length<=601);assert.doesNotMatch(out,/\bvas$|\bvas…$/);assert.match(out,/[.…]$/);
 const p=C.create({client:{beta:{messages:{create:async()=>({})}}},model:'m',catalog}).propose('schema_voorstel',{name:'Thuis',explanation:'woord '.repeat(200)+'vasthouden.',cardio:'Wandelen.',pain_checked:true,
  days:[{day:'mon',exercises:[{slug:'bodyweight-squat',sets:3,reps:{min:8,max:12},rest:60,load:null}]},{day:'thu',exercises:[{slug:'incline-push-up',sets:3,reps:{min:8,max:12},rest:60,load:null}]}]},
  {form:null,advised:{training:true},prefs:{training:null,nutrition:null},limits:{training:3},person:{},now:NOW});
 assert.equal(p.ok,true,p.message);assert.match(p.proposal.data.explanation,/(woord|vasthouden\.)…?$/);assert.match(p.proposal.data.plan.about,/(woord|vasthouden\.)…?$/);
});
test('2: rules: gentle start, holds in seconds, standing balance only, no full body two days in a row, barbell basics for advanced gym',()=>{
 const ex=(slug,reps=[8,12])=>({slug,sets:3,reps:{min:reps[0],max:reps[1]},rest:60,load:null});
 const day=(d,...xs)=>({day:d,exercises:xs});
 assert.deepEqual(R.slugProblems('push-ups',{age:67,prefs:{training:{level:'Beginner'}}}),['gentle:push-ups']);
 assert.deepEqual(R.slugProblems('incline-push-up',{age:67,prefs:{training:{level:'Beginner'}}}),[]);
 assert.deepEqual(R.slugProblems('bodyweight-walking-lunge',{age:67,health:{...H,bp:true}}),['gentle:bodyweight-walking-lunge']);
 assert.deepEqual(R.slugProblems('push-ups',{age:40,prefs:{training:{level:'Beginner'}}}),[]);
 assert.equal(R.isBalance('single-leg-glute-bridge'),false);assert.equal(R.isBalance('standing-calf-raises'),true);
 assert.deepEqual(R.fitsChoices('training',{days:[day('mon',ex('plank'))]},{}),['timed:plank']);
 assert.deepEqual(R.fitsChoices('training',{days:[day('mon',ex('plank',[20,30]))]},{}),[]);
 assert.equal(R.checkTraining({id:'x',name:'x',days:[day('mon',ex('plank',[30,45])),day('wed',ex('plank',[30,45]))]},new Set(['plank'])).ok,true,'seconds up to 120 for holds');
 const fb=d=>day(d,ex('barbell-squat'),ex('barbell-bench-press'));
 assert.deepEqual(R.fitsChoices('training',{days:[fb('mon'),fb('tue')]},{}),['full_body_in_a_row:tue']);
 assert.deepEqual(R.fitsChoices('training',{days:[fb('mon'),fb('wed'),fb('fri')]},{}),[]);
 assert.deepEqual(R.fitsChoices('training',{days:[day('mon',ex('leg-press')),day('thu',ex('machine-bench-press'))]},{prefs:{training:{level:'Gevorderd',place:'Sportschool'}}}),['barbell_basics']);
});
test('6+7: coach view carries maxRpe for the training screen; nothing for a member without limits',async()=>{
 const store=S.memory(),svc=Svc.create({store,coach:{talk:async()=>({ok:true,text:'x',proposals:[]})},mode:'sim',slugs:new Set(),ownerActor:OWNER,now:()=>NOW,check:async()=>({ok:true}),spend:async()=>({ok:true})});
 assert.equal((await svc.handle(A,{operation:'coach_read',input:{}})).maxRpe,null);
 const d=await store.load(A);await store.apply(A,d.revision,[{op:'intake_put',record:intakeRecord(INGRID)},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000}]);
 assert.equal((await svc.handle(A,{operation:'coach_read',input:{}})).maxRpe,7);
});
test('7: member_read (Vandaag/Training) also carries maxRpe: Fleur after the birth 7, a healthy member null',async()=>{
 const MS=require('../member_v1/service.cjs'),store=S.memory(),svc=MS.create({store,ownerActor:OWNER,now:()=>NOW});
 assert.equal((await svc.handle(A,{operation:'member_read'})).maxRpe,null);
 const d=await store.load(A);await store.apply(A,d.revision,[{op:'intake_put',record:intakeRecord(FLEUR)},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000}]);
 assert.equal((await svc.handle(A,{operation:'member_read'})).maxRpe,7);
});
