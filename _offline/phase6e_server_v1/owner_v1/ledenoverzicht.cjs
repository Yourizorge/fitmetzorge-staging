'use strict';
// owner_v1: "Je leden deze week" (Youri 2026-12-22, spec 2026-12-22-youri-ai-online-coach-design.md punt 5).
// Only Youri's PT clients (active Personal Coaching relation, coach_v1). Members with only the Youri AI
// package are not his clients and never show here (Youri: "ik ben niet hun coach").
// Per client a traffic light over the last 7 days (yesterday back), read from the client's own member_v1
// document, and only with the client's consent to share data with Youri:
//  groen  = on track
//  oranje = trainings missed / weekly check-in not filled in / weight standing still / a lot of muscle soreness
//  rood   = nothing logged for 7+ days, pain or injury reported, or check-in energy 2 or lower
// Reasons are one short line without medical details. The latest weekly check-in (checkin_put, written by
// the weekupdate module) is shown as is, read defensively. Sending a message uses member_chat_reply (member_v1).
const OPS=Object.freeze(['owner_week_overview']);
const DAY=86400000,KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REASONS=Object.freeze({
 inactive:['rood','Al {n} dagen niets gelogd'],never:['rood','Nog niets gelogd in de app'],pain:['rood','Meldde pijn of een blessure'],
 low_energy:['rood','Weinig energie in de check-in'],missed:['oranje','{n} van {m} trainingen gemist'],no_training:['oranje','Deze week niet getraind'],
 checkin_missing:['oranje','Check-in niet ingevuld'],weight_flat:['oranje','Gewicht staat 2 weken stil'],sore:['oranje','Veel spierpijn gemeld'],
 no_consent:['grijs','Geen toestemming om gegevens te zien']});
const RANK={rood:0,oranje:1,groen:2,grijs:3};
const isDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'));
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const diff=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
// ISO week 'YYYY-Www' of a day (the year of its Thursday), as in the check-in records.
function isoWeek(d){const t=new Date(d+'T00:00:00Z'),th=new Date(t.getTime()+(3-(t.getUTCDay()+6)%7)*DAY),y=th.getUTCFullYear();
 return y+'-W'+String(1+Math.floor((th-Date.UTC(y,0,1))/DAY/7)).padStart(2,'0');}
const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
const scale=x=>Number.isInteger(x)&&x>=1&&x<=5?x:null;
// Check-in answers, newest last; tolerant of an array or a {week:record} map and of missing fields.
function checkins(doc){
 const raw=Array.isArray(doc?.checkins)?doc.checkins:doc?.checkins&&typeof doc.checkins==='object'?Object.values(doc.checkins):[];
 return raw.filter(c=>c&&typeof c==='object'&&typeof c.week==='string'&&/^\d{4}-W\d{2}$/.test(c.week))
  .map(c=>({week:c.week,energy:scale(c.energy),sleep:scale(c.sleep),stress:scale(c.stress),hunger:scale(c.hunger),training:scale(c.training),adherence:scale(c.adherence),
   note:typeof c.note==='string'?c.note.slice(0,400):''}))
  .sort((a,b)=>a.week<b.week?-1:a.week>b.week?1:0);
}
const say=(code,vars={})=>{let t=REASONS[code][1];for(const [k,v] of Object.entries(vars))t=t.replace('{'+k+'}',String(v));return {code,color:REASONS[code][0],text:t};};

