'use strict';
// coach_v1 service over real billing_v1, growth_v1, achieve_v1, geld_v1 fronts (memory stores, simulated clock).
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs'),GF=require('../growth_v1/front.cjs'),
 AF=require('../achieve_v1/front.cjs'),GeldF=require('../geld_v1/front.cjs'),CF=require('./front.cjs'),S=require('./store.cjs');
const OWNER=BF.OWNER_ACTOR,DAY=86400000;
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000002',
 P='16000000-0000-4000-8000-000000000003',Q='16000000-0000-4000-8000-000000000004',TB='16000000-0000-4000-8000-0000000000b2';
const names={[A]:'anna@example.invalid',[B]:'bas@example.invalid',[P]:'piet@example.invalid',[Q]:'quinn@example.invalid',[OWNER]:'youri@example.invalid'};
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const VIEW={health:false,recovery:{reported:'good',health:'none'},workouts:[{at:1,sets:4}],intakes:1,plan_version:2,review:'ready'};

function setup(){
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>[A,B,P,Q]});
 const now=()=>billing.stripe.sim.now();
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:a=>names[a]||null});
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:a=>names[a]||null,isMember:a=>a!==OWNER,youriCount:async()=>0});
 const geld=GeldF.create({ownerActor:OWNER,nameFor:a=>names[a]||null,now});geld.useBilling(billing);
 const store=S.memory(),views={},asked=[];
 const memberView=async(t,m)=>{asked.push([t,m]);return views[m]?{ok:true,view:views[m]}:{ok:false,code:'no_consent'};};
 const make=owner=>CF.create({store,billing,growth,achieve,geld,memberView,ownerActor:owner,nameFor:a=>names[a]||null,now});
 const coach=make(OWNER);
 return {billing,growth,achieve,geld,coach,store,views,asked,make,now,days:d=>billing.stripe.sim.advance(d*DAY),
  call:(actor,operation,input={})=>coach.handle(actor,{operation,input}),
  bill:(actor,operation,input={})=>billing.handle(actor,{operation,...input})};
}
async function subscribe(t,actor,plan='ai'){
 const r=await t.billing.handle(actor,{operation:'billing_checkout_start',plan,interval:'month',consent});
 await t.billing.route({method:'POST',url:'/billing/sim/complete',headers:{}},JSON.stringify({session:r.url.split('/').pop(),method:'card',outcome:'paid'}));
}
const pt=t=>t.bill(OWNER,'owner_pt_add',{actor:P,end:null});

