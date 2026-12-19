'use strict';
// LIVE check 2 against Youri's Stripe SANDBOX (test mode): discount code on a yearly
// plan, pausing a code, and a card that is declined. Prints status lines only.
// Run: node billing_v1/tools/sandbox_smoke2.cjs
const path=require('node:path');
const F=require('../front.cjs'),S=require('../store.cjs'),C=require('../copy.cjs');
const keyFile=process.env.FMZ_STRIPE_KEY_FILE||path.resolve(__dirname,'../../../../../../_lokaal/stripe-test.env');
const step=(...a)=>console.log('-',...a);
const sleep=t=>new Promise(r=>setTimeout(r,t));
const actor=n=>'16000000-0000-4000-8000-00000000060'+n;
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};

(async()=>{
 const store=S.memory();
 const b=F.create({store,stripeKeyFile:keyFile,origin:'http://127.0.0.1:18781'});await b.ready;
 const stripe=b.stripe,cleanup=[];
 const code='TEST'+Date.now().toString(36).toUpperCase();
 try{
  // 1. Youri makes a code: 25% off the first year, Youri AI only.
  const c=await b.handle(F.OWNER_ACTOR,{operation:'owner_coupon_create',code,percentOff:25,duration:'once',plans:['ai']});
  if(!c.ok)throw Error('coupon_failed '+c.code);
  step('kortingscode',code,'aangemaakt in Stripe (25% eerste periode, alleen Youri AI)');
  const y=await b.handle(actor(1),{operation:'billing_checkout_start',plan:'ai',interval:'year',promo:code,consent});
  if(!y.ok||y.amount!==14992)throw Error('promo_checkout '+JSON.stringify({ok:y.ok,code:y.code,amount:y.amount}));
  step('jaarabonnement met code: betaalpagina zegt',y.amount,'cent (199,90 min 25%, afgerond door Stripe)');
  cleanup.push((await store.load(actor(1))).customer);
  const pro=await b.handle(actor(2),{operation:'billing_checkout_start',plan:'pro',interval:'month',promo:code,consent});
  if(pro.ok)throw Error('promo_wrong_plan_accepted');
  step('code op Pro geweigerd:',pro.code);
  const p=await b.handle(F.OWNER_ACTOR,{operation:'owner_coupon_pause',code,active:false});
  if(!p.ok)throw Error('pause_failed '+p.code);
  const paused=await b.handle(actor(3),{operation:'billing_checkout_start',plan:'ai',interval:'year',promo:code,consent});
  if(paused.ok)throw Error('paused_code_accepted');
  step('gepauzeerde code geweigerd:',paused.code);
  for(const a of [actor(2),actor(3)]){const cu=(await store.load(a)).customer;if(cu)cleanup.push(cu);}

  // 2. A declined card: no access, a 'payment failed' mail.
  const r=await b.handle(actor(4),{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
  if(!r.ok)throw Error('checkout_failed');
  const cus=(await store.load(actor(4))).customer;cleanup.push(cus);
  await stripe.request('POST','/v1/payment_methods/pm_card_chargeCustomerFail/attach',{customer:cus});
  const pm=(await stripe.request('GET','/v1/payment_methods',{customer:cus,type:'card'})).data[0].id;
  const price=(await stripe.request('GET','/v1/prices',{'lookup_keys[]':'fmz_ai_month',limit:1})).data[0].id;
  await stripe.request('POST','/v1/subscriptions',{customer:cus,'items[0][price]':price,default_payment_method:pm,payment_behavior:'allow_incomplete'});
  let st=null;
  for(let i=0;i<10;i++){await sleep(2000);await b.poll();st=await store.load(actor(4));if(st.subscriptions.length&&st.mails.some(m=>m.kind==='payment_failed'))break;}
  const read=await b.handle(actor(4),{operation:'billing_read'});
  if(read.tier==='ai')throw Error('access_without_payment');
  if(!st.mails.some(m=>m.kind==='payment_failed'))throw Error('no_failed_mail');
  step('geweigerde kaart: abonnement',st.subscriptions[0]?.status,'- geen Youri AI, mail "betaling mislukt" klaargezet');
  console.log('smoke2 ok');
 }finally{
  for(const cu of cleanup){try{await stripe.request('DELETE','/v1/customers/'+cu);}catch{}}
  try{const pc=(await stripe.request('GET','/v1/promotion_codes',{code,limit:1})).data[0];if(pc)await stripe.request('DELETE','/v1/coupons/'+pc.coupon.id);}catch{}
  step('testklanten en testcode opgeruimd');
 }
 process.exit(0);
})().catch(e=>{console.log('smoke2 FAILED:',e.message);process.exit(1);});
