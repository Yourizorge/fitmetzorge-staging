'use strict';
// 5G speed: reads asked within a few milliseconds go to the server as one 'batch' request;
// the same read asked twice while the first is on its way is asked once. Writes go alone.
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('./batch_client.js');
const READS=new Set(['member_read','billing_read','agenda_mine']);
function server(){
 const calls=[];
 const send=async body=>{calls.push(body);
  if(body.operation==='batch')return {status:200,json:{ok:true,results:body.input.ops.map(o=>o.operation==='agenda_mine'?{status:503,body:{code:'x'}}:{status:200,body:{op:o.operation}})}};
  return {status:200,json:{op:body.operation}};};
 return {calls,send};
}
const ask=(b,operation,input={})=>b.ask({workspace:'w',version:1,operation,input});

test('reads asked together become one batch, each gets its own answer',async()=>{
 const s=server(),b=B.create({send:s.send,reads:READS,windowMs:5});
 const [m,bi]=await Promise.all([ask(b,'member_read'),ask(b,'billing_read')]);
 assert.deepEqual(m,{op:'member_read'});assert.deepEqual(bi,{op:'billing_read'});
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].operation,'batch');
 assert.deepEqual(s.calls[0].input.ops.map(o=>o.operation),['member_read','billing_read']);
 assert.equal(s.calls[0].workspace,'w');assert.equal(s.calls[0].version,1);
});

test('a read that fails inside the batch fails alone, like a single request',async()=>{
 const s=server(),b=B.create({send:s.send,reads:READS,windowMs:5});
 const [m,a]=await Promise.allSettled([ask(b,'member_read'),ask(b,'agenda_mine')]);
 assert.equal(m.status,'fulfilled');assert.equal(a.status,'rejected');assert.equal(a.reason.message,'unavailable');
});

test('the same read twice while on its way is asked once',async()=>{
 const s=server(),b=B.create({send:s.send,reads:READS,windowMs:5});
 const [x,y]=await Promise.all([ask(b,'member_read'),ask(b,'member_read')]);
 assert.deepEqual(x,y);assert.equal(s.calls.length,1);assert.equal(s.calls[0].operation,'member_read');
});

test('a write goes alone and later reads are asked fresh',async()=>{
 const s=server(),b=B.create({send:s.send,reads:READS,windowMs:5});
 const first=ask(b,'member_read');
 await ask(b,'member_meal',{day:'2026-12-21'});
 await ask(b,'member_read');await first;
 // The read after the write is not joined to the earlier one: both are asked (in one batch) after the write.
 assert.deepEqual(s.calls.map(c=>c.operation),['member_meal','batch']);assert.equal(s.calls[1].input.ops.length,2);
});

test('reads for another workspace or version are not mixed',async()=>{
 const s=server(),b=B.create({send:s.send,reads:READS,windowMs:5});
 await Promise.all([b.ask({workspace:'w',version:1,operation:'member_read',input:{}}),b.ask({workspace:'w',version:2,operation:'billing_read',input:{}})]);
 assert.equal(s.calls.length,2);assert.ok(s.calls.every(c=>c.operation!=='batch'));
});

test('a server without batch (old version) still answers: the reads are asked one by one',async()=>{
 const calls=[];const send=async body=>{calls.push(body.operation);return body.operation==='batch'?{status:400,json:{code:'route'}}:{status:200,json:{op:body.operation}};};
 const b=B.create({send,reads:READS,windowMs:5});
 const r=await Promise.all([ask(b,'member_read'),ask(b,'billing_read')]);
 assert.deepEqual(r,[{op:'member_read'},{op:'billing_read'}]);assert.deepEqual(calls,['batch','member_read','billing_read']);
});

test('a failed single request rejects with unavailable',async()=>{
 const b=B.create({send:async()=>({status:503,json:null}),reads:READS,windowMs:5});
 await assert.rejects(ask(b,'member_meal'),/unavailable/);await assert.rejects(ask(b,'member_read'),/unavailable/);
});
