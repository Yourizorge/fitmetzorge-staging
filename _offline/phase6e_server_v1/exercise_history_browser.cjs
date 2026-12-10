'use strict';
// Uses the existing immutable loopback preview. No real Auth/database execution.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const P=require('./panels.js'),preview=require('./registration_history_preview.cjs');
const {captureStable}=require('./trainer_directory_browser.cjs');
const COMBOS=[0,1,2].flatMap(language=>['light','dark'].flatMap(theme=>[390,1440].map(width=>[String(language),theme,width])));
async function run(url,playwright,output){
 const u=new URL(url);assert.ok(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.origin===url,'loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});
 let primary,checks=0;const results=[],images=[];const ok=(value,name)=>{assert.ok(value,name);checks++;};
 try{for(const [lang,theme,width] of COMBOS){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});let caseError;
  const page=await context.newPage();page.setDefaultTimeout(12000);page.setDefaultNavigationTimeout(15000);
  let actionPosts=0,reads=0,external=0;const errors=[];
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin!==url){external++;return route.abort();}if(target.pathname==='/api/action')actionPosts++;if(target.pathname==='/api/today')reads++;return route.continue();});
  const settled=()=>page.waitForFunction(()=>!busy&&!authInFlight,null,{timeout:12000});
  const preferences=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const login=async name=>{await settled();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settled();await preferences();};
  const logout=async()=>{await settled();await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});await settled();};
  const dialog=page.locator('#registration-history-dialog'),body=page.locator('[data-history-body]'),load=page.locator('[name=load0]');
  const shortcut=page.locator('[data-history-exercise="syn-squat"]');
  const snapshot=()=>page.evaluate(()=>({state:JSON.stringify(current),inputs:[...document.querySelectorAll('[data-registration12] input,[data-registration12] select,[data-registration12] textarea')].map(e=>[e.name,e.value,e.checked])}));
  const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||(()=>{const d=document.querySelector('#registration-history-dialog');return d?.open&&d.scrollWidth>d.clientWidth;})());
  const close=async()=>{await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});};
  const shot=async suffix=>{const file=path.join(output,`exercise-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0,null,{timeout:12000});await login('member');
   ok(await page.locator('html').getAttribute('lang')===['nl','en','de'][Number(lang)],'effective_language');
   ok(await page.locator('#theme').inputValue()===theme&&await page.locator('body').getAttribute('data-theme')===theme,'effective_theme');
   ok(await page.locator('[data-history-exercise]').count()===3,'one_shortcut_per_exercise');
   ok(await page.locator('[data-history-revision]').count()===2,'whole_history_still_present');
   ok((await shortcut.textContent()).includes(P.words.historyExerciseOpen[Number(lang)]),'localized_shortcut');
   await load.fill('123.5');await page.locator('[name=reps0]').fill('13');const before=await snapshot(),initialReads=reads;
   await shortcut.focus();await page.keyboard.press('Enter');await dialog.waitFor({state:'visible'});
   ok(await page.locator('#registration-history-title').evaluate(e=>e===document.activeElement),'keyboard_heading_focus');
   ok(await page.locator('#history-exercise-select').inputValue()==='syn-squat','shortcut_selects_exercise');
   ok(await page.locator('#history-revision-select').inputValue()==='2','shortcut_latest_saved_revision');
   ok(await page.locator('[data-history-set]').count()===2,'only_selected_sets');
   ok((await body.textContent()).includes('66 kg')&&(await body.textContent()).includes('2/2'),'latest_original_values_selected_denominator');
   ok((await dialog.textContent()).includes(P.words.historyReadOnly[Number(lang)]),'localized_read_only_boundary');
   ok(await dialog.locator('input,form,[data-action]').count()===0,'no_write_controls');
   await page.locator('#history-revision-select').selectOption('1');
   ok(await page.locator('#history-exercise-select').inputValue()==='syn-squat','revision_preserves_exercise');
   ok((await body.textContent()).includes('0 kg')&&(await body.textContent()).includes('1/2')&&(await body.textContent()).includes(P.words.historyMissing[Number(lang)]),'zero_null_saved_subset');
   ok(!await overflow(),'responsive_layout');await shot('saved-squat');
   await page.locator('#history-exercise-select').focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
   ok(await page.locator('#history-exercise-select').inputValue()==='syn-row','keyboard_exercise_selection');
   ok((await body.textContent()).includes(P.words.historyDisputed[Number(lang)]),'disputed_preserved');
   await page.locator('#history-exercise-select').selectOption('syn-press');
   ok((await body.textContent()).includes(P.words.historyAbsent[Number(lang)]),'absent_set_preserved');
   await page.locator('#history-exercise-select').selectOption('');ok(await page.locator('[data-history-set]').count()===6,'all_exercises_restored');
   for(let i=0;i<8;i++){await page.keyboard.press('Tab');const focus=await dialog.evaluate(e=>({document:document.hasFocus(),inside:e.contains(document.activeElement),body:document.activeElement===document.body}));ok(focus.document?focus.inside:focus.body,'modal_prevents_underlying_focus');}
   await close();ok(await shortcut.evaluate(e=>e===document.activeElement),'escape_restores_shortcut_focus');
   assert.deepEqual(await snapshot(),before,'draft_and_source_preserved');checks++;
   await page.locator('[data-history-revision="1"]').click();await dialog.waitFor({state:'visible'});
   ok(await page.locator('#history-exercise-select').inputValue()===''&&await page.locator('[data-history-set]').count()===6,'whole_history_defaults_all');
   await page.locator('[data-history-close]').click();await dialog.waitFor({state:'hidden'});
   ok(reads===initialReads&&actionPosts===0,'dialog_interactions_zero_requests');assert.deepEqual(await snapshot(),before,'all_history_close_preserves_draft');checks++;
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');await shortcut.click();await dialog.waitFor({state:'visible'});ok(!await overflow(),'zoom200_no_overflow');await shot('zoom200');await close();await page.evaluate(()=>document.body.style.zoom='1');}
   await logout();ok(await page.locator('[data-history-exercise]').count()===0,'logout_removes_shortcuts');await login('member2');
   await shortcut.click();await dialog.waitFor({state:'visible'});let text=await body.textContent();
   ok(text.includes('77 lb')&&!text.includes('66 kg')&&!text.includes('123.5'),'second_actor_original_units_no_leak');await close();
   await logout();await login('empty');ok(await page.locator('[data-history-exercise]').count()===0,'empty_no_invented_history');
   await logout();await login('invalid');await load.fill('88');await shortcut.click();await dialog.waitFor({state:'visible'});
   await page.locator('#history-revision-select').selectOption('1');ok(await page.locator('[data-history-unavailable]').isVisible()&&await page.locator('[data-history-set]').count()===0,'invalid_source_fails_closed');
   ok(await page.locator('#history-exercise-select').inputValue()==='syn-squat','error_preserves_selection');
   await page.locator('#history-revision-select').selectOption('2');ok((await body.textContent()).includes('66 kg'),'explicit_valid_revision_recovers');await close();ok(await load.inputValue()==='88','error_preserves_draft');
   await logout();await login('revoked');ok(await page.locator('[data-registration12] button:not([type=button])').isDisabled(),'revoked_save_disabled');
   ok(await shortcut.isEnabled(),'revoked_read_only_shortcut_enabled');await shortcut.click();await dialog.waitFor({state:'visible'});ok((await body.textContent()).includes('66 kg'),'revoked_history_readable');await close();
   ok(actionPosts===0&&external===0&&errors.length===0,'zero_writes_external_page_errors');ok(!await overflow(),'final_page_layout');
   results.push({language:lang,theme,width,actionPosts,external,pageErrors:errors.length});
  }catch(error){caseError=error;error.diagnostic={language:lang,theme,width,reads,actionPosts,external,errors};try{await shot('failure');}catch(_){error.diagnostic.capture_failed=true;}throw error;
  }finally{try{await context.close();}catch(error){if(!caseError)throw error;caseError.cleanup_failed=true;}}
 }}catch(error){primary=error;throw error;}finally{try{await browser.close();}catch(error){if(!primary)throw error;primary.browser_cleanup_failed=true;}}
 return {status:'UI-PASS',checks,combinations:results,screenshots:images,actual_database_auth:false,evidence:'existing app UI; immutable synthetic loopback HTTP/Auth; no persistence proof'};
}
function sources(){
 const root=path.resolve(__dirname,'../..');preview.fixtureView('member');
 const files=new Set([...require('./trainer_directory_preview.cjs').FILES.map(f=>path.join(__dirname,f)),path.join(root,'assets/training-workout-model.js'),path.join(root,'assets/fit-met-zorge-logo-cropped.png'),path.join(__dirname,'exercise_history.test.cjs'),path.join(__dirname,'registration_history.test.cjs'),...Object.keys(require.cache).filter(f=>f.startsWith(root+path.sep)&&!f.includes('node_modules'))]);
 return Object.fromEntries([...files].sort().map(f=>[path.relative(root,f).replaceAll('\\','/'),crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
}
async function main(playwright,output){
 if(!playwright||!output)throw Error('explicit_runtime_and_output_required');
 output=path.resolve(output);fs.mkdirSync(output,{recursive:false});
 require('./registration_history_browser.cjs');const before=sources(),server=preview.createServer();let result,primary;
 server.requestTimeout=5000;server.headersTimeout=5000;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port;
  const exercise=await run(url,playwright,output);result={exercise};
  const regression=await require('./registration_history_browser.cjs').run(url,playwright,output);
  result={status:'PASS',exercise,regression};
 }catch(error){primary=error;result={...result,status:'FAIL',error:error.message,diagnostic:error.diagnostic,cleanup_failed:error.cleanup_failed,browser_cleanup_failed:error.browser_cleanup_failed};
 }finally{try{await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections();});}catch(error){if(!primary)primary=error;result={...result,status:'FAIL',server_cleanup_failed:true};}}
 const after=sources(),stable=JSON.stringify(before)===JSON.stringify(after);
 result={...result,source_stable:stable,sources_before:before,sources_after:after,playwright,completed_at:new Date().toISOString()};
 if(!stable){result.status='FAIL';primary??=Error('source_changed_during_run');}
 fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({status:result.status,source_stable:stable,exercise_checks:result.exercise?.checks,regression_checks:result.regression?.checks,error:result.error,diagnostic:result.diagnostic,receipt:path.join(output,'receipt.json')}));
 if(primary)process.exitCode=1;
}
module.exports={run,COMBOS};
if(require.main===module)main(process.argv[2],process.argv[3]).catch(error=>{console.error(error.message);process.exitCode=1;});
