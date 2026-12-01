'use strict';
// Pure validation only. Never imports pg/Playwright or connects to anything.
const test=require('node:test'),assert=require('node:assert/strict'),R=require('./draft_review_real.cjs');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function config(){return {execute_authorized:true,url:'http://127.0.0.1:8766',workspace:id(1),fixture_run:id(2),member:id(3),outsider:id(4),source_commit:'a'.repeat(40),sources:Object.fromEntries(['server.py','store.py','protocol.py','draft_review_real.cjs','draft_review_real.py','draft_review.js','draft_queue.js','queue_ui.js','ui.js','ui.html'].map(n=>['_offline/phase6e_server_v1/'+n,'a'.repeat(64)])),database:{host:'127.0.0.1',port:54322,database:'postgres',user:'synthetic',password:'synthetic-only',ca_path:'unused',ca_sha256:'a'.repeat(64)},pg_system_identifier:'123',accounts:{member:{email:'a@example.invalid',password:'synthetic-only'},outsider:{email:'b@example.invalid',password:'synthetic-only'}}};}
test('default preparation cannot enter DB/browser code',async()=>{await assert.rejects(R.run({}),/not_admitted/);await assert.rejects(R.run(config()),/private_original_sink_required/);});
test('valid local config is only shape validation, not execution admission',()=>assert.equal(R.validate(config()).database.host,'127.0.0.1'));
for(const [name,change] of [
 ['remote_app',c=>c.url='https://example.invalid'],['app_credentials',c=>c.url='http://a:b@127.0.0.1:8766'],['remote_db',c=>c.database.host='other'],['db_options',c=>c.database.ssl=false],['ca_missing',c=>delete c.database.ca_sha256],['account_real',c=>c.accounts.member.email='real@example.com'],['same_actor',c=>c.outsider=c.member],['unbound_source',c=>delete c.sources['_offline/phase6e_server_v1/store.py']],['old_noncase_id',c=>c.fixture_run='not-a-uuid']
])test(name+' denied before a connection',()=>{const c=config();change(c);assert.throws(()=>R.validate(c));});
test('direct SQL snapshot detects mutation even when UI claims no change',()=>{
 const a={workspace:{version:1,state_sha:'x'},revisions:[{version:1}],requests:[],audit:1};R.sameDatabase(a,structuredClone(a));for(const key of ['workspace','revisions','requests','audit']){const b=structuredClone(a);b[key]=key==='audit'?2:{};assert.throws(()=>R.sameDatabase(a,b));}
});
test('history assertions reject overwrite or automatic plan application',()=>{
 const state={active:{version:1},history:[{version:1}],recoveryHistory:[{value:8}]},a={workspace:{state_text:JSON.stringify(state)},revisions:[{version:0,state_sha:'old'}]},b=structuredClone(a);b.revisions.push({version:1,state_sha:'new'});R.assertHistory(a,b);b.revisions[0].state_sha='changed';assert.throws(()=>R.assertHistory(a,b));b.revisions[0].state_sha='old';b.workspace.state_text=JSON.stringify({...state,active:{version:2}});assert.throws(()=>R.assertHistory(a,b));b.workspace.state_text=JSON.stringify({...state,recoveryHistory:[{value:9}]});assert.throws(()=>R.assertHistory(a,b));
});
test('fixed direct observer SQL has no writes or secret selection',()=>{
 for(const sql of [R.PREFLIGHT,R.SNAPSHOT,R.ABSENCE]){assert.match(sql,/^SELECT /);assert.doesNotMatch(sql,/\b(insert|update|delete|alter|drop|create|token|password)\b/i);}
 assert.match(R.PREFLIGHT,/transaction_read_only/);assert.match(R.PREFLIGHT,/pg_stat_ssl/);assert.match(R.SNAPSHOT,/fixture_run/);assert.match(R.ABSENCE,/auth_sessions/);
});

