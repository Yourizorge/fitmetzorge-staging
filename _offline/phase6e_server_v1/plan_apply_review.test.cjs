'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const D=require('./domain.cjs'),H=require('./plan_apply_review.js'),M=require('./meal_moment_preview.cjs');
const go=(s,action,data={},role='member')=>D.transition(s,{action,data},role),copy=structuredClone;
function prepare(route='B',kind='nutrition_moment'){
 let s=D.initial(route);
 if(kind==='time'||route==='A'){for(const row of s.recovery.rows.filter(r=>r.value===null))s=go(s,'recovery',{id:row.id,version:row.version,value:row.metric==='sleep'?480:7});s=go(s,'edit',{domain:'time',value:s.active.cadence.at==='20:00'?'08:00':'20:00'});}
 else s=go(s,'edit',{domain:'nutrition_moment',value:'20:00'});
 s=go(s,'confirm');if(route==='A')s=go(s,'approve',{},'trainer');return s;
}
const bases={A:prepare('A','time'),B:prepare('B'),time:prepare('B','time')};
const ApplyUI=require('./plan_apply_ui.js');
for(const language of [0,1,2])test('concise actual cadence change translated '+language,()=>{
 const s=bases.time,d=ApplyUI.differences(s.active,s.review.target,language),at=d.rows.find(r=>r.path==='cadence.at');
 a.ok(at);a.equal(at.before,s.active.cadence.at);a.equal(at.after,s.review.target.cadence.at);a.equal(d.more,false);a.equal(d.unlisted,false);
 const h=harness({language,name:'time'}),html=h.open().innerHTML;
 a.ok(html.indexOf('data-plan-apply-differences')<html.indexOf('data-plan-apply-send'));
 a.ok(html.indexOf('data-plan-apply-send')<html.indexOf('data-plan-apply-full'));
 a.match(html,/<details data-plan-apply-full><summary/);a.doesNotMatch(html,/<details data-plan-apply-full[^>]*\bopen/);
 a.ok(html.includes('data-plan-apply-active'));a.ok(html.includes('data-plan-apply-target'));
});
for(const [domain,value,field]of [
 ['nutrition_moment','20:00','nutrition.meals.0.moment'],
 ['nutrition_portion',{meal:0,item:0,grams:250},'nutrition.meals.0.items.0.grams'],
 ['nutrition_item',{meal:0,item:0,food:'potato',foodVersion:1,grams:250},'nutrition.meals.0.items.0.food'],
 ['training_session',{session:0,day:'tue'},'training.sessions.0.day']
])test('concise diff uses actual existing domain '+domain,()=>{
 let old=D.initial('B');if(domain==='training_session'){const training=copy(old.pair.training.fixture.intake);if(!training.days.includes(value.day))training.days.push(value.day);old=go(old,'intake',{training,nutrition:copy(old.pair.nutrition.fixture.intake)});old=go(go(go(old,'build'),'confirm'),'apply');}
 const s=go(old,'edit',{domain,value}),d=ApplyUI.differences(s.active,s.review.target,0);a.ok(d.rows.some(r=>r.path===field));a.deepEqual(s.active,old.active);
 if(domain==='nutrition_item'){a.equal(d.rows.find(r=>r.path===field).before,'rice');a.equal(d.rows.find(r=>r.path===field).after,'potato');a.equal(d.rows.find(r=>r.path.endsWith('.grams')).after,'250');a.equal(d.unlisted,true);}
 if(domain==='nutrition_moment'){a.equal(d.rows[0].before,'08:00');a.equal(d.rows[0].after,'20:00');}
});
test('actual restore target displays reverse physical and cadence differences',()=>{
 let s=go(go(go(D.initial('B'),'edit',{domain:'nutrition_moment',value:'20:00'}),'confirm'),'apply');
 s=go(s,'restore',{version:1});const d=ApplyUI.differences(s.active,s.review.target,1),row=d.rows.find(r=>r.path==='nutrition.meals.0.moment');a.equal(row.before,'20:00');a.equal(row.after,'08:00');
 let t=go(bases.time,'apply');t=go(go(go(t,'edit',{domain:'time',value:t.active.cadence.at==='08:00'?'20:00':'08:00'}),'confirm'),'apply');t=go(t,'restore',{version:2});const time=ApplyUI.differences(t.active,t.review.target,2).rows.find(r=>r.path==='cadence.at');a.equal(time.before,t.active.cadence.at);a.equal(time.after,t.review.target.cadence.at);
});
for(const [field,next]of [['exercise','other'],['sets',3],['reps',11],['load',0],['requestedUnit','lb'],['rir',0],['rpe',0],['rest',0]])test('literal training '+field+' zero/null and no calculation',()=>{
 const old=D.initial('B').active,changed=copy(old);changed.training.sessions[0].exercises[0][field]=next;
 const d=ApplyUI.differences(old,changed,0);a.equal(d.rows.length,1);a.equal(d.rows[0].after,String(next));a.equal(d.unlisted,false);
 if(['load','rir','rpe'].includes(field))a.equal(d.rows[0].before,'Niet opgegeven');
});
test('actual domain configured RIR/RPE change is summarized without altering source',()=>{
 let s=D.initial('B'),training=copy(s.pair.training.fixture.intake);training.rir=true;training.rpe=true;
 s=go(s,'intake',{training,nutrition:copy(s.pair.nutrition.fixture.intake)});s=go(go(go(s,'build'),'confirm'),'apply');
 const e=s.active.training.sessions[0].exercises[0];
 s=go(s,'edit',{domain:'training_exercise',value:{session:0,index:0,exercise:e.exercise,sets:e.sets,reps:e.reps,rest:e.rest,rir:0,rpe:8}});
 const d=ApplyUI.differences(s.active,s.review.target,0);a.equal(d.rows.find(r=>r.path.endsWith('.rir')).after,'0');a.equal(d.rows.find(r=>r.path.endsWith('.rpe')).after,'8');
});
test('Route A per-set literal fields retain load unit and zero',()=>{
 const old=D.initial('A').active,changed=copy(old);Object.assign(changed.training.exercises[0].sets[0],{rir:0,rpe:0,rest:0});changed.training.exercises[0].sets[0].load={value:0,unit:'lb'};
 const d=ApplyUI.differences(old,changed,2);for(const field of ['load.value','load.unit','rir','rpe','rest'])a.ok(d.rows.some(r=>r.path.endsWith(field)),field);
 a.equal(d.rows.find(r=>r.path.endsWith('.rir')).before,'Nicht angegeben');a.equal(d.rows.find(r=>r.path.endsWith('.rir')).after,'0');a.equal(d.rows.find(r=>r.path.endsWith('.rest')).before,'Fehlt');
});
for(const kind of ['unknown','array','shape','long','invalid'])test('unknown/truncated '+kind+' requires full inspection, never silent no-change',()=>{
 const old=D.initial('B').active,target=copy(old);
 if(kind==='unknown')target.training.extra={newSource:true};if(kind==='array')target.training.sessions[0].exercises.pop();if(kind==='shape')target.training.sessions={unexpected:true};if(kind==='long')target.cadence.option='x'.repeat(101);if(kind==='invalid')target.cadence.at={value:'20:00'};
 const d=ApplyUI.differences(old,target,0);a.equal(d.unlisted,true);a.ok(d.rows.length<=6);
});
test('summary is bounded and explicitly reports remaining changes',()=>{
 const old=D.initial('B').active,target=copy(old);
 for(const session of target.training.sessions){session.day='sun';for(const e of session.exercises)Object.assign(e,{exercise:'other',sets:99,reps:99,load:0,requestedUnit:'lb',rir:0,rpe:0,rest:0});}
 const d=ApplyUI.differences(old,target,1);a.equal(d.rows.length,6);a.equal(d.more,true);
});
test('short diff escapes literal source strings and flags unknown fields',()=>{
 const h=harness();h.state.view.state.review.target.training.sessions[0].exercises[0].exercise='<img src=x onerror=alert(1)>';h.state.view.state.review.target.unknown='new';
 const html=h.open().innerHTML;a.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));a.ok(html.includes('data-plan-apply-unlisted'));a.doesNotMatch(html,/<img src=x/);a.equal(h.calls.length,0);
});
const view=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),reminders:D.reminders(s),notices:[],capabilities:{full_day21:false}});
function fixture(name='B',wire=false){const s=copy(bases[name]),next=go(s,'apply'),wireView=s=>wire?JSON.parse(JSON.stringify(view(s))):view(s),v=wireView(s),after=wireView(next),b=H.binding(v,7),payload={workspace:v.workspace,version:v.version,request_id:'11111111-1111-4111-8111-111111111111',request:{action:'apply',data:{}}};a.ok(b);a.equal(H.request(b,payload),true);return {s,next,v,after,b,payload};}
for(const name of ['A','B','time'])for(const wire of [false,true])test('actual apply exact '+name+' HTTPwire='+wire,async()=>{
 const {s,next,v,after,b}=fixture(name,wire);a.equal(await H.confirmed(b,after,7),true);a.equal(H.current(b,v,7),true);a.equal(next.active.version,s.active.version+1);a.deepEqual(next.history.slice(0,-1),s.history);
 if(name==='B'){a.equal(b.physicalChanged,true);a.deepEqual(next.recordHistory.slice(0,-1),s.recordHistory);a.ok(next.records.every(r=>r.kind==='training'?Object.values(r.actual).every(v=>v===null):r.actual.state==='missing'&&r.actual.grams===null));}
 else{a.equal(b.physicalChanged,false);for(const k of ['records','recordHistory','closed','dayClose'])a.deepEqual(next[k],s[k]);}
});
for(const [name,mutate]of Object.entries({
 role:v=>v.role='trainer',actor:v=>v.actor='',workspace:v=>v.workspace='',revoked:v=>v.state.consent=false,health:v=>v.state.healthLatch=true,expired:v=>v.state.pair.link.expires=v.state.clock,unconfirmed:v=>v.state.review.member=false,
 source:v=>v.state.review.source='a'.repeat(64),sourceRevision:v=>v.state.review.sourceRevision++,base:v=>v.state.review.base++,day21:v=>v.capabilities.full_day21=true,registration12:v=>v.capabilities.registration12=true,revision:v=>v.version++,missing:v=>v.state.review=null
}))test('binding blocks '+name,()=>{const v=view(bases.B);mutate(v);a.equal(H.binding(v,7),null);});
test('Route A requires trainer approval; Route B never adds trainer authority',()=>{const v=view(bases.A);v.state.review.trainer=false;a.equal(H.binding(v,7),null);a.equal(H.binding(view(bases.B),7).route,'B');});
for(const [name,mutate]of Object.entries({
 actor:v=>v.actor='other',workspace:v=>v.workspace='other',role:v=>v.role='trainer',capability:v=>v.capabilities.full_day21=true,revision:v=>v.state.revision++,outerVersion:v=>v.version++,consent:v=>v.state.consent=false,source:v=>v.state.sourceHash='a'.repeat(64),generation:v=>v.state.sourceGeneration++,
 activeVersion:v=>v.state.active.version++,activeCadence:v=>v.state.active.cadence.at='01:01',activeNutrition:v=>v.state.active.nutrition.total.energy++,oldHistory:v=>v.state.history[0].version++,newHistory:v=>v.state.history.at(-1).approvals.member=false,
 recordActual:v=>v.state.records[0].actual.reps=0,recordSource:v=>v.state.records[0].source='f'.repeat(64),oldRecordHistory:v=>v.state.recordHistory[0].rows[0].actual.reps=999,newRecordHistory:v=>v.state.recordHistory.at(-1).rows[0].actual.reps=999,
 closure:v=>v.state.closed.injected=true,dayClose:v=>v.state.dayClose={},review:v=>v.state.review={},audit:v=>v.state.audit.at(-1).plan--,
 plannedTotal:v=>v.state.plannedNutrition.totals.energy++,foodSummary:v=>v.state.foodSummary.totals={energy:0},reflection:v=>v.state.reflections[0].recorded++,progress:v=>v.state.progress.planVersions++,options:v=>v.state.editorOptions.extra=true,
 comparisonSource:v=>v.state.comparisonExample.source='f'.repeat(64),comparisonRow:v=>v.state.comparisonExample.rows[0].planVersion--,manifest:v=>v.state.comparisonExample.manifest[0].sha='f'.repeat(64),unresolved:v=>v.state.unresolvedComparisons=[],unknown:v=>v.state.extra=true,top:v=>v.unrequested=true,
 reminder:v=>v.reminders.missing=[],notices:v=>v.notices.push({id:'extra'})
}))test('reject unsolicited/forged readback '+name,async()=>{const {b,after}=fixture();mutate(after);a.equal(await H.confirmed(b,after,7),false);});
test('cadence-only cannot rewrite records, history or prior completion',async()=>{
 for(const key of ['records','recordHistory','closed','dayClose']){const {b,after}=fixture('time');after.state[key]=key==='dayClose'?{}:Array.isArray(after.state[key])?[]:{wrong:true};a.equal(await H.confirmed(b,after,7),false);}
});
test('old source snapshot cannot mutate token or accept a cloned token',async()=>{
 const {v,b,after,payload}=fixture();a.equal(Object.isFrozen(b.target),true);a.throws(()=>b.target.cadence.at='00:00',TypeError);a.equal(H.request({...b},payload),false);a.equal(await H.confirmed({...b},after,7),false);v.state.review.member=false;a.equal(H.current(b,v,7),false);a.equal(await H.confirmed(b,after,7),true);
});
test('request binding rejects changed id/body/version/actor workspace and preserves original',()=>{
 const {b,payload}=fixture();for(const change of [p=>p.request_id='22222222-2222-4222-8222-222222222222',p=>p.workspace='other',p=>p.version++,p=>p.request.data.extra=true,p=>p.request.action='confirm']){const p=copy(payload);change(p);a.equal(H.request(b,p),false);}a.equal(H.request(b,payload),true);
});
test('comparison invalidation is exact and archived comparison retained',async()=>{
 let s=D.initial('B');s=go(s,'compare_window',{bundle:D.view(s).comparisonExample});s=go(s,'edit',{domain:'nutrition_moment',value:'20:00'});s=go(s,'confirm');
 // edit invalidates comparison; a separate accepted comparison can also leave an approved target unavailable, so no fabricated approval/source workaround.
 const v=view(s),b=H.binding(v,7),after=view(go(s,'apply'));a.ok(b);a.equal(await H.confirmed(b,after,7),true);a.deepEqual(after.state.comparisonHistory,v.state.comparisonHistory);
});
test('restore then separate apply keeps original historical records and appends exactly one version',async()=>{
 let s=go(bases.B,'apply');s=go(s,'restore',{version:1});s=go(s,'confirm');const v=view(s),b=H.binding(v,7),after=view(go(s,'apply'));a.ok(b);a.equal(await H.confirmed(b,after,7),true);a.equal(after.state.history.at(-1).restores,1);
});
test('real cohesion outbox transitions are bound to exact apply request',async()=>{
 const m=M.createModel('cohesion'),name='next1',send=(action,data={})=>{const v=m.view(name),p={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action,data}};m.execute(name,p);};
 send('edit',{domain:'nutrition_moment',value:'20:00'});send('confirm');const v=m.view(name),b=H.binding(v,7),p={workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action:'apply',data:{}}};
 a.ok(b);a.equal(H.request(b,p),true);m.execute(name,p);const after=m.view(name);a.equal(await H.confirmed(b,after,7),true);
 const wrong=copy(after);wrong.notices[0].history.at(-1).request_id=crypto.randomUUID();a.equal(await H.confirmed(b,wrong,7),false);
 const noRequest=H.binding(v,7);a.equal(await H.confirmed(noRequest,after,7),false);
});
test('no frozen/browser domain model import; existing reminder verifier only',()=>{
 const src=fs.readFileSync(path.join(__dirname,'plan_apply_review.js'),'utf8');a.doesNotMatch(src,/require\(['"].*(?:demo|domain)|FMZ21|fetch\s*\(|localStorage|indexedDB|Date\.now/);
});
const adapter=fs.readFileSync(path.join(__dirname,'plan_apply_ui.js'),'utf8');
function harness({language=0,helper=H,name='B'}={}){
 const f=fixture(name),trigger={isConnected:true,focus(){this.focused=true;}},messages=[],calls=[],plans=[],dialogs=[];
 const state={view:f.v,epoch:7,pending:null,busy:false,dirty:[],other:false,submit:async p=>{calls.push(p);return 'unverified';},confirmed:(b,v)=>H.confirmed(b,v,state.epoch)};
 const document={activeElement:trigger,querySelector(q){if(q==='#content')return {append(d){d.isConnected=true;}};if(q==='#plan-apply-review-dialog')return dialogs.find(d=>d.isConnected)||null;return null;},
 createElement(tag){a.equal(tag,'dialog');const nodes=new Map(),d={style:{},isConnected:false,innerHTML:'',setAttribute(k,v){this[k]=v;},querySelector(k){if(!nodes.has(k))nodes.set(k,{disabled:false,textContent:'',focus(){this.focused=true;}});return nodes.get(k);},showModal(){this.open=true;},close(){this.onclose?.();},remove(){this.isConnected=false;}};dialogs.push(d);return d;}};
 const context=vm.createContext({FMZPlanApplyReview:helper,crypto:crypto.webcrypto,structuredClone});vm.runInContext(adapter,context);
 const host={document,language:()=>language,view:()=>state.view,epoch:()=>state.epoch,busy:()=>state.busy,pending:()=>state.pending,dirtyFields:()=>state.dirty,hasOtherInput:()=>state.other,
 planSummary:p=>{plans.push(p);return '<p>plan '+p.version+'</p>';},message:(...x)=>messages.push(x),submit:(p,b)=>state.submit(p,b),confirmed:(b,v)=>state.confirmed(b,v)};
 const ui=context.FMZPlanApplyUI.create(host);
 return {...f,ui,host,trigger,messages,calls,plans,dialogs,state,words:context.FMZPlanApplyUI.words,open:p=>ui.open(trigger,p),send:()=>dialogs.at(-1).querySelector('[data-plan-apply-send]'),cancel:()=>dialogs.at(-1).querySelector('[data-plan-apply-cancel]'),status:()=>dialogs.at(-1).querySelector('[data-plan-apply-feedback]')};
}
for(const language of [0,1,2])for(const name of ['B','time'])test('localized actual active/approved review '+language+' '+name,()=>{
 const h=harness({language,name}),d=h.open();
 for(const key of ['title','note','active','target','send','cancel',name==='B'?'reset':'keep'])a.ok(d.innerHTML.includes(h.words[key][language]),key);
 a.deepEqual(h.plans,[h.b.active,h.b.target]);a.equal(h.calls.length,0);a.equal(d.querySelector('h2').focused,true);a.match(d.style.cssText,/100dvh/);a.match(d.innerHTML,/min-height:44px/);h.cancel().onclick();a.equal(h.trigger.focused,true);
});
test('cancel/Escape retains exact unsaved input and focus; no implicit save/apply',()=>{
 const h=harness(),field={isConnected:true,value:'0',focus(){this.focused=true;}};h.state.dirty=[field];const d=h.open();a.equal(h.send().disabled,true);d.oncancel({preventDefault(){throw Error('cancel_must_remain_available');}});h.cancel().onclick();a.equal(field.value,'0');a.equal(field.focused,true);a.equal(h.calls.length,0);
});
for(const kind of ['other','malformed'])test('unsubmitted '+kind+' input prevents action',async()=>{
 const h=harness();if(kind==='other')h.state.other=true;else h.state.dirty=null;h.open();a.equal(h.send().disabled,true);await h.send().onclick();a.equal(h.calls.length,0);
});
for(const kind of ['epoch','actor','workspace','source','version','review','consent','trigger','dirty'])test('late '+kind+' blocks send without changing other input',async()=>{
 const h=harness();h.open();if(kind==='epoch')h.state.epoch++;else if(kind==='source')h.state.view.state.sourceHash='a'.repeat(64);else if(kind==='review')h.state.view.state.review.member=false;else if(kind==='consent')h.state.view.state.consent=false;else if(kind==='trigger')h.trigger.isConnected=false;else if(kind==='dirty')h.state.dirty=[{value:'8'}];else h.state.view[kind]=kind==='version'?h.state.view.version+1:'other';await h.send().onclick();a.equal(h.calls.length,0);
});
test('double submit remains one explicit request; unverified is never saved',async()=>{
 const h=harness();h.open();await h.send().onclick();await h.send().onclick();a.equal(h.calls.length,1);a.equal(h.calls[0].request.action,'apply');a.deepEqual(Object.keys(h.calls[0].request.data),[]);a.equal(h.status().textContent,h.words.unverified[0]);a.equal(h.messages.length,0);a.ok(h.ui.bindingFor(h.calls[0]));a.equal(h.ui.bindingFor(copy(h.calls[0])),null);
});
test('lost reply keeps original envelope; deliberate retry uses same object/id only',async()=>{
 const h=harness();h.state.submit=async p=>{h.calls.push(p);h.state.pending=p;throw Error('lost_reply');};h.open();await h.send().onclick();const original=h.state.pending,envelope=copy(original);a.equal(h.calls.length,1);a.equal(h.cancel().disabled,false);a.equal(h.status().textContent,h.words.pending[0]);h.cancel().onclick();a.equal(h.state.pending,original);
 h.open(original);await h.send().onclick();a.equal(h.calls.length,2);a.equal(h.calls[1],original);a.deepEqual(copy(original),envelope);a.equal(h.messages.length,0);
});
for(const kind of ['clone','body','newid','differentPending','missingPending'])test('uncertain retry rejects '+kind,async()=>{
 const h=harness();h.state.submit=async p=>{h.calls.push(p);h.state.pending=p;return 'uncertain';};h.open();await h.send().onclick();const p=h.state.pending;h.cancel().onclick();let candidate=p;
 if(kind==='clone')candidate=copy(p);if(kind==='body')p.request.data.extra=true;if(kind==='newid')p.request_id=crypto.randomUUID();if(kind==='differentPending')h.state.pending=copy(p);if(kind==='missingPending')h.state.pending=null;
 a.equal(h.open(candidate),undefined);a.equal(h.calls.length,1);a.equal(h.messages.at(-1)[1],true);
});
test('unrelated pending request blocks new apply and survives cancel',async()=>{
 const h=harness(),other={request_id:'other',request:{action:'recovery',data:{value:0}}};h.state.pending=other;h.open();a.equal(h.send().disabled,true);await h.send().onclick();h.cancel().onclick();a.equal(h.state.pending,other);a.equal(h.calls.length,0);
});
test('host confirmed outcome alone cannot display saved for forged readback',async()=>{
 const h=harness();h.state.submit=async p=>{h.calls.push(p);h.state.view=copy(h.after);h.state.view.state.history.at(-1).sourceHash='f'.repeat(64);return 'confirmed';};const d=h.open();await h.send().onclick();a.equal(d.isConnected,true);a.equal(h.messages.length,0);a.equal(h.status().textContent,h.words.unverified[0]);
});
for(const detached of [false,true])test('exact actual-domain readback saved once; host rerender detached='+detached,async()=>{
 const h=harness();let d;h.state.submit=async p=>{h.calls.push(p);h.state.view=h.after;if(detached)d.remove();return 'confirmed';};d=h.open();await h.send().onclick();a.equal(d.isConnected,false);a.deepEqual(h.messages,[[h.words.saved[0]]]);a.equal(h.calls.length,1);
});
for(const kind of ['epoch','actor','workspace','consent','missing'])test('session/access loss during request '+kind+' cannot leak old success/focus',async()=>{
 const h=harness();let release;h.state.submit=()=>new Promise(r=>release=r);const d=h.open(),task=h.send().onclick();if(kind==='epoch')h.state.epoch++;else if(kind==='missing')h.state.view=null;else if(kind==='consent')h.state.view.state.consent=false;else h.state.view={...h.state.view,[kind]:'new'};release('confirmed');await task;a.equal(d.isConnected,false);a.equal(h.messages.length,0);a.notEqual(h.trigger.focused,true);
});
for(const kind of ['epoch','actor','workspace','consent','missing','replacement','pending'])test('async validation yield rechecks '+kind+' before saved',async()=>{
 const h=harness();let release,entered;const started=new Promise(r=>entered=r);h.state.submit=async()=>{h.state.view=h.after;return 'confirmed';};h.state.confirmed=()=>{entered();return new Promise(r=>release=r);};const d=h.open(),task=h.send().onclick();await started;
 if(kind==='epoch')h.state.epoch++;else if(kind==='missing')h.state.view=null;else if(kind==='consent')h.state.view.state.consent=false;else if(kind==='replacement')h.state.view=copy(h.state.view);else if(kind==='pending')h.state.pending={request_id:'other'};else h.state.view={...h.state.view,[kind]:'new'};
 release(true);await task;a.equal(h.messages.length,0);if(!['replacement','pending'].includes(kind))a.equal(d.isConnected,false);
});
test('validation failure/rejection is unverified, never a truthy-Promise success',async()=>{
 for(const mode of ['false','throw']){const h=harness();h.state.submit=async()=>{h.state.view=h.after;return 'confirmed';};h.state.confirmed=async()=>{if(mode==='throw')throw Error('digest_unavailable');return false;};h.open();await h.send().onclick();a.equal(h.messages.length,0);a.equal(h.status().textContent,h.words.unverified[0]);}
});
test('in-flight Escape cannot hide uncertain request; no second click',async()=>{
 const h=harness();let release,prevented=false;h.state.submit=p=>{h.calls.push(p);return new Promise(r=>release=r);};const d=h.open(),task=h.send().onclick();d.oncancel({preventDefault(){prevented=true;}});h.cancel().onclick();await h.send().onclick();a.equal(prevented,true);a.equal(d.isConnected,true);a.equal(h.calls.length,1);release('unverified');await task;a.equal(h.cancel().disabled,false);
});
for(const missing of ['binding','current','request'])test('missing helper '+missing+' denies UI before any request',()=>{
 const h=harness({helper:{...H,[missing]:undefined}});h.open();a.equal(h.dialogs.length,0);a.deepEqual(h.messages,[[h.words.unavailable[0],true]]);
});
test('no transport/storage/scheduler or automatic approval in UI',()=>{a.doesNotMatch(adapter,/\bfetch\s*\(|localStorage|sessionStorage|indexedDB|setInterval\s*\(|action:\s*['"](?:approve|confirm)['"]/);});
test('browser global verifier matches actual JSON reply with existing projection helper',async()=>{
 const context=vm.createContext({structuredClone,crypto:crypto.webcrypto,TextEncoder,FMZReminderProjection:require('./reminder_projection.js')});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'plan_apply_review.js'),'utf8'),context);
 const f=fixture('B',true),P=context.FMZPlanApplyReview,b=P.binding(f.v,7);a.ok(b);a.equal(P.request(b,f.payload),true);a.equal(await P.confirmed(b,f.after,7),true);
});
test('digest failure cannot confirm; received mutation during digest cannot confirm',async()=>{
 for(const mode of ['failure','mutation']){
  let entered,release;const started=new Promise(r=>entered=r);
  const wrapped={subtle:{digest:async(...args)=>{if(mode==='failure')throw Error('digest_unavailable');entered();await new Promise(r=>release=r);return crypto.webcrypto.subtle.digest(...args);}}};
  const context=vm.createContext({structuredClone,crypto:wrapped,TextEncoder,FMZReminderProjection:require('./reminder_projection.js')});vm.runInContext(fs.readFileSync(path.join(__dirname,'plan_apply_review.js'),'utf8'),context);
  const f=fixture('B',true),P=context.FMZPlanApplyReview,b=P.binding(f.v,7);P.request(b,f.payload);
  if(mode==='failure'){a.equal(await P.confirmed(b,f.after,7),false);continue;}
  // Delay only the first digest, then allow subsequent source hashes to finish.
  const task=P.confirmed(b,f.after,7);await started;wrapped.subtle.digest=(...args)=>crypto.webcrypto.subtle.digest(...args);f.after.state.history[0].version=999;release();a.equal(await task,false);
 }
});

