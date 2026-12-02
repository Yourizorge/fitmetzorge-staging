'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),R=require('./registration12.cjs'),{fixtureView}=require('./registration_history_preview.cjs');
const view=()=>fixtureView('member');
test('real pure registration transitions provide two immutable revisions; details do not mutate them',()=>{
 const v=view(),before=JSON.stringify(v),first=P.historyDetail(v,1,1),second=P.historyDetail(v,2,1);
 assert.equal(first.ok,true);assert.equal(second.ok,true);assert.equal(JSON.stringify(v),before);
 assert.match(first.html,/<dd>0 kg<\/dd>/);assert.match(first.html,/<dt>RIR<\/dt><dd>0<\/dd>/);assert.match(first.html,/<dt>RPE<\/dt><dd>Missing<\/dd>/);
 assert.match(first.html,/55 kg/);assert.doesNotMatch(first.html,/66 kg/);assert.match(second.html,/66 kg/);
 assert.match(first.html,/4\/6/);assert.match(first.html,/This set is absent/);assert.match(first.html,/Disputed input/);
 assert.doesNotMatch(first.html,/<input|<form|data-action|data-preferences|data-queue/);
});
test('kg/lb remain their original source units; no conversion or inferred workout completion',()=>{
 const v=fixtureView('member2'),first=P.historyDetail(v,1,0),second=P.historyDetail(v,2,0);
 assert.equal(first.ok,true);assert.match(first.html,/<dd>0 lb<\/dd>/);assert.match(second.html,/<dd>77 lb<\/dd>/);assert.doesNotMatch(second.html,/kg/);
 assert.match(P.historyIndex(v,0),/bewijst niet dat de workout is afgerond/);
});
test('history remains readable after consent revocation; no restore/apply/write control is introduced',()=>{
 const v=fixtureView('revoked');assert.equal(v.state.consent,false);assert.equal(P.historyDetail(v,1,1).ok,true);
 assert.doesNotMatch(P.historyIndex(v,1)+P.historyDialog(v,1,1),/data-action|type="submit"|<form/);
});
for(let lang=0;lang<3;lang++)test(`language ${lang}: empty history, detail controls, missing values and source errors`,()=>{
 assert.ok(P.historyIndex(fixtureView('empty'),lang).includes(P.words.historyEmpty[lang]));assert.doesNotMatch(P.historyIndex(fixtureView('empty'),lang),/data-history-revision/);
 assert.ok(P.historyDialog(view(),1,lang).includes(P.words.historyClose[lang]));assert.ok(P.historyDetail(view(),1,lang).html.includes(P.words.historyMissing[lang]));
 const error=P.historyDetail(fixtureView('invalid'),1,lang);assert.equal(error.ok,false);assert.ok(error.html.includes(P.words.historyUnavailable[lang]));
});
for(const [name,change] of [
 ['source',v=>v.state.registrations[0].source_hash='f'.repeat(64)],['snapshot',v=>v.state.registrations[0].snapshot_id='other'],
 ['subject',v=>v.state.registrations[0].subject_id='other'],['session',v=>v.state.registrations[0].session_id='other'],
 ['workspace',v=>v.state.registrations[0].workspace_id='other'],['snapshot_hash',v=>v.state.registrations[0].snapshot_hash='f'.repeat(64)],
 ['set_source',v=>v.state.registrations[0].sets[0].subject_id='other'],['set_unit',v=>v.state.registrations[0].sets[0].load.unit='lb'],
 ['duplicate',v=>v.state.registrations[0].sets.push(v.state.registrations[0].sets[0])],['foreign_set',v=>v.state.registrations[0].sets[0].exercise_id='foreign'],
 ['invalid_value',v=>v.state.registrations[0].sets[0].reps='0'],['unknown_quality',v=>v.state.registrations[0].sets[0].quality='unknown'],
 ['duplicate_revision',v=>v.state.registrations.push(v.state.registrations[0])],['trainer',v=>v.role='trainer']
])test(`unmatched ${name} shows no historical values and never falls back to latest`,()=>{
 const v=view();change(v);const result=P.historyDetail(v,1,1);assert.equal(result.ok,false);assert.doesNotMatch(result.html,/66 kg|55 kg|data-history-set/);
});
test('missing requested version, malformed snapshot and escaped source labels fail safely',()=>{
 const v=view();assert.equal(P.historyDetail(v,9,1).ok,false);const missing=structuredClone(v);missing.state.snapshot=null;assert.equal(P.historyDetail(missing,1,1).ok,false);
 v.state.snapshot.workout_id='<img src=x onerror=alert(1)>';const html=P.historyDetail(v,1,1).html;assert.ok(html.includes('&lt;img'));assert.doesNotMatch(html,/<img|<script/);
});
// Execute the actual entry function against controlled DOM/session doubles.
// No network, browser, Auth or storage; actual browser assertions belong to Main.
function dialogHarness(){
 const nodes=new Map(),node=()=>({innerHTML:'',textContent:'',value:'',focused:false,focus(){this.focused=true;}}),dialog={isConnected:true,open:false,innerHTML:'',querySelector:s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);},showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},replaceChildren(){this.innerHTML='';for(const n of nodes.values())n.innerHTML='';}};
 const button={isConnected:true,dataset:{historyRevision:'1'},focused:false,focus(){this.focused=true;}},v=view();let epoch=1;
 const ctx=vm.createContext({current:v,views:[v],language:1,FMZPanels:P,uiSessionEpoch:()=>epoch,$:()=>dialog,t:key=>P.words[key]?.[1]||key});
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('const registrationHistoryContexts='),end=raw.indexOf("\n$('#content').addEventListener('click'",start);
 assert.ok(start>0&&end>start);vm.runInContext(raw.slice(start,end),ctx);
 ctx.bindRegistrationHistory(v,dialog);
 return {ctx,dialog,button,nodes,v,open:()=>ctx.openRegistrationHistory(button),advance:()=>{epoch++;}};
}
test('open/change/close touch only dialog and return focus; unsaved form and source remain untouched',()=>{
 const h=dialogHarness(),source=JSON.stringify(h.v),unsaved={load:'123.5',reps:'7'};h.ctx.unsaved=unsaved;h.open();assert.equal(h.dialog.open,true);assert.equal(h.nodes.get('#registration-history-title').focused,true);
 assert.match(h.nodes.get('[data-history-body]').innerHTML,/0 kg/);h.nodes.get('#history-revision-select').onchange({target:{value:'2'}});assert.match(h.nodes.get('[data-history-body]').innerHTML,/66 kg/);
 h.nodes.get('[data-history-close]').onclick();assert.equal(h.dialog.open,false);assert.equal(h.button.focused,true);assert.deepEqual(unsaved,{load:'123.5',reps:'7'});assert.equal(JSON.stringify(h.v),source);
});
for(const change of ['session','account','detached','refresh'])test(`stale ${change} cannot reopen or repaint old-account values`,()=>{
 const h=dialogHarness();h.open();const oldSelect=h.nodes.get('#history-revision-select').onchange;
 if(change==='session')h.advance();else if(change==='account'){h.ctx.current=fixtureView('member2');h.ctx.views=[h.ctx.current];}else if(change==='detached')h.dialog.isConnected=false;else{h.ctx.current=structuredClone(h.v);h.ctx.views=[h.ctx.current];}
 oldSelect({target:{value:'2'}});assert.equal(h.dialog.open,false);assert.equal(h.dialog.innerHTML,'');assert.equal(h.nodes.get('[data-history-body]').innerHTML,'');assert.equal(h.button.focused,false);
});
test('wrong-role and detached triggers cannot open a dialog',()=>{
 const h=dialogHarness();h.v.role='trainer';h.open();assert.equal(h.dialog.open,false);h.v.role='member';h.button.isConnected=false;h.open();assert.equal(h.dialog.open,false);
});
for(const change of ['actor','workspace','state','crossed_subject'])for(const stage of ['before_open','while_open'])test(`${stage}: ${change} substitution cannot reuse rendered history context`,()=>{
 const h=dialogHarness();if(stage==='while_open')h.open();const oldSelect=h.nodes.get('#history-revision-select')?.onchange;
 if(change==='actor')h.v.actor=fixtureView('member2').actor;
 else if(change==='workspace')h.v.workspace=fixtureView('member2').workspace;
 else if(change==='state')h.v.state=fixtureView('member2').state;
 else {const s=h.v.state;s.snapshot.subject_id='crossed-subject';s.draft.subject_id='crossed-subject';for(const r of s.registrations){r.subject_id='crossed-subject';for(const set of r.sets)set.subject_id='crossed-subject';}assert.equal(P.historyDetail(h.v,1,1).ok,true,'internal consistency alone is not actor authorization');}
 if(stage==='while_open')oldSelect({target:{value:'2'}});else h.open();
 assert.equal(h.dialog.open,false);assert.equal(h.dialog.innerHTML,'');assert.equal(h.button.focused,false);
});
test('real adapter Auth UUIDs are distinct from internal frozen identities; equality is not authorization',()=>{
 const v=view();assert.notEqual(v.workspace,v.state.draft.workspace_id);assert.notEqual(v.actor,v.state.snapshot.subject_id);assert.equal(P.historyDetail(v,1,1).ok,true);
 const store=fs.readFileSync(path.join(__dirname,'registration_store.py'),'utf8');
 assert.ok(store.includes("self.bindings.get(identifier(workspace))!=claims['sub']"));assert.ok(store.includes("str(row['member_id'])!=claims['sub']"));assert.ok(store.includes("'actor':claims['sub']"));
 const core=fs.readFileSync(path.join(__dirname,'../phase6e12/core.cjs'),'utf8');assert.ok(core.includes('workspace="syn-workout-workspace"'));
});
test('frozen initial registration remains empty and no fixture can enable full-day21',()=>{
 assert.equal(R.view(R.initial()).registrations.length,0);for(const name of ['member','member2','empty','invalid','revoked']){const v=fixtureView(name);assert.equal(v.capabilities.full_day21,false);assert.equal(v.state.full_day21,false);assert.equal(v.durable,false);}
});
test('candidate inventories include new pure/browser/preview sources and CI regression',()=>{
 const ci=fs.readFileSync(path.join(__dirname,'ci.py'),'utf8'),release=fs.readFileSync(path.join(__dirname,'release_train.py'),'utf8');
 for(const name of ['registration_history.test.cjs','registration_history_preview.cjs','registration_history_browser.cjs']){assert.ok(ci.includes("'"+name+"'"));assert.ok(release.includes("'"+name+"'"));assert.ok(fs.statSync(path.join(__dirname,name)).isFile());}
 assert.match(ci,/self\.command\('registration-history-regression',\['node','--test',str\(folder\/'registration_history\.test\.cjs'\)\]\)/);
});
test('preview reuses explicit no-database banner and browser reuses stable capture without force clicks',()=>{
 const {previewHtml}=require('./trainer_directory_preview.cjs'),html=previewHtml(fs.readFileSync(path.join(__dirname,'ui.html'),'utf8'));
 assert.ok(html.includes('geen database, geen opslag'));assert.ok(html.includes('no database, no saving'));assert.ok(html.includes('keine Datenbank, keine Speicherung'));assert.match(html,/#boundary\s*\{[^}]*display\s*:\s*none/);
 const browser=fs.readFileSync(path.join(__dirname,'registration_history_browser.cjs'),'utf8');assert.ok(browser.includes("{COMBOS,captureStable,captureProblem}=require('./trainer_directory_browser.cjs')"));assert.doesNotMatch(browser,/force\s*:\s*true|dispatchEvent\(|waitForTimeout\(/);
 assert.equal(typeof require('./registration_history_browser.cjs').run,'function');
});