// Execute the actual runner functions in a VM with explicit transport doubles.
// No production injection hook, Git subprocess, pg import, browser or connection.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const sourceFile=path.join(__dirname,'draft_review_real.cjs'),source=fs.readFileSync(sourceFile,'utf8');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const plain=value=>JSON.parse(JSON.stringify(value));
function runner({browser,Client,cli=false}={}){
 const handlers={},output=[],module={exports:{}},ca=Buffer.from('PRIVATE_REVIEW_CA_SENTINEL');
 const requireFake=name=>{
  if(name==='fixture-playwright')return {chromium:{launch:async()=>browser}};
  if(name==='fixture-pg')return {Client};
  if(name==='node:fs'&&Client)return {readFileSync(file){if(file==='fixture-package')return '{"version":"8.23.0"}';if(file==='fixture-ca')return ca;throw Error('unexpected_read');}};
  if(name.startsWith('node:'))return require(name);
  throw Error('unexpected_module');
 };
 requireFake.resolve=()=>{if(!Client)throw Error('unexpected_resolve');return 'fixture-package';};
 requireFake.main=cli?module:null;
 const context=vm.createContext({require:requireFake,module,__filename:sourceFile,Buffer,URL,
  console:{log:s=>output.push(JSON.parse(s)),error:s=>output.push(JSON.parse(s))},
  process:{env:{},stdin:{setEncoding(){},on:(name,fn)=>handlers[name]=fn,destroy(){}},exitCode:0}});
 vm.runInContext(source,context,{filename:sourceFile});
 const evaluate=(code,values={})=>{Object.assign(context,values);return vm.runInContext(code,context);};
 evaluate("verifySources=()=> 'binding'; preflight=async()=>({});");
 const c=config();c.root=path.resolve(__dirname,'../..');c.playwright='fixture-playwright';c.pg_module='fixture-pg';c.database.ca_path='fixture-ca';c.database.ca_sha256=hash(ca);
 const functional={status:'FUNCTIONAL_PASS_CLEANUP_PENDING',source_commit:c.source_commit,source_sha256:'binding',workspace_sha256:hash(c.workspace),fixture_sha256:hash(c.fixture_run)};
 return {api:module.exports,evaluate,c,functional,handlers,output,context};
}
function initial(c){const state=JSON.stringify({recovery:{rows:[{metric:'recovery',id:'r'}]}});return {workspace:{fixture_run:c.fixture_run,member_id:c.member,state_text:state,state_sha:hash(state),version:0},users:2,requests:[],revisions:[]};}

