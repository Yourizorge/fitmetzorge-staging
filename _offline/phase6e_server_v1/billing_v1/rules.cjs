'use strict';
// Pure subscription/access rules for the LOCAL durable app (billing_v1).
// The server alone derives access from the stored billing state; a browser
// return from the payment page never grants anything by itself.
// Output feeds the EXISTING read-only access projection unchanged
// (parallel_access_v1/adapter.cjs -> account_center -> access_policy).
const A=require('../parallel_access_v1/adapter.cjs');
const DAY=86400000,TRIAL_MS=30*DAY,FAR_END=Date.UTC(2099,11,31);
const PRICES=Object.freeze({pro:Object.freeze({month:999,year:9999}),ai:Object.freeze({month:1999,year:19999})});
const VAT_PERCENT=21;
const RANK={free:0,pro:1,ai:2};
const GRANTING=new Set(['active','trialing','past_due']);
const STORE_GRANTING=new Set(['active','grace']);

function emptyState(){return {revision:0,customer:null,trial:null,subscriptions:[],grants:[],consents:[],requests:[],mails:[]};}

// Subscription -> grant. Stripe status is the truth (grace = past_due).
function subscriptionGrant(s){
 if(!GRANTING.has(s.status))return null;
 const end=s.cancel_at?s.cancel_at:s.cancel_at_period_end?s.period_end:FAR_END;
 const start=Math.min(s.period_start,end-1);
 return {id:'sub-'+s.stripe_id,kind:'subscription',tier:s.plan,start,end,revoked:false};
}

function grantsFor(state){
 const out=[];
 if(state.trial)out.push({id:'trial',kind:'trial',tier:'ai',start:state.trial.start,end:state.trial.start+TRIAL_MS,revoked:false});
 for(const s of state.subscriptions){const g=subscriptionGrant(s);if(g)out.push(g);}
 // Winkelabonnement (App Store / Play Store): toegang tot period_end zolang de winkel het actief of in grace meldt.
 for(const s of state.store_subs||[])if(STORE_GRANTING.has(s.status))out.push({id:'store-'+s.id,kind:'subscription',tier:s.plan,start:Math.min(s.first_at,s.period_end-1),end:s.period_end,revoked:false});
 for(const g of state.grants)out.push({id:'grant-'+g.id,kind:g.kind,tier:g.tier,start:g.start,end:g.end===null?FAR_END:g.end,revoked:g.revoked===true});
 return out;
}

const live=(g,now)=>!g.revoked&&g.start<=now&&now<g.end;
// Het winkelabonnement met toegang op dit moment, in dezelfde vorm als een Stripe-abonnement (+ store).
function storeCurrent(state,now){
 const s=[...(state.store_subs||[])].filter(x=>STORE_GRANTING.has(x.status)&&now<x.period_end).sort((a,b)=>RANK[b.plan]-RANK[a.plan]||b.period_end-a.period_end)[0];
 return s?{id:s.id,plan:s.plan,interval:s.interval,status:s.status,store:s.store,product:s.product,periodEnd:s.period_end,cancelAtPeriodEnd:!s.auto_renew,accessUntil:s.period_end,firstPaidAt:s.first_at}:null;
}

function summary(state,now){
 const grants=grantsFor(state).filter(g=>live(g,now));
 let tier='free',source=null;
 for(const g of grants)if(RANK[g.tier]>RANK[tier]||RANK[g.tier]===RANK[tier]&&source===null&&tier!=='free'){tier=g.tier;source=g.kind;}
 const PRIO={subscription:0,personal_coaching:1,complimentary:2,referral:3,trial:4};
 const winner=grants.filter(g=>g.tier===tier).sort((a,b)=>PRIO[a.kind]-PRIO[b.kind])[0];
 source=winner?winner.kind:null;
 const trial=state.trial&&now<state.trial.start+TRIAL_MS?{end:state.trial.start+TRIAL_MS,daysLeft:Math.ceil((state.trial.start+TRIAL_MS-now)/DAY)}:null;
 const current=[...state.subscriptions].sort((a,b)=>b.period_start-a.period_start).find(s=>GRANTING.has(s.status))||null;
 const subscription=current?{id:current.stripe_id,plan:current.plan,interval:current.interval,status:current.status,periodEnd:current.period_end,
  cancelAtPeriodEnd:current.cancel_at_period_end===true||!!current.cancel_at,accessUntil:current.cancel_at||current.period_end,firstPaidAt:current.first_paid_at}
  :storeCurrent(state,now);
 const flags=[];
 const paid=grants.some(g=>g.kind==='subscription');
 if(paid&&grants.some(g=>g.kind==='complimentary'||g.kind==='personal_coaching'))flags.push('paying_and_free');
 if(current&&current.status==='past_due')flags.push('past_due');
 // Betaalt via Stripe én via de App Store / Google Play (review winkelbetalingen): het lid zegt er één op.
 if(current&&storeCurrent(state,now))flags.push('paying_twice');
 if(state.trial&&now>=state.trial.start+TRIAL_MS&&tier!=='ai')flags.push('trial_ended');
 return {tier,source,trial,subscription,flags};
}

function startTrial(state,now){
 if(state.trial)return {ok:false,code:'trial_used'};
 if(summary(state,now).tier==='ai')return {ok:false,code:'already_ai'};
 return {ok:true,mutations:[{op:'trial_put',start:now}]};
}

// Same shape as youri_ai_v1/fixtures.cjs::entitlementFor. A member without a
// billing record (revision 0) has no source: locked, never treated as Free.
// billingNow: the clock billing runs on (real time / simulator). The plan view may run on a fixed
// synthetic clock; grants are then moved into that frame so 'live now' means the same in both.
function envelopeFor(actor,view,state,billingNow){
 if(!state||!(state.revision>0)||!view||view.role!=='member'||view.actor!==actor||!Number.isSafeInteger(view.state?.clock))return null;
 const now=view.state.clock;
 const shift=Number.isSafeInteger(billingNow)?now-billingNow:0;
 const moved=grantsFor(state).map(g=>({...g,start:g.start+shift,end:g.end>=FAR_END?FAR_END:g.end+shift}));
 const envelope={scope:{synthetic_only:true,actor:view.actor,workspace:view.workspace},issuedAt:now-DAY,expiresAt:now+DAY,
  source:{id:'fmz-billing-local-'+actor,version:state.revision,synthetic_only:true,verified:true,grants:moved}};
 const expected={actor:view.actor,workspace:view.workspace,sourceId:envelope.source.id,version:state.revision,sha256:A.digest(envelope)};
 return {envelope,expected,now};
}

module.exports=Object.freeze({PRICES,VAT_PERCENT,TRIAL_MS,FAR_END,DAY,RANK,emptyState,grantsFor,storeCurrent,summary,startTrial,envelopeFor});
