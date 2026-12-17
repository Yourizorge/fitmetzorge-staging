'use strict';
// coach_v1 fase 10: Youri AI-inbox for the trainer (LOCAL test version). Fixed rules over the
// consent-checked dossier facts of one PT client; no language model, no network. Every item has
// the numbers behind it ("why") and a proposal the trainer edits and approves. Nothing here is
// ever returned by a member operation.
// Spec: docs/superpowers/specs/2026-12-18-fase10-youri-ai-inbox-design.md
const R=require('./rules.cjs'),Spar=require('./spar.cjs');
const LIMITS=Object.freeze({idle:7,ending:14,noShows:2,sleepMin:420,score:5,minPoints:3,checkin:14,planDays:42,judgeDays:28,praise:4});
const PRIORITY=Object.freeze(['health','ending','idle','noshow','recovery','fewer','food','plan','checkin','photos','praise']);
const num=x=>String(Math.round(x*10)/10).replace('.',',');
const avg=(l,k)=>l.reduce((a,x)=>a+x[k],0)/l.length;
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const clip=(s,max)=>s.length<=max?s:s.slice(0,max-1)+'…';
const withNote=(p,text)=>({...p,note:clip(text+(p.note?' '+p.note:''),500)});
const mapSets=(p,f)=>({...structuredClone(p),training:{days:p.training.days.map(d=>({...d,exercises:d.exercises.map(e=>({...e,sets:f(e.sets)}))}))}});

// Plan helpers: always return a plan that passes R.planOk when the input did.
const deload=p=>withNote(mapSets(p,s=>Math.max(1,s-1)),'Lichtere week: 1 set minder per oefening, zelfde gewicht.');
const nextBlock=p=>withNote(mapSets(p,s=>s<4?s+1:s),'Nieuw blok: 1 set erbij tot 4 sets, en probeer 1 herhaling of 2,5 kg meer.');
const fewerDays=(p,n)=>withNote({...structuredClone(p),training:{days:p.training.days.slice(0,Math.max(1,n))}},`Schema met ${Math.max(1,n)} trainingsdagen per week.`);
const empty=()=>({training:{days:[]},nutrition:{kcal:null,protein:null,meals:[]},note:''});

const msg=(first,text)=>({type:'message',label:'Bericht aan '+first,text:clip(text,400)});
const planP=plan=>({type:'plan',label:'Concept in de schema-bouwer',plan});

