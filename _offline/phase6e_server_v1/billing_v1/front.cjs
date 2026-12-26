'use strict';
// billing_v1 wiring for the durable LOCAL front (durable_local_front.cjs).
// - Synchronous entitlement for the existing Youri AI modules, from a per-request
//   cache of the actor's billing document (fallback: the old synthetic fixtures for
//   accounts that have no billing record yet).
// - Stripe simulator pages: hosted-checkout look-alike, return URL, portal, webhook.
const crypto=require('node:crypto');
const R=require('./rules.cjs'),S=require('./store.cjs'),C=require('./copy.cjs'),W=require('./webhooks.cjs'),Svc=require('./service.cjs');
const {createStripe}=require('./stripe.cjs');
const Mailer=require('./mailer.cjs');
const {createStripeTest,readKeyFile}=require('./stripe_test.cjs');
const G=require('../growth_v1/rules.cjs');
// Unused customer credit (growth rewards) = given - used by paid invoices.
const creditLeft=st=>Math.max(0,(st.credits||[]).reduce((n,c)=>n+c.cents,0)-(st.credit_used||0));
// What is left of each reward, oldest first (invoices use them one at a time, in order).
function creditQueue(st){let used=st.credit_used||0;const q=[];
 for(const c of [...(st.credits||[])].sort((a,b)=>a.at-b.at)){const take=Math.min(used,c.cents);used-=take;if(c.cents-take>0)q.push(c.cents-take);}
 return q;}
