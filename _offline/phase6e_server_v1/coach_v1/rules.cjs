'use strict';
// coach_v1 pure rules: note limits and dashboard attention/tasks text.
const MAX_NOTE=4000,CHECKIN_DAYS=14,IDLE_DAYS=7,ENDING_DAYS=7,SNOOZE_MS=24*3600000;
const noteOk=t=>typeof t==='string'&&t.trim().length>0&&t.length<=MAX_NOTE;
const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
const dateText=day=>`${Number(day.slice(8,10))} ${MONTHS[Number(day.slice(5,7))-1]}`;
const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);

// Attention for one consented PT client, most important first. Input facts:
// {health, lastDay|null, today, streak:{current,best}, endsDay|null}
// (achieve streak: the running week never breaks it, so current 0 with best>=2 = broken)
function attention(f){
 const out=[];
 if(f.health)out.push({reason:'health',text:'blessure gemeld'});
 if(f.lastDay){const n=daysBetween(f.lastDay,f.today);if(n>=IDLE_DAYS)out.push({reason:'idle',text:`${n} dagen niet getraind`});}
 if(f.streak&&f.streak.current===0&&f.streak.best>=2)out.push({reason:'streak',text:'streak gebroken'});
 if(f.endsDay){const n=daysBetween(f.today,f.endsDay);if(n>=0&&n<=ENDING_DAYS)out.push({reason:'ending',text:`PT stopt ${dateText(f.endsDay)}`});}
 return out;
}
// 9B coach plan (free format, Youri's own work). Every field present; '' / null for "not set".
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...k].sort().join('|');
const str=(v,max,need=false)=>typeof v==='string'&&v.length<=max&&(!need||v.trim().length>0);
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const opt=(v,lo,hi)=>v===null||(Number.isInteger(v)&&v>=lo&&v<=hi);
const list=(v,max,each)=>Array.isArray(v)&&v.length<=max&&v.every(each);
const PLAN_LIMITS=Object.freeze({days:7,exercises:12,meals:8,items:12});
function planOk(p){
 return keys(p,['training','nutrition','note'])&&str(p.note,500)
  &&keys(p.training,['days'])&&list(p.training.days,PLAN_LIMITS.days,d=>keys(d,['name','exercises'])&&str(d.name,40,true)
   &&list(d.exercises,PLAN_LIMITS.exercises,e=>keys(e,['name','sets','reps','rest','load','note'])&&str(e.name,60,true)&&int(e.sets,1,10)
    &&str(e.reps,20)&&int(e.rest,0,600)&&str(e.load,30)&&str(e.note,200)))
  &&keys(p.nutrition,['kcal','protein','meals'])&&opt(p.nutrition.kcal,0,6000)&&opt(p.nutrition.protein,0,400)
  &&list(p.nutrition.meals,PLAN_LIMITS.meals,m=>keys(m,['name','time','items'])&&str(m.name,40,true)&&(m.time===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time))
   &&list(m.items,PLAN_LIMITS.items,i=>keys(i,['food','amount','kcal','protein'])&&str(i.food,60,true)&&str(i.amount,30)&&opt(i.kcal,0,3000)&&opt(i.protein,0,300)));
}
// Money still to come in: invoices only; a credit note (credit_of set) is not owed to the owner.
function moneyDue(invoices){
 const sum=s=>invoices.filter(i=>i.state===s&&!i.credit_of&&!i.creditOf&&(i.total?.gross||0)>0).reduce((a,i)=>a+i.total.gross,0);
 return {open:sum('open'),late:sum('te_laat')};
}
module.exports=Object.freeze({PLAN_LIMITS,planOk,MAX_NOTE,CHECKIN_DAYS,IDLE_DAYS,ENDING_DAYS,SNOOZE_MS,noteOk,attention,dateText,daysBetween,moneyDue});
