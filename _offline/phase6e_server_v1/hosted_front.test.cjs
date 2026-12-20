'use strict';
// Online stand of the front (FMZ_MODE=hosted): Host/Origin of the public address, /healthz,
// the mail-link route /auth/bevestig, a limit per client address, HSTS and no simulated Stripe.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer}=require('./durable_local_front.cjs');

const HOST='app.fitmetzorge.example',ORIGIN='https://'+HOST;
const HOSTED=Object.freeze({publicOrigin:ORIGIN,host:HOST,port:10000,proef:false,stripeKey:'sk_test_abcdefghij12',claudeKey:null,fotoKey:null});
const fakeStripe=()=>({sim:null,pollEvents:async()=>{},verify:()=>{throw Error('signature');}});

function fakeBackend(){
 const seen=[];
 const server=http.createServer((req,res)=>{
  let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
   seen.push({url:req.url,method:req.method,body:raw?JSON.parse(raw):null});
   const send=(s,v,h={})=>{res.writeHead(s,{'Content-Type':'application/json',...h});res.end(JSON.stringify(v));};
   if(req.url==='/api/verify'){
    const b=JSON.parse(raw);
    if(b.token_hash==='goed')return send(200,{ok:true,next:b.type==='recovery'?'/#nieuw-wachtwoord':'/'},{'Set-Cookie':'__Host-fmz=sid1; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000'});
    return send(403,{code:'link_invalid'});
   }
   if(['/api/signup','/api/recover','/api/login'].includes(req.url))return send(200,{ok:true});
   if(req.url==='/api/today')return send(403,{code:'login_required'});
   send(404,{code:'route'});
  });
 });
 return {server,seen};
}
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));
function request(port,{method='GET',path='/',host=HOST,origin=ORIGIN,body,xff}={}){
 return new Promise((resolve,reject)=>{
  const headers={Host:host};
  if(xff)headers['X-Forwarded-For']=xff;
  let data;if(body!==undefined){data=JSON.stringify(body);Object.assign(headers,{Origin:origin,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)});}
  const req=http.request({host:'127.0.0.1',port,method,path,headers},res=>{let raw='';res.on('data',c=>raw+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,raw}));});
  req.on('error',reject);req.end(data);
 });
}
async function setup(t,{hosted=HOSTED}={}){
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport,hosted,stripe:hosted?fakeStripe():null,publicOrigin:hosted?hosted.publicOrigin:''}),fport=await listen(front);
 t.after(()=>{front.closeAllConnections();front.close();});
 return {b,fport};
}

test('healthz answers ok without a Host check (online and local)',async t=>{
 for(const hosted of [HOSTED,null]){
  const {fport}=await setup(t,{hosted});
  const r=await request(fport,{path:'/healthz',host:'render-internal:10000'});
  assert.equal(r.status,200);assert.equal(r.raw,'ok');assert.match(r.headers['content-type'],/^text\/plain/);
 }
});

test('online: a wrong Host or Origin is refused',async t=>{
 const {fport}=await setup(t);
 assert.equal((await request(fport,{path:'/api/today',host:'evil.example'})).status,403);
 assert.equal((await request(fport,{method:'POST',path:'/api/login',body:{email:'a@b.nl',password:'x'},origin:'https://evil.example'})).status,403);
 assert.equal((await request(fport,{method:'POST',path:'/api/login',body:{email:'a@b.nl',password:'x'}})).status,200);
});

test('online: signup, recover and verify go to the backend',async t=>{
 const {b,fport}=await setup(t);
 assert.equal((await request(fport,{method:'POST',path:'/api/signup',body:{email:'a@b.nl',password:'geheim123',name:'A'}})).status,200);
 assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'}})).status,200);
 assert.deepEqual(b.seen.map(s=>s.url),['/api/signup','/api/recover']);
});

test('bevestig redirects and passes the cookie',async t=>{
 const {b,fport}=await setup(t);
 const r=await request(fport,{path:'/auth/bevestig?token_hash=goed&type=signup'});
 assert.equal(r.status,303);assert.equal(r.headers.location,'/');
 assert.match(String(r.headers['set-cookie']),/^__Host-fmz=sid1;/);
 assert.deepEqual(b.seen.at(-1),{url:'/api/verify',method:'POST',body:{token_hash:'goed',type:'signup'}});
 const rec=await request(fport,{path:'/auth/bevestig?token_hash=goed&type=recovery'});
 assert.equal(rec.headers.location,'/#nieuw-wachtwoord');
});

