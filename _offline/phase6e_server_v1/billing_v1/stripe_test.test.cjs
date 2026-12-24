'use strict';
// Stripe 'test' driver (sandbox): request shapes, normalisation, event polling.
// No network: a fake fetch records every request and answers from a route table.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStripeTest,readKeyFile}=require('./stripe_test.cjs');
const W=require('./webhooks.cjs'),S=require('./store.cjs');
const KEY='sk_test_'+'x'.repeat(24);

function fake(routes){
 const calls=[];
 const fetch=async(url,init={})=>{
  const u=new URL(url),method=init.method||'GET';
  calls.push({method,path:u.pathname,query:u.searchParams,body:new URLSearchParams(init.body||''),headers:init.headers||{}});
  const r=routes(method,u.pathname,u.searchParams,new URLSearchParams(init.body||''),calls.length);
  const status=typeof r?.status==='number'?r.status:200;
  return {ok:status<300,status,json:async()=>(typeof r?.status==='number'?r.json:r)??{}};
 };
 return {fetch,calls};
}
const SUB={id:'sub_1',object:'subscription',customer:'cus_1',status:'active',current_period_start:1766000000,current_period_end:1768678400,
 cancel_at_period_end:false,cancel_at:null,discount:null,
 items:{data:[{price:{id:'price_ai_m',lookup_key:'fmz_ai_month',recurring:{interval:'month'},metadata:{fmz_plan:'ai'}}}]}};

test('readKeyFile: only sk_test_ keys, never live, never empty',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fmzkey-')),f=path.join(dir,'k.env');
 fs.writeFileSync(f,'STRIPE_SECRET_KEY='+KEY+'\n');assert.equal(readKeyFile(f),KEY);
 fs.writeFileSync(f,'﻿STRIPE_SECRET_KEY= '+KEY+' \r\n');assert.equal(readKeyFile(f),KEY);
 fs.writeFileSync(f,'STRIPE_SECRET_KEY=sk_live_abc');assert.throws(()=>readKeyFile(f),/stripe_live_key_refused/);
 fs.writeFileSync(f,'STRIPE_SECRET_KEY=');assert.throws(()=>readKeyFile(f),/stripe_key_missing/);
 assert.throws(()=>readKeyFile(path.join(dir,'nope')),/stripe_key_missing/);
 assert.throws(()=>createStripeTest({secretKey:'sk_live_abc',fetch:async()=>{}}),/stripe_live_key_refused/);
});

test('checkout: price by lookup key, subscription mode, idempotency, auth and pinned version',async()=>{
 const {fetch,calls}=fake((m,p,q)=>{
  if(p==='/v1/prices')return {data:[{id:'price_ai_m',unit_amount:1999,lookup_key:q.get('lookup_keys[]')}]};
  if(p==='/v1/promotion_codes')return {data:[{id:'promo_9',code:'ZOMER'}]};
  if(p==='/v1/checkout/sessions')return {id:'cs_1',url:'https://checkout.stripe.com/c/pay/cs_1',status:'open',payment_status:'unpaid',customer:'cus_1',
   subscription:null,amount_total:1499,amount_subtotal:1999,metadata:{fmz_plan:'ai',fmz_interval:'month',fmz_promo:'ZOMER'}};
 });
 const s=createStripeTest({secretKey:KEY,fetch});
 const cs=await s.createCheckoutSession({customer:'cus_1',plan:'ai',interval:'month',promotionCode:'ZOMER',idempotencyKey:'co-1',
  successUrl:'http://127.0.0.1:18781/billing/return',cancelUrl:'http://127.0.0.1:18781/'});
 assert.equal(cs.url,'https://checkout.stripe.com/c/pay/cs_1');assert.equal(cs.amount_total,1499);assert.equal(cs.plan,'ai');assert.equal(cs.interval,'month');
 assert.equal(cs.promotion_code,'ZOMER');
 const price=calls.find(c=>c.path==='/v1/prices');assert.equal(price.query.get('lookup_keys[]'),'fmz_ai_month');
 const promo=calls.find(c=>c.path==='/v1/promotion_codes');assert.equal(promo.query.get('code'),'ZOMER');
 const post=calls.find(c=>c.path==='/v1/checkout/sessions');
 assert.equal(post.method,'POST');assert.equal(post.body.get('mode'),'subscription');
 assert.equal(post.body.get('line_items[0][price]'),'price_ai_m');assert.equal(post.body.get('line_items[0][quantity]'),'1');
 assert.equal(post.body.get('customer'),'cus_1');assert.equal(post.body.get('discounts[0][promotion_code]'),'promo_9');
 assert.equal(post.body.get('success_url'),'http://127.0.0.1:18781/billing/return');
 assert.equal(post.body.get('subscription_data[metadata][fmz_plan]'),'ai');
 assert.equal(post.headers['Idempotency-Key'],'co-1');
 for(const c of calls){
  assert.match(c.headers.Authorization,/^Basic /);assert.equal(c.headers['Stripe-Version'],'2024-06-20');
  assert.ok(!String(c.query).includes(KEY)&&!String(c.body).includes(KEY));
 }
});

