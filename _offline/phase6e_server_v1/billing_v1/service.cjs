'use strict';
// billing_v1 operations for members and for the owner (Youri). Display-ready
// results only; the server decides everything. Errors are returned as
// {ok:false,code}, never thrown to the caller.
const crypto=require('node:crypto');
const R=require('./rules.cjs'),S=require('./store.cjs'),C=require('./copy.cjs'),W=require('./webhooks.cjs'),T=require('../ai_tegoed_v1/rules.cjs'),D=require('./dagen.cjs');
const DAY=86400000,WITHDRAW_MS=14*DAY,YEAR_MS=365*DAY,MONTH_MS=30*DAY,REMINDER_MS=14*DAY,SESSION_REUSE_MS=30*60*1000;
// Stripe ends an unpaid Checkout page after 24 hours (its default expires_at); until then it can still be paid.
const CHECKOUT_LIFE_MS=DAY;
const PLANS=['pro','ai'],INTERVALS=['month','year'];
const KNOWN=new Set(['payment_pending','store_conflict','store_unavailable','promo_invalid','owner_only','consent_required','already_subscribed','trial_used','already_ai',
 'no_subscription','withdraw_expired','cancel_final','already_cancelled','pt_request_open','contact_required','request_invalid','not_found','ai_no_access','ai_credit_empty',
 'pt_code_invalid','pt_code_locked','already_pt','pt_needs_member','gift_invalid','gift_used','gift_full','store_only']);
const GRANTING=new Set(['active','trialing','past_due']);
const MEMBER_OPS=['billing_read','billing_trial_start','billing_checkout_start','billing_cancel','billing_resume','billing_withdraw','billing_portal','billing_pt_code_redeem','billing_ai_pack_checkout','billing_pt_invite_answer','billing_gift_redeem'];
const OWNER_OPS=['owner_overview','owner_grant','owner_revoke','owner_stop_paid','owner_pt_decide','owner_pt_add','owner_coupon_create','owner_coupon_pause','owner_ai_limit',
 'owner_pt_code_create','owner_pt_code_revoke','owner_pt_codes','owner_pt_invite','owner_pt_invite_withdraw','owner_gift_code_create','owner_gift_code_pause','owner_days_revoke'];
const OPS=Object.freeze([...MEMBER_OPS,...OWNER_OPS]);
const fail=code=>{throw Error(code);};
const rid=p=>p+'-'+crypto.randomBytes(8).toString('hex');
const lang=b=>C.LANGS.includes(b?.language)?b.language:'nl';
const endOrNull=x=>x===null||x===undefined?null:Number.isSafeInteger(x)?x:fail('request_invalid');
// PT-code: 8 characters (Crockford base32), shown as FMZ-XXXX-XXXX; typing slips are forgiven.
const PT_ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ',PT_VALID_MS=30*86400000,PT_LOCK_MS=3600000,PT_LOCK_TRIES=5;
function ptNormal(raw){
 let c=String(raw??'').toUpperCase().replace(/[\s-]/g,'');
 if(c.length===11&&c.startsWith('FMZ'))c=c.slice(3);
 c=c.replace(/O/g,'0').replace(/[IL]/g,'1');
 return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(c)?c:null;
}
const ptHash=c=>crypto.createHash('sha256').update(c).digest('hex');
const ptNew=()=>Array.from({length:8},()=>PT_ALPHABET[crypto.randomInt(32)]).join('');
// Month limit of the real Claude cost for all members together (Youri's bill), in millionths of a euro.
// FMZ_AI_MAX_EUR_TOTAL: euros (default 150); 0 or 'off' switches it off.
const TOTAL_CAP_DEFAULT=150000000;
function totalCapFrom(env){
 const v=String(env?.FMZ_AI_MAX_EUR_TOTAL??'').trim().toLowerCase();
 if(v==='off'||v==='0')return null;
 const n=Number(v);return v&&Number.isFinite(n)&&n>0?Math.round(n*1000000):TOTAL_CAP_DEFAULT;
}

