'use strict';
// MAIN only. Real browser controls against synthetic HTTP/Auth/process memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const D=require('./domain.cjs'),{COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
const canonical=D.canonical,same=(a,b)=>canonical(a)===canonical(b);
function hashes(){return Object.fromEntries(['restore_browser.cjs','restore_review.js','restore_ui.js','ui.js','ui.html','ui.css','domain.cjs','presentation.cjs','panels.js','meal_moment_preview.cjs'].map(n=>[n,crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,n))).digest('hex')]))}
async function run(url,playwright,output,channel='msedge'){
 const u=new URL(url);assert.ok(u.origin===url&&u.protocol==='http:'&&u.hostname==='127.0.0.1'&&!u.username&&!u.password);
 const sources=hashes(),browser=await require(playwright).chromium.launch({headless:true,channel});let checks=0,primary;const images=[],cases=[];
 const ok=(v,k)=>{assert.ok(v,k);checks++};
 try{for(const [i,[lang,theme,width]]of COMBOS.entries()){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await ctx.newPage();page.setDefaultTimeout(10000);
  const posts=[],errors=[];let phase='setup',mode='normal',tamper=false;
  page.on('pageerror',()=>errors.push('page_exception'));
  await ctx.route('**/*',async r=>{
   const q=r.request(),target=new URL(q.url());if(target.origin!==url)return r.abort();
   if(target.pathname==='/api/action'){
    const p=q.postDataJSON();posts.push(p);
    if(p.request.action==='restore'){
     if(mode==='reject'){mode='normal';return r.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:'version_conflict'})})}
     if(mode==='lost'){mode='normal';const reply=await r.fetch();assert.equal(reply.status(),200);return r.abort('failed')}
     if(mode==='bad_readback'){mode='normal';tamper=true}
     if(mode==='expired'){mode='normal';return r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'login_required'})})}
    }
   }
   if(target.pathname==='/api/today'&&tamper){tamper=false;const response=await r.fetch(),body=await response.json();const v=body.views.find(v=>!v.capabilities.registration12);v.state.review.restores+=100;return r.fulfill({response,json:body})}
   return r.continue();
  });
  const settle=()=>page.waitForFunction(()=>!busy&&!authInFlight),snapshot=()=>page.evaluate(()=>structuredClone(current));
  const logout=async()=>{await settle();await page.locator('#logout').click();await page.locator('#login').waitFor();await settle()};
  const login=async name=>{await page.locator('[name=email]').fill(name+'@example.invalid');await page.locator('[name=password]').fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await settle();await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme)};
  const setup=async(action,data={})=>{const outcome=await page.evaluate(async({action,data})=>act(action,data),{action,data});ok(outcome==='confirmed','fixture_setup_'+action);await settle()};
  const history=async()=>{await page.locator('#tab-history').click();await page.locator('[data-action=restore]').first().waitFor()};
  const dialog=page.locator('#restore-review-dialog'),send=page.locator('[data-restore-send]'),cancel=page.locator('[data-restore-cancel]');
  const open=async version=>{await page.locator(`[data-action=restore][data-version="${version}"]`).click();await dialog.waitFor()};
  const close=async()=>{await cancel.click();await dialog.waitFor({state:'detached'})};
  const submit=async()=>{const before=await snapshot(),count=posts.length;await send.click();await settle();await page.waitForFunction(v=>current?.version===v+1,before.version);ok(posts.length===count+1&&posts.at(-1).request.action==='restore','single_restore_request');await dialog.waitFor({state:'detached'});return before};
  const verify=async(before,version)=>{const after=await snapshot();ok(after.actor===before.actor&&after.workspace===before.workspace,'same_identity');ok(after.version===before.version+1,'exact_revision');for(const k of ['active','history','records','recordHistory','sourceHash','sourceGeneration','sourceRevision'])ok(same(before.state[k],after.state[k]),'preserve_'+k);ok(after.state.review.kind==='restore'&&after.state.review.restores===version,'exact_selected_restore');ok(!after.state.review.member&&!after.state.review.trainer,'new_separate_approvals');ok((await page.locator('#message').textContent())===await page.evaluate(()=>FMZRestoreUI.words.saved[language]),'verified_success')};
  const capture=async()=>{fs.mkdirSync(output,{recursive:true});const f=path.join(output,`restore-${lang}-${theme}-${width}.png`);await captureStable(page,f);images.push(f)};
  const makeB=async name=>{await login(name);await setup('edit',{domain:'nutrition_moment',value:'20:00'});await setup('confirm');await setup('apply');await history()};
  try{
   await page.goto(url);await page.locator('#login').waitFor();await page.waitForFunction(()=>FMZQueueSession.epoch()>0);
   await makeB('cohesion'+(i+1));phase='review_and_cancel';const before=await snapshot(),count=posts.length;await open(1);
   ok(posts.length===count,'open_no_write');ok(await dialog.locator('h2').evaluate(x=>x===document.activeElement),'focused_heading');
   ok((await dialog.locator('[data-restore-active]').textContent()).includes('2')&&(await dialog.locator('[data-restore-selected]').textContent()).includes('1'),'both_versions_visible');
   for(let j=0;j<4;j++){await page.keyboard.press('Tab');ok(await page.evaluate(()=>!document.hasFocus()||!!document.activeElement.closest('#restore-review-dialog')),'modal_keyboard_while_page_focused')}
   const geom=await dialog.evaluate(d=>{const r=d.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight,overflow:d.scrollWidth>d.clientWidth,buttons:[...d.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {w:r.width,h:r.height}})}});
   ok(geom.left>=0&&geom.right<=geom.width+1&&geom.top>=0&&geom.bottom<=geom.height+1&&!geom.overflow,'mobile_dialog_geometry');ok(geom.buttons.every(b=>b.w>=44&&b.h>=44),'touch_buttons');await capture();await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});ok(same(before,await snapshot()),'escape_preserves_state');
   phase='conflict';mode='reject';await open(1);await send.click();await settle();await page.waitForFunction(()=>document.querySelector('[data-restore-feedback]')?.textContent===FMZRestoreUI.words.unverified[language]);ok(same(before,await snapshot()),'rejection_no_state_loss');await close();
   phase='restore_proposal';await open(1);const original=await submit();await verify(original,1);const oldCount=posts.length;await page.locator('[data-action=restore][data-version="1"]').click();ok(await dialog.count()===0&&posts.length===oldCount,'same_restore_no_duplicate');
   phase='separate_apply';await page.locator('#tab-review').click();await setup('confirm');ok((await snapshot()).state.active.version===2,'confirmation_not_application');await setup('apply');const applied=await snapshot();ok(applied.state.active.version===3&&applied.state.history.length===3,'restore_new_version');ok(same(applied.state.active.training,before.state.history[0].training)&&same(applied.state.active.nutrition,before.state.history[0].nutrition),'historical_values_restored');await page.reload();await page.locator('#app').waitFor();await settle();ok((await snapshot()).state.active.version===3,'reload_fixture_state');await logout();await login('cohesion'+(i+1));ok((await snapshot()).state.history.length===3,'relogin_fixture_history');await logout();
   phase='lost_response';await makeB('next'+(i+1));mode='lost';const lostBefore=await snapshot();await open(1);await send.click();await page.waitForFunction(()=>!busy&&!!pendingRequest);const payload=await page.evaluate(()=>JSON.stringify(pendingRequest));await close();const n=posts.length;await page.locator('#message button').click();await dialog.waitFor();ok(posts.length===n,'retry_review_no_dispatch');await submit();ok(JSON.stringify(posts.at(-1))===payload,'exact_idempotency_request');await verify(lostBefore,1);await logout();
   phase='bad_readback';await makeB('intake'+(i+1));mode='bad_readback';const stale=await snapshot();await open(1);await send.click();await settle();await page.waitForFunction(()=>document.querySelector('[data-restore-feedback]')?.textContent===FMZRestoreUI.words.unverified[language]);ok(same(stale,await snapshot()),'wrong_readback_not_adopted');await close();await logout();
   phase='route_a';await login('trainee'+(i+1));await setup('edit',{domain:'time',value:'20:00'});await setup('confirm');await logout();await login('coach'+(i+1));await setup('approve');await logout();await login('trainee'+(i+1));await setup('apply');await setup('edit',{domain:'time',value:'08:00'});await setup('confirm');await logout();await login('coach'+(i+1));await setup('approve');await logout();await login('trainee'+(i+1));await setup('apply');await history();await open(2);const aBefore=await submit();await verify(aBefore,2);await page.locator('#tab-review').click();await setup('confirm');const noApproval=await page.evaluate(()=>act('apply',{}));ok(noApproval==='rejected'&&(await snapshot()).state.active.version===3,'route_a_trainer_required');await logout();await login('coach'+(i+1));await setup('approve');await logout();await login('trainee'+(i+1));await setup('apply');ok((await snapshot()).state.active.version===4,'route_a_restore_new_version');ok(errors.length===0,'no_page_errors');cases.push({language:lang,theme,width,status:'PASS'});
  }catch(e){e.diagnostic={phase,language:lang,theme,width};throw e}finally{await ctx.close()}
 }}catch(e){primary=e;throw e}finally{try{await browser.close()}catch(e){if(!primary)throw e}}
 assert.deepEqual(hashes(),sources,'source_stability');return {status:'PASS',checks,cases,images,sources,storage:'synthetic HTTP/Auth and process memory; not durable PostgreSQL',hosted:false};
}
module.exports={run};if(require.main===module)run(...process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(JSON.stringify({status:'FAIL',message:e.message,diagnostic:e.diagnostic}));process.exitCode=1});
