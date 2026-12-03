'use strict';
// Independent browser preparation: real app/IndexedDB, simulated HTTP/Auth.
// No database durability or hosted claims. Main runs/screenshots this separately.
// node draft_review_browser.cjs <playwright-module> [msedge] [screenshot-directory]
// node draft_review_browser.cjs --preview [--port=18771] (Ctrl+C stops)
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),D=require('./domain.cjs');
const actor='00000000-0000-4000-8000-000000000001',workspace='00000000-0000-4000-8000-000000000002';
const files=['ui.html','ui.js','ui.css','display.js','panels.js','progress_view.js','training_edit_review.js','training_edit_ui.js','draft_queue.js','draft_review.js','connection_status.js','queue_ui.js','account_center.js','offline_shell.js','offline_shell.html','offline_shell.css','offline_sw.js'];
const assets=new Map(files.map(n=>['/'+n,path.join(__dirname,n)]));require('./candidate_assets.cjs').mount(assets);
assets.set('/',path.join(__dirname,'ui.html'));
assets.set('/workout-model.js',path.resolve(__dirname,'../../assets/training-workout-model.js'));assets.set('/brand.png',path.resolve(__dirname,'../../assets/fit-met-zorge-logo-cropped.png'));
async function run(playwright,channel='msedge',screenshots,{preview=false,port=0}={}){
 if(!Number.isSafeInteger(port)||port<0||port>65535||preview&&port<1024)throw Error('fixture_port');
 let state,version,mode,requests,posts,checks=0;const errors=[],images=[];
 const reset=(language='en',theme='light')=>{state=D.initial('A');state.preferences.language=language;state.preferences.theme=theme;version=1;mode='conflict';requests=new Map();posts=[];};reset(preview?'nl':'en');
 const row=()=>state.recovery.rows.find(r=>r.metric==='recovery');
 const change=value=>{state=D.transition(state,{action:'recovery',data:{id:row().id,version:row().version,value}},'member');version++;};
 const view=()=>({actor,workspace,role:'member',version,state:D.view(state),capabilities:{registration12:false,full_day21:false},notices:[],durable:false,hosted:false});
 const server=http.createServer(async(req,res)=>{
  const reply=(status,body,headers={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...headers});res.end(JSON.stringify(body));};
  try{
   const host='127.0.0.1:'+server.address().port;
   if(req.headers.host!==host||req.method==='POST'&&req.headers.origin!=='http://'+host)return reply(403,{code:'fixture_origin'});
   if(req.url==='/api/login'){
    if(req.method!=='POST')return reply(405,{code:'fixture_method'});
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2048)return reply(400,{code:'fixture_size'});}
    const body=JSON.parse(raw);
    if(body.email!=='review@example.invalid'||body.password!=='fixture-only')return reply(403,{code:'login_required'});
    return reply(200,{}, {'Set-Cookie':'review_fixture=yes; Path=/; HttpOnly; SameSite=Strict'});
   }
   if(req.url==='/api/logout')return req.method==='POST'?reply(200,{}, {'Set-Cookie':'review_fixture=; Max-Age=0; Path=/; HttpOnly'}):reply(405,{code:'fixture_method'});
   if(req.url.startsWith('/api/')){
    if(!/(?:^|; )review_fixture=yes(?:;|$)/.test(req.headers.cookie||''))return reply(403,{code:'login_required'});
    if(req.url==='/api/today')return reply(200,{csrf:'synthetic-review-csrf',views:[view()]});
    if(req.url!=='/api/action'||req.method!=='POST')return reply(404,{code:'route'});
    let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>131072)return reply(400,{code:'request_size'});}
    const p=JSON.parse(raw);posts.push(p);
    if(p.workspace!==workspace||p.request.action!=='recovery')return reply(403,{code:'fixture_scope'});
    if(requests.has(p.request_id)){const old=requests.get(p.request_id);return JSON.stringify(old.payload)===JSON.stringify(p)?reply(200,{idempotent:true,version:old.version}):reply(403,{code:'duplicate_conflict'});}
    if(mode==='conflict'){change(9);mode='save';}
    if(p.version!==version)return reply(403,{code:'version_conflict'});
    state=D.transition(state,p.request,'member');version++;requests.set(p.request_id,{payload:p,version});
    // Deterministic lost acknowledgement: commit succeeded, but the reply is
    // unreadable. Destroying a reused socket lets Chromium transparently replay
    // the POST, which tests transport recovery rather than the visible retry UI.
    if(mode==='lost_commit'){mode='save';res.writeHead(200,{'Content-Type':'application/json'});return res.end('{');}
    return reply(200,{version,idempotent:false});
   }
   const file=assets.get(req.url);if(!file)return reply(404,{code:'route'});
   res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png'}[path.extname(file)],'Cache-Control':'no-store'});
   const raw=fs.readFileSync(file);
   const previewLabels="\nwords.boundary=['Synthetische UI-preview: serverwaarden alleen in geheugen; uitsluitend concepten in IndexedDB.','Synthetic UI preview: server values in memory only; only drafts in IndexedDB.','Synthetische UI-Vorschau: Serverwerte nur im Speicher; nur Entwürfe in IndexedDB.'];words.saved=['Opgeslagen in de simulatie','Saved in the simulation','In der Simulation gespeichert'];$('#boundary').textContent=t('boundary');";
   res.end(req.url==='/'?raw.toString().replace('<body>','<body><aside style="padding:12px;border:3px solid currentColor">UI-test / lokale preview: HTTP en Auth zijn gesimuleerd. Serverwaarden staan uitsluitend in geheugen en verdwijnen bij herstart. Alleen het concept gebruikt echte IndexedDB. Geen PostgreSQL, Supabase of echte accounts. Gebruik review@example.invalid en fixture-only.</aside>'):req.url==='/ui.js'?raw.toString()+previewLabels:raw);
  }catch(_){reply(503,{code:'fixture_failure'});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});let browser;
 const url='http://127.0.0.1:'+server.address().port,check=(ok,name)=>{assert.ok(ok,name);checks++;};
 try{
  if(preview){
   console.log(JSON.stringify({status:'PREVIEW_ONLY',url,evidence:'simulated_http_auth_memory_server_real_indexeddb',instructions:'Open Herstel, change one recovery score and save. First save deliberately conflicts; compare, cancel or create new draft, then submit separately. Ctrl+C stops.',hosted:false}));
   await new Promise(resolve=>{const stop=()=>{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);resolve();};process.once('SIGINT',stop);process.once('SIGTERM',stop);});
   return {status:'PREVIEW_STOPPED',hosted:false};
  }
  check((await fetch(url+'/api/today')).status===403,'fixture anonymous read denied');
  check((await fetch(url+'/api/login')).status===405,'fixture login requires POST');
  check((await fetch(url+'/api/login',{method:'POST',headers:{Origin:'http://unrelated.invalid'}})).status===403,'fixture other origin denied');
  check((await fetch(url+'/api/login',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({email:'wrong@example.invalid',password:'fixture-only'})})).status===403,'fixture other identity denied');
  browser=await require(playwright).chromium.launch({headless:true,...(channel?{channel}:{})});
  for(const [language,theme,width] of [['nl','light',375],['nl','dark',1440],['en','light',1440],['en','dark',375],['de','light',375],['de','dark',1440]]){
   reset(language,theme);const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
   await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());page.on('pageerror',e=>errors.push(e.message));
   const login=async()=>{await page.waitForFunction(()=>!authInFlight&&!busy);await page.locator('[name=email]').fill('review@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await page.waitForFunction(()=>!authInFlight&&!busy);};
   const stored=()=>page.evaluate(async({actor,workspace})=>FMZDraftQueue.get(actor,workspace),{actor,workspace});
   const sendQueued=async expectGuard=>{check(await page.evaluate(()=>{const e=navigationEdits();return !!(e.fields.length||e.meal||e.pending);})===expectGuard,'queue_guard_precondition');await page.locator('[data-queue-submit]').click();if(expectGuard){await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-leave]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});}else check(await page.locator('#navigation-review-dialog').count()===0,'queue_no_unexpected_guard');};
   try{
    await page.goto(url);await login();await page.locator('[data-tab=recovery]').click();
    const form=page.locator('[data-recovery="'+row().id+'"]');await form.locator('[name=value]').fill('7');await form.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await page.locator('[data-recovery-send]').click();await page.locator('[data-queue-review]').waitFor();await page.waitForFunction(()=>!busy&&!authInFlight);if(await page.locator('#recovery-review-dialog').count())await page.locator('[data-recovery-cancel]').click();
    const original=await stored();check(posts.length===1&&original.payload.request.data.value===7,'original retained after rejection');
    await page.locator('[data-queue-review]').click();await page.locator('[data-queue-comparison]').waitFor();
    check(await page.locator('#draft-review-title').evaluate(n=>document.activeElement===n),'comparison focus');
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'responsive width');
    if(width===1440){await page.addStyleTag({content:'html {zoom:2}'});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'200 percent layout zoom');}
    if(screenshots){fs.mkdirSync(screenshots,{recursive:true});const file=path.join(screenshots,'draft-review-'+language+'-'+theme+'-'+width+'.png');await page.screenshot({path:file,fullPage:true});images.push(file);}
    await page.locator('[data-queue-review-cancel]').focus();await page.keyboard.press('Enter');await page.locator('[data-queue-comparison]').waitFor({state:'detached'});
    check((await stored()).hash===original.hash&&posts.length===1,'keyboard cancel no mutation');
    if(language==='nl'&&theme==='light'){
     await page.locator('[data-queue-review]').click();await context.setOffline(true);await page.locator('[data-queue-review-save]').click();await page.waitForFunction(()=>!busy);
     check((await stored()).hash===original.hash&&posts.length===1,'offline revalidation retains original draft without posting');await context.setOffline(false);
    }
    await page.locator('[data-queue-review]').click();await page.locator('[data-queue-review-save]').click();await page.locator('[data-queue-comparison]').waitFor({state:'detached'});
    const replacement=await stored();check(replacement.payload.request_id!==original.payload.request_id&&replacement.payload.version===2&&posts.length===1,'new draft never auto posts');
    await page.reload();await page.locator('[data-queue-submit]').waitFor();check((await stored()).hash===replacement.hash,'real IndexedDB survives reload');
    await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await login();await page.locator('[data-queue-submit]').waitFor();check((await stored()).hash===replacement.hash&&posts.length===1,'relogin retains draft without submit');
    await sendQueued(false);await page.waitForFunction(()=>!busy&&!pendingRequest&&!queueCurrent);await page.locator('#queued').waitFor({state:'hidden'});check(posts.length===2&&requests.size===1&&row().value===7,'explicit save uses existing domain transition');
    // A committed request with lost HTTP reply must retry its original id.
    await page.locator('[data-tab=recovery]').click();mode='lost_commit';const again=page.locator('[data-recovery="'+row().id+'"]');await again.locator('[name=value]').fill('6');await again.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await page.locator('[data-recovery-send]').click();await page.locator('[data-queue-submit]').waitFor();await page.waitForFunction(()=>!busy&&!authInFlight);if(await page.locator('#recovery-review-dialog').count())await page.locator('[data-recovery-cancel]').click();
    check(await page.locator('[data-queue-review]').count()===0,'lost commit cannot create replacement');
    const unknown=await stored(),at=version;await sendQueued(true);await page.waitForFunction(()=>!busy&&!pendingRequest&&!queueCurrent);await page.locator('#queued').waitFor({state:'hidden'});
    check(version===at&&posts.at(-1).request_id===unknown.payload.request_id&&requests.size===2,'lost commit replays exact request once');
    check(await stored()===null,'acknowledged draft cleared');
   }catch(error){
    const state=await page.evaluate(()=>({busy,pending:!!pendingRequest,queued:!!queueCurrent,panelHidden:document.querySelector('#queued')?.hidden,message:document.querySelector('#message')?.textContent})).catch(()=>({unavailable:true}));
    console.error(JSON.stringify({fixture_failure:true,language,checks,posts:posts.length,committedRequests:requests.size,version,mode,state}));
    if(screenshots)await page.screenshot({path:path.join(screenshots,'failure-'+language+'.png'),fullPage:true});
    throw error;
   }finally{await context.close();}
  }
  check(errors.length===0,'no page exceptions');
  return {status:'UI-PASS',evidence:'real_browser_indexeddb_simulated_http_auth',checks,screenshots:images,database_auth_proof:false,hosted:'PENDING',full_day21:false};
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
function argumentsFor(args){
 if(args[0]==='--preview'){
  if(args.length>2||args[1]&&!/^--port=\d+$/.test(args[1]))throw Error('fixture_arguments');
  const port=args[1]?Number(args[1].slice(7)):18771;if(port<1024||port>65535)throw Error('fixture_port');
  return [null,'msedge',undefined,{preview:true,port}];
 }
 if(!args[0]||args.length>3||args.some(a=>a.startsWith('--')))throw Error('fixture_arguments');
 return [args[0],args[1]||'msedge',args[2]];
}
module.exports={run,argumentsFor};
if(require.main===module){run(...argumentsFor(process.argv.slice(2))).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});}
