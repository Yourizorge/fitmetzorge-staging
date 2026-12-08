'use strict';
// Real browser on the existing loopback candidate; HTTP/Auth/DB remain doubles.
// Main runs this against a FRESH fixture process: all twelve accounts must start
// without a selected reward zone or earned badges. No runner-side reset/seeding.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,output){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});
 const results=[],images=[];let checks=0;
 const ok=(v,label)=>{assert.ok(v,label);checks++;};
 try{for(let index=0;index<12;index++){
  const lang=String(Math.floor(index/4)),theme=Math.floor(index%4/2)?'dark':'light',width=index%2?1440:390;
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage();
  page.setDefaultTimeout(10000);const errors=[],writes=[],zoneWrites=[];
  page.on('pageerror',e=>errors.push(e.name+':'+e.message));
  page.on('request',r=>{const pathname=new URL(r.url()).pathname;if(pathname==='/api/action')writes.push(r.postDataJSON());if(pathname==='/api/extensions'&&r.method()==='POST'){const body=r.postDataJSON();if(body.operation==='rewards_zone')zoneWrites.push(body);}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const settings=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  // Logout hides the old app before its async cookie response/reset completes.
  // Drive the next login only after the actual Auth operation has settled.
  const login=async name=>{await settle();await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();};
  const cabinet=page.locator('#reward-cabinet-host');
  const readyCabinet=async()=>{
   await cabinet.waitFor({state:'visible'});
   await page.waitForFunction(()=>{const h=document.querySelector('#reward-cabinet-host');return h?.querySelector('.fmz-reward-cabinet')?.getAttribute('aria-busy')==='false'&&h.querySelector('.rc-status')?.getAttribute('data-error')==='false'&&h.querySelectorAll('.rc-badge').length===11;});
   if(!await cabinet.locator('details').evaluate(e=>e.open))await cabinet.locator('details > summary').click();
   await cabinet.locator('.rc-body').waitFor({state:'visible'});
  };
  const streak=async()=>({current:(await cabinet.locator('.rc-streak-counts dd').nth(0).innerText()).trim(),best:(await cabinet.locator('.rc-streak-counts dd').nth(1).innerText()).trim(),zone:(await cabinet.locator('.rc-streak .rc-meta').nth(0).innerText()).trim(),day:(await cabinet.locator('.rc-streak .rc-meta').nth(1).innerText()).trim()});
  const oneDay=['1 dag','1 day','1 Tag'][Number(lang)];
  const workoutCategory=cabinet.locator('.rc-category').filter({has:page.getByRole('heading',{name:['Workouts afgerond','Workouts completed','Abgeschlossene Trainings'][Number(lang)],exact:true})});
  const firstWorkout=workoutCategory.locator('.rc-badge').first();
  const mobileTrophy=async()=>{
   const previous=page.viewportSize(),image=path.join(output,`trophy-mobile-${lang}-${theme}-from-${width}.png`);let problem=null;
   try{
    await page.setViewportSize({width:390,height:900});await readyCabinet();
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'trophy_mobile_no_horizontal_overflow');
    ok(await cabinet.locator('.rc-badge').evaluateAll(cards=>cards.length===11&&cards.every(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth;})),'all_eleven_trophies_inside_mobile_width');
    fs.mkdirSync(output,{recursive:true});await cabinet.screenshot({path:image});
   }catch(e){problem=e;}
   try{await page.setViewportSize(previous);}catch(e){if(problem)errors.push('trophy_viewport_restore:'+e.message);else problem=e;}
   if(problem)throw problem;images.push(image);
  };
  try{
   const account=(index<6?'cohesion':'next')+(index%6+1);
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await login(account);
   await page.locator('#tab-today').click();await readyCabinet();
   const initialActor=await page.evaluate(()=>current.actor);
   ok(await cabinet.locator('.rc-badge[data-state=locked]').count()===11,'initial_today_eleven_locked_trophies');
   ok(await cabinet.locator('.rc-zone-form').isVisible()&&await cabinet.locator('.rc-zone-form select').inputValue()===''&&zoneWrites.length===0,'timezone_requires_explicit_choice');
   await cabinet.locator('.rc-zone-form select').selectOption('Europe/Amsterdam');await cabinet.locator('.rc-zone-form button').click();
   await page.waitForFunction(()=>document.querySelector('#reward-cabinet-host .rc-zone-form')?.hidden===true&&document.querySelectorAll('#reward-cabinet-host .rc-streak-counts dd').length===2);await readyCabinet();
   const firstDay=await streak();
   ok(firstDay.current===oneDay&&firstDay.best===oneDay&&firstDay.zone.endsWith('Europe/Amsterdam'),'explicit_amsterdam_streak_current_and_best_one');
   ok(zoneWrites.length===1&&zoneWrites[0].input.zone==='Europe/Amsterdam'&&writes.length===0,'zone_choice_uses_reward_endpoint_only');
   ok(await cabinet.locator('.rc-badge').count()===11,'zone_choice_preserves_eleven_cards');
   await cabinet.locator('.rc-reload').click();await readyCabinet();
   ok(JSON.stringify(await streak())===JSON.stringify(firstDay),'cabinet_refresh_same_day_stays_one');
   // Reload the app with its existing fixture cookie, then explicitly sign in to
   // the same account again. Neither operation creates a second calendar day.
   await page.reload();await page.locator('#app').waitFor({state:'visible'});await settle();await settings();await page.locator('#tab-today').click();await readyCabinet();
   ok(await page.evaluate(()=>current.actor)===initialActor&&JSON.stringify(await streak())===JSON.stringify(firstDay),'page_refresh_same_actor_same_day_stays_one');
   await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await login(account);await page.locator('#tab-today').click();await readyCabinet();
   ok(await page.evaluate(()=>current.actor)===initialActor&&JSON.stringify(await streak())===JSON.stringify(firstDay),'relogin_same_actor_same_day_stays_one');
   ok(zoneWrites.length===1&&await cabinet.locator('.rc-zone-form').isHidden()&&await cabinet.locator('.rc-badge[data-state=locked]').count()===11,'relogin_retains_zone_and_has_no_fabricated_badges');
   await page.locator('#tab-nutrition').click();
   const host=page.locator('#nutrition-discovery-host');await host.locator('.nutrition-discovery').waitFor();
   const query=host.locator('input[type=search]');await query.fill('potato');await host.locator('.nd-search button').click();
   await host.locator('.nd-results button').first().waitFor();ok(writes.length===0,'catalog_read_has_no_application_write');
   await host.locator('.nd-results button').first().click();await host.locator('.nd-selection select').selectOption('0:0');
   await host.locator('.nd-selection input').fill('200');await host.locator('.nd-selection-form button').click();
   const review=page.locator('#nutrition-plan-review-dialog');await review.waitFor({state:'visible'});
   ok(writes.length===0,'select_opens_existing_review_without_write');
   await review.locator('[data-nutrition-plan-cancel]').click();await review.waitFor({state:'detached'});
   ok(await page.locator('form[data-portion="0:0"] [name=food]').inputValue()==='potato','cancel_preserves_selected_unsaved_food');
   // Cancel leaves input intact; reopen and explicitly create the existing proposal.
   await page.locator('form[data-portion="0:0"] button').click();await review.waitFor({state:'visible'});
   await review.locator('[data-nutrition-plan-send]').click();await settle();
   await page.waitForFunction(()=>current.state.review?.kind==='nutrition_item');
   ok(writes.length===1&&writes[0].request.action==='edit','one_explicit_existing_edit');
   ok(await page.locator('.fmz-reward-feedback__card').isHidden(),'proposal_is_not_rewarded_as_applied');
   // New source remounts discovery, then a recoverable read error keeps query.
   await host.locator('.nutrition-discovery').waitFor();await host.locator('input[type=search]').fill('beans');
   let blocked=false;await page.route('**/api/extensions',async r=>{if(!blocked&&r.request().postDataJSON().operation==='nutrition_read'){blocked=true;await r.fulfill({status:503,body:'{}',contentType:'application/json'});}else await r.continue();});
   await host.locator('.nd-search button').click();await page.waitForFunction(()=>document.querySelector('.nd-status')?.textContent.includes('niet gelukt')||document.querySelector('.nd-status')?.textContent.includes('failed')||document.querySelector('.nd-status')?.textContent.includes('fehlgeschlagen'));
   ok(await host.locator('input[type=search]').inputValue()==='beans','read_error_keeps_query');await page.unroute('**/api/extensions');
   await page.locator('#tab-account').click();await page.locator('#account-tools-host [data-node=access]').waitFor();
   await page.waitForFunction(()=>document.querySelector('#account-tools-host [data-node=access]')?.textContent.length>0);
   await page.locator('#account-tools-host [data-category=plans]').check();await page.locator('#account-tools-host [data-category=nutrition]').check();
   await page.locator('#account-tools-host [data-account-tools-action=preview]').click();
   await page.waitForFunction(()=>document.querySelector('#account-tools-host [data-node=results]')?.textContent.length>0);
   ok(writes.length===1,'account_controls_do_not_bubble_to_legacy_action');
   ok(await page.locator('#account-tools-host [data-node=results]').innerText()!=='','metadata_preview_visible');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'account_no_horizontal_overflow');
   const id=await page.evaluate(()=>views.find(v=>v.capabilities.journey12).workspace);await page.locator('#workspace').selectOption(id);await page.locator('#tab-training').click();
   await page.locator('[data-action=finish12]').click();await page.locator('[data-finish-confirm]').click();await settle();
   const card=page.locator('.fmz-reward-feedback__card');await card.waitFor({state:'visible'});
   ok(writes.length===2&&writes[1].request.action==='finish12','one_explicit_first_workout_finish_write');
   ok(await card.getAttribute('data-reward-kind')==='badge'&&await card.getAttribute('data-reward-badge')==='workouts:1','first_finish_exact_workout_badge_popup');
   ok((await card.locator('.fmz-reward-feedback__heading strong').innerText()).trim()===['Nieuwe badge!','New badge!','Neues Abzeichen!'][Number(lang)],'exact_localized_confirmed_badge_heading');
   ok((await card.locator('p[aria-hidden=true]').innerText()).trim()===['1 afgeronde training','1 completed workout','1 abgeschlossenes Training'][Number(lang)],'exact_localized_badge_message');
   ok(await card.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),'popup_inside_viewport');
   ok(await card.evaluate(e=>getComputedStyle(e).animationName==='none'),'reduced_motion');
   ok(await page.evaluate(()=>!document.querySelector('.fmz-reward-feedback').contains(document.activeElement)),'popup_does_not_steal_focus');
   fs.mkdirSync(output,{recursive:true});const image=path.join(output,`reward-${lang}-${theme}-${width}.png`);await page.screenshot({path:image});images.push(image);
   await page.locator('[data-reward-dismiss]').focus();await page.keyboard.press('Enter');await card.waitFor({state:'hidden'});
   ok(await card.isHidden(),'keyboard_dismiss');
   await page.locator('#tab-account').click();await readyCabinet();
   ok(await cabinet.locator('.rc-badge').count()===11&&await cabinet.locator('.rc-badge[data-state=earned]').count()===1&&await cabinet.locator('.rc-badge[data-state=locked]').count()===10,'account_cabinet_exactly_one_earned_badge');
   ok(await firstWorkout.getAttribute('data-state')==='earned'&&await workoutCategory.locator('progress').getAttribute('value')==='1','account_cabinet_workout_one_progress');
   ok((await firstWorkout.locator('.rc-badge-name').innerText()).trim()===['Eerste workout afgerond','First workout completed','Erstes Training abgeschlossen'][Number(lang)],'account_cabinet_localized_first_workout');
   ok(JSON.stringify(await streak())===JSON.stringify(firstDay),'workout_workspace_shares_actor_streak');
   await mobileTrophy();
   // Existing explicit start/correct control invalidates the current completion;
   // its already-earned badge remains historical, with changed source status.
   await page.locator('#tab-training').click();const finishedVersion=await page.evaluate(()=>current.version);
   await page.locator('[data-action=start12]').click();await settle();
   await page.waitForFunction(({id,version})=>current.workspace===id&&current.version===version+1&&current.state.session12.status==='started',{id,version:finishedVersion});
   ok(writes.length===3&&writes[2].request.action==='start12','one_explicit_source_correction_write');
   await page.locator('#tab-account').click();await readyCabinet();
   ok(await firstWorkout.getAttribute('data-state')==='earned_source_changed'&&await cabinet.locator('.rc-badge[data-state=earned_source_changed]').count()===1&&await cabinet.locator('.rc-badge[data-state=locked]').count()===10,'source_correction_retains_exactly_one_historical_badge');
   ok(await workoutCategory.locator('progress').getAttribute('value')==='0'&&(await firstWorkout.locator('.rc-badge-state').innerText()).trim()===['Behaald · bron gewijzigd','Earned · source changed','Erhalten · Quelle geändert'][Number(lang)],'source_correction_recomputes_progress_and_localized_history');
   ok(await card.isHidden(),'correction_does_not_award_another_badge');
   await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});ok(await card.isHidden(),'logout_clears_feedback');
   await login('coach'+(index%6+1));await page.locator('#trainer-detail-host').waitFor();
   const detail=page.locator('#trainer-detail-host');await detail.locator('button').first().click();
   await page.locator('#trainer-detail-host [data-td-state=ready]').waitFor();
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'trainer_no_horizontal_overflow');
   ok(await page.locator('#reward-cabinet-host, .fmz-reward-cabinet').count()===0,'trainer_clients_have_no_cabinet');
   await page.locator('#tab-account').click();await settle();
   ok(await page.locator('#reward-cabinet-host, .fmz-reward-cabinet').count()===0,'trainer_account_has_no_cabinet');
   ok(writes.length===3,'trainer_read_does_not_mutate');
   ok(errors.length===0,'no_browser_errors:'+errors.join('|'));
   results.push({lang,theme,width,status:'PASS',domainWrites:writes.length,explicitZoneChoices:zoneWrites.length,trophyScreenshotWidth:390});
  }catch(e){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`failure-${index}.png`)});fs.writeFileSync(path.join(output,`failure-${index}.json`),JSON.stringify({error:e.message,errors,writes:writes.map(x=>({action:x.request.action,version:x.version})),zoneWrites:zoneWrites.map(x=>({operation:x.operation,zone:x.input.zone,version:x.version})),checks}));throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
