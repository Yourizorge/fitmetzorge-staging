'use strict';
// Youri AI onboarding intake (claude/youri-intake). Browser display only.
// One question per screen, progress, back button, NL/EN/DE, light/dark via the
// app theme. The server decides eligibility, access and the (catalog-bound)
// proposal. Saving uses the EXISTING domain actions supplied by the host
// (intake -> build); confirming and the separate activation stay in Voorstel.
// Nothing is saved, confirmed or applied automatically.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZYouriOnboarding=api;})(globalThis,()=>{
 const LANGS=['nl','en','de'];
 const w={
  brand:['Youri AI','Youri AI','Youri AI'],standard:['Intake','Intake','Angaben'],
  welcomeTitle:['Welkom! Laten we je eerste schema maken','Welcome! Let us build your first schema','Willkommen! Lass uns deinen ersten Plan erstellen'],
  welcomeAi:['Hoi, ik ben Youri. Met een paar korte vragen maak ik een eerste schema voor je, uit onze vaste trainingscatalogus. Eerlijk en haalbaar. Jij beslist over elke stap.','Hi, I am Youri. With a few short questions I make a first schema for you from our fixed training catalogue. Honest and achievable. You decide every step.','Hi, ich bin Youri. Mit ein paar kurzen Fragen erstelle ich dir einen ersten Plan aus unserem festen Trainingskatalog. Ehrlich und machbar. Du entscheidest jeden Schritt.'],
  welcomeStd:['Met een paar korte vragen maken we een standaardschema voor je uit onze vaste trainingscatalogus. Jij beslist over elke stap.','With a few short questions we make a standard schema for you from our fixed training catalogue. You decide every step.','Mit ein paar kurzen Fragen erstellen wir dir einen Standardplan aus unserem festen Trainingskatalog. Du entscheidest jeden Schritt.'],
  start:['Start','Start','Starten'],later:['Later','Later','Später'],next:['Volgende','Next','Weiter'],back:['Terug','Back','Zurück'],skip:['Overslaan','Skip','Überspringen'],
  progress:['Vraag {n} van {total}','Question {n} of {total}','Frage {n} von {total}'],
  resumeTitle:['Je intake staat nog open','Your intake is still open','Deine Angaben sind noch offen'],resume:['Verder met de intake','Continue the intake','Angaben fortsetzen'],
  loading:['Laden…','Loading…','Wird geladen…'],working:['Even rekenen…','Working it out…','Wird berechnet…'],
  failed:['Dat lukte niet. Er is niets gewijzigd. Probeer het opnieuw.','That did not work. Nothing was changed. Please try again.','Das hat nicht geklappt. Es wurde nichts geändert. Bitte erneut versuchen.'],
  optional:['Optioneel','Optional','Optional'],
  q:{
   goal:['Wat is je belangrijkste doel?','What is your main goal?','Was ist dein wichtigstes Ziel?'],
   experience:['Hoeveel ervaring heb je met krachttraining?','How much strength-training experience do you have?','Wie viel Erfahrung hast du mit Krafttraining?'],
   frequency:['Hoe vaak per week wil je trainen?','How often per week do you want to train?','Wie oft pro Woche möchtest du trainieren?'],
   days:['Op welke dagen kun je trainen?','On which days can you train?','An welchen Tagen kannst du trainieren?'],
   minutes:['Hoeveel minuten heb je per training?','How many minutes do you have per workout?','Wie viele Minuten hast du pro Training?'],
   equipment:['Waar en waarmee train je?','Where and with what do you train?','Wo und womit trainierst du?'],
   preferences:['Zijn er oefeningen die je graag of juist liever niet doet?','Are there exercises you like or would rather not do?','Gibt es Übungen, die du gern oder lieber nicht machst?'],
   limits:['Zijn er bewegingen die je wilt vermijden?','Are there movements you want to avoid?','Gibt es Bewegungen, die du vermeiden möchtest?'],
   allergies:['Heb je een voedselallergie of iets dat je niet mag eten?','Do you have a food allergy or something you must not eat?','Hast du eine Lebensmittelallergie oder etwas, das du nicht essen darfst?'],
   health:['Heb je op dit moment klachten, pijn of een blessure?','Do you currently have symptoms, pain or an injury?','Hast du derzeit Beschwerden, Schmerzen oder eine Verletzung?'],
   body:['Hoe oud ben je? Lengte en gewicht mag je ook invullen.','How old are you? You may also enter your height and weight.','Wie alt bist du? Größe und Gewicht kannst du auch angeben.'],
   summary:['Klopt dit?','Is this right?','Stimmt das?']
  },
  help:{
   goal:['Kies er één. Je kunt dit later aanpassen.','Pick one. You can change it later.','Wähle eins. Du kannst es später ändern.'],
   experience:['Een eerlijk antwoord helpt om goed te starten.','An honest answer helps you start well.','Eine ehrliche Antwort hilft beim guten Start.'],
   frequency:['De catalogus heeft schema\'s voor {options} trainingen per week.','The catalogue has schemas for {options} workouts per week.','Der Katalog hat Pläne für {options} Trainings pro Woche.'],
   days:['Kies minstens {n} dagen. De trainingen worden met zoveel mogelijk rust ertussen verdeeld.','Choose at least {n} days. Workouts are spread with as much rest in between as possible.','Wähle mindestens {n} Tage. Die Trainings werden mit möglichst viel Pause verteilt.'],
   minutes:['Inclusief opwarmen en wisselen.','Including warm-up and changeover.','Inklusive Aufwärmen und Wechsel.'],
   equipment:['Kies een startpunt en vink aan wat je hebt.','Pick a starting point and tick what you have.','Wähle einen Ausgangspunkt und hake an, was du hast.'],
   preferences:['Optioneel. Voorkeuren gaan voor; "liever niet" wordt overgeslagen.','Optional. Preferences go first; "rather not" is skipped.','Optional. Vorlieben gehen vor; "lieber nicht" wird übersprungen.'],
   limits:['Optioneel. Oefeningen met deze bewegingen worden overgeslagen. Dit is geen medische beoordeling.','Optional. Exercises with these movements are skipped. This is not a medical assessment.','Optional. Übungen mit diesen Bewegungen werden übersprungen. Das ist keine medizinische Beurteilung.'],
   allergies:['Optioneel. Youri AI houdt hier direct rekening mee bij voedingsschema\'s. Je kunt het later aanpassen bij Mijn schema\'s.','Optional. Youri AI takes this into account straight away in nutrition schemas. You can change it later under My schemas.','Optional. Youri AI berücksichtigt das sofort bei Ernährungsplänen. Du kannst es später unter Meine Pläne ändern.'],
   health:['Bij klachten wordt er geen trainingsschema gemaakt. Er wordt geen diagnose gesteld en niets automatisch gedeeld.','With symptoms no training schema is made. No diagnosis is made and nothing is shared automatically.','Bei Beschwerden wird kein Trainingsplan erstellt. Es wird keine Diagnose gestellt und nichts automatisch geteilt.'],
   body:['Je leeftijd is nodig: deze intake is alleen voor volwassenen (18+). Lengte en gewicht zijn optioneel en alleen voor het voedingsdeel; leeg laten mag, dan blijven je bewaarde gegevens staan.','Your age is needed: this intake is for adults only (18+). Height and weight are optional and only for the nutrition part; leaving them empty is fine, your saved data then stays as it is.','Dein Alter wird gebraucht: diese Angaben sind nur für Erwachsene (18+). Größe und Gewicht sind optional und nur für den Ernährungsteil; leer lassen ist okay, deine gespeicherten Daten bleiben dann bestehen.'],
   summary:['Controleer je antwoorden. Met "Wijzig" ga je terug naar die vraag.','Check your answers. "Change" takes you back to that question.','Prüfe deine Antworten. Mit "Ändern" gehst du zu der Frage zurück.']
  },
  coach:{
   goal:['Eén duidelijk doel werkt beter dan drie halve.','One clear goal beats three half ones.','Ein klares Ziel schlägt drei halbe.'],
   experience:['Liever rustig starten dan na twee weken afhaken.','Better to start steady than to drop out after two weeks.','Lieber ruhig starten als nach zwei Wochen aufgeben.'],
   frequency:['Kies wat je ook in een drukke week haalt. Daar bouwen we op.','Pick what you also manage in a busy week. That is what we build on.','Wähle, was du auch in einer vollen Woche schaffst. Darauf bauen wir.'],
   days:['Rust hoort bij trainen. Daar plan ik op.','Rest is part of training. I plan for it.','Pause gehört zum Training. Ich plane sie ein.'],
   minutes:['Eerlijk zijn over je tijd is de beste start.','Being honest about your time is the best start.','Ehrlich zu deiner Zeit zu sein ist der beste Start.'],
   equipment:['Geen spullen? Geen excuus. We vinden wat past.','No equipment? No excuse. We find what fits.','Keine Geräte? Keine Ausrede. Wir finden, was passt.'],
   preferences:['Wat je leuk vindt, hou je langer vol.','What you enjoy, you keep up longer.','Was dir Spaß macht, hältst du länger durch.'],
   limits:['Slim trainen is ook weten wat je laat.','Training smart also means knowing what to leave out.','Klug trainieren heißt auch wissen, was man weglässt.'],
   allergies:['Wat je niet verdraagt, komt niet op je bord.','What does not agree with you stays off your plate.','Was du nicht verträgst, kommt nicht auf deinen Teller.'],
   health:['Veiligheid eerst. Altijd.','Safety first. Always.','Sicherheit zuerst. Immer.'],
   body:['Je leeftijd vraag ik voor je veiligheid. De rest alleen als je wilt.','I ask your age for your safety. The rest only if you want to.','Dein Alter frage ich für deine Sicherheit. Der Rest nur, wenn du willst.'],
   summary:['Ziet er goed uit. Zal ik een voorstel maken?','Looks good. Shall I make a proposal?','Sieht gut aus. Soll ich einen Vorschlag machen?']
  },
  goal:{fitness:['Fitter worden','Get fitter','Fitter werden'],muscle:['Spieren opbouwen','Build muscle','Muskeln aufbauen'],strength:['Sterker worden','Get stronger','Stärker werden']},
  experience:{beginner:['Beginner — net begonnen of lang niet getraind','Beginner — just started or not trained in a while','Einsteiger — gerade angefangen oder lange nicht trainiert'],experienced:['Ervaren — ik train al een tijd regelmatig','Experienced — I have trained regularly for a while','Erfahren — ich trainiere schon länger regelmäßig']},
  perWeek:['{n}× per week','{n}× per week','{n}× pro Woche'],minutesN:['{n} minuten','{n} minutes','{n} Minuten'],
  day:{mon:['Maandag','Monday','Montag'],tue:['Dinsdag','Tuesday','Dienstag'],wed:['Woensdag','Wednesday','Mittwoch'],thu:['Donderdag','Thursday','Donnerstag'],fri:['Vrijdag','Friday','Freitag'],sat:['Zaterdag','Saturday','Samstag'],sun:['Zondag','Sunday','Sonntag']},
  equipment:{mat:['Mat','Mat','Matte'],dumbbell:['Dumbbells','Dumbbells','Kurzhanteln'],band:['Elastiek','Resistance band','Widerstandsband']},
  presets:[[['Thuis, zonder spullen','At home, no equipment','Zu Hause, ohne Geräte'],['mat']],[['Thuis met dumbbells','At home with dumbbells','Zu Hause mit Kurzhanteln'],['mat','dumbbell']],[['Alles beschikbaar','Everything available','Alles vorhanden'],['mat','dumbbell','band']]],
  pref:{neutral:['—','—','—'],favorite:['Graag','Like','Gern'],excluded:['Liever niet','Rather not','Lieber nicht']},
  avoid:{deep_knee:['Diep door de knieën zakken','Deep knee bending','Tiefe Kniebeugung'],overhead:['Gewicht boven je hoofd drukken','Pressing weight overhead','Gewicht über Kopf drücken']},
  health:{none:['Nee, geen klachten','No, no symptoms','Nein, keine Beschwerden'],current:['Ja, ik heb nu klachten of pijn','Yes, I have symptoms or pain now','Ja, ich habe jetzt Beschwerden oder Schmerzen'],recurring:['Ik heb terugkerende klachten','I have recurring symptoms','Ich habe wiederkehrende Beschwerden'],unclassified:['Weet ik niet / iets anders','Not sure / something else','Weiß nicht / etwas anderes']},
  body:{age:['Leeftijd (jaren)','Age (years)','Alter (Jahre)'],height:['Lengte (cm)','Height (cm)','Größe (cm)'],weight:['Gewicht (kg)','Weight (kg)','Gewicht (kg)']},
  summaryLabels:{allergies:['Allergieën','Allergies','Allergien'],goal:['Doel','Goal','Ziel'],experience:['Ervaring','Experience','Erfahrung'],frequency:['Trainingen per week','Workouts per week','Trainings pro Woche'],days:['Dagen','Days','Tage'],minutes:['Minuten','Minutes','Minuten'],equipment:['Materiaal','Equipment','Ausrüstung'],preferences:['Voorkeuren','Preferences','Vorlieben'],limits:['Vermijden','Avoid','Vermeiden'],health:['Klachten','Symptoms','Beschwerden'],body:['Lichaam','Body','Körper']},
  change:['Wijzig','Change','Ändern'],none:['Geen','None','Keine'],
  allergy:{peanut:['Pinda','Peanut','Erdnuss'],nuts:['Noten','Tree nuts','Nüsse'],milk:['Melk / zuivel','Milk / dairy','Milch / Milchprodukte'],lactose:['Lactose','Lactose','Laktose'],
   gluten:['Gluten','Gluten','Gluten'],egg:['Ei','Egg','Ei'],fish:['Vis','Fish','Fisch'],shellfish:['Schaaldieren','Shellfish','Schalentiere'],soy:['Soja','Soy','Soja'],sesame:['Sesam','Sesame','Sesam']},
  allergyOther:['Iets anders (met komma\'s)','Something else (commas)','Etwas anderes (mit Kommas)'],
  makeAi:['Laat Youri een voorstel maken','Let Youri make a proposal','Youri einen Vorschlag machen lassen'],makeStd:['Maak mijn voorstel','Make my proposal','Meinen Vorschlag erstellen'],
  proposalAi:['Youri\'s voorstel voor jou','Youri\'s proposal for you','Youris Vorschlag für dich'],proposalStd:['Je standaardschema (voorstel)','Your standard schema (proposal)','Dein Standardplan (Vorschlag)'],
  why:['Waarom dit schema','Why this schema','Warum dieser Plan'],whyExercise:['Waarom deze oefening','Why this exercise','Warum diese Übung'],
  workout:['Training {n} — {day} · ca. {min} min','Workout {n} — {day} · approx. {min} min','Training {n} — {day} · ca. {min} Min.'],
  dose:['{sets} × {reps} · {rest} s rust','{sets} × {reps} · {rest} s rest','{sets} × {reps} · {rest} s Pause'],
  together:['Samen met Youri aanpassen','Adjust together with Youri','Gemeinsam mit Youri anpassen'],
  togetherHelp:['Kies een aanpassing. Youri rekent opnieuw binnen de catalogusregels en laat zien wat er verandert en waarom.','Pick an adjustment. Youri recalculates within the catalogue rules and shows what changes and why.','Wähle eine Anpassung. Youri rechnet innerhalb der Katalogregeln neu und zeigt, was sich ändert und warum.'],
  changedTitle:['Wat er veranderde en waarom','What changed and why','Was sich geändert hat und warum'],
  undo:['Vorige versie terugzetten','Restore previous version','Vorige Version wiederherstellen'],
  kept:['Je huidige schema blijft staan.','Your current schema stays as it is.','Dein aktueller Plan bleibt bestehen.'],
  rangeHint:['{min}–{max}','{min}–{max}','{min}–{max}'],
  offerTitle:['Samen met Youri aanpassen hoort bij Youri AI','Adjusting together with Youri is part of Youri AI','Gemeinsam mit Youri anpassen gehört zu Youri AI'],
  offerText:['Je standaardschema kun je zelf aanpassen. Wil je dat Youri persoonlijk meedenkt?','You can adjust your standard schema yourself. Want Youri to think along personally?','Deinen Standardplan kannst du selbst anpassen. Möchtest du, dass Youri persönlich mitdenkt?'],
  offerButton:['Probeer 30 dagen gratis','Try 30 days free','30 Tage kostenlos testen'],
  offerLocal:['In deze lokale testversie wordt geen proefperiode gestart en niets betaald. Er is niets gewijzigd.','In this local test version no trial is started and nothing is paid. Nothing was changed.','In dieser lokalen Testversion wird keine Testphase gestartet und nichts bezahlt. Es wurde nichts geändert.'],
  lockedUnknown:['Persoonlijke Youri AI staat uit: je toegang kon niet worden bevestigd. Het standaardschema en zelf aanpassen werken wel.','Personal Youri AI is off: your access could not be confirmed. The standard schema and adjusting yourself still work.','Persönliches Youri AI ist aus: dein Zugang konnte nicht bestätigt werden. Standardplan und eigenes Anpassen funktionieren trotzdem.'],
  self:['Zelf aanpassen','Adjust myself','Selbst anpassen'],
  selfHelp:['Pas je antwoorden aan en maak opnieuw een voorstel. Na bewaren kun je in Voorstel ook oefeningen wisselen binnen de catalogus.','Change your answers and make a new proposal. After saving you can also swap exercises within the catalogue in Proposal.','Ändere deine Antworten und erstelle einen neuen Vorschlag. Nach dem Speichern kannst du unter Vorschlag auch Übungen im Katalog tauschen.'],
  save:['Bewaar dit voorstel','Save this proposal','Diesen Vorschlag speichern'],
  saving:['Bewaren: eerst je antwoorden, dan het voorstel…','Saving: first your answers, then the proposal…','Speichern: zuerst deine Antworten, dann der Vorschlag…'],
  saveFailed:['Bewaren is niet bevestigd. Controleer de melding bovenaan; er wordt niets automatisch herhaald.','Saving was not confirmed. Check the message at the top; nothing is retried automatically.','Speichern wurde nicht bestätigt. Prüfe die Meldung oben; nichts wird automatisch wiederholt.'],
  savedTitle:['Je voorstel staat klaar','Your proposal is ready','Dein Vorschlag ist bereit'],
  savedSteps:[['Antwoorden en voorstel bewaard','Answers and proposal saved','Antworten und Vorschlag gespeichert'],['Bekijk en bevestig het voorstel','Review and confirm the proposal','Vorschlag prüfen und bestätigen'],['Activeer je schema apart','Activate your schema separately','Plan separat aktivieren']],
  matches:['Dit is precies het schema dat je net zag.','This is exactly the schema you just saw.','Das ist genau der Plan, den du gerade gesehen hast.'],
  differs:['Let op: het bewaarde voorstel wijkt af van wat je zag. Controleer het in Voorstel.','Note: the saved proposal differs from what you saw. Check it in Proposal.','Achtung: Der gespeicherte Vorschlag weicht ab. Prüfe ihn unter Vorschlag.'],
  openReview:['Naar Voorstel','Go to Proposal','Zum Vorschlag'],redo:['Intake opnieuw doen','Redo the intake','Angaben neu machen'],
  confirmedTitle:['Bevestigd — nog niet actief','Confirmed — not active yet','Bestätigt — noch nicht aktiv'],
  confirmedText:['Je hebt het voorstel bevestigd. Activeer het apart in Voorstel; pas dan wordt het je actieve schema.','You confirmed the proposal. Activate it separately in Proposal; only then does it become your active schema.','Du hast den Vorschlag bestätigt. Aktiviere ihn separat unter Vorschlag; erst dann wird er dein aktiver Plan.'],
  intakeSavedTitle:['Je antwoorden zijn bewaard','Your answers are saved','Deine Antworten sind gespeichert'],
  intakeSavedText:['Er is nog geen voorstel gemaakt. Maak het nu; het blijft een voorstel tot je bevestigt en apart activeert.','No proposal has been made yet. Make it now; it stays a proposal until you confirm and activate it separately.','Es wurde noch kein Vorschlag erstellt. Erstelle ihn jetzt; er bleibt ein Vorschlag, bis du bestätigst und separat aktivierst.'],
  build:['Maak het voorstel','Make the proposal','Vorschlag erstellen'],
  safetyTitle:['Geen trainingsschema bij gemelde klachten','No training schema with reported symptoms','Kein Trainingsplan bei gemeldeten Beschwerden'],
  safetyText:['Je hebt een gezondheidsklacht gemeld. Youri maakt dan geen trainingsvoorstellen. Train niet door bij ernstige klachten en zoek hulp; bel 112 bij nood.','You reported a health complaint. Youri then makes no training proposals. Do not keep training with serious complaints and seek help; call 112 in an emergency.','Du hast eine Beschwerde gemeldet. Youri macht dann keine Trainingsvorschläge. Trainiere bei ernsthaften Beschwerden nicht weiter und hol dir Hilfe; im Notfall 112.'],
  backToAnswers:['Terug naar je antwoorden','Back to your answers','Zurück zu deinen Antworten'],
  rir:['RIR {n}','RIR {n}','RIR {n}'],rpe:['RPE {n}','RPE {n}','RPE {n}'],
  // Heading above an explained result that is no proposal (never "Klopt dit?",
  // which is the heading of the answer summary).
  statusTitle:{
   fix:['Pas dit nog aan','Please adjust this','Bitte noch anpassen'],
   audience:['Alleen voor volwassenen (18+)','Adults only (18+)','Nur für Erwachsene (18+)'],
   none:['Nog geen schema','No schema yet','Noch kein Plan']
  },
  noEquipment:['Geen materiaal','No equipment','Keine Ausrüstung']
 };
 // Display-only equipment per exercise where the shared training catalogue
 // (training-rules-demo, not part of youri_ai_v1) lists something the exercise
 // does not really need. The catalogue data and plan logic are unchanged.
 const SHOWN_EQUIPMENT={wallpress:null};
 const statusTitleKey=p=>p.status==='safety'?null:p.status==='audience'?'audience':['needs_input','conflict','goal_link'].includes(p.status)?'fix':'none';
 const QUESTIONS=['goal','experience','frequency','days','minutes','equipment','preferences','limits','health','allergies','body'];
 const ALLERGIES=['peanut','nuts','milk','lactose','gluten','egg','fish','shellfish','soy','sesame'];
 const STEPS=['welcome',...QUESTIONS,'summary','proposal'];
 // Days: at least as many available days as chosen workouts (the help text says so).
 // Age is required (18+ check must not be bypassed by leaving it empty).
 const REQUIRED={goal:a=>a.goal!==null,experience:a=>a.experience!==null,frequency:a=>a.frequency!==null,days:a=>a.days.length>0&&a.days.length>=(a.frequency||1),minutes:a=>a.minutes!==null,equipment:a=>a.equipment.length>0,health:a=>a.health!==null,body:a=>a.body.age!==null};
 // "Overslaan" clears the answers of that step, so a skipped step is really empty.
 const SKIP={preferences:a=>{a.favorites=[];a.excluded=[];},limits:a=>{a.avoid=[];}};
 const FIELD_STEP={goal:'goal',experience:'experience',frequency:'frequency',days:'days',minutes:'minutes',equipment:'equipment',favorites:'preferences',excluded:'preferences',avoid:'limits',health:'health',body:'body',age:'body'};
 const sessions=new Map(); // in-memory only, per actor/workspace/session epoch
 const L=x=>[0,1,2].includes(x)?x:0;
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>String(v[k]));
 const clone=x=>JSON.parse(JSON.stringify(x));

 function create({document,host,key,language,read,propose,adjust,save,build,openReview,welcomeExtra=null,allergies=null}){
  let alive=true,data=null;
  const lang=L(language()),code=LANGS[lang],t=x=>x[lang];
  if(!sessions.has(key)){for(const k of [...sessions.keys()])if(k.split('|')[0]===key.split('|')[0])sessions.delete(k);sessions.set(key,{step:'welcome',answers:null,proposal:null,chips:[],change:null,history:[],dismissed:false,savedHash:null,lang:code,offer:false,error:null});}
  const S=sessions.get(key);
  const content=document.getElementById('content');
  const root=document.createElement('section');root.className='fmz-youri-onboarding';root.setAttribute('aria-labelledby','yo-title');host.append(root);
  const el=(tag,text,cls,parent=root,attrs={})=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;};
  const btn=(text,cls,parent,onClick)=>{const b=el('button',text,cls,parent,{type:'button'});b.addEventListener('click',e=>{e.preventDefault();if(alive)onClick(b);});return b;};
  const takeover=on=>{host.classList.toggle('yo-takeover',on);content?.classList.toggle('yo-onboarding-active',on);};
  const status=()=>{const p=el('p',S.error,'yo-status',root,{role:'status','aria-live':'polite'});return p;};
  root.textContent=t(w.loading);
  const ai=()=>data?.access?.ai===true;

  function header(parent=root){
   const head=el('div',null,'yo-head',parent);
   const img=el('img',null,'yo-avatar',head,{alt:'',width:'56',height:'56',decoding:'async'});img.src=data.avatar||'/youri-ai-avatar.webp';
   const names=el('div',null,null,head);el('p',t(ai()?w.brand:w.standard),'yo-brand',names);
   return head;
  }
  function focusTitle(){const h=root.querySelector('#yo-title');if(h){h.setAttribute('tabindex','-1');try{h.focus({preventScroll:false});}catch{}}}
  // Allergies are kept apart from the plan answers: they go straight to Youri AI's profile when the member moves on.
  const allergy=()=>S.allergy||(S.allergy={codes:[],other:''});
  function go(step){if(S.step==='allergies'&&step!=='allergies'&&allergies){const x=allergy();Promise.resolve(allergies({codes:[...x.codes],other:x.other.slice(0,300)})).catch(()=>{});}
   S.step=step;S.error=null;paint();focusTitle();}
  function questionFrame(step){
   root.replaceChildren();header();
   const i=QUESTIONS.indexOf(step);
   if(i>=0){const p=el('div',null,'yo-progress');el('p',fill(t(w.progress),{n:i+1,total:QUESTIONS.length}),'yo-progress-text',p);const bar=el('progress',null,null,p,{max:String(QUESTIONS.length),'aria-hidden':'true'});bar.value=i+1;}
   const h=el('h2',t(w.q[step]),null,root);h.id='yo-title';
   el('p',fill(t(w.help[step]),{options:(data.options?.frequencies||[]).join(' / '),n:S.answers.frequency||1}),'yo-help');
   if(ai())el('p',t(w.coach[step]),'yo-coach');
   return el('div',null,'yo-body');
  }
  function nav(body,step,{canSkip=false}={}){
   const row=el('div',null,'yo-actions',root);
   btn(t(w.back),null,row,()=>go(STEPS[STEPS.indexOf(step)-1]));
   const ok=REQUIRED[step]?REQUIRED[step](S.answers):true;
   const next=btn(t(w.next),'yo-primary',row,()=>{if(!REQUIRED[step]||REQUIRED[step](S.answers))go(STEPS[STEPS.indexOf(step)+1]);});
   next.disabled=!ok;
   if(canSkip)btn(t(w.skip),null,row,()=>{SKIP[step]?.(S.answers);if(step==='allergies')S.allergy={codes:[],other:''};go(STEPS[STEPS.indexOf(step)+1]);});
   btn(t(w.later),'yo-later',row,()=>{S.dismissed=true;paint();});
   return next;
  }
  function radios(body,name,values,labelOf,current,onPick){
   const fs=el('fieldset',null,'yo-choices',body);el('legend',t(w.q[name]),'yo-visually-hidden',fs);
   for(const v of values){const lab=el('label',null,'yo-choice',fs);const input=el('input',null,null,lab,{type:'radio',name:'yo-'+name,value:String(v)});input.checked=current===v;
    input.addEventListener('change',()=>{onPick(v);paint();root.querySelector(`input[name="yo-${name}"][value="${v}"]`)?.focus();});el('span',labelOf(v),null,lab);}
   return fs;
  }
  function checks(body,name,values,labelOf,selected,onToggle,legend){
   const fs=el('fieldset',null,'yo-choices',body);el('legend',legend||t(w.q[name]),'yo-visually-hidden',fs);
   for(const v of values){const lab=el('label',null,'yo-choice',fs);const input=el('input',null,null,lab,{type:'checkbox',name:'yo-'+name,value:v});input.checked=selected.includes(v);
    input.addEventListener('change',()=>{onToggle(v,input.checked);paint();root.querySelector(`input[name="yo-${name}"][value="${v}"]`)?.focus();});el('span',labelOf(v),null,lab);}
   return fs;
  }
  const toggle=(list,v,on)=>{const set=list.filter(x=>x!==v);if(on)set.push(v);return set;};
  const exLabel=id=>t(data.options.exercises.find(e=>e.id===id)?.label||[id,id,id]);

  function paintQuestion(step){
   const a=S.answers,o=data.options,body=questionFrame(step);
   if(step==='goal')radios(body,'goal',o.goals,v=>t(w.goal[v]),a.goal,v=>a.goal=v);
   if(step==='experience')radios(body,'experience',o.experiences,v=>t(w.experience[v]),a.experience,v=>a.experience=v);
   if(step==='frequency')radios(body,'frequency',o.frequencies,v=>fill(t(w.perWeek),{n:v}),a.frequency,v=>a.frequency=v);
   if(step==='days')checks(body,'days',o.days,v=>t(w.day[v]),a.days,(v,on)=>a.days=o.days.filter(d=>toggle(a.days,v,on).includes(d)));
   if(step==='minutes')radios(body,'minutes',o.minutes,v=>fill(t(w.minutesN),{n:v}),a.minutes,v=>a.minutes=v);
   if(step==='equipment'){
    const row=el('div',null,'yo-presets',body);
    for(const [names,set] of w.presets){const b=btn(t(names),'yo-preset',row,()=>{a.equipment=o.equipment.filter(e=>set.includes(e));paint();});b.setAttribute('aria-pressed',String(JSON.stringify(a.equipment)===JSON.stringify(o.equipment.filter(e=>set.includes(e)))));}
    checks(body,'equipment',o.equipment,v=>t(w.equipment[v]),a.equipment,(v,on)=>a.equipment=o.equipment.filter(e=>toggle(a.equipment,v,on).includes(e)));
   }
   if(step==='preferences'){
    const ul=el('div',null,'yo-prefs',body);
    for(const e of o.exercises){
     const eq=Object.hasOwn(SHOWN_EQUIPMENT,e.id)?SHOWN_EQUIPMENT[e.id]:e.equipment;
     const lab=el('label',null,'yo-pref',ul);el('span',t(e.label)+' · '+(eq===null?t(w.noEquipment):t(w.equipment[eq]||[eq,eq,eq])),null,lab);
     const sel=el('select',null,null,lab,{name:'yo-pref-'+e.id});
     for(const k of ['neutral','favorite','excluded']){const op=el('option',t(w.pref[k]),null,sel,{value:k});op.selected=k==='favorite'?a.favorites.includes(e.id):k==='excluded'?a.excluded.includes(e.id):!a.favorites.includes(e.id)&&!a.excluded.includes(e.id);}
     sel.addEventListener('change',()=>{a.favorites=o.exercises.map(x=>x.id).filter(id=>id===e.id?sel.value==='favorite':a.favorites.includes(id));a.excluded=o.exercises.map(x=>x.id).filter(id=>id===e.id?sel.value==='excluded':a.excluded.includes(id));});
    }
   }
   if(step==='allergies'){const x=allergy();
    checks(body,'allergies',ALLERGIES,v=>t(w.allergy[v]),x.codes,(v,on)=>x.codes=ALLERGIES.filter(c=>toggle(x.codes,v,on).includes(c)));
    const lab=el('label',null,'yo-other',body);el('span',t(w.allergyOther),null,lab);
    const inp=el('input',null,null,lab,{type:'text',maxlength:'300',name:'yo-allergy-other'});inp.value=x.other;inp.addEventListener('input',()=>{x.other=inp.value;});}
   if(step==='limits')checks(body,'avoid',o.avoid,v=>t(w.avoid[v]||[v,v,v]),a.avoid,(v,on)=>a.avoid=o.avoid.filter(x=>toggle(a.avoid,v,on).includes(x)),t(w.q.limits));
   if(step==='health')radios(body,'health',o.health,v=>t(w.health[v]),a.health,v=>a.health=v);
   let next=null;
   if(step==='body'){
    const grid=el('div',null,'yo-body-grid',body),ranges=o.body||{};
    for(const k of ['age','height','weight']){const lab=el('label',null,null,grid);el('span',t(w.body[k]),null,lab);
     const r=ranges[k],attrs={type:'number',inputmode:k==='age'?'numeric':'decimal',name:'yo-'+k,min:String(r?.min??1),step:k==='age'?'1':'0.1'};
     if(r){attrs.max=String(r.max);attrs.placeholder=fill(t(w.rangeHint),r);}
     if(k==='age'){attrs.required='';attrs['aria-required']='true';}
     const input=el('input',null,null,lab,attrs);input.value=a.body[k]===null?'':String(a.body[k]);
     input.addEventListener('input',()=>{const raw=input.value.trim();const n=Number(raw);a.body[k]=raw===''||!Number.isFinite(n)?null:n;if(next)next.disabled=!REQUIRED.body(a);});}
   }
   next=nav(body,step,{canSkip:['preferences','limits','allergies'].includes(step)});
   status();
  }
  function answerText(k){
   const a=S.answers,list=(xs,map)=>xs.length?xs.map(x=>t(map[x])).join(', '):t(w.none);
   if(k==='allergies'){const x=allergy(),parts=[...x.codes.map(c=>t(w.allergy[c])),...x.other.split(',').map(y=>y.trim()).filter(Boolean)];return parts.length?parts.join(', '):t(w.none);}
   if(k==='goal')return a.goal?t(w.goal[a.goal]):'—';
   if(k==='experience')return a.experience?t(w.experience[a.experience]):'—';
   if(k==='frequency')return a.frequency?fill(t(w.perWeek),{n:a.frequency}):'—';
   if(k==='days')return list(a.days,w.day);
   if(k==='minutes')return a.minutes?fill(t(w.minutesN),{n:a.minutes}):'—';
   if(k==='equipment')return list(a.equipment,w.equipment);
   if(k==='preferences')return [a.favorites.length?t(w.pref.favorite)+': '+a.favorites.map(exLabel).join(', '):'',a.excluded.length?t(w.pref.excluded)+': '+a.excluded.map(exLabel).join(', '):''].filter(Boolean).join(' · ')||t(w.none);
   if(k==='limits')return list(a.avoid,w.avoid);
   if(k==='health')return a.health?t(w.health[a.health]):'—';
   if(k==='body')return ['age','height','weight'].filter(x=>a.body[x]!==null).map(x=>t(w.body[x])+': '+a.body[x]).join(', ')||t(w.none);
   return '';
  }
  function paintSummary(){
   root.replaceChildren();header();const h=el('h2',t(w.q.summary));h.id='yo-title';el('p',t(w.help.summary),'yo-help');if(ai())el('p',t(w.coach.summary),'yo-coach');
   const dl=el('dl',null,'yo-summary');
   for(const k of QUESTIONS){el('dt',t(w.summaryLabels[k]),null,dl);const dd=el('dd',null,null,dl);el('span',answerText(k),null,dd);btn(t(w.change),'yo-link',dd,()=>go(k));}
   const row=el('div',null,'yo-actions');
   btn(t(w.back),null,row,()=>go('body'));
   const ready=Object.values(REQUIRED).every(f=>f(S.answers));
   const make=btn(t(ai()?w.makeAi:w.makeStd),'yo-primary',row,()=>makeProposal());make.disabled=!ready;
   btn(t(w.later),'yo-later',row,()=>{S.dismissed=true;paint();});
   status();
  }
  async function makeProposal(){
   S.error=null;root.setAttribute('aria-busy','true');
   try{const r=await propose({answers:clone(S.answers),language:code});if(!alive)return;
    S.proposal=r.proposal;S.chips=r.chips||[];S.change=null;S.history=[];S.lang=code;go('proposal');}
   catch{if(alive){S.error=t(w.failed);paint();}}
   finally{root.removeAttribute('aria-busy');}
  }
  async function applyChip(id){
   S.error=null;root.setAttribute('aria-busy','true');
   try{const r=await adjust({answers:clone(S.answers),chip:id,language:code});if(!alive)return;
    // Only a real proposal replaces the current one; anything else keeps the
    // current schema and explains why (the undo for earlier steps stays available).
    const ok=r.status==='adjusted'&&r.proposal?.status==='proposal';
    if(ok){S.history.push({answers:clone(S.answers),proposal:S.proposal,chips:S.chips});S.answers=r.answers;S.proposal=r.proposal;S.chips=r.chips||[];}
    const why=ok?r.why:[r.reason||(r.proposal?.status!=='proposal'?r.proposal?.explanation:null)||r.why,t(w.kept)].filter(Boolean).join(' ');
    S.change={why,changes:ok?r.changes||[]:[],chip:id};paint();root.querySelector('.yo-changed')?.focus();}
   catch{if(alive){S.error=t(w.failed);paint();}}
   finally{root.removeAttribute('aria-busy');}
  }
  function paintProposal(){
   const p=S.proposal;root.replaceChildren();header();
   const h=el('h2',p.status==='proposal'?t(ai()?w.proposalAi:w.proposalStd):p.status==='safety'?t(w.safetyTitle):t(w.statusTitle[statusTitleKey(p)]));h.id='yo-title';
   if(p.status!=='proposal'){
    const box=el('div',null,'yo-explain',root,{role:'alert'});el('p',p.explanation,null,box);
    if(p.safety){const ul=el('ul',null,'yo-safety',box);for(const line of p.safety)el('li',line,null,ul);}
    const row=el('div',null,'yo-actions');
    for(const s of p.suggestions||[])btn(s.label,'yo-primary',row,()=>{
     if(s.value!==null&&s.value!==undefined){S.answers[s.field]=clone(s.value);makeProposal();}else go(FIELD_STEP[s.field]||'summary');});
    btn(t(w.backToAnswers),null,row,()=>go('summary'));
    el('p',p.deterministic,'yo-note');status();return;
   }
   el('p',p.proposal_only,'yo-pending');
   if(p.coaching){const c=el('div',null,'yo-coaching');for(const line of p.coaching.lines)el('p',line,null,c);}
   if(S.change){const box=el('section',null,'yo-changed',root,{tabindex:'-1','aria-labelledby':'yo-changed-title'});const ch=el('h3',t(w.changedTitle),null,box);ch.id='yo-changed-title';
    if(S.change.why)el('p',S.change.why,null,box);const ul=el('ul',null,null,box);for(const c of S.change.changes)el('li',c.text,null,ul);
    if(S.history.length)btn(t(w.undo),null,box,()=>{const prev=S.history.pop();S.answers=prev.answers;S.proposal=prev.proposal;S.chips=prev.chips;S.change=null;paint();});}
   const why=el('details',null,'yo-why-all',root);el('summary',t(w.why),null,why);const rl=el('ul',null,null,why);for(const r of p.reasons)el('li',r,null,rl);
   for(const s of p.sessions){
    const sec=el('section',null,'yo-session');sec.dataset.session=String(s.index);
    el('h3',fill(t(w.workout),{n:s.index+1,day:t(w.day[s.day]),min:s.minutes}),null,sec);
    const ul=el('ul',null,'yo-exercises',sec);
    for(const x of s.exercises){const li=el('li',null,null,ul);li.dataset.exercise=x.id;
     el('strong',t(x.label),null,li);
     const dose=[fill(t(w.dose),{sets:x.sets,reps:x.reps,rest:x.rest})];if(x.rir!==null)dose.push(fill(t(w.rir),{n:x.rir}));if(x.rpe!==null)dose.push(fill(t(w.rpe),{n:x.rpe}));
     el('span',' — '+dose.join(' · '),null,li);
     const d=el('details',null,'yo-why',li);el('summary',t(w.whyExercise),null,d);const wl=el('ul',null,null,d);for(const line of x.why)el('li',line,null,wl);}
    el('p',s.why,'yo-note',sec);
   }
   // Together with Youri (AI) / trial offer (Free, Pro) / locked (unknown)
   const tog=el('section',null,'yo-together',root,{'aria-labelledby':'yo-together-title'});
   if(ai()){
    const th=el('h3',t(w.together),null,tog);th.id='yo-together-title';el('p',t(w.togetherHelp),'yo-help',tog);
    const row=el('div',null,'yo-chips',tog);
    // Reasons for unavailable chips are shown as visible text (a tooltip alone is invisible on phones).
    const off=S.chips.filter(c=>!c.available&&c.reason),notes=off.length?el('ul',null,'yo-chip-notes',tog):null;
    for(const c of S.chips){const b=btn(c.label,'yo-chip',row,()=>applyChip(c.id));b.dataset.chip=c.id;b.disabled=!c.available;
     if(notes&&!c.available&&c.reason){b.title=c.reason;const li=el('li',c.label+': '+c.reason,null,notes);li.id='yo-chip-note-'+c.id;b.setAttribute('aria-describedby',li.id);}}
   }else if(data.access?.offer){
    const th=el('h3',t(w.offerTitle),null,tog);th.id='yo-together-title';el('p',t(w.offerText),null,tog);
    btn(t(w.offerButton),'yo-offer',tog,()=>{S.offer=true;paint();});
    if(S.offer)el('p',t(w.offerLocal),'yo-note',tog,{role:'status'});
   }else{const th=el('h3',t(w.together),null,tog);th.id='yo-together-title';el('p',t(w.lockedUnknown),'yo-note',tog);}
   const self=el('section',null,'yo-self',root);el('p',t(w.selfHelp),'yo-help',self);
   const row=el('div',null,'yo-actions');
   btn(t(w.save),'yo-primary',row,()=>doSave());
   btn(t(w.self),null,row,()=>go('summary'));
   btn(t(w.later),'yo-later',row,()=>{S.dismissed=true;paint();});
   el('p',p.deterministic,'yo-note');
   status();
  }
  async function doSave(){
   const p=S.proposal;if(!p||p.status!=='proposal'||p.request?.action!=='intake')return;
   S.error=null;S.savedHash=p.plan_hash;S.redo=false;S.step='saving';paint();
   let outcome;
   try{outcome=await save(clone(p.request.data));}catch{outcome='failed';}
   // The host re-renders after each confirmed action; this component may be gone.
   const live=sessions.get(key);
   if(outcome!=='confirmed'&&live){live.step='proposal';live.error=t(w.saveFailed);live.savedHash=null;if(alive)paint();}
  }
  function paintSaved(){
   root.replaceChildren();header();const h=el('h2',t(w.savedTitle));h.id='yo-title';
   const hash=data.review?.plan_hash;
   if(S.savedHash&&hash)el('p',t(hash===S.savedHash?w.matches:w.differs),hash===S.savedHash?'yo-ok':'yo-warn',root,{role:'status'});
   const ol=el('ol',null,'yo-steps');w.savedSteps.forEach((s,i)=>{const li=el('li',t(s),null,ol);if(i===0)li.className='yo-done';});
   const row=el('div',null,'yo-actions');btn(t(w.openReview),'yo-primary',row,()=>openReview());
   btn(t(w.self),null,row,()=>openReview());
   if(S.answers)btn(t(w.redo),null,row,()=>{S.step='summary';S.redo=true;paint();});
   el('p',t(w.selfHelp),'yo-help');
   status();
  }
  function paintCard(title,text,actions){
   root.replaceChildren();header();const h=el('h2',title);h.id='yo-title';el('p',text);
   const row=el('div',null,'yo-actions');for(const [label,fn,cls] of actions)btn(label,cls||null,row,fn);status();
  }
  function paint(){
   if(!alive||!data)return;
   const ph=data.phase;
   if(!data.eligible||['not_applicable','active','consent','not_new_account'].includes(ph)){takeover(false);root.replaceChildren();host.hidden=true;return;}
   host.hidden=false;
   if(ph==='safety'){takeover(false);return paintCard(t(w.safetyTitle),t(w.safetyText),[]);}
   if(ph==='confirmed'){takeover(false);return paintCard(t(w.confirmedTitle),t(w.confirmedText),[[t(w.openReview),()=>openReview(),'yo-primary']]);}
   if(ph==='intake_saved'&&S.step!=='saving'){takeover(false);return paintCard(t(w.intakeSavedTitle),t(w.intakeSavedText),[[t(w.build),async()=>{S.error=null;const r=await build().catch(()=>'failed');if(r!=='confirmed'&&alive){S.error=t(w.saveFailed);paint();}},'yo-primary'],[t(w.redo),()=>{data.phase='intake';S.step=S.answers?'summary':'welcome';S.answers=S.answers||clone(data.answers);paint();}]]);}
   if(ph==='proposal_saved'&&!S.redo){takeover(false);return paintSaved();}
   if(!data.options){takeover(false);root.replaceChildren();host.hidden=true;return;}
   if(!S.answers)S.answers=clone(data.answers);
   if(S.dismissed){takeover(false);return paintCard(t(w.resumeTitle),t(ai()?w.welcomeAi:w.welcomeStd),[[t(w.resume),()=>{S.dismissed=false;paint();focusTitle();},'yo-primary']]);}
   takeover(true);
   if(S.step==='saving'){root.replaceChildren();header();const h=el('h2',t(w.saving));h.id='yo-title';root.setAttribute('aria-busy','true');return;}
   root.removeAttribute('aria-busy');
   if(S.step==='welcome'){
    root.replaceChildren();header();const h=el('h2',t(w.welcomeTitle),'yo-h1');h.id='yo-title';
    el('p',t(ai()?w.welcomeAi:w.welcomeStd));
    if(!ai()&&data.access?.offer){const box=el('div',null,'yo-together');el('p',t(w.offerText),null,box);btn(t(w.offerButton),'yo-offer',box,()=>{S.offer=true;paint();});if(S.offer)el('p',t(w.offerLocal),'yo-note',box,{role:'status'});}
    else if(!ai())el('p',t(w.lockedUnknown),'yo-note');
    if(typeof welcomeExtra==='function')try{welcomeExtra(root);}catch{}
    const row=el('div',null,'yo-actions');btn(t(w.start),'yo-primary',row,()=>go('goal'));btn(t(w.later),'yo-later',row,()=>{S.dismissed=true;paint();});
    return status();
   }
   if(QUESTIONS.includes(S.step))return paintQuestion(S.step);
   if(S.step==='summary')return paintSummary();
   if(S.step==='proposal'&&S.proposal)return paintProposal();
   S.step='welcome';paint();
  }
  read().then(async r=>{
   if(!alive)return;data=r;
   // A language switch re-renders the app: refresh the proposal text read-only.
   if(S.proposal&&S.lang!==code&&S.answers&&['intake','proposal_saved'].includes(r.phase)&&S.step==='proposal'){
    try{const p=await propose({answers:clone(S.answers),language:code});if(!alive)return;S.proposal=p.proposal;S.chips=p.chips||[];S.change=null;S.lang=code;}catch{}
   }
   // After a successful save the server phase moves on; leave the saving screen.
   if(S.step==='saving'&&['proposal_saved','confirmed','active'].includes(r.phase))S.step='proposal';
   if(r.phase==='proposal_saved'&&S.redo&&S.step==='proposal'&&!S.proposal)S.step='summary';
   paint();
  }).catch(()=>{if(alive){host.hidden=true;takeover(false);}});
  return {destroy(){alive=false;takeover(false);root.remove();}};
 }
 function reset(){sessions.clear();}
 return Object.freeze({create,reset,QUESTIONS,STEPS,words:w});
});
