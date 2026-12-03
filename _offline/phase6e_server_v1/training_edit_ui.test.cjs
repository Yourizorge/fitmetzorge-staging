'use strict';
// UI control tests with minimal DOM doubles and the existing pure domain/helper.
// No real browser, transport, account, database or server-authority claim.
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const crypto=require('node:crypto'),D=require('./domain.cjs'),H=require('./training_edit_review.js');
const source=fs.readFileSync(__dirname+'/training_edit_ui.js','utf8');
function fixture(){
 const s=D.initial('B'),view={actor:'synthetic-member',workspace:'synthetic-workspace',role:'member',version:s.revision,
  state:JSON.parse(JSON.stringify(D.view(s))),capabilities:{full_day21:false}};
 const b=H.binding(view,{domain:'training_exercise',session:0,index:0},7);a.ok(b);
 const raw=Object.fromEntries(['exercise','sets','reps','rest','rir','rpe'].map(k=>[k,b.row[k]===null?'':String(b.row[k])]));
 raw.reps=String(b.row.reps===b.rule.reps.min?b.rule.reps.max:b.rule.reps.min);
 const data=H.input(b,raw);a.ok(data);a.equal(H.changed(b,data),true);
 return {view,b,raw,data};
}
function harness({helper=H,language=0}={}){
 const f=fixture(),fields=Object.entries(f.raw).map(([name,value])=>({name,value,validity:{badInput:false},isConnected:true,focus(){this.focused=true;}}));
 fields.namedItem=name=>fields.find(x=>x.name===name)||null;
 const form={dataset:{exercise:'0:0'},elements:fields,isConnected:true,querySelector:()=>fields[0]};fields.forEach(x=>x.form=form);
 const trigger={isConnected:true,focus(){this.focused=true;}},messages=[],calls=[],dialogs=[];
 const state={view:f.view,epoch:7,pending:null,busy:false,dirty:[],submit:async p=>{calls.push(p);return 'unverified';}};
 const document={
  querySelector(selector){if(selector==='#content')return {append(d){d.isConnected=true;}};if(selector==='#training-edit-dialog')return dialogs.find(d=>d.isConnected)||null;if(selector==='[data-exercise="0:0"]')return form;return null;},
  createElement(tag){a.equal(tag,'dialog');const nodes=new Map();const dialog={isConnected:false,innerHTML:'',attrs:{},shown:false,
   setAttribute(k,v){this.attrs[k]=v;},querySelector(k){if(!nodes.has(k))nodes.set(k,{disabled:false,textContent:'',focus(){this.focused=true;}});return nodes.get(k);},
   showModal(){this.shown=true;},close(){this.closed=true;this.onclose?.();},remove(){this.isConnected=false;}};dialogs.push(dialog);return dialog;}
 };
 const context=vm.createContext({FMZTrainingEditReview:helper,crypto:crypto.webcrypto});vm.runInContext(source,context);
 const host={document,language:()=>language,view:()=>state.view,epoch:()=>state.epoch,busy:()=>state.busy,pending:()=>state.pending,
  dirtyFields:()=>state.dirty,message:(...args)=>messages.push(args),submit:p=>state.submit(p)};
 const ui=context.FMZTrainingEditUI.create(host);
 return {...f,form,fields,trigger,messages,calls,dialogs,state,words:context.FMZTrainingEditUI.words,ui,
  open:p=>ui.open(form,trigger,p),send:()=>dialogs.at(-1).querySelector('[data-training-edit-send]'),
  cancel:()=>dialogs.at(-1).querySelector('[data-training-edit-cancel]'),feedback:()=>dialogs.at(-1).querySelector('[data-training-edit-feedback]'),
  request(){return {workspace:f.view.workspace,version:f.view.version,request_id:'11111111-1111-4111-8111-111111111111',request:{action:'edit',data:f.data}};}};
}
for(const kind of ['absent','empty','binding','input','changed','current','confirmed'])test('missing helper dependency '+kind+' produces unavailable without a dialog or dispatch',()=>{
 const helper=kind==='absent'?null:kind==='empty'?{}:{...H,[kind]:undefined};const h=harness({helper});
 a.doesNotThrow(()=>h.open());a.equal(h.dialogs.length,0);a.equal(h.calls.length,0);
 a.deepEqual(h.messages,[[h.words.unavailable[0],true]]);a.equal(h.fields.namedItem('reps').value,h.raw.reps);
});
test('absent browser global is blocked too',()=>{
 const h=harness({helper:undefined}); // default supplies real helper; separate VM deliberately lacks the global
 const context=vm.createContext({crypto:crypto.webcrypto});vm.runInContext(source,context);
 context.FMZTrainingEditUI.create({document:{querySelector:()=>null},view:()=>h.view,epoch:()=>7,busy:()=>false,language:()=>0,message:(...m)=>h.messages.push(m)}).open(h.form,h.trigger);
 a.deepEqual(h.messages,[[h.words.unavailable[0],true]]);
});
for(const kind of ['missing','other','clone','changedPayload'])test('retry '+kind+' cannot dispatch a detached or mismatched request',async()=>{
 const h=harness(),p=h.request();h.state.pending=kind==='missing'?null:kind==='clone'?structuredClone(p):kind==='other'?{...p,request_id:'different'}:p;
 if(kind==='changedPayload')p.request.data={...p.request.data,value:{...p.request.data.value,reps:p.request.data.value.reps+1}};
 h.open(p);a.equal(h.send().disabled,true);a.equal(h.feedback().textContent,h.words.pending[0]);await h.send().onclick();a.equal(h.calls.length,0);
});
test('pending cleared after review opens blocks retry at the click boundary',async()=>{
 const h=harness(),p=h.request();h.state.pending=p;h.open(p);a.equal(h.send().disabled,false);
 h.state.pending=null;await h.send().onclick();a.equal(h.calls.length,0);a.equal(h.feedback().textContent,h.words.pending[0]);
});
test('valid retry dispatches exactly the original object once; does not create an apply',async()=>{
 const h=harness(),p=h.request();h.state.pending=p;h.open(p);await h.send().onclick();await h.send().onclick();
 a.equal(h.calls.length,1);a.equal(h.calls[0],p);a.equal(h.calls[0].request.action,'edit');a.equal(h.state.pending,p);
});
for(const language of [0,1,2])test('exercise captions choose only locale '+language,()=>{
 const h=harness({language}),d=h.open(),choice=h.b.choices.find(x=>x.id===h.b.row.exercise);
 a.ok(Array.isArray(choice.label));a.ok(d.innerHTML.includes(choice.label[language]));a.ok(!d.innerHTML.includes(choice.label.join(',')));
 a.ok(d.innerHTML.includes(h.words.title[language]));a.ok(d.innerHTML.includes(h.words.note[language]));
});
test('opening/cancelling retains input and source metadata with no requests',()=>{
 const h=harness(),old=JSON.stringify(h.view),raw=h.fields.map(x=>x.value),d=h.open();
 a.equal(d.attrs['aria-labelledby'],'training-edit-title');a.equal(d.querySelector('h2').focused,true);a.equal(d.shown,true);
 a.ok(d.innerHTML.includes(h.b.catalog.id));a.ok(d.innerHTML.includes(h.b.source));
 h.cancel().onclick();a.equal(d.isConnected,false);a.equal(h.trigger.focused,true);a.deepEqual(h.fields.map(x=>x.value),raw);a.equal(JSON.stringify(h.view),old);a.equal(h.calls.length,0);
});
test('another dirty form blocks proposal and cancellation preserves both forms',async()=>{
 const h=harness(),other={form:{},value:'do-not-discard'};h.state.dirty=[h.fields[0],other];h.open();a.equal(h.send().disabled,true);
 await h.send().onclick();a.equal(h.calls.length,0);h.cancel().onclick();a.equal(other.value,'do-not-discard');
});
test('other dirty input appearing after opening blocks dispatch',async()=>{
 const h=harness();h.open();h.state.dirty=[{form:{},value:'late'}];await h.send().onclick();a.equal(h.calls.length,0);a.equal(h.feedback().textContent,h.words.dirty[0]);
});
for(const kind of ['epoch','actor','source','input'])test('late '+kind+' invalidates old confirmation',async()=>{
 const h=harness();h.open();if(kind==='epoch')h.state.epoch++;else if(kind==='actor')h.state.view={...h.view,actor:'other'};else if(kind==='source')h.view.state.sourceRevision++;else h.fields.namedItem('reps').value='999';
 await h.send().onclick();a.equal(h.calls.length,0);a.equal(h.feedback().textContent,h.words.changed[0]);
});
test('unverified response never adopts returned state or reports saved',async()=>{
 const h=harness(),old=JSON.stringify(h.view);h.open();await h.send().onclick();
 a.equal(h.calls.length,1);a.equal(JSON.stringify(h.view),old);a.equal(h.feedback().textContent,h.words.unverified[0]);a.equal(h.dialogs[0].isConnected,true);a.equal(h.cancel().disabled,false);
 a.equal(h.fields.namedItem('reps').value,h.raw.reps);a.ok(!h.messages.some(m=>m[0]===h.words.saved[0]));
});
test('in-flight cancellation is held; duplicate click does not dispatch twice',async()=>{
 const h=harness();let release;h.state.submit=p=>{h.calls.push(p);return new Promise(r=>release=r);};h.open();const sending=h.send().onclick();
 a.equal(h.cancel().disabled,true);h.cancel().onclick();a.equal(h.dialogs[0].isConnected,true);let prevented=false;h.dialogs[0].oncancel({preventDefault(){prevented=true;}});a.equal(prevented,true);
 await h.send().onclick();a.equal(h.calls.length,1);release('unverified');await sending;a.equal(h.cancel().disabled,false);
});
test('HTML metacharacters in captions and technical source metadata remain text',()=>{
 // Presentation-only unsafe fixture: helper authority is intentionally doubled.
 const f=fixture(),bad='<img src=x onerror="bad()">&\'"',token={...f.b,catalog:{id:bad,version:1},source:bad,
  choices:f.b.choices.map(x=>({...x,label:[bad,bad,bad]}))};
 const helper={binding:()=>token,input:()=>f.data,changed:()=>true,current:()=>true,confirmed:async()=>false};
 const h=harness({helper}),html=h.open().innerHTML;
 a.doesNotMatch(html,/<img|<script|onerror="/);a.match(html,/&lt;img src=x onerror=&quot;bad\(\)&quot;&gt;&amp;&#39;&quot;/);
 a.equal(h.calls.length,0);h.cancel().onclick();a.equal(h.calls.length,0);
});
