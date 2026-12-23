'use strict';
// Stripe event handling for billing_v1. Rules (spec + payments engineer):
// - Idempotent: every event id is stored once (event_seen); a repeat is a no-op.
// - Never trust event order or the event payload's state: always re-fetch the
//   subscription from Stripe and store THAT as the truth.
// - Access follows the subscription status only (incomplete/unpaid => nothing),
//   so a checkout with payment_status 'unpaid' (iDEAL -> SEPA pending) gives nothing.
const C=require('./copy.cjs');
const {PRICES}=require('./rules.cjs');
const T=require('../ai_tegoed_v1/rules.cjs');
const DAY=86400000,WITHDRAW_MS=14*DAY;
const GRANTING=new Set(['active','trialing','past_due']);

function subscriptionId(event){
 const o=event?.data?.object||{};
 if(event.type.startsWith('customer.subscription.'))return o.id;
 return o.subscription||null;
}
function record(sub){
 const price=sub.items.data[0].price,first=Number(sub.metadata?.first_paid_at);
 return {stripe_id:sub.id,customer:sub.customer,plan:price.metadata.plan,interval:price.recurring.interval,status:sub.status,
  period_start:sub.current_period_start,period_end:sub.current_period_end,cancel_at_period_end:sub.cancel_at_period_end===true,
  cancel_at:sub.cancel_at??null,first_paid_at:Number.isSafeInteger(first)&&first>0?first:null,
  promo:sub.metadata?.promo||null,amount_paid:sub.metadata?.amount_paid===''||sub.metadata?.amount_paid===undefined?null:Number(sub.metadata.amount_paid)};
}

