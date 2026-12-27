'use strict';
// member_v1: dagdoelen (Youri 2026-12-27, spec docs/superpowers/specs/2026-12-27-dagdoelen-design.md).
// Daily goals for steps, water and sleep that fit the member. The app works the numbers out within safe limits;
// Youri AI (Claude) only explains them. Pure parts (bereken/stap/check) are used by the server too; the rest is the
// member screens: the two questions (day and sleep), the goals block at Training and the editor at Herstel.
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberDoelen=api;})(globalThis,root=>{
 const DAGEN=Object.freeze(['zittend','staand','zwaar']),SLAAP=Object.freeze(['goed','matig','slecht']),BY=Object.freeze(['zelf','youri_ai','youri']);
 const DAY=864e5,RANGE=Object.freeze({water:[250,10000],steps:[500,100000],sleep:[300,720]});
 const clock=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 const int=(x,[a,b])=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
 const ritmeOk=r=>exact(r,['bed','up','sleep','day'])&&clock(r.bed)&&clock(r.up)&&SLAAP.includes(r.sleep)&&DAGEN.includes(r.day);
 // The goals of a proposal or of the member: water and steps always, sleep (minutes) and bedtime only when known.
 const doelenOk=g=>!!g&&typeof g==='object'&&!Array.isArray(g)&&Object.keys(g).every(k=>['water','steps','sleep','bed'].includes(k))&&int(g.water,RANGE.water)&&int(g.steps,RANGE.steps)
  &&(g.sleep===undefined||g.sleep===null||int(g.sleep,RANGE.sleep))&&(g.bed===undefined||g.bed===null||clock(g.bed));
 const min=t=>+t.slice(0,2)*60+ +t.slice(3),hhmm=m=>{const x=((m%1440)+1440)%1440;return String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');};
 const duur=r=>(min(r.up)-min(r.bed)+1440)%1440; // minutes in bed, also over midnight
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),near=(x,s)=>Math.round(x/s)*s;
 const dayBack=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')-n*DAY).toISOString().slice(0,10);
 // Average of the 28 days before today (today is not finished yet), or null.
 function gem(map,today){const from=dayBack(today,28),v=Object.entries(map||{}).filter(([d,x])=>d>=from&&d<today&&Number.isFinite(x)).map(([,x])=>x);
  return v.length?{days:v.length,avg:v.reduce((a,b)=>a+b,0)/v.length}:null;}
 // Health answers that ask for care: heart, pregnant or recently given birth, or not shared (then the careful standard).
 const careful=(health,pp)=>health?.unknown===true||health?.heart===true||health?.pregnant===true||!!pp;
 const stepCap=({age,health,pp})=>careful(health,pp)?7000:age>=65?8000:10000;
 // Heart: never above 2 litres in a proposal (the doctor may say otherwise). Health not shared: the same careful amount.
 const waterCap=h=>h?.heart===true||h?.unknown===true?2000:RANGE.water[1];
 const waterFor=({weight,health})=>Math.min(waterCap(health),Number.isFinite(weight)?clamp(near(weight*30,100),1500,3000):2000);
 // Goals the member chose: marked, or from an older app (no date, not the standard 2000/8000).
 const eigen=g=>!!g&&(g.by==='zelf'||!g.at&&(g.water!==2000||g.steps!==8000));
 const topFor=(o,avg)=>{const cap=stepCap(o);return avg===null?cap:Math.max(cap,Math.min(15000,Math.floor(avg/500)*500));};
 // A stored proposal is checked again at the yes, with today's health answers.
 const veilig=(g,o)=>{const a=gem(o.steps,o.today),out={...g,water:g.water};if(o.health?.heart===true)out.water=Math.min(g.water,2000);if(careful(o.health,o.pp))out.steps=Math.min(g.steps,topFor(o,a&&a.days>=5?a.avg:null));return out;};
 const slechtSlapen=r=>!!r&&(r.sleep==='slecht'||duur(r)<360);

 function bereken({ritme=null,weight=null,age=null,health=null,pp=null,steps={},goals=null,today}){
  const g=gem(steps,today),avg=g&&g.days>=5?g.avg:null,own=eigen(goals),top=topFor({age,health,pp},avg);
  let st=avg!==null?near(avg,500)+(avg<7000&&!slechtSlapen(ritme)?1000:500):(ritme?{zittend:6000,staand:8000,zwaar:8000}[ritme.day]:7000)-(age>=65?1000:0);
  if(!own&&goals?.at&&goals.steps>st&&(avg===null||avg>=goals.steps*0.6))st=goals.steps; // steps already built up are not taken away
  st=clamp(st,2000,top);
  let sleep=450,bed=null;
  if(ritme){const d=duur(ritme);sleep=clamp(near(d,15),420,age>=65?480:540);
   const short=sleep-d;bed=short>0?hhmm(Math.ceil((min(ritme.bed)-Math.min(30,short))/15)*15):ritme.bed;}
  const out={water:waterFor({weight,health}),steps:st,sleep,bed};
  if(own){out.water=health?.heart===true?Math.min(goals.water,2000):goals.water;out.steps=goals.steps;if(goals.sleep){out.sleep=goals.sleep;out.bed=goals.bed??out.bed;}}
  return out;
 }

 const num=(n,l)=>l===1?Math.round(n).toLocaleString('en-US'):String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
 const lit=(ml,l)=>{const s=String(Math.round(ml/10)/100);return l===1?s:s.replace('.',',');};
 const uur=(m,l)=>Math.floor(m/60)+['u ','h ',' Std. '][l]+String(m%60).padStart(2,'0');
 const S={
  water2:['We houden je waterdoel voorzichtig op 2 liter, tenzij je arts iets anders zegt.','We keep your water goal at a careful 2 litres, unless your doctor says otherwise.','Wir lassen dein Wasserziel vorsichtig bei 2 Litern, außer dein Arzt sagt etwas anderes.'],
  up:['Goed bezig: je haalt je doel. Een klein stapje erbij voor de komende maand.','Well done: you reach your goal. One small step up for the coming month.','Gut gemacht: Du erreichst dein Ziel. Ein kleiner Schritt mehr für den nächsten Monat.'],
  down:['We zetten je doel lager, zodat het weer haalbaar is. Daarna bouwen we rustig op.','We lower your goal so you can reach it again. Then we build up calmly.','Wir setzen dein Ziel niedriger, damit du es wieder erreichst. Danach bauen wir ruhig auf.'],
  mix:['Een kleine aanpassing van je dagdoelen voor de komende maand.','A small change to your daily goals for the coming month.','Eine kleine Anpassung deiner Tagesziele für den nächsten Monat.'],
  sleep:['Je sliep de afgelopen maand korter dan je doel. Probeer een kwartier eerder naar bed te gaan.','You slept less than your goal last month. Try going to bed fifteen minutes earlier.','Du hast im letzten Monat kürzer geschlafen als dein Ziel. Versuch, eine Viertelstunde früher ins Bett zu gehen.'],
  steps:['Je liep gemiddeld {a} stappen per dag.','You walked {a} steps a day on average.','Du bist im Schnitt {a} Schritte pro Tag gegangen.'],
  water:['Je dronk gemiddeld {a} liter water per dag.','You drank {a} litres of water a day on average.','Du hast im Schnitt {a} Liter Wasser pro Tag getrunken.']};
 // The monthly step: null, or {soort, van, doelen, texts}. Up only when the goal was really reached and the member is
 // doing well; down when it was much too high. Never more than one small step per part.
 function stap({goals,ritme=null,weight=null,age=null,health=null,pp=null,steps={},water={},sleep={},checkin=null,injury=false,today,now}){
  if(goals?.at&&now-goals.at<21*DAY)return null;
  const van={water:goals?.water||2000,steps:goals?.steps||8000,...(goals?.sleep?{sleep:goals.sleep,bed:goals.bed??null}:{})},doelen={...van},dir=new Set(),why=[];
  const tired=!!checkin&&(checkin.energy<=2||checkin.sleep<=2||checkin.stress>=4),rise=!tired&&!injury,ok=g=>g&&g.days>=8?g.avg:null;
  const s=ok(gem(steps,today)),w=ok(gem(water,today)),z=ok(gem(sleep,today));
  const say=(k,a)=>why.push([0,1,2].map(l=>S[k][l].replace('{a}',a(l))));
  if(s!==null){const cap=stepCap({age,health,pp});let to=van.steps;
   if(s>=van.steps*0.95&&rise&&van.steps<cap)to=Math.min(cap,van.steps+(van.steps<7000&&!careful(health,pp)?1000:500));
   else if(s<van.steps*0.6)to=Math.min(van.steps,Math.max(2000,near(s,500)+500));
   if(to!==van.steps){dir.add(to>van.steps?'up':'down');doelen.steps=to;say('steps',l=>num(s,l));}}
  if(w!==null){const target=waterFor({weight,health});let to=van.water;
   if(w>=van.water*0.95&&rise&&van.water<target)to=Math.min(target,van.water+250);
   else if(w<van.water*0.6)to=Math.min(van.water,Math.max(1500,near(w,250)+250));
   if(to!==van.water){dir.add(to>van.water?'up':'down');doelen.water=to;say('water',l=>lit(near(w,100),l));}}
  if(health?.heart===true&&van.water>2000){dir.add('down');doelen.water=2000;why.push(S.water2);}
  let bed=false;
  if(z!==null&&van.sleep&&van.bed&&z<van.sleep-30&&ritme&&((min(ritme.up)-min(van.bed)+1440)%1440<van.sleep+60)){doelen.bed=hhmm(min(van.bed)-15);bed=true;}
  if(!dir.size&&!bed)return null;
  const head=dir.size===2?'mix':dir.has('up')?'up':dir.has('down')?'down':null;
  const texts=Object.fromEntries(['nl','en','de'].map((k,l)=>[k,[head?S[head][l]:null,...why.map(x=>x[l]),bed?S.sleep[l]:null].filter(Boolean).join(' ')]));
  return {soort:dir.has('down')&&!dir.has('up')?'omlaag':'omhoog',van,doelen,texts};
 }

 // Without a consent that names sleep, no line about sleep or the day goes to Claude (chat, form, message to Youri).
 const slaapMag=doc=>String(doc?.ai?.consent?.version||'')>='2026-12-27';
 function zonderSlaap(text){
  const heads=[...T.dayL,...T.sleepL].map(x=>x+':');let s=String(text||'');for(const x of S.sleep)s=s.split(x).join('');
  return s.split('\n').filter(r=>!heads.some(x=>r.replace(/^[-•\s]+/,'').startsWith(x))).join('\n');
 }

 // ---------- Screens ----------
 const T={
  title:['Je dagdoelen','Your daily goals','Deine Tagesziele'],steps:['Stappen','Steps','Schritte'],water:['Water','Water','Wasser'],sleep:['Slaap','Sleep','Schlaf'],bed:['Naar bed rond','To bed around','Ins Bett gegen'],
  stepsV:['{n} per dag','{n} a day','{n} pro Tag'],waterV:['{n} liter per dag','{n} litres a day','{n} Liter pro Tag'],sleepV:['{n} per nacht','{n} a night','{n} pro Nacht'],bedV:['rond {t} naar bed','to bed around {t}','gegen {t} ins Bett'],
  edit:['Doelen aanpassen','Change goals','Ziele anpassen'],save:['Doelen opslaan','Save goals','Ziele speichern'],saved:['Je doelen zijn opgeslagen.','Your goals are saved.','Deine Ziele sind gespeichert.'],cancel:['Annuleren','Cancel','Abbrechen'],
  doctor:['Heb je van je arts een advies over drinken of bewegen? Dat gaat altijd voor.','Did your doctor give you advice on drinking or exercise? That always comes first.','Hat dir dein Arzt etwas zum Trinken oder Bewegen geraten? Das geht immer vor.'],
  gp:['Slaap je al langer dan drie weken slecht? Bespreek het met je huisarts.','Sleeping badly for more than three weeks? Talk to your GP.','Schläfst du seit mehr als drei Wochen schlecht? Sprich mit deinem Hausarzt.'],
  dayQ:['Hoe ziet je dag eruit?','What does your day look like?','Wie sieht dein Tag aus?'],
  dayWhy:['Zo passen je stappen bij jouw dag.','So your step goal fits your day.','So passt dein Schrittziel zu deinem Tag.'],
  days:{zittend:[['Ik zit veel','Kantoor, studie of auto'],['I sit a lot','Office, study or car'],['Ich sitze viel','Büro, Studium oder Auto']],
   staand:[['Ik ben veel op de been','Winkel, zorg of horeca'],['I am on my feet a lot','Shop, care or catering'],['Ich bin viel auf den Beinen','Laden, Pflege oder Gastronomie']],
   zwaar:[['Ik doe zwaar werk','Bouw, tillen of sjouwen'],['I do heavy work','Building, lifting or carrying'],['Ich arbeite körperlich schwer','Bau, Heben oder Tragen']]},
  sleepQ:['Hoe slaap je meestal?','How do you usually sleep?','Wie schläfst du meistens?'],
  sleepWhy:['Van slaap word je sterker. Met je antwoorden krijg je een slaapdoel en past je schema bij hoe uitgerust je bent.','Sleep makes you stronger. Your answers give you a sleep goal and a plan that fits how rested you are.','Schlaf macht dich stärker. Mit deinen Antworten bekommst du ein Schlafziel und einen Plan, der zu deiner Erholung passt.'],
  bedQ:['Ik ga naar bed om','I go to bed at','Ich gehe ins Bett um'],upQ:['Ik sta op om','I get up at','Ich stehe auf um'],
  sleeps:{goed:['Goed','Well','Gut'],matig:['Matig','So-so','Mittel'],slecht:['Slecht','Badly','Schlecht']},
  timesOdd:['Kloppen deze tijden? Vul in hoe laat je naar bed gaat en hoe laat je opstaat.','Are these times right? Fill in when you go to bed and when you get up.','Stimmen diese Zeiten? Trag ein, wann du ins Bett gehst und wann du aufstehst.'],
  dayL:['Mijn dag','My day','Mein Tag'],sleepL:['Mijn slaap','My sleep','Mein Schlaf'],
  lineSleep:['{b} naar bed, {u} op, slaapt {s}','to bed {b}, up {u}, sleeps {s}','ins Bett {b}, auf {u}, schläft {s}'],
  minder:['Minder','Less','Weniger'],meer:['Meer','More','Mehr'],kort:[['stappen','steps','Schritte'],['liter water','litres of water','Liter Wasser'],['slaap','sleep','Schlaf']]};
 const f=(v,l,vars={})=>{let s=v[l]??v[0];for(const [a,b] of Object.entries(vars))s=s.split('{'+a+'}').join(String(b));return s;};
 // [label, value] pairs; with van the change is shown ("7.000 → 7.500").
 function regels(g,l,van=null){
  const ch=(k,fmt)=>van&&van[k]!=null&&van[k]!==g[k]?fmt(van[k])+' → '+fmt(g[k]):fmt(g[k]);
  const out=[];
  if(!van||van.steps!==g.steps)out.push(['voet',T.steps[l],f(T.stepsV,l,{n:ch('steps',x=>num(x,l))})]);
  if(!van||van.water!==g.water)out.push(['druppel',T.water[l],f(T.waterV,l,{n:ch('water',x=>lit(x,l))})]);
  if(g.sleep&&(!van||van.sleep!==g.sleep))out.push(['maan',T.sleep[l],f(T.sleepV,l,{n:ch('sleep',x=>uur(x,l))})]);
  if(g.bed&&(!van||van.bed!==g.bed))out.push(['maan',T.bed[l],ch('bed',x=>x||'—')]);
  return out;
 }
 // One line: "7.000 stappen · 2,3 liter water · 7u 30 slaap · rond 23:00 naar bed".
 const kort=(g,l)=>[num(g.steps,l)+' '+T.kort[0][l],lit(g.water,l)+' '+T.kort[1][l],g.sleep?uur(g.sleep,l)+' '+T.kort[2][l]:null,g.sleep&&g.bed?f(T.bedV,l,{t:g.bed}):null].filter(Boolean).join(' · ');
 const lijst=(c,g,van)=>c.h('div','doel-lijst',...regels(g,c.lang,van).map(([i,a,b])=>c.h('div','doel-rij',c.icon(i),c.h('span','doel-naam',a),c.h('b',null,b))));
 // Goals block (Training, the schema pop-up). Members without a sleep goal yet see it after their next schema.
 function kaart(c){const m=c.d.member,g=m?.goals;if(!g||c.isOwner||!g.sleep)return null;const {h}=c,l=c.lang;
  return h('section',{class:'kaart doelen','aria-label':T.title[l]},h('h2',{style:'font-size:18px;margin:0 0 8px'},T.title[l]),lijst(c,g),
   slechtSlapen(m.ritme)?h('p',{class:'notitie',role:'note'},T.gp[l]):null,h('a',{class:'link',href:c.K.href('herstel'),on:{click:()=>{open(c);const doc=root.document;setTimeout(()=>doc?.getElementById('doelen-kaart')?.scrollIntoView({block:'start'}),350);}}},T.edit[l]));}
 const open=c=>{const m=c.d.member,g=m.goals;c.mem('doelen').edit={water:g.water,steps:g.steps,sleep:g.sleep||450,bed:g.bed||m.ritme?.bed||'23:00'};};
 // Editor on Herstel: every member can choose their own goals.
 function bewerk(c){const m=c.d.member,g=m?.goals;if(!g)return null;const {h}=c,l=c.lang,mem=c.mem('doelen'),e=mem.edit;
  if(!e)return h('section',{class:'kaart doelen',id:'doelen-kaart','aria-label':T.title[l]},h('h2',{style:'font-size:18px;margin:0 0 8px'},T.title[l]),lijst(c,g),slechtSlapen(m.ritme)?h('p',{class:'notitie',role:'note'},T.gp[l]):null,
   h('button',{type:'button',class:'knop rand',style:'margin-top:12px',on:{click:()=>{open(c);c.rerender();}}},T.edit[l]));
  const step=(k,name,d,lo,hi,show)=>h('div',{class:'doel-kies',role:'group','aria-label':name},h('span','label',name),
   h('div','stepper',h('button',{type:'button',class:'min','aria-label':name+': '+T.minder[l],on:{click:()=>{e[k]=clamp(e[k]-d,lo,hi);c.rerender();}}},c.icon('min')),h('div',{style:'text-align:center','aria-live':'polite'},h('b',null,show(e[k]))),
    h('button',{type:'button',class:'min','aria-label':name+': '+T.meer[l],on:{click:()=>{e[k]=clamp(e[k]+d,lo,hi);c.rerender();}}},c.icon('plus'))));
  return h('section',{class:'kaart doelen',id:'doelen-kaart','aria-label':T.title[l]},h('h2',{style:'font-size:18px;margin:0 0 8px'},T.title[l]),
   step('steps',T.steps[l],500,1000,30000,x=>num(x,l)),step('water',T.water[l],250,500,5000,x=>lit(x,l)+' L'),step('sleep',T.sleep[l],15,360,600,x=>uur(x,l)),
   h('label',{class:'veldlabel',for:'doel-bed'},T.bed[l],h('input',{class:'veld',id:'doel-bed',type:'time',value:e.bed,on:{input:ev=>{e.bed=ev.target.value;}}})),
   h('p','label',T.doctor[l]),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:async ev=>{const b=ev.currentTarget;b.disabled=true;
     if(await c.member('member_goals',{water:e.water,steps:e.steps,sleep:e.sleep,bed:clock(e.bed)?e.bed:null})){mem.edit=null;c.toast(T.saved[l]);c.rerender();}else b.disabled=false;}}},T.save[l]),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.edit=null;c.rerender();}}},T.cancel[l])));}
 // ---------- The two questions (intake and the training form in the chat) ----------
 const start=r=>({bed:r?.bed||'23:00',up:r?.up||'07:00',sleep:r?.sleep||null,day:r?.day||null});
 const tijdenOk=r=>clock(r?.bed)&&clock(r?.up)&&duur(r)>=180&&duur(r)<=840;
 const slaapKlaar=r=>tijdenOk(r)&&SLAAP.includes(r.sleep),dagKlaar=r=>DAGEN.includes(r?.day);
 const uit=r=>slaapKlaar(r)&&dagKlaar(r)?{bed:r.bed,up:r.up,sleep:r.sleep,day:r.day}:null;
 const dagRegel=(r,l)=>dagKlaar(r)?T.days[r.day][l][0]:null;
 const slaapRegel=(r,l)=>slaapKlaar(r)?f(T.lineSleep,l,{b:r.bed,u:r.up,s:T.sleeps[r.sleep][l].toLowerCase()}):null;
 const dagKeuzes=(c,r)=>c.h('div','keuzes',...DAGEN.map(k=>c.h('button',{type:'button',class:'keuze','aria-pressed':String(r.day===k),on:{click:()=>{r.day=k;c.rerender();}}},c.h('b',null,T.days[k][c.lang][0]),c.h('span',null,T.days[k][c.lang][1]))));
 // changed(): lets the screen switch its button on or off without drawing again while a time is typed.
 function slaapVelden(c,r,id,changed=()=>{}){
  const {h}=c,l=c.lang,odd=h('p',{class:'notitie',role:'alert'},T.timesOdd[l]);odd.hidden=tijdenOk(r);
  const time=(k,label)=>h('label',{class:'veldlabel',for:id+'-'+k,style:'flex:1;min-width:0'},label,h('input',{class:'veld',type:'time',id:id+'-'+k,value:r[k],on:{input:ev=>{r[k]=ev.target.value;odd.hidden=tijdenOk(r);changed();}}}));
  return [h('div',{class:'rijtje',style:'gap:10px'},time('bed',T.bedQ[l]),time('up',T.upQ[l])),odd,
   h('div',{class:'chips groot',role:'group','aria-label':T.sleepQ[l],style:'margin:14px 0'},...SLAAP.map(k=>h('button',{type:'button','aria-pressed':String(r.sleep===k),on:{click:()=>{r.sleep=k;c.rerender();}}},T.sleeps[k][l]))),
   r.sleep==='slecht'?h('p',{class:'notitie',role:'note'},T.gp[l]):null].filter(Boolean);
 }
 return Object.freeze({DAGEN,SLAAP,BY,RANGE,T,clock,ritmeOk,doelenOk,duur,slechtSlapen,bereken,stap,veilig,eigen,slaapMag,zonderSlaap,num,uur,kort,regels,lijst,kaart,bewerk,start,uit,dagKlaar,slaapKlaar,dagRegel,slaapRegel,dagKeuzes,slaapVelden});
});
