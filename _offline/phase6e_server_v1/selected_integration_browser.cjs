'use strict';
// Deferred real-browser check against the admitted loopback app. No fixture
// server, interception mocks, installs, DB creation or fallback Auth route.
const path=require('node:path');
function validate(c){
 if(!c||Object.keys(c).sort().join(',')!=='account,playwright,url')throw Error('config_shape');
 if(!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(c.url)||new URL(c.url).port>65535)throw Error('loopback_only');
 if(typeof c.playwright!=='string'||!path.isAbsolute(c.playwright))throw Error('admitted_playwright_required');
 if(!c.account||Object.keys(c.account).sort().join(',')!=='email,password'||
    !/^fmz-[a-f0-9]+@example\.invalid$/.test(c.account.email)||typeof c.account.password!=='string'||!c.account.password)throw Error('synthetic_account_only');
 return c;
}
async function run(input){
 const c=validate(input);let browser,primary,stage='launch',checks=0,appWrites=0,authRequests=0;
 const secondary=[];let result;
 const ok=(v)=>{if(!v)throw Error('browser_assertion');checks++;};
 try{
  browser=await require(c.playwright).chromium.launch({headless:true});
  const context=await browser.newContext(),page=await context.newPage();
  page.setDefaultTimeout(5000);
  await context.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==c.url)return route.abort();
   if(req.method()==='POST'&&u.pathname==='/api/action'){appWrites++;return route.abort();}
   if(req.method()==='POST'&&['/api/login','/api/logout'].includes(u.pathname)&&++authRequests>2)return route.abort();
   return route.continue();
  });
  stage='login';await page.goto(c.url);await page.locator('[name=email]').fill(c.account.email);
  await page.locator('[name=password]').fill(c.account.password);await page.locator('#login button').click();
  await page.locator('#app').waitFor({state:'visible'});
  const views=()=>page.evaluate(async()=>{const r=await fetch('/api/today');if(r.status!==200)throw Error('view');return (await r.json()).views;});
  const initial=await views();ok(initial.length===3&&initial.every(v=>v.capabilities.full_day21===false));
  stage='navigation';
  for(const width of [390,1280])for(const language of ['0','1','2'])for(const theme of ['light','dark']){
   await page.setViewportSize({width,height:844});
   await page.locator('#lang').selectOption(language);await page.locator('#theme').selectOption(theme);
   for(const tab of ['today','training','nutrition','intake','progress','settings']){
    await page.locator(`[data-tab=${tab}]`).click();
    ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   await page.locator('[data-tab=today]').focus();await page.locator('[data-tab=today]').press('ArrowRight');
   ok(await page.locator('[data-tab=training]').getAttribute('aria-selected')==='true');
  }
  stage='reload';await page.reload();await page.locator('#app').waitFor({state:'visible'});
  const after=await views();
  // Storage version and state survive reload; time-dependent planning/countdown
  // presentation is intentionally excluded from an equality assertion.
  const canonical=rows=>JSON.stringify(rows.map(v=>({workspace:v.workspace,version:v.version,state:v.state})).sort((a,b)=>a.workspace.localeCompare(b.workspace)));
  ok(canonical(initial)===canonical(after));ok(appWrites===0);
  stage='logout';const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/logout'&&r.request().method()==='POST');
  await page.locator('#logout').click();ok((await response).status()===200);await page.locator('#login').waitFor({state:'visible'});
  ok(authRequests===2&&appWrites===0);
  result={status:'PASS',checks,app_writes:appWrites,login_logout_requests:authRequests,
          actual_browser:true,actual_backend_requires_outer_witness:true,hosted:false};
 }catch(error){primary=error;result={status:'INCOMPLETE',stage,error_class:error?.constructor?.name||'Error',checks,
        app_writes:appWrites,login_logout_requests:authRequests,hosted:false};}
 finally{
  if(browser)try{await browser.close();}catch(error){
   secondary.push({phase:'browser_close',error_class:error?.constructor?.name||'Error'});
   if(!primary)result={status:'INCOMPLETE',stage:'browser_close',error_class:error?.constructor?.name||'Error',checks,hosted:false};
  }
 }
 return {...result,secondary};
}
module.exports={validate,run};
if(require.main===module){
 (async()=>{let raw='';for await(const chunk of process.stdin){raw+=chunk;if(Buffer.byteLength(raw)>16384)throw Error('config_bound');}
  const result=await run(JSON.parse(raw));process.stdout.write(JSON.stringify(result));if(result.status!=='PASS')process.exitCode=1;
 })().catch(()=>{process.stdout.write(JSON.stringify({status:'INCOMPLETE',stage:'config',error_class:'ConfigError'}));process.exitCode=1;});
}
