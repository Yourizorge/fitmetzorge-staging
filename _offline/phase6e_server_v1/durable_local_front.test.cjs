'use strict';
// Durable local front: concurrent /api/extensions calls of one session share one
// backend /api/today (short-lived, per cookie); any proxied POST drops it.
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createServer}=require('./durable_local_front.cjs');

const ACTOR='16000000-0000-4000-8000-000000000002';
function fakeBackend(actor=ACTOR,state=()=>({})){
 const hits={today:0,action:0};
 const server=http.createServer((req,res)=>{
  let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{
   const send=(s,v)=>{res.writeHead(s,{'Content-Type':'application/json'});res.end(JSON.stringify(v));};
   if(req.url==='/api/today'){
    hits.today++;
    if(req.headers.cookie!=='fmz_local=ok')return send(403,{code:'login_required'});
    return setTimeout(()=>send(200,{csrf:'c'.repeat(16),views:[{actor,workspace:'w1',role:'member',state:state(hits),capabilities:{}}]}),40);
   }
   if(req.url==='/api/action'){hits.action++;return send(200,{ok:true});}
   if(req.url==='/api/logout')return send(200,{});
   send(404,{code:'route'});
  });
 });
 return {server,hits};
}
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)));
function post(port,url,body,cookie='fmz_local=ok',csrf='c'.repeat(16)){
 return new Promise((resolve,reject)=>{
  const data=JSON.stringify(body),host='127.0.0.1:'+port;
  const req=http.request({host:'127.0.0.1',port,method:'POST',path:url,headers:{Host:host,Origin:'http://'+host,Cookie:cookie,'X-CSRF':csrf,'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}},res=>{
   let raw='';res.on('data',c=>raw+=c);res.on('end',()=>resolve({status:res.statusCode,raw}));});
  req.on('error',reject);req.end(data);
 });
}

test('concurrent extension reads of one session share one backend /api/today',async t=>{
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 const results=await Promise.all(Array.from({length:5},()=>post(fport,'/api/extensions',{operation:'rewards_read',workspace:'w1'})));
 for(const r of results)assert.notEqual(r.status,403,r.raw);
 assert.equal(b.hits.today,1);
});

test('a proxied POST drops the shared /api/today so the next read is fresh',async t=>{
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 await post(fport,'/api/extensions',{operation:'rewards_read',workspace:'w1'});
 assert.equal(b.hits.today,1);
 await post(fport,'/api/logout',{});
 await post(fport,'/api/extensions',{operation:'rewards_read',workspace:'w1'});
 assert.equal(b.hits.today,2);
});

test('sessions never share: another cookie gets its own backend check',async t=>{
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 const [ok,denied]=await Promise.all([post(fport,'/api/extensions',{operation:'rewards_read',workspace:'w1'}),
  post(fport,'/api/extensions',{operation:'rewards_read',workspace:'w1'},'fmz_local=other')]);
 assert.notEqual(ok.status,403);assert.equal(denied.status,403);
 assert.equal(b.hits.today,2);
});
test('minor: a body over 128 KB is only read on for the logged-in owner (receipt upload)',async t=>{
 const big={operation:'geld_file_put',input:{name:'bon.jpg',mime:'image/jpeg',data:'A'.repeat(300000)}};
 const m=fakeBackend(),mport=await listen(m.server);t.after(()=>m.server.close());
 const mf=createServer({backendPort:mport}),mfp=await listen(mf);t.after(()=>mf.close());
 assert.equal((await post(mfp,'/api/extensions',big)).status,400);              // member
 assert.equal((await post(mfp,'/api/extensions',big,'nope')).status,400);      // not logged in
 const o=fakeBackend(require('./billing_v1/front.cjs').OWNER_ACTOR),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 assert.equal((await post(ofp,'/api/extensions',big)).status,200);              // owner
 assert.equal((await post(ofp,'/api/extensions',big,undefined,'x'.repeat(16))).status,400); // owner, wrong csrf
});test('growth: a finished workout (>=3 sets) is logged for today; a failed action is not',async t=>{
 const b=fakeBackend(ACTOR,h=>({session12:{closures:h.action?[{completed:4}]:[]}})),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 assert.equal((await post(fport,'/api/action',{workspace:'w1',request:{action:'finish12',data:{}}})).status,200);
 const days=(await front.fmz.growth.store.load(ACTOR)).days;
 assert.equal(days.length,1);
 const r=await post(fport,'/api/extensions',{operation:'growth_read',workspace:'w1'});
 assert.match(JSON.parse(r.raw).code,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
});
test('growth: a refused action logs nothing',async t=>{
 const b=fakeBackend(ACTOR,()=>({session12:{closures:[{completed:4}]}}));
 const orig=b.server.listeners('request')[0];b.server.removeAllListeners('request');
 b.server.on('request',(req,res)=>{if(req.url==='/api/action'){res.writeHead(409,{'Content-Type':'application/json'});return res.end('{"code":"missing"}');}orig(req,res);});
 const bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 assert.equal((await post(fport,'/api/action',{workspace:'w1',request:{action:'finish12',data:{}}})).status,409);
 assert.deepEqual((await front.fmz.growth.store.load(ACTOR)).days,[]);
});test('achieve: op dispatched; the member health switch is seen as a health week',async t=>{
 const b=fakeBackend(ACTOR,()=>({healthLatch:true})),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 const r=JSON.parse((await post(fport,'/api/extensions',{operation:'achieve_read',workspace:'w1'})).raw);
 assert.equal(r.ok,true);assert.equal(r.streak.health,true);assert.equal(r.pausesLeft,4);
});
test('achieve: a finished workout touches achieve (first run silent)',async t=>{
 const b=fakeBackend(ACTOR,h=>({session12:{closures:h.action?[{completed:4}]:[]}})),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 assert.equal((await post(fport,'/api/action',{workspace:'w1',request:{action:'finish12',data:{}}})).status,200);
 const d=await front.fmz.achieve.store.load(ACTOR);
 assert.equal(d.started,true);assert.deepEqual(d.achievements.map(a=>[a.id,a.silent]),[['train-1',true]]);
});
test('coach: owner ops dispatched; a member gets owner_only',async t=>{
 const o=fakeBackend(require('./billing_v1/front.cjs').OWNER_ACTOR),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 const d=JSON.parse((await post(ofp,'/api/extensions',{operation:'coach_dashboard',workspace:'w1'})).raw);
 assert.equal(d.ok,true);assert.equal(d.today.text,'Geen afspraken vandaag');
 const m=fakeBackend(),mport=await listen(m.server);t.after(()=>m.server.close());
 const mf=createServer({backendPort:mport}),mfp=await listen(mf);t.after(()=>mf.close());
 assert.equal(JSON.parse((await post(mfp,'/api/extensions',{operation:'coach_dashboard',workspace:'w1'})).raw).code,'owner_only');
 assert.deepEqual(JSON.parse((await post(mfp,'/api/extensions',{operation:'coach_consent_read',workspace:'w1'})).raw),{ok:true,trainer:'Youri',active:false,consent:false});
});
test('pipe: every store tag routes its reply (coach included)',()=>{
 const {replyTag}=require('./durable_local_front.cjs');
 for(const t of ['youri','billing','geld','growth','achieve','coach','member','cijfers','fotocheck','directory','privacy'])assert.equal(replyTag({[t]:1,id:1}),t);
 assert.equal(replyTag({other:1}),null);assert.equal(replyTag(null),null);
});
test('the Python backend always speaks UTF-8 over the pipe (Windows defaults to cp1252: "·" became "Â·")',()=>{
 const {backendEnv}=require('./durable_local_front.cjs');
 const e=backendEnv({PATH:'x',PYTHONIOENCODING:'cp1252'});
 assert.equal(e.PYTHONIOENCODING,'utf-8');assert.equal(e.PYTHONUTF8,'1');assert.equal(e.PATH,'x');assert.equal(e.FMZ_DURABLE_WATCH_STDIN,'1');
});
test('Youri AI duwtjes: only with the Youri AI package (trial too), in the bell as duwtjes; the 90-day script is served',async t=>{
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 const st=front.fmz.member.store,now=Date.now();
 // Consent long ago, nothing done for 10 days: 'Hoe gaat het?' (or nothing in the quiet hours).
 await st.apply(ACTOR,0,[{op:'ai_consent',consent:{version:'2026-12-19',at:now-60*864e5,photos:false}},{op:'water',day:new Date(now-10*864e5).toISOString().slice(0,10),ml:500}]);
 assert.deepEqual(await front.fmzDuwtjes.tick(),[],'free member: no Youri AI package, no duwtjes');
 assert.equal(JSON.parse((await post(fport,'/api/extensions',{operation:'billing_trial_start',workspace:'w1'})).raw).ok,true);
 const out=await front.fmzDuwtjes.tick();
 const h=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',hour:'2-digit',hourCycle:'h23'}).format(now));
 if(h>=7&&h<22){
  assert.deepEqual(out,[{actor:ACTOR,kind:'stil'}]);
  const a=await front.fmz.achieve.store.load(ACTOR);
  assert.equal(a.notifications.filter(n=>n.category==='duwtjes').length,1);
  assert.deepEqual((await st.load(ACTOR)).nudges.map(n=>n.kind),['stil']);
 }else assert.deepEqual(out,[]);
 const js=await new Promise((res,rej)=>http.get({host:'127.0.0.1',port:fport,path:'/member_v1/eerste90.js'},r=>{let x='';r.on('data',c=>x+=c);r.on('end',()=>res({status:r.statusCode,x}));}).on('error',rej));
 assert.equal(js.status,200);assert.match(js.x,/FMZEerste90/);
});
test('PT-assistent: owner ops dispatched, a member gets owner_only; PT = coach relation OR a live Personal Coaching grant (review 2026-12-22)',async t=>{
 const OWNER=require('./billing_v1/front.cjs').OWNER_ACTOR;
 const o=fakeBackend(OWNER),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 const r=JSON.parse((await post(ofp,'/api/extensions',{operation:'assistent_read',workspace:'w1',input:{}})).raw);
 assert.equal(r.ok,true);assert.equal(typeof r.waiting,'number');
 const m=fakeBackend(),mport=await listen(m.server);t.after(()=>m.server.close());
 const mf=createServer({backendPort:mport}),mfp=await listen(mf);t.after(()=>mf.close());
 assert.equal(JSON.parse((await post(mfp,'/api/extensions',{operation:'assistent_read',workspace:'w1',input:{}})).raw).code,'owner_only');
 assert.equal(await mf.fmzPt(ACTOR),false);
 const bs=mf.fmzBilling.store,st=await bs.load(ACTOR),now=mf.fmzBilling.now();
 await bs.apply(ACTOR,st.revision,[{op:'grant_put',record:{id:'pc-test1',kind:'personal_coaching',tier:'ai',start:now-1000,end:null,revoked:false,reason:'Personal Coaching'}}]);
 assert.equal(await mf.fmzPt(ACTOR),true,'a PT grant counts, whatever wins the billing source');
});
test('PT-assistent practice (sim): Oefen makes Sanne Proef with a concept; Versturen puts it in her chat as Youri; nothing real',async t=>{
 const OWNER=require('./billing_v1/front.cjs').OWNER_ACTOR,was=process.env.FMZ_AI_PROVIDER;
 process.env.FMZ_AI_PROVIDER='sim';t.after(()=>{if(was===undefined)delete process.env.FMZ_AI_PROVIDER;else process.env.FMZ_AI_PROVIDER=was;});
 const o=fakeBackend(OWNER),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 const ask=async(operation,input={})=>JSON.parse((await post(ofp,'/api/extensions',{operation,workspace:'w1',input})).raw);
 const r=await ask('assistent_oefen');
 assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.practice,true);assert.equal(r.waiting,1);
 const sanne=r.members.find(m=>m.name==='Sanne Proef');assert.ok(sanne);
 const x=sanne.drafts[0];assert.match(x.summary,/Oefenmodus/);
 const w=await ask('owner_week_overview');assert.ok(w.members.some(m=>m.name==='Sanne Proef'),'Sanne shows on the week page');
 const s=await ask('assistent_send',{member:sanne.member,id:x.id,text:x.message});assert.equal(s.ok,true,JSON.stringify(s));
 const d=await of.fmz.member.store.load(sanne.member);assert.equal(d.messages.at(-1).from,'youri');assert.equal(d.messages.at(-1).text,x.message);
 assert.equal((await ask('assistent_read')).waiting,0);
});
test('eigenaar: modusbalk (owner_mode) zegt test of live; PT-uitnodiging komt als melding bij het lid',async t=>{
 const OWNER=require('./billing_v1/front.cjs').OWNER_ACTOR;
 const o=fakeBackend(OWNER),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 const ask=async(operation,input={})=>JSON.parse((await post(ofp,'/api/extensions',{operation,workspace:'w1',input})).raw);
 const m=await ask('owner_mode');
 assert.equal(m.ok,true);assert.equal(m.payments,'sim');assert.equal(m.ai,'off');assert.equal(typeof m.aiTotal.pct,'number');
 const r=await ask('owner_pt_invite',{actor:ACTOR});assert.equal(r.ok,true);
 const a=await of.fmz.achieve.store.load(ACTOR);
 assert.equal(a.notifications.filter(n=>/Personal Coaching/.test(n.title)).length,1);
});
test('wens-meldingen: herinneringen, verzetten, wie haakt af and eigenaar-meldingen are dispatched (owner ops owner only)',async t=>{
 const m=fakeBackend(),mport=await listen(m.server);t.after(()=>m.server.close());
 const mf=createServer({backendPort:mport}),mfp=await listen(mf);t.after(()=>mf.close());
 const ask=async(port,op,input={})=>JSON.parse((await post(port,'/api/extensions',{operation:op,input,workspace:'w1'})).raw);
 const r=await ask(mfp,'meldingen_read');
 assert.deepEqual(r.prefs,{eten:true,training:true,afspraak:true,tijd:'08:30'});assert.equal(r.push.key,null,'no VAPID keys here: in-app only');
 assert.equal((await ask(mfp,'meldingen_set',{eten:false,training:true,afspraak:true,tijd:'09:00'})).prefs.eten,false);
 assert.deepEqual(await ask(mfp,'verzet_mijn'),{ok:true,requests:[]});
 assert.equal((await ask(mfp,'verzet_vraag',{appt:'ap1',options:[{date:'2030-01-02',time:'10:00'}],note:''})).code,'pt_only');
 for(const op of ['verzet_lijst','owner_afhakers','eigenaar_meldingen_read'])assert.equal((await ask(mfp,op)).code,'owner_only',op);
 const o=fakeBackend(require('./billing_v1/front.cjs').OWNER_ACTOR),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 assert.deepEqual(await ask(ofp,'verzet_lijst'),{ok:true,open:[]});
 const a=await ask(ofp,'owner_afhakers');assert.equal(a.ok,true);assert.ok(Array.isArray(a.stil)&&Array.isArray(a.proef));
 const e=await ask(ofp,'eigenaar_meldingen_read');assert.equal(e.prefs.mode,'direct');assert.match(e.stats.line,/met Youri AI · AI-kosten deze maand/);
});

// r3-login (2026-12-22): opening the local app as http://localhost:<poort> gave a bare 403 on every file
// (Host check). A GET for exactly localhost:<same port> now redirects to the one origin the app uses;
// every other Host, and any POST, is still refused.
function raw(port,{method='GET',path='/',host}){
 return new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,method,path,headers:{Host:host}},res=>{
   let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});
  req.on('error',reject);req.end();
 });
}
test('localhost on the same port is sent to 127.0.0.1, other hosts and POSTs stay refused',async t=>{
 const b=fakeBackend(),bport=await listen(b.server);t.after(()=>b.server.close());
 const front=createServer({backendPort:bport}),fport=await listen(front);t.after(()=>front.close());
 const r=await raw(fport,{path:'/offline_sw.js?x=1',host:'localhost:'+fport});
 assert.equal(r.status,308);assert.equal(r.headers.location,'http://127.0.0.1:'+fport+'/offline_sw.js?x=1');
 assert.equal(r.body,'');assert.equal(r.headers['set-cookie'],undefined);
 assert.equal((await raw(fport,{method:'POST',path:'/api/login',host:'localhost:'+fport})).status,403);
 for(const host of ['localhost:1','evil.example:'+fport,'localhost.evil.example:'+fport,'LOCALHOST:'+fport+'@x'])
  assert.equal((await raw(fport,{host})).status,403,host);
 assert.equal(b.hits.today,0);
});

