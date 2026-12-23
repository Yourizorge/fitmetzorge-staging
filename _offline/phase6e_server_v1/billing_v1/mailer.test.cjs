'use strict';
// Billing mails really sent (juridische check punt 3/4): Brevo transactional API, only with
// FMZ_BREVO_API_KEY + FMZ_MAIL_FROM. Every test injects send/request: never a real mail, never Brevo.
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('./mailer.cjs'),S=require('./store.cjs');
const DAY=86400000,T0=Date.UTC(2026,11,23,12);
const KEY='xkeysib-test-0000000000000000';
const CO={FMZ_COMPANY_KVK:'12345678',FMZ_COMPANY_ADRES:'Teststraat 1, 4631 AA Hoogerheide'}; // test values, not the real ones

test('config/describe: off without key, off without sender, real with both; the key is never shown',()=>{
 assert.equal(M.config({}).mode,'off');
 assert.equal(M.describe({}),'billingmails: uit (geen sleutel)');
 assert.equal(M.config({FMZ_BREVO_API_KEY:KEY}).mode,'off');
 assert.match(M.describe({FMZ_BREVO_API_KEY:KEY}),/^billingmails: uit/);
 assert.equal(M.config({FMZ_MAIL_FROM:'noreply@fitmetzorge.com'}).mode,'off');
 const c=M.config({FMZ_BREVO_API_KEY:KEY,FMZ_MAIL_FROM:'noreply@fitmetzorge.com',...CO});
 assert.equal(c.mode,'brevo');assert.deepEqual(c.from,{email:'noreply@fitmetzorge.com',name:'FitMetZorge'});
 assert.deepEqual(M.config({FMZ_BREVO_API_KEY:KEY,FMZ_MAIL_FROM:'Youri van FitMetZorge <youri@fitmetzorge.com>',...CO}).from,{email:'youri@fitmetzorge.com',name:'Youri van FitMetZorge'});
 assert.equal(M.config({FMZ_BREVO_API_KEY:KEY,FMZ_MAIL_FROM:'geen-adres'}).mode,'off');
 const line=M.describe({FMZ_BREVO_API_KEY:KEY,FMZ_MAIL_FROM:'noreply@fitmetzorge.com',...CO});
 assert.equal(line,'billingmails: echt (Brevo)');assert.ok(!line.includes(KEY));
});

test('mask shows only the start of an address',()=>{
 assert.equal(M.mask('jan.jansen@example.nl'),'ja***@ex***');
 assert.equal(M.mask('a@b.nl'),'a***@b***');
 assert.equal(M.mask(null),'(geen adres)');
});

test('render: NL/EN/DE with company footer (placeholder marked), plain text and escaped HTML',()=>{
 for(const [lang,word] of [['nl','Groeten'],['en','Best wishes'],['de','Viele Grüße']]){
  const r=M.render({subject:'Onderwerp <x>',body:'Regel 1 <b>\nRegel 2',lang});
  assert.equal(r.subject,'Onderwerp <x>');
  assert.ok(r.text.startsWith('Regel 1 <b>\nRegel 2'));assert.ok(r.text.includes(word),lang);
  assert.ok(r.text.includes('FitMetZorge'));assert.ok(r.text.includes(M.COMPANY.kvk));assert.ok(r.text.includes(M.COMPANY.address));
  assert.ok(r.html.includes('Regel 1 &lt;b&gt;'));assert.ok(!r.html.includes('<b>'));assert.ok(r.html.includes(M.COMPANY.kvk));
  assert.match(r.html,/^<!DOCTYPE html>/);
 }
 assert.ok(M.render({subject:'s',body:'b',lang:'en'}).text.includes('Chamber of Commerce'));
 assert.ok(M.render({subject:'s',body:'b',lang:'de'}).text.includes('Handelsregister'));
 assert.ok(M.COMPANY.placeholder===true,'KvK/adres are placeholders until Youri fills them in');
});

