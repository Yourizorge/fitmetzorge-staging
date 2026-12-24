'use strict';
// Stripe 'test' driver for billing_v1: Youri's Stripe SANDBOX (test mode only).
// Same methods as the 'sim' driver in stripe.cjs, so service/webhooks/front do not
// change. Differences that matter:
// - Only sk_test_ keys are accepted; the key is never logged or put in errors.
// - The API version is pinned (current_period_* on the subscription, invoice.charge).
// - Stripe speaks seconds, billing_v1 milliseconds: converted here, at the edge.
// - There is no inbound webhook on localhost: events are READ from GET /v1/events
//   (pollEvents) and handed to webhooks.handleEvent, which is idempotent per event.
const fs=require('node:fs');
const {PRICES}=require('./rules.cjs');
const API='https://api.stripe.com',VERSION='2024-06-20',DAY_S=86400;
const EVENT_TYPES=[/^checkout\.session\./,/^customer\.subscription\./,/^invoice\.paid$/,/^invoice\.payment_failed$/];
const TRANSIENT=new Set(['stripe_request_failed','store_unavailable','store_conflict']);
const fail=code=>{throw Error(code);};
const sec=ms=>Math.floor(ms/1000);
const ms=s=>s===null||s===undefined?null:s*1000;

// live:true (only from hosted_config with FMZ_STRIPE_LIVE=1) accepts a live secret or
// restricted key, and then refuses a test key so a mix-up never goes unnoticed.
function checkKey(key,{live=false}={}){
 if(typeof key!=='string'||!key.trim())fail('stripe_key_missing');
 const k=key.trim();
 if(live){if(/^(sk|rk)_live_[A-Za-z0-9]{10,}$/.test(k))return k;if(/^(sk|rk)_test_/.test(k))fail('stripe_test_key_with_live_switch');fail('stripe_key_invalid');}
 if(!/^sk_test_[A-Za-z0-9]{10,}$/.test(k))fail('stripe_live_key_refused');
 return k;
}
// _lokaal/stripe-test.env: one line STRIPE_SECRET_KEY=sk_test_...
function readKeyFile(file){
 let text;try{text=fs.readFileSync(file,'utf8');}catch{fail('stripe_key_missing');}
 const line=text.replace(/^﻿/,'').split(/\r?\n/).find(l=>/^\s*STRIPE_SECRET_KEY\s*=/.test(l));
 const value=line?line.split('=').slice(1).join('=').trim():'';
 return checkKey(value);
}

