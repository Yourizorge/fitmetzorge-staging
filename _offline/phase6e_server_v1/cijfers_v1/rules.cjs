'use strict';
// Pure rules for cijfers_v1 (fase 11, owner page "Cijfers"). Privacy rules (spec 2026-12-18):
// usage is counted per feature per week without who; the server never hands out a count of 1-4
// (masked) and shows no percentages below 20 members. Cancel reasons only from a fixed list.
const B=require('../billing_v1/rules.cjs');
const MIN_GROUP=5,PCT_FROM=20;
const FEATURES=Object.freeze([
 {key:'training',label:'Training loggen'},{key:'voeding',label:'Voeding'},{key:'water',label:'Water'},{key:'stappen',label:'Stappen'},
 {key:'herstel',label:'Spierpijn en herstel'},{key:'gewicht',label:'Gewicht en metingen'},{key:'doelen',label:'Doelen'},
 {key:'youri_ai',label:'Youri AI'},{key:'chat',label:'Berichten aan Youri'},{key:'schema',label:'Schema van Youri'},{key:'fotos',label:'Foto’s voor Youri'},{key:'fotocheck',label:'Fotocheck door Youri AI'},
 {key:'agenda',label:'Afspraak verzetten'},{key:'prestaties',label:'Prestaties en reeks'},{key:'groei',label:'Vrienden en beloningen'}].map(Object.freeze));
const OPS={training:['member_set','member_workout_done'],voeding:['member_meal','member_food_add','member_product_save'],water:['member_water'],
 stappen:['member_steps'],herstel:['member_sore'],gewicht:['member_body'],doelen:['member_goals'],
 youri_ai:['youri_day_propose','youri_day_decide','youri_day_register','youri_little_time_propose','youri_little_time_decide','youri_onboarding_propose','youri_onboarding_adjust'],
 chat:['member_chat_send'],schema:['coach_plan_mine'],fotos:['coach_photo_put'],fotocheck:['fotocheck_put','fotocheck_review'],agenda:['verzet_vraag','verzet_intrekken'],prestaties:['achieve_read'],groei:['growth_read','growth_code_enter']};
const FEATURE_OF=new Map(Object.entries(OPS).flatMap(([k,ops])=>ops.map(o=>[o,k])));
const KEYS=new Set(FEATURES.map(f=>f.key));
const REASONS=Object.freeze([{key:'te_duur',label:'Te duur'},{key:'geen_tijd',label:'Geen tijd om te trainen'},{key:'doel_bereikt',label:'Mijn doel is bereikt'},
 {key:'mis_iets',label:'Ik mis iets in de app'},{key:'anders_trainen',label:'Ik train nu op een andere manier'},{key:'blessure',label:'Blessure of gezondheid'},
 {key:'anders',label:'Andere reden'}].map(Object.freeze));
const REASON_KEYS=new Set(REASONS.map(r=>r.key));

const featureOf=op=>typeof op==='string'&&FEATURE_OF.has(op)?FEATURE_OF.get(op):null;
const isFeature=k=>typeof k==='string'&&(k==='open'||KEYS.has(k));
const isReason=k=>typeof k==='string'&&REASON_KEYS.has(k);
const masked=n=>n>0&&n<MIN_GROUP?{few:true}:{n};
const pct=(part,whole)=>whole>=PCT_FROM?Math.round(100*part/whole):null;
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const monthOf=ms=>amsDay(ms).slice(0,7);
function weekOf(day){const t=Date.parse(day+'T00:00:00Z'),dow=(new Date(t).getUTCDay()+6)%7;return new Date(t-dow*86400000).toISOString().slice(0,10);}
function monthsBack(month,n){const [y,m]=month.split('-').map(Number),out=[];
 for(let i=n-1;i>=0;i--){const k=(y*12+m-1)-i;out.push(`${Math.floor(k/12)}-${String(k%12+1).padStart(2,'0')}`);}return out;}

