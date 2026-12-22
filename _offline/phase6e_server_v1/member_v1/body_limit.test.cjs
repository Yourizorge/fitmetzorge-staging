'use strict';
// Technische test 2026-12-22: een ledenverzoek mag 128 KB zijn, maar foto-operaties (fotocheck_put: 3 foto's tot 90 KB,
// coach_photo_put) mogen tot 600 KB; de eigenaar mag grote uploads (7 MB). Alles gaat door readBody.
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const F=require('../durable_local_front.cjs');
function fakeReq(body,url='/api/extensions'){
 // A stream that honours pause()/resume(), like a real request.
 const r=new EventEmitter();r.url=url;r.headers={};let paused=false,wake=null;
 r.pause=()=>{paused=true;};r.resume=()=>{paused=false;wake?.();};
 (async()=>{const buf=Buffer.from(body);await new Promise(setImmediate);
  for(let i=0;i<buf.length;i+=65536){while(paused)await new Promise(ok=>{wake=ok;});r.emit('data',buf.subarray(i,i+65536));await new Promise(setImmediate);}
  while(paused)await new Promise(ok=>{wake=ok;});r.emit('end');})();
 return r;
}
const notOwner=async()=>false,owner=async()=>true;
const body=(operation,n)=>JSON.stringify({operation,data:'x'.repeat(n)});
test('small member request: fine',async()=>{assert.equal(typeof await F.readBodyWith(fakeReq(body('member_read',100)),notOwner),'string');});
test('photo operations up to 600 KB pass; other operations above 128 KB are refused',async()=>{
 assert.equal(typeof await F.readBodyWith(fakeReq(body('fotocheck_put',380000)),notOwner),'string');
 assert.equal(typeof await F.readBodyWith(fakeReq(body('coach_photo_put',200000)),notOwner),'string');
 assert.equal(await F.readBodyWith(fakeReq(body('member_chat_send',200000)),notOwner),null);
 assert.equal(await F.readBodyWith(fakeReq(body('fotocheck_put',700000)),notOwner),null);
 assert.equal(await F.readBodyWith(fakeReq('{"operation":"fotocheck_put"'+'x'.repeat(200000)),notOwner),null); // not JSON
 assert.equal(await F.readBodyWith(fakeReq(body('fotocheck_put',200000),'/api/action'),notOwner),null);
});
test('owner upload stays up to 7 MB',async()=>{assert.equal(typeof await F.readBodyWith(fakeReq(body('geld_upload',2000000)),owner),'string');});
