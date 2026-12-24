'use strict';
// R6 push (2026-12-23): "Stuur testmelding". One short push to ALL devices of only the asking member (or the owner),
// max 5 a day per actor, also at night (he asked for it), outside the normal daily cap. The answer says how many devices,
// how many worked, and per failure only the HTTP status of the push service: never an endpoint or a key (also not in
// the log). 404/410 = expired subscription: removed. send is injected: nothing goes over the network.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const Push=require('./push_hook.cjs');
const A='16000000-0000-4000-8000-0000000000b1',B='16000000-0000-4000-8000-0000000000b2';
const night=Date.parse('2026-12-20T23:30:00Z'),noon=Date.parse('2026-12-20T11:00:00Z');
const b64=b=>Buffer.from(b).toString('base64url');
function setup({statuses={},clock={t:night}}={}){
 const server=crypto.createECDH('prime256v1');server.generateKeys();
 const sent=[],log=[];
 const p=Push.create({mode:'real',now:()=>clock.t,log:l=>log.push(l),
  vapid:{publicKey:b64(server.getPublicKey()),privateKey:b64(server.getPrivateKey()),subject:'mailto:x@example.invalid'},
  send:async(url,init)=>{sent.push({url,init});const s=statuses[url];if(s==='throw')throw Error('netwerk weg '+url);return {status:s??201};}});
 const subs=[];
 const add=(actor,name)=>{const b=crypto.createECDH('prime256v1');b.generateKeys();
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/'+name,keys:{p256dh:b64(b.getPublicKey()),auth:b64(crypto.randomBytes(16))}};subs.push(sub);assert.equal(p.subscribe(actor,sub).ok,true);return sub;};
 return {p,sent,log,add,subs,clock};
}

test('test(): every device of only this actor, at night too; result with counts and statuses, no endpoints or keys',async()=>{
 const s=setup({statuses:{'https://fcm.googleapis.com/fcm/send/a2':403,'https://fcm.googleapis.com/fcm/send/a3':410}});
 s.add(A,'a1');s.add(A,'a2');s.add(A,'a3');s.add(B,'b1');
 const r=await s.p.test(A,{lang:'de'});
 assert.deepEqual(r,{ok:true,devices:3,delivered:1,failed:[{status:403},{status:410}],removed:1});
 assert.deepEqual(s.sent.map(x=>x.url).sort(),['https://fcm.googleapis.com/fcm/send/a1','https://fcm.googleapis.com/fcm/send/a2','https://fcm.googleapis.com/fcm/send/a3']);
 assert.equal(s.p.devices(A),2,'410: the expired subscription is removed');assert.equal(s.p.devices(B),1);
 const all=JSON.stringify(r)+s.log.join('\n');
 for(const sub of s.subs){assert.ok(!all.includes(sub.endpoint));assert.ok(!all.includes(sub.keys.p256dh));assert.ok(!all.includes(sub.keys.auth));}
 assert.ok(s.log.some(l=>/403/.test(l)),'the log says which status came back');
});

test('test(): the topic is "test" and only {lang,topic} is encrypted',async()=>{
 const s=setup();const sub=s.add(A,'x');
 const r=await s.p.test(A,{lang:'en',title:'geheim'});assert.equal(r.delivered,1);
 assert.equal(s.sent[0].init.headers['Content-Encoding'],'aes128gcm');
 assert.ok(!s.sent[0].init.body.toString('latin1').includes('geheim'));
 assert.equal(s.sent.length,1);void sub;
});

test('test(): max 5 a day per actor, not counted in the normal daily cap; again the next day',async()=>{
 const clock={t:noon},s=setup({clock});s.add(A,'a');s.add(B,'b');
 for(let i=0;i<Push.TEST_CAP;i++)assert.equal((await s.p.test(A,{})).ok,true);
 assert.deepEqual(await s.p.test(A,{}),{ok:false,code:'test_limit'});
 assert.equal((await s.p.test(B,{})).ok,true,'another actor has its own limit');
 assert.equal(s.p.deliver(A,{lang:'nl',topic:'eten'}).ok,true,'the normal daily cap is untouched');
 clock.t+=864e5;assert.equal((await s.p.test(A,{})).ok,true);
});

test('test(): no device, a network error (status 0) and mock mode',async()=>{
 const s=setup({statuses:{'https://fcm.googleapis.com/fcm/send/n':'throw'}});
 assert.deepEqual(await s.p.test(A,{}),{ok:false,code:'no_device'});
 s.add(A,'n');
 assert.deepEqual(await s.p.test(A,{}),{ok:true,devices:1,delivered:0,failed:[{status:0}],removed:0});
 assert.ok(!s.log.join('\n').includes('netwerk weg'),'the error text (it may hold the endpoint) is not logged');
 const m=Push.create({mode:'mock',now:()=>noon});m.subscribe(A,{endpoint:'https://fcm.googleapis.com/fcm/send/m',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}});
 assert.deepEqual(await m.test(A,{lang:'nl'}),{ok:true,devices:1,delivered:1,failed:[],removed:0,mock:true});
 assert.deepEqual(m.outbox().at(-1).payload,{lang:'nl',topic:'test'});
 const off=Push.create({mode:'real',now:()=>noon});off.subscribe(A,{endpoint:'https://fcm.googleapis.com/fcm/send/m',keys:{p256dh:'B'.repeat(87),auth:'a'.repeat(22)}});
 assert.deepEqual(await off.test(A,{}),{ok:false,code:'provider_not_configured'});
});

