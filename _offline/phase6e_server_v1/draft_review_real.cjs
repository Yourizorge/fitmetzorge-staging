'use strict';
// INTEGRATION-PENDING. Opt-in test against an ALREADY admitted local app/PG17/Auth.
// Does not install, start, migrate, seed, delete, retry, or authorize a stack.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
// Keep the thrown primary object untouched, including frozen Errors. Only these
// fixed phase/class fields may leave the private caller; never messages/stacks.
const secondaryCleanup=new WeakMap();
const NO_FAILURE=Symbol('no_failure');
const closePhases=new Set(['browser_close','database_close','absence_database_close','connect_database_close','connection_state']);
const errorClasses=new Set(['Error','TypeError','RangeError','SyntaxError','AssertionError','TimeoutError','AggregateError','ConnectionUnconfirmedError']);
function safeClass(error){try{const name=error?.name;return errorClasses.has(name)?name:'Error';}catch(_){return 'Error';}}
function cleanupErrors(error){return (secondaryCleanup.get(error)||[]).map(row=>({...row}));}
async function closeOwned(primary,steps){
 for(const [phase,close] of steps){try{await close();}catch(error){
  if(primary===NO_FAILURE)primary=error;
  else if(primary!==null&&(typeof primary==='object'||typeof primary==='function')){
   const rows=secondaryCleanup.get(primary)||[];
   rows.push(Object.freeze({phase:closePhases.has(phase)?phase:'cleanup',error_class:safeClass(error)}));
   if(error!==primary)for(const row of cleanupErrors(error))rows.push(Object.freeze(row));
   secondaryCleanup.set(primary,rows);
  }
 }}
 return primary;
}
function connectionUnconfirmed(){const error=Error('witness_connection_unconfirmed');error.name='ConnectionUnconfirmedError';return error;}
function validate(c){
 if(c?.execute_authorized!==true)throw Error('integration_not_admitted');
 const u=new URL(c.url);if(u.origin!==c.url||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('loopback_app_required');
 if(![c.workspace,c.fixture_run,c.member,c.outsider].every(uuid)||c.member===c.outsider)throw Error('owned_fixture_binding');
 if(!/^[a-f0-9]{40}$/.test(c.source_commit)||!c.sources||typeof c.sources!=='object')throw Error('source_binding');
 for(const name of ['server.py','store.py','protocol.py','draft_review_real.cjs','draft_review_real.py','draft_review.js','draft_queue.js','queue_ui.js','ui.js','ui.html'])if(!c.sources['_offline/phase6e_server_v1/'+name])throw Error('source_inventory');
 if(!c.database||c.database.host!=='127.0.0.1'||!Number.isSafeInteger(c.database.port)||c.database.port<1024||c.database.port>65535||!c.database.database||!c.database.user||!c.database.password||!c.database.ca_path||!/^[a-f0-9]{64}$/.test(c.database.ca_sha256)||!/^\d+$/.test(c.pg_system_identifier))throw Error('local_tls_database_required');
 if(Object.keys(c.database).sort().join(',')!=='ca_path,ca_sha256,database,host,password,port,user')throw Error('database_options');
 if(!c.accounts?.member?.email?.endsWith('@example.invalid')||!c.accounts?.outsider?.email?.endsWith('@example.invalid')||!c.accounts.member.password||!c.accounts.outsider.password)throw Error('synthetic_accounts_required');
 return c;
}
function verifySources(c){
 const git=args=>require('node:child_process').execFileSync('git',['-C',c.root,...args],{encoding:'utf8',timeout:5000,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}}).trim();
 if(git(['rev-parse','HEAD'])!==c.source_commit||git(['status','--porcelain','--untracked-files=all']))throw Error('clean_committed_source_required');
 const root=fs.realpathSync(c.root);for(const [name,hash] of Object.entries(c.sources)){
  if(name.includes('\\')||name.includes(':')||name.split('/').includes('..')||path.isAbsolute(name)||!/^[a-f0-9]{64}$/.test(hash))throw Error('source_path');
  const file=fs.realpathSync(path.join(root,name));if(!file.startsWith(root+path.sep)||sha(fs.readFileSync(file))!==hash)throw Error('source_changed');
 }
 if(fs.realpathSync(__filename)!==fs.realpathSync(path.join(root,'_offline/phase6e_server_v1/draft_review_real.cjs')))throw Error('runner_origin');
 return sha(JSON.stringify(Object.entries(c.sources).sort(([a],[b])=>a.localeCompare(b,'en'))));
}
const SNAPSHOT=`SELECT jsonb_build_object(
 'workspace',(SELECT to_jsonb(w) FROM (SELECT id,fixture_run,member_id,version,state_sha,state_text FROM fmz6e_integration_private.workspaces WHERE id=$1::uuid) w),
 'revisions',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY version),'[]'::jsonb) FROM (SELECT version,state_sha,state_text FROM fmz6e_integration_private.revisions WHERE workspace_id=$1::uuid) r),
 'requests',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY request_id),'[]'::jsonb) FROM (SELECT request_id,actor_id,version,payload_sha FROM fmz6e_integration_private.requests WHERE workspace_id=$1::uuid) r),
 'audit',(SELECT count(*) FROM fmz6e_integration_private.audit WHERE workspace_id=$1::uuid),
 'sessions',(SELECT count(*) FROM auth.sessions WHERE user_id=$2::uuid AND coalesce(not_after,'infinity'::timestamptz)>now()),
 'users',(SELECT count(*) FROM auth.users WHERE id=ANY($3::uuid[]))) value`;
