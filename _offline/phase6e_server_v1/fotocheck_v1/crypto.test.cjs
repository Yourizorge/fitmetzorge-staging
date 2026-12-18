'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const C=require('./crypto.cjs');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
test('seal/open round trip, bound to the member, no plain bytes',()=>{
 const key=crypto.randomBytes(32),img=Buffer.from('fake-image-bytes-'.repeat(20));
 const blob=C.seal(key,A,img);assert.ok(!blob.includes(img.subarray(0,16)));
 assert.deepEqual(C.open(key,A,blob),img);
 assert.throws(()=>C.open(key,B,blob));
 const bad=Buffer.from(blob);bad[bad.length-1]^=1;assert.throws(()=>C.open(key,A,bad));
 assert.notDeepEqual(C.seal(key,A,img),blob); // fresh iv
});
test('key file: 32 bytes hex or base64, otherwise null',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fk-'));
 const f=n=>path.join(dir,n);
 fs.writeFileSync(f('hex'),crypto.randomBytes(32).toString('hex')+'\n');fs.writeFileSync(f('b64'),crypto.randomBytes(32).toString('base64'));
 fs.writeFileSync(f('short'),'abcd');
 assert.equal(C.loadKey(f('hex')).length,32);assert.equal(C.loadKey(f('b64')).length,32);
 assert.equal(C.loadKey(f('short')),null);assert.equal(C.loadKey(f('missing')),null);assert.equal(C.loadKey(null),null);
});
