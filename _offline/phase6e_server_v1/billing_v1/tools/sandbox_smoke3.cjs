'use strict';
// LIVE check 3 against Youri's Stripe SANDBOX (test mode): the extra AI pack.
// Makes the price fmz_ai_pack once (€4,99), opens a pack checkout for a member with
// Youri AI, checks that an unpaid session gives no pack, and reads Stripe's real fee
// for a test payment of €4,99. Prints status lines only (never the key).
// Run: node billing_v1/tools/sandbox_smoke3.cjs
const path=require('node:path');
const F=require('../front.cjs'),S=require('../store.cjs'),C=require('../copy.cjs'),W=require('../webhooks.cjs'),T=require('../../ai_tegoed_v1/rules.cjs');
const keyFile=process.env.FMZ_STRIPE_KEY_FILE||path.resolve(__dirname,'../../../../../../_lokaal/stripe-test.env');
const step=(...a)=>console.log('-',...a);
const actor='16000000-0000-4000-8000-000000000701';
(async()=>{
 const store=S.memory();
 const b=F.create({store,stripeKeyFile:keyFile,origin:'http://127.0.0.1:18781'});await b.ready;
 const stripe=b.stripe;let customer=null;
 if(!stripe.request)throw Error('geen sandbox-sleutel gevonden');
 try{
  // 1. The pack price, once (same tax setting as the subscription prices).
  let price=(await stripe.request('GET','/v1/prices',{'lookup_keys[]':T.PACK.lookupKey,active:'true',limit:1})).data[0];
  if(!price){
   const ref=(await stripe.request('GET','/v1/prices',{'lookup_keys[]':'fmz_ai_month',limit:1})).data[0];
   const prod=await stripe.request('POST','/v1/products',{name:'Extra AI-pakket ('+T.PACK.actions+' AI-acties)','metadata[fmz_kind]':'ai_pack'},{idempotencyKey:'fmz-product-ai-pack-v1'});
   price=await stripe.request('POST','/v1/prices',{product:prod.id,currency:'eur',unit_amount:T.PACK.amount,lookup_key:T.PACK.lookupKey,
    tax_behavior:ref?.tax_behavior&&ref.tax_behavior!=='unspecified'?ref.tax_behavior:'inclusive','metadata[fmz_kind]':'ai_pack'},{idempotencyKey:'fmz-price-ai-pack-v1'});
   step('prijs',T.PACK.lookupKey,'aangemaakt:',price.unit_amount,'cent');
  }else step('prijs',T.PACK.lookupKey,'bestaat al:',price.unit_amount,'cent');
  if(price.unit_amount!==T.PACK.amount)throw Error('prijs wijkt af van de app');
  // 2. A member with Youri AI (gift from Youri) opens a pack checkout.
  const g=await b.handle(F.OWNER_ACTOR,{operation:'owner_grant',actor,tier:'ai',end:null,reason:'sandbox test'});if(!g.ok)throw Error('grant '+g.code);
  const r=await b.handle(actor,{operation:'billing_ai_pack_checkout',consent:{immediateStart:true,textVersion:C.PACK_CONSENT_VERSION}});
  if(!r.ok||r.amount!==T.PACK.amount||!/^https:\/\/checkout\.stripe\.com\//.test(r.url))throw Error('pack checkout '+JSON.stringify({ok:r.ok,code:r.code,amount:r.amount}));
  customer=(await store.load(actor)).customer;
  step('betaalpagina voor pakket geopend:',r.amount,'cent, eenmalige betaling');
  const read=await b.handle(actor,{operation:'billing_read'});
  step('tegoed lid (gratis van Youri):',read.aiCredit.leftMonth,'van',read.aiCredit.monthly,'deze maand');
  // 3. An unpaid session never gives a pack (the event is checked against Stripe).
  const id=new URL(r.url).pathname.split('/').pop().split('#')[0];
  const cs=await stripe.getCheckoutSession(id);
  await W.handleEvent({store,stripe},{id:'evt_fake_'+Date.now(),type:'checkout.session.completed',data:{object:{...cs,payment_status:'paid'}}});
  if((await store.load(actor)).ai_packs.length)throw Error('onbetaalde sessie gaf een pakket');
  step('onbetaalde sessie (vervalst bericht "betaald"): geen pakket, Stripe gecontroleerd');
  await stripe.request('POST','/v1/checkout/sessions/'+cs.id+'/expire',{});
  // 4. Stripe's real fee for a €4,99 test payment (test card).
  const pi=await stripe.request('POST','/v1/payment_intents',{amount:T.PACK.amount,currency:'eur',customer,payment_method:'pm_card_visa',confirm:'true',
   'automatic_payment_methods[enabled]':'true','automatic_payment_methods[allow_redirects]':'never','metadata[fmz_kind]':'ai_pack_test'});
  let fee=0;for(let i=0;i<10&&!fee;i++){fee=await stripe.feeForSession({payment_intent:pi.id});if(!fee)await new Promise(t=>setTimeout(t,1000));}
  if(!(fee>0))throw Error('geen Stripe-kosten gevonden');
  step('echte Stripe-kosten voor een pakket van €4,99:',fee,'cent');
  await stripe.request('POST','/v1/refunds',{payment_intent:pi.id});
  step('testbetaling terugbetaald');
  console.log('OK');
 }catch(e){console.log('FOUT:',e.message);process.exitCode=1;}
 finally{if(customer)try{await stripe.request('DELETE','/v1/customers/'+customer);}catch{}}
})();