test('the mail-link page uses the app fonts and its wave stays above the card',()=>{
 const {confirmPage,CONFIRM_CSP}=require('./durable_local_front.cjs');
 const page=confirmPage('abc','signup');
 assert.match(page,/@font-face\{font-family:Figtree;src:url\(\/owner_v1\/fonts\/figtree-latin\.woff2\)/);
 assert.match(page,/@font-face\{font-family:"Zilla Slab";src:url\(\/owner_v1\/fonts\/zilla-slab-700-latin\.woff2\)/);
 assert.match(page,/font:16px\/1\.5 Figtree,/);
 assert.match(CONFIRM_CSP,/font-src 'self'/);assert.match(CONFIRM_CSP,/default-src 'none'/);assert.doesNotMatch(CONFIRM_CSP,/script-src/);
 assert.doesNotMatch(page,/margin:-\d/,'card must not be pulled up over the header wave');
 assert.match(page,/<header class="band">/);
});

// r3-login (2026-12-22): every login field has an explicit, programmatic label (label for= + id),
// also after account_v1 turns the e-mail field into "e-mail of gebruikersnaam".
test('login inputs are bound to their labels by id',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'ui.html'),'utf8'),form=/<form id="login">([\s\S]*?)<\/form>/.exec(html)[1];
 const inputs=[...form.matchAll(/<input [^>]*>/g)].map(m=>m[0]);
 assert.equal(inputs.length,2);
 for(const input of inputs){
  const id=/ id="([^"]+)"/.exec(input)?.[1];assert.ok(id,input);
  assert.match(form,new RegExp('<label for="'+id+'"'),id);
 }
});
test('account_v1 forms bind each label to its input',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'account_v1/ui.js'),'utf8');
 assert.match(src,/el\('label',\{htmlFor:id\}/);
});

