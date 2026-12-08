'use strict';
// Browser integration of the explicit loopback doubles, never hosted Auth/data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,out){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});
 const results=[],images=[];let checks=0,primary=null;const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(let i=0;i<12;i++){
  const lang=String(Math.floor(i/4)),theme=Math.floor(i%4/2)?'dark':'light',width=i%2?1440:390;
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();page.setDefaultTimeout(10000);
  const errors=[],writes=[],reads=[];let unavailable=false,problem=null;
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin!==url)return route.abort();
   if(u.pathname==='/api/action')writes.push(req.postDataJSON());
   if(u.pathname==='/api/extensions'&&req.method()==='POST'&&req.postDataJSON().operation==='body_progress'){
    reads.push(req.postDataJSON());if(unavailable)return route.fulfill({status:503,contentType:'application/json',body:'{"code":"unavailable"}'});
   }
   return route.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await settle();await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
  const host=page.locator('#body-progress-host'),ready=async()=>{await host.locator('[data-bp-state=ready]').waitFor();await page.waitForFunction(()=>document.querySelector('[data-bp-reload]')?.disabled===false);};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await login('member');await page.locator('#tab-progress').click();await ready();
   ok(await page.locator('#lang').inputValue()===lang&&await page.locator('#theme').inputValue()===theme,'effective_locale_and_theme');
   ok(await host.locator('.bp-record').count()===4,'two_weight_and_two_measurement_records');
   ok((await host.innerText()).includes(['Niet vastgelegd','Not recorded','Nicht erfasst'][Number(lang)]),'missing_not_zero');
   const initial=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace,version:current.version,state:JSON.stringify(current.state)}));
   const raw=host.locator('details').first();await raw.locator('summary').focus();await page.keyboard.press('Enter');
   ok(await raw.evaluate(e=>e.open),'keyboard_opens_source');ok((await raw.innerText()).includes('75.5 kg'),'canonical_original_value');
   await host.locator('[data-bp-units]').selectOption('imperial');await ready();
   const first=await host.locator('.bp-record').first().locator('dl').first().innerText();
   ok(first.includes('lb')&&/166[,.]45/.test(first),'exact_lb_projection_display');
   ok((await host.locator('.bp-record').nth(2).innerText()).includes('in'),'length_projection_inch');
   await host.locator('details').first().locator('summary').click();ok((await host.locator('details').first().innerText()).includes('75.5 kg'),'canonical_value_preserved_in_imperial');
   ok(await page.evaluate(()=>JSON.stringify(current.state))===initial.state&&writes.length===0,'view_only_no_domain_or_preference_write');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   ok(await host.locator('select,button').evaluateAll(xs=>xs.every(e=>e.getBoundingClientRect().height>=44)),'touch_targets');
   fs.mkdirSync(out,{recursive:true});const image=path.join(out,'body-'+lang+'-'+theme+'-'+width+'.png');await host.screenshot({path:image});images.push(image);
   unavailable=true;await host.locator('[data-bp-reload]').click();await page.waitForFunction(()=>document.querySelector('[data-bp-reload]')?.disabled===false&&document.querySelector('[data-bp-result]')?.textContent==='');
   ok(await host.locator('[data-bp-units]').inputValue()==='imperial','selection_retained_on_error');
   ok((await host.locator('[data-bp-status]').innerText()).includes(['opnieuw','again','Erneut'][Number(lang)]),'usable_failure_message');
   unavailable=false;await host.locator('[data-bp-reload]').click();await ready();ok((await host.locator('.bp-record').first().innerText()).includes('lb'),'retry_retains_units');
   await page.locator('#logout').click();await settle();ok(await host.count()===0,'logout_removes_private_panel');
   await login('member2');await page.locator('#tab-progress').click();await ready();const next=await page.evaluate(()=>({actor:current.actor,workspace:current.workspace}));
   ok(next.actor!==initial.actor&&next.workspace!==initial.workspace,'second_account_separate_context');
   ok(reads.at(-1).workspace===next.workspace&&reads.some(r=>r.workspace===initial.workspace),'requests_bound_to_each_workspace');
   await page.locator('#logout').click();await settle();await login('trainer');ok(await host.count()===0,'trainer_has_no_member_body_panel');
   ok(errors.length===0&&writes.length===0,'no_browser_error_or_domain_write');results.push({lang,theme,width,status:'PASS'});
  }catch(e){problem=e;try{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'body-failure-'+i+'.json'),JSON.stringify({error:e.message,checks,errors}),{flag:'wx'});await page.screenshot({path:path.join(out,'body-failure-'+i+'.png')});}catch{} }
  finally{try{await context.close();}catch(e){problem??=e;}}
  if(problem)throw problem;
 }}catch(e){primary=e;}finally{try{await browser.close();}catch(e){primary??=e;}}
 if(primary)throw primary;
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};