test('run preserves the body Error identity and records both close failures',async()=>{
 const primary=Object.freeze(Error('PRIVATE_PRIMARY_SENTINEL')),events=[];
 const h=runner({browser:{newContext:async()=>{throw primary;},close:async()=>{events.push('browser');throw new TypeError('PRIVATE_BROWSER_SENTINEL');}}});
 const db={query:async()=>({rows:[{value:initial(h.c)}]}),close:async()=>{events.push('database');throw new RangeError('PRIVATE_DB_SENTINEL');}};
 h.evaluate('openDatabase=async()=>db',{db});
 await assert.rejects(h.api.run(h.c,{retain:async()=>{}}),e=>e===primary);
 assert.deepEqual(events,['browser','database']);
 assert.deepEqual(plain(h.api.cleanupErrors(primary)),[{phase:'browser_close',error_class:'TypeError'},{phase:'database_close',error_class:'RangeError'}]);
 assert.ok(!JSON.stringify(h.api.cleanupErrors(primary)).includes('PRIVATE_'));
});
test('verifyCleanup preserves its original Error if database close also fails',async()=>{
 const h=runner(),primary=Object.freeze(Error('PRIVATE_QUERY_SENTINEL'));let closed=0;
 h.evaluate('openDatabase=async()=>db; preflight=async()=>{throw primary;}',{primary,db:{close:async()=>{closed++;throw new TypeError('PRIVATE_CLOSE_SENTINEL');}}});
 await assert.rejects(h.api.verifyCleanup(h.c,h.functional),e=>e===primary);assert.equal(closed,1);
 assert.deepEqual(plain(h.api.cleanupErrors(primary)),[{phase:'absence_database_close',error_class:'TypeError'}]);
});
test('connect rejection retains end failure and unconfirmed async connection metadata',async()=>{
 const primary=Error('PRIVATE_CONNECT_SENTINEL');let closed=0;
 class Client {on(_,fn){this.observer=fn;}async connect(){this.observer(Error('PRIVATE_EVENT_SENTINEL'));throw primary;}async end(){closed++;throw new RangeError('PRIVATE_END_SENTINEL');}}
 const h=runner({Client});await assert.rejects(h.evaluate('openDatabase(c)',{c:h.c}),e=>e===primary);assert.equal(closed,1);
 assert.deepEqual(plain(h.api.cleanupErrors(primary)),[{phase:'connect_database_close',error_class:'RangeError'},{phase:'connection_state',error_class:'ConnectionUnconfirmedError'}]);
});
test('nested end/async-close failures remain attached to the original run failure',async()=>{
 const primary=Error('PRIVATE_BODY_SENTINEL'),end=Error('PRIVATE_END_SENTINEL');
 class Client {on(_,fn){this.observer=fn;}async connect(){this.observer(Error('PRIVATE_EVENT_SENTINEL'));}async end(){throw end;}}
 const h=runner({Client}),db=await h.evaluate('openDatabase(c)',{c:h.c});
 const result=await h.evaluate("closeOwned(primary,[['database_close',()=>db.close()]])",{primary,db});
 assert.equal(result,primary);assert.deepEqual(plain(h.api.cleanupErrors(primary)),[{phase:'database_close',error_class:'Error'},{phase:'connection_state',error_class:'ConnectionUnconfirmedError'}]);
});
test('async connection failure alone prevents a successful close',async()=>{
 class Client {on(_,fn){this.observer=fn;}async connect(){this.observer(Error('PRIVATE_EVENT_SENTINEL'));}async end(){}}
 const h=runner({Client}),db=await h.evaluate('openDatabase(c)',{c:h.c});await assert.rejects(db.close(),e=>e.name==='ConnectionUnconfirmedError');
});
for(const failure of [undefined,null]){
 test(`run retain rejecting ${String(failure)} remains a rejection even if cleanup fails`,async()=>{
  const h=runner();let closed=0;h.evaluate('openDatabase=async()=>db',{db:{close:async()=>{closed++;throw Error('close');}}});
  await assert.rejects(h.api.run(h.c,{retain:async()=>{throw failure;}}),e=>e===failure);assert.equal(closed,1);
 });
 test(`verifyCleanup rejecting ${String(failure)} cannot become OWN_ROWS_ABSENT`,async()=>{
  const h=runner();let closed=0;h.evaluate('openDatabase=async()=>db; preflight=async()=>{throw failure;}',{failure,db:{close:async()=>{closed++;}}});
  await assert.rejects(h.api.verifyCleanup(h.c,h.functional),e=>e===failure);assert.equal(closed,1);
 });
 test(`successful absence query plus close rejecting ${String(failure)} cannot return PASS`,async()=>{
  const h=runner();h.evaluate('openDatabase=async()=>db',{db:{query:async()=>({rows:[{value:{workspaces:0}}]}),count:()=>2,close:async()=>{throw failure;}}});
  await assert.rejects(h.api.verifyCleanup(h.c,h.functional),e=>e===failure);
 });
 test(`connect rejecting ${String(failure)} retains original rejection after end failure`,async()=>{
  let closed=0;class Client {on(){}async connect(){throw failure;}async end(){closed++;throw Error('close');}}
  const h=runner({Client});await assert.rejects(h.evaluate('openDatabase(c)',{c:h.c}),e=>e===failure);assert.equal(closed,1);
 });
}
test('secondary class/phase is a closed vocabulary, copied safely from frozen primary',async()=>{
 const h=runner(),primary=Object.freeze(Error('PRIVATE_PRIMARY_SENTINEL'));let reads=0;
 const odd={get name(){return ++reads===1?'TypeError':'PRIVATE_NAME_SENTINEL';}};
 const hostile={get name(){throw Error('PRIVATE_GETTER_SENTINEL');}};
 await h.evaluate('closeOwned(primary,steps)',{primary,steps:[['PRIVATE_PHASE_SENTINEL',async()=>{throw odd;}],['database_close',async()=>{throw hostile;}]]});
 const details=h.api.cleanupErrors(primary);assert.equal(reads,1);assert.deepEqual(plain(details),[{phase:'cleanup',error_class:'TypeError'},{phase:'database_close',error_class:'Error'}]);
 details[0].error_class='PRIVATE_MUTATION_SENTINEL';assert.ok(!JSON.stringify(h.api.cleanupErrors(primary)).includes('PRIVATE_'));
});
test('CLI emits sanitized secondary metadata and never raw failure/configuration text',async()=>{
 const h=runner({cli:true}),primary=Error('PRIVATE_PRIMARY_SENTINEL');h.evaluate('openDatabase=async()=>db;preflight=async()=>{throw primary;}',{primary,db:{close:async()=>{throw new RangeError('PRIVATE_CLOSE_SENTINEL');}}});
 h.handlers.data(JSON.stringify({...h.c,mode:'verify_cleanup',functional:h.functional}));await h.handlers.end();
 assert.equal(h.context.process.exitCode,1);assert.equal(h.output[0].status,'NO_GO');assert.equal(h.output[0].error_class,'Error');assert.deepEqual(h.output[0].secondary_errors,[{phase:'absence_database_close',error_class:'RangeError'}]);assert.ok(!JSON.stringify(h.output).includes('PRIVATE_'));assert.ok(!JSON.stringify(h.output).includes('synthetic-only'));
});
