'use strict';
// AI-tegoed (Youri AI credits). Pure rules, no I/O. State lives in the member's
// billing document (billing_v1/store.cjs ops ai_use, ai_notice, ai_pack_put, ai_limit_set).
// Spec: docs/superpowers/specs/2026-12-19-ai-tegoeden-design.md
// Only a real (or locally simulated) Claude call spends credit; rule-based coaching is free.
const MONTHLY=Object.freeze({subscription:300,trial:30,personal_coaching:300,complimentary:300,referral:300});
const COST=Object.freeze({youri_little_time_propose:1,youri_day_propose:1,youri_onboarding_propose:2,youri_onboarding_adjust:1,fotocheck_review:5,
 coach_chat:1,coach_adjust:1,coach_training:5,coach_nutrition:5, // coach_*: Youri AI-coach (spec 2026-12-19-ai-coach-design.md)
 meal_read:1}); // meal_read: eten uitlezen uit gewone woorden of een foto (member_v1/maaltijd_lezen.cjs, 2026-12-22)
const PACK=Object.freeze({actions:200,amount:499,validMs:365*86400000,lookupKey:'fmz_ai_pack'});
const WARN=0.8,MAX_LIMIT=5000;
// Youri's gift: when the month's 300 are used, 100 extra once per month (about € 1), with a notice.
// Hard stop: once the real Claude cost of a member reaches € 4 in a month, the month credit stops
// (gift included). Packs a member bought keep working: those are paid by the member.
const GIFT=100,CAP_MICRO=4000000;
// Estimated cost of one action for Youri's Cijfers (Claude Sonnet 5.5, ~3k in / 600 out tokens).
const CENTS_PER_ACTION=1;
// Claude prices per million tokens (input/output), checked 2026-12-22. A token at P per million costs P
// millionths, so these are millionths of a euro per token (dollar ~ euro). Cache reads cost a tenth of input,
// cache writes 1.25x. An unknown model is counted at the most expensive price, never too low.
const PRICES=Object.freeze({'claude-opus-5-5':{input:4,output:20},'claude-sonnet-5-5':{input:2,output:10},'claude-haiku-5-5':{input:0.1,output:0.5}});
const priceFor=model=>{const k=String(model||'').replace(/-\d{8}$/,'');return PRICES[k]||PRICES['claude-opus-5-5'];};
const tok=n=>Number.isSafeInteger(n)&&n>=0?n:0;
function costMicro(usage,model){
 const p=priceFor(model),u=usage||{};
 const micro=tok(u.input)*p.input+tok(u.output)*p.output+tok(u.cacheRead)*p.input*0.1+tok(u.cacheWrite)*p.input*1.25;
 return Math.min(100000000,Math.ceil(micro));
}
const TZ='Europe/Amsterdam';
const parts=ms=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(ms).map(x=>[x.type,x.value]));
 return {y:+p.year,m:+p.month,d:+p.day,h:+p.hour,mi:+p.minute,s:+p.second};};
