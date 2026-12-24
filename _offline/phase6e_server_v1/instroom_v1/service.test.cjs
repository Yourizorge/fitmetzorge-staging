'use strict';
// instroom_v1 service: the public counter (whitelist, CORS, limit without storing addresses), buffered
// writes into the existing store, and the owner-only read.
const test=require('node:test'),assert=require('node:assert/strict');
const Svc=require('./service.cjs'),St=require('./store.cjs');
const SITE='https://www.fitmetzorge.com',APP='https://appfmz.nl',OWNER='owner';
const T0=Date.parse('2026-12-23T11:00:00Z');

function setup({limits,docs=[],store=St.memory()}={}){
 let t=T0;
 const svc=Svc.create({store,billing:{list:async()=>docs},ownerActor:OWNER,now:()=>t,...(limits?{limits}:{})});
 const post=(body,{origin=SITE,ip='203.0.113.7',type='text/plain',recent=async()=>true}={})=>svc.respond({method:'POST',origin,contentType:type,raw:body===undefined?'':JSON.stringify(body),ip,appOrigin:APP,recent});
 return {svc,store,post,at:ms=>{t=ms;}};
}

test('a visit from the website is counted per day, step and source; nothing else is kept',async()=>{
 const {svc,store,post}=setup();
 const r=await post({stap:'bezoek',bron:'instagram'});
 assert.equal(r.status,200);assert.deepEqual(r.json,{ok:true});
 assert.equal(r.headers['Access-Control-Allow-Origin'],SITE);assert.equal(r.headers['Cache-Control'],'no-store');
 await post({stap:'bezoek',bron:'instagram'},{type:'application/json'});
 await post({stap:'knop',bron:'facebook'});
 await post({stap:'beginscherm'},{origin:APP}); // the app itself (same origin): no CORS header needed
 await svc.flush();
 const doc=await store.load();
 assert.deepEqual(doc.days,{'2026-12-23':{'bezoek.instagram':2,'knop.facebook':1,'beginscherm':1}});
 assert.equal(doc.since,'2026-12-23');
 const raw=JSON.stringify(doc);
 assert.doesNotMatch(raw,/203\.0\.113|Mozilla|ip|agent/i);
 // nothing new to write: no extra revision
 const rev=doc.revision;await svc.flush();assert.equal((await store.load()).revision,rev);
});

test('only the whitelist: unknown steps, sources, extra fields, large or broken bodies are refused',async()=>{
 const {svc,store,post}=setup();
 for(const b of [{stap:'proef',bron:'overig'},{stap:'betaald',bron:'overig'},{stap:'bezoek',bron:'tiktok'},{stap:'bezoek'},{stap:'bezoek',bron:'overig',id:'x'},
  {stap:'bezoek',bron:'overig',ua:'Mozilla'},[],'bezoek',null])
  assert.equal((await post(b)).status,400,JSON.stringify(b));
 assert.equal((await svc.respond({method:'POST',origin:SITE,contentType:'text/plain',raw:'{nope',ip:'1.1.1.1',appOrigin:APP})).status,400);
 assert.equal((await svc.respond({method:'POST',origin:SITE,contentType:'text/plain',raw:null,ip:'1.1.1.2',appOrigin:APP})).status,413);
 assert.equal((await svc.respond({method:'POST',origin:SITE,contentType:'text/plain',raw:'x'.repeat(300),ip:'1.1.1.3',appOrigin:APP})).status,413);
 assert.equal((await svc.respond({method:'POST',origin:SITE,contentType:'multipart/form-data',raw:'{}',ip:'1.1.1.4',appOrigin:APP})).status,415);
 await svc.flush();assert.deepEqual((await store.load()).days,{});
});

