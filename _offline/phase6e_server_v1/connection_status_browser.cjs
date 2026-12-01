'use strict';
// Main's UI-only check against an explicitly supplied existing loopback preview.
// No stack/server start; simulated failed GETs never count as integration proof.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
async function run(url,playwright,output){
 const target=new URL(url);if(target.protocol!=='http:'||target.hostname!=='127.0.0.1'||target.origin!==url||target.username||target.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel:'msedge'});let checks=0;const images=[];
 const ok=(v,n)=>{assert.ok(v,n);checks++;};
 try{for(const [lang,theme,width] of [['0','light',375],['0','dark',1440],['1','light',1440],['1','dark',375],['2','light',375],['2','dark',1440]]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);let reads=0,posts=0,failed=false;
  const errors=[];page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',route=>{const r=route.request(),u=new URL(r.url());if(u.origin!==url)return route.abort();if(u.pathname==='/api/action')posts++;if(u.pathname==='/api/today'){reads++;if(failed)return route.abort('failed');}return route.continue();});
  try{
   await page.goto(url);await page.waitForFunction(()=>globalThis.FMZConnection?.state()==='responded'&&!busy&&!authInFlight);
   await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   const button=page.locator('#connection-check');ok(await button.isVisible(),'check_visible');
   failed=true;await button.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>FMZConnection.state()==='unavailable'&&!busy);ok(await button.isEnabled(),'retry_enabled');ok(posts===0,'failed_read_no_write');
   if(output){fs.mkdirSync(output,{recursive:true});const name=path.join(output,`connection-${lang}-${theme}-${width}.png`);await page.screenshot({path:name,fullPage:true});images.push(name);}
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'desktop_200_percent_layout');if(output){const name=path.join(output,'connection-en-light-1440-zoom200.png');await page.screenshot({path:name,fullPage:true});images.push(name);}await page.evaluate(()=>document.body.style.zoom='1');}
   const before=reads;await context.setOffline(true);await page.waitForFunction(()=>FMZConnection.state()==='offline');ok(await button.isDisabled(),'offline_disabled');
   failed=false;await context.setOffline(false);await page.waitForFunction(()=>FMZConnection.state()==='unchecked');ok(reads===before,'reconnect_no_poll_or_retry');
   await button.click();await page.waitForFunction(()=>FMZConnection.state()==='responded'&&!busy);ok(reads===before+1&&posts===0,'explicit_one_read_only');
   await page.evaluate(()=>{busy=true;});const count=reads;await button.click();ok(reads===count,'busy_no_request');await page.evaluate(()=>{busy=false;});
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_overflow');ok(errors.length===0,'no_page_exception');
  }finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,screenshots:images,actual_database_auth:false,simulated_network_failure:true};
}
module.exports={run};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4]).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error(JSON.stringify({status:'FAIL',scope:'connection_ui',raw_error_omitted:true}));process.exitCode=1;});
