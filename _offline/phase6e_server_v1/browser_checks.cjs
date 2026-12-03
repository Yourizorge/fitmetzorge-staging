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
const fs=require('node:fs'),path=require('node:path');
(async()=>{let raw='';for await(const chunk of process.stdin)raw+=chunk;const c=JSON.parse(raw);
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(c.url))throw Error('loopback');
const {chromium}=require(c.playwright),browser=await chromium.launch({headless:true});let checks=0,stage='login';const screenshots=[],http=[],errors=[];
const check=(v,m)=>{if(!v)throw Error(m);checks++;};
try{const context=await browser.newContext(),page=await context.newPage();page.on('pageerror',e=>errors.push(e.name));
page.on('response',async r=>{const p=new URL(r.url()).pathname;if(p.startsWith('/api/')){let detail={};try{const v=await r.json();if(typeof v.code==='string'&&/^[a-z_]+$/.test(v.code))detail={code:v.code,class:v.class,sqlstate:v.sqlstate,frames:v.frames};}catch{}http.push({path:p,status:r.status(),...detail});}});
await context.route('**/*',route=>{if(new URL(route.request().url()).origin!==c.url)return route.abort();return route.continue();});
async function login(role){await page.goto(c.url);await page.locator('#login').waitFor({state:'visible'});await page.locator('[name=email]').fill(c.accounts[role].email);await page.locator('[name=password]').fill(c.accounts[role].password);await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});}
await login('b');check(await page.locator('#status').innerText().then(x=>x.includes('Lid')),'member_role');
async function saved(locator,expectedAction){
 const before=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version}));
 check(typeof expectedAction==='string'&&expectedAction.length>0,'expected_action_required');
 const r=expectedAction==='apply'?await sendReviewedApply(page,locator,check):(await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST'),locator.click()]))[0];
 const payload=r.request().postDataJSON(),ack=await r.json();
 if(r.status()!==200)http.push({path:'/api/action',status:r.status(),code:ack.code,class:ack.class,frames:ack.frames});
 check(r.status()===200,'action_saved');check(payload.request.action===expectedAction&&payload.workspace===before.workspace&&payload.version===before.version,'saved_request_binding');
 check(Number.isSafeInteger(ack.version)&&ack.version===before.version+(expectedAction==='notice_seen'?0:1)&&ack.idempotent===false,'saved_version_ack');
 await page.waitForFunction(()=>!busy&&!authInFlight);
 const after=await page.evaluate(()=>({actor:current?.actor,workspace:current?.workspace,version:current?.version}));
 check(after.actor===before.actor&&after.workspace===before.workspace&&after.version===ack.version,'saved_version_readback');
 if(expectedAction==='recovery')check(await page.evaluate(data=>{const row=current.state.recovery.rows.find(x=>x.id===data.id);return row?.version===data.version+1&&row.value===data.value&&document.querySelector('#message').textContent===FMZPanels.recoveryWords.saved[language];},payload.request.data),'recovery_value_version_and_feedback');
}
async function logout(){const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/logout'&&r.request().method()==='POST'),page.locator('#logout').click()]);check(r.status()===200,'logout_confirmed');await page.waitForFunction(()=>!authInFlight&&!busy);await page.locator('#login').waitFor({state:'visible'});}
async function snapshot(){return page.evaluate(()=>fetch('/api/today').then(r=>r.json()).then(j=>j.views[0].state));}
stage='viewport_matrix';for(const width of [320,390,768,1280])for(const lang of ['0','1','2'])for(const theme of ['light','dark']){
await page.setViewportSize({width,height:900});await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
for(const tab of ['today','training','nutrition','recovery','intake','review','history']){
await page.locator(`[data-tab=${tab}]`).click();check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow_'+width+'_'+lang+'_'+tab);}
if(width===390||width===1280){await page.locator('[data-tab=training]').click();const file=`integration-${width}-${lang}-${theme}.png`;await page.screenshot({path:path.join(c.screenshots,file),fullPage:false});screenshots.push(file);}}
stage='record_reload_relogin';await page.locator('#lang').selectOption('0');await page.locator('[data-tab=training]').click();const first=page.locator('form[data-record]').first();
await first.locator('[name=load]').fill('0');await first.locator('[name=reps]').fill('8');await first.locator('[name=rir]').fill('0');await first.locator('[name=rpe]').fill('');await first.locator('button').click();await page.locator('#message').filter({hasText:'Opgeslagen'}).waitFor();
await page.reload();await page.locator('#app').waitFor({state:'visible'});await page.locator('[data-tab=training]').click();check(await page.locator('form[data-record]').first().locator('[name=rir]').inputValue()==='0','reload_zero');
await logout();await login('b');await page.locator('[data-tab=training]').click();check(await page.locator('form[data-record]').first().locator('[name=reps]').inputValue()==='8','relogin_durable');
stage='B_complete_review_apply_restore';await saved(page.locator('[data-action=finish_workout]').first(),'finish_workout');
check((await snapshot()).workoutClosures.length===1,'B_explicit_closure');
await page.locator('[data-tab=review]').click();const exercise=page.locator('form[data-exercise]').first();await exercise.locator('[name=reps]').fill('11');await saved(await openActionReview(page,exercise.locator('button'),'#training-edit-dialog','[data-training-edit-send]',check),'edit');
let state=await snapshot();check(state.active.version===1&&state.review.target.training.sessions[0].exercises[0].reps===11,'B_draft_not_applied');
await page.setViewportSize({width:390,height:900});await page.screenshot({path:path.join(c.screenshots,'integration-B-review.png'),fullPage:true});screenshots.push('integration-B-review.png');
await saved(page.locator('[data-action=confirm]'),'confirm');check((await snapshot()).active.version===1,'B_confirm_not_apply');await saved(page.locator('[data-action=apply]'),'apply');
const portion=page.locator('form[data-portion]').first();await portion.locator('[name=grams]').fill('225');await saved(await openActionReview(page,portion.locator('button'),'#nutrition-plan-review-dialog','[data-nutrition-plan-send]',check),'edit');await saved(page.locator('[data-action=confirm]'),'confirm');await saved(page.locator('[data-action=apply]'),'apply');
state=await snapshot();check(state.active.version===3&&state.active.nutrition.meals[0].items[0].grams===225,'B_exact_portion_applied');
await page.locator('[data-tab=history]').click();await saved(await openActionReview(page,page.locator('[data-action=restore][data-version="2"]'),'#restore-review-dialog','[data-restore-send]',check),'restore');await page.locator('[data-tab=review]').click();await saved(page.locator('[data-action=confirm]'),'confirm');await saved(page.locator('[data-action=apply]'),'apply');
state=await snapshot();check(state.active.version===4&&state.history.length===4&&state.history.at(-1).restores===2,'B_restore_new_version');
stage='server_boundaries';const boundaries=await page.evaluate(async()=>{const today=await fetch('/api/today').then(r=>r.json());const plain=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});const role=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF':today.csrf},body:JSON.stringify({workspace:today.views[0].workspace,request_id:crypto.randomUUID(),version:today.views[0].version,request:{action:'approve',data:{}}})});return [plain.status,role.status];});check(boundaries.every(x=>x===403),'csrf_and_client_role_denied');
await logout();await login('trainer');check((await page.locator('#tabs [data-tab]').evaluateAll(es=>es.map(e=>e.dataset.tab))).join(',')==='clients,today,review,account','trainer_minimal_tabs');check(!(await page.locator('#content').innerText()).includes('Rijst'),'trainer_no_food_log');
stage='A_separate_roles';await logout();await login('a');await page.locator('[data-tab=recovery]').click();const recovery=page.locator('form[data-recovery]').last();await recovery.locator('[name=value]').fill('6');await recovery.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();await saved(page.locator('[data-recovery-send]'),'recovery');await page.locator('[data-tab=review]').click();await saved(page.locator('[data-action=confirm]'),'confirm');
check((await snapshot()).status==='trainer_pending','A_requires_trainer');await logout();await login('trainer');await page.locator('[data-tab=review]').click();await saved(page.locator('[data-action=approve]'),'approve');
check((await snapshot()).active.version===1,'A_approval_not_apply');await logout();await login('a');await page.locator('[data-tab=review]').click();await saved(page.locator('[data-action=apply]'),'apply');check((await snapshot()).active.version===2,'A_separate_application');
stage='comparison_outbox';await page.locator('[data-tab=today]').click();await saved(page.locator('[data-compare]'),'compare_window');
check((await snapshot()).comparison.facts.length===4,'complete_comparison');await page.locator('[data-notice]').first().click();await page.locator('[data-notice-mark]').waitFor();await saved(page.locator('[data-notice-mark]'),'notice_seen');
await page.reload();await page.locator('#app').waitFor({state:'visible'});
check(await page.evaluate(()=>fetch('/api/today').then(r=>r.json()).then(j=>j.views[0].notices.some(n=>n.status==='seen'))),'notice_seen_survives_reload');
await page.locator('#content details').first().locator('summary').click();await page.locator('[data-guide="1"]').click();await page.locator('#content details').first().locator('summary').click();check(await page.locator('#content').innerText().then(x=>x.includes('herstelregistratie')),'guided_expectation');
await logout();await page.locator('#login').waitFor({state:'visible'});const noLogin=await page.evaluate(()=>fetch('/api/today').then(r=>r.status));check(noLogin===403,'signed_out_denied');check(errors.length===0,'browser_errors');
await context.close();console.log(JSON.stringify({status:'PASS',checks,viewports:[320,390,768,1280],languages:['NL','EN','DE'],themes:['light','dark'],screenshots,physical_phone_test:false,hosted_calls:0}));
}catch(e){console.log(JSON.stringify({status:'NO_GO',stage,checks,error:e.message.slice(0,150),http,errors}));process.exitCode=2;}finally{await browser.close();}})();