test('CORS only for the website (www and without www) and the app itself; preflight and methods',async()=>{
 const {svc,post}=setup();
 assert.equal((await post({stap:'bezoek',bron:'overig'},{origin:'https://fitmetzorge.com'})).headers['Access-Control-Allow-Origin'],'https://fitmetzorge.com');
 for(const o of ['https://evil.example','http://www.fitmetzorge.com','null',''])assert.equal((await post({stap:'bezoek',bron:'overig'},{origin:o})).status,403,String(o));
 assert.equal((await svc.respond({method:'POST',contentType:'text/plain',raw:'{"stap":"beginscherm"}',ip:'1.1.1.9',appOrigin:APP})).status,403); // no Origin at all
 const pre=await svc.respond({method:'OPTIONS',origin:SITE,ip:'1.1.1.1',appOrigin:APP});
 assert.equal(pre.status,204);assert.equal(pre.headers['Access-Control-Allow-Origin'],SITE);assert.equal(pre.headers['Access-Control-Allow-Methods'],'POST');
 assert.equal((await svc.respond({method:'GET',origin:SITE,ip:'1.1.1.1',appOrigin:APP})).status,405);
});

test('limits: per visitor per step, at most 3 visits per visitor per day, and a total cap that silently stops counting',async()=>{
 const {svc,store,post,at}=setup({limits:{perIp:10,windowMs:600000,visitsPerDay:3,total:20,totalMs:3600000}});
 // default limits: 10 per 10 minutes per step and 3 visits a day
 assert.equal(Svc.LIMITS.perIp,10);assert.equal(Svc.LIMITS.visitsPerDay,3);
 for(let i=0;i<3;i++)assert.equal((await post({stap:'bezoek',bron:'overig'},{ip:'198.51.100.1'})).status,200);
 const extra=await post({stap:'bezoek',bron:'overig'},{ip:'198.51.100.1'}); // 4th visit today: answered, not counted
 assert.equal(extra.status,204);assert.equal(extra.json,null);assert.equal(extra.headers['Access-Control-Allow-Origin'],SITE);
 at(T0+700000);assert.equal((await post({stap:'bezoek',bron:'overig'},{ip:'198.51.100.1'})).status,204); // still the same day
 // another step from the same visitor has its own limit
 for(let i=0;i<10;i++)assert.equal((await post({stap:'knop',bron:'instagram'},{ip:'198.51.100.1'})).status,200);
 assert.equal((await post({stap:'knop',bron:'instagram'},{ip:'198.51.100.1'})).status,429);
 await svc.flush();
 assert.deepEqual((await store.load()).days['2026-12-23'],{'bezoek.overig':3,'knop.instagram':10});
 // total cap (20 here) reached: everybody gets 204 and nothing is counted, never an error for a real visitor
 for(let i=0;i<7;i++)assert.equal((await post({stap:'bezoek',bron:'facebook'},{ip:'198.51.100.'+(10+i)})).status,200);
 const capped=await post({stap:'bezoek',bron:'facebook'},{ip:'198.51.100.99'});
 assert.equal(capped.status,204);
 for(const k of svc.limiterKeys())assert.doesNotMatch(k,/198\.51\.100/);
 at(T0+86400000+3600001);assert.equal((await post({stap:'bezoek',bron:'overig'},{ip:'198.51.100.1'})).status,200); // next day
 await svc.flush();
 assert.equal((await store.load()).days['2026-12-23']['bezoek.facebook'],7);
});

test('limiter memory stays bounded',async()=>{
 const {svc,post}=setup({limits:{perIp:10,windowMs:600000,visitsPerDay:3,total:1e9,totalMs:3600000,maxKeys:50}});
 for(let i=0;i<400;i++)await post({stap:'bezoek',bron:'overig'},{ip:'10.0.'+(i>>8)+'.'+(i&255)});
 assert.ok(svc.limiterKeys().length<=51,String(svc.limiterKeys().length));
});

