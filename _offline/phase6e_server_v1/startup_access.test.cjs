'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

// Original UI + queue; fetch is deferred in memory. No server, browser or storage.
function setup({language=0,paintFailure=false}={}){
 const nodes=new Map(),requests=[],events=[],errors=[];
 function node(tag='div'){return {tagName:tag.toUpperCase(),hidden:false,value:'',disabled:false,dataset:{},options:[{},{}],children:[],attributes:{},textContent:'',innerHTML:'',resets:0,type:'',
  parentNode:null,rootConnected:false,get isConnected(){return this.parentNode?this.parentNode.isConnected:this.rootConnected;},
  setAttribute(k,v){this.attributes[k]=String(v);},addEventListener(){},focus(){this.focused=true;},
  append(...children){for(const el of children){el.remove();el.parentNode=this;this.children.push(el);if(this.elements&&['BUTTON','INPUT','SELECT','TEXTAREA'].includes(el.tagName))this.elements.push(el);}},
  remove(){const p=this.parentNode;if(p){p.children=p.children.filter(el=>el!==this);if(p.elements)p.elements=p.elements.filter(el=>el!==this);}this.parentNode=null;this.rootConnected=false;},
  replaceChildren(...children){for(const el of [...this.children])el.remove();this.textContent='';this.innerHTML='';this.append(...children);},
  reset(){this.resets++;for(const el of this.elements||[])el.value='';}};}
 const get=s=>{if(!nodes.has(s)){const el=node(s.endsWith('button')?'button':'div');el.rootConnected=true;nodes.set(s,el);}return nodes.get(s);};
 const form=get('#login'),email=node('input'),password=node('input'),button=get('#login button');
 email.name='email';email.type='email';password.name='password';password.type='password';button.type='submit';form.elements=[];form.append(email,password,button);
 const context=vm.createContext({document:{readyState:'loading',querySelector:get,createElement:node,documentElement:{},body:{dataset:{}},addEventListener:(name,fn,options)=>events.push({name,fn,capture:!!options?.capture})},
  window:{addEventListener(){}},location:{origin:'http://synthetic.invalid'},
  fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject})),
  FormData:class{constructor(f){this.entries=f.elements.filter(el=>el.name&&!el.disabled).map(el=>[el.name,el.value]);}[Symbol.iterator](){return this.entries[Symbol.iterator]();}},
  crypto:require('node:crypto').webcrypto,structuredClone,console,Intl,Date,
  FMZDisplay:{caption:v=>v},FMZDraftQueue:{get:async()=>null,remove:async()=>{}}});
 const run=code=>vm.runInContext(code,context);
 for(const file of ['panels.js','account_center.js','ui.js','queue_ui.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context,{filename:file});
 context.collectError=e=>errors.push(e);
 run(`language=${language};tab='account';const savedError=error;error=e=>{collectError(e);savedError(e)};const observedRefresh=refresh;globalThis.startupPromise=null;refresh=function(...args){const p=observedRefresh(...args);globalThis.originalStartupPromise=p;return p;};`);
 if(paintFailure)run("const savedPaint=paintAuthFormPending;paintAuthFormPending=()=>{if(globalThis.throwPaint)throw Error('paint_failure');savedPaint()}");
 const source=fs.readFileSync(path.join(__dirname,'startup_access.js'),'utf8');vm.runInContext(source,context,{filename:'startup_access.js'});
 // Observe the public wrapper's result without replacing original refresh logic.
 run('const guardedRefresh=refresh;refresh=function(...args){const p=guardedRefresh(...args);globalThis.startupPromise=p;return p;}');
 function start(){for(const e of [...events.filter(e=>e.name==='DOMContentLoaded'&&e.capture),...events.filter(e=>e.name==='DOMContentLoaded'&&!e.capture)])e.fn();return context.startupPromise;}
 function type(){if(!email.disabled)email.value='B@example.invalid';if(!password.disabled)password.value='synthetic-only';}
 function submit(){return form.onsubmit({target:form,preventDefault(){}});}
 const cancel=form.children.find(n=>Object.hasOwn(n.dataset,'startupCancel')),status=form.children.find(n=>n.id==='startup-access-status');
 const state=()=>JSON.parse(run("JSON.stringify({phase:FMZStartupAccess.state(),epoch:uiSessionEpoch(),actor:current?.actor,busy,authInFlight,csrf,message:$('#message').textContent,resets:$('#login').resets})"));
 return {run,context,form,email,password,button,cancel,status,requests,errors,start,type,submit,state,source};
}
function view(actor){return {actor,workspace:'workspace-'+actor,role:'member',version:1,capabilities:{full_day21:false},state:{route:'A',consent:true}};}
function respond(request,body={},status=200){request.resolve({ok:status<400,status,json:async()=>body});}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function locked(h,value){for(const el of [h.email,h.password,h.button])assert.equal(el.disabled,value);assert.equal(h.form.attributes['aria-busy'],String(value));}
function detached(h){for(const el of [h.status,h.cancel]){assert.equal(el.isConnected,false);assert.equal(el.parentNode,null);assert.equal(h.form.children.includes(el),false);}assert.equal(h.form.elements.includes(h.cancel),false);assert.deepEqual(h.form.children.filter(el=>el.tagName==='BUTTON'),[h.button]);}
async function login(h){h.type();const p=h.submit();const index=h.requests.length-1;assert.equal(h.requests[index].url,'/api/login');respond(h.requests[index]);await tick();respond(h.requests[index+1],{views:[view('B')],csrf:'csrf-B'});await p;return p;}

for(const language of [0,1,2])test(`initial held 401 locks input before original refresh and then permits login (${language})`,async()=>{
 const h=setup({language});assert.equal(h.requests.length,0);locked(h,true);assert.equal(h.cancel.disabled,false);
 assert.equal(h.cancel.isConnected,true);assert.equal(h.status.isConnected,true);assert.equal(h.form.children.filter(el=>el.tagName==='BUTTON').length,2);
 assert.equal(h.cancel.type,'button');assert.equal(h.status.attributes.role,'status');assert.equal(h.status.attributes['aria-live'],'polite');
 assert.equal(h.cancel.textContent,['Onderbreken en aanmelden','Interrupt and sign in','Unterbrechen und anmelden'][language]);
 assert.equal(h.status.textContent,['Bestaande toegang controleren… Je kunt daarna aanmelden.','Checking existing access… You can sign in afterwards.','Vorhandenen Zugriff prüfen… Danach kannst du dich anmelden.'][language]);
 const startup=h.start();h.type();await h.submit();assert.equal(h.email.value,'');assert.equal(h.requests.length,1);
 h.run('paintAuthFormPending()');locked(h,true);assert.equal(h.cancel.disabled,false);
 respond(h.requests[0],{code:'login_required'},401);await assert.rejects(startup);locked(h,false);assert.equal(h.state().phase,'settled');
 detached(h);h.run('paintAuthFormPending()');detached(h);
 // Simply not signed in yet is no error: the login form shows without a warning.
 assert.equal(h.errors.length,0);assert.equal(h.state().message,'');
 await login(h);assert.equal(h.state().actor,'B');assert.equal(h.requests.length,3);
});

for(const outcome of ['401','200','transport'])test(`interrupt is local; late ${outcome} cannot change a newly logged-in account`,async()=>{
 const h=setup(),startup=h.start();assert.equal(h.cancel.onclick(),true);locked(h,false);assert.equal(h.email.focused,true);
 detached(h);
 assert.equal(h.requests.length,1);assert.equal(h.state().phase,'interrupted');const epoch=h.state().epoch;
 assert.equal(h.cancel.onclick(),false);assert.equal(h.state().epoch,epoch);await login(h);
 h.email.value='retained';const before=h.state();
 if(outcome==='401')respond(h.requests[0],{code:'login_required'},401);
 else if(outcome==='200')respond(h.requests[0],{views:[view('A')],csrf:'csrf-A'});
 else h.requests[0].reject(new TypeError('synthetic transport abort'));
 await assert.rejects(startup);assert.deepEqual(h.state(),before);assert.equal(h.email.value,'retained');assert.equal(h.errors.length,0);
 detached(h);
 assert.deepEqual(h.requests.map(r=>r.url),['/api/today','/api/login','/api/today']);
});

test('transport abort preserves the same error and reopens login without a retry',async()=>{
 const h=setup(),startup=h.start(),original=new TypeError('synthetic abort');h.requests[0].reject(original);
 await assert.rejects(startup,e=>e===original);assert.equal(h.errors[0],original);locked(h,false);assert.equal(h.requests.length,1);
 detached(h);
 await login(h);assert.equal(h.state().actor,'B');
});

for(const status of [200,401])test(`interrupted read's late ${status} preserves credentials still being typed`,async()=>{
 const h=setup(),startup=h.start();h.cancel.onclick();h.type();const before=h.state();
 respond(h.requests[0],status===200?{views:[view('A')],csrf:'csrf-A'}:{code:'login_required'},status);
 await assert.rejects(startup);assert.deepEqual(h.state(),before);locked(h,false);
 assert.equal(h.email.value,'B@example.invalid');assert.equal(h.password.value,'synthetic-only');assert.equal(h.requests.length,1);
});

test('a permanently held original request does not prevent explicit local interruption and login',async()=>{
 const h=setup();h.start();h.cancel.onclick();await login(h);
 assert.equal(h.state().actor,'B');assert.equal(h.state().phase,'interrupted');locked(h,false);
 assert.deepEqual(h.requests.map(r=>r.url),['/api/today','/api/login','/api/today']);
});

test('initial successful access retains original adoption and performs one GET only',async()=>{
 const h=setup(),startup=h.start();respond(h.requests[0],{views:[view('A')],csrf:'csrf-A'});await startup;
 assert.equal(h.state().actor,'A');assert.equal(h.state().phase,'settled');locked(h,false);assert.equal(h.requests.length,1);
 detached(h);
 assert.equal(h.cancel.onclick(),false);
});

test('interrupt before DOMContentLoaded suppresses only that startup call',async()=>{
 const h=setup();assert.equal(h.cancel.onclick(),true);await h.start();assert.equal(h.requests.length,0);
 await login(h);assert.equal(h.state().actor,'B');assert.deepEqual(h.requests.map(r=>r.url),['/api/login','/api/today']);
});

test('late startup completion never unlocks a newer auth operation',async()=>{
 const h=setup(),startup=h.start();h.cancel.onclick();h.type();const auth=h.submit();locked(h,true);
 const before=h.state();respond(h.requests[0],{code:'login_required'},401);await assert.rejects(startup);
 locked(h,true);assert.deepEqual(h.state(),before);
 respond(h.requests[1]);await tick();respond(h.requests[2],{views:[view('B')],csrf:'csrf-B'});await auth;locked(h,false);
});

test('new explicit auth supersedes startup ownership without changing its flags',async()=>{
 const h=setup(),startup=h.start();h.run("authInFlight=true;busy=true;globalThis.externalAuth=api('login',{email:'synthetic'});paintAuthFormPending()");
 assert.equal(h.state().phase,'superseded');locked(h,true);const before=h.state();
 detached(h);
 respond(h.requests[0],{views:[view('A')],csrf:'csrf-A'});await assert.rejects(startup);assert.deepEqual(h.state(),before);locked(h,true);
 detached(h);
 respond(h.requests[1]);await h.context.externalAuth;
});

test('diagnostic/paint failures cannot replace the original rejection',async()=>{
 const h=setup({paintFailure:true}),startup=h.start(),original=new TypeError('synthetic primary');
 h.context.throwPaint=true;h.context.collectError=()=>{throw Error('diagnostic failure');};h.requests[0].reject(original);
 await assert.rejects(startup,e=>e===original);assert.equal(h.state().phase,'settled');
 detached(h);
});

test('duplicate inclusion cannot create another startup owner or control',async()=>{
 const h=setup(),before=h.form.children.length;vm.runInContext(h.source,h.context);assert.equal(h.form.children.length,before);
 const startup=h.start();assert.equal(h.requests.length,1);respond(h.requests[0],{views:[],csrf:'csrf-empty'});await startup;
});
