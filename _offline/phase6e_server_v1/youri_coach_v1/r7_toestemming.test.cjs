'use strict';
// R7 (juridische check 2026-12-23, punt 7): the health answers go to Claude (Anthropic) only with the member's own consent
// for them (member_v1/gezondheid_toestemming.cjs). Without it Claude gets "unknown" and the careful rules, never the answers.
// Scripted coach / fake Claude only: no network, no key.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),G=require('../member_v1/gezondheid_toestemming.cjs'),Svc=require('./service.cjs'),C=require('./claude_chat.cjs');
const A='16000000-0000-4000-8000-0000000000a8',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,23,12);
const HEALTH={bp:false,heart:true,diabetes:true,meds:false,pregnant:true};
const PP={state:'bevallen',weeks:10,diastase:true,pelvic:false};
const INTAKE={goal:'fitter',level:'beginner',days:2,weekdays:['mon','thu'],place:'sportschool',minutes:45,food:'alles',meals:3,wish:'',at:T,health:HEALTH,postpartum:PP};
function setup({client=false}={}){
 const store=S.memory(),answers=[];
 const coach={talk:async input=>{answers.push(input);return {ok:true,text:'Antwoord.',proposals:[],usage:{input:1,output:1}};}};
 const svc=Svc.create({store,coach,mode:'sim',slugs:new Set(['push-ups']),ownerActor:OWNER,now:()=>T,check:async()=>({ok:true}),spend:async()=>({ok:true,cost:1,left:99}),
  isClient:async()=>client,isPt:async()=>false,shares:async()=>true,personFor:async()=>({age:30,height:170,weight:70})});
 return {svc,store,answers,op:(operation,input={},actor=A)=>svc.handle(actor,{operation,input})};
}
async function seed(store,{consent}){
 const d=await store.load(A);
 await store.apply(A,d.revision,[{op:'intake_put',record:INTAKE},...(consent?[{op:'health_consent',consent:true,version:G.VERSION,at:T}]:[])]);
}

test('without the health consent: Claude gets "unknown", not the answers or the after-birth details',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});await seed(s.store,{consent:false});
 assert.equal((await s.op('coach_send',{text:'Hoe train ik veilig?',language:'nl'})).ok,true);
 const q=s.answers[0];
 assert.deepEqual(q.health,G.UNKNOWN);
 assert.equal(q.intake.postpartum,undefined);
 const sum=JSON.parse(q.summary);
 assert.equal(sum.health_screening,'not shared');assert.equal(sum.intake.postpartum,undefined);
 assert.doesNotMatch(q.summary,/"heart"|"diabetes"|bevallen|diastase/);
 assert.equal(sum.max_rpe,7,'the careful standard');
});

test('with the health consent: the answers go along, as before',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});await seed(s.store,{consent:true});
 await s.op('coach_send',{text:'Hoe train ik veilig?',language:'nl'});
 const q=s.answers[0],sum=JSON.parse(q.summary);
 assert.deepEqual(q.health,HEALTH);assert.deepEqual(q.intake.postpartum,PP);
 assert.deepEqual(sum.health_screening,HEALTH);assert.equal(sum.max_rpe,6);
});

test('Youri sparring about a PT client: no health answers without the client\'s own health consent',async()=>{
 const s=setup({client:true});
 await s.op('coach_consent',{consent:true,photos:false});await seed(s.store,{consent:false});
 const r=await s.op('owner_coach_spar',{member:A,text:'Hoe gaat het met haar?',history:[]},OWNER);
 assert.equal(r.ok,true,JSON.stringify(r));
 const q=s.answers.at(-1);
 assert.deepEqual(q.health,G.UNKNOWN);assert.doesNotMatch(q.summary,/"heart"|bevallen/);
});

test('claude_chat: "unknown" gives careful rules in the prompt, no caffeine, and never "answered yes"',async()=>{
 const calls=[];
 const client={beta:{messages:{create:async req=>{calls.push(req);return {stop_reason:'end_turn',content:[{type:'text',text:'ok'}],usage:{input_tokens:1,output_tokens:1}};}}}};
 const c=C.create({client,model:'claude-sonnet-5-5',catalog:[{slug:'push-ups',name_en:'Push-Ups',primary:'chest',secondary:[],equipment:'Body Only'}]});
 await c.talk({history:[{from:'lid',text:'Hoi'}],summary:'{}',language:'nl',limits:{training:1,nutrition:1},person:{sex:'v',age:30,height:170,weight:70,excluded:[]},health:G.UNKNOWN});
 const sys=calls[0].system.map(b=>b.text).join('\n');
 assert.match(sys,/did not share/i);assert.match(sys,/careful/i);assert.match(sys,/Valsalva/);
 assert.doesNotMatch(sys,/answered yes to/);assert.doesNotMatch(sys,/optional caffeine/i);assert.match(sys,/never advise caffeine/i);
});