// c: facts of one consented, active PT client (see the plan, Task 1).
function signals(c){
 const out=[],add=(kind,key,title,why,proposal)=>out.push({key:`${kind}-${c.member}-${key}`,member:c.member,name:c.name,kind,priority:PRIORITY.indexOf(kind)+1,title:`${c.name}: ${title}`,why,proposal});
 const f=c.first,since=c.sinceDay?R.daysBetween(c.sinceDay,c.today):0,pub=c.published;
 if(c.health)add('health',c.week,'blessure of ziekte gemeld',['Blessure of ziekte gemeld in de app.'],
  msg(f,`Hoi ${f}, ik zag dat je een blessure of ziekte hebt gemeld. Hoe gaat het nu? Laat het checken door je huisarts of fysio. Tot je pijnvrij bent passen we je training samen aan.`));
 if(c.endsDay){const n=R.daysBetween(c.today,c.endsDay);
  if(n>=0&&n<=LIMITS.ending&&!c.evalPlanned){const d=addDays(c.today,3)<c.endsDay?addDays(c.today,3):c.endsDay;
   add('ending',c.endsDay,'Personal Coaching stopt binnenkort',[`PT stopt op ${R.dateText(c.endsDay)} (${n===0?'vandaag':n===1?'morgen':'over '+n+' dagen'}).`],
    {type:'agenda',label:'Evaluatiegesprek inplannen',agenda:{member:c.member,type:'Evaluatiegesprek',date:d}});}}
 if(c.lastDay){const n=R.daysBetween(c.lastDay,c.today);
  if(n>=LIMITS.idle)add('idle',c.lastDay,`${n} dagen niet getraind`,[`Laatste training: ${R.dateText(c.lastDay)} (${n} dagen geleden).`],
   msg(f,`Hoi ${f}, ik heb je ${n} dagen niet zien trainen. Alles goed? Zullen we deze week 2 korte trainingen afspreken? Laat even weten wat jou lukt.`));}
 else if(since>=LIMITS.idle)add('idle','none','nog niet getraind',[`Nog geen training afgerond sinds de start (${R.dateText(c.sinceDay)}).`],
  msg(f,`Hoi ${f}, hoe gaat het met de start? Ik zie nog geen training in de app. Zullen we samen je eerste training inplannen?`));
 if(c.noShows>=LIMITS.noShows)add('noshow',c.today.slice(0,7)+'-'+c.noShows,`${c.noShows} keer niet gekomen`,[`Deze maand ${c.noShows} keer niet gekomen op een afspraak.`],
  msg(f,`Hoi ${f}, ik heb je de laatste afspraken gemist. Past het tijdstip nog? Laat weten welke momenten voor jou beter werken, dan plannen we opnieuw.`));
 const sl=c.sleep.slice(-7),sc=c.scores.slice(-7),why=[];
 if(sl.length>=LIMITS.minPoints&&avg(sl,'minutes')<LIMITS.sleepMin)why.push(`Slaap gemiddeld ${num(avg(sl,'minutes')/60)} uur per nacht (laatste ${sl.length} nachten).`);
 if(sc.length>=LIMITS.minPoints&&avg(sc,'score')<=LIMITS.score)why.push(`Herstelgevoel gemiddeld ${num(avg(sc,'score'))} van 10 (laatste ${sc.length} metingen).`);
 if(why.length)add('recovery',c.week,'herstel vraagt aandacht',why,pub?planP(deload(pub.plan)):
  msg(f,`Hoi ${f}, ik zie dat je weinig slaapt of je niet fit voelt. Houd het deze week rustig: lichter trainen en een vaste bedtijd. Hoe gaat het met je?`));
 const done=c.weeks.slice(-5,-1);
 if(pub&&since>=LIMITS.judgeDays&&done.length===4){const n=pub.plan.training.days.length,a=avg(done,'trainings');
  if(n>=3&&a<n-1)add('fewer',`v${pub.version}-${c.week}`,'traint minder dan het schema',[`Schema: ${n} dagen per week. Getraind: gemiddeld ${num(a)} keer per week (laatste 4 weken).`],
   planP(fewerDays(pub.plan,Math.max(2,Math.round(a)))));}
 const nu=c.nutrition;
 if(nu){const days=(nu.days||[]).filter(d=>d.total>0),pd=(nu.days||[]).filter(d=>d.protein!==null&&d.protein!==undefined),t=nu.target?.protein;
  const rec=days.reduce((a,d)=>a+(d.recorded||0),0),tot=days.reduce((a,d)=>a+d.total,0),w=[];
  if(days.length>=LIMITS.minPoints&&rec/tot<0.5)w.push(`Eet-dagboek: ${rec} van ${tot} onderdelen afgevinkt (laatste ${days.length} dagen).`);
  if(t&&pd.length>=LIMITS.minPoints&&avg(pd,'protein')<0.8*t)w.push(`Gemiddeld ${Math.round(avg(pd,'protein'))} g eiwit per dag, doel ${t} g.`);
  if(w.length)add('food',c.week,'voeding loopt achter',w,msg(f,`Hoi ${f}, hoe gaat het met eten? ${w.some(x=>x.includes('eiwit'))?'Je eiwit blijft wat achter: neem bij elke maaltijd een portie, zoals kwark, ei, kip of peulvruchten. ':''}Vink je maaltijden af in de app, dan kan ik je beter helpen.`));}
 const draftNewer=c.draftAt&&(!pub||c.draftAt>pub.at);
 if(!draftNewer){
  if(!pub)add('plan','none','nog geen schema',['Er staat nog geen schema voor deze klant in de app.'],planP(Spar.trainingDraft(3,empty())));
  else if(R.daysBetween(pub.at,c.today)>=LIMITS.planDays)add('plan',`v${pub.version}`,'schema is toe aan een nieuw blok',
   [`Schema versie ${pub.version} staat er sinds ${R.dateText(pub.at)} (${Math.floor(R.daysBetween(pub.at,c.today)/7)} weken).`],planP(nextBlock(pub.plan)));}
 const ref=c.lastNoteDay||c.sinceDay;
 if(ref&&R.daysBetween(ref,c.today)>=LIMITS.checkin){
  const lines=[`Check-in ${c.name} (voorbereid door Youri AI)`,
   c.lastDay?`Laatste training: ${R.dateText(c.lastDay)}.`:'Nog geen training afgerond.',
   `Streak: ${c.streak.current} weken (langste ${c.streak.best}).`,
   done.length?`Trainingen per week (laatste ${done.length} weken): ${done.map(w=>w.trainings).join(', ')}.`:null,
   sl.length?`Slaap gemiddeld ${num(avg(sl,'minutes')/60)} uur.`:null,
   sc.length?`Herstelgevoel gemiddeld ${num(avg(sc,'score'))} van 10.`:null,
   'Vragen: Hoe voel je je? Wat gaat goed? Waar loop je tegenaan? Wat is je doel voor de komende weken?'].filter(Boolean);
  add('checkin',ref,'check-in voorbereiden',[c.lastNoteDay?`Laatste notitie: ${R.dateText(c.lastNoteDay)}.`:'Nog geen notitie gemaakt.'],
   {type:'note',label:'Als notitie opslaan',text:lines.join('\n')});}
 if(c.photos&&c.photos.count>0)add('photos',c.photos.latest,c.photos.count===1?'nieuwe foto':`${c.photos.count} nieuwe foto's`,['Wacht op jouw beoordeling.'],
  {type:'open',label:'Foto’s bekijken',tab:'fotos'});
 if(c.streak.current>=LIMITS.praise&&c.streak.current%LIMITS.praise===0)add('praise',`${c.streakStart||'s'}-${c.streak.current}`,`${c.streak.current} weken op rij getraind`,
  [`Streak: ${c.streak.current} weken op rij.`],msg(f,`Top ${f}! Je traint nu ${c.streak.current} weken op rij. Daar mag je trots op zijn. Ga zo door!`));
 return out.sort((a,b)=>a.priority-b.priority);
}
module.exports=Object.freeze({LIMITS,PRIORITY,signals,deload,nextBlock,fewerDays});
