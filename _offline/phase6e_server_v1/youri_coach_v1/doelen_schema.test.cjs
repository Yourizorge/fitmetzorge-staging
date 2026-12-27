'use strict';
// Dagdoelen bij het trainingsschema (Youri 2026-12-27).
const test=require('node:test'),assert=require('node:assert');
const S=require('../member_v1/store.cjs'),Svc=require('./service.cjs');
const A='16000000-0000-4000-8000-000000000001',O='00000000-0000-4000-8000-00000000000f',NOW=Date.parse('2026-12-27T12:00:00+01:00');
const ex=slug=>({slug,sets:3,reps:{min:8,max:12},rest:60,load:null});
const plan={id:'p1',name:'Rustig begin',days:[{day:'tue',exercises:[ex('goblet-squat')]},{day:'thu',exercises:[ex('goblet-squat')]}]};
const ritme={bed:'23:00',up:'07:00',sleep:'slecht',day:'zittend'};
const answers={pain:false,injury:null,goal:null,level:null,days:null,place:null,minutes:null,likes:null,dislikes:null};
async function make({pt=false,sharing=true,consent='2026-12-27'}={}){
 const store=S.memory(),seen=[];
 const coach={talk:async o=>{seen.push(o);return {ok:true,text:'Hier is je schema.',proposals:[{kind:'training',data:{plan:structuredClone(plan),explanation:'Past bij je.'}}],usage:{}};}};
 const svc=Svc.create({store,coach,mode:'sim',check:async()=>({ok:true}),spend:async()=>({ok:true}),slugs:new Set(['goblet-squat']),ownerActor:O,isClient:async()=>pt,isPt:async()=>pt,shares:async()=>sharing,now:()=>NOW});
 await store.apply(A,0,[{op:'ai_consent',consent:{version:consent,at:NOW,photos:false}},{op:'profile_put',record:{sex:'v',age:40,height:168,excluded:[]}},{op:'body_put',record:{day:'2026-12-27',weight:80,waist:null,chest:null,hips:null}},{op:'sleep',day:'2026-12-26',minutes:400}]);
 return {store,svc,seen,call:(operation,input={},who=A)=>svc.handle(who,{operation,input})};
}
const go=c=>c.call('coach_send',{text:'Mijn antwoorden',language:'nl',form:{kind:'training',answers:{...answers,ritme}}});
test('nieuw schema: het voorstel heeft doelen, ja zet schema en doelen samen aan',async()=>{
 const c=await make(),r=await go(c);
 assert.equal(r.ok,true,r.code);const p=r.proposals.find(x=>x.kind==='training');
 assert.deepEqual(p.data.doelen,{water:2400,steps:6000,sleep:480,bed:'23:00'});
 assert.equal((await c.store.load(A)).goals.steps,8000,'voor de ja verandert er niets');
 const y=await c.call('coach_answer',{id:p.id,yes:true,language:'nl'});assert.equal(y.ok,true,y.code);
 const d=await c.store.load(A);assert.equal(d.plans.training.name,'Rustig begin');
 assert.deepEqual([d.goals.water,d.goals.steps,d.goals.sleep,d.goals.bed,d.goals.by],[2400,6000,480,'23:00','youri_ai']);assert.equal(d.ritme.sleep,'slecht');
});
test('nee op het schema: de doelen blijven zoals ze waren',async()=>{
 const c=await make(),r=await go(c);await c.call('coach_answer',{id:r.proposals[0].id,yes:false});
 assert.deepEqual((await c.store.load(A)).goals,{water:2000,steps:8000});
});
test('Youri AI krijgt de getallen van de app, en slaap alleen met de nieuwe toestemming',async()=>{
 const c=await make();await go(c);const s=JSON.parse(c.seen[0].summary);
 assert.deepEqual(s.daily_goals.with_new_training_schema,{water_ml:2400,steps:6000,sleep_minutes:480,bedtime:'23:00'});
 assert.equal(s.trackers_last_7_days.sleep_minutes['2026-12-26'],400);assert.equal(s.rhythm.sleep_quality,'bad');assert.equal(s.rhythm.start_calm,true);
 const o=await make({consent:'2026-12-23'});await o.call('coach_send',{text:'Hoi',language:'nl'});const t=JSON.parse(o.seen[0].summary);
 assert.equal(t.trackers_last_7_days.sleep_minutes,undefined);assert.equal(t.rhythm,undefined);
 assert.equal(t.daily_goals.with_new_training_schema.sleep_minutes,undefined);
});
test('formulier: oude app zonder ritme werkt, verkeerd ritme niet',async()=>{
 const c=await make();
 assert.equal((await c.call('coach_send',{text:'x',language:'nl',form:{kind:'training',answers}})).ok,true);
 assert.equal((await c.call('coach_send',{text:'x',language:'nl',form:{kind:'training',answers:{...answers,ritme:{...ritme,bed:'25:00'}}}})).code,'request_invalid');
});
test('PT-klant: doelen pas na goedkeuring van Youri; hij ziet ze en kan ze zelf zetten',async()=>{
 const c=await make({pt:true});
 await c.store.apply(A,(await c.store.load(A)).revision,[{op:'ritme_put',record:{...ritme,at:NOW}},{op:'ai_proposal',record:{id:'p-1',kind:'training',data:{plan,explanation:'x',doelen:{water:2400,steps:6000,sleep:480,bed:'23:00'}},at:NOW,status:'open'}}]);
 await c.call('coach_answer',{id:'p-1',yes:true});assert.equal((await c.store.load(A)).goals.steps,8000);
 const w=await c.call('owner_coach_waiting',{},O);assert.equal(w.items[0].doelen.steps,6000);
 await c.call('owner_coach_decide',{member:A,id:'p-1',yes:true},O);let d=await c.store.load(A);assert.equal(d.goals.steps,6000);assert.equal(d.goals.by,'youri');
 const v=await c.call('owner_coach_plans',{member:A},O);assert.equal(v.goals.steps,6000);assert.equal(v.ritme.day,'zittend');assert.ok(v.goalsAdvice===null||v.goalsAdvice.doelen);
 const s=await c.call('owner_coach_goals_save',{member:A,goals:{water:2500,steps:7000,sleep:450,bed:'22:30'}},O);assert.equal(s.ok,true,s.code);assert.equal(s.goals.bed,'22:30');
 assert.equal((await c.call('owner_coach_goals_save',{member:A,goals:{water:1,steps:7000}},O)).code,'request_invalid');
 assert.equal((await c.call('owner_coach_goals_save',{member:A,goals:{water:2500,steps:7000}},A)).code,'owner_only');
 const n=await make({pt:true,sharing:false});assert.equal((await n.call('owner_coach_goals_save',{member:A,goals:{water:2500,steps:7000}},O)).code,'no_sharing');
});
test('maandstap: ja zet de nieuwe doelen aan, zonder schema-tekst; een verouderd voorstel verloopt niet stil',async()=>{
 const c=await make();
 await c.store.apply(A,(await c.store.load(A)).revision,[{op:'ai_proposal',record:{id:'g-1',kind:'goals',data:{van:{water:2000,steps:7000},doelen:{water:2000,steps:7500},texts:{nl:'a',en:'b',de:'c'},explanation:'a'},at:NOW,status:'open'}}]);
 const r=await c.call('coach_answer',{id:'g-1',yes:true,language:'nl'});assert.equal(r.ok,true,r.code);assert.equal(r.placed,undefined);assert.equal(r.chat.length,0);
 const d=await c.store.load(A);assert.equal(d.goals.steps,7500);assert.equal(d.goals.by,'youri_ai');assert.equal(d.ai.proposals[0].status,'done');
});
// ---- controle 2026-12-27 (frisse review) ----
test('toestemming: alleen wie de nieuwe tekst zag geeft slaap vrij; foto-knop en oude app niet',async()=>{
 const c=await make({consent:'2026-12-23'}),v=async()=>(await c.store.load(A)).ai.consent;
 await c.call('coach_consent',{consent:true,photos:true});assert.equal((await v()).version,'2026-12-23');assert.equal((await v()).photos,true);
 assert.equal((await c.call('coach_consent',{consent:true,photos:true,version:'2027-01-01'})).code,'request_invalid');
 await c.call('coach_consent',{consent:true,photos:true,version:'2026-12-27'});assert.equal((await v()).version,'2026-12-27');
 await c.call('coach_consent',{consent:true,photos:false});assert.equal((await v()).version,'2026-12-27');
 await c.call('coach_consent',{consent:false,photos:false});await c.call('coach_consent',{consent:true,photos:false});assert.equal((await v()).version,'2026-12-23');
});
test('eigen doelen blijven eigen, ook na een tweede schema',async()=>{
 const c=await make();await c.store.apply(A,(await c.store.load(A)).revision,[{op:'goals',water:3000,steps:12000,sleep:null,bed:null,by:'zelf',at:NOW-1}]);
 for(const i of [1,2]){const r=await go(c),p=r.proposals.find(x=>x.kind==='training'&&x.status==='open');await c.call('coach_answer',{id:p.id,yes:true});
  const g=(await c.store.load(A)).goals;assert.deepEqual([i,g.water,g.steps,g.by],[i,3000,12000,'zelf']);}
});
test('ja op een ouder voorstel: nieuwere eigen doelen winnen',async()=>{
 const n=await make({pt:true});await n.store.apply(A,(await n.store.load(A)).revision,[{op:'ai_proposal',record:{id:'g-1',kind:'goals',data:{doelen:{water:2900,steps:8500}},at:NOW-9,status:'open'}},{op:'ai_proposal_status',id:'g-1',from:'open',to:'waiting'},{op:'goals',water:2000,steps:5000,sleep:null,bed:null,by:'zelf',at:NOW-1}]);
 await n.call('owner_coach_decide',{member:A,id:'g-1',yes:true},O);const d=await n.store.load(A);assert.equal(d.goals.steps,5000);assert.equal(d.ai.proposals[0].status,'expired');
});
