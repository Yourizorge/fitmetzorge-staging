'use strict';
// Pure tests; existing candidate model is used in memory, never started as a server.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const A=require('./adapter.cjs'),F=require('./fixtures.cjs'),M=require('../meal_moment_preview.cjs');
const copy=structuredClone,options={unitSystem:'metric',language:'nl'};
const model=M.createModel('cohesion');
function fixture(name='next3'){return F.fromView(model.view(name),{session:'synthetic-server-session'});}
function rebind(f){f.expected.sourceHash=A.sourceHash(f.source);return f;}
function read(f,opts=options){return A.read(f.source,f.expected,opts);}
function reject(f,reason,opts=options){const before=copy(f),r=read(f,opts);assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.reason,reason);assert.deepEqual(r.weightRows,[]);assert.deepEqual(r.measurementRows,[]);assert.equal(r.source,null);assert.equal(r.binding,null);assert.deepEqual(f,before);}
const root=path.resolve(__dirname,'../../..');
const runtime=fs.readFileSync(path.join(root,'assets/phase5-progress.js'),'utf8');
const schema=fs.readFileSync(path.join(root,'supabase/migrations/20260831145357_phase5_progress_foundation.sql'),'utf8');
function legacyFunction(name){const start=runtime.indexOf('  function '+name+'('),end=runtime.indexOf('\n  function ',start+1);assert.ok(start>=0&&end>start);return runtime.slice(start,end);}
function legacy(units){const c={phase5UnitSystem:()=>units,phase5Locale:()=> 'nl-NL'};vm.createContext(c);
  const constants=runtime.match(/const KG_TO_LB = [^;]+;/)[0]+runtime.match(/const CM_TO_IN = [^;]+;/)[0];
  vm.runInContext(constants+legacyFunction('phase5WeightValue')+legacyFunction('phase5LengthValue')+legacyFunction('phase5Number'),c);return c;}
