'use strict';
// Youri AI onboarding intake (branch claude/youri-intake). Pure and deterministic.
//
// Youri never invents a plan. The answers of the onboarding screens are mapped
// onto the EXISTING Route B training/nutrition intake fields, and the proposal is
// the exact plan that the EXISTING domain transitions `intake` -> `build` produce
// from the VERSIONED catalog (training-rules-demo, syn16-training-rules). We run
// those transitions on a private clone of the member's state, so the week shown
// here is byte-identical to what the app will build once the member saves it.
// Missing or conflicting rules are explained with a concrete question; there is
// then no plan at all (never a fake or estimated one).
//
// "Samen met Youri" chips only change intake answers (minutes, frequency,
// equipment, favourite exercises) and re-run the same deterministic selection.
// Nothing here writes state, calls a network or a language model.
const T=require('../../../training-rules-demo/model.js'); // also loads the safety registry
const D=require('../domain.cjs');
const SAFETY=globalThis.FMZ15Data.registry.safety;
const LANGS=['nl','en','de'];
const ANSWER_KEYS=['goal','experience','frequency','days','minutes','equipment','favorites','excluded','avoid','health','body'];
const BODY_KEYS=['age','height','weight'];
const HEALTH_CHOICES=Object.freeze(['none','current','recurring','unclassified']);
const CHIPS=Object.freeze(['shorter','fewer_days','more_days','focus_legs','focus_upper','no_equipment']);
const FOCUS={focus_legs:['legs'],focus_upper:['chest','back','shoulders']};
const clone=structuredClone;
const fail=code=>{throw Error(code);};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const uniqueIn=(v,allowed)=>Array.isArray(v)&&new Set(v).size===v.length&&v.every(x=>allowed.includes(x));
const li=lang=>{const i=LANGS.indexOf(lang);if(i<0)fail('fixture_request');return i;};
const pick=(arr,lang)=>arr[li(lang)];
const fill=(s,vars)=>s.replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]));

