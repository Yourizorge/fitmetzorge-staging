'use strict';
// member_v1: records (PR's). The server keeps them in the member document (progress: lifts, prs, count;
// see store.cjs). This file shows them: one pop-up after a finished training with its new records, the Records tab in
// Voortgang (per exercise: best now, start, growth) and the record badges (one per record + milestones).
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberRecords=api;})(globalThis,root=>{
 const T={
  title:['Nieuw record!','New record!','Neuer Rekord!'],titleN:['{n} nieuwe records!','{n} new records!','{n} neue Rekorde!'],
  est:['geschat max','est. max','geschätzt max'],
  before:['Vorige beste','Previous best','Bisher bestes'],
  ok:['Top, door!','Great, keep going!','Super, weiter!'],
  see:['Bekijk je records','See your records','Deine Rekorde'],
  badge:['Nieuwe badge','New badge','Neues Abzeichen'],
  tab:['Records','Records','Rekorde'],
  none:['Nog geen records. Vink sets af bij je training: zodra je zwaarder tilt of meer herhalingen doet dan ooit, zie je hier je record.','No records yet. Tick off sets in your training: as soon as you lift heavier or do more reps than ever, your record shows here.','Noch keine Rekorde. Hake Sätze im Training ab: sobald du schwerer hebst oder mehr Wiederholungen schaffst als je, siehst du hier deinen Rekord.'],
  best:['Beste','Best','Bestes'],start:['Start','Start','Start'],n:['{n} records','{n} records','{n} Rekorde'],n1:['1 record','1 record','1 Rekord'],
  sinceStart:['sinds je start','since you started','seit deinem Start'],
  badges:['Recordbadges','Record badges','Rekord-Abzeichen'],
  latest:['Je records','Your records','Deine Rekorde'],
  all:['Alle {n} records tonen','Show all {n} records','Alle {n} Rekorde zeigen'],
  ms:{'pr-1':['Eerste record','First record','Erster Rekord'],'pr-5':['5 records','5 records','5 Rekorde'],'pr-10':['10 records','10 records','10 Rekorde'],
   'pr-25':['25 records','25 records','25 Rekorde'],'pr-50':['50 records','50 records','50 Rekorde'],'pr-100':['100 records','100 records','100 Rekorde'],
   'kg-10':['+10 kg sterker','+10 kg stronger','+10 kg stärker'],'kg-25':['+25 kg sterker','+25 kg stronger','+25 kg stärker']},
  open:['nog {n}','{n} to go','noch {n}'],reps:['herh.','reps','Wdh.'],sec:['sec','sec','Sek.'],
  done:['Training klaar!','Workout done!','Training geschafft!'],
  noRecord:['Geen nieuw record deze keer. Je sets staan bij Voortgang; volgende keer probeer je er één herhaling bij.','No new record this time. Your sets are in Progress; next time try one more rep.','Diesmal kein neuer Rekord. Deine Sätze stehen unter Fortschritt; versuch nächstes Mal eine Wiederholung mehr.'],
  set1:['set','set','Satz'],setsN:['sets','sets','Sätze'],volume:['kg volume','kg volume','kg Volumen'],repsTotal:['herhalingen','reps','Wiederholungen'],
  ex1:['oefening','exercise','Übung'],exN:['oefeningen','exercises','Übungen'],
  // Testronde 3 (Fleur, Mo): the very first sets of an exercise are a start record, shown positively ("Geen nieuw record" was wrong).
  startTitle:['Je eerste records staan!','Your first records are set!','Deine ersten Rekorde stehen!'],startTitle1:['Je eerste record staat!','Your first record is set!','Dein erster Rekord steht!'],
  startText:['Dit is je startpunt. Volgende keer probeer je er één herhaling of een beetje gewicht bij te doen.','This is your starting point. Next time, try one more rep or a little more weight.','Das ist dein Startpunkt. Versuch nächstes Mal eine Wiederholung oder etwas mehr Gewicht.'],
  startPill:['Startrecord','Start record','Startrekord']
 };
 const tx=(lang,v)=>v[lang]??v[0];
 const kilo=(lang,x)=>String(Math.round(x*1000)/1000).replace('.',lang===1?'.':','); // lifted weight: 31,25 stays 31,25
 const dec=(lang,x)=>String(Math.round(x*10)/10).replace('.',lang===1?'.':',');
 const PR_GOALS=[1,5,10,25,50,100],KG_GOALS=[10,25];
 // An exercise you hold (plank) is in seconds (member_v1/oefening.js timed, testronde 4).
 const held=ex=>!!ex&&!!root.FMZMemberOefening?.timed?.(ex);
 // What grew in this record: kg more, or reps more at the same weight (or without weight).
 // A record on estimated max (Epley) with a lighter weight shows how much the estimated max grew.
 const e1=x=>x.load*(1+x.reps/30);
 function gain(lang,p){
  if(p.load&&p.prev&&!p.prev.load)return '+'+kilo(lang,p.load)+' kg'; // first time with weight
  if(p.load&&p.prev?.load&&p.load>p.prev.load)return '+'+kilo(lang,p.load-p.prev.load)+' kg';
  if(p.load&&p.prev?.load&&p.load<p.prev.load&&!held(p.exercise))return '+'+dec(lang,e1(p)-e1(p.prev))+' kg '+T.est[lang];
  return '+'+(p.reps-(p.prev?.reps||0))+' '+(held(p.exercise)?T.sec[lang]:T.reps[lang]);
 }
 const heaviest=l=>l.top||l.best;
 const growth=l=>heaviest(l)?.load!=null&&l.first?.load!=null?Math.max(0,heaviest(l).load-l.first.load):0;
 const most=pg=>Math.max(0,...Object.values(pg?.lifts||{}).map(growth));
 // Several record sets of one exercise on one day are one record: the last (best) set, against the best before that day.
 function perDay(prs){
  const out=new Map();
  for(const p of prs||[]){const k=p.exercise+'|'+p.day,o=out.get(k);out.set(k,o?{...p,prev:o.prev}:p);}
  return [...out.values()];
 }
 const latest=pg=>perDay(pg?.prs);
 // Testronde 4: the first sets of an exercise are its start record ("Je eerste record staat!"), so they count too: one start
 // record per exercise plus the records after it. Same total as the server (member_v1/store.cjs recordTotal, Youri AI).
 const total=pg=>Math.max(0,pg?.count||0)+Object.keys(pg?.lifts||{}).length;
 // Start records and records together for the badge list, oldest first.
 const starts=pg=>Object.entries(pg?.lifts||{}).filter(([,l])=>l?.first).map(([exercise,l])=>({exercise,day:l.first.day,load:l.first.load,reps:l.first.reps,start:true}));
 // The records of one finished training (workout id = key prefix) and the progress before it (for new badges).
 // firsts: exercises done for the very first time in this training (their start record), when exercises (slugs) are given.
 function session(pg,day,workout,keys=null,exercises=null){
  const list=perDay((pg?.prs||[]).filter(p=>p.day===day&&(String(p.key).startsWith(workout+':')||!!keys?.has?.(p.key))));
  const lifts={...(pg?.lifts||{})};
  for(const p of list)if(lifts[p.exercise])lifts[p.exercise]={...lifts[p.exercise],best:p.prev,top:p.prev};
  const firsts=Object.entries(pg?.lifts||{}).filter(([ex,l])=>l?.first?.day===day&&l.best&&!!exercises?.has?.(ex)&&!list.some(p=>p.exercise===ex))
   .map(([exercise,l])=>({exercise,load:l.best.load,reps:l.best.reps,day}));
  for(const f of firsts)delete lifts[f.exercise];
  return {list,firsts,before:{...(pg||{}),count:Math.max(0,(pg?.count||0)-list.length),lifts}};
 }
 function milestones(pg){
  const n=total(pg),kg=Math.round(most(pg)*10)/10;
  return [...PR_GOALS.map(g=>({id:'pr-'+g,kind:'pr',goal:g,now:Math.min(n,g),earned:n>=g})),...KG_GOALS.map(g=>({id:'kg-'+g,kind:'kg',goal:g,now:Math.min(kg,g),earned:kg>=g}))];
 }
 const unlocked=(before,after)=>{const was=new Set(milestones(before).filter(x=>x.earned).map(x=>x.id));return milestones(after).filter(x=>x.earned&&!was.has(x.id));};
 function rows(pg){
  const prs=latest(pg);
  return Object.entries(pg?.lifts||{}).map(([exercise,l])=>({exercise,best:l.best,first:l.first,records:prs.filter(p=>p.exercise===exercise).length,
   kg:Math.round(growth(l)*1000)/1000}))
   .sort((a,b)=>b.records-a.records||b.kg-a.kg||a.exercise.localeCompare(b.exercise));
 }
 // Names: the exercise library in the member's language (oefeningen_v1/naam.js) if loaded, else the slug made readable.
 const exName=(lang,slug)=>{const own=String(slug).replace(/[-_]+/g,' ').replace(/^./,x=>x.toUpperCase());
  if(root.FMZOefNaam)return root.FMZOefNaam.naam(slug,lang,own);const n=root.FMZOefNames?.[slug];return n?n[0]:own;};
 const setText=(lang,s,ex=s?.exercise)=>s.load!==null&&s.load!==undefined?kilo(lang,s.load)+' kg × '+s.reps+(held(ex)?' '+T.sec[lang]:''):s.reps+' '+(held(ex)?T.sec[lang]:T.reps[lang]);

 let pending=null;
 // ui.js: after "Training afronden" one summary of that training (testklanten 2026-12-22: only a toast came when there was
 // no new record): sets, volume (kg × reps) and the new records of that training (session().list), with the badges.
 function trigger(list,before,after,stats=null,firsts=[]){const l=(Array.isArray(list)?list:[list]).filter(Boolean),f=(firsts||[]).filter(Boolean);
  const st=stats&&Number.isSafeInteger(stats.sets)&&stats.sets>0?stats:null;
  if(l.length||st||f.length)pending={list:l,firsts:f,badges:l.length||f.length?unlocked(before,after):[],stats:st};}
 const open=()=>!!pending;
 // The numbers of one workout as the screens see it (K.workouts): ticked sets, kg × reps and reps.
 function stats(w){
  let sets=0,volume=0,reps=0;
  for(const e of w?.exercises||[])for(const r of e.sets||[]){const a=r.actual||{};if(a.reps===null&&a.load===null||a.reps===undefined&&a.load===undefined)continue;
   sets++;reps+=a.reps||0;if(!held(e.exercise))volume+=(a.load||0)*(a.reps||0);}
  return {sets,reps,volume:Math.round(volume*10)/10,exercises:(w?.exercises||[]).filter(e=>(e.sets||[]).some(r=>r.actual&&(r.actual.reps!==null||r.actual.load!==null))).length};
 }
 const thousands=(lang,n)=>{const s=String(Math.round(n));return s.replace(/\B(?=(\d{3})+(?!\d))/g,lang===1?',':'.');};
 function statLine(c,st){
  const {h}=c,L=c.lang,cell=(v,k)=>h('li',null,h('b',null,v),h('span','label',tx(L,T[k])));
  return h('ul',{class:'rec-stats'},cell(String(st.sets),st.sets===1?'set1':'setsN'),st.volume>0?cell(thousands(L,st.volume),'volume'):cell(String(st.reps),'repsTotal'),
   cell(String(st.exercises),st.exercises===1?'ex1':'exN'));
 }
 function medal(c,id,kind,top,earned=true){
  const {h}=c,K=root.FMZMemberKit;
  return h('span','rozet',(()=>{const f=h('span','medaille');if(K)f.innerHTML=K.mini(kind==='kg'||id==='pr-100'?'cheer':'lift');f.append(h('b',null,top));return f;})(),earned?h('span',{class:'vonk','aria-hidden':'true'}):null);
 }
 function layer(c){
  if(!pending)return null;
  const {h}=c,L=c.lang,{list,badges,stats:st}=pending,firsts=pending.firsts||[],pr=list[0],many=list.length>1,start=!pr&&firsts.length>0;
  const close=go=>{pending=null;if(go){c.mem('voortgang').tab='strength';c.go('voortgang');}else c.rerender();};
  return h('div',{class:'rondleiding-scherm cadeau-scherm record-scherm'},h('div',{class:'rondleiding welkom record-pop',role:'dialog','aria-modal':'true','aria-labelledby':'rec-titel'},
   h('ul',{class:'badges record-groot',role:'presentation'},h('li',{class:'badge k-pr ja'},medal(c,'pr',pr||start?'pr':'kg',pr?gain(L,pr):'✓'))),
   h('h2',{id:'rec-titel'},start?tx(L,firsts.length===1?T.startTitle1:T.startTitle):!pr?tx(L,T.done):many?tx(L,T.titleN).replace('{n}',list.length):tx(L,T.title)),
   st?statLine(c,st):null,
   ...(start?[h('ul',{class:'rec-lijst'},...firsts.map(p=>h('li',null,h('b',null,exName(L,p.exercise)),' ',setText(L,p)))),h('p',{class:'label'},tx(L,T.startText))]
    :!pr?[h('p',{class:'label'},tx(L,T.noRecord))]:many?[h('ul',{class:'rec-lijst'},...list.map(p=>h('li',null,h('b',null,exName(L,p.exercise)),' ',setText(L,p),' ',h('span','label','('+gain(L,p)+')'))))]
    :[h('p',{class:'rec-oef'},exName(L,pr.exercise)),h('p',{class:'rec-set'},setText(L,pr)),h('p',{class:'label'},tx(L,T.before)+': '+setText(L,pr.prev,pr.exercise))]),
   ...badges.map(b=>h('p',{class:'rec-badge'},tx(L,T.badge)+': '+tx(L,T.ms[b.id]))),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>close(false)}},tx(L,T.ok)),
    h('button',{type:'button',class:'knop rand',on:{click:()=>close(true)}},tx(L,T.see)))));
 }
 // Voortgang → Records: per exercise best now, start and growth.
 function tab(c,pg,{card,shortDate}){
  const {h}=c,L=c.lang,list=rows(pg);
  if(!list.length)return [card(c,'',h('p','leeg',tx(L,T.none)))];
  return [card(c,'',...list.map(r=>h('div',{class:'meting record-rij'},
   h('div',null,h('b',null,exName(L,r.exercise)),
    h('span',{class:'label'},tx(L,T.start)+': '+setText(L,r.first,r.exercise)+' · '+shortDate(r.first.day,L))),
   h('div',{class:'rec-rechts'},h('b',null,setText(L,r.best,r.exercise)),
    r.kg>0?h('span',{class:'pil groei'},'+'+kilo(L,r.kg)+' kg'):r.records?h('span',{class:'pil groei'},tx(L,r.records===1?T.n1:T.n).replace('{n}',r.records)):h('span',{class:'pil groei'},tx(L,T.startPill))))))];
 }
 // The record badges: milestones (with progress rings) and one badge per record, newest first.
 function badgeCard(c,pg,{card}){
  const {h}=c,L=c.lang,mem=c.mem('records'),prs=[...starts(pg),...latest(pg)].sort((a,b)=>String(a.day).localeCompare(String(b.day))).reverse(),show=mem.all?prs:prs.slice(0,6);
  const ms=milestones(pg);
  return card(c,'',h('div',{class:'rij',style:'align-items:baseline'},h('p',{class:'vraag',style:'margin:0'},tx(L,T.badges)),h('span','label',tx(L,total(pg)===1?T.n1:T.n).replace('{n}',String(total(pg))))),
   h('ul',{class:'badges',role:'list'},...ms.map((b,i)=>h('li',{class:'badge k-'+b.kind+' n-'+b.id+(b.earned?' ja':''),style:'--p:'+Math.round(b.now/b.goal*100)+';--i:'+i,
     'aria-label':tx(L,T.ms[b.id])},medal(c,b.id,b.kind,b.kind==='kg'?'+'+b.goal:String(b.goal),b.earned),h('b','naam',tx(L,T.ms[b.id])),
     h('span','label',b.earned?'✓':tx(L,T.open).replace('{n}',b.kind==='kg'?dec(L,b.goal-b.now)+' kg':String(b.goal-b.now)))))),
   prs.length?h('p',{class:'vraag',style:'margin:18px 0 0'},tx(L,T.latest)):null,
   prs.length?h('ul',{class:'badges record-lijst',role:'list'},...show.map((p,i)=>h('li',{class:'badge k-pr ja',style:'--i:'+i,'aria-label':exName(L,p.exercise)+' '+setText(L,p)},
    medal(c,'pr','pr',p.start?'✓':gain(L,p)),h('b',{class:'naam'},exName(L,p.exercise)),h('span','label',p.start?tx(L,T.startPill)+' · '+setText(L,p):setText(L,p))))):null,
   prs.length>6&&!mem.all?h('button',{type:'button',class:'link',on:{click:()=>{mem.all=true;c.rerender();}}},tx(L,T.all).replace('{n}',prs.length)):null);
 }
 return Object.freeze({setText,gain,total,milestones,unlocked,rows,latest,session,trigger,open,stats,layer,tab,badgeCard,exName});
});
