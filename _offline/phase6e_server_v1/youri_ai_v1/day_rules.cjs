'use strict';
// Youri AI day coaching rules (owner decisions OB-5 .. OB-10, 16 Dec 2026).
// Pure and deterministic: no clock (the caller passes the server day), no I/O,
// no LLM. Every result is only a PROPOSAL that the member confirms (OB-1).
//
//  lighter()    low recovery (OB-8): a check-in score of 3 or lower on a 1-10
//               scale gives a lighter version: one set fewer per exercise
//               (minimum 1), RIR +1 (or RPE -1), never heavier. Pain or a
//               complaint gives NO training advice, only the safety message.
//  substitute() equipment (OB-6): only substitutes from the fixed list in
//               exercise_library.cjs; otherwise the exercise is skipped.
//  missed()     missed session (OB-7): three choices (move within this week
//               without two heavy days back to back, motivation only, next free
//               day). restart() proposes about 20% less volume after 2+ weeks.
const L=require('./little_time.cjs'),X=require('./exercise_library.cjs');
const LANGS=['nl','en','de'];
const DAYS=Object.freeze(['mon','tue','wed','thu','fri','sat','sun']);
const DAY_NAMES={mon:['maandag','Monday','Montag'],tue:['dinsdag','Tuesday','Dienstag'],wed:['woensdag','Wednesday','Mittwoch'],thu:['donderdag','Thursday','Donnerstag'],fri:['vrijdag','Friday','Freitag'],sat:['zaterdag','Saturday','Samstag'],sun:['zondag','Sunday','Sonntag']};
const LOW_SCORE=3;
const RESTART_WEEKS=2,RESTART_FACTOR=0.8;
const ZONE='Europe/Amsterdam';

const fail=code=>{throw new Error(code);};
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const str=x=>typeof x==='string'&&x.length>0&&x.length<=128;
const fill=(t,v)=>t.replace(/\{(\w+)\}/g,(_,k)=>String(v[k]));
const lang=l=>{const i=LANGS.indexOf(l);if(i<0)fail('language');return i;};
const label=(x,l)=>Array.isArray(x)?x[l]:String(x);
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}