// ---- fixed copy (NL/EN/DE). Factual texts for everyone, coaching only with AI access.
const W={
 goal:{fitness:['fitter worden','getting fitter','fitter werden'],muscle:['spieren opbouwen','building muscle','Muskeln aufbauen'],strength:['sterker worden','getting stronger','stärker werden']},
 experience:{beginner:['beginner','beginner','Einsteiger'],experienced:['ervaren','experienced','erfahren']},
 day:{mon:['ma','Mon','Mo'],tue:['di','Tue','Di'],wed:['wo','Wed','Mi'],thu:['do','Thu','Do'],fri:['vr','Fri','Fr'],sat:['za','Sat','Sa'],sun:['zo','Sun','So']},
 equipment:{mat:['mat','mat','Matte'],dumbbell:['dumbbells','dumbbells','Kurzhanteln'],band:['elastiek','resistance band','Widerstandsband']},
 avoid:{deep_knee:['diep door de knieën zakken','deep knee bending','tiefe Kniebeugung'],overhead:['boven je hoofd drukken','pressing overhead','Drücken über Kopf']},
 role:{main:['Hoofdoefening (meergewrichts): de basis van deze training.','Main exercise (multi-joint): the foundation of this workout.','Hauptübung (mehrgelenkig): die Basis dieses Trainings.'],
  support:['Aanvullende oefening: maakt de training compleet.','Support exercise: rounds off the workout.','Ergänzungsübung: macht das Training komplett.']},
 dose:['{sets} sets × {reps} herhalingen, {rest} s rust: de standaard van regel {rule} v{version} voor {goal}, {experience}.','{sets} sets × {reps} reps, {rest} s rest: the default of rule {rule} v{version} for {goal}, {experience}.','{sets} Sätze × {reps} Wdh., {rest} s Pause: Standard der Regel {rule} v{version} für {goal}, {experience}.'],
 favorite:['Je gaf aan dat je deze graag doet.','You said you like this one.','Du hast angegeben, dass du diese gern machst.'],
 first:['De eerste passende oefening uit de catalogus met jouw materiaal ({equipment}).','The first matching catalogue exercise for your equipment ({equipment}).','Die erste passende Katalogübung für deine Ausrüstung ({equipment}).'],
 skipped:['{label} niet gekozen: {why}.','{label} not chosen: {why}.','{label} nicht gewählt: {why}.'],
 skipExcluded:['je doet deze liever niet','you prefer not to do it','du machst sie lieber nicht'],
 skipAvoid:['je vermijdt {what}','you avoid {what}','du vermeidest {what}'],
 skipEquipment:['vraagt {what}, dat heb je niet aangevinkt','needs {what}, which you did not select','braucht {what}, das du nicht ausgewählt hast'],
 layout:['Je koos {n} trainingen per week. Catalogus-indeling {id} v{version}: per training 1 hoofdoefening en 1 aanvullende oefening.','You chose {n} workouts per week. Catalogue layout {id} v{version}: each workout has 1 main and 1 support exercise.','Du hast {n} Trainings pro Woche gewählt. Katalog-Aufteilung {id} v{version}: pro Training 1 Haupt- und 1 Ergänzungsübung.'],
 days:['Trainingsdagen {days}: gekozen uit jouw beschikbare dagen ({available}) met zoveel mogelijk rust ertussen.','Training days {days}: picked from your available days ({available}) with as much rest in between as possible.','Trainingstage {days}: aus deinen verfügbaren Tagen ({available}) mit möglichst viel Pause dazwischen gewählt.'],
 duration:['Geschatte duur ca. {min} min (incl. {overhead} min opwarmen en wisselen), binnen jouw {budget} minuten.','Estimated duration approx. {min} min (incl. {overhead} min warm-up and changeover), within your {budget} minutes.','Geschätzte Dauer ca. {min} Min. (inkl. {overhead} Min. Aufwärmen und Wechsel), innerhalb deiner {budget} Minuten.'],
 catalog:['Bron: catalogus {id} versie {version} (synthetisch, nog niet inhoudelijk gereviewd).','Source: catalogue {id} version {version} (synthetic, not yet content-reviewed).','Quelle: Katalog {id} Version {version} (synthetisch, noch nicht fachlich geprüft).'],
 proposalOnly:['Voorstel — er verandert niets totdat jij het bewaart, bevestigt en apart activeert.','Proposal — nothing changes until you save it, confirm it and activate it separately.','Vorschlag — nichts ändert sich, bis du ihn speicherst, bestätigst und separat aktivierst.'],
 deterministic:['Gemaakt met vaste regels uit de catalogus; er is geen externe AI gebruikt.','Made with fixed catalogue rules; no external AI was used.','Mit festen Katalogregeln erstellt; keine externe KI verwendet.'],
 bodyKept:['Lichaamsgegevens overgeslagen: je bewaarde gegevens blijven ongewijzigd.','Body data skipped: your saved data stays unchanged.','Körperdaten übersprungen: deine gespeicherten Daten bleiben unverändert.'],
 bodyUsed:['Je lichaamsgegevens worden alleen gebruikt voor het voedingsdeel van je plan.','Your body data is only used for the nutrition part of your plan.','Deine Körperdaten werden nur für den Ernährungsteil deines Plans verwendet.'],
 // Status explanations: explain and ask, never a fake plan.
 status:{
  needs_input:['Er ontbreekt nog een antwoord: {field}. Vul dat eerst in.','An answer is still missing: {field}. Please fill it in first.','Es fehlt noch eine Antwort: {field}. Bitte zuerst ausfüllen.'],
  range:{age:['Vul een leeftijd tussen {min} en {max} jaar in (hele jaren).','Enter an age between {min} and {max} years (whole years).','Gib ein Alter zwischen {min} und {max} Jahren an (ganze Jahre).'],
   height:['Vul een lengte tussen {min} en {max} cm in.','Enter a height between {min} and {max} cm.','Gib eine Größe zwischen {min} und {max} cm an.'],
   weight:['Vul een gewicht tussen {min} en {max} kg in.','Enter a weight between {min} and {max} kg.','Gib ein Gewicht zwischen {min} und {max} kg an.']},
  safety:['Je meldt klachten. Dan maak ik geen trainingsschema. Er is niets opgeslagen of gedeeld.','You report symptoms. Then I make no training schema. Nothing was saved or shared.','Du meldest Beschwerden. Dann erstelle ich keinen Trainingsplan. Es wurde nichts gespeichert oder geteilt.'],
  audience:['Deze intake en de voedingsregels zijn alleen voor volwassenen (18+). Er is geen schema gemaakt.','This intake and the nutrition rules are for adults (18+) only. No schema was made.','Diese Angaben und die Ernährungsregeln sind nur für Erwachsene (18+). Es wurde kein Plan erstellt.'],
  goal_link:['Voor "{goal}" bestaat een catalogusregel, maar jouw trainingskoppeling (versie {version}) staat nu op "{linked}". Een ander doel vraagt een nieuwe koppelingsversie; die kan deze app nog niet maken. Wil je starten met "{linked}"?','A catalogue rule exists for "{goal}", but your training link (version {version}) is currently set to "{linked}". Another goal needs a new link version, which this app cannot create yet. Do you want to start with "{linked}"?','Für "{goal}" gibt es eine Katalogregel, aber deine Trainingsverknüpfung (Version {version}) steht derzeit auf "{linked}". Ein anderes Ziel braucht eine neue Verknüpfungsversion, die diese App noch nicht erstellen kann. Möchtest du mit "{linked}" starten?'],
  days:['Je wilt {n} keer per week trainen, maar hebt {available} beschikbare dag(en) gekozen. Kies meer dagen of minder trainingen.','You want to train {n} times a week but chose {available} available day(s). Choose more days or fewer workouts.','Du willst {n}-mal pro Woche trainieren, hast aber {available} verfügbare(n) Tag(e) gewählt. Wähle mehr Tage oder weniger Trainings.'],
  no_fit:['Met de catalogusregel voor jouw antwoorden past een training niet in {budget} minuten. Er is geen kortere variant in de catalogus, dus ik verzin er geen.','With the catalogue rule for your answers a workout does not fit into {budget} minutes. The catalogue has no shorter variant, so I do not make one up.','Mit der Katalogregel für deine Antworten passt ein Training nicht in {budget} Minuten. Der Katalog hat keine kürzere Variante, also erfinde ich keine.'],
  no_equipment:['Met jouw materiaal en uitsluitingen is er voor een onderdeel van de training geen oefening in de catalogus.','With your equipment and exclusions the catalogue has no exercise for part of the workout.','Mit deiner Ausrüstung und deinen Ausschlüssen hat der Katalog für einen Teil des Trainings keine Übung.'],
  no_rule:['Voor deze combinatie van antwoorden heeft de catalogus geen (of meer dan één) regel. Ik kies dan niet zelf.','For this combination of answers the catalogue has no rule (or more than one). I do not choose one myself.','Für diese Kombination von Antworten hat der Katalog keine (oder mehr als eine) Regel. Ich wähle dann nicht selbst.'],
  consent:['Verwerking staat uit. Zonder toestemming maak ik geen schema.','Processing is turned off. Without consent I make no schema.','Die Verarbeitung ist aus. Ohne Einwilligung erstelle ich keinen Plan.'],
  source_unavailable:['De trainingscatalogus is nu niet geldig of verlopen. Er is geen schema gemaakt.','The training catalogue is currently not valid or has expired. No schema was made.','Der Trainingskatalog ist derzeit nicht gültig oder abgelaufen. Es wurde kein Plan erstellt.'],
  unavailable:['Dit kan ik met de huidige gegevens niet maken ({code}). Er is niets gewijzigd.','I cannot make this with the current data ({code}). Nothing was changed.','Das kann ich mit den aktuellen Daten nicht erstellen ({code}). Es wurde nichts geändert.']
 },
 // Own copy for the intake answer "recurring complaints". The shared registry key
 // `recurring` means something else (a chat context where the member first said the
 // complaints were over and then reported them again), so it is not used here.
 recurring:[['Je meldt terugkerende klachten. Bespreek die eerst met je trainer of een arts of fysiotherapeut, voordat je met een schema begint.',
   'Train later alleen binnen een pijnvrij bereik. Komt de klacht op tijdens het trainen, stop dan meteen.',
   'Dit is geen medisch advies en geen diagnose.'],
  ['You report recurring symptoms. Please discuss them with your trainer or a doctor or physiotherapist first, before you start a schema.',
   'Later, only train within a pain-free range. If the symptom comes up while training, stop right away.',
   'This is not medical advice and not a diagnosis.'],
  ['Du meldest wiederkehrende Beschwerden. Sprich sie zuerst mit deinem Trainer oder einem Arzt oder Physiotherapeuten ab, bevor du mit einem Plan beginnst.',
   'Trainiere später nur in einem schmerzfreien Bereich. Treten die Beschwerden beim Training auf, hör sofort auf.',
   'Das ist keine medizinische Beratung und keine Diagnose.']],
 emergency:['Zoek bij direct gevaar meteen hulp: bel 112.','In immediate danger, get help right away: call 112.','Bei unmittelbarer Gefahr sofort Hilfe holen: 112 anrufen.'],
 field:{goal:['doel','goal','Ziel'],experience:['ervaring','experience','Erfahrung'],frequency:['trainingen per week','workouts per week','Trainings pro Woche'],days:['beschikbare dagen','available days','verfügbare Tage'],minutes:['minuten per training','minutes per workout','Minuten pro Training'],equipment:['materiaal','equipment','Ausrüstung'],favorites:['voorkeursoefeningen','preferred exercises','bevorzugte Übungen'],excluded:['liever niet','rather not','lieber nicht'],avoid:['bewegingen die je vermijdt','movements you avoid','Bewegungen, die du vermeidest'],health:['klachten','symptoms','Beschwerden'],body:['lichaamsgegevens','body data','Körperdaten'],age:['leeftijd','age','Alter'],height:['lengte','height','Größe'],weight:['gewicht','weight','Gewicht']},
 suggest:{minutes:['Kies {value} minuten','Choose {value} minutes','{value} Minuten wählen'],goal:['Start met "{value}"','Start with "{value}"','Mit "{value}" starten'],frequency:['Kies {value} trainingen per week','Choose {value} workouts per week','{value} Trainings pro Woche wählen'],equipment:['Voeg {value} toe','Add {value}','{value} hinzufügen'],days:['Kies meer dagen','Choose more days','Mehr Tage wählen'],health:['Mijn antwoord aanpassen','Change my answer','Meine Antwort ändern'],body:['Lichaamsgegevens aanpassen','Change body data','Körperdaten ändern']},
 // Chips: what the chip does and why (Youri's tone, deterministic).
 chip:{
  shorter:['Korter per training','Shorter workouts','Kürzere Trainings'],
  fewer_days:['1 dag minder','1 day less','1 Tag weniger'],
  more_days:['1 dag meer','1 day more','1 Tag mehr'],
  focus_legs:['Meer focus op benen','More focus on legs','Mehr Fokus auf Beine'],
  focus_upper:['Meer focus op bovenlichaam','More focus on upper body','Mehr Fokus auf Oberkörper'],
  no_equipment:['Geen apparaten','No equipment','Keine Geräte']
 },
 chipWhy:{
  shorter:['Je trainingstijd gaat van {before} naar {after} minuten. Ik houd dezelfde catalogusregel aan; alleen je tijdsbudget wordt kleiner. Kort en goed is beter dan lang en overgeslagen.','Your workout time goes from {before} to {after} minutes. I keep the same catalogue rule; only your time budget gets smaller. Short and done beats long and skipped.','Deine Trainingszeit geht von {before} auf {after} Minuten. Ich behalte dieselbe Katalogregel; nur dein Zeitbudget wird kleiner. Kurz und gemacht schlägt lang und ausgelassen.'],
  fewer_days:['Van {before} naar {after} trainingen per week. Minder is soms meer: dit hou je vol.','From {before} to {after} workouts per week. Less is sometimes more: this you can keep up.','Von {before} auf {after} Trainings pro Woche. Weniger ist manchmal mehr: das hältst du durch.'],
  more_days:['Van {before} naar {after} trainingen per week. Meer prikkels, maar plan je rust er bewust tussen.','From {before} to {after} workouts per week. More stimulus, but plan your rest consciously.','Von {before} auf {after} Trainings pro Woche. Mehr Reize, aber plane deine Pausen bewusst ein.'],
  focus_legs:['Ik zet beenoefeningen bovenaan je voorkeuren, zodat de catalogus die eerst kiest waar dat binnen de regel kan.','I put leg exercises at the top of your preferences, so the catalogue picks them first where the rule allows it.','Ich setze Beinübungen an die Spitze deiner Vorlieben, damit der Katalog sie zuerst wählt, wo die Regel es erlaubt.'],
  focus_upper:['Ik zet bovenlichaamoefeningen bovenaan je voorkeuren, zodat de catalogus die eerst kiest waar dat binnen de regel kan.','I put upper-body exercises at the top of your preferences, so the catalogue picks them first where the rule allows it.','Ich setze Oberkörperübungen an die Spitze deiner Vorlieben, damit der Katalog sie zuerst wählt, wo die Regel es erlaubt.'],
  no_equipment:['Alleen een mat, dus oefeningen met je eigen lichaamsgewicht. Dan kun je overal trainen.','Only a mat, so bodyweight exercises. Then you can train anywhere.','Nur eine Matte, also Übungen mit dem eigenen Körpergewicht. Dann kannst du überall trainieren.']
 },
 alreadyFits:['Je schema (ca. {min} min) past ook in {budget} minuten, dus de oefeningen blijven gelijk.','Your schema (approx. {min} min) also fits into {budget} minutes, so the exercises stay the same.','Dein Plan (ca. {min} Min.) passt auch in {budget} Minuten, die Übungen bleiben also gleich.'],
 catalogSteps:['Let op: de catalogus kent alleen {options} trainingen per week, dus dit is geen stap van precies 1 dag.','Note: the catalogue only has {options} workouts per week, so this is not a step of exactly 1 day.','Hinweis: Der Katalog kennt nur {options} Trainings pro Woche, daher ist das kein Schritt von genau 1 Tag.'],
 chipBlocked:{
  already_shortest:['Je zit al op de kortste tijd uit de catalogus.','You are already at the shortest time in the catalogue.','Du bist schon bei der kürzesten Zeit im Katalog.'],
  already_fewest:['Minder trainingen per week kent de catalogus niet.','The catalogue has no option with fewer workouts per week.','Weniger Trainings pro Woche kennt der Katalog nicht.'],
  already_most:['Meer trainingen per week kent de catalogus niet.','The catalogue has no option with more workouts per week.','Mehr Trainings pro Woche kennt der Katalog nicht.'],
  already:['Dit is al zo ingesteld.','This is already set.','Das ist bereits so eingestellt.'],
  no_exercise:['Er is geen passende oefening voor deze focus met jouw keuzes.','There is no matching exercise for this focus with your choices.','Mit deinen Angaben gibt es keine passende Übung für diesen Fokus.'],
  not_feasible:['Dit levert met de catalogus geen geldig schema op.','This does not produce a valid schema with the catalogue.','Das ergibt mit dem Katalog keinen gültigen Plan.'],
  // Chips that would end without a valid schema (checked before they are offered).
  too_few_days:['Je koos {available} beschikbare dag(en); voor {n} trainingen per week heb je er {n} nodig. Kies eerst meer dagen bij "Zelf aanpassen".','You chose {available} available day(s); {n} workouts a week need {n}. First choose more days under "Adjust myself".','Du hast {available} verfügbare(n) Tag(e) gewählt; für {n} Trainings pro Woche brauchst du {n}. Wähle zuerst mehr Tage unter "Selbst anpassen".'],
  no_fit:['Dan past een training niet meer in je {budget} minuten.','Then a workout no longer fits into your {budget} minutes.','Dann passt ein Training nicht mehr in deine {budget} Minuten.'],
  no_equipment:['Dan is er met je keuzes niet voor elk deel van de training een oefening.','Then your choices leave part of the workout without an exercise.','Dann gibt es mit deinen Angaben nicht für jeden Teil des Trainings eine Übung.']
 },
 change:{
  field:['{field}: {before} → {after}','{field}: {before} → {after}','{field}: {before} → {after}'],
  day:['Training {n}: dag {before} → {after}','Workout {n}: day {before} → {after}','Training {n}: Tag {before} → {after}'],
  exercise:['Training {n}: {before} → {after}','Workout {n}: {before} → {after}','Training {n}: {before} → {after}'],
  dose:['Training {n}, {label}: {before} → {after}','Workout {n}, {label}: {before} → {after}','Training {n}, {label}: {before} → {after}'],
  duration:['Training {n}: ca. {before} → {after} min','Workout {n}: approx. {before} → {after} min','Training {n}: ca. {before} → {after} Min.'],
  sessions:['Aantal trainingen: {before} → {after}','Number of workouts: {before} → {after}','Anzahl Trainings: {before} → {after}'],
  none:['Het schema zelf blijft gelijk; alleen je antwoorden zijn aangepast.','The schema itself stays the same; only your answers changed.','Der Plan selbst bleibt gleich; nur deine Antworten wurden angepasst.'],
  noPlan:['Er is nu geen geldig schema; zie de uitleg hieronder.','There is no valid schema now; see the explanation below.','Es gibt jetzt keinen gültigen Plan; siehe Erklärung unten.']
 },
 // Coaching (AI entitlement only): short, personal, honest, direct, achievable.
 coach:{
  beginner:['We bouwen rustig op. {n} trainingen per week die je echt volhoudt, winnen het van een perfect plan dat na twee weken stopt.','We build up steadily. {n} workouts a week that you actually keep up beat a perfect plan that stops after two weeks.','Wir bauen ruhig auf. {n} Trainings pro Woche, die du wirklich durchziehst, schlagen einen perfekten Plan, der nach zwei Wochen endet.'],
  experienced:['Je weet hoe trainen voelt. Dan gaan we voor kwaliteit: elke set telt.','You know what training feels like. So we go for quality: every set counts.','Du weißt, wie sich Training anfühlt. Also gehen wir auf Qualität: jeder Satz zählt.'],
  goal:{fitness:['Doel: fitter worden. Dat bereik je met regelmaat, niet met uitputting.','Goal: getting fitter. You get there with consistency, not exhaustion.','Ziel: fitter werden. Das erreichst du mit Regelmäßigkeit, nicht mit Erschöpfung.'],
   muscle:['Doel: spieren opbouwen. Herhalingen netjes uitvoeren en volhouden is de sleutel.','Goal: building muscle. Clean reps and consistency are the key.','Ziel: Muskeln aufbauen. Saubere Wiederholungen und Durchhalten sind der Schlüssel.'],
   strength:['Doel: sterker worden. Techniek eerst, dan pas zwaarder.','Goal: getting stronger. Technique first, then heavier.','Ziel: stärker werden. Erst Technik, dann schwerer.']},
  close:['Zo begin je. Pas aan wat niet past, samen met mij of zelf. Jij beslist.','This is how you start. Adjust what does not fit, together with me or yourself. You decide.','So startest du. Pass an, was nicht passt, mit mir oder selbst. Du entscheidest.']
 }
};

