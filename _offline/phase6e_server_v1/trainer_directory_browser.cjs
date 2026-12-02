'use strict';
// Main executes against the separate loopback preview. Simulated HTTP/Auth only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('./account_center.js');
const COMBOS=[['0','light',375],['0','dark',1440],['1','light',1440],['1','dark',375],['2','light',375],['2','dark',1440]];
const captureSecondary=new WeakMap();
const captureProblem=error=>captureSecondary.get(error)||null;
function captureState(){
 const r=document.querySelector('[data-client-refresh]')?.getBoundingClientRect(),v=visualViewport;
 return {x:scrollX,y:scrollY,width:innerWidth,height:innerHeight,documentHeight:document.documentElement.scrollHeight,clientHeight:document.documentElement.clientHeight,
  visual:v?[v.width,v.height,v.offsetLeft,v.offsetTop,v.scale]:null,button:r?[r.left,r.top,r.width,r.height]:null};
}
// Executed inside the browser only to undo capture's viewport/scroll effects.
// Require four matching animation frames; fail if restoration cannot be proved.
function restoreCapture(saved){
 return new Promise((resolve,reject)=>{
  let frame=0,stable=0,done=false;
  const finish=error=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve();};
  const timer=setTimeout(()=>finish(Error('capture_layout_unstable')),2000);
  scrollTo({left:saved.x,top:saved.y,behavior:'instant'});
  const same=(a,b)=>a===null&&b===null||Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((n,i)=>Math.abs(n-b[i])<=1);
  const sample=()=>{
   if(done)return;const r=document.querySelector('[data-client-refresh]')?.getBoundingClientRect(),v=visualViewport;
   const matches=same([scrollX,scrollY,innerWidth,innerHeight,document.documentElement.scrollHeight,document.documentElement.clientHeight],[saved.x,saved.y,saved.width,saved.height,saved.documentHeight,saved.clientHeight])&&same(v?[v.width,v.height,v.offsetLeft,v.offsetTop,v.scale]:null,saved.visual)&&same(r?[r.left,r.top,r.width,r.height]:null,saved.button);
   stable=matches?stable+1:0;frame++;
   if(stable===4)return finish();if(frame===60)return finish(Error('capture_layout_unstable'));requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
 });
}
async function captureStable(page,file){
 const viewport=page.viewportSize();assert.ok(viewport,'capture_viewport_required');const saved=await page.evaluate(captureState);
 let failed=false,primary;
 try{await page.screenshot({path:file,fullPage:true});}catch(error){failed=true;primary=error;}
 try{await page.setViewportSize(viewport);await page.evaluate(restoreCapture,saved);}catch(error){if(!failed)throw error;if(primary!==null&&(typeof primary==='object'||typeof primary==='function'))captureSecondary.set(primary,'viewport_or_layout_restore_failed');}
 if(failed)throw primary;
}
async function run(url,playwright,output,channel='msedge',{firstOnly=false}={}){
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||u.origin!==url||u.username||u.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel});let checks=0;const images=[];
 const ok=(v,name)=>{assert.ok(v,name);checks++;};
 const combinations=firstOnly?COMBOS.slice(0,1):COMBOS;
 try{for(const [lang,theme,width] of combinations){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(10000);
  let actionPosts=0,reads=0,mode='normal',release;const errors=[],statuses=[];page.on('pageerror',()=>errors.push('page_exception'));page.on('response',r=>{if(new URL(r.url()).pathname==='/api/today')statuses.push(r.status());});
  await context.route('**/*',async route=>{
   const request=route.request(),target=new URL(request.url());if(target.origin!==url)return route.abort();
   if(target.pathname==='/api/action')actionPosts++;
   if(target.pathname==='/api/today'){
    reads++;
    if(mode==='delay')await new Promise(resolve=>{release=resolve;});
    if(mode==='503')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'server_unavailable'})});
    if(mode==='401')return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})});
   }
   return route.continue();
  });
  const settled=()=>page.waitForFunction(()=>!busy&&!authInFlight);
  const login=async name=>{await settled();await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor({state:'visible'});await settled();};
  const screenshot=async suffix=>{if(!output)return;fs.mkdirSync(output,{recursive:true});const file=path.join(output,`trainer-${lang}-${theme}-${width}-${suffix}.png`);await page.evaluate(label=>globalThis.directoryLayout?.(label),'before_screenshot_'+suffix);await captureStable(page,file);await page.evaluate(label=>globalThis.directoryLayout?.(label),'after_screenshot_'+suffix);images.push(file);};
  try{
   await page.goto(url);await page.locator('#login').waitFor({state:'visible'});await page.waitForFunction(()=>FMZQueueSession.epoch()>0);
   await login('trainer');await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   // Observe actual pointer dispatch and guards without changing their result.
   await page.evaluate(()=>{
    globalThis.directoryClickTrace=[];globalThis.directoryLayoutTrace=[];
    globalThis.directoryLayout=event=>{
     const rect=document.querySelector('[data-client-refresh]')?.getBoundingClientRect(),v=visualViewport;
     const row={event,scrollY,scrollHeight:document.documentElement.scrollHeight,clientHeight:document.documentElement.clientHeight,bodyHeight:document.body.scrollHeight,innerHeight,innerWidth,active:document.activeElement?.tagName,
      visualViewport:v?{height:v.height,width:v.width,pageTop:v.pageTop,offsetTop:v.offsetTop,scale:v.scale}:null,
      rect:rect?{top:rect.top,left:rect.left,width:rect.width,height:rect.height}:null};
     if(directoryLayoutTrace.length<80)directoryLayoutTrace.push(row);return row;
    };
    window.addEventListener('scroll',()=>directoryLayout('scroll'),{passive:true});
    window.addEventListener('resize',()=>directoryLayout('resize'),{passive:true});
    const record=value=>{if(directoryClickTrace.length<40)directoryClickTrace.push(value);};
    for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{
     const b=e.target.closest('button');record({...directoryLayout(type),tag:e.target.tagName,refresh:!!b?.hasAttribute('data-client-refresh'),clear:!!b?.hasAttribute('data-client-clear'),trusted:e.isTrusted,busy,authInFlight,tab,phase:clientFilter.snapshot().phase});
    },true);
    const original=refreshClientDirectory;refreshClientDirectory=function(...args){record({event:'refresh_entry',busy,authInFlight,tab,role:current?.role,phase:clientFilter.snapshot().phase});return original(...args);};
   });
   ok(await page.locator('#client-result-count').textContent()===A.words.clientResults[Number(lang)]+': 5 / 5','five_assigned_only');
   ok((await page.locator('#client-phase option[value=clientUnknown]').textContent()).endsWith('(1)'),'unknown_source_count');
   ok(!(await page.locator('#client-results').textContent()).includes('000000000106'),'own_member_route_excluded');
   const search=page.locator('#client-search'),phase=page.locator('#client-phase');const before=reads;
   await search.fill('101');await phase.selectOption('trainerReview');ok(await page.locator('#client-results .workspace-list>li').count()===1,'search_stage_intersection');ok(reads===before&&actionPosts===0,'filters_zero_requests');
   await page.locator('#client-results [data-destination=review]').focus();await page.keyboard.press('Enter');await page.locator('[data-action=approve]').waitFor();ok(actionPosts===0,'open_does_not_approve');
   await page.locator('[data-tab=clients]').click();ok(await search.inputValue()==='101'&&await phase.inputValue()==='trainerReview','return_preserves_filters');
   await page.locator('#lang').selectOption(String((Number(lang)+1)%3));ok(await search.inputValue()==='101','language_preserves_input');await page.locator('#lang').selectOption(lang);
   await search.fill('absent');await page.locator('[data-client-no-match]').waitFor();ok(await page.locator('#client-results .workspace-list').count()===0,'empty_search');
   await page.locator('[data-client-clear]').click();ok(await search.inputValue()===''&&await phase.inputValue()==='all','explicit_clear');ok(await search.evaluate(el=>document.activeElement===el),'clear_focus_search');
   // Native select/input/buttons are keyboard operable; no global Enter-to-post.
   await phase.focus();await page.keyboard.press('Home');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await phase.selectOption('trainerReview');
   await search.fill('101');mode='delay';await page.locator('[data-client-refresh]').focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('#client-results').getAttribute('aria-busy')==='true');
   ok(await page.locator('[data-client-refresh]').isDisabled(),'single_flight_loading');await search.fill('102');ok(await search.inputValue()==='102','loading_input_retained');
   for(let i=0;!release&&i<100;i++)await new Promise(r=>setTimeout(r,10));if(!release)throw Error('delayed_get_not_arrived');mode='503';release();await settled();
   ok(await page.locator('#client-read-status').textContent()===A.words.clientFailed[Number(lang)],'failed_refresh_stale_label');ok(await search.inputValue()==='102'&&await phase.inputValue()==='trainerReview','failed_refresh_filters_retained');
   await page.evaluate(()=>{directoryLayoutTrace.length=0;});await screenshot('failed');mode='normal';await page.evaluate(()=>{directoryClickTrace.length=0;directoryLayout('before_retry_click');});await page.locator('[data-client-refresh]').click();await settled();ok(await page.locator('#client-read-status').textContent()===A.words.clientLoaded[Number(lang)],'explicit_retry_success');
   await page.locator('[data-client-clear]').click();await phase.selectOption('trainerReview');await screenshot('directory');
   if(lang==='1'&&theme==='light'&&width===1440){await page.evaluate(()=>document.body.style.zoom='2');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'200_percent_layout');await search.focus();await page.keyboard.type('101');ok(await search.inputValue()==='101','200_percent_keyboard');await screenshot('zoom200');await page.evaluate(()=>document.body.style.zoom='1');}
   mode='401';await page.locator('[data-client-refresh]').click();await page.locator('#login').waitFor({state:'visible'});await settled();ok(await page.locator('#app').isHidden()&&await page.locator('#content').textContent()==='','401_clears_private_ui');
   mode='normal';await login('trainer2');ok(await search.inputValue()===''&&await phase.inputValue()==='all','new_account_resets_filters');ok(!(await page.locator('#content').textContent()).includes('000000000101'),'no_prior_account_rows');
   ok(actionPosts===0,'all_directory_controls_no_mutation');ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'responsive_no_overflow');ok(errors.length===0,'no_page_exception');
   await page.locator('#logout').click();await settled();await login('empty');await page.locator('[data-no-workspaces]').first().waitFor();ok(await page.locator('#client-search').count()===0,'empty_assignment_no_directory_authority');
  }catch(error){
   error.diagnostic={language:lang,theme,width,reads,actionPosts,mode,statuses:[...statuses],errors,capture_secondary:captureProblem(error),state:await page.evaluate(()=>({busy,authInFlight,tab,epoch:uiSessionEpoch(),phase:clientFilter.snapshot().phase,clicks:[...(globalThis.directoryClickTrace||[])],layout:[...(globalThis.directoryLayoutTrace||[])]})).catch(()=>null)};
   try{await screenshot('failure');}catch(_){error.diagnostic.failure_capture='capture_or_restore_failed';}
   // Preserve the failed assertion/screenshot. This one explicit diagnostic GET
   // is never counted as a passing user interaction or a retry success.
   if(error.message==='explicit_retry_success'){
    let timer;const before=reads;
    const outcome=await Promise.race([page.evaluate(async()=>{await refreshClientDirectory();return {busy,phase:clientFilter.snapshot().phase};}).catch(()=>({error_class:'browser_probe_failed'})),new Promise(resolve=>{timer=setTimeout(()=>resolve({timed_out:true}),2000);})]);clearTimeout(timer);
    error.diagnostic.direct_probe={outcome,additional_reads:reads-before,statuses:[...statuses],actionPosts};
   }
   throw error;
  }finally{if(release)release();await context.close();}
 }}finally{await browser.close();}
 return {status:'UI-PASS',checks,combinations,screenshots:images,actual_database_auth:false,evidence:'real app UI with simulated HTTP/Auth; no integration claim'};
}
module.exports={run,COMBOS,captureState,restoreCapture,captureStable,captureProblem};
if(require.main===module)run(process.argv[2],process.argv[3],process.argv[4],process.argv[5],{firstOnly:process.argv[6]==='--first'}).then(r=>console.log(JSON.stringify(r))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'trainer_directory_ui',error_class:error.name,check:/^[a-z0-9_]+$/.test(error.message)?error.message:'browser_operation',diagnostic:error.diagnostic,raw_error_omitted:true}));process.exitCode=1;});
