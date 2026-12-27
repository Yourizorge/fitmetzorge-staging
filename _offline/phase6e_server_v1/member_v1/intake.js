'use strict';
// member_v1: the welcome intake (Youri 2026-12-22). Before the tour, a new member says what they want,
// one question per screen. The answers are kept in the member's own document (member_intake_save).
// With Youri AI the same answers go to Youri AI's schema forms, so a training schema and a nutrition
// schema are ready to accept in the chat. Pain or an injury only goes to Youri AI with the member's
// explicit consent; severe pain never gets a schema (GP or Youri first). Text only through text nodes.
(function(root,factory){const api=factory(root.FMZMemberKit||(typeof require==='function'?require('./kit.js'):null),root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberIntake=api;})(globalThis,(K,root)=>{
 const LATER='fmz.intake.later';
 const DL=root.FMZMemberDoelen||(typeof require==='function'?require('./doelen.js'):null); // the day and sleep questions (Youri 2026-12-27)
 const T={
  hi:['Hoi{name}! Vertel me wat je wilt','Hi{name}! Tell me what you want','Hallo{name}! Erzähl mir, was du willst'],
  hiText:['Een paar korte vragen, ongeveer drie minuten. Daarna zet Youri AI een trainingsschema en voedingsadvies voor je klaar dat bij jou past.','A few short questions, about three minutes. Then Youri AI prepares a training plan and nutrition advice that fit you.','Ein paar kurze Fragen, etwa drei Minuten. Danach erstellt Youri AI einen Trainingsplan und Ernährungstipps, die zu dir passen.'],
  start:['Beginnen','Start','Los geht\'s'],later:['Later','Later','Später'],back:['Vorige','Back','Zurück'],next:['Volgende','Next','Weiter'],
  step:['Vraag {n} van {t}','Question {n} of {t}','Frage {n} von {t}'],optional:['Mag je overslaan','You may skip this','Darfst du überspringen'],
  goal:['Wat is je doel?','What is your goal?','Was ist dein Ziel?'],
  goals:{afvallen:[['Afvallen','Minder vet, strakker'],['Lose fat','Less fat, leaner'],['Abnehmen','Weniger Fett, straffer']],
   spieren:[['Spieren opbouwen','Meer spiermassa'],['Build muscle','More muscle mass'],['Muskeln aufbauen','Mehr Muskelmasse']],
   sterker:[['Sterker worden','Zwaarder tillen'],['Get stronger','Lift heavier'],['Stärker werden','Schwerer heben']],
   fitter:[['Fitter worden','Meer conditie en energie'],['Get fitter','More stamina and energy'],['Fitter werden','Mehr Ausdauer und Energie']],
   gezond:[['Gezond en fit blijven','Lekker in je vel'],['Stay healthy and fit','Feel good'],['Gesund und fit bleiben','Wohlfühlen']],
   balans:[['Vallen voorkomen / balans','Stevig staan en lopen'],['Prevent falls / balance','Stand and walk steadily'],['Stürze vermeiden / Gleichgewicht','Sicher stehen und gehen']]},
  level:['Hoeveel ervaring heb je met trainen?','How much training experience do you have?','Wie viel Trainingserfahrung hast du?'],
  levels:{beginner:[['Beginner','Net begonnen of lang niet getraind'],['Beginner','Just started or long break'],['Anfänger','Gerade angefangen oder lange Pause']],
   beetje:[['Een beetje','Ik train af en toe'],['Some','I train now and then'],['Etwas','Ich trainiere ab und zu']],
   gevorderd:[['Gevorderd','Ik train al lang en vaak'],['Advanced','I have trained often for a long time'],['Fortgeschritten','Ich trainiere schon lange und oft']]},
  days:['Op welke dagen wil je trainen?','On which days do you want to train?','An welchen Tagen willst du trainieren?'],
  daysWhy:['Tik 2 tot 6 dagen aan. Youri AI zet je schema precies op deze dagen en houdt rekening met de rust ertussen.','Tap 2 to 6 days. Youri AI puts your plan on exactly these days and plans the rest in between.','Tippe 2 bis 6 Tage an. Youri AI legt deinen Plan genau auf diese Tage und plant die Pausen dazwischen.'],
  daysN:['{n} dagen','{n} days','{n} Tage'],daysN1:['1 dag','1 day','1 Tag'],
  minutes:['Hoe lang mag een training duren?','How long may a workout take?','Wie lange darf ein Training dauern?'],
  place:['Waar train je?','Where do you train?','Wo trainierst du?'],
  places:{sportschool:[['In de sportschool','Alle apparaten en gewichten'],['At the gym','All machines and weights'],['Im Fitnessstudio','Alle Geräte und Gewichte']],
   thuis_spullen:[['Thuis, met wat spullen','Bijv. dumbbells of elastiek'],['At home, with some gear','E.g. dumbbells or bands'],['Zuhause, mit etwas Ausrüstung','Z. B. Kurzhanteln oder Bänder']],
   thuis_niets:[['Thuis, zonder spullen','Alleen je eigen lichaam'],['At home, no gear','Just your bodyweight'],['Zuhause, ohne Ausrüstung','Nur dein Körpergewicht']],
   buiten:[['Buiten','Park, bankje, trap'],['Outdoors','Park, bench, stairs'],['Draußen','Park, Bank, Treppe']]},
  food:['Hoe eet je?','How do you eat?','Wie isst du?'],
  foods:{alles:[['Ik eet alles','Vlees, vis, alles'],['I eat everything','Meat, fish, everything'],['Ich esse alles','Fleisch, Fisch, alles']],
   flexitarisch:[['Meestal vegetarisch','Af en toe vlees of vis'],['Mostly vegetarian','Meat or fish now and then'],['Meist vegetarisch','Ab und zu Fleisch oder Fisch']],
   vegetarisch:[['Vegetarisch','Geen vlees en vis'],['Vegetarian','No meat or fish'],['Vegetarisch','Kein Fleisch und Fisch']],
   veganistisch:[['Veganistisch','Niets van dieren'],['Vegan','Nothing from animals'],['Vegan','Nichts vom Tier']]},
  meals:['Hoeveel keer per dag eet je?','How many times a day do you eat?','Wie oft am Tag isst du?'],
  allergies:['Allergieën of iets wat je niet eet?','Allergies, or anything you do not eat?','Allergien oder etwas, das du nicht isst?'],
  allergiesHint:['Bijv. noten, lactose, champignons','E.g. nuts, lactose, mushrooms','Z. B. Nüsse, Laktose, Pilze'],
  common:[['Noten','Lactose','Gluten','Vis','Ei'],['Nuts','Lactose','Gluten','Fish','Egg'],['Nüsse','Laktose','Gluten','Fisch','Ei']],
  body:['Over jou','About you','Über dich'],
  bodyWhy:['Hiermee rekent Youri AI uit hoeveel calorieën en eiwit jij nodig hebt om je doel te halen.','Youri AI uses this to work out how many calories and how much protein you need for your goal.','Damit berechnet Youri AI, wie viele Kalorien und wie viel Eiweiß du für dein Ziel brauchst.'],
  sex:['Geslacht','Sex','Geschlecht'],sexes:[['Man','Vrouw'],['Male','Female'],['Mann','Frau']],
  age:['Leeftijd','Age','Alter'],height:['Lengte (cm)','Height (cm)','Größe (cm)'],weight:['Gewicht (kg)','Weight (kg)','Gewicht (kg)'],target:['Streefgewicht (kg)','Target weight (kg)','Zielgewicht (kg)'],
  targetWhy:['Streefgewicht mag je leeg laten. Vul je het in, dan stemt Youri AI je voedingsschema erop af.','You may leave the target weight empty. If you fill it in, Youri AI aims your nutrition plan at it.','Das Zielgewicht darfst du leer lassen. Wenn du es einträgst, stimmt Youri AI deinen Ernährungsplan darauf ab.'],
  adult:['De app is voor volwassenen (18 jaar en ouder).','The app is for adults (18 and over).','Die App ist für Erwachsene (ab 18).'],
  pain:['Heb je pijn of een blessure?','Do you have pain or an injury?','Hast du Schmerzen oder eine Verletzung?'],no:['Nee','No','Nein'],yes:['Ja','Yes','Ja'],
  area:['Waar zit het?','Where is it?','Wo ist es?'],areaHint:['Bijv. linkerknie, onderrug','E.g. left knee, lower back','Z. B. linkes Knie, unterer Rücken'],
  severe:['Hoe is het?','How is it?','Wie ist es?'],
  severeOpts:[['Ik kan er omheen trainen','Pijn in rust of \'s nachts, erger wordend, zwelling, tintelingen of na een val'],['I can train around it','Pain at rest or at night, getting worse, swelling, tingling or after a fall'],['Ich kann drumherum trainieren','Schmerzen in Ruhe oder nachts, schlimmer werdend, Schwellung, Kribbeln oder nach einem Sturz']],
  seen:['Ben je al bij een fysio of huisarts geweest?','Have you seen a physio or GP?','Warst du schon beim Physio oder Hausarzt?'],
  advice:['Wat is het advies? (mag leeg)','What is the advice? (optional)','Was ist der Rat? (optional)'],
  severeStop:['Train hier nu niet mee door. Neem contact op met je huisarts of met Youri; bij nood bel 112. Youri AI maakt dan geen trainingsschema, wel voedingsadvies.','Do not keep training with this. Contact your GP or Youri; in an emergency call 112. Youri AI then makes no training plan, only nutrition advice.','Trainiere damit jetzt nicht weiter. Wende dich an deinen Hausarzt oder an Youri; im Notfall 112. Youri AI erstellt dann keinen Trainingsplan, nur Ernährungstipps.'],
  injConsent:['Ik geef toestemming dat Youri AI deze informatie over mijn blessure gebruikt om mijn schema eromheen te bouwen. Youri AI is geen arts; het advies van mijn huisarts of fysio gaat altijd voor.','I allow Youri AI to use this information about my injury to build my plan around it. Youri AI is not a doctor; my GP or physio\'s advice always comes first.','Ich erlaube Youri AI, diese Information über meine Verletzung zu nutzen, um meinen Plan darum herum zu bauen. Youri AI ist kein Arzt; der Rat meines Hausarztes oder Physios geht immer vor.'],
  // Short health check (review 2026-12-22). Youri 2026-12-22: purely so Youri AI knows what to keep in mind and builds a safe schema; a yes is no stop.
  health:['Een paar korte gezondheidsvragen','A few short health questions','Ein paar kurze Gesundheitsfragen'],
  healthWhy:['Zo weet je coach wat veilig is voor jou. Dit is geen medische keuring; twijfel je, vraag het je huisarts.','So your coach knows what is safe for you. This is not a medical check; if in doubt, ask your GP.','So weiß dein Coach, was für dich sicher ist. Das ist keine ärztliche Untersuchung; im Zweifel frag deinen Hausarzt.'],
  hq:{bp:['Heb je een hoge bloeddruk?','Do you have high blood pressure?','Hast du hohen Blutdruck?'],
   heart:['Heb je hartklachten, pijn op de borst of ben je het afgelopen jaar flauwgevallen?','Do you have heart problems, chest pain, or did you faint in the past year?','Hast du Herzbeschwerden, Brustschmerzen oder bist du im letzten Jahr ohnmächtig geworden?'],
   diabetes:['Heb je diabetes?','Do you have diabetes?','Hast du Diabetes?'],
   meds:['Gebruik je medicijnen die je hartslag of bloeddruk beïnvloeden (bijv. bètablokkers)?','Do you take medication that affects your heart rate or blood pressure (e.g. beta blockers)?','Nimmst du Medikamente, die Herzfrequenz oder Blutdruck beeinflussen (z. B. Betablocker)?'],
   pregnant:['Ben je zwanger of net bevallen?','Are you pregnant or did you recently give birth?','Bist du schwanger oder hast du vor Kurzem entbunden?']},
  // After a pregnancy yes (browsertest nepklanten 2026-12-22): which one, and after a birth how long ago, diastasis and pelvic floor.
  pp:['Zwanger of net bevallen?','Pregnant or recently given birth?','Schwanger oder vor Kurzem entbunden?'],
  ppStates:[['Zwanger','Net bevallen'],['Pregnant','Recently gave birth'],['Schwanger','Vor Kurzem entbunden']],
  ppWeeks:['Hoeveel weken geleden ben je bevallen? (mag leeg)','How many weeks ago did you give birth? (optional)','Vor wie vielen Wochen hast du entbunden? (optional)'],
  ppDiastase:['Heb je last van je buikspieren, bijvoorbeeld een spleet ertussen (diastase)?','Do you have trouble with your abdominal muscles, for example a gap between them (diastasis)?','Hast du Probleme mit deinen Bauchmuskeln, zum Beispiel einen Spalt dazwischen (Rektusdiastase)?'],
  ppPelvic:['Heb je klachten van je bekkenbodem, bijvoorbeeld urineverlies of een zwaar gevoel?','Do you have pelvic floor complaints, for example leaking or a heavy feeling?','Hast du Beckenbodenbeschwerden, zum Beispiel Urinverlust oder ein Schweregefühl?'],
  dunno:['Weet ik niet','Not sure','Weiß nicht'],
  ppLine:{zwanger:['Zwanger','Pregnant','Schwanger'],bevallen:['Net bevallen','Recently gave birth','Vor Kurzem entbunden'],weeks:['{n} weken geleden','{n} weeks ago','vor {n} Wochen'],
   diastase:['buikspieren (diastase)','abdominal separation','Rektusdiastase'],pelvic:['bekkenbodemklachten','pelvic floor complaints','Beckenbodenbeschwerden']},
  healthYes:['Dank je. Youri AI houdt hier rekening mee en bouwt een schema dat veilig is voor jou. Twijfel je of krijg je klachten tijdens het trainen? Overleg met je huisarts.','Thanks. Youri AI takes this into account and builds a plan that is safe for you. In doubt, or do you get complaints while training? Check with your GP.','Danke. Youri AI berücksichtigt das und erstellt einen Plan, der für dich sicher ist. Bist du unsicher oder bekommst du beim Training Beschwerden? Sprich mit deinem Hausarzt.'],
  healthYesPt:['Dank je voor je eerlijkheid. Youri ziet je antwoorden en bespreekt met je wat veilig is; overleg ook met je huisarts (of verloskundige).','Thanks for being open. Youri sees your answers and discusses with you what is safe; also check with your GP (or midwife).','Danke für deine Offenheit. Youri sieht deine Antworten und bespricht mit dir, was sicher ist; sprich auch mit deinem Hausarzt (oder deiner Hebamme).'],
  // R7 (juridische check 2026-12-23, AVG art. 9): the health questions have their own consent box, default off. Without it they may be skipped.
  hcWhy:['Deze vragen zijn vrijwillig. Met je antwoorden maken we een schema dat veilig is voor jou. Gebruik je Youri AI, dan gaan je antwoorden ook naar Claude van Anthropic. Je kunt je toestemming altijd intrekken in Profiel; je antwoorden worden dan gewist.',
   'These questions are voluntary. With your answers we make a plan that is safe for you. If you use Youri AI, your answers also go to Claude by Anthropic. You can withdraw your consent at any time in Profile; your answers are then deleted.',
   'Diese Fragen sind freiwillig. Mit deinen Antworten erstellen wir einen Plan, der für dich sicher ist. Nutzt du Youri AI, gehen deine Antworten auch an Claude von Anthropic. Du kannst deine Zustimmung jederzeit im Profil widerrufen; deine Antworten werden dann gelöscht.'],
  hcCheck:['Ik geef toestemming dat FitMetZorge mijn gezondheidsantwoorden gebruikt om een veilig schema te maken, en dat ze naar Claude van Anthropic gaan als ik Youri AI gebruik.',
   'I allow FitMetZorge to use my health answers to make a safe plan, and that they go to Claude by Anthropic if I use Youri AI.',
   'Ich erlaube FitMetZorge, meine Gesundheitsangaben für einen sicheren Plan zu nutzen, und dass sie an Claude von Anthropic gehen, wenn ich Youri AI nutze.'],
  hcSkip:['Liever niet? Dan sla je deze vragen over. Je krijgt dan een voorzichtig schema (rustig opbouwen, niet zwaarder dan 7 van 10) en we bewaren niets over je gezondheid.',
   'Rather not? Then skip these questions. You get a careful plan (build up calmly, not harder than 7 out of 10) and we keep nothing about your health.',
   'Lieber nicht? Dann überspringst du diese Fragen. Du bekommst einen vorsichtigen Plan (ruhig steigern, nicht schwerer als 7 von 10) und wir speichern nichts über deine Gesundheit.'],
  hcNone:['Niet gedeeld (voorzichtig schema)','Not shared (careful plan)','Nicht geteilt (vorsichtiger Plan)'],
  ptHealthOff:['niet gedeeld','not shared','nicht geteilt'],
  // R7: existing members (also the imported PT clients) are asked once on opening; withdrawing in Profiel.
  askTitle:['Mogen we je gezondheidsantwoorden gebruiken?','May we use your health answers?','Dürfen wir deine Gesundheitsangaben nutzen?'],
  askText:['Voor gezondheidsgegevens (bloeddruk, hart, diabetes, medicijnen, zwanger of net bevallen) vragen we je eigen, aparte toestemming. Zonder toestemming gebruiken we ze niet en krijg je een voorzichtig schema. Kies je "Nee", dan wissen we je opgeslagen gezondheidsantwoorden.',
   'For health data (blood pressure, heart, diabetes, medication, pregnant or recently given birth) we ask your own, separate consent. Without it we do not use them and you get a careful plan. If you choose "No", we delete your saved health answers.',
   'Für Gesundheitsdaten (Blutdruck, Herz, Diabetes, Medikamente, schwanger oder vor Kurzem entbunden) fragen wir deine eigene, gesonderte Zustimmung. Ohne sie nutzen wir sie nicht und du bekommst einen vorsichtigen Plan. Wählst du „Nein“, löschen wir deine gespeicherten Gesundheitsangaben.'],
  askYes:['Bevestigen','Confirm','Bestätigen'],askNo:['Nee, liever niet','No, rather not','Nein, lieber nicht'],
  askFail:['Opslaan lukte niet. Probeer het zo nog eens.','Saving did not work. Please try again.','Speichern hat nicht geklappt. Versuch es gleich noch einmal.'],
  row:['Toestemming gezondheid','Health consent','Zustimmung Gesundheit'],rowOn:['Aan · tik om in te trekken','On · tap to withdraw','An · tippen zum Widerrufen'],rowOff:['Uit · voorzichtig schema','Off · careful plan','Aus · vorsichtiger Plan'],
  offQ:['Toestemming intrekken? Je gezondheidsantwoorden worden meteen gewist. Je krijgt daarna een voorzichtig schema.','Withdraw consent? Your health answers are deleted at once. After that you get a careful plan.','Zustimmung widerrufen? Deine Gesundheitsangaben werden sofort gelöscht. Danach bekommst du einen vorsichtigen Plan.'],
  offYes:['Ja, intrekken en wissen','Yes, withdraw and delete','Ja, widerrufen und löschen'],offNo:['Annuleren','Cancel','Abbrechen'],
  bodyAge:['Vul een leeftijd tussen 18 en 120 in. De app is voor volwassenen.','Fill in an age between 18 and 120. The app is for adults.','Gib ein Alter zwischen 18 und 120 ein. Die App ist für Erwachsene.'],
  bodyWeight:['Vul een gewicht tussen 30 en 300 kg in.','Fill in a weight between 30 and 300 kg.','Gib ein Gewicht zwischen 30 und 300 kg ein.'],
  bodyHeight:['Vul een lengte tussen 100 en 250 cm in, of laat het leeg.','Fill in a height between 100 and 250 cm, or leave it empty.','Gib eine Größe zwischen 100 und 250 cm ein oder lass sie leer.'],
  bodyTarget:['Vul een streefgewicht tussen 30 en 300 kg in, of laat het leeg.','Fill in a target weight between 30 and 300 kg, or leave it empty.','Gib ein Zielgewicht zwischen 30 und 300 kg ein oder lass es leer.'],
  // PT client: Youri (the person) is the coach. Same keys with "Pt" (see text()).
  hiTextPt:['Een paar korte vragen, ongeveer drie minuten. Daarna stuur je je antwoorden naar Youri; hij zet je schema en voedingsadvies voor je klaar.','A few short questions, about three minutes. Then you send your answers to Youri; he prepares your plan and nutrition advice.','Ein paar kurze Fragen, etwa drei Minuten. Danach schickst du deine Antworten an Youri; er erstellt deinen Plan und deine Ernährungstipps.'],
  cardTextPt:['Beantwoord een paar korte vragen en stuur ze naar Youri. Hij maakt je schema.','Answer a few short questions and send them to Youri. He makes your plan.','Beantworte ein paar kurze Fragen und schick sie an Youri. Er erstellt deinen Plan.'],
  daysWhyPt:['Tik 2 tot 6 dagen aan. Youri houdt rekening met de rust ertussen.','Tap 2 to 6 days. Youri plans the rest in between.','Tippe 2 bis 6 Tage an. Youri plant die Pausen dazwischen.'],
  bodyWhyPt:['Hiermee rekent Youri uit hoeveel calorieën en eiwit jij nodig hebt om je doel te halen.','Youri uses this to work out how many calories and how much protein you need for your goal.','Damit berechnet Youri, wie viele Kalorien und wie viel Eiweiß du für dein Ziel brauchst.'],
  targetWhyPt:['Streefgewicht mag je leeg laten. Vul je het in, dan stemt Youri je voeding erop af.','You may leave the target weight empty. If you fill it in, Youri aims your nutrition at it.','Das Zielgewicht darfst du leer lassen. Wenn du es einträgst, stimmt Youri deine Ernährung darauf ab.'],
  sendYouri:['Stuur naar Youri','Send to Youri','An Youri senden'],
  sentYouri:['Verstuurd naar Youri. Hij laat je weten wanneer je schema klaarstaat.','Sent to Youri. He will let you know when your plan is ready.','An Youri gesendet. Er sagt dir Bescheid, wenn dein Plan fertig ist.'],
  ptHead:['Mijn antwoorden uit de intake:','My answers from the intake:','Meine Antworten aus dem Intake:'],
  ptHealth:['Gezondheid','Health','Gesundheit'],ptHealthNone:['geen van de gezondheidsvragen met ja beantwoord','answered no to all health questions','alle Gesundheitsfragen mit Nein beantwortet'],
  hshort:{bp:['hoge bloeddruk','high blood pressure','Bluthochdruck'],heart:['hartklachten/pijn op de borst/flauwvallen','heart problems/chest pain/fainting','Herzbeschwerden/Brustschmerzen/Ohnmacht'],
   diabetes:['diabetes','diabetes','Diabetes'],meds:['medicijnen voor hartslag of bloeddruk','medication for heart rate or blood pressure','Medikamente für Herzfrequenz oder Blutdruck'],pregnant:['zwanger of net bevallen','pregnant or recently given birth','schwanger oder vor Kurzem entbunden']},
  wish:['Wil je Youri nog iets vertellen?','Anything else you want to tell Youri?','Möchtest du Youri noch etwas sagen?'],
  wishHint:['Bijv. waarom je dit wilt, wat je lastig vindt, wat je leuk vindt','E.g. why you want this, what you find hard, what you enjoy','Z. B. warum du das willst, was dir schwerfällt, was dir Spaß macht'],
  done:['Klaar! Zo ziet het eruit','Done! This is it','Fertig! So sieht es aus'],
  aiConsent:['Youri AI mag mijn antwoorden gebruiken om mijn schema en voedingsadvies te maken. Ik kan dit later uitzetten in Profiel.','Youri AI may use my answers to make my plan and nutrition advice. I can turn this off later in Profile.','Youri AI darf meine Antworten nutzen, um meinen Plan und meine Ernährungstipps zu erstellen. Ich kann das später im Profil ausschalten.'],
  make:['Vraag Youri AI om advies','Ask Youri AI for advice','Youri AI um Rat fragen'],
  // Exactly what the server takes (ai_tegoed_v1/rules.cjs COST: chat 1, schema 5), said before anything is used.
  // Testronde 3: the advice first (2), the schemas only after the tap on the button that really exists (coach.js T.agreeAdvice).
  costs:['Het advies kost 2 AI-acties. Tik je daarna op "Klinkt goed, maak het maar", dan maakt Youri AI je schema\'s: 5 AI-acties per schema (training en voeding samen 10). Alles bij elkaar 12 AI-acties.','The advice uses 2 AI actions. If you then tap "Sounds good, make it", Youri AI makes your plans: 5 AI actions per plan (training and nutrition together 10). 12 AI actions in total.','Die Beratung kostet 2 KI-Aktionen. Tippst du danach auf "Klingt gut, mach es", erstellt Youri AI deine Pläne: 5 KI-Aktionen pro Plan (Training und Ernährung zusammen 10). Insgesamt 12 KI-Aktionen.'],
  trialTitle:['Laat Youri AI je schema maken','Let Youri AI make your plan','Lass Youri AI deinen Plan erstellen'],
  trialText:['Probeer Youri AI 30 dagen gratis. Je krijgt een schema en voedingsadvies op maat, op basis van je antwoorden. Je betaalt niets en het stopt vanzelf.','Try Youri AI free for 30 days. You get a plan and nutrition advice made for you, based on your answers. You pay nothing and it stops by itself.','Teste Youri AI 30 Tage kostenlos. Du bekommst einen Plan und Ernährungstipps nach Maß. Du zahlst nichts und es endet von selbst.'],
  trial:['Start 30 dagen gratis','Start 30 days free','30 Tage kostenlos starten'],
  saveOnly:['Alleen mijn antwoorden bewaren','Only save my answers','Nur meine Antworten speichern'],
  aiOff:['Youri AI is nu even niet beschikbaar. Je antwoorden zijn bewaard; je startschema staat klaar.','Youri AI is not available right now. Your answers are saved; your starter plan is ready.','Youri AI ist gerade nicht verfügbar. Deine Antworten sind gespeichert; dein Startplan ist bereit.'],
  saving:['Bezig met bewaren…','Saving…','Wird gespeichert…'],
  working:['Youri AI bekijkt je antwoorden voor training…','Youri AI is looking at your training answers…','Youri AI schaut sich deine Trainingsantworten an…'],
  working2:['Youri AI bekijkt je antwoorden voor voeding…','Youri AI is looking at your nutrition answers…','Youri AI schaut sich deine Ernährungsantworten an…'],
  wait:['Dit duurt meestal minder dan een minuut.','This usually takes less than a minute.','Das dauert meist weniger als eine Minute.'],
  saved:['Je antwoorden zijn bewaard.','Your answers are saved.','Deine Antworten sind gespeichert.'],
  failed:['Bewaren lukte niet. Probeer het opnieuw.','Saving failed. Please try again.','Speichern hat nicht geklappt. Bitte erneut versuchen.'],
  ready:['Youri AI heeft advies voor je klaarstaan. Lees het en tik op "Klinkt goed, maak het maar" om je schema\'s te laten maken.','Youri AI has advice ready for you. Read it and tap "Sounds good, make it" to get your plans.','Youri AI hat Ratschläge für dich bereit. Lies sie und tippe auf "Klingt gut, mach es", um deine Pläne zu bekommen.'],
  card:['Vertel wat je wilt','Tell us what you want','Sag, was du willst'],
  cardText:['Beantwoord een paar korte vragen. Dan maakt Youri AI een schema en voedingsadvies dat bij jou past.','Answer a few short questions. Then Youri AI makes a plan and nutrition advice that fit you.','Beantworte ein paar kurze Fragen. Dann erstellt Youri AI einen Plan und Ernährungstipps, die zu dir passen.'],
  lbl:{dag:DL.T.dayL,slaap:DL.T.sleepL,health:['Gezondheid','Health','Gesundheit'],goal:['Doel','Goal','Ziel'],level:['Ervaring','Experience','Erfahrung'],days:['Per week','Per week','Pro Woche'],minutes:['Per training','Per workout','Pro Training'],
   place:['Waar','Where','Wo'],food:['Eten','Food','Essen'],meals:['Eetmomenten','Meals','Mahlzeiten'],allergies:['Eet ik niet','I do not eat','Esse ich nicht'],
   body:['Over jou','About you','Über dich'],pain:['Pijn of blessure','Pain or injury','Schmerzen oder Verletzung'],wish:['Voor Youri','For Youri','Für Youri']}
 };
 const STEPS=['welcome','goal','level','days','minutes','place','dag','food','allergies','body','slaap','pain','health','wish','summary'];
 const HEALTH=['bp','heart','diabetes','meds','pregnant'];
 const healthFlag=h=>!!h&&HEALTH.some(k=>h[k]===true);
 const QUESTIONS=STEPS.filter(s=>s!=='welcome'&&s!=='summary');
 const GOALS=['afvallen','spieren','sterker','fitter','gezond','balans'],LEVELS=['beginner','beetje','gevorderd'],PLACES=['sportschool','thuis_spullen','thuis_niets','buiten'];
 const FOODS=['alles','flexitarisch','vegetarisch','veganistisch'],MINUTES=[15,20,30,45,60,75,90],MEALS=[3,4,5,6];
 const WEEK=['mon','tue','wed','thu','fri','sat','sun'],shortDays=(c,w)=>w.map(d=>K.W.weekdays[c.lang][WEEK.indexOf(d)]).join(', ');
 // How the answers read in Youri AI's own forms (member_v1/coach.js, youri_coach_v1).
 // Browsertest nepklanten 2026-12-22: "Gezond en fit blijven" stays itself (was "Fitter worden").
 // Testronde 3 (Mo in English got "Goal: Spieropbouw"): every value in the member's language [nl,en,de], the same words as the chat form.
 const KEEP=['Op gewicht blijven','Stay at my weight','Gewicht halten'];
 const COACH={goal:{afvallen:['Afvallen','Lose fat','Abnehmen'],spieren:['Spieropbouw','Build muscle','Muskelaufbau'],sterker:['Sterker worden','Get stronger','Stärker werden'],
   fitter:['Fitter worden','Get fitter','Fitter werden'],gezond:['Gezond en fit blijven','Stay healthy and fit','Gesund und fit bleiben'],balans:['Vallen voorkomen / balans','Prevent falls / balance','Stürze vermeiden / Gleichgewicht']},
  level:{beginner:['Beginner','Beginner','Anfänger'],beetje:['Een beetje ervaring','Some experience','Etwas Erfahrung'],gevorderd:['Gevorderd','Advanced','Fortgeschritten']},
  place:{sportschool:['Sportschool','Gym','Fitnessstudio'],thuis_spullen:['Thuis met dumbbells','Home with dumbbells','Zuhause mit Kurzhanteln'],thuis_niets:['Thuis zonder materiaal','Home without equipment','Zuhause ohne Geräte'],
   buiten:['Buiten, zonder materiaal','Outdoors, no equipment','Draußen, ohne Geräte']},
  food:{afvallen:['Afvallen','Lose fat','Abnehmen'],spieren:['Aankomen (bulk)','Gain (bulk)','Zunehmen (Aufbau)'],sterker:KEEP,fitter:KEEP,gezond:KEEP,balans:KEEP}};
 const cv=(map,key,L)=>map[key]?.[L]??map[key]?.[0]??null;
 // The diet as blocked foods (same words as excluded()), so the "Allergie of eet ik niet" line holds foods, not a sentence.
 // Testronde 3: "meestal vegetarisch" = no meat or fish in the schema (Youri AI then has nothing to choose wrongly).
 const DIET_WORDS={flexitarisch:['vlees','vis'],vegetarisch:['vlees','vis'],veganistisch:['vlees','vis','zuivel','ei','honing']};
 // Years after the age, in the member's language (testronde 3: "Male · 29 jr" in English).
 const YRS=['jr','yrs','J.'];
 // No pregnancy question for a man or a woman of 50 or older (testronde 3: Ingrid 67 got it).
 const askPregnant=a=>a.sex!=='m'&&!(num(a.age,18,120)>=50);
 // "1 dag" / "2 dagen"; kilos with a comma in Dutch and German (browsertest 2026-12-22).
 const daysText=(c,n)=>n===1?tx(c,T.daysN1):tx(c,T.daysN,{n});
 const kgText=(n,L)=>{const s=String(n);return L===1?s:s.replace('.',',');};
 // PT client (review 2026-12-22): Youri (the person) is the coach, so some texts have a "Pt" version.
 const isPt=c=>!!c.d?.member?.client&&!c.isOwner;
 const text=(c,k,vars)=>tx(c,isPt(c)&&T[k+'Pt']?T[k+'Pt']:T[k],vars);
 const tx=(c,v,vars)=>{let s=Array.isArray(v)?(v[c.lang]??v[0]):String(v);for(const [a,b] of Object.entries(vars||{}))s=s.split('{'+a+'}').join(String(b));return s;};
 const store=()=>{try{return root.localStorage||null;}catch{return null;}};
 const laterSet=()=>{try{return !!store()?.getItem(LATER);}catch{return false;}};
 // Done when the member's own document has intake answers.
 const done=c=>!!c.d.member?.intake;
 // The intake blocks the tour and opens itself only for a member (not the owner) who has not answered and did not say "later".
 // Only for Youri AI members (Youri 2026-12-22): free and Pro members make their own schema.
 const forAi=c=>c.d.billing?.tier==='ai'&&!c.isOwner;
 const blocking=c=>!!c.d.member&&forAi(c)&&!done(c)&&!laterSet()&&!c.mem('intake').later;
 const num=(v,lo,hi,dec=false)=>{const s=String(v??'').trim().replace(',','.');if(!s)return null;const n=Number(s);if(!Number.isFinite(n)||n<lo||n>hi)return null;return dec?Math.round(n*10)/10:Number.isInteger(n)?n:null;};

 function state(c){
  const m=c.mem('intake');
  if(!m.a){const i=c.d.member?.intake,pf=c.d.coach?.profile||{},w=(c.d.member?.body||[]).filter(b=>b.weight!==null).at(-1)?.weight;
   m.a={goal:i?.goal||null,level:i?.level||null,days:i?.days||null,weekdays:[...(i?.weekdays||[])],minutes:i?.minutes||null,place:i?.place||null,ritme:DL.start(c.d.member?.ritme),food:i?.food||null,meals:i?.meals||null,
    allergies:(pf.excluded||[]).join(', '),sex:pf.sex==='m'||pf.sex==='v'?pf.sex:null,age:pf.age??'',height:pf.height??'',weight:w??'',target:pf.target??'',
    pain:null,injury:{area:'',severe:null,seen:null,advice:'',consent:false},health:i?.health?{...i.health}:Object.fromEntries(HEALTH.map(k=>[k,null])),wish:i?.wish||'',aiConsent:false,healthOk:c.d.member?.healthConsent===true,
    postpartum:i?.postpartum?{...i.postpartum,weeks:i.postpartum.weeks??''}:{state:null,weeks:'',diastase:null,pelvic:null}};
   m.step=i?'goal':'welcome';}
  return m;
 }
 const READY={goal:a=>!!a.goal,level:a=>!!a.level,days:a=>Array.isArray(a.weekdays)&&a.weekdays.length>=2&&a.weekdays.length<=6,minutes:a=>!!a.minutes,place:a=>!!a.place,dag:a=>DL.dagKlaar(a.ritme),slaap:a=>DL.slaapKlaar(a.ritme),food:a=>!!a.food&&!!a.meals,allergies:()=>true,
  body:a=>num(a.age,18,120)!==null&&num(a.weight,30,300,true)!==null&&(String(a.target??'').trim()===''||num(a.target,30,300,true)!==null)&&(String(a.height??'').trim()===''||num(a.height,100,250)!==null),
  pain:a=>a.pain===false||a.pain===true&&(a.injury.severe===true||(!!a.injury.area.trim()&&a.injury.severe===false&&typeof a.injury.seen==='boolean'&&a.injury.consent===true)),
  // A man is not asked about pregnancy; after a pregnancy yes: pregnant or recently given birth (weeks may stay empty).
  // R7: without the consent box the health step may be skipped; with it all questions are answered.
  health:a=>a.healthOk!==true||!!a.health&&HEALTH.every(k=>typeof a.health[k]==='boolean'||k==='pregnant'&&!askPregnant(a))
   &&(!(a.health.pregnant===true&&askPregnant(a))||['zwanger','bevallen'].includes(a.postpartum?.state)&&(String(a.postpartum.weeks??'').trim()===''||num(a.postpartum.weeks,0,104)!==null)),wish:()=>true};
 const healthOut=a=>Object.fromEntries(HEALTH.map(k=>[k,k==='pregnant'&&!askPregnant(a)?false:a.health[k]===true]));
 const postpartumOut=a=>askPregnant(a)&&a.health?.pregnant===true&&['zwanger','bevallen'].includes(a.postpartum?.state)
  ?{state:a.postpartum.state,weeks:a.postpartum.state==='bevallen'?num(a.postpartum.weeks,0,104):null,diastase:a.postpartum.state==='bevallen'&&typeof a.postpartum.diastase==='boolean'?a.postpartum.diastase:null,
   pelvic:typeof a.postpartum.pelvic==='boolean'?a.postpartum.pelvic:null}:null;
 // Why "Volgende" stays grey on the body step (browsertest 2026-12-22: age 4 gave a grey button without a word).
 function bodyProblem(a,lang){const L=T.bodyAge[lang]!==undefined?lang:0,filled=v=>String(v??'').trim()!=='';
  if(filled(a.age)&&num(a.age,18,120)===null)return T.bodyAge[L];
  if(filled(a.weight)&&num(a.weight,30,300,true)===null)return T.bodyWeight[L];
  if(filled(a.height)&&num(a.height,100,250)===null)return T.bodyHeight[L];
  if(filled(a.target)&&num(a.target,30,300,true)===null)return T.bodyTarget[L];
  return '';}
 // PT client: all answers as one chat message to Youri (his assistant then prepares a concept for him).
 function ptMessage(a,lang){
  const L=[0,1,2].includes(lang)?lang:0,pick=(map,v)=>v&&map[v]?map[v][L][0]:'—',lab=k=>T.lbl[k][L];
  const days=(a.weekdays?.length||a.days||'—')+(a.weekdays?.length?' ('+a.weekdays.map(d=>K.W.weekdays[L][WEEK.indexOf(d)]).join(', ')+')':'');
  const h=a.healthOk===true?HEALTH.filter(k=>a.health?.[k]===true).map(k=>T.hshort[k][L]):[];
  const lines=[T.ptHead[L],lab('goal')+': '+pick(T.goals,a.goal),lab('level')+': '+pick(T.levels,a.level),lab('days')+': '+days+(a.minutes?' · '+a.minutes+' min':''),
   lab('place')+': '+pick(T.places,a.place),...(DL.uit(a.ritme)?[lab('dag')+': '+DL.dagRegel(a.ritme,L),lab('slaap')+': '+DL.slaapRegel(a.ritme,L)]:[]),lab('food')+': '+pick(T.foods,a.food)+(a.meals?' · '+a.meals+'x':''),lab('allergies')+': '+(String(a.allergies||'').trim()||'—'),
   lab('body')+': '+[a.sex==='m'||a.sex==='v'?T.sexes[L][a.sex==='m'?0:1]:null,String(a.age||'').trim()?a.age+' '+(YRS[L]||YRS[0]):null,String(a.height||'').trim()?a.height+' cm':null,String(a.weight||'').trim()?a.weight+' kg':null,String(a.target||'').trim()?'→ '+a.target+' kg':null].filter(Boolean).join(' · '),
   lab('pain')+': '+(a.pain?(a.injury?.area||'').trim()+(a.injury?.severe?' (!)':''):T.no[L]),
   T.ptHealth[L]+': '+(a.healthOk!==true?T.ptHealthOff[L]:h.length?h.join(', '):T.ptHealthNone[L]),lab('wish')+': '+(String(a.wish||'').trim()||'—')];
  return lines.join('\n').slice(0,1000);
 }

 // The answers as Youri AI's two schema forms (training is left out with severe pain).
 function forms(a,lang,Coach){
  const out=[];
  const allergies=[...new Set([...a.allergies.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),...(DIET_WORDS[a.food]||[])])].join(', ').slice(0,300);
  if(!(a.pain===true&&a.injury.severe===true)){
   const ta={pain:a.pain===true,injury:a.pain===true?{area:a.injury.area,severe:false,seen:a.injury.seen===true,advice:a.injury.advice,consent:true}:null,
    goal:cv(COACH.goal,a.goal,lang),level:cv(COACH.level,a.level,lang),days:a.weekdays?.length||a.days,weekdays:a.weekdays||[],place:cv(COACH.place,a.place,lang),minutes:a.minutes,likes:'',dislikes:'',ritme:a.ritme};
   out.push(Coach.formOut(lang,'training',ta,extraLines(a,lang,'training')));
  }
  out.push(Coach.formOut(lang,'nutrition',{goal:cv(COACH.food,a.goal,lang),meals:a.meals,allergies,likes:'',dislikes:'',sex:a.sex,age:String(a.age),height:String(a.height??''),weight:String(a.weight),target:String(a.target??'')},extraLines(a,lang,'nutrition')));
  return out;
 }
 // Browsertest nepklanten 2026-12-22: the note for Youri is no "Leuk / lekker", the diet is no "like", and the health answers
 // (with the after-birth details) are in the list that goes to Youri AI.
 function extraLines(a,lang,kind){
  const L=[0,1,2].includes(lang)?lang:0,h=a.health||{},yes=HEALTH.filter(k=>h[k]===true&&!(k==='pregnant'&&!askPregnant(a))).map(k=>T.hshort[k][L]);
  const P=T.ppLine,dn=T.dunno[L].toLowerCase(),yn=v=>v===true?T.yes[L].toLowerCase():v===false?T.no[L].toLowerCase():dn;
  // R7: without the member's consent for the health answers nothing about health goes to Youri AI (Claude).
  const ok=a.healthOk===true,pp=ok?postpartumOut(a):null;
  // Review r7: without it there is no health line at all (Claude gets 'not shared' in the summary from the server).
  return [ok?T.ptHealth[L]+': '+(yes.length?yes.join(', '):T.ptHealthNone[L]):null,
   pp?(P[pp.state][L]+(pp.state==='bevallen'?(pp.weeks!==null?', '+P.weeks[L].replace('{n}',pp.weeks):'')+'; '+P.diastase[L]+': '+yn(pp.diastase):'')+'; '+P.pelvic[L]+': '+yn(pp.pelvic)):null,
   kind==='nutrition'&&a.food?T.lbl.food[L]+': '+T.foods[a.food][L][0]:null,
   String(a.wish||'').trim()?T.lbl.wish[L]+': '+String(a.wish).trim().slice(0,300):null].filter(Boolean);
 }
 // The health answers for the summary: after a pregnancy yes the details ("Net bevallen, 10 weken geleden; buikspieren (diastase): ja"),
 // not only "zwanger of net bevallen" (testronde 3).
 function healthLine(a,L){const out=healthOut(a),pp=postpartumOut(a),P=T.ppLine,yn=v=>v===true?T.yes[L].toLowerCase():v===false?T.no[L].toLowerCase():T.dunno[L].toLowerCase();
  return HEALTH.filter(k=>out[k]).map(k=>k==='pregnant'&&pp?P[pp.state][L]+(pp.state==='bevallen'?(pp.weeks!==null?', '+P.weeks[L].replace('{n}',pp.weeks):'')+'; '+P.diastase[L]+': '+yn(pp.diastase):'')+'; '+P.pelvic[L]+': '+yn(pp.pelvic):T.hshort[k][L]).join(', ');}
 // Diet words go to the blocked foods, so every nutrition schema respects them.
 function excluded(a){
  const words=a.allergies.split(/[,;\n]/).map(x=>x.trim().toLowerCase().slice(0,40)).filter(Boolean);
  words.push(...(DIET_WORDS[a.food]||[]));
  return [...new Set(words)].slice(0,20);
 }

 async function save(c,{ai}){
  const m=state(c),a=m.a,L=c.lang;m.busy=tx(c,T.saving);m.error=null;c.rerender();
  try{
   // R7: the consent first (or withdrawn when the box was unticked after an earlier yes), then the answers only with it.
   const had=c.d.member?.healthConsent===true,withHealth=a.healthOk===true&&READY.health(a);
   if(a.healthOk===true&&!had||a.healthOk!==true&&had){const hc=await c.req('member_health_consent',{consent:a.healthOk===true});if(!hc?.ok)throw Error('health');c.d.member=hc;}
   const pp=withHealth?postpartumOut(a):null;
   const r=await c.req('member_intake_save',{goal:a.goal,level:a.level,days:a.weekdays.length,weekdays:[...a.weekdays],place:a.place,minutes:a.minutes,food:a.food,meals:a.meals,wish:a.wish.trim().slice(0,300),...(DL.uit(a.ritme)?{ritme:DL.uit(a.ritme)}:{}),
    ...(withHealth?{health:healthOut(a)}:{}),...(pp?{postpartum:pp}:{})});
   if(!r?.ok)throw Error('intake');c.d.member=r;
   const day=r.today||K.amsDay(Date.now()),same=(r.body||[]).find(b=>b.day===day)||{};
   const w=num(a.weight,30,300,true);
   if(w!==null){const b=await c.req('member_body',{day,weight:w,waist:same.waist??null,chest:same.chest??null,hips:same.hips??null});if(b?.ok)c.d.member=b;}
   const p=await c.req('coach_profile',{sex:a.sex||null,age:num(a.age,18,120),height:num(a.height,100,250),excluded:excluded(a)});
   if(p?.ok)c.d.coach=p;
  }catch{m.busy=null;m.error=tx(c,T.failed);c.rerender();return;}
  // PT client: the answers go to Youri as a chat message (his assistant prepares a concept for him).
  if(isPt(c)){try{const r=await c.req('member_chat_send',{text:ptMessage(a,L)});if(!r?.ok)throw Error('chat');c.d.chat=r;}catch{m.busy=null;m.error=tx(c,T.failed);c.rerender();return;}
   m.busy=null;m.finished=true;c.toast(tx(c,T.sentYouri));c.go('chat');return;}
  if(!ai){m.busy=null;m.finished=true;c.toast(tx(c,T.saved));c.go('vandaag');return;}
  // A yes in the health check is no stop (Youri 2026-12-22): the answers are saved with the intake and Youri AI adapts the schema to them.
  const Coach=root.FMZMemberCoach;
  try{
   if(!c.d.coach?.consent){const r=await c.req('coach_consent',{consent:true,photos:false,version:Coach.CONSENT_TEXT});if(!r?.ok)throw Error('consent');c.d.coach=r;}
   const list=forms(a,L,Coach);
   for(let i=0;i<list.length;i++){
    m.busy=tx(c,list[i].form.kind==='training'?T.working:T.working2);c.rerender();
    const r=await c.req('coach_send',{text:list[i].text,language:['nl','en','de'][L],form:list[i].form});
    if(r?.ok)c.d.coach=r;
   }
  }catch{m.busy=null;m.finished=true;c.toast(tx(c,T.aiOff),true);c.go('vandaag');return;}
  m.busy=null;m.finished=true;c.toast(tx(c,T.ready));
  await c.load(['member','coach','billing']);c.go('ai'); // billing too: the credit counter shows what the advice used
 }

 function screen(c){
  const {h}=c,m=state(c),a=m.a,L=c.lang;
  const head=h('header',{class:'kop klein intake-kop'},h('div','rij',h('img',{class:'logo',src:c.img.logo,alt:'FitMetZorge',width:'113',height:'30'})));
  const body=h('div','wrap intake');
  const go=s=>{m.step=s;m.error=null;c.rerender();try{root.document?.querySelector('.lm-main')?.scrollTo?.(0,0);}catch{}};
  const idx=QUESTIONS.indexOf(m.step);
  const later=()=>{m.later=true;try{store()?.setItem(LATER,String(Date.now()));}catch{}c.go('vandaag');};
  if(m.busy){
   body.append(h('section',{class:'kaart intake-wacht',role:'status','aria-live':'polite'},h('img',{src:c.img.ai,alt:'',width:'72',height:'72',class:'intake-foto'}),
    h('h1',null,m.busy),h('p','label',tx(c,T.wait)),h('div',{class:'intake-laden','aria-hidden':'true'},h('i'))));
   return {head,main:[body],nav:false};
  }
  if(m.step==='welcome'){
   body.append(h('section','kaart intake-welkom',h('img',{src:c.img.ai,alt:'',width:'88',height:'88',class:'intake-foto'}),
    h('h1',null,tx(c,T.hi,{name:c.firstName?' '+c.firstName:''})),h('p',null,text(c,'hiText')),
    h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>go('goal')}},tx(c,T.start)),
     h('button',{type:'button',class:'knop rand',on:{click:later}},tx(c,T.later)))));
   return {head,main:[body],nav:false};
  }
  if(idx>=0)body.append(h('div',{class:'intake-voortgang'},h('p','label',tx(c,T.step,{n:idx+1,t:QUESTIONS.length})),
   h('div',{class:'balk',role:'progressbar','aria-valuemin':'1','aria-valuemax':String(QUESTIONS.length),'aria-valuenow':String(idx+1)},h('i',{style:'width:'+Math.round((idx+1)*100/QUESTIONS.length)+'%'}))));
  // A big tappable choice: title and a short line under it.
  const choice=(key,value,[title,sub])=>h('button',{type:'button',class:'keuze','aria-pressed':String(a[key]===value),
   on:{click:()=>{a[key]=value;c.rerender();}}},h('b',null,title),sub?h('span',null,sub):null);
  const chip=(key,value,text)=>h('button',{type:'button','aria-pressed':String(a[key]===value),on:{click:()=>{a[key]=value;c.rerender();}}},text);
  // Testronde 3 (toegankelijkheid): every field has an id and a <label for>; with byTitle the visible question title
  // names the field (aria-labelledby), so the question is not shown twice.
  const field=(key,label,{mode='text',max=60,hint='',byTitle=false}={})=>h('label',{class:'veldlabel',for:'iv-'+key},byTitle?null:label,
   h('input',{class:'veld',type:'text',id:'iv-'+key,inputmode:mode,maxlength:String(max),placeholder:hint,value:String(a[key]??''),...(byTitle?{'aria-labelledby':'iv-vraag'}:{}),on:{input:ev=>{a[key]=ev.target.value;nextBtn&&(nextBtn.disabled=!READY[m.step](a));
    if(hint2){const p=bodyProblem(a,L);hint2.textContent=p;hint2.hidden=!p;}}}}));
  let hint2=null;
  let nextBtn=null;
  // null kids are left out: DOM append(null) writes the text "null" (browsertest 2026-12-22, questions 3 and 8).
  // A consent checkbox: one real <label> around box and text, side by side (inline, so no other rule stacks them);
  // the text is the name for screen readers (was read as "on").
  const check=(id,checked,change,text,cls='toestemming')=>h('label',{class:cls,for:id,style:'display:flex;flex-direction:row;align-items:flex-start;gap:12px'},
   h('input',{type:'checkbox',id,checked:!!checked,'aria-labelledby':id+'-tekst',on:{change}}),h('span',{id:id+'-tekst'},text));
  const q=(title,...kids)=>body.append(h('h1',{class:'intake-vraag',id:'iv-vraag'},title),...kids.filter(x=>x!=null&&x!==false));
  switch(m.step){
   case 'goal':q(tx(c,T.goal),h('div','keuzes',...GOALS.map(g=>choice('goal',g,T.goals[g][L]))));break;
   case 'level':q(tx(c,T.level),h('div','keuzes',...LEVELS.map(g=>choice('level',g,T.levels[g][L]))));break;
   // Which weekdays (Youri 2026-12-22): Mon+Tue+Fri asks another split than Mon+Wed+Fri.
   case 'days':q(tx(c,T.days),h('p','label',text(c,'daysWhy')),root.FMZMemberCoach.weekdayChips(c,a),
    a.weekdays.length?h('p',{class:'vraag-kop intake-sub','aria-live':'polite'},daysText(c,a.weekdays.length)+' · '+shortDays(c,a.weekdays)):null);break;
   case 'minutes':q(tx(c,T.minutes),h('div','chips groot',...MINUTES.map(n=>chip('minutes',n,n+' min'))));break;
   case 'place':q(tx(c,T.place),h('div','keuzes',...PLACES.map(g=>choice('place',g,T.places[g][L]))));break;
   case 'dag':q(tx(c,DL.T.dayQ),h('p',{class:'label',style:'margin-bottom:12px'},tx(c,DL.T.dayWhy)),DL.dagKeuzes(c,a.ritme));break;
   case 'slaap':q(tx(c,DL.T.sleepQ),h('p',{class:'label',style:'margin-bottom:12px'},tx(c,DL.T.sleepWhy)),...DL.slaapVelden(c,a.ritme,'iv-ritme',()=>{if(nextBtn)nextBtn.disabled=!READY.slaap(a);}));break;
   case 'food':q(tx(c,T.food),h('div','keuzes',...FOODS.map(g=>choice('food',g,T.foods[g][L]))),
    h('p',{class:'vraag-kop intake-sub'},tx(c,T.meals)),h('div','chips groot',...MEALS.map(n=>chip('meals',n,String(n)))));break;
   case 'allergies':{
    const toggle=w=>{const list=a.allergies.split(',').map(x=>x.trim()).filter(Boolean),has=list.some(x=>x.toLowerCase()===w.toLowerCase());
     a.allergies=(has?list.filter(x=>x.toLowerCase()!==w.toLowerCase()):[...list,w]).join(', ');c.rerender();};
    const on=w=>a.allergies.split(',').some(x=>x.trim().toLowerCase()===w.toLowerCase());
    q(tx(c,T.allergies),h('p','label',tx(c,T.optional)),h('div','chips',...T.common[L].map(w=>h('button',{type:'button','aria-pressed':String(on(w)),on:{click:()=>toggle(w)}},w))),
     field('allergies',tx(c,T.allergies),{max:300,hint:tx(c,T.allergiesHint),byTitle:true}));break;}
   case 'body':hint2=h('p',{class:'notitie',role:'alert','aria-live':'polite'},bodyProblem(a,L));hint2.hidden=!bodyProblem(a,L);
    q(tx(c,T.body),h('p','label',text(c,'bodyWhy')),
    h('p','vraag-kop',tx(c,T.sex)),h('div','chips groot',chip('sex','m',T.sexes[L][0]),chip('sex','v',T.sexes[L][1])),
    h('div',{class:'rijtje',style:'gap:10px'},field('age',tx(c,T.age),{mode:'numeric',max:3}),field('height',tx(c,T.height),{mode:'numeric',max:3})),
    h('div',{class:'rijtje',style:'gap:10px'},field('weight',tx(c,T.weight),{mode:'decimal',max:5}),field('target',tx(c,T.target),{mode:'decimal',max:5})),
    h('p','label',text(c,'targetWhy')),hint2);break;
   case 'pain':{
    const j=a.injury;
    q(tx(c,T.pain),h('div','chips groot',h('button',{type:'button','aria-pressed':String(a.pain===false),on:{click:()=>{a.pain=false;c.rerender();}}},tx(c,T.no)),
     h('button',{type:'button','aria-pressed':String(a.pain===true),on:{click:()=>{a.pain=true;c.rerender();}}},tx(c,T.yes))));
    if(a.pain===true){
     body.append(field('area',tx(c,T.area),{hint:tx(c,T.areaHint)}));
     body.lastChild.querySelector('input').value=j.area;body.lastChild.querySelector('input').oninput=ev=>{j.area=ev.target.value;if(nextBtn)nextBtn.disabled=!READY.pain(a);};
     body.append(h('p','vraag-kop',tx(c,T.severe)),h('div','keuzes',...T.severeOpts[L].map((o,i)=>h('button',{type:'button',class:'keuze','aria-pressed':String(j.severe===(i===1)),on:{click:()=>{j.severe=i===1;c.rerender();}}},h('b',null,o)))));
     if(j.severe===true)body.append(h('p',{class:'notitie',role:'alert'},tx(c,T.severeStop)));
     if(j.severe===false){
      body.append(h('p','vraag-kop',tx(c,T.seen)),h('div','chips groot',h('button',{type:'button','aria-pressed':String(j.seen===false),on:{click:()=>{j.seen=false;c.rerender();}}},tx(c,T.no)),
       h('button',{type:'button','aria-pressed':String(j.seen===true),on:{click:()=>{j.seen=true;c.rerender();}}},tx(c,T.yes))));
      if(j.seen===true)body.append(h('label',{class:'veldlabel'},tx(c,T.advice),h('textarea',{class:'veld',rows:'3',maxlength:'400',style:'height:auto;padding:10px 14px',on:{input:ev=>{j.advice=ev.target.value;}}},j.advice)));
      body.append(check('iv-blessure',j.consent,ev=>{j.consent=ev.target.checked;c.rerender();},tx(c,T.injConsent)));
     }
    }
    break;}
   case 'health':{
    const yn=k=>h('div','chips groot',h('button',{type:'button','aria-pressed':String(a.health[k]===false),on:{click:()=>{a.health[k]=false;c.rerender();}}},tx(c,T.no)),
     h('button',{type:'button','aria-pressed':String(a.health[k]===true),on:{click:()=>{a.health[k]=true;c.rerender();}}},tx(c,T.yes)));
    // No pregnancy question for a man (browsertest nepklanten 2026-12-22); after a yes: pregnant or given birth, and the details.
    const pp=a.postpartum||(a.postpartum={state:null,weeks:'',diastase:null,pelvic:null});
    const tri=(key,label)=>[h('p','vraag-kop',label),h('div','chips groot',...[[false,T.no],[true,T.yes],[null,T.dunno]].map(([v,t])=>
     h('button',{type:'button','aria-pressed':String(pp[key]===v&&(v!==null||pp[key+'Set']===true)),on:{click:()=>{pp[key]=v;pp[key+'Set']=true;c.rerender();}}},tx(c,t))))];
    const follow=askPregnant(a)&&a.health.pregnant===true?[h('p','vraag-kop',tx(c,T.pp)),h('div','chips groot',...['zwanger','bevallen'].map((s,i)=>
      h('button',{type:'button','aria-pressed':String(pp.state===s),on:{click:()=>{pp.state=s;c.rerender();}}},T.ppStates[L][i]))),
     ...(pp.state==='bevallen'?[h('label',{class:'veldlabel',for:'iv-weken'},tx(c,T.ppWeeks),h('input',{class:'veld',type:'text',id:'iv-weken',inputmode:'numeric',maxlength:'3',value:String(pp.weeks??''),
       on:{input:ev=>{pp.weeks=ev.target.value;if(nextBtn)nextBtn.disabled=!READY.health(a);}}})),...tri('diastase',tx(c,T.ppDiastase))]:[]),
     ...(pp.state?tri('pelvic',tx(c,T.ppPelvic)):[])]:[];
    // R7: first why and the own consent box (default off); the questions only after the tick, else "skip" is fine.
    q(tx(c,T.health),h('p','label',tx(c,T.hcWhy)),check('iv-gezondheid',a.healthOk===true,ev=>{a.healthOk=ev.target.checked;c.rerender();},tx(c,T.hcCheck)),
     ...(a.healthOk===true?[h('p','label',tx(c,T.healthWhy)),...HEALTH.filter(k=>!(k==='pregnant'&&!askPregnant(a))).flatMap(k=>[h('p','vraag-kop',tx(c,T.hq[k])),yn(k),...(k==='pregnant'?follow:[])]),
      healthFlag(healthOut(a))?h('p',{class:'notitie',role:'alert'},tx(c,isPt(c)?T.healthYesPt:T.healthYes)):null]:[h('p',{class:'notitie intake-overslaan'},tx(c,T.hcSkip))]));break;}
   case 'wish':q(tx(c,T.wish),h('p','label',tx(c,T.optional)),h('textarea',{class:'veld',rows:'4',maxlength:'300',placeholder:tx(c,T.wishHint),'aria-label':tx(c,T.wish),style:'height:auto;padding:12px 14px',on:{input:ev=>{a.wish=ev.target.value;}}},a.wish));break;
   case 'summary':{
    const lab=k=>tx(c,T.lbl[k]);
    const pick=(map,v)=>v?map[v][L][0]:'—';
    const rows=[['goal',pick(T.goals,a.goal)],['level',pick(T.levels,a.level)],['days',daysText(c,a.weekdays.length||a.days)+(a.weekdays.length?' · '+shortDays(c,a.weekdays):'')],['minutes',a.minutes+' min'],['place',pick(T.places,a.place)],['dag',DL.dagRegel(a.ritme,L)||'—'],['slaap',DL.slaapRegel(a.ritme,L)||'—'],
     ['food',pick(T.foods,a.food)+' · '+a.meals+'×'],['allergies',a.allergies.trim()||'—'],
     ['body',[a.sex?T.sexes[L][a.sex==='m'?0:1]:null,num(a.age,18,120)?num(a.age,18,120)+' '+YRS[L]:null,num(a.height,100,250)?num(a.height,100,250)+' cm':null,kgText(num(a.weight,30,300,true),L)+' kg'+(num(a.target,30,300,true)?' → '+kgText(num(a.target,30,300,true),L)+' kg':'')].filter(Boolean).join(' · ')],
     ['pain',a.pain?a.injury.area.trim()||tx(c,T.yes):tx(c,T.no)],
     ['health',a.healthOk!==true?tx(c,T.hcNone):healthFlag(healthOut(a))?healthLine(a,L):tx(c,T.no)],['wish',a.wish.trim()||'—']];
    body.append(h('h1',{class:'intake-vraag'},tx(c,T.done)),
     h('section','kaart',h('dl','intake-overzicht',...rows.flatMap(([k,v])=>[h('dt',null,lab(k)),h('dd',null,v)]))));
    const tier=c.d.billing?.tier,pt=isPt(c),ai=!pt&&c.d.coach?.available===true&&(tier==='ai'||c.isOwner);
    if(pt){
     body.append(h('section','kaart fjord intake-ai',h('img',{src:c.img.youri||c.img.ai,alt:'',width:'56',height:'56',class:'intake-foto'}),
      h('button',{type:'button',class:'knop licht',on:{click:()=>save(c,{ai:false})}},c.icon('chat'),tx(c,T.sendYouri))));
     if(m.error)body.append(h('p',{class:'notitie',role:'alert'},m.error));
     body.append(h('button',{type:'button',class:'link',style:'margin-top:8px;min-height:44px',on:{click:()=>go(QUESTIONS.at(-1))}},tx(c,T.back)));
     return {head,main:[body],nav:false};
    }
    if(ai){
     const needConsent=!c.d.coach?.consent;
     body.append(h('section','kaart fjord intake-ai',h('img',{src:c.img.ai,alt:'',width:'56',height:'56',class:'intake-foto'}),
      // Testronde 4: the full consent (what goes to Claude/Anthropic, 18+, privacy statement) in this route too, as in the chat.
      ...(needConsent?(()=>{const CC=root.FMZMemberCoach||(typeof require==='function'?require('./coach.js'):null);
       if(!CC)return [check('iv-ai',a.aiConsent,ev=>{a.aiConsent=ev.target.checked;c.rerender();},tx(c,T.aiConsent),'toestemming licht')];
       return [h('p',{class:'label intake-toestemming'},tx(c,CC.T.consentText)),check('iv-ai',a.aiConsent,ev=>{a.aiConsent=ev.target.checked;c.rerender();},tx(c,CC.T.consentMain),'toestemming licht'),
        h('p',{class:'label'},h('a',{href:CC.PRIVACY,target:'_blank',rel:'noopener'},tx(c,CC.T.privacyLink)))];})():[]),
      h('button',{type:'button',class:'knop licht',disabled:needConsent&&!a.aiConsent,on:{click:()=>save(c,{ai:true})}},c.icon('ster'),tx(c,T.make)),
      h('p',{class:'label',style:'margin-top:8px'},tx(c,T.costs))));
    }else if(tier==='free'||tier==='pro'){
     body.append(h('section','kaart fjord intake-ai',h('img',{src:c.img.ai,alt:'',width:'56',height:'56',class:'intake-foto'}),
      h('h2',null,tx(c,T.trialTitle)),h('p',null,tx(c,T.trialText)),
      h('button',{type:'button',class:'knop licht',on:{click:async ev=>{ev.currentTarget.disabled=true;
       try{const r=await c.req('billing_trial_start',{});if(!r?.ok)throw Error();await c.load(['billing','coach','day']);}catch{c.toast(tx(c,T.failed),true);}c.rerender();}}},c.icon('ster'),tx(c,T.trial))));
    }
    body.append(h('button',{type:'button',class:ai?'knop rand':'knop vol',style:'margin-top:12px',on:{click:()=>save(c,{ai:false})}},tx(c,T.saveOnly)));
    if(m.error)body.append(h('p',{class:'notitie',role:'alert'},m.error));
    body.append(h('button',{type:'button',class:'link',style:'margin-top:8px;min-height:44px',on:{click:()=>go(QUESTIONS.at(-1))}},tx(c,T.back)));
    return {head,main:[body],nav:false};}
  }
  const i=STEPS.indexOf(m.step);
  nextBtn=h('button',{type:'button',class:'knop vol',disabled:!READY[m.step](a),on:{click:()=>{if(READY[m.step](a))go(STEPS[i+1]);}}},tx(c,T.next));
  body.append(h('div',{class:'knoppen intake-knoppen'},h('button',{type:'button',class:'knop rand',on:{click:()=>go(STEPS[i-1])}},tx(c,T.back)),nextBtn));
  if(!done(c))body.append(h('button',{type:'button',class:'link',style:'min-height:44px',on:{click:later}},tx(c,T.later)));
  return {head,main:[body],nav:false};
 }
 // The card on Vandaag (and Training) until the intake is done, and the "Mijn schema maken" call to action.
 function card(c){
  const {h}=c;
  return h('a',{class:'kaart fjord intake-kaart',href:K.href('start')},h('img',{src:c.img.ai,alt:'',width:'56',height:'56',class:'intake-foto'}),
   h('div',null,h('h2',null,tx(c,T.card)),h('p',null,text(c,'cardText'))),c.icon('pijl'));
 }
 // Start the intake again (Profiel → Mijn plan aanpassen): previous answers are filled in.
 function restart(c){const m=c.mem('intake');m.a=null;m.finished=false;state(c);m.step='goal';c.go('start');}
 // ---- R7: the own consent for the health answers outside the intake ----
 // On opening: an existing member (also an imported PT client) who never chose gets the question once (server: askHealth).
 const askNow=c=>!!c.d?.member?.askHealth&&!c.isOwner&&c.route?.screen!=='start';
 async function answer(c,yes){
  const m=c.mem('gezondheid');m.busy=true;m.error=null;c.rerender();
  try{const r=await c.req('member_health_consent',{consent:yes===true});if(!r?.ok)throw Error('health');c.d.member=r;m.open=null;m.tick=false;
   const i=c.mem('intake');if(i.a)i.a.healthOk=yes===true;}
  catch{m.error=tx(c,T.askFail);}
  m.busy=false;c.rerender();
 }
 // The layer: the question on opening or from the Profiel switch (open 'ask'), or the withdraw check (open 'off').
 function healthLayer(c){
  const m=c.mem('gezondheid'),mode=m.open||(askNow(c)?'ask':null);if(!mode)return null;
  const {h}=c,close=()=>{m.open=null;m.error=null;c.rerender();};
  const box=h('div',{class:'rondleiding welkom gezondheid-vraag',role:'dialog','aria-modal':'true','aria-labelledby':'gz-titel'});
  if(mode==='off')box.append(h('h2',{id:'gz-titel'},tx(c,T.row)),h('p',null,tx(c,T.offQ)),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',disabled:!!m.busy,on:{click:()=>answer(c,false)}},tx(c,T.offYes)),
    h('button',{type:'button',class:'knop rand',on:{click:close}},tx(c,T.offNo))));
  else box.append(h('h2',{id:'gz-titel'},tx(c,T.askTitle)),h('p',null,tx(c,T.askText)),h('p','label',tx(c,T.hcWhy)),
   h('label',{class:'toestemming',for:'gz-vink',style:'display:flex;flex-direction:row;align-items:flex-start;gap:12px'},
    h('input',{type:'checkbox',id:'gz-vink',checked:!!m.tick,'aria-labelledby':'gz-vink-tekst',on:{change:ev=>{m.tick=ev.target.checked;c.rerender();}}}),h('span',{id:'gz-vink-tekst'},tx(c,T.hcCheck))),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',disabled:!m.tick||!!m.busy,on:{click:()=>answer(c,true)}},tx(c,T.askYes)),
    // From the Profiel switch "Nee" only closes (nothing to wipe); on opening it is the member's answer.
    h('button',{type:'button',class:'knop rand',disabled:!!m.busy,on:{click:()=>m.open==='ask'?close():answer(c,false)}},tx(c,T.askNo))));
  if(m.error)box.append(h('p',{class:'notitie',role:'alert'},m.error));
  return h('div',{class:'rondleiding-scherm gezondheid-scherm'},box);
 }
 // Profiel: the switch (on = consent given; tap to withdraw, with a check first).
 function healthRow(c,sw){
  if(!c.d?.member||c.isOwner)return null;const {h}=c,on=c.d.member.healthConsent===true,m=c.mem('gezondheid');
  return h('div','r',h('span','ico',c.icon('slot')),h('span','t',h('b',null,tx(c,T.row)),h('span',null,tx(c,on?T.rowOn:T.rowOff))),
   sw(on,()=>{m.open=on?'off':'ask';m.tick=false;m.error=null;c.rerender();},tx(c,T.row)));
 }
 return Object.freeze({T,daysText,kgText,askPregnant,healthLine,screen,card,blocking,forAi,done,restart,forms,excluded,save,READY,STEPS,QUESTIONS,LATER,COACH,healthFlag,bodyProblem,ptMessage,text,isPt,
  state,askNow,answer,healthLayer,healthRow});
});
