'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

// Execute the actual candidate scripts. Fetch stays in memory; no browser/server/storage.
function setup({language=0,legacy=false}={}){
 const nodes=new Map(),requests=[],windowEvents=new Map();
 function node(){return {hidden:false,value:'',disabled:false,dataset:{},options:[{},{}],children:[],attributes:{},textContent:'',innerHTML:'',resets:0,
  setAttribute(k,v){this.attributes[k]=String(v);},addEventListener(){},focus(){},
  append(child){this.children.push(child);},replaceChildren(...children){this.textContent='';this.innerHTML='';this.children=children;},
  reset(){this.resets++;for(const el of this.elements||[])el.value='';}};}
 const get=s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);};
 const form=get('#login'),email=node(),password=node(),button=get('#login button');
 email.name='email';password.name='password';form.elements=[email,password,button];
 const context=vm.createContext({document:{querySelector:get,createElement:node,documentElement:{},body:{dataset:{}},addEventListener(){}},
  window:{addEventListener:(name,fn)=>windowEvents.set(name,fn)},location:{origin:'http://synthetic.invalid'},
  fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject})),
  FormData:class{constructor(f){this.entries=f.elements.filter(el=>el.name&&!el.disabled).map(el=>[el.name,el.value]);}[Symbol.iterator](){return this.entries[Symbol.iterator]();}},
  crypto:require('node:crypto').webcrypto,structuredClone,console,Intl,Date,
  FMZDisplay:{caption:v=>v},FMZDraftQueue:{get:async()=>null,remove:async()=>{}}});
 const run=code=>vm.runInContext(code,context);
 for(const file of ['panels.js','account_center.js','ui.js','queue_ui.js']){
  let source=fs.readFileSync(path.join(__dirname,file),'utf8');
  // Reproduce the original race after the patch by omitting only the new paints.
  if(legacy&&file==='ui.js')source=source.replaceAll('paintAuthFormPending();','');
  vm.runInContext(source,context,{filename:file});
 }
 run(`language=${language};tab='account'`);
 function type(e='B@example.invalid',p='fixture-only'){if(!email.disabled)email.value=e;if(!password.disabled)password.value=p;}
 function submit(){return form.onsubmit({target:form,preventDefault(){}});}
 function seed(actor='A',busy=false){context.next=view(actor);run(`lockQueueSession();current=next;views=[next];csrf='csrf-'+next.actor;queueVerified.add(next);tab='account';$('#app').hidden=false;$('#login').hidden=true;busy=${busy};message('new-session');`);}
 function state(){return JSON.parse(run(`JSON.stringify({actor:current?.actor,csrf,busy,epoch:uiSessionEpoch(),message:$('#message').textContent,resets:$('#login').resets})`));}
 return {context,get,form,email,password,button,requests,windowEvents,run,type,submit,seed,state};
}
function view(actor){return {actor,workspace:'workspace-'+actor,role:'member',version:1,capabilities:{full_day21:false},state:{route:'A',consent:true}};}
function respond(r,body={},status=200){r.resolve({ok:status<400,status,json:async()=>body});}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function pending(h,value){for(const el of h.form.elements)assert.equal(el.disabled,value);assert.equal(h.form.attributes['aria-busy'],String(value));}
async function readback(h,index=0){respond(h.requests[index]);await tick();assert.equal(h.requests[index+1].url,'/api/today');respond(h.requests[index+1],{views:[view('B')],csrf:'csrf-B'});}

test('original visible logout form accepts credentials then silently loses them',async()=>{
 const h=setup({legacy:true});h.seed();const logout=h.get('#logout').onclick();
 assert.equal(h.form.hidden,false);h.type();assert.equal(h.email.value,'B@example.invalid');
 await h.submit();assert.equal(h.requests.length,1);respond(h.requests[0]);await logout;
 assert.equal(h.email.value,'');assert.equal(h.password.value,'');
});

for(const language of [0,1,2])test(`deferred logout disables visible inputs/button and shows localized busy state ${language}`,async()=>{
 const h=setup({language});h.seed();const logout=h.get('#logout').onclick();
 assert.equal(h.form.hidden,false);pending(h,true);
 const status=h.form.children.find(n=>n.attributes.role==='status');assert.ok(status);
 assert.equal(status.textContent,['Even wachten…','Please wait…','Bitte warten…'][language]);assert.equal(status.attributes['aria-live'],'polite');
 assert.equal(h.requests[0].options.headers['X-CSRF'],'csrf-A');
 h.type();assert.equal(h.email.value,'');await h.submit();await h.get('#logout').onclick();assert.equal(h.requests.length,1);
 h.run('lockQueueSession()');pending(h,true); // A second queue lock/reset must not reactivate controls.
 respond(h.requests[0]);await logout;pending(h,false);assert.equal(status.hidden,true);
 h.type();const login=h.submit();assert.equal(h.requests.length,2);await readback(h,1);await login;pending(h,false);assert.equal(h.state().actor,'B');
});