// Review r7: the intake chat message once held a "Gezondheid: …" line (and the after-birth line). Without a current health
// consent those lines never go to Claude, and withdrawing the consent removes them from the stored chat too.
const INTAKE_MSG=['Maak een trainingsschema voor mij:','- Doel: Fitter worden','- Gezondheid: hartklachten/pijn op de borst/flauwvallen, diabetes','- Net bevallen, 10 weken geleden; buikspieren (diastase): ja; bekkenbodemklachten: nee','- Voor Youri: rug sparen','','Dank je!'].join('\n');
async function seedChat(store,{consent}){
 const d=await store.load(A);
 await store.apply(A,d.revision,[{op:'intake_put',record:INTAKE},{op:'ai_msg',record:{id:'m-intake',from:'lid',text:INTAKE_MSG,at:T-1000}},
  {op:'ai_msg',record:{id:'m-pp',from:'lid',text:'Health: high blood pressure',at:T-900}},{op:'ai_msg',record:{id:'m-ai',from:'ai',text:'Gezondheid: ik let op je hart.',at:T-800}},
  ...(consent?[{op:'health_consent',consent:true,version:G.VERSION,at:T-2000}]:[])]);
}
test('without the health consent the health lines of old intake messages are not sent to Claude',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});await seedChat(s.store,{consent:false});
 await s.op('coach_send',{text:'Hoe train ik veilig?',language:'nl'});
 const hist=s.answers[0].history.map(m=>m.text).join('\n');
 assert.doesNotMatch(hist,/hartklachten|diabetes|bevallen|diastase|blood pressure/);
 assert.match(hist,/Doel: Fitter worden/);assert.match(hist,/Voor Youri: rug sparen/);assert.match(hist,/Hoe train ik veilig/);
 assert.ok(!s.answers[0].history.some(m=>m.text===''),'a message with only a health line is left out, not sent empty');
});
test('with the health consent the intake message goes along whole',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});await seedChat(s.store,{consent:true});
 await s.op('coach_send',{text:'Hoe train ik veilig?',language:'nl'});
 assert.match(s.answers[0].history.map(m=>m.text).join('\n'),/hartklachten.*\n.*Net bevallen/);
});
test('withdrawing the health consent also removes the health lines from the stored chat (Youri AI and PT chat)',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});await seedChat(s.store,{consent:true});
 let d=await s.store.load(A);
 await s.store.apply(A,d.revision,[{op:'msg_put',record:{id:'pt1',from:'lid',text:'Mijn intake\nGezondheid: hoge bloeddruk\nWens: sterker',at:T-500,seen:false}}]);
 d=await s.store.load(A);await s.store.apply(A,d.revision,[{op:'health_consent',consent:false,version:G.VERSION,at:T}]);
 d=await s.store.load(A);
 const all=JSON.stringify([d.ai.chat,d.messages]);
 assert.doesNotMatch(all,/hartklachten|diabetes|bevallen|blood pressure|hoge bloeddruk/);
 assert.match(all,/Doel: Fitter worden/);assert.match(all,/Wens: sterker/);
 assert.ok(d.ai.chat.some(m=>m.from==='ai'&&/ik let op je hart/.test(m.text)),'Youri AI\'s own answers are not member answers: kept');
 assert.ok(!d.ai.chat.some(m=>m.id==='m-pp'),'a message that was only a health line is gone');
});
test('withoutHealth only drops the health lines',()=>{
 assert.equal(G.withoutHealth('a\n- Gezondheid: x\nb\nGesundheit: y\n- Schwanger; Beckenboden: ja\nRecently gave birth, 3 weeks ago; x'),'a\nb');
 assert.equal(G.withoutHealth('Gezondheid is belangrijk voor me'),'Gezondheid is belangrijk voor me','a free sentence stays');
});
