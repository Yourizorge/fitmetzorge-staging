'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run(url,playwright,output,first=''){
 if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw Error('loopback_only');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0;const results=[],ok=(x,l)=>{assert.ok(x,l);checks++;};
 try{for(const [theme,width]of(first==='--first'?[['light',390]]:[['light',390],['dark',390],['light',1440],['dark',1440]])){
  for(const mode of ['held401','cancel401','cancel200','failure']){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
   let firstRead=true,captured=false,release;const barrier=new Promise(r=>release=r),requests=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(mode==='cancel200'){
    const r=await context.request.post(url+'/api/login',{headers:{Origin:url},data:{email:'member@example.invalid',password:'fixture-only'}});assert.equal(r.status(),200);
   }
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin!==url)return route.abort();
    if(u.pathname.startsWith('/api/'))requests.push({path:u.pathname,method:req.method()});
    if(u.pathname==='/api/today'&&firstRead){
     firstRead=false;const response=mode==='failure'?null:await route.fetch();captured=true;await barrier;
     if(mode==='failure')return route.abort('failed');return route.fulfill({response});
    }
    return route.continue();
   });
   const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
   const login=async name=>{await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button[type=submit],#login button:not([type])').first().click();await page.locator('#app').waitFor();await settle();};
   try{
    await page.goto(url);await page.locator('[data-startup-cancel]').waitFor();await page.evaluate(theme=>document.body.dataset.theme=theme,theme);
    for(let n=0;n<100&&!captured;n++)await new Promise(r=>setTimeout(r,20));ok(captured,'initial_request_captured');
    ok(await page.locator('#login [name=email]').isDisabled(),'initial_email_locked');ok(await page.locator('#login [name=password]').isDisabled(),'initial_password_locked');
    ok(await page.locator('[data-startup-cancel]').isEnabled(),'explicit_cancel_accessible');
    ok(await page.locator('[data-startup-cancel]').evaluate(e=>e.getBoundingClientRect().height>=44),'cancel_touch_target');
    ok(requests.filter(x=>x.path==='/api/today').length===1&&requests.every(x=>x.method==='GET'),'no_automatic_retry_or_auth_write');
    if(output&&mode==='held401'){fs.mkdirSync(output,{recursive:true});await page.locator('[data-startup-cancel]').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(output,`startup-${theme}-${width}.png`)});}
    if(mode.startsWith('cancel')){
     await page.locator('[data-startup-cancel]').focus();await page.keyboard.press('Enter');await settle();
     ok(await page.locator('#login [name=email]').isEnabled(),'cancel_unlocks_login');
     ok(requests.every(x=>x.method==='GET'),'cancel_is_local_only');
     await login('member2');const currentView=await page.evaluate(()=>structuredClone(current));
     const oldReply=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/today');release();const r=await oldReply;await r.finished();
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     ok(await page.evaluate(v=>JSON.stringify(current)===JSON.stringify(v),currentView),'late_initial_reply_preserves_new_actor');
     ok(await page.locator('#app').isVisible(),'new_session_remains_visible');
    }else{
     release();await settle();await page.locator('#login [name=email]').waitFor();
     ok(await page.locator('#login [name=email]').isEnabled(),'settled_initial_read_unlocks_form');
     await page.locator('#login [name=email]').fill('member2@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');
     ok(await page.locator('#login [name=email]').inputValue()==='member2@example.invalid','typing_after_check_is_retained');
     await page.locator('#login button[type=submit],#login button:not([type])').first().click();await page.locator('#app').waitFor();await settle();
     ok(await page.evaluate(()=>current?.role==='member'),'explicit_login_succeeds');
    }
    ok(requests.filter(x=>x.path==='/api/login').length===1,'one_explicit_login');
    ok(!requests.some(x=>x.path==='/api/action'||x.path==='/api/logout'),'no_domain_or_logout_writes');
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout_fits');ok(errors.length===0,'no_page_errors');
    results.push({theme,width,case:mode,status:'PASS'});
   }catch(e){if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`startup-${theme}-${width}-${mode}.png`)});fs.writeFileSync(path.join(output,`startup-${theme}-${width}-${mode}.json`),JSON.stringify({error:e.message,errors,checks,requests}));}throw e;}
   finally{release();await context.close();}
  }
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,synthetic_HTTP_Auth:true,process_memory_only:true,actual_PG_Auth:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
