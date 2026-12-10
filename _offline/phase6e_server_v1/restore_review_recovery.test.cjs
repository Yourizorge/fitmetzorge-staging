'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const D=require('./domain.cjs'),H=require('./restore_review.js'),P=require('./panels.js'),U=require('./restore_ui.js');
const source=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');
const follow=source.slice(source.indexOf('function showRestoreReadback('),source.indexOf('function planEditor('));
const refresh=source.slice(source.indexOf('async function refresh('),source.indexOf('async function submitRequest('));
function fixture(route){
 const go=(s,action,data={},role='member')=>D.transition(s,{action,data},role);
 const apply=s=>go(route==='A'?go(go(s,'confirm'),'approve',{},'trainer'):go(s,'confirm'),'apply');
 let s=D.initial(route),row=s.recovery.rows.at(-1);s=go(s,'recovery',{id:row.id,version:row.version,value:6});s=apply(s);s=apply(go(s,'edit',{domain:'time',value:'20:00'}));
 const view=s=>({actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,state:D.view(s),capabilities:{full_day21:false}});
 const before=view(s),data={version:2},binding=H.binding(before,2,7),after=view(go(s,'restore',data));
 return {before,after,binding,data};
}
function harness(route='B',language=0){
 const f=fixture(route),nodes=[],ids=new Map(),messages=[],reads=[],navigation=[];
 function node(){const n={dataset:{},children:[],isConnected:true,disabled:false,setAttribute(){},append(x){this.children.push(x);x.parent=this;},prepend(x){this.children.unshift(x);x.parent=this;},remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);},focus(){state.focus=this;},cloneNode(){return Object.assign(node(),{dataset:{...this.dataset},textContent:this.textContent});}};nodes.push(n);return n;}
 for(const id of ['#content','#login','#app','#logout','#tab-review','#workspace','#lang','#theme'])ids.set(id,node());
 const state={epoch:7,focus:null,edits:{fields:[],meal:false,pending:false},response:()=>({views:[f.after],csrf:'fixture'}),renders:0};
 const doc={createElement:node,querySelector:q=>ids.get(q)||null,querySelectorAll:()=>nodes.filter(n=>n.isConnected&&('restoreFollowup'in n.dataset||'restoreReadAgain'in n.dataset))};
 const c=vm.createContext({document:doc,$:doc.querySelector,FMZPanels:P,FMZRestoreReview:H,FMZRestoreUI:U,current:f.before,views:[f.before],language,tab:'history',busy:false,authInFlight:false,
  uiSessionEpoch:()=>state.epoch,checkUiSession:e=>{if(e!==state.epoch)throw Object.assign(Error('stale'),{staleSession:true});},uiFailureEpoch:(e,epoch)=>e.staleSession||state.epoch!==epoch?null:epoch,
  navigationEdits:()=>state.edits,message:(...x)=>messages.push(x),requestNavigation:(fn,trigger)=>{navigation.push(trigger);if(!state.edits.fields.length)fn();},
  api:async name=>{a.equal(name,'today','recovery must never POST');reads.push(name);return state.response();},
  acceptRecoveryReadAccess:(j,b)=>{if(j.views.some(v=>v.actor===b.actor&&v.workspace===b.workspace&&v.state.consent===true))return true;c.current=null;return false;},
  render:()=>{state.renders++;for(const n of ids.get('#content').children)n.remove();}
 });
 vm.runInContext(refresh+'\n'+follow,c);
 return {...f,c,state,reads,messages,nodes,navigation,show:verified=>c.showRestoreReadback(f.binding,f.data,verified),button:key=>nodes.findLast(n=>n.isConnected&&key in n.dataset)};
}
for(const route of ['A','B'])for(const language of [0,1,2])test(route+' localized acknowledged restore recovery is read-only and exact '+language,async()=>{
 const h=harness(route,language);h.show(false);const read=h.button('restoreReadAgain');a.equal(read.textContent,P.restoreReadbackWords.read[language]);a.equal(h.reads.length,0);
 await read.onclick();a.equal(h.reads.length,1);a.equal(h.c.current,h.after);a.deepEqual(h.c.current.state.active,h.before.state.active);a.deepEqual(h.c.current.state.history,h.before.state.history);
 a.equal(h.c.current.state.review.member,false);a.equal(h.c.current.state.review.trainer,false);const open=h.button('restoreOpenProposal');a.ok(open);a.equal(open.textContent,P.restoreReadbackWords.open[language]);a.equal(h.state.focus,open);
 open.onclick();a.equal(h.c.tab,'review');a.equal(h.reads.length,1);a.equal(h.navigation.length,1);
});
test('mismatched readback retains original view and retry, then exact response recovers',async()=>{
 const h=harness();h.show(false);const wrong=structuredClone(h.after);wrong.state.review.restores=999;h.state.response=()=>({views:[wrong]});const b=h.button('restoreReadAgain');await b.onclick();a.equal(h.c.current,h.before);a.equal(b.disabled,false);a.equal(h.button('restoreOpenProposal'),undefined);a.equal(h.messages.at(-1)[0],U.words.unverified[0]);
 h.state.response=()=>({views:[h.after]});await b.onclick();a.equal(h.c.current,h.after);a.equal(h.reads.length,2);
});
test('read transport failure retains controls and input without a mutation',async()=>{const h=harness();h.show(false);h.state.response=()=>{throw Error('offline');};const b=h.button('restoreReadAgain');await b.onclick();a.equal(h.c.busy,false);a.equal(b.disabled,false);a.equal(h.c.current,h.before);a.equal(h.reads.length,1);});
for(const kind of ['field','meal','pending'])test('unsaved '+kind+' prevents readback render and retains input',async()=>{const h=harness();h.show(false);const field={value:'17',focus(){this.focused=true;}};if(kind==='field')h.state.edits.fields=[field];else h.state.edits[kind]=true;await h.button('restoreReadAgain').onclick();a.equal(h.reads.length,0);a.equal(field.value,'17');a.equal(h.c.current,h.before);});
for(const kind of ['actor','workspace','epoch','source'])test('changed '+kind+' blocks stale recovery control before request',async()=>{const h=harness();h.show(false);if(kind==='epoch')h.state.epoch++;else if(kind==='source')h.c.current.state.sourceHash='f'.repeat(64);else h.c.current={...h.before,[kind]:'other'};await h.button('restoreReadAgain').onclick();a.equal(h.reads.length,0);});
for(const kind of ['actor','workspace','epoch'])test('late '+kind+' suppresses response adoption and success',async()=>{
 const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show(false);const pending=h.button('restoreReadAgain').onclick();if(kind==='epoch')h.state.epoch++;else h.c.current={...h.before,[kind]:'other'};const selected=h.c.current;release({views:[h.after]});await pending;a.equal(h.c.current,selected);a.equal(h.button('restoreOpenProposal'),undefined);a.ok(!h.messages.some(x=>x[0]===U.words.saved[0]));
});
test('double activation produces one read while pending',async()=>{const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show(false);const b=h.button('restoreReadAgain'),one=b.onclick();await b.onclick();a.equal(h.reads.length,1);release({views:[h.after]});await one;a.equal(h.c.busy,false);});
test('revoked/missing workspace never becomes a confirmed proposal',async()=>{const h=harness();h.show(false);h.state.response=()=>({views:[]});await h.button('restoreReadAgain').onclick();a.equal(h.c.current,null);a.equal(h.button('restoreOpenProposal'),undefined);a.equal(h.c.busy,false);});
test('verified handoff respects unsaved navigation and rechecks source afterward',()=>{const h=harness();h.c.current=h.after;h.c.views=[h.after];h.show(true);const b=h.button('restoreOpenProposal');h.state.edits.fields=[{value:'18'}];b.onclick();a.equal(h.navigation.length,1);a.equal(h.c.tab,'history');h.c.current=structuredClone(h.after);h.c.current.state.review.member=true;b.onclick();a.equal(h.navigation.length,1);a.equal(h.reads.length,0);});
test('no follow-up can be fabricated for an unbound or wrong result',()=>{const h=harness();h.show(true);a.equal(h.button('restoreOpenProposal'),undefined);h.c.showRestoreReadback({...h.binding},h.data,false);a.equal(h.button('restoreReadAgain'),undefined);});
for(const kind of ['field','meal','pending'])test('input added during held restore GET blocks adoption: '+kind,async()=>{
 const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show(false);const button=h.button('restoreReadAgain'),work=button.onclick();
 const field={value:'23'};if(kind==='field')h.state.edits.fields=[field];else h.state.edits[kind]=true;
 release({views:[h.after]});await work;a.equal(h.c.current,h.before);a.equal(h.state.renders,0);a.equal(field.value,'23');a.equal(button.disabled,false);a.equal(h.button('restoreOpenProposal'),undefined);a.equal(h.reads.length,1);
 h.state.edits={fields:[],meal:false,pending:false};h.state.response=()=>({views:[h.after]});await button.onclick();a.equal(h.c.current,h.after);a.equal(h.reads.length,2);
});
test('access loss still wins over input added during held restore GET',async()=>{const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show(false);const work=h.button('restoreReadAgain').onclick();h.state.edits.fields=[{value:'23'}];release({views:[]});await work;a.equal(h.c.current,null);a.equal(h.button('restoreOpenProposal'),undefined);});
test('new session still rejects held restore GET with late input',async()=>{const h=harness();let release;h.state.response=()=>new Promise(r=>release=r);h.show(false);const work=h.button('restoreReadAgain').onclick();h.state.edits.fields=[{value:'23'}];h.state.epoch++;release({views:[h.after]});await work;a.equal(h.c.current,h.before);a.equal(h.state.renders,0);a.equal(h.state.edits.fields[0].value,'23');a.equal(h.button('restoreOpenProposal'),undefined);});