// Calendar day in Amsterdam, for bookkeeping ('YYYY-MM-DD').
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
// Money events for the owner's administration (geld_v1). Failures never break billing.
async function money(onMoney,e){try{await onMoney(e);}catch{}}
// Simulator fee per paid invoice; the real Stripe fee comes from the balance transaction later.
const simFee=amount=>Math.round(amount*0.015)+25;
// langFor(actor): the member's app language for the member mails (nl/en/de; else Dutch).
async function handleEvent({store,stripe,now=()=>stripe.sim?.now?.()??Date.now(),onMoney=async()=>{},langFor=()=>'nl'},event){
 const customer=event?.data?.object?.customer;
 const actor=typeof customer==='string'?await store.actorForCustomer(customer):null;
 if(!actor)return {applied:false,actor:null};
 let lg='nl';try{const l=await langFor(actor);if(C.LANGS.includes(l))lg=l;}catch{}
 const subId=subscriptionId(event);
 const sub=subId?await stripe.getSubscription(subId):null;
 // AI pack: read the Checkout session again (never trust the event payload's state).
 const eo=event.data?.object||{};
 const packSession=/^checkout\.session\./.test(event.type)&&eo.mode==='payment'&&eo.metadata?.fmz_kind==='ai_pack'?await stripe.getCheckoutSession(eo.id):null;
 for(let attempt=0;attempt<3;attempt++){
  const state=await store.load(actor);
  const muts=[{op:'event_seen',event_id:event.id}];
  // Cancelled after a failed renewal: the last (unpaid) period was never paid, so the
  // record ends where that period started (growth_v1 counts paid time from it).
  const paidOnly=r=>{const prev=state.subscriptions.find(x=>x.stripe_id===r.stripe_id);
   if(r.status!=='canceled'||!prev||!['past_due','canceled'].includes(prev.status))return r;
   return {...r,period_end:prev.status==='past_due'?r.period_start:Math.min(r.period_end,prev.period_end)};};
  if(sub)muts.push({op:'subscription_put',record:paidOnly(record(sub))});
  const o=event.data.object;
  // growth_v1: the part of the customer credit this invoice used.
  if(event.type==='invoice.paid'&&Number.isSafeInteger(o.credit_used)&&o.credit_used>0)muts.push({op:'credit_used_add',cents:o.credit_used});
  if(event.type.startsWith('checkout.session.')&&state.sessions.some(x=>x.id===o.id&&x.status==='open'))muts.push({op:'session_status',id:o.id,status:'complete'});
  const rec=sub?record(sub):null,mailed=new Set(state.mails.map(m=>m.id)),at=now();
  // AI-tegoed: a paid extra pack (one per Checkout session, also when the event comes twice).
  const ps=packSession;
  const pack=ps&&ps.mode==='payment'&&ps.metadata?.fmz_kind==='ai_pack'&&ps.payment_status==='paid'&&ps.customer===customer&&!(state.ai_packs||[]).some(p=>p.id===ps.id)
   ?{id:ps.id,actions:Number(ps.metadata.fmz_actions)||T.PACK.actions,used:0,at,expires_at:at+T.PACK.validMs,amount:ps.amount_total}:null;
  if(pack){const m=C.mail('ai_pack_bought',{actions:pack.actions,amount:pack.amount,until:pack.expires_at},lg);
   muts.push({op:'ai_pack_put',record:pack},{op:'mail_put',record:{id:'m-pack-'+pack.id,kind:'ai_pack_bought',to:'member',subject:m.subject,body:m.body,at,lang:lg}});}
  if(event.type==='invoice.paid'&&rec&&rec.first_paid_at&&GRANTING.has(rec.status)&&!mailed.has('m-start-'+rec.stripe_id)){
   const consent=[...state.consents].sort((a,b)=>b.at-a.at)[0];
   const m=C.mail('subscription_started',{plan:rec.plan,interval:rec.interval,amount:PRICES[rec.plan][rec.interval],consentVersion:consent?.text_version,withdrawUntil:rec.first_paid_at+WITHDRAW_MS},lg);
   muts.push({op:'mail_put',record:{id:'m-start-'+rec.stripe_id,kind:'subscription_started',to:'member',subject:m.subject,body:m.body,at,lang:lg}});
  }
  if(event.type==='invoice.payment_failed'&&o.id&&!mailed.has('m-fail-'+o.id)){
   const m=C.mail('payment_failed',{},lg);
   muts.push({op:'mail_put',record:{id:'m-fail-'+o.id,kind:'payment_failed',to:'member',subject:m.subject,body:m.body,at,lang:lg}});
  }
  // Never two paid subscriptions: one that becomes active while another already
  // gives access is refunded and cancelled at once (the existing one stays).
  const duplicate=rec&&GRANTING.has(rec.status)&&state.subscriptions.some(x=>x.stripe_id!==rec.stripe_id&&GRANTING.has(x.status));
  try{await store.apply(actor,state.revision,muts);
   if(event.type==='invoice.paid'&&Number.isSafeInteger(o.amount_paid)&&o.amount_paid>0){
    const date=amsDay(at),plan=rec?.plan??null;
    await money(onMoney,{key:'pay-'+o.id,date,kind:'payment',amount:o.amount_paid,actor,plan});
    await money(onMoney,{key:'fee-'+o.id,date,kind:'fee',amount:typeof stripe.feeFor==='function'?await stripe.feeFor(o).catch(()=>simFee(o.amount_paid)):simFee(o.amount_paid),actor,plan});
   }
   if(pack&&pack.amount>0){const date=amsDay(at);
    await money(onMoney,{key:'pay-'+pack.id,date,kind:'payment',amount:pack.amount,actor,plan:'ai_pack'});
    await money(onMoney,{key:'fee-'+pack.id,date,kind:'fee',amount:typeof stripe.feeForSession==='function'?await stripe.feeForSession(ps).catch(()=>simFee(pack.amount)):simFee(pack.amount),actor,plan:'ai_pack'});}
   if(duplicate){try{const r=await stripe.refundLatest(rec.stripe_id);
     if(r.amount>0)await money(onMoney,{key:'ref-'+r.id,date:amsDay(at),kind:'refund',amount:-r.amount,actor,plan:rec.plan});}catch{}
    await stripe.cancelNow(rec.stripe_id);}
   return {applied:true,actor};}
  catch(error){if(error.message!=='store_conflict')throw error;}
 }
 return {applied:false,actor};
}
module.exports=Object.freeze({handleEvent,record,WITHDRAW_MS,amsDay,simFee});
