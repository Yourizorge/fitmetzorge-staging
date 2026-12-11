'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,output){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0;const results=[],images=[];
 const ok=(v,label)=>{assert.ok(v,label);checks++;};
 try{for(let index=0;index<12;index++){
  const lang=String(Math.floor(index/4)),theme=Math.floor(index%4/2)?'dark':'light',width=index%2?1440:390;
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname==='/api/action')writes.push(r.postDataJSON());});
  await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),card=page.locator('#workout-handoff-host');
  const login=async name=>{await settle();await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const logout=async()=>{await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settle();};
  const account=(index<6?'cohesion':'next')+(index%6+1);
  try{
   await page.goto(url);await page.locator('#login').waitFor();await login(account);
   ok(await card.locator('.wh-counts dd').allTextContents().then(x=>x.join(',')==='6,1'),'original_six_planned_one_recorded');
   ok(await card.locator('.wh-registration').innerText().then(x=>x.includes('1')),'saved_registration_version');
   ok(await card.locator('.wh-note').innerText().then(x=>x.includes(['niet','not','nicht'][Number(lang)])),'historical_scope_visible');
   const initial=await page.evaluate(()=>JSON.stringify(views));
   await card.locator('button').focus();await page.keyboard.press('Enter');await page.locator('form[data-registration12]').waitFor();
   ok(await page.locator('[name=load0]').inputValue()==='0','load_zero_retained');ok(await page.locator('[name=rir0]').inputValue()==='0','rir_zero_retained');ok(await page.locator('[name=rpe0]').inputValue()==='','rpe_missing_retained');
   await page.locator('[name=load0]').fill('12.5');await card.locator('button').click();await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-stay]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});
   ok(await page.locator('[name=load0]').inputValue()==='12.5','cancel_navigation_keeps_unsaved_value');
   await card.locator('button').click();await page.locator('[data-navigation-leave]').click();await page.locator('[data-workout-handoff=open]').waitFor();
   ok(writes.length===0,'navigation_and_discard_have_zero_domain_writes');ok(await page.evaluate(()=>JSON.stringify(views))===initial,'navigation_preserves_registered_sources');
   await card.locator('button').click();await page.locator('[name=reps0]').fill('9');await page.locator('form[data-registration12] > button').click();await settle();
   ok(writes.length===1&&writes[0].request.action==='register12','one_explicit_registration');
   await page.locator('[data-action=finish12]').click();await page.locator('[data-finish-confirm]').click();await settle();
   ok(writes.length===2&&writes[1].request.action==='finish12','separate_explicit_finish');
   await card.locator('button').click();await page.locator('[data-workout-handoff=open]').waitFor();
   ok(await card.locator('.wh-status').innerText()===['Expliciet afgerond','Explicitly finished','Ausdrücklich abgeschlossen'][Number(lang)],'finished_readback_in_today');
   ok(await card.locator('.wh-counts dd').allTextContents().then(x=>x.join(',')==='6,1'),'partial_workout_not_falsely_complete');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   ok(await card.locator('button').evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth;}),'touch_target');
   fs.mkdirSync(output,{recursive:true});const image=path.join(output,`handoff-${lang}-${theme}-${width}.png`);await card.screenshot({path:image});images.push(image);
   await page.reload();await page.locator('#app').waitFor({state:'visible'});await settle();
   ok(await card.locator('.wh-status').innerText().then(x=>/afgerond|finished|abgeschlossen/.test(x)),'same_process_refresh_readback');
   await logout();await login(account);ok(await card.locator('.wh-status').innerText().then(x=>/afgerond|finished|abgeschlossen/.test(x)),'same_process_login_readback');
   // A source replacement while a dirty-navigation confirmation is open must
   // not dispatch through a captured target or cross the session epoch.
   await card.locator('button').click();await page.locator('[data-action=start12]').click();await settle();
   await page.locator('[name=reps0]').fill('10');await card.locator('button').click();await page.locator('#navigation-review-dialog').waitFor();
   const workspace=await page.evaluate(()=>current.workspace);await page.evaluate(()=>{const target=views.find(v=>!v.capabilities.registration12);target.version++;});
   await page.locator('[data-navigation-leave]').click();await page.locator('#navigation-review-dialog').waitFor({state:'detached'});
   ok(await page.evaluate(()=>current.workspace)===workspace,'changed_target_cannot_navigate');ok(writes.length===3,'only_explicit_start_was_added');
   ok(await card.locator('.wh-feedback').innerText()===['De bron of sessie is veranderd. Open het overzicht opnieuw.','The source or session changed. Open the overview again.','Quelle oder Sitzung geändert. Öffne die Übersicht erneut.'][Number(lang)],'changed_target_explanation');
   // Discard the deliberately corrupted browser copy by authenticating again.
   await logout();await login('member2');
   ok(await card.locator('.wh-status').innerText()===['Gestart; nog niet afgerond','Started; not yet finished','Begonnen; noch nicht abgeschlossen'][Number(lang)],'other_account_cannot_inherit_finish');
   await logout();await login('trainer');ok(await card.count()===0,'trainer_never_gets_member_handoff');
   ok(errors.length===0,'no_browser_exceptions:'+errors.join('|'));results.push({lang,theme,width,status:'PASS',domainWrites:writes.length});
  }catch(e){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`failure-${index}.png`)});fs.writeFileSync(path.join(output,`failure-${index}.json`),JSON.stringify({error:e.message,errors,checks,writes:writes.map(x=>x.request.action)}));throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
