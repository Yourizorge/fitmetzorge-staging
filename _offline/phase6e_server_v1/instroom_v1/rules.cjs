'use strict';
// instroom_v1 (r10 meting): the "afhakers"-meting from link to payment, for the owner page Instroom.
// Privacy (hard rules): only counters per day (day, step, source, count). No IP, no user id, no cookie id,
// no user agent, no free text. Steps 1 and 3 are counted from the website/app (public, whitelisted);
// steps 2 (proef gestart) and 4 (eerste betaling) are read from billing's own records at read time,
// as numbers per day, from the day the meter started (so the funnel compares the same days).
const DAY=864e5,KEEP_DAYS=400,MAX_ADD=100000;
const STEPS=Object.freeze(['bezoek','proef','beginscherm','betaald']);
const SOURCES=Object.freeze(['instagram','facebook','overig']);
// Counters that the website/app may raise. 'knop' = "Open in Safari/Chrome" tapped (with the in-app source).
const KEYS=Object.freeze([...SOURCES.map(s=>'bezoek.'+s),...SOURCES.map(s=>'knop.'+s),'beginscherm']);
const AMS=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
const amsDay=ms=>AMS.format(ms);
const isDay=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'));
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');

// (step, source) -> counter name, or null when it is not on the list.
function key(step,source){
 if(step==='beginscherm')return 'beginscherm';
 if(step!=='bezoek'&&step!=='knop')return null;
 return typeof source==='string'&&SOURCES.includes(source)?step+'.'+source:null;
}
function empty(){return {revision:0,since:null,days:{}};}
function check(m){
 const ok=m&&typeof m==='object'&&(m.op==='start'?exact(m,['op','day'])&&isDay(m.day)
  :m.op==='add'?exact(m,['op','day','counts'])&&isDay(m.day)&&exact(m.counts,Object.keys(m.counts||{}))&&Object.keys(m.counts).length>0
   &&Object.entries(m.counts).every(([k,n])=>KEYS.includes(k)&&Number.isSafeInteger(n)&&n>0&&n<=MAX_ADD):false);
 if(!ok)fail('mutation_invalid');
}
function apply(doc,mutations){
 if(!Array.isArray(mutations)||!mutations.length)fail('mutation_invalid');
 for(const m of mutations)check(m);
 const s={revision:doc.revision,since:doc.since??null,days:structuredClone(doc.days||{})};
 for(const m of mutations){
  if(m.op==='start'){if(!s.since)s.since=m.day;continue;}
  const d=Object.hasOwn(s.days,m.day)?s.days[m.day]:(s.days[m.day]={});
  for(const [k,n] of Object.entries(m.counts))d[k]=Math.min(Number.MAX_SAFE_INTEGER,(Object.hasOwn(d,k)?d[k]:0)+n);
 }
 // Bounded: drop days more than KEEP_DAYS before the newest day.
 const newest=Object.keys(s.days).sort().at(-1);
 if(newest){const edge=addDays(newest,-KEEP_DAYS);for(const k of Object.keys(s.days))if(k<edge)delete s.days[k];}
 s.revision=doc.revision+1;
 return s;
}

// billing docs [{actor,state}] -> per day: trials started and first payments (first ever per person).
function billingDays(docs,{since,ownerActor}){
 const proef={},betaald={};
 if(!since)return {proef,betaald};
 const bump=(o,d)=>{o[d]=(o[d]||0)+1;};
 for(const x of Array.isArray(docs)?docs:[]){
  if(!x||x.actor===ownerActor)continue;const st=x.state||{};
  if(Number.isFinite(st.trial?.start)){const d=amsDay(st.trial.start);if(d>=since)bump(proef,d);}
  const paid=(Array.isArray(st.subscriptions)?st.subscriptions:[]).map(s=>s?.first_paid_at).filter(Number.isFinite);
  if(paid.length){const d=amsDay(Math.min(...paid));if(d>=since)bump(betaald,d);}
 }
 return {proef,betaald};
}
// 'Op beginscherm' only counts for a recent account: its trial or its first payment is at most RECENT_DAYS old.
// So members who already had the app on their home screen before the meter started, or whose phone cleared the
// device flag (iOS can after 7 idle days), are not counted again as a new home-screen install.
const RECENT_DAYS=14;
function recentAccount(state,now){
 if(!state||typeof state!=='object')return false;
 const fresh=t=>Number.isFinite(t)&&t<=now+DAY&&now-t<=RECENT_DAYS*DAY;
 if(fresh(state.trial?.start))return true;
 const paid=(Array.isArray(state.subscriptions)?state.subscriptions:[]).map(s=>s?.first_paid_at).filter(Number.isFinite);
 return paid.length>0&&fresh(Math.min(...paid));
}
const pct=(a,b)=>b>0?Math.min(100,Math.round(100*a/b)):null;

// One period (last `days` days up to today, Amsterdam time).
function funnel(doc,docs,{now,days,ownerActor}){
 const to=amsDay(now),from=addDays(to,-(days-1)),since=doc?.since||null;
 const b=billingDays(docs,{since,ownerActor});
 const sources={instagram:0,facebook:0,overig:0};let knop=0;
 const daily=[];
 for(let i=0;i<days;i++){
  const day=addDays(from,i),c=doc?.days&&Object.hasOwn(doc.days,day)?doc.days[day]:{};
  const get=k=>Object.hasOwn(c,k)&&Number.isSafeInteger(c[k])?c[k]:0;
  let bezoek=0;for(const s of SOURCES){const n=get('bezoek.'+s);sources[s]+=n;bezoek+=n;knop+=get('knop.'+s);}
  daily.push({day,bezoek,proef:b.proef[day]||0,beginscherm:get('beginscherm'),betaald:b.betaald[day]||0});
 }
 const total=k=>daily.reduce((a,d)=>a+d[k],0);
 const steps=STEPS.map(k=>({key:k,n:total(k)}));
 steps.forEach((s,i)=>{s.pct=i<steps.length-1?pct(steps[i+1].n,s.n):null;});
 // Biggest drop: the step that the smallest share of people gets past (only where someone arrived).
 let drop=null;
 for(let i=0;i<steps.length-1;i++){const s=steps[i];if(s.pct===null)continue;if(!drop||s.pct<drop.pct)drop={from:s.key,to:steps[i+1].key,pct:s.pct};}
 if(drop&&drop.pct>=100)drop=null;
 return {days,from,to,since,steps,sources,knop,daily,drop};
}
module.exports=Object.freeze({DAY,KEEP_DAYS,RECENT_DAYS,recentAccount,STEPS,SOURCES,KEYS,amsDay,isDay,addDays,key,empty,check,apply,billingDays,funnel});
