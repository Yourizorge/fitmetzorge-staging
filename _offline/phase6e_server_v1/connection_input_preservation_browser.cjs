'use strict';
// Existing cohesion app/handlers only. All HTTP/Auth/domain storage is synthetic.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const preview=require('./meal_moment_preview.cjs'),extensions=require('./product_extensions.cjs');
const COMBOS=[0,1,2].flatMap(language=>['light','dark'].flatMap(theme=>[390,1440].map(width=>[String(language),theme,width])));
async function bounded(promise){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('held_request_not_observed')),10000);})]);}finally{clearTimeout(timer);}}
async function run(url,playwright,output){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let primary,checks=0;const cases=[],images=[];
 const ok=(value,label)=>{a.ok(value,label);checks++;};
 try{for(const [index,[language,theme,width]]of COMBOS.entries()){
  const account=index%6+1; // Existing six immutable domain fixtures; this suite sends no domain writes.
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let phase='startup',mode=null,release=null,entered=null,gate=null,seen=null,caseError=null,reads=0,auths=0,actions=0,external=0;const errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());
   if(target.origin!==url){external++;return route.abort();}
   if(['/api/login','/api/logout'].includes(target.pathname))auths++;
   if(target.pathname==='/api/action')actions++;
   if(target.pathname==='/api/today'){
    reads++;
    if(mode){const currentMode=mode;mode=null;const response=await route.fetch();entered();await gate;
     if(currentMode==='abort')return route.abort('failed');
     if(currentMode==='401')return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});
     if(currentMode==='revoked'){const body=await response.json();body.views.find(v=>!v.capabilities.registration12).state.consent=false;return route.fulfill({response,json:body});}
     return route.fulfill({response});
    }
   }
   return route.continue();
  });
  const arm=kind=>{mode=kind;gate=new Promise(r=>release=r);seen=new Promise(r=>entered=r);};
  const deliver=()=>{release();release=null;};
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight&&FMZConnection.state()!=='checking');
  const button=page.locator('#connection-check'),field=page.locator('[data-recovery="syn19-recovery-5"] [name=value]');
  const settings=async()=>{await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>!busy&&!authInFlight);
   await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');
   const reply=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/login');await page.locator('#login button').click();a.equal((await reply).status(),200,'existing_synthetic_login');
   await page.locator('#app').waitFor({state:'visible'});await settle();await settings();await page.locator('#tab-recovery').click();await field.waitFor();await settle();};
  const snapshot=()=>page.evaluate(()=>JSON.stringify({current,views,csrf}));
  const checkHeld=async kind=>{arm(kind);await button.focus();await page.keyboard.press('Enter');await bounded(seen);};
  try{
   await page.goto(url);await page.waitForFunction(()=>FMZQueueSession.epoch()>0&&!busy&&!authInFlight);await login('cohesion'+account);
   const saved=await field.inputValue(),typed=saved==='8'?'6':'8',before=await snapshot(),startReads=reads,startAuth=auths;
   const geometry=await button.boundingBox();ok(geometry.width>=44&&geometry.height>=44,'keyboard_control_touch_size');
   phase='held_typing';await checkHeld('normal');ok(await button.isDisabled(),'single_flight_disabled');
   await field.fill(typed);await field.evaluate(el=>globalThis.connectionPreservedField=el);deliver();await settle();
   ok(await field.inputValue()===typed,'new_input_retained');ok(await field.evaluate(el=>el===globalThis.connectionPreservedField&&el===document.activeElement),'same_node_and_focus');
   ok(await snapshot()===before,'view_and_csrf_not_adopted');ok(reads===startReads+1&&actions===0&&auths===startAuth,'one_read_zero_actions_or_auth');
   ok(await page.locator('#connection-status').evaluate((el,language)=>el.textContent.includes(['Nieuwe invoer','New input','Neue Eingaben'][Number(language)]),language),'localized_retention_feedback');
   ok(await button.isEnabled(),'explicit_check_available');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   const file=path.join(output,`connection-input-${language}-${theme}-${width}.png`);await page.screenshot({path:file,fullPage:true});images.push(file);
   phase='review_discard';const reviewedReads=reads;await button.click();await page.locator('#navigation-review-dialog').waitFor();
   ok(reads===reviewedReads,'existing_review_before_next_read');await page.keyboard.press('Escape');await page.locator('#navigation-review-dialog').waitFor({state:'detached'});
   ok(await field.inputValue()===typed&&await field.evaluate(el=>el===document.activeElement),'escape_preserves_input_focus');
   await button.click();await page.locator('[data-navigation-leave]').focus();await page.keyboard.press('Enter');await settle();
   ok(reads===reviewedReads+1&&await field.inputValue()===saved,'explicit_reviewed_discard_refreshes');ok(actions===0&&auths===startAuth,'discard_no_action_or_auth');
   phase='failed_read';const failBefore=await snapshot();await checkHeld('abort');await field.fill(typed);deliver();await settle();
   ok(await snapshot()===failBefore&&await field.inputValue()===typed,'transport_failure_keeps_input_and_view');
   ok(await page.evaluate(()=>FMZConnection.state()==='unavailable'),'transport_failure_not_success');await field.fill(saved);
   phase='revoked';await checkHeld('revoked');await field.fill(typed);deliver();await settle();
   ok(await page.evaluate(()=>current?.state.consent===false),'fresh_revocation_takes_priority');ok(await field.count()===0,'revoked_editor_removed');
   // Simulate independent session invalidation, then use the real login UI.
   // No application state/model replacement and no automatic Auth request.
   await page.evaluate(()=>lockQueueSession());await login('cohesion'+account);
   phase='current_401';await checkHeld('401');await field.fill(typed);deliver();await page.locator('#login').waitFor({state:'visible'});await settle();
   ok(await page.evaluate(()=>current===null&&document.querySelector('#content').textContent===''),'current_401_clears_private_view');
   await login('cohesion'+account);
   for(const late of ['normal','401']){
    phase='late_'+late;await checkHeld(late);await page.evaluate(()=>lockQueueSession());
    await login(late==='normal'?'next'+account:'unreadnotice'+account);
    const newView=await snapshot(),newActor=await page.evaluate(()=>current.actor);await field.fill(typed);const authBeforeLate=auths;
    deliver();await settle();
    ok(await snapshot()===newView&&await page.evaluate(()=>current.actor)===newActor,'late_'+late+'_keeps_new_account');
    ok(await field.inputValue()===typed,'late_'+late+'_keeps_new_input');ok(auths===authBeforeLate,'late_'+late+'_no_auth_retry');
    await field.fill(saved);
   }
   ok(actions===0,'all_manual_checks_zero_domain_writes');ok(external===0,'zero_external_requests');ok(errors.length===0,'zero_page_errors');
   cases.push({language,theme,width,status:'PASS',checks_read_only:true,domain_writes:actions,reads,explicit_auth_requests:auths});
  }catch(error){caseError=error;error.diagnostic={phase,language,theme,width,reads,actions,auths,external,page_errors:errors};
   try{await page.screenshot({path:path.join(output,`failure-${language}-${theme}-${width}.png`),fullPage:true});}catch{error.screenshot_failed=true;}throw error;
  }finally{release?.();try{await context.close();}catch(error){if(!caseError)throw error;caseError.context_cleanup_failed=true;}}
 }}catch(error){primary=error;throw error;}finally{try{await browser.close();}catch(error){if(!primary)throw error;primary.browser_cleanup_failed=true;}}
 return {status:'PASS',checks,cases,images};
}
function sources(){
 const root=path.resolve(__dirname,'../..');
 const files=new Set([...require('./trainer_directory_preview.cjs').FILES,...extensions.ASSETS,
  'connection_input_preservation_browser.cjs','connection_input_preservation.test.cjs','connection_status.test.cjs',
  'meal_moment_preview.cjs','candidate_assets.cjs'].map(f=>path.join(__dirname,f)));
 for(const name of [...Object.values(require('./candidate_assets.cjs').paths),'assets/training-workout-model.js','assets/fit-met-zorge-logo-cropped.png'])files.add(path.join(root,name));
 for(const f of Object.keys(require.cache))if(f.startsWith(root+path.sep)&&!f.includes('node_modules'))files.add(f);
 return Object.fromEntries([...files].sort().map(f=>[path.relative(root,f).replaceAll('\\','/'),crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
}
async function main(playwright,output){
 if(!playwright||!output)throw Error('explicit_runtime_and_output_required');output=path.resolve(output);fs.mkdirSync(output,{recursive:false});
 const warm=preview.createModel('cohesion');warm.views('cohesion1');
 const server=preview.createServer('cohesion',{extensions:true});server.requestTimeout=5000;server.headersTimeout=5000;
 const before=sources();let result,primary;
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});result=await run('http://127.0.0.1:'+server.address().port,playwright,output);}
 catch(error){primary=error;result={status:'FAIL',error:error.message,diagnostic:error.diagnostic};}
 finally{try{await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});}catch(error){if(!primary){primary=error;result={status:'FAIL',error:'server_cleanup'};}else result.server_cleanup_failed=true;}}
 const after=sources(),stable=JSON.stringify(before)===JSON.stringify(after);if(!stable){primary??=Error('source_changed');result.status='FAIL';}
 result={...result,source_stable:stable,sources_before:before,sources_after:after,playwright,completed_at:new Date().toISOString(),
  scope:'existing cohesion app with extensions; synthetic loopback HTTP/Auth/process-memory; no PG/durability/admission proof'};
 fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({status:result.status,checks:result.checks,source_stable:stable,diagnostic:result.diagnostic,error:result.error,receipt:path.join(output,'receipt.json')}));
 if(primary)process.exitCode=1;
}
module.exports={run,COMBOS};if(require.main===module)main(...process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
