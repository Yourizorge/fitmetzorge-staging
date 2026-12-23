'use strict';
// Fixes 2026-12-22 (PT-klanten, toestemming, meldingen, stevige cut). Memory store, scripted coach, no Claude.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000003',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,19,12);
// A plank is held: its numbers are seconds (testronde 3).
const ex=slug=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null});
const PLAN={id:'ai-1',name:'Thuis',days:[{day:'mon',exercises:[ex('push-ups')]},{day:'thu',exercises:[ex('plank')]}]};
function setup({client=false,pt=client,shares=true,talk,lang='nl'}={}){
 const store=S.memory(),notes=[],notices=[],answers=[],spent=[];
 const coach={talk:async input=>{answers.push(input);return talk?talk(input):{ok:true,text:'Antwoord.',proposals:[],usage:{input:1,output:1}};}};
 const svc=Svc.create({store,coach,mode:'sim',slugs:new Set(['push-ups','plank']),ownerActor:OWNER,now:()=>T,
  check:async()=>({ok:true}),spend:async(a,op)=>{spent.push(op);return {ok:true};},
  isClient:async()=>client,isPt:async()=>pt,shares:async()=>shares,langFor:()=>lang,notice:async(a,n)=>{notices.push(n);},
  personFor:async()=>({age:30,height:180,weight:80}),notifyOwner:async(a,t)=>{notes.push(t);}});
 return {svc,store,notes,notices,answers,spent};
}
const op=(svc,operation,input={},actor=A)=>svc.handle(actor,{operation,input});
const consent=svc=>op(svc,'coach_consent',{consent:true,photos:false});

