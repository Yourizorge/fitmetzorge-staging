'use strict';
// Weekupdate van Youri AI: the phone shows "Je weekupdate staat klaar" (payload only {lang,topic}). Real Web Push
// (VAPID, RFC 8291 aes128gcm, node:crypto only) is ready but switches on ONLY when FMZ_VAPID_PUBLIC and
// FMZ_VAPID_PRIVATE are set. These tests make throw-away keys in memory and send nothing over the network.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Push=require('./push_hook.cjs');
const A='16000000-0000-4000-8000-000000000002';
const noon=Date.parse('2026-12-20T11:00:00Z');
const b64=b=>Buffer.from(b).toString('base64url');

function worker(){
 const handlers={},shown=[];
 const context=vm.createContext({URL,Map,Response,self:{location:{origin:'http://127.0.0.1:1'},navigator:{onLine:true},addEventListener:(n,f)=>{handlers[n]=f;},
  registration:{showNotification:async(title,options)=>{shown.push({title,options});}},clients:{matchAll:async()=>[],openWindow:async()=>{}}},fetch:async()=>null,caches:{open:async()=>({match:async()=>null})}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','offline_sw.js'),'utf8'),context);
 return {handlers,shown};
}
test('the phone shows "Je weekupdate staat klaar" for topic weekupdate, still without any content',async()=>{
 for(const [lang,body] of [['nl','Je weekupdate staat klaar.'],['en','Your weekly update is ready.'],['de','Dein Wochen-Update ist da.']]){
  const w=worker();let wait;w.handlers.push({data:{json:()=>({lang,topic:'weekupdate'})},waitUntil:p=>{wait=p;}});await wait;
  assert.equal(w.shown[0].options.body,body);assert.equal(w.shown[0].options.data.url,'/#lid/meldingen');
 }
 {const w=worker();let wait;w.handlers.push({data:{json:()=>({lang:'nl',topic:'checkin'})},waitUntil:p=>{wait=p;}});await wait;assert.equal(w.shown[0].options.body,'Je check-in staat klaar.');}
 const w=worker();let wait;w.handlers.push({data:{json:()=>({lang:'nl',topic:'iets'})},waitUntil:p=>{wait=p;}});await wait;
 assert.equal(w.shown[0].options.body,'Je hebt een nieuwe melding.');
});
test('the payload carries only {lang} and a known topic',()=>{
 const p=Push.create({now:()=>noon});p.subscribe(A,{endpoint:'https://fcm.googleapis.com/fcm/send/1',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}});
 p.deliver(A,{lang:'en',topic:'weekupdate',title:'3 van 4 trainingen',body:'82 kg'});p.deliver(A,{lang:'nl',topic:'<script>'});
 assert.deepEqual(p.outbox().map(m=>m.payload),[{lang:'en',topic:'weekupdate'},{lang:'nl'}]);
});
test('fromEnv: mock unless both VAPID keys are set; never generates keys',()=>{
 assert.deepEqual(Push.fromEnv({}),{mode:'mock',vapid:null});
 assert.deepEqual(Push.fromEnv({FMZ_VAPID_PUBLIC:'x'}),{mode:'mock',vapid:null});
 const c=Push.fromEnv({FMZ_VAPID_PUBLIC:'pub',FMZ_VAPID_PRIVATE:'priv',FMZ_PUBLIC_ORIGIN:'https://app.example.invalid'});
 assert.deepEqual(c,{mode:'real',vapid:{publicKey:'pub',privateKey:'priv',subject:'https://app.example.invalid'}});
 assert.equal(Push.fromEnv({FMZ_VAPID_PUBLIC:'p',FMZ_VAPID_PRIVATE:'q',FMZ_VAPID_SUBJECT:'mailto:x@example.invalid'}).vapid.subject,'mailto:x@example.invalid');
 assert.equal(Push.create({mode:'real',now:()=>noon}).publicKey,null);
});

// RFC 8291 receiver side (what the browser does), to check our encryption.
function decrypt(body,uaPrivate,uaPublic,auth){
 const salt=body.subarray(0,16),idlen=body[20],asPublic=body.subarray(21,21+idlen),ct=body.subarray(21+idlen);
 const ecdh=crypto.createECDH('prime256v1');ecdh.setPrivateKey(uaPrivate);const shared=ecdh.computeSecret(asPublic);
 const hmac=(k,d)=>crypto.createHmac('sha256',k).update(d).digest();
 const ikm=hmac(hmac(auth,shared),Buffer.concat([Buffer.from('WebPush: info\0'),uaPublic,asPublic,Buffer.from([1])]));
 const prk=hmac(salt,ikm),cek=hmac(prk,Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0,16),nonce=hmac(prk,Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0,12);
 const d=crypto.createDecipheriv('aes-128-gcm',cek,nonce);d.setAuthTag(ct.subarray(ct.length-16));
 const plain=Buffer.concat([d.update(ct.subarray(0,ct.length-16)),d.final()]);
 assert.equal(plain.at(-1),2,'last record delimiter');return JSON.parse(plain.subarray(0,plain.length-1).toString());
}
test('real mode (keys from env): VAPID-signed, aes128gcm-encrypted {lang,topic}; gone devices are removed',async()=>{
 const server=crypto.createECDH('prime256v1');server.generateKeys();
 const browser=crypto.createECDH('prime256v1');browser.generateKeys();const auth=crypto.randomBytes(16);
 const sent=[];let status=201;
 const p=Push.create({mode:'real',now:()=>noon,vapid:{publicKey:b64(server.getPublicKey()),privateKey:b64(server.getPrivateKey()),subject:'https://app.example.invalid'},
  send:async(url,init)=>{sent.push({url,init});return {status};}});
 assert.equal(p.publicKey,b64(server.getPublicKey()));
 const endpoint='https://fcm.googleapis.com/fcm/send/send/abc';
 assert.equal(p.subscribe(A,{endpoint,keys:{p256dh:b64(browser.getPublicKey()),auth:b64(auth)}}).ok,true);
 const r=p.deliver(A,{lang:'de',topic:'weekupdate'});
 assert.deepEqual(r,{ok:true,sent:1,mode:'real'});await p.settled();
 assert.equal(sent.length,1);const {url,init}=sent[0];
 assert.equal(url,endpoint);assert.equal(init.method,'POST');assert.equal(init.headers['Content-Encoding'],'aes128gcm');assert.equal(init.headers.TTL,'86400');
 assert.deepEqual(decrypt(init.body,browser.getPrivateKey(),browser.getPublicKey(),auth),{lang:'de',topic:'weekupdate'});
 const m=/^vapid t=([^,]+), k=(.+)$/.exec(init.headers.Authorization);assert.ok(m);assert.equal(m[2],b64(server.getPublicKey()));
 const [h,c,sig]=m[1].split('.');const claims=JSON.parse(Buffer.from(c,'base64url'));
 assert.deepEqual(JSON.parse(Buffer.from(h,'base64url')),{typ:'JWT',alg:'ES256'});
 assert.equal(claims.aud,'https://fcm.googleapis.com');assert.equal(claims.sub,'https://app.example.invalid');assert.ok(claims.exp>noon/1000&&claims.exp<=noon/1000+86400);
 const pub=server.getPublicKey(),jwk={kty:'EC',crv:'P-256',x:b64(pub.subarray(1,33)),y:b64(pub.subarray(33))};
 assert.ok(crypto.verify('sha256',Buffer.from(h+'.'+c),{key:crypto.createPublicKey({key:jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
 status=410;p.deliver(A,{lang:'nl',topic:'weekupdate'});await p.settled();
 assert.equal(p.devices(A),0,'410 Gone: the subscription is removed');
});

// Review 2026-12-22
test('one phone = one member: subscribing an endpoint removes it from every other member',()=>{
 const p=Push.create({mode:'mock'}),A='1c000000-0000-4000-8000-000000000001',B='1c000000-0000-4000-8000-000000000002';
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/phone',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}};
 assert.equal(p.subscribe(A,sub).ok,true);assert.equal(p.devices(A),1);
 assert.equal(p.subscribe(B,sub).ok,true);
 assert.equal(p.devices(A),0,'A no longer gets pushes on B\'s phone');assert.equal(p.devices(B),1);
});
test('VAPID subject must be mailto: or https:, else push stays off',()=>{
 assert.deepEqual(Push.fromEnv({FMZ_VAPID_PUBLIC:'p',FMZ_VAPID_PRIVATE:'q'}),{mode:'mock',vapid:null},'no subject at all');
 assert.deepEqual(Push.fromEnv({FMZ_VAPID_PUBLIC:'p',FMZ_VAPID_PRIVATE:'q',FMZ_VAPID_SUBJECT:'iets'}),{mode:'mock',vapid:null});
 assert.deepEqual(Push.fromEnv({FMZ_VAPID_PUBLIC:'p',FMZ_VAPID_PRIVATE:'q',FMZ_PUBLIC_ORIGIN:'http://127.0.0.1:1'}),{mode:'mock',vapid:null});
 const p=Push.create({mode:'real',vapid:{publicKey:'p',privateKey:'q',subject:''}});assert.equal(p.publicKey,null);
});
