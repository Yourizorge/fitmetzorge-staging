'use strict';
// Main runs the actual app UI; loopback HTTP/Auth fixtures are not a DB proof.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable,captureProblem}=require('./trainer_directory_browser.cjs');
const P=require('./panels.js');
async function run(url,playwright,output,channel='msedge',{firstOnly=false}={}){
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==url||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(value,name)=>{assert.ok(value,name);checks++;},combinations=firstOnly?COMBOS.slice(0,1):COMBOS;
 try{for(const [lang,theme,width] of combinations){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let actionPosts=0,reads=0;const errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin!==url)return route.abort();if(target.pathname==='/api/action')actionPosts++;if(target.pathname==='/api/today')reads++;return route.continue();});
  const settled=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await settled();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settled();};
  const logout=async()=>{await settled();await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settled();};
  const screenshot=async suffix=>{if(!output)return;fs.mkdirSync(output,{recursive:true});const file=path.join(output,`history-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const dialog=page.locator('#registration-history-dialog'),load=page.locator('[name=load0]');
  const close=async()=>{await page.locator('[data-history-close]').click();await dialog.waitFor({state:'hidden'});};
  const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&(()=>{const d=document.querySelector('#registration-history-dialog');return !d?.open||d.scrollWidth<=d.clientWidth;})());
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);
   await login('member');await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   ok(await page.locator('[data-history-revision]').count()===2,'two_original_revisions');
   ok(await load.inputValue()==='66','latest_input_is_separate');await load.fill('123.5');const initialReads=reads;
   const first=page.locator('[data-history-revision="1"]');await first.focus();await page.keyboard.press('Enter');await dialog.waitFor({state:'visible'});
   ok(await page.locator('#registration-history-title').evaluate(e=>e===document.activeElement),'dialog_heading_focus');
   ok((await dialog.textContent()).includes(P.words.historyReadOnly[Number(lang)]),'localized_read_only_boundary');
   ok((await page.locator('[data-history-summary]').textContent()).includes('4/6'),'planned_total_not_subset_total');
   const body=page.locator('[data-history-body]');let text=await body.textContent();
   ok(text.includes('0 kg')&&text.includes('55 kg')&&!text.includes('66 kg'),'original_plan_and_zero_actual');
   ok(text.includes(P.words.historyAbsent[Number(lang)])&&text.includes(P.words.historyDisputed[Number(lang)])&&text.includes(P.words.historyMissing[Number(lang)]),'absent_disputed_and_missing_visible');
   ok(await dialog.locator('input,form,[data-action]').count()===0,'detail_has_no_write_controls');
   // Native Edge may move Tab focus to browser chrome: the document then loses
   // focus and activeElement becomes BODY. This is not focus in the inert app.
   // Require every in-document focus to stay inside the dialog and verify return.
   let returnedToDialog=false;
   for(let i=0;i<8;i++){await page.keyboard.press('Tab');const focus=await dialog.evaluate(e=>({document:document.hasFocus(),inside:e.contains(document.activeElement),body:document.activeElement===document.body}));ok(focus.document?focus.inside:focus.body,'native_modal_excludes_underlying_page_focus');if(i>=3&&focus.document&&focus.inside)returnedToDialog=true;}
   ok(returnedToDialog,'native_modal_keyboard_returns_to_dialog');
   ok(await noOverflow(),'responsive_dialog_layout');await screenshot('revision1');
   await page.locator('#history-revision-select').selectOption('2');text=await body.textContent();
   ok(text.includes('66 kg'),'explicit_revision_change');ok(await load.inputValue()==='123.5','revision_change_preserves_unsaved_input');
   await close();ok(await first.evaluate(e=>e===document.activeElement),'close_restores_trigger_focus');ok(await load.inputValue()==='123.5','close_preserves_unsaved_input');
   await first.click();await dialog.waitFor({state:'visible'});await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   ok(await load.inputValue()==='123.5','escape_preserves_unsaved_input');ok(reads===initialReads&&actionPosts===0,'detail_interactions_no_requests');
   if(lang==='1'&&theme==='light'&&width===1440){
    await page.evaluate(()=>document.body.style.zoom='2');await first.click();await dialog.waitFor({state:'visible'});ok(await noOverflow(),'zoom200_dialog_layout');await screenshot('zoom200');await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await page.evaluate(()=>document.body.style.zoom='1');ok(await load.inputValue()==='123.5','zoom_escape_preserves_input');
   }
   await logout();ok(await page.locator('[data-history-revision]').count()===0,'logout_removes_history');await login('member2');
   ok(await load.inputValue()==='77','second_account_own_input');await page.locator('[data-history-revision="2"]').click();await dialog.waitFor({state:'visible'});text=await body.textContent();
   ok(text.includes('77 lb')&&!text.includes('66 kg')&&!text.includes('123.5'),'second_account_original_units_no_previous_values');await close();
   await logout();await login('empty');await page.locator('[data-history-empty]').waitFor();ok(await page.locator('[data-history-revision]').count()===0,'empty_history_no_fake_versions');
   await logout();await login('invalid');await load.fill('88');await page.locator('[data-history-revision="1"]').click();await dialog.waitFor({state:'visible'});
   ok(await page.locator('[data-history-unavailable]').isVisible()&&await page.locator('[data-history-set]').count()===0,'mismatched_source_hides_values');await screenshot('unavailable');
   await page.locator('#history-revision-select').selectOption('2');ok((await body.textContent()).includes('66 kg'),'explicit_valid_version_after_source_error');await close();ok(await load.inputValue()==='88','source_error_keeps_input');
   await logout();await login('revoked');ok(await page.locator('[data-registration12] button:not([type=button])').isDisabled(),'revoked_save_disabled');
   await page.locator('[data-history-revision="1"]').click();await dialog.waitFor({state:'visible'});ok((await body.textContent()).includes('0 kg'),'revoked_history_still_read_only');await close();
   ok(actionPosts===0,'all_history_cases_zero_action_posts');ok(errors.length===0,'no_page_exception');ok(await noOverflow(),'page_no_overflow');
  }catch(error){
   error.diagnostic={language:lang,theme,width,reads,actionPosts,errors,capture_secondary:captureProblem(error),state:await page.evaluate(()=>({busy,authInFlight,tab,dialog_open:document.querySelector('#registration-history-dialog')?.open===true})).catch(()=>null)};
   try{await screenshot('failure');}catch(_){error.diagnostic.failure_capture='capture_or_restore_failed';}throw error;
  }finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,combinations,screenshots:images,actual_database_auth:false,evidence:'real app UI; simulated read-only HTTP/Auth; no durable/backend claim'};
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4],process.argv[5],{firstOnly:process.argv[6]==='--first'}).then(result=>console.log(JSON.stringify(result))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'registration_history_ui',error_class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic,raw_error_omitted:true}));process.exitCode=1;});
