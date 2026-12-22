'use strict';
// achieve_v1 pure rules (LOCAL durable app): week streak with pause, achievements,
// quiet hours. Weeks are Amsterdam calendar weeks (Monday-Sunday) on day strings.
// Spec: docs/superpowers/specs/2026-12-17-prestaties-streak-meldingen-design.md
const DAY=86400000,ZONE='Europe/Amsterdam',PAUSES_PER_YEAR=4;
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function amsParts(ms){
 const p=Object.fromEntries(fmt.formatToParts(ms).map(x=>[x.type,x.value]));
 const day=`${p.year}-${p.month}-${p.day}`;
 return {day,hhmm:`${p.hour}:${p.minute}`,weekday:(new Date(day+'T00:00:00Z').getUTCDay()+6)%7+1};
}
const amsDay=ms=>amsParts(ms).day;
const toMs=day=>Date.parse(day+'T00:00:00Z'),toDay=ms=>new Date(ms).toISOString().slice(0,10);
const weekOf=day=>toDay(toMs(day)-((new Date(toMs(day)).getUTCDay()+6)%7)*DAY);
const addWeeks=(week,n)=>toDay(toMs(week)+n*7*DAY);
// Amsterdam 07:00 on a day, as ms (offset is +1 or +2 hours).
function at0700(day){for(const h of ['06','05'])if(amsParts(Date.parse(`${day}T${h}:00:00Z`)).hhmm==='07:00')return Date.parse(`${day}T${h}:00:00Z`);return Date.parse(day+'T06:00:00Z');}

// Current streak: the running week counts once trained (no training yet does not break
// it); earlier weeks count when trained, pause/health weeks are skipped, else it stops.
function streak({days=[],pauses=[],health=[],today}){
 const trained=new Set(days.map(weekOf)),skip=new Set([...pauses,...health]),cur=weekOf(today);
 const all=[...trained,...skip].filter(w=>w<=cur).sort();
 const first=all[0]||cur;
 let current=trained.has(cur)?1:0;
 for(let w=addWeeks(cur,-1);w>=first;w=addWeeks(w,-1)){if(trained.has(w))current++;else if(!skip.has(w))break;}
 let best=0,run=0;
 for(let w=first;w<=cur;w=addWeeks(w,1)){
  if(trained.has(w)){run++;best=Math.max(best,run);}
  else if(!skip.has(w)&&w!==cur)run=0;
 }
 return {current,best:Math.max(best,current),trainedThisWeek:trained.has(cur),pausedThisWeek:skip.has(cur)};
}

const TRAIN=[1,10,25,50,100],STREAK=[4,12,26,52];
const TITLES=Object.freeze({'train-1':'Eerste training',...Object.fromEntries(TRAIN.slice(1).map(n=>['train-'+n,n+' trainingen'])),
 ...Object.fromEntries(STREAK.map(n=>['streak-'+n,n+' weken op rij'])),'month-1':'Eerste trainingsmaand',
 'habit-7':'Gewoonte 7/7'}); // habit-7: gewoonte van de week, 7 van 7 dagen (member_v1/gewoonte.js; given by award())
const ORDER=Object.freeze(Object.keys(TITLES));
function earned({trainings=0,best=0,monthsCounted=0}){
 const out=TRAIN.filter(n=>trainings>=n).map(n=>'train-'+n);
 out.push(...STREAK.filter(n=>best>=n).map(n=>'streak-'+n));
 if(monthsCounted>=1)out.push('month-1');
 return out;
}

// Quiet hours 22:00-07:00 Amsterdam: something from the night shows at 07:00.
function showAt(ms){
 const p=amsParts(ms);
 if(p.hhmm>='22:00')return at0700(toDay(toMs(p.day)+DAY));
 if(p.hhmm<'07:00')return at0700(p.day);
 return ms;
}

// Whole weeks, this or a later week, max 4 per year of the week's Monday.
function canPause({pauses=[],week,today}){
 if(typeof week!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(week)||weekOf(week)!==week)return 'request_invalid';
 if(week<weekOf(today))return 'pause_past';
 if(pauses.includes(week))return 'pause_exists';
 if(pauses.filter(w=>w.slice(0,4)===week.slice(0,4)).length>=PAUSES_PER_YEAR)return 'pause_limit';
 return 'ok';
}

module.exports=Object.freeze({DAY,ZONE,PAUSES_PER_YEAR,amsParts,amsDay,weekOf,addWeeks,streak,earned,showAt,canPause,TITLES,ORDER});