test('getSubscription: sim-shaped record in ms with plan, first payment and promo',async()=>{
 const {fetch}=fake((m,p)=>{
  if(p==='/v1/subscriptions/sub_1')return {...SUB,discount:{promotion_code:{id:'promo_9',code:'ZOMER'}}};
  if(p==='/v1/invoices')return {data:[
   {id:'in_2',status:'paid',amount_paid:1999,status_transitions:{paid_at:1768678500}},
   {id:'in_1',status:'paid',amount_paid:1499,status_transitions:{paid_at:1766000100}}]};
 });
 const rec=W.record(await createStripeTest({secretKey:KEY,fetch}).getSubscription('sub_1'));
 assert.deepEqual(rec,{stripe_id:'sub_1',customer:'cus_1',plan:'ai',interval:'month',status:'active',period_start:1766000000000,period_end:1768678400000,
  cancel_at_period_end:false,cancel_at:null,first_paid_at:1766000100000,promo:'ZOMER',amount_paid:1999});
});

test('getSubscription: nothing paid yet (iDEAL pending) gives empty payment fields, like sim',async()=>{
 const {fetch}=fake((m,p)=>p==='/v1/invoices'?{data:[]}:{...SUB,status:'incomplete',cancel_at:1770000000});
 const rec=W.record(await createStripeTest({secretKey:KEY,fetch}).getSubscription('sub_1'));
 assert.equal(rec.first_paid_at,null);assert.equal(rec.amount_paid,null);assert.equal(rec.promo,null);assert.equal(rec.cancel_at,1770000000000);
});

test('refund, cancel-at, credit and errors',async()=>{
 const {fetch,calls}=fake((m,p,q,b)=>{
  if(p==='/v1/invoices')return {data:[{id:'in_2',status:'paid',amount_paid:1999,charge:'ch_2',status_transitions:{paid_at:2}}]};
  if(p==='/v1/refunds')return {id:'re_1',amount:Number(b.get('amount'))};
  if(p==='/v1/subscriptions/sub_1')return SUB;
  if(p==='/v1/customers/cus_1/balance_transactions')return {id:'cbtxn_1',ending_balance:-500};
  if(p==='/v1/customers/cus_1')return {id:'cus_1',balance:-500};
  if(p==='/v1/coupons/bad')return {status:400,json:{error:{message:'No such coupon: '+KEY}}};
 });
 const s=createStripeTest({secretKey:KEY,fetch});
 assert.deepEqual(await s.refundLatest('sub_1',{share:0.5}),{id:'re_1',amount:1000});
 const ref=calls.find(c=>c.path==='/v1/refunds');assert.equal(ref.body.get('charge'),'ch_2');assert.equal(ref.body.get('amount'),'1000');
 await s.setCancelAt('sub_1',1770000000000);
 assert.equal(calls.filter(c=>c.path==='/v1/subscriptions/sub_1'&&c.method==='POST').at(-1).body.get('cancel_at'),'1770000000');
 const credit=await s.addCredit({customer:'cus_1',cents:500,idempotencyKey:'credit-1'});assert.equal(credit.balance,500);
 const bt=calls.find(c=>c.path==='/v1/customers/cus_1/balance_transactions');
 assert.equal(bt.body.get('amount'),'-500');assert.equal(bt.body.get('currency'),'eur');assert.equal(bt.headers['Idempotency-Key'],'credit-1');
 await assert.rejects(s.request('GET','/v1/coupons/bad'),e=>e.message==='stripe_request_failed'&&!e.message.includes(KEY)&&!String(e.stack).includes(KEY));
});