test('brevo transport: one POST to the transactional API with api-key header; an error never carries the answer',async()=>{
 const calls=[];
 const send=M.brevo({apiKey:KEY,from:{email:'noreply@fitmetzorge.com',name:'FitMetZorge'},company:M.companyFrom(CO),
  request:async(url,init)=>{calls.push({url,init});return {status:201,text:async()=>'{"messageId":"<1@brevo>"}'};}});
 const r=await send({to:'lid@example.nl',subject:'Hoi',text:'tekst',html:'<p>tekst</p>',tag:'subscription_cancelled'});
 assert.equal(r.ok,true);assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://api.brevo.com/v3/smtp/email');assert.equal(calls[0].init.method,'POST');
 assert.equal(calls[0].init.headers['api-key'],KEY);assert.equal(calls[0].init.headers['content-type'],'application/json');
 const b=JSON.parse(calls[0].init.body);
 assert.deepEqual(b.sender,{email:'noreply@fitmetzorge.com',name:'FitMetZorge'});assert.deepEqual(b.to,[{email:'lid@example.nl'}]);
 assert.equal(b.subject,'Hoi');assert.equal(b.textContent,'tekst');assert.equal(b.htmlContent,'<p>tekst</p>');
 assert.deepEqual(b.replyTo,{email:M.COMPANY.email,name:'FitMetZorge'});assert.deepEqual(b.tags,['billing','subscription_cancelled']);
 const bad=M.brevo({apiKey:KEY,from:{email:'a@b.nl',name:'F'},company:M.companyFrom(CO),request:async()=>({status:400,text:async()=>'{"message":"lid@example.nl invalid"}'})});
 await assert.rejects(bad({to:'lid@example.nl',subject:'s',text:'t',html:'h'}),e=>e.message==='brevo_400'&&!String(e.stack).includes('lid@example.nl'));
});

// A member document with one fresh member mail (with language) and one owner mail.
async function seeded(extra=[]){
 const store=S.memory();
 await store.apply('m1',0,[{op:'trial_put',start:T0-60*DAY},
  {op:'mail_put',record:{id:'m-cancel-1',kind:'subscription_cancelled',to:'member',subject:'Je opzegging is ontvangen',body:'Je abonnement stopt op 1 januari 2027.',at:T0,lang:'nl'}},
  {op:'mail_put',record:{id:'m-own-1',kind:'pt_code_used',to:'owner',subject:'PT-code gebruikt',body:'x',at:T0}},...extra]);
 return store;
}
function harness(store,{fail=0,email='jan.jansen@example.nl'}={}){
 const sent=[],logs=[];let left=fail;
 const d=M.createDelivery({store,now:()=>T0+60000,emailFor:async()=>email,log:l=>logs.push(l),
  send:async m=>{if(left>0){left--;throw Error('brevo_503');}sent.push(m);return {ok:true};}});
 return {d,sent,logs};
}

test('delivery: a member mail is sent once (rendered), owner mails stay in the app; a second run sends nothing',async()=>{
 const store=await seeded(),h=harness(store);
 await h.d.deliverAll();await h.d.deliverAll();
 assert.equal(h.sent.length,1);
 assert.equal(h.sent[0].to,'jan.jansen@example.nl');assert.equal(h.sent[0].subject,'Je opzegging is ontvangen');
 assert.ok(h.sent[0].text.includes('Je abonnement stopt'));assert.ok(h.sent[0].html.includes('Je abonnement stopt'));assert.equal(h.sent[0].tag,'subscription_cancelled');
 const st=await store.load('m1');
 assert.equal(st.mails.find(m=>m.id==='m-cancel-1').delivery.status,'sent');
 assert.equal(st.mails.find(m=>m.id==='m-own-1').delivery,undefined);
});

test('delivery: two runs at the same time still send one mail',async()=>{
 const store=await seeded(),h=harness(store);
 await Promise.all([h.d.deliverAll(),h.d.deliverAll(),h.d.kick('m1')]);await h.d.idle();
 assert.equal(h.sent.length,1);
});

test('delivery: a failure is logged with a masked address, retried later, at most 3 tries',async()=>{
 const store=await seeded(),h=harness(store,{fail:5});
 for(let i=0;i<5;i++)await h.d.deliverAll();
 assert.equal(h.sent.length,0);
 const m=(await store.load('m1')).mails.find(x=>x.id==='m-cancel-1');
 assert.equal(m.delivery.status,'failed');assert.equal(m.delivery.tries,3);
 assert.equal(h.logs.filter(l=>l.includes('mislukt')).length,3);
 assert.ok(h.logs.every(l=>!l.includes('jan.jansen@example.nl')));assert.ok(h.logs.some(l=>l.includes('ja***@ex***')&&l.includes('brevo_503')));
 const s2=await seeded(),h2=harness(s2,{fail:1});
 await h2.d.deliverAll();await h2.d.deliverAll();
 assert.equal(h2.sent.length,1);
});

test('delivery: old mails, mails from before this change (no language) and members without address are not sent',async()=>{
 const store=await seeded([
  {op:'mail_put',record:{id:'m-old',kind:'payment_failed',to:'member',subject:'s',body:'b',at:T0-4*DAY,lang:'nl'}},
  {op:'mail_put',record:{id:'m-legacy',kind:'payment_failed',to:'member',subject:'s',body:'b',at:T0}}]);
 const h=harness(store);await h.d.deliverAll();
 assert.deepEqual(h.sent.map(m=>m.tag),['subscription_cancelled']);
 const s2=await seeded(),h2=harness(s2,{email:null});await h2.d.deliverAll();await h2.d.deliverAll();
 assert.equal(h2.sent.length,0);
 assert.equal((await s2.load('m1')).mails.find(x=>x.id==='m-cancel-1').delivery.status,'skipped');
 assert.ok(h2.logs.some(l=>l.includes('geen e-mailadres')));
});

