'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const U=require('./reminder_ui.js'),A=require('./reminder_adapter.cjs'),D=require('./domain.cjs'),P=require('./reminder_policy.cjs');
const state=D.initial('B'),base={actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:0,state:D.view(state),reminders:A.view(state)};
const clone=structuredClone,kinds=['training','nutrition','checkin'];
const source=fs.readFileSync(path.join(__dirname,'reminder_ui.js'),'utf8');
for(const l of [0,1,2])test('localized OFF/default-zone form uses actual Node lazy projection '+l,()=>{
 const raw=JSON.stringify(base),html=U.render(base,l);
 for(const key of ['title','simulation','zone','zoneHelp','review',...kinds])a.ok(html.includes(U.words[key][l]),key);
 a.equal((html.match(/type="checkbox"/g)||[]).length,3);a.doesNotMatch(html,/\schecked/);a.match(html,/data-reminder-zone[^>]+value=""/);a.match(html,/min-height:44px/);a.equal(JSON.stringify(base),raw);a.equal(state.reminders,undefined);
});
for(const l of [0,1,2])test('localized Node missing source and disabled explain why without writes '+l,()=>{
 const html=U.today(base,l);a.ok(html.includes(U.words.zone_missing[l]));a.ok(html.includes(U.words.category_disabled[l]));a.ok(html.includes(U.words.readOnly[l]));a.doesNotMatch(html,/<button|<input/);
});
test('absent/invalid projection never invents settings or write authority',()=>{
 for(const r of [undefined,{}, {...base.reminders,version:0},{...base.reminders,identity_authority:'auth_uuid'},{...base.reminders,preferences:{zone:null,enabled:{training:true}}}]){
  const v={...base,reminders:r};a.match(U.render(v),/<fieldset disabled>/);a.match(U.today(v),/huidige herinneringsbron/);
 }
});
for(const key of ['actor','workspace','role','consent'])test('outer identity/access blocks controls and candidate details: '+key,()=>{
 const v=clone(base);if(key==='consent')v.state.consent=false;else v[key]=key==='role'?'trainer':'';
 a.match(U.render(v),/<fieldset disabled>/);a.doesNotMatch(U.today(v),/data-reminder-candidate/);
});
test('browser global no Node crypto/policy/import, scheduler, transport or storage',()=>{
 const ctx=vm.createContext({});vm.runInContext(source,ctx);a.equal(typeof ctx.FMZReminderUI.create,'function');
 a.doesNotMatch(source,/\brequire\s*\(|\bfetch\s*\(|\bsetInterval\s*\(|\bsetTimeout\s*\(|localStorage|indexedDB|Notification\.|serviceWorker|subtle\./);
});
const scope={synthetic_only:true,actor:'synthetic-member',workspace:'synthetic-workspace'};
const stamp=s=>Date.parse(s),prefs={zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}};
function occurrence(){return {scope:clone(scope),id:'dated-training',version:2,kind:'training',zone:prefs.zone,date:'2026-10-25',time:'02:30',allowedTimes:['02:30'],reference:{id:'original-agenda',version:1,sha256:'a'.repeat(64),issuedAt:stamp('2026-10-24T00:00:00Z'),expiresAt:stamp('2026-10-27T00:00:00Z')},deadlineAt:stamp('2026-10-26T00:00:00Z')};}
function evaluated(changes={}){
 const x={preferences:prefs,scope,sources:[occurrence()],ledger:[],now:stamp('2026-10-25T00:30:00Z'),...changes},e=P.evaluate(x);
 return {x,v:{...clone(base),reminders:{...clone(base.reminders),preferences:clone(prefs),...e,origins:[{id:'dated-training',kind:'training',planVersion:2,originalUtc:x.choices?.['dated-training'],displayZone:prefs.zone,displayDate:'2026-10-25',displayTime:'02:30',sourceDate:'2026-10-25',sourceTime:'00:30'}],missing:[]}}};
}
test('real Node DST ambiguous outcome is explained; browser never chooses a candidate',()=>{
 const {v}=evaluated();a.equal(v.reminders.outcomes[0].reason,'ambiguous_local_time');
 for(const l of [0,1,2]){const html=U.today(v,l);a.ok(html.includes(U.words.ambiguous_local_time[l]));a.doesNotMatch(html,/data-reminder-candidate|<button/);}
});
test('real Node nonexistent clock time outcome is explained without shifting',()=>{
 const s=occurrence();s.date='2026-03-29';s.reference.issuedAt=stamp('2026-03-28T00:00:00Z');s.reference.expiresAt=stamp('2026-03-31T00:00:00Z');s.deadlineAt=stamp('2026-03-30T00:00:00Z');
 const {v}=evaluated({sources:[s],now:stamp('2026-03-29T00:00:00Z')});a.equal(v.reminders.outcomes[0].reason,'nonexistent_local_time');a.ok(U.today(v,2).includes(U.words.nonexistent_local_time[2]));
});
test('real Node explicit selected instant renders exact received technical source, no recordShown call',()=>{
 const {v,x}=evaluated({choices:{'dated-training':stamp('2026-10-25T00:30:00Z')}}),raw=JSON.stringify(x),html=U.today(v,1);
 a.equal(v.reminders.candidates.length,1);a.match(html,/data-reminder-candidate="dated-training"/);a.ok(html.includes('2026-10-25 02:30 · Europe/Amsterdam'));a.match(html,/<details>/);a.ok(html.includes('a'.repeat(64)));a.equal(JSON.stringify(x),raw);a.equal(x.ledger.length,0);
 const shown=P.recordShown(x,v.reminders.candidates[0].key),next=evaluated({...x,ledger:shown.ledger}).v;a.ok(U.today(next).includes(U.words.already_shown[0]));
});
test('received candidate with crossed/missing/duplicate origin cannot look available',()=>{
 const {v}=evaluated({choices:{'dated-training':stamp('2026-10-25T00:30:00Z')}});
 for(const change of [r=>r.origins=[],r=>r.origins.push(clone(r.origins[0])),r=>r.origins[0].planVersion++,r=>r.origins[0].originalUtc++,r=>r.candidates[0].reference.sha256='bad']){
  const altered=clone(v);change(altered.reminders);a.doesNotMatch(U.today(altered),/data-reminder-candidate/);
 }
});
test('untrusted source text escaped and unknown reason has no raw message or authority',()=>{
 const v=clone(base);v.reminders.missing=[{reason:'<img onerror=alert(1)>',kind:'all'}];const h=U.today(v);a.doesNotMatch(h,/<img/);a.ok(h.includes(U.words.unknown[0]));a.match(h,/&lt;img/);
});
function harness(l=0){
 const inputs=new Map([['[data-reminder-zone]',{value:'Europe/Amsterdam',isConnected:true,focus(){this.focused=true;}}],...kinds.map(k=>['[data-reminder-kind="'+k+'"]',{checked:k==='training',isConnected:true}]),['[data-reminder-review]',{focus(){this.focused=true;}}]]);
 const form={isConnected:true,querySelector:q=>inputs.get(q),contains:f=>[...inputs.values()].includes(f)};
 const dialogs=[],messages=[],calls=[],s={view:clone(base),epoch:2,busy:false,pending:null,dirty:[],other:false,confirm:false};
 s.submit=async p=>{calls.push(p);return 'unverified';};
 const doc={activeElement:inputs.get('[data-reminder-zone]'),querySelector:q=>q==='#content'?{append(d){d.isConnected=true;}}:q==='#reminder-review-dialog'?dialogs.find(d=>d.isConnected)||null:null,
 createElement(tag){a.equal(tag,'dialog');const nodes=new Map(),d={style:{},isConnected:false,innerHTML:'',setAttribute(k,v){this[k]=v;},querySelector(q){if(!nodes.has(q))nodes.set(q,{disabled:false,textContent:'',focus(){this.focused=true;}});return nodes.get(q);},remove(){this.isConnected=false;},close(){this.onclose?.();},showModal(){this.open=true;}};dialogs.push(d);return d;}};
 const ctx=vm.createContext({structuredClone,crypto:crypto.webcrypto});vm.runInContext(source,ctx);
 const host={document:doc,language:()=>l,view:()=>s.view,epoch:()=>s.epoch,busy:()=>s.busy,pending:()=>s.pending,dirtyFields:()=>s.dirty,hasOtherInput:()=>s.other,message:(...x)=>messages.push(x),submit:(...x)=>s.submit(...x),confirmed:(...x)=>typeof s.confirm==='function'?s.confirm(...x):s.confirm};
 const ui=ctx.FMZReminderUI.create(host),node=q=>dialogs.at(-1).querySelector(q);
 return {inputs,form,dialogs,messages,calls,s,ui,host,open:()=>ui.open(form),send:()=>node('[data-reminder-send]'),cancel:()=>node('[data-reminder-cancel]'),status:()=>node('[data-reminder-feedback]')};
}
for(const l of [0,1,2])test('localized review/cancel leaves exact values and focus, zero requests '+l,()=>{
 const h=harness(l),d=h.open();for(const k of ['reviewTitle','old','next','cancel','send','note'])a.ok(d.innerHTML.includes(U.words[k][l]),k);
 a.match(d.style.cssText,/100dvh/);a.equal(d.querySelector('h2').focused,true);const before=U.read(h.form);h.cancel().onclick();a.deepEqual(U.read(h.form),before);a.equal(h.inputs.get('[data-reminder-zone]').focused,true);a.equal(h.calls.length,0);
});
test('bind only handles explicit form submit; render/read/bind never submit',()=>{
 const h=harness();h.ui.bind(h.form);a.equal(h.calls.length,0);let prevented=false;h.form.onsubmit({preventDefault(){prevented=true;}});a.equal(prevented,true);a.equal(h.dialogs.length,1);a.equal(h.calls.length,0);
});
for(const bad of [' Asia/Tokyo','+01:00','<script>','x'.repeat(101)])test('invalid input preserved no send '+bad,()=>{
 const h=harness();h.inputs.get('[data-reminder-zone]').value=bad;a.equal(h.open(),undefined);a.equal(h.calls.length,0);a.equal(h.inputs.get('[data-reminder-zone]').value,bad);
});
test('unset zone is explicit null and unchanged defaults are no-op',()=>{
 const h=harness();h.inputs.get('[data-reminder-zone]').value='';for(const k of kinds)h.inputs.get('[data-reminder-kind="'+k+'"]').checked=false;
 a.equal(h.open(),undefined);a.equal(h.messages[0][0],U.words.unchanged[0]);a.equal(h.calls.length,0);
});
for(const kind of ['actor','workspace','epoch','source','version','role','consent','projection','input'])test('late '+kind+' before send blocked',async()=>{
 const h=harness();h.open();if(kind==='epoch')h.s.epoch++;else if(kind==='source')h.s.view.state.sourceHash='changed';else if(kind==='consent')h.s.view.state.consent=false;else if(kind==='projection')h.s.view.reminders.version++;else if(kind==='input')h.inputs.get('[data-reminder-zone]').value='UTC';else h.s.view[kind]=kind==='version'?2:'other';
 await h.send().onclick();a.equal(h.calls.length,0);
});
test('other dirty inputs are protected; own inputs are allowed',async()=>{
 for(const dirty of [[{value:'unrelated'}],null]){const h=harness();h.s.dirty=dirty;h.open();a.equal(h.send().disabled,true);await h.send().onclick();a.equal(h.calls.length,0);}
 const h=harness();h.s.dirty=[h.inputs.get('[data-reminder-zone]')];h.open();await h.send().onclick();a.equal(h.calls.length,1);
});
test('one click yields exact request and immutable original binding; double clicks cannot post',async()=>{
 const h=harness();h.open();await h.send().onclick();await h.send().onclick();a.equal(h.calls.length,1);const p=h.calls[0];
 a.equal(p.request.action,'reminder_preferences');a.equal(p.workspace,base.workspace);a.equal(p.version,base.version);a.deepEqual(JSON.parse(JSON.stringify(p.request.data)),U.read(h.form));a.equal(Object.isFrozen(h.ui.bindingFor(p).view.state),true);a.equal(h.messages.length,0);
});
test('uncertain retry preserves exact object/id, cancel does not replace; unknown reload retry blocked',async()=>{
 const h=harness();h.s.submit=async p=>{h.calls.push(p);h.s.pending=p;throw Error('lost');};h.open();await h.send().onclick();const p=h.s.pending;
 h.cancel().onclick();a.ok(h.ui.open(h.form,p));await h.send().onclick();a.equal(h.calls.length,2);a.equal(h.calls[0],h.calls[1]);h.cancel().onclick();
 const fresh=harness();fresh.s.pending=p;a.equal(fresh.ui.open(fresh.form,p),undefined);a.equal(fresh.calls.length,0);
});
for(const change of [p=>p.request_id='replaced',p=>p.version++,p=>p.request.data.enabled.nutrition=true])test('original envelope mutation before retry cannot replace uncertain request '+change.toString(),async()=>{
 const h=harness();h.s.submit=async p=>{h.calls.push(p);h.s.pending=p;return 'unverified';};h.open();await h.send().onclick();const p=h.s.pending;h.cancel().onclick();const d=h.ui.open(h.form,p);a.ok(d);change(p);await h.send().onclick();a.equal(h.calls.length,1);
});
test('other pending request cannot be dropped or replaced',async()=>{
 const h=harness();h.s.pending={request_id:'other'};h.open();a.equal(h.send().disabled,true);await h.send().onclick();a.equal(h.calls.length,0);a.equal(h.s.pending.request_id,'other');
});
for(const result of [false,undefined,Promise.resolve(false),()=>{throw Error('validator');}])test('HTTP confirmed without resolved true host readback validation never claims saved '+String(result),async()=>{
 const h=harness();h.s.confirm=result;h.s.submit=async p=>{h.calls.push(p);const s=clone(state);s.reminders=A.preferences(s,p.request.data);h.s.view={...clone(base),reminders:A.view(s)};return 'confirmed';};h.open();await h.send().onclick();a.equal(h.messages.length,0);a.equal(h.dialogs[0].isConnected,true);
});
test('Node validated alias readback may confirm only with host before-adopt proof; no local policy',async()=>{
 const h=harness();h.inputs.get('[data-reminder-zone]').value='US/Eastern';h.s.confirm=(b,after,data)=>a.deepEqual(after.reminders.preferences,P.validatePreferences(JSON.parse(JSON.stringify(data))))===undefined;
 h.s.submit=async p=>{h.calls.push(p);const s=clone(state);s.reminders=A.preferences(s,JSON.parse(JSON.stringify(p.request.data)));h.s.view={...clone(base),version:1,reminders:A.view(s)};return 'confirmed';};
 h.open();await h.send().onclick();a.equal(h.messages[0][0],U.words.saved[0]);a.equal(h.s.view.reminders.preferences.zone,'America/New_York');a.equal(h.calls.length,1);
});
for(const change of ['epoch','actor','workspace','role','consent'])test('loss of '+change+' during submit removes dialog without stale success/focus',async()=>{
 const h=harness();h.s.confirm=true;h.s.submit=async p=>{h.calls.push(p);if(change==='epoch')h.s.epoch++;else if(change==='consent')h.s.view.state.consent=false;else h.s.view[change]='other';return 'confirmed';};
 h.open();await h.send().onclick();a.equal(h.dialogs[0].isConnected,false);a.equal(h.messages.length,0);a.equal(h.inputs.get('[data-reminder-zone]').focused,undefined);
});
test('no pending release claim when host retains uncertain original',async()=>{
 const h=harness();h.s.confirm=true;h.s.submit=async p=>{h.calls.push(p);h.s.pending=p;return 'confirmed';};h.open();await h.send().onclick();a.equal(h.messages.length,0);a.equal(h.status().textContent,U.words.pending[0]);
});
test('busy blocks opening and Escape while in flight; later cancel still possible',async()=>{
 const h=harness();h.s.busy=true;a.equal(h.open(),undefined);h.s.busy=false;let finish;h.s.submit=()=>new Promise(r=>finish=r);const d=h.open(),running=h.send().onclick();let prevented=false;d.oncancel({preventDefault(){prevented=true;}});a.equal(prevented,true);h.cancel().onclick();a.equal(d.isConnected,true);finish('unverified');await running;h.cancel().onclick();a.equal(d.isConnected,false);
});

test('form fields have stable unique names for host navigation input preservation',()=>{
 const html=U.settings(base);for(const n of ['training','nutrition','checkin','zone'])a.equal((html.match(new RegExp('name="reminder_'+n+'"','g'))||[]).length,1);
});
function due(){
 const s=require('./reminder_fixture.cjs').seed(D.initial('B'),'reminderdue1');
 return D.transition(s,{action:'reminder_preferences',data:prefs},'member');
}
const dueBase=due(),V=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),reminders:A.view(s),capabilities:{full_day21:false}}),review=require('./reminder_review.js');
function seenHarness(l=0){
 const h=harness(l);h.s.view=V(clone(dueBase));h.s.confirm=(b,v,data,action)=>review.confirmed(b,v,h.s.epoch,data,action);
 const trigger={isConnected:true,dataset:{reminderKey:h.s.view.reminders.candidates[0].key},focus(){this.focused=true;}};
 return {...h,trigger,openSeen:p=>h.ui.openSeen(p?null:trigger,p)};
}
for(const l of [0,1,2])test('actual Node candidate opens localized review then deliberate seen, no implicit writes '+l,async()=>{
 const h=seenHarness(l),before=clone(h.s.view),d=h.openSeen();for(const k of ['seenTitle','seenNote','seenSend','simulation'])a.ok(d.innerHTML.includes(U.words[k][l]),k);a.equal(h.calls.length,0);a.deepEqual(h.s.view,before);
 h.s.submit=async p=>{h.calls.push(p);h.s.view=V(D.transition(clone(dueBase),p.request,'member'));return 'confirmed';};
 await h.send().onclick();a.equal(h.calls.length,1);a.equal(h.calls[0].request.action,'reminder_seen');a.deepEqual(Object.keys(h.calls[0].request.data),['key']);a.equal(h.messages[0][0],U.words.seenSaved[l]);a.equal(h.s.view.reminders.ledger.length,1);
 a.deepEqual(h.s.view.state.active,before.state.active);a.deepEqual(h.s.view.state.history,before.state.history);a.deepEqual(h.s.view.state.records,before.state.records);
});
test('open/cancel reminder preserves unrelated input and focus; no ledger write',()=>{
 const h=seenHarness();h.s.dirty=[{value:'8',isConnected:true}];h.openSeen();a.equal(h.send().disabled,true);h.cancel().onclick();a.equal(h.calls.length,0);a.equal(h.s.dirty[0].value,'8');a.equal(h.s.view.reminders.ledger.length,0);
});
for(const k of ['actor','workspace','epoch','role','consent','version','source','key','dirty','other','pending'])test('seen late '+k+' blocks write',async()=>{
 const h=seenHarness();h.openSeen();
 if(k==='epoch')h.s.epoch++;else if(k==='consent')h.s.view.state.consent=false;else if(k==='source')h.s.view.state.sourceHash='bad';else if(k==='key')h.trigger.dataset.reminderKey='b'.repeat(64);else if(k==='dirty')h.s.dirty=[{}];else if(k==='other')h.s.other=true;else if(k==='pending')h.s.pending={request_id:'other'};else h.s.view[k]=k==='version'?4:'other';
 await h.send().onclick();a.equal(h.calls.length,0);
});
test('seen uncertain retry with null trigger uses same payload/binding, never a new id',async()=>{
 const h=seenHarness();h.s.submit=async p=>{h.calls.push(p);h.s.pending=p;throw Error('lost');};h.openSeen();await h.send().onclick();const p=h.s.pending;h.cancel().onclick();a.ok(h.ui.openSeen(null,p));await h.send().onclick();a.equal(h.calls.length,2);a.equal(h.calls[0],h.calls[1]);a.equal(h.ui.bindingFor(p).action,'reminder_seen');
 h.cancel().onclick();const other=seenHarness();other.s.pending=p;a.equal(other.ui.openSeen(null,p),undefined);a.equal(other.calls.length,0);
});
test('seen pending envelope changed while dialog open cannot send',async()=>{
 const h=seenHarness();h.s.submit=async p=>{h.calls.push(p);h.s.pending=p;return 'unverified';};h.openSeen();await h.send().onclick();const p=h.s.pending;h.cancel().onclick();h.ui.openSeen(null,p);p.request.data.key='c'.repeat(64);await h.send().onclick();a.equal(h.calls.length,1);
});
for(const kind of ['actor','workspace','epoch','role','consent'])test('seen late '+kind+' during response clears without old success',async()=>{
 const h=seenHarness();h.s.submit=async p=>{h.calls.push(p);if(kind==='epoch')h.s.epoch++;else if(kind==='consent')h.s.view.state.consent=false;else h.s.view[kind]='other';return 'confirmed';};
 h.openSeen();await h.send().onclick();a.equal(h.dialogs[0].isConnected,false);a.equal(h.messages.length,0);
});
test('seen exact structural host validator rejects altered ledger even on HTTP confirmed',async()=>{
 const h=seenHarness();h.s.submit=async p=>{h.calls.push(p);h.s.view=V(D.transition(clone(dueBase),p.request,'member'));h.s.view.state.reminders.ledger[0].key='f'.repeat(64);return 'confirmed';};
 h.openSeen();await h.send().onclick();a.equal(h.messages.length,0);a.equal(h.dialogs[0].isConnected,true);
});
test('seen duplicate/no-current-candidate never opens a new request',()=>{
 const h=seenHarness(),p={action:'reminder_seen',data:{key:h.trigger.dataset.reminderKey}};
 h.s.view=V(D.transition(clone(dueBase),p,'member'));a.equal(h.openSeen(),undefined);a.equal(h.calls.length,0);a.doesNotMatch(U.today(h.s.view),new RegExp('data-reminder-key="'+p.data.key+'"'));
});
for(const action of ['reminder_preferences','reminder_seen'])test('real domain + host structural verifier succeeds even if host render detaches dialog: '+action,async()=>{
 const h=action==='reminder_seen'?seenHarness():harness();let s=action==='reminder_seen'?clone(dueBase):D.initial('B');
 h.s.view=V(s);h.s.confirm=(b,v,data,aName='reminder_preferences')=>review.confirmed(b,v,h.s.epoch,data,aName);
 h.s.submit=async p=>{h.calls.push(p);s=D.transition(s,p.request,'member');h.s.view=V(s);h.dialogs.at(-1).remove();return 'confirmed';};
 if(action==='reminder_seen')h.openSeen();else h.open();await h.send().onclick();
 a.equal(h.messages[0][0],U.words[action==='reminder_seen'?'seenSaved':'saved'][0]);a.equal(h.calls.length,1);
});
for(const l of [0,1,2])test('actual Node trial final day renders exact fixed UTC end and local date, never countdown '+l,()=>{
 const seeded=require('./reminder_fixture.cjs').seed(D.initial('B'),'remindertrialfinal1'),s=D.transition(seeded,{action:'reminder_preferences',data:prefs},'member'),entitlement=s.accessSource,end=entitlement.grants[0].end;
 const v=V(s);v.reminders=D.reminders(s);a.equal(v.reminders.trial.visible,true);
 const html=U.today(v,l);a.ok(html.includes(U.words.trialTitle[l]));a.ok(html.includes(U.words.trialNote[l]));a.match(html,new RegExp('data-value="'+end+'"'));a.ok(html.includes('2026-10-01T21:00:00.000Z'));a.ok(html.includes(v.reminders.trial.date));
 const no=clone(v);no.reminders.trial=P.finalTrialDay({preferences:{zone:null,enabled:prefs.enabled},entitlementSource:entitlement,now:dueBase.clock});
 a.equal(no.reminders.trial.reason,'zone_missing');a.ok(U.today(no,l).includes(U.words.zone_missing[l]));a.doesNotMatch(U.today(no,l),/data-reminder-trial-end/);
});
test('malformed/hidden trial never claims a current trial day or infers end',()=>{
 const v=V(clone(dueBase));for(const trial of [{visible:false,reason:'trial_not_active'},{visible:true,kind:'trial_final_day',endsAt:NaN},{visible:true,kind:'trial_final_day',endsAt:'2026-12-03'}]){v.reminders.trial=trial;a.doesNotMatch(U.today(v),/data-reminder-trial-end/);}
});

for(const action of ['reminder_preferences','reminder_seen'])for(const change of ['epoch','actor','workspace','consent','view-reference'])test(action+' delayed hash confirmation cannot cross '+change,async()=>{
 const h=action==='reminder_seen'?seenHarness():harness();let s=action==='reminder_seen'?clone(dueBase):D.initial('B'),release,entered;
 const started=new Promise(r=>entered=r);h.s.view=V(s);
 h.s.confirm=()=>{entered();return new Promise(r=>release=r);};
 h.s.submit=async p=>{h.calls.push(p);s=D.transition(s,p.request,'member');h.s.view=V(s);return 'confirmed';};
 if(action==='reminder_seen')h.openSeen();else h.open();const saving=h.send().onclick();await started;
 if(change==='epoch')h.s.epoch++;else if(change==='consent')h.s.view.state.consent=false;else if(change==='view-reference')h.s.view=clone(h.s.view);else h.s.view[change]='other';
 release(true);await saving;a.equal(h.messages.length,0);a.equal(h.inputs.get('[data-reminder-zone]').focused,undefined);
});