const WORDS={
 light_summary:['Voorstel van Youri AI: een lichtere versie van {title}. Je check-in laat vandaag {scores} zien. Dan is slim trainen belangrijker dan doorduwen: minder sets, 1 herhaling extra in reserve, nooit zwaarder. Er verandert pas iets als jij bevestigt.','Youri AI proposal: a lighter version of {title}. Your check-in shows {scores} today. Training smart matters more than pushing through: fewer sets, one more rep in reserve, never heavier. Nothing changes until you confirm.','Vorschlag von Youri AI: eine leichtere Version von {title}. Dein Check-in zeigt heute {scores}. Klug trainieren ist wichtiger als durchziehen: weniger Sätze, eine Wiederholung mehr in Reserve, nie schwerer. Erst nach deiner Bestätigung ändert sich etwas.'],
 light_rir:['Sets {from} → {to}; RIR {a} → {b} (1 herhaling meer in reserve). Gewicht en herhalingen blijven gelijk.','Sets {from} → {to}; RIR {a} → {b} (one more rep in reserve). Load and reps stay the same.','Sätze {from} → {to}; RIR {a} → {b} (eine Wiederholung mehr in Reserve). Gewicht und Wiederholungen bleiben gleich.'],
 light_rpe:['Sets {from} → {to}; RPE {a} → {b}. Gewicht en herhalingen blijven gelijk.','Sets {from} → {to}; RPE {a} → {b}. Load and reps stay the same.','Sätze {from} → {to}; RPE {a} → {b}. Gewicht und Wiederholungen bleiben gleich.'],
 light_open:['Sets {from} → {to}; stop elke set met 1 herhaling meer in reserve dan normaal. Gewicht en herhalingen blijven gelijk.','Sets {from} → {to}; end every set with one more rep in reserve than usual. Load and reps stay the same.','Sätze {from} → {to}; beende jeden Satz mit einer Wiederholung mehr in Reserve als sonst. Gewicht und Wiederholungen bleiben gleich.'],
 sets_stay:['blijven {n} (al het minimum)','stay {n} (already the minimum)','bleiben {n} (schon das Minimum)'],
 light_not_needed:['Je check-in heeft geen score van 3 of lager. Youri AI stelt daarom geen lichtere training voor: train volgens plan en luister naar je lichaam.','Your check-in has no score of 3 or lower. Youri AI therefore does not propose a lighter workout: train as planned and listen to your body.','Dein Check-in hat keinen Wert von 3 oder niedriger. Youri AI schlägt daher kein leichteres Training vor: trainiere nach Plan und hör auf deinen Körper.'],
 light_no_scores:['Vul minstens één score in (1–10) voor slaap, energie of herstel.','Enter at least one score (1–10) for sleep, energy or recovery.','Gib mindestens einen Wert (1–10) für Schlaf, Energie oder Erholung ein.'],
 safety:['Je meldt pijn of een klacht. Youri AI geeft je daarom geen trainingsadvies. Neem contact op met je trainer of arts. Train niet door bij ernstige klachten en zoek hulp; bel 112 bij nood.','You report pain or a complaint. Youri AI therefore gives you no training advice. Contact your trainer or doctor. Do not keep training with serious complaints and seek help; call 112 in an emergency.','Du meldest Schmerzen oder eine Beschwerde. Youri AI gibt dir deshalb keinen Trainingsrat. Wende dich an deinen Trainer oder Arzt. Trainiere bei ernsthaften Beschwerden nicht weiter und hol dir Hilfe; im Notfall 112.'],
 metric:{sleep:['slaap','sleep','Schlaf'],energy:['energie','energy','Energie'],recovery:['herstel','recovery','Erholung']},
 // {changes}: the replaced and/or skipped part below, with proper singular/plural.
 sub_summary:['Voorstel van Youri AI: {title} met de spullen die je hebt. {changes}. Nooit zwaarder of technischer dan je plan. Er verandert pas iets als jij bevestigt.','Youri AI proposal: {title} with the equipment you have. {changes}. Never heavier or more technical than your plan. Nothing changes until you confirm.','Vorschlag von Youri AI: {title} mit deiner verfügbaren Ausrüstung. {changes}. Nie schwerer oder technischer als dein Plan. Erst nach deiner Bestätigung ändert sich etwas.'],
 sub_replaced:['{exercises} vervangen uit de vaste vervangingslijst','{exercises} replaced from the fixed substitution list','{exercises} aus der festen Ersatzliste ersetzt'],
 sub_dropped:[['{exercises} valt af','{exercises} vallen af'],['{exercises} skipped','{exercises} skipped'],['{exercises} entfällt','{exercises} entfallen']],
 exercise:[['oefening','oefeningen'],['exercise','exercises'],['Übung','Übungen']],
 set:[['set','sets'],['set','sets'],['Satz','Sätze']],
 sub_fits:['Je hebt alles voor {title}. Er is niets te vervangen.','You have everything for {title}. Nothing needs replacing.','Du hast alles für {title}. Es muss nichts ersetzt werden.'],
 sub_none:['Voor geen enkele oefening is met deze spullen een goedgekeurde vervanger. Youri AI verzint zelf geen oefeningen.','No approved substitute is possible with this equipment. Youri AI does not invent exercises.','Mit dieser Ausrüstung ist kein freigegebener Ersatz möglich. Youri AI erfindet keine Übungen.'],
 unchanged:['Ongewijzigd.','Unchanged.','Unverändert.'],
 // {what}: see missed_what (the day is named once, never "Monday workout (Monday)").
 missed_summary:['Je hebt {what} gemist. Geen schuldgevoel: één gemiste training zegt niets over jou, wat je nu doet wel. Kies hoe je verder wilt; er verandert pas iets als jij bevestigt.','You missed {what}. No guilt: one missed workout says nothing about you, what you do next does. Choose how to continue; nothing changes until you confirm.','Du hast {what} verpasst. Kein schlechtes Gewissen: ein verpasstes Training sagt nichts über dich, was du jetzt tust schon. Wähle, wie es weitergeht; erst nach deiner Bestätigung ändert sich etwas.'],
 missed_what:{
  day:['je training van {day}','the {day} workout','dein Training am {day}'],   // plan title already names the day
  titled:['{title} ({day})','{title} ({day})','{title} ({day})'],             // other title + its day
  title:['{title}','{title}','{title}']                                       // no planned day (e.g. Route A)
 },
 // The workout was already moved this week (confirmed earlier): nothing to propose.
 already_moved:['Deze training is deze week al verplaatst naar {day}. Je hoeft niets meer te doen; je schema zelf is niet gewijzigd.','This workout was already moved to {day} this week. You do not need to do anything else; your schedule itself is unchanged.','Dieses Training wurde diese Woche schon auf {day} verschoben. Du musst nichts mehr tun; dein Plan selbst bleibt unverändert.'],
 move_week:['Verplaats naar een andere dag deze week. Alleen dagen zonder twee zware trainingen achter elkaar: {days}.','Move it to another day this week. Only days without two heavy workouts back to back: {days}.','Verschiebe es auf einen anderen Tag diese Woche. Nur Tage ohne zwei schwere Trainings hintereinander: {days}.'],
 move_week_none:['Deze week is er geen dag meer zonder twee zware trainingen achter elkaar. Kies een van de andere opties.','There is no day left this week without two heavy workouts back to back. Choose one of the other options.','Diese Woche gibt es keinen Tag mehr ohne zwei schwere Trainings hintereinander. Wähle eine der anderen Optionen.'],
 motivate:['Niets verplaatsen: je schema blijft zoals het is, je krijgt alleen een bericht van mij.','Move nothing: your schedule stays as it is, you only get a message from me.','Nichts verschieben: dein Plan bleibt, wie er ist, du bekommst nur eine Nachricht von mir.'],
 next_free:['Verplaats naar de eerstvolgende vrije dag: {day}.','Move it to the next free day: {day}.','Verschiebe es auf den nächsten freien Tag: {day}.'],
 next_free_heavy:[' Let op: dat is naast een andere zware trainingsdag. Houd het die dag rustig of kies de eerste optie.',' Note: that is next to another heavy training day. Keep it easy that day or choose the first option.',' Achtung: das liegt neben einem anderen schweren Trainingstag. Mach es an dem Tag ruhig oder wähle die erste Option.'],
 next_week:[' (volgende week)',' (next week)',' (nächste Woche)'],
 today:['vandaag','today','heute'],
 route_a_missed:['Je wordt begeleid door een trainer. Verplaatsen van je schema gaat via je trainer; Youri AI stuurt je wel een motiverend bericht.','You are coached by a trainer. Moving your schedule goes through your trainer; Youri AI does send you a motivating message.','Du wirst von einem Trainer betreut. Verschieben deines Plans läuft über deinen Trainer; Youri AI schickt dir aber eine motivierende Nachricht.'],
 // The percentage is the real reduction of THIS plan (whole sets, so not exactly 20%).
 restart:['Herstart na {weeks}+ weken zonder training: voorstel om de eerste week {percent}% minder volume te doen ({from} → {sets} per week). Gewicht en herhalingen worden nooit zwaarder; je bouwt rustig weer op.','Restart after {weeks}+ weeks without training: proposal to do {percent}% less volume in the first week ({from} → {sets} per week). Load and reps never get harder; you build back up calmly.','Neustart nach {weeks}+ Wochen ohne Training: Vorschlag, in der ersten Woche {percent}% weniger Volumen zu machen ({from} → {sets} pro Woche). Gewicht und Wiederholungen werden nie schwerer; du baust ruhig wieder auf.'],
 // Confirmation of a missed-session proposal: what exactly was confirmed (OB-7).
 confirmed:{
  move_week:['Bevestigd: {title} is verplaatst naar {day}. Dit geldt alleen voor deze week.','Confirmed: {title} is moved to {day}. This applies to this week only.','Bestätigt: {title} ist auf {day} verschoben. Das gilt nur für diese Woche.'],
  next_free:['Bevestigd: {title} is verplaatst naar {day}.','Confirmed: {title} is moved to {day}.','Bestätigt: {title} ist auf {day} verschoben.'],
  motivate:['Bevestigd: er wordt niets verplaatst; je schema blijft zoals het is en je krijgt alleen een bericht van Youri.','Confirmed: nothing is moved; your schedule stays as it is and you only get a message from Youri.','Bestätigt: Es wird nichts verschoben; dein Plan bleibt, wie er ist, und du bekommst nur eine Nachricht von Youri.'],
  restart:[' Ook bevestigd: de lichtere herstartweek ({from} → {sets} per week, -{percent}%). Doe deze week dat lagere aantal sets; gewicht en herhalingen blijven gelijk.',' Also confirmed: the lighter restart week ({from} → {sets} per week, -{percent}%). Do that lower number of sets this week; load and reps stay the same.',' Ebenfalls bestätigt: die leichtere Neustartwoche ({from} → {sets} pro Woche, -{percent}%). Mach diese Woche die geringere Satzzahl; Gewicht und Wiederholungen bleiben gleich.'],
  tail:[' Je trainingsplan zelf is niet gewijzigd.',' Your training plan itself is unchanged.',' Dein Trainingsplan selbst bleibt unverändert.']
 }
};
const plural=(n,forms,l)=>L.plural(n,forms[l]);
// Fixed motivation text bank (OB-7 choice b). Ter goedkeuring door Youri.
const MOTIVATION=[
 ['Gemist is gemist. Geen inhaalrace, geen schuldgevoel. De volgende training telt, en die pak je gewoon goed op. Ik reken op je.','Missed is missed. No catch-up race, no guilt. The next workout counts, and you will do it well. I am counting on you.','Verpasst ist verpasst. Kein Aufholrennen, kein schlechtes Gewissen. Das nächste Training zählt, und das machst du einfach gut. Ich zähle auf dich.'],
 ['Topsporters missen ook weleens een training. Het verschil zit in wat je daarna doet. Volgende sessie: gewoon beginnen, de rest volgt.','Top athletes miss a session sometimes too. The difference is what you do next. Next session: just start, the rest follows.','Auch Spitzensportler verpassen mal ein Training. Der Unterschied ist, was du danach tust. Nächste Einheit: einfach anfangen, der Rest kommt.'],
 ['Eén training minder verandert je resultaat niet. Stoppen wel. Je plan staat klaar, ik ook.','One workout less does not change your result. Quitting does. Your plan is ready, and so am I.','Ein Training weniger ändert dein Ergebnis nicht. Aufhören schon. Dein Plan steht bereit, ich auch.']
];
const MOTIVATION_STATUS='ter_goedkeuring_door_youri';

