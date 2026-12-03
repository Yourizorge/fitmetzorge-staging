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
// MAIN EXECUTES ONLY, against a fresh existing cohesion preview. Real forms/UI,
// synthetic HTTP/Auth + process-memory domain. Not PG/Auth/durable evidence.
// No server startup, dependency install, account creation or background retry.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const D=require('./domain.cjs'),T=require('../../training-rules-demo/model.js');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
const same=(a,b)=>D.canonical(a)===D.canonical(b),wire=x=>JSON.parse(JSON.stringify(x));
function rawState(view){
 const s=structuredClone(view.state);
 for(const key of ['editorOptions','plannedNutrition','progress','comparisonExample','foodSummary','reflections','unresolvedComparisons'])delete s[key];
 s.records=s.records.map(({source,...row})=>row);return s;
}
function selection(view,effort=false){
 const s=rawState(view),p=s.review?.target||s.active,row=p.training.sessions[0].exercises[0];
 const c=s.pair.training.fixture.catalog,i=s.pair.training.fixture.intake,r=T.selectRule(c,i,row.role);
 const choices=T.eligible(c,i,r),values=[...new Set([row.reps,r.reps.min,r.reps.max])];
 for(const option of choices)for(const reps of values){
  const data={domain:'training_exercise',value:{session:0,index:0,exercise:option.id,sets:row.sets,reps,rest:row.rest,
   rir:effort?0:row.rir,rpe:effort?r.rpe.max:row.rpe}};
  try{
   const next=D.transition(s,{action:'edit',data},'member');
   if(!same(next.review.target,p))return {data,rule:r,old:row,choices};
  }catch{/* Candidate selection only: finite original rule choices, never a request. */}
 }
 throw Error('fixture_no_valid_changed_exercise');
}
function sourceHashes(){
 return Object.fromEntries(['training_edit_browser.cjs','training_edit_review.js','training_edit_ui.js','ui.js','panels.js',
  'domain.cjs','meal_moment_preview.cjs','../../training-rules-demo/model.js','../../training-rules-demo/catalog.js',
  '../../coach-review-demo/catalog.js','../../independent-intake-demo/data.js'].map(name=>[
   name,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,name))).digest('hex')]));
}
function secondary(error,phase){if(error&&typeof error==='object'){
 const prior=error.diagnostic?.secondary||[];error.diagnostic={...error.diagnostic,secondary:[...prior,phase]};
}}
async function run(url,playwright,output,channel='msedge',combinationSelection='all'){
 const selected=combinationSelection==='all'?COMBOS.map((_,i)=>i):String(combinationSelection).split(',').map(Number);
 if(!selected.length||new Set(selected).size!==selected.length||selected.some(i=>!Number.isInteger(i)||i<0||i>=COMBOS.length))throw Error('combination_selection');
 const u=new URL(url);if(u.origin!==url||u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.username||u.password)throw Error('preview_loopback');
 const sources=sourceHashes(),browser=await require(playwright).chromium.launch({headless:true,channel});
 const images=[],counts=[];let checks=0,primary;
 const ok=(value,code)=>{assert.ok(value,code);checks++;};
 try{for(const [index,[lang,theme,width]]of COMBOS.entries()){if(!selected.includes(index))continue;
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  let page,failed,checkpoint='bootstrap',mode='normal',tamper=null,setupPostCount=0;
  const posts=[],errors=[],traffic=[];
  try{
   page=await context.newPage();page.setDefaultTimeout(10000);
   page.on('pageerror',()=>errors.push('page_exception'));
   await context.route('**/*',async route=>{
    const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
    if(target.pathname.startsWith('/api/'))traffic.push({path:target.pathname,method:request.method()});
    if(target.pathname==='/api/action'){
     const payload=request.postDataJSON();posts.push(payload);
     if(payload.request.action==='edit'&&['training_session','training_exercise'].includes(payload.request.data?.domain)){
      if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
      if(mode==='expired'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
      if(mode==='lost'){
       mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'synthetic_commit_before_lost_reply');
       return route.abort('failed');
      }
      if(['bad_readback','consent'].includes(mode)){tamper={mode,workspace:payload.workspace};mode='normal';}
     }
    }
    if(target.pathname==='/api/today'&&tamper){
     const injected=tamper;tamper=null;const response=await route.fetch(),body=await response.json();
     const v=body.views.find(v=>v.workspace===injected.workspace);assert.ok(v,'fixture_original_workspace');
     if(injected.mode==='consent')v.state.consent=false;
     else{assert.equal(v.state.review?.kind,'training_exercise','fixture_original_proposal');v.state.review.target.training.sessions[0].exercises[0].reps++;}
     return route.fulfill({response,json:body});
    }
    return route.continue();
   });
   const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
   const snapshot=()=>page.evaluate(()=>structuredClone(current));
   const present=async()=>{await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
   const login=async name=>{
    await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');
    await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await present();
   };
   const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
   const exercise=page.locator('form[data-exercise="0:0"]'),session=page.locator('form[data-session="0"]');
   const dialog=page.locator('#training-edit-dialog'),send=page.locator('[data-training-edit-send]'),cancel=page.locator('[data-training-edit-cancel]');
   const training=async()=>{await page.locator('#tab-training').click();await exercise.waitFor();};
   const values=form=>form.evaluate(f=>Object.fromEntries([...f.elements].filter(e=>e.name).map(e=>[e.name,e.value])));
   const fill=async data=>{
    if(data.domain==='training_session'){await session.locator('[name=day]').selectOption(data.value.day);return;}
    for(const key of ['exercise','sets','reps','rest','rir','rpe']){
     const value=data.value[key];if(key==='exercise')await exercise.locator('[name=exercise]').selectOption(value);
     else await exercise.locator('[name='+key+']').fill(value===null?'':String(value));
    }
   };
   const open=async(form=exercise)=>{await form.locator('button').click();await dialog.waitFor();};
   const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
   const waitReply=()=>page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST');
   const submit=async(selector,action)=>{
    const before=await snapshot(),count=posts.length;
    const response=action==='apply'?await sendReviewedApply(page,page.locator(selector),ok):(await Promise.all([waitReply(),page.locator(selector).click()]))[0];
    ok(response.status()===200,'response_'+action);
    await page.waitForFunction(v=>!busy&&!authInFlight&&!pendingRequest&&current?.version===v+1,before.version);
    ok(posts.length===count+1&&posts.at(-1).request.action===action,'one_explicit_'+action);
    return before;
   };
   const verify=async(before,data)=>{
    const after=await snapshot();ok(after.actor===before.actor&&after.workspace===before.workspace,'same_actor_workspace');
    ok(after.version===before.version+1,'exact_revision');
    const expected=wire(D.view(D.transition(rawState(before),{action:'edit',data},'member')));
    ok(same(after.state,expected),'independent_exact_domain_after');
    for(const k of ['active','history','records','recordHistory','completion','closed','dayClose','dayHistory'])
     ok(same(after.state[k]??null,before.state[k]??null),'preserved_'+k);
    ok(after.state.review.member===false&&after.state.review.trainer===false,'approvals_reset');
    ok((await page.locator('#message').textContent())===await page.evaluate(()=>FMZTrainingEditUI.words.saved[language]),'matching_saved_message');
   };
   const save=async(before,data,form=exercise)=>{
    await open(form);await submit('[data-training-edit-send]','edit');await dialog.waitFor({state:'detached'});await verify(before,data);
   };
   const capture=async suffix=>{
    fs.mkdirSync(output,{recursive:true});const file=path.join(output,`training-edit-${lang}-${theme}-${width}-${suffix}.png`);
    await captureStable(page,file);images.push(file);
   };
   const geometry=async()=>{
    const g=await dialog.evaluate(async d=>{
     const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const rect=e=>{const x=e.getBoundingClientRect();return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width,height:x.height};};
     d.scrollTop=0;await frame();const box=rect(d),heading=rect(d.querySelector('h2')),labels=[...d.querySelectorAll('dt')].map(rect),buttons=[];
     for(const b of d.querySelectorAll('button')){b.scrollIntoView({block:'nearest'});await frame();buttons.push({button:rect(b),box:rect(d)});}
     d.scrollTop=0;await frame();return {box,heading,labels,buttons,width:innerWidth,height:innerHeight,noOverflow:d.scrollWidth<=d.clientWidth};
    });
    ok(g.box.left>=-1&&g.box.right<=g.width+1&&g.box.top>=-1&&g.box.bottom<=g.height+1,'dialog_in_viewport');
    ok(g.heading.top>=g.box.top&&g.heading.bottom<=g.box.bottom,'heading_visible');ok(g.noOverflow,'dialog_no_horizontal_overflow');
    ok(g.labels.every(r=>r.width>=80&&r.height<150),'readable_labels');
    ok(g.buttons.length===2&&g.buttons.every(r=>r.button.width>=44&&r.button.height>=44&&r.button.top>=r.box.top&&r.button.bottom<=r.box.bottom+1),'buttons_reachable_touch_size');
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page_no_overflow');
   };
   const localizedExercise=async(choice)=>{
    const label=choice.old.exercise,candidate=choice.choices.find(e=>e.id===label),caption=Array.isArray(candidate.label)?candidate.label[Number(lang)]:candidate.label;
    const expected=await page.evaluate(c=>FMZTrainingEditUI.words.before[language]+': '+c,caption);
    ok((await dialog.locator('dd').first().locator('span').textContent())===expected,'single_locale_exercise_label');
   };
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);
   await login('next'+(index+1));await training();
   checkpoint='null_and_dirty';const initial=await snapshot(),choice=selection(initial),count=posts.length;
   ok(initial.state.active.version===1&&initial.state.review===null,'fresh_fixture_required');
   ok(choice.old.rir===null&&choice.old.rpe===null,'original_null_efforts');
   await fill(choice.data);ok(await exercise.locator('[name=rir]').inputValue()===''&&await exercise.locator('[name=rpe]').inputValue()==='','null_stays_empty');
   const drafted=await values(exercise),other=page.locator('form[data-exercise="0:1"] [name=reps]'),oldOther=await other.inputValue();
   await other.fill(String(Number(oldOther)+1));await open();ok(await send.isDisabled(),'other_dirty_form_blocks');
   ok((await page.locator('[data-training-edit-feedback]').textContent())===await page.evaluate(()=>FMZTrainingEditUI.words.dirty[language]),'dirty_explained');
   await close();ok(await other.inputValue()===String(Number(oldOther)+1)&&same(await values(exercise),drafted),'cancel_preserves_both_forms');
   ok(posts.length===count,'dirty_cancel_zero_posts');await other.fill(oldOther);
   checkpoint='review_cancel_escape';await open();await localizedExercise(choice);await geometry();
   ok(await dialog.locator('h2').evaluate(e=>e===document.activeElement),'heading_focused');
   for(let i=0;i<5;i++){await page.keyboard.press('Tab');ok(await page.evaluate(()=>!document.hasFocus()||!!document.activeElement?.closest('#training-edit-dialog')),'modal_keyboard_containment');}
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   ok(same(await values(exercise),drafted)&&posts.length===count,'escape_retains_input_zero_posts');
   ok(await exercise.evaluate(f=>f.contains(document.activeElement)),'escape_returns_form_focus');
   await page.locator('#tab-review').click();await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-stay]').click();
   ok(same(await values(exercise),drafted),'navigation_stay_retains_training_input');
   await open();await capture('review');if(index===2){await page.evaluate(()=>document.documentElement.style.zoom='2');await geometry();await capture('zoom200');await page.evaluate(()=>document.documentElement.style.zoom='');}
   checkpoint='changed_form_after_review';await exercise.locator('[name=reps]').evaluate((e,value)=>{e.value=String(value);e.dispatchEvent(new Event('input',{bubbles:true}));},choice.data.value.reps+1);await send.click();
   ok(await send.isDisabled()&&posts.length===count,'changed_input_cannot_send_reviewed_payload');await close();await fill(choice.data);
   checkpoint='conflict';mode='reject';await open();let response=waitReply();await send.click();ok((await response).status()===409,'known_conflict');await settle();
   ok(same((await snapshot()).state,initial.state)&&same(await values(exercise),drafted),'conflict_retains_state_and_input');
   ok(await page.evaluate(()=>pendingRequest===null),'known_conflict_not_unknown_commit');await close();
   checkpoint='null_proposal';await save(initial,choice.data);ok(posts.at(-1).request.data.value.rir===null&&posts.at(-1).request.data.value.rpe===null,'null_payload_not_zero');await logout();

   checkpoint='explicit_effort_setup';await login('intake'+(index+1));const setup=await snapshot();
   ok(setup.state.active.version===1&&setup.state.review===null,'fresh_effort_fixture_required');
   const setupStart=posts.length;await page.locator('#tab-intake').click();const intake=page.locator('#intake-form');
   await intake.locator('[name=rir]').check();await intake.locator('[name=rpe]').check();
   const extraDay=T.days.find(d=>!setup.state.pair.training.fixture.intake.days.includes(d));
   if(extraDay)await intake.locator('[name=days][value='+extraDay+']').check();
   await intake.locator('button').click();await page.locator('#intake-review-dialog').waitFor();await submit('[data-intake-send]','intake');
   await page.locator('[data-action=build]').click();await page.locator('#intake-review-dialog').waitFor();await submit('[data-intake-send]','build');
   await page.locator('#tab-review').click();await submit('[data-action=confirm]','confirm');await submit('[data-action=apply]','apply');setupPostCount=posts.length-setupStart;ok(setupPostCount===4,'four_explicit_setup_actions');await training();
   checkpoint='integer_effort_rules';const effortBefore=await snapshot(),effort=selection(effortBefore,true),effortCount=posts.length;
   await fill(effort.data);await exercise.locator('[name=rpe]').fill('7.5');await exercise.locator('button').click();
   ok(await dialog.count()===0&&posts.length===effortCount&&await exercise.locator('[name=rpe]').inputValue()==='7.5','fractional_rpe_not_coerced_or_sent');
   await exercise.locator('[name=rpe]').fill('');await exercise.locator('button').click();ok(await dialog.count()===0&&posts.length===effortCount,'required_rpe_null_not_zero');
   await fill(effort.data);ok(await exercise.locator('[name=rir]').inputValue()==='0','rir_zero_retained');
   await save(effortBefore,effort.data);ok(posts.at(-1).request.data.value.rir===0&&Number.isSafeInteger(posts.at(-1).request.data.value.rpe),'independent_integer_effort_payload');
   checkpoint='session_edit_resets_confirmed_proposal';await page.locator('#tab-review').click();await submit('[data-action=confirm]','confirm');await training();
   const sessionBefore=await snapshot(),target=sessionBefore.state.review.target;
   const day=sessionBefore.state.pair.training.fixture.intake.days.find(d=>!target.training.sessions.some(w=>w.day===d));ok(!!day,'source_has_unused_training_day');
   const dayData={domain:'training_session',value:{session:0,day}};await fill(dayData);await save(sessionBefore,dayData,session);await logout();

   checkpoint='bad_readback';await login('unreadnotice'+(index+1));await training();const badBefore=await snapshot(),bad=selection(badBefore);await fill(bad.data);
   const badDraft=await values(exercise),badCount=posts.length;mode='bad_readback';await open();response=waitReply();await send.click();ok((await response).status()===200,'http200_not_saved_proof');await settle();
   ok(same((await snapshot()).state,badBefore.state),'corrupt_after_not_adopted');ok(same(await values(exercise),badDraft),'corrupt_after_retains_input');
   ok((await page.locator('[data-training-edit-feedback]').textContent())===await page.evaluate(()=>FMZTrainingEditUI.words.unverified[language]),'bad_readback_no_success');ok(posts.length===badCount+1,'no_automatic_retry');await close();await logout();

   checkpoint='lost_response_exact_retry';await login('lostintake'+(index+1));await training();const lostBefore=await snapshot(),lost=selection(lostBefore);await fill(lost.data);
   mode='lost';await open();await send.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const payload=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();
   await open();ok(await send.isDisabled(),'unknown_request_blocks_new_request');await close();const retryCount=posts.length;
   await page.locator('#message button').click();await dialog.waitFor();ok(posts.length===retryCount,'retry_requires_review');await close();
   ok(await page.locator('#message button').isVisible()&&await page.evaluate(()=>JSON.stringify(pendingRequest))===payload,'cancel_retry_retains_exact_original');
   await page.locator('#message button').click();await dialog.waitFor();await submit('[data-training-edit-send]','edit');await dialog.waitFor({state:'detached'});
   ok(JSON.stringify(posts.at(-1))===payload,'same_retry_id_version_action_and_data');await verify(lostBefore,lost.data);await logout();

   checkpoint='cleared_retry_context';await login('lostnotice'+(index+1));await training();const clearedBefore=await snapshot(),cleared=selection(clearedBefore);await fill(cleared.data);
   mode='lost';await open();await send.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);await close();await page.locator('#message button').click();await dialog.waitFor();
   const clearedCount=posts.length;await page.evaluate(()=>{pendingRequest=null;}); // explicit UI fault injection, never a server write
   await send.click();await settle();ok(posts.length===clearedCount,'cleared_pending_cannot_dispatch_stale_retry');
   ok(same((await snapshot()).state,clearedBefore.state),'cleared_context_no_fake_adoption');await close();await logout();

   checkpoint='consent_precedes_success';await login('notice'+(index+1));await training();const denied=selection(await snapshot());await fill(denied.data);
   mode='consent';await open();response=waitReply();await send.click();ok((await response).status()===200,'original_response_before_access_loss');await settle();
   ok(await page.evaluate(()=>current?.state.consent===false),'revoked_readback_has_priority');
   ok(await dialog.count()===0&&await exercise.count()===0,'no_old_training_editor_after_revoke');await logout();
   checkpoint='session_loss';await login('cohesion'+(index+1));await training();await fill(selection(await snapshot()).data);mode='expired';await open();await send.click();
   await page.locator('#login').waitFor();await settle();ok(await dialog.count()===0&&await page.locator('#content').textContent()==='','session_loss_clears_private_view');
   await login('trainee'+(index+1));await page.locator('#tab-training').click();ok(await exercise.count()===0&&await session.count()===0,'route_a_no_member_training_editor');await logout();
   ok(errors.length===0,'no_page_exception');
   ok(posts.every(p=>['intake','build','confirm','apply'].includes(p.request.action)||p.request.action==='edit'&&['training_exercise','training_session'].includes(p.request.data?.domain)),'only_declared_explicit_actions');
   counts.push({combination:index,action_posts:posts.length,fixture_setup_posts:setupPostCount,
    training_edit_posts:posts.filter(p=>p.request.action==='edit').length,today_reads:traffic.filter(x=>x.path==='/api/today'&&x.method==='GET').length});
  }catch(error){
   failed=error;error.diagnostic={...error.diagnostic,checkpoint,lang,theme,width,action_count:posts.length,
    actions:posts.map(p=>p.request.action),mode,page_errors:errors};
   if(page)try{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`training-edit-${lang}-${theme}-${width}-failure.png`);await captureStable(page,file);images.push(file);}
   catch{secondary(error,'failure_capture');}
   throw error;
  }finally{try{await context.close();}catch(error){if(failed)secondary(failed,'context_close');else throw error;}}
 }
 ok(same(sources,sourceHashes()),'sources_unchanged_during_browser');
 }catch(error){primary=error;throw error;}
 finally{try{await browser.close();}catch(error){if(primary)secondary(primary,'browser_close');else throw error;}}
 return {status:'UI_PASS',checks,combinations:selected.map(i=>COMBOS[i]),selected_indices:selected,full_combinations:COMBOS,images,counts,sources,
  synthetic_http_auth:true,database:false,durable:false,hosted:false,
  scope:'actual candidate UI; existing fixture accounts and original domain in process memory; not integration evidence'};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(error=>{
 console.error(JSON.stringify({status:'FAIL',class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic}));process.exitCode=1;
});
