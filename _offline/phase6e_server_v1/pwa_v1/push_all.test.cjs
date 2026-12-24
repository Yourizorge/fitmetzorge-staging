'use strict';
// R8 klein (2026-12-23): push on several phones. "Uit op deze telefoon" removes only this phone; "Uit op al mijn
// apparaten" (weekupdate_push_off_all) removes every phone of this member on the server, never another member's.
const test=require('node:test'),assert=require('node:assert/strict');
const Push=require('./push_hook.cjs'),S=require('../member_v1/store.cjs'),WU=require('../youri_coach_v1/weekupdate.cjs');
const A='16000000-0000-4000-8000-0000000000a1',B='16000000-0000-4000-8000-0000000000b2',OWNER='16000000-0000-4000-8000-0000000000ff';
const sub=n=>({endpoint:'https://fcm.googleapis.com/fcm/send/phone-'+n,keys:{p256dh:'B'+String(n).repeat(86).slice(0,86),auth:'A'.repeat(22)}});
function rig(){
 const push=Push.create({now:()=>Date.parse('2026-12-23T12:00:00+01:00')});
 const svc=WU.create({store:S.memory(),writer:null,ownerActor:OWNER,env:{},practice:false,now:()=>Date.now(),check:async()=>({ok:true}),
  notice:async()=>{},settingOn:async()=>true,pushOn:async()=>true,push,onUsage:async()=>{}});
 return {push,svc};
}
test('two phones: off on this phone keeps the other one',async()=>{
 const {push,svc}=rig();
 for(const n of [1,2])assert.equal((await svc.handle(A,{operation:'weekupdate_push',input:{subscription:sub(n)}})).ok,true);
 assert.equal(push.devices(A),2);
 assert.deepEqual(await svc.handle(A,{operation:'weekupdate_push_off',input:{endpoint:sub(1).endpoint}}),{ok:true,devices:1});
 assert.equal(push.devices(A),1);
});
test('"Uit op al mijn apparaten": every phone of this member goes, another member keeps his',async()=>{
 const {push,svc}=rig();
 for(const n of [1,2,3])await svc.handle(A,{operation:'weekupdate_push',input:{subscription:sub(n)}});
 await svc.handle(B,{operation:'weekupdate_push',input:{subscription:sub(9)}});
 assert.ok(WU.OPS.includes('weekupdate_push_off_all'));
 assert.deepEqual(await svc.handle(A,{operation:'weekupdate_push_off_all',input:{}}),{ok:true,devices:0});
 assert.equal(push.devices(A),0);assert.equal(push.devices(B),1);
 assert.equal(push.deliver(A,{lang:'nl'}).code,'no_device');
 assert.equal((await svc.handle(A,{operation:'weekupdate_push_off_all',input:{x:1}})).code,'request_invalid');
 assert.deepEqual(await svc.handle(A,{operation:'weekupdate_push_off_all',input:{}}),{ok:true,devices:0},'again: no error');
});
test('"Uit op al mijn apparaten" also clears the durable copy (a restart keeps them off)',async()=>{
 const saved=new Map();
 const keep={load:async()=>[...saved].map(([actor,list])=>({actor,list})),save:async(actor,list)=>{saved.set(actor,list);}};
 const push=Push.create({keep});await push.ready;
 push.subscribe(A,sub(1));push.subscribe(A,sub(2));await push.settled();
 assert.equal(saved.get(A).length,2);
 push.forget(A);await push.settled();
 assert.deepEqual(saved.get(A),[]);
 const again=Push.create({keep});await again.ready;assert.equal(again.devices(A),0);
});
