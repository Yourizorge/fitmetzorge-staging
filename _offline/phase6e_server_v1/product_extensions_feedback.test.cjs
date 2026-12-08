'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync(require('node:path').join(__dirname,'product_extensions_ui.js'),'utf8');
function harness({outcome='confirmed',failure=null,hashFailure=false,finish=true,mutate=()=>{},badgeReceipt=null}={}){
 const calls=[],view={actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:1,state:{consent:true}};
 const c={current:null,views:[],document:{},tab:'training',language:0,uiSessionEpoch:()=>0,
  crypto:require('node:crypto').webcrypto,csrf:'fixture',fetch:async()=>({ok:true,json:async()=>badgeReceipt||{}}),
  $:()=>({hidden:false}),render:()=>{},lockQueueSession:()=>{c.current=null;},
  FMZRewardFeedback:{create:()=>({setContext:x=>calls.push(['context',x]),notify:x=>calls.push(['notify',x]),notifyBadge:x=>calls.push(['badge',x]),clear:()=>calls.push(['clear']),dismiss:()=>calls.push(['dismiss'])})},
  FMZDraftQueue:{fingerprint:async()=>{if(hashFailure)throw Error('optional_feedback_failure');return 'a'.repeat(64);}},
  FMZPanels:{finishBinding:()=>({}),finishConfirmed:async()=>finish},
  submitRequest:async()=>{if(failure)throw failure;c.current={...view,version:2,state:{...view.state}};mutate(c.current);c.views=[c.current];return outcome;}};
 vm.createContext(c);vm.runInContext(code,c);c.current=view;c.views=[view];
 return {c,calls,payload:{workspace:view.workspace,version:1,request_id:'synthetic-request-1',request:{action:'apply',data:{}}}};
}
test('only exact confirmed own source yields optional feedback; no language in receipt',async()=>{
 const {c,calls,payload}=harness();assert.equal(await c.submitRequest(payload),'confirmed');
 const n=calls.find(x=>x[0]==='notify')[1];assert.equal(n.action,'applied');assert.equal(n.version,2);assert.equal(n.receiptId,payload.request_id);assert.equal(Object.hasOwn(n,'language'),false);
});
test('uncertain, unverified, rejected and lost-auth results never congratulate',async()=>{
 for(const outcome of ['uncertain','unverified','rejected','committed_unread','auth','stale']){const h=harness({outcome});assert.equal(await h.c.submitRequest(h.payload),outcome);assert.equal(h.calls.some(x=>x[0]==='notify'),false);}
});
test('original submission failure is not replaced; optional fingerprint failure cannot undo confirmed result',async()=>{
 const failure=Error('original');let h=harness({failure});await assert.rejects(h.c.submitRequest(h.payload),e=>e===failure);
 h=harness({hashFailure:true});assert.equal(await h.c.submitRequest(h.payload),'confirmed');assert.equal(h.calls.some(x=>x[0]==='notify'),false);assert.equal(h.calls.at(-1)[0],'clear');
});
test('wrong actor/workspace/version and revoked consent cannot generate reward',async()=>{
 for(const mutate of [v=>v.actor='other',v=>v.workspace='other',v=>v.version=3,v=>v.state.consent=false]){const h=harness({mutate});await h.c.submitRequest(h.payload);assert.equal(h.calls.some(x=>x[0]==='notify'),false);}
});
test('workout requires independent finish readback, unrelated proposals get no applied message',async()=>{
 let h=harness({finish:false});h.payload.request.action='finish12';await h.c.submitRequest(h.payload);assert.equal(h.calls.some(x=>x[0]==='notify'),false);
 h=harness();h.payload.request.action='confirm';await h.c.submitRequest(h.payload);assert.equal(h.calls.some(x=>x[0]==='notify'),false);
});
test('session lock clears all pending feedback',()=>{const h=harness();h.c.lockQueueSession();assert.equal(h.c.current,null);assert.equal(h.calls.at(-1)[0],'clear');});

test('new badge requires exact actor/workspace/version/request receipt and replaces ordinary feedback',async()=>{
 const receipt={synthetic_only:true,actor:'synthetic-member',workspace:'synthetic-workspace',version:2,requestId:'synthetic-request-1',badgeIds:['workouts:1']};
 let h=harness({badgeReceipt:receipt});h.payload.request.action='finish12';await h.c.submitRequest(h.payload);
 assert.equal(h.calls.filter(x=>x[0]==='badge').length,1);assert.equal(h.calls.some(x=>x[0]==='notify'),false);
 assert.equal(h.calls.find(x=>x[0]==='badge')[1].badgeId,'workouts:1');
 for(const change of [{actor:'other'},{workspace:'other'},{version:1},{requestId:'old'},{synthetic_only:false},{badgeIds:[]}]){
  h=harness({badgeReceipt:{...receipt,...change}});h.payload.request.action='finish12';await h.c.submitRequest(h.payload);
  assert.equal(h.calls.some(x=>x[0]==='badge'),false);assert.equal(h.calls.find(x=>x[0]==='notify')[1].action,'workout_finished');
 }
});
test('render synchronously hides previous feedback even while new fingerprint never settles',()=>{
 const h=harness();h.c.FMZDraftQueue.fingerprint=()=>new Promise(()=>{});h.c.render();
 assert.deepEqual(h.calls.map(x=>x[0]),['dismiss']);
});
