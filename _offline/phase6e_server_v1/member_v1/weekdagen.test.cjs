'use strict';
// Training days (Youri 2026-12-22): the member picks WHICH weekdays they train, not only how many,
// so Youri AI can build the schema on exactly those days (Mon+Tue+Fri is not 3x full body).
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs'),C=require('./coach.js'),IN=require('./intake.js');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f',T=Date.UTC(2026,11,18,11);
function make(){
 const svc=Svc.create({store:S.memory(),ownerActor:O,isClient:async()=>true,isMember:m=>m!==O,nameFor:()=>null,notify:async()=>{},now:()=>T});
 return {call:(actor,operation,input={})=>svc.handle(actor,{operation,...input})};
}
const INTAKE={goal:'afvallen',level:'beginner',days:3,place:'sportschool',minutes:45,food:'alles',meals:4,wish:''};

test('intake: the chosen weekdays are saved with the answers; old answers without them still work',async()=>{
 const {call}=make();
 const r=await call(A,'member_intake_save',{...INTAKE,weekdays:['mon','tue','fri']});
 assert.equal(r.ok,true);assert.deepEqual(r.intake.weekdays,['mon','tue','fri']);assert.equal(r.intake.days,3);
 assert.equal((await call(A,'member_intake_save',INTAKE)).ok,true,'an older app without weekdays');
 for(const weekdays of [['mon','tue'],['mon','mon','fri'],['mon','tue','xyz'],'mon',[]])
  assert.equal((await call(A,'member_intake_save',{...INTAKE,weekdays})).code,'request_invalid',JSON.stringify(weekdays));
});
test('store: an intake record without weekdays (stored before) still validates',async()=>{
 const s=S.memory();
 await s.apply(A,0,[{op:'intake_put',record:{...INTAKE,at:T}}]);
 await s.apply(A,1,[{op:'intake_put',record:{...INTAKE,weekdays:['mon','wed','fri'],at:T}}]);
 assert.deepEqual((await s.load(A)).intake.weekdays,['mon','wed','fri']);
 await assert.rejects(s.apply(A,2,[{op:'intake_put',record:{...INTAKE,weekdays:['wed','mon','fri'],at:T}}]),/mutation_invalid/,'kept in week order');
});
test('store: training preferences may carry the weekdays; old ones without still validate',async()=>{
 const s=S.memory(),TP={goal:null,level:null,days:3,place:null,likes:null,dislikes:null};
 await s.apply(A,0,[{op:'ai_prefs',kind:'training',prefs:TP}]);
 await s.apply(A,1,[{op:'ai_prefs',kind:'training',prefs:{...TP,weekdays:['mon','tue','fri']}}]);
 assert.deepEqual((await s.load(A)).ai.prefs.training.weekdays,['mon','tue','fri']);
 for(const bad of [{...TP,weekdays:['mon','tue']},{...TP,weekdays:['sun','mon','tue']},{...TP,days:null,weekdays:['mon','tue','fri']}])
  await assert.rejects(s.apply(A,2,[{op:'ai_prefs',kind:'training',prefs:bad}]),/mutation_invalid/,JSON.stringify(bad));
 await assert.rejects(s.apply(A,2,[{op:'ai_prefs',kind:'nutrition',prefs:{goal:null,likes:null,dislikes:null,meals:null,weekdays:['mon']}}]),/mutation_invalid/);
});
test('chat form: chosen weekdays set the number of days and are in the message and the payload',()=>{
 const a={pain:false,goal:null,level:null,days:null,weekdays:['fri','mon','tue'],place:null,minutes:null,likes:'',dislikes:''};
 const f=C.formOut(0,'training',a);
 assert.equal(f.form.answers.days,3);assert.deepEqual(f.form.answers.weekdays,['mon','tue','fri']);
 assert.match(f.text,/Trainingsdagen: maandag, dinsdag, vrijdag/);assert.match(f.text,/Dagen per week: 3/);
 assert.equal(Object.hasOwn(C.formOut(0,'training',{...a,weekdays:[],days:2}).form.answers,'weekdays'),false,'no days chosen: the old shape');
});
test('intake: the days question is ready with 2 to 6 chosen weekdays; the forms carry them',()=>{
 assert.equal(IN.READY.days({weekdays:['mon']}),false);
 assert.equal(IN.READY.days({weekdays:['mon','tue','fri']}),true);
 assert.equal(IN.READY.days({weekdays:['mon','tue','wed','thu','fri','sat','sun']}),false);
 const a={goal:'spieren',level:'beetje',days:3,weekdays:['mon','tue','fri'],minutes:60,place:'sportschool',food:'alles',meals:4,allergies:'',sex:'m',age:'30',height:'',weight:'80',target:'',
  pain:false,injury:{},wish:''};
 const t=IN.forms(a,0,C).find(x=>x.form.kind==='training');
 assert.deepEqual(t.form.answers.weekdays,['mon','tue','fri']);assert.equal(t.form.answers.days,3);
});
test('intake: the short health check is kept in the intake (review 2026-12-22); older apps send none; only booleans',async()=>{
 const {call}=make();
 const health={bp:true,heart:false,diabetes:false,meds:true,pregnant:false};
 await call(A,'member_health_consent',{consent:true}); // R7: only with the member's own consent for the health answers
 const r=await call(A,'member_intake_save',{...INTAKE,weekdays:['mon','wed','fri'],health});
 assert.equal(r.ok,true);assert.deepEqual(r.intake.health,health);
 assert.equal((await call(A,'member_intake_save',{...INTAKE,health})).ok,true,'health without weekdays');
 for(const h of [{...health,bp:'ja'},{bp:true},null,{...health,extra:true}])
  assert.equal((await call(A,'member_intake_save',{...INTAKE,health:h})).code,'request_invalid',JSON.stringify(h));
});