test('home screen: only from the app itself, and only counted for a recent trial or account (server decides)',async()=>{
 const {svc,store,post}=setup();
 assert.equal((await post({stap:'beginscherm'})).status,400); // the website cannot send it
 const old=await post({stap:'beginscherm'},{origin:APP,recent:async()=>false});
 assert.equal(old.status,200);assert.deepEqual(old.json,{ok:true,counted:false});
 const none=await svc.respond({method:'POST',origin:APP,contentType:'text/plain',raw:'{"stap":"beginscherm"}',ip:'1.2.3.4',appOrigin:APP});
 assert.deepEqual(none.json,{ok:true,counted:false}); // no check given: not counted
 const broken=await post({stap:'beginscherm'},{origin:APP,recent:async()=>{throw Error('x');}});
 assert.deepEqual(broken.json,{ok:true,counted:false});
 const yes=await post({stap:'beginscherm'},{origin:APP,recent:async()=>true});
 assert.deepEqual(yes.json,{ok:true});
 await svc.flush();assert.deepEqual((await store.load()).days,{'2026-12-23':{beginscherm:1}});
});

test('a too large body is not read to the end: the request is destroyed',async()=>{
 const {EventEmitter}=require('node:events');
 const req=new EventEmitter();req.destroyed=false;req.destroy=()=>{req.destroyed=true;};
 const p=Svc.readSmall(req,10);req.emit('data',Buffer.alloc(11));
 assert.equal(await Promise.race([p,new Promise(r=>setTimeout(()=>r('hangs'),300))]),null);assert.equal(req.destroyed,true);
});

test('owner only: the read gives 7 and 30 days with trials and first payments from billing',async()=>{
 const DAY=864e5;
 const {svc,post}=setup({docs:[{actor:'m1',state:{trial:{start:T0},subscriptions:[{first_paid_at:T0}]}},{actor:OWNER,state:{trial:{start:T0},subscriptions:[]}}]});
 await post({stap:'bezoek',bron:'instagram'});await post({stap:'bezoek',bron:'overig'});
 assert.deepEqual(await svc.handle('m1',{operation:'instroom_read'}),{ok:false,code:'owner_only'});
 assert.deepEqual(await svc.handle(OWNER,{operation:'iets'}),{ok:false,code:'request_invalid'});
 const r=await svc.handle(OWNER,{operation:'instroom_read'}); // reads flush the buffer first
 assert.equal(r.ok,true);assert.equal(r.today,'2026-12-23');
 assert.deepEqual(r.periods['7'].steps.map(s=>s.n),[2,1,0,1]);
 assert.deepEqual(r.periods['30'].sources,{instagram:1,facebook:0,overig:1});
 assert.equal(r.periods['30'].daily.length,30);
 assert.ok(DAY);
});

test('a failing store loses nothing that was counted and the read says store_unavailable',async()=>{
 let broken=true;const mem=St.memory();
 const store={load:async()=>{if(broken)throw Error('store_unavailable');return mem.load();},apply:async(r,m)=>{if(broken)throw Error('store_unavailable');return mem.apply(r,m);}};
 const {svc,post}=setup({store});
 await post({stap:'beginscherm'},{origin:APP});
 await svc.flush().catch(()=>{});
 assert.deepEqual(await svc.handle(OWNER,{operation:'instroom_read'}),{ok:false,code:'store_unavailable'});
 broken=false;await svc.flush();
 assert.deepEqual((await mem.load()).days,{'2026-12-23':{beginscherm:1}});
});

test('remote store uses the cijfers pipe with its own document key',async()=>{
 const docs=new Map(),calls=[];
 const call=async r=>{calls.push(r);if(r.op==='load')return {ok:true,doc:docs.get(r.key)||null};
  if(r.op==='put'){const cur=docs.get(r.key)?.revision||0;if(cur!==r.revision)return {ok:false,code:'store_conflict'};docs.set(r.key,r.doc);return {ok:true,revision:r.revision+1};}};
 const s=St.remote(call);
 const d0=await s.load();assert.deepEqual(d0,{revision:0,since:null,days:{}});
 await s.apply(0,[{op:'start',day:'2026-12-23'}]);
 assert.ok(calls.every(c=>c.key===St.KEY));assert.match(St.KEY,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.notEqual(St.KEY,require('../cijfers_v1/store.cjs').OWNER_KEY);
 await assert.rejects(s.apply(0,[{op:'start',day:'2026-12-23'}]),/store_conflict/);
});
