'use strict';
// iPhone-app (2026-12-26): echte pushmeldingen via Apple (APNs), als extra apparaatsoort in de bestaande push_hook.
// De HTTP/2-tests praten met een echte lokale http2-server; er gaat niets naar Apple. Sleutels worden hier gemaakt.
const test=require('node:test'),assert=require('node:assert/strict'),http2=require('node:http2'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Apns=require('./apns.cjs'),Push=require('./push_hook.cjs');
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const TOKEN='ab'.repeat(32),APNS={endpoint:'apns:'+TOKEN,keys:{p256dh:'',auth:''}};
const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});
const PEM=privateKey.export({type:'pkcs8',format:'pem'});
const ENV={FMZ_APNS_KEY:PEM,FMZ_APNS_KEY_ID:'ABCDE12345',FMZ_APNS_TEAM_ID:'6XMS44L8SJ'};
const DAY=Date.UTC(2026,11,26,11,0),NIGHT=Date.UTC(2026,11,26,22,30);
const vapid=()=>{const e=crypto.createECDH('prime256v1');do e.generateKeys();while(e.getPrivateKey().length!==32);return {publicKey:e.getPublicKey().toString('base64url'),privateKey:e.getPrivateKey().toString('base64url'),subject:'https://app.example.invalid'};};

async function server(answer){
 const seen=[];const srv=http2.createServer();const sessions=new Set();srv.on('session',s=>{sessions.add(s);s.on('close',()=>sessions.delete(s));});
 srv.on('stream',(st,h)=>{let b='';st.on('data',c=>{b+=c;});st.on('end',()=>{seen.push({h,b});const [status,body]=answer(seen.length,h);if(status===null)return;st.respond({':status':status});st.end(body?JSON.stringify(body):'');});});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 return {seen,sessions,origin:'http://127.0.0.1:'+srv.address().port,close:()=>{for(const s of sessions)s.destroy();return new Promise(r=>srv.close(r));}};
}

test('fromEnv: alleen aan met een geldige P-256-sleutel, key-id en team-id; regeleinden als \\n mogen ook',()=>{
 assert.ok(Apns.fromEnv(ENV));
 assert.ok(Apns.fromEnv({...ENV,FMZ_APNS_KEY:PEM.replace(/\n/g,'\\n')}));
 assert.equal(Apns.fromEnv({}),null);
 assert.equal(Apns.fromEnv({...ENV,FMZ_APNS_KEY_ID:'kort'}),null);
 assert.equal(Apns.fromEnv({...ENV,FMZ_APNS_TEAM_ID:''}),null);
 assert.equal(Apns.fromEnv({...ENV,FMZ_APNS_KEY:'geen sleutel'}),null);
 const p384=crypto.generateKeyPairSync('ec',{namedCurve:'P-384'}).privateKey.export({type:'pkcs8',format:'pem'});
 assert.equal(Apns.fromEnv({...ENV,FMZ_APNS_KEY:p384}),null);
});

test('describe: zegt waarom het uit staat en toont nooit een sleutel',()=>{
 assert.equal(Apns.describe({}),'iPhone-meldingen: uit (geen sleutel)');
 assert.equal(Apns.describe({...ENV,FMZ_APNS_KEY:'zzgeheim'}),'iPhone-meldingen: uit (sleutel, key-id of team-id klopt niet)');
 assert.equal(Apns.describe(ENV),'iPhone-meldingen: echt (Apple)');
});

test('endpoint: alleen apns: met een hex-token van normale lengte',()=>{
 assert.equal(Apns.tokenOf('apns:'+TOKEN),TOKEN);
 for(const x of ['apns:','apns:xyz','apns:'+'ab'.repeat(20),'apns:'+'ab'.repeat(101),'apns:../'+TOKEN,'https://api.push.apple.com/3/device/'+TOKEN,null,5])assert.equal(Apns.tokenOf(x),null,String(x));
});

