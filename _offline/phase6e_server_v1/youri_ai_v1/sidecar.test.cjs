'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const M=require('../meal_moment_preview.cjs'),X=require('../product_extensions.cjs');
const S=require('./sidecar.cjs'),G=require('./entitlement.cjs'),F=require('./fixtures.cjs'),P=require('./provider.cjs');
const body=(m,name,operation,input={})=>{const v=m.view(name);return {workspace:v.workspace,version:v.version,operation,input};};
const propose=(m,name,input={})=>X.read(m,name,body(m,name,'youri_little_time_propose',{session:'demo',minutes:15,equipment:null,language:'nl',...input}));
const decide=(m,name,proposal,decision='confirm',requestId=crypto.randomUUID())=>X.read(m,name,body(m,name,'youri_little_time_decide',{proposal,decision,requestId}));

test('unknown or missing entitlement is locked, never silently granted',()=>{
 const m=M.createModel('cohesion');
 for(const name of ['member','existing','cohesion1']){
  const r=X.read(m,name,body(m,name,'youri_little_time_read'));
  assert.equal(r.gate.status,'locked');assert.equal(r.gate.reason,'entitlement_unknown');
  assert.deepEqual(r.sessions,[]);assert.equal(r.proposal,null);
  assert.throws(()=>propose(m,name),/youri_locked/);
 }
 // Account screen and Youri AI use the same projection.
 assert.equal(X.read(m,'member',body(m,'member','access')).status,'UNKNOWN');
 const a=X.read(m,'member2',body(m,'member2','access'));
 assert.equal(a.status,'PROJECTED_SYNTHETIC');assert.equal(a.tier,'ai');assert.equal(a.projection.trial.status,'active');
 assert.equal(a.external_ai_enabled,false);assert.equal(a.trial_creation_allowed,false);
});

test('gate: non-ai tier, invalid binding, consent, safety and route A are not available',()=>{
 const m=M.createModel('cohesion'),v=m.view('member2'),f=F.entitlementFor('member2',v);
 assert.equal(G.gate({view:v,...f}).status,'available');
 const pro=structuredClone(f.envelope);pro.source.grants=[{id:'p',kind:'subscription',tier:'pro',start:f.now-1000,end:f.now+1000,revoked:false}];
 const A=require('../parallel_access_v1/adapter.cjs');
 assert.equal(G.gate({view:v,envelope:pro,expected:{...f.expected,sha256:A.digest(pro)},now:f.now}).reason,'entitlement_not_ai');
 assert.equal(G.gate({view:v,envelope:f.envelope,expected:{...f.expected,sha256:'0'.repeat(64)},now:f.now}).reason,'entitlement_unknown');
 assert.equal(G.gate({view:v,envelope:f.envelope,expected:f.expected,now:f.envelope.expiresAt}).reason,'entitlement_unknown');
 const revoked=structuredClone(f.envelope);revoked.source.grants[0].revoked=true;
 assert.equal(G.gate({view:v,envelope:revoked,expected:{...f.expected,sha256:A.digest(revoked)},now:f.now}).reason,'entitlement_not_ai');
 assert.equal(G.gate({view:{...v,state:{...v.state,consent:false}},...f}).reason,'consent');
 assert.equal(G.gate({view:{...v,state:{...v.state,healthLatch:true}},...f}).reason,'safety');
 assert.equal(G.gate({view:{...v,role:'trainer'},...f}).reason,'not_member');
 const r=X.read(m,'routea',body(m,'routea','youri_little_time_read'));
 assert.equal(r.gate.status,'blocked');assert.equal(r.gate.reason,'route_a_not_in_slice1');
 assert.equal(X.read(m,'trainer',body(m,'trainer','youri_little_time_read')).gate.reason,'not_member');
});

test('available member gets plan sessions plus the labelled synthetic demo',()=>{
 const m=M.createModel('cohesion'),r=X.read(m,'member2',body(m,'member2','youri_little_time_read'));
 assert.equal(r.gate.status,'available');assert.equal(r.avatar,'/youri-ai-avatar.webp');
 assert.deepEqual(r.provider,{kind:'deterministic',external_ai:false});assert.equal(r.automatic_apply,false);
 assert.deepEqual(r.sessions.map(s=>s.key),['plan:0','plan:1','demo']);
 assert.equal(r.sessions.at(-1).source,'synthetic_demo');assert.deepEqual(r.minute_options,[10,15,20,30,45]);
});

