'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,first=''){
 const u=new URL(url);assert.ok(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.origin===url&&!u.username&&!u.password);
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0;const results=[],images=[],ok=(x,l)=>{assert.ok(x,l);checks++;};
 const combinations=first==='--first'?COMBOS.slice(0,1):first==='--opposite'?COMBOS.map(([l,t,w])=>[l,t,w===375?1440:375]):COMBOS;
 try{for(const [index,[lang,theme,width]]of combinations.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(12000);
  let mode='normal',tamper=false,checkpoint='start';const posts=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const req=route.request(),target=new URL(req.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/action'){
    const body=req.postDataJSON();posts.push(body);
    if(['confirm','approve','reject','block'].includes(body.request.action)){
     if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
     if(mode==='lost'||mode==='mismatch'){const selected=mode;mode='normal';const response=await route.fetch();assert.equal(response.status(),200);if(selected==='lost')return route.abort('failed');tamper=true;return route.fulfill({response});}
    }
   }
   if(target.pathname==='/api/today'&&tamper){tamper=false;const response=await route.fetch(),body=await response.json();body.views.find(v=>!v.capabilities.registration12).state.active.version+=100;return route.fulfill({response,json:body});}
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const tab=async name=>{await page.locator('#tab-'+name).click();await settle();};
  const state=()=>page.evaluate(()=>({version:current.version,active:current.state.active.version,history:current.state.history?.length,workspace:current.workspace,review:current.state.review,status:current.state.status}));
  const decision=async action=>{const before=await state();await page.locator('[data-action='+action+']').click();await page.waitForFunction(v=>!busy&&!authInFlight&&!pendingRequest&&current.version===v+1,before.version);const after=await state();ok(after.active===before.active&&after.history===before.history,'decision_never_applies_'+action);return after;};
  const apply=async()=>{const before=await state(),n=posts.length;await page.locator('[data-action=apply]').click();await page.locator('#plan-apply-review-dialog').waitFor();ok(posts.length===n,'apply_review_readonly');await page.locator('[data-plan-apply-send]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,before.version);await page.locator('#plan-apply-review-dialog').waitFor({state:'detached'});ok((await state()).active===before.active+1,'apply_creates_one_version');};
  const restore=async version=>{await tab('history');const before=await state();await page.locator('[data-action=restore][data-version="'+version+'"]').click();await page.locator('#restore-review-dialog').waitFor();await page.locator('[data-restore-send]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,before.version);await page.locator('#restore-review-dialog').waitFor({state:'detached'});await tab('review');ok((await state()).active===before.active,'restore_only_proposes');};
  const nutritionChange=async()=>{await tab('nutrition');await page.locator('[data-meal-moment=begin]').click();const choice=page.locator('#meal-moment-choice'),old=await choice.inputValue(),values=await choice.locator('option').evaluateAll(xs=>xs.map(x=>x.value));await choice.selectOption(values.find(x=>x!==old));await page.locator('[data-meal-moment=check]').click();const before=await state();await page.locator('[data-meal-moment=send]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,before.version);await tab('review');};
  const timeChange=async()=>{await tab('recovery');const form=page.locator('form[data-time]'),select=form.locator('select'),old=await select.inputValue(),values=await select.locator('option').evaluateAll(xs=>xs.map(x=>x.value));await select.selectOption(values.find(x=>x!==old));await form.locator('button').click();await page.locator('#checkin-time-review-dialog').waitFor();const before=await state();await page.locator('[data-checkin-time-send]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,before.version);await page.locator('#checkin-time-review-dialog').waitFor({state:'detached'});await tab('review');};
  try{
   await page.goto(url);await page.locator('#login').waitFor();await login('next'+(index+1));await tab('recovery');
   checkpoint='recovery_source';const form=page.locator('[data-recovery="syn19-recovery-5"]');await form.locator('[name=value]').fill('7');await form.locator('button').click();await page.locator('[data-recovery-send]').click();await page.locator('#recovery-review-dialog').waitFor({state:'detached'});await settle();await tab('review');
   ok(await page.locator('[data-decision-status]').count()===1,'review_status_visible');const base=await state();
   checkpoint='dirty_decision';
   // Existing plan editor contains a time choice; a changed value must block confirm.
   const changed=await page.evaluate(()=>{const el=document.querySelector('#content form input:not([disabled]),#content form select:not([disabled])');if(!el)return false;if(el.tagName==='SELECT'){const option=[...el.options].find(x=>x.value!==el.value);if(!option)return false;el.value=option.value;}else el.value=el.value==='1'?'2':'1';return true;});
   if(changed){const n=posts.length;await page.locator('[data-action=confirm]').click();await settle();ok(posts.length===n,'dirty_input_no_decision');await page.evaluate(()=>{for(const f of document.querySelectorAll('#content form'))f.reset();});}
   checkpoint='known_reject';mode='reject';await page.locator('[data-action=confirm]').click();await settle();ok((await state()).version===base.version&&!await page.evaluate(()=>!!pendingRequest),'known_reject_keeps_before');
   checkpoint='mismatch_then_read';mode='mismatch';await page.locator('[data-action=confirm]').click();await page.locator('[data-decision-read-again]').waitFor();await settle();ok((await state()).version===base.version&&(await state()).active===base.active,'bad_readback_not_adopted');
   const n=posts.length;await page.locator('[data-decision-read-again]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,base.version);ok(posts.length===n,'acknowledged_readback_no_second_post');
   ok(await page.locator('[data-action=confirm]').isDisabled(),'duplicate_confirmation_disabled');
   ok(await page.locator('[data-decision-phase=awaitingApply]').count()===1,'confirmed_member_is_not_asked_to_confirm_again');
   ok(await page.locator('[data-decision-status]').innerText().then(x=>x.includes(['geen trainerstap','no trainer step','kein Trainerschritt'][+lang])),'route_b_no_hidden_trainer');
   if(output){fs.mkdirSync(output,{recursive:true});await page.locator('[data-decision-status]').scrollIntoViewIfNeeded();const f=path.join(output,`decision-${lang}-${theme}-${width}.png`);await page.screenshot({path:f});images.push(f);}
   checkpoint='apply_b';await apply();const applied=await state();await page.reload();await page.locator('#app').waitFor();await settle();ok((await state()).active===applied.active,'refresh_keeps_same_process_version');
   await logout();await login('next'+(index+1));ok((await state()).active===applied.active,'relogin_keeps_same_process_version');
   checkpoint='stale_historical_source';await tab('history');const noRestore=posts.length;await page.locator('[data-action=restore][data-version="'+base.active+'"]').click();ok(await page.locator('#restore-review-dialog').count()===0&&posts.length===noRestore,'older_source_not_silently_restored');
   checkpoint='nutrition_b';await nutritionChange();await decision('confirm');await apply();
   checkpoint='restore_reject_b';await restore(applied.active);await decision('reject');ok((await state()).review===null,'rejection_removes_only_proposal');
   await restore(applied.active);await decision('confirm');await apply();ok((await state()).history===applied.history+2,'restore_preserves_prior_versions');
   checkpoint='route_a';await logout();await login('trainee'+(index+1));await tab('review');const a=await state();await decision('confirm');const noApply=posts.length;await page.locator('[data-action=apply]').click();await settle();ok(posts.length===noApply&&await page.locator('#plan-apply-review-dialog').count()===0,'route_a_waits_for_trainer');
   await logout();await login('coach'+(index+1));await tab('review');
   ok(await page.evaluate(()=>!Object.hasOwn(current.state,'recovery')&&!Object.hasOwn(current.state,'records')&&!Object.hasOwn(current.state.active,'nutrition')),'trainer_private_projection_unchanged');
   checkpoint='trainer_lost_ack';mode='lost';const trainerBefore=await state();await page.locator('[data-action=approve]').click();await page.locator('[data-decision-read-again]').waitFor();await settle();const firstPost=posts.at(-1),firstCount=posts.length;
   await page.locator('[data-decision-read-again]').click();await page.waitForFunction(v=>!busy&&!pendingRequest&&current.version===v+1,trainerBefore.version);
   ok(posts.length===firstCount+1&&JSON.stringify(posts.at(-1))===JSON.stringify(firstPost),'unknown_ack_replays_identical_request');
   await logout();await login('trainee'+(index+1));await tab('review');await apply();ok((await state()).active===a.active+1,'separate_member_application_a');
   checkpoint='checkin_a';await timeChange();await decision('confirm');await logout();await login('coach'+(index+1));await tab('review');await decision('approve');await logout();await login('trainee'+(index+1));await tab('review');await apply();
   checkpoint='restore_a';await restore(a.active+1);await decision('confirm');await logout();await login('coach'+(index+1));await tab('review');await decision('approve');
   await logout();await login('trainee'+(index+1));await tab('review');await apply();ok((await state()).active===a.active+3,'restore_a_new_version_after_both_approvals');
   checkpoint='block_a';await restore(a.active+2);await decision('confirm');await logout();await login('coach'+(index+1));await tab('review');await decision('block');
   await logout();await login('trainee'+(index+1));await tab('review');ok((await state()).review===null&&(await state()).active===a.active+3,'trainer_block_no_partial_apply');
   checkpoint='layout';ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   await page.locator('#tab-today').focus();await page.keyboard.press('Enter');await settle();ok(await page.locator('#tab-today').getAttribute('aria-selected')==='true'||await page.evaluate(()=>tab==='today'),'keyboard_navigation');
   if(output){fs.mkdirSync(output,{recursive:true});const f=path.join(output,`core-${lang}-${theme}-${width}.png`);await page.screenshot({path:f});images.push(f);}
   ok(errors.length===0,'no_page_errors');results.push({lang,theme,width,status:'PASS',writes:posts.length});
  }catch(e){if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`failure-${index}.png`)});fs.writeFileSync(path.join(output,`failure-${index}.json`),JSON.stringify({checkpoint,error:e.message,errors,checks,actions:posts.map(p=>p.request.action)}));}throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,process_memory_only:true,actual_PG_Auth:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
