'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const A=require('./account_center.js');
const v=(id='alpha',actor='trainer-a',review=null)=>({workspace:id,actor,role:'trainer',version:3,capabilities:{full_day21:false},state:{route:'A',review}});
const sample=()=>[v(),v('beta','trainer-a',{member:true,trainer:false}),v('gamma','trainer-a',{member:false,trainer:false}),v('delta','trainer-a',{member:true,trainer:true}),v('unknown','trainer-a',{}),{...v('PRIVATE_OTHER','trainer-b'),state:{route:'B',review:null}}, {...v('PRIVATE_MEMBER'),role:'member'}, {...v('PRIVATE_HISTORY'),capabilities:{registration12:true}}];

test('directory counts only assigned actor/trainer nonhistorical workspaces',()=>{
 const rows=sample(),s=A.clientSelection(rows,rows[0]);assert.equal(s.list.length,5);
 assert.deepEqual(s.counts,{all:5,trainerReview:1,memberReview:1,separateApply:1,noProposal:1,clientUnknown:1});
 assert.equal(A.clientSelection(rows,{...rows[0],actor:null}).list.length,0);
 assert.equal(A.clientSelection(rows,{...rows[0],role:'member'}).list.length,0);
 assert.doesNotMatch(A.trainerDirectory(rows,rows[0],1,k=>k),/PRIVATE_|data-action|data-preferences|<form/);
});
test('literal case-insensitive ID search intersects stage; no implicit search of personal fields',()=>{
 const rows=sample();rows[0].state.secretName='beta';const original=JSON.stringify(rows);
 assert.deepEqual(A.clientSelection(rows,rows[0],{query:' BETA ',stage:'trainerReview'}).matches.map(x=>x.workspace),['beta']);
 assert.equal(A.clientSelection(rows,rows[0],{query:'.*'}).matches.length,0);
 assert.equal(A.clientSelection(rows,rows[0],{query:'beta',stage:'memberReview'}).matches.length,0);
 assert.equal(JSON.stringify(rows),original);
});
test('missing/malformed source never becomes trainer approval eligibility',()=>{
 for(const review of [undefined,{},false,{member:'yes',trainer:false},{member:true},{member:true,trainer:0}])assert.equal(A.clientStage({...v(),state:{route:'A',review}}),'clientUnknown');
 assert.equal(A.clientStage({...v('a','t',{member:true,trainer:false}),state:{route:'unknown',review:{member:true,trainer:false}}}),'clientUnknown');
 assert.equal(A.clientStage({...v(),state:{route:'B',review:{member:true,trainer:false}}}),'separateApply');
 assert.doesNotMatch(A.clientResults(sample(),sample()[0],1,k=>k,{stage:'clientUnknown'}),/data-destination="review"/);
});
test('filter state survives workspace/tab/language changes but never account or session changes',()=>{
 const f=A.createClientFilter();f.bind(v(),1);f.edit({query:'beta',stage:'trainerReview'});f.status('failed');
 f.bind(v('other'),1);assert.deepEqual(f.snapshot(),{query:'beta',stage:'trainerReview',phase:'failed'});
 const copy=f.snapshot();copy.query='mutated';assert.equal(f.snapshot().query,'beta');
 f.bind(v('a','trainer-b'),1);assert.deepEqual(f.snapshot(),{query:'',stage:'all',phase:'idle'});
 f.edit({query:'other'});f.bind(v('a','trainer-b'),2);assert.equal(f.snapshot().query,'');
 f.edit({query:'retained'});f.clear();assert.equal(f.snapshot().query,'');f.edit({query:'denied'});assert.equal(f.snapshot().query,'');
});
test('filter input is bounded and invalid stages cannot create controls',()=>{
 const f=A.createClientFilter();f.bind(v(),1);f.edit({query:'x'.repeat(500),stage:'approve'});f.status('success-anything');
 assert.equal(f.snapshot().query.length,120);assert.equal(f.snapshot().stage,'all');assert.equal(f.snapshot().phase,'idle');
});
for(let lang=0;lang<3;lang++)test(`language ${lang}: labels, empty, missing and stale states remain distinct and escaped`,()=>{
 const rows=sample(),html=A.trainerDirectory(rows,rows[0],lang,k=>k,{query:'"<script>',stage:'trainerReview',phase:'failed'});
 assert.ok(html.includes(A.words.clientSearch[lang]));assert.ok(html.includes(A.words.clientFailed[lang]));assert.ok(html.includes(A.words.clientNoMatch[lang]));
 assert.doesNotMatch(html,/<script>|data-action/);assert.match(html,/value="&quot;&lt;script&gt;"/);
 const empty=A.trainerDirectory([],rows[0],lang,k=>k);assert.ok(empty.includes(A.words.noClients[lang]));assert.ok(!empty.includes(A.words.clientNoMatch[lang]));
 assert.match(A.trainerDirectory(rows,rows[0],lang,k=>k,{phase:'loading'}),/aria-busy="true"/);
 assert.ok(A.trainerDirectory(rows,rows[0],lang,k=>k,{phase:'loaded'}).includes(A.words.clientLoaded[lang]));
});