test('fixture derives identity only from registered primary member view; source and full view preserved',()=>{
  const v=model.view('next3'),before=copy(v),f=F.fromView(v,{session:'server-only'}),snapshot=copy(f),r=read(f);
  assert.equal(r.ok,true);assert.equal(r.source.version,1);assert.equal(r.weightRows.length,2);assert.equal(r.measurementRows.length,2);
  assert.deepEqual(r.binding,{actor:v.actor,workspace:v.workspace,viewVersion:v.version,sourceVersion:f.source.version,sourceHash:f.expected.sourceHash});
  assert.equal(JSON.stringify(r).includes('server-only'),false);assert.equal(r.read_only,true);assert.equal(r.active_rows_only,true);assert.equal(r.revision_history_available,false);
  for(const row of [...r.weightRows,...r.measurementRows])assert.equal(row.source_version,r.source.version);
  assert.deepEqual(f,snapshot);assert.deepEqual(v,before);
});
for(const language of ['nl','en','de'])for(const unitSystem of ['metric','imperial'])test(language+' '+unitSystem+' raw/projected exact values and declared units',()=>{
  const f=fixture(),before=copy(f),r=read(f,{unitSystem,language});assert.equal(r.ok,true);
  const old=legacy(unitSystem),weight=r.weightRows[0],measure=r.measurementRows[0];
  assert.equal(weight.raw.weight_kg,75.5);assert.equal(weight.projected.weight_kg.value,old.phase5WeightValue(75.5));
  assert.equal(weight.projected.weight_kg.unit,unitSystem==='metric'?'kg':'lb');
  assert.equal(measure.projected.waist_cm.value,old.phase5LengthValue(82));assert.equal(measure.projected.waist_cm.unit,unitSystem==='metric'?'cm':'in');
  const formatter=new Intl.NumberFormat({nl:'nl-NL',en:'en-GB',de:'de-DE'}[language],{minimumFractionDigits:1,maximumFractionDigits:1});
  assert.equal(weight.projected.weight_kg.text,formatter.format(weight.projected.weight_kg.value)+' '+weight.projected.weight_kg.unit);
  if(language==='nl')assert.equal(weight.projected.weight_kg.text,old.phase5Number(weight.projected.weight_kg.value)+' '+weight.projected.weight_kg.unit);
  assert.deepEqual(f,before);
});
test('all seven approved centimetre fields preserved, absent remains null rather than zero',()=>{
  const f=fixture(),r=read(f,{...options,unitSystem:'imperial'}),row=r.measurementRows[0];
  assert.deepEqual(Object.keys(row.raw),A.MEASURE_FIELDS);assert.deepEqual(Object.keys(row.projected),A.MEASURE_FIELDS);
  assert.equal(row.raw.upper_arm_left_cm,null);assert.deepEqual(row.projected.upper_arm_left_cm,{value:null,unit:'in',text:null});
  assert.ok(schema.includes('weight_kg numeric(6,2)'));for(const field of A.MEASURE_FIELDS)assert.ok(schema.includes(field+' numeric(6,2)'));
});
test('imperial/metric display round trips never change canonical precision or source binding',()=>{
  const f=fixture(),first=read(f);for(let n=0;n<5;n++){read(f,{...options,unitSystem:'imperial'});assert.deepEqual(read(f),first);}
});
test('empty arrays are explicit empty history, not missing source',()=>{
  const f=fixture();f.source.dashboard.weights=[];f.source.dashboard.measurements=[];rebind(f);
  const r=read(f);assert.equal(r.ok,true);assert.equal(r.reason,'empty');assert.deepEqual(r.weightRows,[]);assert.ok(r.binding);
  delete f.source.dashboard.weights;rebind(f);reject(f,'source_missing');
});
test('legacy empty nutrition account is not silently treated as missing body measurements',()=>{
  const r=read(fixture('empty'));assert.equal(r.ok,true);assert.equal(r.weightRows.length,2);
});
test('free locked history preserves the source window and returns no rows',()=>{
  const f=fixture(),d=f.source.dashboard;d.history_locked=true;d.window_end=new Date(Date.parse(d.window_start)-86400000).toISOString().slice(0,10);d.weights=[];d.measurements=[];rebind(f);
  const r=read(f);assert.equal(r.ok,true);assert.equal(r.reason,'history_locked');assert.equal(r.source.history_locked,true);assert.deepEqual(r.weightRows,[]);
});
test('explicit full access and window work; no entitlement inference from missing access',()=>{
  const f=fixture(),d=f.source.dashboard;d.access='full';d.history_window_days=null;rebind(f);assert.equal(read(f).ok,true);
  delete d.access;rebind(f);reject(f,'source_invalid');
});
test('source rows sorted chronologically on copies, never overwritten or merged with history',()=>{
  const f=fixture();f.source.dashboard.weights.reverse();rebind(f);const before=copy(f),r=read(f);
  assert.ok(r.weightRows[0].log_date<r.weightRows[1].log_date);assert.deepEqual(f,before);
});
test('private notes and full RPC goal/BMI/trend/context/history fields are never projected',()=>{
  const f=fixture(),d=f.source.dashboard;d.weights[0].notes='private note';d.weights[0].trend_kg=75.5;
  d.goal={private:'goal-secret'};d.bmi_context=99;d.recovery_context={note:'recovery-secret'};d.strength=[{name:'not-in-scope'}];rebind(f);
  const r=read(f),encoded=JSON.stringify(r);assert.equal(r.ok,true);assert.doesNotMatch(encoded,/private note|goal-secret|bmi_context|trend_kg|recovery-secret|not-in-scope|notes/);
});
for(const [name,change,reason,rehash=true]of [
  ['different actor',f=>f.source.actor='other','actor'],['different workspace',f=>f.source.workspace='other','actor'],
  ['different session',f=>f.source.session='other','stale'],['different view revision',f=>f.source.viewVersion++,'stale'],
  ['different source version',f=>f.source.version++,'stale'],['content changed without expected hash',f=>f.source.dashboard.weights[0].weight_kg=76,'stale',false],
  ['caller consent false',f=>f.expected.consent=false,'consent'],['source consent false',f=>f.source.consent=false,'consent'],
  ['caller consent missing',f=>delete f.expected.consent,'payload'],['source consent missing',f=>delete f.source.consent,'consent'],
  ['trainer source',f=>f.source.role='trainer','scope'],['real source',f=>f.source.synthetic_only=false,'scope'],
  ['wrong frozen contract',f=>f.source.contract='future','scope'],['source future',f=>f.source.observedAt++,'time'],
  ['source unit missing',f=>delete f.source.dashboard.unit_system,'units'],['source unit unsupported',f=>f.source.dashboard.unit_system='stone','units'],
  ['date missing',f=>delete f.source.dashboard.weights[0].log_date,'source_invalid'],['impossible day',f=>f.source.dashboard.weights[0].log_date='2026-02-31','time'],
  ['future measurement',f=>f.source.dashboard.weights[0].log_date='2099-01-01','window'],
  ['out of window',f=>f.source.dashboard.weights[0].log_date='2020-01-01','window'],
  ['naive timestamp',f=>f.source.dashboard.weights[0].updated_at='2026-09-30T12:00:00','time'],
  ['future update',f=>f.source.dashboard.weights[0].updated_at=new Date(f.source.observedAt+1).toISOString(),'time'],
  ['future microsecond',f=>f.source.dashboard.weights[0].updated_at=new Date(f.source.observedAt).toISOString().replace('.000Z','.000001Z'),'time'],
  ['zone missing',f=>delete f.source.dashboard.timezone_name,'time'],['zone wrong',f=>f.source.dashboard.timezone_name='Mars/Base','time'],
  ['today mismatch',f=>f.source.dashboard.today='2026-09-30','time'],
  ['wrong free window',f=>f.source.dashboard.history_window_days=7,'window'],
  ['wrong free start',f=>f.source.dashboard.window_start=f.source.dashboard.today,'window'],
  ['weight missing',f=>delete f.source.dashboard.weights[0].weight_kg,'source_invalid'],
  ['weight null',f=>f.source.dashboard.weights[0].weight_kg=null,'source_invalid'],['weight string',f=>f.source.dashboard.weights[0].weight_kg='75.5','source_invalid'],
  ['weight zero',f=>f.source.dashboard.weights[0].weight_kg=0,'source_invalid'],['weight precision',f=>f.source.dashboard.weights[0].weight_kg=75.555,'source_invalid'],
  ['negative length',f=>f.source.dashboard.measurements[0].waist_cm=-1,'source_invalid'],['missing nullable field',f=>delete f.source.dashboard.measurements[0].hips_cm,'source_invalid'],
  ['all null measurements',f=>A.MEASURE_FIELDS.forEach(k=>f.source.dashboard.measurements[0][k]=null),'source_invalid'],
  ['other actor embedded in row',f=>f.source.dashboard.weights[0].user_id='other','source_invalid'],
  ['archived raw table row',f=>f.source.dashboard.weights[0].status='archived','source_invalid'],
  ['unknown input unit',f=>f.source.dashboard.weights[0].weight_lb=165,'source_invalid']
])test('reject '+name+' without partial data or mutation',()=>{
  const f=fixture();change(f);if(rehash)rebind(f);reject(f,reason);
});
for(const kind of ['weights','measurements']){
  test(kind+': duplicate ID, duplicate date, and oversized list fail closed',()=>{
    const f=fixture(),rows=f.source.dashboard[kind];rows[1].id=rows[0].id;rebind(f);reject(f,'conflict');
    const g=fixture();g.source.dashboard[kind][1].log_date=g.source.dashboard[kind][0].log_date;rebind(g);reject(g,'conflict');
    const h=fixture();h.source.dashboard[kind]=Array.from({length:367},()=>copy(h.source.dashboard[kind][0]));rebind(h);reject(h,'capacity');
  });
}
for(const [field,min,max]of [['weight_kg',25,400],['waist_cm',30,250],['chest_cm',40,250],['hips_cm',40,250],['upper_arm_left_cm',10,120],['upper_arm_right_cm',10,120],['thigh_left_cm',20,150],['thigh_right_cm',20,150]])
test('existing schema bounds: '+field,()=>{
  assert.ok(schema.includes(field+' between '+min+' and '+max));
  for(const value of [min,max]){const f=fixture();f.source.dashboard[field==='weight_kg'?'weights':'measurements'][0][field]=value;rebind(f);assert.equal(read(f).ok,true);}
});
for(const [name,change]of [
  ['trainer',v=>v.role='trainer'],['history',v=>v.capabilities.registration12=true],['hosted',v=>v.hosted=true],['durable',v=>v.durable=true],
  ['missing clock',v=>delete v.state.clock],['wrong version',v=>v.version++],['real state',v=>v.state.synthetic_only=false]
])test('fixture excludes '+name,()=>{const v=copy(model.view('next3'));change(v);assert.throws(()=>F.fromView(v,{session:'server'}),/fixture_scope/);});
test('actual trainer and historical workout envelopes are excluded',()=>{
  assert.throws(()=>F.fromView(model.view('trainer'),{session:'server'}),/fixture_scope/);
  const m=M.createModel('consent'),historical=m.views('combined').find(v=>v.capabilities.registration12);
  assert.ok(historical);assert.throws(()=>F.fromView(historical,{session:'server'}),/fixture_scope/);
});
test('fixture does not accept a caller actor override or inferred session',()=>{
  const v=model.view('next3');assert.throws(()=>F.fromView(v,{session:'server',actor:'other'}),/fixture_scope/);assert.throws(()=>F.fromView(v,{}),/fixture_scope/);
  const other=F.fromView(model.view('next4'),{session:'server'});assert.notEqual(other.source.actor,v.actor);
  const own=fixture();own.expected.actor=other.source.actor;reject(own,'actor');
});
test('revoked and expired current candidate consent produces no data',()=>{
  reject(fixture('blocked'),'consent');const v=copy(model.view('next3'));v.state.consentExpires=v.state.clock;
  reject(F.fromView(v,{session:'server'}),'consent');
});
test('timestamp offsets and timezone-derived today use source time, not browser/system time',()=>{
  const f=fixture();f.source.observedAt=Date.UTC(2026,9,1,23,30);f.expected.now=f.source.observedAt;
  const d=f.source.dashboard;d.timezone_name='Europe/Amsterdam';d.today='2026-10-02';d.window_start='2026-09-03';d.window_end=d.today;
  d.weights[0].updated_at='2026-09-29T14:00:00+02:00';rebind(f);const r=read(f);assert.equal(r.ok,true);assert.equal(r.weightRows[0].updated_at,d.weights[0].updated_at);
});
test('invalid request options and unsupported units never silently default',()=>{
  const f=fixture();reject(f,'units',{...options,unitSystem:'lbs'});reject(f,'payload',{unitSystem:'metric',language:'fr'});reject(f,'payload',{unitSystem:'metric'});
});
test('hash is deterministic across object-key order and changes for row content, private content or source version',()=>{
  const f=fixture(),ordered=Object.fromEntries(Object.entries(f.source).reverse());assert.equal(A.sourceHash(ordered),A.sourceHash(f.source));
  for(const change of [s=>s.version++,s=>s.dashboard.weights[0].weight_kg++,s=>s.dashboard.weights[0].notes='changed']){const s=copy(f.source);change(s);assert.notEqual(A.sourceHash(s),A.sourceHash(f.source));}
});
test('null/missing snapshot and nonfinite numbers have safe failures',()=>{
  const f=fixture();f.source=null;reject(f,'source_missing');
  const g=fixture();g.source.dashboard.weights[0].weight_kg=NaN;reject(g,'source_invalid');
});
test('returned rows are detached and immutable input works',()=>{
  const f=fixture(),before=copy(f),freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}};freeze(f);
  const r=read(f);assert.equal(r.ok,true);r.weightRows[0].raw.weight_kg=99;r.measurementRows[0].projected.waist_cm.value=999;assert.deepEqual(f,before);
});
test('contract version, canonical units and free window match the accepted runtime',()=>{
  assert.ok(runtime.includes('const PHASE5_VERSION = "'+fixture().source.contract+'"'));assert.ok(runtime.includes('weight: "kg", length: "cm"'));assert.ok(runtime.includes('freeHistoryDays: 30'));
});
