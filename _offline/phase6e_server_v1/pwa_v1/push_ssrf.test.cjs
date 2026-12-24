'use strict';
// R11 security (2026-12-24, scan F1): the server only ever POSTs to a real Web Push service. A member could register any
// https address as "push endpoint" (internal hosts, or a host that redirects to http://127.0.0.1) and read the HTTP
// status back from "Stuur testmelding". Now: only known push-service hosts (Chrome/FCM, Firefox, Safari, Edge/WNS),
// refused at subscribe time, skipped at send time, dropped from the durable copy; no redirects are followed; a member
// gets only counts back (the owner still sees statuses on his own phones).
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const Push=require('./push_hook.cjs'),S=require('../member_v1/store.cjs'),WU=require('../youri_coach_v1/weekupdate.cjs'),P=require('./push_client.js');
const A='16000000-0000-4000-8000-0000000000c1',OWNER='16000000-0000-4000-8000-0000000000ff';
const noon=Date.parse('2026-12-20T11:00:00Z');
const b64=b=>Buffer.from(b).toString('base64url');
const keys=()=>{const b=crypto.createECDH('prime256v1');b.generateKeys();return {p256dh:b64(b.getPublicKey()),auth:b64(crypto.randomBytes(16))};};
const GOOD=['https://fcm.googleapis.com/fcm/send/abc:APA91b-x','https://updates.push.services.mozilla.com/wpush/v2/gAAAA',
 'https://web.push.apple.com/QGuQyavXutnMH','https://wns2-par02p.notify.windows.com/w/?token=BQYAAA%3d%3d','https://db5p.notify.windows.com/w/?token=x'];
const BAD=['https://attacker.example/r','https://10.0.0.5:8443/admin','https://127.0.0.1/x','https://[::1]/x','https://localhost/x',
 'https://fcm.googleapis.com.evil.example/x','https://evilfcm.googleapis.com/x','https://storage.googleapis.com/x','https://fcm.googleapis.com:8443/x',
 'https://user:pw@fcm.googleapis.com/x','http://fcm.googleapis.com/x','https://fcm.googleapis.com./x','https://push.apple.com.evil.example/x',
 'https://notify.windows.com.evil.example/x','https://evilnotify.windows.com/x','https://push.example.invalid/x'];
function real({status=201,clock={t:noon},keep=null}={}){
 const server=crypto.createECDH('prime256v1');server.generateKeys();const sent=[],log=[];
 const p=Push.create({mode:'real',now:()=>clock.t,log:l=>log.push(l),keep,
  vapid:{publicKey:b64(server.getPublicKey()),privateKey:b64(server.getPrivateKey()),subject:'mailto:x@example.invalid'},
  send:async(url,init)=>{sent.push({url,init});return {status:typeof status==='function'?status(url):status};}});
 return {p,sent,log};
}

test('subscribe: only known Web Push service hosts are accepted',()=>{
 const {p}=real();
 for(const endpoint of GOOD)assert.equal(p.subscribe(A,{endpoint,keys:keys()}).ok,true,endpoint);
 const q=real().p;
 for(const endpoint of BAD)assert.deepEqual(q.subscribe(A,{endpoint,keys:keys()}),{ok:false,code:'endpoint'},endpoint);
 assert.equal(q.devices(A),0);
 for(const endpoint of GOOD)assert.equal(Push.endpointOk(endpoint),true,endpoint);
 for(const endpoint of BAD)assert.equal(Push.endpointOk(endpoint),false,endpoint);
});

test('the member store refuses a push device on another host',()=>{
 const k=keys();
 assert.equal(S.pushDeviceOk({endpoint:GOOD[0],keys:k}),true);
 for(const endpoint of BAD)assert.equal(S.pushDeviceOk({endpoint,keys:k}),false,endpoint);
});

test('sending never follows a redirect; a 3xx counts as not delivered',async()=>{
 const {p,sent,log}=real({status:307});p.subscribe(A,{endpoint:GOOD[0],keys:keys()});
 const r=await p.test(A,{});
 assert.equal(sent[0].init.redirect,'manual');assert.equal(r.delivered,0);assert.equal(r.failed.length,1);
 sent.length=0;assert.equal(p.deliver(A,{lang:'nl'}).ok,true);await p.settled();
 assert.equal(sent[0].init.redirect,'manual');assert.ok(log.some(l=>/niet afgeleverd \(status 307\)/.test(l)));
});

test('a stored device on a host that is not a push service is dropped at load and never sent to',async()=>{
 const saved=[];const keep={load:async()=>[{actor:A,list:[{endpoint:'https://10.0.0.5:8443/admin',keys:keys()},{endpoint:GOOD[1],keys:keys()}]}],save:async(a,l)=>{saved.push([a,l]);}};
 const {p,sent}=real({keep});await p.ready;
 assert.equal(p.devices(A),1);
 await p.test(A,{});assert.deepEqual(sent.map(s=>s.url),[GOOD[1]]);
 await p.settled();assert.deepEqual(saved.at(-1)[1].map(d=>d.endpoint),[GOOD[1]],'the cleaned list is saved');
});

test('push_test: a member gets only counts, never push-service statuses; the owner still sees them',async()=>{
 const push={publicKey:'k',subscribe:()=>({ok:true,devices:1}),unsubscribe:()=>({ok:true,devices:0}),
  test:async()=>({ok:true,devices:3,delivered:1,failed:[{status:403},{status:0}],removed:1})};
 const w=WU.create({store:S.memory(),ownerActor:OWNER,check:async()=>({ok:true}),push});
 const m=await w.handle(A,{operation:'push_test',input:{lang:'nl'}});
 assert.deepEqual(m,{ok:true,devices:3,delivered:1,failed:2,removed:1});
 assert.ok(!/status|403/.test(JSON.stringify(m)));
 const o=await w.handle(OWNER,{operation:'push_test',input:{lang:'nl'}});
 assert.deepEqual(o,{ok:true,devices:3,delivered:1,failed:[{status:403},{status:0}],removed:1});
});

test('texts: the count-only test result and an unknown push service, in NL/EN/DE',()=>{
 const r={ok:true,devices:3,delivered:1,failed:2,removed:1};
 assert.match(P.testText(r,0),/3 apparaten: 1 gelukt/);assert.match(P.testText(r,0),/Niet gelukt: 2 apparaten/);
 assert.match(P.testText(r,1),/Failed: 2 devices/);assert.match(P.testText(r,2),/Nicht geklappt: 2 Geräte/);
 assert.match(P.testText({...r,failed:1},0),/Niet gelukt: 1 apparaat/);
 assert.equal(P.testOk(r),false);assert.equal(P.testOk({ok:true,devices:1,delivered:1,failed:0,removed:0}),true);
 assert.match(P.testText({ok:true,devices:1,delivered:1,failed:0,removed:0},0),/Zie je niets/);
 for(const l of [0,1,2])assert.notEqual(P.errorText('endpoint',l),P.errorText('server',l));
 assert.match(P.errorText('endpoint',0),/Chrome, Edge, Firefox of Safari/);
});