// Server day (no browser clock) in an explicit zone. The preview/durable state
// clock is synthetic; the zone is fixed to Europe/Amsterdam for this candidate.
function localDay(clock,zone=ZONE){
 if(!Number.isSafeInteger(clock))fail('clock');
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hourCycle:'h23'}).formatToParts(clock).map(p=>[p.type,p.value]));
 return {date:`${parts.year}-${parts.month}-${parts.day}`,weekday:parts.weekday.toLowerCase().slice(0,3),zone};
}

// Relaxed validation for day changes: timing is optional (Route A plans carry
// no rule-bound timing, Decision 0047 W1, so they are never shortened by time).
function validateDayWorkout(w){
 if(!w||typeof w!=='object'||!str(w.id)||!Array.isArray(w.exercises)||w.exercises.length<1||w.exercises.length>30)fail('workout');
 const ids=new Set();
 for(const e of w.exercises){
  if(!e||!str(e.id)||ids.has(e.id))fail('exercise_id');ids.add(e.id);
  if(e.equipment!==null&&!str(e.equipment))fail('exercise_equipment');
  if(!int(e.sets,1,20)||!int(e.reps,1,100))fail('exercise_dose');
  if(e.load!==null&&(!e.load||!Number.isFinite(e.load.value)||!str(e.load.unit)))fail('exercise_load');
  if(e.rir!==null&&!int(e.rir,0,10))fail('exercise_rir');
  if(e.rpe!==null&&!(Number.isFinite(e.rpe)&&e.rpe>=1&&e.rpe<=10))fail('exercise_rpe');
 }
}
function validateScores(scores){
 if(!scores||typeof scores!=='object'||Array.isArray(scores)||Object.keys(scores).sort().join('|')!=='energy|recovery|sleep')fail('scores');
 for(const v of Object.values(scores))if(v!==null&&!int(v,1,10))fail('scores');
}
const base=(w,kind,l)=>({kind,workout:w.id,title:label(w.title,l),deterministic:true,provider:'none',automatic_apply:false,requires_member_confirmation:true,plan_changed:false,applies_to:'today_only'});
const row=(e,l)=>({id:e.id,label:label(e.label,l),sets:e.sets,sets_planned:e.sets,reps:e.reps,rest:e.rest??null,rest_planned:e.rest??null,load:e.load===null?null:{...e.load},
 rir:e.rir,rir_planned:e.rir,rpe:e.rpe,rpe_planned:e.rpe,substitute:null,superset_with:null,changed:false,explanation:''});

