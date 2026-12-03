'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {COMBOS,captureStable}=require('./trainer_directory_browser.cjs');
async function run(url,playwright,output,channel='msedge'){
 const target=new URL(url);
 if(target.origin!==url||target.protocol!=='http:'||target.hostname!=='127.0.0.1'||target.username||target.password)throw Error('preview_loopback');
 const browser=await require(playwright).chromium.launch({headless:true,channel});
 let checks=0;const images=[];
 const ok=(value,code)=>{if(!value){const error=Error('check_failed');error.testCode=code;throw error;}checks++;};
 try{for(const [lang,theme,width] of COMBOS){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage();
  const errors=[];let loginPosts=0,actionPosts=0;
  page.on('pageerror',()=>errors.push('page_exception'));
  await context.route('**/*',route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.origin!==url)return route.abort();
   if(request.method()==='POST'&&u.pathname==='/api/login')loginPosts++;
   if(request.method()==='POST'&&u.pathname==='/api/action')actionPosts++;
   return route.continue();
  });
  page.setDefaultTimeout(10000);
  try{
   await page.goto(url);await page.locator('#login').waitFor();
   await page.waitForFunction(()=>!busy&&!authInFlight);
   const email=page.locator('[name=email]'),password=page.locator('[name=password]');
   await email.fill('member@example.invalid');await password.fill('deliberately-invalid-fixture');
   await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   const i=Number(lang);
   ok(await page.locator('#login h1').textContent()===['Inloggen','Sign in','Anmelden'][i],'localized_heading');
   ok(await page.locator('#login button').textContent()===['Inloggen','Sign in','Anmelden'][i],'localized_submit');
   ok(await page.locator('[data-login-email]').textContent()===['E-mail','Email','E-Mail'][i],'localized_email');
   ok(await page.locator('[data-login-password]').textContent()===['Wachtwoord','Password','Passwort'][i],'localized_password');
   ok(await email.inputValue()==='member@example.invalid'&&await password.inputValue()==='deliberately-invalid-fixture','presentation_preserves_credentials');
   ok(loginPosts===0&&actionPosts===0,'language_theme_no_auth_or_write');
   await email.focus();await page.keyboard.press('Tab');ok(await password.evaluate(e=>document.activeElement===e),'keyboard_password');
   await page.keyboard.press('Enter');await page.waitForFunction(()=>!busy&&!authInFlight);
   ok(loginPosts===1&&actionPosts===0,'one_explicit_rejected_login');
   ok(await page.locator('#login').isVisible()&&!(await page.locator('#app').isVisible()),'failed_login_no_account_view');
   // Existing session lock clears credentials on an Auth attempt/failure.
   // Presentation changes alone must preserve them; never weaken that lock.
   ok(await email.inputValue()===''&&await password.inputValue()==='','failed_login_clears_credentials_on_session_lock');
   ok((await page.locator('#message').textContent()).includes(['Log in','Sign in','anmelden'][i]),'localized_rejection');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no_horizontal_overflow');
   ok(await password.getAttribute('type')==='password'&&await password.getAttribute('autocomplete')==='current-password','password_remains_masked');
   const controls=await page.locator('#login input,#login button').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height};}));
   ok(controls.every(r=>r.height>=40&&r.width>0),'touch_controls');
   if(output){fs.mkdirSync(output,{recursive:true});const image=path.join(output,'login-'+lang+'-'+theme+'-'+width+'.png');await captureStable(page,image);images.push(image);}
   await email.fill('member@example.invalid');await password.fill('fixture-only');await page.locator('#login button').click();await page.locator('#app').waitFor();await page.waitForFunction(()=>!busy&&!authInFlight);
   ok(loginPosts===2&&actionPosts===0,'only_user_requested_login_again');
   ok(await password.inputValue()===''&&await email.inputValue()==='','successful_login_clears_form');
   await page.locator('#lang').selectOption(lang);await page.locator('#theme').selectOption(theme);
   await page.locator('#logout').click();await page.locator('#login').waitFor();await page.waitForFunction(()=>!busy&&!authInFlight);
   ok(await page.locator('[data-login-password]').textContent()===['Wachtwoord','Password','Passwort'][i],'logout_keeps_selected_labels');
   ok(await password.inputValue()===''&&await email.inputValue()==='','logout_form_clear');
   ok(errors.length===0,'no_browser_exception');
  }finally{await context.close();}
 }}finally{await browser.close();}
 return {status:'PASS',checks,combinations:COMBOS.length,scope:'synthetic_HTTP_Auth_process_memory',database:false,hosted:false,images};
}
module.exports={run};
if(require.main===module)run(...process.argv.slice(2)).then(value=>console.log(JSON.stringify(value))).catch(error=>{console.error(JSON.stringify({status:'FAIL',scope:'synthetic_HTTP_Auth_process_memory',code:/^[a-z_]{1,60}$/.test(error.testCode||'')?error.testCode:'browser_step_failed',details_omitted:true}));process.exitCode=1;});