// One client's light. doc: the member_v1 document; today: Amsterdam day.
// checkinOn: the client's own setting for the weekly check-in (off: a missing check-in is not counted, review 2026-12-22).
function light(doc,today,{consent=true,checkinOn=true}={}){
 if(!consent)return {color:'grijs',reasons:[say('no_consent')],line:REASONS.no_consent[1],lastActive:null,trained:null,planned:null,checkin:null};
 const d=doc||{},from=addDays(today,-7),to=addDays(today,-1),inWeek=x=>isDay(x)&&x>=from&&x<=to;
 const active=new Set();
 for(const [k,e] of Object.entries(d.log||{}))if(isDay(k)&&k<=today&&e&&((e.done||[]).length||Object.keys(e.sets||{}).length||Object.keys(e.meals||{}).length||(e.extra||[]).length))active.add(k);
 for(const m of [d.water,d.steps,d.sore])for(const k of Object.keys(m||{}))if(isDay(k)&&k<=today)active.add(k);
 for(const b of d.body||[])if(isDay(b?.day)&&b.day<=today)active.add(b.day);
 const lastActive=[...active].sort().at(-1)||null;
 const trainedDays=Object.entries(d.log||{}).filter(([k,e])=>inWeek(k)&&e&&((e.done||[]).length||Object.keys(e.sets||{}).length)).length;
 const planned=Array.isArray(d.plans?.training?.days)?d.plans.training.days.length:Number.isInteger(d.intake?.days)?d.intake.days:null;
 const list=checkins(d),due=isoWeek(addDays(today,-7)),latest=list.at(-1)||null;
 const reasons=[];
 const idle=lastActive?diff(lastActive,today):null;
 if(lastActive===null)reasons.push(say('never'));else if(idle>=7)reasons.push(say('inactive',{n:idle}));
 if(d.ai&&d.ai.injury)reasons.push(say('pain'));
 if(latest&&latest.week>=due&&latest.energy!==null&&latest.energy<=2)reasons.push(say('low_energy'));
 if(planned&&lastActive!==null&&idle<7){const missed=Math.max(0,planned-trainedDays);
  if(trainedDays===0)reasons.push(say('no_training'));else if(missed>=2)reasons.push(say('missed',{n:missed,m:planned}));}
 if(checkinOn&&(list.length||d.ai?.invite)&&!list.some(c=>c.week===due))reasons.push(say('checkin_missing'));
 const weights=(d.body||[]).filter(b=>isDay(b?.day)&&b.day<=today&&b.day>=addDays(today,-21)&&typeof b.weight==='number').sort((a,b)=>a.day<b.day?-1:1);
 const target=typeof d.profile?.target==='number'?d.profile.target:null;
 if(target!==null&&weights.length>=2&&diff(weights[0].day,weights.at(-1).day)>=10){const w0=weights[0].weight,w1=weights.at(-1).weight;
  if(Math.abs(w1-w0)<0.3&&Math.abs(w1-target)>1)reasons.push(say('weight_flat'));}
 if(Object.entries(d.sore||{}).some(([k,v])=>inWeek(k)&&v>=9))reasons.push(say('sore'));
 reasons.sort((a,b)=>RANK[a.color]-RANK[b.color]);
 const color=reasons.some(r=>r.color==='rood')?'rood':reasons.length?'oranje':'groen';
 return {color,reasons,line:reasons.map(r=>r.text).join(' · '),lastActive,trained:trainedDays,planned,checkin:latest};
}

// clients(): [{member,consent}] of the active PT relations (coach_v1).
function create({store,clients,nameFor=()=>null,now=()=>Date.now(),ownerActor,checkinOn=async()=>true}){
 const name=m=>{const s=String(nameFor(m)||'').trim();if(!s)return 'Lid';const b=s.includes('@')?s.split('@')[0]:s;return b.charAt(0).toUpperCase()+b.slice(1);};
 async function overview(){
  const t=now(),today=amsDay(t),rows=[];
  for(const c of await clients()){
   if(!c||!KEY.test(String(c.member)))continue;
   let doc=null;if(c.consent){try{doc=await store.load(c.member);}catch{doc=null;}}
   const on=doc?await checkinOn(c.member).then(x=>x!==false,()=>true):true;
   const l=light(doc,today,{consent:!!c.consent,checkinOn:on});
   rows.push({member:c.member,name:name(c.member),consent:!!c.consent,...l});
  }
  rows.sort((a,b)=>RANK[a.color]-RANK[b.color]||a.name.localeCompare(b.name));
  const weekday=(new Date(today+'T00:00:00Z').getUTCDay()+6)%7;
  return {ok:true,today,week:isoWeek(addDays(today,-7)),monday:weekday===0,members:rows,
   attention:rows.filter(r=>r.color==='rood'||r.color==='oranje').map(r=>({member:r.member,name:r.name,color:r.color,line:r.line}))};
 }
 async function handle(actor,body){
  if(!OPS.includes(body?.operation))return {ok:false,code:'request_invalid'};
  if(actor!==ownerActor)return {ok:false,code:'owner_only'};
  try{return await overview();}catch{return {ok:false,code:'store_unavailable'};}
 }
 return Object.freeze({OPS,handle,overview});
}
module.exports=Object.freeze({OPS,REASONS,create,light,checkins,isoWeek});
