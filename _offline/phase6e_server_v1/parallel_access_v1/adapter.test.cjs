'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const A=require('./adapter.cjs'),P=require('../access_policy.cjs'),R=require('../reminder_policy.cjs');
const T=Date.UTC(2026,11,1),D=P.DAY;
const prefs={zone:'Europe/Amsterdam',enabled:{training:false,nutrition:false,checkin:false}};
function fixture(){
  const envelope={scope:{synthetic_only:true,actor:'synthetic-member-a',workspace:'synthetic-workspace-a'},
    issuedAt:T,expiresAt:T+90*D,source:{id:'synthetic-access',version:3,synthetic_only:true,verified:true,
      grants:[{id:'trial',kind:'trial',tier:'ai',start:T,end:T+30*D,revoked:false}]}};
  return {envelope,expected:binding(envelope),now:T,preferences:structuredClone(prefs)};
}
function binding(e){return {actor:e.scope.actor,workspace:e.scope.workspace,sourceId:e.source.id,version:e.source.version,sha256:A.digest(e)};}
function rebound(f){f.expected=binding(f.envelope);return f;}
function unknown(f,reason){const r=A.project(f);a.equal(r.status,'UNKNOWN');a.equal(r.reason,reason);a.equal(r.tier,null);a.equal(r.projection,null);a.equal(r.server_authorized,false);return r;}
test('exact unchanged dependency bytes, not a server proof',()=>{
  const manifest=require('./sources.json');
  for(const [name,sha]of Object.entries(manifest.dependencies))a.equal(createHash('sha256').update(readFileSync(path.join(__dirname,'..',name))).digest('hex'),sha,name);
});
test('real existing policy and reminder projection reused exactly',()=>{
  const f=fixture();f.now=T+30*D-1;const r=A.project(f);
  a.equal(r.status,'PROJECTED_SYNTHETIC');a.deepEqual(r.projection.policy,P.view(f.envelope.source,f.now));
  a.deepEqual(r.trial_notice,R.finalTrialDay({preferences:prefs,entitlementSource:f.envelope.source,now:f.now}));
  a.equal(r.trial_notice.visible,true);a.equal(r.tier,'ai');
});
test('exact trial end falls to existing Pro then Free, retains input history',()=>{
  const f=fixture();f.envelope.source.grants.push({id:'existing-pro',kind:'paid',tier:'pro',start:T,end:T+60*D,revoked:false});rebound(f);
  const original=structuredClone(f);
  for(const [now,tier]of [[T,'ai'],[T+30*D-1,'ai'],[T+30*D,'pro'],[T+60*D,'free']]){
    const r=A.project({...f,now});a.equal(r.tier,tier);a.equal(r.projection.policy.retained_history,true);
    for(const key of ['server_authorized','external_ai_enabled','payment_action_allowed','trial_creation_allowed','automatic_renewal','storage_written','history_modified'])a.equal(r[key],false,key);
  }
  a.deepEqual(f,original);a.equal(A.project(f).projection.trial.fallback.tier,'pro');
});
test('missing/null source is UNKNOWN, explicit empty matching source is synthetic Free',()=>{
  const f=fixture();unknown({...f,envelope:null},'source_missing');
  f.envelope.source.grants=[];rebound(f);a.equal(A.project(f).tier,'free');
  f.envelope.source.grants=null;unknown(f,'source_shape_invalid');
});
for(const [field,value,reason]of [['actor','other','actor_mismatch'],['workspace','other','workspace_mismatch'],['sourceId','other','source_id_mismatch'],['version',4,'source_stale'],['version',2,'source_version_unselected'],['sha256','0'.repeat(64),'source_content_conflict']]){
  test('independent selected binding rejects '+reason,()=>{const f=fixture();f.expected[field]=value;unknown(f,reason);});
}
test('same-version mutation and cross-actor source cannot silently rebind',()=>{
  const f=fixture();f.envelope.source.grants[0].revoked=true;unknown(f,'source_content_conflict');
  const b=fixture();b.envelope.scope.actor='synthetic-member-b';unknown(b,'actor_mismatch');
});
test('validity is explicit: exclusive expiry invalidates entire source, not a Free fallback',()=>{
  const f=fixture();unknown({...f,now:T-1},'source_not_yet_valid');unknown({...f,now:f.envelope.expiresAt},'source_expired');
  a.equal(A.project({...f,now:f.envelope.expiresAt-1}).tier,'free');
  f.envelope.expiresAt=T+10*D;rebound(f);unknown({...f,now:T+30*D},'source_expired');
});
test('null/missing expected binding and invalid controlled clock never use wall clock',()=>{
  const f=fixture();for(const expected of [null,undefined,{},false])unknown({...f,expected},'expected_binding_missing_or_invalid');
  for(const now of [null,undefined,NaN,Infinity,T+0.5])unknown({...f,now},'clock_invalid');
});
test('existing trial duration and duplicate grant/trial conflicts stay rejected',()=>{
  for(const change of [s=>s.grants[0].end--,s=>s.grants.push({...s.grants[0]}),s=>s.grants.push({...s.grants[0],id:'second'})]){
    const f=fixture();change(f.envelope.source);rebound(f);unknown(f,'entitlement_policy_invalid');
  }
});
test('revoked or future trial never fabricated active; future existing AI stays future',()=>{
  const f=fixture();f.envelope.source.grants[0].revoked=true;rebound(f);a.equal(A.project(f).tier,'free');a.equal(A.project(f).projection.trial.status,'revoked');
  const g=fixture();g.envelope.source.grants[0].start+=D;g.envelope.source.grants[0].end+=D;rebound(g);
  a.equal(A.project(g).tier,'free');a.equal(A.project(g).projection.trial.status,'scheduled');
});
test('zone absent/invalid suppresses final-day message, never invents zone or changes access',()=>{
  const f=fixture();f.now=T+30*D-1;
  for(const [zone,reason]of [[null,'zone_missing'],['invalid/zone','preferences_invalid']]){
    const r=A.project({...f,preferences:{...prefs,zone}});a.equal(r.tier,'ai');a.equal(r.trial_notice.visible,false);a.equal(r.trial_notice.reason,reason);
  }
});
test('unknown keys, inherited rank names, false verified and malformed times fail closed',()=>{
  for(const change of [e=>e.source.token='never-export',e=>e.source.verified=false,e=>e.source.grants[0].tier='toString',e=>e.source.grants[0].end=null,e=>e.expiresAt=e.issuedAt,e=>e.scope.synthetic_only=false]){
    const f=fixture();change(f.envelope);const r=unknown(f,'source_shape_invalid');a.equal(JSON.stringify(r).includes('never-export'),false);
  }
});
test('non-data properties, sparse arrays and inherited schema rejected without invoking getters',()=>{
  const f=fixture();Object.defineProperty(f.envelope.source,'grants',{get(){throw Error('must not execute');},enumerable:true});unknown(f,'source_shape_invalid');
  const g=fixture();delete g.envelope.source.grants[0];unknown(g,'source_shape_invalid');
  const h=fixture();Object.setPrototypeOf(h.envelope.scope,{actor:'other'});unknown(h,'source_shape_invalid');
});
test('output detached/frozen, deterministic, and history retained after repeated reads',()=>{
  const f=fixture(),before=structuredClone(f),r=A.project(f);a.deepEqual(r,A.project(f));
  a.throws(()=>{r.projection.policy.active.push('fabricated');},TypeError);
  a.throws(()=>{r.binding.version=999;},TypeError);a.deepEqual(f,before);
});
test('non-enumerable fields cannot bypass canonical digest binding',()=>{
  const f=fixture();Object.defineProperty(f.envelope.source,'id',{value:'hidden',enumerable:false});
  unknown(f,'source_shape_invalid');a.throws(()=>A.digest(f.envelope),/source_shape_invalid/);
});
test('digest binds complete scope, validity and every grant field; object key order is irrelevant',()=>{
  const f=fixture();const reversed=x=>Array.isArray(x)?x.map(reversed):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).reverse().map(k=>[k,reversed(x[k])])):x;
  a.equal(A.digest(reversed(f.envelope)),f.expected.sha256);
  for(const change of [e=>e.scope.workspace='other',e=>e.issuedAt++,e=>e.expiresAt++,e=>e.source.version++,e=>e.source.grants[0].kind='paid',e=>e.source.grants[0].start++,e=>e.source.grants[0].id='other',e=>e.source.grants[0].revoked=true]){
    const e=structuredClone(f.envelope);change(e);a.notEqual(A.digest(e),f.expected.sha256);
  }
});
