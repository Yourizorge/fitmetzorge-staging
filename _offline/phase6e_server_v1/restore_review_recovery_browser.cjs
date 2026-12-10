'use strict';
// Existing app/cohesion preview only. All HTTP/Auth state is synthetic memory.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const preview=require('./meal_moment_preview.cjs'),D=require('./domain.cjs'),P=require('./panels.js');
const {captureStable}=require('./trainer_directory_browser.cjs');
const COMBOS=['0','1','2'].flatMap(l=>['light','dark'].flatMap(t=>[390,1440].map(w=>[l,t,w])));
const same=(x,y)=>D.canonical(x)===D.canonical(y);
async function run(url,playwright,output){
 const u=new URL(url);a.ok(u.origin===url&&u.protocol==='http:'&&u.hostname==='127.0.0.1');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0,primary;const cases=[],images=[];
 const ok=(v,n)=>{a.ok(v,n);checks++;};
 try{for(const [i,[language,theme,width]]of COMBOS.entries()){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);
  const posts=[],errors=[];let reads=0,external=0,mode='normal',phase='setup',heldResolve,release,caseError;
  page.on('pageerror',()=>errors.push('page_exception'));
  await ctx.route('**/*',async r=>{
   const q=r.request(),target=new URL(q.url());if(target.origin!==url){external++;return r.abort();}
   if(target.pathname==='/api/action'){const p=q.postDataJSON();posts.push(p);if(p.request.action==='restore')mode='unread';}
   if(target.pathname==='/api/today'){
    reads++;
    if(mode==='unread'){mode='normal';return r.fulfill({status:503,json:{code:'fixture_read_unavailable'}});}
    if(mode==='mismatch'){mode='normal';const response=await r.fetch(),body=await response.json();body.views.find(v=>!v.capabilities.registration12).state.review.restores=999;return r.fulfill({response,json:body});}
    if(mode==='hold'){mode='normal';const response=await r.fetch();await new Promise(resolve=>{release=resolve;heldResolve();});return r.fulfill({response});}
   }
   return r.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight,null,{timeout:12000});
  const snapshot=()=>page.evaluate(()=>structuredClone(current));
  const dialog=page.locator('#restore-review-dialog');
  const shoot=async suffix=>{const file=path.join(output,`restore-readback-${language}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);
   const account=(i<6?'cohesion':'next')+(i%6+1);
   await page.locator('[name=email]').fill(account+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();
   await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);
   ok(await page.locator('html').getAttribute('lang')===['nl','en','de'][Number(language)],'effective_language');ok(await page.locator('body').getAttribute('data-theme')===theme,'effective_theme');
   for(const [action,data]of [['edit',{domain:'nutrition_moment',value:'20:00'}],['confirm',{}],['apply',{}]]){ok(await page.evaluate(async({action,data})=>act(action,data),{action,data})==='confirmed','fixture_setup_'+action);await settle();}
   await page.locator('#tab-history').click();const before=await snapshot(),count=posts.length;
   phase='accepted_unread';await page.locator('[data-action=restore][data-version="1"]').focus();await page.keyboard.press('Enter');await dialog.waitFor({state:'visible'});
   ok(posts.length===count,'review_open_no_write');await page.locator('[data-restore-send]').click();await settle();await dialog.locator('[data-restore-read-again]').waitFor();
   ok(posts.length===count+1&&posts.at(-1).request.action==='restore','only_restore_post');ok(same(await snapshot(),before),'unread_preserves_original_view');ok(await page.locator('[data-restore-send]').isDisabled(),'no_second_mutation_control');
   ok(await dialog.locator('[data-restore-read-again]').textContent()===P.restoreReadbackWords.read[Number(language)],'localized_read_recovery');
   ok(await page.locator('[data-restore-open-proposal]').count()===0,'no_unverified_handoff');
   ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth&&d.getBoundingClientRect().left>=0&&d.getBoundingClientRect().right<=innerWidth+1),'dialog_mobile_geometry');
   await shoot('unread');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   ok(await page.locator('[data-action=restore][data-version="1"]').evaluate(b=>b===document.activeElement),'cancel_restores_exact_selection_focus');ok(same(await snapshot(),before),'cancel_preserves_version_and_inputs');
   phase='mismatch_then_read';mode='mismatch';const initialReads=reads;
   const read=page.locator('[data-restore-read-again]');await read.focus();await page.keyboard.press('Enter');await settle();
   ok(reads===initialReads+1,'one_explicit_recovery_read');ok(posts.length===count+1,'recovery_does_not_repeat_post');ok(same(await snapshot(),before),'mismatched_read_not_adopted');ok(await read.isEnabled(),'recoverable_read_enabled');ok(await page.locator('[data-restore-open-proposal]').count()===0,'mismatch_no_success_link');
   await read.focus();await page.keyboard.press('Enter');await settle();const open=page.locator('[data-restore-open-proposal]');await open.waitFor();const after=await snapshot();
   ok(reads===initialReads+2&&posts.length===count+1,'exact_read_only_recovery');ok(after.version===before.version+1,'exact_revision');
   for(const key of ['active','history','records','recordHistory','preferences','sourceHash','sourceGeneration','sourceRevision'])ok(same(before.state[key],after.state[key]),'preserve_'+key);
   ok(after.state.review.kind==='restore'&&after.state.review.restores===1&&!after.state.review.member&&!after.state.review.trainer,'new_unapproved_exact_restore');
   ok(await open.textContent()===P.restoreReadbackWords.open[Number(language)],'localized_verified_handoff');ok(await open.evaluate(b=>b===document.activeElement),'verified_handoff_focus');
   ok(await open.evaluate(b=>b.getBoundingClientRect().height>=44),'touch_target');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page_no_overflow');await shoot('verified');
   phase='proposal_handoff';await page.keyboard.press('Enter');ok(await page.locator('#tab-review').getAttribute('aria-selected')==='true','explicit_handoff');ok(await page.locator('#tab-review').evaluate(b=>b===document.activeElement),'proposal_tab_focus');ok(posts.length===count+1,'handoff_no_write');ok(same(await snapshot(),after),'handoff_no_autoapply');
   // Existing proposal form input must still be protected by the same navigation gate.
   const grams=page.locator('form[data-portion] input').first();const original=await grams.inputValue();await grams.fill(String(Number(original)+1));await page.locator('#tab-history').click();await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-stay]').click();ok(await grams.inputValue()===String(Number(original)+1),'proposal_input_preserved');ok(posts.length===count+1,'navigation_cancel_no_write');
   // Exercise the same generic app restore handler on its existing editable
   // proposal screen. No fixture UI or fabricated input is added. The primary
   // scenario above still uses the real history restore button and dialog.
   phase='held_read_input';await grams.fill(original);await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settle();
   const editableAccount=(i<6?'intake':'lostintake')+(i%6+1);
   await page.locator('[name=email]').fill(editableAccount+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();
   await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);
   ok(await page.locator('html').getAttribute('lang')===['nl','en','de'][Number(language)]&&await page.locator('body').getAttribute('data-theme')===theme,'held_case_effective_preferences');
   for(const [action,data]of [['edit',{domain:'nutrition_moment',value:'20:00'}],['confirm',{}],['apply',{}]]){ok(await page.evaluate(async({action,data})=>act(action,data),{action,data})==='confirmed','held_fixture_setup_'+action);await settle();}
   await page.locator('#tab-review').click();const editBefore=await snapshot(),editPosts=posts.length;
   ok(await page.evaluate(()=>act('restore',{version:1}))==='committed_unread','generic_restore_accepted_unread');await settle();
   const retry=page.locator('[data-restore-read-again]'),edit=page.locator('form[data-portion] input').first(),saved=await edit.inputValue(),typed=String(Number(saved)+1),beforeReads=reads;
   mode='hold';const held=new Promise(resolve=>heldResolve=resolve);await retry.click();await Promise.race([held,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('held_read_timeout')),10000);timer.unref();})]);
   await edit.fill(typed);release();release=null;await settle();
   ok(reads===beforeReads+1,'held_get_single_read');ok(posts.length===editPosts+1,'held_get_no_new_post');ok(await edit.inputValue()===typed,'held_get_new_input_preserved');ok(same(await snapshot(),editBefore),'held_get_original_binding_view_preserved');ok(await page.locator('[data-restore-open-proposal]').count()===0,'held_get_no_false_success');ok(await retry.isEnabled(),'held_get_recovery_still_available');
   await edit.fill(saved);await retry.focus();await page.keyboard.press('Enter');await settle();await page.locator('[data-restore-open-proposal]').waitFor();
   const recovered=await snapshot();ok(recovered.version===editBefore.version+1&&recovered.state.review.restores===1,'held_get_later_exact_recovery');ok(same(recovered.state.active,editBefore.state.active)&&same(recovered.state.history,editBefore.state.history),'held_get_no_apply_or_history_rewrite');ok(reads===beforeReads+2&&posts.length===editPosts+1,'held_get_recovery_get_only');
   ok(errors.length===0,'no_page_errors');ok(external===0,'zero_external_requests');cases.push({language,theme,width,status:'PASS',restore_posts:2,recovery_reads:4,held_get_input_preserved:true});
  }catch(e){caseError=e;e.diagnostic={phase,language,theme,width};throw e;}finally{release?.();try{await ctx.close();}catch(e){if(!caseError)throw e;caseError.context_cleanup_failed=true;}}
 }}catch(e){primary=e;throw e;}finally{try{await browser.close();}catch(e){if(!primary)throw e;primary.browser_cleanup_failed=true;}}
 return {status:'PASS',checks,cases,images};
}
function sources(){
 const root=path.resolve(__dirname,'../..');
 const files=new Set([...require('./trainer_directory_preview.cjs').FILES.map(f=>path.join(__dirname,f)),...['restore_review_recovery.test.cjs','restore_review_recovery_browser.cjs','restore_browser.cjs','restore_review.test.cjs','meal_moment_preview.cjs'].map(f=>path.join(__dirname,f)),...Object.keys(require.cache).filter(f=>f.startsWith(root+path.sep)&&!f.includes('node_modules'))]);
 return Object.fromEntries([...files].sort().map(f=>[path.relative(root,f).replaceAll('\\','/'),crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
}
async function withPreview(fn){
 const server=preview.createServer('cohesion');server.requestTimeout=5000;server.headersTimeout=5000;let primary;
 try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});return await fn('http://127.0.0.1:'+server.address().port);}
 catch(e){primary=e;throw e;}finally{try{await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});}catch(e){if(!primary)throw e;primary.server_cleanup_failed=true;}}
}
async function main(playwright,output){
 if(!playwright||!output)throw Error('explicit_runtime_and_output_required');output=path.resolve(output);fs.mkdirSync(output,{recursive:false});
 require('./restore_browser.cjs');const warm=preview.createModel('cohesion');warm.view('cohesion1');
 const before=sources();let result={},primary;
 try{result.recovery=await withPreview(url=>run(url,playwright,output));result.regression=await withPreview(url=>require('./restore_browser.cjs').run(url,playwright,output));result.status='PASS';}
 catch(e){primary=e;result={...result,status:'FAIL',error:e.message,diagnostic:e.diagnostic,browser_cleanup_failed:e.browser_cleanup_failed,server_cleanup_failed:e.server_cleanup_failed};}
 const after=sources(),stable=JSON.stringify(before)===JSON.stringify(after);if(!stable){result.status='FAIL';primary??=Error('source_changed_during_run');}
 result={...result,source_stable:stable,sources_before:before,sources_after:after,playwright,completed_at:new Date().toISOString(),scope:'synthetic loopback HTTP/Auth/process-memory only; no PG or persistence proof'};
 fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({status:result.status,recovery_checks:result.recovery?.checks,regression_checks:result.regression?.checks,source_stable:stable,error:result.error,diagnostic:result.diagnostic,receipt:path.join(output,'receipt.json')}));if(primary)process.exitCode=1;
}
module.exports={run,COMBOS};if(require.main===module)main(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