test('delivery off (no key): nothing is sent or changed, kick is harmless',async()=>{
 const store=await seeded(),d=M.createDelivery({store,send:null,emailFor:async()=>'a@b.nl'});
 assert.equal(d.mode,'off');await d.kick('m1');await d.deliverAll();
 assert.equal((await store.load('m1')).mails[0].delivery,undefined);
});

test('store: mail_put with an existing id is a no-op (webhook repeat / retry), mail_status checks its input',async()=>{
 const store=await seeded();const st=await store.load('m1');
 await store.apply('m1',st.revision,[{op:'mail_put',record:{id:'m-cancel-1',kind:'subscription_cancelled',to:'member',subject:'nog eens',body:'b',at:T0,lang:'nl'}}]);
 assert.equal((await store.load('m1')).mails.filter(m=>m.id==='m-cancel-1').length,1);
 assert.throws(()=>S.check({op:'mail_status',id:'m-cancel-1',status:'weg',at:T0}),/mutation_invalid/);
 assert.throws(()=>S.check({op:'mail_put',record:{id:'x',kind:'k',to:'member',subject:'s',body:'b',at:T0,lang:'fr'}}),/mutation_invalid/);
 S.check({op:'mail_status',id:'m-cancel-1',status:'sent',at:T0});
});

test('review r7: KvK and address come from FMZ_COMPANY_KVK / FMZ_COMPANY_ADRES; without both (or with a placeholder) Brevo stays off',async()=>{
 const base={FMZ_BREVO_API_KEY:KEY,FMZ_MAIL_FROM:'noreply@fitmetzorge.com'};
 for(const env of [base,{...base,FMZ_COMPANY_KVK:'12345678'},{...base,FMZ_COMPANY_ADRES:'Teststraat 1'},
  {...base,FMZ_COMPANY_KVK:'[KVK-NUMMER INVULLEN]',FMZ_COMPANY_ADRES:'Teststraat 1'},{...base,FMZ_COMPANY_KVK:'12345678',FMZ_COMPANY_ADRES:'[VESTIGINGSADRES INVULLEN]'},
  {...base,FMZ_COMPANY_KVK:'  ',FMZ_COMPANY_ADRES:'Teststraat 1'}]){
  assert.equal(M.config(env).mode,'off');assert.equal(M.describe(env),'billingmails: uit (bedrijfsgegevens nog niet ingevuld)');
  assert.equal(M.senderFromEnv(env,async()=>{throw Error('no network in tests');}),null,'no real sender');
 }
 const co=M.companyFrom(CO);assert.equal(co.kvk,'12345678');assert.equal(co.address,'Teststraat 1, 4631 AA Hoogerheide');assert.equal(co.placeholder,false);
 assert.equal(M.companyFrom({}).placeholder,true);
 // The start-up line never shows the values (nor the key).
 const line=M.describe({...base,...CO});assert.equal(line,'billingmails: echt (Brevo)');assert.ok(!line.includes('12345678')&&!line.includes('Teststraat')&&!line.includes(KEY));
 // The footer shows the filled-in details.
 const r=M.render({subject:'s',body:'b',lang:'nl'},co);assert.ok(r.text.includes('KvK 12345678'));assert.ok(r.text.includes('Teststraat 1, 4631 AA Hoogerheide'));assert.ok(!r.text.includes('INVULLEN'));
 // The Brevo transport itself refuses to send with placeholder details.
 let calls=0;const send=M.brevo({apiKey:KEY,from:{email:'a@b.nl',name:'F'},company:M.companyFrom({}),request:async()=>{calls++;return {status:201};}});
 await assert.rejects(send({to:'lid@example.nl',subject:'s',text:'t',html:'h'}),/company_missing/);assert.equal(calls,0);
});
test('review r7: delivery renders the footer with the given company details',async()=>{
 const store=await seeded(),sent=[];
 const d=M.createDelivery({store,now:()=>T0+60000,emailFor:async()=>'a@b.nl',log:()=>{},company:M.companyFrom(CO),send:async m=>{sent.push(m);return {ok:true};}});
 await d.deliverAll();assert.ok(sent[0].text.includes('KvK 12345678'));
});

test('footer fits every mail, also the privacy cleanup warning: about your account, not only the subscription (r8)', () => {
 assert.ok(M.render({subject:'s',body:'b',lang:'nl'}).text.includes('over je account of abonnement'));
 assert.ok(M.render({subject:'s',body:'b',lang:'en'}).text.includes('about your account or subscription'));
 assert.ok(M.render({subject:'s',body:'b',lang:'de'}).text.includes('zu deinem Konto oder Abo'));
});
