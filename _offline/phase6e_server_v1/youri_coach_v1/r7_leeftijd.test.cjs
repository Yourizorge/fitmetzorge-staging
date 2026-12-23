'use strict';
// Review r7: the app is 18+ (member_v1/store.cjs profile_put accepts 18-120). An existing member who stored an age of 12-17
// before that rule gets a clear code (age_under_18) instead of a generic error, and the app shows a clear NL/EN/DE text.
// Scripted coach only: no network, no key.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs'),Coach=require('../member_v1/coach.js');
const A='16000000-0000-4000-8000-0000000000b9',OWNER='16000000-0000-4000-8000-0000000000ff',T=Date.UTC(2026,11,23,12);
function setup(){
 const mem=S.memory(),answers=[];
 // The stored age 15 comes from before the 18+ rule (the store itself no longer accepts it).
 const store={...mem,load:async k=>{const d=await mem.load(k);if(k===A&&d.profile.age===null&&!d.fixed)d.profile={...d.profile,age:15};return d;}};
 const coach={talk:async input=>{answers.push(input);return {ok:true,text:'Antwoord.',proposals:[],usage:{input:1,output:1}};}};
 const svc=Svc.create({store,coach,mode:'sim',slugs:new Set(['push-ups']),ownerActor:OWNER,now:()=>T,check:async()=>({ok:true}),spend:async()=>({ok:true,cost:1,left:99}),
  isClient:async()=>false,isPt:async()=>false,shares:async()=>true,personFor:async()=>({age:30,height:170,weight:70})});
 return {svc,store,answers,op:(operation,input={})=>svc.handle(A,{operation,input})};
}
const FORM={kind:'nutrition',answers:{goal:'Afvallen',meals:3,allergies:null,likes:null,dislikes:null,sex:'v',age:null,height:170,weight:70,target:null}};
test('a stored age under 18: a nutrition form, allergies or profile save say age_under_18, nothing half-saved',async()=>{
 const s=setup();await s.op('coach_consent',{consent:true,photos:false});
 const before=(await s.store.load(A)).revision;
 assert.deepEqual(await s.op('coach_send',{text:'Maak een voedingsschema',language:'nl',form:FORM}),{ok:false,code:'age_under_18'});
 assert.equal((await s.store.load(A)).revision,before,'no chat message stored, no Claude call');assert.equal(s.answers.length,0);
 assert.deepEqual(await s.op('coach_allergies',{codes:['nuts'],other:''}),{ok:false,code:'age_under_18'});
 assert.deepEqual(await s.op('coach_profile',{sex:'v',age:16,height:170,excluded:[]}),{ok:false,code:'age_under_18'});
 // An adult age in the form (or the profile) fixes it.
 assert.equal((await s.op('coach_profile',{sex:'v',age:19,height:170,excluded:[]})).ok,true);
});
test('the app text for age_under_18 is clear in NL/EN/DE; other codes keep the general text',()=>{
 for(const [l,re] of [[0,/18 jaar/],[1,/18 or older/],[2,/18 Jahren/]]){const c={lang:l};
  assert.match(Coach.failText(c,'age_under_18'),re);assert.equal(Coach.failText(c,'store_unavailable'),Coach.T.fail[l]);}
});
