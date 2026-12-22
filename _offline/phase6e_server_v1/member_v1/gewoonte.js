'use strict';
// member_v1: Gewoonte van de week (Youri 2026-12-22, spec 2026-12-22-youri-ai-online-coach-design.md punt 6).
// One habit at a time (water, steps, sleep or protein with every meal), ticked daily on Vandaag.
// A "week" is 7 days from the day the habit was chosen; 7/7 earns the badge (achieve_v1 'habit-7').
// Water and steps tick themselves when the logged amount reaches the habit target.
// Pure parts (check/apply/view/suggest) are used by member_v1/store.cjs and service.cjs; card() is the Vandaag card.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberHabit=api;})(globalThis,()=>{
 const KINDS=Object.freeze({water:{targets:[1500,2000,2500,3000],def:2000,icon:'druppel'},steps:{targets:[6000,8000,10000,12000],def:8000,icon:'voet'},
  sleep:{targets:[7,7.5,8],def:7,icon:'maan'},protein:{targets:[null],def:null,icon:'appel'}});
 const KEEP=60,DAY=86400000;
 const T={
  title:['Gewoonte van de week','Habit of the week','Gewohnheit der Woche'],
  lead:['Kies één ding en hou het 7 dagen vol. Klein beginnen werkt het best.','Pick one thing and keep it up for 7 days. Starting small works best.','Wähle eine Sache und halte sie 7 Tage durch. Klein anfangen klappt am besten.'],
  suggest:['Youri AI stelt voor','Youri AI suggests','Youri AI schlägt vor'],take:['Kies deze','Choose this','Diese wählen'],own:['Zelf kiezen','Choose myself','Selbst wählen'],
  start:['Starten','Start','Starten'],change:['Andere gewoonte','Change habit','Andere Gewohnheit'],stop:['Stoppen','Stop','Beenden'],
  doneToday:['Vandaag gedaan','Done today','Heute erledigt'],undo:['Toch niet gedaan','Not done after all','Doch nicht erledigt'],
  auto:['Automatisch afgevinkt: je hebt het gelogd.','Ticked automatically: you logged it.','Automatisch abgehakt: du hast es eingetragen.'],
  autoHint:['Vinkt vanzelf af als je het logt bij Herstel.','Ticks itself when you log it under Recovery.','Hakt sich selbst ab, wenn du es unter Erholung einträgst.'],
  count:['{n} van 7 dagen','{n} of 7 days','{n} von 7 Tagen'],streak:['Reeks: {n} dagen op rij','Streak: {n} days in a row','Serie: {n} Tage am Stück'],
  streak1:['Reeks: 1 dag','Streak: 1 day','Serie: 1 Tag'],full:['7 van 7! Je badge staat bij Voortgang.','7 of 7! Your badge is under Progress.','7 von 7! Dein Abzeichen ist unter Fortschritt.'],
  whyWater:['Je drinkt de laatste dagen weinig water.','You have been drinking little water lately.','Du trinkst in letzter Zeit wenig Wasser.'],
  whySteps:['Meer stappen helpt het meest bij afvallen.','More steps help most with losing fat.','Mehr Schritte helfen am meisten beim Abnehmen.'],
  whyProtein:['Eiwit bij elke maaltijd helpt je spieren groeien.','Protein with every meal helps your muscles grow.','Eiweiß zu jeder Mahlzeit hilft deinen Muskeln zu wachsen.'],
  whySleep:['Goede slaap maakt al het andere makkelijker.','Good sleep makes everything else easier.','Guter Schlaf macht alles andere leichter.'],
  target:['Doel','Target','Ziel'],
  dayShort:['ma,di,wo,do,vr,za,zo','Mo,Tu,We,Th,Fr,Sa,Su','Mo,Di,Mi,Do,Fr,Sa,So']
 };
 const isDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const exact=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
 const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
 const diff=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
 const targetOk=(kind,t)=>Object.hasOwn(KINDS,kind)&&KINDS[kind].targets.includes(t);

 // ---- store contract (member_v1/store.cjs calls these for habit_put / habit_tick / habit_clear) ----
 function check(m){
  if(!m||typeof m!=='object')return false;
  if(m.op==='habit_put')return exact(m,['op','record'])&&exact(m.record,['kind','target','start','by'])&&targetOk(m.record.kind,m.record.target)&&isDay(m.record.start)&&['lid','ai'].includes(m.record.by);
  if(m.op==='habit_tick')return exact(m,['op','day','done'])&&isDay(m.day)&&typeof m.done==='boolean';
  if(m.op==='habit_clear')return exact(m,['op']);
  return false;
 }
 function apply(s,m){
  if(m.op==='habit_put'){s.habit={...m.record,done:[]};return;}
  if(m.op==='habit_clear'){delete s.habit;return;}
  if(!s.habit)throw Error('store_conflict');
  const set=new Set(s.habit.done||[]);if(m.done)set.add(m.day);else set.delete(m.day);
  s.habit.done=[...set].sort().slice(-KEEP);
 }

 // ---- reading ----
 function dayState(doc,h,d){
  const v=h.kind==='water'?doc.water?.[d]:h.kind==='steps'?doc.steps?.[d]:undefined;
  const auto=typeof v==='number'&&h.target!==null&&v>=h.target;
  return {done:auto||(h.done||[]).includes(d),auto};
 }
 function weekStart(h,today){const n=Math.max(0,Math.floor(diff(h.start,today)/7));return addDays(h.start,n*7);}
 function view(doc,today){
  const h=doc?.habit;if(!h||!Object.hasOwn(KINDS,h.kind)||!isDay(h.start))return null;
  const ws=weekStart(h,today),days=[];
  for(let i=0;i<7;i++){const d=addDays(ws,i),st=d>today?{done:false,auto:false}:dayState(doc,h,d);days.push({day:d,...st,future:d>today});}
  let streak=0;for(let d=dayState(doc,h,today).done?today:addDays(today,-1);d>=h.start&&dayState(doc,h,d).done;d=addDays(d,-1))streak++;
  let weeksFull=0;for(let w=h.start;addDays(w,6)<=today;w=addDays(w,7)){let all=true;for(let i=0;i<7&&all;i++)all=dayState(doc,h,addDays(w,i)).done;if(all)weeksFull++;}
  const t=dayState(doc,h,today);
  return {kind:h.kind,target:h.target,start:h.start,by:h.by,today:{day:today,...t},week:{start:ws,days,count:days.filter(x=>x.done).length},streak,weeksFull};
 }
 const full=(doc,today)=>{const v=view(doc,today);return !!v&&v.week.count===7;};
 // Youri AI's suggestion: from the member's own numbers of the last 7 days and their goal (rules, no AI call).
 function suggest(doc,today){
  const avg=map=>{const v=Object.entries(map||{}).filter(([d])=>d<=today&&d>addDays(today,-7)).map(([,x])=>x);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
  const goal=doc?.intake?.goal,water=avg(doc?.water),steps=avg(doc?.steps);
  if(goal==='spieren'||goal==='sterker')return {kind:'protein',target:null,why:'protein'};
  if(goal==='afvallen'&&(steps===null||steps<7000))return {kind:'steps',target:8000,why:'steps'};
  if(water!==null&&water<1500)return {kind:'water',target:2000,why:'water'};
  if(steps!==null&&steps<6000)return {kind:'steps',target:8000,why:'steps'};
  return {kind:'sleep',target:7,why:'sleep'};
 }
 const num=(l,n)=>l===1?n.toLocaleString('en-US'):String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
 const dec=(l,n)=>l===1?String(n):String(n).replace('.',',');
 function label(l,{kind,target}){
  if(kind==='water')return [`${dec(0,target/1000)} L water per dag`,`${dec(1,target/1000)} L of water a day`,`${dec(2,target/1000)} L Wasser pro Tag`][l];
  if(kind==='steps')return [`${num(0,target)} stappen per dag`,`${num(1,target)} steps a day`,`${num(2,target)} Schritte pro Tag`][l];
  if(kind==='sleep')return [`${dec(0,target)} uur slaap per nacht`,`${dec(1,target)} hours of sleep a night`,`${dec(2,target)} Stunden Schlaf pro Nacht`][l];
  return ['Eiwit bij elke maaltijd','Protein with every meal','Eiweiß bei jeder Mahlzeit'][l];
 }
 const say=(l,k,n)=>T[k][l].replace('{n}',String(n));

 // ---- Vandaag card (browser) ----
 function card(c){
  const {h}=c,l=c.lang,m=c.d.member;if(!m)return null;
  const v=m.habit,mem=c.mem('gewoonte');
  const box=h('section',{class:'kaart gewoonte','aria-label':T.title[l]});
  if(!v||mem.pick){
   const s=m.habitSuggest||{kind:'sleep',target:7,why:'sleep'};
   box.append(h('p','label',T.title[l]),h('p',{style:'margin-top:4px'},T.lead[l]));
   const set=(kind,target,by)=>{mem.pick=false;c.member('member_habit_set',{kind,target,by});};
   box.append(h('div',{class:'gewoonte-voorstel'},h('p','label',c.icon('ster'),' '+T.suggest[l]),h('p',{style:'font-weight:700'},label(l,s)),
    h('p','label',T['why'+s.why.charAt(0).toUpperCase()+s.why.slice(1)][l]),
    h('button',{type:'button',class:'knop vol',style:'margin-top:8px',on:{click:()=>set(s.kind,s.target,'ai')}},T.take[l])));
   const own=mem.own||(mem.own={kind:null,target:null});
   box.append(h('p',{class:'label',style:'margin-top:12px'},T.own[l]),
    h('div','chips',...Object.keys(KINDS).map(k=>h('button',{type:'button','aria-pressed':String(own.kind===k),on:{click:()=>{own.kind=k;own.target=KINDS[k].def;c.rerender();}}},c.icon(KINDS[k].icon),' '+label(l,{kind:k,target:KINDS[k].def}).replace(/ per .*| a .*| pro .*/,'')))));
   if(own.kind){
    if(KINDS[own.kind].targets.length>1)box.append(h('div',{class:'chips',style:'margin-top:8px','aria-label':T.target[l]},...KINDS[own.kind].targets.map(x=>h('button',{type:'button','aria-pressed':String(own.target===x),on:{click:()=>{own.target=x;c.rerender();}}},label(l,{kind:own.kind,target:x})))));
    box.append(h('button',{type:'button',class:'knop rand',style:'margin-top:8px',on:{click:()=>set(own.kind,own.target,'lid')}},T.start[l]+': '+label(l,own)));
   }
   if(v)box.append(h('button',{type:'button',class:'link',on:{click:()=>{mem.pick=false;c.rerender();}}},c.K?.W?.cancel?.[l]||'Annuleren'));
   return box;
  }
  const names=T.dayShort[l].split(',');
  box.append(h('div','rij',h('p','label',T.title[l]),h('span','label',say(l,'count',v.week.count))),
   h('h2',{style:'margin:4px 0 8px'},c.icon(KINDS[v.kind].icon),' '+label(l,v)),
   h('ol',{class:'gewoonte-week','aria-label':say(l,'count',v.week.count)},...v.week.days.map(x=>{const wd=(new Date(x.day+'T00:00:00Z').getUTCDay()+6)%7;
    return h('li',{class:x.done?'ja':x.future?'later':'nee',title:x.day},h('span',null,names[wd]),x.done?c.icon('vink'):h('i'));})));
  if(v.week.count===7)box.append(h('p',{class:'gewoonte-vol',role:'status'},T.full[l]));
  else if(v.streak>0)box.append(h('p','label',v.streak===1?T.streak1[l]:say(l,'streak',v.streak)));
  const day=v.today.day;
  if(v.today.auto)box.append(h('p',{class:'label',style:'margin-top:6px'},c.icon('vink'),' '+T.auto[l]));
  else box.append(h('button',{type:'button',class:'knop '+(v.today.done?'rand':'vol'),style:'margin-top:10px','aria-pressed':String(v.today.done),
   on:{click:()=>c.member('member_habit_tick',{day,done:!v.today.done})}},c.icon('vink'),v.today.done?T.undo[l]:T.doneToday[l]),
   ...(v.kind==='water'||v.kind==='steps'?[h('p',{class:'label',style:'margin-top:6px'},T.autoHint[l])]:[])); // no 'null' text node
  const why={protein:'eiwit',sleep:'rust',steps:'stappen'}[v.kind],u=why&&globalThis.FMZMemberUitleg?.link(c,why);if(u)box.append(u);
  box.append(h('div',{class:'rijtje',style:'gap:12px;margin-top:6px'},h('button',{type:'button',class:'link',on:{click:()=>{mem.pick=true;c.rerender();}}},T.change[l]),
   h('button',{type:'button',class:'link',on:{click:()=>c.member('member_habit_clear',{})}},T.stop[l])));
  return box;
 }
 return Object.freeze({KINDS,T,check,apply,view,full,suggest,label,card,addDays});
});