// ---- options derived from the versioned catalog in the member's own state
function options(state){
 const c=state?.pair?.training?.fixture?.catalog;
 T.catalog(c,state.clock); // throws 'source' when invalid/expired
 return {catalog:{id:c.id,version:c.version,review:c.review,source:c.source},
  goals:[...T.goals],experiences:[...T.experiences],
  frequencies:[...new Set(c.layouts.map(l=>l.frequency))].sort((a,b)=>a-b),
  minutes:[...new Set(c.rules.flatMap(r=>r.minutes))].sort((a,b)=>a-b),
  days:[...T.days],equipment:[...new Set(c.exercises.map(e=>e.equipment))],
  exercises:c.exercises.map(e=>({id:e.id,label:clone(e.label),muscle:e.muscle,equipment:e.equipment,role:e.role,constraints:[...e.constraints]})),
  avoid:[...new Set(c.exercises.flatMap(e=>e.constraints))],health:[...HEALTH_CHOICES],
  linkGoal:state.pair.link.trainingGoal,linkVersion:state.pair.link.version,overheadSeconds:c.overhead_seconds,body:clone(BODY_RANGES)};
}
const blankAnswers=()=>({goal:null,experience:null,frequency:null,days:[],minutes:null,equipment:[],favorites:[],excluded:[],avoid:[],health:null,body:{age:null,height:null,weight:null}});

