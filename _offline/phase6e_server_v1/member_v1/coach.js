'use strict';
// member_v1 Youri AI-coach screens (spec 2026-12-19-ai-coach-design.md): consent, free chat with
// Claude in Youri's voice, proposal cards the member confirms, and "Mijn schema's" (own training
// and nutrition schemas, made by the member or by Youri AI). Every change goes through the server
// (coach_* operations); nothing changes without the member's "Ja".
(function(root,factory){const api=factory(root.FMZMemberKit||(typeof require==='function'?require('./kit.js'):null),root);if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberCoach=api;})(globalThis,(K,root)=>{
 const T={
  consentTitle:['Youri AI','Youri AI','Youri AI'],
  consentText:['Youri AI gebruikt Claude van Anthropic om al je vragen over training, voeding en herstel te beantwoorden en schema\'s voor je te maken. Daarvoor gaan je vragen en een samenvatting van je gegevens (doel, trackers zoals water, stappen, slaap en spierpijn, je dagritme en dagdoelen, je schema, leeftijd, lengte, gewicht en omtrekmaten, allergieën, en of je PT-klant bent) naar Anthropic. Je gezondheidsantwoorden uit de intake (hoge bloeddruk, hartklachten, diabetes, medicijnen voor hartslag of bloeddruk, zwanger of net bevallen) gaan alleen mee als je daar apart toestemming voor gaf; die kun je los intrekken in Profiel. Je naam en e-mailadres gaan niet mee. Youri leest je gesprekken niet. Ben je PT-klant en deel je je gegevens met Youri? Dan kan Youri met Youri AI sparren over je gegevens, en bereidt Youri AI antwoorden en voorstellen voor die Youri zelf nakijkt voordat jij iets krijgt. Anthropic gebruikt je gegevens niet om zijn AI te trainen; de verwerking kan in de Verenigde Staten plaatsvinden. Je kunt dit altijd intrekken via Profiel of Mijn schema\'s; je gesprekken worden dan gewist.',
   'Youri AI uses Claude by Anthropic to answer all your questions about training, nutrition and recovery and to make plans for you. For that, your questions and a summary of your data (goal, trackers such as water, steps, sleep and soreness, your daily rhythm and daily goals, your plan, age, height, weight and body measurements, allergies, and whether you are a PT client) go to Anthropic. Your health answers from the intake (high blood pressure, heart problems, diabetes, medication for heart rate or blood pressure, pregnant or recently given birth) only go along if you gave separate consent for them; you can withdraw that on its own in Profile. Your name and email do not. Youri does not read your chats. Are you a PT client who shares your data with Youri? Then Youri can discuss your data with Youri AI, and Youri AI prepares answers and proposals that Youri checks himself before you get anything. Anthropic does not use your data to train its AI; processing may take place in the United States. You can withdraw this at any time via Profile or My plans; your chats are then deleted.',
   'Youri AI nutzt Claude von Anthropic, um alle deine Fragen zu Training, Ernährung und Erholung zu beantworten und Pläne für dich zu erstellen. Dafür gehen deine Fragen und eine Zusammenfassung deiner Daten (Ziel, Tracker wie Wasser, Schritte, Schlaf und Muskelkater, dein Tagesrhythmus und deine Tagesziele, dein Plan, Alter, Größe, Gewicht und Körpermaße, Allergien, und ob du PT-Kunde bist) an Anthropic. Deine Gesundheitsangaben aus dem Fragebogen (Bluthochdruck, Herzbeschwerden, Diabetes, Medikamente für Herzfrequenz oder Blutdruck, schwanger oder vor Kurzem entbunden) gehen nur mit, wenn du dafür eigens zugestimmt hast; das kannst du im Profil einzeln widerrufen. Name und E-Mail nicht. Youri liest deine Chats nicht. Bist du PT-Kunde und teilst deine Daten mit Youri? Dann kann Youri sich mit Youri AI über deine Daten austauschen, und Youri AI bereitet Antworten und Vorschläge vor, die Youri selbst prüft, bevor du etwas bekommst. Anthropic nutzt deine Daten nicht zum Trainieren seiner KI; die Verarbeitung kann in den USA stattfinden. Du kannst das jederzeit über Profil oder Meine Pläne widerrufen; deine Chats werden dann gelöscht.'],
  // PT client (review 2026-12-22): Youri is the coach; Youri AI is his assistant and never answers the client itself.
  ptConsentTitle:['Youri\'s assistent','Youri\'s assistant','Youris Assistent'],
  ptConsentText:['Youri is je coach en antwoordt zelf. Zijn assistent Youri AI (Claude van Anthropic) bereidt antwoorden op je berichten en check-ins en voorstellen voor je schema voor; Youri leest alles en beslist zelf wat je krijgt. Daarvoor gaan je berichten en een samenvatting van je gegevens (ook je slaap, dagritme en dagdoelen) naar Anthropic, zonder je naam en e-mailadres; je gezondheidsantwoorden uit de intake alleen als je daar apart toestemming voor gaf. Youri kan ook met Youri AI sparren over je gegevens, alleen als je ze met hem deelt. Anthropic traint zijn AI niet met je gegevens; de verwerking kan in de Verenigde Staten plaatsvinden. Uitzetten kan altijd via Profiel.',
   'Youri is your coach and replies himself. His assistant Youri AI (Claude by Anthropic) prepares answers to your messages and check-ins and proposals for your plan; Youri reads everything and decides himself what you get. For that, your messages and a summary of your data (also your sleep, daily rhythm and daily goals) go to Anthropic, without your name and email; your health answers from the intake only if you gave separate consent for them. Youri can also discuss your data with Youri AI, only if you share it with him. Anthropic does not train its AI on your data; processing may take place in the United States. You can switch it off any time via Profile.',
   'Youri ist dein Coach und antwortet selbst. Sein Assistent Youri AI (Claude von Anthropic) bereitet Antworten auf deine Nachrichten und Check-ins und Vorschläge für deinen Plan vor; Youri liest alles und entscheidet selbst, was du bekommst. Dafür gehen deine Nachrichten und eine Zusammenfassung deiner Daten (auch dein Schlaf, Tagesrhythmus und deine Tagesziele) an Anthropic, ohne Name und E-Mail; deine Gesundheitsangaben aus dem Fragebogen nur, wenn du dafür eigens zugestimmt hast. Youri kann sich auch mit Youri AI über deine Daten austauschen, nur wenn du sie mit ihm teilst. Anthropic trainiert seine KI nicht mit deinen Daten; die Verarbeitung kann in den USA stattfinden. Ausschalten geht jederzeit über Profil.'],
  ptAgree:['Akkoord','Agree','Einverstanden'],
  consentMain:['Ik ben 18 jaar of ouder en ga akkoord dat mijn vragen en gegevens hiervoor naar Claude (Anthropic) gaan.','I am 18 or older and agree that my questions and data go to Claude (Anthropic) for this.','Ich bin mindestens 18 Jahre alt und stimme zu, dass meine Fragen und Daten dafür an Claude (Anthropic) gehen.'],
  consentPhotos:['Ook mijn voortgangsfoto\'s laten beoordelen door Youri AI (kan ook later).','Also let Youri AI review my progress photos (can be done later).','Auch meine Fortschrittsfotos von Youri AI bewerten lassen (geht auch später).'],
  consentVoice:['Inspreken gaat via de spraakherkenning van je browser. Geen medisch advies; alleen voor volwassenen.','Speaking uses your browser\'s speech recognition. Not medical advice; adults only.','Sprechen nutzt die Spracherkennung deines Browsers. Keine medizinische Beratung; nur für Erwachsene.'],
  agree:['Akkoord, start Youri AI','Agree, start Youri AI','Einverstanden, Youri AI starten'],notNow:['Nu niet','Not now','Jetzt nicht'],
  hello:['Hoi{name}! Vraag me alles over training, voeding, herstel en de app. Ik maak ook een trainings- of voedingsschema voor je, of pas je huidige schema aan. Jij beslist altijd.',
   'Hi{name}! Ask me anything about training, nutrition, recovery and the app. I can also make a training or nutrition plan for you, or adjust your current one. You always decide.',
   'Hi{name}! Frag mich alles über Training, Ernährung, Erholung und die App. Ich erstelle auch einen Trainings- oder Ernährungsplan oder passe deinen an. Du entscheidest immer.'],
  chips:[['Maak een trainingsschema voor mij','Maak een voedingsschema','Ik heb vandaag maar 30 minuten','Leg mijn trackers uit'],['Make a training plan for me','Make a nutrition plan','I only have 30 minutes today','Explain my trackers'],['Erstelle mir einen Trainingsplan','Erstelle einen Ernährungsplan','Ich habe heute nur 30 Minuten','Erkläre meine Tracker']],
  // Browsertest nepklanten 2026-12-22: the AI credit (what the server takes: 1 per question, 5 per new schema) next to the
  // monthly maximum of new schemas, so the chat, Vandaag and Abonnement tell the same story.
  left:['Nieuwe schema\'s deze maand: nog {t} van 3 training, {n} van 3 voeding','New plans this month: {t} of 3 training, {n} of 3 nutrition left','Neue Pläne diesen Monat: noch {t} von 3 Training, {n} von 3 Ernährung'],
  leftTrial:['Proef: nog {a} van {all} AI-acties voor je hele proef (vraag 1, nieuw schema 5)','Trial: {a} of {all} AI actions left for your whole trial (question 1, new plan 5)','Testphase: noch {a} von {all} KI-Aktionen für die ganze Testphase (Frage 1, neuer Plan 5)'],
  credit:['AI-tegoed: nog {a} acties (vraag 1, nieuw schema 5)','AI credit: {a} actions left (question 1, new plan 5)','KI-Guthaben: noch {a} Aktionen (Frage 1, neuer Plan 5)'],
  replaceAsk:{training:['Je hebt al een trainingsschema. Een nieuw schema vervangt het; het oude blijft bewaard bij Mijn schema\'s. Wil je een nieuw schema laten maken?','You already have a training plan. A new one replaces it; the old one stays under My plans. Make a new plan?','Du hast schon einen Trainingsplan. Ein neuer ersetzt ihn; der alte bleibt unter Meine Pläne. Neuen Plan erstellen lassen?'],
   nutrition:['Je hebt al een voedingsschema. Een nieuw schema vervangt het; het oude blijft bewaard bij Mijn schema\'s. Wil je een nieuw schema laten maken?','You already have a nutrition plan. A new one replaces it; the old one stays under My plans. Make a new plan?','Du hast schon einen Ernährungsplan. Ein neuer ersetzt ihn; der alte bleibt unter Meine Pläne. Neuen Plan erstellen lassen?']},
  goalsOn:['Je nieuwe dagdoelen staan aan.','Your new daily goals are on.','Deine neuen Tagesziele sind aktiv.'],
  sleepAsk:['Mag Youri AI ook je slaap gebruiken? Dan gaan je bijgehouden slaap, je bedtijd en je dagritme mee in de samenvatting naar Claude van Anthropic. Zo past je advies beter bij hoe uitgerust je bent.','May Youri AI use your sleep too? Your logged sleep, bedtime and daily rhythm then go along in the summary to Claude by Anthropic. That way your advice fits how rested you are.','Darf Youri AI auch deinen Schlaf nutzen? Dann gehen dein eingetragener Schlaf, deine Schlafenszeit und dein Tagesrhythmus in der Zusammenfassung an Claude von Anthropic. So passt dein Rat besser zu deiner Erholung.'],
  sleepYes:['Ja, dat mag','Yes, that is fine','Ja, gern'],sleepNo:['Nee, liever niet','No, rather not','Nein, lieber nicht'],
  mySchemas:['Mijn schema\'s','My plans','Meine Pläne'],clear:['Gesprek wissen','Clear chat','Chat löschen'],
  clearAsk:['Het hele gesprek wissen? Je schema\'s blijven.','Clear the whole chat? Your plans stay.','Den ganzen Chat löschen? Deine Pläne bleiben.'],
  empty:['Je AI-tegoed is op. Kijk bij Profiel → Abonnement, of wacht tot de 1e van de maand. Zelf je schema aanpassen blijft gratis.','Your AI credit is used up. See Profile → Subscription, or wait for the 1st of the month. Adjusting your plan yourself stays free.','Dein KI-Guthaben ist aufgebraucht. Siehe Profil → Abo, oder warte bis zum 1. des Monats. Selbst anpassen bleibt kostenlos.'],
  kinds:{training:['Nieuw trainingsschema','New training plan','Neuer Trainingsplan'],adjust_training:['Aanpassing van je training','Training adjustment','Trainingsanpassung'],
   nutrition:['Nieuw voedingsschema','New nutrition plan','Neuer Ernährungsplan'],adjust_nutrition:['Aanpassing van je voeding','Nutrition adjustment','Ernährungsanpassung'],tracker:['Bijhouden','Log it','Eintragen'],goals:['Stapje voor je dagdoelen','Step for your daily goals','Schritt für deine Tagesziele']},
  use:['Ja, gebruiken','Yes, use it','Ja, verwenden'],no:['Nee','No','Nein'],waiting:['Wacht op goedkeuring van Youri','Waiting for Youri\'s approval','Wartet auf Youris Freigabe'],
  lowKcal:['Let op: dit is een stevig tekort. Mogelijke risico\'s: spierverlies, minder kracht en energie, slecht slapen, somberheid, hormonale klachten (zoals een verstoorde cyclus of minder zin in seks), zwakkere botten, galstenen bij snel afvallen en eetbuien. Houd het kort en eet genoeg eiwit. Stop direct bij duizeligheid, flauwvallen, hartkloppingen of andere klachten. Gebruik je de pil, dan kan een verstoorde cyclus verborgen blijven. Je kiest hier zelf voor: FitMetZorge geeft advies, geen medische begeleiding. Twijfel je of voel je je niet goed? Overleg met Youri of je huisarts.',
   'Note: this is a large deficit. Possible risks: muscle loss, less strength and energy, poor sleep, low mood, hormonal problems (such as a disturbed cycle or lower sex drive), weaker bones, gallstones with fast weight loss and binge eating. Keep it short and eat enough protein. Stop at once with dizziness, fainting, heart palpitations or other complaints. On the pill, a disturbed cycle can stay hidden. This is your own choice: FitMetZorge gives advice, not medical supervision. In doubt or not feeling well? Talk to Youri or your GP.',
   'Achtung: Das ist ein großes Defizit. Mögliche Risiken: Muskelverlust, weniger Kraft und Energie, schlechter Schlaf, gedrückte Stimmung, hormonelle Beschwerden (etwa ein gestörter Zyklus oder weniger Lust auf Sex), schwächere Knochen, Gallensteine bei schnellem Abnehmen und Essanfälle. Halte es kurz und iss genug Eiweiß. Hör sofort auf bei Schwindel, Ohnmacht, Herzklopfen oder anderen Beschwerden. Mit der Pille kann ein gestörter Zyklus verborgen bleiben. Das ist deine eigene Entscheidung: FitMetZorge berät, ohne medizinische Betreuung. Im Zweifel oder wenn es dir nicht gut geht: Sprich mit Youri oder deinem Hausarzt.'],
  used:['Gebruikt','Used','Verwendet'],declined:['Niet gebruikt','Not used','Nicht verwendet'],
  limit:['Je hebt deze maand al 3 van dit soort schema\'s gebruikt. Volgende maand kan het weer; aanpassen kan wel.','You already used 3 of these plans this month. Next month again; adjusting is fine.','Du hast diesen Monat schon 3 solcher Pläne genutzt. Nächsten Monat wieder; Anpassen geht.'],
  invalid:['Dit voorstel past niet meer bij je gegevens. Vraag Youri AI om een nieuw voorstel.','This proposal no longer fits your data. Ask Youri AI for a new one.','Dieser Vorschlag passt nicht mehr zu deinen Daten. Bitte Youri AI um einen neuen.'],
  fail:['Dat lukt nu even niet. Probeer het zo nog eens.','That does not work right now. Please try again soon.','Das klappt gerade nicht. Versuch es gleich nochmal.'],
  // Review r7: an age under 18 stored before the 18+ rule (server code age_under_18).
  age18:['De app is voor 18 jaar en ouder, en in je profiel staat een leeftijd onder de 18. Pas je leeftijd aan bij "Over jou" of mail info@fitmetzorge.com.',
   'The app is for people aged 18 or older, and your profile shows an age under 18. Change your age under "About you" or e-mail info@fitmetzorge.com.',
   'Die App ist für Menschen ab 18 Jahren, und in deinem Profil steht ein Alter unter 18. Ändere dein Alter bei "Über dich" oder schreib an info@fitmetzorge.com.'],
  agreeAdvice:['Klinkt goed, maak het maar','Sounds good, make it','Klingt gut, mach es'],
  agreeCost:['Dit kost 5 AI-acties per schema (training en voeding samen 10).','This uses 5 AI actions per plan (training and nutrition together 10).','Das kostet 5 KI-Aktionen pro Plan (Training und Ernährung zusammen 10).'],
  thinking:['Youri AI denkt even na…','Youri AI is thinking…','Youri AI denkt nach…'],
  note:['Youri AI geeft voorstellen; jij beslist. Geen medisch advies.','Youri AI makes proposals; you decide. Not medical advice.','Youri AI macht Vorschläge; du entscheidest. Keine medizinische Beratung.'],
  water:['Water: +{v} ml op {d}','Water: +{v} ml on {d}','Wasser: +{v} ml am {d}'],steps:['Stappen: {v} op {d}','Steps: {v} on {d}','Schritte: {v} am {d}'],weight:['Gewicht: {v} kg op {d}','Weight: {v} kg on {d}','Gewicht: {v} kg am {d}'],
  // Mijn schema's
  training:['Training','Training','Training'],nutrition:['Voeding','Nutrition','Ernährung'],
  src:{zelf:['Zelf gemaakt','Made by you','Selbst erstellt'],ai:['Door Youri AI','By Youri AI','Von Youri AI'],trainer:['Van Youri','From Youri','Von Youri']},
  followYouri:['Je volgt nu het schema uit je intake.','You now follow the plan from your intake.','Du folgst dem Plan aus deinem Intake.'],
  makeOwn:['Zelf een schema maken','Make your own plan','Eigenen Plan erstellen'],askAi:['Laat Youri AI er een maken','Let Youri AI make one','Youri AI einen erstellen lassen'],
  edit:['Aanpassen','Adjust','Anpassen'],stop:['Stoppen met dit schema','Stop this plan','Diesen Plan beenden'],
  stopAsk:['Stoppen? Je gaat terug naar het schema uit je intake. Dit schema blijft bewaard in je geschiedenis.','Stop? You go back to the plan from your intake. This one stays in your history.','Beenden? Du kehrst zum Plan aus deinem Intake zurück. Dieser bleibt im Verlauf.'],
  name:['Naam van je schema','Name of your plan','Name deines Plans'],days:['Trainingsdagen','Training days','Trainingstage'],
  add:['Oefening toevoegen','Add exercise','Übung hinzufügen'],pickBack:['Terug','Back','Zurück'],pickAll:['Alles','All','Alle'],pickMore:['Meer oefeningen','More exercises','Mehr Übungen'],
  pickNone:['Geen oefening gevonden. Probeer een ander woord, bijv. borst, squat of roeien.','No exercise found. Try another word, e.g. chest, squat or row.','Keine Übung gefunden. Versuch ein anderes Wort, z. B. Brust, Kniebeuge oder Rudern.'],
  pickAdded:['{n} toegevoegd','{n} added','{n} hinzugefügt'],search:['Zoek een oefening','Search for an exercise','Übung suchen'],
  sets:['Sets','Sets','Sätze'],reps:['Herhalingen','Reps','Wdh.'],rest:['Rust','Rest','Pause'],remove:['Verwijderen','Remove','Entfernen'],
  save:['Schema opslaan','Save plan','Plan speichern'],cancel:['Annuleren','Cancel','Abbrechen'],
  leaveQ:['Je wijzigingen zijn nog niet opgeslagen.','Your changes are not saved yet.','Deine Änderungen sind noch nicht gespeichert.'],
  leaveNo:['Niet opslaan','Don’t save','Nicht speichern'],leaveStay:['Verder bewerken','Keep editing','Weiter bearbeiten'],saved:['Opgeslagen. Je training toont nu dit schema.','Saved. Your training now shows this plan.','Gespeichert. Dein Training zeigt jetzt diesen Plan.'],
  savedN:['Opgeslagen. Je voeding toont nu dit schema.','Saved. Your nutrition now shows this plan.','Gespeichert. Deine Ernährung zeigt jetzt diesen Plan.'],
  needOne:['Kies minstens één dag met één oefening.','Choose at least one day with one exercise.','Wähle mindestens einen Tag mit einer Übung.'],
  meals:['Maaltijden','Meals','Mahlzeiten'],addMeal:['Maaltijd toevoegen','Add meal','Mahlzeit hinzufügen'],addItem:['Product toevoegen','Add food','Lebensmittel hinzufügen'],
  food:['Product','Food','Lebensmittel'],grams:['Gram','Grams','Gramm'],kcalDay:['kcal per dag','kcal per day','kcal pro Tag'],
  profile:['Over jou (voor voedingsschema\'s)','About you (for nutrition plans)','Über dich (für Ernährungspläne)'],
  sex:['Geslacht','Sex','Geschlecht'],sexes:[['Man','Vrouw','Zeg ik liever niet'],['Man','Woman','Prefer not to say'],['Mann','Frau','Möchte ich nicht sagen']],
  age:['Leeftijd','Age','Alter'],height:['Lengte (cm)','Height (cm)','Größe (cm)'],excluded:['Dit eet ik niet / allergie (met komma\'s)','I do not eat / allergy (commas)','Esse ich nicht / Allergie (Kommas)'],
  saveProfile:['Gegevens opslaan','Save details','Daten speichern'],profileSaved:['Opgeslagen.','Saved.','Gespeichert.'],
  consentOn:['Youri AI met Claude staat aan.','Youri AI with Claude is on.','Youri AI mit Claude ist an.'],consentOff:['Youri AI met Claude staat uit.','Youri AI with Claude is off.','Youri AI mit Claude ist aus.'],
  withdraw:['Toestemming intrekken','Withdraw consent','Zustimmung widerrufen'],photosOn:['Foto\'s laten beoordelen: aan','Photo reviews: on','Fotobewertung: an'],photosOff:['Foto\'s laten beoordelen: uit','Photo reviews: off','Fotobewertung: aus'],
  privacy:['Toestemming en privacy','Consent and privacy','Zustimmung und Datenschutz'],
  privacyLink:['Lees de privacyverklaring','Read the privacy statement','Datenschutzerklärung lesen'],
  withdrawSure:['Weet je het zeker? Youri AI stopt en al je gesprekken met Youri AI worden direct gewist. Je schema\'s blijven staan.','Are you sure? Youri AI stops and all your chats with Youri AI are deleted right away. Your plans stay.','Bist du sicher? Youri AI stoppt und alle deine Chats mit Youri AI werden sofort gelöscht. Deine Pläne bleiben.'],
  popTitle:{training:['Je nieuwe trainingsschema staat klaar','Your new training plan is ready','Dein neuer Trainingsplan ist fertig'],nutrition:['Je nieuwe voedingsschema staat klaar','Your new nutrition plan is ready','Dein neuer Ernährungsplan ist fertig'],
   adjust_training:['Je aangepaste training staat klaar','Your adjusted training is ready','Dein angepasstes Training ist fertig'],adjust_nutrition:['Je aangepaste voeding staat klaar','Your adjusted nutrition is ready','Deine angepasste Ernährung ist fertig']},
  popWhere:{training:['Gebruik je het? Dan staat het meteen bij Training. Je vorige schema blijft bewaard bij Mijn schema\'s.','Use it? Then it goes straight to Training. Your previous plan stays under My plans.','Verwenden? Dann steht er sofort unter Training. Dein vorheriger Plan bleibt unter Meine Pläne.'],
   nutrition:['Gebruik je het? Dan staat het meteen bij Voeding. Je vorige schema blijft bewaard bij Mijn schema\'s.','Use it? Then it goes straight to Nutrition. Your previous plan stays under My plans.','Verwenden? Dann steht er sofort unter Ernährung. Dein vorheriger Plan bleibt unter Meine Pläne.']},
  popOpen:['Bekijk het hele schema','View the whole plan','Ganzen Plan ansehen'],
  popChange:['Iets aanpassen','Change something','Etwas ändern'],
  ev:{title:['Hoe gaat het met je schema?','How is your plan going?','Wie läuft dein Plan?'],
   intro:['Je traint nu een tijdje met je schema van Youri AI. Tijd om even te kijken hoe het gaat, zodat je blijft groeien.','You have been training with your Youri AI plan for a while. Time to check how it goes, so you keep growing.','Du trainierst jetzt eine Weile mit deinem Youri-AI-Plan. Zeit zu schauen, wie es läuft, damit du weiter wächst.'],
   head:['Mijn evaluatie van de afgelopen weken:','My evaluation of the last weeks:','Meine Bewertung der letzten Wochen:'],
   feelQ:['Hoe gaat het','How is it going','Wie läuft es'],feel:[['Super','Goed','Gaat wel','Lastig'],['Great','Good','Okay','Hard'],['Super','Gut','Geht so','Schwer']],
   progressQ:['Vooruitgang','Progress','Fortschritt'],progress:[['Ja, duidelijk','Een beetje','Nog niet'],['Yes, clearly','A little','Not yet'],['Ja, deutlich','Ein bisschen','Noch nicht']],
   wishQ:['Wat wil je','What do you want','Was möchtest du'],wish:[['Zo doorgaan','Meer uitdaging','Minder tijd per training','Andere oefeningen','Voeding aanpassen'],['Keep going','More challenge','Less time per workout','Other exercises','Change nutrition'],['So weitermachen','Mehr Herausforderung','Weniger Zeit pro Training','Andere Übungen','Ernährung anpassen']],
   noteQ:['Nog iets dat Youri AI moet weten? (mag leeg)','Anything else Youri AI should know? (optional)','Noch etwas, das Youri AI wissen sollte? (optional)'],
   send:['Stuur naar Youri AI','Send to Youri AI','An Youri AI senden'],later:['Later','Later','Später'],
   card:['Tijd voor je evaluatie','Time for your check-in','Zeit für deine Bewertung'],cardSub:['Vertel Youri AI hoe het gaat, dan kijkt hij wat je volgende stap is.','Tell Youri AI how it goes and he will look at your next step.','Erzähl Youri AI, wie es läuft, dann schaut er nach deinem nächsten Schritt.']},
  spFrom:['Voorstel van Youri AI','Proposal from Youri AI','Vorschlag von Youri AI'],spFromYouri:['Voorstel van Youri','Proposal from Youri','Vorschlag von Youri'],spWhy:['Waarom dit schema','Why this plan','Warum dieser Plan'],spDays:['trainingsdagen','training days','Trainingstage'],
  spPerDay:['oefeningen per training','exercises per workout','Übungen pro Training'],spMeals:['maaltijden','meals','Mahlzeiten'],spRest:['rust','rest','Pause'],spLater:['Later','Later','Später'],popLater:['Later bekijken, hij blijft in de chat staan','Look later, it stays in the chat','Später ansehen, er bleibt im Chat'],
  changeDraft:['Kun je dit in mijn schema aanpassen: ','Could you change this in my plan: ','Kannst du das in meinem Plan ändern: '],
  adjustChip:['Pas mijn schema aan','Adjust my plan','Meinen Plan anpassen'],
  doneTitle:['Je schema staat klaar','Your plan is ready','Dein Plan ist fertig'],
  doneText:{training:['Je vindt het nu bij Training. Wil je later iets veranderen? Vraag het dan aan Youri AI in de chat.','You will find it under Training now. Want to change something later? Just ask Youri AI in the chat.','Du findest ihn jetzt unter Training. Später etwas ändern? Frag Youri AI einfach im Chat.'],
   nutrition:['Je vindt het nu bij Voeding. Wil je later iets veranderen? Vraag het dan aan Youri AI in de chat.','You will find it under Nutrition now. Want to change something later? Just ask Youri AI in the chat.','Du findest ihn jetzt unter Ernährung. Später etwas ändern? Frag Youri AI einfach im Chat.']},
  doneGo:{training:['Bekijk bij Training','View under Training','Unter Training ansehen'],nutrition:['Bekijk bij Voeding','View under Nutrition','Unter Ernährung ansehen']},
  waitTitle:['Verstuurd naar Youri','Sent to Youri','An Youri gesendet'],
  waitText:{training:['Omdat je PT-klant bent, kijkt Youri je schema eerst na. Zodra hij het goedkeurt, staat het meteen bij Training.','Because you are a PT client, Youri checks your plan first. As soon as he approves it, it goes straight to Training.','Weil du PT-Kunde bist, prüft Youri deinen Plan zuerst. Sobald er zustimmt, steht er direkt unter Training.'],
   nutrition:['Omdat je PT-klant bent, kijkt Youri je schema eerst na. Zodra hij het goedkeurt, staat het meteen bij Voeding.','Because you are a PT client, Youri checks your plan first. As soon as he approves it, it goes straight to Nutrition.','Weil du PT-Kunde bist, prüft Youri deinen Plan zuerst. Sobald er zustimmt, steht er direkt unter Ernährung.']},
  ok:['Oké','OK','OK'],
  doneStay:['Verder chatten','Keep chatting','Weiter chatten'],
  withdrawYes:['Ja, intrekken en wissen','Yes, withdraw and delete','Ja, widerrufen und löschen'],withdrawNo:['Toch niet','Cancel','Abbrechen']
 };
 const t=(c,k,vars)=>{let s=T[k][c.lang]??T[k][0];for(const [a,b] of Object.entries(vars||{}))s=s.split('{'+a+'}').join(String(b));return s;};
 const failText=(c,code)=>t(c,code==='age_under_18'?'age18':'fail');
 // The question form before a new schema: tap what fits, type allergies and likes; "Weet ik niet" = safe default.
 const F={
  title:{training:['Je trainingsschema','Your training plan','Dein Trainingsplan'],nutrition:['Je voedingsschema','Your nutrition plan','Dein Ernährungsplan']},
  intro:['Tik aan wat bij je past. Weet je iets niet? Sla het over, dan kiest Youri AI een veilige standaard.','Tap what fits you. Not sure? Skip it and Youri AI picks a safe default.','Tippe an, was passt. Unsicher? Überspring es, Youri AI wählt einen sicheren Standard.'],
  pain:['Heb je nu pijn of een blessure?','Do you have pain or an injury?','Hast du Schmerzen oder eine Verletzung?'],
  yesNo:[['Nee','Ja'],['No','Yes'],['Nein','Ja']],
  painStop:['Bij deze klachten maakt Youri AI geen schema. Laat het eerst nakijken door je huisarts of een fysio, en bespreek het met Youri.','With these symptoms Youri AI does not make a plan. Have it checked by your GP or a physio first, and talk to Youri.','Bei diesen Beschwerden erstellt Youri AI keinen Plan. Lass es zuerst von deinem Hausarzt oder Physio prüfen und sprich mit Youri.'],
  injArea:['Waar zit de pijn of blessure?','Where is the pain or injury?','Wo sind die Schmerzen oder die Verletzung?'],
  injAreas:[['Schouder','Elleboog of pols','Nek','Rug','Heup','Knie','Enkel of voet'],['Shoulder','Elbow or wrist','Neck','Back','Hip','Knee','Ankle or foot'],['Schulter','Ellbogen oder Handgelenk','Nacken','Rücken','Hüfte','Knie','Knöchel oder Fuß']],
  injOther:['Ergens anders? Typ het hier','Somewhere else? Type it here','Woanders? Hier eintippen'],
  injSevere:['Hoe is het?','How is it?','Wie ist es?'],
  injSevereOpts:[['Ik kan er omheen trainen','Pijn in rust of \'s nachts, erger wordend, zwelling, tintelingen of na een val'],['I can train around it','Pain at rest or at night, getting worse, swelling, tingling or after a fall'],['Ich kann drumherum trainieren','Schmerzen in Ruhe oder nachts, schlimmer werdend, Schwellung, Kribbeln oder nach einem Sturz']],
  injSeen:['Ben je al bij een fysio of huisarts geweest?','Have you seen a physio or GP?','Warst du schon beim Physio oder Hausarzt?'],
  injAdvice:['Wat is de diagnose of het advies? (bijv. geen gewicht boven je hoofd)','What is the diagnosis or advice? (e.g. no weight overhead)','Was ist die Diagnose oder der Rat? (z. B. kein Gewicht über Kopf)'],
  injNotSeen:['Youri AI bouwt je schema om de blessure heen. Doet een oefening pijn? Sla hem over. Gaat het na 2 weken niet beter, of wordt het erger? Laat het dan nakijken.','Youri AI builds your plan around the injury. Does an exercise hurt? Skip it. Not better after 2 weeks, or getting worse? Have it checked.','Youri AI baut deinen Plan um die Verletzung herum. Tut eine Übung weh? Lass sie weg. Nach 2 Wochen nicht besser oder schlimmer? Lass es prüfen.'],
  injConsent:['Ik heb de melding hierboven gelezen en ga ermee akkoord. Ik geef toestemming dat Youri AI deze informatie over mijn blessure gebruikt om mijn schema te maken. Het staat in mijn gesprek met Youri AI en wordt niet op een andere plek bewaard.','I have read the note above and agree to it. I agree that Youri AI uses this information about my injury to make my plan. It stays in my chat with Youri AI and is not kept anywhere else.','Ich habe den Hinweis oben gelesen und stimme ihm zu. Ich stimme zu, dass Youri AI diese Informationen zu meiner Verletzung nutzt, um meinen Plan zu erstellen. Sie bleiben in meinem Chat mit Youri AI und werden nirgendwo sonst gespeichert.'],
  injCard:['Gebouwd om je blessure heen ({a}). Volg altijd eerst het advies van je huisarts of fysio. Doet een oefening pijn of wordt het erger? Stop en neem contact op met je huisarts of fysio. FitMetZorge is niet aansprakelijk als je blessure erger wordt.','Built around your injury ({a}). Always follow your GP\'s or physio\'s advice first. Does an exercise hurt or does it get worse? Stop and contact your GP or physio. FitMetZorge is not liable if your injury gets worse.','Um deine Verletzung herum gebaut ({a}). Folge immer zuerst dem Rat deines Hausarztes oder Physios. Tut eine Übung weh oder wird es schlimmer? Hör auf und wende dich an deinen Hausarzt oder Physio. FitMetZorge haftet nicht, wenn sich deine Verletzung verschlimmert.'],
  injLiab:['Let op: Youri AI is geen arts of fysiotherapeut en stelt geen diagnose. Het advies van je huisarts of fysio gaat altijd voor; ook boven dit schema. Wordt de pijn erger of krijg je nieuwe klachten? Stop meteen en neem contact op met je huisarts of fysio. Je traint op eigen verantwoordelijkheid: FitMetZorge is niet aansprakelijk als je blessure erger wordt.','Note: Youri AI is not a doctor or physiotherapist and does not diagnose. Your GP\'s or physio\'s advice always comes first, also above this plan. Does the pain get worse or do you get new symptoms? Stop at once and contact your GP or physio. You train at your own responsibility: FitMetZorge is not liable if your injury gets worse.','Achtung: Youri AI ist kein Arzt oder Physiotherapeut und stellt keine Diagnose. Der Rat deines Hausarztes oder Physios geht immer vor, auch vor diesem Plan. Werden die Schmerzen schlimmer oder bekommst du neue Beschwerden? Hör sofort auf und wende dich an deinen Hausarzt oder Physio. Du trainierst auf eigene Verantwortung: FitMetZorge haftet nicht, wenn sich deine Verletzung verschlimmert.'],
  injFirst:['Vul de vragen over je blessure in en geef toestemming.','Answer the injury questions and give consent.','Beantworte die Fragen zur Verletzung und gib deine Zustimmung.'],
  goal:['Wat is je doel?','What is your goal?','Was ist dein Ziel?'],
  goalsT:[['Spieropbouw','Afvallen','Sterker worden','Fitter worden'],['Build muscle','Lose fat','Get stronger','Get fitter'],['Muskelaufbau','Abnehmen','Stärker werden','Fitter werden']],
  goalsN:[['Afvallen','Aankomen (bulk)','Op gewicht blijven'],['Lose fat','Gain (bulk)','Stay at my weight'],['Abnehmen','Zunehmen (Aufbau)','Gewicht halten']],
  level:['Hoeveel ervaring heb je?','How much experience do you have?','Wie viel Erfahrung hast du?'],
  levels:[['Beginner','Een beetje ervaring','Gevorderd'],['Beginner','Some experience','Advanced'],['Anfänger','Etwas Erfahrung','Fortgeschritten']],
  days:['Hoeveel dagen per week train je?','How many days a week do you train?','Wie viele Tage pro Woche trainierst du?'],
  weekdays:['Op welke dagen train je?','On which days do you train?','An welchen Tagen trainierst du?'],
  perWeek:['{n} dagen per week','{n} days a week','{n} Tage pro Woche'],perWeek1:['1 dag per week','1 day a week','1 Tag pro Woche'],
  place:['Waar train je?','Where do you train?','Wo trainierst du?'],
  places:[['Sportschool','Thuis met dumbbells','Thuis zonder materiaal'],['Gym','Home with dumbbells','Home without equipment'],['Fitnessstudio','Zuhause mit Kurzhanteln','Zuhause ohne Geräte']],
  minutes:['Hoe lang per training?','How long per session?','Wie lange pro Training?'],
  likesT:['Welke oefeningen vind je leuk?','Which exercises do you like?','Welche Übungen magst du?'],
  dislikesT:['Welke oefeningen wil je liever niet?','Which exercises would you rather skip?','Welche Übungen lieber nicht?'],
  meals:['Hoeveel maaltijden per dag?','How many meals a day?','Wie viele Mahlzeiten am Tag?'],
  allergies:['Allergieën of eet je iets niet?','Allergies, or anything you do not eat?','Allergien oder isst du etwas nicht?'],
  likesN:['Wat eet je graag?','What do you like to eat?','Was isst du gern?'],
  dislikesN:['Wat vind je niet lekker?','What do you not like?','Was magst du nicht?'],
  typeHint:['Typ hier (mag leeg blijven)','Type here (may stay empty)','Hier tippen (darf leer bleiben)'],
  sex:['Geslacht (voor je calorieën)','Sex (for your calories)','Geschlecht (für deine Kalorien)'],sexes:[['Man','Vrouw'],['Male','Female'],['Mann','Frau']],
  age:['Leeftijd','Age','Alter'],height:['Lengte (cm)','Height (cm)','Größe (cm)'],
  target:['Streefgewicht (kg, mag leeg)','Target weight (kg, optional)','Zielgewicht (kg, optional)'],
  targetWhy:['Welk gewicht wil je bereiken? Je voedingsschema wordt daarop afgestemd.','What weight do you want to reach? Your nutrition plan is aimed at it.','Welches Gewicht willst du erreichen? Dein Ernährungsplan wird darauf abgestimmt.'],
  weight:['Gewicht (kg)','Weight (kg)','Gewicht (kg)'],weightWhy:['Nodig om je calorieën en eiwit goed uit te rekenen.','Needed to work out your calories and protein.','Nötig, um deine Kalorien und dein Eiweiß zu berechnen.'],
  weightFirst:['Vul je gewicht in, dan rekent Youri AI je calorieën en eiwit goed uit.','Fill in your weight so Youri AI can work out your calories and protein.','Trag dein Gewicht ein, damit Youri AI deine Kalorien und dein Eiweiß berechnen kann.'],
  make:['Maak mijn schema','Make my plan','Meinen Plan erstellen'],close:['Sluiten','Close','Schließen'],
  painFirst:['Beantwoord eerst de vraag over pijn of een blessure.','First answer the question about pain or injury.','Beantworte zuerst die Frage zu Schmerzen oder Verletzung.'],
  ritmeFirst:['Beantwoord eerst de vragen over je dag en je slaap.','First answer the questions about your day and your sleep.','Beantworte zuerst die Fragen zu deinem Tag und deinem Schlaf.'],
  msgHead:{training:['Mijn antwoorden voor een nieuw trainingsschema:','My answers for a new training plan:','Meine Antworten für einen neuen Trainingsplan:'],nutrition:['Mijn antwoorden voor een nieuw voedingsschema:','My answers for a new nutrition plan:','Meine Antworten für einen neuen Ernährungsplan:']},
  unknown:['weet ik niet','not sure','weiß nicht'],
  lab:{target:['Streefgewicht','Target weight','Zielgewicht'],weight:['Gewicht','Weight','Gewicht'],pain:['Pijn of blessure','Pain or injury','Schmerzen oder Verletzung'],seen:['Gezien door fysio of huisarts','Seen by physio or GP','Beim Physio oder Hausarzt gewesen'],advice:['Advies','Advice','Rat'],goal:['Doel','Goal','Ziel'],level:['Niveau','Level','Niveau'],days:['Dagen per week','Days a week','Tage pro Woche'],weekdays:['Trainingsdagen','Training days','Trainingstage'],
   place:['Waar','Where','Wo'],minutes:['Tijd per training','Time per session','Zeit pro Training'],likes:['Leuk / lekker','Like','Mag ich'],dislikes:['Niet leuk / niet lekker','Do not like','Mag ich nicht'],
   meals:['Maaltijden per dag','Meals a day','Mahlzeiten am Tag'],allergies:['Allergie of eet ik niet','Allergy or do not eat','Allergie oder esse ich nicht']},
  end:['Maak mijn schema op basis hiervan.','Please make my plan from this.','Bitte erstelle meinen Plan daraus.']
 };
 // Kilos with a comma in Dutch and German ("72,5 kg", testronde 3).
const kgText=(n,lang)=>lang===1?String(n):String(n).replace('.',',');
// Exercises you hold: the numbers are seconds (same list as youri_coach_v1/rules.cjs TIMED; testronde 3 "plank 4x8-12").
const TIMED=Object.freeze(['single-leg-balance','plank','high-plank','side-bridge','balance-board','wall-sit','downward-facing-balance','stomach-vacuum']);
const isTimed=slug=>TIMED.includes(String(slug));
const SEC=[' sec',' sec',' Sek.'],SEC_WORD=['Seconden','Seconds','Sekunden'],SECS=[10,15,20,30,45,60,75,90,120];
// On time: an exercise you hold, or one the schema itself puts in seconds (sec:true).
const onTime=e=>isTimed(e.slug)||e.sec===true;
// "8–12" or, for an exercise you hold, "20–30 sec".
const repsOf=(e,lang=0)=>(e.reps.min===e.reps.max?String(e.reps.min):e.reps.min+'–'+e.reps.max)+(onTime(e)?SEC[lang]??SEC[0]:'');
// The planned reps of a set in the training overview, with "sec" for a hold (testronde 4: plank "4 × 20–30").
const repsLine=(planned,slug,lang=0)=>planned?.reps?repsOf({reps:planned.reps,slug,sec:planned.sec},lang):'—';
const perWeekText=(L,n)=>(n===1?F.perWeek1:F.perWeek)[L].replace('{n}',n);
 const FIELDS={training:['pain','goal','level','weekdays','days','place','minutes','likes','dislikes'],nutrition:['goal','meals','allergies','likes','dislikes','sex','age','height','weight','target']};
 const txt=v=>{const x=String(v??'').trim().slice(0,200);return x||null;};
 const fnum=(v,lo,hi)=>{const n=Number(v);return v!==''&&v!==null&&Number.isInteger(n)&&n>=lo&&n<=hi?n:null;};
 const kg=v=>{const n=Number(String(v??'').trim().replace(',','.'));return String(v??'').trim()!==''&&Number.isFinite(n)&&n>=30&&n<=300?Math.round(n*10)/10:null;};
 const formReady=(kind,a)=>{
  if(kind==='nutrition')return kg(a.weight)!==null;
  if(kind!=='training'||a.pain===false)return true;
  const j=a.injury||{};
  return a.pain===true&&!!String(j.area||'').trim()&&j.severe===false&&typeof j.seen==='boolean'&&j.consent===true;
 };
 // The member's chat message and the checked form for the server. extra: more answer lines for Youri AI that are no form
 // field (from the intake: health answers, after a birth, diet, the note for Youri; browsertest nepklanten 2026-12-22).
 function formOut(lang,kind,a,extra=[]){
  // Training days (Youri 2026-12-22): chosen weekdays, in week order, set the number of days.
  const wd=kind==='training'&&Array.isArray(a.weekdays)?DAYS.filter(d=>a.weekdays.includes(d)):[];
  const ritme=kind==='training'?DL()?.uit(a.ritme)||null:null,ans=kind==='training'
   ?{pain:a.pain===true,injury:a.pain===true?{area:String(a.injury.area).trim().slice(0,60),severe:false,seen:a.injury.seen===true,advice:(String(a.injury.advice??'').trim().slice(0,400))||null,consent:true}:null,goal:txt(a.goal),level:txt(a.level),days:fnum(a.days,1,7),place:txt(a.place),minutes:fnum(a.minutes,10,180),likes:txt(a.likes),dislikes:txt(a.dislikes),...(wd.length?{days:wd.length,weekdays:wd}:{})}
   :{goal:txt(a.goal),meals:fnum(a.meals,1,8),allergies:(String(a.allergies??'').trim().slice(0,300))||null,likes:txt(a.likes),dislikes:txt(a.dislikes),
     sex:['m','v'].includes(a.sex)?a.sex:null,age:fnum(a.age,18,120),height:fnum(a.height,100,250),weight:kg(a.weight),target:kg(a.target)};
  if(ritme)ans.ritme=ritme; // the day and the sleep rhythm (Youri 2026-12-27)
  const L=k=>F.lab[k][lang]??F.lab[k][0],un=F.unknown[lang],yn=F.yesNo[lang];
  const lines=FIELDS[kind].filter(k=>F.lab[k]).flatMap(k=>k==='weekdays'?(ans.weekdays?['- '+L('weekdays')+': '+ans.weekdays.map(d=>K.W.weekdaysLong[lang][DAYS.indexOf(d)]).join(', ')]:[]):k==='pain'
   ?['- '+L('pain')+': '+(ans.pain?yn[1].toLowerCase()+', '+ans.injury.area:yn[0].toLowerCase()),
     ...(ans.pain?['- '+L('seen')+': '+yn[ans.injury.seen?1:0].toLowerCase(),...(ans.injury.advice?['- '+L('advice')+': '+ans.injury.advice]:[])]:[])]
   :['- '+L(k)+': '+(ans[k]===null?un:(k==='weight'||k==='target'?kgText(ans[k],lang)+' kg':ans[k]+(k==='minutes'?' min':'')))]);
  if(ritme)lines.push('- '+DL().T.dayL[lang]+': '+DL().dagRegel(ritme,lang),'- '+DL().T.sleepL[lang]+': '+DL().slaapRegel(ritme,lang));
  const more=(Array.isArray(extra)?extra:[]).map(x=>String(x||'').trim()).filter(Boolean).map(x=>'- '+x.slice(0,400));
  return {text:[F.msgHead[kind][lang],...lines,...more,'',F.end[lang]].join('\n').slice(0,2000),form:{kind,answers:ans}};
 }
 const DAYS=['mon','tue','wed','thu','fri','sat','sun'];
 const CONSENT_TEXT='2026-12-27'; // version of the consent texts below (consentText, ptConsentText, sleepAsk)
 const DL=()=>root.FMZMemberDoelen||(typeof require==='function'?require('./doelen.js'):null);
 const names=()=>root.FMZOefNames||null;
 // Exercise name in the member's language (oefeningen_v1/naam.js); without it the English library name.
 const exName=(slug,lang)=>root.FMZOefNaam?root.FMZOefNaam.naam(slug,lang,slug):names()?.[slug]?.[0]||slug;
 const dayName=(c,d)=>K.W.weekdaysLong[c.lang][DAYS.indexOf(d)];
 const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
 async function call(c,op,input,{reload=false}={}){
  let r;try{r=await c.req(op,input);}catch{r=null;}
  if(r?.ok){c.d.coach=r;if(reload)await c.load(['member']);}
  // The credit counter on Vandaag and in Profiel follows what was just used (browsertest 2026-12-22: 18 vs 24 van 30).
  if(r?.ok&&(op==='coach_send'||op==='coach_answer'))c.load?.(['billing'])?.catch?.(()=>{});
  return r;
 }
 // An answer of Youri AI: short titles with a small piste slope under them, real lists, paragraphs (all as text).
 function aiBubble(c,text,cls='bubbel hij ai'){
  const {h}=c;
  return h('div',cls,...K.chatBlocks(text).map(b=>b.type==='h'?h('p','ai-kop',b.text)
   :b.type==='p'?h('p',null,b.text):h(b.type,null,...b.items.map(i=>h('li',null,i)))));
 }
 // Weekday chips (ma di wo do vr za zo): the member taps the days they train; the count follows.
 function weekdayChips(c,a){
  const {h}=c;a.weekdays||=[];
  return h('div','chips weekdagen',...DAYS.map((d,i)=>{const on=a.weekdays.includes(d);
   return h('button',{type:'button','aria-pressed':String(on),'aria-label':K.W.weekdaysLong[c.lang][i],on:{click:()=>{
    a.weekdays=on?a.weekdays.filter(x=>x!==d):DAYS.filter(x=>x===d||a.weekdays.includes(x));a.days=a.weekdays.length||null;c.rerender();}}},K.W.weekdays[c.lang][i]);}));
 }
 // The form card in the chat. Prefilled with what the member answered last time.
 function formCard(c,mem,send){
  const {h}=c,co=c.d.coach,f=mem.form,L=c.lang,kind=f.kind;
  if(!f.a){const pr=(co.prefs||{})[kind]||{},pf=co.profile||{},ik=c.d.member?.intake||null,IN=root.FMZMemberIntake,M=IN?.COACH;
   // After the intake the chat form starts from those answers (browsertest nepklanten 2026-12-22): one story, not two.
   const fromIntake=kind==='training'&&ik&&M?{goal:M.goal[ik.goal]?.[L]||null,level:M.level[ik.level]?.[L]||null,days:ik.days||null,weekdays:[...(ik.weekdays||[])],place:M.place[ik.place]?.[L]||null,minutes:ik.minutes||null}:{};
   f.a=kind==='training'?{pain:null,goal:pr.goal||fromIntake.goal||null,level:pr.level||fromIntake.level||null,days:pr.days||fromIntake.days||null,weekdays:[...(pr.weekdays||fromIntake.weekdays||[])],place:pr.place||fromIntake.place||null,
    minutes:pr.minutes||fromIntake.minutes||null,likes:pr.likes||'',dislikes:pr.dislikes||'',ritme:DL().start(c.d.member?.ritme)}
    :{goal:pr.goal||null,meals:pr.meals||null,allergies:(pf.excluded||[]).join(', '),likes:pr.likes||'',dislikes:pr.dislikes||'',sex:pf.sex||null,age:pf.age??'',height:pf.height??'',
     weight:(c.d.member?.body||[]).filter(b=>b.weight!==null).at(-1)?.weight??'',target:pf.target??''};}
  const a=f.a,box=h('section',{class:'kaart vraagkaart','aria-label':F.title[kind][L]});
  const q=(label,...rest)=>h('div','vraag',h('p','vraag-kop',label),...rest);
  const pick=(key,opts,vals=opts)=>h('div','chips',...opts.map((o,i)=>{const on=a[key]===vals[i];
   return h('button',{type:'button','aria-pressed':String(on),on:{click:()=>{a[key]=on?null:vals[i];c.rerender();}}},String(o));}));
  const field=(key,label,{type='text',max=200,mode}={})=>h('label',{class:'veldlabel'},label,
   h('input',{class:'veld',type,maxlength:String(max),inputmode:mode||null,placeholder:type==='text'?F.typeHint[L]:'',value:a[key]??'',on:{input:ev=>{a[key]=ev.target.value;}}}));
  box.append(h('div','vraagkaart-kop',h('h3',null,F.title[kind][L]),
   h('button',{type:'button',class:'link','aria-label':F.close[L],on:{click:()=>{mem.form=null;c.rerender();}}},'✕')),h('p','label',F.intro[L]));
  if(kind==='training'){
   box.append(q(F.pain[L],pick('pain',F.yesNo[L],[false,true])));
   if(a.pain===true){
    const j=a.injury||(a.injury={area:null,severe:null,seen:null,advice:'',consent:false});
    const jpick=(key,opts,vals=opts)=>h('div','chips',...opts.map((o,i)=>{const on=j[key]===vals[i];
     return h('button',{type:'button','aria-pressed':String(on),on:{click:()=>{j[key]=on?null:vals[i];c.rerender();}}},String(o));}));
    const known=F.injAreas[L].includes(j.area);
    box.append(q(F.injArea[L],jpick('area',F.injAreas[L]),
     h('input',{class:'veld',type:'text',maxlength:'60',placeholder:F.injOther[L],value:known?'':j.area||'',style:'margin-top:8px',on:{input:ev=>{j.area=ev.target.value;}}})));
    box.append(q(F.injSevere[L],jpick('severe',F.injSevereOpts[L],[false,true])));
    if(j.severe===true){box.append(h('p','oef-let',F.painStop[L]));return box;}
    box.append(q(F.injSeen[L],jpick('seen',F.yesNo[L],[false,true])));
    if(j.seen===true)box.append(h('label',{class:'veldlabel'},F.injAdvice[L],h('textarea',{class:'veld',rows:'3',maxlength:'400',style:'height:auto;padding:10px 14px',on:{input:ev=>{j.advice=ev.target.value;}}},j.advice||'')));
    if(j.seen===false)box.append(h('p','oef-let',F.injNotSeen[L]));
    box.append(h('p',{class:'oef-let',role:'note',style:'border-left-color:var(--let)'},F.injLiab[L]));
    box.append(h('label',{class:'vinkrij',for:'cf-blessure',style:ROW},h('input',{type:'checkbox',id:'cf-blessure','aria-labelledby':'cf-blessure-tekst',checked:!!j.consent,on:{change:ev=>{j.consent=ev.target.checked;}}}),h('span',{id:'cf-blessure-tekst'},F.injConsent[L])));
   }
   box.append(q(F.goal[L],pick('goal',F.goalsT[L])),q(F.level[L],pick('level',F.levels[L])),q(F.weekdays[L],weekdayChips(c,a),a.weekdays?.length?h('p','label',perWeekText(L,a.weekdays.length)):null),
    q(F.place[L],pick('place',F.places[L])),q(F.minutes[L],pick('minutes',[15,20,30,45,60,90].map(x=>x+' min'),[15,20,30,45,60,90])),
    q(DL().T.dayQ[L],DL().dagKeuzes(c,a.ritme)),q(DL().T.sleepQ[L],...DL().slaapVelden(c,a.ritme,'cf-ritme')),
    field('likes',F.likesT[L]),field('dislikes',F.dislikesT[L]));
  }else{
   box.append(q(F.goal[L],pick('goal',F.goalsN[L])),q(F.meals[L],pick('meals',[3,4,5,6])),
    field('allergies',F.allergies[L],{max:300}),field('likes',F.likesN[L]),field('dislikes',F.dislikesN[L]));
   const pf=co.profile||{};
   if(!pf.sex||!pf.age||!pf.height)box.append(q(F.sex[L],pick('sex',F.sexes[L],['m','v'])),
    h('div',{class:'rijtje',style:'gap:10px'},field('age',F.age[L],{type:'number',max:3,mode:'numeric'}),field('height',F.height[L],{type:'number',max:3,mode:'numeric'})));
   box.append(field('weight',F.weight[L],{max:5,mode:'decimal'}),h('p','label',F.weightWhy[L]),
    field('target',F.target[L],{max:5,mode:'decimal'}),h('p','label',F.targetWhy[L]));
  }
  box.append(h('button',{type:'button',class:'knop vol',disabled:mem.busy,on:{click:()=>{
   if(!formReady(kind,a)){c.toast(kind==='nutrition'?F.weightFirst[L]:a.pain===true?F.injFirst[L]:F.painFirst[L],true);return;}
   if(kind==='training'&&!DL().uit(a.ritme)){c.toast(F.ritmeFirst[L],true);return;}
   const out=formOut(L,kind,a);mem.form=null;send(out.text,out.form);}}},c.icon('ster'),F.make[L]));
  return box;
 }
 // ---------- Chat ----------
 // The 4-weekly evaluation (Youri 2026-12-22).
 const evalReady=a=>Number.isInteger(a.feel)&&Number.isInteger(a.progress)&&Number.isInteger(a.wish);
 function evalOut(lang,a){
  const E=T.ev,note=String(a.note??'').trim().slice(0,400);
  return [E.head[lang],'- '+E.feelQ[lang]+': '+E.feel[lang][a.feel],'- '+E.progressQ[lang]+': '+E.progress[lang][a.progress],'- '+E.wishQ[lang]+': '+E.wish[lang][a.wish],
   ...(note?['- '+E.noteQ[lang].replace(/\s*\(.*\)\s*$/,'').replace(/\?$/,'')+': '+note]:[])].join('\n');
 }
 function evalCard(c,mem,send){
  const {h}=c,L=c.lang,E=T.ev,a=mem.ev||(mem.ev={feel:null,progress:null,wish:null,note:''});
  const pick=(key,opts)=>h('div','chips',...opts.map((o,i)=>h('button',{type:'button','aria-pressed':String(a[key]===i),on:{click:()=>{a[key]=i;c.rerender(true);}}},o)));
  return h('section',{class:'kaart vraagkaart evaluatie','aria-label':E.title[L]},
   h('h3',null,c.icon('ster'),' ',E.title[L]),h('p','label',E.intro[L]),
   h('div','vraag',h('p','vraag-kop',E.feelQ[L]+'?'),pick('feel',E.feel[L])),
   h('div','vraag',h('p','vraag-kop',E.progressQ[L]+'?'),pick('progress',E.progress[L])),
   h('div','vraag',h('p','vraag-kop',E.wishQ[L]+'?'),pick('wish',E.wish[L])),
   h('label',{class:'veldlabel'},E.noteQ[L],h('textarea',{class:'veld',rows:'2',maxlength:'400',style:'height:auto;padding:10px 14px',on:{input:ev=>{a.note=ev.target.value;}}},a.note)),
   h('div',{class:'rijtje',style:'gap:8px;margin-top:10px'},
    h('button',{type:'button',class:'knop vol',style:'flex:1',disabled:!evalReady(a),on:{click:()=>{const text=evalOut(L,a);mem.ev=null;send(text,null,true);}}},c.icon('stuur'),E.send[L]),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.evLater=true;c.rerender(true);}}},E.later[L])));
 }
 // Chat suggestions; with an active schema also "Pas mijn schema aan" (Youri 2026-12-22: a small change must be possible).
 function chipsFor(co,lang){const x=T.chips[lang]||T.chips[0];return co?.plans?.training||co?.plans?.nutrition?[x[0],x[1],(T.adjustChip[lang]||T.adjustChip[0]),...x.slice(2)]:x;}
 // Members who agreed before the text named sleep (2026-12-27) are asked once; without a yes no sleep data goes to Claude.
 const SLEEP_NO='fmz.slaap.nee';
 function sleepAsk(c){
  const {h}=c,co=c.d.coach,ls=()=>{try{return root.localStorage||null;}catch{return null;}};
  if(!co?.consent||String(co.consent.version||'')>='2026-12-27'||ls()?.getItem(SLEEP_NO)||c.mem('coach').sleepNo)return null;
  return h('section',{class:'kaart','aria-label':T.sleepAsk[c.lang]},h('p',null,T.sleepAsk[c.lang]),h('div','knoppen',
   h('button',{type:'button',class:'knop vol',on:{click:async ev=>{ev.currentTarget.disabled=true;const r=await call(c,'coach_consent',{consent:true,photos:co.consent.photos===true,version:CONSENT_TEXT});if(!r?.ok)c.toast(t(c,'fail'),true);c.rerender();}}},T.sleepYes[c.lang]),
   h('button',{type:'button',class:'knop rand',on:{click:()=>{c.mem('coach').sleepNo=true;try{ls()?.setItem(SLEEP_NO,'1');}catch{}c.rerender();}}},T.sleepNo[c.lang])));
 }
 function adviceWaiting(co){
  const a=co.chat.at(-1),q=co.chat.at(-2);
  if(a?.from!=='ai'||q?.from!=='lid'||co.proposals.some(p=>p.status==='open'||(Number.isFinite(p.at)&&Number.isFinite(q.at)&&p.at>q.at)))return false;
  if(!/\?\s*$/.test(String(a.text).trim()))return false; // only when Youri AI asks whether it sounds good
  return Object.values(F.msgHead).some(l=>l.some(x=>String(q.text).startsWith(x)));
 }
 function chat(c,{head,typ}){
  const {h}=c,co=c.d.coach,mem=c.mem('coach');
  if(!co.consent)return {head,main:[consentCard(c)],nav:true};
  const log=h('div',{class:'gesprek','aria-live':'polite'});
  log.append(h('div','bubbel hij',t(c,'hello').replace('{name}',c.firstName?' '+c.firstName:'')));
  let lastDay=null;
  for(const m of co.chat){const dd=K.amsDay(m.at);if(dd!==lastDay){lastDay=dd;log.append(h('span','dag',dd===K.amsDay(Date.now())?K.W.today[c.lang]:K.dateText(dd,c.lang,{weekday:false})));}
   log.append(m.from==='lid'?aiBubble(c,m.text,'bubbel ik lid'):aiBubble(c,m.text));
   if(m.from!=='lid'){const me=root.FMZMemberMelden?.part(c,{bron:'chat',key:m.id,tekst:m.text});if(me)log.append(me);}}
  const sa=sleepAsk(c);if(sa)log.append(sa);
  for(const p of co.proposals)log.append(card(c,p));
  if(mem.form&&!mem.busy)log.append(formCard(c,mem,(x,f)=>send(x,f)));
  else if(co.check&&!mem.busy&&!mem.evLater)log.append(evalCard(c,mem,(x,f,k)=>send(x,f,k)));
  // After the form Youri AI gives advice first; one tap says it sounds good (Youri 2026-12-22).
  if(!mem.busy&&adviceWaiting(co))log.append(h('div',{class:'snel-antwoord'},
   h('button',{type:'button',class:'knop vol',on:{click:()=>send(t(c,'agreeAdvice'))}},c.icon('vink'),t(c,'agreeAdvice')),
   h('p',{class:'label','data-agree-cost':''},t(c,'agreeCost')))); // the cost before the tap (browsertest 2026-12-22)
  if(mem.busy)log.append(h('div','bubbel hij',t(c,'thinking')));
  if(co.credit&&!co.credit.ok&&co.credit.code==='ai_credit_empty')log.append(h('div','bubbel hij',t(c,'empty')));
  const send=async(text,form,check)=>{
   text=String(text||'').trim();if(!text||mem.busy)return;
   mem.popup=null;mem.done=null; // typing on: a pop-up never hides the question (browsertest nepklanten 2026-12-22)
   const before=new Set(co.proposals.map(p=>p.id));
   mem.busy=true;mem.draft='';co.chat=[...co.chat,{id:'tmp',from:'lid',text,at:Date.now()}];c.rerender(true);
   const r=await call(c,'coach_send',{text,language:['nl','en','de'][c.lang],...(form?{form}:check?{check:true}:{})});
   if(r?.ok&&r.form){const IN=root.FMZMemberIntake; // Youri AI asks for the question form: show it (training without intake: the intake first)
    if(r.form==='training'&&IN?.forAi?.(c)&&!IN.done?.(c)&&!IN.isPt?.(c)){mem.busy=false;IN.restart(c);return;}mem.form={kind:r.form};}
   const fresh=r?.ok?(r.proposals||[]).find(p=>p.status==='open'&&!['tracker','goals'].includes(p.kind)&&!before.has(p.id)):null;
   if(fresh)mem.popup=fresh.id; // a new schema: show it in a pop-up
   if(r?.code==='pain_refer')c.toast(F.painStop[c.lang],true);
   if(r?.ok&&r.gift)globalThis.FMZMemberGift?.trigger(); // Youri's gift started on this answer: pop-up
   if(!r?.ok){co.chat=co.chat.filter(m=>m.id!=='tmp');if(r?.code==='ai_credit_empty'){co.credit={ok:false,code:'ai_credit_empty'};globalThis.FMZMemberGift?.empty();}else c.toast(failText(c,r?.code),true);}
   mem.busy=false;c.rerender(true);
  };
  const tools=h('div',{class:'rijtje',style:'justify-content:space-between;margin:0 0 6px;flex-wrap:wrap;gap:6px'},
   h('a',{class:'pil',href:K.href('schemas')},c.icon('dumbbell'),t(c,'mySchemas')),
   h('span','label',leftText(c)),
   co.chat.length?h('button',{type:'button',class:'link',on:{click:async()=>{if(!root.confirm||root.confirm(t(c,'clearAsk'))){await call(c,'coach_clear',{});c.rerender();}}}},t(c,'clear')):null);
  // The first two chips open the question form right away (free); "Pas mijn schema aan" puts a start in the text box; the others are questions.
  const sugg=h('div','suggesties',...chipsFor(co,c.lang).map((x,i)=>h('button',{type:'button',on:{click:()=>{
   if(i<2)openForm(c,mem,i===0?'training':'nutrition');
   else if(x===T.adjustChip[c.lang]){mem.draft=T.changeDraft[c.lang];c.rerender(true);
    setTimeout(()=>{const ta=root.document?.querySelector('textarea');if(ta){ta.focus();ta.setSelectionRange?.(ta.value.length,ta.value.length);}},50);}
   else send(x);}}},x)));
  const pop=mem.done?donePopup(c,mem.done):mem.popup&&!mem.busy?(p=>p?schemaPopup(c,p):null)(co.proposals.find(p=>p.id===mem.popup&&p.status==='open')):null;
  if(pop)onceShown(mem);
  return {head,main:[tools,log,pop],footer:[sugg,typ(c,mem,send,t(c,'note'))],nav:true,scrollEnd:true};
 }
 // A pop-up is shown once (browsertest nepklanten 2026-12-22: "Je schema staat klaar" came back at every visit of the chat):
 // leaving the chat forgets it. The proposal itself stays in the chat as a card.
 function onceShown(mem){
  if(mem.popWatch||!root.addEventListener)return;mem.popWatch=true;
  const off=()=>{mem.popup=null;mem.done=null;mem.popWatch=false;root.removeEventListener('hashchange',off);};
  root.addEventListener('hashchange',off);
 }
 // The question form in the chat (browsertest nepklanten 2026-12-22, Sophie made two schemas in two ways): a Youri AI member who
 // did not do the intake does that first (with the health questions); with a current schema a new one replaces it, so ask first.
 function openForm(c,mem,kind){
  const IN=root.FMZMemberIntake;
  if(kind==='training'&&IN&&IN.forAi?.(c)&&!IN.done?.(c)&&!IN.isPt?.(c)){IN.restart(c);return;}
  if(c.d.coach?.plans?.[kind]&&root.confirm&&!root.confirm(T.replaceAsk[kind][c.lang]??T.replaceAsk[kind][0]))return;
  mem.form={kind};c.rerender(true);
 }
 const PRIVACY='https://www.fitmetzorge.com/privacy.html';
 // Testronde 3 (toegankelijkheid): box and text side by side in one real label, whatever other CSS does with labels.
 const ROW='display:flex;flex-direction:row;align-items:flex-start;gap:12px';
 function consentCard(c){
  const {h}=c,mem=c.mem('coachConsent');
  const main=h('input',{type:'checkbox',id:'cc-main','aria-labelledby':'cc-main-tekst',checked:!!mem.main,on:{change:ev=>{mem.main=ev.target.checked;btn.disabled=!mem.main;}}});
  const photos=h('input',{type:'checkbox',id:'cc-photos','aria-labelledby':'cc-photos-tekst',checked:!!mem.photos,on:{change:ev=>{mem.photos=ev.target.checked;}}});
  const btn=h('button',{type:'button',class:'knop vol',disabled:!mem.main,on:{click:async()=>{btn.disabled=true;
   const r=await call(c,'coach_consent',{consent:true,photos:!!mem.photos,version:CONSENT_TEXT});if(!r?.ok){btn.disabled=false;c.toast(t(c,'fail'),true);}c.rerender();}}},c.icon('ster'),t(c,'agree'));
  return h('div',{class:'gesprek'},h('section','kaart',h('h2',{style:'font-size:20px;margin:0 0 8px'},t(c,'consentTitle')),h('p',null,t(c,'consentText')),
   h('label',{class:'vinkrij',for:'cc-main',style:ROW},main,h('span',{id:'cc-main-tekst'},t(c,'consentMain'))),
   h('label',{class:'vinkrij',for:'cc-photos',style:ROW},photos,h('span',{id:'cc-photos-tekst'},t(c,'consentPhotos'))),
   h('p','label',t(c,'consentVoice')),h('p',null,h('a',{href:PRIVACY,target:'_blank',rel:'noopener'},t(c,'privacyLink'))),btn,
   h('button',{type:'button',class:'link',style:'margin-top:8px',on:{click:()=>{c.mem('ai').classic=true;c.rerender();}}},t(c,'notNow'))));
 }
 // PT client: consent for Youri's assistant, shown above the chat with Youri until answered (or "not now" this session).
 function ptConsentCard(c){
  const {h}=c,mem=c.mem('coachConsent');
  if(c.d.coach?.consent||mem.ptLater||!c.d.coach)return null;
  const main=h('input',{type:'checkbox',id:'pc-main','aria-labelledby':'pc-main-tekst',checked:!!mem.main,on:{change:ev=>{mem.main=ev.target.checked;btn.disabled=!mem.main;}}});
  const btn=h('button',{type:'button',class:'knop vol',disabled:!mem.main,on:{click:async()=>{btn.disabled=true;
   const r=await call(c,'coach_consent',{consent:true,photos:false,version:CONSENT_TEXT});if(!r?.ok){btn.disabled=false;c.toast(t(c,'fail'),true);}c.rerender();}}},t(c,'ptAgree'));
  return h('section','kaart',h('h2',{style:'font-size:18px;margin:0 0 8px'},t(c,'ptConsentTitle')),h('p',null,t(c,'ptConsentText')),
   h('label',{class:'vinkrij',for:'pc-main',style:ROW},main,h('span',{id:'pc-main-tekst'},t(c,'consentMain'))),h('p',null,h('a',{href:PRIVACY,target:'_blank',rel:'noopener'},t(c,'privacyLink'))),btn,
   h('button',{type:'button',class:'link',style:'margin-top:8px',on:{click:()=>{mem.ptLater=true;c.rerender();}}},t(c,'notNow')));
 }
 // "Your previous plan stays" only when there is one (browsertest 2026-12-22).
 const whereText=(L,where,hasPrev)=>{const s=T.popWhere[where][L]??T.popWhere[where][0];return hasPrev?s:s.replace(/ (Je vorige schema blijft bewaard bij Mijn schema's|Your previous plan stays under My plans|Dein vorheriger Plan bleibt unter Meine Pläne)\./,'');};
 function planLines(c,p){
  // Loose training days: named after what they train, like the Training screen.
  const los=c.d?.member?.losseDagen===true,naam=(d,i)=>los&&K.workoutFocus(d.exercises.map(e=>({exercise:e.slug})),c.lang)||(los?T.training?.[c.lang]||'Training':'')+' '+(i+1);
  if(p.days)return p.days.map((d,i)=>(los?naam(d,i):dayName(c,d.day))+': '+d.exercises.map(e=>exName(e.slug,c.lang)+' '+e.sets+'×'+repsOf(e,c.lang)).join(', '));
  return [p.kcal+' kcal'].concat(p.meals.map(m=>m.moment+' '+m.name+': '+m.items.map(i=>i.name+' '+Math.round(i.grams)+' g').join(', ')));
 }
 // Yes or no to a proposal. After a yes to a schema the member is told where it now is.
 async function answerProposal(c,p,yes){
  const mem=c.mem('coachCard'),cm=c.mem('coach');
  if(mem[p.id])return;mem[p.id]='busy';c.rerender();
  const r=await call(c,'coach_answer',{id:p.id,yes,language:['nl','en','de'][c.lang]},{reload:yes});
  delete mem[p.id];cm.popup=null;
  if(!r?.ok)c.toast(r?.code==='limit_reached'?t(c,'limit'):r?.code==='plan_invalid'?t(c,'invalid'):t(c,'fail'),true);
  else if(yes&&p.kind==='goals'&&!r.proposals?.some(x=>x.id===p.id))c.toast(T.goalsOn[c.lang]);
  else if(r.placed)cm.done={kind:r.placed,waiting:!!r.proposals?.some(x=>x.id===p.id&&x.status==='waiting')};
  c.rerender(true);
 }
 // The pop-up with the new schema: use it, change something, or look later.
 // The new schema as a clear screen: blue head, a card per day (pictures of the exercises) or per meal, buttons fixed at the bottom (Youri 2026-12-22).
 // PT-assistent: an adjustment Youri accepted for his PT client is his proposal (data.van 'youri').
 const fromLabel=(p,L)=>(p?.data?.van==='youri'?T.spFromYouri:T.spFrom)[L];
 const why0=(p,L)=>p.data.texts?.[['nl','en','de'][L]]||p.data.explanation||'';
 function schemaPopup(c,p){
  const {h}=c,mem=c.mem('coachCard'),cm=c.mem('coach'),L=c.lang,where=p.kind.includes('training')?'training':'nutrition',plan=p.data.plan||{};
  const close=()=>{cm.popup=null;c.rerender(true);};
  const O=root.FMZMemberOefening,reps=e=>repsOf(e,L);
  const facts=plan.days?[plan.days.length+' '+T.spDays[L],Math.round(plan.days.reduce((a,d)=>a+d.exercises.length,0)/plan.days.length)+' '+T.spPerDay[L]]
   :plan.meals?[plan.kcal+' kcal',plan.meals.length+' '+T.spMeals[L]]:[];
  const body=[];
  const why=why0(p,L); // bijsturen-voorstellen hebben hun uitleg in nl/en/de
  if(why)body.push(h('section','sp-blok',h('h3',null,T.spWhy[L]),h('p',null,why)));
  if(plan.cardio)body.push(h('section','sp-blok cardio-blok',h('h3',null,c.icon('vuur'),' Cardio'),h('p',null,plan.cardio)));
  for(const d of plan.days||[]){
   const focus=K.workoutFocus(d.exercises.map(e=>({exercise:e.slug})),L);
   body.push(h('section','sp-dag',h('div','sp-dagkop',h('h3',null,dayName(c,d.day)),focus?h('span','pil',focus):null),
    ...d.exercises.map(e=>{const st=O?.still?O.still(e.slug):null;
     return h('div','sp-oef',st?c.svg(st.markup,{viewBox:st.viewBox,'aria-hidden':'true',class:'sp-plaatje'}):h('span','sp-plaatje'),
      h('span','t',h('b',null,exName(e.slug,L)),h('span',null,e.sets+' × '+reps(e)+' · '+e.rest+' s '+T.spRest[L])));})));
  }
  for(const m of plan.meals||[]){
   const kc=Math.round(m.items.reduce((a,i)=>a+(i.kcal||0),0));
   body.push(h('section','sp-dag',h('div','sp-dagkop',h('h3',null,m.moment+' · '+m.name),h('span','pil',kc+' kcal')),
    ...m.items.map(i=>h('div','sp-item',h('span',null,i.name),h('span','label',Math.round(i.grams)+' g · '+Math.round(i.kcal)+' kcal')))));
  }
  // The daily goals that go on together with this schema (Youri 2026-12-27).
  if(p.data.doelen&&DL())body.splice(plan.cardio?(why?2:1):(why?1:0),0,h('section','sp-blok',h('h3',null,DL().T.title[L]),DL().lijst(c,p.data.doelen),h('p',{class:'label',style:'margin-top:8px'},DL().T.doctor[L])));
  if(p.data.warning==='low_kcal')body.push(h('p',{class:'oef-let',role:'note',style:'border-left-color:var(--let)'},t(c,'lowKcal')));
  if(p.data.injury)body.push(h('p',{class:'oef-let',role:'note'},F.injCard[c.lang].replace('{a}',p.data.injury)));
  body.push(h('p',{class:'sp-waar'},whereText(L,where,!!c.d?.coach?.plans?.[where])));
  return h('div',{class:'sp-scherm',role:'dialog','aria-modal':'true','aria-labelledby':'sp-titel'},
   h('div','sp-kop',
    h('div','sp-bovenrij',h('span','sp-van',c.icon('ster'),' ',fromLabel(p,L)),h('button',{type:'button',class:'sp-sluit','aria-label':T.popLater[L],on:{click:close}},c.icon('kruis'))),
    h('h2',{id:'sp-titel'},T.popTitle[p.kind][L]),
    plan.name?h('p','sp-naam',plan.name):null,
    facts.length?h('div','sp-feiten',...facts.map(f=>h('span',null,f))):null),
   h('div','sp-inhoud',...body),
   h('div','sp-voet',
    h('button',{type:'button',class:'knop vol',disabled:mem[p.id]==='busy',on:{click:()=>answerProposal(c,p,true)}},c.icon('vink'),t(c,'use')),
    h('div','sp-voetrij',
     h('button',{type:'button',class:'knop rand',on:{click:()=>{cm.popup=null;cm.draft=T.changeDraft[L];c.rerender(true);
      setTimeout(()=>{const ta=root.document?.querySelector('textarea');if(ta){ta.focus();ta.setSelectionRange?.(ta.value.length,ta.value.length);}},50);}}},T.popChange[L]),
     h('button',{type:'button',class:'knop rand',on:{click:close}},T.spLater[L]))));
 }
 // The "ready" note never blocks the chat's text box below it (browsertest nepklanten 2026-12-22): taps go through the dimmed part.
 const FREE='pointer-events:none';
 function donePopup(c,{kind,waiting}){
  const {h}=c,cm=c.mem('coach'),L=c.lang,close=go=>{cm.done=null;if(go)kind==='training'?c.go('training'):c.go('voeding','schema');else c.rerender(true);};
  if(waiting)return h('div',{class:'rondleiding-scherm schema-pop',style:FREE},h('div',{class:'rondleiding welkom',role:'dialog','aria-modal':'false','aria-labelledby':'sd-titel',style:'pointer-events:auto'},
   h('h2',{id:'sd-titel'},T.waitTitle[L]),h('p',null,T.waitText[kind][L]),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>close(false)}},T.ok[L]))));
  return h('div',{class:'rondleiding-scherm schema-pop',style:FREE},h('div',{class:'rondleiding welkom',role:'dialog','aria-modal':'false','aria-labelledby':'sd-titel',style:'pointer-events:auto'},
   h('h2',{id:'sd-titel'},c.icon('ster'),' ',T.doneTitle[L]),h('p',null,T.doneText[kind][L]),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>close(true)}},T.doneGo[kind][L]),
    h('button',{type:'button',class:'knop rand',on:{click:()=>close(false)}},T.doneStay[L]))));
 }
 function card(c,p){
  const {h}=c,mem=c.mem('coachCard');
  let lines;
  if(p.kind==='tracker'){const dd=K.dateText(p.data.day,c.lang,{weekday:false});lines=[t(c,p.data.kind,{v:p.data.value,d:dd})];}
  else if(p.kind==='goals')lines=DL().regels(p.data.doelen,c.lang,p.data.van).map(([,a,b])=>a+': '+b);
  else lines=[...planLines(c,p.data.plan).slice(0,p.data.doelen?7:9),...(p.data.doelen&&DL()?[DL().T.title[c.lang]+': '+DL().kort(p.data.doelen,c.lang)]:[])];
  const answer=yes=>answerProposal(c,p,yes);
  return h('div','voorstel',h('p','label',c.icon('ster'),T.kinds[p.kind][c.lang]+(p.data?.van==='youri'?' · '+T.spFromYouri[c.lang]:'')),
   p.data.plan?h('p',{style:'font-weight:600;margin-top:4px'},p.data.plan.name):null,
   why0(p,c.lang)?h('p',{style:'margin-top:4px'},why0(p,c.lang)):null,
   h('ul',null,...lines.slice(0,9).map(l=>h('li',null,l))),
   !['tracker','goals'].includes(p.kind)&&p.status==='open'?h('button',{type:'button',class:'link',style:'min-height:44px',on:{click:()=>{c.mem('coach').popup=p.id;c.rerender();}}},T.popOpen[c.lang]):null,
   // A firm cut always shows the app's own warning, whatever Claude wrote.
   p.data.warning==='low_kcal'?h('p',{class:'oef-let',role:'note',style:'border-left-color:var(--let)'},t(c,'lowKcal')):null,
    p.data.injury?h('p',{class:'oef-let',role:'note'},F.injCard[c.lang].replace('{a}',p.data.injury)):null,
   (k=>k&&globalThis.FMZMemberUitleg?globalThis.FMZMemberUitleg.link(c,k,{auto:true}):null)(p.kind==='goals'?null:globalThis.FMZMemberUitleg?.forProposal(p)), // lichte week / zwaarder: uitleg
   p.status==='waiting'?h('p','label',t(c,'waiting'))
   :h('div','knoppen',h('button',{type:'button',class:'knop vol',disabled:mem[p.id]==='busy',on:{click:()=>answer(true)}},t(c,'use')),
     h('button',{type:'button',class:'knop rand',disabled:mem[p.id]==='busy',on:{click:()=>answer(false)}},t(c,'no'))),
   p.kind!=='tracker'?root.FMZMemberMelden?.part(c,{bron:'voorstel',key:p.id,tekst:[p.data.plan?.name,why0(p,c.lang),...lines].filter(Boolean).join('\n')}):null);
 }

 // Testronde 4: during the trial no "new schemas this month" counter but the actions for the whole trial.
 function leftText(c){
  const co=c.d.coach,ac=c.d.billing?.aiCredit,a=ac?.access&&Number.isFinite(ac.total)?Math.max(0,ac.total):null;
  if(ac?.period==='trial'&&a!==null)return t(c,'leftTrial',{a,all:ac.monthly});
  return t(c,'left',{t:co.left.training,n:co.left.nutrition})+(a!==null?' · '+t(c,'credit',{a}):'');
 }
 // ---------- Mijn schema's ----------
 function schemas(c,{kop}){
  const {h}=c,co=c.d.coach,mem=c.mem('schemas');
  // Testronde 4: changes that are not saved yet do not disappear without a word: Terug asks first (editor: leaveBox).
  if(mem.edit&&mem.edit.orig===undefined)mem.edit.orig=JSON.stringify(mem.edit.plan);
  const onBack=mem.edit?ev=>{if(dirty(mem.edit)){ev.preventDefault();mem.leave='back';c.rerender();}else{mem.edit=null;mem.leave=null;}}:undefined;
  const out=[kop(c,{title:t(c,'mySchemas'),sub:co?leftText(c):'',back:K.href('training'),onBack})];
  const wrap=h('div','wrap');out.push(wrap);
  if(!co){wrap.append(h('p','leeg',K.W.loading?.[c.lang]||'…'));return out;}
  if(mem.edit)return [...out.slice(0,1),editor(c,mem)];
  for(const kind of ['training','nutrition']){
   const p=co.plans[kind];
   wrap.append(h('section','kaart',h('h2',{style:'font-size:20px;margin:0 0 6px'},t(c,kind)),
    p?[h('p',{style:'font-weight:600'},p.name),h('p','label',T.src[p.source][c.lang]),h('ul',{style:'margin:6px 0 10px;padding-left:18px'},...planLines(c,p).slice(0,8).map(l=>h('li',null,l))),
      h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>{mem.edit={kind,plan:structuredClone(p)};c.rerender();}}},t(c,'edit')),
       h('button',{type:'button',class:'knop rand',on:{click:async()=>{if(root.confirm&&!root.confirm(t(c,'stopAsk')))return;const r=await call(c,'coach_own_stop',{kind},{reload:true});if(!r?.ok)c.toast(t(c,'fail'),true);c.rerender();}}},t(c,'stop')))]
     :[h('p',null,t(c,'followYouri')),h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:()=>{mem.edit={kind,plan:blank(c,kind)};c.rerender();}}},t(c,'makeOwn')),
       co.available?h('button',{type:'button',class:'knop rand',on:{click:()=>{c.mem('coach').form={kind};c.go('ai');}}},t(c,'askAi')):null)]));
  }
  wrap.append(profileCard(c),consentStatus(c));
  return out;
 }
 const blank=(c,kind)=>kind==='training'?{name:t(c,'makeOwn'),days:[{day:'mon',exercises:[]},{day:'thu',exercises:[]}]}
  :{name:t(c,'makeOwn'),kcal:2000,meals:[{name:'Ontbijt',moment:'08:00',items:[]}]};
 function num(v,min,max,int=true){const n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=min&&n<=max&&(!int||Number.isInteger(n))?n:null;}
 // Separate screen to choose an exercise, with the picture of its animation (Youri 2026-12-22).
 const picker=(c,mem,d)=>kiezer(c,{pk:mem.pick,title:t(c,'add')+' · '+dayName(c,mem.pick.day),close:()=>{mem.pick=null;c.rerender();},
  pick:x=>{d.exercises.push({slug:x.slug,sets:3,reps:{min:8,max:12},rest:60,load:null});mem.pick=null;c.toast(t(c,'pickAdded').replace('{n}',x.name));c.rerender();}});
 // Also used by member_v1/los.js (an exercise for one day, without a schema).
 function kiezer(c,{pk,title,close,pick}){
  const {h}=c,O=root.FMZMemberOefening,L=c.lang;
  const list=O?O.pickList(pk.q,pk.g,L):[];
  const field=h('input',{class:'veld',type:'search',placeholder:t(c,'search'),value:pk.q,'aria-label':t(c,'search'),enterkeyhint:'search',
   on:{input:ev=>{pk.q=ev.target.value;pk.n=30;pk.focus=true;c.rerender();}}});
  if(pk.focus)setTimeout(()=>{try{field.focus();field.setSelectionRange(pk.q.length,pk.q.length);}catch{}},0);
  const chip=(key,label)=>h('button',{type:'button','aria-pressed':String((pk.g||null)===key),on:{click:()=>{pk.g=key;pk.n=30;pk.focus=false;c.rerender();}}},label);
  return h('div',{class:'oefkiezer',role:'dialog','aria-modal':'true','aria-labelledby':'ok-titel'},
   h('div','oefkiezer-kop',
    h('button',{type:'button',class:'link terug',on:{click:close}},c.icon('terug'),t(c,'pickBack')),
    h('h2',{id:'ok-titel'},title),field,
    h('div','chips oefkiezer-filter',chip(null,t(c,'pickAll')),...(O?O.GROUPS:[]).map(g=>chip(g.key,g.t[L])))),
   h('div','oefkiezer-lijst',
    ...list.slice(0,pk.n).map(x=>{const st=O.still(x.slug);
     return h('button',{type:'button',class:'oefkeus',on:{click:()=>pick(x)}},
      st?c.svg(st.markup,{viewBox:st.viewBox,'aria-hidden':'true',class:'oefkeus-plaatje'}):h('span','oefkeus-plaatje'),
      h('span','t',h('b',null,x.name),h('span',null,x.gearText)),h('span','plus',c.icon('plus')));}),
    list.length>pk.n?h('button',{type:'button',class:'knop rand',on:{click:()=>{pk.n+=30;pk.focus=false;c.rerender();}}},t(c,'pickMore')):null,
    list.length?null:h('p','leeg',t(c,'pickNone'))));
 }
 const dirty=e=>!!e&&e.orig!==undefined&&JSON.stringify(e.plan)!==e.orig;
 // Asked when the member leaves the editor with changes (Terug: mem.leave 'back', Annuleren: 'cancel').
 function leaveBox(c,mem,save){
  const {h}=c,back=mem.leave==='back';
  return h('div',{class:'kaart weinig-sets',role:'alertdialog','aria-labelledby':'schema-weg'},
   h('p',{id:'schema-weg',style:'font-weight:700;margin:0 0 10px'},t(c,'leaveQ')),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:save}},t(c,'save')),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.edit=null;mem.leave=null;if(back)c.go('training');else c.rerender();}}},t(c,'leaveNo')),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.leave=null;c.rerender();}}},t(c,'leaveStay'))));
 }
 function editor(c,mem){
  const {h}=c,e=mem.edit,p=e.plan;
  if(mem.pick&&e.kind==='training'){const d=p.days.find(x=>x.day===mem.pick.day);if(d)return picker(c,mem,d);mem.pick=null;}
  const box=h('div','wrap');
  if(mem.leave==='back')box.append(leaveBox(c,mem,ev=>save(ev)));
  box.append(h('label',{class:'veldlabel'},t(c,'name'),h('input',{class:'veld',type:'text',maxlength:'80',value:p.name,on:{input:ev=>{p.name=ev.target.value;}}})));
  if(e.kind==='training'){
   box.append(h('p','label',t(c,'days')),h('div','chips',...DAYS.map(d=>{const on=p.days.some(x=>x.day===d);
    return h('button',{type:'button','aria-pressed':String(on),on:{click:()=>{if(on)p.days=p.days.filter(x=>x.day!==d);else{p.days.push({day:d,exercises:[]});p.days.sort((a,b)=>DAYS.indexOf(a.day)-DAYS.indexOf(b.day));}c.rerender();}}},K.W.weekdaysLong[c.lang][DAYS.indexOf(d)].slice(0,2));})));
   for(const d of p.days){
    const sec=h('section','kaart',h('h3',{style:'margin:0 0 6px'},dayName(c,d.day)),
     h('button',{type:'button',class:'knop vol oef-toevoegen',on:{click:()=>{mem.pick={day:d.day,q:'',g:null,n:30};c.rerender();}}},c.icon('plus'),t(c,'add')));
    d.exercises.forEach((x,i)=>{
     // A value from Youri AI outside the list (4 or 7 reps, 75 s rest) is added to the list, so it shows and stays (testklanten 2026-12-22).
     const sel=(vals,cur,set)=>{const list=[...new Set([...vals,cur])].filter(v=>Number.isFinite(v)).sort((a,b)=>a-b);
      const s=h('select',{class:'veld klein',on:{change:ev=>set(Number(ev.target.value))}},...list.map(v=>h('option',{value:String(v)},String(v))));s.value=String(cur);return s;};
     const kg=h('input',{class:'veld klein',type:'text',inputmode:'decimal',maxlength:'9',value:x.load===null||x.load===undefined?'':String(x.load).replace('.',c.lang===1?'.':','),placeholder:'—',
      'aria-label':K.W.weight[c.lang]+' (kg) · '+exName(x.slug,c.lang),style:'width:80px',on:{input:ev=>{const v=String(ev.target.value).trim();if(v===''){x.load=null;return;}
       const n=K.kiloIn(v);if(n!==null&&n<=1000)x.load=n;}}});
     sec.append(h('div',{class:'oefrij',style:'display:grid;grid-template-columns:1fr;gap:6px;padding:8px 0;border-top:1px solid var(--lijn)'},
      h('b',null,exName(x.slug,c.lang)),
      h('div',{class:'rijtje',style:'gap:6px;flex-wrap:wrap'},
       h('label','label',t(c,'sets')+' ',sel([1,2,3,4,5,6],x.sets,v=>{x.sets=v;})),
       h('label','label',(onTime(x)?SEC_WORD[c.lang]:t(c,'reps'))+' ',sel(onTime(x)?SECS:[1,3,5,6,8,10,12,15,20,25,30],x.reps.min,v=>{x.reps.min=v;if(x.reps.max<v)x.reps.max=v;}),' – ',sel(onTime(x)?SECS:[1,3,5,6,8,10,12,15,20,25,30],x.reps.max,v=>{x.reps.max=v;if(x.reps.min>v)x.reps.min=v;})),
       h('label','label',t(c,'rest')+' ',sel([15,30,45,60,90,120,180,240,300],x.rest,v=>{x.rest=v;}),' s'),
       h('label','label',K.W.weight[c.lang]+' ',kg,' kg'),
       h('button',{type:'button',class:'link',on:{click:()=>{d.exercises.splice(i,1);c.rerender();}}},t(c,'remove')))));
    });
    box.append(sec);
   }
  }else{
   box.append(h('label',{class:'veldlabel'},t(c,'kcalDay'),h('input',{class:'veld',type:'number',inputmode:'numeric',value:String(p.kcal),on:{input:ev=>{p.kcal=Math.round(Number(ev.target.value)||0);}}})));
   p.meals.forEach((m,i)=>{
    const sec=h('section','kaart',h('div',{class:'rijtje',style:'gap:6px'},
     h('input',{class:'veld',type:'text',maxlength:'80',value:m.name,'aria-label':t(c,'meals'),on:{input:ev=>{m.name=ev.target.value;}}}),
     h('input',{class:'veld klein',type:'time',value:m.moment,'aria-label':'tijd',on:{input:ev=>{m.moment=ev.target.value;}}}),
     h('button',{type:'button',class:'link',on:{click:()=>{p.meals.splice(i,1);c.rerender();}}},t(c,'remove'))));
    m.items.forEach((it,j)=>sec.append(h('div',{class:'rijtje',style:'gap:6px;padding-top:6px;flex-wrap:wrap'},
     h('span',{style:'flex:1;min-width:120px'},it.name+' · '+Math.round(it.kcal)+' kcal'),
     // Grams can be changed (testklanten 2026-12-22); kcal and macros follow the new portion.
     h('label','label',h('input',{class:'veld klein',type:'number',inputmode:'numeric',min:'1',max:'2000',value:String(Math.round(it.grams)),style:'width:84px','aria-label':it.name+' · gram',
      on:{change:ev=>{const n=num(ev.target.value,1,2000);if(n===null||!(it.grams>0)){ev.target.value=String(Math.round(it.grams));return;}const f=n/it.grams,r1=v=>Math.round(v*f*10)/10;
       Object.assign(it,{grams:n,kcal:Math.round(it.kcal*f),protein:r1(it.protein),carbs:r1(it.carbs),fat:r1(it.fat)});c.rerender();}}}),' g'),
     h('button',{type:'button',class:'link',on:{click:()=>{m.items.splice(j,1);c.rerender();}}},t(c,'remove')))));
    const add=mem.add?.[i]||{};
    const fq=h('input',{class:'veld',type:'search',placeholder:t(c,'food'),value:add.q||'','aria-label':t(c,'addItem'),on:{input:ev=>{mem.add={...(mem.add||{}),[i]:{...add,q:ev.target.value}};mem.focus='m'+i;c.rerender();}}});
    sec.append(h('p',{class:'label',style:'margin-top:8px'},t(c,'addItem')),fq);
    if((add.q||'').trim().length>=2){
     const hits=K.searchFoods(add.q,c.d.member?.products).slice(0,6);
     sec.append(h('div',{class:'chips',style:'margin-top:6px'},...hits.map(f=>h('button',{type:'button',on:{click:()=>{
      m.items.push({name:String(f.name).slice(0,80),grams:100,kcal:Math.round(f.kcal),protein:Math.round(f.protein||0),carbs:Math.round(f.carbs||0),fat:Math.round(f.fat||0)});
      mem.add={...mem.add,[i]:{}};c.rerender();}}},f.name+' · 100 g'))));
    }
    box.append(sec);
    if(mem.focus==='m'+i)setTimeout(()=>{try{fq.focus();}catch{}},0);
   });
   box.append(h('button',{type:'button',class:'knop rand',on:{click:()=>{p.meals.push({name:t(c,'meals'),moment:'12:00',items:[]});c.rerender();}}},t(c,'addMeal')));
  }
  const save=async ev=>{
   // The explanation (and cardio) of the schema stay when the member changes it.
   const keep=k=>typeof p[k]==='string'&&p[k]?{[k]:p[k]}:{};
   const plan=e.kind==='training'?{name:p.name.trim()||t(c,'makeOwn'),days:p.days.filter(d=>d.exercises.length),...keep('about'),...keep('cardio')}
    :{name:p.name.trim()||t(c,'makeOwn'),kcal:p.kcal,meals:p.meals.filter(m=>m.items.length&&m.name.trim()&&/^\d\d:\d\d$/.test(m.moment)),...keep('about')};
   if(e.kind==='training'?!plan.days.length:!plan.meals.length)return c.toast(t(c,'needOne'),true);
   ev.currentTarget.disabled=true;
   const r=await call(c,'coach_own_save',{kind:e.kind,plan},{reload:true});
   if(r?.ok){const back=mem.leave==='back';mem.edit=null;mem.leave=null;mem.q=null;mem.add=null;c.toast(t(c,e.kind==='training'?'saved':'savedN'));if(back)return c.go('training');}else c.toast(r?.problems?.length?t(c,'fail')+' ('+r.problems.join(', ')+')':t(c,'fail'),true);
   c.rerender();
  };
  if(mem.leave==='cancel')box.append(leaveBox(c,mem,save));
  else box.append(h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:save}},t(c,'save')),
   h('button',{type:'button',class:'knop rand',on:{click:()=>{if(dirty(e)){mem.leave='cancel';}else{mem.edit=null;mem.leave=null;}c.rerender();}}},t(c,'cancel'))));
  return box;
 }
 function profileCard(c){
  const {h}=c,pr=c.d.coach.profile||{},mem=c.mem('coachProfile');
  const f=mem.f||(mem.f={sex:pr.sex||'',age:pr.age??'',height:pr.height??'',excluded:(pr.excluded||[]).join(', ')});
  const sex=h('select',{class:'veld',on:{change:ev=>{f.sex=ev.target.value;}}},h('option',{value:''},'—'),...['m','v','x'].map((v,i)=>h('option',{value:v},T.sexes[c.lang][i])));sex.value=f.sex;
  return h('section','kaart',h('h2',{style:'font-size:20px;margin:0 0 6px'},t(c,'profile')),
   h('label',{class:'veldlabel'},t(c,'sex'),sex),
   h('label',{class:'veldlabel'},t(c,'age'),h('input',{class:'veld',type:'number',inputmode:'numeric',value:String(f.age),on:{input:ev=>{f.age=ev.target.value;}}})),
   h('label',{class:'veldlabel'},t(c,'height'),h('input',{class:'veld',type:'number',inputmode:'numeric',value:String(f.height),on:{input:ev=>{f.height=ev.target.value;}}})),
   h('label',{class:'veldlabel'},t(c,'excluded'),h('input',{class:'veld',type:'text',maxlength:'400',value:f.excluded,on:{input:ev=>{f.excluded=ev.target.value;}}})),
   h('button',{type:'button',class:'knop rand',on:{click:async()=>{
    const r=await call(c,'coach_profile',{sex:f.sex||null,age:f.age===''?null:num(f.age,18,120),height:f.height===''?null:num(f.height,100,250),
     excluded:f.excluded.split(',').map(x=>x.trim()).filter(Boolean).slice(0,20).map(x=>x.slice(0,40))});
    if(r?.ok){mem.f=null;c.toast(t(c,'profileSaved'));}else c.toast(failText(c,r?.code),true);c.rerender();}}},t(c,'saveProfile')));
 }
 function consentStatus(c){
  const {h}=c,co=c.d.coach,on=!!co.consent,mem=c.mem('coachWithdraw');
  const link=h('p',null,h('a',{href:PRIVACY,target:'_blank',rel:'noopener'},t(c,'privacyLink')));
  if(on&&mem.ask)return h('section','kaart',h('h2',{style:'font-size:20px;margin:0 0 6px'},t(c,'privacy')),h('p',null,t(c,'withdrawSure')),
   h('div','knoppen',
    h('button',{type:'button',class:'knop vol',on:{click:async()=>{mem.ask=false;const r=await call(c,'coach_consent',{consent:false,photos:false});if(!r?.ok)c.toast(t(c,'fail'),true);c.rerender();}}},t(c,'withdrawYes')),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.ask=false;c.rerender();}}},t(c,'withdrawNo'))));
  return h('section','kaart',h('h2',{style:'font-size:20px;margin:0 0 6px'},t(c,'privacy')),h('p',null,t(c,on?'consentOn':'consentOff')),
   on?h('div','knoppen',
    h('button',{type:'button',class:'knop rand',on:{click:async()=>{await call(c,'coach_consent',{consent:true,photos:!co.consent.photos});c.rerender();}}},t(c,co.consent.photos?'photosOn':'photosOff')),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.ask=true;c.rerender();}}},t(c,'withdraw')))
   :h('a',{class:'knop vol',href:K.href('ai')},t(c,'agree')),link);
 }
 return Object.freeze({kiezer,MSG_HEAD:F.msgHead,CONSENT_TEXT,sleepAsk,PRIVACY,failText,repsLine,leftText,consentCard,isTimed,TIMED,repsOf,kgText,openForm,onceShown,perWeekText,T,whereText,ptConsentCard,fromLabel,weekdayChips,chipsFor,adviceWaiting,evalOut,evalReady,chat,schemas,card,planLines,formOut,formReady,donePopup,schemaPopup});
});