const PREFLIGHT="SELECT current_setting('server_version_num')::int version, current_setting('transaction_read_only') readonly, current_database() database, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) ssl, (SELECT system_identifier::text FROM pg_control_system()) system_identifier";
const ABSENCE=`SELECT jsonb_build_object('workspaces',(SELECT count(*) FROM fmz6e_integration_private.workspaces WHERE id=$1::uuid),'revisions',(SELECT count(*) FROM fmz6e_integration_private.revisions WHERE workspace_id=$1::uuid),'requests',(SELECT count(*) FROM fmz6e_integration_private.requests WHERE workspace_id=$1::uuid),'outbox',(SELECT count(*) FROM fmz6e_integration_private.outbox WHERE workspace_id=$1::uuid),'auth_users',(SELECT count(*) FROM auth.users WHERE id=ANY($2::uuid[])),'auth_sessions',(SELECT count(*) FROM auth.sessions WHERE user_id=ANY($2::uuid[]))) value`;
function sameDatabase(a,b){assert.equal(JSON.stringify(a.workspace),JSON.stringify(b.workspace));assert.deepEqual(a.revisions,b.revisions);assert.deepEqual(a.requests,b.requests);assert.equal(a.audit,b.audit);}
function assertHistory(before,after){const a=JSON.parse(before.workspace.state_text),b=JSON.parse(after.workspace.state_text);assert.deepEqual(after.revisions.slice(0,before.revisions.length),before.revisions);assert.deepEqual(b.active,a.active);assert.deepEqual(b.history,a.history);assert.ok(Array.isArray(a.recoveryHistory)&&Array.isArray(b.recoveryHistory));assert.deepEqual(b.recoveryHistory.slice(0,a.recoveryHistory.length),a.recoveryHistory);}
async function openDatabase(c){
 const packagePath=require.resolve(path.join(c.pg_module,'package.json'));if(JSON.parse(fs.readFileSync(packagePath)).version!=='8.23.0')throw Error('pg_version');
 const ca=fs.readFileSync(c.database.ca_path);if(sha(ca)!==c.database.ca_sha256)throw Error('ca_binding');
 const {Client}=require(c.pg_module),d=c.database;
 const client=new Client({host:d.host,port:d.port,database:d.database,user:d.user,password:d.password,ssl:{ca:ca.toString(),rejectUnauthorized:true},connectionTimeoutMillis:5000,query_timeout:5000,options:'-c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000'});
 let asynchronousError=false;client.on('error',()=>{asynchronousError=true;});try{await client.connect();}catch(error){throw await closeOwned(error,[['connect_database_close',()=>client.end()],['connection_state',()=>{if(asynchronousError)throw connectionUnconfirmed();}]]);}let count=0;
 return {async query(sql,values=[]){if(asynchronousError||++count>24)throw Error('witness_bound');return client.query(sql,values);},count:()=>count,async close(){
  const error=await closeOwned(NO_FAILURE,[['database_close',()=>client.end()],['connection_state',()=>{if(asynchronousError)throw connectionUnconfirmed();}]]);
  if(error!==NO_FAILURE)throw error;
 }};
}
async function preflight(db,c){const r=(await db.query(PREFLIGHT)).rows[0];assert.ok(r.version>=170000&&r.version<180000);assert.equal(r.readonly,'on');assert.equal(r.ssl,true);assert.equal(r.database,c.database.database);assert.equal(r.system_identifier,c.pg_system_identifier);return r;}
async function run(c,{retain}={}){
 validate(c);if(typeof retain!=='function')throw Error('private_original_sink_required');const binding=verifySources(c);let db,browser,primary=NO_FAILURE,result;const witnesses=[];
 try{
  db=await openDatabase(c);await retain('pg_preflight',Buffer.from(JSON.stringify(await preflight(db,c))));
  const snapshot=async(label)=>{const s=(await db.query(SNAPSHOT,[c.workspace,c.member,[c.member,c.outsider]])).rows[0].value;const raw=Buffer.from(JSON.stringify(s));await retain(label,raw);assert.equal(s.workspace.fixture_run,c.fixture_run);assert.equal(s.workspace.member_id,c.member);assert.equal(s.workspace.state_sha,sha(s.workspace.state_text));assert.equal(s.users,2);witnesses.push({label,sha256:sha(raw),version:s.workspace.version,requests:s.requests.length,revisions:s.revisions.length});return s;};
  const initial=await snapshot('before_browser');assert.equal(initial.workspace.version,0);assert.equal(initial.requests.length,0);const rowId=JSON.parse(initial.workspace.state_text).recovery.rows.filter(r=>r.metric==='recovery').at(-1).id;
  browser=await require(c.playwright).chromium.launch({headless:true,...(c.channel?{channel:c.channel}:{})});
  const contexts=[],pages=[],served=new Map(),reads=[];
  const html=fs.readFileSync(path.join(c.root,'_offline/phase6e_server_v1/ui.html'),'utf8');
  const routes=new Map([['/','_offline/phase6e_server_v1/ui.html']]);
  for(const match of html.matchAll(/(?:src|href)="(\/[A-Za-z0-9_.-]+\.(?:js|css))"/g))routes.set(match[1],match[1]==='/workout-model.js'?'assets/training-workout-model.js':'_offline/phase6e_server_v1'+match[1]);
  for(let i=0;i<3;i++){const context=await browser.newContext({serviceWorkers:'block'});contexts.push(context);await context.route('**/*',r=>new URL(r.request().url()).origin===c.url?r.continue():r.abort());const p=await context.newPage();p.setDefaultTimeout(10000);pages.push(p);
   if(i===0)p.on('response',response=>{const name=routes.get(new URL(response.url()).pathname);if(name)reads.push(response.body().then(raw=>({name,sha256:sha(raw),status:response.status()})).catch(()=>({name,sha256:null,status:0})));});
   await p.goto(c.url);await p.waitForFunction(()=>!busy&&!authInFlight&&(current||FMZQueueSession.epoch()>0));}
  const [a,b,other]=pages,settled=page=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async(page,account)=>{await settled(page);await page.locator('[name=email]').fill(account.email);await page.locator('[name=password]').fill(account.password);await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settled(page);};
  const value=s=>JSON.parse(s.workspace.state_text).recovery.rows.find(r=>r.id===rowId).value;
  const draft=page=>page.evaluate(async({actor,workspace})=>FMZDraftQueue.get(actor,workspace),{actor:c.member,workspace:c.workspace});
  const form=page=>page.locator(`[data-recovery="${rowId}"]`);
  const enter=async(page,v)=>{await settled(page);await page.locator('[data-tab=recovery]').click();await form(page).locator('[name=value]').fill(String(v));await form(page).locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await page.locator('[data-recovery-send]').click();await settled(page);if(await page.locator('#recovery-review-dialog').count())await page.locator('[data-recovery-cancel]').click();};
  const send=async(page,expectGuard)=>{await settled(page);assert.equal(await page.evaluate(()=>{const e=navigationEdits();return !!(e.fields.length||e.meal||e.pending);}),expectGuard);await page.locator('[data-queue-submit]').click();if(expectGuard){await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-leave]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});}else assert.equal(await page.locator('#navigation-review-dialog').count(),0);await settled(page);await page.waitForFunction(async({actor,workspace})=>!pendingRequest&&!await FMZDraftQueue.get(actor,workspace),{actor:c.member,workspace:c.workspace});};
  await login(a,c.accounts.member);await login(b,c.accounts.member);
  const authenticated=await snapshot('two_real_sessions');assert.ok(authenticated.sessions>=2);
  await enter(b,8);const saved=await snapshot('second_session_saved');assert.equal(value(saved),8);assertHistory(initial,saved);
  await enter(a,7);await a.locator('[data-queue-review]').waitFor();const old=await draft(a);assert.ok(old);sameDatabase(saved,await snapshot('actual_version_conflict'));
  await a.locator('[data-queue-review]').click();await a.locator('[data-queue-comparison]').waitFor();const compare=await a.locator('[data-queue-comparison] .compare p').allTextContents();assert.deepEqual(compare,['8','7']);
  await a.locator('[data-queue-review-cancel]').click();assert.equal((await draft(a)).hash,old.hash);sameDatabase(saved,await snapshot('cancel_no_write'));
  await a.locator('[data-queue-review]').click();await a.locator('[data-queue-review-save]').click();await settled(a);const replacement=await draft(a);assert.notEqual(replacement.payload.request_id,old.payload.request_id);assert.equal(replacement.payload.version,saved.workspace.version);sameDatabase(saved,await snapshot('local_replace_no_write'));
  await send(a,false);const committed=await snapshot('separate_submit');assert.equal(value(committed),7);assert.equal(committed.requests.filter(r=>r.request_id===replacement.payload.request_id&&r.actor_id===c.member).length,1);assertHistory(saved,committed);
  await a.reload();await settled(a);await a.locator('#logout').click();await settled(a);await login(a,c.accounts.member);assert.equal((await a.evaluate(()=>current.state.recovery.rows)).find(r=>r.id===rowId).value,7);sameDatabase(committed,await snapshot('reload_relogin'));
  await other.locator('[name=email]').fill(c.accounts.outsider.email);await other.locator('[name=password]').fill(c.accounts.outsider.password);const denied=other.waitForResponse(r=>r.url()===c.url+'/api/login');await other.locator('#login button').click();assert.equal((await denied).status(),403);await settled(other);assert.equal(await other.locator('#app').isVisible(),false);sameDatabase(committed,await snapshot('other_account_denied'));
  // Forward the REAL POST exactly once. Discard only its already received
  // successful response, never replace the server, data store, or Auth.
  await contexts[0].route(c.url+'/api/action',async route=>{await contexts[0].unroute(c.url+'/api/action');const response=await route.fetch({maxRetries:0});assert.equal(response.status(),200);await retain('lost_reply_original',await response.body());await route.fulfill({status:200,contentType:'application/json',body:'{unreadable-after-real-commit'});});
  await enter(a,6);const unknown=await draft(a);assert.ok(unknown);assert.equal(await a.locator('[data-queue-review]').count(),0);const lost=await snapshot('lost_reply_after_commit');assert.equal(value(lost),6);assert.equal(lost.requests.filter(r=>r.request_id===unknown.payload.request_id).length,1);
  await send(a,true);sameDatabase(lost,await snapshot('exact_request_replayed'));
  // Another real session changes the source while the comparison is open.
  await b.reload();await settled(b);await enter(b,9);await enter(a,5);await a.locator('[data-queue-review]').waitFor();await a.locator('[data-queue-review]').click();await a.locator('[data-queue-comparison]').waitFor();const second=await draft(a);
  await enter(b,8);const newer=await snapshot('changed_during_review');await a.locator('[data-queue-review-save]').click();await settled(a);assert.equal((await draft(a)).hash,second.hash);sameDatabase(newer,await snapshot('second_conflict_preserved'));
  assertHistory(initial,newer);
  await a.locator('[data-tab=intake]').click();await a.locator('[data-action=revoke]').click();await settled(a);const revoked=await snapshot('consent_revoked');assert.equal(JSON.parse(revoked.workspace.state_text).consent,false);assert.equal((await draft(a)).hash,second.hash);await a.locator('[data-queue-submit]').waitFor();assert.equal(await a.locator('[data-queue-submit]').isDisabled(),true);
  const deniedWrite=await a.evaluate(async payload=>{const fresh=await fetch('/api/today').then(r=>r.json());const r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':fresh.csrf},body:JSON.stringify(payload)});return {status:r.status,body:await r.json()};},second.payload);assert.equal(deniedWrite.status,403);assert.equal(deniedWrite.body.code,'consent');sameDatabase(revoked,await snapshot('consent_write_denied'));verifySources(c);
  for(const row of await Promise.all(reads)){assert.equal(row.status,200);assert.equal(row.sha256,c.sources[row.name]);served.set(row.name,row.sha256);}
  for(const name of routes.values())assert.ok(served.has(name));await retain('served_source',Buffer.from(JSON.stringify(Object.fromEntries(served))));
  result={status:'FUNCTIONAL_PASS_CLEANUP_PENDING',source_commit:c.source_commit,source_sha256:binding,workspace_sha256:sha(c.workspace),fixture_sha256:sha(c.fixture_run),witnesses,direct_sql_commands:db.count(),full_day21:false,hosted:false};
 }catch(error){primary=error;}
 finally{primary=await closeOwned(primary,[['browser_close',()=>browser?.close()],['database_close',()=>db?.close()]]);}
 if(primary!==NO_FAILURE)throw primary;return result;
}
async function verifyCleanup(c,functional){
 validate(c);const source=verifySources(c);if(functional?.status!=='FUNCTIONAL_PASS_CLEANUP_PENDING'||functional.source_commit!==c.source_commit||functional.source_sha256!==source||functional.workspace_sha256!==sha(c.workspace)||functional.fixture_sha256!==sha(c.fixture_run))throw Error('functional_binding');
 const db=await openDatabase(c);let primary=NO_FAILURE,result;
 try{await preflight(db,c);const value=(await db.query(ABSENCE,[c.workspace,[c.member,c.outsider]])).rows[0].value;assert.ok(Object.values(value).every(n=>n===0));result={status:'OWN_ROWS_ABSENT',counts:value,functional_sha256:sha(JSON.stringify(functional)),source_sha256:source,direct_sql_commands:db.count(),parent_process_and_auth_cleanup_still_required:true};}
 catch(error){primary=error;}
 finally{primary=await closeOwned(primary,[['absence_database_close',()=>db.close()]]);}
 if(primary!==NO_FAILURE)throw primary;return result;
}
module.exports={validate,verifySources,sameDatabase,assertHistory,run,verifyCleanup,cleanupErrors,SNAPSHOT,PREFLIGHT,ABSENCE};
if(require.main===module){let raw='';process.stdin.setEncoding('utf8');process.stdin.on('data',s=>{raw+=s;if(raw.length>2000000){process.exitCode=2;process.stdin.destroy();}});process.stdin.on('end',async()=>{try{const c=JSON.parse(raw);raw='';if(c.execute_authorized!==true){console.log(JSON.stringify({status:'INTEGRATION-PENDING',executed:false}));return;}const r=c.mode==='verify_cleanup'?await verifyCleanup(c,c.functional):await run(c);console.log(JSON.stringify(r));}catch(error){console.error(JSON.stringify({status:'NO_GO',stage:'real_draft_integration',error_class:safeClass(error),secondary_errors:cleanupErrors(error),raw_error_omitted:true}));process.exitCode=1;}});}
