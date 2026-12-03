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
// Opening a review is a read-only UI step, never evidence of a dispatched action.
async function openActionReview(page,trigger,dialogSelector,sendSelector,check){
 const before=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,state:JSON.stringify(current.state)}));
 let posts=0;const track=r=>{if(new URL(r.url()).pathname==='/api/action'&&r.method()==='POST')posts++;};
 page.on('request',track);
 try{
  await trigger.click();const dialog=page.locator(dialogSelector);await dialog.waitFor({state:'visible'});
  check(posts===0,'review_open_no_post_'+dialogSelector);
  check(await page.evaluate(b=>current.actor===b.actor&&current.workspace===b.workspace&&current.version===b.version&&JSON.stringify(current.state)===b.state,before),'review_open_preserves_state_'+dialogSelector);
  const send=dialog.locator(sendSelector);check(await send.isEnabled(),'review_explicit_send_available_'+dialogSelector);return send;
 }finally{page.off('request',track);}
}
const path=require('node:path');
(async()=>{let raw='';for await(const chunk of process.stdin)raw+=chunk;const c=JSON.parse(raw);
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(c.url))throw Error('loopback');
const browser=await require(c.playwright).chromium.launch({headless:true});let checks=0,stage='login';const errors=[],screenshots=[];
const ok=(v,n)=>{if(!v)throw Error(n);checks++;};
try{
 const context=await browser.newContext(),page=await context.newPage();page.on('pageerror',e=>errors.push(e.name));
 await context.route('**/*',r=>new URL(r.request().url()).origin===c.url?r.continue():r.abort());
 async function login(role='b'){await page.goto(c.url);await page.locator('#login').waitFor({state:'visible'});await page.locator('[name=email]').fill(c.accounts[role].email);await page.locator('[name=password]').fill(c.accounts[role].password);await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});}
 async function state(){return page.evaluate(()=>fetch('/api/today').then(r=>r.json()).then(j=>j.views));}
 async function click(locator){const action=await locator.getAttribute('data-action');const r=action==='apply'?await sendReviewedApply(page,locator,ok):(await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'),locator.click()]))[0];ok(r.status()===200,'saved_'+stage);await page.waitForFunction(()=>!busy);}
 async function submitQueued(){ok(await page.evaluate(()=>{const e=navigationEdits();return !e.fields.length&&!e.meal&&!e.pending;}),'reloaded_queue_has_no_unsubmitted_input');await page.locator('[data-queue-submit]').click();ok(await page.locator('#navigation-review-dialog').count()===0,'reloaded_queue_no_unexpected_guard');}
 async function logout(){const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/logout'&&r.request().method()==='POST'),page.locator('#logout').click()]);ok(r.status()===200,'logout_confirmed');await page.waitForFunction(()=>!authInFlight&&!busy);await page.locator('#login').waitFor({state:'visible'});}
 await login();let all=await state();ok(all.length===2,'one_login_two_explicit_sources');
 const main=all.find(v=>!v.capabilities.registration12),historical=all.find(v=>v.capabilities.registration12);
 ok(main.capabilities.full_day21===false&&historical.capabilities.full_day21===false,'21_off_both');
 stage='comparison_before_edit';await page.locator('[data-tab=today]').click();await click(page.locator('[data-compare]'));
 const beforeRebuild=(await state()).find(v=>v.workspace===main.workspace).state;
 stage='comparison_after_rebuild';await page.locator('[data-tab=intake]').click();await click(await openActionReview(page,page.locator('[data-action=build]'),'#intake-review-dialog','[data-intake-send]',ok));
 await page.locator('[data-tab=review]').click();await click(page.locator('[data-action=confirm]'));await click(page.locator('[data-action=apply]'));
 const rebuilt=(await state()).find(v=>v.workspace===main.workspace).state;
 ok(rebuilt.active.version===beforeRebuild.active.version+1,'rebuilt_plan_applied_separately');
 ok(rebuilt.comparison===null&&rebuilt.facts.length===0,'apply_expires_old_plan_comparison');
 ok(JSON.stringify(rebuilt.comparisonHistory)===JSON.stringify(beforeRebuild.comparisonHistory),'apply_preserves_comparison_history');
 await page.reload();await page.locator('#app').waitFor({state:'visible'});
 ok((await state()).find(v=>v.workspace===main.workspace).state.comparison===null,'applied_comparison_expiry_survives_reload');
 await page.locator('[data-tab=today]').click();await click(page.locator('[data-compare]'));
 const compared=(await state()).find(v=>v.workspace===main.workspace).state;
 ok(compared.comparison.revision===beforeRebuild.comparison.revision+1,'fresh_comparison_after_apply');
 ok(compared.facts.length===4,'current_comparison_before_edit');
 stage='accepted_plan';await page.locator('[data-tab=training]').click();ok(await page.locator('[data-exercise]').count()>0,'plan_editor_with_21_off');ok(await page.locator('[data-record]').count()===0,'no_full_day_registration');
 const form=page.locator('[data-exercise]').first();await form.locator('[name=reps]').fill('11');await click(await openActionReview(page,form.locator('button'),'#training-edit-dialog','[data-training-edit-send]',ok));
 ok((await state()).find(v=>v.workspace===main.workspace).state.active.version===compared.active.version,'edit_not_applied');
 const edited=(await state()).find(v=>v.workspace===main.workspace).state;
 ok(edited.comparison===null&&edited.facts.length===0,'edit_removes_current_facts');
 ok(JSON.stringify(edited.comparisonHistory)===JSON.stringify(compared.comparisonHistory),'edit_preserves_comparison_history');
 await page.locator('[data-tab=today]').click();ok(!/training:|nutrition:|sleep:|recovery:/.test(await page.locator('#content').innerText()),'today_has_no_stale_comparison');
 await page.locator('[data-tab=review]').click();await click(page.locator('[data-action=confirm]'));await click(page.locator('[data-action=apply]'));
 stage='nutrition';await page.locator('[data-tab=nutrition]').click();ok(await page.locator('#content').innerText().then(x=>x.includes('geen gegeten')),'planned_not_consumed');
 const portion=page.locator('[data-portion]').first();await portion.locator('[name=grams]').fill('225');await click(await openActionReview(page,portion.locator('button'),'#nutrition-plan-review-dialog','[data-nutrition-plan-send]',ok));
 await page.locator('[data-tab=review]').click();await click(page.locator('[data-action=confirm]'));await click(page.locator('[data-action=apply]'));
 stage='preferences';await page.locator('[data-tab=settings]').click();await page.locator('[name=language]').selectOption('de');await page.locator('[name=theme]').selectOption('dark');await page.locator('[name=units]').selectOption('imperial');await click(await openActionReview(page,page.locator('[data-preferences] button'),'#preferences-review-dialog','[data-preferences-confirm]',ok));
 await page.reload();await page.locator('#app').waitFor({state:'visible'});ok(await page.locator('html').getAttribute('lang')==='de','persistent_language');ok(await page.locator('body').getAttribute('data-theme')==='dark','persistent_theme');
 stage='viewport';for(const width of [390,1280])for(const language of ['0','1','2'])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);
  for(const tab of ['today','training','nutrition','intake','progress','settings']){await page.locator(`[data-tab=${tab}]`).click();ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'viewport_'+tab);}
  await page.locator('[data-tab=training]').click();const name=`composed-${width}-${language}-${theme}.png`;await page.screenshot({path:path.join(c.screenshots,name)});screenshots.push(name);
 }
 stage='large_text_keyboard';await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 for(const language of ['0','1','2'])for(const theme of ['light','dark']){
  await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);
  for(const tab of ['today','training','nutrition','intake','progress','settings']){
   await page.locator(`[data-tab=${tab}]`).click();
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'large_text_'+language+'_'+theme+'_'+tab);
  }
  await page.locator('[data-tab=today]').click();await page.locator('[data-tab=today]').press('ArrowRight');
  ok(await page.locator('[data-tab=training]').getAttribute('aria-selected')==='true','keyboard_tabs_'+language+'_'+theme);
 }
 await page.screenshot({path:path.join(c.screenshots,'composed-large-text-de-dark.png')});screenshots.push('composed-large-text-de-dark.png');
 await page.evaluate(()=>document.documentElement.style.fontSize='');
 stage='slow_connection';await page.locator('[data-tab=settings]').click();await page.locator('[name=language]').selectOption('en');
 const slowBefore=(await state()).find(v=>v.workspace===main.workspace).version;let slowRequests=0;
 await page.route('**/api/action',async route=>{slowRequests++;await new Promise(resolve=>setTimeout(resolve,600));await route.continue();});
 const slowSend=await openActionReview(page,page.locator('[data-preferences] button'),'#preferences-review-dialog','[data-preferences-confirm]',ok);
 const slowResult=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');
 await slowSend.dblclick();ok((await slowResult).status()===200,'slow_save');await page.waitForFunction(()=>!busy);
 ok(slowRequests===1,'slow_double_click_single_request');await page.unroute('**/api/action');
 ok((await state()).find(v=>v.workspace===main.workspace).version===slowBefore+1,'slow_single_durable_version');
 stage='historical';await page.locator('#workspace').selectOption(historical.workspace);ok(await page.locator('[data-registration12]').count()===1,'same_login_registration12');
 ok((await page.locator('[data-weight-display]').first().innerText()).includes('lb'),'imperial_display_visible');
 ok((await page.locator('[data-weight-display]').first().innerText()).includes('kg)'),'original_unit_preserved');
 const snapshot=JSON.stringify((await state()).find(v=>v.workspace===historical.workspace).state.snapshot);
 ok(await page.locator('[name=load0]').isDisabled(),'explicit_start_required');await click(page.locator('[data-action=start12]'));
 await page.locator('[name=load0]').fill('0');await page.locator('[name=reps0]').fill('8');await page.locator('[name=rir0]').fill('0');await page.locator('[name=rpe0]').fill('');await page.locator('[name=done0]').check();await click(page.locator('[data-registration12] button'));
 ok((await state()).find(v=>v.workspace===historical.workspace).state.session12.status==='started','save_not_finish');await page.locator('[data-action=finish12]').click();await page.locator('#workout-finish-dialog').waitFor();await click(page.locator('[data-finish-confirm]'));
 ok((await state()).find(v=>v.workspace===historical.workspace).state.session12.closures[0].completed===1,'partial_finish_facts');
 await logout();await login();await page.locator('#workspace').selectOption(historical.workspace);
 ok(await page.locator('[name=rir0]').inputValue()==='0','relogin_rir_zero');ok(await page.locator('[name=rpe0]').inputValue()==='','relogin_rpe_missing');
 ok(JSON.stringify((await state()).find(v=>v.workspace===historical.workspace).state.snapshot)===snapshot,'historical_snapshot_preserved');
 stage='durable_offline_registration';await click(page.locator('[data-action=start12]'));
 const draftBefore=(await state()).find(v=>v.workspace===historical.workspace).version;
 await page.locator('[name=rir0]').fill('2');await context.setOffline(true);
 await page.locator('[data-registration12] button').click();await page.waitForFunction(()=>!busy&&pendingRequest!==null);
 const pending=await page.evaluate(async()=>FMZDraftQueue.get(current.actor,current.workspace));
 ok(pending.payload.request.data.input.sets[0].rir===2,'offline_value_retained');
 ok(pending.payload.request.data.input.sets[0].rpe===null,'offline_null_retained');
 ok(!/password|access_token|refresh_token|csrf/.test(JSON.stringify(pending)),'draft_no_credentials');
 await context.setOffline(false);await page.reload();await page.locator('#app').waitFor({state:'visible'});await page.locator('#workspace').selectOption(historical.workspace);await page.locator('[data-queue-submit]').waitFor();
 ok((await state()).find(v=>v.workspace===historical.workspace).version===draftBefore,'offline_no_partial_write_or_autosync');
 await logout();await login();await page.locator('#workspace').selectOption(historical.workspace);await page.locator('[data-queue-submit]').waitFor();
 const duplicate=await page.evaluate(async()=>{const e=await FMZDraftQueue.get(current.actor,current.workspace);const next=await FMZDraftQueue.create(current,{...e.payload,request_id:crypto.randomUUID()});try{await FMZDraftQueue.put(next);return false;}catch(_){return true;}});
 ok(duplicate,'pending_draft_not_overwritten');const [synced]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'),submitQueued()]);ok(synced.status()===200,'saved_'+stage);await page.waitForFunction(()=>!busy);
 ok((await state()).find(v=>v.workspace===historical.workspace).version===draftBefore+1,'explicit_sync_once');
 ok(await page.evaluate(async()=>await FMZDraftQueue.get(current.actor,current.workspace)===null),'confirmed_draft_removed');
 stage='offline_conflict';await page.locator('[name=rir0]').fill('3');await context.setOffline(true);await page.locator('[data-registration12] button').click();await page.waitForFunction(()=>!busy&&pendingRequest!==null);await context.setOffline(false);
 const concurrent=await page.evaluate(async()=>{const p=structuredClone(pendingRequest);p.request_id=crypto.randomUUID();p.request.data.input.sets[0].rir=4;return fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':csrf},body:JSON.stringify(p)}).then(r=>r.status);});ok(concurrent===200,'independent_source_correction');
 await page.reload();await page.locator('#app').waitFor({state:'visible'});await page.locator('#workspace').selectOption(historical.workspace);await page.locator('[data-queue-submit]').waitFor();
 const [conflicted]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'),submitQueued()]);ok(conflicted.status()===403,'stale_queue_refused');await page.waitForFunction(()=>!busy);
 ok((await state()).find(v=>v.workspace===historical.workspace).state.registrations.at(-1).sets[0].rir===4,'correction_not_overwritten');
 await page.locator('[data-queue-discard]').click();await page.waitForFunction(()=>!busy);ok(await page.locator('#queued').isHidden(),'only_local_draft_discarded');
 stage='uncertain_commit';await page.locator('#workspace').selectOption(main.workspace);await page.locator('[data-tab=settings]').click();
 const beforeView=(await state()).find(v=>v.workspace===main.workspace),before=beforeView.version;
 const changedLanguage=beforeView.state.preferences.language==='en'?'nl':'en';
 await page.locator('[name=language]').selectOption(changedLanguage);
 await page.route('**/api/action',async route=>{await route.fetch();await route.abort();});
 const uncertainSend=await openActionReview(page,page.locator('[data-preferences] button'),'#preferences-review-dialog','[data-preferences-confirm]',ok);
 await uncertainSend.click();await page.waitForFunction(()=>!busy&&pendingRequest!==null);
 const uncertainPayload=await page.evaluate(()=>JSON.stringify(pendingRequest));
 ok((await state()).find(v=>v.workspace===main.workspace).version===before+1,'commit_before_lost_response');
 await page.unroute('**/api/action');
 await page.locator('#preferences-review-dialog [data-preferences-cancel]').click();await page.locator('#preferences-review-dialog').waitFor({state:'detached'});
 const retrySend=await openActionReview(page,page.locator('#message button'),'#preferences-review-dialog','[data-preferences-confirm]',ok);
 ok(await page.evaluate(p=>JSON.stringify(pendingRequest)===p,uncertainPayload),'retry_review_keeps_original_request');
 const [retried]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),click(retrySend)]);
 ok(JSON.stringify(retried.request().postDataJSON())===uncertainPayload,'retry_dispatch_exact_original_request');
 const retryAck=await retried.json();ok(retryAck.idempotent===true&&retryAck.version===before+1,'retry_original_ack');
 ok((await state()).find(v=>v.workspace===main.workspace).version===before+1,'same_request_no_duplicate');
 stage='server_21_boundary';const denied=await page.evaluate(async()=>{const j=await fetch('/api/today').then(r=>r.json()),v=j.views.find(v=>!v.capabilities.registration12);return fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':j.csrf},body:JSON.stringify({workspace:v.workspace,request_id:crypto.randomUUID(),version:v.version,request:{action:'finish_day',data:{}}})}).then(r=>r.status);});ok(denied===403,'21_still_server_denied');
 stage='comparison_before_intake';await page.locator('[data-tab=today]').click();await click(page.locator('[data-compare]'));
 const intakeComparison=(await state()).find(v=>v.workspace===main.workspace).state;
 ok(intakeComparison.facts.length===4,'current_comparison_before_intake');
 stage='intake_source';await page.locator('[data-tab=intake]').click();await page.locator('[name=excluded][value=squat]').check();await page.locator('[name=allergyStatus]').selectOption('missing');await click(await openActionReview(page,page.locator('#intake-form button'),'#intake-review-dialog','[data-intake-send]',ok));
 const changed=(await state()).find(v=>v.workspace===main.workspace).state;ok(changed.review===null&&changed.intakeHistory.length===2,'intake_retains_history_invalidates_review');
 ok(changed.comparison===null&&changed.facts.length===0,'intake_removes_current_facts');
 ok(JSON.stringify(changed.comparisonHistory)===JSON.stringify(intakeComparison.comparisonHistory),'intake_preserves_comparison_history');
 await page.reload();await page.locator('#app').waitFor({state:'visible'});
 ok((await state()).find(v=>v.workspace===main.workspace).state.facts.length===0,'invalidated_facts_survive_reload');
 await page.locator('[data-tab=intake]').click();
 // Regression: review===null alone used to pass without ever sending the rejected build.
 const invalidBefore=(await state()).find(v=>v.workspace===main.workspace);
 const invalidSend=await openActionReview(page,page.locator('[data-action=build]'),'#intake-review-dialog','[data-intake-send]',ok);
 const [invalidBuild]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),invalidSend.click()]);
 const invalidPayload=invalidBuild.request().postDataJSON(),invalidAck=await invalidBuild.json();
 ok(invalidBuild.status()===403&&invalidAck.code==='domain_error','unknown_allergy_exact_rejection');
 ok(invalidPayload.request.action==='build'&&JSON.stringify(invalidPayload.request.data)==='{}'&&invalidPayload.workspace===main.workspace&&invalidPayload.version===invalidBefore.version,'unknown_allergy_build_request_binding');
 await page.waitForFunction(()=>!busy&&!authInFlight);
 const invalidAfter=(await state()).find(v=>v.workspace===main.workspace);
 ok(invalidAfter.state.review===null,'unknown_allergy_no_plan');
 ok(invalidAfter.version===invalidBefore.version&&JSON.stringify(invalidAfter.state)===JSON.stringify(invalidBefore.state),'unknown_allergy_no_state_or_history_write');
 await page.locator('#intake-review-dialog [data-intake-cancel]').click();await page.locator('#intake-review-dialog').waitFor({state:'detached'});
 stage='queued_consent';await page.locator('[data-tab=recovery]').click();const recovery=page.locator('[data-recovery]').first();await recovery.locator('[name=value]').fill('420');await context.setOffline(true);await recovery.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await page.locator('[data-recovery-send]').click();await page.waitForFunction(()=>!busy&&pendingRequest!==null);await page.waitForFunction(()=>!busy&&!authInFlight);if(await page.locator('#recovery-review-dialog').count())await page.locator('[data-recovery-cancel]').click();await context.setOffline(false);
 const queuedBeforeLeave=await page.evaluate(async()=>JSON.stringify({pending:pendingRequest,queue:await FMZDraftQueue.get(current.actor,current.workspace)}));
 const navigationLeave=await openActionReview(page,page.locator('[data-tab=intake]'),'#navigation-review-dialog','[data-navigation-leave]',ok);
 await navigationLeave.click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});
 ok(await page.evaluate(async b=>JSON.stringify({pending:pendingRequest,queue:await FMZDraftQueue.get(current.actor,current.workspace)})===b,queuedBeforeLeave),'navigation_preserves_unknown_request_and_queue');
 await page.locator('[data-action=revoke]').click();await page.locator('#consent-review-dialog').waitFor();await click(page.locator('[data-consent-confirm]'));await page.locator('[data-queue-submit]').waitFor();
 ok(await page.locator('[data-queue-submit]').isDisabled(),'revocation_blocks_queued_processing');
 const revokedVersion=(await state()).find(v=>v.workspace===main.workspace).version;await page.locator('[data-queue-discard]').click();await page.waitForFunction(()=>!busy);
 ok((await state()).find(v=>v.workspace===main.workspace).version===revokedVersion,'discard_not_database_mutation');
 stage='denial';await logout();await page.locator('[name=email]').fill(c.accounts.trainer.email);await page.locator('[name=password]').fill(c.accounts.trainer.password);
 const [deniedLogin]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/login'),page.locator('#login button').click()]);
 ok(deniedLogin.status()===403,'unmapped_trainer_denied');ok(errors.length===0,'no_browser_errors');
 console.log(JSON.stringify({status:'PASS',checks,screenshots,full_day21:false,real_local_auth:true,physical_phone_test:false,hosted_calls:0}));
}catch(e){
 console.log(JSON.stringify({status:'NO_GO',stage,checks,error:e.message.slice(0,150),errors}));process.exitCode=2;
}finally{await browser.close();}
})();
