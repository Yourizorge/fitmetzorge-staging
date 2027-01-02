'use strict';
// member_v1 kit: words (NL/EN/DE), icons, DOM helpers and pure formatters for the
// new member app (FMZMember). Pure parts are exported for node tests.
// Spec: docs/superpowers/specs/2026-12-18-nieuwe-ledenapp-design.md
(function(root,factory){const api=factory(root.FMZFoods||(typeof require==='function'?require('./foods.js'):[]));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberKit=api;})(globalThis,FOODS=>{
 const SCREENS=Object.freeze(['start','vandaag','training','bezig','voeding','herstel','voortgang','profiel','ai','chat','meldingen','metingen','schemas','abonnement','thuis','herinneringen','gegevens','bronnen','historie','afspraken']);
 const W={
  today:['Vandaag','Today','Heute'],training:['Training','Training','Training'],nutrition:['Voeding','Nutrition','Ernährung'],progress:['Voortgang','Progress','Fortschritt'],
  ai:['Youri AI','Youri AI','Youri AI'],profile:['Profiel','Profile','Profil'],recovery:['Herstel','Recovery','Erholung'],back:['Terug','Back','Zurück'],
  morning:['Goedemorgen','Good morning','Guten Morgen'],afternoon:['Goedemiddag','Good afternoon','Guten Tag'],evening:['Goedenavond','Good evening','Guten Abend'],
  onSchedule:['Vandaag op je schema','On your plan today','Heute in deinem Plan'],nextTraining:['Je volgende training','Your next workout','Dein nächstes Training'],
  allDone:['Alle trainingen van deze week zijn gedaan','All workouts of this week are done','Alle Trainings dieser Woche sind erledigt'],
  allDoneSub:['Sterk bezig. Rust goed uit.','Strong work. Rest well.','Stark gemacht. Erhol dich gut.'],
  exercises:['oefeningen','exercises','Übungen'],exercise:['oefening','exercise','Übung'],about:['ongeveer','about','etwa'],minutes:['minuten','minutes','Minuten'],min:['min','min','Min'],
  start:['Start training','Start workout','Training starten'],resume:['Verder met training','Continue workout','Training fortsetzen'],
  yourDay:['Je dag','Your day','Dein Tag'],water:['Water','Water','Wasser'],steps:['Stappen','Steps','Schritte'],protein:['Eiwit','Protein','Eiweiß'],sleep:['Slaap','Sleep','Schlaf'],
  of:['van','of','von'],lastNight:['vannacht','last night','letzte Nacht'],notYet:['nog niet ingevuld','not filled in yet','noch nicht eingetragen'],
  nextAppt:['Volgende afspraak met Youri','Next appointment with Youri','Nächster Termin mit Youri'],
  checkin:['Hoe gaat het vandaag?','How are you today?','Wie geht es dir heute?'],checkinSub:['Je dagelijkse check-in · 20 seconden','Your daily check-in · 20 seconds','Dein täglicher Check-in · 20 Sekunden'],
  checkinDone:['Check-in gedaan','Check-in done','Check-in erledigt'],doCheckin:['Check-in doen','Do check-in','Check-in machen'],
  schemaFrom:['Schema van Youri','Plan from Youri','Plan von Youri'],yourSchema:['Je schema','Your plan','Dein Plan'],
  day:['Dag','Day','Tag'],sets:['sets','sets','Sätze'],reps:['Herhalingen','Reps','Wdh.'],kg:['kg','kg','kg'],set:['Set','Set','Satz'],rest:['Rust','Rest','Pause'],
  sec:['sec','sec','Sek.'],skip:['Overslaan','Skip','Überspringen'],plus30:['+30 sec','+30 sec','+30 Sek.'],
  howHeavy:['Hoe zwaar voelde het?','How hard did it feel?','Wie schwer war es?'],
  efforts:[['Licht','Ok','Pittig','Zwaar','Max'],['Easy','Ok','Hard','Very hard','Max'],['Leicht','Ok','Fordernd','Schwer','Max']],
  lastTime:['Grijs = je doel van vandaag. Vul in wat je echt deed.','Grey = your target for today. Fill in what you really did.','Grau = dein Ziel für heute. Trag ein, was du wirklich gemacht hast.'],
  nextEx:['Volgende oefening','Next exercise','Nächste Übung'],finish:['Training afronden','Finish workout','Training abschließen'],
  finished:['Training opgeslagen. Goed gedaan!','Workout saved. Well done!','Training gespeichert. Gut gemacht!'],
  wholePlan:['Hele schema bekijken','See whole plan','Ganzen Plan ansehen'],week:['week','week','Woche'],restDay:['Rustdag','Rest day','Ruhetag'],allWeek:['Hele week','Whole week','Ganze Woche'],otherDay:['Je kunt deze training ook vandaag doen.','You can also do this workout today.','Du kannst dieses Training auch heute machen.'],noPlanYet:['Je hebt nog geen schema.','You have no plan yet.','Du hast noch keinen Plan.'],
  done:['klaar','done','fertig'],saved:['Opgeslagen','Saved','Gespeichert'],notSaved:['Niet opgeslagen. Probeer het opnieuw.','Not saved. Please try again.','Nicht gespeichert. Bitte erneut versuchen.'],
  busy:['Even geduld…','One moment…','Einen Moment…'],save:['Opslaan','Save','Speichern'],cancel:['Annuleren','Cancel','Abbrechen'],close:['Sluiten','Close','Schließen'],
  kcalOf:['van','of','von'],carbs:['Koolhydraten','Carbs','Kohlenhydrate'],fat:['Vet','Fat','Fett'],
  searchFood:['Zoek eten of scan een barcode','Search food or scan a barcode','Essen suchen oder Barcode scannen'],
  eaten:['Gegeten','Eaten','Gegessen'],planned:['Gepland','Planned','Geplant'],markEaten:['Als gegeten opslaan','Save as eaten','Als gegessen speichern'],
  notEaten:['Niet gegeten','Not eaten','Nicht gegessen'],portion:['Portie (gram)','Portion (grams)','Portion (Gramm)'],
  scan:['Barcode scannen','Scan barcode','Barcode scannen'],typeCode:['Of typ de barcode','Or type the barcode','Oder Barcode eingeben'],find:['Zoeken','Search','Suchen'],
  scanTip:['Houd de telefoon zo\'n 15 cm van de verpakking, met genoeg licht.','Hold your phone about 15 cm from the package, with enough light.','Halte dein Handy etwa 15 cm von der Packung entfernt, mit genug Licht.'],
  noCamera:['Je camera kan hier geen barcode lezen. Typ de cijfers onder de streepjes.','Your camera cannot read barcodes here. Type the digits under the bars.','Deine Kamera kann hier keine Barcodes lesen. Gib die Ziffern ein.'],
  pointCamera:['Richt je camera op de barcode','Point your camera at the barcode','Richte deine Kamera auf den Barcode'],
  scanLocked:['Barcode scannen zit in Pro en Youri AI.','Barcode scanning is part of Pro and Youri AI.','Barcode-Scannen gibt es mit Pro und Youri AI.'],seeSubs:['Bekijk abonnementen','See subscriptions','Abos ansehen'],cameraLoading:['Camera starten…','Starting camera…','Kamera startet…'],
  noResults:['Niets gevonden. Probeer een ander woord.','Nothing found. Try another word.','Nichts gefunden. Versuche ein anderes Wort.'],
  barcodeUnknown:['Deze barcode kennen we nog niet.','We do not know this barcode yet.','Diesen Barcode kennen wir noch nicht.'],
  barcodeBad:['Dit is geen geldige barcode.','This is not a valid barcode.','Das ist kein gültiger Barcode.'],
  swapInto:['Zet het in je plan bij','Put it in your plan at','In deinen Plan bei'],swapNone:['Dit past nu niet in je voedingsplan.','This does not fit your nutrition plan right now.','Das passt gerade nicht in deinen Ernährungsplan.'],
  swapDone:['Je voedingsplan is aangepast.','Your nutrition plan was updated.','Dein Ernährungsplan wurde angepasst.'],
  per100:['per 100 g','per 100 g','pro 100 g'],
  sleepQ:['Hoe lang heb je geslapen?','How long did you sleep?','Wie lange hast du geschlafen?'],feelQ:['Hoe voel je je?','How do you feel?','Wie fühlst du dich?'],
  feel:[['Slecht','Oké','Top'],['Bad','Okay','Great'],['Schlecht','Okay','Top']],soreQ:['Spierpijn of klachten?','Muscle soreness or complaints?','Muskelkater oder Beschwerden?'],
  sore:[['Geen','Beetje spierpijn','Veel spierpijn','Blessure'],['None','A little sore','Very sore','Injury'],['Keine','Etwas Muskelkater','Starker Muskelkater','Verletzung']],
  injuryNote:['Heb je pijn of een blessure? Train niet door. Laat het Youri weten, of ga bij twijfel naar je huisarts.','In pain or injured? Do not train through it. Tell Youri, or see your doctor when in doubt.','Schmerzen oder verletzt? Trainiere nicht weiter. Sag Youri Bescheid oder geh im Zweifel zum Arzt.'],
  tapGlass:['Tik op een glas (250 ml)','Tap a glass (250 ml)','Tippe auf ein Glas (250 ml)'],stepsQ:['Hoeveel stappen heb je gezet?','How many steps did you take?','Wie viele Schritte bist du gegangen?'],
  stepsNote:['Kijk op je telefoon of horloge en typ het getal over.','Check your phone or watch and type the number.','Schau auf Handy oder Uhr und gib die Zahl ein.'],
  sinceStart:['Je ontwikkeling','Your progress','Deine Entwicklung'],streak:['Reeks','Streak','Serie'],weeksInRow:['weken op rij getraind','weeks in a row','Wochen in Folge'],
  weekInRow:['week getraind','week trained','Woche trainiert'],noStreak:['Train deze week om je reeks te starten','Train this week to start your streak','Trainiere diese Woche, um deine Serie zu starten'],
  weightQ:['Wat weeg je vandaag?','What do you weigh today?','Was wiegst du heute?'],weightOpt:['Niet verplicht. Leeg laten mag altijd.','Optional. You can always leave it empty.','Freiwillig. Du kannst es immer leer lassen.'],
  weight:['Gewicht','Weight','Gewicht'],measures:['Metingen','Measurements','Maße'],strength:['Records','Records','Rekorde'],waist:['Taille','Waist','Taille'],chest:['Borst','Chest','Brust'],hips:['Heup','Hips','Hüfte'],
  addMeasure:['Meting toevoegen','Add measurement','Messung hinzufügen'],noMeasure:['Nog geen metingen. Voeg je eerste toe.','No measurements yet. Add your first one.','Noch keine Messungen. Füge deine erste hinzu.'],
  photos:["Voortgangsfoto's","Progress photos",'Fortschrittsfotos'],addPhoto:['Foto toevoegen','Add photo','Foto hinzufügen'],
  photosPt:["Foto's deel je met Youri als je Personal Coaching hebt.","You share photos with Youri when you have Personal Coaching.",'Fotos teilst du mit Youri, wenn du Personal Coaching hast.'],
  photoSent:['Foto gedeeld met Youri.','Photo shared with Youri.','Foto mit Youri geteilt.'],
  achievements:['Prestaties','Achievements','Erfolge'],noAch:['Je eerste prestatie komt eraan.','Your first achievement is coming.','Dein erster Erfolg kommt bald.'],
  bestSet:['Beste set','Best set','Bester Satz'],noStrength:['Rond je eerste training af om je kracht te zien.','Finish your first workout to see your strength.','Schließe dein erstes Training ab, um deine Kraft zu sehen.'],
  planChange:['Mijn plan aanpassen','Change my plan','Meinen Plan anpassen'],
  askProgress:['Vraag Youri AI naar je progressie','Ask Youri AI about your progress','Frag Youri AI nach deinem Fortschritt'],
  askProgressSub:['Youri AI kijkt naar je metingen, foto\'s en trainingen.','Youri AI looks at your measurements, photos and workouts.','Youri AI schaut auf deine Messungen, Fotos und Trainings.'],
  askProgressQ:['Hoe gaat mijn progressie? Kijk naar mijn metingen, foto\'s en trainingen en zeg wat goed gaat en wat beter kan.','How is my progress going? Look at my measurements, photos and workouts and tell me what is going well and what could be better.','Wie läuft mein Fortschritt? Schau dir meine Messungen, Fotos und Trainings an und sag mir, was gut läuft und was besser geht.'],
  ctaTitle:['Laat Youri AI je schema maken','Let Youri AI make your plan','Lass Youri AI deinen Plan erstellen'],
  ctaNutri:['Laat Youri AI je voedingsschema maken','Let Youri AI make your nutrition plan','Lass Youri AI deinen Ernährungsplan erstellen'],
  ctaSub:['Een paar vragen, dan staat je schema op maat klaar.','A few questions, then your plan is ready.','Ein paar Fragen, dann ist dein Plan fertig.'],
  // PT client (review 2026-12-22): Youri (the person) is the coach; Youri AI only prepares things for him.
  ctaPt:['Vraag Youri om je schema','Ask Youri for your plan','Frag Youri nach deinem Plan'],ctaPtSub:['Youri is je coach en maakt je schema zelf. Stuur hem een bericht.','Youri is your coach and makes your plan himself. Send him a message.','Youri ist dein Coach und erstellt deinen Plan selbst. Schreib ihm.'],
  ptCard:['Je coach · stuur hem een bericht, hij antwoordt zelf','Your coach · send him a message, he replies himself','Dein Coach · schreib ihm, er antwortet selbst'],askYouri:['Stuur Youri een bericht','Message Youri','Youri schreiben'],
  ctaSelf:['Zelf een schema maken of aanpassen','Make or change a plan yourself','Selbst einen Plan erstellen oder ändern'],
  ctaSelfSub:['Kies zelf je oefeningen.','Pick your own exercises.','Wähle deine Übungen selbst.'],ctaSelfSubN:['Kies zelf je maaltijden.','Pick your own meals.','Wähle deine Mahlzeiten selbst.'],planChangeSub:['Doel, dagen, materiaal, voorkeuren','Goal, days, equipment, preferences','Ziel, Tage, Ausrüstung, Vorlieben'],
  appts:['Afspraken','Appointments','Termine'],history:['Geschiedenis','History','Verlauf'],historySub:["Wat je getraind hebt",'What you trained','Was du trainiert hast'],
  notifications:['Meldingen','Notifications','Mitteilungen'],notifSub:['Training, voeding en berichten','Workouts, nutrition and messages','Training, Ernährung und Nachrichten'],
  dark:['Donker thema','Dark theme','Dunkles Design'],language:['Taal','Language','Sprache'],units:['Eenheden','Units','Einheiten'],
  metric:['kg en cm','kg and cm','kg und cm'],imperial:['lb en inch','lb and inch','lb und Zoll'],
  subscription:['Abonnement','Subscription','Abo'],privacy:['Privacy en toestemming','Privacy and consent','Datenschutz und Einwilligung'],
  privacySub:['Wat Youri van jou mag zien','What Youri may see','Was Youri sehen darf'],logout:['Uitloggen','Log out','Abmelden'],
  classic:['Uitgebreide weergave','Detailed view','Detailansicht'],classicSub:['Intake, plan-voorstel, historie, export','Intake, plan proposal, history, export','Intake, Planvorschlag, Verlauf, Export'],
  backToApp:['Terug naar de app','Back to the app','Zurück zur App'],owner:['Eigenaar-menu','Owner menu','Inhabermenü'],
  tiers:{free:['Gratis','Free','Kostenlos'],basic:['App','App','App'],ai:['Youri AI','Youri AI','Youri AI'],pt:['Personal Coaching','Personal Coaching','Personal Coaching']},
  active:['actief','active','aktiv'],trialUntil:['proefperiode, nog {n} dagen','trial, {n} days left','Testphase, noch {n} Tage'],
  shareOn:['Youri mag je gegevens zien','Youri may see your data','Youri darf deine Daten sehen'],shareOff:['Je deelt nu niets met Youri','You share nothing with Youri now','Du teilst gerade nichts mit Youri'],
  noPt:['Alleen bij Personal Coaching','Only with Personal Coaching','Nur mit Personal Coaching'],
  counting:['De app telt welke onderdelen leden gebruiken, zonder te bewaren wie. Youri ziet alleen totalen van minstens 5 leden, zodat hij de app kan verbeteren.',
   'The app counts which parts members use, without keeping who. Youri only sees totals of at least 5 members, so he can improve the app.',
   'Die App zählt, welche Bereiche Mitglieder nutzen, ohne zu speichern, wer. Youri sieht nur Summen von mindestens 5 Mitgliedern, um die App zu verbessern.'],
  chatYouri:['Youri','Youri','Youri'],chatSub:['Je trainer · reageert meestal binnen een paar uur','Your trainer · usually replies within a few hours','Dein Trainer · antwortet meist innerhalb weniger Stunden'],
  chatPlaceholder:['Bericht aan Youri','Message to Youri','Nachricht an Youri'],send:['Versturen','Send','Senden'],
  chatEmpty:['Stel Youri hier je vraag. Hij leest mee en antwoordt zo snel als hij kan.','Ask Youri your question here. He reads along and replies as soon as he can.','Stell Youri hier deine Frage. Er antwortet so schnell er kann.'],
  chatNoPt:['Chatten met Youri hoort bij Personal Coaching. Youri AI helpt je altijd meteen.','Chatting with Youri is part of Personal Coaching. Youri AI always helps you right away.','Chatten mit Youri gehört zu Personal Coaching. Youri AI hilft dir sofort.'],
  yesterday:['Gisteren','Yesterday','Gestern'],
  aiSub:['AI-coach, geen mens · antwoordt meteen','AI coach, not a human · replies instantly','KI-Coach, kein Mensch · antwortet sofort'],aiPlaceholder:['Vraag het Youri AI','Ask Youri AI','Frag Youri AI'],
  meldEmpty:['Geen nieuwe meldingen.','No new notifications.','Keine neuen Mitteilungen.'],
  reply:['Beantwoorden','Reply','Antworten'],from:['Bericht van Youri','Message from Youri','Nachricht von Youri'],
  loading:['Laden…','Loading…','Wird geladen…'],
  noFood:['Niets gevonden. Probeer een ander woord, of scan de barcode van de verpakking.','Nothing found. Try another word, or scan the barcode on the package.','Nichts gefunden. Versuche ein anderes Wort oder scanne den Barcode der Verpackung.'],
  productName:['Vul de naam van het product in.','Enter the product name.','Gib den Produktnamen ein.'],
  productKcal:['Vul de kcal per 100 gram in (0 tot 900).','Enter kcal per 100 grams (0 to 900).','Gib kcal pro 100 Gramm ein (0 bis 900).'],
  productMacro:['Eiwit, koolhydraten en vet: tussen 0 en 100 gram per 100 gram.','Protein, carbs and fat: between 0 and 100 grams per 100 grams.','Eiweiß, Kohlenhydrate und Fett: zwischen 0 und 100 Gramm pro 100 Gramm.'],
  portionMin:['Vul een portie in van minstens 1 gram.','Enter a portion of at least 1 gram.','Gib eine Portion von mindestens 1 Gramm ein.'],
  portionWhole:['Vul hele grammen in, zonder komma.','Enter whole grams, without decimals.','Gib ganze Gramm ein, ohne Komma.'],
  portionMax:['Een portie kan hoogstens 5000 gram zijn.','A portion can be at most 5000 grams.','Eine Portion kann höchstens 5000 Gramm sein.'],
  searchSoon:['Eten zoeken en barcodes scannen staan nu even uit. Je maaltijden uit je schema kun je wel afvinken.','Searching food and scanning barcodes are still off in this test version. You can still tick off the meals from your plan.','Lebensmittelsuche und Barcode-Scan sind in dieser Testversion noch aus. Die Mahlzeiten aus deinem Plan kannst du trotzdem abhaken.'],failed:['Dit lukt nu niet. Probeer het zo opnieuw.','This does not work right now. Try again soon.','Das klappt gerade nicht. Versuch es gleich nochmal.'],
  weekdays:[['ma','di','wo','do','vr','za','zo'],['Mo','Tu','We','Th','Fr','Sa','Su'],['Mo','Di','Mi','Do','Fr','Sa','So']],
  weekdaysLong:[['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag'],['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']],
  months:[['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'],
   ['January','February','March','April','May','June','July','August','September','October','November','December'],
   ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']],
  languages:[['Nederlands','English','Deutsch'],['Nederlands','English','Deutsch'],['Nederlands','English','Deutsch']]
 };
 const DAYS=['mon','tue','wed','thu','fri','sat','sun'];
 const LETTERS='ABCDEFG';
 const ICONS={
  huis:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  dumbbell:'<path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11"/>',
  appel:'<path d="M12 7c-1.5-1.2-5-1.6-6.5.8C4 10.2 5 15.5 7.5 18.5c1.3 1.6 2.8 2 4.5 1 1.7 1 3.2.6 4.5-1C19 15.5 20 10.2 18.5 7.8 17 5.4 13.5 5.8 12 7z"/><path d="M12 7c0-2 1-3.5 3-4"/>',
  lijn:'<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/>',pers:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
  bel:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>',maan:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  druppel:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  voet:'<path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM16 9c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM5.5 16h5M13.5 22h5"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',pijl:'<path d="m9 6 6 6-6 6"/>',terug:'<path d="m15 6-6 6 6 6"/>',
  play:'<path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z" fill="currentColor" stroke="none"/>',
  vink:'<path d="m5 12.5 4.5 4.5L19 7.5" stroke-width="2.6"/>',plus:'<path d="M12 5v14M5 12h14" stroke-width="2.4"/>',min:'<path d="M5 12h14" stroke-width="2.4"/>',
  zoek:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  scan:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
  slot:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  vuur:'<path d="M12 21c-4 0-7-2.7-7-6.5 0-3.5 3-5.5 3.5-9 2 1.5 3 3.5 3 5 1.2-.8 2-2.3 2-3.5 2.5 2 5.5 4.5 5.5 7.5 0 3.8-3 6.5-7 6.5z"/>',
  camera:'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  stuur:'<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  ster:'<path d="M12 2.5l2.1 5.6 5.6 2.1-5.6 2.1L12 17.9l-2.1-5.6-5.6-2.1 5.6-2.1zM19 15l.9 2.4 2.4.9-2.4.9L19 21.6l-.9-2.4-2.4-.9 2.4-.9z" fill="currentColor" stroke="none"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  kruis:'<path d="M6 6l12 12M18 6 6 18"/>',boek:'<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/>',lijst:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
  liniaal:'<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6.5 8v3M10.5 8v4M14.5 8v3M18.5 8v4"/>',lint:'<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
  sleutel:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',uit:'<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>'
 };

 // ---- pure helpers ----
 function route(hash){
  if(typeof hash!=='string'||!/^#lid(\/|$)/.test(hash))return null;
  const [,screen,a,b]=hash.slice(1).split('/').map(x=>{try{return decodeURIComponent(x||'');}catch{return '';}});
  return {screen:SCREENS.includes(screen)?screen:'vandaag',a:a||null,b:b||null};
 }
 const href=(screen,a,b)=>'#lid/'+screen+(a?'/'+encodeURIComponent(a)+(b!==undefined&&b!==null?'/'+encodeURIComponent(b):''):'');
 const greetingKey=hour=>hour<12?'morning':hour<18?'afternoon':'evening';
 // One number helper for every screen (testklanten 2026-12-22): Dutch and German "4.500" and "0,5",
 // English (lang 1) "4,500" and "0.5". A fraction of only zeros is left out ("2", not "2,0").
 function num(n,digits=0,lang=0){
  const v=Math.round(Number(n)*10**digits)/10**digits,s=(Number.isFinite(v)?Math.abs(v):0).toFixed(digits).replace(/\.0+$/,'');
  const [i,f]=s.split('.'),en=lang===1;
  return (v<0&&Number(s)!==0?'-':'')+i.replace(/\B(?=(\d{3})+(?!\d))/g,en?',':'.')+(f?(en?'.':',')+f:'');
 }
 const thousands=(n,lang=0)=>num(n,0,lang);
 // Steps as typed (testklanten 2026-12-22): "4.500", "4,500" and "4 500" are 4500, not 4,5 (which was refused).
 const stepsIn=v=>{const s=String(v??'').trim().replace(/[\s.,']/g,'');return /^\d{1,6}$/.test(s)?Number(s):NaN;};
 const decimal=(n,digits=1,lang=0)=>num(n,digits,lang);
 // Lifted weight: every gym has its own numbers, so up to three decimals, shown exactly (Youri 2026-12-28).
 const kiloRound=n=>Math.round(n*1000)/1000;
 // What the member typed: comma or point, 'kg' behind it is fine. Empty = null, not a weight = NaN.
 const kiloIn=v=>{const s=String(v??'').replace(/\s|kg/gi,'').replace(',','.');if(s==='')return /kg/i.test(String(v??''))?NaN:null;return /^(\d+\.?\d*|\.\d+)$/.test(s)?kiloRound(Number(s)):NaN;};
 const kilo=(n,lang=0)=>{const v=kiloRound(Number(n));let d=0;while(d<3&&Math.round(v*10**d)/10**d!==v)d++;return num(v,d,lang);};
 const litres=(ml,lang=0)=>num(ml/1000,1,lang);
 const sleepText=(m,lang=0)=>m===null||m===undefined?'—':Math.floor(m/60)+(['u ','h ',' Std. '][lang]||'u ')+String(m%60).padStart(2,'0');
 const kcal=milli=>Math.round((milli||0)/1000);
 const grams=mg=>Math.round((mg||0)/1000);
 const pct=(a,b)=>b>0?Math.max(0,Math.min(100,Math.round(a/b*100))):0;
 const dayIndex=iso=>(new Date(iso+'T12:00:00Z').getUTCDay()+6)%7; // 0 = monday
 const addDays=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
 function weekOf(iso){const start=addDays(iso,-dayIndex(iso));return Array.from({length:7},(_,i)=>addDays(start,i));}
 // Training records of the primary workspace grouped per workout, in plan order.
 function workouts(records,sessions){
  const map=new Map();
  for(const r of records||[]){
   if(r.kind!=='training')continue;
   if(!map.has(r.workout))map.set(r.workout,{id:r.workout,day:r.day,exercises:[]});
   const w=map.get(r.workout);
   let e=w.exercises.find(x=>x.exercise===r.exercise);
   if(!e){e={exercise:r.exercise,label:r.label,sets:[]};w.exercises.push(e);}
   e.sets.push(r);
  }
  const list=[...map.values()];
  list.forEach((w,i)=>{
   for(const e of w.exercises){e.sets.sort((a,b)=>a.index-b.index);
    const plan=(sessions||[]).find(s=>s.day===w.day)?.exercises?.find(x=>x.exercise===e.exercise);e.rest=plan?.rest??60;}
   w.letter=LETTERS[i]||String(i+1);
   w.total=w.exercises.reduce((a,e)=>a+e.sets.length,0);
   w.recorded=w.exercises.reduce((a,e)=>a+e.sets.filter(isDone).length,0);
   const session=(sessions||[]).find(s=>s.day===w.day);w.seconds=session?.seconds??null;
  });
  return list;
 }
 const isDone=r=>r.kind==='training'?r.actual&&(r.actual.reps!==null||r.actual.load!==null):r.actual&&r.actual.state!=='missing';
 // Loose training days (Youri 2026-12-30): the workout that was longest ago first (never = first, then the order of the
 // schema), finished this week last. A skipped workout so opens the next week. A day logged under an older schema id
 // counts for the workout that shares at least half of its exercises (not for the weekday: an adjustment may move it).
 function rotation(list,log,today){
  const last=new Map(),see=(w,d)=>{if(w&&d>(last.get(w.id)||''))last.set(w.id,d);},own=id=>list.find(w=>w.id===id);
  for(const [d,e] of Object.entries(log||{})){if(d>today)continue;
   for(const id of e?.done||[])see(own(id),d);
   const old=new Map();
   for(const [k,v] of Object.entries(e?.sets||{})){const m=/^(own:.+?:(?:mon|tue|wed|thu|fri|sat|sun)):/.exec(k);if(!m)continue;
    if(own(m[1]))see(own(m[1]),d);else if(v?.exercise){if(!old.has(m[1]))old.set(m[1],new Set());old.get(m[1]).add(v.exercise);}}
   for(const did of old.values()){const hit=list.map(w=>({w,n:(w.exercises||[]).filter(x=>did.has(x.exercise)).length})).sort((a,b)=>b.n-a.n)[0];if(hit&&hit.n*2>=did.size)see(hit.w,d);}}
  const at=w=>last.get(w.id)||'';
  return list.map((w,i)=>({w,i})).sort((a,b)=>(a.w.finished?1:0)-(b.w.finished?1:0)||(at(a.w)<at(b.w)?-1:at(a.w)>at(b.w)?1:a.i-b.i)).map(x=>x.w);
 }
 const nextWorkout=list=>list.find(w=>!w.finished&&w.recorded<w.total)||null;
 // The member's own diary (member_read.log) laid over the plan: training sets from this week
 // (the latest day wins), meals and the food totals from today only. Pure; the view is copied.
 // Best set (load × reps) per exercise over the whole diary (120 days), with its day.
 function bestLifts(records,log){
  const byId=new Map((records||[]).filter(r=>r.kind==='training').map(r=>[r.id,r])),best=new Map();
  for(const d of Object.keys(log||{}).sort())for(const [id,s] of Object.entries(log[d]?.sets||{})){
   const r=byId.get(id);if(!r||s.load===null||s.reps===null)continue;
   const cur=best.get(r.exercise);if(!cur||s.load*s.reps>cur.load*cur.reps)best.set(r.exercise,{exercise:r.exercise,label:r.label,unit:r.unit,load:s.load,reps:s.reps,day:d});}
  return [...best.values()];
 }
 // A typed portion: whole grams from 1 to 5000 (what the store accepts), or the reason it is refused.
 function portion(value){const s=String(value??'').trim().replace(',','.');if(!s||Number(s)<=0&&!Number.isNaN(Number(s)))return {error:'portionMin'};
  const n=Number(s);if(!Number.isInteger(n))return {error:'portionWhole'};if(n>5000)return {error:'portionMax'};return {grams:n};}
 // What was eaten today, in plan order: label, grams and kcal per item.
 const foodKcal=(f,g)=>Math.round((f.kcal||0)*g/100);
 const eaten=(records,extra)=>[...(records||[]).filter(r=>r.kind==='nutrition'&&r.actual?.state==='eaten')
  .map(r=>({id:r.id,meal:r.meal,label:r.label,grams:r.actual.grams,kcal:Math.round((r.planned?.per100?.energy||0)*r.actual.grams/100/1000)})),
  ...(extra||[]).map(x=>({id:x.id,extra:true,meal:null,slot:x.meal||null,label:null,name:x.name,grams:x.grams,kcal:foodKcal(x,x.grams)}))];
 // Which meal added food goes with (testklanten 2026-12-22): the member picks; by default the meal of this time of day.
 const FOOD_SLOTS=Object.freeze(['ontbijt','lunch','tussendoor','avond']);
 const slotNow=hour=>hour>=5&&hour<11?'ontbijt':hour>=11&&hour<14?'lunch':hour>=17&&hour<21?'avond':'tussendoor';
 // Food search over the basic list and the member's own (scanned) products; accents and case ignored.
 const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 // Several words (browsertest 2026-12-22: "boterham met kaas"): every word is looked up on its own (small words skipped,
 // everyday words mapped to the basic food); foods that match more words come first.
 const STOP=new Set(['met','en','of','de','het','een','with','and','or','the','a','mit','und','oder','der','die','das','ein','eine','van','op']);
 const ALIAS={boterham:'brood',boterhammen:'brood',snee:'brood',sneetje:'brood',sandwich:'brood',bread:'brood',brot:'brood',eieren:'ei',eitje:'ei',eitjes:'ei',egg:'ei',eggs:'ei',
  cheese:'kaas',kase:'kaas',banana:'banaan',banane:'banaan',bananen:'banaan',apple:'appel',apfel:'appel',appels:'appel',chicken:'kip',hahnchen:'kip',rice:'rijst',reis:'rijst',
  potato:'aardappel',kartoffel:'aardappel',aardappels:'aardappel',milk:'melk',milch:'melk',oats:'havermout',haferflocken:'havermout',quark:'kwark'};
 const words=q=>[...new Set(fold(q).split(/[\s,;+&]+/).filter(w=>w.length>=2&&!STOP.has(w)).map(w=>ALIAS[w]||w))];
 function searchFoods(q,products){
  const n=fold(q);if(n.length<2)return [];
  const ws=words(q);if(!ws.length)return [];
  const all=[...(products||[]).map(p=>({...p,own:true})),...FOODS];
  const hits=f=>{const w=fold(f.name);return fold(f.name).includes(n)?ws.length+1:ws.filter(x=>w.includes(x)).length;};
  const rank=f=>{const w=fold(f.name),parts=w.split(/[\s,()]+/);return w.startsWith(n)||ws.some(x=>w.startsWith(x))?0:parts.some(p=>ws.some(x=>p.startsWith(x)))?1:2;};
  return all.map(f=>({f,n:hits(f)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n||rank(a.f)-rank(b.f)||(b.f.own?1:0)-(a.f.own?1:0)||a.f.name.localeCompare(b.f.name)).map(x=>x.f).slice(0,ws.length>1?10:8);
 }
 // Catalog order: the plain product first (name starts with the word), then other matches; baby food and
 // drinks/snacks that only mention the word go last.
 const BABY=/\b(baby|babies|knijpzak|knijpzakje|fruithapje|hapje|groentehapje|kinder|peuter|maanden|\d+\s*m\+?|\d+\+)\b/;
 function remoteRank(f,ws){const w=fold(f.name);if(f.source==='bls'&&w.split(',')[0]===ws.join(' '))return -1;if(BABY.test(w))return 4;if(ws.some(x=>w===x))return 0;if(ws.some(x=>w.startsWith(x)))return 1;
  return w.split(/[\s,()-]+/).some(p=>ws.includes(p))?2:3;}
 // Typing in the food search (m = the member's search state): from 3 letters it searches; shorter or empty takes the old
 // results away (Youri 2026-12-28: they stayed after the text was deleted). A scanned new product is left alone.
 function foodTyped(m,q){m.query=q;if(String(q).trim().length>=3)return 'zoek';if(!m.results)return null;m.results=null;m.pick=null;return 'leeg';}
 // Usual portions next to grams (browsertest 2026-12-22), for the basic foods.
 const P=(nl,en,de,g)=>({label:[nl,en,de],grams:g});
 const PORTIONS={Banaan:[P('1 stuk','1 piece','1 Stück',120)],Appel:[P('1 stuk','1 piece','1 Stück',150)],Sinaasappel:[P('1 stuk','1 piece','1 Stück',150)],Kiwi:[P('1 stuk','1 piece','1 Stück',75)],
  Tomaat:[P('1 stuk','1 piece','1 Stück',100)],Wortel:[P('1 stuk','1 piece','1 Stück',70)],Avocado:[P('een halve','half','eine halbe',70)],
  Volkorenbrood:[P('1 snee','1 slice','1 Scheibe',35)],Witbrood:[P('1 snee','1 slice','1 Scheibe',35)],Rijstwafel:[P('1 wafel','1 cake','1 Waffel',8)],
  'Ei, gekookt':[P('1 ei','1 egg','1 Ei',55)],'Kaas 30+':[P('1 plak','1 slice','1 Scheibe',20)],'Kaas 48+':[P('1 plak','1 slice','1 Scheibe',20)],
  'Kipfilet beleg':[P('1 plakje','1 slice','1 Scheibe',15)],Pindakaas:[P('voor 1 boterham','for 1 slice','für 1 Scheibe',15)],Jam:[P('voor 1 boterham','for 1 slice','für 1 Scheibe',15)],
  Roomboter:[P('voor 1 boterham','for 1 slice','für 1 Scheibe',5)],Honing:[P('1 theelepel','1 teaspoon','1 Teelöffel',7)],Olijfolie:[P('1 eetlepel','1 tablespoon','1 Esslöffel',10)],
  Havermout:[P('1 portie','1 serving','1 Portion',40)],Muesli:[P('1 portie','1 serving','1 Portion',45)],'Halfvolle melk':[P('1 glas','1 glass','1 Glas',200)],
  'Magere kwark':[P('1 schaaltje','1 bowl','1 Schälchen',150)],'Magere yoghurt':[P('1 schaaltje','1 bowl','1 Schälchen',150)],'Griekse yoghurt 0%':[P('1 schaaltje','1 bowl','1 Schälchen',150)],
  'Griekse yoghurt vol':[P('1 schaaltje','1 bowl','1 Schälchen',150)],Skyr:[P('1 schaaltje','1 bowl','1 Schälchen',150)],Amandelen:[P('1 handje','1 handful','1 Handvoll',25)],
  Walnoten:[P('1 handje','1 handful','1 Handvoll',25)],'Wheyshake (poeder)':[P('1 schep','1 scoop','1 Messlöffel',30)],'Pure chocolade':[P('1 blokje','1 square','1 Stück',10)]};
 const portionsOf=(f,lang=0)=>f&&!f.brand&&Object.hasOwn(PORTIONS,f.name)?PORTIONS[f.name].map(p=>({label:p.label[lang]||p.label[0],grams:p.grams})):[];
 // Product catalog (Open Food Facts, server side): basics and own products first, then catalog products,
 // without products that only differ in barcode (same name, brand and kcal). Youri 2026-12-22.
 const foodKey=f=>f.barcode||f.name;
 function mergeFoods(local,remote,max=30,q=''){
  const ws=words(q);if(ws.length)remote=(remote||[]).map((f,i)=>({f,i,r:remoteRank(f,ws)})).sort((a,b)=>a.r-b.r||a.i-b.i).map(x=>x.f);
  const seen=new Set(),out=[...(local||[])],own=new Set(out.map(f=>f.barcode).filter(Boolean).map(b=>String(b).padStart(14,'0')));
  for(const f of remote||[]){if(f.barcode&&own.has(String(f.barcode).padStart(14,'0')))continue;const k=[f.name.toLowerCase(),String(f.brand||'').toLowerCase(),Math.round(f.kcal)].join('|');if(seen.has(k))continue;seen.add(k);out.push(f);}
  return out.slice(0,max);
 }
 // 'Skyr · Arla', but no brand that the name already has as whole words.
 const plainWords=s=>' '+String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
 const withBrand=(name,brand)=>brand&&!plainWords(name).includes(plainWords(brand))?name+' · '+brand:name;
 const shortName=n=>{const i=n.lastIndexOf(' · ');return i>0?withBrand(n.slice(0,i),n.slice(i+3)):n;};
 // Recently added foods (the member's own diary), newest first, for one-tap adding again.
 function recentFoods(log,max=6){
  const out=[],seen=new Set();
  for(const day of Object.keys(log||{}).sort().reverse())for(const x of [...(log[day]?.extra||[])].reverse()){
   const name=shortName(x.name),k=name.toLowerCase();if(seen.has(k))continue;seen.add(k);
   out.push({name,kcal:x.kcal,protein:x.protein,carbs:x.carbs,fat:x.fat,grams:x.grams,recent:true});if(out.length>=max)return out;}
  return out;
 }
 const logItem=f=>({name:withBrand(f.name,f.brand).slice(0,80),kcal:Math.round(f.kcal),protein:f.protein,carbs:f.carbs,fat:f.fat});
 // Mini-Youri: the badge head (big head, bold outline, flat cel shading, buzz cut, big smile, short beard) on the
 // animation body of oefeningen_v1/rig.js, in a pose per badge kind. Static SVG, no scripts.
 const SK='#F3C4A0',SH='#DE9F7B',OL='#3B2A21',HR='#4A3527',HR2='#6E5241';
 const head=`<path d="M27.5 33h9v9.6q-4.5 2.4-9 0z" fill="${SH}" stroke="${OL}" stroke-width=".9"/>`
  +`<g transform="translate(32 21) scale(1.12) translate(-32 -21)">`
  +`<ellipse cx="22.4" cy="22" rx="2.2" ry="2.9" fill="${SK}" stroke="${OL}" stroke-width=".8"/><ellipse cx="41.6" cy="22" rx="2.2" ry="2.9" fill="${SK}" stroke="${OL}" stroke-width=".8"/>`
  +`<path d="M23 20.5C23 12.8 27 9.5 32 9.5s9 3.3 9 11c0 6.8-1.6 10.6-4.4 12.8-2.6 2-6.6 2-9.2 0C24.6 31.1 23 27.3 23 20.5z" fill="${SK}" stroke="${OL}" stroke-width=".9"/>`
  +`<path d="M38.6 13.8c2 2 2.6 4.4 2.4 7.6 0 6-1.6 9.8-4.4 11.8-1.4 1-3 1.4-4.6 1.4 3-1.6 5.8-5 6.4-10.4.4-3.6.4-7.2.2-10.4z" fill="${SH}" opacity=".55"/>`
  +`<path d="M27.4 29.4c-.8 3 .4 4.8 2.2 5.4 1.5.5 3.3.5 4.8 0 1.8-.6 3-2.4 2.2-5.4-.6 1.6-1.6 2.4-2.6 2.2-1.4 1.2-2.6 1.2-4 0-1 .2-2-.6-2.6-2.2z" fill="${HR}" opacity=".85"/>`
  +`<path d="M27.9 27q4.1-2 8.2 0l-.3.6q-3.8-1.2-7.6 0z" fill="${HR}" opacity=".8"/>`
  +`<path d="M23.2 18C22.8 11.2 27 8.4 32 8.4s9.2 2.8 8.8 9.6c-1-3.6-3.8-5.6-8.8-5.6s-7.8 2-8.8 5.6z" fill="${HR}" stroke="${OL}" stroke-width=".9" stroke-linejoin="round"/>`
  +`<path d="M27.6 10.6q4.4-1.4 8.8 0" fill="none" stroke="${HR2}" stroke-width="1.2" stroke-linecap="round"/>`
  +`<path d="M25.5 17q2.6-1 5.1-.3M33.4 16.7q2.5-.7 5.1.3" fill="none" stroke="#3A281D" stroke-width="1.9" stroke-linecap="round"/>`
  +`<ellipse cx="28.2" cy="20.6" rx="2.1" ry="2.3" fill="#fff" stroke="${OL}" stroke-width=".6"/><ellipse cx="35.8" cy="20.6" rx="2.1" ry="2.3" fill="#fff" stroke="${OL}" stroke-width=".6"/>`
  +`<circle cx="28.4" cy="20.9" r="1.35" fill="#7D8F70"/><circle cx="35.6" cy="20.9" r="1.35" fill="#7D8F70"/><circle cx="28.4" cy="20.9" r=".7" fill="${OL}"/><circle cx="35.6" cy="20.9" r=".7" fill="${OL}"/>`
  +`<circle cx="28.9" cy="20.3" r=".45" fill="#fff"/><circle cx="36.1" cy="20.3" r=".45" fill="#fff"/>`
  +`<path d="M32.2 22.6q1.3 2.6-.4 3.3" fill="none" stroke="${SH}" stroke-width=".9" stroke-linecap="round"/>`
  +`<path d="M27.6 27.8q4.4 5 8.8 0z" fill="#8E3B30" stroke="${OL}" stroke-width=".9" stroke-linejoin="round"/><path d="M28.1 28q3.9 1.2 7.8 0l-.5 1q-3.4.9-6.8 0z" fill="#fff"/>`
  +`<ellipse cx="25.6" cy="25" rx="1.7" ry="1" fill="#EE8E7E" opacity=".45"/><ellipse cx="38.4" cy="25" rx="1.7" ry="1" fill="#EE8E7E" opacity=".45"/></g>`;
 // The same head in profile (facing right) for the exercise animations: same skin, buzz cut, eyes, brows, grin, blush
 // and short beard round the chin and mouth only (no sideburns, Youri 2026-12-22). The eye sits between <!--oog-->
 // markers so the animation can aim it; the neck between <!--nek--> markers so it can go behind the collar.
 const headSide=`<!--nek--><path d="M25.8 29h10.8l1.4 13.6q-6.8 2.4-13.4 0z" fill="${SH}" stroke="${OL}" stroke-width=".9"/><!--/nek-->`
  +`<g transform="translate(32 21) scale(1.12) translate(-32 -21)">`
  +`<path d="M23 21C22.6 13.6 26.8 9.2 32.4 9.2C38 9.2 41.4 12.6 41.8 17.2C42 18.6 42.2 19.4 42.6 20.2C43.4 21.4 44.2 22.6 44.3 23.8C44.4 24.9 43.6 25.4 42.7 25.5L42.8 27C43 28.6 42.8 29.6 42.4 30.4C42.6 32.4 41.4 34.2 39.2 34.8C36.6 35.4 33.4 34.4 31.2 32.6C29.8 31.4 28.6 30.8 27.2 30.8C24.4 29.8 23.2 26 23 21z" fill="${SK}" stroke="${OL}" stroke-width=".9" stroke-linejoin="round"/>`
  +`<path d="M31.4 30.8C33.6 33.4 36.6 34.6 39.2 34.4C36.8 34.2 34.2 33.2 32.4 31.4z" fill="${SH}" opacity=".55"/>`
  +`<!--baard--><path d="M36.4 29.4C36 31.8 36.8 33.6 38.6 34.2C40.6 34.8 42.4 33.4 42.6 30.8L41.8 30.2C41.2 31.4 40 31.9 39 31.5C37.9 31.1 37.1 30.4 36.4 29.4z" fill="${HR}" opacity=".85"/><path d="M40.8 26.7Q42.1 26.1 43.1 26.6L43 27.3Q41.9 26.9 40.8 27.3z" fill="${HR}" opacity=".8"/><!--/baard-->`
  +`<path d="M28.8 19.4c1.8-1.2 3.8-.4 3.8 2 0 2-.8 3.8-2.2 4.6-1.2.6-2-.2-2-1.2z" fill="${SK}" stroke="${OL}" stroke-width=".8" stroke-linejoin="round"/><path d="M29.8 21q1.4-.4 1.4 1.4" fill="none" stroke="${SH}" stroke-width=".8" stroke-linecap="round"/>`
  +`<path d="M23.1 22.4C22.2 13.8 26.6 8.2 32.6 8.2C37.8 8.2 41 10.4 41.4 13.6C40 12.6 38.2 12.3 36.4 12.7C34.2 13.2 32.9 15 32.4 17.4C31.8 18.4 30.8 18.8 29.6 18.8C27.8 18.9 26.6 20.4 26 22.6C25.6 24 25.2 24.8 24.4 25.2C23.6 24.4 23.2 23.4 23.1 22.4z" fill="${HR}" stroke="${OL}" stroke-width=".9" stroke-linejoin="round"/>`
  +`<path d="M29 10.2q4.4-1.6 8.8.4" fill="none" stroke="${HR2}" stroke-width="1.2" stroke-linecap="round"/><path d="M32.6 18.2q.3.9.1 1.6M25.2 26q1.2 1.4 2.8 2" fill="none" stroke="${HR}" stroke-width="1.1" opacity=".35" stroke-linecap="round"/>`
  +`<path d="M37.2 17.2q2.7-1.2 4.7.1" fill="none" stroke="#3A281D" stroke-width="1.9" stroke-linecap="round"/>`
  +`<!--oog--><path d="M37.8 20.9Q39.9 19.2 41.6 20.4Q41.1 22.4 37.8 20.9z" fill="#fff" stroke="${OL}" stroke-width=".6"/><circle cx="40.3" cy="20.9" r="1.15" fill="#7D8F70"/><circle cx="40.5" cy="20.9" r=".6" fill="${OL}"/><circle cx="40.8" cy="20.4" r=".3" fill="#fff"/><!--/oog-->`
  +`<path d="M42.9 22.4q1 1.6.4 2.8" fill="none" stroke="${SH}" stroke-width=".9" stroke-linecap="round"/>`
  +`<path d="M39 27.6Q41.8 31.2 43 27.3z" fill="#8E3B30" stroke="${OL}" stroke-width=".8" stroke-linejoin="round"/><path d="M39.5 27.7q1.8.5 3.4-.3l-.2.7q-1.5.5-3 0z" fill="#fff"/>`
  +`<ellipse cx="38.4" cy="25.2" rx="1.7" ry="1" fill="#EE8E7E" opacity=".45"/></g>`;
 const flame=`<path d="M51.5 17c-4.6-3.6-2.8-9.2 1-12 0 3.6 2.8 4.6 3.7 1.8 2.8 3.6 3.6 8.4 0 10.2-1.3 1-3.4 1-4.7 0z" fill="#F08A2C" stroke="${OL}" stroke-width=".8"/><path d="M53 16.2c-1.8-1.6-1.3-4 .4-5.4.4 1.8 1.6 2.4 2.2 1.1 1.1 1.8 1.1 3.6-.4 4.3-.7.4-1.6.4-2.2 0z" fill="#FFD66B"/>`;
 const liftBar=`<path d="M2 7h60" stroke="${OL}" stroke-width="3.4" stroke-linecap="round"/><path d="M2 7h60" stroke="#8A949C" stroke-width="1.8" stroke-linecap="round"/>`
   +`<rect x="1" y="1" width="5" height="12" rx="1.6" fill="#30566A" stroke="${OL}" stroke-width=".8"/><rect x="58" y="1" width="5" height="12" rx="1.6" fill="#30566A" stroke="${OL}" stroke-width=".8"/>`;
 const calProp=`<rect x="20" y="44" width="24" height="18" rx="3" fill="#fff" stroke="${OL}" stroke-width=".9"/><path d="M20 47q0-3 3-3h18q3 0 3 3v2.4H20z" fill="#2F6B4F" stroke="${OL}" stroke-width=".9"/>`
   +`<path d="M26.4 55l3 3 6.6-6.6" fill="none" stroke="#2F6B4F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
 const cheerProp=`<path d="M25.6 6.6l2.2-5.8L32 4.4 36.2.8l2.2 5.8z" fill="#F5C531" stroke="${OL}" stroke-width=".8" stroke-linejoin="round"/>`
   +`<circle cx="16" cy="9" r="1.4" fill="#F08A2C"/><circle cx="48" cy="8" r="1.4" fill="#5BC0BE"/><rect x="44.5" y="13" width="2.4" height="2.4" fill="#E85A8A" transform="rotate(20 45.7 14.2)"/><rect x="17.5" y="14" width="2.2" height="2.2" fill="#7B4FC0" transform="rotate(-25 18.6 15.1)"/>`;
 // The badges use the same mini-Youri as the exercise animations (Youri 2026-12-22): new body, old face, seen from
 // the front. The props above keep their old place round the head: T maps the old 64-box onto the animation's coordinates.
 const T='translate(120 70.5) scale(1.05) translate(-32 -41)',art=x=>'<g transform="'+T+'">'+x+'</g>';
 const ST={hip:[120,112.5],sh:[120,70.5],foot:[110,184],footF:[130,184]};
 const RIGPOSE={
  lift:{hand:[99,36],handF:[141,36],poles:{elbow:[80,58],elbowF:[160,58]},art:{back:art(liftBar)}},
  flame:{hand:[117,88],elbow:[107,95],handF:[139,48],poles:{elbow:[80,80],elbowF:[170,74]},art:{front:art(flame)}},
  cal:{hand:[105,83],handF:[135,83],elbow:[102,93],elbowF:[138,93],poles:{elbow:[84,100],elbowF:[156,100]},art:{front:art(calProp)}},
  cheer:{hand:[100,44],handF:[140,44],poles:{elbow:[74,66],elbowF:[166,66]},art:{front:art(cheerProp)}}};
 const rigDef=pose=>{const x=RIGPOSE[pose]||RIGPOSE.lift;return {view:'front',gaze:[0,0],poles:x.poles,art:x.art,keys:[{...ST,hand:x.hand,handF:x.handF,...(x.elbow?{elbow:x.elbow}:{}),...(x.elbowF?{elbowF:x.elbowF}:{})}]};};
 function dubbel(){return globalThis.FMZOefDubbel||(typeof require==='function'?(()=>{try{return require('../oefeningen_v1/dubbel.js');}catch{return null;}})():null);}
 function rig(){return globalThis.FMZRig||(typeof require==='function'?(()=>{try{return require('../oefeningen_v1/rig.js');}catch{return null;}})():null);}
 // Drawn in the 64-box as before, a little smaller than the old head so the shoulders and arms fit in the round badge.
 const mini=pose=>{const R=rig(),body=R?'<g transform="translate(32 38) scale(.66) translate(-120 -70.5)">'+R.frame(rigDef(pose),0).replace(/^<ellipse[^>]*\/>/,'')+'</g>':head;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;};
 const badgePose=id=>id==='train-100'||id==='streak-52'?'cheer':id.startsWith('streak')?'flame':id.startsWith('month')||id.startsWith('habit')?'cal':'lift';
 // Achievement badges (achieve_v1 read): earned and still to get, in the catalogue order.
 const BADGE_ORDER=['train-1','train-10','train-25','train-50','train-100','streak-4','streak-12','streak-26','streak-52','month-1','habit-7']; // habit-7: gewoonte van de week
 // Testronde 3: achievement names in the member's language (achieve_v1 only knows the Dutch title).
 const BADGE_TITLES=Object.freeze({'train-1':['Eerste training','First workout','Erstes Training'],'month-1':['Eerste trainingsmaand','First training month','Erster Trainingsmonat'],
  'habit-7':['Gewoonte 7/7','Habit 7/7','Gewohnheit 7/7']});
 function badgeTitle(id,lang=0){
  const l=[0,1,2].includes(lang)?lang:0,own=BADGE_TITLES[id];if(own)return own[l];
  const m=/^(train|streak)-(\d+)$/.exec(String(id));if(!m)return null;
  return m[1]==='train'?[m[2]+' trainingen',m[2]+' workouts',m[2]+' Trainings'][l]:[m[2]+' weken op rij',m[2]+' weeks in a row',m[2]+' Wochen in Folge'][l];
 }
 const FIRST=['1e','1st','1.'];
 function badges(a,lang=0){
  if(!a)return [];
  const all=[...(a.achievements||[]).map(x=>({...x,earned:true})),...(a.next||[]).map(x=>({...x,earned:false}))];
  return all.sort((x,y)=>BADGE_ORDER.indexOf(x.id)-BADGE_ORDER.indexOf(y.id)).map(x=>{
   const [kind,n]=x.id.split('-'),goal=Number(n)||1;
   return {id:x.id,title:badgeTitle(x.id,lang)||x.title||x.id,first:FIRST[[0,1,2].includes(lang)?lang:0],kind,earned:x.earned,day:x.earned&&Number.isSafeInteger(x.at)?amsDay(x.at):null,
    now:!x.earned&&kind==='streak'?Math.min(goal,a.streak?.best||0):null,goal};
  });
 }
 // A product typed over from the package (per 100 g); empty macro = 0, one decimal kept.
 function productInput(v){
  const name=String(v.name||'').trim();if(!name||name.length>80)return {error:'productName'};
  const n=x=>{const s=String(x??'').trim().replace(',','.');return s===''?0:Number(s);};
  const kcal=n(v.kcal);if(String(v.kcal??'').trim()===''||!Number.isFinite(kcal)||kcal<0||kcal>900)return {error:'productKcal'};
  const m={};for(const k of ['protein','carbs','fat']){const x=n(v[k]);if(!Number.isFinite(x)||x<0||x>100)return {error:'productMacro'};m[k]=Math.round(x*10)/10;}
  return {product:{barcode:String(v.barcode),name,kcal:Math.round(kcal),...m}};
 }
 const findBarcode=(code,products)=>(products||[]).find(p=>String(p.barcode).padStart(14,'0')===String(code).padStart(14,'0'))||null;
 // Barcode scanning: Pro, Youri AI (trial too), Personal Coaching and the owner; never free.
 const canScan=b=>!!b&&(b.isOwner===true||b.tier==='pro'||b.tier==='ai'||b.source==='personal_coaching');
 // The latest day of this week on which a set was logged (to remove it again), or null.
 function setDayOf(log,key,today){const from=addDays(today,-dayIndex(today));
  return Object.keys(log||{}).filter(d=>d>=from&&d<=today&&log[d]?.sets?.[key]).sort().at(-1)||null;}
 // An own schema (made by the member or by Youri AI and confirmed; member doc `plans`) as plan rows in
 // the same shape as the server's records, so the training and food screens work unchanged.
 function ownRecords(plans){
  const out={training:null,nutrition:null},tp=plans?.training,np=plans?.nutrition,three=x=>[x,x,x];
  if(tp?.days?.length){
   const records=[],sessions=[];
   for(const d of tp.days){const workout='own:'+tp.id+':'+d.day;
    sessions.push({day:d.day,seconds:null,exercises:d.exercises.map(e=>({exercise:e.slug,rest:e.rest}))});
    d.exercises.forEach((e,i)=>{for(let s=1;s<=e.sets;s++)records.push({id:workout+':'+i+':'+s,kind:'training',workout,day:d.day,exercise:e.slug,
     label:three(e.slug),index:s,unit:'kg',planned:{load:e.load,reps:{min:e.reps.min,max:e.reps.max},...(e.sec?{sec:true}:{})}});});}
   out.training={records,sessions};
  }
  if(np?.meals?.length){
   const records=[],m1000=x=>Math.round(x*1000);
   np.meals.forEach((m,i)=>m.items.forEach((it,j)=>{const per=v=>it.grams>0?m1000(v*100/it.grams):0;
    records.push({id:'own:'+np.id+':'+i+':'+j,kind:'nutrition',meal:'meal-'+(i+1),moment:m.moment,label:three(it.name),
     planned:{grams:Math.round(it.grams),bounds:{min:0,max:Math.max(1000,Math.round(it.grams*3))},
      per100:{energy:per(it.kcal),protein:per(it.protein),carb:per(it.carbs),fat:per(it.fat)},
      nutrients:{energy:m1000(it.kcal),protein:m1000(it.protein),carb:m1000(it.carbs),fat:m1000(it.fat)}}});}));
   const sum=k=>np.meals.reduce((a,m)=>a+m.items.reduce((b,it)=>b+it[k],0),0);
   out.nutrition={records,meals:np.meals.map(m=>({name:three(m.name)})),goal:{energy:m1000(np.kcal),protein:m1000(sum('protein')),carb:m1000(sum('carbs')),fat:m1000(sum('fat'))}};
  }
  return out;
 }
 function overlay(view,log,today,plans=null){
  if(!view?.state)return view;
  const own=ownRecords(plans);
  // The server's own meal rows are fictional fixture data ("Rijst-bonenkom", "Rijst (test)", 60 g protein; browsertest
  // nepklanten 2026-12-22). A member (plans known) without a nutrition schema sees no plan meals and no day goal.
  if(plans&&typeof plans==='object'&&!own.nutrition&&(view.state.records||[]).some(r=>r.kind==='nutrition')){
   const st=view.state,{nutrition,...active}=st.active||{},{goal,...fs}=st.foodSummary||{};
   view={...view,state:{...st,active,foodSummary:fs,records:(st.records||[]).filter(r=>r.kind!=='nutrition')}};
  }
  if(own.training||own.nutrition){
   const st=view.state,keep=r=>!(own.training&&r.kind==='training')&&!(own.nutrition&&r.kind==='nutrition');
   const active={...(st.active||{})};
   if(own.training)active.training={...(active.training||{}),sessions:own.training.sessions};
   if(own.nutrition)active.nutrition={...(active.nutrition||{}),meals:own.nutrition.meals};
   const foodSummary=own.nutrition?{...(st.foodSummary||{}),goal:{...(st.foodSummary?.goal||{}),totals:own.nutrition.goal}}:st.foodSummary;
   view={...view,state:{...st,active,foodSummary,records:[...(st.records||[]).filter(keep),...(own.training?.records||[]),...(own.nutrition?.records||[])]}};
  }
  const from=addDays(today,-dayIndex(today)),days=Object.keys(log||{}).filter(d=>d>=from&&d<=today).sort();
  const sets={},done=new Set(),meals=(log||{})[today]?.meals||{};
  for(const d of days){Object.assign(sets,log[d].sets||{});for(const w of log[d].done||[])done.add(w);}
  // An own schema that was changed this week gets a new id (testklanten 2026-12-22): sets logged under the old id stay,
  // matched on weekday, exercise and set number; a finished workout stays finished on its weekday.
  const ids=new Set((view.state.records||[]).map(r=>r.id)),spare=new Map(),OWN=/^own:(.+):(mon|tue|wed|thu|fri|sat|sun):(\d+):(\d+)$/;
  for(const [k,v] of Object.entries(sets)){const m=OWN.exec(k);if(!m||ids.has(k)||!v?.exercise)continue;
   const at=m[2]+'|'+v.exercise+'|'+m[4];if(!spare.has(at))spare.set(at,[]);spare.get(at).push(k);}
  const doneDays=new Set([...done].map(w=>/^own:.+:(mon|tue|wed|thu|fri|sat|sun)$/.exec(w)?.[1]).filter(Boolean));
  for(const r of view.state.records||[])if(r.kind==='training'&&/^own:/.test(r.workout||'')&&doneDays.has(r.day))done.add(r.workout);
  const records=(view.state.records||[]).map(r=>{
   if(r.kind==='training'){let key=r.id;if(!sets[key]&&/^own:/.test(key))key=spare.get(r.day+'|'+r.exercise+'|'+r.index)?.shift()||key;
    const s=sets[key];return {...r,...(s&&key!==r.id?{from:key}:{}),actual:s?{load:s.load,reps:s.reps,rir:null,rpe:s.rpe}:{load:null,reps:null,rir:null,rpe:null}};}
   if(r.kind==='nutrition'){const m=meals[r.id];return {...r,actual:m?{state:m.state,grams:m.grams}:{state:'missing',grams:null}};}
   return r;});
  let totals=null;
  for(const r of records)if(r.kind==='nutrition'&&r.actual.state!=='missing'){
   totals=totals||{energy:0,protein:0,carb:0,fat:0};
   for(const k of Object.keys(totals))totals[k]+=Math.round((r.planned?.per100?.[k]||0)*(r.actual.grams||0)/100);}
  // extra food the member added (per 100 g in kcal / grams -> milli units like the plan)
  for(const x of (log||{})[today]?.extra||[]){totals=totals||{energy:0,protein:0,carb:0,fat:0};
   totals.energy+=Math.round(x.kcal*1000*x.grams/100);totals.protein+=Math.round(x.protein*1000*x.grams/100);totals.carb+=Math.round(x.carbs*1000*x.grams/100);totals.fat+=Math.round(x.fat*1000*x.grams/100);}
  return {...view,state:{...view.state,records,finishedWorkouts:[...done],foodSummary:{...(view.state.foodSummary||{}),totals}}};
 }
 // "Vorige keer" (testklanten 2026-12-22): the sets of the last day before today on which this exercise was logged,
 // in set order. Older diary rows without exercise match on the plan keys of that exercise (ids).
 // An exercise in the library twice (oefeningen_v1/dubbel.js): sets logged under the old slug count too.
 function lastTime(log,slug,today,ids=[]){
  const keys=new Set(ids),no=k=>Number(String(k).split(':').at(-1))||0,D=dubbel(),same=s=>D?D.canon(s)===D.canon(slug):s===slug;
  for(const d of Object.keys(log||{}).filter(x=>x<today).sort().reverse()){
   let hit=Object.entries(log[d]?.sets||{}).filter(([k,v])=>v&&(v.reps!==null||v.load!==null)&&(v.exercise?same(v.exercise):keys.has(k)));
   // Done with the schema and loose (los.js) on one day: the schema sets, never a mix.
   {const own=hit.filter(([k])=>!k.startsWith('los:'));if(own.length)hit=own;}
   if(hit.length)return {day:d,sets:hit.sort((a,b)=>no(a[0])-no(b[0])).map(([,v])=>({load:v.load,reps:v.reps}))};
  }
  return null;
 }
 const minutes=sec=>Math.max(5,Math.round((sec||0)/60/5)*5);
 const repsText=p=>p?.reps?(p.reps.min===p.reps.max?String(p.reps.min):p.reps.min+'–'+p.reps.max):'—';
 // Meals of the primary workspace grouped per meal, in time order.
 function meals(records){
  const map=new Map();
  for(const r of records||[]){
   if(r.kind!=='nutrition')continue;
   if(!map.has(r.meal))map.set(r.meal,{id:r.meal,moment:r.moment,items:[]});
   map.get(r.meal).items.push(r);
  }
  return [...map.values()].sort((a,b)=>String(a.moment).localeCompare(String(b.moment)));
 }
 function mealEnergy(m){return m.items.reduce((a,r)=>a+(r.actual?.state==='eaten'&&r.actual.grams!==null?(r.planned.per100?.energy||0)*r.actual.grams/100:r.planned.nutrients?.energy||0),0);}
 const mealState=m=>m.items.every(r=>r.actual?.state==='eaten')?'eaten':m.items.some(r=>r.actual?.state!=='missing')?'partial':'open';
 // Line chart path for values over days, in a w×h box.
 function chart(points,w=340,h=120,pad=10){
  if(!points.length)return {path:'',dots:[]};
  const xs=points.map(p=>Date.parse(p.day+'T12:00:00Z')),ys=points.map(p=>p.value);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const sx=x=>x1===x0?w/2:pad+(x-x0)/(x1-x0)*(w-2*pad),sy=y=>y1===y0?h/2:pad+(1-(y-y0)/(y1-y0))*(h-2*pad);
  const dots=points.map((p,i)=>({x:Math.round(sx(xs[i])*10)/10,y:Math.round(sy(ys[i])*10)/10,day:p.day,value:p.value}));
  return {path:dots.map((d,i)=>(i?'L':'M')+d.x+' '+d.y).join(' '),dots};
 }
 // An AI answer as blocks: short title lines, bullet and numbered lists, paragraphs. Text only; the screen
 // puts it in text nodes, so nothing in it is ever read as HTML. **bold** marks are dropped.
 function chatBlocks(text){
  const out=[],lines=String(text||'').replace(/\r/g,'').split('\n'),clean=x=>x.replace(/\*\*/g,'').trim();
  const add=(type,v)=>{const last=out.at(-1);
   if(type==='p'){if(last?.type==='p'&&!last.gap)last.text+='\n'+v;else out.push({type:'p',text:v});}
   else if(last?.type===type&&!last.gap)last.items.push(v);else out.push({type,items:[v]});};
  for(let i=0;i<lines.length;i++){
   const raw=lines[i].trim();if(!raw){if(out.length)out.at(-1).gap=true;continue;}
   let m;
   if((m=/^[-•*]\s+(.*)$/.exec(raw)))add('ul',clean(m[1]));
   else if((m=/^\d{1,2}[.)]\s+(.*)$/.exec(raw)))add('ol',clean(m[1]));
   else{const v=clean(raw),next=(lines[i+1]||'').trim(),prevGap=!out.length||out.at(-1).gap;
    if(prevGap&&/^([-•*\d]|\p{Lu})/u.test(next)&&v.length<=40&&!/[.!?:;,]$/.test(v))out.push({type:'h',text:v,gap:true});
    else add('p',v);}
  }
  return out.map(({gap,...b})=>b);
 }
 function dateText(iso,lang,{weekday=true}={}){
  const d=new Date(iso+'T12:00:00Z');const wd=W.weekdaysLong[lang][(d.getUTCDay()+6)%7];
  const txt=d.getUTCDate()+' '+W.months[lang][d.getUTCMonth()];
  return weekday?wd.charAt(0).toUpperCase()+wd.slice(1)+' '+txt:txt;
 }
 const shortDate=(iso,lang)=>new Date(iso+'T12:00:00Z').getUTCDate()+' '+W.months[lang][new Date(iso+'T12:00:00Z').getUTCMonth()].slice(0,3);
 const isDayLike=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'));
 const amsDay=ms=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
 const amsTime=ms=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'}).format(ms);
 const amsHour=ms=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',hour:'2-digit',hour12:false}).format(ms))%24;

 // ---- DOM ----
 function dom(doc){
  const SVG='http://www.w3.org/2000/svg';
  function h(tag,props,...kids){
   const n=doc.createElement(tag);
   if(typeof props==='string')n.className=props;
   else if(props)for(const [k,v] of Object.entries(props)){
    if(v===null||v===undefined||v===false)continue;
    if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='on')for(const [e,f] of Object.entries(v))n.addEventListener(e,f);
    else if(k==='style')n.setAttribute('style',v);else if(k in n&&typeof v!=='string')n[k]=v;else n.setAttribute(k,v===true?'':v);
   }
   for(const c of kids.flat()){if(c===null||c===undefined||c===false)continue;n.append(c.nodeType?c:doc.createTextNode(String(c)));}
   return n;
  }
  function icon(name,cls){
   const s=doc.createElementNS(SVG,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');s.setAttribute('focusable','false');
   s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');
   if(cls)s.setAttribute('class',cls);s.innerHTML=ICONS[name]||'';return s;
  }
  function svg(markup,attrs){const s=doc.createElementNS(SVG,'svg');for(const [k,v] of Object.entries(attrs||{}))s.setAttribute(k,v);s.innerHTML=markup;return s;}
  return {h,icon,svg};
 }
 // What a workout trains (Youri 2026-12-22: "Benen & billen" instead of "Training A"), from the body region of
 // each exercise (member_v1/spieren.js, made from the exercise catalog). null when the exercises are unknown.
 const FOCUS={legs:['Benen & billen','Legs & glutes','Beine & Po'],push:['Borst, schouders & triceps','Chest, shoulders & triceps','Brust, Schultern & Trizeps'],
  pull:['Rug & biceps','Back & biceps','Rücken & Bizeps'],upper:['Bovenlichaam','Upper body','Oberkörper'],full:['Hele lichaam','Full body','Ganzkörper'],core:['Buik & core','Abs & core','Bauch & Core']};
 function workoutFocus(exercises,lang=0){
  const M=globalThis.FMZMuscleMap||(typeof require==='function'?require('./spieren.js'):null);if(!M)return null;
  const n={p:0,t:0,b:0,c:0};let known=0;
  for(const e of exercises||[]){const r=M.get(String(e.exercise||'').toLowerCase())||M.get(String(e.label||'').toLowerCase());if(r){n[r]++;known++;}}
  if(!known)return null;
  const up=n.p+n.t,pick=k=>FOCUS[k][lang]??FOCUS[k][0];
  if(n.c/known>0.5)return pick('core');
  // Core work counts for neither side (testronde 4: squat, deadlift, leg press, curls, calves and a dead bug was "Full body").
  if(n.b&&up)return n.b/(n.b+up)>=0.75?pick('legs'):up/(n.b+up)>=0.75?(n.p&&n.t?pick('upper'):pick(n.p?'push':'pull')):pick('full');
  if(n.b)return pick('legs');
  if(n.p&&n.t)return n.p/up>=0.75?pick('push'):n.t/up>=0.75?pick('pull'):pick('upper');
  return n.p?pick('push'):n.t?pick('pull'):pick('core');
 }
 return Object.freeze({badgeTitle,workoutFocus,ownRecords,SCREENS,W,DAYS,ICONS,route,href,greetingKey,num,stepsIn,thousands,decimal,FOOD_SLOTS,slotNow,litres,sleepText,kcal,grams,pct,dayIndex,addDays,weekOf,
  workouts,isDone,nextWorkout,rotation,overlay,setDayOf,lastTime,eaten,bestLifts,portion,foodKcal,kilo,kiloIn,searchFoods,foodTyped,mergeFoods,portionsOf,foodKey,logItem,recentFoods,findBarcode,canScan,productInput,badges,mini,badgePose,rigDef,head,headSide,FOODS,minutes,repsText,meals,mealEnergy,mealState,chart,dateText,chatBlocks,shortDate,isDayLike,amsDay,amsTime,amsHour,dom});
});