// Malformed input is a request error; incomplete input is an explained status.
function checkShape(a,o){
 if(!exact(a,ANSWER_KEYS)||!exact(a.body,BODY_KEYS))fail('fixture_request');
 const ids=o.exercises.map(e=>e.id),opt=(v,list)=>v===null||list.includes(v);
 if(!opt(a.goal,o.goals)||!opt(a.experience,o.experiences)||!opt(a.frequency,o.frequencies)||!opt(a.minutes,o.minutes)||!opt(a.health,o.health)||
  !uniqueIn(a.days,o.days)||!uniqueIn(a.equipment,o.equipment)||!uniqueIn(a.favorites,ids)||!uniqueIn(a.excluded,ids)||!uniqueIn(a.avoid,o.avoid)||
  a.favorites.some(x=>a.excluded.includes(x)))fail('fixture_request');
 for(const k of BODY_KEYS){const v=a.body[k];if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)))fail('fixture_request');}
}
function missing(a){
 for(const k of ['goal','experience','frequency','minutes','health'])if(a[k]===null)return k;
 if(!a.days.length)return 'days';if(!a.equipment.length)return 'equipment';
 // Age is required: the intake is for adults only (18+), and an empty age must not
 // bypass that check. Height and weight stay optional.
 if(a.body.age===null)return 'age';
 return null;
}
// Plausible adult ranges; the client shows the same values as min/max hints and
// the range message names them ("tussen 18 en 120 jaar"): the intake is 18+ only.
// A whole age from 1 to 17 is not a typo but a minor: that gets the separate,
// clear 18+ explanation (status 'audience') instead of the range message.
const BODY_RANGES=Object.freeze({age:Object.freeze({min:18,max:120}),height:Object.freeze({min:100,max:250}),weight:Object.freeze({min:30,max:300})});
const MINOR_AGE_MIN=1;
function bodyProblem(b){
 for(const k of BODY_KEYS){const v=b[k],r=BODY_RANGES[k];if(v===null)continue;
  if(k==='age'){if(!Number.isSafeInteger(v)||v<MINOR_AGE_MIN||v>r.max)return k;continue;}
  if(v<r.min||v>r.max)return k;}
 return null;
}
// Training days: deterministically keep as much rest between sessions as possible
// (largest minimal circular gap; ties -> earliest in the week). Membership of the
// member's available days is unchanged; only the order (build uses the first N).
function spreadDays(available,n){
 const idx=available.map(d=>T.days.indexOf(d)).sort((a,b)=>a-b);
 if(idx.length<=n)return idx.map(i=>T.days[i]);
 let best=null;
 const combos=(start,acc)=>{
  if(acc.length===n){
   const gaps=acc.map((x,i)=>((acc[(i+1)%n]-x+7)%7)||7),score=Math.min(...gaps),adjacent=gaps.filter(g=>g===1).length;
   if(!best||score>best.score||score===best.score&&adjacent<best.adjacent)best={score,adjacent,days:[...acc]};return;
  }
  for(let i=start;i<idx.length;i++)combos(i+1,[...acc,idx[i]]);
 };
 combos(0,[]);
 const chosen=best.days;
 return [...chosen,...idx.filter(i=>!chosen.includes(i))].map(i=>T.days[i]);
}
function intakes(state,a,o){
 const training=clone(state.pair.training.fixture.intake),nutrition=clone(state.pair.nutrition.fixture.intake);
 const avoided=o.exercises.filter(e=>e.constraints.some(c=>a.avoid.includes(c))).map(e=>e.id);
 const excluded=o.exercises.map(e=>e.id).filter(id=>a.excluded.includes(id)||avoided.includes(id));
 Object.assign(training,{goal:a.goal,experience:a.experience,days:spreadDays(a.days,a.frequency),frequency:a.frequency,minutes:a.minutes,
  equipment:o.equipment.filter(e=>a.equipment.includes(e)),favorites:a.favorites.filter(x=>!excluded.includes(x)),excluded});
 // The frozen pair adapter requires the nutrition frequency to equal the training one.
 nutrition.trainingFrequency={status:'known',value:a.frequency};
 const b=a.body;
 if(b.age!==null)nutrition.age={status:'known',value:b.age};
 if(b.height!==null)nutrition.height={status:'known',value:{value:b.height,unit:'cm'}};
 if(b.weight!==null)nutrition.weight={status:'known',value:{value:b.weight,unit:'kg'}};
 return {training,nutrition};
}
// The authority: exactly the existing domain transitions on a private clone.
function simulate(state,data){
 let s=D.transition(state,{action:'intake',data:clone(data)},'member');
 s=D.transition(s,{action:'build',data:{}},'member');
 if(s.review?.kind!=='joint_plan')fail('build');
 return s.review.target.training;
}
function classify(code){
 if(code==='goal')return 'goal_link';
 if(/time_budget/.test(code))return 'no_fit';
 if(/equipment|excluded/.test(code))return 'no_equipment';
 if(/rule_missing|rule_conflict|layout/.test(code))return 'no_rule';
 if(code==='consent')return 'consent';
 if(code==='safety'||code==='medical')return 'safety';
 if(/audience/.test(code))return 'audience';
 if(/source|expired/.test(code))return 'source_unavailable';
 return 'unavailable';
}
const label=(o,id,lang)=>pick(o.exercises.find(e=>e.id===id)?.label||[id,id,id],lang);
const list=(items,lang,map)=>items.map(x=>pick(map[x],lang)).join(', ');

