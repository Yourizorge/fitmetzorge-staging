'use strict';
// Stripe SANDBOX only: makes the yearly prices equal to the app's (rules.cjs PRICES) and moves the lookup key
// to the new price. A Stripe amount cannot be edited, so a new price is made; the old one stays for
// subscriptions already on it. Without --maak it only reads. Prints status lines only (never the key).
// Run: node billing_v1/tools/sandbox_jaarprijs.cjs [--maak]
const path=require('node:path');
const {PRICES}=require('../rules.cjs'),{createStripeTest,readKeyFile}=require('../stripe_test.cjs');
const stripe=createStripeTest({secretKey:readKeyFile(process.env.FMZ_STRIPE_KEY_FILE||path.resolve(__dirname,'../../../../../../_lokaal/stripe-test.env'))});
const make=process.argv.includes('--maak');
const find=async key=>(await stripe.request('GET','/v1/prices',{'lookup_keys[]':key,active:'true',limit:1})).data[0];
(async()=>{
 for(const plan of ['pro','ai'])for(const interval of ['month','year']){
  const key='fmz_'+plan+'_'+interval,want=PRICES[plan][interval],old=await find(key);
  if(!old)throw Error(key+' ontbreekt');
  const subs=(await stripe.request('GET','/v1/subscriptions',{price:old.id,status:'all',limit:100})).data;
  console.log('-',key,old.unit_amount,'cent, app',want,old.unit_amount===want?'gelijk':'ANDERS','| btw',old.tax_behavior,'| plan-label',old.metadata?.fmz_plan||'geen','| abonnementen',subs.map(s=>s.status).join(',')||'geen','| testmodus',old.livemode===false);
  if(old.unit_amount===want||!make||interval!=='year')continue;
  if(old.livemode!==false)throw Error('geen testmodus');
  await stripe.request('POST','/v1/prices',{product:typeof old.product==='string'?old.product:old.product.id,currency:old.currency,unit_amount:want,'recurring[interval]':'year',
   tax_behavior:old.tax_behavior,lookup_key:key,transfer_lookup_key:'true','metadata[fmz_plan]':plan},{idempotencyKey:'fmz-price-'+plan+'-year-'+want+'-v1'});
  const now=await find(key);
  if(now?.unit_amount!==want||now.id===old.id)throw Error(key+' niet goed aangemaakt');
  console.log('  nieuw:',key,now.unit_amount,'cent per',now.recurring.interval);
 }
})().catch(e=>{console.error('MISLUKT',e.message,e.status||'');process.exit(1);});