test('proposal requires explicit member confirmation and never changes the plan',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.views('member2'));
 const p=propose(m,'member2').proposal;
 assert.equal(p.status,'pending');assert.equal(p.plan_changed,false);assert.equal(p.applies_to,'today_only');
 assert.equal(p.result.status,'proposal');assert.equal(p.explanation.source,'deterministic');
 assert.equal(JSON.stringify(m.views('member2')),before,'proposing writes nothing to the domain');
 const id=crypto.randomUUID(),c=decide(m,'member2',p.id,'confirm',id);
 assert.equal(c.proposal.status,'confirmed');assert.equal(c.idempotent,false);
 assert.equal(JSON.stringify(m.views('member2')),before,'confirming does not edit the accepted plan');
 // Same request id + same payload is idempotent; different payload conflicts.
 assert.equal(decide(m,'member2',p.id,'confirm',id).idempotent,true);
 assert.throws(()=>decide(m,'member2',p.id,'decline',id),/duplicate_conflict/);
 assert.throws(()=>decide(m,'member2',p.id,'decline'),/fixture_request/);
});

test('decline, supersede and stale proposals',()=>{
 const m=M.createModel('cohesion');
 const a=propose(m,'member2').proposal;assert.equal(decide(m,'member2',a.id,'decline').proposal.status,'declined');
 const b=propose(m,'member2',{minutes:20}).proposal,c=propose(m,'member2',{minutes:30}).proposal;
 assert.notEqual(b.id,c.id);assert.throws(()=>decide(m,'member2',b.id),/fixture_request/);
 // A domain change after proposing makes the proposal stale.
 const v=m.view('member2');
 m.execute('member2',{workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'preferences',data:{language:'en',theme:'dark',units:'metric'}}});
 const r=X.read(m,'member2',body(m,'member2','youri_little_time_read'));assert.equal(r.proposal.status,'stale');
 assert.throws(()=>decide(m,'member2',c.id),/version_conflict/);
});

test('fits and informational results are not confirmable',()=>{
 const m=M.createModel('cohesion');
 const p=propose(m,'member2',{session:'plan:0',minutes:10}).proposal;
 assert.equal(p.result.status,'fits');assert.equal(p.status,'informational');
 assert.throws(()=>decide(m,'member2',p.id),/fixture_request/);
});

test('cross-account, forged and malformed requests fail closed',()=>{
 const m=M.createModel('cohesion'),p=propose(m,'member2').proposal;
 assert.throws(()=>X.read(m,'member',{...body(m,'member2','youri_little_time_read')}),/version_conflict|fixture_request/);
 assert.throws(()=>X.read(m,'unregistered',body(m,'member2','youri_little_time_read')),/login_required/);
 assert.throws(()=>decide(m,'member',p.id),/youri_locked/);
 assert.throws(()=>propose(m,'member2',{minutes:7}),/minutes/);
 assert.throws(()=>propose(m,'member2',{session:'plan:9'}),/fixture_request/);
 assert.throws(()=>X.read(m,'member2',body(m,'member2','youri_little_time_propose',{session:'demo',minutes:15})),/fixture_request/);
 assert.throws(()=>X.read(m,'member2',body(m,'member2','youri_little_time_decide',{proposal:p.id,decision:'apply',requestId:crypto.randomUUID()})),/fixture_request/);
 assert.throws(()=>X.read(m,'member2',body(m,'member2','youri_little_time_decide',{proposal:p.id,decision:'confirm',requestId:'x'})),/fixture_request/);
});

test('revoked processing blocks new proposals',()=>{
 const m=M.createModel('cohesion'),v=m.view('member2');
 m.execute('member2',{workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'revoke',data:{}}});
 const r=X.read(m,'member2',body(m,'member2','youri_little_time_read'));
 assert.equal(r.gate.reason,'consent');assert.throws(()=>propose(m,'member2'),/youri_locked/);
});

