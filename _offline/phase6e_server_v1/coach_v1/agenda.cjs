'use strict';
// coach_v1 agenda rules (fase 9C, LOCAL): appointments in Amsterdam calendar time.
// Spec: docs/superpowers/specs/2026-12-17-fase9c-agenda-design.md
const KEY=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ZONE='Europe/Amsterdam';
// Fixed appointment types (from appfmz); dark tints that carry white text (contrast >= 4.5:1).
const TYPES=Object.freeze([
 {name:'Intake',duration:45,color:'#8B4A22',location:'Hoogerheide'},
 {name:'Personal training',duration:60,color:'#30566A',location:'Hoogerheide'},
 {name:'Check-in',duration:30,color:'#3D6B4F',location:'Online'},
 {name:'Meting',duration:30,color:'#6B5B2E',location:'Hoogerheide'},
 {name:'Voedingscheck',duration:30,color:'#8A3F5C',location:'Online'},
 {name:'Online coaching',duration:30,color:'#4F4A86',location:'Online'},
 {name:'Evaluatiegesprek',duration:45,color:'#4B5560',location:'Hoogerheide'}].map(Object.freeze));
const REPEATS=['','weekly','biweekly','monthly'],REMINDERS=[0,60,1440],ATTENDANCE=[null,'attended','no_show','excused'];
const LIMITS=Object.freeze({type:40,location:80,note:500,private_note:1000,range_days:62,planned_per_member:300});
const FIELDS=['member','date','time','duration','type','location','note','private_note','reminder'];

const pad=n=>String(n).padStart(2,'0');
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const str=(v,max,req=false)=>typeof v==='string'&&v.length<=max&&(!req||v.trim().length>0);
function apptOk(a){
 if(!a||typeof a!=='object'||Array.isArray(a))return false;
 const keys=Object.keys(a);if(keys.length!==FIELDS.length||!FIELDS.every(k=>keys.includes(k)))return false;
 return KEY.test(a.member)&&validDate(a.date)&&validTime(a.time)&&Number.isInteger(a.duration)&&a.duration>=15&&a.duration<=240&&a.duration%5===0
  &&str(a.type,LIMITS.type,true)&&str(a.location,LIMITS.location)&&str(a.note,LIMITS.note)&&str(a.private_note,LIMITS.private_note)&&REMINDERS.includes(a.reminder);
}
function addDays(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function addMonthsClamped(date,n){
 const y=Number(date.slice(0,4)),m=Number(date.slice(5,7))-1+n,day=Number(date.slice(8,10));
 const yy=y+Math.floor(m/12),mm=((m%12)+12)%12,last=new Date(Date.UTC(yy,mm+1,0)).getUTCDate();
 return `${yy}-${pad(mm+1)}-${pad(Math.min(day,last))}`;
}
function series(date,repeat){
 if(!repeat)return [date];
 return Array.from({length:12},(_,i)=>repeat==='monthly'?addMonthsClamped(date,i):addDays(date,i*(repeat==='weekly'?7:14)));
}
// Wall-clock Amsterdam time -> epoch ms (handles summer/winter time).
function offsetAt(ms){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
 .formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)-Math.floor(ms/60000)*60000;}
function startMs(date,time){const guess=Date.UTC(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10),+time.slice(0,2),+time.slice(3,5));
 const first=guess-offsetAt(guess);return guess-offsetAt(first);}
const dayOf=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:ZONE}).format(new Date(ms));
const clockOf=ms=>new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date(ms));
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
const endTime=a=>{const m=minutes(a.time)+a.duration;return m>=1440?'24:00':`${pad(Math.floor(m/60))}:${pad(m%60)}`;};
function overlaps(a,list){const s=minutes(a.time),e=s+a.duration;
 return list.filter(b=>b.id!==a.id&&b.date===a.date&&b.status==='planned'&&s<minutes(b.time)+b.duration&&e>minutes(b.time));}
function due(a,now){if(a.status!=='planned'||!a.reminder)return false;const s=startMs(a.date,a.time);return now>=s-a.reminder*60000&&now<s;}
const memberView=a=>({id:a.id,date:a.date,time:a.time,duration:a.duration,end:endTime(a),type:a.type,location:a.location,note:a.note,status:a.status,attendance:a.attendance});
const colorOf=type=>(TYPES.find(t=>t.name===type)||TYPES[1]).color;
module.exports=Object.freeze({KEY,ZONE,TYPES,REPEATS,REMINDERS,ATTENDANCE,LIMITS,FIELDS,validDate,validTime,apptOk,addDays,series,startMs,dayOf,clockOf,minutes,endTime,overlaps,due,memberView,colorOf});
