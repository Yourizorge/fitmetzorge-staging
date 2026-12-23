'use strict';
// Online stand of the front (FMZ_MODE=hosted): Host/Origin of the public address, /healthz,
// the mail-link route /auth/bevestig, a limit per client address, HSTS and no simulated Stripe.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer,MAIL_TOTAL_CAP}=require('./durable_local_front.cjs');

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
   if(['/api/signup','/api/recover','/api/resend','/api/login'].includes(req.url))return send(200,{ok:true});
   if(req.url==='/api/today')return send(403,{code:'login_required'});
   send(404,{code:'route'});
  });
 });
 return {server,seen};
}
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));
function request(port,{method='GET',path='/',host=HOST,origin=ORIGIN,body,form,xff,cf}={}){
 return new Promise((resolve,reject)=>{
  const headers={Host:host};
  if(xff)headers['X-Forwarded-For']=xff;
  if(cf)headers['CF-Connecting-IP']=cf;
  let data;
  if(form!==undefined){data=new URLSearchParams(form).toString();Object.assign(headers,{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(data)});if(origin)headers.Origin=origin;}
  if(body!==undefined){data=JSON.stringify(body);Object.assign(headers,{Origin:origin,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)});}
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

// Eindreview 2026-12-20: mail scanners open links before the member does. Opening the link only shows a
// page; the one-time code is used when the member presses the button (a POST from our own page).
test('bevestig: opening the link shows a button and uses nothing yet',async t=>{
 const {b,fport}=await setup(t);
 const r=await request(fport,{path:'/auth/bevestig?token_hash=goed&type=signup'});
 assert.equal(r.status,200);assert.match(r.headers['content-type'],/^text\/html/);
 assert.match(r.raw,/<form method="post" action="\/auth\/bevestig">/);
 assert.match(r.raw,/name="token_hash" value="goed"/);assert.match(r.raw,/name="type" value="signup"/);
 assert.match(String(r.headers['content-security-policy']),/frame-ancestors 'none'/);
 // With no-referrer the browser sends 'Origin: null' on the form POST and the button is refused (proef 2026-12-20).
 assert.equal(r.headers['referrer-policy'],'same-origin');
 assert.equal(r.headers['set-cookie'],undefined);
 assert.equal(b.seen.filter(s=>s.url==='/api/verify').length,0);
 const odd=await request(fport,{path:'/auth/bevestig?token_hash=%22%3E%3Cscript%3E&type=signup'});
 assert.equal(odd.status,303);assert.equal(odd.headers.location,'/#link-verlopen');
});

test('bevestig: pressing the button logs in and passes the cookie',async t=>{
 const {b,fport}=await setup(t);
 const r=await request(fport,{method:'POST',path:'/auth/bevestig',form:{token_hash:'goed',type:'signup'}});
 assert.equal(r.status,303);assert.equal(r.headers.location,'/');
 assert.match(String(r.headers['set-cookie']),/^__Host-fmz=sid1;/);
 assert.deepEqual(b.seen.at(-1),{url:'/api/verify',method:'POST',body:{token_hash:'goed',type:'signup'}});
 const rec=await request(fport,{method:'POST',path:'/auth/bevestig',form:{token_hash:'goed',type:'recovery'}});
 assert.equal(rec.headers.location,'/#nieuw-wachtwoord');
 const cross=await request(fport,{method:'POST',path:'/auth/bevestig',form:{token_hash:'goed',type:'signup'},origin:'https://evil.example'});
 assert.equal(cross.status,403);assert.equal(cross.headers['set-cookie'],undefined);
});

test('bevestig failure goes to link-verlopen',async t=>{
 const {fport}=await setup(t);
 for(const q of ['type=signup','token_hash=goed&type=magiclink_admin','token_hash='+'x'.repeat(600)+'&type=signup']){
  const r=await request(fport,{path:'/auth/bevestig?'+q});
  assert.equal(r.status,303,q);assert.equal(r.headers.location,'/#link-verlopen',q);assert.equal(r.headers['set-cookie'],undefined,q);
 }
 const old=await request(fport,{method:'POST',path:'/auth/bevestig',form:{token_hash:'oud',type:'signup'}});
 assert.equal(old.status,303);assert.equal(old.headers.location,'/#link-verlopen');assert.equal(old.headers['set-cookie'],undefined);
});

test('rate limit: the 11th request in 10 minutes from one address is refused',async t=>{
 const {b,fport}=await setup(t);
 for(let i=0;i<10;i++)assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'10.0.0.1, 203.0.113.7'})).status,200);
 const r=await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'203.0.113.7'});
 assert.equal(r.status,429);assert.equal(JSON.parse(r.raw).code,'rate_limited');
 assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'198.51.100.9'})).status,200);
 assert.equal((await request(fport,{method:'POST',path:'/api/login',body:{email:'a@b.nl',password:'x'},xff:'203.0.113.7'})).status,200); // per route
 assert.equal(b.seen.filter(s=>s.url==='/api/recover').length,11);
});