// Whole actual UI + queue scripts with delayed HTTP doubles; no network/storage.
function harness(){
 const nodes=new Map(),requests=[],events={};
 const node=()=>({value:'0',hidden:false,options:[{},{}],dataset:{},children:[],handlers:{},attributes:{},innerHTML:'',textContent:'',
  setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);},replaceChildren(){this.innerHTML='';this.textContent='';this.children=[];},append(x){this.children.push(x);},focus(){this.focused=true;},reset(){}});
 const get=s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s);};
 const ctx=vm.createContext({document:{querySelector:get,createElement:node,documentElement:{},body:{dataset:{}},addEventListener(k,fn){(events[k]??=[]).push(fn);}},window:{addEventListener(){}},location:{origin:'http://127.0.0.1:8766'},
  FMZDisplay:{caption:x=>x},FMZDraftQueue:{get:async()=>null},crypto:require('node:crypto').webcrypto,FormData:class{*[Symbol.iterator](){}},structuredClone,console,
  fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject}))});
 const run=code=>vm.runInContext(code,ctx);
 for(const name of ['panels.js','account_center.js','ui.js','queue_ui.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,name),'utf8'),ctx,{filename:name});
 const seed=(actor='trainer-a')=>{ctx.fixture=sample().filter(x=>x.actor==='trainer-a').map(x=>({...x,actor}));run("lockQueueSession();views=fixture;current=views[0];csrf='fixture';tab='clients';for(const v of views)queueVerified.add(v);$('#app').hidden=false;$('#login').hidden=true;render();");};
 const respond=(i,status=200,body={views:sample().filter(x=>x.actor==='trainer-a'),csrf:'fixture'})=>requests[i].resolve({status,ok:status<400,json:async()=>body});
 const snapshot=()=>JSON.parse(run("JSON.stringify({actor:current?.actor,busy,filter:clientFilter.snapshot(),content:$('#content').innerHTML,status:$('#client-read-status').textContent,hidden:$('#app').hidden,epoch:uiSessionEpoch()})"));
 seed();return {ctx,run,get,requests,seed,respond,snapshot};
}
test('typing, stage change, clearing, language and tab return never fetch/post or approve',()=>{
 const h=harness();h.run("clientFilter.edit({query:'beta',stage:'trainerReview'});render();");
 h.run("openTab('account');language=2;openTab('clients');");assert.equal(h.snapshot().filter.query,'beta');assert.equal(h.snapshot().filter.stage,'trainerReview');
 const event={target:{id:'client-search',value:'gamma'}};for(const fn of h.get('#content').handlers.input)fn(event);
 assert.equal(h.snapshot().filter.query,'gamma');assert.equal(h.requests.length,0);
});
for(const status of [500,503])test(`HTTP ${status} retains filters/previous view with explicit stale label and one GET`,async()=>{
 const h=harness();h.run("clientFilter.edit({query:'beta',stage:'trainerReview'});render();");const before=h.get('#content').innerHTML;
 const pending=h.run('refreshClientDirectory()');await h.run('refreshClientDirectory()');assert.equal(h.requests.length,1);assert.equal(h.requests[0].options.method,'GET');assert.equal(h.snapshot().filter.phase,'loading');
 h.respond(0,status,{code:'server_unavailable'});await pending;assert.equal(h.snapshot().filter.phase,'failed');assert.equal(h.snapshot().filter.query,'beta');assert.equal(h.get('#content').innerHTML,before);assert.equal(h.snapshot().hidden,false);assert.equal(h.snapshot().busy,false);
 assert.equal(h.snapshot().status,A.words.clientFailed[0]);
});
test('explicit refresh success retains search and uses newly returned stage counts',async()=>{
 const h=harness();h.run("clientFilter.edit({query:'beta',stage:'trainerReview'});render();");const pending=h.run('refreshClientDirectory()');const updated=sample().filter(v=>v.actor==='trainer-a');updated[1].state.review.trainer=true;
 h.respond(0,200,{views:updated,csrf:'next'});await pending;assert.equal(h.snapshot().filter.phase,'loaded');assert.equal(h.snapshot().filter.query,'beta');assert.match(h.get('#client-results').innerHTML,/0 \/ 5/);assert.equal(h.requests.length,1);
});
for(const code of [401,403])test(`HTTP ${code} clears account UI instead of retaining a stale private directory`,async()=>{
 const h=harness();h.run("clientFilter.edit({query:'beta'});");const pending=h.run('refreshClientDirectory()');h.respond(0,code,{code:'login_required'});await pending;
 assert.equal(h.snapshot().actor,undefined);assert.equal(h.snapshot().hidden,true);assert.equal(h.snapshot().content,'');assert.equal(h.snapshot().busy,false);
 h.seed('trainer-b');assert.equal(h.snapshot().filter.query,'');
});
for(const outcome of ['success','401','503','network'])test(`late refresh ${outcome} after session lock/new account cannot overwrite B`,async()=>{
 const h=harness();h.run("clientFilter.edit({query:'old'});");const pending=h.run('refreshClientDirectory()');h.seed('trainer-b');h.run("clientFilter.edit({query:'new'});busy=true;render();");const before=h.snapshot();
 if(outcome==='network')h.requests[0].reject(TypeError('offline'));else if(outcome==='success')h.respond(0);else h.respond(0,Number(outcome),{code:outcome==='401'?'login_required':'server_unavailable'});
 await pending;assert.deepEqual(h.snapshot(),before);assert.equal(h.requests.length,1);
});
test('read-only refresh is deferred during Auth or another action',async()=>{
 const h=harness();h.run('authInFlight=true');await h.run('refreshClientDirectory()');h.run('authInFlight=false;busy=true');await h.run('refreshClientDirectory()');assert.equal(h.requests.length,0);
});
test('directory retains native pointer behavior; capture workaround is outside production',()=>{
 const raw=fs.readFileSync(path.join(__dirname,'ui.js'),'utf8');assert.doesNotMatch(raw,/addEventListener\('mousedown'|preventScroll|captureStable/);
});
function capturePage({failShot=false,failViewport=false,unstable=false}={}){
 const events=[],primary=Object.freeze(Error('synthetic_capture_failure'));let frames=0;
 const ctx=vm.createContext({scrollX:0,scrollY:551,innerWidth:375,innerHeight:900,visualViewport:{width:375,height:900,offsetLeft:0,offsetTop:0,scale:1},setTimeout,clearTimeout});
 ctx.document={documentElement:{scrollHeight:1600,clientHeight:900},querySelector:()=>({getBoundingClientRect:()=>({left:140,top:1170-ctx.scrollY,width:180,height:44})})};
 ctx.scrollTo=({left,top})=>{events.push('scroll_restore');ctx.scrollX=left;ctx.scrollY=unstable?top-101:top;};
 ctx.requestAnimationFrame=fn=>setImmediate(()=>{frames++;fn();});
 const page={viewportSize:()=>({width:375,height:900}),evaluate:async(fn,arg)=>{ctx.arg=arg;return vm.runInContext('('+fn.toString()+')(arg)',ctx);},
  screenshot:async()=>{events.push('capture');ctx.scrollY=450;ctx.innerHeight=1001;ctx.document.documentElement.clientHeight=1001;ctx.visualViewport.height=1001;if(failShot)throw primary;},
  setViewportSize:async size=>{events.push('viewport_restore');if(failViewport)throw Error('viewport_restore_failed');ctx.innerWidth=size.width;ctx.innerHeight=size.height;ctx.document.documentElement.clientHeight=size.height;ctx.visualViewport.height=size.height;}};
 return {page,ctx,events,primary,frames:()=>frames};
}
test('capture restores actual viewport then original scroll and waits for four matching frames',async()=>{
 const h=capturePage();await require('./trainer_directory_browser.cjs').captureStable(h.page,'unused.png');
 assert.deepEqual(h.events,['capture','viewport_restore','scroll_restore']);assert.equal(h.ctx.scrollY,551);assert.equal(h.ctx.innerHeight,900);assert.equal(h.frames(),4);
});
test('unstable capture geometry is bounded and fails rather than clicking through it',async()=>{
 const h=capturePage({unstable:true});await assert.rejects(require('./trainer_directory_browser.cjs').captureStable(h.page,'unused.png'),/capture_layout_unstable/);assert.equal(h.frames(),60);
});
test('capture failure still restores state; double failure preserves original Error identity',async()=>{
 for(const failViewport of [false,true]){const h=capturePage({failShot:true,failViewport}),b=require('./trainer_directory_browser.cjs');await assert.rejects(b.captureStable(h.page,'unused.png'),e=>e===h.primary);assert.ok(h.events.includes('viewport_restore'));assert.equal(b.captureProblem(h.primary),failViewport?'viewport_or_layout_restore_failed':null);}
});
test('fixture is explicitly read-only, real local accounts/DB absent, all app scripts inventoried',()=>{
 const fixture=require('./trainer_directory_preview.cjs'),rows=fixture.fixtureViews('trainer');
 assert.equal(rows.length,6);assert.equal(new Set(rows.map(v=>v.actor)).size,1);assert.ok(rows.every(v=>v.durable===false&&v.hosted===false&&v.capabilities.full_day21===false));
 const other=fixture.fixtureViews('trainer2');assert.notEqual(other[0].actor,rows[0].actor);assert.equal(other[0].state.route,'A');assert.equal(rows.at(-1).state.route,'B');assert.equal(rows.at(-1).role,'member');assert.deepEqual(fixture.fixtureViews('empty'),[]);
 const mounts=require('./candidate_assets.cjs').mount(new Map(fixture.FILES.map(file=>['/'+file,path.join(__dirname,file)])));
 mounts.set('/workout-model.js',path.resolve(__dirname,'../../assets/training-workout-model.js'));
 const html=fs.readFileSync(path.join(__dirname,'ui.html'),'utf8');for(const [,file] of html.matchAll(/src="\/([^"/]+\.js)"/g)){
  assert.ok(mounts.has('/'+file),file);assert.ok(fs.statSync(mounts.get('/'+file)).isFile(),file);
 }
 const source=fs.readFileSync(path.join(__dirname,'trainer_directory_preview.cjs'),'utf8');assert.match(source,/server\.listen\(port,'127\.0\.0\.1'/);assert.match(source,/req\.url==='\/api\/action'\)return reply\(403/);assert.doesNotMatch(source,/child_process|require\(['"]pg['"]\)|supabase-js/);
});

test('exact mounted catalog bytes are served; private and unknown paths stay denied without a listener',async()=>{
 const fixture=require('./trainer_directory_preview.cjs'),extra=require('./candidate_assets.cjs'),server=fixture.createServer();
 // Invoke the actual request handler with synthetic request/response objects.
 // No listener, socket, HTTP client, login or account is created.
 server.address=()=>({port:18700});const handler=server.listeners('request')[0];
 async function request(url){const result={};await handler({url,method:'GET',headers:{host:'127.0.0.1:18700'}},{
  writeHead(status,headers){result.status=status;result.headers=headers;},end(raw){result.raw=raw;}
 });return result;}
 for(const [url,relative] of Object.entries(extra.paths)){
  const result=await request(url);assert.equal(result.status,200);assert.equal(result.headers['Content-Type'],'text/javascript');
  assert.deepEqual(result.raw,fs.readFileSync(path.resolve(__dirname,'../..',relative)));
 }
 for(const url of ['/unknown.js','/_offline/phase6e_server_v1/store.py','/../.env','/training-rules-model.js?file=store.py']){
  const result=await request(url);assert.equal(result.status,404);assert.deepEqual(JSON.parse(result.raw),{code:'route'});
 }
 assert.equal(server.listening,false);
});
test('only preview HTML hides the database claim and supplies a localized no-saving banner',()=>{
 const f=require('./trainer_directory_preview.cjs'),file=path.join(__dirname,'ui.html'),original=fs.readFileSync(file,'utf8'),html=f.previewHtml(original);
 assert.match(html,/body #boundary\{display:none!important\}/);assert.match(html,/role="note"/);
 for(const [lang,text] of [['nl','geen database, geen opslag'],['en','no database, no saving'],['de','keine Datenbank, keine Speicherung']]){assert.ok(html.includes('lang="'+lang+'"'));assert.ok(html.includes(text));assert.ok(html.includes('html[lang='+lang+'] .trainer-preview-banner'));}
 assert.equal(fs.readFileSync(file,'utf8'),original);assert.ok(!original.includes('trainer-preview-style'));assert.match(original,/id="boundary"/);
 assert.throws(()=>f.previewHtml('<body>missing head'),/preview_template/);
 const source=fs.readFileSync(path.join(__dirname,'trainer_directory_preview.cjs'),'utf8');assert.ok(source.includes("if(file===assets.get('/'))"));
});
test('browser preparation covers six combinations and explicit zoom without auto-start',()=>{
 const b=require('./trainer_directory_browser.cjs');assert.equal(b.COMBOS.length,6);
 assert.deepEqual(new Set(b.COMBOS.map(([l,t])=>l+t)),new Set(['0light','0dark','1light','1dark','2light','2dark']));
 const code=fs.readFileSync(path.join(__dirname,'trainer_directory_browser.cjs'),'utf8');assert.match(code,/200_percent_layout/);assert.match(code,/actionPosts===0/);
 for(const name of ['ci.py','release_train.py']){const raw=fs.readFileSync(path.join(__dirname,name),'utf8');for(const file of ['trainer_directory.test.cjs','trainer_directory_preview.cjs','trainer_directory_browser.cjs'])assert.ok(raw.includes("'"+file+"'"),name+':'+file);}
});
