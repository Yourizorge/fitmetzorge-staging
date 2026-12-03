'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const {createServer}=require('./meal_moment_preview.cjs');
test('existing comparison crosses real fixture HTTP; oversized request rejected without a write',async()=>{
 const server=createServer('cohesion');await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'next1@example.invalid',password:'fixture-only'})});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0],headers={Origin:origin,Cookie:cookie,'Content-Type':'application/json','X-CSRF':'synthetic-meal-csrf'};
  const read=async()=>{const r=await fetch(origin+'/api/today',{headers});assert.equal(r.status,200);return r.json();};
  const before=await read(),v=before.views[0];assert.equal(v.state.comparison,null);
  const data={workspace:v.workspace,request_id:crypto.randomUUID(),version:v.version,request:{action:'compare_window',data:{bundle:v.state.comparisonExample}}};
  assert.ok(Buffer.byteLength(JSON.stringify(data))>4096);assert.ok(Buffer.byteLength(JSON.stringify(data))<131072);
  const oversized=await fetch(origin+'/api/action',{method:'POST',headers,body:JSON.stringify({...data,padding:'x'.repeat(131072)})});assert.equal(oversized.status,400);assert.equal((await oversized.json()).code,'fixture_size');assert.deepEqual(await read(),before);
  const written=await fetch(origin+'/api/action',{method:'POST',headers,body:JSON.stringify(data)});assert.equal(written.status,200);const after=await read();assert.equal(after.views[0].version,v.version+1);assert.equal(after.views[0].state.comparison.facts.length,4);assert.deepEqual(after.views[0].state.active,v.state.active);assert.deepEqual(after.views[0].state.history,v.state.history);
  const duplicate=await fetch(origin+'/api/action',{method:'POST',headers,body:JSON.stringify(data)});assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).idempotent,true);assert.deepEqual(await read(),after);
  const source=fs.readFileSync(require('node:path').join(__dirname,'server.py'),'utf8');assert.match(source,/0<size<=131072/);
  const html=await (await fetch(origin+'/')).text(),scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(scripts).size,scripts.length,'each candidate script is loaded once');
  for(const [url,file]of Object.entries(require('./candidate_assets.cjs').paths)){
   const r=await fetch(origin+url);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);
   const actual=Buffer.from(await r.arrayBuffer()),expected=fs.readFileSync(require('node:path').resolve(__dirname,'../..',file));assert.deepEqual(actual,expected,'frozen browser model is served byte-identically');
  }
  for(const route of ['/.env','/supabase/config.toml','/_offline/phase6e_server_v1/store.py','/candidate_assets.cjs','/docs/MASTER_BUILD_PLAN.md','/training-rules-demo/model.js']){
   const r=await fetch(origin+route);assert.equal(r.status,404,'private path is not a generic static mount');
  }
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