function explainWeek(plan,state,a,o,lang,training){
 const c=state.pair.training.fixture.catalog,v={goal:pick(W.goal[a.goal],lang),experience:pick(W.experience[a.experience],lang)};
 const avoided=new Set(o.exercises.filter(e=>e.constraints.some(k=>a.avoid.includes(k))).map(e=>e.id));
 const sessions=plan.sessions.map((s,n)=>({index:n,day:s.day,seconds:s.seconds,minutes:Math.ceil(s.seconds/60),
  why:fill(pick(W.duration,lang),{min:Math.ceil(s.seconds/60),overhead:Math.round(c.overhead_seconds/60),budget:a.minutes}),
  exercises:s.exercises.map(x=>{
   const rule=c.rules.find(r=>r.id===x.rule),ex=o.exercises.find(e=>e.id===x.exercise),why=[pick(W.role[x.role],lang)];
   why.push(rule.reason[li(lang)]+' ('+rule.id+' v'+rule.version+')');
   why.push(fill(pick(W.dose,lang),{sets:x.sets,reps:x.reps,rest:x.rest,rule:rule.id,version:rule.version,...v}));
   why.push(training.favorites.includes(x.exercise)?pick(W.favorite,lang):fill(pick(W.first,lang),{equipment:pick(W.equipment[ex.equipment],lang)}));
   // Earlier catalogue alternatives that were not eligible, with the member's reason.
   for(const id of rule.alternatives){
    if(id===x.exercise)break;const alt=o.exercises.find(e=>e.id===id);let reason=null;
    if(avoided.has(id))reason=fill(pick(W.skipAvoid,lang),{what:alt.constraints.filter(k=>a.avoid.includes(k)).map(k=>pick(W.avoid[k],lang)).join(', ')});
    else if(training.excluded.includes(id))reason=pick(W.skipExcluded,lang);
    else if(!training.equipment.includes(alt.equipment))reason=fill(pick(W.skipEquipment,lang),{what:pick(W.equipment[alt.equipment],lang)});
    if(reason)why.push(fill(pick(W.skipped,lang),{label:label(o,id,lang),why:reason}));
   }
   return {id:x.exercise,label:clone(ex.label),role:x.role,muscle:ex.muscle,equipment:ex.equipment,sets:x.sets,reps:x.reps,rest:x.rest,rir:x.rir,rpe:x.rpe,
    rule:x.rule,ruleVersion:x.ruleVersion,seconds:x.seconds,favorite:training.favorites.includes(x.exercise),why};
  })}));
 const layout=c.layouts.find(l=>l.id===plan.layout);
 const chosen=plan.sessions.map(s=>s.day);
 const reasons=[fill(pick(W.layout,lang),{n:a.frequency,id:layout.id,version:layout.version}),
  fill(pick(W.days,lang),{days:list(chosen,lang,W.day),available:list(T.days.filter(d=>a.days.includes(d)),lang,W.day)}),
  fill(pick(W.catalog,lang),{id:c.id,version:c.version})];
 reasons.push(pick(Object.values(a.body).some(x=>x!==null)?W.bodyUsed:W.bodyKept,lang));
 return {sessions,reasons};
}
function coaching(a,plan,lang){
 const lines=[fill(pick(W.coach[a.experience],lang),{n:a.frequency}),pick(W.coach.goal[a.goal],lang),pick(W.coach.close,lang)];
 return {lines,source:'fixed_texts',external_ai:false};
}
function suggestion(field,value,lang,display){return {field,value,label:fill(pick(W.suggest[field],lang),{value:display??value})};}