// ---- events ----
const ev=(id,created,type,object)=>({id,created,type,data:{object}});
// Event pages plus GET /v1/invoices/{id} (the driver re-reads invoices in the pinned version).
const eventsRoute=pageFn=>(m,p)=>{const page=pageFn();if(page?.status)return page;
 if(p.startsWith('/v1/invoices/')){const id=p.split('/').pop();return structuredClone(page.data.find(e=>e.data.object.id===id).data.object);}
 return page;};
test('pollEvents: oldest first, only new ones next time, unknown types skipped, handler errors isolated',async()=>{
 let page=[ev('evt_2',20,'invoice.paid',{id:'in_1',customer:'cus_1',starting_balance:-500,ending_balance:0}),ev('evt_x',15,'product.created',{}),ev('evt_1',10,'checkout.session.completed',{id:'cs_1',customer:'cus_1'})];
 const {fetch,calls}=fake(eventsRoute(()=>({data:page,has_more:false})));
 const s=createStripeTest({secretKey:KEY,fetch,now:()=>1000*1000000});
 const seen=[];
 let out=await s.pollEvents(async e=>{seen.push(e.id);if(e.id==='evt_1')throw Error('boom');});
 assert.deepEqual(seen,['evt_1','evt_2']);assert.equal(out.handled,1);
 const first=calls.filter(c=>c.path==='/v1/events').at(-1);assert.equal(first.query.get('created[gte]'),String(1000000-3*86400));
 page=[ev('evt_3',30,'customer.subscription.updated',{id:'sub_1',customer:'cus_1'})];
 seen.length=0;await s.pollEvents(async e=>{seen.push(e);});
 assert.deepEqual(seen.map(e=>e.id),['evt_3']);assert.equal(calls.filter(c=>c.path==='/v1/events').at(-1).query.get('ending_before'),'evt_2');
});

test('pollEvents: invoice credit_used, Stripe outage keeps the cursor',async()=>{
 let fail=false;
 const {fetch,calls}=fake(eventsRoute(()=>fail?{status:500,json:{}}:{data:[ev('evt_1',10,'invoice.paid',{id:'in_1',customer:'cus_1',starting_balance:-500,ending_balance:-200})],has_more:false}));
 const s=createStripeTest({secretKey:KEY,fetch});
 const got=[];await s.pollEvents(async e=>{got.push(e);});
 assert.equal(got[0].data.object.credit_used,300);
 fail=true;await assert.rejects(s.pollEvents(async()=>{}),/stripe_request_failed/);
 fail=false;await s.pollEvents(async()=>{});assert.equal(calls.filter(c=>c.path==='/v1/events').at(-1).query.get('ending_before'),'evt_1');
});

