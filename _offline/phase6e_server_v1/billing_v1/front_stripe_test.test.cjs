'use strict';
// billing front with the Stripe SANDBOX driver (no simulator): real hosted page URL,
// absolute return URLs, events read on return, simulator tools switched off.
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('./front.cjs'),C=require('./copy.cjs');
const M='16000000-0000-4000-8000-000000000001';
const consent={immediateStart:true,textVersion:C.CONSENT_VERSION};
const req=(method,url)=>({method,url,headers:{}});

function fakeDriver(){
 const calls=[];let polls=0;
 const d={driver:'test',now:()=>Date.now(),calls,get polls(){return polls;},
  async pollEvents(){polls++;return {handled:0};},
  async createCustomer({actor}){calls.push(['customer',actor]);return {id:'cus_1',object:'customer',metadata:{actor}};},
  async createCheckoutSession(a){calls.push(['checkout',a]);return {id:'cs_1',status:'open',url:'https://checkout.stripe.com/c/pay/cs_1',amount_total:1999,amount_subtotal:1999,promotion_code:null};},
  async getCheckoutSession(){return {id:'cs_1',status:'open',url:'https://checkout.stripe.com/c/pay/cs_1',amount_total:1999,promotion_code:null};},
 };
 return d;
}

test('sandbox: checkout goes to the real Stripe page with absolute return URLs',async()=>{
 const stripe=fakeDriver();
 const b=F.create({stripe,origin:'http://127.0.0.1:18781'});await b.ready;
 const r=await b.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
 assert.equal(r.ok,true);assert.equal(r.url,'https://checkout.stripe.com/c/pay/cs_1');
 const a=stripe.calls.find(c=>c[0]==='checkout')[1];
 assert.equal(a.successUrl,'http://127.0.0.1:18781/billing/return');assert.equal(a.cancelUrl,'http://127.0.0.1:18781/');
});

test('sandbox: simulator tools and pages are off',async()=>{
 const b=F.create({stripe:fakeDriver(),origin:'http://127.0.0.1:18781'});await b.ready;
 assert.deepEqual(await b.handle(F.OWNER_ACTOR,{operation:'owner_sim_advance',days:3}),{ok:false,code:'sim_only'});
 assert.equal((await b.route(req('GET','/billing/checkout/cs_1'),undefined))?.status??404,404);
 assert.equal((await b.route(req('POST','/billing/sim/complete'),'{}'))?.status??404,404);
});

test('sandbox: returning from payment reads Stripe events first',async()=>{
 const stripe=fakeDriver();
 const b=F.create({stripe,origin:'http://127.0.0.1:18781'});await b.ready;
 const before=stripe.polls;
 const back=await b.route(req('GET','/billing/return?status=paid'),undefined);
 assert.equal(back.status,302);assert.ok(stripe.polls>before);
});

test('without a key file the simulator stays in charge',async()=>{
 const b=F.create({stripeKeyFile:null});
 assert.equal(b.stripe.driver,'sim');
});

test('sandbox: a member with a customer left over from the simulator gets a fresh Stripe customer',async()=>{
 const S=require('./store.cjs');const store=S.memory();
 await store.apply(M,0,[{op:'customer_put',customer:'cus_sim1'},{op:'subscription_put',record:{stripe_id:'sub_sim1',customer:'cus_sim1',plan:'ai',interval:'month',status:'active',
  period_start:Date.now()-86400000,period_end:Date.now()+20*86400000,cancel_at_period_end:false,cancel_at:null,first_paid_at:Date.now()-86400000,promo:null,amount_paid:1999}}]);
 const stripe=fakeDriver();stripe.customerExists=async id=>id!=='cus_sim1';
 const b=F.create({store,stripe,origin:'http://127.0.0.1:18781'});await b.ready;
 const r=await b.handle(M,{operation:'billing_checkout_start',plan:'ai',interval:'month',consent});
 assert.equal(r.ok,true,JSON.stringify(r));
 const st=await store.load(M);
 assert.equal(st.customer,'cus_1');assert.equal(st.subscriptions[0].status,'canceled');
 assert.equal(stripe.calls.find(c=>c[0]==='checkout')[1].customer,'cus_1');
});
