'use strict';
// Gewoonte van de week (2026-12-22): 7/7 days earns the 'habit-7' badge once, with one notification.
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),GF=require('../growth_v1/front.cjs'),AF=require('./front.cjs'),R=require('./rules.cjs');
const OWNER=BF.OWNER_ACTOR,A='16000000-0000-4000-8000-000000000001';
function setup(clock=()=>Date.UTC(2026,11,22,11,0)){
 const names={[A]:'a@example.invalid',[OWNER]:'youri@example.invalid'};
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names)});
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:a=>names[a]||null});
 // A fixed daytime clock: between 22:00 and 07:00 the notice waits for the morning and the test failed at night (testronde 3).
 const now=clock;
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:a=>names[a]||null,healthFor:()=>false,isMember:a=>a!==OWNER,youriCount:async()=>0,now});
 return {achieve,read:()=>achieve.handle(A,{operation:'achieve_read',input:{}})};
}
test('habit-7 is a known badge with a title',()=>{assert.equal(R.TITLES['habit-7'],'Gewoonte 7/7');assert.ok(R.ORDER.includes('habit-7'));});
test('award puts the badge once and tells the member; never for the owner or unknown ids',async()=>{
 const t=setup();await t.read(); // first run (silent start)
 assert.equal(await t.achieve.award(A,'habit-7'),true);
 assert.equal(await t.achieve.award(A,'habit-7'),false);
 const r=await t.read();
 assert.deepEqual(r.achievements.filter(a=>a.id==='habit-7').length,1);
 assert.ok(r.notifications.some(n=>n.title==='Nieuwe prestatie: Gewoonte 7/7'));
 assert.equal(await t.achieve.award(OWNER,'habit-7'),false);
 assert.equal(await t.achieve.award(A,'train-1000'),false);
});
// Testronde 3: this test used the real clock and failed after 22:00. Cause: the quiet hours (22:00-07:00 Amsterdam, spec
// 2026-12-17) move a notice made at night to 07:00; read() only lists notices whose time has come. That is by design, and
// the badge itself counts at once. In the evening: the badge is there right away, the notice at 07:00 the next morning.
test('award in the evening (22:30 Amsterdam): badge at once, the notice at 07:00 next morning',async()=>{
 let at=Date.UTC(2026,11,22,21,30);const t=setup(()=>at);await t.read();
 assert.equal(await t.achieve.award(A,'habit-7'),true);
 let r=await t.read();
 assert.ok(r.achievements.some(a=>a.id==='habit-7'),'the badge counts at once');
 assert.ok(!r.notifications.some(n=>/Gewoonte 7\/7/.test(n.title)),'no notice in the quiet hours');
 at=Date.UTC(2026,11,23,6,30); // 07:30 Amsterdam
 r=await t.read();
 const n=r.notifications.find(x=>x.title==='Nieuwe prestatie: Gewoonte 7/7');assert.ok(n,'there in the morning');assert.equal(n.day,'2026-12-23');
});
