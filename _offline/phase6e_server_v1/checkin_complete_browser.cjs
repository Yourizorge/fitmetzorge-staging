'use strict';
// Main only: existing cohesion UI with simulated HTTP/Auth and process memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
const {acknowledgementSnapshot}=require('./recovery_review_browser.cjs');
async function run(url,playwright,output,channel='msedge'){
 const u=new URL(url);if(u.origin!==url||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(const [index,[lang,theme,width]]of COMBOS.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  const posts=[],errors=[];let checkpoint='bootstrap',mode='normal',tamper=null;
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**'+'/'+'*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/action'){
    const payload=request.postDataJSON();posts.push(payload);
    if(payload.request.action==='complete'){
     if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
     if(mode==='expired'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
     if(mode==='lost'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'synthetic_commit_before_lost_reply');return route.abort('failed');}
     if(['bad_readback','forged_hash','consent'].includes(mode)){tamper=mode;mode='normal';}
    }
   }
   if(target.pathname==='/api/today'&&tamper){
    const type=tamper;tamper=null;const response=await route.fetch(),body=await response.json(),v=body.views.find(v=>!v.capabilities.registration12);
    if(type==='bad_readback'){assert.ok(v.state.completion,'original_completion_exists');v.state.completion.version++;}
    else if(type==='forged_hash'){assert.ok(v.state.review&&v.state.completion,'original_source_bound_review_exists');const forged='f'.repeat(64);v.state.sourceHash=forged;v.state.review.source=forged;v.state.audit.at(-1).source=forged;}
    else v.state.consent=false;
    return route.fulfill({response,json:body});
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const recovery=async()=>{await page.locator('#tab-recovery').click();await page.locator('[data-checkin-completion]').waitFor();};
  const dialog=page.locator('#checkin-complete-dialog'),confirm=page.locator('[data-checkin-confirm]'),cancel=page.locator('[data-checkin-cancel]'),start=page.locator('[data-action=complete]'),last=page.locator('[data-recovery="syn19-recovery-5"] [name=value]');
  const open=async()=>{await start.click();await dialog.waitFor();};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
  const ack=async(count,version)=>{
   const deadline=Date.now()+10000;
   while(Date.now()<deadline){const snapshot=await page.evaluate(acknowledgementSnapshot);if(snapshot.ready&&snapshot.version===version&&posts.length===count)return;}
   throw Error('action_acknowledgement_incomplete');
  };
  const action=async(selector,kind)=>{
   const count=posts.length,version=await page.evaluate(()=>current.version),response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST');
   await page.locator(selector).click();ok((await response).status()===200,'response_'+kind);await ack(count+1,version+1);ok(posts.at(-1).request.action===kind,'explicit_'+kind);
  };
  const saveRow=async value=>{await last.fill(String(value));await page.locator('[data-recovery="syn19-recovery-5"] button').click();await page.locator('#recovery-review-dialog').waitFor();await action('[data-recovery-send]','recovery');};
  const original=()=>page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,row:structuredClone(current.state.recovery.rows.at(-1)),agenda:structuredClone(current.state.recovery.agenda.checkin),active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),records:JSON.stringify(current.state.records),recovery:JSON.stringify(current.state.recovery)}));
  const verify=async before=>{
   const observed=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,completion:current.state.completion,active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),records:JSON.stringify(current.state.records),recovery:JSON.stringify(current.state.recovery)}));
   ok(observed.actor===before.actor&&observed.workspace===before.workspace,'same_account_workspace');
   ok(observed.version===before.version+1,'exact_completion_revision');
   ok(observed.completion.id===before.agenda.id&&observed.completion.record===before.row.id&&observed.completion.version===before.row.version,'exact_saved_row_completion');
   for(const k of ['active','history','records','recovery'])ok(observed[k]===before[k],'preserved_'+k);
   ok(await start.isDisabled(),'completed_button_disabled');
   ok((await page.locator('[data-checkin-completion-status]').textContent())===await page.evaluate(()=>FMZPanels.checkinWords.done[language]),'bound_done_status');
  };
  const capture=async suffix=>{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`checkin-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const geometry=async()=>{
   const g=await dialog.evaluate(d=>{const r=d.getBoundingClientRect(),h=d.querySelector('h2').getBoundingClientRect();return {width:r.width,top:r.top,bottom:r.bottom,view:innerHeight,hTop:h.top,overflow:d.scrollWidth>d.clientWidth,buttons:[...d.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return {width:x.width,height:x.height};})};});
   ok(g.top>=0&&g.bottom<=g.view&&g.hTop>=0,'visible_modal_heading');ok(!g.overflow,'modal_no_horizontal_overflow');for(const b of g.buttons)ok(b.width>=44&&b.height>=44,'touch_size');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page_no_horizontal_overflow');
  };
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('notice'+(index+1));await recovery();
   checkpoint='dirty_input';const savedValue=await last.inputValue(),beforePosts=posts.length;await last.fill('8');await open();ok(await confirm.isDisabled(),'unsaved_input_blocks_complete');ok((await page.locator('[data-checkin-feedback]').textContent())===await page.evaluate(()=>FMZPanels.checkinWords.dirty[language]),'unsaved_explained');await close();ok(await last.inputValue()==='8'&&await last.evaluate(e=>e===document.activeElement),'cancel_retains_input_focus');ok(posts.length===beforePosts,'cancel_zero_writes');await last.fill(savedValue);
   checkpoint='review_keyboard';await open();ok(await dialog.locator('h2').evaluate(e=>e===document.activeElement),'heading_focused');await geometry();
   for(let i=0;i<5;i++){await page.keyboard.press('Tab');ok(await page.evaluate(()=>!document.hasFocus()||!!document.activeElement?.closest('#checkin-complete-dialog')),'native_dialog_keyboard_containment');}
   await cancel.focus();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(await start.evaluate(e=>e===document.activeElement),'escape_returns_trigger');ok(posts.length===beforePosts,'escape_zero_writes');
   await open();await capture('review');await close();
   checkpoint='conflict';mode='reject';await open();const conflict=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await conflict).status()===409,'known_conflict');await settle();ok(await dialog.isVisible(),'conflict_keeps_review');ok(await last.inputValue()===savedValue,'conflict_keeps_saved_input');await close();
   checkpoint='complete';const before=await original();await open();await action('[data-checkin-confirm]','complete');await dialog.waitFor({state:'detached'});await verify(before);
   const completedState=await page.evaluate(()=>JSON.stringify(current.state)),count=posts.length;await page.locator('#connection-check').click();await settle();ok(await page.evaluate(()=>JSON.stringify(current.state))===completedState,'read_does_not_repeat_complete');ok(posts.length===count&&await start.isDisabled(),'duplicate_not_offered');
   if(index===0)await capture('completed');
   checkpoint='new_saved_row';await saveRow(8);ok(await start.isEnabled(),'changed_row_needs_new_completion');ok((await page.locator('[data-checkin-completion-status]').textContent())===await page.evaluate(()=>FMZPanels.checkinWords.changedRow[language]),'old_completion_not_reused');const newer=await original();await open();await action('[data-checkin-confirm]','complete');await verify(newer);await logout();
   checkpoint='bad_readback';await login('unreadnotice'+(index+1));await recovery();const stale=await page.evaluate(()=>JSON.stringify(current.state));mode='bad_readback';await open();const bad=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await bad).status()===200,'commit_response_not_sufficient');await settle();ok(await page.evaluate(()=>JSON.stringify(current.state))===stale,'bad_readback_not_adopted');ok((await page.locator('[data-checkin-feedback]').textContent())===await page.evaluate(()=>FMZPanels.checkinWords.unverified[language]),'bad_readback_no_success');await close();await logout();
   checkpoint='forged_hash';await login('intake'+(index+1));await recovery();await saveRow(7);const hashBefore=await page.evaluate(()=>JSON.stringify(current.state)),hashPostCount=posts.length;mode='forged_hash';await open();const forgedResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await forgedResponse).status()===200,'forged_hash_commit_response_not_sufficient');await settle();ok(await page.evaluate(()=>JSON.stringify(current.state))===hashBefore,'coordinated_forgery_not_adopted');ok((await page.locator('[data-checkin-feedback]').textContent())===await page.evaluate(()=>FMZPanels.checkinWords.unverified[language]),'coordinated_forgery_no_success');ok(posts.length===hashPostCount+1,'forgery_no_automatic_retry');await close();await logout();
   checkpoint='lost_response';await login('lostnotice'+(index+1));await recovery();const lostBefore=await original();mode='lost';await open();await confirm.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const payload=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();const beforeRetry=posts.length;await page.locator('#message button').click();await dialog.waitFor();ok(posts.length===beforeRetry,'retry_opens_review_without_post');await cancel.click();await dialog.waitFor({state:'detached'});ok(await page.locator('#message button').isVisible(),'retry_cancel_keeps_original_button');ok(await page.evaluate(()=>JSON.stringify(pendingRequest))===payload,'retry_cancel_keeps_original_request');await page.locator('#message button').click();await dialog.waitFor();await action('[data-checkin-confirm]','complete');ok(JSON.stringify(posts.at(-1))===payload,'retry_exact_original_id_payload');await verify(lostBefore);await logout();
   checkpoint='consent_precedence';await login('trainee'+(index+1));await recovery();mode='consent';await open();const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await denied).status()===200,'original_response_before_access_loss');await settle();ok(await page.evaluate(()=>current?.state.consent===false),'fresh_revocation_adopted');ok(await dialog.count()===0&&await page.locator('[data-recovery]').count()===0,'revocation_clears_old_editor');await logout();
   checkpoint='missing_then_session_loss';await login('cohesion'+(index+1));await recovery();ok(await start.isDisabled(),'missing_value_blocks_complete');await saveRow(7);mode='expired';await open();await confirm.click();await page.locator('#login').waitFor();await settle();ok(await dialog.count()===0&&await page.locator('#content').textContent()==='','session_loss_clears_private_view');
   await login('next'+(index+1));await recovery();ok(await start.isDisabled(),'other_account_no_completion_leak');await logout();
   if(index===0){await login('trainer');ok(await page.locator('#tab-recovery').count()===0,'trainer_no_private_recovery_action');await logout();await login('blocked');await recovery();ok(await start.isDisabled(),'revoked_account_cannot_complete');}
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>['complete','recovery'].includes(p.request.action)),'no_implicit_save_or_plan_apply');
  }catch(error){error.diagnostic={checkpoint,lang,theme,width,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,state:await page.evaluate(()=>({busy,authInFlight,tab,hasCurrent:!!current,dialog:!!document.querySelector('#checkin-complete-dialog')})).catch(()=>null)};try{await capture('failure');}catch(captureError){error.diagnostic.capture_error=captureError.name;}throw error;}
  finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS,images,synthetic_http_auth:true,database:false,durable:false,hosted:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',class:e.name,check:/^[a-z0-9_]+$/.test(e.message)?e.message:'browser_operation',diagnostic:e.diagnostic}));process.exitCode=1;});
