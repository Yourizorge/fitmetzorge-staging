'use strict';
// Main only. Actual candidate UI; HTTP/Auth and persistence are explicit
// existing cohesion fixtures in process memory, not real integration evidence.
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
    if(payload.request.action==='preferences'){
     if(mode==='reject'){mode='normal';return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})});}
     if(mode==='expired'){mode='normal';return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
     if(mode==='lost'){mode='normal';const response=await route.fetch();assert.equal(response.status(),200,'synthetic_commit_before_lost_reply');return route.abort('failed');}
     if(mode==='bad_readback'||mode==='consent'){tamper=mode;mode='normal';}
    }
   }
   if(target.pathname==='/api/today'&&tamper){
    const type=tamper;tamper=null;const response=await route.fetch(),body=await response.json(),v=body.views.find(v=>!v.capabilities.registration12);
    if(type==='bad_readback')v.state.active.version++;else v.state.consent=false;
    return route.fulfill({response,json:body});
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const form=page.locator('form[data-preferences]'),dialog=page.locator('#preferences-review-dialog'),confirm=page.locator('[data-preferences-confirm]'),cancel=page.locator('[data-preferences-cancel]');
  const fields={language:form.locator('[name=language]'),theme:form.locator('[name=theme]'),units:form.locator('[name=units]')};
  const settings=async()=>{await page.locator('#tab-settings').click();await form.waitFor();};
  const login=async name=>{await settle();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);await settings();};
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();};
  const desired={language:['nl','en','de'][(Number(lang)+1)%3],theme:theme==='light'?'dark':'light',units:'imperial'};
  const select=async p=>{for(const k of Object.keys(p))await fields[k].selectOption(p[k]);};
  const values=()=>form.evaluate(f=>Object.fromEntries(['language','theme','units'].map(k=>[k,f.querySelector('[name="'+k+'"]').value])));
  const display=()=>page.evaluate(()=>({language:document.documentElement.lang,theme:document.body.dataset.theme}));
  const snapshot=()=>page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,state:structuredClone(current.state)}));
  const open=async()=>{await form.locator('button').click();await dialog.waitFor();};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'});};
  const waitAction=async(expectedPosts,expectedVersion)=>{
   await page.waitForFunction(v=>!busy&&!authInFlight&&!pendingRequest&&current?.version===v,expectedVersion);
   ok(posts.length===expectedPosts,'exact_action_count');
  };
  const submit=async(before)=>{
   const count=posts.length,response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action'&&r.request().method()==='POST');
   await confirm.click();ok((await response).status()===200,'explicit_preferences_response');
   await waitAction(count+1,before.version+1);await dialog.waitFor({state:'detached'});
  };
  const verify=async(before)=>{
   const after=await snapshot();ok(after.actor===before.actor&&after.workspace===before.workspace,'same_account_workspace');
   ok(after.version===before.version+1,'exact_revision');
   ok(JSON.stringify(after.state.preferences)===JSON.stringify(desired),'exact_preferences');
   for(const k of Object.keys(before.state).filter(k=>!['preferences','revision','audit'].includes(k)))ok(JSON.stringify(after.state[k])===JSON.stringify(before.state[k]),'preserved_'+k);
   // No presentation() reset here: this catches the prior toolbar-refresh bug.
   ok(JSON.stringify(await display())===JSON.stringify({language:desired.language,theme:desired.theme}),'matched_readback_applies_presentation');
   ok((await page.locator('#message').textContent())===await page.evaluate(()=>FMZPanels.preferencesWords.saved[language]),'matching_saved_message');
  };
  const capture=async suffix=>{fs.mkdirSync(output,{recursive:true});const file=path.join(output,`preferences-${lang}-${theme}-${width}-${suffix}.png`);await captureStable(page,file);images.push(file);};
  const geometry=async()=>{
   const g=await dialog.evaluate(d=>{const r=d.getBoundingClientRect(),h=d.querySelector('h2').getBoundingClientRect();return {top:r.top,bottom:r.bottom,view:innerHeight,hTop:h.top,overflow:d.scrollWidth>d.clientWidth,buttons:[...d.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return {width:x.width,height:x.height};}),labels:[...d.querySelectorAll('dt')].map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height};})};});
   ok(g.top>=0&&g.bottom<=g.view&&g.hTop>=0,'visible_heading_and_bounded_dialog');ok(!g.overflow,'modal_no_horizontal_overflow');for(const b of g.buttons)ok(b.width>=44&&b.height>=44,'touch_size');for(const l of g.labels)ok(l.width>=80&&l.height<70,'no_letter_stacked_labels');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page_no_overflow');
  };
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);await login('next'+(index+1));
   checkpoint='unchanged';const original=await snapshot(),count=posts.length;await open();ok(await confirm.isDisabled(),'unchanged_sends_nothing');await close();ok(posts.length===count,'unchanged_zero_post');
   checkpoint='review_cancel';await select(desired);const priorDisplay=await display();await open();ok(await dialog.locator('h2').evaluate(e=>e===document.activeElement),'heading_focused');await geometry();
   for(let i=0;i<5;i++){await page.keyboard.press('Tab');ok(await page.evaluate(()=>!document.hasFocus()||!!document.activeElement?.closest('#preferences-review-dialog')),'modal_keyboard_containment');}
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(JSON.stringify(await values())===JSON.stringify(desired),'escape_keeps_all_input');ok(await form.evaluate(f=>f.contains(document.activeElement)),'cancel_returns_field_focus');ok(posts.length===count,'review_cancel_zero_post');ok(JSON.stringify(await display())===JSON.stringify(priorDisplay),'selection_does_not_apply_early');
   await page.locator('#tab-training').click();await page.locator('#navigation-review-dialog').waitFor();await page.locator('[data-navigation-stay]').click();ok(JSON.stringify(await values())===JSON.stringify(desired),'navigation_stay_retains_preferences');
   await open();await capture('review');if(index===2){await page.evaluate(()=>document.documentElement.style.zoom='2');await geometry();await capture('zoom200');await page.evaluate(()=>document.documentElement.style.zoom='');}
   checkpoint='conflict';mode='reject';const rejected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await rejected).status()===409,'known_conflict');await page.waitForFunction(()=>!busy&&document.querySelector('[data-preferences-feedback]')?.textContent===FMZPanels.preferencesWords.unverified[language]);ok(JSON.stringify(await values())===JSON.stringify(desired),'409_retains_input');ok(JSON.stringify((await snapshot()).state)===JSON.stringify(original.state),'409_retains_state');ok(JSON.stringify(await display())===JSON.stringify(priorDisplay),'409_retains_presentation');await close();
   checkpoint='explicit_save';await open();await submit(original);await verify(original);
   const doneCount=posts.length;await open();ok(await confirm.isDisabled(),'saved_values_cannot_duplicate_new_request');await close();ok(posts.length===doneCount,'no_duplicate_write');
   const refreshed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/today');await page.locator('#connection-check').click();ok((await refreshed).status()===200,'explicit_refresh_read');await settle();ok(JSON.stringify(await display())===JSON.stringify({language:desired.language,theme:desired.theme}),'ordinary_refresh_keeps_saved_presentation');await logout();
   checkpoint='bad_readback';await login('unreadnotice'+(index+1));await select(desired);const badBefore=await snapshot(),badDisplay=await display(),badCount=posts.length;mode='bad_readback';await open();const bad=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await bad).status()===200,'HTTP200_not_sufficient');await page.waitForFunction(()=>!busy&&document.querySelector('[data-preferences-feedback]')?.textContent===FMZPanels.preferencesWords.unverified[language]);ok(posts.length===badCount+1,'no_automatic_retry');ok(JSON.stringify((await snapshot()).state)===JSON.stringify(badBefore.state),'corrupt_state_not_adopted');ok(JSON.stringify(await values())===JSON.stringify(desired),'bad_readback_input_retained');ok(JSON.stringify(await display())===JSON.stringify(badDisplay),'bad_readback_no_presentation_apply');await close();await logout();
   checkpoint='lost_response';await login('lostintake'+(index+1));await select(desired);const lostBefore=await snapshot();mode='lost';await open();await confirm.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const payload=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();const retryCount=posts.length;await page.locator('#message button').click();await dialog.waitFor();ok(posts.length===retryCount,'retry_requires_review');await close();ok(await page.locator('#message button').isVisible(),'retry_cancel_keeps_button');ok(await page.evaluate(()=>JSON.stringify(pendingRequest))===payload,'retry_cancel_keeps_original');await page.locator('#message button').click();await dialog.waitFor();await submit(lostBefore);ok(JSON.stringify(posts.at(-1))===payload,'exact_original_request_id_and_body');await verify(lostBefore);await logout();
   checkpoint='consent_precedence';await login('notice'+(index+1));await select(desired);mode='consent';await open();const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await confirm.click();ok((await denied).status()===200,'original_response_before_access_loss');await settle();ok(await page.evaluate(()=>current?.state.consent===false),'revoked_readback_has_priority');ok(await dialog.count()===0&&await form.count()===0,'no_old_preferences_editor');await logout();
   checkpoint='session_loss';await login('cohesion'+(index+1));await select(desired);mode='expired';await open();await confirm.click();await page.locator('#login').waitFor();await settle();ok(await form.count()===0&&await dialog.count()===0,'session_loss_clears_private_view');
   await login('intake'+(index+1));ok((await snapshot()).state.preferences.units==='metric','new_actor_does_not_inherit_display_units');await logout();
   if(index===0){await loginTrainer();await logout();}
   async function loginTrainer(){await settle();await page.locator('[name=email]').fill('trainer@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();ok(await page.locator('#tab-settings').count()===0&&await form.count()===0,'trainer_no_member_preferences_action');}
   ok(errors.length===0,'no_page_exception');ok(posts.every(p=>p.request.action==='preferences'),'only_explicit_preferences_posts');
  }catch(error){error.diagnostic={checkpoint,lang,theme,width,actions:posts.map(p=>p.request.action),mode,pageErrors:errors,state:await page.evaluate(()=>({busy,authInFlight,tab,hasCurrent:!!current,dialog:!!document.querySelector('#preferences-review-dialog')})).catch(()=>null)};try{await capture('failure');}catch(captureError){error.diagnostic.capture_error=captureError.name;}throw error;}
  finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS,images,synthetic_http_auth:true,database:false,durable:false,hosted:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',class:e.name,check:/^[a-z0-9_]+$/.test(e.message)?e.message:'browser_operation',diagnostic:e.diagnostic}));process.exitCode=1;});
