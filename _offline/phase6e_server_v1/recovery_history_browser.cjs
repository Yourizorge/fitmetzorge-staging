'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const H=require('./recovery_history.js');
async function run(url,playwright,output){
 const u=new URL(url);assert.ok(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.origin===url&&!u.username&&!u.password);
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});
 const results=[],images=[];let checks=0;const ok=(x,label)=>{assert.ok(x,label);checks++;};
 try{for(let index=0;index<12;index++){
  const lang=String(Math.floor(index/4)),theme=index%4<2?'light':'dark',width=index%2?1440:390;
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  const posts=[],errors=[];let checkpoint='start';page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin!==url)return route.abort();if(target.pathname==='/api/action')posts.push(route.request().postDataJSON());return route.continue();});
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const recovery=async()=>{await page.locator('#tab-recovery').click();await page.locator('[data-recovery-history-open]').waitFor();};
  const dialog=page.locator('.fmz-recovery-history-dialog'),open=async()=>{await page.locator('[data-recovery-history-open]').click();await dialog.waitFor();};
  const close=async()=>{await page.locator('[data-recovery-history-close]').click();await dialog.waitFor({state:'detached'});};
  const input=()=>page.locator('[data-recovery="syn19-sleep-0"] [name=value]');
  const name=index<6?'cohesion'+(index+1):'next'+(index-5);
  try{
   await page.goto(url);await page.locator('#login').waitFor();await login(name);await recovery();
   const initial=await page.evaluate(()=>({active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),version:current.version}));
   checkpoint='input_preservation';await input().fill('475');await open();
   ok(await dialog.locator('h2').innerText()===H.text('title',+lang),'localized_title');
   ok(await dialog.locator('#recovery-history-record option').count()===12,'all_existing_records');
   ok(await dialog.locator('.rh-versions li').count()===1,'original_revision');
   ok(await dialog.locator('.rh-value').innerText()==='450 min','original_not_unsaved_input');
   await page.locator('#recovery-history-record').selectOption('syn19-recovery-5');
   ok(await dialog.locator('.rh-value').innerText()===H.text('missing',+lang),'missing_not_zero');
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   ok(await input().inputValue()==='475','escape_keeps_input');
   ok(await page.locator('[data-recovery-history-open]').evaluate(e=>e===document.activeElement),'escape_restores_focus');
   await open();await close();ok(await input().inputValue()==='475'&&posts.length===0,'close_readonly_keeps_input');
   checkpoint='real_existing_corrections';
   for(const value of ['0','']){
    await input().fill(value);const before=await page.evaluate(()=>current.version);
    await page.locator('[data-recovery="syn19-sleep-0"] button').click();await page.locator('#recovery-review-dialog').waitFor();
    await page.locator('[data-recovery-send]').click();await page.locator('#recovery-review-dialog').waitFor({state:'detached'});
    await page.waitForFunction(v=>!busy&&!authInFlight&&current.version===v+1,before);
    await page.waitForFunction(async()=>!pendingRequest&&!await FMZDraftQueue.get(current.actor,current.workspace));
   }
   await open();ok(await dialog.locator('.rh-versions li').count()===3,'three_unique_revisions');
   ok(JSON.stringify(await dialog.locator('.rh-value').allTextContents())===JSON.stringify(['450 min','0 min',H.text('missing',+lang)]),'original_zero_and_missing');
   ok((await dialog.locator('.rh-meta').allTextContents()).every(x=>x.includes('syn19-plan-b v1')),'historical_plan_binding');
   await page.locator('#recovery-history-record').selectOption('syn19-sleep-1');ok(await dialog.locator('.rh-versions li').count()===1,'unchanged_rows_deduplicated');
   await page.locator('#recovery-history-record').selectOption('syn19-sleep-0');
   checkpoint='layout';const geometry=await dialog.evaluate(e=>{e.scrollTop=0;const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:e.scrollWidth>e.clientWidth};});
   ok(geometry.left>=0&&geometry.right<=width&&geometry.top>=0&&geometry.bottom<=900&&!geometry.overflow,'dialog_in_viewport_no_horizontal_overflow');
   await page.locator('[data-recovery-history-close]').focus();await page.keyboard.press('Tab');ok(await dialog.evaluate(e=>e.contains(document.activeElement)),'keyboard_focus_stays_in_modal');
   await page.locator('[data-recovery-history-close]').scrollIntoViewIfNeeded();
   const button=await page.locator('[data-recovery-history-close]').boundingBox();ok(button.height>=44&&button.y>=0&&button.y+button.height<=900,'close_touch_target_reachable');
   if(output){fs.mkdirSync(output,{recursive:true});const file=path.join(output,`history-${lang}-${theme}-${width}.png`);await page.screenshot({path:file});images.push(file);}
   await close();ok(posts.length===2&&posts.every(p=>p.request.action==='recovery'),'only_two_explicit_registration_writes');
   ok(await page.evaluate(before=>JSON.stringify(current.state.active)===before.active&&JSON.stringify(current.state.history)===before.history,initial),'plan_and_applied_history_unchanged');
   checkpoint='refresh_relogin';await page.reload();await page.locator('#app').waitFor();await settle();await recovery();await open();
   ok(await dialog.locator('.rh-versions li').count()===3,'refresh_same_process_history');await close();await logout();await login(name);await recovery();await open();
   ok(await dialog.locator('.rh-versions li').count()===3,'relogin_same_process_history');await close();
   checkpoint='stale_context';await open();await page.evaluate(()=>current.state.recovery.rows[0].value=777);await page.locator('#recovery-history-record').selectOption('syn19-sleep-1');
   ok(await dialog.locator('.rh-versions').count()===0&&await dialog.locator('.rh-feedback').innerText()===H.text('changed',+lang),'changed_source_hides_bound_values');await close();
   await logout();await login('member2');await recovery();await open();
   ok(await dialog.locator('.rh-value').innerText()==='450 min'&&await dialog.locator('.rh-versions li').count()===1,'different_account_no_prior_history');await close();
   if(index===0){
    checkpoint='historical_only';await page.evaluate(()=>current.state.clock=current.state.recovery.sources.expires);await page.locator('#tab-today').click();await recovery();await open();
    ok(await dialog.locator('.rh-warning').innerText()===H.text('expired',+lang),'expired_readable_without_new_advice');await close();
    await page.evaluate(()=>current.state.recoveryHistory=[]);await page.locator('#tab-today').click();await recovery();
    ok(await page.locator('[data-recovery-history-open]').isDisabled(),'missing_history_fail_closed');
    await logout();await login('blocked');await recovery();await open();ok(await dialog.locator('.rh-versions li').count()===1,'withdrawn_can_read_history');await close();
    ok(await page.locator('[data-recovery] input:enabled').count()===0,'withdrawn_cannot_register');
    await logout();await login('trainer');ok(await page.locator('[data-recovery-history-open]').count()===0,'trainer_no_private_recovery');
   }
   ok(errors.length===0,'no_page_errors');results.push({lang,theme,width,status:'PASS',writes:posts.length});
  }catch(e){if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`failure-${index}.png`)});fs.writeFileSync(path.join(output,`failure-${index}.json`),JSON.stringify({checkpoint,error:e.message,errors,checks}));}throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,process_memory_only:true,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
