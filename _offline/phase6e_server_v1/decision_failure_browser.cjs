'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {COMBOS}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,first=''){
 const u=new URL(url);assert.ok(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.origin===url);
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0;const results=[],ok=(x,l)=>{assert.ok(x,l);checks++;};
 try{for(const [index,[lang,theme,width]]of(first==='--first'?COMBOS.slice(0,1):COMBOS).entries()){
  for(const [mode,account,action]of [['bad_ack','notice','confirm'],['expired','unreadnotice','confirm'],['withdrawn','lostnotice','confirm'],['late','trainee','confirm'],['extra_actor','notice','reject'],['changed_sibling','unreadnotice','reject'],['retry_expired','lostnotice','reject']]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
   let nextRead=false,held=false,release,expireNext=false;const posts=[],errors=[];const barrier=new Promise(r=>release=r);page.on('pageerror',e=>errors.push(e.message));
   await context.route('**/*',async route=>{
    const req=route.request(),target=new URL(req.url());if(target.origin!==url)return route.abort();
    if(target.pathname==='/api/action'){
     const body=req.postDataJSON();posts.push(body);
     if(body.request.action===action){
      const response=await route.fetch();assert.equal(response.status(),200);nextRead=true;
      if(mode==='bad_ack'){const ack=await response.json();ack.version+=1;return route.fulfill({response,json:ack});}
      return route.fulfill({response});
     }
    }
    if(target.pathname==='/api/today'&&expireNext){expireNext=false;return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});}
    if(target.pathname==='/api/today'&&nextRead){
     nextRead=false;
     if(mode==='expired')return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});
     const response=await route.fetch(),body=await response.json();
     if(mode==='withdrawn')body.views.find(v=>!v.capabilities.registration12).state.consent=false;
     if(mode==='extra_actor')body.views.push({...structuredClone(body.views[0]),actor:'foreign-synthetic-actor',workspace:'foreign-synthetic-workspace'});
     if(mode==='changed_sibling')body.views.find(v=>v.capabilities.registration12).version++;
     if(mode==='retry_expired')body.views.find(v=>!v.capabilities.registration12).state.active.version++;
     if(mode==='late'){held=true;await barrier;}
     return route.fulfill({response,json:body});
    }
    return route.continue();
   });
   const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight);
   const login=async name=>{await page.locator('#login [name=email]').fill(name+'@example.invalid');await page.locator('#login [name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);};
   try{
    await page.goto(url);await page.locator('#login').waitFor();await login(account+(index+1));await page.locator('#tab-review').click();await settle();
    const before=await page.evaluate(()=>({version:current.version,active:current.state.active.version,actor:current.actor}));
    await page.locator('[data-action='+action+']').click();
    if(mode==='late'){
     await assert.doesNotReject(async()=>{for(let n=0;n<100&&!held;n++)await new Promise(r=>setTimeout(r,20));assert.ok(held);});
     // Session invalidation is injected, not a real Auth revocation.
     await page.evaluate(()=>lockQueueSession());await login('member2');
     const other=await page.evaluate(()=>structuredClone(current));
     const oldReply=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/today');release();
     const reply=await oldReply;await reply.finished();
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await settle();
     await page.waitForFunction(()=>!document.querySelector('[data-decision-recovery]'));
     ok(await page.evaluate(v=>JSON.stringify(current)===JSON.stringify(v),other),'late_read_never_adopts_other_actor');
     ok(other.actor!==before.actor,'different_synthetic_actor');
    }else{
     await settle();
     if(mode==='bad_ack'){
      ok(await page.evaluate(b=>current.version===b.version&&current.state.active.version===b.active,before),'bad_ack_keeps_before');
      ok(await page.locator('[data-decision-read-again]').isDisabled(),'bad_ack_no_replay');
      const count=posts.length;await page.locator('[data-action=apply]').click();await settle();ok(posts.length===count&&await page.locator('#plan-apply-review-dialog').count()===0,'bad_ack_no_apply');
      await page.locator('[data-decision-sign-in-again]').click();await page.locator('#login').waitFor();await login(account+(index+1));
      ok(await page.evaluate(b=>current.version===b.version+1&&current.state.active.version===b.active&&pendingRequest===null,before),'explicit_relogin_opens_fresh_status_without_applying');
     }else if(mode==='expired'||mode==='extra_actor'){
      ok(await page.locator('#login').isVisible()&&await page.evaluate(()=>current===null&&views.length===0&&pendingRequest===null),'invalid_session_or_actor_clears_private_view');
     }else if(mode==='withdrawn'){
      ok(await page.evaluate(()=>current?.state.consent===false&&pendingRequest===null),'withdrawn_readback_clears_pending');
      ok(await page.locator('[data-decision-read-again]').count()===0,'withdrawn_no_retry');
      const count=posts.length;await page.evaluate(()=>act('confirm'));await settle();ok(posts.length===count,'withdrawn_no_new_decision');
     }else if(mode==='retry_expired'){
      expireNext=true;const result=await page.evaluate(()=>submitRequest(pendingRequest));
      ok(result==='auth','access_loss_does_not_return_confirmed');
      ok(await page.locator('#login').isVisible()&&await page.evaluate(()=>current===null&&pendingRequest===null),'retry_access_loss_locks_session');
     }else{
      ok(await page.evaluate(b=>current.version===b.version&&views.every(v=>v.actor===b.actor),before),'foreign_or_changed_scope_not_adopted');
      const count=posts.length;await page.locator('[data-decision-read-again]').click();await settle();
      ok(posts.length===count&&await page.evaluate(()=>pendingRequest===null),'scope_recovery_is_readonly');
     }
    }
    ok(posts.length===1,'exactly_one_decision_write');ok(errors.length===0,'no_page_errors');
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout_no_overflow');results.push({lang,theme,width,case:mode,status:'PASS'});
   }catch(e){if(output){fs.mkdirSync(output,{recursive:true});await page.screenshot({path:path.join(output,`decision-failure-${index}-${mode}.png`)});fs.writeFileSync(path.join(output,`decision-failure-${index}-${mode}.json`),JSON.stringify({error:e.message,errors,checks,actions:posts.map(p=>p.request.action)}));}throw e;}
   finally{release();await context.close();}
  }
 }}finally{await browser.close();}
 return {status:'PASS',checks,results,synthetic_HTTP_Auth:true,process_memory_only:true,actual_PG_Auth:false,physical_phone:false};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});