test('weekupdate route: push_test asks the hook for the asking actor only, input only {lang}',async()=>{
 const S=require('../member_v1/store.cjs'),WU=require('../youri_coach_v1/weekupdate.cjs');
 assert.ok(WU.OPS.includes('push_test'));
 const calls=[];const push={publicKey:'k',subscribe:()=>({ok:true,devices:1}),unsubscribe:()=>({ok:true,devices:0}),
  test:async(actor,o)=>{calls.push([actor,o]);return {ok:true,devices:1,delivered:1,failed:[],removed:0};}};
 const w=WU.create({store:S.memory(),ownerActor:B,check:async()=>({ok:true}),push});
 assert.deepEqual(await w.handle(A,{operation:'push_test',input:{lang:'en'}}),{ok:true,devices:1,delivered:1,failed:0,removed:0},'R11: a member gets only counts');
 assert.deepEqual(calls,[[A,{lang:'en'}]]);
 assert.equal((await w.handle(A,{operation:'push_test',input:{actor:B}})).ok,false,'no other actor can be named');
 const lim={...push,test:async()=>({ok:false,code:'test_limit'})};
 const w2=WU.create({store:S.memory(),ownerActor:B,check:async()=>({ok:true}),push:lim});
 const r=await w2.handle(A,{operation:'push_test',input:{}});assert.equal(r.ok,false);assert.equal(r.code,'test_limit');
});

test('the phone shows the test message (service worker, topic test)',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 for(const [lang,re] of [['nl',/Testmelding/],['en',/Test notification/],['de',/Testmitteilung/]]){
  const handlers={},shown=[];
  const ctx=vm.createContext({URL,Map,Response,self:{location:{origin:'https://app.example.invalid'},navigator:{onLine:true},addEventListener:(n,f)=>{handlers[n]=f;},
   registration:{showNotification:async(title,options)=>{shown.push({title,options});}},clients:{matchAll:async()=>[],openWindow:async()=>{}}},fetch:async()=>null,caches:{open:async()=>({match:async()=>null})}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','offline_sw.js'),'utf8'),ctx);
  let wait;handlers.push({data:{json:()=>({lang,topic:'test'})},waitUntil:p=>{wait=p;}});await wait;
  assert.match(shown[0].options.body,re);assert.equal(shown[0].title,'Fit Met Zorge');
 }
});