// paymentMode: 'sim' (nagebootste Stripe, test buttons allowed), 'sandbox' (Stripe test mode) or 'live' (real money).
// modelFor(): the Claude model the app uses (for the cost per token). aiTotalCapMicro: see totalCapFrom (null = off).
// mailer: billing_v1/mailer.cjs createDelivery (kick after a member mail is stored, deliverAll in the tick); default off.
// langFor(actor): the member's app language (nl/en/de) for mails without a language in the request (tick, webhooks).
function create({mailer=null,langFor=()=>'nl',store,stripe,now=()=>Date.now(),ownerActor,origin='',notifyOwner=()=>{},onPtCode=async()=>{},onPtInvite=async()=>{},nameFor=()=>null,aiCostFor=()=>null,knownActors=()=>[],onMoney=async()=>{},onCancelReason=async()=>{},
 paymentMode='sim',betalen='stripe',modelFor=()=>'claude-sonnet-5-5',aiTotalCapMicro=TOTAL_CAP_DEFAULT}){
 if(!store||!stripe||typeof ownerActor!=='string')fail('billing_config');
 const capMicro=Number.isSafeInteger(aiTotalCapMicro)&&aiTotalCapMicro>0?aiTotalCapMicro:null;
 // This month's real Claude cost of everyone (members + Youri's own), cached for a minute; every tracked cost adds to it.
 let totalCache=null;
 async function monthTotal(){
  const month=T.monthKey(now());
  if(totalCache&&totalCache.month===month&&Date.now()-totalCache.at<60000)return totalCache.micro;
  let micro=0;for(const {state} of await store.list())for(const u of state.ai_usage||[])if(u.month===month)micro+=(u.real||0)+(u.youri||0);
  totalCache={month,micro,at:Date.now()};return micro;
 }
 const totalCapped=async()=>capMicro!==null&&await monthTotal().catch(()=>0)>=capMicro;
 async function aiTotal(){const micro=await monthTotal().catch(()=>0);
  return {month:T.monthKey(now()),micro,capMicro:capMicro,pct:capMicro?Math.min(1,micro/capMicro):0,warn:capMicro!==null&&micro>=capMicro*0.8,reached:capMicro!==null&&micro>=capMicro};}
 // load -> mutations -> apply, retried on a revision race.
 async function change(actor,build){
  for(let i=0;i<3;i++){
   const state=await store.load(actor);const out=await build(state);
   if(!out||!out.mutations?.length)return out?.result;
   try{await store.apply(actor,state.revision,out.mutations);
    // A member mail was stored: e-mail it now (never delays the answer; off = local outbox only).
    if(mailer&&out.mutations.some(m=>m.op==='mail_put'&&m.record.to==='member'))Promise.resolve().then(()=>mailer.kick(actor)).catch(()=>{});
    return out.result;}
   catch(e){if(e.message!=='store_conflict')throw e;}
  }
  fail('store_conflict');
 }
 // Cancelled before the period end with the rest refunded (renewed year, art. 6:236 j BW).
 const refundedCancel=sub=>sub.cancel_at!==null&&sub.cancel_at<sub.period_end;
 const current=s=>[...s.subscriptions].sort((a,b)=>b.period_start-a.period_start).find(x=>GRANTING.has(x.status))||null;
 const withdrawable=(sub,t)=>!!sub&&sub.first_paid_at!==null&&t<sub.first_paid_at+WITHDRAW_MS;
 async function ensureCustomer(actor){
  const s=await store.load(actor);if(s.customer)return s.customer;
  const c=await stripe.createCustomer({actor});
  await change(actor,st=>st.customer?null:{mutations:[{op:'customer_put',customer:c.id}]});
  return (await store.load(actor)).customer;
 }
 // Stripe sandbox: a stored customer Stripe does not know (left over from the
 // simulator) is replaced, and its simulated subscriptions end. Sim has no such check.
 async function healCustomer(actor){
  if(typeof stripe.customerExists!=='function')return;
  const s=await store.load(actor);if(!s.customer||known.has(s.customer))return;
  if(await stripe.customerExists(s.customer)){known.add(s.customer);return;}
  const c=await stripe.createCustomer({actor,previous:s.customer});
  await change(actor,st=>st.customer===s.customer?{mutations:[{op:'customer_replace',customer:c.id,previous:s.customer}]}:null);
  known.add(c.id);
 }
 const known=new Set(); // customers Stripe confirmed (checked once per run)
 const HEAL_OPS=['billing_ai_pack_checkout','billing_checkout_start','billing_cancel','billing_resume','billing_withdraw','billing_portal'];
 // Youri's gift stays a surprise: a member sees nothing of it until the 300 are used up.
 const shown=b=>{if(b.giftActive)return b;const {gift:_g,giftLeft,giftActive:_a,...rest}=b;return {...rest,total:b.total-giftLeft};};
 const aiCredit=(s,sum,t,l,o)=>({...shown(T.balance(s,sum,t,o)),pack:{actions:T.PACK.actions,amount:T.PACK.amount,validDays:Math.round(T.PACK.validMs/DAY),
  consent:{version:C.PACK_CONSENT_VERSION,text:C.pick(C.PACK_CONSENT,l)}}});
 const mailRec=(kind,to,m,id,lg)=>({op:'mail_put',record:{id:id||rid('m'),kind,to,subject:m.subject,body:m.body,at:now(),...(lg?{lang:lg}:{})}});
 // Language of a member mail: what the app sends, else the member's own setting, else Dutch.
 async function langOf(actor,b){
  if(C.LANGS.includes(b?.language))return b.language;
  let l=null;try{l=await langFor(actor);}catch{}
  return C.LANGS.includes(l)?l:'nl';
 }

 // Gratis dagen (dagen.cjs): in de spaarpot zetten en laten ingaan zodra er niets lopends meer is. Elk id telt één keer.
 const savedView=s=>D.saved(s).map(x=>({id:x.id,tier:x.tier,days:x.days,source:x.source}));
 async function startDays(actor,s){
  if(!(s.day_bank||[]).length||!D.settle(s,now()).length)return s;
  try{await change(actor,x=>{const m=D.settle(x,now());return m.length?{mutations:m}:null;});return await store.load(actor);}catch{return s;}
 }
 async function giveDays(actor,{id,source,tier='ai',days}){
  const put=await change(actor,s=>D.has(s,id)?null:{mutations:[{op:'bank_put',record:D.entry({id,source,tier,days,at:now()})}],result:true});
  const s=await startDays(actor,await store.load(actor));
  return {ok:true,fresh:put===true,saved:(s.day_bank||[]).some(x=>x.id===id&&x.status==='saved')};
 }

 const member={
  // Cadeaucode van Youri: eerst op de code (één keer per lid, met maximum), dan in de spaarpot van het lid.
  // Viel de server ertussen uit, dan maakt dezelfde code het bij een nieuwe poging af.
  async billing_gift_redeem(actor,b){
   if(actor===ownerActor)fail('request_invalid');
   const t=now(),s0=await store.load(actor),code=String(b.code??'').trim().toUpperCase();
   if((s0.pt_attempts||[]).filter(x=>t-x<PT_LOCK_MS).length>=PT_LOCK_TRIES)fail('pt_code_locked');
   const id='code-'+code;let used=null;
   try{
    await change(S.OWNER_DOC,s=>{const c=(s.gift_codes||[]).find(x=>x.code===code);if(!c)fail('gift_invalid');
     used=c;if(c.used.some(u=>u.actor===actor)){if(D.has(s0,id))fail('gift_used');return null;}
     if(!c.active||c.expires_at!==null&&t>=c.expires_at)fail('gift_invalid');
     if(c.used.length>=c.max)fail('gift_full');
     return {mutations:[{op:'gift_code_use',code,actor,at:t}]};});
   }catch(e){
    if(e.message==='gift_invalid')await change(actor,()=>({mutations:[{op:'pt_attempt',at:t}]})).catch(()=>{});
    throw e;
   }
   const r=await giveDays(actor,{id,source:'code',tier:used.tier,days:used.days});
   return {ok:true,days:used.days,tier:used.tier,saved:r.saved};
  },
  async billing_read(actor,b){
   const s=await startDays(actor,await store.load(actor)),t=now(),sum=R.summary(s,t),sub=current(s),invite=(s.pt_invites||[]).find(x=>x.status==='open')||null;
   const open=s.sessions.find(x=>x.status==='open'&&t-x.at<SESSION_REUSE_MS)||null;
   return {ok:true,isOwner:actor===ownerActor,hasRecord:s.revision>0,...sum,prices:R.PRICES,vatPercent:R.VAT_PERCENT,
    trialAvailable:!s.trial&&sum.tier!=='ai',canWithdraw:withdrawable(sub,t),withdrawUntil:sub&&sub.first_paid_at?sub.first_paid_at+WITHDRAW_MS:null,
    consent:{version:C.CONSENT_VERSION,text:C.pick(C.CONSENT,lang(b))},
    offers:PLANS.flatMap(plan=>INTERVALS.map(interval=>({plan,interval,amount:R.PRICES[plan][interval],lines:C.summaryLines({plan,interval,amount:R.PRICES[plan][interval],lang:lang(b)})}))),
    pendingSession:open?{id:open.id,plan:open.plan,interval:open.interval}:null,
    requests:s.requests.map(r=>({id:r.id,status:r.status,at:r.at})),aiCredit:aiCredit(s,sum,t,lang(b),{totalCapped:await totalCapped()}),
    ptInvite:invite?{id:invite.id,at:invite.at}:null,savedDays:savedView(s),
    // AVG delete (privacy_v1) waits for these: a payment still being confirmed (iDEAL -> SEPA) or a payment page that can still be paid.
    pendingPayment:s.subscriptions.some(x=>x.status==='incomplete'),openCheckout:s.sessions.some(x=>x.status==='open'&&t-x.at<CHECKOUT_LIFE_MS)};
  },
  async billing_trial_start(actor){
   return change(actor,s=>{const r=R.startTrial(s,now());if(!r.ok)fail(r.code);return {mutations:r.mutations,result:{ok:true,trialEnd:now()+R.TRIAL_MS}};});
  },
  async billing_checkout_start(actor,b){
   const plan=b.plan,interval=b.interval;
   if(!PLANS.includes(plan)||!INTERVALS.includes(interval))fail('request_invalid');
   if(b.consent?.immediateStart!==true||b.consent?.textVersion!==C.CONSENT_VERSION)fail('consent_required');
   const promo=typeof b.promo==='string'&&b.promo.trim()?b.promo.trim().toUpperCase():null;
   const s0=await store.load(actor),t=now();
   if(current(s0))fail('already_subscribed');
   // Al een abonnement via de App Store / Google Play: niet nog eens via Stripe.
   if(R.summary(s0,t).subscription?.store)fail('already_subscribed');
   // A payment still being confirmed (iDEAL -> SEPA) blocks a second one.
   if(s0.subscriptions.some(x=>x.status==='incomplete'))fail('payment_pending');
   const reuse=s0.sessions.find(x=>x.status==='open'&&x.plan===plan&&x.interval===interval&&t-x.at<SESSION_REUSE_MS);
   if(reuse){
    // Unknown to the simulator after a restart: fall through to a new session.
    let cs=null;try{cs=await stripe.getCheckoutSession(reuse.id);}catch{}
    if(cs&&cs.status==='open'&&(cs.promotion_code||null)===promo)return {ok:true,url:cs.url,amount:cs.amount_total};
   }
   const customer=await ensureCustomer(actor);
   const cs=await stripe.createCheckoutSession({customer,plan,interval,promotionCode:promo,idempotencyKey:'co-'+actor+'-'+s0.revision+'-'+plan+'-'+interval+'-'+(promo||''),
    successUrl:origin+'/billing/return',cancelUrl:origin+'/'});
   // Only the newest session can be paid: every other open one expires.
   await change(actor,st=>({mutations:[...st.sessions.filter(x=>x.status==='open'&&x.id!==cs.id).map(x=>({op:'session_status',id:x.id,status:'expired'})),
    ...(st.sessions.some(x=>x.id===cs.id)?[]:[{op:'session_put',record:{id:cs.id,plan,interval,status:'open',url:cs.url,at:t}},
    {op:'consent_put',record:{id:rid('c'),kind:'immediate_start',text_version:C.CONSENT_VERSION,at:t,session:cs.id}}])]}));
   return {ok:true,url:cs.url,amount:cs.amount_total};
  },
  async billing_cancel(actor,b){
   const s=await store.load(actor),sub=current(s),t=now();if(!sub)fail('no_subscription');
   // A monthly cancel of a renewed year paid its refund already: never twice.
   if(refundedCancel(sub))fail('already_cancelled');
   // A repeated tap (retry) on a cancellation already made: no second confirmation.
   const retry=sub.cancel_at_period_end===true&&s.mails.some(x=>x.id.startsWith('m-cancel-'+sub.stripe_id+'-'));
   let until=sub.period_end,refund=0,keep=[];
   if(sub.interval==='year'&&sub.first_paid_at!==null&&t>=sub.first_paid_at+YEAR_MS){
    // After the first year a renewed year may be cancelled monthly (art. 6:236 j BW): the prepaid
    // months after the end date come back.
    until=sub.period_start;while(until<=t)until+=MONTH_MS;until=Math.min(until,sub.period_end);
    await stripe.setCancelAt(sub.stripe_id,until);
    // Record the end date at once (the webhook may come later), so resume and a second cancel see it.
    keep=[{op:'subscription_put',record:{...sub,cancel_at:until}}];
    const share=(sub.period_end-until)/(sub.period_end-sub.period_start);
    if(share>0){const r=await stripe.refundLatest(sub.stripe_id,{share});refund=r.amount;
     if(r.amount>0)try{await onMoney({key:'ref-'+r.id,date:W.amsDay(t),kind:'refund',amount:-r.amount,actor,plan:sub.plan});}catch{}}
   }else{await stripe.cancelAtPeriodEnd(sub.stripe_id,true);keep=[{op:'subscription_put',record:{...sub,cancel_at_period_end:true}}];}
   const lg=await langOf(actor,b),m=C.mail('subscription_cancelled',{until,refund},lg);
   await change(actor,()=>({mutations:[...keep,...(retry?[]:[mailRec('subscription_cancelled','member',m,'m-cancel-'+sub.stripe_id+'-'+t,lg)])]}));
   // Fase 11: optional reason from a fixed list, counted without who; never blocks cancelling.
   if(typeof b.reason==='string'&&b.reason.length<=40)Promise.resolve().then(()=>onCancelReason(b.reason)).catch(()=>{}); // never delays the reply
   return {ok:true,until,refund};
  },
  async billing_resume(actor){
   const sub=current(await store.load(actor));if(!sub)fail('no_subscription');
   // The prepaid months were refunded: this cancellation cannot be undone (scan F1, 2026-12-20).
   if(refundedCancel(sub))fail('cancel_final');
   await stripe.cancelAtPeriodEnd(sub.stripe_id,false);
   // Recorded at once (the webhook may come later), so a new cancellation gets its own confirmation.
   await change(actor,s=>{const x=s.subscriptions.find(y=>y.stripe_id===sub.stripe_id);return x&&x.cancel_at_period_end?{mutations:[{op:'subscription_put',record:{...x,cancel_at_period_end:false}}]}:null;}).catch(()=>{});
   return {ok:true};
  },
  async billing_withdraw(actor,b){
   const sub=current(await store.load(actor));if(!sub)fail('no_subscription');
   if(!withdrawable(sub,now()))fail('withdraw_expired');
   // Youri 17-12: only the unused days come back. A started day counts as used.
   const total=Math.round((sub.period_end-sub.period_start)/DAY),used=Math.min(total,Math.max(0,Math.ceil((now()-sub.period_start)/DAY)));
   const refund=await stripe.refundLatest(sub.stripe_id,{share:(total-used)/total});await stripe.cancelNow(sub.stripe_id);
   if(refund.amount>0)try{await onMoney({key:'ref-'+refund.id,date:W.amsDay(now()),kind:'refund',amount:-refund.amount,actor,plan:sub.plan});}catch{}
   const lg=await langOf(actor,b),m=C.mail('subscription_withdrawn',{amount:refund.amount},lg);
   await change(actor,()=>({mutations:[mailRec('subscription_withdrawn','member',m,'m-withdraw-'+sub.stripe_id,lg)]}));
   return {ok:true,amount:refund.amount};
  },
  async billing_portal(actor){
   const s=await store.load(actor);if(!s.customer)fail('no_subscription');
   return {ok:true,url:(await stripe.createPortalSession(s.customer)).url};
  },
  // AI-tegoed: one extra pack as a one-off Stripe payment (never automatic).
  async billing_ai_pack_checkout(actor,b){
   if(b.consent?.immediateStart!==true||b.consent?.textVersion!==C.PACK_CONSENT_VERSION)fail('consent_required');
   const s0=await store.load(actor),t=now();
   if(R.summary(s0,t).tier!=='ai')fail('ai_no_access');
   const customer=await ensureCustomer(actor);
   const cs=await stripe.createPackSession({customer,actions:T.PACK.actions,amount:T.PACK.amount,idempotencyKey:'pack-'+actor+'-'+s0.revision,
    successUrl:origin+'/billing/return?kind=pack',cancelUrl:origin+'/'});
   await change(actor,st=>st.consents.some(c=>c.session===cs.id)?null:{mutations:[{op:'consent_put',record:{id:rid('c'),kind:'immediate_start',text_version:C.PACK_CONSENT_VERSION,at:t,session:cs.id}}]});
   return {ok:true,url:cs.url,amount:cs.amount_total};
  },
  // PT-uitnodiging: only the member's own answer. Yes = the same Personal Coaching access as a PT-code (no package).
  async billing_pt_invite_answer(actor,b){
   const t=now(),accept=b.accept===true;
   const live=s=>s.grants.some(g=>g.kind==='personal_coaching'&&!g.revoked&&(g.end===null||g.end>t));
   let added=false;
   await change(actor,s=>{const x=(s.pt_invites||[]).find(y=>y.id===b.id&&y.status==='open');if(!x)fail('not_found');
    const muts=[{op:'pt_invite_status',id:x.id,status:accept?'accepted':'declined',at:t}];
    if(accept&&!live(s)){added=true;muts.push({op:'grant_put',record:{id:rid('pc'),kind:'personal_coaching',tier:'ai',start:t,end:null,revoked:false,reason:'Uitnodiging van Youri'}});}
    return {mutations:muts};});
   if(added)try{await onPtCode({actor,package:null});}catch{} // Geld client + coach (front)
   const who=nameFor(actor)||'Een lid';
   const m={subject:accept?'PT-uitnodiging geaccepteerd':'PT-uitnodiging afgeslagen',body:accept?who+' heeft je uitnodiging voor Personal Coaching geaccepteerd. Personal Coaching staat nu aan.':who+' heeft je uitnodiging voor Personal Coaching afgeslagen. Er is niets veranderd.'};
   await change(S.OWNER_DOC,()=>({mutations:[mailRec('pt_invite_answered','owner',m)]})).catch(()=>{});
   return {ok:true,accepted:accept};
  },
  // PT only through a code from Youri: the code is marked used first (atomic on the owner
  // document), then the same access as owner_pt_add, then his package, then a note to him.
  async billing_pt_code_redeem(actor,b){
   const t=now(),s0=await store.load(actor);
   if((s0.pt_attempts||[]).filter(x=>t-x<PT_LOCK_MS).length>=PT_LOCK_TRIES)fail('pt_code_locked');
   if(s0.grants.some(g=>g.kind==='personal_coaching'&&!g.revoked&&(g.end===null||g.end>t)))fail('already_pt');
   const code=ptNormal(b.code),hash=code?ptHash(code):null;let used=null;
   try{
    await change(S.OWNER_DOC,s=>{const c=hash&&(s.pt_codes||[]).find(x=>x.hash===hash);
     if(!c||c.used_by!==null||c.revoked||t>=c.expires)fail('pt_code_invalid');
     used=c;return {mutations:[{op:'pt_code_use',id:c.id,actor,at:t}]};});
   }catch(e){
    if(e.message==='pt_code_invalid')await change(actor,()=>({mutations:[{op:'pt_attempt',at:t}]})).catch(()=>{});
    throw e;
   }
   const record={id:rid('pc'),kind:'personal_coaching',tier:'ai',start:t,end:null,revoked:false,reason:'PT-code: '+used.label};
   await change(actor,()=>({mutations:[{op:'grant_put',record}]}));
   try{await onPtCode({actor,package:used.package});}catch{} // Geld client + coach (front); never blocks the access
   const m=C.mail('pt_code_used',{member:nameFor(actor)||actor,label:used.label});
   await change(S.OWNER_DOC,()=>({mutations:[mailRec('pt_code_used','owner',m)]})).catch(()=>{});
   try{await notifyOwner({kind:'pt_code_used',actor,codeId:used.id});}catch{}
   return {ok:true};
  }
 };

 const row=async(actor,state,t)=>{
  const sum=R.summary(state,t);
  return {actor,name:nameFor(actor),...sum,
   savedDays:savedView(state),
   grants:state.grants.filter(g=>!g.revoked&&(g.end===null||g.end>t)).map(g=>({id:g.id,kind:g.kind,tier:g.tier,end:g.end,reason:g.reason})),
   openRequests:state.requests.filter(r=>r.status==='open').length,
   pendingPayment:state.subscriptions.some(x=>x.status==='incomplete'),aiCost:await aiCostFor(actor),
   ptInvite:(i=>i?{id:i.id,at:i.at}:null)((state.pt_invites||[]).find(x=>x.status==='open')),
   // period 'trial': the 30 actions are for the whole trial, not per month (testronde 3: Abonnementen said 'deze maand').
   aiCredit:(({monthly,usedMonth,leftMonth,packLeft,limit,period})=>({monthly,usedMonth,leftMonth,packLeft,limit,period}))(T.balance(state,sum,t))};
 };
 const target=b=>{if(typeof b.actor!=='string'||!b.actor||b.actor===S.OWNER_DOC)fail('request_invalid');return b.actor;};
 const owner={
  async owner_overview(){
   const t=now(),list=await store.list(),own=await store.load(S.OWNER_DOC);
   const members=[];for(const {actor,state} of list)if(actor!==ownerActor)members.push(await row(actor,state,t));
   // Known accounts without a billing record yet (so Youri can give them access too).
   for(const actor of knownActors())if(actor!==ownerActor&&!list.some(x=>x.actor===actor))members.push(await row(actor,S.empty(),t));
   // prices: what members pay (Instellingen points here for them; testronde 3).
   return {ok:true,members,payments:{mode:paymentMode,testTools:paymentMode==='sim'},mail:{mode:mailer?.mode==='brevo'?'brevo':'off'},aiTotal:await aiTotal(),prices:{pro:{...R.PRICES.pro},ai:{...R.PRICES.ai},trialDays:Math.round(R.TRIAL_MS/R.DAY)},
    ptRequests:list.flatMap(({actor,state})=>state.requests.filter(r=>r.status==='open').map(r=>({actor,name:nameFor(actor),...r}))),
    coupons:own.coupons,betalen,
    giftCodes:[...(own.gift_codes||[])].reverse().map(c=>({code:c.code,tier:c.tier,days:c.days,max:c.max,used:c.used.length,expiresAt:c.expires_at,active:c.active})),
    // Local outbox: mails to Youri and to members, newest first (later in a list = newer).
    outbox:[...own.mails.map((m,i)=>({...m,toName:'Youri',i})),...list.flatMap(({actor,state})=>state.mails.map((m,i)=>({...m,toName:nameFor(actor)||actor,i})))]
     .sort((a,b)=>b.at-a.at||b.i-a.i).slice(0,50).map(({i,...m})=>m)};
  },
  async owner_grant(_,b){
   const actor=target(b);if(!PLANS.includes(b.tier))fail('request_invalid');
   const t=now(),record={id:rid('g'),kind:'complimentary',tier:b.tier,start:t,end:endOrNull(b.end),revoked:false,reason:typeof b.reason==='string'?b.reason.slice(0,500):''};
   try{S.check({op:'grant_put',record});}catch{fail('request_invalid');}
   await change(actor,()=>({mutations:[{op:'grant_put',record}]}));return {ok:true,grantId:record.id};
  },
  async owner_revoke(_,b){
   const actor=target(b);
   await change(actor,s=>{if(!s.grants.some(g=>g.id===b.grantId&&!g.revoked))fail('not_found');return {mutations:[{op:'grant_revoke',id:b.grantId,at:now()}]};});
   return {ok:true};
  },
  async owner_stop_paid(_,b){
   const sub=current(await store.load(target(b)));if(!sub)fail('no_subscription');
   await stripe.cancelAtPeriodEnd(sub.stripe_id,true);return {ok:true,until:sub.period_end};
  },
  async owner_pt_decide(_,b){
   const actor=target(b),t=now();
   await change(actor,s=>{const r=s.requests.find(x=>x.id===b.requestId&&x.status==='open');if(!r)fail('not_found');
    const muts=[{op:'request_status',id:r.id,status:b.accept===true?'accepted':'rejected',at:t}];
    if(b.accept===true)muts.push({op:'grant_put',record:{id:rid('pc'),kind:'personal_coaching',tier:'ai',start:t,end:endOrNull(b.end),revoked:false,reason:'Personal Coaching'}});
    return {mutations:muts};});
   return {ok:true};
  },
  // Only for an explicit migration (moving existing PT clients over, plan 9D): {migration:true}. Normally Youri
  // sends an invitation (owner_pt_invite) or a PT-code, and only the member's own yes makes him a PT client.
  async owner_pt_add(_,b){
   if(b.migration!==true)fail('pt_needs_member');
   const actor=target(b),t=now();
   const record={id:rid('pc'),kind:'personal_coaching',tier:'ai',start:t,end:endOrNull(b.end),revoked:false,reason:'Personal Coaching'};
   try{S.check({op:'grant_put',record});}catch{fail('request_invalid');}
   await change(actor,()=>({mutations:[{op:'grant_put',record}]}));return {ok:true,grantId:record.id};
  },
  async owner_pt_invite(_,b){
   const actor=target(b),t=now();let out=null;
   await change(actor,s=>{
    if(s.grants.some(g=>g.kind==='personal_coaching'&&!g.revoked&&(g.end===null||g.end>t)))fail('already_pt');
    const open=(s.pt_invites||[]).find(x=>x.status==='open');if(open){out={id:open.id,fresh:false};return null;}
    const record={id:rid('pi'),at:t,status:'open',answered_at:null};out={id:record.id,fresh:true};
    return {mutations:[{op:'pt_invite_put',record}]};});
   if(out.fresh)try{await onPtInvite({actor,id:out.id});}catch{} // a notice in the member's app (front)
   return {ok:true,inviteId:out.id};
  },
  async owner_pt_invite_withdraw(_,b){
   const actor=target(b);
   await change(actor,s=>{const x=(s.pt_invites||[]).find(y=>y.id===b.id&&y.status==='open');if(!x)fail('not_found');return {mutations:[{op:'pt_invite_status',id:x.id,status:'withdrawn',at:now()}]};});
   return {ok:true};
  },
  async owner_pt_code_create(_,b){
   const label=typeof b.label==='string'?b.label.trim():'',p=b.package;
   const pkg=p===null||p===undefined?null:{text:typeof p.text==='string'&&p.text.trim()?p.text.trim():'',price:p.price,cycle:p.cycle};
   const t=now(),code=ptNew();
   const record={id:rid('ptc'),hash:ptHash(code),label,package:pkg,created:t,expires:t+PT_VALID_MS,used_by:null,used_at:null,revoked:false};
   const mut={op:'pt_code_put',record};try{S.check(mut);}catch{fail('request_invalid');}
   await change(S.OWNER_DOC,()=>({mutations:[mut]}));
   return {ok:true,code:'FMZ-'+code.slice(0,4)+'-'+code.slice(4),id:record.id};
  },
  async owner_pt_code_revoke(_,b){
   await change(S.OWNER_DOC,s=>{if(!(s.pt_codes||[]).some(c=>c.id===b.id))fail('not_found');return {mutations:[{op:'pt_code_revoke',id:b.id}]};});
   return {ok:true};
  },
  async owner_pt_codes(){
   const own=await store.load(S.OWNER_DOC);
   return {ok:true,codes:[...(own.pt_codes||[])].reverse().map(c=>({id:c.id,label:c.label,package:c.package,created:c.created,expires:c.expires,
    usedBy:c.used_by,usedAt:c.used_at,revoked:c.revoked}))};
  },
  async owner_gift_code_create(_,b){
   const record={code:typeof b.code==='string'?b.code.trim().toUpperCase():'',tier:b.tier,days:b.days,max:b.max,expires_at:b.expiresAt??null,active:true,at:now(),used:[]};
   const mut={op:'gift_code_put',record};try{S.check(mut);}catch{fail('request_invalid');}
   await change(S.OWNER_DOC,s=>{if((s.gift_codes||[]).some(c=>c.code===record.code))fail('request_invalid');return {mutations:[mut]};});
   return {ok:true,code:record.code};
  },
  async owner_gift_code_pause(_,b){
   await change(S.OWNER_DOC,s=>{if(!(s.gift_codes||[]).some(c=>c.code===b.code))fail('not_found');return {mutations:[{op:'gift_code_status',code:b.code,active:b.active===true}]};});
   return {ok:true};
  },
  async owner_days_revoke(_,b){
   await change(target(b),s=>{if(!D.saved(s).some(x=>x.id===b.id))fail('not_found');return {mutations:[{op:'bank_revoke',id:b.id,at:now()}]};});
   return {ok:true};
  },
  async owner_coupon_create(_,b){
   if(betalen==='winkels')fail('store_only'); // korting op de prijs kan alleen in de winkels zelf; hier geven codes gratis dagen
   const code=typeof b.code==='string'?b.code.trim().toUpperCase():'';
   const record={code,percent_off:b.percentOff??null,amount_off:b.amountOff??null,duration:b.duration,months:b.duration==='repeating'?b.months:null,
    max_redemptions:b.maxRedemptions??null,expires_at:b.expiresAt??null,plans:Array.isArray(b.plans)?b.plans:[],active:true,stripe_coupon:'pending',stripe_promo:'pending',at:now()};
   try{S.check({op:'coupon_put',record});}catch{fail('request_invalid');}
   if((await store.load(S.OWNER_DOC)).coupons.some(c=>c.code===code))fail('request_invalid');
   const coupon=await stripe.createCoupon({percentOff:record.percent_off,amountOff:record.amount_off,duration:record.duration,durationInMonths:record.months});
   const promo=await stripe.createPromotionCode({coupon:coupon.id,code,maxRedemptions:record.max_redemptions,expiresAt:record.expires_at,active:true,plans:record.plans});
   await change(S.OWNER_DOC,()=>({mutations:[{op:'coupon_put',record:{...record,stripe_coupon:coupon.id,stripe_promo:promo.id}}]}));
   return {ok:true,code};
  },
  // AI-tegoed: Youri's own monthly number for one member (null = the standard for their access).
  async owner_ai_limit(_,b){
   const actor=target(b),limit=b.limit===null||b.limit===''||b.limit===undefined?null:Number(b.limit);
   const mut={op:'ai_limit_set',limit};try{S.check(mut);}catch{fail('request_invalid');}
   await change(actor,()=>({mutations:[mut]}));return {ok:true,limit};
  },
  async owner_coupon_pause(_,b){
   const active=b.active===true;
   await change(S.OWNER_DOC,s=>{if(!s.coupons.some(c=>c.code===b.code))fail('not_found');return {mutations:[{op:'coupon_status',code:b.code,active}]};});
   await stripe.setPromotionCodeActive(b.code,active);return {ok:true};
  }
 };

 async function handle(actor,body){
  const op=body?.operation;
  try{
   if(MEMBER_OPS.includes(op)){if(HEAL_OPS.includes(op))await healCustomer(actor);else if(op==='billing_read')await healCustomer(actor).catch(()=>{});return await member[op](actor,body||{});}
   if(OWNER_OPS.includes(op)){if(actor!==ownerActor)fail('owner_only');return await owner[op](actor,body||{});}
   fail('request_invalid');
  }catch(e){return {ok:false,code:KNOWN.has(e.message)?e.message:e.message==='mutation_invalid'?'request_invalid':'request_invalid'};}
 }
 // Time-based duties (call periodically): yearly renewal reminder 14 days ahead.
 async function tick(){
  const t=now();
  for(const {actor,state} of await store.list()){
   await startDays(actor,state);
   const sub=current(state);
   if(!sub||sub.interval!=='year'||sub.cancel_at_period_end||sub.cancel_at)continue;
   const left=sub.period_end-t,id='m-renew-'+sub.stripe_id+'-'+sub.period_end;
   if(left<=0||left>REMINDER_MS||state.mails.some(m=>m.id===id))continue;
   const lg=await langOf(actor,null),m=C.mail('renewal_reminder',{at:sub.period_end,amount:R.PRICES[sub.plan].year},lg);
   try{await change(actor,s=>s.mails.some(x=>x.id===id)?null:{mutations:[mailRec('renewal_reminder','member',m,id,lg)]});}catch{}
  }
  // Mails not sent yet (a failed try, a webhook mail, a restart in between).
  if(mailer)await mailer.deliverAll().catch(()=>{});
 }
 // AI-tegoed: take the credit for one AI action (server-side, before the Claude part runs).
 // {ok:true,cost:0} for free operations; {ok:false,code} when empty or without Youri AI.
 async function spendAi(actor,op){
  const cost=T.costFor(op);if(!cost)return {ok:true,cost:0};
  if(actor===ownerActor)return {ok:true,cost:0}; // Youri himself: always, his own cost (tracked, never a credit)
  const o={totalCapped:await totalCapped()},lg=await langOf(actor,null);
  try{return await change(actor,s=>{const t=now(),sum=R.summary(s,t),r=T.plan(s,sum,t,cost,o);
   if(!r.ok)return {result:{ok:false,code:r.code}};
   const muts=[...r.mutations];
   if(r.notice){const b=T.balance(s,sum,t,o),m=C.mail('ai_credit_low',{renewsAt:b.renewsAt,trial:b.period==='trial'},lg);muts.push(mailRec('ai_credit_low','member',m,'m-ailow-'+T.monthKey(t),lg));}
   return {mutations:muts,result:{ok:true,cost,left:r.left,notice:r.notice,gift:r.gift}};});}
  catch(e){return {ok:false,code:KNOWN.has(e.message)?e.message:'store_unavailable'};}
 }
 // The real Claude cost of one answer (tokens x the price of the model in use, ai_tegoed_v1/rules.cjs PRICES),
 // stored in millionths of a euro next to the month's actions. Cijfers shows it to Youri.
 // ai_cost counts for the member's € 4 stop; ai_cost_youri (weekupdate, PT-assistent) is Youri's and never does.
 async function track(op,actor,usage,model){
  const ok=n=>n===undefined||Number.isSafeInteger(n)&&n>=0&&n<=50000000;
  if(!usage||!Number.isSafeInteger(usage.input)||!Number.isSafeInteger(usage.output)||![usage.input,usage.output,usage.cacheRead,usage.cacheWrite].every(ok))return {ok:false,code:'request_invalid'};
  const micro=T.costMicro(usage,model||modelFor());if(!micro)return {ok:true,micro:0};
  try{const r=await change(actor,()=>({mutations:[{op,month:T.monthKey(now()),micro}],result:{ok:true,micro}}));
   if(totalCache&&totalCache.month===T.monthKey(now()))totalCache.micro+=micro;return r;}
  catch(e){return {ok:false,code:KNOWN.has(e.message)?e.message:'store_unavailable'};}
 }
 const trackAiCost=(actor,usage,model)=>track('ai_cost',actor,usage,model);
 const trackYouriCost=(actor,usage,model)=>track('ai_cost_youri',actor,usage,model);
 // Enough credit for this operation? Read only (the AI part runs only when ok).
 async function aiCheck(actor,op){
  const cost=T.costFor(op);if(!cost)return {ok:true,cost:0};
  if(actor===ownerActor)return {ok:true,cost:0};
  const s=await store.load(actor),t=now(),r=T.plan(s,R.summary(s,t),t,cost,{totalCapped:await totalCapped()});
  return r.ok?{ok:true,cost}:{ok:false,code:r.code};
 }
 return Object.freeze({OPS,handle,tick,giveDays,startDays:async actor=>startDays(actor,await store.load(actor)),spendAi,aiCheck,trackAiCost,trackYouriCost,aiTotal});
}
module.exports=Object.freeze({create,OPS,totalCapFrom,TOTAL_CAP_DEFAULT});
