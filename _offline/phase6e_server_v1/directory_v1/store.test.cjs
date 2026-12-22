'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('./store.cjs');
const A='16000000-0000-4000-8000-00000000aaaa',B='16000000-0000-4000-8000-00000000bbbb';

function fakePipe(members){const calls=[];const f=async r=>{calls.push(r);return {directory:1,id:1,ok:true,members:members()};};f.calls=calls;return f;}

test('online nameFor/emailFor/actors come from the directory',async()=>{
 const list=[{user_id:A,email:'anna@example.invalid',name:'Anna'}];
 const c=D.createCache({directoryStore:fakePipe(()=>list)});
 await c.refresh();
 assert.equal(c.nameFor(A),'Anna');assert.equal(c.emailFor(A),'anna@example.invalid');assert.deepEqual(c.actors(),[A]);
 assert.equal(c.nameFor(B),'Lid bbbb');assert.equal(c.emailFor(B),null);
});
test('stale cache refreshes in the background, at most one call at a time',async()=>{
 let t=0;const list=[{user_id:A,email:'a@example.invalid',name:'A'}];const pipe=fakePipe(()=>list);
 const c=D.createCache({directoryStore:pipe,ttl:30000,now:()=>t});
 await c.refresh();assert.equal(pipe.calls.length,1);
 c.nameFor(A);assert.equal(pipe.calls.length,1);           // fresh: no call
 t=31000;list.push({user_id:B,email:'b@example.invalid',name:'Bea'});
 c.nameFor(A);c.nameFor(A);await c.idle();assert.equal(pipe.calls.length,2);
 assert.equal(c.nameFor(B),'Bea');
});
test('a failing directory keeps the last list',async()=>{
 let fail=false;const c=D.createCache({directoryStore:async()=>{if(fail)throw Error('store_unavailable');return {ok:true,members:[{user_id:A,email:'a@example.invalid',name:'A'}]};},ttl:0});
 await c.refresh();fail=true;await c.refresh().catch(()=>{});assert.equal(c.nameFor(A),'A');
});
test('a new account (not in the copy yet) refreshes after 3 s instead of 30 s (testklanten 2026-12-22)',async()=>{
 let t=0;const list=[{user_id:A,email:'a@example.invalid',name:'A'}];const pipe=fakePipe(()=>list);
 const c=D.createCache({directoryStore:pipe,ttl:30000,now:()=>t});
 await c.refresh();list.push({user_id:B,email:'b@example.invalid',name:'Bea'});
 t=1000;c.nameFor(B);await c.idle();assert.equal(pipe.calls.length,1,'not within 3 s');
 t=3500;assert.equal(c.nameFor(B),'Lid bbbb');await c.idle();assert.equal(pipe.calls.length,2);
 assert.equal(c.nameFor(B),'Bea');c.nameFor(A);await c.idle();assert.equal(pipe.calls.length,2,'known members wait for the ttl');
});