// R7 wissen (AVG, 2026-12-23): export and delete go through the same CSRF-checked /api/extensions route, only for the
// logged-in actor; opening the app records the last app day; owner tools stay owner only.
test('privacy: export/delete need the session CSRF, act only on the own account, and the owner tools are owner only',async t=>{
 const ACT='16000000-0000-4000-8000-0000000000c7';
 const m=fakeBackend(ACT),mport=await listen(m.server);t.after(()=>m.server.close());
 const mf=createServer({backendPort:mport}),mfp=await listen(mf);t.after(()=>mf.close());
 const ask=async(op,input={},csrf)=>{const r=await post(mfp,'/api/extensions',{operation:op,input,workspace:'w1'},'fmz_local=ok',csrf);return {status:r.status,body:JSON.parse(r.raw)};};
 assert.equal((await ask('privacy_export',{},'x'.repeat(16))).status,403,'wrong csrf');
 await mf.fmz.member.store.apply(ACT,0,[{op:'water',day:'2026-12-22',ml:700}]);
 const e=(await ask('privacy_export')).body;assert.equal(e.ok,true);assert.equal(e.data.account.id,ACT);assert.equal(e.data.app.water['2026-12-22'],700);
 assert.equal((await ask('owner_privacy_export',{member:ACT})).body.code,'owner_only');
 assert.equal((await ask('privacy_delete',{confirm:'nee'})).body.code,'confirm_needed');
 const d=(await ask('privacy_delete',{confirm:'VERWIJDER'})).body;
 // Review r7: the login step is open (no backend pipe here), so the member is not told he is signed out.
 assert.equal(d.ok,true);assert.equal(d.complete,false);assert.equal(d.loggedOut,false);assert.deepEqual(d.missing,['database','login'],'no backend pipe in this test: said, not hidden');
 assert.deepEqual(Object.keys((await mf.fmz.member.store.load(ACT)).water),[]);
 // /api/today (app open) keeps the last app day for the clean-up.
 await new Promise((ok,no)=>http.get({host:'127.0.0.1',port:mfp,path:'/api/today',headers:{Host:'127.0.0.1:'+mfp,Cookie:'fmz_local=ok'}},res=>{res.resume();res.on('end',ok);}).on('error',no));
 for(let i=0;i<20&&!(await mf.fmz.member.store.load(ACT)).privacy;i++)await new Promise(ok=>setTimeout(ok,25));
 assert.match((await mf.fmz.member.store.load(ACT)).privacy.seen,/^\d{4}-\d{2}-\d{2}$/);
 const o=fakeBackend(require('./billing_v1/front.cjs').OWNER_ACTOR),oport=await listen(o.server);t.after(()=>o.server.close());
 const of=createServer({backendPort:oport}),ofp=await listen(of);t.after(()=>of.close());
 const oask=async(op,input={})=>JSON.parse((await post(ofp,'/api/extensions',{operation:op,input,workspace:'w1'})).raw);
 assert.deepEqual(await oask('owner_privacy_log'),{ok:true,rows:[]});
 assert.equal((await oask('privacy_delete',{confirm:'VERWIJDER'})).code,'owner_protected');
});
