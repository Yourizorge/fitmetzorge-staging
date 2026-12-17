'use strict';
// Youri AI for the agenda: a spoken or typed Dutch sentence becomes an appointment draft.
// Fixed rules, no AI and no network: runs in the browser on the text the speech recogniser
// (or the keyboard) produced. The trainer always confirms; the server checks again on save.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZAgendaSay=api;})(globalThis,()=>{
 const NUM={een:1,'één':1,twee:2,drie:3,vier:4,vijf:5,zes:6,zeven:7,acht:8,negen:9,tien:10,elf:11,twaalf:12,dertien:13,veertien:14,vijftien:15,
  zestien:16,zeventien:17,achttien:18,negentien:19,twintig:20,eenentwintig:21,'tweeëntwintig':22,tweeentwintig:22,'drieëntwintig':23,drieentwintig:23};
 const N='(\\d{1,2}|'+Object.keys(NUM).sort((a,b)=>b.length-a.length).join('|')+')';
 const num=w=>/^\d+$/.test(w)?+w:NUM[w]??null;
 const WEEKDAYS=['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag'];
 const MONTHS=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
 const DAYNAMES=['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'];
 const DAY=86400000;
 const ms=d=>Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10));
 const iso=t=>new Date(t).toISOString().slice(0,10);
 const addDays=(d,n)=>iso(ms(d)+n*DAY);
 const monIdx=d=>(new Date(ms(d)).getUTCDay()+6)%7; // monday 0
 const pad=n=>String(n).padStart(2,'0');
 const validDay=(y,m,d)=>{const t=Date.UTC(y,m-1,d),x=new Date(t);return x.getUTCMonth()===m-1&&x.getUTCDate()===d?iso(t):null;};
 const TYPE_WORDS=[
  [/\bvoedingscheck\b|\bvoeding\b|\bdieet\b/,'Voedingscheck'],[/\bonline coach(ing)?\b/,'Online coaching'],[/\bevaluatie(gesprek)?\b/,'Evaluatiegesprek'],
  [/\bintake(gesprek)?\b|\bkennismaking\b/,'Intake'],[/\bcheck ?-?in\b|\bcheckin\b/,'Check-in'],[/\bmeting\b|\bmeten\b|\bopmeten\b/,'Meting'],
  [/\bpersonal training\b|\bpt\b|\btraining\b|\bsessie\b|\btrainen\b|\bles\b/,'Personal training']];
 const STOP=new Set(['de','het','van','der','den','ter','ten','een','met','voor','bij','com','nl','example','invalid','gmail','hotmail','outlook']);

 function norm(t){return t.toLowerCase().replace(/[’‘`´]/g,"'").replace(/\bs (ochtends|morgens|middags|avonds)\b/g,"'s $1").replace(/[,;!?]/g,' ').replace(/\s+/g,' ').trim();}
 const fold=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

 function parse(text,{today,now='00:00',people=[],types=[]}){
  if(typeof text!=='string'||!text.trim())return null;
  let s=' '+norm(text)+' ';
  const cut=re=>{const m=s.match(re);if(m)s=s.replace(m[0],' ');return m;};
  const draft={member:null,date:null,time:null,duration:null,type:null,location:null,repeat:'',reminder:1440,note:''};
  // Note: everything after "notitie"/"opmerking" (taken from the original text to keep its capitals).
  const nm=text.match(/\b(?:notitie|opmerking)\b[:,]?\s*(.+)$/i);
  if(nm){const n=nm[1].trim();draft.note=n.charAt(0).toUpperCase()+n.slice(1);cut(/\b(?:notitie|opmerking)\b.*$/);}
  // Reminder and repeat (before times: "een uur van tevoren" is not a time).
  if(cut(/\bgeen herinnering\b/))draft.reminder=0;
  else if(cut(/\b(?:herinnering )?(?:een|1) uur (?:van ?te ?voren|ervoor|vooraf)\b|\bherinnering (?:een|1) uur\b/))draft.reminder=60;
  else if(cut(/\b(?:herinnering )?(?:een|1) dag (?:van ?te ?voren|ervoor|vooraf)\b|\bherinnering (?:een|1) dag\b/))draft.reminder=1440;
  cut(/\bherinnering\b/);
  if(cut(/\b(?:om de (?:twee |2 )?(?:week|weken)|(?:elke|iedere) (?:twee|2) weken|tweewekelijks)\b/))draft.repeat='biweekly';
  else if(cut(/\b(?:elke|iedere) week\b|\bwekelijks\b/))draft.repeat='weekly';
  else if(cut(/\b(?:elke|iedere) maand\b|\bmaandelijks\b/))draft.repeat='monthly';
  // Duration.
  let m;
  if((m=cut(/\b(\d{1,3}) ?(?:minuten|min)\b/)))draft.duration=+m[1];
  else if(cut(/\banderhalf uur\b/))draft.duration=90;
  else if(cut(/\b(?:een )?half ?uur\b/))draft.duration=30;
  else if((m=cut(new RegExp('\\b'+N+' uur (?:lang|durend)\\b'))))draft.duration=num(m[1])*60;
  if(draft.duration!==null)draft.duration=Math.min(240,Math.max(15,Math.round(draft.duration/5)*5));
  // Date.
  const y=+today.slice(0,4);
  if(cut(/\bovermorgen\b/))draft.date=addDays(today,2);
  else if(cut(/\bmorgen\b(?! ?s\b)/))draft.date=addDays(today,1);
  else if(cut(/\bvandaag\b/))draft.date=today;
  else if((m=cut(new RegExp('\\bover '+N+' (dagen|dag|weken|week)\\b')))){const n=num(m[1]);if(n)draft.date=addDays(today,n*(m[2].startsWith('we')?7:1));}
  else if((m=cut(/\bover een week\b/)))draft.date=addDays(today,7);
  if(!draft.date&&(m=cut(new RegExp('\\b(\\d{1,2})(?:e|ste|de)? ('+MONTHS.join('|')+'|jan|feb|mrt|apr|jun|jul|aug|sep|sept|okt|nov|dec)\\b')))){
   const mi=MONTHS.findIndex(x=>x.startsWith(m[2].slice(0,3)))+1;let d=validDay(y,mi,+m[1]);if(d&&d<today)d=validDay(y+1,mi,+m[1]);draft.date=d;}
  if(!draft.date&&(m=cut(/\b(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?\b/))){
   let yy=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):y;let d=validDay(yy,+m[2],+m[1]);if(d&&d<today&&!m[3])d=validDay(y+1,+m[2],+m[1]);draft.date=d;}
  let weekday=null,nextWeek=false;
  if(!draft.date&&(m=cut(new RegExp('\\b(volgende week |komende |volgende )?('+WEEKDAYS.join('|')+')\\b')))){weekday=WEEKDAYS.indexOf(m[2]);nextWeek=m[1]==='volgende week ';}
  // Time.
  let h=null,mi=0;
  if((m=cut(/\b(\d{1,2})[:.](\d{2})\b/))){h=+m[1];mi=+m[2];}
  else if((m=cut(new RegExp('\\bkwart over '+N+'\\b')))){h=num(m[1]);mi=15;}
  else if((m=cut(new RegExp('\\bkwart voor '+N+'\\b')))){h=num(m[1])-1;mi=45;}
  else if((m=cut(new RegExp('\\bhalf '+N+'\\b')))){h=num(m[1])-1;mi=30;}
  else if((m=cut(new RegExp('\\b'+N+' uur(?: (\\d{1,2}))?\\b')))){h=num(m[1]);mi=m[2]?+m[2]:0;}
  else if((m=cut(new RegExp('\\bom '+N+'\\b')))){h=num(m[1]);}
  if(h!==null){
   const pm=/'s (?:middags|avonds)|\bmiddag\b|\bavond\b|\bvanavond\b/.test(s),am=/'s (?:ochtends|morgens)|\bochtend\b/.test(s);
   if(h===0&&!am)h=12;
   if(pm&&h<12)h+=12;else if(!am&&h>=1&&h<=5)h+=12;
   if(h>=0&&h<=23&&mi>=0&&mi<=59)draft.time=pad(h)+':'+pad(mi);
  }
  // Weekday needs the time to decide between today and next week.
  if(weekday!==null){
   let d=addDays(today,(weekday-monIdx(today)+7)%7);
   if(nextWeek)d=addDays(addDays(today,-monIdx(today)),7+weekday);
   else if(d===today&&draft.time&&draft.time<=now)d=addDays(d,7);
   draft.date=d;
  }
  if(!draft.date)draft.date=draft.time&&draft.time<=now?addDays(today,1):today;
  // Type, location.
  for(const [re,name] of TYPE_WORDS)if(re.test(s)){draft.type=name;break;}
  if(!draft.type)draft.type='Personal training';
  const type=types.find(t=>t.name===draft.type);
  if(draft.duration===null)draft.duration=type?.duration||60;
  if(/\bonline\b|\bvideobel|\bzoom\b|\bteams\b/.test(s))draft.location='Online';
  else if(/\bthuis\b|\baan huis\b/.test(s))draft.location='Aan huis';
  else if(/\bsportschool\b|\bgym\b/.test(s))draft.location='Sportschool';
  else if(/\bhoogerheide\b/.test(s))draft.location='Hoogerheide';
  else draft.location=type?.location||'';
  // Person: the most name parts heard wins; a tie means asking.
  // A name part heard as two words ("member 3" for member3) counts more than one heard as a single word.
  const words=fold(s).split(/[^a-z0-9]+/).filter(Boolean),heard=new Map(words.map(w=>[w,1]));
  for(let i=0;i+1<words.length;i++)heard.set(words[i]+words[i+1],1.5);
  const scored=people.map(p=>{const parts=[...new Set(fold(p.name).split(/[^a-z0-9]+/))].filter(x=>x.length>=3&&!STOP.has(x));
   return {p,score:parts.reduce((n,x)=>n+(heard.get(x)||0),0)};}).filter(x=>x.score>0);
  const best=Math.max(0,...scored.map(x=>x.score)),top=scored.filter(x=>x.score===best).map(x=>x.p);
  let choices=[];
  if(top.length===1)draft.member=top[0].member;else choices=top.map(p=>({member:p.member,name:p.name}));
  const missing=[];if(!draft.member)missing.push('member');if(!draft.time)missing.push('time');
  return {draft,missing,choices};
 }
 function endTime(time,duration){const t=+time.slice(0,2)*60+ +time.slice(3,5)+duration;return pad(Math.floor(t/60)%24)+':'+pad(t%60);}
 const dayLong=d=>`${DAYNAMES[new Date(ms(d)).getUTCDay()]} ${+d.slice(8,10)} ${MONTHS[+d.slice(5,7)-1]}`;
 function summary(d,{people=[]}={}){
  const who=people.find(p=>p.member===d.member)?.name||'…';
  return `${d.type} met ${who}, ${dayLong(d.date)}, ${d.time?d.time+'–'+endTime(d.time,d.duration):'tijd nog niet bekend'}${d.location?', '+d.location:''}`;
 }
 return Object.freeze({parse,summary,endTime,dayLong});
});
