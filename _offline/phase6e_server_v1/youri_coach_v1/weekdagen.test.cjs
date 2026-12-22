'use strict';
// Training days (Youri 2026-12-22): Youri AI builds a NEW schema on exactly the weekdays the member chose,
// and picks the split by the gaps (no full body two days in a row).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs'),C=require('./claude_chat.cjs');
const A='16000000-0000-4000-8000-000000000003',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,19,12);
function setup(){
 const store=S.memory(),answers=[];
 const coach={talk:async input=>{answers.push(input);return {ok:true,text:'Antwoord.',proposals:[],usage:{input:10,output:5}};}};
 const svc=Svc.create({store,coach,mode:'sim',slugs:new Set(['push-ups','plank']),ownerActor:OWNER,now:()=>T,
  check:async()=>({ok:true}),spend:async()=>({ok:true,cost:1,left:100}),isClient:async()=>false,personFor:async()=>({age:40,height:160,weight:50}),notifyOwner:async()=>{}});
 return {svc,store,answers};
}
const op=(svc,operation,input={})=>svc.handle(A,{operation,input});
const TF={kind:'training',answers:{pain:false,injury:null,goal:'Spieropbouw',level:'Beginner',days:3,place:'Sportschool',minutes:45,likes:null,dislikes:null}};

test('question form with weekdays: checked, saved in the preferences and given to Youri AI',async()=>{
 const s=setup();await op(s.svc,'coach_consent',{consent:true,photos:false});
 const r=await op(s.svc,'coach_send',{text:'Mijn antwoorden',language:'nl',form:{kind:'training',answers:{...TF.answers,weekdays:['mon','tue','fri']}}});
 assert.equal(r.ok,true);
 assert.deepEqual((await s.store.load(A)).ai.prefs.training.weekdays,['mon','tue','fri']);
 assert.deepEqual(s.answers[0].prefs.training.weekdays,['mon','tue','fri']);
 assert.deepEqual(JSON.parse(s.answers[0].summary).member_prefs.training.weekdays,['mon','tue','fri']);
 for(const weekdays of [['mon','tue'],['tue','mon','fri'],['mon','tue','tue'],['mon','tue','xyz'],null,[]]){
  const x=await op(s.svc,'coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...TF.answers,weekdays}}});
  assert.equal(x.code,'request_invalid',JSON.stringify(weekdays));}
 assert.equal((await op(s.svc,'coach_send',{text:'x',language:'nl',form:TF})).ok,true,'the old form without weekdays still works');
});

const CATALOG=[{slug:'push-ups',name_en:'Push-Ups',primary:'chest',secondary:[],equipment:'Body Only'},
 {slug:'bodyweight-squat',name_en:'Bodyweight Squat',primary:'quadriceps',secondary:[],equipment:'Body Only'}];
// A plank is held: its numbers are seconds (testronde 3).
const ex=slug=>({slug,sets:3,reps:slug==='plank'?{min:20,max:30}:{min:8,max:12},rest:60,load:null});
const plan=days=>({name:'Schema',explanation:'Boven, onder, heel.',cardio:'',days:days.map((d,i)=>({day:d,exercises:[ex(i%2?'bodyweight-squat':'push-ups')]}))});
const tool=(name,input)=>({stop_reason:'tool_use',content:[{type:'tool_use',id:'t'+Math.random(),name,input}],usage:{input_tokens:1,output_tokens:1}});
const text=t=>({stop_reason:'end_turn',content:[{type:'text',text:t}],usage:{input_tokens:1,output_tokens:1}});
const fake=script=>{const calls=[];return {calls,beta:{messages:{create:async req=>{calls.push(structuredClone(req));return script.shift();}}}};};
const TP={goal:null,level:null,days:3,place:null,likes:null,dislikes:null,weekdays:['mon','tue','fri']};
// Testronde 3: the schema comes in the turn after the advice ("Klinkt goed"), not in the form turn itself.
const base={form:null,advised:{training:true,nutrition:true},history:[{from:'lid',text:'Klinkt goed'}],summary:'{}',language:'nl',limits:{training:2,nutrition:2},person:{},now:T,prefs:{training:TP,nutrition:null}};
const coach=client=>C.create({client,model:'m',catalog:CATALOG,knowledge:''});

test('a new schema on other days than the member chose goes back to Youri AI; on the chosen days it is a proposal',async()=>{
 const client=fake([tool('schema_voorstel',plan(['mon','wed','fri'])),tool('schema_voorstel',plan(['mon','tue','fri'])),text('Klaar.')]);
 const r=await coach(client).talk(base);
 assert.equal(r.proposals.length,1);assert.deepEqual(r.proposals[0].data.plan.days.map(d=>d.day),['mon','tue','fri']);
 const err=client.calls[1].messages.at(-1).content[0];
 assert.equal(err.is_error,true);assert.match(err.content,/mon, tue, fri/);
});
test('without chosen weekdays (older answers) or for Youri himself any days are fine',async()=>{
 let r=await coach(fake([tool('schema_voorstel',plan(['mon','wed','fri'])),text('ok')])).talk({...base,prefs:{training:{...TP,weekdays:undefined},nutrition:null}});
 assert.equal(r.proposals.length,1);
 r=await coach(fake([tool('schema_voorstel',plan(['mon','wed','fri'])),text('ok')])).talk({...base,audience:'trainer'});
 assert.equal(r.proposals.length,1);
});
test('instructions: exactly the chosen weekdays, and no full body on two days in a row (about 48 hours)',async()=>{
 const client=fake([text('ok')]);await coach(client).talk(base);
 const sys=client.calls[0].system.map(b=>b.text).join('\n');
 assert.match(sys,/weekdays/);assert.match(sys,/two days in a row/);assert.match(sys,/48 hours/);
});
