'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const M=require('./meal_moment_preview.cjs'),H=require('./plan_apply_review.js'),P=require('./panels.js'),U=require('./plan_apply_ui.js'),Projection=require('./reminder_projection.js');
const source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
const follow=source.slice(source.indexOf('function showPlanApplyRecovery('),source.indexOf('async function act('));
const refresh=source.slice(source.indexOf('async function refresh('),source.indexOf('async function submitRequest('));
const cache=new Map();
function fixture(route,physical){
 const key=route+physical;if(cache.has(key))return structuredClone(cache.get(key));
 const m=M.createModel('cohesion'),name=route==='A'?'trainee1':'cohesion1';
 const go=(action,data={},who=name)=>{const v=m.view(who);return m.execute(who,{workspace:v.workspace,version:v.version,request_id:crypto.randomUUID(),request:{action,data}});};
 if(!physical||route==='A')for(const row of m.view(name).state.recovery.rows.filter(r=>r.value===null))go('recovery',{id:row.id,version:row.version,value:row.metric==='sleep'?480:7});
 go('edit',physical&&route==='B'?{domain:'nutrition_moment',value:'20:00'}:{domain:'time',value:'20:00'});go('confirm');if(route==='A')go('approve',{},'coach1');
 const before=m.view(name),payload={workspace:before.workspace,version:before.version,request_id:crypto.randomUUID(),request:{action:'apply',data:{}}};m.execute(name,payload);
 const f=JSON.parse(JSON.stringify({before,after:m.view(name),payload}));cache.set(key,f);return structuredClone(f);
}
function harness(route='B',physical=true,language=0){
 const f=fixture(route,physical),binding=H.binding(f.before,7);a.ok(binding);a.equal(H.request(binding,f.payload),true);
 const nodes=[],ids=new Map(),messages=[],reads=[],navigation=[];
 function node(){const n={dataset:{},children:[],isConnected:true,disabled:false,setAttribute(){},append(x){this.children.push(x);x.parent=this;},prepend(x){this.children.unshift(x);x.parent=this;},remove(){this.isConnected=false;for(const child of this.children)child.remove();if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);},focus(){state.focus=this;},cloneNode(){return Object.assign(node(),{dataset:{...this.dataset},textContent:this.textContent});}};nodes.push(n);return n;}
 for(const id of ['#content','#login','#app','#logout','#tab-history','#workspace','#lang','#theme'])ids.set(id,node());
 const state={epoch:7,focus:null,edits:{fields:[],meal:false,pending:false},response:()=>({views:[f.after],csrf:'fixture'}),renders:0,confirm:null};
 const doc={createElement:node,querySelector:q=>ids.get(q)||null,querySelectorAll:()=>nodes.filter(n=>n.isConnected&&('applyRecovery'in n.dataset||'applyReadAgain'in n.dataset))};
 const c=vm.createContext({document:doc,$:doc.querySelector,FMZPanels:P,FMZPlanApplyReview:{...H,confirmed:(...args)=>state.confirm?state.confirm(...args):H.confirmed(...args)},FMZPlanApplyUI:U,FMZReminderProjection:Projection,current:f.before,views:[f.before],language,tab:'review',busy:false,authInFlight:false,
  uiSessionEpoch:()=>state.epoch,checkUiSession:e=>{if(e!==state.epoch)throw Object.assign(Error('stale'),{staleSession:true});},uiFailureEpoch:(e,epoch)=>e.staleSession||state.epoch!==epoch?null:epoch,
  navigationEdits:()=>state.edits,message:(...x)=>messages.push(x),requestNavigation:(fn,trigger)=>{navigation.push(trigger);if(!state.edits.fields.length)fn();},
  api:async name=>{a.equal(name,'today','recovery must never POST');reads.push(name);return state.response();},
  acceptRecoveryReadAccess:(j,b)=>{if(j.views.some(v=>v.actor===b.actor&&v.workspace===b.workspace&&v.state.consent===true))return true;c.current=null;return false;},
  render:()=>{state.renders++;for(const n of [...ids.get('#content').children])n.remove();}
 });
 vm.runInContext(refresh+'\n'+follow,c);
 return {...f,binding,c,state,reads,messages,nodes,navigation,show:()=>c.showPlanApplyRecovery(binding),button:key=>nodes.findLast(n=>n.isConnected&&key in n.dataset)};
}
for(const [route,physical]of [['A',false],['B',false],['B',true]])for(const language of [0,1,2])test(route+'/'+physical+' localized recovery verifies exact target and historical approvals '+language,async()=>{
 const h=harness(route,physical,language);h.show();const read=h.button('applyReadAgain');a.equal(read.textContent,P.planApplyRecoveryWords.read[language]);a.equal(h.reads.length,0);await read.onclick();
 a.equal(h.reads.length,1);a.equal(h.c.current,h.after);a.deepEqual(h.after.state.history.slice(0,-1),h.before.state.history);a.deepEqual(h.after.state.active,{...h.before.state.review.target,version:h.before.state.active.version+1});a.equal(h.after.state.review,null);a.equal(h.after.state.history.at(-1).approvals.member,true);a.equal(h.after.state.history.at(-1).approvals.trainer,route==='A'?true:null);
 const open=h.button('applyOpenHistory');a.ok(open);a.equal(h.state.focus,open);a.equal(open.textContent,P.planApplyRecoveryWords.open[language]+' '+h.binding.nextVersion);await open.onclick();a.equal(h.c.tab,'history');a.equal(h.reads.length,1);
});
for(const kind of ['active','history','records','source','approval','capability'])test('mismatched '+kind+' stays unverified and exact later read recovers',async()=>{
 const h=harness();h.show();const wrong=structuredClone(h.after);if(kind==='active')wrong.state.active.version++;else if(kind==='history')wrong.state.history[0].version=999;else if(kind==='records')wrong.state.records[0].actual.reps=99;else if(kind==='source')wrong.state.sourceHash='f'.repeat(64);else if(kind==='approval')wrong.state.history.at(-1).approvals.member=false;else wrong.capabilities.full_day21=true;
 h.state.response=()=>({views:[wrong]});const b=h.button('applyReadAgain');await b.onclick();a.equal(h.c.current,h.before);a.equal(b.disabled,false);a.equal(h.button('applyOpenHistory'),undefined);h.state.response=()=>({views:[h.after]});await b.onclick();a.equal(h.c.current,h.after);a.equal(h.reads.length,2);
});
test('transport failure retains original view and retry control',async()=>{const h=harness();h.show();h.state.response=()=>{throw Error('offline');};const b=h.button('applyReadAgain');await b.onclick();a.equal(h.c.busy,false);a.equal(b.disabled,false);a.equal(h.c.current,h.before);a.equal(h.reads.length,1);});
for(const kind of ['field','meal','pending'])test('existing '+kind+' input blocks reading without mutation',async()=>{const h=harness();h.show();const field={value:'17',focus(){this.focused=true;}};if(kind==='field')h.state.edits.fields=[field];else h.state.edits[kind]=true;await h.button('applyReadAgain').onclick();a.equal(h.reads.length,0);a.equal(field.value,'17');a.equal(h.c.current,h.before);});
for(const phase of ['fetch','hash'])for(const kind of ['actor','workspace','epoch','input'])test('late '+kind+' during '+phase+' prevents adoption/input loss',async()=>{
 const h=harness();let release,entered;const started=new Promise(r=>entered=r);
 if(phase==='fetch')h.state.response=()=>{entered();return new Promise(r=>release=()=>r({views:[h.after]}));};
 else h.state.confirm=async(...args)=>{entered();await new Promise(r=>release=r);return H.confirmed(...args);};
 h.show();const work=h.button('applyReadAgain').onclick();await started;
 if(kind==='epoch')h.state.epoch++;else if(kind==='input')h.state.edits.fields=[{value:'23'}];else h.c.current={...h.before,[kind]:'other'};
 const selected=h.c.current;release();await work;a.equal(h.c.current,selected);a.equal(h.state.renders,0);a.equal(h.button('applyOpenHistory'),undefined);a.ok(!h.messages.some(x=>x[0]===U.words.saved[0]));if(kind==='input')a.equal(h.state.edits.fields[0].value,'23');
});
test('double activation produces one read',async()=>{const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show();const b=h.button('applyReadAgain'),one=b.onclick();await b.onclick();a.equal(h.reads.length,1);release({views:[h.after]});await one;a.equal(h.c.busy,false);});
test('missing workspace clears access instead of confirming',async()=>{const h=harness();h.show();h.state.response=()=>({views:[]});await h.button('applyReadAgain').onclick();a.equal(h.c.current,null);a.equal(h.button('applyOpenHistory'),undefined);});
test('history handoff respects input navigation and rejects changed identity',async()=>{const h=harness();h.show();await h.button('applyReadAgain').onclick();const b=h.button('applyOpenHistory');h.state.edits.fields=[{value:'18'}];await b.onclick();a.equal(h.navigation.length,1);a.equal(h.c.tab,'review');h.c.current={...h.after,actor:'other'};await b.onclick();a.equal(h.navigation.length,1);});
test('unapproved proposal or fabricated binding cannot offer recovery',()=>{const h=harness();h.c.current.state.review.member=false;h.show();a.equal(h.button('applyReadAgain'),undefined);const j=harness();j.c.showPlanApplyRecovery({...j.binding});a.equal(j.button('applyReadAgain'),undefined);});
