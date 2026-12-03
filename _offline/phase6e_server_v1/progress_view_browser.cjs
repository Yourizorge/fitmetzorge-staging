'use strict';
// Main executes against the explicit loopback cohesion fixture only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,channel='msedge'){
 const u=new URL(url);if(u.origin!==url||u.hostname!=='127.0.0.1'||u.protocol!=='http:'||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel}),images=[];let checks=0;
 const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(const [index,[lang,theme,width]]of COMBOS.entries()){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  const posts=[],errors=[];let checkpoint='bootstrap',tamper=false;
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/action')posts.push(request.postDataJSON());
   if(target.pathname==='/api/today'&&tamper){tamper=false;const response=await route.fetch(),body=await response.json(),v=body.views.find(v=>!v.capabilities.registration12);v.state.comparison.facts[0].delta.numerator++;
    v.state.facts=structuredClone(v.state.comparison.facts);v.state.comparisonHistory[v.state.comparisonHistory.length-1]=structuredClone(v.state.comparison);v.state.progress.comparison=structuredClone(v.state.comparison);return route.fulfill({response,json:body});}
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const progress=async()=>{await page.locator('#tab-progress').click();await page.locator('[data-progress-view]').waitFor();};
  try{
   await page.goto(url);await page.locator('#login').waitFor();await login('next'+(index+1));await progress();
   ok(await page.locator('[data-progress-status=missing]').count()===1,'missing_source_explicit');ok(await page.locator('[data-progress-metric]').count()===0,'no_invented_comparison');
   const original=await page.evaluate(()=>({active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),records:JSON.stringify(current.state.records),actor:current.actor,workspace:current.workspace}));
   checkpoint='comparison';await page.locator('#tab-today').click();const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await page.locator('[data-compare]').click();ok((await response).status()===200,'explicit_existing_comparison');await settle();await progress();
   await page.locator('[data-progress-status=available]').waitFor();ok(posts.length===1&&posts[0].request.action==='compare_window','one_explicit_comparison_no_plan_apply');
   for(const metric of ['sleep','recovery','nutrition','training'])ok(await page.locator('[data-progress-metric='+metric+']').count()===1,'readable_'+metric);
   const facts=await page.evaluate(()=>current.state.comparison.facts);
   for(const fact of facts){const row=page.locator('[data-progress-metric='+fact.metric+']');for(const name of ['previous','current','delta'])ok((await row.locator('[data-progress-value='+name+']').textContent()).length>0,'visible_'+fact.metric+'_'+name);}
   ok(!(await page.locator('[data-progress-view]').textContent()).includes('"numerator"'),'not_raw_json');
   const first=page.locator('[data-progress-metric=sleep] summary');await first.focus();await page.keyboard.press('Enter');ok(await first.evaluate(e=>e.parentElement.open),'keyboard_sources');
   ok((await page.locator('[data-progress-metric=sleep] details').textContent()).includes(facts[0].refs[0].id),'original_source_ref');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_scroll');
   fs.mkdirSync(output,{recursive:true});const image=path.join(output,`progress-${lang}-${theme}-${width}.png`);await captureStable(page,image);images.push(image);
   const after=await page.evaluate(()=>({active:JSON.stringify(current.state.active),history:JSON.stringify(current.state.history),records:JSON.stringify(current.state.records),actor:current.actor,workspace:current.workspace}));ok(JSON.stringify(after)===JSON.stringify(original),'comparison_preserves_plan_records_account');
   checkpoint='refresh';await page.reload();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await progress();await page.locator('[data-progress-status=available]').waitFor();ok(posts.length===1,'reload_no_write');
   checkpoint='invalid_read_model';tamper=true;await page.locator('#connection-check').click();await settle();await progress();ok(await page.locator('[data-progress-status=invalid]').count()===1,'invalid_arithmetic_hidden');ok(await page.locator('[data-progress-metric]').count()===0,'no_invalid_values');ok(posts.length===1,'invalid_read_no_write');
   await page.locator('#connection-check').click();await settle();await progress();await page.locator('[data-progress-status=available]').waitFor();
   checkpoint='source_correction';await page.locator('#tab-recovery').click();const row=page.locator('[data-recovery="syn19-recovery-5"]');await row.locator('[name=value]').fill('7');await row.locator('button').click();await page.locator('#recovery-review-dialog').waitFor();const corrected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/action');await page.locator('[data-recovery-send]').click();ok((await corrected).status()===200,'explicit_source_correction');await settle();await progress();await page.locator('[data-progress-status=missing]').waitFor();ok(await page.locator('[data-progress-metric]').count()===0,'stale_comparison_retired');ok(await page.evaluate(()=>current.state.comparisonHistory.length===1),'historical_comparison_preserved');
   checkpoint='account_separation';await page.locator('#logout').click();await page.locator('#login').waitFor();await settle();await login('cohesion'+(index+1));await progress();ok(await page.locator('[data-progress-status=missing]').count()===1,'other_account_no_borrowed_facts');ok(await page.evaluate(()=>current.state.comparisonHistory.length===0),'other_account_no_history_leak');
   ok(errors.length===0,'no_browser_errors');
  }catch(error){error.message=`progress ${lang}/${theme}/${width} ${checkpoint}: ${error.message}`;throw error;}finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS.length,scope:'synthetic_HTTP_Auth_process_memory',actual_pg_auth:false,hosted:false,images};
}
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(JSON.stringify({status:'FAIL',message:e.message}));process.exitCode=1;});
module.exports={run};