function createStripeTest({secretKey,live=false,fetch=globalThis.fetch,now=()=>Date.now(),portalReturnUrl='http://127.0.0.1/'}={}){
 const auth='Basic '+Buffer.from(checkKey(secretKey,{live:live===true})+':').toString('base64');
 const form=params=>{const f=new URLSearchParams();
  for(const [k,v] of Object.entries(params||{})){if(v===undefined||v===null)continue;for(const x of [].concat(v))f.append(k,String(x));}
  return f;};
 async function request(method,path,params=null,{idempotencyKey=null}={}){
  const url=new URL(API+path),headers={Authorization:auth,'Stripe-Version':VERSION};
  let body;
  if(method==='GET'){for(const [k,v] of form(params))url.searchParams.append(k,v);}
  else if(params){body=String(form(params));headers['Content-Type']='application/x-www-form-urlencoded';}
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  for(let attempt=0;;attempt++){
   let res=null;
   try{res=await fetch(String(url),{method,headers,body,signal:AbortSignal.timeout(20000)});}catch{res=null;}
   if(res&&res.ok)return res.json();
   const retry=!res||res.status===429||res.status>=500;
   if(!retry||attempt>=1){const e=Error('stripe_request_failed');e.status=res?res.status:0;throw e;}
  }
 }

 // ---- normalisation to the simulator's shapes ----
 const prices=new Map();
 async function priceFor(plan,interval){
  const key='fmz_'+plan+'_'+interval;
  if(!prices.has(key)){const p=(await request('GET','/v1/prices',{'lookup_keys[]':key,active:'true',limit:1})).data?.[0];if(!p)fail('price_invalid');
   // Live safety: the Stripe price must be exactly the app's price (cents, euro), else no checkout.
   if(p.unit_amount!==PRICES[plan]?.[interval]||String(p.currency||'eur').toLowerCase()!=='eur')fail('price_invalid');
   prices.set(key,p);}
  return prices.get(key);
 }
 const sessionView=cs=>({id:cs.id,object:'checkout.session',customer:cs.customer,status:cs.status,payment_status:cs.payment_status,url:cs.url||'',
  amount_total:cs.amount_total,amount_subtotal:cs.amount_subtotal,plan:cs.metadata?.fmz_plan||null,interval:cs.metadata?.fmz_interval||null,
  promotion_code:cs.metadata?.fmz_promo||null,subscription:typeof cs.subscription==='string'?cs.subscription:cs.subscription?.id||null,created:ms(cs.created),
  mode:cs.mode||'subscription',payment_intent:typeof cs.payment_intent==='string'?cs.payment_intent:cs.payment_intent?.id||null,
  metadata:{...(cs.metadata?.fmz_kind?{fmz_kind:cs.metadata.fmz_kind,fmz_actions:cs.metadata.fmz_actions||''}:{})},cancel_url:cs.cancel_url,success_url:cs.success_url});
 async function paidInvoices(subId){return ((await request('GET','/v1/invoices',{subscription:subId,status:'paid',limit:100})).data||[]).filter(i=>i.status==='paid');}
 async function subView(sub){
  const paid=await paidInvoices(sub.id);
  const at=i=>i.status_transitions?.paid_at??i.created??0;
  const first=paid.length?Math.min(...paid.map(at)):null;
  const latest=paid.length?[...paid].sort((a,b)=>at(b)-at(a))[0]:null;
  const price=sub.items.data[0].price,promo=sub.discount?.promotion_code;
  return {id:sub.id,object:'subscription',customer:typeof sub.customer==='string'?sub.customer:sub.customer.id,status:sub.status,
   current_period_start:ms(sub.current_period_start),current_period_end:ms(sub.current_period_end),
   cancel_at_period_end:sub.cancel_at_period_end===true,cancel_at:ms(sub.cancel_at),
   items:{data:[{price:{id:price.id,recurring:{interval:price.recurring.interval},
    metadata:{plan:price.metadata?.fmz_plan||String(price.lookup_key||'').split('_')[1]||null}}}]},
   metadata:{first_paid_at:first===null?'':String(first*1000),promo:promo&&typeof promo==='object'?promo.code||'':'',amount_paid:latest?String(latest.amount_paid):''}};
 }
 const getSub=id=>request('GET','/v1/subscriptions/'+encodeURIComponent(id),{'expand[]':'discount.promotion_code'});
 async function promoByCode(code,{activeOnly=true}={}){
  const q={code,limit:1};if(activeOnly)q.active='true';
  return (await request('GET','/v1/promotion_codes',q)).data?.[0]||null;
 }

 // ---- events ----
 let cursor=null;
 async function pollEvents(handler){
  const all=[];
  if(cursor===null){
   let after=null;
   for(;;){const page=await request('GET','/v1/events',{'created[gte]':sec(now())-3*DAY_S,limit:100,starting_after:after});
    all.push(...(page.data||[]));if(!page.has_more||!page.data?.length)break;after=page.data.at(-1).id;}
  }else{
   let before=cursor;
   for(;;){const page=await request('GET','/v1/events',{ending_before:before,limit:100});
    all.push(...(page.data||[]));if(!page.has_more||!page.data?.length)break;before=page.data[0].id;}
  }
  // Stripe lists newest first; handle oldest first.
  const ordered=all.map((e,i)=>({e,i})).sort((a,b)=>a.e.created-b.e.created||b.i-a.i).map(x=>x.e);
  // The cursor moves per event. A temporary failure (Stripe or the store) stops
  // here so the same event is read again next time; event_seen makes that safe.
  let handled=0;
  for(const e of ordered){
   if(!EVENT_TYPES.some(r=>r.test(e.type))){cursor=e.id;continue;}
   // Events come in the account's own (newest) API version, where an invoice has no
   // subscription/charge fields: read the invoice again in the pinned version.
   if(e.type.startsWith('invoice.')&&e.data?.object?.id){
    try{e.data.object=await request('GET','/v1/invoices/'+encodeURIComponent(e.data.object.id));}
    catch(err){break;}
   }
   const o=e.data?.object;
   if(o&&e.type.startsWith('invoice.')&&Number.isFinite(o.starting_balance)&&Number.isFinite(o.ending_balance))o.credit_used=Math.max(0,o.ending_balance-o.starting_balance);
   try{await handler(e);handled++;}
   catch(err){if(TRANSIENT.has(err?.message))break;}
   cursor=e.id;
  }
  return {handled};
 }

 const api={
  driver:'test',live:live===true,now,request,pollEvents,
  async createCustomer({actor,previous=null}){const c=await request('POST','/v1/customers',{'metadata[actor]':actor},{idempotencyKey:'fmz-cus-'+actor+'-'+(previous||'new')});
   return {id:c.id,object:'customer',metadata:{actor}};},
  async createCheckoutSession({customer,plan,interval,promotionCode=null,idempotencyKey,successUrl,cancelUrl}){
   if(typeof idempotencyKey!=='string'||!idempotencyKey)fail('idempotency_key');
   if(!/^https?:\/\//.test(successUrl||'')||!/^https?:\/\//.test(cancelUrl||''))fail('return_url_invalid');
   const price=await priceFor(plan,interval);
   const p={mode:'subscription',customer,'line_items[0][price]':price.id,'line_items[0][quantity]':1,success_url:successUrl,cancel_url:cancelUrl,locale:'nl',
    'metadata[fmz_plan]':plan,'metadata[fmz_interval]':interval,'subscription_data[metadata][fmz_plan]':plan};
   if(promotionCode){const pc=await promoByCode(promotionCode);
    const plans=String(pc?.metadata?.fmz_plans||'').split(',').filter(Boolean);
    if(!pc||plans.length&&!plans.includes(plan))fail('promo_invalid');
    p['discounts[0][promotion_code]']=pc.id;p['metadata[fmz_promo]']=promotionCode;}
   return sessionView(await request('POST','/v1/checkout/sessions',p,{idempotencyKey}));
  },
  // AI-tegoed: an extra pack, a one-off payment. The sandbox price must match the app's amount.
  async createPackSession({customer,actions,amount,idempotencyKey,successUrl,cancelUrl}){
   if(typeof idempotencyKey!=='string'||!idempotencyKey)fail('idempotency_key');
   if(!/^https?:\/\//.test(successUrl||'')||!/^https?:\/\//.test(cancelUrl||''))fail('return_url_invalid');
   const key='fmz_ai_pack';
   if(!prices.has(key)){const p=(await request('GET','/v1/prices',{'lookup_keys[]':key,active:'true',limit:1})).data?.[0];if(!p)fail('price_invalid');prices.set(key,p);}
   const price=prices.get(key);if(price.unit_amount!==amount)fail('price_invalid');
   return sessionView(await request('POST','/v1/checkout/sessions',{mode:'payment',customer,'line_items[0][price]':price.id,'line_items[0][quantity]':1,
    success_url:successUrl,cancel_url:cancelUrl,locale:'nl','metadata[fmz_kind]':'ai_pack','metadata[fmz_actions]':String(actions),
    'payment_intent_data[metadata][fmz_kind]':'ai_pack'},{idempotencyKey}));
  },
  // Stripe's real fee for a pack payment (0 when nothing was charged).
  async feeForSession(session){
   const pi=typeof session?.payment_intent==='string'?session.payment_intent:session?.payment_intent?.id;if(!pi)return 0;
   const p=await request('GET','/v1/payment_intents/'+encodeURIComponent(pi),{'expand[]':'latest_charge.balance_transaction'});
   return Number.isSafeInteger(p.latest_charge?.balance_transaction?.fee)?p.latest_charge.balance_transaction.fee:0;
  },
  // Stripe's real fee for a paid invoice (0 when nothing was charged).
  async feeFor(invoice){
   const ch=typeof invoice?.charge==='string'?invoice.charge:invoice?.charge?.id;if(!ch)return 0;
   const c=await request('GET','/v1/charges/'+encodeURIComponent(ch),{'expand[]':'balance_transaction'});
   return Number.isSafeInteger(c.balance_transaction?.fee)?c.balance_transaction.fee:0;
  },
  // A customer id left over from the simulator (or deleted in the dashboard).
  async customerExists(id){
   try{const c=await request('GET','/v1/customers/'+encodeURIComponent(id));return c.deleted!==true;}
   catch(e){if(e.status===404)return false;throw e;}
  },
  async getCheckoutSession(id){return sessionView(await request('GET','/v1/checkout/sessions/'+encodeURIComponent(id)));},
  async getSubscription(id){return subView(await getSub(id));},
  // Stripe refuses cancel_at and cancel_at_period_end in one request: resume clears
  // the period-end flag first, then a fixed end date (yearly cancel) if one is left.
  async cancelAtPeriodEnd(id,value){
   const path='/v1/subscriptions/'+encodeURIComponent(id);
   const r=await request('POST',path,{cancel_at_period_end:value?'true':'false'});
   if(!value&&r.cancel_at)await request('POST',path,{cancel_at:''});
   return api.getSubscription(id);},
  async setCancelAt(id,at){await request('POST','/v1/subscriptions/'+encodeURIComponent(id),{cancel_at:sec(at),proration_behavior:'none'});return api.getSubscription(id);},
  async cancelNow(id){return subView(await request('DELETE','/v1/subscriptions/'+encodeURIComponent(id)));},
  // share: part of the newest paid invoice to refund (1 = everything).
  async refundLatest(id,{share=1}={}){
   const inv=(await paidInvoices(id)).sort((a,b)=>(b.status_transitions?.paid_at??0)-(a.status_transitions?.paid_at??0))[0];
   if(!inv)fail('invoice_unknown');
   // Free invoice (100% promo or paid with reward credit): nothing to refund.
   if(!inv.charge||!inv.amount_paid)return {id:null,amount:0};
   const amount=Math.round(inv.amount_paid*Math.min(1,Math.max(0,share)));
   if(amount<=0)return {id:null,amount:0};
   const r=await request('POST','/v1/refunds',{charge:typeof inv.charge==='string'?inv.charge:inv.charge.id,amount},{idempotencyKey:'fmz-refund-'+inv.id+'-'+amount});
   return {id:r.id,amount:r.amount};
  },
  async createPortalSession(customer){const s=await request('POST','/v1/billing_portal/sessions',{customer,return_url:portalReturnUrl});return {url:s.url};},
  async createCoupon({percentOff=null,amountOff=null,duration,durationInMonths=null}){
   const p={duration};if(percentOff!==null)p.percent_off=percentOff;else{p.amount_off=amountOff;p.currency='eur';}
   if(duration==='repeating')p.duration_in_months=durationInMonths;
   const c=await request('POST','/v1/coupons',p);return {id:c.id,percentOff,amountOff,duration,durationInMonths};
  },
  async createPromotionCode({coupon,code,maxRedemptions=null,expiresAt=null,active=true,plans}){
   const p={coupon,code,active:String(active===true),'metadata[fmz_plans]':[...plans].join(',')};
   if(maxRedemptions!==null)p.max_redemptions=maxRedemptions;if(expiresAt!==null)p.expires_at=sec(expiresAt);
   let r;try{r=await request('POST','/v1/promotion_codes',p);}catch{fail('promo_conflict');}
   return {id:r.id,code:r.code};
  },
  async setPromotionCodeActive(code,active){const pc=await promoByCode(code,{activeOnly:false});if(!pc)fail('promo_invalid');
   await request('POST','/v1/promotion_codes/'+pc.id,{active:String(active===true)});},
  async addCredit({customer,cents,idempotencyKey}){
   if(!Number.isSafeInteger(cents)||cents<1)fail('amount_invalid');
   const t=await request('POST','/v1/customers/'+encodeURIComponent(customer)+'/balance_transactions',{amount:-cents,currency:'eur',description:'FitMetZorge beloning'},{idempotencyKey});
   return {balance:Math.max(0,-(t.ending_balance||0))};
  },
  // Push the next billing date: a free period until the new date (no proration).
  async extendPeriod({subscription,ms:add,idempotencyKey}){
   const s=await getSub(subscription);
   if(!['active','trialing','past_due'].includes(s.status))fail('subscription_unknown');
   await request('POST','/v1/subscriptions/'+encodeURIComponent(subscription),{trial_end:s.current_period_end+sec(add),proration_behavior:'none'},{idempotencyKey});
   return api.getSubscription(subscription);
  },
 };
 return Object.freeze(api);
}
module.exports=Object.freeze({createStripeTest,readKeyFile,checkKey,VERSION});