test('bevestig failure goes to link-verlopen',async t=>{
 const {fport}=await setup(t);
 for(const q of ['token_hash=oud&type=signup','type=signup','token_hash=goed&type=magiclink_admin','token_hash='+'x'.repeat(600)+'&type=signup']){
  const r=await request(fport,{path:'/auth/bevestig?'+q});
  assert.equal(r.status,303,q);assert.equal(r.headers.location,'/#link-verlopen',q);assert.equal(r.headers['set-cookie'],undefined,q);
 }
});

test('rate limit: the 11th request in 10 minutes from one address is refused',async t=>{
 const {b,fport}=await setup(t);
 for(let i=0;i<10;i++)assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'203.0.113.7, 10.0.0.1'})).status,200);
 const r=await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'203.0.113.7'});
 assert.equal(r.status,429);assert.equal(JSON.parse(r.raw).code,'rate_limited');
 assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'198.51.100.9'})).status,200);
 assert.equal((await request(fport,{method:'POST',path:'/api/login',body:{email:'a@b.nl',password:'x'},xff:'203.0.113.7'})).status,200); // per route
 assert.equal(b.seen.filter(s=>s.url==='/api/recover').length,11);
});

test('sim routes absent online',async t=>{
 const {fport}=await setup(t);
 for(const p of ['/billing/checkout/cs_test_1','/billing/portal/x','/billing/sim/advance'])
  assert.equal((await request(fport,{path:p})).status,404,p);
});

test('HSTS online only',async t=>{
 const online=await setup(t),local=await setup(t,{hosted:null});
 assert.equal((await request(online.fport,{path:'/healthz'})).headers['strict-transport-security'],'max-age=31536000');
 assert.equal((await request(local.fport,{path:'/healthz'})).headers['strict-transport-security'],undefined);
});

test('the local test-login banner is gone online; sign-up buttons only online',async t=>{
 const online=await setup(t),local=await setup(t,{hosted:null});
 const on=(await request(online.fport,{path:'/'})).raw;
 const lo=(await request(local.fport,{path:'/',host:'127.0.0.1:'+local.fport})).raw;
 assert.match(lo,/lokale testlogin/);assert.doesNotMatch(on,/lokale testlogin|fixture-only|Synthetische/);
 assert.match(on,/data-fmz-hosted="1"/);assert.doesNotMatch(lo,/data-fmz-hosted/);
});

test('keys online come from environment values, never files',()=>{
 const C=require('./youri_ai_v1/claude.cjs'),F=require('./fotocheck_v1/crypto.cjs');
 assert.equal(C.clientFromKey(null),null);assert.equal(C.clientFromKey('geen-sleutel'),null);
 const client=C.clientFromKey('sk-ant-api03-'+'a'.repeat(80),{timeout:1234});
 assert.ok(client&&client.timeout===1234);assert.ok(!JSON.stringify(Object.keys(client)).includes('sk-ant'));
 assert.equal(C.fromKey(null,{model:'claude-sonnet-5-5'}),null);
 assert.equal(F.parseKey('ab'.repeat(32)).length,32);assert.equal(F.parseKey(Buffer.alloc(32,7).toString('base64')).length,32);
 for(const bad of [null,'','kort','ab'.repeat(31)])assert.equal(F.parseKey(bad),null);
});

test('the directory store has its own tag on the private pipe',()=>{
 const {replyTag}=require('./durable_local_front.cjs');
 assert.equal(replyTag({directory:1,id:3}),'directory');
});

test('online the owner pages name members from the member list',async t=>{
 const A='16000000-0000-4000-8000-00000000aaaa';
 const directoryStore=async r=>r.op==='member_list'?{directory:1,ok:true,members:[{user_id:A,email:'anna@example.invalid',name:'Anna'}]}:{ok:false};
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport,hosted:HOSTED,stripe:fakeStripe(),directoryStore});t.after(()=>front.close());
 await new Promise(r=>setTimeout(r,20));
 assert.equal(front.fmz.nameFor(A),'Anna');assert.deepEqual(front.fmz.knownMembers(),[A]);
});
