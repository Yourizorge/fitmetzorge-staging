'use strict';
// Weekupdate van Youri AI (2026-12-22): its own notification category 'weekupdate' that the member can switch off.
const test=require('node:test'),assert=require('node:assert/strict');
const BF=require('../billing_v1/front.cjs'),GF=require('../growth_v1/front.cjs'),AF=require('./front.cjs'),R=require('./rules.cjs'),S=require('./store.cjs'),U=require('./ui.js');
const OWNER=BF.OWNER_ACTOR,A='16000000-0000-4000-8000-000000000001';
function setup(){
 const billing=BF.create({nameFor:()=>null,knownActors:()=>[A]});
 const growth=GF.create({billing,ownerActor:OWNER,phaseFor:()=>null,nameFor:()=>null});
 const achieve=AF.create({billing,growth,ownerActor:OWNER,nameFor:()=>null,healthFor:()=>null,isMember:a=>a!==OWNER,youriCount:async()=>0});
 const now=()=>billing.stripe.sim.now();
 async function to(weekday,hhmm){let t=now()+60000;for(let i=0;i<8*24*60&&!(R.amsParts(t).weekday===weekday&&R.amsParts(t).hhmm===hhmm);i++)t+=60000;await billing.stripe.sim.advance(t-now());}
 return {achieve,to,call:(op,input={})=>achieve.handle(A,{operation:op,input})};
}
const NOTE={key:'weekupdate-2026-12-14',title:'Je weekupdate van Youri AI staat klaar',body:'Deze week: 3 van 4 trainingen.',category:'weekupdate'};

test('a weekupdate notice keeps its own category and is on by default (also for old documents)',async()=>{
 const t=setup();await t.to(7,'19:05');await t.call('achieve_read');
 assert.equal((await t.call('achieve_read')).settings.weekupdate,true);
 await t.achieve.notice(A,NOTE);
 const r=await t.call('achieve_read');
 assert.deepEqual(r.notifications.filter(n=>n.category==='weekupdate').map(n=>n.title),[NOTE.title]);
 assert.equal(S.defaults().weekupdate,true);assert.ok(S.CATEGORIES.includes('weekupdate'));
});
test('switched off in Meldingen: no weekupdate notice; the old 5-key settings still work and keep the choice',async()=>{
 const t=setup();await t.to(7,'19:05');await t.call('achieve_read');
 const s=await t.call('achieve_settings',{settings:{prestatie:true,streak:true,beloning:true,abonnement:true,push:false,weekupdate:false}});
 assert.equal(s.settings.weekupdate,false);
 await t.call('achieve_settings',{settings:{prestatie:true,streak:false,beloning:true,abonnement:true,push:false}});
 assert.equal((await t.call('achieve_read')).settings.weekupdate,false);
 await t.achieve.notice(A,NOTE);
 assert.equal((await t.call('achieve_read')).notifications.filter(n=>n.category==='weekupdate').length,0);
 assert.equal((await t.call('achieve_settings',{settings:{prestatie:true,streak:true,beloning:true,abonnement:true,push:false,weekupdate:'no'}})).code,'request_invalid');
});
test('the settings screen shows the weekupdate switch',()=>{assert.equal(U.T.kinds.weekupdate,'Weekupdate van Youri AI');});
