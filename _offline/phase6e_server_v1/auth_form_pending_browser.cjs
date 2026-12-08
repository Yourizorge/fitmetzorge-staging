'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const WAIT_MS=10000;
async function bounded(task,label){
 let timer;
 try{return await Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+'_timeout')),WAIT_MS);})]);}
 finally{clearTimeout(timer);}
}
async function run(url,playwright,out){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge',timeout:WAIT_MS});
 let checks=0,failure;const results=[],images=[],ok=(v,label)=>{assert.ok(v,label);checks++;};
 // Cleanup must run even when another cleanup fails, without replacing the first error.
 const cleanup=async(task,label)=>{try{await bounded(task,label);}catch(e){if(!failure)failure=e;}};
 try{for(let i=0;i<12;i++){
  const lang=String(Math.floor(i/4)),theme=Math.floor(i%4/2)?'dark':'light',width=i%2?1440:390;
  let context,page,stopping=false,routeFailure;
  const errors=[],releases=[],routeTasks=new Set();
  const settle=async()=>{await bounded(()=>page.waitForFunction(()=>!busy&&!authInFlight),'settle');if(routeFailure)throw routeFailure;};
  const disabled=()=>page.locator('#login input, #login button').evaluateAll(xs=>xs.length===3&&xs.every(x=>x.disabled));
  const enabled=()=>page.locator('#login input, #login button').evaluateAll(xs=>xs.length===3&&xs.every(x=>!x.disabled));
  const appearance=async stage=>{
   const actual=await bounded(()=>page.evaluate(()=>({lang:document.documentElement.lang,theme:document.body.dataset.theme,language:String(language),langControl:document.querySelector('#lang').value,themeControl:document.querySelector('#theme').value})),'appearance');
   ok(actual.lang===['nl','en','de'][Number(lang)]&&actual.language===lang&&actual.langControl===lang&&actual.theme===theme&&actual.themeControl===theme,'effective_appearance_'+stage);
   return actual;
  };
  async function hold(endpoint){
   let release,seen;const released=new Promise(r=>release=r),arrived=new Promise(r=>seen=r);let count=0;
   releases.push(release);
   const handler=route=>{
    const task=(async()=>{count++;seen();await released;try{await bounded(()=>stopping?route.abort():route.continue(),endpoint+'_route');}catch(e){if(!stopping)routeFailure=e;}})();
    routeTasks.add(task);task.then(()=>routeTasks.delete(task),()=>routeTasks.delete(task));return task;
   };
   await bounded(()=>page.route('**/api/'+endpoint,handler),endpoint+'_route_install');
   // This holds a client-side interception, not a pending server-authentication result.
   return {wait:()=>bounded(()=>arrived,endpoint+'_request'),release,count:()=>count,remove:()=>bounded(()=>page.unroute('**/api/'+endpoint,handler),endpoint+'_route_remove')};
  }
  try{
   context=await bounded(async()=>{
    const created=await browser.newContext({viewport:{width,height:900}});
    if(stopping){try{await bounded(()=>created.close(),'late_context_close');}catch(_){}throw Error('context_setup_cancelled');}
    return created;
   },'context_create');
   page=await bounded(()=>context.newPage(),'page_create');page.setDefaultTimeout(WAIT_MS);page.setDefaultNavigationTimeout(WAIT_MS);page.on('pageerror',e=>errors.push(e.name));
   await bounded(()=>context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort()),'origin_route_install');
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await settle();
   await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   await page.locator('#login [name=email]').fill('member@example.invalid');
   await page.locator('#login [name=password]').fill('fixture-only');
   const sign=await hold('login');await page.locator('#login button').click();await sign.wait();
   ok(await disabled(),'pending_login_blocks_edit');
   ok(await page.locator('#login').getAttribute('aria-busy')==='true','pending_login_announced');
   await page.locator('#login').evaluate(f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
   ok(sign.count()===1,'duplicate_submit_ignored');
   sign.release();await page.locator('#app').waitFor({state:'visible'});await settle();await sign.remove();
   ok(sign.count()===1,'duplicate_submit_still_ignored_after_settle');
   ok(await enabled(),'successful_login_releases_form');
   // Login applies stored account preferences; reselect the matrix values afterwards.
   await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);await appearance('after_login');
   const leave=await hold('logout');await page.locator('#logout').click();await leave.wait();
   await page.locator('#login').waitFor({state:'visible'});
   ok(await disabled(),'pending_logout_cannot_accept_lost_input');
   ok(await page.locator('#app').isHidden(),'private_app_cleared_immediately');
   await page.locator('#lang').focus();await page.keyboard.press('Tab');
   ok(await page.evaluate(()=>!document.querySelector('#login').contains(document.activeElement)),'disabled_login_skipped_by_keyboard');
   await appearance('pending_logout');
   fs.mkdirSync(out,{recursive:true});const image=path.join(out,'auth-pending-'+lang+'-'+theme+'-'+width+'.png');await bounded(()=>page.screenshot({path:image}),'pending_screenshot');images.push(image);
   leave.release();await settle();await leave.remove();
   ok(await enabled(),'logout_completion_reenables_form');
   ok(await page.locator('#login [name=email]').inputValue()===''&&await page.locator('#login [name=password]').inputValue()==='','old_credentials_cleared');
   await bounded(()=>page.route('**/api/login',r=>r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})})),'rejection_route_install');
   await page.locator('#login [name=email]').fill('member2@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');
   await page.locator('#login button').click();await settle();
   ok(await enabled()&&await page.locator('#app').isHidden(),'rejected_login_keeps_form_usable_not_authenticated');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   ok(errors.length===0,'no_browser_errors');
   const effective=await appearance('rejected_login');results.push({lang,theme,width,effective,status:'PASS'});
  }catch(e){
   failure=e;stopping=true;releases.forEach(r=>r());
   // Diagnostics are independent best-effort operations. Keep the primary error object.
   try{fs.mkdirSync(out,{recursive:true});}catch(_){}
   try{if(page)await bounded(()=>page.screenshot({path:path.join(out,'auth-failure-'+i+'.png')}),'failure_screenshot');}catch(_){}
   try{fs.writeFileSync(path.join(out,'auth-failure-'+i+'.json'),JSON.stringify({error:e.message,errors,checks}),{flag:'wx'});}catch(_){}
  }finally{
   stopping=true;releases.forEach(r=>r());
   await cleanup(()=>Promise.all([...routeTasks]),'route_drain');
   if(context)await cleanup(()=>context.close(),'context_close');
  }
  if(failure)break;
 }}catch(e){if(!failure)failure=e;}finally{await cleanup(()=>browser.close(),'browser_close');}
 if(failure)throw failure;
 return {status:'PASS',checks,results,images,synthetic_HTTP_Auth:true,pending_evidence:'client_route_interception',rejection_evidence:'injected_401',server_auth_proof:false,real_backend:false,hosted:false,physical_phone:false};
}
module.exports={run};