// OB-8: low recovery.
function lighter(workout,{scores,complaint},language='nl'){
 validateDayWorkout(workout);validateScores(scores);if(typeof complaint!=='boolean')fail('complaint');
 const l=lang(language),r=base(workout,'light',l);
 const hash=L.hash({workout,scores,complaint,kind:'light'});
 if(complaint)return freeze({...r,status:'safety',input_hash:hash,exercises:[],dropped:[],summary:WORDS.safety[l],training_advice:false});
 const given=Object.entries(scores).filter(([,v])=>v!==null);
 if(!given.length)return freeze({...r,status:'no_scores',input_hash:hash,exercises:[],dropped:[],summary:WORDS.light_no_scores[l]});
 const low=given.filter(([,v])=>v<=LOW_SCORE);
 if(!low.length)return freeze({...r,status:'not_needed',input_hash:hash,exercises:[],dropped:[],summary:WORDS.light_not_needed[l]});
 const exercises=workout.exercises.map(e=>{
  const x=row(e,l);x.sets=Math.max(1,e.sets-1);
  if(e.rir!==null)x.rir=Math.min(10,e.rir+1);else if(e.rpe!==null)x.rpe=Math.max(1,e.rpe-1);
  x.changed=true;
  x.explanation=fill(e.rir!==null?WORDS.light_rir[l]:e.rpe!==null?WORDS.light_rpe[l]:WORDS.light_open[l],{from:e.sets,to:x.sets,a:e.rir??e.rpe,b:e.rir!==null?x.rir:x.rpe});
  if(e.sets===x.sets)x.explanation=x.explanation.replace(`${e.sets} → ${x.sets}`,fill(WORDS.sets_stay[l],{n:x.sets}));
  return x;
 });
 const text=low.map(([k,v])=>`${WORDS.metric[k][l]} ${v}/10`).join(', ');
 const out={...r,status:'proposal',input_hash:hash,low_scores:Object.fromEntries(low),exercises,dropped:[],summary:fill(WORDS.light_summary[l],{title:r.title,scores:text})};
 checkLighter(workout,out);return freeze(out);
}
function checkLighter(workout,result){
 const planned=new Map(workout.exercises.map(e=>[e.id,e]));
 if(result.exercises.length!==workout.exercises.length)fail('invariant_accounting');
 for(const x of result.exercises){const p=planned.get(x.id);if(!p)fail('invariant_unknown_exercise');
  if(x.sets>p.sets||x.sets<1||(p.sets>1&&x.sets>=p.sets))fail('invariant_sets');
  if(x.reps!==p.reps)fail('invariant_reps');
  if(L.canonical(x.load)!==L.canonical(p.load))fail('invariant_load');
  if(p.rir!==null&&!(x.rir>p.rir||x.rir===10))fail('invariant_effort');
  if(p.rir===null&&x.rir!==null)fail('invariant_effort');
  if(p.rpe!==null&&x.rpe>p.rpe)fail('invariant_effort');
  if(p.rpe===null&&x.rpe!==null)fail('invariant_effort');
 }
 return true;
}

