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
// Existing cohesion UI, synthetic HTTP/Auth and process memory only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,channel='msedge'){
 const u=new URL(url);if(u.origin!==url||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(const [index,[lang,theme,width]] of COMBOS.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let checkpoint='bootstrap',mode='normal',tamper=false,tampered=0;const posts=[],errors=[];page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/action'){
    posts.push(request.postDataJSON());
    if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
    if(mode==='expired'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
    if(mode==='lost'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'synthetic_commit_before_lost_reply');return route.abort('failed');}
    if(mode==='bad_readback'){mode='normal';tamper=true;}
   }
   if(target.pathname==='/api/today'&&tamper){tamper=false;const response=await route.fetch(),body=await response.json();const v=body.views.find(v=>v.state.review?.kind==='nutrition_item');assert.ok(v,'fixture_offer_exists');v.state.review.target.nutrition.meals[0].items[0].foodVersion+=1;tampered++;return route.fulfill({response,json:body});}
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),presentation=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await presentation();};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const form=page.locator('[data-portion="0:0"]'),other=page.locator('[data-portion="0:1"]'),dialog=page.locator('#nutrition-plan-review-dialog'),send=page.locator('[data-nutrition-plan-send]'),cancel=page.locator('[data-nutrition-plan-cancel]');
  const open=async()=>{await form.locator('button').click();await dialog.waitFor();};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
  const changed=async()=>{await page.locator('#tab-nutrition').click();const old=await form.locator('[name=grams]').inputValue();await form.locator('[name=food]').selectOption('potato');ok(await form.locator('[name=grams]').inputValue()===old,'food_choice_does_not_change_grams');await form.locator('[name=grams]').fill('250');};
  const action=async(selector,expected)=>{
   const count=posts.length,before=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history)}));
   let target=page.locator(selector),restoreVersion=null,restoreDialog=null;
   if(expected==='restore'){
    restoreVersion=Number(await target.getAttribute('data-version'));await target.click();restoreDialog=page.locator('#restore-review-dialog');await restoreDialog.waitFor();
    ok(posts.length===count,'restore_review_zero_posts');
    ok(await page.evaluate(b=>current.actor===b.actor&&current.workspace===b.workspace&&current.version===b.version&&JSON.stringify(current.state.active)===b.active&&JSON.stringify(current.state.history)===b.history,before),'restore_review_preserves_state');
    target=restoreDialog.locator('[data-restore-send]');ok(await target.isEnabled(),'restore_explicit_send_available');
   }
   const result=expected==='apply'?await sendReviewedApply(page,target,ok):(await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),target.click()]))[0];
   ok(result.status()===200,'success_'+expected);await page.waitForFunction(b=>!busy&&!authInFlight&&current.actor===b.actor&&current.workspace===b.workspace&&current.version===b.version+1,before);
   ok(posts.length===count+1&&posts.at(-1).request.action===expected,'single_explicit_'+expected);
   if(restoreDialog){
    const ack=await result.json(),payload=result.request().postDataJSON();
    ok(ack.version===before.version+1&&payload.version===before.version&&payload.workspace===before.workspace&&payload.request.data.version===restoreVersion,'restore_exact_request_ack');
    await restoreDialog.waitFor({state:'detached'});
    ok(await page.evaluate(({b,v})=>JSON.stringify(current.state.active)===b.active&&JSON.stringify(current.state.history)===b.history&&current.state.review.kind==='restore'&&current.state.review.restores===v&&current.state.review.member===false&&current.state.review.trainer===false,{b:before,v:restoreVersion}),'restore_matching_unapplied_proposal');
   }
  };
  const total=async(selector,expected)=>{for(const key of ['energy','protein','carb','fat']){const field=page.locator(`${selector} > p > [data-nutrition-total="${key}"]`);ok(Number(await field.getAttribute('data-value'))===expected[key],'source_exact_'+selector+'_'+key);ok((await field.textContent()).trim().length>0,'visible_'+key);}};
  const capture=async suffix=>{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`nutrition-plan-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('intake'+(index+1));await page.locator('#tab-nutrition').click();
   const original=await page.evaluate(()=>({active:structuredClone(current.state.active),history:structuredClone(current.state.history),records:structuredClone(current.state.records),version:current.version}));
   checkpoint='active_plan';await total('[data-nutrition-plan-active]',original.active.nutrition.total);ok(await page.locator('[data-nutrition-plan-pending]').count()===0,'no_pending_plan_before_edit');ok(Number(await page.locator('[data-nutrition-plan-active] [data-nutrition-difference=energy]').getAttribute('data-value'))===original.active.nutrition.difference.energy,'signed_existing_target_difference_preserved');ok(Number(await page.locator('[data-nutrition-plan-active] [data-nutrition-item-total=energy]').first().getAttribute('data-value'))===original.active.nutrition.meals[0].items[0].nutrients.energy,'individual_product_values_preserved');
   checkpoint='cancel_and_input';await changed();await form.scrollIntoViewIfNeeded();const geometry=await form.evaluate(f=>{const r=s=>{const x=f.querySelector(s).getBoundingClientRect();return {width:x.width,height:x.height,top:x.top,bottom:x.bottom};};return {food:r('[name=food]'),grams:r('[name=grams]'),button:r('button')};});ok(geometry.food.width>=140&&geometry.grams.width>=80,'readable_product_and_grams');ok(geometry.food.height>=44&&geometry.grams.height>=44&&geometry.button.height>=44,'touch_targets');if(width<600)ok(geometry.button.top>=geometry.food.bottom,'mobile_button_on_separate_row');if(index<2){fs.mkdirSync(output,{recursive:true});const editor=path.join(output,`nutrition-plan-${lang}-${theme}-${width}-editor.png`);await page.screenshot({path:editor,fullPage:false});images.push(editor);}const start=posts.length;await open();ok(await dialog.locator('h2').evaluate(e=>e===document.activeElement),'dialog_heading_focus');if(index<2){fs.mkdirSync(output,{recursive:true});const modal=path.join(output,`nutrition-plan-${lang}-${theme}-${width}-review.png`);await page.screenshot({path:modal,fullPage:false});images.push(modal);}await close();ok(await form.locator('[name=food]').inputValue()==='potato'&&await form.locator('[name=grams]').inputValue()==='250'&&posts.length===start,'cancel_preserves_inputs_no_write');
   await form.locator('[name=grams]').fill('251');await form.locator('button').click();ok(await dialog.count()===0&&posts.length===start,'invalid_step_cannot_send');await form.locator('[name=grams]').fill('250');
   const otherValue=await other.locator('[name=grams]').inputValue();await other.locator('[name=grams]').fill(String(Number(otherValue)+25));await open();ok(await send.isDisabled(),'other_dirty_input_requires_explicit_choice');await close();ok(await other.locator('[name=grams]').inputValue()===String(Number(otherValue)+25),'other_input_kept_after_cancel');await other.locator('[name=grams]').fill(otherValue);
   checkpoint='known_reject';mode='reject';await open();const failed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await send.click();ok((await failed).status()===409,'known_conflict');await settle();ok(await form.locator('[name=food]').inputValue()==='potato'&&await form.locator('[name=grams]').inputValue()==='250','rejection_keeps_input');await close();
   checkpoint='proposal_only';await open();await action('[data-nutrition-plan-send]','edit');await dialog.waitFor({state:'detached'});const proposed=await page.evaluate(()=>({target:structuredClone(current.state.review.target),kind:current.state.review.kind,active:current.state.active,history:current.state.history,records:current.state.records}));
   ok(proposed.kind==='nutrition_item','existing_edit_kind');ok(JSON.stringify(proposed.active)===JSON.stringify(original.active)&&JSON.stringify(proposed.history)===JSON.stringify(original.history)&&JSON.stringify(proposed.records)===JSON.stringify(original.records),'proposal_preserves_plan_history_records');ok(proposed.target.nutrition.meals[0].items[0].food==='potato'&&proposed.target.nutrition.meals[0].items[0].foodVersion===1&&proposed.target.nutrition.meals[0].items[0].grams===250,'exact_product_version_and_portion');
   await total('[data-nutrition-plan-active]',original.active.nutrition.total);await total('[data-nutrition-plan-pending]',proposed.target.nutrition.total);ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_scroll');await capture('pending');
   await page.locator('#tab-review').click();ok(await page.locator('[data-action=approve]').count()===0,'route_b_no_trainer');await page.locator('[data-action=confirm]').focus();ok(await page.locator('[data-action=confirm]').evaluate(e=>e===document.activeElement),'keyboard_confirmation');await action('[data-action=confirm]','confirm');ok(await page.evaluate(v=>JSON.stringify(current.state.active)===JSON.stringify(v),original.active),'confirmation_not_application');await action('[data-action=apply]','apply');
   const applied=await page.evaluate(()=>({active:structuredClone(current.state.active),history:structuredClone(current.state.history)}));ok(applied.active.version===original.active.version+1&&JSON.stringify(applied.active.nutrition)===JSON.stringify(proposed.target.nutrition),'applied_exact_proposal_new_version');
   checkpoint='refresh_and_restore';await page.reload();await page.locator('#app').waitFor();await settle();await presentation();ok(await page.evaluate(()=>current.state.active.version)===applied.active.version,'refresh_same_memory');await logout();await login('intake'+(index+1));ok(await page.evaluate(()=>current.state.active.version)===applied.active.version,'relogin_same_memory');
   await page.locator('#tab-history').click();await action(`[data-action=restore][data-version="${original.active.version}"]`,'restore');await page.locator('#tab-review').click();ok(await page.evaluate(v=>JSON.stringify(current.state.active)===JSON.stringify(v),applied.active),'restore_proposal_not_application');await action('[data-action=confirm]','confirm');ok(await page.evaluate(v=>JSON.stringify(current.state.active)===JSON.stringify(v),applied.active),'restore_confirmation_not_application');await action('[data-action=apply]','apply');ok(await page.evaluate(v=>current.state.active.version===v+1,applied.active.version),'restore_creates_new_version');ok(await page.evaluate(n=>current.state.history.length===n+1,applied.history.length),'restore_adds_one_history');ok(await page.evaluate(v=>current.state.history.at(-1).restores===v,original.active.version),'restore_binds_original_version');ok(await page.evaluate(v=>JSON.stringify(current.state.active.nutrition)===JSON.stringify(v),original.active.nutrition),'restore_exact_nutrition');ok(await page.evaluate(h=>JSON.stringify(current.state.history.slice(0,h.length))===JSON.stringify(h),applied.history),'all_history_retained');
   await logout();await login('next'+(index+1));await changed();checkpoint='bad_readback';const beforeBad=await page.evaluate(()=>JSON.stringify(current.state));mode='bad_readback';await open();const badResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await send.click();ok((await badResponse).status()===200,'bad_readback_post_succeeded');await settle();ok(tampered===1,'exactly_one_tampered_readback');ok(await page.locator('[data-nutrition-plan-feedback]').textContent()===await page.evaluate(()=>FMZPanels.nutritionPlanWords.unverified[language]),'readback_failure_visible');ok(await page.evaluate(()=>JSON.stringify(current.state))===beforeBad,'bad_readback_not_adopted');ok(await form.locator('[name=grams]').inputValue()==='250','bad_readback_keeps_input');await close();await logout();
   await login('lostintake'+(index+1));await changed();checkpoint='lost_response';mode='lost';await open();await send.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const pending=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();await open();ok(await send.isDisabled(),'uncertain_request_blocks_new_proposal');await close();const retryCount=posts.length,retryBefore=await page.evaluate(()=>({active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history)})),retryResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await page.locator('#message button').click();ok((await retryResponse).status()===200,'retry_successful_response');await page.waitForFunction(()=>!busy&&!pendingRequest);ok(posts.length===retryCount+1,'exactly_one_retry');ok(await page.evaluate(v=>JSON.stringify(current.state.active)===v.active&&JSON.stringify(current.state.history)===v.history,retryBefore),'retry_preserves_active_history');ok(await page.evaluate(()=>current.state.review.kind==='nutrition_item'&&current.state.review.target.nutrition.meals[0].items[0].food==='potato'&&current.state.review.target.nutrition.meals[0].items[0].foodVersion===1&&current.state.review.target.nutrition.meals[0].items[0].grams===250),'retry_reads_exact_proposal');ok(JSON.stringify(posts.at(-1))===pending,'retry_exact_original_request');ok(await page.evaluate(()=>current.state.active.version)===1,'retry_does_not_apply');await logout();
   await login('unreadnotice'+(index+1));await changed();checkpoint='expired_session';mode='expired';await open();await send.click();await page.locator('#login').waitFor();await settle();ok(await page.locator('#content').textContent()===''&&await dialog.count()===0,'session_loss_clears_private_editor');
   if(index===0){await login('routea');await page.locator('#tab-nutrition').click();ok(await page.locator('[data-portion]').count()===0,'route_a_no_member_nutrition_edit');await logout();await login('trainer');ok(await page.locator('#tab-nutrition').count()===0,'trainer_no_private_nutrition_access');}
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>['edit','confirm','apply','restore'].includes(p.request.action)),'only_existing_explicit_actions');
  }catch(e){e.diagnostic={checkpoint,lang,theme,width,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,state:await page.evaluate(()=>({busy,authInFlight,tab,hasCurrent:!!current,dialog:!!document.querySelector('#nutrition-plan-review-dialog')})).catch(()=>null)};throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS,images,synthetic_http_auth:true,database:false,durable:false,hosted:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',class:e.name,check:/^[a-z0-9_]+$/.test(e.message)?e.message:'browser_operation',diagnostic:e.diagnostic}));process.exitCode=1;});
