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
// Money still to come in: invoices only; a credit note (credit_of set) is not owed to the owner.
function moneyDue(invoices){
 const sum=s=>invoices.filter(i=>i.state===s&&!i.credit_of&&!i.creditOf&&(i.total?.gross||0)>0).reduce((a,i)=>a+i.total.gross,0);
 return {open:sum('open'),late:sum('te_laat')};
}
module.exports=Object.freeze({MAX_NOTE,CHECKIN_DAYS,IDLE_DAYS,ENDING_DAYS,SNOOZE_MS,noteOk,attention,dateText,daysBetween,moneyDue});