const OWNER_ACTOR=process.env.FMZ_OWNER_ACTOR||'16000000-0000-4000-8000-000000000009';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// mailSend: the e-mail sender (tests inject one); undefined = from FMZ_BREVO_API_KEY + FMZ_MAIL_FROM, null = off (outbox only).
// langFor(actor): the member's app language for mails made without a request (webhooks, tick).
function create({betalen='stripe',mailSend,langFor=()=>'nl',billingStore=null,store:givenStore=null,fixtureEntitlement=()=>null,nameFor=()=>null,emailFor=nameFor,knownActors=()=>[],now=()=>Date.now(),onMoney=async()=>{},onCancelReason=async()=>{},onPtCode=async()=>{},onPtInvite=async()=>{},
 modelFor=()=>process.env.FMZ_CLAUDE_MODEL||'claude-sonnet-5-5',aiTotalCapMicro=Svc.totalCapFrom(process.env),aiModeFor=()=>'off',
 stripe:givenStripe=null,stripeKeyFile=process.env.FMZ_STRIPE_KEY_FILE||null,origin='',pollWaitMs=8000}){
 const actorForEmail=email=>knownActors().find(a=>emailFor(a)===String(email).trim().toLowerCase())||null;
 const store=givenStore||(billingStore?S.remote(billingStore):S.memory());
 const cache=new Map();
 const mail=Mailer.createDelivery({store,send:mailSend===undefined?Mailer.senderFromEnv(process.env):mailSend,emailFor:async a=>emailFor(a),now:()=>clock()});
 let stripe;
 // Clock: the simulator's (it can travel in time) or the real one (Stripe sandbox).
 const clock=()=>stripe.sim?stripe.sim.now():now();
 // After a Stripe event: its member mail (start, failed payment, AI pack) is e-mailed at once.
 const onEvent=async e=>{const r=await W.handleEvent({store,stripe,now:clock,onMoney,langFor},e);if(r?.actor)mail.kick(r.actor);return r;};
 const handleWebhook=async(raw,header)=>onEvent(stripe.verify(raw,header));
 // Stripe sandbox ('test' driver): a key file in _lokaal selects it; events are read.
 if(givenStripe)stripe=givenStripe;
 else if(stripeKeyFile){
  // A broken key file never stops the app: the simulator is used and the reason logged (never the key).
  try{stripe=createStripeTest({secretKey:readKeyFile(stripeKeyFile),now,portalReturnUrl:(origin||'http://127.0.0.1')+'/'});}
  catch(e){console.error('Stripe-sandbox niet gebruikt ('+e.message+'): nagebootste Stripe actief.');}
 }
 if(!stripe)stripe=createStripe({driver:'sim',now,secret:'whsec_local_'+crypto.randomBytes(16).toString('hex'),baseUrl:'',onEvent:handleWebhook});
 const sandbox=!stripe.sim;
 // What the owner sees at the top of his pages: nagebootst (local), Stripe test mode, or live (real money).
 const paymentMode=stripe.sim?'sim':stripe.live===true?'live':'sandbox';
 // One poll at a time. fresh: also read what arrived after a poll that was already
 // running (an action just done). settle: never hold a request longer than pollWaitMs.
 let polling=null,again=null;
 const pollOnce=()=>stripe.pollEvents(onEvent).catch(()=>{});
 const poll=({fresh=false}={})=>{if(!sandbox)return Promise.resolve();
  if(!polling){polling=pollOnce().finally(()=>{polling=null;});return polling;}
  if(!fresh)return polling;
  if(!again)again=polling.then(()=>{again=null;return poll();});
  return again;};
 const settle=p=>new Promise(r=>{const t=setTimeout(r,pollWaitMs);if(t.unref)t.unref();p.then(()=>{clearTimeout(t);r();},()=>{clearTimeout(t);r();});});
 const svc=Svc.create({store,stripe,now:clock,ownerActor:OWNER_ACTOR,origin:sandbox?origin:'',nameFor,knownActors,onMoney,onCancelReason,onPtCode,onPtInvite,
  paymentMode,betalen,modelFor,aiTotalCapMicro,mailer:mail,langFor});
 const refresh=async actor=>{cache.set(actor,await store.load(actor));};
 const entitlementFor=(actor,view)=>{
  const state=cache.get(actor);
  if(state&&state.revision>0)return R.envelopeFor(actor,view,state,clock());
  return fixtureEntitlement(actor,view);
 };
 const SIM_OPS=['owner_sim_advance','owner_sim_fail_renewal','owner_sim_settle'];
 // LOCAL test "time travel": the app keeps the real clock (the Youri AI gate uses
 // it), so instead every stored time and the simulator's data age by ms, then
 // whatever is now due (renewals, grace, expiry, reminders) runs.
 async function age(ms){
  for(const actor of [...(await store.list()).map(m=>m.actor),S.OWNER_DOC]){
   for(let i=0;i<3;i++){const st=await store.load(actor);if(!st.revision)break;
    try{await store.apply(actor,st.revision,[{op:'sim_shift',ms}]);break;}catch(e){if(e.message!=='store_conflict')throw e;}}
  }
  stripe.sim.shift(ms);await stripe.sim.advance(0);await svc.tick();
  for(const f of ageHooks)await f(ms).catch(()=>{});
 }
 // growth_v1 ages its own data along with billing (owner 'Testen').
 const ageHooks=[];const afterAge=f=>{ageHooks.push(f);};
 async function handle(actor,raw){
  await ready;
  // The app sends {workspace,version,operation,input}; operations read flat fields.
  const input=raw?.input&&typeof raw.input==='object'&&!Array.isArray(raw.input)?raw.input:{};
  const {workspace:_w,version:_v,input:_i,...flat}=raw&&typeof raw==='object'?raw:{};
  const body={...flat,...input,operation:raw?.operation};
  if(typeof body.email==='string'&&body.actor===undefined)body.actor=actorForEmail(body.email);
  const op=body.operation;
  // Light read for the owner's mode bar (every owner page): payments and AI mode, nothing about members.
  if(op==='owner_mode'){if(actor!==OWNER_ACTOR)return {ok:false,code:'owner_only'};
   const ai=await svc.aiTotal().catch(()=>null);
   return {ok:true,payments:paymentMode,ai:aiModeFor(),aiTotal:ai?{pct:ai.pct,warn:ai.warn,reached:ai.reached,capMicro:ai.capMicro,micro:ai.micro}:null};}
  if(SIM_OPS.includes(op)){
   if(actor!==OWNER_ACTOR)return {ok:false,code:'owner_only'};
   if(sandbox)return {ok:false,code:'sim_only'};
   try{
    if(op==='owner_sim_advance'){const d=Number(body.days);if(!Number.isInteger(d)||d<1||d>400)return {ok:false,code:'request_invalid'};await age(d*R.DAY);}
    else if(op==='owner_sim_settle'){
     if(typeof body.actor!=='string')return {ok:false,code:'request_invalid'};
     const sub=(await store.load(body.actor)).subscriptions.find(s=>s.status==='incomplete');if(!sub)return {ok:false,code:'no_subscription'};
     await stripe.sim.settleSubscription(sub.stripe_id,body.result==='succeeded'?'succeeded':'failed');
    }else{
     if(typeof body.actor!=='string')return {ok:false,code:'request_invalid'};
     const sub=(await store.load(body.actor)).subscriptions.find(s=>s.status==='active');if(!sub)return {ok:false,code:'no_subscription'};
     // Age data up to the renewal moment, then let that renewal fail.
     const due=sub.period_end-clock();if(due>0)await age(due);
     const fresh=(await store.load(body.actor)).subscriptions.find(s=>s.stripe_id===sub.stripe_id);
     if(fresh?.status==='active')await stripe.sim.failRenewal(sub.stripe_id);
    }
    return {ok:true,simNow:clock()};
   }catch{return {ok:false,code:'request_invalid'};}
  }
  const out=await svc.handle(actor,body);
  // Sandbox: Stripe's answer to what was just done arrives as events; read them now.
  if(sandbox&&op!=='billing_read')await settle(poll({fresh:true}));
  await refresh(actor);
  return out;
 }
 // Pages of the simulated Stripe (not part of the app, like the real hosted pages).
 function checkoutPage(id){
  return stripe.getCheckoutSession(id).then(cs=>{
   // AI pack (one-off payment) or a subscription.
   const lines=cs.mode==='payment'?['Extra AI-pakket · '+cs.metadata.fmz_actions+' AI-acties · '+C.eur(cs.amount_total)+' (incl. 21% btw)','Eenmalige betaling, wordt nooit automatisch herhaald.','12 maanden geldig. Wordt pas gebruikt als je maandtegoed op is.']
    :C.summaryLines({plan:cs.plan,interval:cs.interval,amount:cs.amount_total,lang:'nl'});
   const discount=cs.amount_total!==cs.amount_subtotal?`<p class="d">Kortingscode ${esc(cs.promotion_code)}: ${C.eur(cs.amount_subtotal)} → ${C.eur(cs.amount_total)} (eerste periode)</p>`:'';
   return `<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Betalen – Fit Met Zorge (testomgeving)</title>
<style>body{font-family:system-ui,sans-serif;background:#F7F8F6;color:#23414F;margin:0;padding:24px}main{max-width:420px;margin:0 auto;background:#fff;border-radius:14px;padding:24px;box-shadow:0 1px 3px #23414F22}
.sim{background:#C9DAE1;border-radius:8px;padding:8px 12px;font-size:14px}h1{font-size:22px}button{display:block;width:100%;margin:10px 0;padding:14px;border-radius:10px;border:1px solid #30566A;background:#30566A;color:#fff;font-size:16px;cursor:pointer}
button.alt{background:#fff;color:#30566A}.d{color:#30566A;font-weight:600}a{color:#30566A}</style></head><body><main>
<p class="sim">Nagebootste Stripe-betaalpagina (testomgeving). Er wordt geen echt geld afgeschreven.</p>
<h1>${esc(lines[0])}</h1>${discount}<p>${esc(lines[1])}</p><p>${esc(lines[2])}</p>
${cs.status!=='open'?'<p>Deze betaalsessie is al afgerond.</p><p><a href="/">Terug naar de app</a></p>':`
<button data-m="apple_pay" data-o="paid">Betalen met Apple Pay (test)</button>
<button data-m="google_pay" data-o="paid">Betalen met Google Pay (test)</button>
<button data-m="ideal" data-o="paid">Betalen met iDEAL (test)</button>
<button class="alt" data-m="ideal" data-o="async_pending">iDEAL, bevestiging later (test)</button>
<button class="alt" data-m="card" data-o="declined">Kaart geweigerd (test)</button>
<p><a href="${esc(cs.cancel_url)}">Annuleren en terug naar de app</a></p>`}
<p id="msg" role="status"></p></main>
<script>document.querySelectorAll('button[data-m]').forEach(b=>b.onclick=async()=>{
 if(b.dataset.o==='declined'){document.getElementById('msg').textContent='Betaling geweigerd. Kies een andere betaalmethode.';return;}
 document.querySelectorAll('button').forEach(x=>x.disabled=true);
 const r=await fetch('/billing/sim/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session:${JSON.stringify(cs.id)},method:b.dataset.m,outcome:b.dataset.o})});
 const j=await r.json();if(j.ok)location.href=j.redirect;else document.getElementById('msg').textContent=j.code==='session_expired'?'Deze betaalsessie is verlopen of je hebt al een abonnement. Ga terug naar de app.':'Er ging iets mis. Probeer het opnieuw.';});</script></body></html>`;
  });
 }
 async function route(req,raw){
  await ready;
  const url=new URL(req.url,'http://local');
  let m;
  if(req.method==='GET'&&url.pathname==='/billing/return'){
   // Sandbox: read Stripe's events first, so the app already shows the new state.
   await settle(poll({fresh:true}));
   const st=url.searchParams.get('status')==='pending'?'pending':'paid';
   return {status:302,headers:{Location:'/?billing='+(url.searchParams.get('kind')==='pack'?'pack_':'')+st+'#lid/abonnement'}};
  }
  // Below: pages of the simulated Stripe only (the sandbox uses Stripe's own pages).
  if(sandbox)return null;
  if(req.method==='GET'&&(m=/^\/billing\/checkout\/(cs_[A-Za-z0-9_]+)$/.exec(url.pathname))){
   try{return {status:200,type:'text/html',body:await checkoutPage(m[1])};}catch{return {status:404,type:'text/html',body:'<p>Onbekende betaalsessie.</p>'};}
  }
  if(req.method==='POST'&&url.pathname==='/billing/sim/complete'){
   let b;try{b=JSON.parse(raw);}catch{return {status:400,json:{ok:false}};}
   try{
    const cs=await stripe.getCheckoutSession(String(b.session));
    // Only the member's newest open session can be paid, and never on top of an
    // existing (or still pending) subscription.
    const owner=await store.actorForCustomer(cs.customer),st=owner?await store.load(owner):null;
    if(cs.status==='open'&&cs.mode!=='payment'&&(!st||st.sessions.find(x=>x.id===cs.id)?.status!=='open'||st.subscriptions.some(x=>['active','trialing','past_due','incomplete'].includes(x.status))))
     return {status:409,json:{ok:false,code:'session_expired'}};
    if(cs.status==='open')await stripe.sim.completeCheckout(cs.id,{method:['apple_pay','google_pay','ideal','card'].includes(b.method)?b.method:'card',outcome:b.outcome==='async_pending'?'async_pending':'paid'});
    return {status:200,json:{ok:true,redirect:cs.success_url+(cs.success_url.includes('?')?'&':'?')+'status='+(b.outcome==='async_pending'?'pending':'paid')}};
   }catch{return {status:409,json:{ok:false}};}
  }
  if(req.method==='GET'&&(m=/^\/billing\/portal\/(cus_[A-Za-z0-9_]+)$/.exec(url.pathname))){
   return {status:200,type:'text/html',body:`<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Betaalmethode – testomgeving</title></head>
<body style="font-family:system-ui;background:#F7F8F6;color:#23414F;padding:24px"><main style="max-width:420px;margin:auto;background:#fff;border-radius:14px;padding:24px">
<p style="background:#C9DAE1;border-radius:8px;padding:8px 12px">Nagebootst Stripe-klantportaal (testomgeving).</p><h1 style="font-size:22px">Betaalmethode wijzigen</h1>
<p>Hier wijzig je later je betaalmethode en zie je je facturen. In deze testomgeving is er niets te wijzigen.</p><p><a href="/" style="color:#30566A">Terug naar de app</a></p></main></body></html>`};
  }
  if(req.method==='POST'&&url.pathname==='/billing/webhook'){
   try{await handleWebhook(raw,String(req.headers['stripe-signature']||''));return {status:200,json:{received:true}};}
   catch(e){return {status:e.message==='signature'?400:500,json:{received:false}};}
  }
  return null;
 }
 // Rebuild the simulator's memory from the durable store (after a restart).
 // Sandbox instead: read Stripe's events now and every 5 seconds.
 const ready=(async()=>{
  if(sandbox){poll();const t=setInterval(()=>{poll();},5000);t.unref();return;}
  const members=await store.list(),own=await store.load(S.OWNER_DOC);
  stripe.sim.restore({customers:members.filter(m=>m.state.customer).map(m=>({id:m.state.customer,actor:m.actor})),
   subscriptions:members.flatMap(m=>m.state.subscriptions),coupons:own.coupons,
   balances:members.filter(m=>m.state.customer).map(m=>({customer:m.state.customer,cents:creditLeft(m.state),queue:creditQueue(m.state)}))});
 })().catch(()=>{});
 const timer=setInterval(()=>svc.tick().catch(()=>{}),3600000);timer.unref();

 // ---- growth_v1 hooks. Every reward is idempotent per id: the billing document
 // records it first (credit_put / extension_put / grant_put), then Stripe is told.
 const DAY=R.DAY,GRANTING=new Set(['active','trialing','past_due']);
 const current=st=>[...st.subscriptions].sort((a,b)=>b.period_start-a.period_start).find(s=>GRANTING.has(s.status)&&s.first_paid_at!==null)||null;
 // Winkelabonnementen die echt betaald zijn (testaankopen uit de sandbox tellen niet voor loyaliteit).
 const realSubs=st=>(st.store_subs||[]).filter(s=>s.environment==='production');
 // Behind on payment (past_due) is not paying: no loyalty steps until paid again.
 async function payingFor(actor){await ready;const s=current(await store.load(actor));if(s)return s.status!=='past_due'?{plan:s.plan,interval:s.interval}:null;
  const w=R.storeCurrent({store_subs:realSubs(await store.load(actor))},clock());return w?{plan:w.plan,interval:w.interval,store:true}:null;}
 // New for an invite: never paid, never a trial, no gifts (a referral bonus itself is fine).
 async function isNewAccount(actor){await ready;const st=await store.load(actor);
  return !st.trial&&!(st.store_subs||[]).length&&st.subscriptions.every(s=>s.first_paid_at===null)&&st.grants.every(g=>g.kind==='referral');}
 async function spansFor(actor){await ready;const st=await store.load(actor),now=clock();
  // Alleen betaalde periodes tellen: bij Apple staan ze per periode in `paid`; bij een terugbetaling valt de laatste periode weg.
  const last=s=>s.status==='revoked'?s.period_end-(s.interval==='year'?365:30)*DAY:s.period_end;
  const shop=realSubs(st).flatMap(s=>(s.paid||[[s.first_at,last(s)]]).filter(([a,b])=>b>a).map(([a,b])=>({status:'canceled',first_paid_at:a,period_start:a,period_end:b,cancel_at:null,cancel_at_period_end:false})));
  const subs=[...st.subscriptions,...shop],firsts=subs.map(s=>s.first_paid_at).filter(Number.isSafeInteger);
  return {firstPaid:firsts.length?Math.min(...firsts):null,spans:G.paidSpans(subs,now),now};}
 // coach_v1: members with live Personal Coaching (trainer = the owner in this app).
 async function ptActors(){await ready;const now=clock(),out=[];
  for(const {actor,state} of await store.list()){if(actor===S.OWNER_DOC)continue;
   const g=state.grants.filter(x=>x.kind==='personal_coaching'&&!x.revoked&&(x.end===null||x.end>now)).sort((a,b)=>a.start-b.start)[0];
   if(g)out.push({actor,since:g.start,end:g.end});}
  return out;}
 // achieve_v1: when a trial ends (still ahead) and when a planned cancellation takes effect.
 async function endingFor(actor){await ready;const st=await store.load(actor),now=clock(),sub=current(st),shop=sub?null:R.storeCurrent(st,now);
  // A trial member who already pays gets no trial-ending warning (review I1).
  const trialEnd=!sub&&!shop&&st.trial&&st.trial.start+R.TRIAL_MS>now?st.trial.start+R.TRIAL_MS:null;
  const cancelAt=sub?(sub.cancel_at??(sub.cancel_at_period_end?sub.period_end:null)):shop?.cancelAtPeriodEnd?shop.periodEnd:null;
  return {trialEnd,cancelAt};}
 async function reward(actor,{id,form,cents=null,days=null,source='referral'}){
  await ready;
  if(typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(id)||!['credit','extend','grant'].includes(form))return {ok:false,code:'request_invalid'};
  if(form==='credit'&&!(Number.isSafeInteger(cents)&&cents>0)||form!=='credit'&&!(Number.isSafeInteger(days)&&days>0))return {ok:false,code:'request_invalid'};
  // Gratis dagen: via de spaarpot (dagen.cjs), dus na een proef en nooit dubbel met een lopend abonnement.
  if(form==='grant'){
   try{await svc.giveDays(actor,{id,source:source==='loyalty'?'loyalty':'referral',days});await refresh(actor);return {ok:true};}
   catch(e){return {ok:false,code:e.message==='store_conflict'?'store_conflict':'store_unavailable'};}
  }
  for(let attempt=0;attempt<3;attempt++){
   const st=await store.load(actor),now=clock(),sub=current(st);
   try{
    if(form==='credit'){
     if(!(st.credits||[]).some(c=>c.id===id)){
      if(!sub||!st.customer)return {ok:false,code:'no_subscription'};
      await store.apply(actor,st.revision,[{op:'credit_put',record:{id,cents,at:now}}]);
      // Only right after the record is written: an existing record is already in
      // the balance (restore rebuilds it), so a repeat after a restart adds nothing.
      await stripe.addCredit({customer:st.customer,cents,idempotencyKey:'credit-'+id});
     }
    }else if(form==='extend'){
     if(!(st.extensions||[]).some(c=>c.id===id)){
      if(!sub)return {ok:false,code:'no_subscription'};
      await store.apply(actor,st.revision,[{op:'extension_put',record:{id,days,at:now}}]);
      await stripe.extendPeriod({subscription:sub.stripe_id,ms:days*DAY,idempotencyKey:'extend-'+id});
     }
    }
    await refresh(actor);return {ok:true};
   }catch(e){if(e.message!=='store_conflict')return {ok:false,code:'store_unavailable'};}
  }
  return {ok:false,code:'store_conflict'};
 }
 return Object.freeze({betalen,mail,ready,now:clock,sandbox,poll,OPS:[...svc.OPS,...SIM_OPS,'owner_mode'],paymentMode,handle,refresh,entitlementFor,route,OWNER_ACTOR,store,stripe,svc,reward,payingFor,isNewAccount,spansFor,afterAge,endingFor,ptActors});
}
module.exports=Object.freeze({create,OWNER_ACTOR});
