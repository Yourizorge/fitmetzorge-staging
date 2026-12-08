'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./meal_moment_preview.cjs'),X=require('./product_extensions.cjs');
const body=(m,name,operation,input={},workspace)=>{const v=m.view(name);return {workspace:workspace||v.workspace,version:v.version,operation,input};};
test('existing shared candidate state powers catalog and metadata without a write',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.views('member'));
 const b=X.read(m,'member',body(m,'member','nutrition_bind'));
 assert.equal(b.ok,true);assert.ok(b.destinations.length>0);
 const r=X.read(m,'member',body(m,'member','nutrition_read',{binding:b.binding,mode:'search',query:'potato',offset:0,limit:20}));
 assert.equal(r.items[0].food,'potato');
 const p=X.read(m,'member',body(m,'member','nutrition_prepare',{binding:b.binding,selection:{meal:0,item:0,food:'potato',foodVersion:1,grams:200}}));
 assert.equal(p.ok,true);assert.equal(p.request.action,'edit');
 const e=X.read(m,'member',body(m,'member','export_preview',{selection:['plans','nutrition']}));
 assert.equal(e.execution_allowed,false);assert.equal(e.download_available,false);assert.deepEqual(e.missing,['nutrition']);
 assert.equal(e.resources[0].count,m.view('member').state.history.length);
 assert.equal(X.read(m,'member',body(m,'member','access')).status,'UNKNOWN');
 assert.equal(JSON.stringify(m.views('member')),before);
});
test('cross account, trainer read, unregistered identity and forged fields fail closed',()=>{
 const m=M.createModel('cohesion');
 assert.throws(()=>X.read(m,'unregistered',body(m,'member','access')),/login_required/);
 assert.throws(()=>X.read(m,'member2',body(m,'member','access')),/version_conflict/);
 assert.throws(()=>X.read(m,'trainer',body(m,'trainer','nutrition_bind')),/fixture_scope/);
 assert.throws(()=>X.read(m,'member',body(m,'member','trainer_detail',{language:'nl'})),/fixture_scope/);
 assert.throws(()=>X.read(m,'member',{...body(m,'member','access'),actor:'trainer'}),/fixture_request/);
 assert.throws(()=>X.read(m,'member',body(m,'member','delete_account')),/fixture_scope/);
});
test('stale binding and revoked processing are blocked; other workspaces unchanged',()=>{
 const m=M.createModel('cohesion'),other=JSON.stringify(m.views('member2'));
 const b=X.read(m,'member',body(m,'member','nutrition_bind')),old=body(m,'member','nutrition_bind');
 const v=m.view('member');m.execute('member',{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'revoke',data:{}}});
 assert.throws(()=>X.read(m,'member',old),/version_conflict/);
 const r=X.read(m,'member',body(m,'member','nutrition_read',{binding:b.binding,mode:'search',query:'',offset:0,limit:20}));
 assert.equal(r.ok,false);assert.equal(r.reason,'blocked');
 assert.equal(JSON.stringify(m.views('member2')),other);
});
test('trainer details use exact linked workspace and omit private sources',()=>{
 const m=M.createModel('cohesion');const r=X.read(m,'trainer',body(m,'trainer','trainer_detail',{language:'de'}));
 assert.equal(r.status,'available');assert.equal(r.server_proof,'pending');
 assert.ok(r.facts.every(f=>f.source.workspace===m.view('routea').workspace));
 for(const field of ['chat','nutrition','recovery','records','pair'])assert.equal(Object.hasOwn(r,field),false);
 const v=m.view('routea');m.execute('routea',{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'revoke',data:{}}});
 assert.equal(X.read(m,'trainer',body(m,'trainer','trainer_detail',{language:'nl'})).status,'unavailable');
});
test('extensions opt in to cohesion only, never modify normal HTML',()=>{
 const html='<head></head><body></body>';assert.match(X.html(html),/product_extensions_ui.js/);
 assert.doesNotMatch(M.html(html),/product_extensions_ui.js/);
 assert.throws(()=>M.createServer('meal',{extensions:true}),/fixture_options/);
 assert.throws(()=>M.createServer('cohesion',{extensions:'true'}),/fixture_options/);
});
test('real loopback fixture handler denies anonymous, wrong origin, wrong CSRF and private paths',async()=>{
 const server=M.createServer('cohesion',{extensions:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const post=async(path,data,headers={})=>fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  assert.equal((await post('/api/extensions',{})).status,403);
  assert.equal((await post('/api/login',{email:'member@example.invalid',password:'fixture-only'},{Origin:'https://example.invalid'})).status,403);
  const login=await post('/api/login',{email:'member@example.invalid',password:'fixture-only'}),cookie=login.headers.get('set-cookie').split(';')[0];
  const state=await(await fetch(origin+'/api/today',{headers:{cookie}})).json(),v=state.views[0];
  const data={workspace:v.workspace,version:v.version,operation:'access',input:{}};
  assert.equal((await post('/api/extensions',data,{cookie})).status,403);
  const r=await post('/api/extensions',data,{cookie,'X-CSRF':state.csrf});assert.equal(r.status,200);assert.equal((await r.json()).status,'UNKNOWN');
  for(const path of ['/_offline/phase6e11/','/product_extensions.cjs','/.env','/../.git/config','/api/extensions?x=1'])assert.equal((await fetch(origin+path)).status,404,path);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('reward fixture HTTP requires member session and exact source; logout/login preserves this process only',async()=>{
 const server=M.createServer('cohesion',{extensions:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const post=(path,data,headers={})=>fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
  const login=async name=>{const r=await post('/api/login',{email:name+'@example.invalid',password:'fixture-only'});return r.headers.get('set-cookie').split(';')[0];};
  let cookie=await login('member');
  const read=async()=>await(await fetch(origin+'/api/today',{headers:{cookie}})).json();
  let state=await read(),v=state.views.find(x=>x.capabilities.journey12);
  const reward=(operation,input={})=>post('/api/extensions',{workspace:v.workspace,version:v.version,operation,input},{cookie,'X-CSRF':state.csrf});
  const open=await reward('rewards_zone',{zone:'Europe/Amsterdam',requestId:'http-open'});assert.equal(open.status,200);assert.equal((await open.json()).streak.current,1);
  const requestId=require('node:crypto').randomUUID(),body={workspace:v.workspace,version:v.version,request_id:requestId,request:{action:'finish12',data:{}}};
  const ack=await post('/api/action',body,{cookie,'X-CSRF':state.csrf});assert.equal(ack.status,200);
  state=await read();v=state.views.find(x=>x.capabilities.journey12);
  let ledger=await(await reward('rewards_read')).json();assert.equal(ledger.counts.workouts,1);
  assert.equal(ledger.storage,'process_memory');assert.equal(ledger.availability.meals,false);
  assert.deepEqual((await(await reward('rewards_receipt',{requestId})).json()).badgeIds,['workouts:1']);
  const retry=await post('/api/action',body,{cookie,'X-CSRF':state.csrf});assert.equal(retry.status,200);assert.equal((await retry.json()).idempotent,true);
  const logout=await post('/api/logout',{}, {cookie,'X-CSRF':state.csrf});
  assert.match(logout.headers.get('set-cookie'),/Max-Age=0/);
  cookie=''; // The fixture only clears the browser cookie; it is not Auth revocation.
  assert.equal((await reward('rewards_read')).status,403);
  cookie=await login('member');state=await read();v=state.views.find(x=>x.capabilities.journey12);
  ledger=await(await reward('rewards_read')).json();assert.equal(ledger.counts.workouts,1);assert.equal(ledger.streak.current,1);
  cookie=await login('member2');state=await read();v=state.views.find(x=>x.capabilities.journey12);
  assert.equal((await(await reward('rewards_read')).json()).counts.workouts,0);
  assert.equal((await reward('rewards_zone',{zone:'UTC',requestId:'forged',now:1})).status,409);
  cookie=await login('trainer');state=await read();v=state.views[0];assert.equal((await reward('rewards_read')).status,409);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
