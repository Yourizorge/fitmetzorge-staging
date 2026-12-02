'use strict';
// Main executes the real UI. The preview uses synthetic HTTP/Auth + memory only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable,captureProblem}=require('./trainer_directory_browser.cjs'),P=require('./panels.js');
async function run(url,playwright,output,channel='msedge',{firstOnly=false}={}){
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==url||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(v,name)=>{assert.ok(v,name);checks++;},combinations=firstOnly?COMBOS.slice(0,1):COMBOS;
 try{for(const [lang,theme,width] of combinations){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let mode='normal',failRead=false,reads=0,checkpoint='bootstrap',account='none';const posts=[],errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/today'){reads++;if(failRead){failRead=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'server_unavailable'})});}}
   if(target.pathname==='/api/action'){
    posts.push(request.postDataJSON());
    if(mode==='reject')return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'schedule'})});
    if(mode==='lost_commit'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_commit_before_lost_reply');return route.abort('failed');}
    if(mode==='unread'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'fixture_commit_before_failed_read');failRead=true;return route.fulfill({response});}
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),phase=value=>{checkpoint='phase_'+value;return page.waitForFunction(v=>!busy&&mealMoment.snapshot()?.phase===v,value);};
  const presentation=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{checkpoint='login_'+name;account=name;await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await presentation();};
  const logout=async()=>{checkpoint='logout_'+account;await settle();await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settle();};
  const nutrition=async()=>{checkpoint='nutrition_'+account;await page.locator('#tab-nutrition').click();await page.locator('#meal-moment-host').waitFor({state:'attached'});};
  const control=name=>page.locator(`[data-meal-moment="${name}"]`),choice=page.locator('#meal-moment-choice');
  const screenshot=async suffix=>{if(!output)return;fs.mkdirSync(output,{recursive:true});const file=path.join(output,`meal-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const startChoice=async()=>{checkpoint='choose_'+account;await control('begin').click();const options=await choice.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),original=await choice.inputValue(),chosen=options.find(x=>x!==original);assert.ok(chosen,'fixture_other_time');await choice.selectOption(chosen);return {original,chosen};};
  const review=async()=>{checkpoint='review_'+account;await control('check').click();await control('send').waitFor();};
  const rejectProposal=async()=>{checkpoint='reject_proposal_'+account;await page.locator('#tab-review').click();await page.locator('[data-action=reject]').click();await settle();await presentation();};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('member');await nutrition();
   const initialPosts=posts.length,initialReads=reads,initialActive=await page.evaluate(()=>structuredClone(current.state.active));
   const first=await startChoice();ok(!['13:00','19:00'].includes(first.chosen),'occupied_times_excluded');await review();
   ok((await page.locator('#meal-moment-host').textContent()).includes(P.momentWords.unchanged[Number(lang)]),'localized_before_after_boundary');
   await control('back').click();ok(await choice.inputValue()===first.chosen,'back_retains_choice');await control('cancel').click();
   ok(posts.length===initialPosts&&reads===initialReads,'edit_review_cancel_no_requests');ok(await page.evaluate(()=>mealMoment.snapshot().phase)==='cancelled','explicit_cancel_state');
   await startChoice();await page.locator('#tab-today').click();await nutrition();ok(await choice.inputValue()===first.chosen,'tab_return_retains_choice');
   await page.locator('#lang').selectOption(String((Number(lang)+1)%3));ok(await choice.inputValue()===first.chosen,'language_retains_choice');await presentation();await review();
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'responsive_comparison');await screenshot('review');
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'zoom200_no_overflow');await screenshot('zoom200');await page.evaluate(()=>document.body.style.zoom='1');}
   mode='reject';await control('send').click();await phase('failed');ok(await choice.inputValue()===first.chosen,'rejected_request_retains_choice');ok(await page.evaluate(()=>current.state.active.version)===initialActive.version,'rejected_request_no_plan_change');
   mode='normal';await review();await control('send').focus();await page.keyboard.press('Enter');await phase('success');await presentation();
   ok(await page.evaluate(()=>current.state.review.kind)==='nutrition_moment','actual_preview_domain_proposal');ok(await page.evaluate(()=>current.state.active.nutrition.meals[0].moment)===first.original,'submission_does_not_apply');
   checkpoint='separate_confirmation_and_application';await page.locator('#meal-moment-host [data-tab=review]').click();await page.locator('[data-action=apply]').click();await settle();ok(await page.evaluate(()=>current.state.active.version)===initialActive.version,'cannot_apply_before_confirmation');
   await page.locator('[data-action=confirm]').click();await settle();ok(await page.evaluate(()=>current.state.active.version)===initialActive.version,'confirmation_does_not_apply');
   await page.locator('[data-action=apply]').click();await settle();await presentation();
   ok(await page.evaluate(()=>current.state.active.nutrition.meals[0].moment)===first.chosen,'separate_application_changes_first_meal');
   ok(JSON.stringify(await page.evaluate(()=>current.state.active.nutrition.meals.slice(1)))===JSON.stringify(initialActive.nutrition.meals.slice(1)),'other_meals_unchanged');
   ok(JSON.stringify(await page.evaluate(()=>current.state.active.nutrition.total))===JSON.stringify(initialActive.nutrition.total),'nutrition_totals_unchanged');
   await nutrition();await control('cancel').click(); // release the completed UI review against the new source
   await logout();await login('member2');await nutrition();ok(await page.evaluate(()=>mealMoment.snapshot().phase)==='idle','new_account_no_retained_editor');
   const second=await startChoice();await review();mode='lost_commit';await control('send').click();await phase('unknown');
   ok(await choice.inputValue()===second.chosen&&await choice.isDisabled(),'lost_response_keeps_choice_and_blocks_new_submission');const firstLost=posts.at(-1),count=posts.length;
   checkpoint='explicit_same_request_retry';await page.locator('#message button').click();await settle();ok(posts.length===count+1&&JSON.stringify(posts.at(-1))===JSON.stringify(firstLost),'explicit_retry_same_original_payload');
   ok(await page.evaluate(()=>current.version)===firstLost.version+1,'same_id_replay_no_duplicate_version');await rejectProposal();await nutrition();await control('cancel').click();
   await startChoice();await review();mode='unread';await control('send').click();await phase('unread');const confirmedCount=posts.length;
   ok(await choice.isDisabled()&&await control('refresh').isVisible(),'confirmed_commit_failed_read_no_resubmit');checkpoint='explicit_read_after_confirmed_commit';await control('refresh').click();await settle();ok(posts.length===confirmedCount,'explicit_read_recovery_no_write');
   ok(await page.evaluate(()=>current.state.review?.kind)==='nutrition_moment','read_recovery_observes_proposal');await rejectProposal();await logout();
   for(const name of ['existing','blocked','empty']){await login(name);await nutrition();ok(await control('begin').count()===0,`${name}_no_new_editor`);await logout();}
   await login('routea');await nutrition();ok(await page.locator('.meal-moment').count()===0,'route_a_no_member_edit');await logout();
   await login('trainer');ok(await page.locator('#tab-nutrition').count()===0&&await page.locator('.meal-moment').count()===0,'trainer_no_member_edit');
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>['edit','confirm','apply','reject'].includes(p.request.action)),'no_unrelated_action');
  }catch(error){error.diagnostic={checkpoint,account,language:lang,theme,width,reads,actionCount:posts.length,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,capture_secondary:captureProblem(error),state:await page.evaluate(()=>({busy,authInFlight,tab,phase:mealMoment.snapshot()?.phase,hasPending:!!pendingRequest})).catch(()=>null)};try{await screenshot('failure');}catch(_){error.diagnostic.capture_failed=true;}throw error;
  }finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,combinations,screenshots:images,actual_database_auth:false,scope:'actual UI with synthetic HTTP/Auth and real pure domain transitions in process memory; not backend evidence'};
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4],process.argv[5],{firstOnly:process.argv[6]==='--first'}).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'meal_moment_ui',error_class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic,raw_error_omitted:true}));process.exitCode=1;});