test('PT client: Youri AI never answers in the chat itself (Youri is the coach); nothing charged, no Claude call',async()=>{
 const s=setup({client:true});await consent(s.svc);
 assert.deepEqual(await op(s.svc,'coach_send',{text:'Hoi',language:'nl'}),{ok:false,code:'pt_client'});
 assert.equal(s.answers.length,0);assert.deepEqual(s.spent,[]);
 const r=await op(s.svc,'coach_read');assert.equal(r.pt,true);assert.equal(r.available,false);
 // PT via a Personal Coaching grant only (no coach relation yet) counts too
 const g=setup({client:false,pt:true});await consent(g.svc);
 assert.equal((await op(g.svc,'coach_send',{text:'Hoi',language:'nl'})).code,'pt_client');
 // an AI member is untouched
 const m=setup();await consent(m.svc);assert.equal((await op(m.svc,'coach_send',{text:'Hoi',language:'nl'})).ok,true);
 assert.equal((await op(m.svc,'coach_read')).pt,false);
});
test('PT client: an AI adjustment of the schema waits for Youri, also when the member taps "Ja"; Youri decides',async()=>{
 const s=setup({client:true});await consent(s.svc);
 let d=await s.store.load(A);
 await s.store.apply(A,d.revision,[{op:'plan_put',kind:'training',plan:PLAN,source:'trainer'},
  {op:'ai_proposal',record:{id:'p1',kind:'adjust_training',data:{plan:{...PLAN,id:'ai-adj',name:'Anders'},explanation:''},at:T,status:'open'}}]);
 const a=await op(s.svc,'coach_answer',{id:'p1',yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.training.id,'ai-1','Youri\'s own schema is not changed by the AI');
 assert.equal(a.proposals[0].status,'waiting');assert.equal(s.notes.length,1);assert.match(s.notes[0],/aanpassing/);
 assert.equal((await op(s.svc,'owner_coach_waiting',{},OWNER)).items[0].kind,'adjust_training');
 assert.equal((await op(s.svc,'owner_coach_decide',{member:A,id:'p1',yes:true},OWNER)).ok,true);
 d=await s.store.load(A);assert.equal(d.plans.training.id,'ai-adj');assert.equal(d.plans.training.source,'trainer');
});
test('PT client: an adjustment Youri himself accepted (data.van youri) is used at once',async()=>{
 const s=setup({client:true});await consent(s.svc);
 const d=await s.store.load(A);
 await s.store.apply(A,d.revision,[{op:'plan_put',kind:'training',plan:PLAN,source:'trainer'},
  {op:'ai_proposal',record:{id:'p2',kind:'adjust_training',data:{plan:{...PLAN,id:'yo-adj'},explanation:'',van:'youri'},at:T,status:'open'}}]);
 const a=await op(s.svc,'coach_answer',{id:'p2',yes:true});
 assert.equal(a.plans.training.id,'yo-adj');assert.equal(a.plans.training.source,'trainer');
});
test('a firm cut the member accepted (warning low_kcal) can be used with "Ja, gebruiken"',async()=>{
 const s=setup();await consent(s.svc);
 // 30 y, 165 cm, 60 kg woman: standard floor 1400, firm cut min ~1361
 await op(s.svc,'coach_profile',{sex:'v',age:30,height:165,excluded:[]});
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'body_put',record:{day:'2026-12-19',weight:60,waist:null,chest:null,hips:null}}]);
 const food={id:'ai-low',name:'Cut',kcal:1380,meals:[{name:'Alles',moment:'12:00',items:[{name:'Kip en rijst',grams:500,kcal:1380,protein:150,carbs:150,fat:40}]}]};
 const d=await s.store.load(A);
 await s.store.apply(A,d.revision,[{op:'ai_proposal',record:{id:'c1',kind:'nutrition',data:{plan:food,explanation:'',warning:'low_kcal'},at:T,status:'open'}},
  {op:'ai_proposal',record:{id:'c2',kind:'nutrition',data:{plan:{...food,id:'ai-low2'},explanation:''},at:T,status:'open'}}]);
 assert.equal((await op(s.svc,'coach_answer',{id:'c2',yes:true})).code,'plan_invalid','without the accepted warning: refused');
 const a=await op(s.svc,'coach_answer',{id:'c1',yes:true});
 assert.equal(a.ok,true);assert.equal(a.plans.nutrition.id,'ai-low');
});
test('owner schema view and sparring need the client\'s data sharing with Youri (coach consent)',async()=>{
 const s=setup({client:true,shares:false,talk:async()=>({ok:true,text:'ok',proposals:[],usage:{input:1,output:1}})});await consent(s.svc);
 assert.equal((await op(s.svc,'owner_coach_plans',{member:A},OWNER)).code,'no_sharing');
 assert.equal((await op(s.svc,'owner_coach_plan_save',{member:A,kind:'training',plan:{name:'x',days:[{day:'tue',exercises:[ex('plank')]}]}},OWNER)).code,'no_sharing');
 const r=await op(s.svc,'owner_coach_spar',{member:A,text:'Wat vind je?',history:[]},OWNER);
 assert.equal(r.ok,true);assert.equal(r.sharing,false);
 assert.doesNotMatch(s.answers[0].summary,/kcal_floor|person/);assert.equal(s.answers[0].current,null);
});
test('Youri saving a schema: a bell notice from Youri in the member\'s language, nothing in the Youri AI chat',async()=>{
 for(const [lang,re] of [['nl',/Youri heeft je trainingsschema aangepast/],['en',/Youri updated your training plan/],['de',/Youri hat deinen Trainingsplan angepasst/]]){
  const s=setup({client:true,lang});await consent(s.svc);
  const w=await op(s.svc,'owner_coach_plan_save',{member:A,kind:'training',plan:{name:'Van Youri',days:[{day:'tue',exercises:[ex('plank')]}]}},OWNER);
  assert.equal(w.ok,true);
  assert.equal((await s.store.load(A)).ai.chat.length,0);
  assert.equal(s.notices.length,1);assert.match(s.notices[0].title,re);assert.match(s.notices[0].body,/Training/);
 }
});
test('the intake health check goes to Claude (with AI consent): as health and in the member data',async()=>{
 const s=setup();await consent(s.svc);
 const health={bp:false,heart:false,diabetes:true,meds:false,pregnant:false};
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'intake_put',record:{goal:'fitter',level:'beginner',days:2,place:'sportschool',minutes:45,food:'alles',meals:3,wish:'',at:T,health}},{op:'health_consent',consent:true,version:require('../member_v1/gezondheid_toestemming.cjs').VERSION,at:1766491200000}]); // R7: with the health consent
 await op(s.svc,'coach_send',{text:'Hoi',language:'nl'});
 assert.deepEqual(s.answers[0].health,health);assert.deepEqual(JSON.parse(s.answers[0].summary).health_screening,health);
});
test('browsertest 2026-12-22: a new schema that ignores the member\'s choices is never offered (whatever the AI provider says)',async()=>{
 const bad={id:'ai-9',name:'Thuis 3 dagen',days:[{day:'mon',exercises:[ex('push-ups')]},{day:'wed',exercises:[ex('plank')]},{day:'fri',exercises:[ex('plank')]}]};
 const s=setup({talk:()=>({ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:bad,explanation:''}}],usage:{input:1,output:1}})});await consent(s.svc);
 const form={kind:'training',answers:{pain:false,injury:null,goal:'Afvallen',level:'Beginner',days:2,weekdays:['tue','thu'],place:null,minutes:45,likes:null,dislikes:null}};
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form});
 assert.equal(r.ok,true);assert.equal(r.proposals.length,0);assert.match(r.chat.at(-1).text,/niet bij je keuzes/);
 assert.ok(!s.spent.includes('coach_training'),'not charged as a schema');
});
test('browsertest 2026-12-22: a pain question always gets the fixed safety text first (also when Claude is down), and Claude knows',async()=>{
 const s=setup({talk:()=>({ok:true,text:'Rust 60-90 seconden.',proposals:[],usage:{input:1,output:1}})});await consent(s.svc);
 const r=await op(s.svc,'coach_send',{text:'ik heb pijn aan mijn knie, wat nu?',language:'nl'});
 const ai=r.chat.filter(m=>m.from==='ai');
 assert.equal(ai.length,2);assert.match(ai[0].text,/train niet door pijn/i);assert.match(ai[0].text,/112/);assert.equal(ai[1].text,'Rust 60-90 seconden.');
 assert.equal(s.answers[0].pain,true);
 const down=setup({talk:()=>({ok:false,reason:'claude_unavailable'})});await consent(down.svc);
 const d=await op(down.svc,'coach_send',{text:'My knee hurts',language:'en'});
 assert.match(d.chat.filter(m=>m.from==='ai')[0].text,/do not train through pain/i);
 const plain=setup();await consent(plain.svc);
 assert.equal((await op(plain.svc,'coach_send',{text:'Hoe vaak trainen?',language:'nl'})).chat.filter(m=>m.from==='ai').length,1);
});
test('browsertest 2026-12-22: "your previous schema stays" only when there was a previous schema',async()=>{
 const s=setup();await consent(s.svc);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'ai_proposal',record:{id:'n1',kind:'training',data:{plan:PLAN,explanation:''},at:T,status:'open'}}]);
 const a=await op(s.svc,'coach_answer',{id:'n1',yes:true,language:'nl'});
 assert.match(a.chat.at(-1).text,/Training/);assert.doesNotMatch(a.chat.at(-1).text,/vorige schema/);
 await s.store.apply(A,(await s.store.load(A)).revision,[{op:'ai_proposal',record:{id:'n2',kind:'training',data:{plan:{...PLAN,id:'ai-2'},explanation:''},at:T,status:'open'}}]);
 const b=await op(s.svc,'coach_answer',{id:'n2',yes:true,language:'en'});
 assert.match(b.chat.at(-1).text,/previous plan stays/);
});