function monthKey(ms){const p=parts(ms);return p.y+'-'+String(p.m).padStart(2,'0');}
// First moment of the next Amsterdam calendar month, as UTC ms.
function nextMonthStart(ms){
 const p=parts(ms),guess=Date.UTC(p.m===12?p.y+1:p.y,p.m===12?0:p.m,1);
 const w=parts(guess),wall=Date.UTC(w.y,w.m-1,w.d,w.h,w.mi,w.s);
 return guess-(wall-guess);
}
const costFor=op=>COST[op]||0;
function allowance(summary,limit){
 if(!summary||summary.tier!=='ai')return 0;
 if(Number.isSafeInteger(limit)&&limit>=0)return limit;
 return MONTHLY[summary.source]||0;
}
const usageFor=(state,month)=>(state.ai_usage||[]).find(u=>u.month===month)||{month,used:0,cents:0,notified:false};
// Trial (Youri 2026-12-22): 30 AI actions for the WHOLE trial, not 30 per calendar month. Each action stays in its
// real month (Cijfers, the € 4 stop and the total limit keep working per month); the trial adds up the months
// from the trial start to now. A trial lasts 30 days (billing_v1/rules.cjs TRIAL_MS) and starts only once.
const TRIAL_MS=30*86400000;
const trialEnd=summary=>summary?.source==='trial'&&Number.isFinite(summary.trial?.end)?summary.trial.end:null;
function periodUsage(state,summary,now){
 const end=trialEnd(summary),month=monthKey(now);
 if(end===null)return usageFor(state,month);
 const from=monthKey(end-TRIAL_MS),rows=(state.ai_usage||[]).filter(u=>u.month>=from&&u.month<=month);
 return {used:rows.reduce((n,u)=>n+(u.used||0),0),notified:rows.some(u=>u.notified),gifted:rows.some(u=>u.gifted),real:usageFor(state,month).real||0};
}
const livePacks=(state,now)=>(state.ai_packs||[]).filter(p=>p.expires_at>now&&p.used<p.actions).sort((a,b)=>a.expires_at-b.expires_at||a.at-b.at);
const giftFor=(state,summary,monthly)=>summary?.tier==='ai'&&(state.ai_limit??null)===null&&monthly>=300?GIFT:0;
// opts.totalCapped: the month limit for all members together is reached (Youri's bill); the month credit then
// pauses for everyone like the own € 4 stop. cappedBy says which one ('member' or 'total') for an honest text.
function balance(state,summary,now,opts={}){
 const month=monthKey(now),u=periodUsage(state,summary,now),tEnd=trialEnd(summary),monthly=allowance(summary,state.ai_limit??null),gift=giftFor(state,summary,monthly);
 const own=(u.real||0)>=CAP_MICRO,capped=own||opts.totalCapped===true,giftActive=gift>0&&u.used>=monthly;
 const giftLeft=capped||!gift?0:Math.max(0,monthly+gift-Math.max(u.used,monthly));
 const leftMonth=capped?0:Math.max(0,monthly-u.used),packs=livePacks(state,now).map(p=>({id:p.id,left:p.actions-p.used,expiresAt:p.expires_at}));
 const packLeft=packs.reduce((n,p)=>n+p.left,0);
 return {access:summary?.tier==='ai',month,monthly,usedMonth:Math.min(u.used,monthly),leftMonth,packs,packLeft,total:leftMonth+giftLeft+packLeft,
  gift,giftActive,giftLeft,capped,cappedBy:own?'member':capped?'total':null,
  period:tEnd===null?'month':'trial',renewsAt:tEnd===null?nextMonthStart(now):tEnd,capUntil:nextMonthStart(now),pct:monthly?Math.min(1,u.used/monthly):0,warn:monthly>0&&u.used>=monthly*WARN,limit:state.ai_limit??null};
}
// What one AI action of `cost` takes: month credit first, then Youri's gift, then the pack that expires first.
// The gift counts on the month usage (used may run from 300 to 400).
function plan(state,summary,now,cost,opts={}){
 if(!summary||summary.tier!=='ai')return {ok:false,code:'ai_no_access'};
 const b=balance(state,summary,now,opts);
 if(b.total<cost)return {ok:false,code:'ai_credit_empty'};
 const from_month=Math.min(b.leftMonth+b.giftLeft,cost);let rest=cost-from_month;const packs=[];
 for(const p of b.packs){if(!rest)break;const n=Math.min(rest,p.left);packs.push({id:p.id,n});rest-=n;}
 const mutations=[{op:'ai_use',month:b.month,from_month,packs,cents:cost*CENTS_PER_ACTION}];
 const u=periodUsage(state,summary,now),notice=b.monthly>0&&!u.notified&&u.used+from_month>=b.monthly*WARN;
 if(notice)mutations.push({op:'ai_notice',month:b.month});
 const gift=b.gift>0&&!u.gifted&&from_month>0&&u.used+from_month>b.monthly;
 if(gift)mutations.push({op:'ai_gift',month:b.month});
 return {ok:true,mutations,notice,gift,left:b.total-cost};
}
module.exports=Object.freeze({PRICES,priceFor,costMicro,GIFT,CAP_MICRO,MONTHLY,COST,PACK,WARN,MAX_LIMIT,CENTS_PER_ACTION,monthKey,nextMonthStart,costFor,allowance,balance,plan});
