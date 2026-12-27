'use strict';
// Maandoverzicht met een klein stapje omhoog (Youri 2026-12-27): "langzaam stapjes omhoog, bijvoorbeeld met meer stappen".
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),WU=require('./weekupdate.cjs'),TX=require('./weekupdate_text.cjs');
const A='16000000-0000-4000-8000-000000000001',NOW=Date.parse('2027-01-05T13:30:00+01:00');
const back=n=>new Date(NOW-n*864e5).toISOString().slice(0,10);
async function rig({consent='2026-12-27',steps=7600,sleep=null,pt=false,goalsAt=NOW-40*864e5,note='',extra=[]}={}){
 const store=S.memory(),texts=[];
 const svc=WU.create({store,writer:{weekText:async x=>{texts.push(x);return {ok:true,text:'Goed bezig.',usage:{input:0,output:0}};}},ownerActor:null,env:{},practice:true,now:()=>NOW,
  check:async()=>({ok:true}),notice:async()=>{},settingOn:async()=>true,pushOn:async()=>false,push:null,onUsage:async()=>{},...(pt?{isPt:async()=>true}:{})});
 const m=[{op:'ai_consent',consent:{version:consent,at:NOW-60*864e5,photos:false}},{op:'profile_put',record:{sex:'v',age:35,height:170,excluded:[]}},{op:'body_put',record:{day:back(3),weight:70,waist:null,chest:null,hips:null}},
  {op:'ritme_put',record:{bed:'23:00',up:'07:00',sleep:'matig',day:'zittend',at:NOW-9e9}},{op:'goals',water:2000,steps:7500,sleep:480,bed:'23:00',by:'youri_ai',at:goalsAt}];
 for(let i=1;i<=20;i++){m.push({op:'steps',day:back(i),steps});if(sleep)m.push({op:'sleep',day:back(i),minutes:sleep});}
 if(note)m.push({op:'checkin_put',record:{week:'2026-W53',energy:4,sleep:4,stress:2,hunger:2,training:4,adherence:4,note}});
 await store.apply(A,0,[...m,...extra]);
 return {store,texts,run:kind=>svc.handle(A,{operation:'weekupdate_now',input:{kind}}),open:async()=>(await store.load(A)).ai.proposals.filter(p=>p.kind==='goals'&&p.status==='open')};
}
test('maand: doel gehaald, dan een voorstel van 500 stappen erbij; er verandert niets zonder ja',async()=>{
 const r=await rig();assert.equal((await r.run('month')).ok,true);
 const p=await r.open();assert.equal(p.length,1);assert.equal(p[0].data.van.steps,7500);assert.equal(p[0].data.doelen.steps,8000);assert.match(p[0].data.texts.nl,/7\.600/);
 const d=await r.store.load(A);assert.equal(d.goals.steps,7500);assert.match(d.ai.chat.at(-1).text,/7\.600/);
 assert.deepEqual(r.texts[0].stats.goal_step.to,{water_ml:2000,steps:8000,sleep_minutes:480,bedtime:'23:00'});
});
test('week: nooit een stapje; tweede maandoverzicht vervangt het open voorstel',async()=>{
 const r=await rig();await r.run('week');assert.equal((await r.open()).length,0);assert.equal(r.texts[0].stats.goal_step,undefined);
 await r.run('month');await r.run('month');assert.equal((await r.open()).length,1);
});
test('doelen pas veranderd, of pijn gemeld: geen stapje omhoog',async()=>{
 let r=await rig({goalsAt:NOW-5*864e5});await r.run('month');assert.equal((await r.open()).length,0);
 r=await rig({note:'Mijn knie doet pijn'});await r.run('month');assert.equal((await r.open()).length,0);
});
test('slaap: alleen met de nieuwe toestemming naar Youri AI',async()=>{
 let r=await rig({sleep:400});await r.run('month');assert.equal(r.texts[0].stats.sleep.avg,400);assert.equal(r.texts[0].stats.goal_step.to.bedtime,'22:45');
 r=await rig({sleep:400,consent:'2026-12-23'});await r.run('month');assert.equal(r.texts[0].stats.sleep,undefined);assert.equal(JSON.stringify(r.texts[0].stats).includes('22:45'),false);
 assert.equal((await r.open())[0].data.doelen.bed,'22:45','het voorstel zelf rekent de app uit');
});
test('de schrijver weet van het stapje en noemt anders geen doelen',()=>{assert.match(TX.SYSTEM,/goal_step/);});
