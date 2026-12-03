'use strict';
// Main executes the UI against meal_moment_preview --profile=consent. No real Auth/DB.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {COMBOS,captureStable,captureProblem}=require('./trainer_directory_browser.cjs'),A=require('./account_center.js');
async function run(url,playwright,output,channel='msedge',{firstOnly=false}={}){
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==url||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0,regressionChecks=0;
 const ok=(v,name)=>{assert.ok(v,name);checks++;},combinations=firstOnly?COMBOS.slice(0,1):COMBOS;
 try{for(const [index,[lang,theme,width]] of combinations.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let checkpoint='bootstrap',mode='normal',failRead=false,reads=0,releaseReject,holdReady,fixtureChanges=0;const posts=[],errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/today'){reads++;if(failRead){failRead=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'server_unavailable'})});}}
   if(target.pathname==='/api/action'){
    const body=request.postDataJSON();posts.push(body);
    if(mode==='hold_reject'){await new Promise(resolve=>{releaseReject=resolve;holdReady();});return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
    if(mode==='auth'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
    if(mode==='lost_commit'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_commit_before_lost_reply');return route.abort('failed');}
    if(mode==='unread'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_commit_before_failed_read');failRead=true;return route.fulfill({response});}
    if(mode==='recovery_conflict'&&body.request.action==='recovery'){
     mode='normal';const independent=structuredClone(body);independent.request_id=crypto.randomUUID();independent.request.data.value=9;
     const changed=await route.fetch({postData:JSON.stringify(independent)});assert.equal(changed.status(),200,'controlled_fixture_source_change');fixtureChanges++;
    }
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),presentation=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{checkpoint='login_'+name;await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await presentation();};
  const logout=async()=>{checkpoint='logout';await settle();await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settle();};
  const dialog=page.locator('#consent-review-dialog'),confirm=page.locator('[data-consent-confirm]'),cancel=page.locator('[data-consent-cancel]');
  const account=async()=>{const before=posts.length;await page.locator('#tab-account').click();if(await page.locator('#navigation-review-dialog').count()){await page.locator('[data-navigation-leave]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});}await page.waitForFunction(()=>tab==='account');ok(posts.length===before,'account_navigation_no_write');};
  const open=async()=>{await page.locator('[data-action=revoke]').click();await dialog.waitFor({state:'visible'});};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
  const screenshot=async suffix=>{if(!output)return;fs.mkdirSync(output,{recursive:true});const file=path.join(output,`consent-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const layout=async label=>{
   checkpoint='layout_'+label;
   const geometry=await dialog.evaluate(async e=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))),rect=n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    e.scrollTop=0;await frame();const box=rect(e),title=rect(e.querySelector('#consent-review-title')),labels=[...e.querySelectorAll('dt')].map(n=>{
     const r=rect(n),range=document.createRange();range.selectNodeContents(n);const lines=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
     return {...r,lines:lines.length,text:n.textContent};
    }),values=[...e.querySelectorAll('dd')].map(rect);
    const buttons=[];for(const button of e.querySelectorAll('button')){button.scrollIntoView({block:'nearest',inline:'nearest'});await frame();buttons.push({button:rect(button),box:rect(e)});}
    e.scrollTop=0;await frame();return {box,title,labels,values,buttons,viewport:{width:innerWidth,height:innerHeight},noOverflow:e.scrollWidth<=e.clientWidth};
   });
   ok(geometry.box.top>=-1&&geometry.box.bottom<=geometry.viewport.height+1&&geometry.box.left>=-1&&geometry.box.right<=geometry.viewport.width+1,label+'_dialog_inside_viewport');
   ok(geometry.title.top>=geometry.box.top&&geometry.title.bottom<=geometry.box.bottom,label+'_heading_visible_at_scroll_top');
   ok(geometry.labels.length===2&&geometry.labels.every(r=>r.width>=60&&r.lines===1),label+'_labels_not_letter_stacked');
   ok(geometry.noOverflow&&geometry.values.every(r=>r.left>=geometry.box.left&&r.right<=geometry.box.right+1),label+'_uuid_within_dialog');
   ok(geometry.buttons.length===2&&geometry.buttons.every(r=>r.button.top>=r.box.top&&r.button.bottom<=r.box.bottom+1),label+'_buttons_reachable_by_scroll');
  };
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('consent'+(index+1));
   checkpoint='cancel_preserves_input';await page.locator('#tab-intake').click();const input=page.locator('[name=minutes]');await input.fill('41');const startPosts=posts.length,startReads=reads;
   await open();ok(await page.locator('#consent-review-title').evaluate(e=>e===document.activeElement),'dialog_heading_focus');ok((await dialog.textContent()).includes(A.withdrawWords.scope[Number(lang)]),'localized_workspace_scope');
   await close();ok(await input.inputValue()==='41','cancel_preserves_exact_input');ok(await page.locator('[data-action=revoke]').evaluate(e=>e===document.activeElement),'cancel_restores_trigger');
   await open();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(await input.inputValue()==='41','escape_preserves_input');ok(posts.length===startPosts&&reads===startReads,'opening_closing_no_requests');
   checkpoint='account_confirmation';await account();await open();let returned=false;
   for(let i=0;i<8;i++){await page.keyboard.press('Tab');const focus=await dialog.evaluate(e=>({document:document.hasFocus(),inside:e.contains(document.activeElement),body:document.activeElement===document.body}));ok(focus.document?focus.inside:focus.body,'modal_excludes_underlying_app_focus');if(i>=3&&focus.document&&focus.inside)returned=true;}
   ok(returned,'keyboard_returns_from_browser_chrome');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'responsive_width');await layout('review');await screenshot('review');
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth),'zoom200_dialog_width');await layout('zoom200');await screenshot('zoom200');await page.evaluate(()=>document.body.style.zoom='1');}
   checkpoint='pending_and_rejected';const arrival=new Promise(resolve=>{holdReady=resolve;});mode='hold_reject';await confirm.click();await arrival;
   ok(await confirm.isDisabled()&&await cancel.isDisabled(),'pending_controls_disabled');await page.keyboard.press('Escape');ok(await dialog.isVisible(),'pending_escape_cannot_hide_active_request');releaseReject();releaseReject=null;await settle();
   ok((await page.locator('[data-consent-status]').textContent())===A.withdrawWords.rejected[Number(lang)],'confirmed_rejection_not_revoked');ok(await confirm.isEnabled(),'explicit_retry_after_rejection');
   checkpoint='expired_session';mode='auth';await confirm.click();await page.locator('#login').waitFor({state:'visible'});await settle();ok(await dialog.count()===0&&await page.locator('#content').textContent()==='','expired_session_clears_private_review');
   await login('consent'+(index+1));await account();const before=await page.evaluate(()=>({version:current.version,history:structuredClone(current.state.history),records:structuredClone(current.state.records)}));await open();
   checkpoint='confirmed_withdrawal';await confirm.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>!busy&&current?.state.consent===false);await dialog.waitFor({state:'detached'});await presentation();
   ok(await page.evaluate(()=>current.version)===before.version+1,'confirmed_new_version');ok(await page.locator('[data-action=revoke]').count()===0,'no_reactivation_or_second_withdrawal');
   ok(JSON.stringify(await page.evaluate(()=>current.state.history))===JSON.stringify(before.history),'history_unchanged');ok(JSON.stringify(await page.evaluate(()=>current.state.records))===JSON.stringify(before.records),'records_unchanged');await page.locator('#tab-history').click();ok(await page.locator('#app').isVisible(),'retained_history_readable');
   await logout();await login('uncertain'+(index+1));await account();await open();checkpoint='lost_response';mode='lost_commit';await confirm.click();await settle();
   ok(await confirm.isDisabled()&&(await page.locator('[data-consent-status]').textContent())===A.withdrawWords.uncertain[Number(lang)],'lost_response_not_confirmed');const original=posts.at(-1),count=posts.length;await close();
   await open();ok(await confirm.isDisabled(),'reopened_unknown_does_not_issue_new_request');await close();await page.locator('#message button').click();await page.waitForFunction(()=>!busy&&current?.state.consent===false);
   ok(posts.length===count+1&&JSON.stringify(posts.at(-1))===JSON.stringify(original),'same_request_retry_only');ok(await page.evaluate(()=>current.version)===original.version+1,'retry_does_not_create_new_version');
   await logout();await login('unread'+(index+1));await account();await open();checkpoint='confirmed_but_unread';mode='unread';await confirm.click();await settle();
   ok(await confirm.isDisabled()&&(await page.locator('[data-consent-status]').textContent())===A.withdrawWords.committed_unread[Number(lang)],'missing_readback_not_claimed_withdrawn');const committedCount=posts.length;await close();await page.locator('#connection-check').click();await page.waitForFunction(()=>!busy&&current?.state.consent===false);ok(posts.length===committedCount,'readback_recovery_no_write');
   // One small combined route, not five repeated complete browser suites.
   if(index===0){
    const beforeRegression=checks;await logout();await login('combined');checkpoint='regression_connection';const readBefore=reads,postBefore=posts.length;await page.locator('#connection-check').click();await settle();ok(reads>readBefore&&posts.length===postBefore,'regression_read_only_connection_check');
    checkpoint='regression_meal';await page.locator('#tab-nutrition').click();await page.locator('[data-meal-moment=begin]').click();await page.locator('#meal-moment-choice').selectOption('20:00');await page.locator('[data-meal-moment=check]').click();await page.locator('[data-meal-moment=cancel]').click();ok(posts.length===postBefore,'regression_meal_review_cancel_no_write');
    checkpoint='regression_history';const historical=await page.evaluate(()=>views.find(v=>v.capabilities.registration12).workspace);await page.locator('#workspace').selectOption(historical);await page.locator('[name=load0]').fill('73');await page.locator('[data-history-revision="1"]').click();await page.locator('#registration-history-dialog').waitFor();await page.keyboard.press('Escape');await page.locator('#registration-history-dialog').waitFor({state:'hidden'});ok(await page.locator('[name=load0]').inputValue()==='73','regression_history_preserves_input');
    const primary=await page.evaluate(()=>views.find(v=>!v.capabilities.registration12).workspace);await page.locator('#workspace').selectOption(primary);await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-leave]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});ok(await page.evaluate(()=>current.workspace)===primary,'explicit_workspace_change_after_history_input_check');await page.locator('#tab-recovery').click();const form=page.locator('[data-recovery]').last();await form.locator('[name=value]').fill('7');mode='recovery_conflict';checkpoint='regression_draft';await form.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await page.locator('[data-recovery-send]').click();await page.locator('[data-queue-review]').waitFor();await settle();await page.waitForFunction(()=>!busy&&!authInFlight);if(await page.locator('#recovery-review-dialog').count())await page.locator('[data-recovery-cancel]').click();
    const stored=()=>page.evaluate(async()=>{const e=await FMZDraftQueue.get(current.actor,current.workspace);return e?{hash:e.hash,request_id:e.payload.request_id}:null;});const oldDraft=await stored();ok(!!oldDraft,'regression_real_indexeddb_original');await page.locator('[data-queue-review]').click();await page.locator('[data-queue-comparison]').waitFor();await page.locator('[data-queue-review-cancel]').click();await page.locator('[data-queue-comparison]').waitFor({state:'detached'});await settle();ok(JSON.stringify(await stored())===JSON.stringify(oldDraft),'regression_draft_review_cancel_keeps_original');
    checkpoint='withdraw_with_retained_draft';await account();await open();await confirm.click();await page.waitForFunction(()=>!busy&&current?.state.consent===false);ok(JSON.stringify(await stored())===JSON.stringify(oldDraft),'withdrawal_does_not_delete_indexeddb_draft');await page.locator('[data-queue-submit]').waitFor();ok(await page.locator('[data-queue-submit]').isDisabled(),'withdrawn_draft_cannot_submit');
    await logout();await login('trainer');checkpoint='regression_trainer';const trainerPosts=posts.length;await page.locator('#client-search').fill('no-such-workspace');ok(await page.locator('#client-results [data-workspace]').count()===0&&posts.length===trainerPosts,'trainer_search_empty_result_no_action');await page.locator('[data-client-clear]').click();ok(await page.locator('#client-search').inputValue()===''&&await page.locator('#client-results [data-workspace]').count()>0,'regression_trainer_clear_filter');await account();ok(await page.locator('[data-action=revoke]').count()===0,'trainer_cannot_withdraw_member_consent');regressionChecks=checks-beforeRegression;
   }
   ok(errors.length===0,'no_page_exception');ok(fixtureChanges===(index===0?1:0),'only_declared_fixture_source_change');
  }catch(error){error.diagnostic={checkpoint,language:lang,theme,width,reads,actionCount:posts.length,actions:posts.map(p=>p.request.action),mode,fixtureChanges,pageErrors:errors,capture_secondary:captureProblem(error),state:await page.evaluate(()=>({busy,authInFlight,tab,dialog:!!document.querySelector('#consent-review-dialog'),consent:current?.state?.consent,hasPending:!!pendingRequest})).catch(()=>null)};try{await screenshot('failure');}catch(_){error.diagnostic.capture_failed=true;}throw error;
  }finally{if(releaseReject)releaseReject();await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,regression_checks_included:regressionChecks,combinations,screenshots:images,actual_database_auth:false,scope:'actual UI and IndexedDB; synthetic HTTP/Auth and process-memory domain; one explicitly advanced fixture source, no backend proof'};
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4],process.argv[5],{firstOnly:process.argv[6]==='--first'}).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'consent_review_ui',error_class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic,raw_error_omitted:true}));process.exitCode=1;});
