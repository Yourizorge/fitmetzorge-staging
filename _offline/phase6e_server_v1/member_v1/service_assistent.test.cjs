'use strict';
// PT-assistent: a chat question of a PT client tells the assistant (fire and forget); the member never waits on it.
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('./store.cjs'),Svc=require('./service.cjs');
const A='1e000000-0000-4000-8000-000000000001',OWNER='1e000000-0000-4000-8000-0000000000ff';
test('member_chat_send: onChat gets the new message id; a failing hook does not fail the send; Youri\'s replies do not trigger it',async()=>{
 const store=S.memory(),seen=[];
 const svc=Svc.create({store,isClient:async()=>true,ownerActor:OWNER,now:()=>Date.UTC(2026,11,22,9),onChat:async(a,id)=>{seen.push([a,id]);throw Error('x');}});
 const r=await svc.handle(A,{operation:'member_chat_send',text:'Vraagje'});
 assert.equal(r.ok,true);await new Promise(res=>setImmediate(res));
 const d=await store.load(A);assert.deepEqual(seen,[[A,d.messages[0].id]]);
 await svc.handle(OWNER,{operation:'member_chat_reply',member:A,text:'Antwoord'});await new Promise(res=>setImmediate(res));
 assert.equal(seen.length,1);
});
