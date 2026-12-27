'use strict';
// R6 push (2026-12-23): check the Web Push code against the RFCs with an independent "browser" written here with
// node:crypto only (hkdfSync, not the HMAC steps of push_hook.cjs): RFC 8291 (aes128gcm message encryption, incl. the
// Appendix A test vector) and RFC 8292 (VAPID JWT: aud = origin of the endpoint, exp <= 24 h, sub = subject, ES256).
// Nothing goes over the network: send is injected.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const Push=require('./push_hook.cjs');
const A='16000000-0000-4000-8000-0000000000a1';
const noon=Date.parse('2026-12-20T11:00:00Z');
const b64=b=>Buffer.from(b).toString('base64url'),unb=s=>Buffer.from(s,'base64url');

// The receiving side of RFC 8291 section 3 + RFC 8188, written from the RFC text.
function browserDecrypt(body,uaPrivate,uaPublic,authSecret){
 const salt=body.subarray(0,16),rs=body.readUInt32BE(16),idlen=body[20],asPublic=body.subarray(21,21+idlen),ct=body.subarray(21+idlen);
 assert.equal(idlen,65,'keyid = the sender public key (uncompressed P-256)');assert.equal(asPublic[0],4);
 assert.ok(rs>=18,'record size');assert.ok(ct.length<=rs,'one record');
 const ecdh=crypto.createECDH('prime256v1');ecdh.setPrivateKey(uaPrivate);
 const shared=ecdh.computeSecret(asPublic);
 const keyInfo=Buffer.concat([Buffer.from('WebPush: info\0'),uaPublic,asPublic]);
 const ikm=Buffer.from(crypto.hkdfSync('sha256',shared,authSecret,keyInfo,32));
 const cek=Buffer.from(crypto.hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16));
 const nonce=Buffer.from(crypto.hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
 const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16));
 const plain=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);
 let end=plain.length-1;while(end>=0&&plain[end]===0)end--; // padding zeros
 assert.equal(plain[end],2,'last record delimiter 0x02');
 return {plain:plain.subarray(0,end),asPublic};
}
function verifyJwt(header,vapidPublic,endpoint,subject,nowMs){
 const m=/^vapid t=([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+), k=([A-Za-z0-9_-]+)$/.exec(header);
 assert.ok(m,'Authorization: vapid t=<jwt>, k=<key> (RFC 8292 section 3)');
 assert.equal(m[2],b64(vapidPublic),'k = the uncompressed public key, base64url');
 const [h,c,s]=m[1].split('.'),head=JSON.parse(unb(h)),claims=JSON.parse(unb(c));
 assert.equal(head.alg,'ES256');assert.equal(head.typ,'JWT');
 assert.equal(claims.aud,new URL(endpoint).origin,'aud = origin of the push resource');
 assert.equal(claims.sub,subject);
 assert.ok(Number.isInteger(claims.exp)&&claims.exp>nowMs/1000&&claims.exp<=nowMs/1000+86400,'exp in the future and at most 24 h');
 const sig=unb(s);assert.equal(sig.length,64,'ES256 signature is r||s (64 bytes), not DER');
 const key=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',x:b64(vapidPublic.subarray(1,33)),y:b64(vapidPublic.subarray(33))},format:'jwk'});
 assert.ok(crypto.verify('sha256',Buffer.from(h+'.'+c),{key,dsaEncoding:'ieee-p1363'},sig),'signature verifies with the VAPID public key');
}

test('RFC 8291 Appendix A: the test vector decrypts with the independent browser',()=>{
 // Sanity of the vector itself (and of the decryptor above).
 const V={plain:'When I grow up, I want to be a watermelon',
  uaPriv:'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',uaPub:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPriv:'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',auth:'BTBZMqHH6r4Tts7J_aSIgg',salt:'DGv6ra1nlYgDCS1FRnbzlw',
  body:'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'};
 const r=browserDecrypt(unb(V.body),unb(V.uaPriv),unb(V.uaPub),unb(V.auth));
 assert.equal(r.plain.toString(),V.plain);
 // push_hook.cjs with the same sender key and salt gives exactly the RFC body.
 const out=Push.encryptBody(Buffer.from(V.plain),{p256dh:V.uaPub,auth:V.auth},{senderPrivate:unb(V.asPriv),salt:unb(V.salt)});
 assert.equal(b64(out),V.body);
});

test('real push: body decrypts in the browser to only {lang,topic}; JWT and signature are valid (RFC 8291 + 8292)',async()=>{
 const server=crypto.createECDH('prime256v1');server.generateKeys();
 const browser=crypto.createECDH('prime256v1');browser.generateKeys();const auth=crypto.randomBytes(16);
 const sent=[];
 const subject='mailto:info@example.invalid',endpoint='https://wns2-par02p.notify.windows.com/w/?token=abc';
 const p=Push.create({mode:'real',now:()=>noon,vapid:{publicKey:b64(server.getPublicKey()),privateKey:b64(server.getPrivateKey()),subject},
  send:async(url,init)=>{sent.push({url,init});return {status:201};}});
 assert.equal(p.subscribe(A,{endpoint,keys:{p256dh:b64(browser.getPublicKey()),auth:b64(auth)}}).ok,true);
 assert.equal(p.deliver(A,{lang:'en',topic:'weekupdate'}).ok,true);await p.settled();
 assert.equal(sent.length,1);const {init}=sent[0];
 assert.equal(init.headers['Content-Encoding'],'aes128gcm');assert.match(init.headers.TTL,/^\d+$/);
 const r=browserDecrypt(init.body,browser.getPrivateKey(),browser.getPublicKey(),auth);
 assert.deepEqual(JSON.parse(r.plain),{lang:'en',topic:'weekupdate'});
 assert.notDeepEqual(r.asPublic,server.getPublicKey(),'a fresh sender key per message, never the VAPID key');
 verifyJwt(init.headers.Authorization,server.getPublicKey(),endpoint,subject,noon);
});

test('a private key that does not belong to the public key keeps real push off (it would only give 403s)',()=>{
 const a=crypto.createECDH('prime256v1');a.generateKeys();const b=crypto.createECDH('prime256v1');do b.generateKeys();while(b.getPrivateKey().length!==32); // 1 in 256 is a byte shorter
 const p=Push.create({mode:'real',now:()=>noon,vapid:{publicKey:b64(a.getPublicKey()),privateKey:b64(b.getPrivateKey()),subject:'mailto:x@example.invalid'}});
 assert.equal(p.publicKey,null);
 assert.equal(Push.describe({FMZ_VAPID_PUBLIC:b64(a.getPublicKey()),FMZ_VAPID_PRIVATE:b64(b.getPrivateKey()),FMZ_VAPID_SUBJECT:'mailto:x@example.invalid'}),
  'pushmeldingen: uit (VAPID-sleutels passen niet bij elkaar)');
 // A private key pasted with = padding or in standard base64 still works.
 const k=b.getPrivateKey().toString('base64');
 const q=Push.create({mode:'real',now:()=>noon,vapid:{publicKey:b64(b.getPublicKey()),privateKey:k,subject:'mailto:x@example.invalid'}});
 assert.equal(q.publicKey,b64(b.getPublicKey()));
});

test('start-up log line says real or off, never a key',()=>{
 const s=crypto.createECDH('prime256v1');s.generateKeys();
 const env={FMZ_VAPID_PUBLIC:b64(s.getPublicKey()),FMZ_VAPID_PRIVATE:b64(Buffer.concat([Buffer.alloc(32),s.getPrivateKey()]).subarray(-32)),FMZ_VAPID_SUBJECT:'mailto:x@example.invalid'};
 assert.equal(Push.describe(env),'pushmeldingen: echt (VAPID)');
 assert.equal(Push.describe({}),'pushmeldingen: uit (geen sleutels)');
 assert.equal(Push.describe({FMZ_VAPID_PUBLIC:'p',FMZ_VAPID_PRIVATE:'q'}),'pushmeldingen: uit (geen geldig FMZ_VAPID_SUBJECT)');
 for(const line of [Push.describe(env),Push.describe({})])for(const v of Object.values(env))assert.ok(!line.includes(v));
});

test('the server writes the push line at start and passes a log to the hook (Render logs)',()=>{
 const front=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','durable_local_front.cjs'),'utf8');
 assert.match(front,/console\.log\(Push\.describe\(\)\)/);
 assert.match(front,/Push\.create\(\{\.\.\.Push\.fromEnv\(\),apns:apnsKey\?Apns\.create\(apnsKey\):null,now:\(\)=>billing\.now\(\),keep:pushKeep,log:line=>console\.log\(line\)\}\)/);
});
