'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),{createModel}=require('./meal_moment_preview.cjs');
const seed=createModel('workout'),view=()=>structuredClone(seed.views('workout1')[1]);
const ui=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),start=ui.indexOf('function workoutFinishInputs('),end=ui.indexOf('\nfunction openConsentReview(',start);
function harness(){
 const v=view(),inputs=P.finishSource(v).expected.map(row=>({...row})),calls=[],messages=[],nodes=new Map();let epoch=1,live=null;
 const node=()=>({disabled:false,textContent:'',focus(){this.focused=true;}}),trigger={isConnected:true,focus(){this.focused=true;}};
 const form={querySelector(selector){const [,key,n]=/name="(load|reps|rir|rpe|done)(\d+)"/.exec(selector),row=inputs[Number(n)];return {value:row[key]===null?'':String(row[key]),checked:row.done,validity:{valid:row[key]!=='invalid'}};}};
 const dialog={isConnected:false,open:false,setAttribute(){},querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);},showModal(){this.open=true;},close(){this.open=false;this.onclose?.();},remove(){this.isConnected=false;live=null;},set innerHTML(html){this.markup=html;this.querySelector('[data-finish-confirm]').disabled=/data-finish-confirm disabled/.test(html);}};
 const ctx=vm.createContext({current:v,views:[v],busy:false,authInFlight:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>epoch,$:s=>s==='[data-registration12]'?form:s==='#content'?{append(d){d.isConnected=true;live=d;}}:live,document:{createElement:()=>dialog},act:async(...a)=>{calls.push(a);return 'rejected';},message:m=>messages.push(m)});
 assert.ok(start>0&&end>start);vm.runInContext(ui.slice(start,end),ctx);
 return {v,ctx,dialog,inputs,trigger,calls,messages,nodes,open:()=>ctx.openWorkoutFinish(trigger),confirm:()=>nodes.get('[data-finish-confirm]'),back:()=>nodes.get('[data-finish-back]'),advance:()=>++epoch};
}
test('real registration source counts saved marked sets, not assumed complete training',()=>{
 const s=P.finishSource(view());assert.equal(s.saved,1);assert.equal(s.total,6);assert.equal(s.canFinish,true);assert.equal(s.expected[0].load,0);assert.equal(s.expected[0].rir,0);assert.equal(s.expected[0].rpe,null);
});
for(const key of ['load','reps','rir','rpe','done'])test('unsaved '+key+' prevents dispatch and retains input on return',async()=>{
 const h=harness();h.inputs[0][key]=key==='done'?false:key==='rpe'?0:null;const raw=JSON.stringify(h.inputs);h.open();assert.equal(h.confirm().disabled,true);await h.confirm().onclick();h.back().onclick();assert.equal(JSON.stringify(h.inputs),raw);assert.equal(h.calls.length,0);assert.equal(h.trigger.focused,true);
});
test('invalid input and missing values do not equal an empty or zero stored value',()=>{
 const source=P.finishSource(view());for(const value of [undefined,NaN,'0','invalid']){const input=structuredClone(source.expected);input[0].load=value;assert.equal(P.finishInputsMatch(source,input),false);}assert.equal(P.finishInputsMatch(source,source.expected),true);
 const h=harness();h.inputs[0].load='invalid';h.open();assert.equal(h.confirm().disabled,true);
});
test('open/cancel and native Escape never save or finish',()=>{const h=harness();h.open();assert.equal(h.confirm().disabled,false);let blocked=false;h.dialog.oncancel({preventDefault(){blocked=true;}});assert.equal(blocked,false);h.back().onclick();assert.equal(h.calls.length,0);assert.equal(h.trigger.focused,true);});
test('last moment edit is rechecked before sending',async()=>{const h=harness();h.open();h.inputs[0].rir=3;await h.confirm().onclick();assert.equal(h.calls.length,0);assert.equal(h.confirm().disabled,true);assert.equal(h.inputs[0].rir,3);});
for(const field of ['actor','workspace','version','epoch','snapshot','role'])test('changed '+field+' cannot use old finish review',async()=>{
 const h=harness();h.open();if(field==='epoch')h.advance();else if(field==='snapshot')h.v.state.snapshot.id='changed';else if(field==='version')h.v.version++;else h.v[field]='changed';await h.confirm().onclick();assert.equal(h.calls.length,0);
});
for(const action of ['edit','finish12'])test('pending '+action+' retains exact old request and cannot send a new one',async()=>{const h=harness(),pending={request:{action},request_id:'unchanged'};h.ctx.pendingRequest=pending;h.open();await h.confirm().onclick();assert.equal(h.ctx.pendingRequest,pending);assert.equal(h.calls.length,0);});
for(const outcome of ['rejected','uncertain','committed_unread',undefined])test('outcome '+outcome+' is not a false confirmed closure',async()=>{
 const h=harness();h.ctx.act=async()=>outcome;h.open();await h.confirm().onclick();assert.equal(h.messages.length,0);assert.equal(h.confirm().disabled,outcome!=='rejected');assert.equal(h.inputs[0].load,0);
});
test('double submit and Escape while sending create one action only',async()=>{const h=harness();let release;h.ctx.act=async action=>{h.calls.push(action);return new Promise(r=>release=r);};h.open();const pending=h.confirm().onclick();await h.confirm().onclick();let blocked=false;h.dialog.oncancel({preventDefault(){blocked=true;}});assert.equal(blocked,true);assert.equal(h.back().disabled,true);release('rejected');await pending;assert.deepEqual(h.calls,['finish12']);assert.equal(h.back().disabled,false);});
test('undefined rejection remains unknown',async()=>{const h=harness();h.ctx.act=()=>Promise.reject(undefined);h.open();await h.confirm().onclick();assert.equal(h.messages.length,0);assert.equal(h.nodes.get('[data-finish-status]').textContent,P.finishWords.uncertain[0]);});
for(const mode of ['logout','accountswitch','lostresponse'])test('late '+mode+' cannot announce completion or refocus old account',async()=>{
 const h=harness();let release;h.ctx.act=()=>new Promise(r=>release=r);h.open();const pending=h.confirm().onclick();h.advance();h.ctx.current=mode==='logout'?null:{...view(),actor:'next'};h.ctx.views=h.ctx.current?[h.ctx.current]:[];h.dialog.remove();release(mode==='lostresponse'?'uncertain':'confirmed');await pending;assert.equal(h.messages.length,0);assert.notEqual(h.trigger.focused,true);
});
for(const mutation of [v=>delete v.state.session12,v=>delete v.state.snapshot,v=>delete v.state.source,v=>delete v.state.registrations,v=>v.state.registrations[0].snapshot_hash='wrong',v=>v.capabilities.full_day21=true,v=>v.state.consent=false,v=>v.role='trainer'])test('missing/incompatible metadata cannot produce finish eligibility',()=>{const v=view();mutation(v);assert.equal(P.finishSource(v),null);});
test('empty record cannot finish; actual start/save/finish transitions preserve original sets',async()=>{
 const m=createModel('workout'),name='emptyworkout1',v=m.views(name)[1];assert.equal(P.finishSource(v).canFinish,false);
 const send=(action,data={})=>{const current=m.views(name)[1];return m.execute(name,{workspace:current.workspace,version:current.version,request_id:require('node:crypto').randomUUID(),request:{action,data}});};
 assert.throws(()=>send('finish12'),/missing/);const input=structuredClone(v.state.draft);input.sets[0].completed=true;input.sets[0].load.value=0;input.sets[0].reps=0;input.sets[0].rir=0;input.sets[0].rpe=null;send('register12',{input});
 const before=m.views(name)[1],binding=P.finishBinding(before,1);send('finish12');const after=m.views(name)[1];assert.equal(await P.finishConfirmed(binding,after,1),true);assert.deepEqual(after.state.registrations,before.state.registrations);assert.equal(P.finishSource(after).canFinish,false);assert.throws(()=>send('finish12'),/workout_not_started/);
 send('start12');assert.equal(P.finishSource(m.views(name)[1]).already,true);assert.throws(()=>send('finish12'),/workout_already_finished/);
});
test('real server-shaped closure must match source/version/snapshot/counts/history',async()=>{
 const m=createModel('workout'),v=m.views('workout1')[1],b=P.finishBinding(v,7);m.execute('workout1',{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'finish12',data:{}}});const after=m.views('workout1')[1];assert.equal(await P.finishConfirmed(b,after,7),true);
 const changes=[v=>v.actor='other',v=>v.workspace='other',v=>v.version++,v=>v.state.session12.closures.pop(),v=>v.state.session12.closures[0].completed++,v=>v.state.session12.closures[0].source='other',v=>delete v.state.session12.closures[0].snapshot_hash,v=>delete v.state.session12.closures[0].registration_hash,v=>v.state.session12.closures[0].physical_advice_authorized=true,v=>v.state.registrations[0].sets[0].reps++];
 for(const change of changes){const wrong=structuredClone(after);change(wrong);assert.equal(await P.finishConfirmed(b,wrong,7),false);}assert.equal(await P.finishConfirmed(b,after,8),false);
});
test('valid hexadecimal but wrong registration hash is rejected using actual shared WebCrypto hash',async()=>{
 const m=createModel('workout'),v=m.views('workout1')[1],binding=P.finishBinding(v,1),queue=require('./draft_queue.js'),F=require('../phase6e12/core.cjs');
 assert.equal(await queue.fingerprint(v.state.registrations.at(-1)),F.hash(v.state.registrations.at(-1)));
 m.execute('workout1',{workspace:v.workspace,version:v.version,request_id:require('node:crypto').randomUUID(),request:{action:'finish12',data:{}}});const after=m.views('workout1')[1];after.state.session12.closures[0].registration_hash='a'.repeat(64);assert.equal(await P.finishConfirmed(binding,after,1),false);
});
test('actual UI only announces matching original closure; late digest cannot announce for another session',async()=>{
 const m=createModel('workout'),before=m.views('workout1')[1];m.execute('workout1',{workspace:before.workspace,version:before.version,request_id:require('node:crypto').randomUUID(),request:{action:'finish12',data:{}}});const after=m.views('workout1')[1];
 const h=harness();h.ctx.act=async()=>{h.ctx.current=structuredClone(after);h.ctx.views=[h.ctx.current];h.dialog.remove();return 'confirmed';};h.open();await h.confirm().onclick();assert.deepEqual(h.messages,[P.finishWords.confirmed[0]]);
 const late=harness(),queue=require('./draft_queue.js'),original=queue.fingerprint;let release,entered;const started=new Promise(resolve=>entered=resolve);
 queue.fingerprint=async input=>{entered();await new Promise(resolve=>release=resolve);return original(input);};
 try{late.ctx.act=async()=>{late.ctx.current=structuredClone(after);late.ctx.views=[late.ctx.current];late.dialog.remove();return 'confirmed';};late.open();const pending=late.confirm().onclick();await started;late.advance();late.ctx.current={...view(),actor:'next'};late.ctx.views=[late.ctx.current];release();await pending;assert.equal(late.messages.length,0);}finally{queue.fingerprint=original;}
});
for(const language of [0,1,2])test('complete localized review '+language+' includes partial/unsaved boundaries and escaped workspace',()=>{
 const v=view();v.workspace='<img>';const html=P.finishDialog(v,language,true);for(const key of ['scope','partial','dirty','back','send'])assert.ok(html.includes(P.finishWords[key][language]));assert.doesNotMatch(html,/<img|<form|type="submit"/);assert.match(html,/data-finish-confirm disabled/);
});
test('preview retains original roles, rejects other owner and 21 actions',()=>{
 const m=createModel('workout'),a=m.views('workout1')[1],b=m.views('workout2')[1];assert.notEqual(a.workspace,b.workspace);assert.notEqual(a.actor,b.actor);assert.equal(m.views('trainer').length,1);assert.equal(m.view('trainer').role,'trainer');assert.equal(m.view('routea').state.route,'A');
 const body={workspace:a.workspace,version:a.version,request_id:require('node:crypto').randomUUID(),request:{action:'finish12',data:{}}};assert.throws(()=>m.execute('workout2',body),/fixture_request/);for(const action of ['record','finish_workout','finish_day'])assert.throws(()=>m.execute('workout1',{...body,request:{action,data:{}}}),/fixture_scope/);
});
test('existing journey finish uses review while source inventories include targeted browser/test',()=>{
 assert.ok(ui.includes("if(a==='finish12'){openWorkoutFinish(b);return;}"));for(const name of ['ci.py','release_train.py']){const raw=fs.readFileSync(path.join(__dirname,name),'utf8');for(const file of ['workout_finish.test.cjs','workout_finish_browser.cjs'])assert.ok(raw.includes("'"+file+"'"));}
 const browser=fs.readFileSync(path.join(__dirname,'workout_finish_browser.cjs'),'utf8');assert.ok(browser.includes('getBoundingClientRect'));assert.ok(browser.includes('captureStable'));assert.doesNotMatch(browser,/force\s*:\s*true|waitForTimeout\(|dispatchEvent\(/);
});
