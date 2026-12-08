'use strict';
// Main runs this against its fresh cohesion-profile loopback fixture. No hosted calls.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,out,channel='msedge'){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),results=[],images=[];let checks=0,primary;
 const ok=(v,name)=>{assert.ok(v,name);checks++;};
 try{for(let i=0;i<12;i++){
  const lang=String(Math.floor(i/4)),theme=Math.floor(i%4/2)?'dark':'light',width=i%2?1440:390,account=i<6?'cohesion'+(i+1):'next'+(i-5);
  const ctx=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(12000);
  const errors=[],writes=[],reads=[];let mode='normal',problem,wrongView=null,wrongReadbacks=0;
  page.on('pageerror',()=>errors.push('page_exception'));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin!==url)return route.abort();
   if(u.pathname==='/api/action'&&req.method()==='POST')writes.push(req.postDataJSON());
   if(u.pathname==='/api/today'&&mode==='wrong-today'){
    const response=await route.fetch(),data=await response.json();
    if(response.ok()&&wrongView&&Array.isArray(data.views)){
     data.views=data.views.map(v=>v.workspace===wrongView.workspace?wrongView:v);wrongReadbacks++;
    }
    return route.fulfill({response,json:data});
   }
   if(u.pathname==='/api/extensions'&&req.method()==='POST'){
    const body=req.postDataJSON();if(body.operation.startsWith('nutrition_preferences_'))reads.push(body);
    if(body.operation==='nutrition_preferences_prepare'){
     if(mode==='prepare-error')return route.fulfill({status:503,contentType:'application/json',body:'{"code":"unavailable"}'});
     if(mode==='tamper'){const response=await route.fetch(),data=await response.json();if(data.ok)data.request.data.training.minutes++;return route.fulfill({response,json:data});}
    }
   }return route.continue();
  });
  const host=page.locator('#nutrition-preferences-host'),dialog=host.locator('[data-np-dialog]');
  // The component assigns input.value as a property; use value filtering rather than an attribute selector.
  const pick=async(kind,id,checked=true)=>{const n=await host.locator('[data-np-field="'+kind+'"]').evaluateAll((xs,id)=>xs.findIndex(x=>x.value===id),id);assert.ok(n>=0);await host.locator('[data-np-field="'+kind+'"]').nth(n).setChecked(checked);};
  const selected=async(kind,id)=>host.locator('[data-np-field="'+kind+'"]').evaluateAll((xs,id)=>xs.find(x=>x.value===id)?.checked===true,id);
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const settings=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{await settle();await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();};
  const ready=async()=>{await host.locator('[data-np-form]').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('[data-np-review]')?.disabled===false);};
  const review=async()=>{await host.locator('[data-np-review]').click();await dialog.waitFor({state:'visible'});};
  const choose=async()=>{await pick('favorites','rice');await pick('excluded','tofu');};
  const readState=()=>page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,training:JSON.stringify(current.state.pair.training.fixture.intake),nutrition:JSON.stringify(current.state.pair.nutrition.fixture.intake),active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),intakeHistory:JSON.stringify(current.state.intakeHistory),pairRevision:current.state.pair.revision}));
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await login(account);await page.locator('#tab-nutrition').click();await ready();
   const before=await readState();ok((await host.innerText()).includes(['Voedingsvoorkeuren','Food preferences','Lebensmittelvorlieben'][+lang]),'localized_heading');
   ok(await host.locator('[data-np-field=favorites]').count()===8,'existing_eight_foods');ok(await page.locator('#lang').inputValue()===lang&&await page.locator('#theme').inputValue()===theme,'effective_locale_theme');
   await pick('favorites','potato');await host.locator('[data-np-review]').click();await host.locator('[data-np-state=blocked]').waitFor();ok(await selected('favorites','potato')&&writes.length===0,'blocked_potato_retains_without_post');await pick('favorites','potato',false);
   const riceIndex=await host.locator('[data-np-field=favorites]').evaluateAll(xs=>xs.findIndex(x=>x.value==='rice'));await host.locator('[data-np-field=favorites]').nth(riceIndex).focus();await page.keyboard.press('Space');ok(await selected('favorites','rice'),'keyboard_selects_checkbox');
   await pick('excluded','rice');await host.locator('[data-np-review]').click();await host.locator('[data-np-state=conflict]').waitFor();ok(writes.length===0&&await selected('excluded','rice'),'conflict_retains');await pick('excluded','rice',false);await pick('excluded','tofu');
   ok(await page.evaluate(()=>navigationEdits().fields.some(n=>document.querySelector('#nutrition-preferences-host').contains(n))),'dirty_navigation_detects_named_checkboxes');
   await review();ok(writes.length===0,'review_has_no_action_write');ok(await host.locator('[data-np-status]').getAttribute('data-np-state')==='review','review_clears_loading_status');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(await selected('favorites','rice')&&await selected('excluded','tofu'),'keyboard_cancel_retains');
   ok(await host.locator('[data-np-review]').evaluate(e=>e===document.activeElement),'cancel_restores_focus');ok(await host.locator('[data-np-status]').getAttribute('data-np-state')==='review','cancel_does_not_leave_loading_status');
   const grams=page.locator('form[data-portion] [name=grams]').first(),originalGrams=await grams.inputValue();await grams.fill(String(Number(originalGrams)+1));
   await review();await host.locator('[data-np-save]').click();await host.locator('[data-np-state=failed]').waitFor();ok(writes.length===0&&await grams.inputValue()===String(Number(originalGrams)+1)&&await selected('favorites','rice'),'other_dirty_form_blocks_without_losing_either_input');await host.locator('[data-np-cancel]').click();await grams.fill(originalGrams);
   // The discovery search is an existing unnamed input, outside the generic
   // named-form dirty detector. Exercise its visible UI, without submitting it.
   const query=page.locator('#nutrition-discovery-host input[type=search]');await query.waitFor({state:'visible'});await query.fill('rice');
   await review();await host.locator('[data-np-save]').click();await host.locator('[data-np-state=failed]').waitFor();
   ok(writes.length===0&&await query.inputValue()==='rice'&&await selected('favorites','rice')&&await selected('excluded','tofu'),'discovery_query_blocks_post_and_preserves_both_drafts');
   await host.locator('[data-np-cancel]').click();await query.fill('');
   ok(await query.inputValue()===''&&await selected('favorites','rice')&&await selected('excluded','tofu'),'discovery_query_explicitly_cleared_preferences_retained');
   // Start and select an actual meal-moment alternative. This is an unsubmitted
   // local edit, not a server proposal or a programmatically assigned helper state.
   const momentControl=action=>page.locator('#meal-moment-host [data-meal-moment="'+action+'"]'),momentChoice=page.locator('#meal-moment-choice');
   await momentControl('begin').click();const originalMoment=await momentChoice.inputValue(),momentOptions=await momentChoice.locator('option').evaluateAll(xs=>xs.map(x=>x.value)),chosenMoment=momentOptions.find(x=>x!==originalMoment);
   assert.ok(chosenMoment,'existing_meal_moment_alternative');await momentChoice.selectOption(chosenMoment);
   ok(await page.evaluate(()=>navigationEdits().meal===true),'real_meal_moment_choice_marks_pending_edit');
   await review();await host.locator('[data-np-save]').click();await host.locator('[data-np-state=failed]').waitFor();
   ok(writes.length===0&&await momentChoice.inputValue()===chosenMoment&&await selected('favorites','rice')&&await selected('excluded','tofu'),'pending_meal_moment_blocks_post_and_preserves_both_drafts');
   await host.locator('[data-np-cancel]').click();await momentControl('cancel').click();
   ok(await page.evaluate(original=>!navigationEdits().meal&&mealMoment.snapshot()?.phase==='cancelled'&&mealMoment.snapshot()?.value===original,originalMoment)&&await selected('favorites','rice')&&await selected('excluded','tofu'),'meal_moment_explicitly_cancelled_preferences_retained');
   mode='prepare-error';await host.locator('[data-np-review]').click();await host.locator('[data-np-state=error]').waitFor();ok(await selected('favorites','rice')&&await selected('excluded','tofu')&&writes.length===0,'prepare_error_retains');mode='normal';
   mode='tamper';await review();await host.locator('[data-np-save]').click();await page.waitForFunction(()=>['failed','uncertain','changed'].includes(document.querySelector('[data-np-status]')?.getAttribute('data-np-state')));
   ok(writes.length===0&&await selected('favorites','rice'),'tampered_training_response_no_post_and_selection_retained');ok(JSON.stringify(await readState())===JSON.stringify(before),'negative_paths_preserve_original_state');
   mode='normal';await page.reload();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();await page.locator('#tab-nutrition').click();await ready();await choose();await review();
   const screenshot=path.join(out,'nutrition-preferences-'+lang+'-'+theme+'-'+width+'.png');fs.mkdirSync(out,{recursive:true});await page.screenshot({path:screenshot});images.push(screenshot);
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   ok(await host.locator('.np-choice,button').evaluateAll(xs=>xs.filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().height>=44)),'touch_targets');
   const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),host.locator('[data-np-save]').click()]);
   ok(response.ok(),'explicit_save_response');await settle();await ready();const after=await readState(),nutrition=JSON.parse(after.nutrition),oldNutrition=JSON.parse(before.nutrition);
   ok(writes.length===1&&writes[0].request.action==='intake'&&writes[0].workspace===before.workspace&&writes[0].version===before.version,'one_existing_intake_write');
   ok(after.version===before.version+1&&after.pairRevision===before.pairRevision+1,'exact_revision');
   ok(JSON.stringify(nutrition.favorites)==='{"status":"known","value":["rice"]}'&&JSON.stringify(nutrition.excluded)==='{"status":"known","value":["tofu"]}','exact_two_preference_cells');
   delete nutrition.favorites;delete nutrition.excluded;delete oldNutrition.favorites;delete oldNutrition.excluded;
   ok(JSON.stringify(nutrition)===JSON.stringify(oldNutrition)&&after.training===before.training&&after.active===before.active&&after.history===before.history,'other_source_active_history_unchanged');
   ok(await page.evaluate(()=>current.state.review===null&&current.state.status==='reassess'),'old_proposal_invalidated_no_auto_build');
   ok(!await page.evaluate(()=>navigationEdits().fields.some(n=>document.querySelector('#nutrition-preferences-host').contains(n))),'saved_defaults_are_clean');
   await page.reload();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();await page.locator('#tab-nutrition').click();await ready();ok(await selected('favorites','rice')&&await selected('excluded','tofu'),'refresh_preserves_saved_preferences');
   await page.locator('#logout').click();await settle();ok(await host.count()===0,'logout_clears_component');await login(account);await page.locator('#tab-nutrition').click();await ready();ok(await selected('favorites','rice')&&await selected('excluded','tofu'),'relogin_preserves_saved_preferences');
   // A real second write succeeds, but its today readback deliberately supplies
   // the previous view. The editor must survive until an explicit page reload.
   const beforeWrong=await readState();wrongView=await page.evaluate(()=>JSON.parse(JSON.stringify(current)));
   await pick('favorites','rice',false);await pick('favorites','beans');await review();
   await dialog.evaluate(d=>d.setAttribute('data-np-original-review','retained'));mode='wrong-today';
   const [wrongResponse]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),host.locator('[data-np-save]').click()]);
   ok(wrongResponse.ok(),'wrong_readback_follows_actual_successful_write');await settle();await host.locator('[data-np-state=uncertain]').waitFor();
   ok(wrongReadbacks===1&&writes.length===2,'one_write_one_wrong_readback');
   ok(await dialog.getAttribute('data-np-original-review')==='retained'&&await dialog.isVisible(),'wrong_readback_preserves_original_review');
   ok(await selected('favorites','beans')&&!await selected('favorites','rice')&&await selected('excluded','tofu'),'wrong_readback_preserves_checkbox_draft');
   ok(JSON.stringify(await readState())===JSON.stringify(beforeWrong),'wrong_readback_does_not_replace_current');
   ok(await host.locator('[data-np-save]').isDisabled()&&await host.locator('[data-np-review]').isDisabled(),'unverified_outcome_disables_resend');
   await host.locator('[data-np-save]').evaluate(el=>el.click());
   await host.locator('[data-np-form]').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
   await settle();ok(writes.length===2&&await dialog.isVisible(),'duplicate_attempts_make_no_second_post_or_clear');
   mode='normal';await page.reload();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();await page.locator('#tab-nutrition').click();await ready();
   const reconciled=await readState();ok(await dialog.count()===0&&await selected('favorites','beans')&&!await selected('favorites','rice')&&await selected('excluded','tofu'),'explicit_reload_reads_saved_source_and_replaces_review');
   ok(reconciled.version===beforeWrong.version+1&&reconciled.active===before.active&&reconciled.history===before.history&&writes.length===2,'reload_reconciles_exact_revision_without_another_write');
   await page.locator('#logout').click();await settle();await login('member2');await page.locator('#tab-nutrition').click();await ready();ok((await readState()).actor!==before.actor,'different_actor');ok(!await selected('favorites','rice')&&!await selected('favorites','beans')&&!await selected('excluded','tofu'),'other_actor_has_no_saved_choices');
   ok(reads.at(-1).workspace!==before.workspace,'requests_bound_to_new_actor_workspace');
   ok(errors.length===0,'no_page_errors');results.push({lang,theme,width,account,status:'PASS'});
  }catch(e){problem=e;try{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'nutrition-preferences-failure-'+i+'.json'),JSON.stringify({error:e.message,checks,errors}),{flag:'wx'});await page.screenshot({path:path.join(out,'nutrition-preferences-failure-'+i+'.png')});}catch{}}
  finally{try{await ctx.close();}catch(e){problem??=e;}}
  if(problem)throw problem;
 }}catch(e){primary=e;}finally{try{await browser.close();}catch(e){primary??=e;}}
 if(primary)throw primary;return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,real_backend:false,hosted:false};
}
module.exports={run};
