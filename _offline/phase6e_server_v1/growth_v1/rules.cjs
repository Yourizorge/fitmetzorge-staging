'use strict';
// growth_v1 pure rules (LOCAL durable app): loyalty discount ("loyaliteitskorting")
// from real training months, and invite codes. No I/O; the service decides when.
// Spec: docs/superpowers/specs/2026-12-17-groei-trouwkorting-vrienden-design.md
const {PRICES}=require('../billing_v1/rules.cjs');
const DAY=86400000,BLOCK=28*DAY,WEEK=7*DAY;
const GRANTING=new Set(['active','trialing','past_due']);
const CODE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 signs, no 0/O, 1/I
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
const amsDay=ms=>fmt.format(ms);
// A logged day stands for its Amsterdam noon when it is placed in a week.
const noon=day=>Date.parse(day+'T11:00:00Z');

// Paid time from billing subscription records: [{start,end}] merged, never past now.
function paidSpans(subscriptions,now){
 const spans=[];
 for(const s of subscriptions||[]){
  if(s.first_paid_at===null||s.first_paid_at===undefined)continue;
  // past_due: the running period is the unpaid one, so paid time ends where it starts.
  const stop=s.status==='past_due'?s.period_start:s.cancel_at??(s.cancel_at_period_end||!GRANTING.has(s.status)?s.period_end:Infinity);
  const end=Math.min(stop,now),start=s.first_paid_at;
  if(end>start)spans.push({start,end});
 }
 spans.sort((a,b)=>a.start-b.start);
 const out=[];
 for(const s of spans){const last=out[out.length-1];if(last&&s.start<=last.end)last.end=Math.max(last.end,s.end);else out.push({...s});}
 return out;
}

// Training months: 28-day blocks from the very first paid day. A finished block
// counts when it lies wholly inside paid time and 3 of its 4 weeks have a training.
function trainingMonths(logDays,spans,firstPaid,now){
 if(!Number.isSafeInteger(firstPaid)||now<firstPaid)return {counted:0,current:null};
 const times=(logDays||[]).map(noon);
 const weeks=start=>{let n=0;for(let w=0;w<4;w++){const a=start+w*WEEK,b=a+WEEK;if(times.some(t=>t>=a&&t<b))n++;}return n;};
 let counted=0,current=null;
 for(let k=1;;k++){
  const start=firstPaid+(k-1)*BLOCK,end=start+BLOCK;
  if(start>now)break;
  if(end<=now){if(spans.some(s=>s.start<=start&&s.end>=end)&&weeks(start)>=3)counted++;}
  else{current={block:k,weeksTrained:weeks(start),daysLeft:Math.ceil((end-now)/DAY)};break;}
 }
 return {counted,current};
}

// Every step reached so far: 2 -> 25%, 6 -> 50%, 12 -> free month, then every 6 -> 25%.
function steps(counted){
 const out=[];
 for(const [step,percent] of [[2,25],[6,50],[12,100]])if(counted>=step)out.push({step,percent});
 for(let step=18;step<=counted;step+=6)out.push({step,percent:25});
 return out;
}
const next=counted=>{const all=steps(1e6);return all.find(s=>s.step>counted)||null;};

// Monthly payers: credit on the next invoice; yearly payers: days added to the period.
// Betaalt iemand via Apple of Google, dan kunnen wij de prijs niet verlagen: dan gratis dagen (billing_v1/dagen.cjs).
const STORE_DAYS={25:7,50:14,100:28};
function rewardFor({percent,plan,interval,store=false}){
 if(store)return {kind:'grant',days:STORE_DAYS[percent]};
 if(interval==='year')return {kind:'extend',days:{25:7,50:14,100:28}[percent]};
 return {kind:'credit',cents:Math.round(PRICES[plan].month*percent/100)};
}

function newCode(bytes){let c='';for(let i=0;i<6;i++)c+=CODE_ALPHABET[bytes[i]%32];return c;}

module.exports=Object.freeze({DAY,BLOCK,CODE_ALPHABET,amsDay,paidSpans,trainingMonths,steps,next,STORE_DAYS,rewardFor,newCode});