// OB-6: equipment substitution without a time budget (used for every plan,
// including Route A plans without timing). Same sets/reps/rest/effort; the
// substitute never carries a load (never heavier).
function substitute(workout,{equipment},language='nl'){
 validateDayWorkout(workout);
 if(!Array.isArray(equipment)||equipment.length>20||!equipment.every(str)||new Set(equipment).size!==equipment.length)fail('equipment');
 const l=lang(language),r=base(workout,'substitute',l),hash=L.hash({workout,equipment,kind:'substitute'});
 const exercises=[],dropped=[];let replaced=0;
 for(const e of workout.exercises){
  if(L.available(e,equipment)){const x=row(e,l);x.explanation=WORDS.unchanged[l];exercises.push(x);continue;}
  const s=L.substituteFor(e,equipment);
  if(s){const x=row(e,l);x.load=null;x.substitute={id:s.id,label:s.label[l],equipment:s.equipment,muscle:s.muscle};x.changed=true;
   x.explanation=L.substitutionText(e,s,l);exercises.push(x);replaced++;}
  else dropped.push({id:e.id,label:label(e.label,l),reason:'equipment',explanation:fill(L.WORDS.dropped_equipment_no_sub[l],{equipment:L.equipmentName(e.equipment,l)})});
 }
 let out;
 if(!exercises.length)out={...r,status:'no_exercise',input_hash:hash,exercises:[],dropped,summary:WORDS.sub_none[l]};
 else if(!replaced&&!dropped.length)out={...r,status:'fits',input_hash:hash,exercises,dropped,summary:fill(WORDS.sub_fits[l],{title:r.title})};
 else{
  const changes=[];
  if(replaced)changes.push(fill(WORDS.sub_replaced[l],{exercises:plural(replaced,WORDS.exercise,l)}));
  if(dropped.length)changes.push(fill(WORDS.sub_dropped[l][dropped.length===1?0:1],{exercises:plural(dropped.length,WORDS.exercise,l)}));
  out={...r,status:'proposal',input_hash:hash,exercises,dropped,summary:fill(WORDS.sub_summary[l],{title:r.title,changes:changes.join(', ')})};
 }
 checkSubstitute(workout,out);return freeze(out);
}
function checkSubstitute(workout,result){
 const planned=new Map(workout.exercises.map(e=>[e.id,e]));const seen=new Set();
 for(const x of result.exercises){const p=planned.get(x.id);if(!p||seen.has(x.id))fail('invariant_unknown_exercise');seen.add(x.id);
  if(x.sets!==p.sets||x.reps!==p.reps||x.rir!==p.rir||x.rpe!==p.rpe||x.rest!==(p.rest??null))fail('invariant_dose');
  if(x.substitute){if(!X.isApproved(p.id,x.substitute.id))fail('invariant_substitute');if(x.load!==null)fail('invariant_load');}
  else if(L.canonical(x.load)!==L.canonical(p.load))fail('invariant_load');
 }
 for(const d of result.dropped)if(!planned.has(d.id)||seen.has(d.id))fail('invariant_dropped');
 if(result.exercises.length+result.dropped.length!==workout.exercises.length)fail('invariant_accounting');
 return true;
}