test('events end to end: unknown customer ignored, repeat event applied once',async()=>{
 const store=S.memory();
 const {fetch}=fake((m,p)=>p==='/v1/invoices'?{data:[]}:p==='/v1/subscriptions/sub_1'?SUB:{data:[],has_more:false});
 const stripe=createStripeTest({secretKey:KEY,fetch});
 const e=ev('evt_1',10,'customer.subscription.created',{id:'sub_1',customer:'cus_unknown'});
 assert.deepEqual(await W.handleEvent({store,stripe},e),{applied:false,actor:null});
 await store.apply('a1',0,[{op:'customer_put',customer:'cus_1'}]);
 const e2=ev('evt_2',11,'customer.subscription.created',{id:'sub_1',customer:'cus_1'});
 await W.handleEvent({store,stripe},e2);await W.handleEvent({store,stripe},e2);
 const st=await store.load('a1');
 assert.equal(st.subscriptions.length,1);assert.equal(st.subscriptions[0].plan,'ai');
});

// ---- review fixes ----
test('withdraw on a free invoice (100% promo or credit): nothing to refund, no error',async()=>{
 const {fetch,calls}=fake((m,p)=>p==='/v1/invoices'?{data:[{id:'in_0',status:'paid',amount_paid:0,charge:null,status_transitions:{paid_at:2}}]}:{});
 assert.deepEqual(await createStripeTest({secretKey:KEY,fetch}).refundLatest('sub_1',{share:1}),{id:null,amount:0});
 assert.ok(!calls.some(c=>c.path==='/v1/refunds'));
});
test('setCancelAt never creates prorations',async()=>{
 const {fetch,calls}=fake((m,p)=>p==='/v1/invoices'?{data:[]}:SUB);
 await createStripeTest({secretKey:KEY,fetch}).setCancelAt('sub_1',1770000000000);
 assert.equal(calls.find(c=>c.method==='POST').body.get('proration_behavior'),'none');
});
test('customerExists: unknown or deleted customers (left over from the simulator) are false',async()=>{
 const {fetch}=fake((m,p)=>p==='/v1/customers/cus_gone'?{status:404,json:{error:{code:'resource_missing'}}}:p==='/v1/customers/cus_del'?{id:'cus_del',deleted:true}:{id:'cus_ok'});
 const s=createStripeTest({secretKey:KEY,fetch});
 assert.equal(await s.customerExists('cus_gone'),false);assert.equal(await s.customerExists('cus_del'),false);assert.equal(await s.customerExists('cus_ok'),true);
});
test('pollEvents: a temporary failure while handling stops there and is retried next time',async()=>{
 const page=[ev('evt_2',20,'invoice.paid',{id:'in_2',customer:'cus_1'}),ev('evt_1',10,'invoice.paid',{id:'in_1',customer:'cus_1'})];
 const {fetch,calls}=fake(eventsRoute(()=>({data:page,has_more:false})));
 const s=createStripeTest({secretKey:KEY,fetch});
 let flaky=true;const seen=[];
 await s.pollEvents(async e=>{if(e.id==='evt_1'&&flaky)throw Error('stripe_request_failed');seen.push(e.id);});
 assert.deepEqual(seen,[]);
 flaky=false;await s.pollEvents(async e=>{seen.push(e.id);});
 assert.deepEqual(seen,['evt_1','evt_2']);assert.equal(calls.filter(c=>c.path==='/v1/events').at(-1).query.get('created[gte]')!==null,true);
 await s.pollEvents(async()=>{});assert.equal(calls.filter(c=>c.path==='/v1/events').at(-1).query.get('ending_before'),'evt_2');
});
test('feeFor: the real Stripe fee of a paid invoice, from its balance transaction',async()=>{
 const {fetch,calls}=fake((m,p)=>p==='/v1/charges/ch_9'?{id:'ch_9',balance_transaction:{fee:54}}:{});
 const s=createStripeTest({secretKey:KEY,fetch});
 assert.equal(await s.feeFor({id:'in_9',charge:'ch_9'}),54);
 assert.equal(calls[0].query.get('expand[]'),'balance_transaction');
 assert.equal(await s.feeFor({id:'in_0',charge:null}),0);
});
test('invoice.paid books the real Stripe fee in the sandbox',async()=>{
 const store=S.memory();await store.apply('a1',0,[{op:'customer_put',customer:'cus_1'}]);
 const {fetch}=fake((m,p)=>p==='/v1/invoices'?{data:[]}:p==='/v1/subscriptions/sub_1'?SUB:p==='/v1/charges/ch_9'?{id:'ch_9',balance_transaction:{fee:54}}:{});
 const stripe=createStripeTest({secretKey:KEY,fetch});const money=[];
 await W.handleEvent({store,stripe,onMoney:async e=>{money.push(e);}},ev('evt_9',10,'invoice.paid',{id:'in_9',customer:'cus_1',subscription:'sub_1',amount_paid:1999,charge:'ch_9'}));
 assert.equal(money.find(e=>e.kind==='fee').amount,54);assert.equal(money.find(e=>e.kind==='payment').amount,1999);
});
test('resume never sends cancel_at and cancel_at_period_end together (Stripe refuses that)',async()=>{
 let cancelAt=1800360126;
 const {fetch,calls}=fake((m,p,q,b)=>{
  if(p==='/v1/invoices')return {data:[]};
  if(m==='POST'){if(b.has('cancel_at')&&b.has('cancel_at_period_end'))return {status:400,json:{error:{message:'Received both'}}};
   if(b.get('cancel_at_period_end')==='false'&&cancelAt===1800360126&&!b.has('cancel_at'))cancelAt=1800360126; // a yearly cancel_at stays
   if(b.get('cancel_at')==='')cancelAt=null;}
  return {...SUB,cancel_at_period_end:false,cancel_at:cancelAt};
 });
 const sub=await createStripeTest({secretKey:KEY,fetch}).cancelAtPeriodEnd('sub_1',false);
 for(const c of calls.filter(c=>c.method==='POST'))assert.ok(!(c.body.has('cancel_at')&&c.body.has('cancel_at_period_end')));
 assert.equal(sub.cancel_at,null);assert.equal(sub.cancel_at_period_end,false);
});
test('invoice events arrive in the account\'s newest API version: the invoice is re-read in the pinned one',async()=>{
 const {fetch}=fake((m,p)=>p==='/v1/invoices/in_7'?{id:'in_7',customer:'cus_1',subscription:'sub_1',charge:'ch_7',amount_paid:1999,starting_balance:0,ending_balance:0}
  :{data:[ev('evt_7',10,'invoice.paid',{id:'in_7',customer:'cus_1',amount_paid:1999,parent:{subscription_details:{subscription:'sub_1'}}})],has_more:false});
 const got=[];await createStripeTest({secretKey:KEY,fetch}).pollEvents(async e=>{got.push(e.data.object);});
 assert.equal(got[0].subscription,'sub_1');assert.equal(got[0].charge,'ch_7');assert.equal(got[0].credit_used,0);
});
test('AI pack: one-off payment by lookup key fmz_ai_pack, price amount checked, session shape like sim',async()=>{
 let amount=499;
 const {fetch,calls}=fake((m,p,q)=>{
  if(p==='/v1/prices')return {data:[{id:'price_pack',unit_amount:amount,lookup_key:q.get('lookup_keys[]')}]};
  if(p==='/v1/checkout/sessions')return {id:'cs_p',url:'https://checkout.stripe.com/c/pay/cs_p',status:'open',payment_status:'unpaid',customer:'cus_1',mode:'payment',
   subscription:null,payment_intent:null,amount_total:499,amount_subtotal:499,metadata:{fmz_kind:'ai_pack',fmz_actions:'200'}};
 });
 const s=createStripeTest({secretKey:KEY,fetch});
 const cs=await s.createPackSession({customer:'cus_1',actions:200,amount:499,idempotencyKey:'pack-1',successUrl:'http://127.0.0.1:1/billing/return',cancelUrl:'http://127.0.0.1:1/'});
 assert.deepEqual({mode:cs.mode,kind:cs.metadata.fmz_kind,actions:cs.metadata.fmz_actions,total:cs.amount_total,plan:cs.plan},{mode:'payment',kind:'ai_pack',actions:'200',total:499,plan:null});
 assert.equal(calls.find(c=>c.path==='/v1/prices').query.get('lookup_keys[]'),'fmz_ai_pack');
 const post=calls.find(c=>c.path==='/v1/checkout/sessions');
 assert.equal(post.body.get('mode'),'payment');assert.equal(post.body.get('metadata[fmz_kind]'),'ai_pack');assert.equal(post.body.get('metadata[fmz_actions]'),'200');
 assert.equal(post.headers['Idempotency-Key'],'pack-1');
 amount=999;const s2=createStripeTest({secretKey:KEY,fetch});
 await assert.rejects(s2.createPackSession({customer:'cus_1',actions:200,amount:499,idempotencyKey:'pack-2',successUrl:'http://a/',cancelUrl:'http://a/'}),/price_invalid/,'a price that differs from the app is refused');
});
test('feeForSession: real fee of a pack payment, from the payment intent',async()=>{
 const {fetch,calls}=fake((m,p)=>p==='/v1/payment_intents/pi_7'?{id:'pi_7',latest_charge:{id:'ch_7',balance_transaction:{fee:32}}}:{});
 const s=createStripeTest({secretKey:KEY,fetch});
 assert.equal(await s.feeForSession({id:'cs_p',payment_intent:'pi_7'}),32);
 assert.equal(calls[0].query.get('expand[]'),'latest_charge.balance_transaction');
 assert.equal(await s.feeForSession({id:'cs_x',payment_intent:null}),0);
});