function revenue(entries,months){
 const by=new Map(months.map(m=>[m,{month:m,app:0,pt:0,total:0}]));
 for(const e of entries){if(e.dir!=='in')continue;const r=by.get(String(e.date).slice(0,7));if(!r)continue;
  if(e.part==='pt')r.pt+=e.amount;else r.app+=e.amount;r.total+=e.amount;}
 return [...by.values()];
}
// AI-tegoed: estimated Claude costs per month (from each member's ai_usage) next to app revenue.
// real: the measured Claude cost in cents (from millionths of a euro); over: members above 4 euro that month.
const OVER_MICRO=4000000;
function aiCosts(list,months,rev){
 const by=new Map(months.map(m=>[m,{month:m,actions:0,cents:0,app:(rev||[]).find(r=>r.month===m)?.app??null,real:0,over:0}]));
 for(const {state} of list)for(const u of state.ai_usage||[]){const r=by.get(u.month);if(r){r.actions+=u.actions||0;r.cents+=u.cents||0;r.real+=(u.real||0)+(u.youri||0);if((u.real||0)>OVER_MICRO)r.over++;}}
 const out=[...by.values()].map(r=>({...r,real:Math.round(r.real/10000)}));
 return out.some(r=>r.actions>0)?{measured:true,estimate:true,months:out}:{measured:false};
}
// Expected Claude costs for the whole month (cents): this month so far, extended by days. The first two days
// say too little, then last month is used. Real (measured) cost wins over the actions estimate.
function aiForecast(ai,today){
 if(!ai||!ai.measured||!ai.months?.length)return null;
 const cost=m=>m?m.real||0:0,cur=ai.months.at(-1),prev=ai.months.at(-2),sofar=cost(cur);
 const day=Number(today.slice(8,10)),days=new Date(Number(today.slice(0,4)),Number(today.slice(5,7)),0).getDate();
 if(day>=3&&sofar>0)return {cents:Math.round(sofar/day*days),basis:'trend',sofar};
 if(cost(prev)>0)return {cents:cost(prev),basis:'vorige',sofar};
 return null;
}
// Youri's month limit at Anthropic (cents) against the forecast: reached (already at the limit), over (the
// month will pass it), near (80% used), ok. Nothing without a limit or a forecast.
function aiLimit(forecast,limit){
 if(!forecast||!Number.isSafeInteger(limit)||limit<=0)return null;
 const level=forecast.sofar>=limit?'reached':forecast.cents>limit?'over':forecast.sofar>=limit*0.8?'near':'ok';
 return {level,limit};
}
const LIVE=new Set(['active','trialing','past_due']);
// ptActors: members with live Personal Coaching now; a client card of someone who stopped PT does not count.
function fixedMonthly(subs,clients,ptActors=null){
 let app=0,pt=0;
 for(const s of subs){if(!LIVE.has(s.status)||s.status==='trialing'||s.cancel_at_period_end||s.cancel_at)continue;
  const p=B.PRICES[s.plan]?.[s.interval];if(!p)continue;app+=s.interval==='year'?Math.round(p/12):p;}
 for(const c of clients){const k=c.package;if(!k||ptActors&&c.actor&&!ptActors.has(c.actor))continue;pt+=k.cycle==='4w'?Math.round(k.price*13/12):k.price;}
 return {app,pt,total:app+pt};
}
const PAID=new Set(['subscription','personal_coaching']);
// One definition of a member's package for every owner screen (testronde 3: Instellingen, App-leden, Dashboard and
// Cijfers each counted 'Youri AI' differently). PT clients (live Personal Coaching) count as PT, not as Youri AI.
// Youri AI = AI access through a paid subscription, the trial or a gift from Youri; via says which one.
function pakket(state,now){
 if(!state)return {key:'free',via:null};
 if(isPt(state,now))return {key:'pt',via:null};
 const s=B.summary(state,now),key=s.tier==='ai'?'ai':s.tier==='pro'?'pro':'free';
 return {key,via:key==='free'?null:s.source==='trial'?'trial':s.source==='subscription'?'paid':'gift'};
}
// How many members have Youri AI, and how many of those are in their trial (owner excluded by the caller).
function aiLeden(states,now){let n=0,trial=0;for(const st of states){const p=pakket(st,now);if(p.key==='ai'){n++;if(p.via==='trial')trial++;}}return {n,trial};}
// list: billing docs [{actor,state}]; actors: every known member (no billing doc = free).
function memberStats(list,now,months,actors=[]){
 const counts={free:0,pro:0,ai:0,trial:0,pt:0,gift:0},by=new Map(months.map(m=>[m,{month:m,new:0,stopped:0}]));
 const states=new Map(list.map(x=>[x.actor,x.state]));for(const a of actors)if(!states.has(a))states.set(a,null);
 let done=0,paid=0;
 for(const state of states.values()){
  // counts.trial and counts.gift are part of ai/pro ("waarvan"), so pt+ai+pro+free = total.
  const p=pakket(state,now);counts[p.key]++;if(p.via==='trial')counts.trial++;if(p.via==='gift')counts.gift++;
  if(!state)continue;
  // A fully ended (canceled) paid subscription has no grant any more; stats still need it.
  const ended=state.subscriptions.filter(x=>!LIVE.has(x.status)&&Number.isSafeInteger(x.first_paid_at))
   .map(x=>({kind:'subscription',start:x.period_start,end:x.cancel_at||x.period_end,revoked:false}));
  const gs=[...B.grantsFor(state),...ended];
  if(gs.length){const first=Math.min(...gs.map(g=>g.start));if(first<=now){const r=by.get(monthOf(first));if(r)r.new++;}
   const pays=gs.filter(g=>PAID.has(g.kind));
   if(pays.length&&!pays.some(g=>!g.revoked&&g.start<=now&&now<g.end)){const last=Math.max(...pays.map(g=>g.end));
    if(last<=now){const r=by.get(monthOf(last));if(r)r.stopped++;}}}
  if(state.trial&&state.trial.start+B.TRIAL_MS<=now){done++;if(state.subscriptions.some(x=>Number.isSafeInteger(x.first_paid_at)))paid++;}
 }
 return {counts,months:[...by.values()],trials:{done,paid},total:states.size};
}
const isPt=(state,now)=>B.grantsFor(state).some(g=>g.kind==='personal_coaching'&&!g.revoked&&g.start<=now&&now<g.end);
// Database fullness against the plan's size limit (Supabase free plan: 500 MB). Unknown size: null.
// near from 70%, urgent from 90%: Youri then upgrades the plan (spec: Youri 2026-12-20).
function dbLevel(bytes,limitMb){
 if(!Number.isSafeInteger(bytes)||bytes<0||!(limitMb>0))return null;
 const used=Math.round(bytes/1048576),raw=bytes/(limitMb*1048576)*100,pct=Math.round(raw);
 return {level:raw>=90?'urgent':raw>=70?'near':'ok',pct,used_mb:used,limit_mb:limitMb};
}
module.exports=Object.freeze({isPt,pakket,aiLeden,MIN_GROUP,PCT_FROM,FEATURES,REASONS,featureOf,isFeature,isReason,masked,pct,amsDay,monthOf,weekOf,monthsBack,revenue,fixedMonthly,memberStats,aiCosts,aiForecast,aiLimit,dbLevel});