// OB-7: restart after RESTART_WEEKS+ weeks: about 20% less weekly volume.
// Sets are removed one at a time from the exercise with the most sets
// (ties: later in the plan first), never below 1. Load/reps never change.
function restart(workouts,language='nl'){
 const l=lang(language);
 const sessions=workouts.map(w=>{validateDayWorkout(w);return {id:w.id,title:label(w.title,l),rows:w.exercises.map(e=>({id:e.id,label:label(e.label,l),sets_planned:e.sets,sets:e.sets,reps:e.reps,load:e.load===null?null:{...e.load}}))};});
 const all=sessions.flatMap(s=>s.rows),total=all.reduce((n,r)=>n+r.sets,0);
 let target=Math.round(total*RESTART_FACTOR);if(target>=total&&total>1)target=total-1;
 let volume=total;
 while(volume>target){
  let best=null;for(const r of all)if(r.sets>1&&(!best||r.sets>=best.sets))best=r;
  if(!best)break;best.sets--;volume--;
 }
 const percent=total?Math.round((total-volume)/total*100):0;
 return freeze({kind:'restart',weeks:RESTART_WEEKS,factor:RESTART_FACTOR,volume_planned:total,volume,percent,sessions,
  explanation:fill(WORDS.restart[l],{weeks:RESTART_WEEKS,from:total,sets:plural(volume,WORDS.set,l),percent})});
}