test('provider seam: no external provider, deterministic fallback on any failure',async()=>{
 const m=M.createModel('cohesion'),p=propose(m,'member2').proposal;
 assert.equal(P.deterministic.external,false);assert.equal(P.disabledLlm.external,false);
 for(const provider of [P.deterministic,P.disabledLlm,null,{kind:'x',enrich:async()=>{throw Error('boom');}},{kind:'x',enrich:async()=>({ok:true,summary:'s',texts:{}})}]){
  const e=await P.explain(provider,p.result,'nl');assert.equal(e.source,'deterministic');assert.equal(e.summary,p.result.summary);
 }
 const texts=Object.fromEntries(p.result.exercises.map(x=>[x.id,'Herschreven uitleg']));
 const ok=await P.explain({kind:'test_double',enrich:async()=>({ok:true,summary:'Kort.',texts})},p.result,'nl');
 assert.equal(ok.source,'test_double');assert.equal(ok.texts[p.result.exercises[0].id],'Herschreven uitleg');
 // Static check: no network primitive or key in the Youri AI sources.
 const fs=require('node:fs'),path=require('node:path');
 for(const f of fs.readdirSync(__dirname).filter(f=>/\.(c?js)$/.test(f)&&!f.endsWith('.test.cjs'))){
  const src=fs.readFileSync(path.join(__dirname,f),'utf8');
  assert.doesNotMatch(src,/https?:\/\/|OPENAI_API_KEY|sk-[A-Za-z0-9]/,f);
  if(f!=='ui.js')assert.doesNotMatch(src,/\bfetch\(|require\(['"]node:(https?|net)['"]\)/,f);
 }
});

test('real loopback server: avatar, assets, CSRF and full propose/confirm flow',async()=>{
 const server=M.createServer('cohesion',{extensions:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const avatar=await fetch(origin+'/youri-ai-avatar.webp');
  assert.equal(avatar.status,200);assert.equal(avatar.headers.get('content-type'),'image/webp');
  const bytes=Buffer.from(await avatar.arrayBuffer());assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  const html=await(await fetch(origin+'/')).text();
  assert.match(html,/youri_ai_v1\/ui\.js/);assert.match(html,/youri_ai_v1\/ui\.css/);
  assert.ok(html.indexOf('youri_ai_v1/ui.js')<html.indexOf('product_extensions_ui.js'));
  assert.equal((await fetch(origin+'/youri_ai_v1/ui.js')).status,200);
  assert.equal((await fetch(origin+'/youri_ai_v1/sidecar.cjs')).status,404);
  const post=(path,data,headers={})=>fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  const login=await post('/api/login',{email:'member2@example.invalid',password:'fixture-only'}),cookie=login.headers.get('set-cookie').split(';')[0];
  const state=await(await fetch(origin+'/api/today',{headers:{cookie}})).json(),v=state.views[0];
  const call=(operation,input,csrf=state.csrf)=>post('/api/extensions',{workspace:v.workspace,version:v.version,operation,input},{cookie,'X-CSRF':csrf});
  assert.equal((await call('youri_little_time_read',{},'wrong')).status,403);
  const read=await(await call('youri_little_time_read',{})).json();assert.equal(read.gate.status,'available');
  const p=(await(await call('youri_little_time_propose',{session:'demo',minutes:20,equipment:['dumbbell','mat','band'],language:'nl'})).json()).proposal;
  assert.equal(p.status,'pending');assert.ok(p.result.proposed_seconds<=1200);
  const c=await(await call('youri_little_time_decide',{proposal:p.id,decision:'confirm',requestId:crypto.randomUUID()})).json();
  assert.equal(c.proposal.status,'confirmed');
  const after=await(await fetch(origin+'/api/today',{headers:{cookie}})).json();
  assert.equal(after.views[0].version,v.version);assert.deepEqual(after.views[0].state.active,v.state.active);
  // Locked account over HTTP.
  const l2=await post('/api/login',{email:'member@example.invalid',password:'fixture-only'}),c2=l2.headers.get('set-cookie').split(';')[0];
  const s2=await(await fetch(origin+'/api/today',{headers:{cookie:c2}})).json(),v2=s2.views[0];
  const locked=await(await post('/api/extensions',{workspace:v2.workspace,version:v2.version,operation:'youri_little_time_read',input:{}},{cookie:c2,'X-CSRF':s2.csrf})).json();
  assert.equal(locked.gate.status,'locked');
  const denied=await post('/api/extensions',{workspace:v2.workspace,version:v2.version,operation:'youri_little_time_propose',input:{session:'demo',minutes:15,equipment:null,language:'nl'}},{cookie:c2,'X-CSRF':s2.csrf});
  assert.equal(denied.status,409);
 }finally{server.closeAllConnections();server.close();}
});

test('UI copy: locked reasons and proposal wording exist in three languages',()=>{
 const U=require('./ui.js');
 for(const reason of ['entitlement_unknown','entitlement_not_ai','consent','safety','route_a_not_in_slice1','other'])
  for(const l of [0,1,2])assert.ok(U.lockedText(reason,l).length>10);
 assert.equal(U.lockedText('anything_new',0),U.words.locked.other[0]);
 assert.match(U.words.pending[0],/er verandert niets totdat jij bevestigt/);
 assert.match(U.words.confirmed[0],/trainingsplan zelf is niet gewijzigd/);
 assert.match(U.words.deterministic[0],/geen externe AI/);
});
