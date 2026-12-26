'use strict';
// Testklant 2026-12-26: app ~3 minuten weg midden in een training, daarna gaf elke set "Niet opgeslagen".
// FMZBatch.post: één keer opnieuw bij een weggevallen verbinding (alleen veilige verzoeken) en een nieuwe
// csrf ophalen als de server de oude weigert; is de login echt weg, dan naar inloggen in plaats van een dood scherm.
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('./batch_client.js');
const res=(status,json={})=>({status,ok:status>=200&&status<300,json:async()=>json,clone(){return res(status,json);}});
function rig(answers,{actor='lid-1'}={}){
 const calls=[];let csrf='oud',signedOut=0;
 const fetch=async(url,opts)=>{calls.push([url,opts?.headers?.['X-CSRF']??null]);const a=answers.shift();if(a instanceof Error)throw a;return a;};
 const post=body=>B.post({fetch,body,getCsrf:()=>csrf,setCsrf:v=>{csrf=v;},getActor:()=>actor,wait:async()=>{},onSignedOut:()=>{signedOut++;}});
 return {calls,post,get csrf(){return csrf;},get signedOut(){return signedOut;}};
}
test('verbinding weggevallen na terugkomen: een set wordt één keer opnieuw verstuurd',async()=>{
 const r=rig([new TypeError('Load failed'),res(200,{ok:true})]);
 const out=await r.post({operation:'member_set',input:{}});
 assert.equal(out.status,200);assert.equal(r.calls.length,2);
});
test('een verzoek dat niet veilig dubbel mag (bijv. training afronden) wordt niet blind opnieuw verstuurd',async()=>{
 const r=rig([new TypeError('Load failed'),res(200,{ok:true})]);
 await assert.rejects(r.post({operation:'member_workout_done',input:{}}));assert.equal(r.calls.length,1);
});
test('server weigert de oude csrf: nieuwe csrf ophalen en het verzoek nog één keer sturen',async()=>{
 const r=rig([res(403,{code:'csrf'}),res(200,{csrf:'nieuw',views:[{actor:'lid-1'}]}),res(200,{ok:true})]);
 const out=await r.post({operation:'member_set',input:{}});
 assert.equal(out.status,200);assert.equal(r.csrf,'nieuw');
 assert.deepEqual(r.calls.map(c=>c[0]),['/api/extensions','/api/today','/api/extensions']);
 assert.equal(r.calls[2][1],'nieuw');
});
test('login echt verlopen: naar inloggen in plaats van steeds "Niet opgeslagen"',async()=>{
 const r=rig([res(401,{code:'session_expired'}),res(401,{code:'login_required'})]);
 const out=await r.post({operation:'member_set',input:{}});
 assert.equal(out.status,401);assert.equal(r.signedOut,1);
});
test('ander account ingelogd in dezelfde browser: nooit met die csrf opslaan, maar uitloggen',async()=>{
 const r=rig([res(403,{code:'csrf'}),res(200,{csrf:'van-ander',views:[{actor:'lid-2'}]})]);
 const out=await r.post({operation:'member_set',input:{}});
 assert.equal(out.status,403);assert.equal(r.csrf,'oud');assert.equal(r.signedOut,1);assert.equal(r.calls.length,2);
});
test('een gewone 403 (geen csrf, bijv. geen toegang) wordt niet herhaald',async()=>{
 const r=rig([res(403,{code:'workspace_denied'})]);
 const out=await r.post({operation:'member_set',input:{}});
 assert.equal(out.status,403);assert.equal(r.calls.length,1);assert.equal(r.signedOut,0);
});

test('de leden-app stuurt al zijn verzoeken via FMZBatch.post (gebundeld en los)',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','product_extensions_ui.js'),'utf8');
 const start=src.indexOf('const post=body=>'),end=src.indexOf('function mountHost(');
 const part=src.slice(start,end);
 assert.ok(start>0&&part.includes('FMZBatch.post'),'post gebruikt FMZBatch.post');
 assert.ok(part.includes('await post(body)')&&part.includes('await post({workspace:view.workspace'),'bundel en los gaan via post');
 assert.equal((part.match(/fetch\('\/api\/extensions'/g)||[]).length,1,'alleen de terugval zonder FMZBatch roept fetch zelf aan');
});
