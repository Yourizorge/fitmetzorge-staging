'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),{fixtureView}=require('./registration_history_preview.cjs');
const view=()=>fixtureView('member'),count=html=>(html.match(/data-history-set>/g)||[]).length;

for(const language of [0,1,2]){
 test(`exercise history ${language}: exact saved sets, original units, zero and missing`,()=>{
  const v=view(),raw=JSON.stringify(v),result=P.historyDetail(v,1,language,'syn-squat');
  assert.equal(result.ok,true);assert.equal(count(result.html),2);assert.match(result.html,/1\/2/);
  assert.match(result.html,/<dd>0 kg<\/dd>/);assert.ok(result.html.includes(P.words.historyMissing[language]));
  assert.match(result.html,/55 kg/);assert.doesNotMatch(result.html,/66 kg|data-action|<input|<form/);
  assert.equal(JSON.stringify(v),raw);
 });
 test(`exercise history ${language}: filter and revision preserve missing/disputed distinctions`,()=>{
  const v=view(),row=P.historyDetail(v,1,language,'syn-row'),press=P.historyDetail(v,1,language,'syn-press');
  assert.equal(row.ok,true);assert.ok(row.html.includes(P.words.historyDisputed[language]));
  assert.equal(press.ok,true);assert.ok(press.html.includes(P.words.historyAbsent[language]));assert.equal(count(press.html),2);
  assert.match(P.historyDetail(v,2,language,'syn-squat').html,/66 kg/);
  assert.equal(count(P.historyDetail(v,2,language).html),6);
 });
 test(`exercise history ${language}: one canonical choice, accessible read-only shortcut`,()=>{
  const v=view(),choices=P.historyExercises(v,language);assert.equal(choices.length,3);
  assert.deepEqual(choices.map(x=>x.id),['syn-squat','syn-row','syn-press']);
  const html=P.historyExerciseButton(v,'syn-squat',language),dialog=P.historyDialog(v,2,language,'syn-squat');
  assert.ok(html.includes(P.words.historyExerciseOpen[language]));assert.match(html,/type="button"/);assert.match(html,/aria-haspopup="dialog"/);
  assert.doesNotMatch(html,/data-action|data-history-revision|disabled/);
  assert.match(dialog,/value="syn-squat" selected/);assert.ok(dialog.includes(P.words.historyAllExercises[language]));
 });
}
test('filter does not validate only the visible subset',()=>{
 const v=view();v.state.registrations[0].sets.find(x=>x.exercise_id==='syn-row').subject_id='foreign';
 const detail=P.historyDetail(v,1,1,'syn-squat');assert.equal(detail.ok,false);assert.equal(count(detail.html),0);
});
test('unknown, empty and malformed exercise selections cannot silently show all/latest',()=>{
 for(const selection of ['foreign','',0,{},['syn-squat']])assert.equal(P.historyDetail(view(),1,1,selection).ok,false);
 assert.equal(P.historyDetail(view(),999,1,'syn-squat').ok,false);
 assert.equal(P.historyExerciseButton(view(),'foreign',1),'');
});
test('empty or invalid history has no shortcut or invented data',()=>{
 const v=fixtureView('empty');assert.equal(P.historyExerciseButton(v,'syn-squat',1),'');
 assert.equal(P.historyDetail(v,1,1,'syn-squat').ok,false);
 const invalid=fixtureView('invalid');assert.equal(P.historyDetail(invalid,1,1,'syn-squat').ok,false);
});
test('historical units and consent behavior stay source-owned',()=>{
 const v=fixtureView('member2');assert.match(P.historyDetail(v,2,1,'syn-squat').html,/77 lb/);
 assert.doesNotMatch(P.historyDetail(v,2,1,'syn-squat').html,/kg/);
 const revoked=fixtureView('revoked');assert.equal(P.historyDetail(revoked,1,1,'syn-squat').ok,true);
 assert.match(P.historyExerciseButton(revoked,'syn-squat',1),/type="button"/);
 v.role='trainer';assert.equal(P.historyExerciseButton(v,'syn-squat',1),'');assert.equal(P.historyDetail(v,1,1,'syn-squat').ok,false);
});
test('exercise IDs and labels are escaped in both options and shortcuts',()=>{
 const v=view(),id='"><img src=x onerror=alert(1)>';
 v.state.snapshot.exercises[0].exercise_id=id;
 for(const r of v.state.registrations)for(const set of r.sets)if(set.exercise_id==='syn-squat')set.exercise_id=id;
 for(const html of [P.historyExerciseButton(v,id,1),P.historyDialog(v,1,1,id),P.historyDetail(v,1,1,id).html]){
  assert.doesNotMatch(html,/<img|<script/);assert.match(html,/&lt;img/);
 }
});

// Execute the actual host functions. DOM doubles cannot prove browser behavior.
function host(){
 const nodes=new Map(),node=()=>({innerHTML:'',textContent:'',focus(){this.focused=true;}});
 const dialog={isConnected:true,open:false,querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);},
  showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},replaceChildren(){this.innerHTML='';for(const n of nodes.values())n.innerHTML='';}};
 const button={isConnected:true,dataset:{historyExercise:'syn-squat'},focus(){this.focused=true;}},v=view();let epoch=3;
 const context=vm.createContext({current:v,views:[v],language:1,FMZPanels:P,uiSessionEpoch:()=>epoch,$:()=>dialog,t:k=>P.words[k]?.[1]||k});
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=raw.indexOf('const registrationHistoryContexts='),end=raw.indexOf("\n$('#content').addEventListener('click'",start);
 vm.runInContext(raw.slice(start,end),context);context.bindRegistrationHistory(v,dialog);
 return {v,context,dialog,button,nodes,open:()=>context.openRegistrationHistory(button),advance:()=>epoch++};
}
test('shortcut opens greatest saved revision, not array order, and retains exercise on revision change',()=>{
 const h=host();h.v.state.registrations.reverse();h.context.bindRegistrationHistory(h.v,h.dialog);h.open();
 assert.match(h.nodes.get('[data-history-body]').innerHTML,/66 kg/);assert.equal(count(h.nodes.get('[data-history-body]').innerHTML),2);
 h.nodes.get('#history-revision-select').onchange({target:{value:'1'}});
 assert.match(h.nodes.get('[data-history-body]').innerHTML,/0 kg/);assert.equal(count(h.nodes.get('[data-history-body]').innerHTML),2);
 h.nodes.get('#history-exercise-select').onchange({target:{value:''}});assert.equal(count(h.nodes.get('[data-history-body]').innerHTML),6);
 h.nodes.get('[data-history-close]').onclick();assert.equal(h.dialog.open,false);assert.equal(h.button.focused,true);
});
for(const changed of ['actor','workspace','session','revision','source','detached'])test(`exercise selector rejects stale ${changed} without exposing another source`,()=>{
 const h=host();h.open();const change=h.nodes.get('#history-exercise-select').onchange;
 if(changed==='session')h.advance();else if(changed==='detached')h.dialog.isConnected=false;
 else if(changed==='source')h.v.state.source='a'.repeat(64);
 else if(changed==='revision')h.v.state.revision++;
 else h.v[changed]='other';
 change({target:{value:'syn-row'}});assert.equal(h.dialog.open,false);assert.equal(h.nodes.get('[data-history-body]').innerHTML,'');assert.equal(h.button.focused,undefined);
});
