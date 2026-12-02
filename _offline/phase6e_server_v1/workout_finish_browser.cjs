'use strict';
// Existing app UI and workout12 transitions; simulated HTTP/Auth, process memory only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable,captureProblem}=require('./trainer_directory_browser.cjs'),P=require('./panels.js');
async function run(url,playwright,output,channel='msedge',{firstOnly=false}={}){
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==url||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(v,name)=>{assert.ok(v,name);checks++;},combinations=firstOnly?COMBOS.slice(0,1):COMBOS;
 try{for(const [index,[lang,theme,width]] of combinations.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let checkpoint='bootstrap',mode='normal',failRead=false,reads=0,releaseReject,holdReady;const posts=[],errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/today'){reads++;if(failRead){failRead=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'server_unavailable'})});}}
   if(target.pathname==='/api/action'){
    const body=request.postDataJSON();posts.push(body);
    if(mode==='hold_reject'){await new Promise(resolve=>{releaseReject=resolve;holdReady();});return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
    if(mode==='auth'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
    if(mode==='lost_commit'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_finish_before_lost_reply');return route.abort('failed');}
    if(mode==='unread'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_finish_before_failed_read');failRead=true;return route.fulfill({response});}
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),presentation=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{checkpoint='login_'+name;await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await presentation();};
  const journey=async()=>{const id=await page.evaluate(()=>views.find(v=>v.capabilities.journey12)?.workspace);assert.ok(id,'fixture_journey_available');await page.locator('#workspace').selectOption(id);await page.locator('[data-registration12]').waitFor();};
  const logout=async()=>{checkpoint='logout';await settle();await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settle();};
  const dialog=page.locator('#workout-finish-dialog'),confirm=page.locator('[data-finish-confirm]'),back=page.locator('[data-finish-back]'),finish=page.locator('[data-action=finish12]');
  const open=async()=>{await finish.click();await dialog.waitFor({state:'visible'});},close=async()=>{await back.click();await dialog.waitFor({state:'detached'});};
  const screenshot=async suffix=>{if(!output)return;fs.mkdirSync(output,{recursive:true});const file=path.join(output,`workout-finish-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const layout=async label=>{
   checkpoint='layout_'+label;const result=await dialog.evaluate(async e=>{
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),rect=n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width};};
    e.scrollTop=0;await frame();const box=rect(e),heading=rect(e.querySelector('h2')),labels=[...e.querySelectorAll('dt')].map(n=>{const range=document.createRange();range.selectNodeContents(n);return {...rect(n),lines:range.getClientRects().length};}),buttons=[];
    for(const n of e.querySelectorAll('button')){n.scrollIntoView({block:'nearest',inline:'nearest'});await frame();buttons.push({button:rect(n),box:rect(e)});}e.scrollTop=0;await frame();return {box,heading,labels,buttons,width:innerWidth,height:innerHeight,noOverflow:e.scrollWidth<=e.clientWidth};
   });
   ok(result.box.top>=-1&&result.box.bottom<=result.height+1&&result.box.left>=-1&&result.box.right<=result.width+1,label+'_dialog_in_viewport');
   ok(result.heading.top>=result.box.top&&result.heading.bottom<=result.box.bottom,label+'_heading_visible');
   ok(result.labels.length===2&&result.labels.every(r=>r.width>=100&&r.lines<=3),label+'_labels_no_letter_stacking');
   ok(result.noOverflow,label+'_no_horizontal_overflow');ok(result.buttons.length===2&&result.buttons.every(r=>r.button.top>=r.box.top&&r.button.bottom<=r.box.bottom+1),label+'_buttons_reachable');
  };
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('workout'+(index+1));await journey();
   checkpoint='dirty_input';const load=page.locator('[name=load0]'),reps=page.locator('[name=reps0]'),rir=page.locator('[name=rir0]'),rpe=page.locator('[name=rpe0]');const initialPosts=posts.length,initialReads=reads;
   ok(await load.inputValue()==='0'&&await rir.inputValue()==='0'&&await rpe.inputValue()==='','stored_zero_vs_null');
   await reps.fill('9');await open();ok(await confirm.isDisabled(),'dirty_disables_completion');ok((await dialog.textContent()).includes(P.finishWords.dirty[Number(lang)]),'localized_unsaved_reason');await close();ok(await reps.inputValue()==='9','cancel_keeps_exact_input');ok(await finish.evaluate(e=>e===document.activeElement),'cancel_restores_focus');
   await open();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(await reps.inputValue()==='9'&&posts.length===initialPosts&&reads===initialReads,'escape_no_read_write');
   checkpoint='explicit_save';const priorVersion=await page.evaluate(()=>current.version);await page.locator('[data-registration12] button').click();await page.waitForFunction(v=>!busy&&current.version===v+1,priorVersion);await presentation();
   ok(posts.at(-1).request.action==='register12','explicit_save_separate_from_finish');ok(await page.evaluate(()=>current.state.session12.status)==='started','save_does_not_finish');
   await open();ok(await confirm.isEnabled(),'saved_partial_can_be_reviewed');ok((await dialog.textContent()).includes(P.finishWords.partial[Number(lang)]),'partial_not_claimed_complete');
   ok(await page.locator('#workout-finish-title').evaluate(e=>e===document.activeElement),'heading_focus');let returned=false;
   for(let n=0;n<8;n++){await page.keyboard.press('Tab');const focus=await dialog.evaluate(e=>({document:document.hasFocus(),inside:e.contains(document.activeElement),body:document.activeElement===document.body}));ok(focus.document?focus.inside:focus.body,'modal_excludes_underlying_app');if(n>=3&&focus.document&&focus.inside)returned=true;}ok(returned,'keyboard_returns_from_chrome');
   await layout('review');await screenshot('review');
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');await layout('zoom200');await screenshot('zoom200');await page.evaluate(()=>document.body.style.zoom='1');}
   checkpoint='rejected';const arrival=new Promise(resolve=>holdReady=resolve);mode='hold_reject';await confirm.click();await arrival;ok(await confirm.isDisabled()&&await back.isDisabled(),'pending_controls_disabled');await page.keyboard.press('Escape');ok(await dialog.isVisible(),'sending_escape_preserves_visible_status');releaseReject();releaseReject=null;await settle();
   ok(await confirm.isEnabled()&&(await page.locator('[data-finish-status]').textContent())===P.finishWords.rejected[Number(lang)],'explicit_rejection_keeps_review');ok(await reps.inputValue()==='9','rejection_preserves_saved_fields');
   checkpoint='expired_session';mode='auth';await confirm.click();await page.locator('#login').waitFor({state:'visible'});await settle();ok(await dialog.count()===0&&await page.locator('#content').textContent()==='','auth_expiry_clears_old_account');
   await login('workout'+(index+1));await journey();const before=await page.evaluate(()=>({version:current.version,records:JSON.stringify(current.state.registrations),snapshot:JSON.stringify(current.state.snapshot)}));await open();checkpoint='confirmed_finish';await confirm.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>!busy&&current?.state.session12?.status==='finished');
   ok(await dialog.count()===0&&await finish.count()===0,'finished_has_no_repeat_finish');ok(await page.evaluate(()=>current.version)===before.version+1,'finish_version_exact');ok(await page.evaluate(()=>JSON.stringify(current.state.registrations))===before.records&&await page.evaluate(()=>JSON.stringify(current.state.snapshot))===before.snapshot,'finish_keeps_records_and_snapshot');ok(await page.locator('[name=reps0]').isDisabled(),'finished_fields_not_editable_without_explicit_start');
   ok(await page.evaluate(()=>current.state.session12.closures.length===1&&current.state.session12.closures[0].completed===1&&current.state.session12.closures[0].total===6),'partial_original_closure');
   await logout();await login('lostworkout'+(index+1));await journey();await open();checkpoint='lost_commit';mode='lost_commit';await confirm.click();await settle();ok(await confirm.isDisabled()&&(await page.locator('[data-finish-status]').textContent())===P.finishWords.uncertain[Number(lang)],'lost_reply_not_false_completion');const original=posts.at(-1),count=posts.length;await close();await open();ok(await confirm.isDisabled(),'unknown_reopen_no_new_request');await close();await page.locator('#message button').click();await page.waitForFunction(()=>!busy&&current?.state.session12?.status==='finished');ok(posts.length===count+1&&JSON.stringify(posts.at(-1))===JSON.stringify(original),'manual_exact_request_retry');ok(await page.evaluate(()=>current.state.session12.closures.length)===1,'lost_reply_retry_no_duplicate_closure');
   await logout();await login('unreadworkout'+(index+1));await journey();await open();checkpoint='commit_read_failed';mode='unread';await confirm.click();await settle();ok(await confirm.isDisabled()&&(await page.locator('[data-finish-status]').textContent())===P.finishWords.committed_unread[Number(lang)],'missing_readback_not_completion');const postCount=posts.length;await close();await page.locator('#connection-check').click();await page.waitForFunction(()=>!busy&&current?.state.session12?.status==='finished');ok(posts.length===postCount,'explicit_readback_no_second_write');
   await logout();await login('emptyworkout'+(index+1));await journey();await open();checkpoint='empty_saved_state';ok(await confirm.isDisabled()&&(await dialog.textContent()).includes(P.finishWords.empty[Number(lang)]),'empty_cannot_finish');await close();ok(await page.locator('[name=reps0]').inputValue()==='','empty_not_coerced_to_zero');
   if(index===0){
    checkpoint='regression_existing_history';await logout();await login('workout1');await journey();await page.locator('[data-history-revision]').last().click();await page.locator('#registration-history-dialog').waitFor();await page.keyboard.press('Escape');ok(await page.locator('#registration-history-dialog').isVisible()===false,'history_still_read_only');
    const primary=await page.evaluate(()=>views.find(v=>!v.capabilities.registration12).workspace);await page.locator('#workspace').selectOption(primary);await page.locator('#tab-account').click();const prior=posts.length;await page.locator('[data-action=revoke]').click();await page.locator('[data-consent-cancel]').click();ok(posts.length===prior,'consent_cancel_no_write');await page.locator('#tab-nutrition').click();await page.locator('[data-meal-moment=begin]').click();await page.locator('[data-meal-moment=cancel]').click();ok(posts.length===prior,'meal_cancel_no_write');
    await logout();await login('trainer');ok(await page.evaluate(()=>views.every(v=>!v.capabilities.journey12)),'trainer_no_member_journey');ok(await finish.count()===0,'trainer_no_finish_control');await page.locator('#client-search').fill('unknown-workspace');ok(await page.locator('#client-results [data-workspace]').count()===0,'existing_trainer_filter');
   }
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>!['record','finish_workout','finish_day'].includes(p.request.action)),'no_21_dispatch');
  }catch(error){error.diagnostic={checkpoint,language:lang,theme,width,reads,actionCount:posts.length,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,capture_secondary:captureProblem(error),state:await page.evaluate(()=>({busy,authInFlight,tab,dialog:!!document.querySelector('#workout-finish-dialog'),status:current?.state?.session12?.status,pending:!!pendingRequest})).catch(()=>null)};try{await screenshot('failure');}catch(_){error.diagnostic.capture_failed=true;}throw error;
  }finally{if(releaseReject)releaseReject();await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,combinations,screenshots:images,actual_database_auth:false,scope:'actual UI, synthetic HTTP/Auth, unchanged workout12 transitions in process memory; not durable backend integration'};
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4],process.argv[5],{firstOnly:process.argv[6]==='--first'}).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'workout_finish_ui',error_class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic,raw_error_omitted:true}));process.exitCode=1;});
