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
// Main only: real candidate UI over the existing synthetic cohesion HTTP/Auth
// fixture. No server launch, database, external origin or integration claim.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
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
    if(payload.request.action==='edit'&&payload.request.data?.domain==='time'){
     if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
     if(mode==='expired'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
     if(mode==='lost'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'synthetic_commit_before_lost_reply');return route.abort('failed');}
     if(['bad_readback','forged_hash','consent'].includes(mode)){tamper=mode;mode='normal';}
    }
   }
   if(target.pathname==='/api/today'&&tamper){
    const type=tamper;tamper=null;const response=await route.fetch(),body=await response.json(),v=body.views.find(v=>!v.capabilities.registration12);
    if(type==='bad_readback')v.state.review.target.cadence.at='08:00';
    else if(type==='forged_hash'){v.state.sourceHash='f'.repeat(64);v.state.review.source=v.state.sourceHash;v.state.audit.at(-1).source=v.state.sourceHash;}
    else v.state.consent=false;
    return route.fulfill({response,json:body});
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const form=page.locator('form[data-time]'),input=form.locator('[name=at]'),dialog=page.locator('#checkin-time-review-dialog'),send=page.locator('[data-checkin-time-send]'),cancel=page.locator('[data-checkin-time-cancel]');
  const last=page.locator('[data-recovery="syn19-recovery-5"] [name=value]');
  const login=async name=>{await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);await page.locator('#tab-recovery').click();await form.waitFor();};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const original=()=>page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,active:structuredClone(current.state.active),history:structuredClone(current.state.history),records:structuredClone(current.state.records),recovery:structuredClone(current.state.recovery),generation:current.state.sourceGeneration}));
  const open=async()=>{await form.locator('button').click();await dialog.waitFor();};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
  const action=async(selector,kind)=>{
   const count=posts.length,version=await page.evaluate(()=>current.version);
   const response=kind==='apply'?await sendReviewedApply(page,page.locator(selector),ok):(await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),page.locator(selector).click()]))[0];
   ok(response.status()===200,'response_'+kind);
   await page.waitForFunction(v=>!busy&&!authInFlight&&!pendingRequest&&current?.version===v,version+1);
   ok(posts.length===count+1&&posts.at(-1).request.action===kind,'exact_explicit_'+kind);
  };
  const verify=async before=>{
   const actual=await original(),review=await page.evaluate(()=>structuredClone(current.state.review));
   ok(actual.actor===before.actor&&actual.workspace===before.workspace,'same_account_workspace');ok(actual.version===before.version+1,'exact_revision');
   for(const k of ['active','history','records','recovery','generation'])ok(JSON.stringify(actual[k])===JSON.stringify(before[k]),'preserved_'+k);
   ok(review.kind==='time'&&review.target.cadence.at==='20:00'&&review.base===before.active.version&&!review.member&&!review.trainer,'matching_pending_time_not_approved');
   ok(await page.evaluate(()=>current.state.review.source===current.state.sourceHash&&current.state.review.sourceRevision===current.state.sourceRevision),'matching_source_revision');
   ok((await page.locator('#message').textContent()).startsWith(await page.evaluate(()=>FMZPanels.checkinTimeWords.saved[language])),'bound_success_no_application');
   ok(await page.locator('#message [data-tab=review]').isVisible(),'separate_review_link');
  };
  const capture=async suffix=>{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`checkin-time-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const geometry=async()=>{
   const g=await dialog.evaluate(d=>{const r=d.getBoundingClientRect(),h=d.querySelector('h2').getBoundingClientRect();return {top:r.top,bottom:r.bottom,view:innerHeight,hTop:h.top,overflow:d.scrollWidth>d.clientWidth,buttons:[...d.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return {width:x.width,height:x.height};})};});
   ok(g.top>=0&&g.bottom<=g.view&&g.hTop>=0,'visible_heading_and_bounded_dialog');ok(!g.overflow,'modal_no_horizontal_overflow');for(const b of g.buttons)ok(b.width>=44&&b.height>=44,'touch_size');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page_no_overflow');
  };
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('notice'+(index+1));await input.selectOption('20:00');
   checkpoint='other_dirty_input';const initialValue=await last.inputValue(),count=posts.length;await last.fill(initialValue==='8'?'7':'8');const typed=await last.inputValue();await open();ok(await send.isDisabled(),'other_dirty_blocks_time');await close();ok(await last.inputValue()===typed&&await last.evaluate(e=>e===document.activeElement),'cancel_keeps_other_input_and_focus');ok(await input.inputValue()==='20:00'&&posts.length===count,'time_choice_retained_no_save');await last.fill(initialValue);
   checkpoint='review_keyboard';await open();ok(await dialog.locator('h2').evaluate(e=>e===document.activeElement),'heading_focused');await geometry();for(let i=0;i<5;i++){await page.keyboard.press('Tab');ok(await page.evaluate(()=>!document.hasFocus()||!!document.activeElement?.closest('#checkin-time-review-dialog')),'modal_keyboard_containment');}
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(await input.inputValue()==='20:00'&&await input.evaluate(e=>e===document.activeElement),'escape_keeps_time_and_focus');await open();await capture('review');
   if(index===2){await page.evaluate(()=>document.documentElement.style.zoom='2');await geometry();await capture('zoom200');await page.evaluate(()=>document.documentElement.style.zoom='');}
   checkpoint='conflict';mode='reject';const rejected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await send.click();ok((await rejected).status()===409,'known_conflict');await page.waitForFunction(()=>!busy&&document.querySelector('[data-checkin-time-feedback]')?.textContent===FMZPanels.checkinTimeWords.unverified[language]);ok(await input.inputValue()==='20:00','409_keeps_choice');await close();
   checkpoint='explicit_time_proposal';const before=await original();await open();await action('[data-checkin-time-send]','edit');await dialog.waitFor({state:'detached'});await verify(before);
   await open();ok(await send.isDisabled(),'same_pending_time_does_not_replace_proposal');await close();
   checkpoint='separate_confirm_apply';await page.locator('#message [data-tab=review]').click();await page.locator('[data-action=confirm]').waitFor();const beforePlan=await page.evaluate(()=>current.state.active.version);await action('[data-action=confirm]','confirm');ok(await page.evaluate(()=>current.state.active.version)===beforePlan,'confirm_does_not_apply');await action('[data-action=apply]','apply');ok(await page.evaluate(()=>current.state.active.version)===beforePlan+1,'apply_new_plan_version');ok(await page.evaluate(()=>current.state.active.cadence.at)==='20:00','explicit_application_only');await logout();
   checkpoint='bad_readback';await login('unreadnotice'+(index+1));await input.selectOption('20:00');const oldState=await page.evaluate(()=>JSON.stringify(current.state));mode='bad_readback';await open();const bad=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await send.click();ok((await bad).status()===200,'HTTP200_not_sufficient');await page.waitForFunction(()=>!busy&&document.querySelector('[data-checkin-time-feedback]')?.textContent===FMZPanels.checkinTimeWords.unverified[language]);ok(await input.inputValue()==='20:00','bad_readback_retains_choice');ok(await page.evaluate(()=>JSON.stringify(current.state))===oldState,'bad_readback_not_adopted');await close();await logout();
   checkpoint='lost_response';await login('lostnotice'+(index+1));await input.selectOption('20:00');const lostBefore=await original();mode='lost';await open();await send.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const payload=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();const retryCount=posts.length;await page.locator('#message button').click();await dialog.waitFor();ok(posts.length===retryCount,'retry_review_zero_posts');await close();ok(await page.locator('#message button').isVisible(),'retry_cancel_keeps_button');await page.locator('#message button').click();await dialog.waitFor();await action('[data-checkin-time-send]','edit');ok(JSON.stringify(posts.at(-1))===payload,'same_original_request');await verify(lostBefore);await logout();
   checkpoint='consent_precedence';await login('trainee'+(index+1));await input.selectOption('20:00');mode='consent';await open();const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await send.click();ok((await denied).status()===200,'response_before_access_loss');await settle();ok(await page.evaluate(()=>current?.state.consent===false),'revoked_access_adopted');ok(await dialog.count()===0&&await form.count()===0,'old_editor_removed');await logout();
   checkpoint='missing_source';await login('cohesion'+(index+1));ok(await input.isDisabled(),'missing_records_disable_time');await logout();
   checkpoint='session_loss';await login('routea');await input.selectOption('20:00');mode='expired';await open();await send.click();await page.locator('#login').waitFor();await settle();ok(await form.count()===0&&await dialog.count()===0,'session_loss_clears_private_view');
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>['edit','confirm','apply'].includes(p.request.action)),'no_implicit_recovery_or_other_action');ok(posts.filter(p=>p.request.action==='edit').every(p=>p.request.data.domain==='time'),'only_existing_time_edit');
  }catch(error){error.diagnostic={checkpoint,lang,theme,width,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,state:await page.evaluate(()=>({busy,authInFlight,tab,hasCurrent:!!current,dialog:!!document.querySelector('#checkin-time-review-dialog')})).catch(()=>null)};try{await capture('failure');}catch(captureError){error.diagnostic.capture_error=captureError.name;}throw error;}
  finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS,images,synthetic_http_auth:true,database:false,durable:false,hosted:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',class:e.name,check:/^[a-z0-9_]+$/.test(e.message)?e.message:'browser_operation',diagnostic:e.diagnostic}));process.exitCode=1;});
