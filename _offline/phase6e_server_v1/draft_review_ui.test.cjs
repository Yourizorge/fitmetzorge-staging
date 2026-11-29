'use strict';
// DOM/HTTP/storage doubles for event ordering; not PG/Auth/browser evidence.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const Q=require('./draft_queue.js'),R=require('./draft_review.js'),D=require('./domain.cjs');
const actor='00000000-0000-4000-8000-000000000001',workspace='00000000-0000-4000-8000-000000000002';
test('preview launcher is explicit loopback-only configuration; importing does not start it',()=>{
 const {argumentsFor}=require('./draft_review_browser.cjs');
 assert.deepEqual(argumentsFor(['--preview']).at(-1),{preview:true,port:18771});
 assert.equal(argumentsFor(['--preview','--port=18772']).at(-1).port,18772);
 for(const args of [[],['--preview','--host=0.0.0.0'],['--preview','--port=443'],['--preview','--port=65536'],['--preview','--port=oops']])assert.throws(()=>argumentsFor(args));
});
test('HTML, local fixtures, server and product inventories all ship the review module',()=>{
 const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
 assert.ok(read('ui.html').indexOf('/draft_review.js')<read('ui.html').indexOf('/queue_ui.js'));
 for(const file of ['server.py','ci.py','release_train.py','workday_release.py','account_center_fixture_browser.cjs','offline_shell_local.cjs'])assert.ok(read(file).includes("'draft_review.js'"),file);
 for(const file of ['draft_review.test.cjs','draft_review_ui.test.cjs','draft_review_browser.cjs'])assert.ok(read('ci.py').includes("'"+file+"'"),file);
});
async function setup(language=1){
 let focused,posts=0,replacements=0,outcome='conflict',failure=false;
 class Node {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;}
  append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;}reset(){}setAttribute(){}focus(){focused=this;}
  querySelectorAll(selector){const key=selector.startsWith('[data-')?selector.slice(6,-1).replace(/-([a-z])/g,(_,s)=>s.toUpperCase()):null;return this.children.flatMap(c=>[...(key?Object.hasOwn(c.dataset,key):c.tag===selector)?[c]:[],...c.querySelectorAll(selector)]);}
  querySelector(s){return this.querySelectorAll(s)[0]||null;}
 }
 const state=D.initial('A'),row=state.recovery.rows.find(r=>r.metric==='recovery');
 const initial={actor,workspace,role:'member',version:1,capabilities:{registration12:false},state};
 const e=await Q.create(initial,{workspace,version:1,request_id:crypto.randomUUID(),request:{action:'recovery',data:{id:row.id,version:row.version,value:7}}});
 let stored=e,server={...initial,version:2,state:D.transition(state,{action:'recovery',data:{id:row.id,version:row.version,value:9}},'member')};
 const nodes=new Map(),messages=[];
 const ctx=vm.createContext({console,crypto,structuredClone,WeakSet,Map,Intl,Date,language,current:null,views:[],csrf:'csrf',pendingRequest:null,busy:false,
  $:id=>{if(!nodes.has(id))nodes.set(id,new Node('div'));return nodes.get(id);},document:{createElement:tag=>new Node(tag)},window:{addEventListener(){}},t:k=>k,error:e=>messages.push(e.message),message:m=>messages.push(m),render(){},act(){},
  FMZDraftReview:R,FMZDraftQueue:{...Q,get:async()=>stored,replace:async(old,next)=>{if(failure)throw Error('draft_storage');assert.equal(old.hash,stored.hash);stored=next;replacements++;},remove:async()=>{stored=null;}},
  api:async route=>{if(route==='today')return {views:[structuredClone(server)],csrf:'fresh'};posts++;if(outcome==='conflict')throw Object.assign(Error('version_conflict'),{confirmed:true});if(outcome==='unknown')throw Error('lost_response');return {ok:true};}
 });
 vm.runInContext("async function refresh(){const j=await api('today');views=j.views;current=views[0];csrf=j.csrf;render();}async function submitRequest(p){try{await api('action',p);pendingRequest=null;}catch(e){pendingRequest=e.confirmed?null:p;}}",ctx);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'queue_ui.js'),'utf8'),ctx);
 ctx.current=initial;ctx.views=[initial];vm.runInContext('queueVerified.add(current)',ctx);
 const run=code=>vm.runInContext(code,ctx),find=selector=>ctx.$('#queued').querySelector(selector);
 async function reject(){ctx.p=e.payload;await assert.rejects(run("api('action',p)"),/version_conflict/);await run('showQueue()');}
 async function open(){await reject();await find('[data-queue-review]').onclick();assert.ok(find('[data-queue-comparison]'));}
 return {ctx,run,find,open,reject,e,messages,get:()=>stored,posts:()=>posts,replacements:()=>replacements,focus:()=>focused,server:()=>server,
  change:fn=>fn(server),failStorage:()=>failure=true,outcome:value=>outcome=value};
}
for(const language of [0,1,2])test(`language ${language}: compare, cancel and explicit new draft; no POST on save`,async()=>{
 const h=await setup(language);await h.open();assert.equal(h.focus().id,'draft-review-title');const old=h.get();
 await h.find('[data-queue-review-cancel]').onclick();assert.equal(h.get(),old);assert.equal(h.posts(),1);assert.ok(h.focus().dataset.queueReview!==undefined);
 await h.find('[data-queue-review]').onclick();await h.find('[data-queue-review-save]').onclick();
 assert.equal(h.replacements(),1);assert.equal(h.posts(),1);assert.equal(h.get().payload.version,2);assert.notEqual(h.get().payload.request_id,old.payload.request_id);assert.equal(h.get().payload.request.data.value,7);assert.equal(h.ctx.pendingRequest,null);
 assert.equal(h.find('[data-queue-review]'),null);assert.ok(h.focus().dataset.queueSubmit!==undefined);
});
test('unknown retry revokes a previous conflict grant and retains original request',async()=>{
 const h=await setup();await h.reject();h.outcome('unknown');await assert.rejects(h.run("api('action',p)"),/lost_response/);await h.run('showQueue()');assert.equal(h.find('[data-queue-review]'),null);assert.equal(h.get().hash,h.e.hash);
});
test('logout/relogin requires a new confirmed conflict; detached save cannot act',async()=>{
 const h=await setup();await h.open();const save=h.find('[data-queue-review-save]');h.run('lockQueueSession()');await save.onclick();assert.equal(h.replacements(),0);assert.equal(h.posts(),1);assert.equal(h.get().hash,h.e.hash);
 await h.run('refresh()');await h.run('showQueue()');assert.equal(h.find('[data-queue-review]'),null);
});
for(const change of ['source','actor','consent'])test(`${change} changes between comparison and save keep original`,async()=>{
 const h=await setup();await h.open();h.change(v=>{if(change==='source'){v.version++;v.state.sourceHash='changed';}if(change==='actor')v.actor=workspace;if(change==='consent')v.state.consent=false;});
 await h.find('[data-queue-review-save]').onclick();assert.equal(h.replacements(),0);assert.equal(h.get().hash,h.e.hash);assert.equal(h.posts(),1);
});
test('failed local replacement keeps original; retry is not an automatic POST',async()=>{
 const h=await setup();await h.open();h.failStorage();await h.find('[data-queue-review-save]').onclick();assert.equal(h.get().hash,h.e.hash);assert.equal(h.replacements(),0);assert.equal(h.posts(),1);assert.ok(h.messages.at(-1).includes('Nothing was sent'));
});
test('late confirmation after logout cannot restore a review grant',async()=>{
 const h=await setup();let resolve;h.ctx.FMZDraftReview={...R,conflict:()=>new Promise(done=>resolve=done)};
 const request=h.reject();while(!resolve)await new Promise(done=>setImmediate(done));h.run('lockQueueSession()');resolve({});await assert.rejects(request);assert.equal(h.run('queueConflicts.size'),0);assert.equal(h.get().hash,h.e.hash);
});
