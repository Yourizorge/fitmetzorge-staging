'use strict';
// Review fixes 2026-12-22 for the weekupdate: unsure PT -> skip, Youri's cost survives consent withdrawal,
// PT client without data sharing, a late check-in after the Tuesday update, and the PT-assistent hook.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../member_v1/store.cjs'),WU=require('./weekupdate.cjs');
const A='1b000000-0000-4000-8000-000000000001',OWNER='1b000000-0000-4000-8000-0000000000ff';
const ams=s=>Date.parse(s+'+01:00');
const SUN=ams('2026-12-20T19:05:00'),TUE=ams('2026-12-22T12:30:00');
const CONSENT={version:'2026-12-20',at:ams('2026-12-01T10:00:00'),photos:false};
const ANSWERS={energy:4,sleep:3,stress:2,hunger:3,training:5,adherence:4,weight:null,waist:null,note:'Laat.'};
async function seed(store,{consent=true}={}){
 await store.apply(A,0,[...(consent?[{op:'ai_consent',consent:CONSENT}]:[]),{op:'workout_done',day:'2026-12-15',workout:'w1'},{op:'water',day:'2026-12-16',ml:1500}]);
}
function rig({t=SUN,isPt=async()=>false,shares=async()=>true,onPtCheckin}={}){
 const store=S.memory(),calls={texts:[],notice:[],hook:[]},clock={t};
 const svc=WU.create({store,ownerActor:OWNER,env:{},now:()=>clock.t,isPt,shares,check:async()=>({ok:true}),notice:async(a,n)=>{calls.notice.push(n);},onUsage:async()=>{},
  writer:{weekText:async x=>{calls.texts.push(x);return {ok:true,text:'Goed bezig.',usage:{input:1000,output:100}};}},
  onPtCheckin:onPtCheckin||(async(a,x)=>{calls.hook.push({a,...x});})});
 return {store,svc,calls,clock};
}

test('PT check fails (billing down): skipped, never treated as a Youri AI member',async()=>{
 const {store,svc,calls,clock}=rig({isPt:async()=>{throw Error('down');}});await seed(store);
 await svc.tick();assert.equal((await store.load(A)).ai.invite,undefined,'no invite while unsure');
 clock.t=TUE;await svc.tick();
 assert.equal(calls.texts.length,0);assert.equal((await store.load(A)).ai.update,undefined);
});

test('Youri\'s month cost is a separate counter: it stays when the member withdraws consent',async()=>{
 const {store,svc,clock}=rig();await seed(store);
 clock.t=TUE;await svc.tick();
 let d=await store.load(A);assert.deepEqual(d.youriCost,{month:'2026-12',micro:1000*2+100*10});
 await store.apply(A,d.revision,[{op:'ai_consent',consent:null}]);
 d=await store.load(A);assert.equal(d.ai.update,undefined);
 assert.equal(WU.spentOf(d,'2026-12'),3000,'still counted for the cap');
 assert.equal(WU.spentOf({ai:{update:{cost:{month:'2026-12',micro:50}}}},'2026-12'),50,'older documents: the update cost');
 assert.equal(WU.spentOf(d,'2027-01'),0);
});

test('a late check-in (after the Tuesday update) is still accepted and stored, without a second AI update; closed after Saturday',async()=>{
 const {store,svc,calls,clock}=rig();await seed(store);
 await svc.tick();clock.t=TUE;await svc.tick();assert.equal(calls.texts.length,1);
 assert.deepEqual((await svc.handle(A,{operation:'weekupdate_read',input:{}})).checkin,{week:'2026-W51',kind:'week',evaluation:false});
 const r=await svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(r.ok,true);assert.equal(r.received,'stored');assert.equal(r.checkin,null);
 const d=await store.load(A);assert.equal(d.checkins.length,1);assert.equal(calls.texts.length,1,'no second AI text');
 assert.match(d.ai.chat.at(-1).text,/^Mijn check-in/);
 const late=rig();await seed(late.store);await late.svc.tick();late.clock.t=TUE;await late.svc.tick();
 late.clock.t=ams('2026-12-27T10:00:00');
 assert.equal((await late.svc.handle(A,{operation:'checkin_send',input:ANSWERS})).code,'no_checkin_open');
});

test('PT client: the check-in goes to the PT-assistent hook; without data sharing the text does not say Youri looks at it',async()=>{
 const pt=rig({isPt:async()=>true});await seed(pt.store,{consent:true});
 await pt.svc.tick();assert.match(pt.calls.notice[0].body,/Youri je check-in bekijken/);
 pt.clock.t=ams('2026-12-21T09:00:00');
 const r=await pt.svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(r.received,'youri');
 assert.deepEqual(pt.calls.hook,[{a:A,week:'2026-W51',end:'2026-12-20',kind:'week'}]);
 const no=rig({isPt:async()=>true,shares:async()=>false});await seed(no.store,{consent:false});
 await no.svc.tick();assert.doesNotMatch(no.calls.notice[0].body,/Youri je check-in bekijken/);assert.match(no.calls.notice[0].body,/delen/);
 no.clock.t=ams('2026-12-21T09:00:00');
 assert.equal((await no.svc.handle(A,{operation:'weekupdate_read',input:{}})).share,false);
 const s=await no.svc.handle(A,{operation:'checkin_send',input:ANSWERS});
 assert.equal(s.received,'stored');assert.equal(no.calls.hook.length,0,'no assistant without data sharing');
});