test('login captures enabled controls once; stays disabled through deferred verified readback',async()=>{
 const h=setup();h.type();const login=h.submit();pending(h,true);
 assert.deepEqual(JSON.parse(h.requests[0].options.body),{email:'B@example.invalid',password:'fixture-only'});
 h.type('C@example.invalid');await h.submit();assert.equal(h.requests.length,1);
 respond(h.requests[0]);await tick();pending(h,true);assert.equal(h.requests[1].url,'/api/today');
 h.run('render()');pending(h,true);
 respond(h.requests[1],{views:[view('B')],csrf:'csrf-B'});await login;pending(h,false);assert.equal(h.state().actor,'B');
});

test('successful delayed logout unlocks only after the final reset, then accepts fresh input',async()=>{
 const h=setup();h.seed();const logout=h.get('#logout').onclick();pending(h,true);
 assert.equal(h.get('#app').hidden,true);assert.equal(h.form.resets,2);
 respond(h.requests[0]);await logout;pending(h,false);assert.equal(h.form.resets,3);
 h.type();await tick();assert.equal(h.email.value,'B@example.invalid');assert.equal(h.password.value,'fixture-only');
});

for(const kind of ['login','logout'])for(const outcome of ['network','unauthorized','denied'])test(`${kind} ${outcome} releases form and preserves original error despite monitor cleanup failure`,async()=>{
 const h=setup();if(kind==='logout')h.seed();h.type();
 h.run("FMZConnection={begin(){return 1},finish(){throw Error('cleanup-failed')}};globalThis.observedError=null;const originalError=error;error=e=>{observedError=e;originalError(e)}");
 const request=kind==='login'?h.submit():h.get('#logout').onclick();pending(h,true);
 const original=new TypeError('Failed to fetch');
 if(outcome==='network')h.requests[0].reject(original);else if(outcome==='unauthorized')respond(h.requests[0],{code:'login_required'},401);else respond(h.requests[0],{code:'workspace_denied'},403);
 await request;pending(h,false);assert.equal(h.state().busy,false);
 if(outcome==='network')assert.equal(h.context.observedError,original);else assert.equal(h.context.observedError.message,outcome==='unauthorized'?'login_required':'workspace_denied');
 assert.equal(h.get('#message').className,'error');assert.notEqual(h.state().message,'');
 h.type();const retry=h.submit();await readback(h,1);await retry;pending(h,false);assert.equal(h.state().actor,'B');
});

test('failed login readback keeps failure visible and unlocks for an explicit retry',async()=>{
 const h=setup();h.type();const login=h.submit();respond(h.requests[0]);await tick();pending(h,true);
 respond(h.requests[1],{code:'login_required'},403);await login;pending(h,false);
 assert.equal(h.form.hidden,false);assert.equal(h.state().busy,false);assert.equal(h.state().message,h.run("t('noAuth')"));
});

for(const kind of ['login','logout'])for(const outcome of ['success','network','denied'])test(`late ${kind} ${outcome} cannot reset or overwrite a newer session`,async()=>{
 const h=setup();if(kind==='logout')h.seed();h.type();const auth=kind==='login'?h.submit():h.get('#logout').onclick();
 h.seed('C',true);h.email.value='retained@example.invalid';const before=h.state();pending(h,true);
 if(outcome==='success')respond(h.requests[0]);else if(outcome==='network')h.requests[0].reject(Error('Failed to fetch'));else respond(h.requests[0],{code:'login_required'},403);
 await auth;pending(h,false);assert.deepEqual(h.state(),before);assert.equal(h.email.value,'retained@example.invalid');assert.equal(h.requests.length,1);
});

test('BFCache invalidation during login readback keeps controls locked until stale read settles',async()=>{
 const h=setup();h.type();const login=h.submit();respond(h.requests[0]);await tick();
 h.windowEvents.get('pageshow')({persisted:true});pending(h,true);const before=h.state();
 respond(h.requests[1],{views:[view('B')],csrf:'csrf-B'});await login;pending(h,false);assert.deepEqual(h.state(),before);assert.equal(h.form.hidden,false);
});

// Online proef 2026-12-20: a wrong password answers 403, which locks the session and resets the form.
// The person who just typed their e-mail keeps it; the password is cleared; the message names the fix.
test('wrong password keeps the typed e-mail, clears the password and says what to check',async()=>{
 const h=setup();h.type('sanne@example.invalid','fout-wachtwoord');const login=h.submit();
 respond(h.requests[0],{code:'auth_denied'},403);await login;pending(h,false);
 assert.equal(h.email.value,'sanne@example.invalid');assert.equal(h.password.value,'');
 assert.equal(h.state().message,'Inloggen lukt niet. Controleer je e-mail en wachtwoord.');
});

test('too many sign-in attempts says when to try again',async()=>{
 const h=setup();h.type();const login=h.submit();
 respond(h.requests[0],{code:'rate_limited'},429);await login;pending(h,false);
 assert.equal(h.state().message,'Te veel pogingen. Probeer het over 10 minuten opnieuw.');
});
