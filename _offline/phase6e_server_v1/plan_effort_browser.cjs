'use strict';
// UI clicks only: opening review is not an application or a POST.
async function sendReviewedApply(page,trigger,check){
 const before=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,plan:current.state.active.version,active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history)}));
 const posts=[],track=r=>{if(new URL(r.url()).pathname==='/api/action'&&r.method()==='POST')posts.push(r.postDataJSON());};
 page.on('request',track);
 try{
  await trigger.click();const dialog=page.locator('#plan-apply-review-dialog');await dialog.waitFor({state:'visible'});
  check(posts.length===0,'apply_review_opens_without_post');
  check(await page.evaluate(b=>current.actor===b.actor&&current.workspace===b.workspace&&current.version===b.version&&JSON.stringify(current.state.active)===b.active&&JSON.stringify(current.state.history)===b.history,before),'apply_review_preserves_active_history');
  const send=dialog.locator('[data-plan-apply-send]');check(await send.isEnabled(),'apply_explicit_send_available');
  const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),send.click()]);
  const payload=response.request().postDataJSON(),ack=await response.json();
  check(response.status()===200&&payload.request.action==='apply'&&JSON.stringify(payload.request.data)==='{}'&&payload.workspace===before.workspace&&payload.version===before.version,'apply_explicit_request_binding');
  check(ack.version===before.version+1&&ack.idempotent===false,'apply_exact_new_revision_ack');
  await page.waitForFunction(b=>!busy&&!authInFlight&&!pendingRequest&&current?.actor===b.actor&&current?.workspace===b.workspace&&current?.version===b.version+1,before);
  await dialog.waitFor({state:'detached'});
  check(posts.length===1,'apply_one_explicit_post');
  check(await page.evaluate(b=>current.state.active.version===b.plan+1&&JSON.stringify(current.state.history.slice(0,-1))===b.history&&current.state.history.at(-1).version===b.plan+1,before),'apply_exact_plan_and_history_readback');
  return response;
 }finally{page.off('request',track);}
}
// Existing cohesion preview; real UI, simulated HTTP/Auth and process-memory state.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,channel='msedge'){
 const u=new URL(url);if(u.origin!==url||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel});let checks=0;const images=[];
 const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(const [index,[lang,theme,width]] of COMBOS.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let checkpoint='bootstrap',reject=false;const posts=[],errors=[];page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{const r=route.request(),target=new URL(r.url());if(target.origin!==url)return route.abort();if(target.pathname==='/api/action'){posts.push(r.postDataJSON());if(reject){reject=false;return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}}return route.continue();});
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),present=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await present();};
  const submit=async(selector,action,success=true)=>{
   const count=posts.length,before=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history)}));
   let target=page.locator(selector),review=null,restoreVersion=null;
   if(action==='edit'||action==='restore'){
    if(action==='restore')restoreVersion=Number(await target.getAttribute('data-version'));
    await target.click();review=page.locator(action==='restore'?'#restore-review-dialog':'#training-edit-dialog');await review.waitFor();
    ok(posts.length===count,'review_zero_posts_'+action);
    ok(await page.evaluate(b=>current.actor===b.actor&&current.workspace===b.workspace&&current.version===b.version&&JSON.stringify(current.state.active)===b.active&&JSON.stringify(current.state.history)===b.history,before),'review_preserves_state_'+action);
    target=review.locator(action==='restore'?'[data-restore-send]':'[data-training-edit-send]');ok(await target.isEnabled(),'explicit_send_available_'+action);
   }
   const r=action==='apply'?await sendReviewedApply(page,target,ok):(await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),target.click()]))[0];
   ok(r.status()===(success?200:409),'expected_response_'+action);
   await page.waitForFunction(({b,success})=>!busy&&!authInFlight&&current.actor===b.actor&&current.workspace===b.workspace&&current.version===(success?b.version+1:b.version),{b:before,success});
   ok(posts.length===count+1&&posts.at(-1).request.action===action,'one_explicit_'+action);
   if(review){
    ok(await page.evaluate(b=>JSON.stringify(current.state.active)===b.active&&JSON.stringify(current.state.history)===b.history,before),'proposal_never_applies_'+action);
    if(success){
     const ack=await r.json(),payload=r.request().postDataJSON();ok(ack.version===before.version+1&&payload.version===before.version&&payload.workspace===before.workspace,'exact_request_ack_'+action);
     if(action==='restore')ok(payload.request.data.version===restoreVersion&&await page.evaluate(v=>current.state.review.kind==='restore'&&current.state.review.restores===v&&!current.state.review.member&&!current.state.review.trainer,restoreVersion),'restore_matching_unapproved_target');
     await review.waitFor({state:'detached'});
    }else{
     await page.waitForFunction(()=>!busy&&document.querySelector('[data-training-edit-feedback]')?.textContent===FMZTrainingEditUI.words.unverified[language]);
     await review.locator('[data-training-edit-cancel]').click();await review.waitFor({state:'detached'});
    }
   }
  };
  const effort=async(locator,rir,rpe,label)=>{ok((await locator.locator('[data-plan-effort=rir]').first().textContent()).trim()==='RIR: '+rir,label+'_rir');ok((await locator.locator('[data-plan-effort=rpe]').first().textContent()).trim()==='RPE: '+rpe,label+'_rpe');};
  // Training uses the actual editor inputs; textual effort spans belong to review/history.
  const missingTrainingEffort=async label=>{
   const form=page.locator('[data-exercise="0:0"]');
   ok(await form.count()===1,label+'_editor_present');
   ok(await page.evaluate(()=>current.state.active.training.sessions[0].exercises[0].rir===null&&current.state.active.training.sessions[0].exercises[0].rpe===null),'source_missing_'+label);
   ok(await form.locator('[name=rir]').inputValue()==='',label+'_rir');
   ok(await form.locator('[name=rpe]').inputValue()==='',label+'_rpe');
  };
  const capture=async suffix=>{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`effort-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('intake'+(index+1));
   checkpoint='original_missing';await page.locator('#tab-training').click();await missingTrainingEffort('original');
   await page.locator('#tab-intake').click();const intake=page.locator('#intake-form');await intake.locator('[name=rir]').check();await intake.locator('[name=rpe]').check();await intake.locator('button').click();await page.locator('#intake-review-dialog').waitFor();await submit('[data-intake-send]','intake');
   await page.locator('[data-action=build]').click();await page.locator('#intake-review-dialog').waitFor();await submit('[data-intake-send]','build');await page.locator('#tab-review').click();await submit('[data-action=confirm]','confirm');await submit('[data-action=apply]','apply');
   const original=await page.evaluate(()=>({active:structuredClone(current.state.active),history:structuredClone(current.state.history),actor:current.actor,workspace:current.workspace}));
   const baseline=original.active.training.sessions[0].exercises[0];ok(baseline.rir!==null&&baseline.rpe!==null,'explicit_intake_has_both_targets');
   checkpoint='edit_with_known_error';await page.locator('#tab-training').click();const form=page.locator('[data-exercise="0:0"]');await form.locator('[name=rir]').fill('0');await form.locator('[name=rpe]').fill('8');reject=true;await submit('[data-exercise="0:0"] button','edit',false);ok(await form.locator('[name=rir]').inputValue()==='0'&&await form.locator('[name=rpe]').inputValue()==='8','known_error_keeps_independent_input');ok(await page.evaluate(()=>pendingRequest===null),'known_rejection_no_uncertain_request');
   await submit('[data-exercise="0:0"] button','edit');await page.locator('#tab-review').click();checkpoint='visible_comparison';
   const old=page.locator('#content .compare > div').nth(0).locator('li').first(),next=page.locator('#content .compare > div').nth(1).locator('li').first();
   await effort(old,baseline.rir,baseline.rpe,'old_plan');await effort(next,0,8,'proposal');ok(await page.evaluate(v=>JSON.stringify(current.state.active)===JSON.stringify(v),original.active),'edit_is_not_application');
   ok(await page.locator('[data-action=approve]').count()===0,'route_b_no_hidden_trainer');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_scroll');await capture('comparison');
   await page.locator('[data-action=confirm]').focus();ok(await page.locator('[data-action=confirm]').evaluate(e=>e===document.activeElement),'confirm_keyboard_reachable');await submit('[data-action=confirm]','confirm');ok(await page.evaluate(v=>JSON.stringify(current.state.active)===JSON.stringify(v),original.active),'confirmation_is_not_application');await submit('[data-action=apply]','apply');
   const applied=await page.evaluate(()=>({active:structuredClone(current.state.active),history:structuredClone(current.state.history)}));ok(applied.active.version===original.active.version+1,'apply_creates_one_version');ok(JSON.stringify(applied.history.slice(0,original.history.length))===JSON.stringify(original.history),'old_history_exact');
   checkpoint='refresh_relogin_same_memory';await page.reload();checkpoint='refresh_app_visible';await page.locator('#app').waitFor();await settle();await present();ok(await page.evaluate(()=>current.state.active.training.sessions[0].exercises[0].rir)===0,'refresh_keeps_zero_in_same_preview_process');await page.locator('#logout').click();await page.locator('#login').waitFor();checkpoint='relogin_after_logout_settled';await login('intake'+(index+1));ok(await page.evaluate(()=>current.state.active.version)===applied.active.version,'relogin_same_process_version');
   checkpoint='restore_new_version';await page.locator('#tab-history').click();const prior=page.locator('#content article').filter({has:page.locator(`[data-action=restore][data-version="${original.active.version}"]`)});await effort(prior.locator('li').first(),baseline.rir,baseline.rpe,'historical');await submit(`[data-action=restore][data-version="${original.active.version}"]`,'restore');await page.locator('#tab-review').click();
   await effort(page.locator('#content .compare > div').nth(0).locator('li').first(),0,8,'restore_current');await effort(page.locator('#content .compare > div').nth(1).locator('li').first(),baseline.rir,baseline.rpe,'restore_target');await submit('[data-action=confirm]','confirm');await submit('[data-action=apply]','apply');
   const restored=await page.evaluate(()=>({active:current.state.active,history:current.state.history}));ok(restored.active.version===applied.active.version+1,'restore_new_version');ok(JSON.stringify(restored.active.training)===JSON.stringify(original.active.training),'restore_exact_original_effort');ok(JSON.stringify(restored.history.slice(0,applied.history.length))===JSON.stringify(applied.history),'restore_preserves_all_prior_versions');
   await page.locator('#logout').click();await page.locator('#login').waitFor();await login('next'+(index+1));ok(await page.evaluate(a=>current.actor!==a,original.actor),'different_account_identity');await page.locator('#tab-training').click();await missingTrainingEffort('other_account_unaffected');ok(await page.evaluate(()=>current.capabilities.full_day21===false),'21_stays_off');ok(errors.length===0,'no_page_errors');
  }catch(e){e.diagnostic={checkpoint,lang,theme,width,actions:posts.map(p=>p.request.action),pageErrors:errors,state:await page.evaluate(()=>({busy,authInFlight,tab,hasCurrent:!!current,loginHidden:document.querySelector('#login').hidden,appHidden:document.querySelector('#app').hidden})).catch(()=>null)};throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS,images,synthetic_http_auth:true,database:false,durable:false,hosted:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',class:e.name,check:/^[a-z0-9_]+$/.test(e.message)?e.message:'browser_operation',diagnostic:e.diagnostic}));process.exitCode=1;});
