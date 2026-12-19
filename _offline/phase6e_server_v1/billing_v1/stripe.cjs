'use strict';
// Stripe adapter for billing_v1. Only driver today: 'sim', a LOCAL simulator that
// produces Stripe-shaped objects and signed events (no network, no real money).
// A later 'test' driver (Stripe test mode, keys from an uncommitted local file)
// must expose exactly the same methods.
const crypto=require('node:crypto');
const {PRICES}=require('./rules.cjs');
const DAY=86400000,PERIOD={month:30*DAY,year:365*DAY},GRACE_MS=7*DAY;
const fail=code=>{throw Error(code);};

function createStripe({driver='sim',now=()=>Date.now(),secret,baseUrl='',onEvent=null}={}){
 if(driver!=='sim')fail('stripe_driver_unavailable');
 if(typeof secret!=='string'||secret.length<16)fail('stripe_secret');
 let offset=0,seq=0;
 const clock=()=>now()+offset;
 const rid=p=>p+'_'+crypto.randomBytes(6).toString('hex')+(++seq);
 const customers=new Map(),sessions=new Map(),subs=new Map(),coupons=new Map(),promos=new Map(),keys=new Map(),invoices=[];
 // Customer credit (Stripe "customer balance", in cents) used before charging an invoice.
 const balances=new Map(),creditKeys=new Set(),extendKeys=new Set();

 const sign=raw=>{const t=Math.floor(clock()/1000);return 't='+t+',v1='+crypto.createHmac('sha256',secret).update(t+'.'+raw).digest('hex');};
 function verify(raw,header,toleranceSec=300){
  const parts=Object.fromEntries(String(header||'').split(',').map(x=>x.split('=')));
  const t=Number(parts.t),v=String(parts.v1||'');
  const good=crypto.createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
  if(!Number.isSafeInteger(t)||v.length!==good.length||!crypto.timingSafeEqual(Buffer.from(v),Buffer.from(good))||Math.abs(clock()/1000-t)>toleranceSec)fail('signature');
  return JSON.parse(raw);
 }
 async function emit(type,object){
  const raw=JSON.stringify({id:rid('evt'),object:'event',type,created:Math.floor(clock()/1000),data:{object:structuredClone(object)}});
  if(onEvent)await onEvent(raw,sign(raw));
 }
 const subView=s=>structuredClone({id:s.id,object:'subscription',customer:s.customer,status:s.status,current_period_start:s.period_start,current_period_end:s.period_end,
  cancel_at_period_end:s.cancel_at_period_end,cancel_at:s.cancel_at,items:{data:[{price:{id:'price_'+s.plan+'_'+s.interval,recurring:{interval:s.interval},metadata:{plan:s.plan}}}]},
  metadata:{first_paid_at:s.first_paid_at===null?'':String(s.first_paid_at),promo:s.promo||'',amount_paid:s.last_paid===null||s.last_paid===undefined?'':String(s.last_paid)}});
 function discountFor(promoCode,plan){
  if(promoCode===null||promoCode===undefined||promoCode==='')return null;
  const p=promos.get(promoCode);
  if(!p||!p.active||p.expiresAt!==null&&clock()>=p.expiresAt||p.maxRedemptions!==null&&p.redeemed>=p.maxRedemptions||!p.plans.includes(plan))fail('promo_invalid');
  return {promo:p,coupon:coupons.get(p.coupon)};
 }
 const price=(plan,interval)=>{const v=PRICES[plan]?.[interval];if(!Number.isInteger(v))fail('price_invalid');return v;};
 const apply=(amount,c)=>c?Math.max(0,c.percentOff?Math.round(amount*(100-c.percentOff)/100):amount-c.amountOff):amount;
 const usesLeft=c=>!c?false:c.duration==='forever'?true:c.duration==='once'?false:true;
 async function invoice(s,status){
  const c=s.discount&&s.discountLeft>0?s.discount:null;
  const gross=apply(price(s.plan,s.interval),c);
  if(c&&status==='paid'){s.discountLeft--;}
  let used=0;
  // One reward per invoice (spec): the oldest credit first; what is left of it waits.
  if(status==='paid'){const q=balances.get(s.customer)||[];if(q.length){used=Math.min(q[0],gross);q[0]-=used;if(q[0]<=0)q.shift();}}
  const amount=gross-used;
  if(status==='paid')s.last_paid=amount;
  const inv={id:rid('in'),object:'invoice',customer:s.customer,subscription:s.id,amount_paid:status==='paid'?amount:0,amount_due:amount,credit_used:used,status,created:Math.floor(clock()/1000)};
  invoices.push(inv);return inv;
 }

 const api={
  driver,
  sign,verify,
  async createCustomer({actor}){const c={id:rid('cus'),object:'customer',metadata:{actor}};customers.set(c.id,c);return structuredClone(c);},
  async createCheckoutSession({customer,plan,interval,promotionCode=null,idempotencyKey,successUrl,cancelUrl}){
   if(!customers.has(customer))fail('customer_unknown');
   if(typeof idempotencyKey!=='string'||!idempotencyKey)fail('idempotency_key');
   if(keys.has(idempotencyKey))return structuredClone(sessions.get(keys.get(idempotencyKey)));
   const d=discountFor(promotionCode,plan);const amount=price(plan,interval);
   const s={id:rid('cs'),object:'checkout.session',customer,plan,interval,status:'open',payment_status:'unpaid',url:'',amount_subtotal:amount,
    amount_total:apply(amount,d?.coupon),promotion_code:d?promotionCode:null,success_url:successUrl,cancel_url:cancelUrl,subscription:null,created:clock()};
   s.url=baseUrl+'/billing/checkout/'+s.id;
   sessions.set(s.id,s);keys.set(idempotencyKey,s.id);return structuredClone(s);
  },
  // AI-tegoed: a one-off payment for an extra pack (Checkout mode 'payment').
  async createPackSession({customer,actions,amount,idempotencyKey,successUrl,cancelUrl}){
   if(!customers.has(customer))fail('customer_unknown');
   if(typeof idempotencyKey!=='string'||!idempotencyKey)fail('idempotency_key');
   if(keys.has(idempotencyKey))return structuredClone(sessions.get(keys.get(idempotencyKey)));
   const s={id:rid('cs'),object:'checkout.session',mode:'payment',customer,plan:null,interval:null,status:'open',payment_status:'unpaid',url:'',amount_subtotal:amount,amount_total:amount,
    promotion_code:null,success_url:successUrl,cancel_url:cancelUrl,subscription:null,payment_intent:null,metadata:{fmz_kind:'ai_pack',fmz_actions:String(actions)},created:clock()};
   s.url=baseUrl+'/billing/checkout/'+s.id;
   sessions.set(s.id,s);keys.set(idempotencyKey,s.id);return structuredClone(s);
  },
  async getCheckoutSession(id){const s=sessions.get(id);if(!s)fail('session_unknown');return structuredClone(s);},
  async getSubscription(id){const s=subs.get(id);if(!s)fail('subscription_unknown');return subView(s);},
  async cancelAtPeriodEnd(id,value){const s=subs.get(id);if(!s||s.status==='canceled')fail('subscription_unknown');s.cancel_at_period_end=value===true;if(!value)s.cancel_at=null;await emit('customer.subscription.updated',subView(s));return subView(s);},
  async setCancelAt(id,at){const s=subs.get(id);if(!s||s.status==='canceled')fail('subscription_unknown');s.cancel_at=at;await emit('customer.subscription.updated',subView(s));return subView(s);},
  async cancelNow(id){const s=subs.get(id);if(!s)fail('subscription_unknown');s.status='canceled';s.cancel_at=null;await emit('customer.subscription.deleted',subView(s));return subView(s);},
  // share: part of the paid amount to refund (1 = everything, e.g. a duplicate charge).
  async refundLatest(id,{share=1}={}){const inv=[...invoices].reverse().find(i=>i.subscription===id&&i.status==='paid');if(!inv)fail('invoice_unknown');
   const amount=Math.round(inv.amount_paid*Math.min(1,Math.max(0,share)));inv.refunded=amount;return {id:rid('re'),amount};},
  async createPortalSession(customer){if(!customers.has(customer))fail('customer_unknown');return {url:baseUrl+'/billing/portal/'+customer};},
  async createCoupon({percentOff=null,amountOff=null,duration,durationInMonths=null}){
   const c={id:rid('co'),percentOff,amountOff,duration,durationInMonths};coupons.set(c.id,c);return structuredClone(c);},
  async createPromotionCode({coupon,code,maxRedemptions=null,expiresAt=null,active=true,plans}){
   if(!coupons.has(coupon)||promos.has(code))fail('promo_conflict');
   const p={id:rid('promo'),coupon,code,maxRedemptions,expiresAt,active,plans:[...plans],redeemed:0};promos.set(code,p);return {id:p.id,code};},
  async setPromotionCodeActive(code,active){const p=promos.get(code);if(!p)fail('promo_invalid');p.active=active===true;},
  // growth_v1 rewards. Real Stripe later: a customer balance transaction (negative
  // amount) and a subscription update that pushes the next billing date.
  async addCredit({customer,cents,idempotencyKey}){
   if(!customers.has(customer))fail('customer_unknown');if(!Number.isSafeInteger(cents)||cents<1)fail('amount_invalid');
   const sum=()=>(balances.get(customer)||[]).reduce((n,c)=>n+c,0);
   if(creditKeys.has(idempotencyKey))return {balance:sum()};
   creditKeys.add(idempotencyKey);if(!balances.has(customer))balances.set(customer,[]);balances.get(customer).push(cents);return {balance:sum()};
  },
  async extendPeriod({subscription,ms,idempotencyKey}){
   const s=subs.get(subscription);if(!s||!['active','trialing','past_due'].includes(s.status))fail('subscription_unknown');
   if(!extendKeys.has(idempotencyKey)){extendKeys.add(idempotencyKey);s.period_end+=ms;await emit('customer.subscription.updated',subView(s));}
   return subView(s);
  },
  sim:{
   now:clock,
   // LOCAL restart: the simulator keeps no state of its own, so re-create the
   // customers, subscriptions and promotion codes the durable store remembers.
   restore({customers:cs=[],subscriptions:ss=[],coupons:co=[],balances:bs=[]}){
    for(const {id,actor} of cs)if(!customers.has(id))customers.set(id,{id,object:'customer',metadata:{actor}});
    for(const {customer,cents,queue} of bs)if(!balances.has(customer)&&cents>0)balances.set(customer,Array.isArray(queue)?[...queue]:[cents]);
    for(const c of co)if(!promos.has(c.code)){
     coupons.set(c.stripe_coupon,{id:c.stripe_coupon,percentOff:c.percent_off,amountOff:c.amount_off,duration:c.duration,durationInMonths:c.months});
     promos.set(c.code,{id:c.stripe_promo,coupon:c.stripe_coupon,code:c.code,maxRedemptions:c.max_redemptions,expiresAt:c.expires_at,active:c.active,plans:[...c.plans],
      redeemed:ss.filter(r=>r.promo===c.code).length});
    }
    for(const r of ss)if(!subs.has(r.stripe_id)){
     const p=r.promo?promos.get(r.promo):null,coupon=p?coupons.get(p.coupon):null;
     // Paid periods so far (first included) decide how many discounted invoices are left.
     const paid=r.first_paid_at===null?0:Math.max(1,Math.round((r.period_start-r.first_paid_at)/PERIOD[r.interval])+1);
     const total=!coupon?0:coupon.duration==='forever'?Infinity:coupon.duration==='once'?1:(r.interval==='year'?1:coupon.durationInMonths);
     subs.set(r.stripe_id,{id:r.stripe_id,customer:r.customer,plan:r.plan,interval:r.interval,status:r.status,period_start:r.period_start,period_end:r.period_end,
      cancel_at_period_end:r.cancel_at_period_end,cancel_at:r.cancel_at,first_paid_at:r.first_paid_at,failed_at:r.status==='past_due'?r.period_start:null,method:'restored',
      promo:r.promo??null,created:r.period_start,last_paid:r.amount_paid??null,discount:coupon,discountLeft:Math.max(0,total-paid)});
     const amount=r.amount_paid??price(r.plan,r.interval);
     if(r.first_paid_at!==null&&!invoices.some(i=>i.subscription===r.stripe_id))invoices.push({id:rid('in'),object:'invoice',customer:r.customer,subscription:r.stripe_id,amount_paid:amount,amount_due:amount,status:'paid',created:0});
    }
   },
   // LOCAL test only: age everything by ms (the store does the same), see store 'sim_shift'.
   shift(ms){
    for(const s of subs.values())for(const k of ['period_start','period_end','cancel_at','first_paid_at','failed_at','created'])if(Number.isSafeInteger(s[k]))s[k]-=ms;
    for(const cs of sessions.values())cs.created-=ms;
    for(const p of promos.values())if(p.expiresAt!==null)p.expiresAt-=ms;
   },
   // Settle the pending (iDEAL -> SEPA) payment of a subscription.
   async settleSubscription(subId,result){
    const cs=[...sessions.values()].find(x=>x.subscription===subId);if(!cs)fail('session_unknown');
    return api.sim.settleAsync(cs.id,result);
   },
   async completeCheckout(id,{method='ideal',outcome='paid'}={}){
    const cs=sessions.get(id);if(!cs||cs.status!=='open')fail('session_unknown');
    if(cs.mode==='payment'){ // AI pack: no subscription, no invoice
     cs.status='complete';cs.payment_intent=rid('pi');cs.payment_status=outcome==='paid'?'paid':'unpaid';
     await emit('checkout.session.completed',cs);return {subscription:null};
    }
    const d=cs.promotion_code?promos.get(cs.promotion_code):null,coupon=d?coupons.get(d.coupon):null;
    if(d)d.redeemed++;
    const t=clock();
    const s={id:rid('sub'),customer:cs.customer,plan:cs.plan,interval:cs.interval,status:outcome==='paid'?'active':'incomplete',period_start:t,period_end:t+PERIOD[cs.interval],
     cancel_at_period_end:false,cancel_at:null,first_paid_at:outcome==='paid'?t:null,failed_at:null,method,promo:cs.promotion_code||null,created:t,last_paid:null,
     discount:coupon,discountLeft:!coupon?0:coupon.duration==='forever'?Infinity:coupon.duration==='once'?1:coupon.durationInMonths*(cs.interval==='year'?0:1)||1};
    subs.set(s.id,s);
    cs.status='complete';cs.subscription=s.id;cs.payment_status=outcome==='paid'?'paid':'unpaid';
    const inv=await invoice(s,outcome==='paid'?'paid':'open');
    await emit('checkout.session.completed',cs);
    if(outcome==='paid')await emit('invoice.paid',inv);
    return {subscription:s.id};
   },
   async settleAsync(id,result){
    const cs=sessions.get(id);
    if(cs&&cs.mode==='payment'){if(cs.status!=='complete'||cs.payment_status!=='unpaid')fail('session_unknown');
     if(result==='succeeded'){cs.payment_status='paid';await emit('checkout.session.async_payment_succeeded',cs);}
     else{cs.payment_status='failed';await emit('checkout.session.async_payment_failed',cs);}
     return;}
    const s=cs&&subs.get(cs.subscription);if(!s||s.status!=='incomplete')fail('session_unknown');
    if(result==='succeeded'){s.status='active';s.first_paid_at=clock();cs.payment_status='paid';
     const inv=await invoice(s,'paid');await emit('checkout.session.async_payment_succeeded',cs);await emit('invoice.paid',inv);}
    else{s.status='incomplete_expired';await emit('checkout.session.async_payment_failed',cs);await emit('customer.subscription.updated',subView(s));}
   },
   async failRenewal(id){
    const s=subs.get(id);if(!s||s.status!=='active')fail('subscription_unknown');
    offset+=Math.max(0,s.period_end-clock());
    s.period_start=s.period_end;s.period_end=s.period_start+PERIOD[s.interval];s.status='past_due';s.failed_at=clock();
    const inv=await invoice(s,'open');await emit('invoice.payment_failed',inv);await emit('customer.subscription.updated',subView(s));
   },
   // Move the simulated clock forward and run renewals / grace expiry / scheduled cancels.
   async advance(ms){
    const target=clock()+ms;
    for(;;){
     let next=null;
     for(const s of subs.values()){
      // A pending (iDEAL -> SEPA) payment that never settles expires after 23 hours.
      if(s.status==='incomplete'){const at=s.created+23*3600000;if(at<=target&&(next===null||at<next.at))next={at,s,kind:'expire'};}
      else if(s.status==='past_due'){const at=s.failed_at+GRACE_MS;if(at<=target&&(next===null||at<next.at))next={at,s,kind:'grace'};}
      else if(s.status==='active'||s.status==='trialing'){
       const end=s.cancel_at!==null?Math.min(s.cancel_at,s.period_end):s.period_end;
       if(end<=target&&(next===null||end<next.at))next={at:end,s,kind:s.cancel_at!==null&&s.cancel_at<=s.period_end||s.cancel_at_period_end?'end':'renew'};
      }
     }
     if(!next)break;
     offset+=Math.max(0,next.at-clock()); // due in the past (after a shift): no time travel back
     const s=next.s;
     if(next.kind==='renew'){s.period_start=s.period_end;s.period_end=s.period_start+PERIOD[s.interval];const inv=await invoice(s,'paid');await emit('invoice.paid',inv);await emit('customer.subscription.updated',subView(s));}
     else if(next.kind==='expire'){s.status='incomplete_expired';await emit('customer.subscription.updated',subView(s));}
     else{s.status='canceled';await emit('customer.subscription.deleted',subView(s));}
    }
    offset+=Math.max(0,target-clock());
   }
  }
 };
 return Object.freeze(api);
}
module.exports=Object.freeze({createStripe,GRACE_MS,PERIOD});
