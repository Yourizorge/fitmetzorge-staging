'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const D=require('./domain.cjs'),W=require('./windows.cjs'),P=require('./progress_view.js'),{hash}=require('../phase6e13/engine.cjs');
function compared(route='B',change){const s=D.initial(route),b=W.example(s);if(change)change(b);b.manifest=b.rows.map(r=>({id:r.id,version:r.version,sha:hash(r)}));return D.transition(s,{action:'compare_window',data:{bundle:b}},'member');}
const view=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',capabilities:{full_day21:false},version:s.revision,state:D.view(s)});
const available=h=>a.match(h,/data-progress-status="available"/);
const blocked=h=>{a.match(h,/data-progress-status="(?:invalid|missing|access)"/);a.doesNotMatch(h,/data-progress-metric=/);};
for(const route of ['A','B'])for(const l of [0,1,2])test(route+' existing exact comparison rendered in language '+l,()=>{
 const v=view(compared(route)),before=JSON.stringify(v),h=P.render(v,l);available(h);
 for(const metric of ['sleep','recovery','nutrition','training'])a.match(h,new RegExp('data-progress-metric="'+metric+'"'));
 for(const n of [450,420,2200,2100,18,12])a.ok(h.includes(new Intl.NumberFormat(['nl','en','de'][l]).format(n)),String(n));
 a.ok(h.includes(['Verschil: laatste min eerste','Difference: last minus first','Differenz: letzte minus erste'][l]));
 a.ok(h.includes(v.state.comparison.bundleHash));a.ok(h.includes(v.state.comparison.basis));
 for(const f of v.state.comparison.facts)for(const r of f.refs)a.ok(h.includes(r.id+' · v'+r.version));
 a.equal((h.match(/<article /g)||[]).length,4);a.equal((h.match(/<li>/g)||[]).length,24);
 a.equal(JSON.stringify(v),before);a.doesNotMatch(h,/<button|<input|<form|onclick|<script/);
});
test('zero remains zero; absent version count remains missing, never zero',()=>{
 const v=view(compared('B',b=>{for(const r of b.rows)if(r.metric!=='recovery')r.value=0;}));
 v.state.progress.registrationVersions=null;v.state.progress.recoveryVersions=0;const h=P.render(v,1);available(h);
 a.match(h,/data-progress-value="previous">0 logged kcal/);a.match(h,/data-progress-value="delta">0 sets/);
 a.match(h,/data-progress-count="registrationVersions">Missing/);a.match(h,/data-progress-count="recoveryVersions">0/);
});
test('non-integer mean explicitly rounds display and retains exact fraction',()=>{
 const v=view(compared('B',b=>{b.rows.find(r=>r.metric==='sleep').value=451;}));
 const h=P.render(v,0);available(h);a.match(h,/≈ 450,33 minuten/);a.match(h,/1351 ÷ 3/);a.match(h,/\(1260 − 1351\) ÷ 3 = -91 ÷ 3/);
});
test('raw calendar dates and generated sample rows are never presented as retained comparison data',()=>{
 const v=view(compared());v.state.comparisonExample.rows[0].value=999999;v.state.comparisonExample.end=0;
 const h=P.render(v,1);available(h);a.doesNotMatch(h,/999999|1970-01-01/);a.match(h,/no dates are inferred/);
});
test('domain correction retires visible facts but preserves comparison history',()=>{
 let s=compared();const old=JSON.stringify(s.comparisonHistory),r=s.recovery.rows.at(-1);
 s=D.transition(s,{action:'recovery',data:{id:r.id,version:r.version,value:7}},'member');
 blocked(P.render(view(s)));a.equal(JSON.stringify(s.comparisonHistory),old);a.match(P.render(view(s)),/meerdaags venster ontbreekt/);
});
test('health signal does not hide permitted facts or imply medical clearance',()=>{
 let s=D.initial('B');s=D.transition(s,{action:'health',data:{value:'current'}},'member');s=D.transition(s,{action:'compare_window',data:{bundle:W.example(s)}},'member');
 const h=P.render(view(s),1);available(h);a.match(h,/does not.*clearance to train/);a.equal(s.healthLatch,true);a.equal(s.review,null);
});
for(const l of [0,1,2])test('no comparison explains missing source in language '+l,()=>{
 const v=view(D.initial('B')),h=P.render(v,l);blocked(h);
 a.ok(h.includes(['Geen actuele volledige','No current complete','Keine aktuelle vollständige'][l]));
 a.doesNotMatch(h,/data-progress-value=/);
});
for(const reason of ['comparison_expired','comparison_incomplete','comparison_incomparable','comparison_binding','comparison_manifest'])test('closed missing reason '+reason,()=>{
 const v=view(D.initial('B'));v.state.reason=reason;const h=P.render(v,1);blocked(h);a.doesNotMatch(h,new RegExp('>'+reason+'<'));
});
for(const [name,mutate]of Object.entries({
 trainer:v=>v.role='trainer',noActor:v=>v.actor=null,noWorkspace:v=>v.workspace=null,consent:v=>v.state.consent=false,registration:v=>v.capabilities.registration12=true,day21:v=>v.capabilities.full_day21=true
}))test('access scope '+name+' exposes no facts, source ids or version counts',()=>{
 const v=view(compared());mutate(v);const h=P.render(v,1);blocked(h);a.doesNotMatch(h,/syn-window|data-progress-count|[a-f0-9]{64}/);
});
function altered(change){const v=view(compared());change(v.state.comparison,v);v.state.facts=structuredClone(v.state.comparison.facts);v.state.comparisonHistory[v.state.comparisonHistory.length-1]=structuredClone(v.state.comparison);v.state.progress.comparison=structuredClone(v.state.comparison);return v;}
for(const [name,mutate]of Object.entries({
 nullSum:c=>c.facts[0].previous.sum=null,zeroDivisor:c=>c.facts[0].previous.divisor=0,wrongAggregation:c=>c.facts[3].previous.divisor=3,
 arithmetic:c=>c.facts[0].delta.numerator++,unit:c=>c.facts[0].unit='hours',unsafeInteger:c=>c.facts[0].previous.sum=Number.MAX_SAFE_INTEGER+1,
 missingMetric:c=>c.facts.pop(),duplicateMetric:c=>c.facts[1]=structuredClone(c.facts[0]),unknownMetric:c=>c.facts[0].metric='fitness',
 missingRef:c=>c.facts[0].refs.pop(),duplicateRef:c=>c.facts[1].refs[0]=structuredClone(c.facts[0].refs[0]),badVersion:c=>c.facts[0].refs[0].version=null,
 boolRevision:c=>c.revision=true,badHash:c=>c.bundleHash='bad',physical:c=>c.physical_advice_authorized=true,automatic:c=>c.automatic_actions_allowed=true,
 sourceTruth:c=>c.sourceTruth='authenticated',extraField:c=>c.extra='unknown',basis:c=>c.basis='0'.repeat(64),
 currentPlan:(c,v)=>v.state.active.version++,missingBasis:(c,v)=>delete v.state.comparisonExample
}))test('malformed/inconsistent '+name+' blocks complete comparison rather than partial numbers',()=>blocked(P.render(altered(mutate),1)));
for(const key of ['facts','comparisonHistory','progress'])test('mismatched '+key+' projection cannot claim current comparison',()=>{const v=view(compared());if(key==='facts')v.state.facts=[];else if(key==='comparisonHistory')v.state.comparisonHistory=[];else v.state.progress.comparison=null;blocked(P.render(v));});
test('unsafe strings do not create markup or escape an unavailable reason',()=>{
 const v=altered(c=>c.facts[0].refs[0].id='syn-\"><img src=x onerror=alert(1)>');const h=P.render(v);blocked(h);a.doesNotMatch(h,/<img|onerror/);
 const missing=view(D.initial('B'));missing.state.reason='<script>bad()</script>';missing.state.unresolvedComparisons=[{metric:'training',reason:'<img src=x>'}];const m=P.render(missing);blocked(m);a.doesNotMatch(m,/<script|<img/);
});
test('browser export renders without DOM, storage, network or module dependencies',()=>{
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(__dirname+'/progress_view.js','utf8'),context);
 const v=view(compared());available(context.FMZProgressView.render(v,2));a.equal(Object.isFrozen(context.FMZProgressView),true);
});
test('null view and unsupported language fail safely',()=>{blocked(P.render(null));available(P.render(view(compared()),'unsafe'));});
