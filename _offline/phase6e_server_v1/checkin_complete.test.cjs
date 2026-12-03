'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const P=require('./panels.js'),D=require('./domain.cjs'),source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8'),queue=fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8');
const initial=D.initial('B'),row=initial.recovery.rows.at(-1),saved=D.transition(initial,{action:'recovery',data:{id:row.id,version:row.version,value:7}},'member');
const view=(s=saved)=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),capabilities:{full_day21:false}});
function completed(){const v=view(),b=P.checkinBinding(v,4),s=D.transition(saved,{action:'complete',data:{}},'member');return {v,b,s,after:view(s)};}
test('actual frozen complete transition matches exact record and leaves all physical/registration data intact',async()=>{const {v,b,after}=completed();assert.equal(await P.checkinConfirmed(b,after,4),true);for(const k of ['active','history','records','recovery','recoveryHistory','healthLatch'])assert.deepEqual(after.state[k],v.state[k]);assert.deepEqual(after.state.completion,b.expected);assert.equal(P.checkinBinding(after,4).done,true);});
test('existing domain duplicate completion makes no new revision',()=>{const {s}=completed();assert.deepEqual(D.transition(s,{action:'complete',data:{}},'member'),s);});
test('changed saved row needs its own completion; old completion does not cover it',async()=>{const first=completed(),row=first.s.recovery.rows.at(-1),newer=D.transition(first.s,{action:'recovery',data:{id:row.id,version:row.version,value:8}},'member'),v=view(newer),b=P.checkinBinding(v,4);assert.equal(b.done,false);assert.ok(P.checkinPanel(v,1).includes(P.checkinWords.changedRow[1]));assert.equal(await P.checkinConfirmed(b,view(D.transition(newer,{action:'complete',data:{}},'member')),4),true);});
test('complete does not invent full registration coverage or medical clearance',async()=>{const first=saved.recovery.rows[0],partial=D.transition(saved,{action:'recovery',data:{id:first.id,version:first.version,value:null}},'member'),before=view(partial),partialBinding=P.checkinBinding(before,4),s=D.transition(partial,{action:'complete',data:{}},'member'),after=view(s);assert.ok(s.recovery.rows.some(r=>r.value===null));assert.equal(await P.checkinConfirmed(partialBinding,after,4),true);assert.equal(P.checkinBinding(after,4).done,true);const health=D.transition(saved,{action:'health',data:{value:'current'}},'member'),b=P.checkinBinding(view(health),4),closed=D.transition(health,{action:'complete',data:{}},'member');assert.equal(await P.checkinConfirmed(b,view(closed),4),true);assert.equal(closed.healthLatch,true);assert.equal(closed.review,null);});
for(const [name,mutate]of Object.entries({
 missing:v=>v.state.recovery.rows.at(-1).value=null,empty:v=>v.state.recovery.rows=[],malformedDay:v=>v.state.recovery.rows.at(-1).day=Number.MAX_SAFE_INTEGER,
 consent:v=>v.state.consent=false,trainer:v=>v.role='trainer',day21:v=>v.capabilities.full_day21=true,registration:v=>v.capabilities.registration12=true,
 expired:v=>v.state.clock=v.state.pair.nutrition.expires,missingExpiry:v=>delete v.state.pair.link.expires,missingAgenda:v=>delete v.state.recovery.agenda.checkin,
 duplicateRow:v=>v.state.recovery.rows.push(structuredClone(v.state.recovery.rows.at(-1))),
 wrongSameVersion:v=>v.state.completion={id:'wrong',record:'wrong',version:v.state.recovery.rows.at(-1).version}
}))test('unavailable '+name+' gives no completion binding',()=>{const v=view();mutate(v);assert.equal(P.checkinBinding(v,4),null);});
for(const [name,mutate]of Object.entries({
 actor:v=>v.actor='other',workspace:v=>v.workspace='other',version:v=>v.version++,consent:v=>v.state.consent=false,
 completionId:v=>v.state.completion.id='wrong',completionRow:v=>v.state.completion.record='wrong',completionVersion:v=>v.state.completion.version++,completionMissing:v=>v.state.completion=null,
 active:v=>v.state.active.version++,history:v=>v.state.history.push({}),record:v=>v.state.records[0].revision++,recovery:v=>v.state.recovery.rows.at(-1).value=8,
 health:v=>v.state.healthLatch=true,unknown:v=>v.state.unrequested=true,reviewMember:v=>v.state.review.member=true,reviewTrainer:v=>v.state.review.trainer=true,
 source:v=>v.state.review.source='old',sourceRevision:v=>v.state.sourceRevision--,reviewBase:v=>v.state.review.base++,cadence:v=>v.state.review.target.cadence.at='99:99',
 training:v=>v.state.review.target.training.sessions[0].day='sun',audit:v=>v.state.audit.at(-1).action='apply'
}))test('readback cannot confirm altered '+name,async()=>{const {after,b}=completed();mutate(after);assert.equal(await P.checkinConfirmed(b,after,4),false);});
test('no original binding, old epoch or HTTP success alone never confirms',async()=>{const {v,b,after}=completed();assert.equal(await P.checkinConfirmed(null,after,4),false);assert.equal(await P.checkinConfirmed(b,after,5),false);assert.equal(await P.checkinConfirmed(b,v,4),false);});
for(const language of [0,1,2])test('localized saved source/status/boundary in language '+language,()=>{const {v,b,after}=completed(),html=P.checkinDialog(b,language,false);for(const key of ['title','boundary','date','value','version','confirm','cancel'])assert.ok(html.includes(P.checkinWords[key][language]),key);assert.ok(html.includes(b.row.id));assert.ok(html.includes('7'));assert.ok(P.checkinPanel(view(initial),language).includes(P.checkinWords.missing[language]));assert.ok(P.checkinPanel(after,language).includes(P.checkinWords.done[language]));assert.ok(P.checkinPanel(v,language).includes('data-action="complete"'));});
function harness(){
 const v=view(),nodes=new Map(),calls=[],trigger={isConnected:true,focus(){this.focused=true;}};let epoch=4,dialog,fields=[];
 const node=k=>{if(!nodes.has(k))nodes.set(k,{disabled:false,textContent:'',focus(){this.focused=true;}});return nodes.get(k);};
 const ctx=vm.createContext({current:v,views:[v],busy:false,authInFlight:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>epoch,navigationEdits:()=>({fields,meal:false}),act:async(...a)=>calls.push(a),submitRequest:async p=>calls.push(p),$:k=>k==='#content'?{append(){}}:k==='#checkin-complete-dialog'&&dialog?.isConnected?dialog:null,document:{createElement(){dialog={isConnected:true,innerHTML:'',setAttribute(){},querySelector:node,showModal(){},close(){this.onclose?.();},remove(){this.isConnected=false;}};return dialog;}}});
 vm.runInContext(source.slice(source.indexOf('function openCheckinComplete('),source.indexOf('function openRecoveryReview(')),ctx);
 return {ctx,v,trigger,node,calls,dialog:()=>dialog,open:p=>ctx.openCheckinComplete(trigger,p),advance:()=>++epoch,fields:v=>fields=v};
}
test('open/cancel is read-only and restores button focus',()=>{const h=harness();h.open();assert.equal(h.calls.length,0);h.node('[data-checkin-cancel]').onclick();assert.equal(h.trigger.focused,true);});
test('dirty fields block implicit save, remain intact and receive focus on cancel',async()=>{const h=harness(),field={isConnected:true,value:'8',focus(){this.focused=true;}};h.fields([field]);h.open();assert.equal(h.node('[data-checkin-confirm]').disabled,true);await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,0);h.node('[data-checkin-cancel]').onclick();assert.equal(field.value,'8');assert.equal(field.focused,true);});
for(const change of ['actor','workspace','source','epoch','consent','row','dirty'])test('late '+change+' blocks old confirmation',async()=>{const h=harness();h.open();if(change==='epoch')h.advance();else if(change==='source')h.v.state.sourceRevision++;else if(change==='consent')h.v.state.consent=false;else if(change==='row')h.v.state.recovery.rows.at(-1).version++;else if(change==='dirty')h.fields([{isConnected:true,value:'8'}]);else h.v[change]='other';await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,0);});
test('duplicate click sends once; rejected result cannot claim completed',async()=>{const h=harness();h.open();await h.node('[data-checkin-confirm]').onclick();await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,1);assert.deepEqual(h.calls[0],['complete']);assert.equal(h.node('[data-checkin-feedback]').textContent,P.checkinWords.unverified[0]);});
test('unrelated pending request is retained and blocks completion',async()=>{const h=harness(),p={request:{action:'recovery'}};h.ctx.pendingRequest=p;h.open();await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,0);assert.equal(h.ctx.pendingRequest,p);});
test('explicit lost-response retry sends exact original object and id, not a new complete',async()=>{const h=harness(),p={workspace:h.v.workspace,version:h.v.version,request_id:'original',request:{action:'complete',data:{}}};h.ctx.pendingRequest=p;h.open(p);await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,1);assert.equal(h.calls[0],p);});
test('retry cannot discard newly dirty values',async()=>{const h=harness(),p={workspace:h.v.workspace,version:h.v.version,request_id:'original',request:{action:'complete',data:{}}};h.ctx.pendingRequest=p;h.fields([{value:'8',isConnected:true}]);h.open(p);assert.equal(h.node('[data-checkin-confirm]').disabled,true);assert.equal(h.calls.length,0);});
test('late response after account lock cannot modify replacement request or focus',async()=>{const h=harness();let release;h.ctx.act=()=>new Promise(r=>release=r);h.open();const waiting=h.node('[data-checkin-confirm]').onclick();h.advance();h.dialog().remove();const pending={request_id:'replacement'};h.ctx.pendingRequest=pending;release();await waiting;assert.equal(h.ctx.pendingRequest,pending);assert.notEqual(h.trigger.focused,true);});
test('already completed source cannot dispatch again',async()=>{const h=harness();h.ctx.current=view(completed().s);h.ctx.views=[h.ctx.current];h.open();assert.equal(h.node('[data-checkin-confirm]').disabled,true);await h.node('[data-checkin-confirm]').onclick();assert.equal(h.calls.length,0);});
const access=queue.slice(queue.indexOf('function acceptRecoveryReadAccess('),queue.indexOf('globalThis.FMZQueueSession'));
for(const kind of ['mismatch','consent','missing','role'])test('refresh before adoption: '+kind,async()=>{
 const {v,b,after}=completed(),fields={value:'8'};let renders=0;
 if(kind==='mismatch')after.state.completion.version++;if(kind==='consent')after.state.consent=false;if(kind==='role')after.role='trainer';
 const ctx=vm.createContext({current:v,views:[v],csrf:'old',language:0,tab:'recovery',FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},api:async()=>({views:kind==='missing'?[]:[after],csrf:'new'}),render:()=>{renders++;fields.value='';},message:()=>{}});
 vm.runInContext(access+source.slice(source.indexOf('async function refresh('),source.indexOf('async function submitRequest(')),ctx);
 const result=await ctx.refresh({checkinReadback:{binding:b}});
 assert.equal(result,kind==='mismatch'?false:'access_lost');assert.equal(renders,kind==='mismatch'?0:1);assert.equal(fields.value,kind==='mismatch'?'8':'');if(kind==='mismatch')assert.equal(ctx.current,v);else assert.notEqual(ctx.current?.state?.consent,true);
});
test('complete submit requires matching readback and does not fall through generic saved',async()=>{
 const {v,after}=completed(),messages=[];let options;
 const ctx=vm.createContext({current:v,busy:false,pendingRequest:null,language:1,FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},uiFailureEpoch:()=>4,api:async()=>({ok:true}),refresh:async o=>{options=o;return false;},message:(...a)=>messages.push(a),t:k=>k,error:()=>{}});
 vm.runInContext(source.slice(source.indexOf('async function submitRequest('),source.indexOf('async function act(')),ctx);const payload={workspace:v.workspace,version:v.version,request:{action:'complete',data:{}}};
 assert.equal(await ctx.submitRequest(payload),'unverified');assert.ok(options.checkinReadback.binding);assert.equal(ctx.current,v);
 ctx.refresh=async()=>{ctx.current=after;};assert.equal(await ctx.submitRequest(payload),'confirmed');assert.equal(messages.at(-1)[0],P.checkinWords.saved[1]);
});
test('unknown outcome keeps original payload and retry opens review, without immediate second POST',async()=>{
 const {v}=completed(),calls=[];let button;const ctx=vm.createContext({current:v,busy:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>4,checkUiSession:()=>{},uiFailureEpoch:()=>4,api:async(_,p)=>{calls.push(p);throw Error('offline');},message:()=>{},t:k=>k,error:()=>{},document:{createElement:()=>({isConnected:true})},$:()=>({append:b=>button=b}),openCheckinComplete:(b,p)=>{assert.equal(b,button);calls.push(['review',p]);}});
 vm.runInContext(source.slice(source.indexOf('async function submitRequest('),source.indexOf('async function act(')),ctx);const p={workspace:v.workspace,version:v.version,request_id:'same',request:{action:'complete',data:{}}};
 assert.equal(await ctx.submitRequest(p),'uncertain');assert.equal(calls.length,1);button.onclick();assert.equal(calls.length,2);assert.equal(calls[1][0],'review');assert.equal(calls[1][1],p);assert.equal(ctx.pendingRequest,p);
});
test('frozen complete raises source generation while preserving the hash of unchanged material sources',async()=>{const {v,b,after,s}=completed();assert.equal(after.state.sourceGeneration,v.state.sourceGeneration+1);assert.equal(after.state.sourceHash,v.state.sourceHash);assert.equal(after.state.sourceHash,D.hash({pair:s.pair,recovery:s.recovery,records:s.records,health:s.healthLatch}));assert.equal(await P.checkinConfirmed(b,after,4),true);});
for(const id of ['', ' ', {}, 1, null])test('check-in id must be a nonempty string '+JSON.stringify(id),async()=>{const v=view();v.state.recovery.agenda.checkin.id=id;assert.equal(P.checkinBinding(v,4),null);const {b,after}=completed();after.state.completion.id=id;assert.equal(await P.checkinConfirmed(b,after,4),false);});
for(const [name,mutate]of Object.entries({rows:v=>v.state.recovery.rows={},hash:v=>delete v.state.sourceHash,revision:v=>delete v.state.sourceRevision,generation:v=>v.state.sourceGeneration=null}))test('incomplete source metadata '+name+' remains unavailable without crash',()=>{const v=view();mutate(v);assert.equal(P.checkinBinding(v,4),null);assert.ok(P.checkinPanel(v,1).includes(P.checkinWords.unavailable[1]));});
test('coordinated sourceHash review.source and audit.source forgery is rejected',async()=>{
 const {b,after}=completed(),forged='f'.repeat(64);after.state.sourceHash=forged;after.state.review.source=forged;after.state.audit.at(-1).source=forged;
 assert.equal(await P.checkinConfirmed(b,after,4),false);
});
test('explicit prefilled initial-shape fixture: exact invalidate hash confirms without assuming old hash equality',async()=>{
 // A test snapshot, not a claim that the frozen default constructor pre-fills it.
 const s=structuredClone(initial);s.recovery.rows.at(-1).value=7;s.initialSource.recovery.rows.at(-1).value=7;s.sourceHash=D.hash(s.initialSource);
 const v=view(s),b=P.checkinBinding(v,4),after=D.transition(s,{action:'complete',data:{}},'member');
 assert.notEqual(after.sourceHash,s.sourceHash);assert.equal(after.sourceHash,D.hash({pair:s.pair,recovery:s.recovery,records:s.records,health:s.healthLatch}));
 assert.equal(await P.checkinConfirmed(b,view(after),4),true);
});
test('projection source is checked before stripping domain.view-only record metadata',async()=>{
 const {v,s}=completed();v.state.records[0].source='f'.repeat(64);const b=P.checkinBinding(v,4),after=view(s);after.state.records[0].source='f'.repeat(64);
 assert.equal(await P.checkinConfirmed(b,after,4),false);
});
for(const fault of ['missing','reject'])test('SHA helper '+fault+' fails closed',async()=>{
 const Q=require('./draft_queue.js'),fingerprint=Q.fingerprint,{b,after}=completed();
 try{Q.fingerprint=fault==='missing'?undefined:async()=>{throw Error('digest_unavailable');};assert.equal(await P.checkinConfirmed(b,after,4),false);}finally{Q.fingerprint=fingerprint;}
});
for(const target of ['binding','reply'])test('immutable digest snapshot rejects '+target+' mutation while awaited',async()=>{
 const Q=require('./draft_queue.js'),fingerprint=Q.fingerprint,{b,after}=completed();let release,entered;
 const started=new Promise(r=>entered=r);
 try{Q.fingerprint=async material=>{Q.fingerprint=fingerprint;entered();await new Promise(r=>release=r);return fingerprint(material);};const waiting=P.checkinConfirmed(b,after,4);await started;if(target==='binding')b.state.sourceRevision++;else after.state.unrequested=true;release();assert.equal(await waiting,false);}finally{Q.fingerprint=fingerprint;release?.();}
});
for(const change of ['logout','account','source','access'])test('refresh cannot adopt old reply after digest-time '+change,async()=>{
 const Q=require('./draft_queue.js'),fingerprint=Q.fingerprint,{v,b,after}=completed(),fresh={views:[after],csrf:'new'};let epoch=4,release,entered,renders=0;
 const started=new Promise(r=>entered=r),ctx=vm.createContext({current:v,views:[v],csrf:'old',language:0,tab:'recovery',FMZPanels:P,uiSessionEpoch:()=>epoch,checkUiSession:e=>{if(e!==epoch)throw Object.assign(Error('stale'),{staleSession:true});},api:async()=>fresh,render:()=>renders++,message:()=>{}});
 vm.runInContext(access+source.slice(source.indexOf('async function refresh('),source.indexOf('async function submitRequest(')),ctx);
 try{
  Q.fingerprint=async material=>{Q.fingerprint=fingerprint;entered();await new Promise(r=>release=r);return fingerprint(material);};
  const waiting=ctx.refresh({checkinReadback:{binding:b}});await started;
  if(change==='logout'){epoch++;ctx.current=null;ctx.views=[];}
  else if(change==='account'){epoch++;ctx.current={actor:'new',workspace:'new',state:{consent:true}};}
  else if(change==='source')v.state.sourceRevision++;
  else after.state.consent=false;
  const replacement=ctx.current;release();
  if(change==='logout'||change==='account')await assert.rejects(waiting,/stale/);
  else assert.equal(await waiting,change==='access'?'access_lost':false);
  if(change==='access'){assert.equal(ctx.current.state.consent,false);assert.equal(renders,1);}else{assert.equal(ctx.current,replacement);assert.equal(renders,0);assert.equal(ctx.csrf,'old');}
 }finally{Q.fingerprint=fingerprint;release?.();}
});
test('submit digest cannot publish old-account success after session change',async()=>{
 const Q=require('./draft_queue.js'),fingerprint=Q.fingerprint,{v,after}=completed(),messages=[];let epoch=4,release,entered;
 const started=new Promise(r=>entered=r),ctx=vm.createContext({current:v,busy:false,pendingRequest:null,language:0,FMZPanels:P,uiSessionEpoch:()=>epoch,checkUiSession:e=>{if(e!==epoch)throw Object.assign(Error('stale'),{staleSession:true});},uiFailureEpoch:()=>null,api:async()=>({ok:true}),refresh:async()=>{ctx.current=after;},message:m=>messages.push(m),t:k=>k,error:()=>{}});
 vm.runInContext(source.slice(source.indexOf('async function submitRequest('),source.indexOf('async function act(')),ctx);
 try{
  Q.fingerprint=async material=>{Q.fingerprint=fingerprint;entered();await new Promise(r=>release=r);return fingerprint(material);};
  const waiting=ctx.submitRequest({workspace:v.workspace,version:v.version,request:{action:'complete',data:{}}});await started;epoch++;ctx.current=null;const pending={request_id:'new'};ctx.pendingRequest=pending;release();
  assert.equal(await waiting,'stale');assert.deepEqual(messages,[]);assert.equal(ctx.current,null);assert.equal(ctx.pendingRequest,pending);
 }finally{Q.fingerprint=fingerprint;release?.();}
});
