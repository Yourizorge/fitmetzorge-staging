'use strict';
// LIVE check against Youri's Stripe SANDBOX (test mode, no real money). Not part of
// the normal test suite: it needs the network and _lokaal/stripe-test.env.
// Run: node billing_v1/tools/sandbox_smoke.cjs
// It prints status lines only, never the key. It leaves nothing behind: the test
// customer is deleted at the end.
const path=require('node:path');
const F=require('../front.cjs'),S=require('../store.cjs'),C=require('../copy.cjs');
const keyFile=process.env.FMZ_STRIPE_KEY_FILE||path.resolve(__dirname,'../../../../../../_lokaal/stripe-test.env');
const actor='16000000-0000-4000-8000-0000000005'+String(Date.now()%100).padStart(2,'0');
const step=(...a)=>console.log('-',...a);
const sleep=t=>new Promise(r=>setTimeout(r,t));

(async()=>{
 const store=S.memory();
 const money=[];
 const b=F.create({store,stripeKeyFile:keyFile,origin:'http://127.0.0.1:18781',onMoney:async e=>{money.push(e);}});
 await b.ready;
 if(!b.sandbox)throw Error('not_sandbox');
 const stripe=b.stripe;let customer=null;
 try{
  const r=await b.handle(actor,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent:{immediateStart:true,textVersion:C.CONSENT_VERSION}});
  if(!r.ok||!/^https:\/\/checkout\.stripe\.com\//.test(r.url))throw Error('checkout_failed '+JSON.stringify({ok:r.ok,code:r.code}));
  step('betaalpagina van Stripe aangemaakt:',r.url.slice(0,40)+'…','bedrag',r.amount);
  customer=(await store.load(actor)).customer;
  // A script cannot fill in Stripe's page: pay with Stripe's test card through the API.
  await stripe.request('POST','/v1/payment_methods/pm_card_visa/attach',{customer});
  const price=(await stripe.request('GET','/v1/prices',{'lookup_keys[]':'fmz_ai_month',limit:1})).data[0];
  const pmList=(await stripe.request('GET','/v1/payment_methods',{customer,type:'card'})).data;
  await stripe.request('POST','/v1/subscriptions',{customer,'items[0][price]':price.id,default_payment_method:pmList[0].id,'metadata[fmz_plan]':'ai'},{idempotencyKey:'smoke-'+actor});
  step('abonnement betaald met testkaart 4242');
  let tier=null;
  for(let i=0;i<15&&tier!=='ai';i++){await sleep(2000);await b.poll();tier=(await b.handle(actor,{operation:'billing_read'})).tier;}
  if(tier!=='ai')throw Error('no_access_after_payment');
  const sub=(await store.load(actor)).subscriptions[0];
  step('app ziet het abonnement:',sub.plan,sub.interval,sub.status,'betaald',sub.amount_paid,'cent; Youri AI aan');
  const c=await b.handle(actor,{operation:'billing_cancel'});
  if(!c.ok)throw Error('cancel_failed '+c.code);
  await b.poll();
  const after=(await store.load(actor)).subscriptions[0];
  if(!after.cancel_at_period_end)throw Error('cancel_not_seen');
  step('opzeggen werkt: loopt af op',new Date(after.period_end).toISOString().slice(0,10));
  const rs=await b.handle(actor,{operation:'billing_resume'});
  if(!rs.ok)throw Error('resume_failed '+rs.code);
  await b.poll({fresh:true});
  if((await store.load(actor)).subscriptions[0].cancel_at_period_end)throw Error('resume_not_seen');
  step('toch niet opzeggen werkt: wordt weer verlengd');
  const st=await store.load(actor);
  if(!st.mails.some(m=>m.kind==='subscription_started'))throw Error('no_start_mail');
  step('bevestigingsmail "abonnement gestart" klaargezet');
  const fee=money.find(e=>e.kind==='fee'),pay=money.find(e=>e.kind==='payment');
  if(!pay||pay.amount!==1999||!fee||!(fee.amount>0))throw Error('money_not_booked '+JSON.stringify(money.map(e=>[e.kind,e.amount])));
  step('administratie: betaling',pay.amount,'cent, echte Stripe-kosten',fee.amount,'cent');
  const w=await b.handle(actor,{operation:'billing_withdraw'});
  if(!w.ok)throw Error('withdraw_failed '+w.code);
  let gone=false;
  for(let i=0;i<10&&!gone;i++){await sleep(1500);await b.poll();gone=(await b.handle(actor,{operation:'billing_read'})).tier!=='ai';}
  if(!gone)throw Error('access_after_withdraw');
  const ref=money.find(e=>e.kind==='refund');
  if(!ref)throw Error('refund_not_booked');
  step('herroepen werkt: terugbetaald',-ref.amount,'cent, toegang weer uit, geboekt in administratie');
  console.log('smoke ok');
 }finally{
  if(customer){try{await stripe.request('DELETE','/v1/customers/'+customer);step('testklant opgeruimd');}catch{step('opruimen mislukt');}}
 }
 process.exit(0);
})().catch(e=>{console.log('smoke FAILED:',e.message);process.exit(1);});
