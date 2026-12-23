'use strict';
// achieve_v1 service over the real billing_v1 + growth_v1 fronts (memory stores, simulated clock).
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),C=require('../billing_v1/copy.cjs'),GF=require('../growth_v1/front.cjs'),AF=require('./front.cjs'),R=require('./rules.cjs');
const OWNER=BF.OWNER_ACTOR,DAY=86400000;
const A='16000000-0000-4000-8000-000000000001',B='16000000-0000-4000-8000-000000000002';
const names={[A]:'a@example.invalid',[B]:'b@example.invalid',[OWNER]:'youri@example.invalid'};
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};

function setup({youri=0}={}){
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names)});
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:a=>names[a]||null});
 const health={},yc={n:youri};
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:a=>names[a]||null,healthFor:a=>a in health?health[a]===true:null, // null = not known (e.g. after a restart)
  isMember:a=>a!==OWNER,youriCount:async()=>yc.n});
 const now=()=>billing.stripe.sim.now();
 // Move the simulated clock to the next moment with this Amsterdam weekday (1=Mon..7=Sun) and HH:MM.
 async function to(weekday,hhmm){
  let t=now()+60000;for(let i=0;i<8*24*60&&!(R.amsParts(t).weekday===weekday&&R.amsParts(t).hhmm===hhmm);i++)t+=60000;
  await billing.stripe.sim.advance(t-now());
 }
 return {billing,growth,achieve,health,yc,now,to,days:d=>billing.stripe.sim.advance(d*DAY),
  call:(actor,operation,input={})=>achieve.handle(actor,{operation,input})};
}
const train=t=>t.growth.record(A,{sets:4});
const titles=r=>r.notifications.map(n=>n.title);