// OB-7: the text shown after "Ja" on a missed-session proposal. It names the
// chosen option and says whether the lighter restart week is part of it.
function missedConfirmation(result,choice,language='nl'){
 const l=lang(language),c=WORDS.confirmed;
 if(!choice||!Object.hasOwn(c,choice.option)||choice.option==='restart'||choice.option==='tail')fail('choice');
 const day=choice.day?DAY_NAMES[choice.day][l]+(choice.next_week?WORDS.next_week[l]:''):'';
 const r=result.restart;
 return fill(c[choice.option][l],{title:result.title,day})+
  (r?fill(c.restart[l],{from:r.volume_planned,sets:plural(r.volume,WORDS.set,l),percent:r.percent}):'')+c.tail[l];
}

const heavy=w=>w.exercises.some(e=>(e.role??'main')==='main'&&(e.type??'compound')==='compound');
// OB-7: missed session. `week` lists this week's planned sessions as {key, day,
// heavy}; done/moved are weekdays already trained or confirmed as moved.
function missed({session,week,today,done=[],moved=[],weeksWithout,route='B'},language='nl'){
 const l=lang(language),t=DAYS.indexOf(today);if(t<0)fail('today');
 if(!int(weeksWithout,0,52))fail('weeks_without_training');
 const s=week.find(x=>x.key===session.key);
 const dayName=(d,offset=0)=>(offset===0&&DAYS.indexOf(d)===t?WORDS.today[l]+' ('+DAY_NAMES[d][l]+')':DAY_NAMES[d][l])+(t+offset>=7?WORDS.next_week[l]:'');
 const head={kind:'missed',session:session.key,title:label(session.title,l),missed_day:s?.day??null,deterministic:true,provider:'none',automatic_apply:false,requires_member_confirmation:true,plan_changed:false,applies_to:'this_week_only'};
 const message=MOTIVATION[Number.parseInt(L.hash({session:session.key,today}).slice(0,8),16)%MOTIVATION.length][l];
 const options={motivate:{option:'motivate',text:WORDS.motivate[l],message,text_status:MOTIVATION_STATUS}};
 if(route==='A'||!s){
  options.motivate.text=WORDS.route_a_missed[l];
  return freeze({...head,status:'proposal',options,summary:fill(WORDS.missed_summary[l],{what:missedWhat(head.title,s?.day,l)})});
 }
 // Heavy days that really happen this week: planned sessions from today on
 // (except the missed one), days already trained, and confirmed moves.
 const heavyDays=new Set();
 for(const x of week)if(x.key!==session.key&&x.heavy&&DAYS.indexOf(x.day)>=t)heavyDays.add(DAYS.indexOf(x.day));
 for(const d of [...done,...moved])heavyDays.add(DAYS.indexOf(d));
 const occupied=new Set([...week.filter(x=>x.key!==session.key&&DAYS.indexOf(x.day)>=t).map(x=>DAYS.indexOf(x.day)),...moved.map(d=>DAYS.indexOf(d)),...done.map(d=>DAYS.indexOf(d))]);
 const okDay=i=>!occupied.has(i)&&!heavyDays.has(i-1)&&!heavyDays.has(i+1);
 const days=[];for(let i=t;i<7;i++)if(okDay(i))days.push(DAYS[i]);
 options.move_week={option:'move_week',days,text:days.length?fill(WORDS.move_week[l],{days:days.map(d=>dayName(d)).join(', ')}):WORDS.move_week_none[l]};
 // Next free day: first day from today without a planned or moved session,
 // looking into next week's regular schedule if needed.
 let next=null;
 for(let o=0;o<14&&!next;o++){
  const i=(t+o)%7,thisWeek=t+o<7;
  const busy=thisWeek?occupied.has(i):week.some(x=>DAYS.indexOf(x.day)===i);
  if(!busy)next={day:DAYS[i],offset:o,next_week:!thisWeek};
 }
 if(next){
  const i=DAYS.indexOf(next.day);
  const heavyAt=j=>next.next_week?week.some(x=>x.heavy&&DAYS.indexOf(x.day)===j)||(j===-1&&heavyDays.has(6)):heavyDays.has(j);
  next.back_to_back=s.heavy&&(heavyAt(i-1)||heavyAt(i+1));
  options.next_free={option:'next_free',...next,text:fill(WORDS.next_free[l],{day:dayName(next.day,next.offset)})+(next.back_to_back?WORDS.next_free_heavy[l]:'')};
 }
 return freeze({...head,status:'proposal',options,summary:fill(WORDS.missed_summary[l],{what:missedWhat(head.title,s.day,l)})});
}
// "the Monday workout" when the title already names the day, otherwise
// "Title (Monday)", or just the title when there is no planned day.
function missedWhat(title,day,l){
 const w=WORDS.missed_what;
 if(!day||!Object.hasOwn(DAY_NAMES,day))return fill(w.title[l],{title});
 const name=DAY_NAMES[day][l];
 return String(title).toLowerCase().includes(name.toLowerCase())?fill(w.day[l],{day:name}):fill(w.titled[l],{title,day:name});
}
// OB-7: the member asks about a workout that was already moved this week. No
// options, nothing to confirm: only a clear, explainable answer.
function alreadyMoved({session,day,movedTo},language='nl'){
 const l=lang(language);
 if(!Object.hasOwn(DAY_NAMES,movedTo))fail('day');
 return freeze({kind:'missed',session:session.key,title:label(session.title,l),missed_day:day??null,moved_to:movedTo,deterministic:true,provider:'none',
  automatic_apply:false,requires_member_confirmation:false,plan_changed:false,applies_to:'this_week_only',status:'already_moved',
  summary:fill(WORDS.already_moved[l],{day:DAY_NAMES[movedTo][l]})});
}

module.exports=Object.freeze({lighter,checkLighter,substitute,checkSubstitute,restart,missed,alreadyMoved,missedConfirmation,localDay,validateDayWorkout,heavy,
 DAYS,DAY_NAMES,LOW_SCORE,RESTART_WEEKS,RESTART_FACTOR,ZONE,WORDS,MOTIVATION,MOTIVATION_STATUS});