test('payload: dezelfde vaste zinnen als de webapp, met alleen onze eigen route',()=>{
 const ctx={self:{addEventListener(){}}};vm.createContext(ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../offline_sw.js'),'utf8')+';self.T=PUSH_TOPIC;self.B=PUSH_BODY;self.I=[INBOX,OWNER_INBOX];',ctx);
 const {T,B,I}=ctx.self;
 for(const l of ['nl','en','de']){assert.equal(Apns.payloadOf({lang:l}).aps.alert.body,B[l]);
  for(const k of Object.keys(T))assert.equal(Apns.payloadOf({lang:l,topic:k}).aps.alert.body,T[k][l],k+' '+l);}
 assert.equal(Apns.payloadOf({lang:'nl',topic:'training'}).route,I[0].slice(1));
 // Apple kan de tekst lezen (Web Push is versleuteld): ook de eigenaar krijgt dus geen namen, alleen de vaste zin.
 const o=Apns.payloadOf({lang:'nl',topic:'eigenaar',text:'Nieuw lid: Sanne'});
 assert.equal(o.aps.alert.body,T.eigenaar.nl);assert.doesNotMatch(JSON.stringify(o),/Sanne/);assert.equal(o.route,I[1].slice(1));
 assert.equal(Apns.payloadOf({lang:'nl',topic:'training',text:'privé'}).aps.alert.body,T.training.nl,'nooit vrije tekst');
});

test('send: goede kopregels, geldige ES256-JWT en één JWT per 50 minuten',async()=>{
 const s=await server(()=>[200]);let now=DAY;
 const c=Apns.create({...Apns.fromEnv(ENV),origin:s.origin,now:()=>now});
 try{
  assert.equal(await c.send(TOKEN,{lang:'nl',topic:'test'}),200);now+=10*60000;assert.equal(await c.send(TOKEN,{lang:'nl'}),200);
  now+=45*60000;assert.equal(await c.send(TOKEN,{lang:'nl'}),200);
  const [a,b,d]=s.seen,h=a.h;
  assert.equal(h[':method'],'POST');assert.equal(h[':path'],'/3/device/'+TOKEN);assert.equal(h['apns-topic'],'nl.fitmetzorge.app');assert.equal(h['apns-push-type'],'alert');assert.equal(h['apns-priority'],'10');
  assert.equal(Number(h['apns-expiration']),Math.floor(DAY/1000)+86400);
  assert.deepEqual(JSON.parse(a.b),Apns.payloadOf({lang:'nl',topic:'test'}));
  const jwt=h.authorization.replace(/^bearer /,''),[x,y,z]=jwt.split('.'),dec=t=>JSON.parse(Buffer.from(t,'base64url'));
  assert.deepEqual(dec(x),{alg:'ES256',kid:'ABCDE12345'});assert.deepEqual(dec(y),{iss:'6XMS44L8SJ',iat:Math.floor(DAY/1000)});
  assert.ok(crypto.verify('sha256',Buffer.from(x+'.'+y),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(z,'base64url')));
  assert.equal(b.h.authorization,h.authorization);assert.notEqual(d.h.authorization,h.authorization);
  assert.equal(s.sessions.size,1,'één verbinding hergebruikt');
 }finally{c.close();await s.close();}
});

test('send: een dood toestel wordt 410, andere fouten houden hun status, geen antwoord of verbinding is 0',async()=>{
 const answers=[[410,{reason:'Unregistered'}],[400,{reason:'BadDeviceToken'}],[400,{reason:'BadTopic'}],[403,{reason:'InvalidProviderToken'}],[null]];
 const s=await server(n=>answers[n-1]);const c=Apns.create({...Apns.fromEnv(ENV),origin:s.origin,timeout:150});
 try{const out=[];for(let i=0;i<5;i++)out.push(await c.send(TOKEN,{lang:'nl'}));assert.deepEqual(out,[410,410,400,403,0]);}finally{c.close();await s.close();}
 assert.equal(await c.send(TOKEN,{lang:'nl'}),0,'server weg');c.close();
});

test('send: geen antwoord op tijd: de volgende melding krijgt een verse verbinding',async()=>{
 let first=true;const s=await server(()=>first?(first=false,[null]):[200]);let opened=0;const c=Apns.create({...Apns.fromEnv(ENV),origin:s.origin,timeout:150,connect:o=>{opened++;return http2.connect(o);}});
 try{assert.equal(await c.send(TOKEN,{lang:'nl'}),0);assert.equal(await c.send(TOKEN,{lang:'nl'}),200);assert.equal(opened,2);}finally{c.close();await s.close();}
});

test('send: na een verbroken verbinding maakt de volgende melding een nieuwe',async()=>{
 const s=await server(()=>[200]);const c=Apns.create({...Apns.fromEnv(ENV),origin:s.origin});
 try{assert.equal(await c.send(TOKEN,{lang:'nl'}),200);for(const x of s.sessions)x.destroy();await new Promise(r=>setTimeout(r,60));assert.equal(await c.send(TOKEN,{lang:'nl'}),200);}finally{c.close();await s.close();}
});

const hook=(o={})=>{const sent=[],web=[];let status=200;const h=Push.create({mode:'real',vapid:vapid(),now:()=>DAY,send:async u=>{web.push(u);return {status:201};},apns:{send:async(t,p)=>{sent.push([t,p]);return status;}},...o});return {h,sent,web,set:s=>{status=s;}};};

test('hook: iPhone-app en webapp van hetzelfde lid krijgen allebei dezelfde melding; een ander lid niets',async()=>{
 const {h,sent,web}=hook();
 assert.deepEqual(h.subscribe(A,APNS),{ok:true,devices:1});
 const e=crypto.createECDH('prime256v1');e.generateKeys();
 h.subscribe(A,{endpoint:'https://fcm.googleapis.com/fcm/send/x',keys:{p256dh:e.getPublicKey().toString('base64url'),auth:crypto.randomBytes(16).toString('base64url')}});
 assert.equal(h.deliver(A,{lang:'en',topic:'training',body:'privé'}).sent,2);await h.settled();
 assert.deepEqual(sent,[[TOKEN,{lang:'en',topic:'training'}]]);assert.equal(web.length,1);
 assert.equal(h.deliver(B,{}).code,'no_device');
});

test('hook: zelfde nachtrust en daglimiet; hetzelfde toestel verhuist mee naar een ander lid',async()=>{
 const n=hook({now:()=>NIGHT});n.h.subscribe(A,APNS);assert.equal(n.h.deliver(A,{}).code,'quiet_hours');
 const {h}=hook();h.subscribe(A,APNS);for(let i=0;i<3;i++)assert.ok(h.deliver(A,{}).ok);assert.equal(h.deliver(A,{}).code,'daily_cap');
 h.subscribe(B,APNS);assert.equal(h.devices(A),0);assert.equal(h.devices(B),1);
});

test('hook: 410 ruimt het toestel op, ook bij de testmelding; 403 niet',async()=>{
 const x=hook();x.h.subscribe(A,APNS);x.set(403);
 assert.deepEqual(await x.h.test(A),{ok:true,devices:1,delivered:0,failed:[{status:403}],removed:0});assert.equal(x.h.devices(A),1);
 x.set(410);assert.equal((await x.h.test(A)).removed,1);assert.equal(x.h.devices(A),0);
 x.h.subscribe(A,APNS);x.h.deliver(A,{});await x.h.settled();assert.equal(x.h.devices(A),0);
});

test('hook: zonder Apple-sleutel wordt een iPhone-app eerlijk geweigerd en houdt een bewaard toestel zijn plek',async()=>{
 const saved=[];const h=Push.create({mode:'real',vapid:vapid(),now:()=>DAY,send:async()=>({status:201}),keep:{load:async()=>[{actor:A,list:[APNS]}],save:async(a,l)=>saved.push(l)}});
 await h.ready;assert.equal(h.subscribe(B,APNS).code,'provider_not_configured');
 assert.equal(h.devices(A),1);assert.equal(h.deliver(A,{}).code,'provider_not_configured');assert.equal((await h.test(A)).code,'provider_not_configured');assert.deepEqual(saved,[]);
});

test('hook: vervalste apns-gegevens worden geweigerd; bewaren en laden houdt het toestel (herstart)',async()=>{
 const {h}=hook();for(const s of [{endpoint:'apns:kort',keys:{p256dh:'',auth:''}},{endpoint:APNS.endpoint,keys:{p256dh:'x',auth:''}},{endpoint:APNS.endpoint}])assert.equal(h.subscribe(A,s).ok,false);
 const S=require('../member_v1/store.cjs');assert.equal(S.pushDeviceOk(APNS),true);assert.equal(S.pushDeviceOk({endpoint:'apns:kort',keys:{p256dh:'',auth:''}}),false);
 assert.equal(S.pushDeviceOk({endpoint:'https://fcm.googleapis.com/x',keys:{p256dh:'',auth:''}}),false,'webpush zonder sleutels blijft geweigerd');
 let kept=null;const one=hook({keep:{load:async()=>[],save:async(a,l)=>{kept=l;}}});await one.h.ready;one.h.subscribe(A,APNS);await one.h.settled();assert.deepEqual(kept,[APNS]);
 const two=hook({keep:{load:async()=>[{actor:A,list:kept}],save:async()=>{}}});await two.h.ready;assert.equal(two.h.devices(A),1);
});