test('trainer only',async()=>{
 const t=setup();
 assert.equal((await t.call(A,'coach_dashboard')).code,'owner_only');
 assert.equal((await t.call(OWNER,'coach_consent_set',{on:true})).code,'members_only');
 assert.equal((await t.call(OWNER,'nope')).code,'request_invalid');
});
test('dashboard tasks and counts',async()=>{
 const t=setup();
 await subscribe(t,A,'ai');await t.billing.handle(B,{operation:'billing_trial_start'});await pt(t);
 await t.billing.handle(Q,{operation:'billing_pt_request',goal:'Sterker worden',days:['ma'],note:'',contactOk:true});
 const d=await t.call(OWNER,'coach_dashboard');
 assert.equal(d.ok,true);
 assert.deepEqual(d.tasks.map(x=>[x.kind,x.text]),[['pt_request','PT-aanvraag beoordelen: quinn@example.invalid'],['consent_wait','Wacht op toestemming: piet@example.invalid']]);
 assert.deepEqual(d.counts,{total:4,free:1,pro:0,ai:3,pt:1,trial:1,new_month:3,cancelled_month:0});
 assert.equal(typeof d.money.month,'number');assert.equal(d.today.text,'Geen agenda in deze versie — komt in 9C');
});
test('attention rules order',async()=>{
 const t=setup();await pt(t);await t.call(P,'coach_consent_set',{on:true});
 t.views[P]={...VIEW,health:true};
 await t.growth.record(P,{sets:4});await t.days(10);
 const d=await t.call(OWNER,'coach_dashboard');
 assert.deepEqual(d.attention.map(a=>[a.name,a.text]),[['piet@example.invalid','blessure gemeld'],['piet@example.invalid','10 dagen niet getraind']]);
});
test('revoke hides data on next read',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;
 await t.call(P,'coach_consent_set',{on:true});
 const open=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(open.consent,true);assert.deepEqual(open.training.workouts,[{at:1,sets:4}]);assert.equal(open.nutrition,null);
 await t.call(P,'coach_consent_set',{on:false});
 const closed=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(closed.consent,false);assert.equal(closed.training,undefined);assert.equal(closed.progress,undefined);
 assert.deepEqual(closed.events.map(e=>e.kind),['pt_start','consent_on','consent_off']);
});
test('pt ended hides data',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const g=(await t.billing.store.load(P)).grants.find(x=>x.kind==='personal_coaching');
 await t.bill(OWNER,'owner_revoke',{actor:P,grantId:g.id});
 t.asked.length=0;
 const d=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(d.active,false);assert.equal(d.training,undefined);assert.deepEqual(t.asked,[]);
 assert.equal((await t.call(OWNER,'coach_pt_list')).clients.length,0);
});
test('trainer b cannot read a',async()=>{
 const t=setup();await pt(t);await t.call(P,'coach_consent_set',{on:true});
 await t.call(OWNER,'coach_note_add',{member:P,text:'Alleen voor Youri'});
 const b=t.make(TB);
 assert.equal((await b.handle(TB,{operation:'coach_dossier',input:{member:P}})).code,'not_found');
 assert.equal((await b.handle(TB,{operation:'coach_note_add',input:{member:P,text:'x'}})).code,'not_found');
 assert.deepEqual((await b.handle(TB,{operation:'coach_pt_list',input:{}})).clients,[]);
});
test('notes never in member reads',async()=>{
 const t=setup();await pt(t);
 const n=await t.call(OWNER,'coach_note_add',{member:P,text:'Knie <b>ontzien</b>'});assert.equal(n.ok,true);
 const r=await t.call(P,'coach_consent_read');
 assert.deepEqual(r,{ok:true,trainer:'Youri',active:true,consent:false});
 assert.equal((await t.call(OWNER,'coach_note_add',{member:P,text:'x'.repeat(4001)})).code,'request_invalid');
 const d=await t.call(OWNER,'coach_dossier',{member:P});assert.equal(d.notes[0].text,'Knie <b>ontzien</b>');
 const id=d.notes[0].id;
 assert.equal((await t.call(OWNER,'coach_note_edit',{member:P,id,text:'Knie ontzien'})).ok,true);
 assert.equal((await t.call(OWNER,'coach_note_delete',{member:P,id})).ok,true);
 assert.deepEqual((await t.call(OWNER,'coach_dossier',{member:P})).notes,[]);
});
test('consent notice once',async()=>{
 const t=setup();await t.call(P,'coach_consent_read');await pt(t);
 await t.coach.tick();await t.coach.tick();
 const notes=(await t.achieve.store.load(P)).notifications.filter(x=>x.title==='Youri is je trainer');
 assert.equal(notes.length,1);assert.equal(notes[0].body,'Wil je je gegevens met hem delen? Dat kan bij Instellingen.');
});
test('snooze hides task 24h',async()=>{
 const t=setup();await t.billing.handle(Q,{operation:'billing_pt_request',goal:'Fit',days:['ma'],note:'',contactOk:true});
 const key=(await t.call(OWNER,'coach_dashboard')).tasks[0].key;
 assert.equal((await t.call(OWNER,'coach_snooze',{key})).ok,true);
 assert.deepEqual((await t.call(OWNER,'coach_dashboard')).tasks,[]);
 await t.days(1.05);
 assert.equal((await t.call(OWNER,'coach_dashboard')).tasks.length,1);
});
test('sim shift moves snoozes',async()=>{
 const t=setup();await t.call(OWNER,'coach_snooze',{key:'pt_request-x'});
 const before=(await t.store.load(OWNER)).snoozed['pt_request-x'];
 await t.coach.simShift(DAY);
 assert.equal((await t.store.load(OWNER)).snoozed['pt_request-x'],before-DAY);
});
test('members list has no health fields',async()=>{
 const t=setup();await subscribe(t,A,'pro');await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const r=await t.call(OWNER,'coach_members');
 assert.deepEqual(Object.keys(r.members[0]).sort(),['achievements','cancel_at','last_active','member','name','plan','rewards','since','streak','trial_end']);
 assert.deepEqual(r.members.map(m=>[m.name,m.plan]).sort(),[['anna@example.invalid','Pro'],['bas@example.invalid','Free'],['piet@example.invalid','Personal Coaching'],['quinn@example.invalid','Free']]);
});
test('money: credit notes are not counted as open or late',()=>{
 const R=require('./rules.cjs');
 const inv=[{state:'open',total:{gross:6050}},{state:'open',creditOf:'i1',total:{gross:-24200}},{state:'te_laat',total:{gross:1000}},{state:'te_laat',credit_of:'i2',total:{gross:-500}},{state:'betaald',total:{gross:9}}];
 assert.deepEqual(R.moneyDue(inv),{open:6050,late:1000});
});
test('review C1: PT restart needs new consent',async()=>{
 const t=setup();await pt(t);t.views[P]=VIEW;await t.call(P,'coach_consent_set',{on:true});
 const g=(await t.billing.store.load(P)).grants.find(x=>x.kind==='personal_coaching');
 await t.bill(OWNER,'owner_revoke',{actor:P,grantId:g.id});await t.call(OWNER,'coach_pt_list');
 await t.days(1);await pt(t);
 const d=await t.call(OWNER,'coach_dossier',{member:P});
 assert.equal(d.active,true);assert.equal(d.consent,false);assert.equal(d.training,undefined);
 assert.deepEqual(await t.call(P,'coach_consent_read'),{ok:true,trainer:'Youri',active:true,consent:false});
});
test('review I1: trainer B gets no owner member list or dashboard data',async()=>{
 const t=setup();await pt(t);await t.billing.handle(Q,{operation:'billing_pt_request',goal:'Fit',days:['ma'],note:'',contactOk:true});
 const b=t.make(TB),h=(op)=>b.handle(TB,{operation:op,input:{}});
 assert.deepEqual((await h('coach_members')).members,[]);
 const d=await h('coach_dashboard');assert.deepEqual(d.tasks,[]);assert.equal(d.counts.total,0);assert.equal(d.money,null);
});
test('review I2: time shift retries on a store conflict',async()=>{
 const t=setup();const base=S.memory();let fails=1;
 const store={...base,load:k=>base.load(k),list:()=>base.list(),apply:async(k,r,m)=>{if(m[0]?.op==='sim_shift'&&fails-->0)throw Error('store_conflict');return base.apply(k,r,m);}};
 const c=CF.create({store,billing:t.billing,growth:t.growth,achieve:t.achieve,geld:t.geld,memberView:async()=>({ok:false}),ownerActor:OWNER,nameFor:()=>null,now:t.now});
 await c.handle(OWNER,{operation:'coach_snooze',input:{key:'k1'}});const before=(await base.load(OWNER)).snoozed.k1;
 await c.simShift(DAY);
 assert.equal((await base.load(OWNER)).snoozed.k1,before-DAY);
});
test('review M3: no attention texts for a client without consent',async()=>{
 const t=setup();await pt(t);await t.growth.record(P,{sets:4});await t.days(10);
 const c=(await t.call(OWNER,'coach_pt_list')).clients[0];assert.equal(c.status,'wait');assert.deepEqual(c.attention,[]);
});