test('first run is silent',async()=>{
 const t=setup();await t.to(3,'12:00');await train(t);
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(r.achievements.map(a=>a.id),['train-1']);assert.deepEqual(r.notifications,[]);
 assert.equal(r.streak.current,1);assert.equal(r.pausesLeft,4);
});
test('new achievement notifies once and tick twice is a no-op',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read'); // started, nothing earned
 await train(t);await t.achieve.touch(A);await t.achieve.tick();await t.achieve.tick();
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(titles(r),['Nieuwe prestatie: Eerste training']);assert.equal(r.unseen,1);
 assert.equal(r.notifications[0].body,'Mooi werk. Dit heb je zelf neergezet.');
 const s=await t.call(A,'achieve_seen',{key:r.notifications[0].key});assert.equal(s.unseen,0);
});
test('night training shows at 07:00',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read');
 await t.to(3,'23:00');await train(t);await t.achieve.touch(A);
 assert.deepEqual((await t.call(A,'achieve_read')).notifications,[]);
 await t.to(4,'07:30');
 assert.equal((await t.call(A,'achieve_read')).notifications.length,1);
});
test('streak warning only sunday evening with streak>=2',async()=>{
 const t=setup();await t.to(1,'12:00');await t.call(A,'achieve_read');
 await train(t);await t.days(7);await train(t);await t.days(7); // 2 weeks trained, now a Monday of an untrained week
 await t.to(7,'12:00');await t.achieve.tick();
 assert.equal((await t.call(A,'achieve_read')).notifications.filter(n=>n.category==='streak').length,0);
 await t.to(7,'18:00');await t.achieve.tick();await t.achieve.tick();
 const w=(await t.call(A,'achieve_read')).notifications.filter(n=>n.category==='streak');
 assert.deepEqual(w.map(n=>[n.title,n.body]),[['Je reeks loopt gevaar','Je traint al 2 weken op rij. Eén training deze week houdt hem in stand. Geen tijd of geblesseerd? Zet Pauze aan bij Instellingen.']]);
});
test('health week keeps streak and no warning',async()=>{
 const t=setup();await t.to(1,'12:00');await t.call(A,'achieve_read');
 await train(t);await t.days(7);await train(t);await t.days(7);
 t.health[A]=true;await t.achieve.tick();t.health[A]=false;
 await t.to(7,'19:00');await t.achieve.tick();
 const r=await t.call(A,'achieve_read');
 assert.equal(r.notifications.filter(n=>n.category==='streak').length,0);assert.equal(r.streak.health,true);
 await t.days(1);
 const after=await t.call(A,'achieve_read');assert.equal(after.streak.current,2);assert.equal(after.pausesLeft,4);
});
test('pause rules via op',async()=>{
 const t=setup();await t.to(3,'12:00');
 const r=await t.call(A,'achieve_pause',{week:'this'});assert.equal(r.ok,true);assert.equal(r.streak.paused,true);
 assert.deepEqual((await t.call(A,'achieve_pause',{week:'this'})),{ok:false,code:'pause_exists',message:'Die week staat al op pauze.'});
 const thisWeek=R.weekOf(R.amsDay(t.now()));
 // Pauses count per calendar year: around New Year 'next week' is in the next year and does not use this year's pauses.
 const sameYear=thisWeek.slice(0,4)===R.addWeeks(thisWeek,1).slice(0,4);
 assert.equal((await t.call(A,'achieve_pause',{week:'next'})).pausesLeft,sameYear?2:3);
 assert.equal((await t.call(A,'achieve_pause_cancel',{week:thisWeek})).code,'pause_started');
 assert.equal((await t.call(A,'achieve_pause_cancel',{week:R.addWeeks(thisWeek,1)})).pausesLeft,3);
 assert.equal((await t.call(A,'achieve_pause',{week:'yesterday'})).code,'request_invalid');
});
test('trial ending notifies 3 days before, once',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(B,'achieve_read');
 await t.billing.handle(B,{operation:'billing_trial_start'});
 await t.days(26);await t.achieve.tick();
 assert.equal((await t.call(B,'achieve_read')).notifications.length,0);
 await t.days(1);await t.achieve.tick();await t.achieve.tick();
 const r=await t.call(B,'achieve_read');
 assert.deepEqual(titles(r),['Je proefperiode loopt over 3 dagen af']);
 await t.days(1);await t.achieve.tick();
 assert.equal((await t.call(B,'achieve_read')).notifications.length,1);
});
test('shared cap with youri',async()=>{
 const t=setup({youri:2});await t.to(3,'12:00');await t.call(B,'achieve_read');
 await t.billing.handle(B,{operation:'billing_trial_start'});
 await t.growth.record(B,{sets:3}); // earns train-1 the same tick as the trial warning
 await t.days(27);await t.achieve.tick();
 const r=await t.call(B,'achieve_read');
 assert.deepEqual(r.notifications.map(n=>n.category),['abonnement']); // only 1 left today; abonnement wins
 assert.equal(t.achieve.countFor(B,r.notifications[0].day),1);
});
test('category off -> nothing',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read');
 const s=await t.call(A,'achieve_settings',{settings:{prestatie:false,streak:true,beloning:true,abonnement:true,push:false}});
 assert.equal(s.settings.prestatie,false);
 await train(t);await t.achieve.tick();
 assert.deepEqual((await t.call(A,'achieve_read')).notifications,[]);
 assert.equal((await t.call(A,'achieve_settings',{settings:{prestatie:'yes'}})).code,'request_invalid');
});
test('owner overview owner only',async()=>{
 const t=setup();await t.to(3,'12:00');await train(t);await t.call(A,'achieve_read');await t.call(B,'achieve_read');
 assert.equal((await t.call(A,'achieve_owner_overview')).code,'owner_only');
 const o=await t.call(OWNER,'achieve_owner_overview');
 assert.deepEqual(o.members.map(m=>[m.name,m.current,m.achievements]),[['b@example.invalid',0,0],['a@example.invalid',1,1]]);
 assert.equal(o.members[1].lastTraining,R.amsDay(t.now()));
});
test('sim shift moves weeks',async()=>{
 const t=setup();await t.to(3,'12:00');
 await t.call(A,'achieve_pause',{week:'next'});const before=(await t.call(A,'achieve_read')).pauses[0];
 await t.achieve.simShift(7*DAY);
 assert.equal((await t.call(A,'achieve_read')).pauses[0],R.addWeeks(before,-1));
});
test('non-member skipped',async()=>{
 const t=setup();await t.achieve.touch(OWNER);await t.achieve.tick();
 assert.equal((await t.achieve.store.load(OWNER)).started,false);
});
test('review I3: the last known health switch still pauses a week the member does not open the app',async()=>{
 const t=setup();await t.to(1,'12:00');await t.call(A,'achieve_read');
 t.health[A]=true;await t.achieve.tick();delete t.health[A]; // restart: view cache empty
 await t.days(7);await t.achieve.tick();
 const d=await t.achieve.store.load(A);assert.equal(d.health.length,2);
});
test('coach hook: notice is placed as abonnement, once, within the shared cap',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read');
 const n={key:'coach-consent-1',title:'Youri is je trainer',body:'Wil je je gegevens met hem delen? Dat kan bij Instellingen.'};
 await t.achieve.notice(A,n);await t.achieve.notice(A,n);
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(r.notifications.map(x=>[x.category,x.title]),[['abonnement','Youri is je trainer']]);
 const full=setup({youri:3});await full.to(3,'12:00');await full.call(A,'achieve_read');
 await full.achieve.notice(A,{...n,key:'coach-consent-2'});
 assert.deepEqual((await full.call(A,'achieve_read')).notifications,[]);
});
test('9C appointment notices (category afspraak) always arrive: no daily cap, no one-per-day, no setting',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read');
 for(let i=0;i<5;i++)await t.achieve.notice(A,{key:'agenda-x-'+i,title:'Afspraak '+i,body:'b',category:'afspraak'});
 await t.achieve.notice(A,{key:'agenda-x-0',title:'Afspraak 0',body:'b',category:'afspraak'});
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(r.notifications.filter(x=>x.category==='afspraak').map(x=>x.title).sort(),['Afspraak 0','Afspraak 1','Afspraak 2','Afspraak 3','Afspraak 4']);
 assert.equal(t.achieve.countFor(A,r.notifications[0].day),0,'appointments do not use up the shared cap');
});
test('9C review: appointment notices are not held back by quiet hours (22:00-07:00)',async()=>{
 const t=setup();await t.to(3,'23:30');await t.call(A,'achieve_read');
 await t.achieve.notice(A,{key:'agenda-remind-x',title:'Herinnering: Personal training',body:'b',category:'afspraak'});
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(r.notifications.filter(x=>x.category==='afspraak').map(x=>x.title),['Herinnering: Personal training'],'visible right away, not at 07:00');
});
test('a gift notice (category beloning) still arrives on the day the credit-low notice (abonnement) came',async()=>{
 const t=setup();await t.to(3,'12:00');await t.call(A,'achieve_read');
 await t.achieve.notice(A,{key:'ai-low-x',title:'Je AI-tegoed is bijna op',body:'80%',category:'abonnement'});
 await t.achieve.notice(A,{key:'ai-gift-x',title:'Cadeau van Youri: 100 extra AI-acties',body:'cadeau',category:'beloning'});
 const r=await t.call(A,'achieve_read');
 assert.deepEqual(r.notifications.map(x=>[x.category,x.title]).sort(),[['abonnement','Je AI-tegoed is bijna op'],['beloning','Cadeau van Youri: 100 extra AI-acties']]);
});
