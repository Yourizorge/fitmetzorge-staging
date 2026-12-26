'use strict';
// Testklanten 2026-12-22: push subscriptions survive a server restart. They are kept in the member document
// (member_v1/store.cjs op 'push_devices'; the owner in his own document) and loaded again at start; signing out
// (unsubscribe) removes the device there too.
const test=require('node:test'),assert=require('node:assert/strict');
const Push=require('./push_hook.cjs'),St=require('../member_v1/store.cjs');
const A='16000000-0000-4000-8000-000000000002',B='16000000-0000-4000-8000-000000000004',OWNER='00000000-0000-4000-8000-00000000000f';
const sub=(n=1)=>({endpoint:'https://fcm.googleapis.com/fcm/send/device-'+n,keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}});
const noon=Date.parse('2026-12-18T11:00:00Z');

// The same keep as durable_local_front.cjs, on the process-memory member store.
function keepOn(store){
 return {load:async()=>(await store.list()).filter(r=>Array.isArray(r.doc?.push)).map(r=>({actor:r.key,list:r.doc.push})),
  save:async(actor,list)=>{for(let i=0;i<5;i++){const d=await store.load(actor);if(JSON.stringify(d.push||[])===JSON.stringify(list))return;
   try{await store.apply(actor,d.revision,[{op:'push_devices',list}]);return;}catch(e){if(e?.message!=='store_conflict')throw e;}}}};
}
const front=require('fs').readFileSync(require('path').join(__dirname,'..','durable_local_front.cjs'),'utf8');

test('store: push_devices keeps at most 5 https devices with keys; an empty list removes them',()=>{
 let s=St.apply(St.empty(),A,[{op:'push_devices',list:[sub(1),sub(2)]}]);
 assert.equal(s.push.length,2);
 s=St.apply(s,A,[{op:'push_devices',list:[]}]);assert.equal(s.push,undefined);
 for(const bad of [[{...sub(),endpoint:'http://x.invalid/a'}],[sub(1),sub(1)],[1,2,3,4,5,6].map(sub),[{...sub(),extra:1}],[{endpoint:sub().endpoint,keys:{p256dh:'B'.repeat(87)}}]])
  assert.throws(()=>St.apply(St.empty(),A,[{op:'push_devices',list:bad}]));
});

test('a member and the owner keep push on after a restart; sign-out removes the device for good',async()=>{
 const store=St.memory();
 let p=Push.create({now:()=>noon,keep:keepOn(store)});await p.ready;
 assert.equal(p.subscribe(A,sub(1)).ok,true);assert.equal(p.subscribe(A,sub(2)).ok,true);assert.equal(p.subscribe(OWNER,sub(9)).ok,true);
 await p.settled();
 assert.equal((await store.load(A)).push.length,2);assert.equal((await store.load(OWNER)).push.length,1,'the owner in his own document');
 // restart
 p=Push.create({now:()=>noon,keep:keepOn(store)});await p.ready;
 assert.equal(p.devices(A),2);assert.equal(p.devices(OWNER),1);
 assert.deepEqual(p.deliver(A,{lang:'nl',topic:'checkin'}),{ok:true,sent:2,mode:'mock'});
 assert.equal(p.deliver(OWNER,{lang:'nl',topic:'eigenaar',text:'1 nieuw account'}).ok,true);
 // sign out on phone 1 (weekupdate_push_off), then restart again: phone 1 stays off
 p.unsubscribe(A,sub(1).endpoint);await p.settled();
 p=Push.create({now:()=>noon,keep:keepOn(store)});await p.ready;
 assert.equal(p.devices(A),1);assert.equal(p.outbox().length,0);
 p.deliver(A,{lang:'nl'});assert.deepEqual(p.outbox().map(m=>m.endpoint),[sub(2).endpoint]);
});

test('changes right after a restart (before the load) are kept: sign-out stays out, a moved phone stays moved',async()=>{
 const store=St.memory();
 let p=Push.create({now:()=>noon,keep:keepOn(store)});await p.ready;
 p.subscribe(A,sub(1));p.subscribe(A,sub(2));await p.settled();
 p=Push.create({now:()=>noon,keep:keepOn(store)}); // not awaited: the load is still running
 p.unsubscribe(A,sub(1).endpoint);p.subscribe(B,sub(2));
 await p.ready;await p.settled();
 assert.equal(p.devices(A),0);assert.equal(p.devices(B),1);
 assert.equal((await store.load(A)).push,undefined);assert.equal((await store.load(B)).push.length,1);
});

test('the app re-sending the same subscription on every open writes nothing; a broken store never breaks push',async()=>{
 let saves=0;const p=Push.create({now:()=>noon,keep:{load:async()=>{throw Error('store_unavailable');},save:async()=>{saves++;throw Error('store_unavailable');}}});
 await p.ready;
 assert.deepEqual(p.subscribe(A,sub(1)),{ok:true,devices:1});await p.settled();assert.equal(saves,1);
 assert.deepEqual(p.subscribe(A,sub(1)),{ok:true,devices:1});await p.settled();assert.equal(saves,1);
 assert.equal(p.deliver(A,{lang:'nl'}).ok,true);
});

test('the server wires the durable keep into the one push hook',()=>{
 assert.match(front,/Push\.create\(\{\.\.\.Push\.fromEnv\(\),apns:apnsKey\?Apns\.create\(apnsKey\):null,now:\(\)=>billing\.now\(\),keep:pushKeep[,}]/);
 assert.match(front,/op:'push_devices'/);
});
