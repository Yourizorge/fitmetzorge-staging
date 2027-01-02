'use strict';
// member_v1: wensen van testklanten (2026-12-22), goedgekeurd door Youri.
//  1. Tekstgrootte (Normaal / Groot / Extra groot) in Profiel: schaalt de hele ledenapp; voorkeur per apparaat (geen gezondheidsdata).
//  2. Gemiste training opvangen: "15 minuten thuis, nu" (zonder materiaal, geen sprongen bij een knie-, heup- of rugklacht)
//     en "Gisteren gemist — vandaag inhalen?" (Inhalen schuift die training in de weergave naar vandaag; het schema blijft).
//  3. Gewicht per week: weekgemiddelde naast de dagwaarden, met tekstalternatief.
//  4. Sterker worden per oefening: geschatte max (Epley) per week en een tip voor volgende keer (niet bij pijn deze week).
//  5. Vriend uitnodigen in Profiel: de bestaande growth_v1-kaart (FMZGrowth.member), niet opnieuw gebouwd.
// Pure parts are used by store.cjs / service.cjs and the node tests; the rest builds small screen parts.
(function(root,factory){const api=factory(root.FMZMemberKit||(typeof require==='function'?require('./kit.js'):null));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberWensen=api;})(globalThis,K=>{
 const T={
  size:['Tekstgrootte','Text size','Textgröße'],sizes:[['Normaal','Groot','Extra groot'],['Normal','Large','Extra large'],['Normal','Groß','Extra groß']],
  sizeSub:['Maakt tekst en knoppen groter','Makes text and buttons bigger','Macht Text und Tasten größer'],
  homeBtn:['15 minuten thuis, nu','15 minutes at home, now','15 Minuten zu Hause, jetzt'],
  // Testronde 3: neutral, also for someone who trains at home (was "Geen tijd voor de sportschool?").
  homeBtnSub:['Korte training zonder spullen, waar je ook bent.','A short workout without equipment, wherever you are.','Kurzes Training ohne Geräte, wo immer du bist.'],
  homeTitle:['15 minuten thuis','15 minutes at home','15 Minuten zu Hause'],
  homeLead:['Zonder spullen, in je eigen tempo. Rust tussendoor als je dat nodig hebt.','No equipment, at your own pace. Rest in between when you need to.','Ohne Geräte, in deinem Tempo. Mach Pausen, wenn du sie brauchst.'],
  gentle:['Zonder sprongen: rustig voor je gewrichten.','No jumps: easy on your joints.','Ohne Sprünge: schonend für deine Gelenke.'],
  warmup:['Opwarmen','Warm-up','Aufwärmen'],circuit:['{n} rondes','{n} rounds','{n} Runden'],cooldown:['Afkoelen','Cool-down','Abwärmen'],
  restNote:['Na elke oefening 20 seconden rust, na een ronde 1 minuut.','20 seconds of rest after each exercise, 1 minute after a round.','Nach jeder Übung 20 Sekunden Pause, nach einer Runde 1 Minute.'],
  reps:['{n} keer','{n} reps','{n} Wdh.'],sec:['{n} seconden','{n} seconds','{n} Sekunden'],perSide:[' per kant',' per side',' pro Seite'],
  homeDone:['Klaar, opslaan als training','Done, save as workout','Fertig, als Training speichern'],homeSaved:['Opgeslagen als training. Goed gedaan!','Saved as a workout. Well done!','Als Training gespeichert. Gut gemacht!'],
  homeToday:['Vandaag al gedaan','Already done today','Heute schon erledigt'],
  painStop:['Doet iets pijn? Stop met die oefening.','Does something hurt? Stop that exercise.','Tut etwas weh? Hör mit dieser Übung auf.'],
  missedTitle:['Gisteren gemist — vandaag inhalen?','Missed yesterday — catch up today?','Gestern verpasst — heute nachholen?'],
  missedSub:['Dat gebeurt. Doe hem vandaag, of ga gewoon verder met je schema.','It happens. Do it today, or simply carry on with your plan.','Das passiert. Mach es heute oder mach einfach mit deinem Plan weiter.'],
  catchUp:['Inhalen','Catch up','Nachholen'],skip:['Overslaan','Skip','Überspringen'],caught:['Vandaag ingehaald','Caught up today','Heute nachgeholt'],
  dayTable:['Gewicht deze week','Weight this week','Gewicht diese Woche'],dayTableSub:['Elke maandag begint hier een nieuwe week.','A new week starts here every Monday.','Jeden Montag beginnt hier eine neue Woche.'],
  weekTable:['Gewicht per week','Weight per week','Gewicht pro Woche'],weekTableSub:['Het gemiddelde van alle dagen die je invulde.','The average of all days you filled in.','Der Durchschnitt aller Tage, die du eingetragen hast.'],
  colDay:['Dag','Day','Tag'],colWeek:['Week','Week','Woche'],colWeight:['Gewicht','Weight','Gewicht'],colAvg:['Gemiddeld','Average','Durchschnitt'],colDiff:['Verschil','Change','Differenz'],until:['t/m','to','bis'],
  moreWeeks:['Alle {n} weken bekijken','See all {n} weeks','Alle {n} Wochen ansehen'],lessWeeks:['Minder weken','Fewer weeks','Weniger Wochen'],
  weekAvg:['Weekgemiddelde','Weekly average','Wochendurchschnitt'],weekNote:['Dagwaarden schommelen, het weekgemiddelde telt.','Daily values go up and down, the weekly average is what counts.','Tageswerte schwanken, der Wochendurchschnitt zählt.'],
  weekOf:['week van','week of','Woche vom'],days:['dagwaarden','daily values','Tageswerte'],avgLine:['weekgemiddelde','weekly average','Wochendurchschnitt'],
  strength:['Sterker worden','Getting stronger','Stärker werden'],estMax:['Geschat: zoveel kun je 1 keer tillen (per week)','Estimate: what you could lift once (per week)','Schätzung: so viel könntest du 1 Mal heben (pro Woche)'],estNote:['Dit is geen gewicht om mee te trainen. Gaat het omhoog, dan word je sterker.','This is not a weight to train with. When it goes up, you are getting stronger.','Das ist kein Trainingsgewicht. Steigt es, wirst du stärker.'],
  bestKg:['Zwaarste gewicht per week','Heaviest weight per week','Schwerstes Gewicht pro Woche'],
  bestSecs:['Meeste seconden per week','Most seconds per week','Meiste Sekunden pro Woche'],
  bestReps:['Meeste herhalingen per week','Most reps per week','Meiste Wiederholungen pro Woche'],
  nextTime:['Tip voor volgende keer','Tip for next time','Tipp fürs nächste Mal'],
  tip:{up:['Volgende keer +2,5 kg','Next time +2.5 kg','Nächstes Mal +2,5 kg'],bw:['Volgende keer +1-2 herhalingen','Next time +1-2 reps','Nächstes Mal +1-2 Wiederholungen'],
   same:['Zelfde gewicht, probeer meer herhalingen','Same weight, try more reps','Gleiches Gewicht, versuch mehr Wiederholungen'],
   sameSec:['Zelfde gewicht, probeer meer seconden','Same weight, try more seconds','Gleiches Gewicht, versuch mehr Sekunden'],
   bwSec:['Volgende keer 5-10 seconden langer','Next time 5-10 seconds longer','Nächstes Mal 5-10 Sekunden länger'],bwMoreSec:['Probeer volgende keer 5 seconden langer per set','Next time try 5 seconds longer per set','Versuch nächstes Mal 5 Sekunden länger pro Satz'],
   bwMore:['Probeer volgende keer 1 herhaling meer per set','Next time try 1 more rep per set','Versuch nächstes Mal 1 Wiederholung mehr pro Satz']},
  invite:['Vriend uitnodigen','Invite a friend','Freund einladen'],inviteSub:['Jouw code en je beloning','Your code and your reward','Dein Code und deine Belohnung']
 };
 const tx=(v,lang)=>v[lang]??v[0];
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');

 // ---- 1. tekstgrootte (localStorage: alleen deze voorkeur, geen gezondheidsdata) ----
 const SIZES=Object.freeze(['normaal','groot','xgroot']),SIZE_KEY='fmz-tekstgrootte';
 function loadSize(store){try{const v=store?.getItem(SIZE_KEY);return SIZES.includes(v)?v:'normaal';}catch{return 'normaal';}}
 function saveSize(store,v){if(!SIZES.includes(v))return false;try{store?.setItem(SIZE_KEY,v);return true;}catch{return false;}}

 // ---- 2a. 15 minuten thuis ----
 // Fixed, beginner-friendly bodyweight moves from oefeningen_v1/catalog.json ("Body Only"). jump: leaves the floor.
 const HOME_ID='thuis-15',ROUNDS=2;
 const WARM=[{slug:'arm-circles',sec:30},{slug:'star-jump',sec:30,jump:true,soft:'shoulder-circles'},{slug:'standing-hip-circles',sec:30}];
 const CIRCUIT=[{slug:'bodyweight-squat',reps:10},{slug:'incline-push-up',reps:10},{slug:'butt-lift-bridge',reps:10},
  {slug:'mountain-climbers',sec:30,jump:true,soft:'standing-pelvic-tilt',softReps:10},{slug:'plank',sec:30,hold:true,soft:'dead-bug',softReps:10},{slug:'superman',reps:10}];
 const COOL=[{slug:'hamstring-stretch',sec:30},{slug:'child-s-pose',sec:30}];
 // The gentle version also has no holds (testronde 3): a plank is holding your breath for someone with high blood pressure,
 // so it becomes a slow dead bug.
 const soften=x=>x.jump||x.hold?{slug:x.soft,...(x.softReps?{reps:x.softReps}:{sec:x.sec})}:{...x};
 const plain=x=>{const {soft:_s,softReps:_r,hold:_h,...y}=x;return {...y,jump:!!x.jump};};
 function homeWorkout({gentle=false}={}){
  const f=gentle?x=>({...soften(x),jump:false}):plain;
  return {id:HOME_ID,rounds:ROUNDS,warmup:WARM.map(f),circuit:CIRCUIT.map(f),cooldown:COOL.map(f)};
 }
 // About 3 seconds a rep; 20 s rest after an exercise, 60 s after a round.
 const itemSec=x=>x.sec||(x.reps||0)*3;
 const homeSeconds=h=>[...h.warmup,...h.cooldown].reduce((a,x)=>a+itemSec(x)+15,0)+h.rounds*(h.circuit.reduce((a,x)=>a+itemSec(x)+20,0)+60);
 const HOME_SETS=CIRCUIT.length*ROUNDS; // counts as a training (growth_v1 counts 3 sets or more)
 // No jumps with a knee, hip or back complaint. Unknown injury area: the safe side. Pregnant, high blood pressure, heart or blood-pressure
 // medication, or "Blessure" in this week's check-in: also no jumps.
 const JOINT=/knie|knee|heup|hip|h(ü|u)fte|rug|back|r(ü|u)cken|wervel|spine|enkel|ankle|lies|groin/i,UPPER=/schouder|shoulder|schulter|elleboog|elbow|ellbogen|pols|wrist|handgelenk|nek|neck|nacken|arm|hand|vinger|finger/i;
 const painWeek=(sore,today)=>{if(!sore||!today||!K)return false;const from=K.addDays(today,-K.dayIndex(today));return Object.entries(sore).some(([d,v])=>d>=from&&d<=today&&v>=9);};
 function lowImpact({injury=null,health=null,sore=null,today=null}={}){
  const a=String(injury?.area||'').trim();
  if(a&&(JOINT.test(a)||!UPPER.test(a)))return true;
  // High blood pressure, heart problems or that medication: no jumps or explosive work either (browsertest nepklanten 2026-12-22: Kees got Star Jumps).
  // R7: health unknown (no consent for the health answers): the careful standard, no jumps either.
  if(health?.pregnant===true||health?.bp===true||health?.heart===true||health?.meds===true||health?.unknown===true)return true;
  return painWeek(sore,today);
 }

 // ---- 2b. gemiste training ----
 // Yesterday's planned workout, not started and not finished. Not on Monday (a new week starts), not when the plan was made today,
 // and not after "Overslaan". The view only: the schema itself is never changed.
 function missed({list,today,catchup=null,since=null}){
  if(!K||!today)return null;const i=K.dayIndex(today);if(i===0)return null;
  const w=(list||[]).find(x=>x.day===K.DAYS[i-1]);if(!w||w.finished||w.recorded>0)return null;
  if(Number.isSafeInteger(since)&&K.amsDay(since)>=K.addDays(today,-1))return null; // the schema must exist before yesterday
  if(catchup&&catchup.workout===w.id&&catchup.choice==='overslaan')return null;
  return w;
 }
 const CHOICES=Object.freeze(['inhalen','overslaan']);
 function withCatchup(list,catchup){
  if(!catchup||catchup.choice!=='inhalen'||!(list||[]).some(w=>w.id===catchup.workout))return list;
  return list.map(w=>w.id===catchup.workout?{...w,caught:true}:w);
 }

 // ---- 3. gewicht per week ----
 const r1=x=>Math.round(x*10)/10;
 function weekAverages(body){
  const m=new Map();
  for(const b of body||[]){if(typeof b?.weight!=='number'||!K.isDayLike(b.day))continue;const wk=K.addDays(b.day,-K.dayIndex(b.day));
   const o=m.get(wk)||{sum:0,n:0};o.sum+=b.weight;o.n++;m.set(wk,o);}
  return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([week,o])=>({week,value:r1(o.sum/o.n),n:o.n}));
 }
 const weekText=(weeks,lang)=>tx(T.weekAvg,lang)+': '+weeks.map(w=>tx(T.weekOf,lang)+' '+K.shortDate(w.week,lang)+' '+K.decimal(w.value,1,lang)+' kg').join(', ');

 // ---- 4. sterker worden ----
 const epley=(load,reps)=>load*(1+reps/30);
 // Best estimated max (Epley) per week (Monday) for one exercise; without weight: the most reps.
 // heavy: the heaviest weight, an estimated max would mean nothing.
 function strengthWeeks(log,slug,weeks=8,heavy=false){
  const m=new Map();
  for(const [d,e] of Object.entries(log||{})){if(!K.isDayLike(d))continue;const wk=K.addDays(d,-K.dayIndex(d));
   for(const s of Object.values(e?.sets||{})){if(!s||s.exercise!==slug||!Number.isFinite(s.reps)||s.reps<1)continue;
    const bw=!s.load,v=bw?s.reps:heavy?s.load:r1(epley(s.load,s.reps)),o=m.get(wk);
    if(!o||(o.bw&&!bw)||o.bw===bw&&v>o.value)m.set(wk,{week:wk,value:v,bw});}}
  return [...m.values()].sort((a,b)=>a.week.localeCompare(b.week)).slice(-weeks);
 }
 // The sets of the most recent session against the top of the rep range.
 function tip({sets,max,bw=false,pain=false}){
  if(pain||!Array.isArray(sets)||!sets.length||!Number.isFinite(max)||max<1)return null;
  // Without weight there is no "zelfde gewicht" (testklanten 2026-12-22): then simply one more rep.
  return sets.every(s=>Number.isFinite(s?.reps)&&s.reps>=max)?(bw?'bw':'up'):bw?'bwMore':'same';
 }
 const tipText=(k,lang,secs=false)=>{const x=k&&(secs&&T.tip[k+'Sec']||T.tip[k]);return x?tx(x,lang):'';};

 // ---- screen parts (c from member_v1/ui.js) ----
 const O=()=>globalThis.FMZMemberOefening||(typeof require==='function'?(()=>{try{return require('./oefening.js');}catch{return null;}})():null);
 const exName=(slug,lang)=>{const o=O();return o?o.name({exercise:slug},lang):slug;};
 const gentleNow=c=>!!c.d.member?.lowImpact||lowImpact({sore:c.d.member?.sore,today:c.d.member?.today});
 // Vandaag / Training: the button to the home workout.
 function homeButton(c){
  const {h}=c,L=c.lang;
  return h('a',{class:'kaart tegel thuis-knop',href:K.href('thuis')},h('div','rijtje',h('span','ico',c.icon('huis')),
   h('div',{style:'flex:1'},h('p',{style:'font-weight:700'},tx(T.homeBtn,L)),h('p','label',tx(T.homeBtnSub,L))),c.icon('pijl','chev')));
 }
 function homeScreen(c,{kop,card}){
  const {h}=c,L=c.lang,m=c.d.member||{},today=m.today||K.amsDay(Date.now()),gentle=gentleNow(c),w=homeWorkout({gentle});
  const done=(m.log?.[today]?.done||[]).includes(HOME_ID);
  const row=x=>h('li','thuis-oef',h('b',null,exName(x.slug,L)),h('span','label',x.reps?fill(tx(T.reps,L),{n:x.reps}):fill(tx(T.sec,L),{n:x.sec})));
  const block=(title,items)=>card(c,'',h('h2',{class:'thuis-kop'},title),h('ol',{class:'thuis-lijst'},...items.map(row)));
  const out=[kop(c,{title:tx(T.homeTitle,L),sub:tx(T.homeLead,L),back:K.href('vandaag')})];
  const wrap=h('div','wrap');out.push(wrap);
  if(gentle)wrap.append(h('p',{class:'notitie',role:'note'},c.icon('info'),tx(T.gentle,L)));
  wrap.append(block(tx(T.warmup,L),w.warmup),block(fill(tx(T.circuit,L),{n:w.rounds}),w.circuit),block(tx(T.cooldown,L),w.cooldown));
  wrap.append(h('p',{class:'label',style:'margin:0 4px 6px'},tx(T.restNote,L)),h('p',{class:'label',style:'margin:0 4px 14px'},tx(T.painStop,L)));
  wrap.append(done?h('p',{class:'pil',style:'margin:0 auto 12px'},c.icon('vink'),tx(T.homeToday,L))
   :h('button',{type:'button',class:'knop vol',on:{click:async ev=>{ev.currentTarget.disabled=true;
     if(await c.member('member_workout_done',{day:today,workout:HOME_ID})){c.toast(tx(T.homeSaved,L));c.load?.(['achieve']);c.go('vandaag');}else ev.currentTarget.disabled=false;}}},c.icon('vink'),tx(T.homeDone,L)));
  return out;
 }
 // Vandaag: "Gisteren gemist — vandaag inhalen?" (without guilt).
 function missedCard(c,list,name){
  const {h}=c,L=c.lang,m=c.d.member;if(!m)return null;
  // Only for the member's own schema that already existed before yesterday (testklanten 2026-12-22: a new account got
  // "Gisteren gemist — Training A · maandag" from the sample plan).
  const since=m.plans?.training?.since;if(!m.plans?.training||!Number.isSafeInteger(since))return null;
  // Trained without the schema yesterday (los.js): nothing was missed.
  {const e=(m.log||{})[K.addDays(m.today,-1)];if([...Object.keys(e?.sets||{}),...(e?.done||[])].some(k=>k.startsWith('los:')))return null;}
  const w=missed({list:(list||[]).filter(x=>/^own:/.test(String(x.id))),today:m.today,catchup:m.catchup,since});
  if(!w||m.catchup?.workout===w.id)return null;
  const pick=choice=>async ev=>{ev.currentTarget.disabled=true;if(!await c.member('member_catchup',{workout:w.id,choice}))ev.currentTarget.disabled=false;};
  return h('section',{class:'kaart inhalen',role:'region','aria-label':tx(T.missedTitle,L)},h('h2',{class:'inhalen-kop'},tx(T.missedTitle,L)),
   h('p',{class:'label',style:'margin-top:4px'},name(w)+' · '+tx(T.missedSub,L)),
   h('div','knoppen-rij',h('button',{type:'button',class:'knop vol',on:{click:pick('inhalen')}},tx(T.catchUp,L)),
    h('button',{type:'button',class:'knop rand',on:{click:pick('overslaan')}},tx(T.skip,L))));
 }
 // Week names under the x-axis, never on top of each other (at least 64 units apart).
 const xml=v=>String(v).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
 function weekLabels(dots,weeks,L){
  let last=-1e9;const out=[];
  dots.forEach((d,i)=>{const x=Math.min(306,Math.max(34,d.x));if(x-last<64&&i!==dots.length-1)return;if(x-last<64)out.pop();last=x;
   out.push(`<text x="${x}" y="152" text-anchor="middle" font-size="12" fill="var(--grijs)">${xml(K.shortDate(weeks[i].week,L))}</text>`);});
  return out.join('');
 }
 // Voortgang → Gewicht (Youri 2026-12-30): every day of this week, and a separate table with the average per week that stays.
 const SHOW_WEEKS=8;
 function weightTables(c,body,{card}){
  const {h}=c,L=c.lang,mon=K.weekOf(c.d.member.today),rows=(body||[]).filter(b=>typeof b?.weight==='number'&&K.isDayLike(b.day)).sort((a,b)=>a.day<b.day?-1:1),kg=v=>K.decimal(v,1,L)+' kg';
  const diff=(v,was)=>{if(was===null||was===undefined)return '';const x=r1(v-was);return (x>0?'+':x<0?'\u2212':'')+kg(Math.abs(x));};
  const table=(kind,cols,list)=>h('table',{class:'gewicht-tabel','data-tabel':kind,'aria-labelledby':'gt-'+kind},h('thead',null,h('tr',null,...cols.map(x=>h('th',{scope:'col'},tx(x,L))))),
   h('tbody',null,...list.map(r=>h('tr',{class:r.cls||''},h('th',{scope:'row'},r.name),h('td',null,r.value),h('td',{class:'verschil'},r.diff)))));
  const days=mon.map((d,i)=>{const at=rows.findIndex(b=>b.day===d),b=rows[at];
   return {name:K.W.weekdaysLong[L][i]+' '+K.shortDate(d,L),value:b?kg(b.weight):'—',diff:b?diff(b.weight,rows[at-1]?.weight):'',cls:d===c.d.member.today?'nu':''};});
  const weeks=weekAverages(rows),mem=c.mem('gewicht'),all=weeks.map((w,i)=>({name:K.shortDate(w.week,L)+' '+tx(T.until,L)+' '+K.shortDate(K.addDays(w.week,6),L),value:kg(w.value),diff:diff(w.value,weeks[i-1]?.value)})).reverse();
  const head=(k,title,sub)=>[h('h2',{class:'gewicht-kop',id:'gt-'+k},tx(title,L)),h('p','label',tx(sub,L))];
  return [card(c,'',...head('dag',T.dayTable,T.dayTableSub),table('dag',[T.colDay,T.colWeight,T.colDiff],days)),
   all.length?card(c,'',...head('week',T.weekTable,T.weekTableSub),table('week',[T.colWeek,T.colAvg,T.colDiff],mem.alle?all:all.slice(0,SHOW_WEEKS)),
    all.length>SHOW_WEEKS?h('button',{type:'button',class:'knop rand','aria-expanded':String(!!mem.alle),style:'margin-top:12px',on:{click:()=>{mem.alle=!mem.alle;c.rerender();}}},mem.alle?tx(T.lessWeeks,L):tx(T.moreWeeks,L).replace('{n}',String(all.length))):null):null].filter(Boolean);
 }
 // Voortgang → Gewicht: weekly average line over faint daily dots.
 function weightCard(c,pts,{card}){
  const {h}=c,L=c.lang,weeks=weekAverages(pts.map(p=>({day:p.day,weight:p.value})));
  if(weeks.length<1)return null;
  // Testronde 3: a week point sits at the middle of that week's own weighings (not on a Thursday still to come), and the
  // weeks are named under the x-axis.
  const mid=w=>{const d=pts.map(p=>p.day).filter(x=>x>=w.week&&x<=K.addDays(w.week,6)).sort();return d[Math.floor((d.length-1)/2)]||w.week;};
  const all=[...pts.map(p=>({day:p.day,value:p.value})),...weeks.map(w=>({day:mid(w),value:w.value}))],ch=K.chart(all,340,130,14);
  const dayDots=ch.dots.slice(0,pts.length),weekDots=ch.dots.slice(pts.length),line=weekDots.map((d,i)=>(i?'L':'M')+d.x+' '+d.y).join(' ');
  const last=weeks.at(-1);
  return card(c,'grafiek weekgrafiek',h('div',{class:'rijtje',style:'justify-content:space-between'},h('div',null,h('p','label',tx(T.weekAvg,L)),
    h('p','waarde',K.decimal(last.value,1,L),h('small',null,' kg'))),weeks.length>1?h('span','pil',(last.value-weeks[0].value>0?'+':'')+K.decimal(last.value-weeks[0].value,1,L)+' kg'):null),
   c.svg(dayDots.map(d=>`<circle cx="${d.x}" cy="${d.y}" r="3" fill="var(--nevel)"/>`).join('')
    +(weekDots.length>1?`<path d="${line}" fill="none" stroke="var(--fjord)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`:'')
    +weekDots.map(d=>`<circle cx="${d.x}" cy="${d.y}" r="5" fill="var(--wit)" stroke="var(--fjord)" stroke-width="3"/>`).join('')
    +`<path d="M4 136H336" stroke="var(--lijn)" stroke-width="1"/>`+weekLabels(weekDots,weeks,L),
    {viewBox:'0 0 340 156',role:'img','aria-label':weekText(weeks,L)}),
   h('p',{class:'legenda label'},h('span',{class:'stip-dag','aria-hidden':'true'}),tx(T.days,L),' ',h('span',{class:'stip-week','aria-hidden':'true'}),tx(T.avgLine,L)),
   h('p',{class:'notitie'},c.icon('info'),tx(T.weekNote,L)));
 }
 // Bezig: estimated max per week + the tip for next time.
 function strengthCard(c,e,{sets,max,bw}){
  const {h}=c,L=c.lang,m=c.d.member||{},secs=!!O()?.timed?.(e),
   // Own body plus extra weight (dips, sit-ups): an estimated max of only the extra kilos means nothing either.
   heavy=secs||!!O()?.bodyweight?.(e)||/(^|-)dips?(-|$)/.test(e.exercise),all=strengthWeeks(m.log,e.exercise,6,heavy),weeks=all.some(w=>!w.bw)?all.filter(w=>!w.bw):all; // once with weight: only those weeks compare
  const k=tip({sets,max,bw,pain:painWeek(m.sore,m.today)});
  if(!weeks.length&&!k)return null;
  const top=Math.max(...weeks.map(w=>w.value),1),isBw=weeks.some(w=>w.bw);
  return h('section',{class:'kaart sterker'},h('h2',{class:'sterker-kop'},tx(T.strength,L)),
   weeks.length?h('p','label',tx(isBw?(secs?T.bestSecs:T.bestReps):heavy?T.bestKg:T.estMax,L)):null,
   weeks.length?h('ul',{class:'sterker-lijst'},...weeks.map(w=>h('li',null,h('span','label',K.shortDate(w.week,L)),
    h('span',{class:'sterker-balk','aria-hidden':'true'},h('i',{style:'width:'+Math.max(8,Math.round(w.value/top*100))+'%'})),
    h('b',null,w.bw?String(w.value):K.decimal(w.value,1,L)+' kg')))):null,
   weeks.length&&!isBw&&!heavy?h('p',{class:'notitie'},c.icon('info'),tx(T.estNote,L)):null,
   k?h('p',{class:'notitie tip'},c.icon('lijn'),h('span',null,h('b',null,tx(T.nextTime,L)+': '),tipText(k,L,secs))):null);
 }
 // Profiel: text size choice (three buttons, aria-pressed).
 function sizeRow(c,current,set){
  const {h}=c,L=c.lang;
  return h('div',{class:'r tekstgrootte',role:'group','aria-label':tx(T.size,L)},h('span','ico',h('b',{class:'aa','aria-hidden':'true'},'Aa')),
   h('span','t',h('b',null,tx(T.size,L)),h('span',null,tx(T.sizeSub,L))),
   h('div',{class:'keuze klein grootte'},...SIZES.map((s,i)=>h('button',{type:'button','aria-pressed':String(s===current),'data-size':s,on:{click:()=>set(s)}},tx(T.sizes,L)[i]))));
 }
 // Profiel: the existing invite block (growth_v1 FMZGrowth.member), built once and kept, like Abonnement keeps its panel.
 function inviteBlock(c){
  const G=globalThis.FMZGrowth;if(!G||!c.doc)return null;
  const {h}=c,m=c.mem('uitnodigen');
  if(m.ctrl&&m.lang!==c.lang){try{m.ctrl.destroy();}catch{}m.host=null;m.ctrl=null;} // other language: build it again in that language
  if(!m.host){m.host=c.doc.createElement('div');m.host.className='uitnodigen';m.lang=c.lang;
   m.ctrl=G.member({document:c.doc,host:m.host,request:(op,input)=>c.req(op,input),language:()=>c.lang});}
  return h('section',{class:'kaart uitnodig-kaart',lang:['nl','en','de'][c.lang]||'nl'},h('h2',{class:'sr'},tx(T.invite,c.lang)),m.host);
 }
 return Object.freeze({T,SIZES,SIZE_KEY,loadSize,saveSize,HOME_ID,HOME_SETS,homeWorkout,homeSeconds,lowImpact,painWeek,missed,CHOICES,withCatchup,
  weekAverages,weekText,strengthWeeks,tip,tipText,homeButton,homeScreen,missedCard,weightTables,weightCard,strengthCard,sizeRow,inviteBlock});
});