test('live keys: only with live:true; the key file stays test-only',()=>{
 const {checkKey}=require('./stripe_test.cjs');const L='sk_live_'+'abcdefghij12';
 assert.throws(()=>checkKey(L),/stripe_live_key_refused/);
 assert.equal(checkKey(L,{live:true}),L);
 assert.equal(checkKey('rk_live_'+'abcdefghij12',{live:true}),'rk_live_abcdefghij12');
 assert.throws(()=>checkKey(KEY,{live:true}),/stripe_test_key_with_live_switch/);
 assert.ok(createStripeTest({secretKey:L,live:true,fetch:async()=>{}}).live);
 assert.equal(createStripeTest({secretKey:KEY,fetch:async()=>{}}).live,false);
});

test('checkout: a subscription price in Stripe that differs from the app is refused (live safety)',async()=>{
 const mk=(amount,currency='eur')=>fake((m,p,q)=>{
  if(p==='/v1/prices')return {data:[{id:'price_pro_m',unit_amount:amount,currency,lookup_key:q.get('lookup_keys[]')}]};
  if(p==='/v1/checkout/sessions')return {id:'cs_2',url:'https://checkout.stripe.com/c/pay/cs_2',status:'open',payment_status:'unpaid',customer:'cus_1',
   subscription:null,amount_total:amount,amount_subtotal:amount,metadata:{fmz_plan:'pro',fmz_interval:'month'}};
 });
 const args={customer:'cus_1',plan:'pro',interval:'month',idempotencyKey:'co-9',successUrl:'http://a/',cancelUrl:'http://a/'};
 const wrong=mk(1099);
 await assert.rejects(createStripeTest({secretKey:KEY,fetch:wrong.fetch}).createCheckoutSession(args),/price_invalid/,'wrong amount');
 assert.ok(!wrong.calls.some(c=>c.path==='/v1/checkout/sessions'),'no checkout made with a wrong price');
 await assert.rejects(createStripeTest({secretKey:KEY,fetch:mk(999,'usd').fetch}).createCheckoutSession(args),/price_invalid/,'wrong currency');
 const ok=await createStripeTest({secretKey:KEY,fetch:mk(999).fetch}).createCheckoutSession(args);
 assert.equal(ok.amount_total,999);
});
