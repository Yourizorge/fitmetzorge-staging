'use strict';
// Real browser on the existing loopback candidate; HTTP/Auth/DB remain doubles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,output){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});
 const results=[],images=[];let checks=0;
 const ok=(v,label)=>{assert.ok(v,label);checks++;};
 try{for(let index=0;index<12;index++){
  const lang=String(Math.floor(index/4)),theme=Math.floor(index%4/2)?'dark':'light',width=index%2?1440:390;
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage();
  page.setDefaultTimeout(10000);const errors=[],writes=[];
  page.on('pageerror',e=>errors.push(e.name+':'+e.message));
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/action')writes.push(r.postDataJSON());});
  await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await login((index<6?'cohesion':'next')+(index%6+1));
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
   ok((await card.innerText()).includes(['Training afgerond.','Workout completed.','Training abgeschlossen.'][Number(lang)]),'exact_localized_confirmed_popup');
   ok(await card.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),'popup_inside_viewport');
   ok(await card.evaluate(e=>getComputedStyle(e).animationName==='none'),'reduced_motion');
   ok(await page.evaluate(()=>!document.querySelector('.fmz-reward-feedback').contains(document.activeElement)),'popup_does_not_steal_focus');
   fs.mkdirSync(output,{recursive:true});const image=path.join(output,`reward-${lang}-${theme}-${width}.png`);await page.screenshot({path:image});images.push(image);
   await page.locator('[data-reward-dismiss]').focus();await page.keyboard.press('Enter');await card.waitFor({state:'hidden'});
   ok(await card.isHidden(),'keyboard_dismiss');
   await page.locator('#logout').click();await page.locator('#login').waitFor({state:'visible'});ok(await card.isHidden(),'logout_clears_feedback');
   await login('coach'+(index%6+1));await page.locator('#trainer-detail-host').waitFor();
   const detail=page.locator('#trainer-detail-host');await detail.locator('button').first().click();
   await page.locator('#trainer-detail-host [data-td-state=ready]').waitFor();
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'trainer_no_horizontal_overflow');
   ok(writes.length===2,'trainer_read_does_not_mutate');
   ok(errors.length===0,'no_browser_errors:'+errors.join('|'));
   results.push({lang,theme,width,status:'PASS'});
  }catch(e){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`failure-${index}.png`)});fs.writeFileSync(path.join(output,`failure-${index}.json`),JSON.stringify({error:e.message,errors,writes:writes.map(x=>({action:x.request.action,version:x.version})),checks}));throw e;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
