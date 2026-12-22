'use strict';
// Gewoonte van de week (2026-12-22): 7/7 days earns the 'habit-7' badge once, with one notification.
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),GF=require('../growth_v1/front.cjs'),AF=require('./front.cjs'),R=require('./rules.cjs');
const OWNER=BF.OWNER_ACTOR,A='16000000-0000-4000-8000-000000000001';
function setup(){
 const names={[A]:'a@example.invalid',[OWNER]:'youri@example.invalid'};
 const billing=BF.create({nameFor:a=>names[a]||null,knownActors:()=>Object.keys(names)});
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:a=>names[a]||null});
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:a=>names[a]||null,healthFor:()=>false,isMember:a=>a!==OWNER,youriCount:async()=>0});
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