// Core proposal. access = {ai:boolean}. Returns a public, serialisable object.
function propose(state,answers,lang,{ai=false}={}){
 li(lang);
 const base={synthetic_only:true,automatic_apply:false,external_ai:false,ai_personalised:ai===true,deterministic:pick(W.deterministic,lang)};
 let o;try{o=options(state);}catch{return {...base,status:'source_unavailable',explanation:pick(W.status.source_unavailable,lang),suggestions:[]};}
 checkShape(answers,o);
 const a=clone(answers);
 // Safety first: a reported complaint stops planning (existing registry copy).
 if(a.health!==null&&a.health!=='none')return {...base,status:'safety',explanation:pick(W.status.safety,lang),
  safety:[...(a.health==='recurring'?pick(W.recurring,lang):SAFETY[a.health]?.messages?.[LANGS[li(lang)]]||[]),pick(W.emergency,lang)],suggestions:[{field:'health',value:null,label:pick(W.suggest.health,lang)}]};
 const gap=missing(a);
 if(gap)return {...base,status:'needs_input',field:gap==='age'?'body':gap,explanation:fill(pick(W.status.needs_input,lang),{field:pick(W.field[gap],lang)}),
  suggestions:gap==='age'?[{field:'body',value:null,label:pick(W.suggest.body,lang)}]:[]};
 const bad=bodyProblem(a.body);
 if(bad)return {...base,status:'needs_input',field:'body',problem:'range',explanation:fill(pick(W.status.range[bad],lang),BODY_RANGES[bad]),
  suggestions:[{field:'body',value:null,label:pick(W.suggest.body,lang)}]};
 if(a.body.age!==null&&a.body.age<18)return {...base,status:'audience',explanation:pick(W.status.audience,lang),suggestions:[{field:'body',value:null,label:pick(W.suggest.body,lang)}]};
 if(state.consent!==true)return {...base,status:'consent',explanation:pick(W.status.consent,lang),suggestions:[]};
 if(a.goal!==o.linkGoal)return {...base,status:'goal_link',field:'goal',explanation:fill(pick(W.status.goal_link,lang),{goal:pick(W.goal[a.goal],lang),linked:pick(W.goal[o.linkGoal],lang),version:o.linkVersion}),
  suggestions:[suggestion('goal',o.linkGoal,lang,pick(W.goal[o.linkGoal],lang))]};
 if(a.days.length<a.frequency){
  const lower=o.frequencies.filter(f=>f<=a.days.length);
  return {...base,status:'conflict',field:'days',explanation:fill(pick(W.status.days,lang),{n:a.frequency,available:a.days.length}),
   suggestions:[{field:'days',value:null,label:pick(W.suggest.days,lang)},...(lower.length?[suggestion('frequency',lower.at(-1),lang)]:[])]};
 }
 const data=intakes(state,a,o);
 let plan;
 try{plan=simulate(state,data);}
 catch(e){
  const status=classify(e.message);
  const out={...base,status,code:e.message,explanation:fill(pick(W.status[status],lang),{budget:a.minutes,code:e.message}),suggestions:[]};
  if(status==='no_fit'){const m=o.minutes.find(m=>m>a.minutes&&feasible(state,{...a,minutes:m},o));if(m)out.suggestions.push(suggestion('minutes',m,lang));}
  if(status==='no_equipment')for(const eq of o.equipment.filter(x=>!a.equipment.includes(x)))
   if(feasible(state,{...a,equipment:[...a.equipment,eq]},o)){out.suggestions.push({...suggestion('equipment',[...a.equipment,eq],lang,pick(W.equipment[eq],lang))});break;}
  if(status==='goal_link')out.suggestions.push(suggestion('goal',o.linkGoal,lang,pick(W.goal[o.linkGoal],lang)));
  return out;
 }
 const week=explainWeek(plan,state,a,o,lang,data.training);
 return {...base,status:'proposal',answers:a,
  request:{action:'intake',data},then:['build','confirm','apply'],
  plan,plan_hash:D.hash(plan),catalog:o.catalog,layout:{id:plan.layout,version:plan.layoutVersion},budget_minutes:a.minutes,
  sessions:week.sessions,reasons:week.reasons,coaching:ai===true?coaching(a,plan,lang):null,
  proposal_only:pick(W.proposalOnly,lang)};
}
function feasible(state,a,o){try{simulate(state,intakes(state,a,o));return true;}catch{return false;}}