// Eindreview 2026-12-20: Render's proxy appends the real client address; a value the client sends itself
// sits to the left of it and must not open a fresh bucket.
test('rate limit: a forged X-Forwarded-For does not escape the limit; mail routes also have a total cap',async t=>{
 const {fport}=await setup(t);
 for(let i=0;i<10;i++)assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'1.1.1.'+i+', 203.0.113.50'})).status,200);
 const r=await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'9.9.9.9, 203.0.113.50'});
 assert.equal(r.status,429);
 let refused=0;
 for(let i=0;i<MAIL_TOTAL_CAP+5;i++){
  const s=(await request(fport,{method:'POST',path:'/api/signup',body:{email:'a@b.nl',password:'geheim123',name:'A'},xff:'198.18.'+(i>>8)+'.'+(i&255)})).status;
  if(s===429)refused++;
 }
 assert.equal(refused,5);
});

test('rate limit behind Cloudflare: visitors on the same Cloudflare server each get their own limit (CF-Connecting-IP)',async t=>{
 const {fport}=await setup(t);
 // 12 visitors (limit is 10), all arriving at Render via the same Cloudflare address 172.70.1.1: none is blocked by the others.
 for(let i=0;i<12;i++)assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'172.70.1.1',cf:'198.51.100.'+i})).status,200,'visitor '+i);
 // One visitor still hits the limit; a malformed header falls back to the forwarded address.
 for(let i=0;i<10;i++)await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'172.70.1.2',cf:'203.0.113.7'});
 assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'172.70.1.2',cf:'203.0.113.7'})).status,429);
 assert.equal((await request(fport,{method:'POST',path:'/api/recover',body:{email:'a@b.nl'},xff:'172.70.1.3',cf:'not an ip <x>'})).status,200);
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

test('online every real member except the owner is a new account for the intake; locally only member3/member4',()=>{
 const {newAccountRule}=require('./durable_local_front.cjs');
 const owner='16000000-0000-4000-8000-000000000009',real='2b1c0a52-6f0e-4f43-9d1e-3b7c9a1e5f10';
 const online=newAccountRule({hosted:true,ownerActor:owner,fixtureName:()=>null});
 assert.equal(online(real),true);assert.equal(online(owner),false);
 const local=newAccountRule({hosted:false,ownerActor:owner,fixtureName:a=>({x:'member3',y:'member'})[a]||null});
 assert.equal(local('x'),true);assert.equal(local('y'),false);assert.equal(local(real),false);
});
test('online: bevestigingsmail opnieuw sturen gaat naar de backend, met dezelfde grenzen als wachtwoord vergeten',async t=>{
 const {b,fport}=await setup(t);
 assert.equal((await request(fport,{method:'POST',path:'/api/resend',body:{email:'a@b.nl'}})).status,200);
 assert.ok(b.seen.some(s=>s.url==='/api/resend'));
 for(let i=0;i<10;i++)await request(fport,{method:'POST',path:'/api/resend',body:{email:'a@b.nl'},xff:'203.0.113.77'});
 assert.equal((await request(fport,{method:'POST',path:'/api/resend',body:{email:'a@b.nl'},xff:'203.0.113.77'})).status,429);
});
