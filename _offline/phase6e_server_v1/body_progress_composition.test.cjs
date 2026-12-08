'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const M=require('./meal_moment_preview.cjs'),X=require('./product_extensions.cjs'),U=require('./body_progress_ui.js');
const request=(m,account,units='metric')=>{const v=m.view(account);return {workspace:v.workspace,version:v.version,operation:'body_progress',input:{unitSystem:units,language:'nl'}};};
test('body read uses registered workspace and exact phase5 conversion without domain writes',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.views('member')),v=m.view('member');
 const metric=X.read(m,'member',request(m,'member')),imperial=X.read(m,'member',request(m,'member','imperial'));
 assert.equal(metric.ok,true);assert.equal(metric.weightRows.length,2);assert.equal(metric.measurementRows.length,2);
 assert.equal(metric.weightRows[0].raw.weight_kg,75.5);
 assert.equal(imperial.weightRows[0].projected.weight_kg.value,75.5*2.2046226218);
 assert.deepEqual(metric.measurementRows.map(r=>r.raw),imperial.measurementRows.map(r=>r.raw));
 assert.match(U.render(metric,{actor:v.actor,workspace:v.workspace,version:v.version,session:'fixture'}),/data-bp-state="ready"/);
 assert.equal(JSON.stringify(m.views('member')),before);
});
test('body projection blocks foreign workspace, role, stale requests and caller supplied source',()=>{
 const m=M.createModel('cohesion'),b=request(m,'member');
 assert.throws(()=>X.read(m,'member2',b),/version_conflict/);
 assert.throws(()=>X.read(m,'trainer',request(m,'trainer')),/fixture_scope/);
 assert.throws(()=>X.read(m,'unknown',b),/login_required/);
 assert.throws(()=>X.read(m,'member',{...b,version:b.version+1}),/version_conflict/);
 assert.throws(()=>X.read(m,'member',{...b,input:{...b.input,source:{}}}),/fixture_scope/);
 assert.throws(()=>X.read(m,'member',request(m,'member','lb')),/fixture_scope/);
 const other=X.read(m,'member2',request(m,'member2'));assert.equal(other.ok,true);assert.notEqual(other.binding.workspace,b.workspace);
});
test('consent withdrawal returns no body rows and keeps the other workspace unchanged',()=>{
 const m=M.createModel('cohesion'),before=JSON.stringify(m.views('member2')),v=m.view('member');
 m.execute('member',{workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'revoke',data:{}}});
 const result=X.read(m,'member',request(m,'member'));assert.equal(result.ok,false);assert.equal(result.reason,'consent');
 assert.deepEqual(result.weightRows,[]);assert.deepEqual(result.measurementRows,[]);assert.equal(result.source,null);
 assert.equal(JSON.stringify(m.views('member2')),before);
});