// ---- "Samen met Youri": deterministic answer adaptations within the catalog.
function chipAnswers(a,chip,o){
 const n=clone(a);
 if(chip==='shorter'){const m=o.minutes.filter(x=>x<a.minutes);if(!m.length)return {blocked:'already_shortest'};n.minutes=m.at(-1);}
 else if(chip==='fewer_days'){const f=o.frequencies.filter(x=>x<a.frequency);if(!f.length)return {blocked:'already_fewest'};n.frequency=f.at(-1);}
 else if(chip==='more_days'){const f=o.frequencies.filter(x=>x>a.frequency);if(!f.length)return {blocked:'already_most'};n.frequency=f[0];}
 else if(chip==='no_equipment'){if(a.equipment.length===1&&a.equipment[0]==='mat')return {blocked:'already'};n.equipment=['mat'];
  // Favourites that need equipment you no longer use are dropped, never swapped silently.
  n.favorites=a.favorites.filter(id=>o.exercises.find(e=>e.id===id).equipment==='mat');}
 else if(FOCUS[chip]){
  const avoided=new Set(o.exercises.filter(e=>e.constraints.some(k=>a.avoid.includes(k))).map(e=>e.id));
  const fav=o.exercises.filter(e=>FOCUS[chip].includes(e.muscle)&&!a.excluded.includes(e.id)&&!avoided.has(e.id)&&a.equipment.includes(e.equipment)).map(e=>e.id);
  if(!fav.length)return {blocked:'no_exercise'};
  if(JSON.stringify(fav)===JSON.stringify(a.favorites))return {blocked:'already'};
  n.favorites=fav;
 }else fail('fixture_request');
 return {answers:n};
}
function fieldText(field,value,o,lang){
 if(value===null||value===undefined)return '—';
 if(field==='goal')return pick(W.goal[value],lang);
 if(field==='experience')return pick(W.experience[value],lang);
 if(field==='days')return list(T.days.filter(d=>value.includes(d)),lang,W.day)||'—';
 if(field==='equipment')return list(value,lang,W.equipment)||'—';
 if(field==='avoid')return list(value,lang,W.avoid)||'—';
 if(field==='favorites'||field==='excluded')return value.map(id=>label(o,id,lang)).join(', ')||'—';
 return String(value);
}
function changes(before,after,ab,aa,o,lang){
 const out=[];
 for(const k of ['goal','experience','frequency','days','minutes','equipment','favorites','excluded','avoid'])
  if(JSON.stringify(ab[k])!==JSON.stringify(aa[k]))out.push({kind:'answer',field:k,text:fill(pick(W.change.field,lang),{field:pick(W.field[k],lang),before:fieldText(k,ab[k],o,lang),after:fieldText(k,aa[k],o,lang)})});
 if(before.status!=='proposal'||after.status!=='proposal'){if(after.status!=='proposal')out.push({kind:'plan',text:pick(W.change.noPlan,lang)});return out;}
 const pb=before.sessions,pa=after.sessions,planned=[];
 if(pb.length!==pa.length)planned.push({kind:'plan',text:fill(pick(W.change.sessions,lang),{before:pb.length,after:pa.length})});
 for(let i=0;i<Math.min(pb.length,pa.length);i++){
  const x=pb[i],y=pa[i],n=i+1;
  if(x.day!==y.day)planned.push({kind:'plan',text:fill(pick(W.change.day,lang),{n,before:pick(W.day[x.day],lang),after:pick(W.day[y.day],lang)})});
  for(let j=0;j<Math.min(x.exercises.length,y.exercises.length);j++){
   const e=x.exercises[j],f=y.exercises[j];
   if(e.id!==f.id)planned.push({kind:'plan',text:fill(pick(W.change.exercise,lang),{n,before:pick(e.label,lang),after:pick(f.label,lang)})});
   else if(e.sets!==f.sets||e.reps!==f.reps||e.rest!==f.rest)planned.push({kind:'plan',text:fill(pick(W.change.dose,lang),{n,label:pick(f.label,lang),before:e.sets+'×'+e.reps+' / '+e.rest+'s',after:f.sets+'×'+f.reps+' / '+f.rest+'s'})});
  }
  if(x.minutes!==y.minutes)planned.push({kind:'plan',text:fill(pick(W.change.duration,lang),{n,before:x.minutes,after:y.minutes})});
 }
 if(!planned.length)planned.push({kind:'plan',text:pick(W.change.none,lang)});
 return [...out,...planned];
}
// Chip availability for the current answers (each one simulated, nothing stored).
// A chip is only offered when its result is again a valid proposal; otherwise it
// is shown disabled with the reason (never a dead end that replaces the schema).
function chipOutcome(state,answers,id,o,lang,ai){
 const r=chipAnswers(answers,id,o);
 if(r.blocked)return {blocked:pick(W.chipBlocked[r.blocked],lang)};
 const after=propose(state,r.answers,lang,{ai});
 if(after.status==='proposal')return {answers:r.answers,after};
 const n=r.answers;
 const reason=after.status==='conflict'?fill(pick(W.chipBlocked.too_few_days,lang),{n:n.frequency,available:n.days.length})
  :after.status==='no_fit'?fill(pick(W.chipBlocked.no_fit,lang),{budget:n.minutes})
  :after.status==='no_equipment'?pick(W.chipBlocked.no_equipment,lang):pick(W.chipBlocked.not_feasible,lang);
 return {blocked:reason};
}
function chips(state,answers,lang,o=options(state)){
 return CHIPS.map(id=>{
  const r=chipOutcome(state,answers,id,o,lang,true);
  if(r.blocked)return {id,label:pick(W.chip[id],lang),available:false,reason:r.blocked};
  return {id,label:pick(W.chip[id],lang),available:true,reason:null};
 });
}
function adjust(state,answers,chip,lang,{ai=false}={}){
 if(ai!==true)fail('youri_locked');
 if(!CHIPS.includes(chip))fail('fixture_request');
 const o=options(state);checkShape(answers,o);
 const before=propose(state,answers,lang,{ai});
 const r=chipOutcome(state,answers,chip,o,lang,ai);
 if(r.blocked)return {status:'unchanged',chip,answers:clone(answers),proposal:before,reason:r.blocked,changes:[]};
 const after=r.after;
 let why=fill(pick(W.chipWhy[chip],lang),{before:chip==='shorter'?answers.minutes:answers.frequency,after:chip==='shorter'?r.answers.minutes:r.answers.frequency});
 if(['fewer_days','more_days'].includes(chip)&&Math.abs(r.answers.frequency-answers.frequency)!==1)why+=' '+fill(pick(W.catalogSteps,lang),{options:o.frequencies.join(' / ')});
 // Honest: a smaller budget does not shorten a plan that already fits it.
 if(chip==='shorter'&&before.status==='proposal'&&after.status==='proposal'&&JSON.stringify(before.plan.sessions)===JSON.stringify(after.plan.sessions))
  why+=' '+fill(pick(W.alreadyFits,lang),{min:Math.max(...after.sessions.map(s=>s.minutes)),budget:r.answers.minutes});
 return {status:'adjusted',chip,answers:r.answers,proposal:after,why,changes:changes(before,after,answers,r.answers,o,lang)};
}

// Onboarding phase from the member's own (server-read) domain state.
// The candidate seeds every workspace with a synthetic starter plan (history kind
// 'original'); "no active plan" therefore means: no plan the member has applied.
function phase(view){
 const s=view?.state;
 if(view?.role!=='member'||view.capabilities?.registration12===true||s?.route!=='B')return 'not_applicable';
 if(s.consent!==true)return 'consent';
 if(s.healthLatch===true)return 'safety';
 if((s.history||[]).some(h=>h.kind&&h.kind!=='original'))return 'active';
 if(s.review&&s.review.kind!=='checkin'){return s.review.member?'confirmed':'proposal_saved';}
 // Answers saved through `intake`, but no proposal built yet (e.g. interrupted).
 if(s.status==='reassess'&&(s.intakeHistory||[]).length>1)return 'intake_saved';
 return 'intake';
}
module.exports=Object.freeze({propose,adjust,chips,phase,options,blankAnswers,spreadDays,intakes,simulate,CHIPS,HEALTH_CHOICES,ANSWER_KEYS,BODY_RANGES,WORDS:W});
