'use strict';
// member_v1 screens: Vandaag, Training, Bezig (sets loggen), Voeding (+ zoeken/barcode),
// Herstel, Voortgang, Metingen, Profiel, Meldingen. Each screen is (c) => Node; c comes
// from FMZMember (ui.js). All writes go through c.act (plan data) or c.req (extensions).
(function(root,factory){const api=factory(root.FMZMemberKit||(typeof require==='function'?require('./kit.js'):null));if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberScreens=api;})(globalThis,K=>{
 const X={
  fixedDays:['Vaste trainingsdagen','Fixed training days','Feste Trainingstage'],
  fixedDaysOn:['Elke training staat op een vaste dag.','Every workout has its own day.','Jedes Training hat seinen festen Tag.'],
  fixedDaysOff:['Kies zelf welke training je wanneer doet. Bovenaan staat de training die het langst geleden is.','Choose which workout you do when. The one you did longest ago is at the top.','Wähle selbst, welches Training du wann machst. Oben steht das Training, das am längsten her ist.'],
  privacyDoc:['Privacyverklaring','Privacy statement','Datenschutzerklärung'],privacyDocSub:['Wat FitMetZorge met je gegevens doet','What FitMetZorge does with your data','Was FitMetZorge mit deinen Daten macht'],
  aiConsentRow:['Toestemming Youri AI','Youri AI consent','Zustimmung Youri AI'],aiConsentOn:['Aan · bekijk of trek in','On · view or withdraw','An · ansehen oder widerrufen'],aiConsentOff:['Uit · zet aan bij Mijn schema\'s','Off · switch on in My plans','Aus · unter Meine Pläne einschalten'],
  aiGiftDash:['Cadeau van Youri: nog {left} van {all} extra AI-acties','Gift from Youri: {left} of {all} extra AI actions left','Geschenk von Youri: noch {left} von {all} extra KI-Aktionen'],
  aiLeftDash:['Nog {left} van {all} AI-acties over deze maand','{left} of {all} AI actions left this month','Noch {left} von {all} KI-Aktionen diesen Monat'],aiCredit:['AI-tegoed','AI credit','KI-Guthaben'],aiCreditSub:['{left} van {monthly} over deze maand','{left} of {monthly} left this month','{left} von {monthly} übrig diesen Monat'],
  // Trial (Youri 2026-12-22): 30 AI actions for the whole trial, not per calendar month.
  aiLeftTrialDash:['Nog {left} van {all} AI-acties voor je hele proef (tot {end})','{left} of {all} AI actions left for your whole trial (until {end})','Noch {left} von {all} KI-Aktionen für deine ganze Testphase (bis {end})'],
  aiCreditTrialSub:['{left} van {monthly} voor je hele proef (tot {end})','{left} of {monthly} for your whole trial (until {end})','{left} von {monthly} für deine ganze Testphase (bis {end})'],aiCreditPack:[' + {n} uit pakket',' + {n} from pack',' + {n} aus Paket'],aiCreditEmpty:['Op. Coaching werkt gewoon door; extra pakket kan.','Used up. Coaching keeps working; an extra pack is possible.','Aufgebraucht. Coaching läuft weiter; Zusatzpaket möglich.'],
  aiCreditCapped:['Maandlimiet bereikt, weer vanaf {date}. Coaching werkt gewoon door.','Monthly limit reached, back from {date}. Coaching keeps working.','Monatslimit erreicht, wieder ab {date}. Coaching läuft weiter.'],
  aiCreditPaused:['Youri AI heeft even pauze, weer vanaf {date}. Coaching werkt gewoon door.','Youri AI is pausing, back from {date}. Coaching keeps working.','Youri AI pausiert, wieder ab {date}. Coaching läuft weiter.'],
  mySchemas:['Mijn schema\'s · zelf maken of aanpassen','My plans · make or adjust','Meine Pläne · erstellen oder anpassen'],
  howOpen:['Zo doe je het','How to do it','So geht es'],aboutPlan:['Waarom dit schema','Why this plan','Warum dieser Plan'],cardio:['Cardio','Cardio','Cardio'],howClose:['Uitleg sluiten','Close explanation','Erklärung schließen'],
  badgeCount:['{n} van {m} behaald','{n} of {m} earned','{n} von {m} erreicht'],badgeGot:['Behaald','Earned','Erreicht'],badgeOpen:['Nog te halen','Still to earn','Noch offen'],badgeNow:['Nu {n} van {m}','Now {n} of {m}','Jetzt {n} von {m}'],
  ownProduct:['eigen product','own product','eigenes Produkt'],recentTitle:['Recent toegevoegd','Recently added','Kürzlich hinzugefügt'],addAgain:['{g} g opnieuw toevoegen','Add {g} g again','{g} g erneut hinzufügen'],
  searchingMore:['Meer producten zoeken…','Searching more products…','Weitere Produkte suchen…'],
  blsSource:['Basisproducten: Max Rubner-Institut, BLS 4.0 (CC BY 4.0).','Basic foods: Max Rubner-Institut, BLS 4.0 (CC BY 4.0).','Grundlebensmittel: Max Rubner-Institut, BLS 4.0 (CC BY 4.0).'],
  offSource:['Productgegevens: Open Food Facts (ODbL). Controleer bij twijfel de verpakking.','Product data: Open Food Facts (ODbL). When in doubt, check the package.','Produktdaten: Open Food Facts (ODbL). Im Zweifel die Verpackung prüfen.'],
  per100ml:['per 100 ml','per 100 ml','pro 100 ml'],add:['Toevoegen','Add','Hinzufügen'],foodAdded:['{n} toegevoegd aan vandaag.','{n} added to today.','{n} zu heute hinzugefügt.'],
  guideValues:['Richtwaarden per 100 gram. Staat iets op de verpakking? Scan de barcode voor de precieze waarden.','Guide values per 100 grams. Got a package? Scan the barcode for exact values.','Richtwerte pro 100 Gramm. Hast du eine Verpackung? Scanne den Barcode für genaue Werte.'],
  newProductKnown:['We kennen dit product, maar de waarden nog niet. Neem ze per 100 gram over van de verpakking; de volgende keer herkent de app hem meteen.','We know this product, but not its values yet. Copy them per 100 grams from the package; next time the app knows it right away.','Wir kennen dieses Produkt, aber die Werte noch nicht. Übernimm sie pro 100 Gramm von der Packung; beim nächsten Mal erkennt die App es sofort.'],
  newProduct:['Nieuw product','New product','Neues Produkt'],newProductHelp:['Barcode {code} staat nog niet in je lijst. Neem de waarden per 100 gram over van de verpakking; de volgende keer herkent de app hem meteen.','Barcode {code} is not in your list yet. Copy the values per 100 grams from the package; next time the app knows it right away.','Barcode {code} ist noch nicht in deiner Liste. Übernimm die Werte pro 100 Gramm von der Verpackung; beim nächsten Mal erkennt die App ihn sofort.'],
  productNameLabel:['Naam','Name','Name'],portionEaten:['Hoeveel gram heb je gegeten?','How many grams did you eat?','Wie viel Gramm hast du gegessen?'],saveAndAdd:['Opslaan en toevoegen','Save and add','Speichern und hinzufügen'],
  addedByYou:['Zelf toegevoegd','Added by you','Selbst hinzugefügt'],addTo:['Toevoegen bij','Add to','Hinzufügen zu'],
  slot_ontbijt:['Ontbijt','Breakfast','Frühstück'],slot_lunch:['Lunch','Lunch','Mittagessen'],slot_tussendoor:['Tussendoor','Snack','Zwischendurch'],slot_avond:['Avondeten','Dinner','Abendessen'],removeFood:['{n} weghalen','Remove {n}','{n} entfernen'],
  mealShow:['Tik om te zien wat je eet','Tap to see what to eat','Tippen, um zu sehen, was du isst'],mealHide:['Verbergen','Hide','Ausblenden'],
  eatenToday:['Vandaag gegeten','Eaten today','Heute gegessen'],eatenNone:['Nog niets afgevinkt. Tik op + bij een maaltijd, of open hem om per onderdeel je portie in te vullen.','Nothing ticked off yet. Tap + on a meal, or open it to enter your portion per item.','Noch nichts abgehakt. Tippe auf + bei einer Mahlzeit oder öffne sie, um deine Portion je Zutat einzutragen.'],
  eatenLine:['Gegeten: {g} g · {k} kcal','Eaten: {g} g · {k} kcal','Gegessen: {g} g · {k} kcal'],notEatenLine:['Niet gegeten','Not eaten','Nicht gegessen'],changeEaten:['Aanpassen','Change','Ändern'],total:['Totaal','Total','Gesamt'],
  viewWorkout:['Training bekijken','View workout','Training ansehen'],
  exOf:['Oefening {i} van {n}','Exercise {i} of {n}','Übung {i} von {n}'],trainingX:['Training {x}','Workout {x}','Training {x}'],
  setsDone:['{a} van {b} sets gedaan','{a} of {b} sets done','{a} von {b} Sätzen erledigt'],
  restFor:['rust {s} sec','rest {s} sec','Pause {s} Sek.'],planned:['Gepland','Planned','Geplant'],
  kcal:['kcal','kcal','kcal'],gram:['g','g','g'],eatenOf:['gegeten','eaten','gegessen'],
  allSetsDone:['Alle sets afgevinkt. Tik op Training afronden voor je samenvatting.','All sets ticked off. Tap Finish workout for your summary.','Alle Sätze abgehakt. Tippe auf Training abschließen für deine Zusammenfassung.'],sleepSave:['Slaap opslaan','Save sleep','Schlaf speichern'],stepsSave:['Stappen opslaan','Save steps','Schritte speichern'],
  measureSave:['Meting opslaan','Save measurement','Messung speichern'],date:['Datum','Date','Datum'],remove:['Verwijderen','Remove','Entfernen'],
  goalWater:['Doel: {n} liter per dag','Goal: {n} litres a day','Ziel: {n} Liter pro Tag'],goalSteps:['Doel: {n} stappen','Goal: {n} steps','Ziel: {n} Schritte'],
  until:['tot','until','bis'],today:['Vandaag','Today','Heute'],tomorrow:['Morgen','Tomorrow','Morgen'],cancelled:['Gaat niet door','Cancelled','Abgesagt'],
  apptCount:['{n} gepland','{n} planned','{n} geplant'],
  apptNone:['Geen afspraken gepland.','No appointments planned.','Keine Termine geplant.'],
  youriSaid:['Youri:','Youri:','Youri:'],tipFrom:['Tip van Youri AI','Tip from Youri AI','Tipp von Youri AI'],askAi:['Vraag Youri AI','Ask Youri AI','Frag Youri AI'],
  notifSettings:['Meldingen instellen','Notification settings','Mitteilungen einstellen'],
  weightNow:['Nu','Now','Jetzt'],change:['sinds de eerste meting','since the first measurement','seit der ersten Messung'],
  recordSet:['Set opslaan','Save set','Satz speichern'],trialLeft:['proefperiode, nog {n} dagen','trial, {n} days left','Testphase, noch {n} Tage'],trialLeft1:['proefperiode, nog 1 dag','trial, 1 day left','Testphase, noch 1 Tag'],noGoal:['Nog geen dagdoel. Maak een voedingsschema of vraag Youri AI.','No day goal yet. Make a nutrition plan or ask Youri AI.','Noch kein Tagesziel. Erstelle einen Ernährungsplan oder frag Youri AI.'],
  fillSet:['Vul eerst in wat je deed: gewicht en herhalingen.','First fill in what you did: weight and reps.','Trag zuerst ein, was du gemacht hast: Gewicht und Wiederholungen.'],
  fillReps:['Vul eerst in hoeveel herhalingen je deed.','First fill in how many reps you did.','Trag zuerst ein, wie viele Wiederholungen du gemacht hast.'],
  prevHead:['Vorige','Last','Zuletzt'],prevCopy:['Vorige keer {v}. Tik om over te nemen.','Last time {v}. Tap to copy.','Letztes Mal {v}. Tippen zum Übernehmen.'],
  prevHint:['Links staat wat je de vorige keer deed. Hetzelfde gedaan? Tik erop, dan wordt het ingevuld.','On the left you see what you did last time. Did the same? Tap it to fill it in.','Links steht, was du letztes Mal gemacht hast. Wieder dasselbe? Tipp darauf, dann wird es eingetragen.'],prevReps:['herh.','reps','Wdh.'],
  kgOptional:['Gewicht mag, maar hoeft niet. Zonder gewicht laat je kg leeg.','Weight is optional. Without weight, leave kg empty.','Gewicht ist freiwillig. Ohne Gewicht lässt du kg leer.'],secHead:['Seconden','Seconds','Sekunden'],howHard:['Hoe zwaar was deze oefening?','How hard was this exercise?','Wie schwer war diese Übung?'],
  rpeOf:['Zwaarte {r} van 10 · {e}','Effort {r}/10 · {e}','Anstrengung {r}/10 · {e}'],effortBtn:['Zwaarte {r} van 10','Effort {r}/10','Anstrengung {r}/10'],
  effortMax:['Blijf op of onder {n} van 10: zo train je veilig.','Stay at or below {n} out of 10: that keeps your training safe.','Bleib bei oder unter {n} von 10: so trainierst du sicher.'],rpeChange:['Zwaarte van deze oefening aanpassen','Change the effort of this exercise','Anstrengung dieser Übung ändern'],otherMeals:['Kies een maaltijd','Choose a meal','Wähle eine Mahlzeit'],
  results:['Resultaten','Results','Ergebnisse'],stopCam:['Camera stoppen','Stop camera','Kamera stoppen'],tapStop:['Tik op het beeld om te stoppen','Tap the picture to stop','Tippe auf das Bild zum Stoppen'],eatenOpen:['Bekijk wat je at','See what you ate','Ansehen, was du gegessen hast'],eatenClose:['Verberg wat je at','Hide what you ate','Ausblenden, was du gegessen hast'],
  // Voeding with big buttons (Youri 2026-12-28, voorbeeld C): the overview, and one page per button.
  vAdd:['Eten toevoegen','Add food','Essen hinzufügen'],vAddSub:['Zoeken, scannen of een foto maken','Search, scan or take a photo','Suchen, scannen oder Foto machen'],
  vElse:['Eet je iets anders dan in je schema? Zoek het hier.','Eating something other than your plan? Find it here.','Isst du etwas anderes als im Plan? Such es hier.'],
  vPlan:['Mijn schema','My plan','Mein Plan'],vPlanSub:['Wat je vandaag eet','What you eat today','Was du heute isst'],vPlanNone:['Nog geen schema','No plan yet','Noch kein Plan'],
  vRec:['Recepten','Recipes','Rezepte'],vRecSub:['{n} gerechten','{n} dishes','{n} Gerichte'],vShop:['Boodschappen','Groceries','Einkauf'],vShopSub:['Nog {n} te halen','{n} to get','Noch {n} zu holen'],vShopNone:['Lijst is leeg','List is empty','Liste ist leer'],
  vAte:['{n} maaltijden','{n} meals','{n} Mahlzeiten'],vAte1:['1 maaltijd','1 meal','1 Mahlzeit'],vAteNone:['Nog niets ingevuld','Nothing logged yet','Noch nichts eingetragen'],
  portionSave:['Portie opslaan','Save portion','Portion speichern'],markAll:['Alles gegeten','All eaten','Alles gegessen'],
  bestOf:['Beste','Best','Beste'],feelSaved:['Check-in opgeslagen','Check-in saved','Check-in gespeichert'],
  photoNote:['Korte notitie (mag leeg)','Short note (optional)','Kurze Notiz (optional)'],statusNew:['Youri bekijkt hem nog','Youri will look at it','Youri schaut es sich noch an'],
  statusSeen:['Bekeken door Youri','Seen by Youri','Von Youri angesehen'],consentNeeded:['Zet eerst "Youri mag je gegevens zien" aan in Profiel.','First turn on "Youri may see your data" in Profile.','Aktiviere zuerst „Youri darf deine Daten sehen“ im Profil.'],
  tooBig:['Deze foto is te groot.','This photo is too large.','Dieses Foto ist zu groß.'],
  notImage:['Kies een foto.','Choose a photo.','Wähle ein Foto.'],
  // Testronde 3 (2026-12-22): Meldingen opens the new reminders screen, never the old workspace settings.
  reminders:['Herinneringen','Reminders','Erinnerungen'],remindersLoading:['Je herinneringen worden geladen…','Loading your reminders…','Deine Erinnerungen werden geladen…'],
  // Finishing with very few sets: a friendly check first (testronde 3, Fleur 1 van 15).
  fewSets:['Je hebt {d} van {n} sets gedaan. Toch afronden?','You did {d} of {n} sets. Finish anyway?','Du hast {d} von {n} Sätzen gemacht. Trotzdem abschließen?'],
  fewSetsYes:['Ja, afronden','Yes, finish','Ja, abschließen'],fewSetsNo:['Verder trainen','Keep training','Weiter trainieren'],
  // Server notices are Dutch; the member reads them in the app language (achieve_v1 keys ach-<id>, award-<id>).
  achNew:['Nieuwe prestatie: {t}','New achievement: {t}','Neuer Erfolg: {t}'],achBody:['Mooi werk. Dit heb je zelf neergezet.','Nice work. You did this yourself.','Starke Leistung. Das hast du selbst geschafft.'],
  habitBody:['Zeven dagen op rij volgehouden. Zo bouw je het op.','Seven days in a row. That is how you build it.','Sieben Tage am Stück. So baust du es auf.']
 };
 // {n}===1 uses the singular row k+'1' when there is one ("1 dag", not "1 dagen").
 const PRIVACY_URL='https://www.fitmetzorge.com/privacy.html';
 const t=(c,k,vars)=>{const row=(vars?.n===1||vars?.n==='1')&&X[k+'1']||X[k]||K.W[k];let s=Array.isArray(row)?(Array.isArray(row[c.lang])?row[c.lang]:row[c.lang]):k;if(vars&&typeof s==='string')for(const [a,b] of Object.entries(vars))s=s.split('{'+a+'}').join(b);return s;};
 const label=(c,l)=>Array.isArray(l)?(l[c.lang]||l[0]):String(l??'');
 // Exercise names show in the member's language (oefening.js -> oefeningen_v1/naam.js); unknown ones keep the trainer's own text.
 const O=globalThis.FMZMemberOefening||(typeof require==='function'?require('./oefening.js'):null);
 const exName=(c,e)=>O?O.name(e,c.lang):label(c,e.label);
 const EFFORT=[6,7,8,9,10];
 // The highest effort (0-10) for this member (testronde 3, Fleur after a birth: "max 7"). The coach's number (maxRpe) when the
 // view has it; else from the intake's health answers like youri_coach_v1 (heart 6; blood pressure, diabetes, medication,
 // pregnant/after a birth or 65+: 7). null = no limit.
 function maxEffort(c){
  const m=c.d?.member||{},ok=x=>Number.isInteger(x)&&x>=1&&x<=10;
  // member_read gives maxRpe (youri_coach_v1 rules; null = no limit): that answer counts, also when it is null.
  if(Object.hasOwn(m,'maxRpe'))return ok(m.maxRpe)?m.maxRpe:null;
  const own=[m.plans?.training?.maxRpe,c.d?.coach?.maxRpe,c.d?.coach?.profile?.maxRpe,c.view?.state?.maxRpe].find(ok);
  if(own)return own;
  const i=m.intake||{},hl=i.health&&typeof i.health==='object'?i.health:{};
  if(hl.heart===true)return 6;
  return Object.values(hl).some(v=>v===true)||!!i.postpartum||Number(i.age)>=65?7:null;
 }
 const effortsFor=c=>{const max=maxEffort(c);return max?EFFORT.filter(x=>x<=max).concat(max<EFFORT[0]?[max]:[]):EFFORT;};
 const SORE=[0,3,6,9];
 const FEEL=[3,6,9];

 // ---------- shared pieces ----------
 function kop(c,{title,sub,back,backText,big,greeting,aside,cls,onBack}){
  const {h,icon}=c;
  const right=h('div','acties',
   h('a',{class:'rond',href:K.href('meldingen'),'aria-label':t(c,'notifications')},icon('bel'),c.d.badge?h('span','stip'):null),
   c.d.member?.client?h('a',{class:'rond',href:K.href('chat'),'aria-label':t(c,'chatYouri')},icon('chat'),c.d.member.unread?h('span','stip'):null):null,
   h('a',{class:'mini',href:K.href('profiel'),'aria-label':t(c,'profile')},c.initial));
  const left=back?h('a',{class:'terug',href:back,on:onBack?{click:onBack}:null},icon('terug'),backText||t(c,'back')):h('img',{class:'logo',src:c.img.logo,alt:'FitMetZorge',width:'113',height:'30'});
  if(aside)return h('header',(big?'kop':'kop klein')+(cls?' '+cls:''),h('div','rij',left,back?null:right),
   h('div','titelrij',h('div','titeltekst',h('h1',null,title),sub?h('p','sub',sub):null),aside),greeting||null);
  return h('header',big?'kop':'kop klein',h('div','rij',left,back?null:right),h('h1',null,title),sub?h('p','sub',sub):null,greeting||null);
 }
 const card=(c,cls,...kids)=>c.h('section','kaart'+(cls?' '+cls:''),...kids);
 const bar=(c,p)=>c.h('div',{class:'balk',role:'presentation'},c.h('i',{style:'width:'+p+'%'}));
 function tile(c,{href,icon,label:l,value,unit,pct}){
  const {h}=c;
  return h('a',{class:'kaart tegel',href},h('div','rijtje',h('span','ico',c.icon(icon)),h('div',null,h('p','label',l),h('p','waarde',value,unit?h('small',null,' '+unit):null))),pct===null||pct===undefined?null:bar(c,pct));
 }
 const today=c=>c.d.member?.today||K.amsDay(Date.now());
 // Testronde 3: a Youri AI member before the intake has no plan yet; the server's start plan ("Training A · maandag") is not shown.
 const beforeIntake=c=>{const IN=globalThis.FMZMemberIntake,m=c.d?.member;return !!m&&!!IN&&!!IN.forAi?.(c)&&!IN.done?.(c)&&!m.plans?.training;};
 // Testronde 4: also after the intake, a member without a schema of their own sees no sample workout; a PT client sees Youri's plan.
 const noSchema=c=>{const m=c.d?.member;return !!m&&!c.isOwner&&!m.client&&!m.plans?.training;};
 // Vaste trainingsdagen uit (Youri 2026-12-30): the member picks which workout when; only with a schema of their own.
 const loose=c=>c.d?.member?.losseDagen===true&&!!c.d.member.plans?.training;
 const plan=c=>{if(beforeIntake(c)||noSchema(c))return [];const fin=c.view.state.finishedWorkouts||[],list=K.workouts(c.view.state.records,c.view.state.active?.training?.sessions);
  for(const w of list)w.finished=fin.includes(w.id)||w.recorded===w.total;
  if(!loose(c))return list;
  // Two workouts with the same focus get a number: without the weekday they would read the same.
  const names=list.map(w=>focusName(c,w));list.forEach((w,i)=>{if(names.filter(n=>n===names[i]).length>1)w.nr=names.slice(0,i+1).filter(n=>n===names[i]).length;});
  const order=K.rotation(list,c.d.member?.log,today(c)),now=order.filter(w=>!w.finished&&startedToday(c,w));
  return [...now,...order.filter(w=>!now.includes(w))];};
 // Wensen 2026-12-22 (member_v1/wensen.js): a missed workout that is caught up today shows first, marked; the schema stays the same.
 const WN=()=>globalThis.FMZMemberWensen||null;
 const planToday=c=>{const l=plan(c),w=WN();return w&&!loose(c)?w.withCatchup(l,c.d.member?.catchup):l;};
 // A workout the member already started today comes first (tip van een klant 2026-12-27: another day first).
 const startedToday=(c,w)=>{const sets=c.d.member?.log?.[today(c)]?.sets||{};
  // r.from: a set logged under the id the schema had before it was adjusted (kit.js overlay).
  return Object.keys(sets).some(k=>k.startsWith(w.id+':'))||w.exercises.some(e=>e.sets.some(r=>r.from&&Object.hasOwn(sets,r.from)));};
 const nextToday=(c,list)=>list.find(w=>!w.finished&&w.recorded&&startedToday(c,w))||list.find(w=>w.caught&&!w.finished)||K.nextWorkout(list);
 // Named after what it trains ("Benen & billen"); "Training A" only when the exercises are unknown.
 function focusName(c,w){return (K.workoutFocus(w.exercises,c.lang)||t(c,'trainingX',{x:w.letter}))+(w.nr?' '+w.nr:'');}
 function workoutName(c,w){return loose(c)?focusName(c,w):focusName(c,w)+' · '+K.W.weekdaysLong[c.lang][K.DAYS.indexOf(w.day)];}
 function mealName(c,m){const i=Number(String(m.id).split('-')[1])-1;const meal=c.view.state.active?.nutrition?.meals?.[i];return meal?.name?label(c,meal.name):m.id;}

 // ---------- Vandaag ----------
 function vandaag(c){
  const {h}=c,m=c.d.member,list=planToday(c),next=nextToday(c,list),hour=K.amsHour(Date.now());
  const name=c.firstName?', '+c.firstName:'';
  const out=[kop(c,{title:t(c,K.greetingKey(hour))+name,sub:K.dateText(today(c),c.lang),big:true})];
  const wrap=h('div','wrap');out.push(wrap);
  // Welcome intake not done yet: the card to start it comes first (Youri 2026-12-22).
  const IN=globalThis.FMZMemberIntake;
  if(m&&IN&&IN.forAi(c)&&!IN.done(c))wrap.append(IN.card(c));
  else{const so=m&&globalThis.FMZSchemaOpen?.card(c); // intake done, schema not made yet (Youri 2026-12-27)
   if(so)wrap.append(so);
   if(m&&!m.plans?.training)wrap.append(schemaCta(c,'training',!!so));}
  // 4 weeks with a Youri AI schema: time for the evaluation (Youri 2026-12-22).
  if(m&&c.d.coach?.check&&!globalThis.FMZMemberWeekupdate?.hidesEval(c)){const E=globalThis.FMZMemberCoach?.T?.ev;
   if(E)wrap.append(h('a',{class:'kaart fjord cta',href:K.href('ai')},h('img',{src:c.img.ai,alt:'',width:'52',height:'52',class:'intake-foto'}),
    h('div',null,h('h2',null,E.card[c.lang]),h('p',null,E.cardSub[c.lang])),c.icon('pijl')));}
  const WU=globalThis.FMZMemberWeekupdate;if(m&&WU){const n=WU.card(c);if(n)wrap.append(n);} // weekupdate van Youri AI (member_v1/weekupdate.js)
  // Eerste 90 dagen met Youri AI (week 1, 2, 4, 12; week 4 = the evaluation card above, never twice).
  {const N90=m&&globalThis.FMZEerste90?.card(c);if(N90)wrap.append(N90);}
  {const mc=m&&!loose(c)&&WN()?.missedCard(c,list,w=>workoutName(c,w));if(mc)wrap.append(mc);} // gisteren gemist: inhalen of overslaan
  if(!m){
   wrap.append(card(c,'fjord',h('p',{class:'label','aria-live':'polite'},t(c,'loading'))));
  }else if(next){
   const sets=next.total,mins=next.seconds?K.minutes(next.seconds):Math.max(20,Math.round(sets*2.5/5)*5);
   wrap.append(card(c,'fjord',h('p','label',t(c,'nextTraining'),next.caught?h('span',{class:'pil ingehaald'},WN().T.caught[c.lang]):null),h('h2','groot',workoutName(c,next)),
    h('p',{class:'label',style:'margin-top:4px'},next.exercises.length+' '+t(c,'exercises')+' · '+t(c,'about')+' '+mins+' '+t(c,'minutes')),
    next.recorded?h('div',{style:'margin-top:10px'},bar(c,K.pct(next.recorded,next.total))):null,
    h('a',{class:'knop licht',href:K.href('bezig',next.id),style:'margin-top:14px'},c.icon('play'),t(c,next.recorded?'resume':'start'))));
  }else if(list.length){
   wrap.append(card(c,'fjord',h('h2','groot',t(c,'allDone')),h('p',{class:'label',style:'margin-top:4px'},t(c,'allDoneSub'))));
  }
  if(m&&WN())wrap.append(WN().homeButton(c)); // 15 minuten thuis, nu
  wrap.append(h('h2','sectie',t(c,'yourDay')));
  const dash=v=>m?v:'—';
  const water=m?.water?.[today(c)]||0,steps=m?.steps?.[today(c)]||0,goals=m?.goals||{water:2000,steps:8000};
  const fs=c.view.state.foodSummary,protein=K.grams(fs?.totals?.protein||0),pGoal=K.grams(fs?.goal?.totals?.protein||0);
  // Only what the member filled in today (testklanten 2026-12-22: the classic plan's sample rows showed "6u 00" on a new account).
  const sleepMin=m?.sleep?.[today(c)]??null;
  wrap.append(h('div','duo',
   tile(c,{href:K.href('herstel'),icon:'druppel',label:t(c,'water'),value:dash(K.litres(water,c.lang)),unit:'/ '+K.litres(goals.water,c.lang)+' L',pct:K.pct(water,goals.water)}),
   tile(c,{href:K.href('herstel'),icon:'voet',label:t(c,'steps'),value:dash(K.thousands(steps,c.lang)),unit:'/ '+K.thousands(goals.steps,c.lang),pct:K.pct(steps,goals.steps)})));
  wrap.append(h('div',{class:'duo',style:'margin-top:12px'},
   tile(c,{href:K.href('voeding'),icon:'appel',label:t(c,'protein'),value:dash(String(protein)),unit:pGoal?'/ '+pGoal+' g':'g',pct:pGoal?K.pct(protein,pGoal):null}),
   tile(c,{href:K.href('herstel'),icon:'maan',label:t(c,'sleep'),value:sleepMin!==null?K.sleepText(sleepMin,c.lang):'—',unit:goals.sleep?'/ '+K.sleepText(goals.sleep,c.lang):sleepMin!==null?t(c,'lastNight'):t(c,'notYet'),pct:goals.sleep?K.pct(sleepMin||0,goals.sleep):null})));
  const sore=m?.sore?.[today(c)];
  if(m&&sore===undefined)wrap.append(h('a',{class:'kaart tegel',href:K.href('herstel'),style:'margin-top:12px'},h('div','rijtje',h('span','ico',c.icon('vink')),h('div',{style:'flex:1'},h('p',{style:'font-weight:700'},t(c,'checkin')),h('p','label',t(c,'checkinSub'))),c.icon('pijl','chev'))));
  {const hb=globalThis.FMZMemberHabit?.card(c);if(hb){hb.style.marginTop='12px';wrap.append(hb);}} // gewoonte van de week (member_v1/gewoonte.js)
  const appt=(c.d.agenda?.rows||[]).filter(r=>r.status==='planned'&&(r.date>c.d.agenda.today||r.date===c.d.agenda.today&&r.end>c.d.agenda.time)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0];
  if(appt){
   const when=appt.date===c.d.agenda.today?t(c,'today'):appt.date===K.addDays(c.d.agenda.today,1)?t(c,'tomorrow'):K.dateText(appt.date,c.lang);
   wrap.append(card(c,'',h('div','rijtje',h('span','ico',c.icon('cal')),h('div',{style:'flex:1'},h('p','label',t(c,'nextAppt')),h('p',{style:'font-weight:700'},when+' · '+appt.time+'–'+appt.end),h('p','label',appt.type+' · '+appt.location))),
    c.d.member?.client&&!c.isOwner?globalThis.FMZMemberVerzetten?.part(c,appt):null)); // afspraak verzetten (member_v1/verzetten.js)
  }
  // The free tip comes in the server's language; shown only when it matches the app's language (testklanten 2026-12-22).
  const tip0=c.d.notify?.tip?.visible?c.d.notify.tip.tip:null,tip=tip0&&(!tip0.lang||tip0.lang===['nl','en','de'][c.lang])?tip0:null;
  // PT client (review 2026-12-22): the card is the chat with Youri (the person), not a Youri AI chat.
  if(c.d.member?.client&&!c.isOwner)wrap.append(h('a',{class:'kaart tegel',href:K.href('chat'),style:'margin-top:'+(appt?'0':'12px')},
   h('div','bericht',h('div','aifoto',h('img',{src:c.img.youri,alt:'',width:'52',height:'52'})),
    h('div',{style:'flex:1;min-width:0'},h('p',null,h('span','naam','Youri')),h('p',null,t(c,'ptCard')),
     h('span',{class:'pil',style:'margin-top:8px'},t(c,'askYouri'))))));
  else wrap.append(h('a',{class:'kaart tegel',href:K.href('ai'),style:'margin-top:'+(appt?'0':'12px')},
   h('div','bericht',h('div','aifoto',h('img',{src:c.img.ai,alt:'',width:'52',height:'52'}),h('i',null,c.icon('ster'))),
    h('div',{style:'flex:1;min-width:0'},h('p',null,h('span','naam',t(c,'ai'))),h('p',null,tip?tip.body:t(c,'aiSub')),
     h('span',{class:'pil',style:'margin-top:8px'},t(c,'askAi'))))));
  // What is left of this month's Youri AI credit, so members always see it on the dashboard.
  const ac=c.d.billing?.aiCredit;
  // After the 300 are used, Youri's gift (100 extra this month) gets its own line.
  if(ac?.access){const pk=ac.packLeft||0,gift=!!(ac.giftActive&&ac.giftLeft>0);
   const left=Math.max(0,gift?ac.giftLeft+pk:(ac.capped?0:ac.leftMonth)+pk),all=Math.max(1,gift?(ac.gift||100)+pk:(ac.monthly||0)+pk),low=left<=Math.round(all*0.1);
   wrap.lastChild.append(h('div',{class:'aitegoed'+(gift?' cadeau':''),'data-ai-left':String(left)},
    h('p',{class:'label'+(low?' laag':'')},left<=0?creditEmptyText(c,ac):gift?t(c,'aiGiftDash',{left,all}):creditLeftText(c,ac,left,all)),bar(c,K.pct(left,all))));}
  return out;
 }

 // "Mijn schema maken" made visible (Youri 2026-12-22): a big card. With Youri AI it opens the schema questions
 // in the chat; otherwise the member's own schemas (make one yourself).
 function schemaCta(c,kind,onlySelf=false){
  const {h}=c,ai=c.d.billing?.tier==='ai'||c.isOwner;
  // PT client: Youri makes the schema; the first card opens the chat with him.
  const pt=!!c.d.member?.client&&!c.isOwner;
  const open=ev=>{if(pt)return;ev.preventDefault();const AK=globalThis.FMZMemberAiChoice;
   if(!ai){if(AK&&AK.needed(c.d.billing,c.isOwner)){c.mem('aikeuze').open=true;c.rerender();}else c.go('schemas');return;}
   c.mem('coach').form={kind};c.go('ai');};
  return h('div','cta-blok',
   onlySelf?null:h('a',{class:'kaart fjord cta',href:pt?K.href('chat'):ai?K.href('ai'):K.href('schemas'),on:{click:open}},h('img',{src:pt?c.img.youri:c.img.ai,alt:'',width:'52',height:'52',class:'intake-foto'}),
    h('div',null,h('h2',null,t(c,pt?'ctaPt':kind==='nutrition'?'ctaNutri':'ctaTitle')),h('p',null,t(c,pt?'ctaPtSub':'ctaSub'))),c.icon('pijl')),
   h('a',{class:'kaart fjord cta cta-zelf',href:K.href('schemas')},h('span','cta-ico',c.icon(kind==='nutrition'?'appel':'dumbbell')),
    h('div',null,h('h2',null,t(c,'ctaSelf')),h('p',null,t(c,kind==='nutrition'?'ctaSelfSubN':'ctaSelfSub'))),c.icon('pijl')));
 }
 // ---------- Training ----------
 // Why the schema was made this way and the cardio (Youri 2026-12-22: "alles moet ook uitgelegd worden").
 function planAbout(c,p,withCardio){
  const {h}=c;if(!p||!(p.about||withCardio&&p.cardio))return null;
  return h('details',{class:'kaart uitleg-schema'},h('summary',null,h('b',null,t(c,'aboutPlan'))),
   p.about?h('p',null,p.about):null,
   withCardio&&p.cardio?h('div','cardio-blok',h('p','vraag-kop',c.icon('vuur'),' ',t(c,'cardio')),h('p',null,p.cardio),globalThis.FMZMemberUitleg?.link(c,'cardio')||null):null);
 }
 function training(c){
  const {h}=c,list=planToday(c).slice().sort((a,b)=>(b.caught&&!b.finished?1:0)-(a.caught&&!a.finished?1:0)),mem=c.mem('training'),LT=globalThis.FMZMemberLos,back=LT&&mem.week===-1,days=K.weekOf(back?K.addDays(today(c),-7):today(c)),idx=back?-1:K.dayIndex(today(c));
  const own=c.d.member?.plans?.training;
  const out=[kop(c,{title:t(c,'training'),sub:own?own.name:t(c,c.d.member?.client?'schemaFrom':'yourSchema')})];
  const wrap=h('div','wrap');out.push(wrap);
  wrap.append(schemaCta(c,'training'));
  {const sn=globalThis.FMZMemberLos?.snel(c);if(sn)wrap.append(sn);else if(WN())wrap.append(WN().homeButton(c));} // losse training en 15 minuten thuis (Youri 2027-01-02)
  const ab=planAbout(c,own,true);if(ab)wrap.append(ab);
  const free=loose(c);
  if(own)wrap.append(h('div','lijst vaste-dagen',h('div','r',h('span','ico',c.icon('cal')),
   h('span','t',h('b',{id:'vaste-dagen'},t(c,'fixedDays')),h('span',{id:'vaste-dagen-uitleg'},t(c,free?'fixedDaysOff':'fixedDaysOn'))),
   h('button',{type:'button',class:'toggle',role:'switch','aria-checked':String(!free),'aria-labelledby':'vaste-dagen','aria-describedby':'vaste-dagen-uitleg',on:{click:async ev=>{
    const b=ev.currentTarget;b.disabled=true;c.mem('training').dag=null;if(!await c.member('member_losse_dagen',{on:!free}))b.disabled=false;}}}))));
  // Tap a day to see (and start) that day's workout; the same day again or "Hele week" shows everything.
  // Every day can also be filled in without a schema (member_v1/los.js, Youri 2027-01-02), so the days are always there.
  const pick=days.includes(mem.dag)?days.indexOf(mem.dag):-1,fixed=!free&&!back;
  const onDay=i=>!fixed?[]:list.filter(x=>x.day===K.DAYS[i]||(i===idx&&x.caught&&!x.finished));
  const logged=d=>{const e=(c.d.member?.log||{})[d];return !!LT&&(LT.heeft(c,d)||!fixed&&((e?.done||[]).length>0||Object.keys(e?.sets||{}).length>0));};
  if(LT)wrap.append(h('div','week-kop',h('b',null,LT.tx(c,back?'prev':'now')),h('button',{type:'button',class:'pil',on:{click:()=>{mem.week=back?0:-1;mem.dag=null;c.rerender();}}},LT.tx(c,back?'now':'prev'))));
  wrap.append(h('div',{class:'dagen',role:'group','aria-label':t(c,'week')},...days.map((d,i)=>{
   const w=!fixed?null:list.find(x=>x.day===K.DAYS[i])||(i===idx?list.find(x=>x.caught&&!x.finished):null); // a caught-up workout shows on today
   const cls=[i===(pick<0?idx:pick)?'aan':'',i===idx?'nu':'',w?'plan':'',w&&w.finished||logged(d)?'klaar':''].filter(Boolean).join(' ');
   return h('button',{type:'button',class:cls,'data-dag':d,'aria-pressed':String(i===pick),'aria-label':K.W.weekdaysLong[c.lang][i]+(w?' · '+focusName(c,w):'')+(logged(d)?' · '+t(c,'done'):''),on:{click:()=>{mem.dag=i===pick?null:d;c.rerender();}}},K.W.weekdays[c.lang][i],h('b',null,String(Number(d.slice(8)))));
  })));
  // Its own block, never shorter than the screen when a day is chosen: the page does not shift under your finger.
  const part=h('div',pick<0?'dagdeel':'dagdeel gekozen');wrap.append(part);
  const shown=pick>=0?onDay(pick):back?[]:list,dag=pick>=0?days[pick]:!back&&LT?.lijst(c,today(c)).length?today(c):null;
  if(LT&&pick<0)part.append(h('p','label',LT.tx(c,'hint')));
  // With a day chosen: the loose exercises of that day; already started today: today's are open.
  const losKaart=LT&&dag?LT.kaart(c,dag,t,shown.length>0):null,gedaan=LT&&pick>=0&&!shown.length?LT.gedaan(c,dag,t):null;
  if(gedaan)part.append(gedaan);
  if(!shown.length&&!losKaart&&!back)part.append(card(c,'',h('p','leeg',t(c,list.length?'restDay':'noPlanYet'))));
  for(const w of shown){
   const done=w.finished;
   part.append(card(c,'',
    h('div',{class:'rijtje',style:'margin-bottom:6px'},h('div',{style:'flex:1'},h('h2',{style:'font-size:20px'},workoutName(c,w)),
     h('p','label',w.exercises.length+' '+t(c,'exercises')+' · '+t(c,'setsDone',{a:w.recorded,b:w.total})),pick>=0&&pick!==idx&&!done?h('p','label',t(c,'otherDay')):null),
     done?h('span','pil',c.icon('vink'),t(c,'done')):w.caught?h('span','pil',WN().T.caught[c.lang]):null),
    ...w.exercises.map((e,i)=>{const s=e.sets.filter(K.isDone).length,all=s===e.sets.length;
     return h('a',{class:'oef',href:K.href('bezig',w.id,i)},O?.thumb?.(c,e,{done:all?t(c,'done'):null})||h('span',all?'nr ja':'nr',all?c.icon('vink'):String(i+1)),
      h('span','t',h('b',null,exName(c,e)),h('span',null,e.sets.length+' × '+(globalThis.FMZMemberCoach?.repsLine?.(e.sets[0].planned,e.exercise,c.lang)??K.repsText(e.sets[0].planned))+(e.sets[0].planned.load!==null&&e.sets[0].planned.load!==undefined?' · '+K.kilo(e.sets[0].planned.load,c.lang)+' '+e.sets[0].unit:'')+' · '+t(c,'restFor',{s:e.rest}))),c.icon('pijl','chev'));}),
    h('a',{class:'knop '+(done?'rand':'vol'),href:K.href('bezig',w.id),style:'margin-top:10px'},c.icon('play'),t(c,done?'viewWorkout':w.recorded?'resume':'start'))));
  }
  if(losKaart)part.append(losKaart);
  if(pick>=0&&list.length)part.append(h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.dag=null;mem.week=0;c.rerender();}}},free&&LT?LT.tx(c,'all'):t(c,'allWeek')));
  {const kies=LT?.kiezer(c);if(kies)wrap.append(kies);}
  return out;
 }

 // ---------- Bezig: sets loggen met rusttimer ----------
 function bezig(c){
  const {h}=c,list=plan(c),w=list.find(x=>x.id===c.route.a)||K.nextWorkout(list)||list[0];
  if(!w)return training(c);
  let i=c.route.b!==null&&c.route.b!==undefined?Number(c.route.b):w.exercises.findIndex(e=>e.sets.some(s=>!K.isDone(s)));
  if(!Number.isInteger(i)||i<0||i>=w.exercises.length)i=0;
  // Testklanten 2026-12-22: the exercise is fixed once the screen is open. Before, a route without a number followed the
  // first unfinished exercise, so the app jumped on by itself after the last set (and "Volgende oefening" then skipped one)
  // and jumped back to exercise 1 after the last set of exercise 3. Now only the member moves on: never twice.
  if(c.route.a!==w.id||c.route.b===null||c.route.b===undefined){c.route.a=w.id;c.route.b=String(i);
   try{const loc=globalThis.location;if(loc&&/^#lid\/bezig/.test(loc.hash))globalThis.history?.replaceState(null,'',loc.pathname+loc.search+K.href('bezig',w.id,i));}catch{}}
  const e=w.exercises[i],mem=c.mem('bezig');
  const open0=mem.uitleg===e.exercise;
  const anim=O&&O.mini?O.mini(c,e,{label:t(c,open0?'howClose':'howOpen'),onClick:()=>{mem.uitleg=open0?null:e.exercise;c.rerender();}}):null;
  const out=[kop(c,{title:exName(c,e),sub:t(c,'exOf',{i:i+1,n:w.exercises.length})+' · '+focusName(c,w),back:K.href('training'),aside:anim,cls:anim?'oefkop':null})];
  const wrap=h('div','wrap');out.push(wrap);
  wrap.append(h('div',{class:'chips',style:'margin-bottom:12px'},...w.exercises.map((x,j)=>{const all=x.sets.every(K.isDone);
   return h('button',{type:'button','aria-pressed':String(j===i),'aria-label':exName(c,x),on:{click:()=>c.go('bezig',w.id,j)}},all?c.icon('vink'):null,String(j+1));})));
  if(O){const open=mem.uitleg===e.exercise;
   wrap.append(h('button',{type:'button',class:'knop rand oef-open','aria-expanded':String(open),on:{click:()=>{mem.uitleg=open?null:e.exercise;c.rerender();}}},c.icon('info'),t(c,open?'howClose':'howOpen')));
   if(open)wrap.append(O.card(c,e));}
  // Testklanten 2026-12-22: a set is saved with what the member typed (the grey placeholder is the plan, not a value);
  // no hidden RPE default; "vorige keer" left of each set; no kg field for bodyweight.
  const free=e.sets.every(r=>r.planned.load===null||r.planned.load===undefined),kgFree=free&&!!O?.extraWeight?.(e),bw=free&&!kgFree&&!!O?.bodyweight?.(e);
  const prev=K.lastTime(c.d.member?.log,e.exercise,today(c),e.sets.map(r=>r.id));
  // An exercise you hold (plank): the column and "vorige keer" are in seconds (testronde 4).
  const hold=!!O?.timed?.(e),repsHead=hold?t(c,'secHead'):t(c,'reps'),repsUnit=hold?K.W.sec[c.lang]:t(c,'reps').toLowerCase();
  const fmt=x=>K.kilo(x,c.lang);
  const setTxt=x=>x.load!==null&&x.load!==undefined?fmt(x.load)+' kg × '+(x.reps??'—')+(hold?' '+repsUnit:''):(x.reps??'—')+' '+repsUnit;
  const cols=(bw?' geen-kg':'')+(prev?' met-vorig':'');
  const rows=e.sets.flatMap(r=>{
   const done=K.isDone(r),keyL=r.id+':load',keyR=r.id+':reps',hasPlanLoad=r.planned.load!==null&&r.planned.load!==undefined;
   const typ=x=>String(x).replace('.',c.lang===1?'.':','),lv=c.input[keyL]??typ(r.actual.load??''),rv=c.input[keyR]??(r.actual.reps??'');
   const load=bw?null:h('input',{class:'vak',type:'text',inputmode:'decimal',autocomplete:'off',maxlength:'9',value:String(lv),placeholder:hasPlanLoad?typ(r.planned.load):'—','aria-label':t(c,'set')+' '+r.index+' '+r.unit,on:{input:ev=>{c.input[keyL]=ev.target.value;}}});
   const reps=h('input',{class:'vak',type:'number',inputmode:'numeric',min:'0',value:String(rv),placeholder:K.repsText(r.planned),'aria-label':t(c,'set')+' '+r.index+' '+repsHead,on:{input:ev=>{c.input[keyR]=ev.target.value;}}});
   const vink=h('button',{type:'button',class:done?'vink ja':'vink','aria-label':t(c,'recordSet')+' '+r.index,'aria-pressed':String(done),on:{click:async()=>{
    if(done){vink.disabled=true;const ok=await c.record(r.id,null);if(!ok){vink.disabled=false;c.toast(t(c,'notSaved'),true);}return;}
    const num=(v,int)=>{if(v===''||v===null||v===undefined)return null;const n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0&&(!int||Number.isInteger(n))?n:NaN;};
    const L0=load?K.kiloIn(load.value):null,L=kgFree&&L0===0?null:L0,R=num(reps.value,true);
    if(Number.isNaN(L)||Number.isNaN(R))return c.toast(t(c,'notSaved'),true);
    if(R===null||!bw&&L===null&&hasPlanLoad){const f=R===null&&(bw||L!==null||!hasPlanLoad)?'fillReps':'fillSet';c.toast(t(c,f),true);try{(L===null&&load&&hasPlanLoad?load:reps).focus();}catch{}return;}
    vink.disabled=true;
    const ok=await c.record(r.id,{load:L,reps:R,rir:null,rpe:null});
    if(ok){delete c.input[keyL];delete c.input[keyR];c.startRest(e.rest);}else{vink.disabled=false;c.toast(t(c,'notSaved'),true);}
   }}},c.icon('vink'));
   // Last time, left of the set: one tap copies it into the fields (Youri 2026-12-27). Ticking off stays the member's own step.
   const last=prev?.sets[r.index-1],kg=last&&last.load!==null&&last.load!==undefined;
   const old=!prev?null:!last?h('span'):h('button',{type:'button',class:'vorig',disabled:done||null,'aria-label':t(c,'prevCopy',{v:setTxt(last)}),on:{click:()=>{
    if(load&&kg){load.value=typ(last.load);c.input[keyL]=load.value;}
    if(last.reps!==null&&last.reps!==undefined){reps.value=String(last.reps);c.input[keyR]=reps.value;}}}},
    h('b',null,kg?fmt(last.load)+' kg':String(last.reps??'—')),h('span',null,kg?'× '+(last.reps??'—')+(hold?' '+repsUnit:''):hold?repsUnit:t(c,'prevReps')));
   return [h('div',(done?'set klaar':'set')+cols,h('span','n',String(r.index)),old,load,reps,vink)];
  });
  // Effort: one question per exercise after the last set (Youri 2026-12-27), kept with that set. Older logs have one per set: the last counts.
  const effort=()=>{
   const did=e.sets.filter(K.isDone),scored=did.filter(r=>r.actual.rpe!==null&&r.actual.rpe!==undefined).at(-1),r=scored||did.at(-1),rpe=scored?.actual.rpe;
   if(!r||!scored&&did.length<e.sets.length)return null;
   if(scored&&mem.rpeEdit!==r.id)return h('button',{type:'button',class:'link set-extra oef-rpe','aria-label':t(c,'rpeChange'),on:{click:()=>{mem.rpeEdit=r.id;c.rerender();}}},t(c,'rpeOf',{r:rpe,e:K.W.efforts[c.lang][EFFORT.indexOf(rpe)]??''}));
   return h('div',{class:'set-rpe oef-rpe',role:'group','aria-label':t(c,'howHard')},h('span','label',t(c,'howHard')),
    h('div','keuze klein',...effortsFor(c).map(x=>[x,Math.max(0,EFFORT.indexOf(x))]).map(([x,j])=>h('button',{type:'button','aria-pressed':String(x===rpe),'aria-label':t(c,'effortBtn',{r:x})+' · '+K.W.efforts[c.lang][j],on:{click:async ev=>{
     const b=ev.currentTarget;b.disabled=true;const ok=await c.record(r.id,{load:r.actual.load,reps:r.actual.reps,rir:null,rpe:x});
     if(ok){if(mem.rpeEdit===r.id)mem.rpeEdit=null;c.rerender();}else{b.disabled=false;c.toast(t(c,'notSaved'),true);}}}},h('b',null,String(x)),K.W.efforts[c.lang][j]))));
  };
  wrap.append(card(c,'',h('div','setkop'+cols,h('span',{style:'text-align:center'},t(c,'set')),prev?h('span',{style:'text-align:center'},t(c,'prevHead')):null,bw?null:h('span',null,e.sets[0].unit),h('span',null,repsHead),h('span')),...rows,effort(),kgFree?h('p',{class:'label',style:'margin-top:6px'},t(c,'kgOptional')):null,
   h('p',{class:'label',style:'margin-top:6px'},t(c,'lastTime')+(prev?' '+t(c,'prevHint'):'')),c.restNode()));
  // Sterker worden (wensen 2026-12-22): estimated max per week + tip from the latest session (today when all sets are ticked, else last time).
  {const all=e.sets.every(K.isDone),last=all?e.sets.map(r=>({load:r.actual.load,reps:r.actual.reps})):prev?.sets||[];
   const sc=WN()?.strengthCard(c,e,{sets:last,max:e.sets[0]?.planned?.reps?.max,bw:bw||last.every(x=>!x.load)});if(sc)wrap.append(sc);}
  {const max=maxEffort(c);if(max)wrap.append(h('p',{class:'notitie'},c.icon('info'),t(c,'effortMax',{n:max})));
   const u=globalThis.FMZMemberUitleg?.link(c,'rpe',{auto:true,max});if(u)wrap.append(u);} // what the effort scale means: open by itself the first time
  const last=i===w.exercises.length-1,allDone=w.exercises.every(x=>x.sets.every(K.isDone));
  // Every set ticked off: the end of the training is "Training afronden" (then one summary), never an automatic jump.
  if(allDone)wrap.append(h('p',{class:'notitie klaar-alles',role:'status'},c.icon('vink'),t(c,'allSetsDone')));
  if(!last)wrap.append(h('button',{type:'button',class:'knop '+(allDone?'rand':'vol'),on:{click:()=>c.go('bezig',w.id,i+1)}},t(c,'nextEx'),c.icon('pijl')));
  const finishNow=async ev=>{
   const b=ev?.currentTarget;if(b)b.disabled=true;mem.fewSets=false;const ok=await c.finish(w.id);
   if(ok){c.stopRest();if(!globalThis.FMZMemberRecords?.open?.())c.toast(t(c,'finished'));c.go('training');}else{if(b)b.disabled=false;c.toast(t(c,'notSaved'),true);c.rerender();}};
  // Testronde 3: finishing with less than a third of the sets asks once, kindly (it still counts as a training).
  const setsAll=w.exercises.reduce((a,x)=>a+x.sets.length,0),setsDone=w.exercises.reduce((a,x)=>a+x.sets.filter(K.isDone).length,0);
  const few=setsAll>=3&&setsDone<Math.ceil(setsAll/3);
  if(mem.fewSets&&few)wrap.append(h('div',{class:'kaart weinig-sets',role:'alertdialog','aria-labelledby':'weinig-sets'},
   h('p',{id:'weinig-sets',style:'font-weight:700;margin:0 0 10px'},t(c,'fewSets',{d:setsDone,n:setsAll})),
   h('div','knoppen',h('button',{type:'button',class:'knop vol',on:{click:finishNow}},t(c,'fewSetsYes')),
    h('button',{type:'button',class:'knop rand',on:{click:()=>{mem.fewSets=false;c.rerender();}}},t(c,'fewSetsNo')))));
  else wrap.append(h('button',{type:'button',class:'knop '+(last||allDone?'vol':'rand'),style:'margin-top:10px',on:{click:ev=>{
   if(few&&!mem.fewSets){mem.fewSets=true;c.rerender();return;}return finishNow(ev);}}},c.icon('vink'),t(c,'finish')));
  return out;
 }

 // ---------- Voeding ----------
 // No day goal (no nutrition schema): only what was eaten, never "van 0 kcal" (testklanten 2026-12-22).
 function ring(c,eaten,goal){
  const r=50,len=2*Math.PI*r,p=goal>0?Math.min(1,eaten/goal):0,sub=goal>0?t(c,'kcalOf')+' '+K.thousands(goal,c.lang)+' kcal':'kcal '+t(c,'today').toLowerCase();
  return c.h('div',{class:'ring',role:'img','aria-label':K.thousands(eaten,c.lang)+' '+sub},
   c.svg(`<circle cx="59" cy="59" r="${r}" fill="none" stroke="var(--zacht)" stroke-width="12"/><circle cx="59" cy="59" r="${r}" fill="none" stroke="var(--fjord)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(len*p).toFixed(1)} ${len.toFixed(1)}"/>`,{viewBox:'0 0 118 118'}),
   c.h('div','mid',c.h('div',null,c.h('b',null,K.thousands(eaten,c.lang)),c.h('span',null,sub))));
 }
 // Voeding (Youri 2026-12-28): one overview with big buttons; every button opens its own page (#lid/voeding/<deel>).
 const VOEDING={toevoegen:['vAdd',voedingToevoegen],gegeten:['eatenToday',(c,wrap)=>wrap.append(card(c,'',...eatenList(c,c.view.state)()))],schema:['vPlan',voedingSchema],
  recepten:['vRec',(c,wrap)=>{const RC=globalThis.FMZMemberRecepten;if(RC)wrap.append(RC.section(c));}],boodschappen:['vShop',(c,wrap)=>{const RC=globalThis.FMZMemberRecepten;if(RC)wrap.append(RC.listCard(c));}]};
 function voeding(c){
  const {h}=c,deel=Object.hasOwn(VOEDING,c.route?.a||'')?VOEDING[c.route.a]:null;
  if(!deel)return voedingHome(c);
  const wrap=h('div','wrap voed-deel');deel[1](c,wrap);
  return [kop(c,{title:t(c,deel[0]),sub:K.dateText(today(c),c.lang),back:K.href('voeding'),backText:t(c,'nutrition')}),wrap];
 }
 function voedingHome(c){
  const {h}=c,s=c.view.state,fs=s.foodSummary||{},tot=fs.totals||{},goal=fs.goal?.totals||{},mem=c.mem('voeding');
  const out=[kop(c,{title:t(c,'nutrition'),sub:K.dateText(today(c),c.lang)})];
  const wrap=h('div','wrap');out.push(wrap);
  const macro=(k,key)=>{const a=K.grams(tot[key]||0),b=K.grams(goal[key]||0);return h('div',null,h('div','rij',h('span',null,t(c,k)),h('b',null,a+(b?' / '+b:'')+' g')),bar(c,K.pct(a,b)));};
  const eatenRows=eatenList(c,s); // Youri 2026-12-28: tap the kcal card and see at once what you ate today
  wrap.append(card(c,'kcalkaart',h('button',{type:'button',class:'kcal-open'+(mem.eaten?' open':''),'aria-expanded':String(!!mem.eaten),'aria-label':t(c,mem.eaten?'eatenClose':'eatenOpen'),on:{click:()=>{mem.eaten=!mem.eaten;c.rerender();}}},h('div','rijtje',ring(c,K.kcal(tot.energy||0),K.kcal(goal.energy||0)),h('div','macro',macro('protein','protein'),macro('carbs','carb'),macro('fat','fat'))),
    h('span','maal-hint',t(c,mem.eaten?'eatenClose':'eatenOpen'),c.icon('pijl','chev'))),mem.eaten?h('div','kcal-gegeten',...eatenRows()):null,
   K.kcal(goal.energy||0)>0?null:h('a',{class:'link',href:K.href('schemas'),style:'display:inline-flex;align-items:center;min-height:44px;margin-top:6px'},t(c,'noGoal'))));
  const ate=K.eaten(s.records,(c.d.member?.log||{})[today(c)]?.extra),n=new Set(ate.map(e=>e.extra?'x'+(e.slot||''):e.meal)).size;
  const knop=(deel,icon,title,...sub)=>h('a',{class:'voed-tegel'+(deel==='toevoegen'?' vol':''),href:K.href('voeding',deel)},h('span','ico',c.icon(icon)),h('span','t',h('b',null,title),...sub.map(x=>h('span',null,x))),h('span',{class:'ga','aria-hidden':'true'},c.icon('pijl')));
  const RC=globalThis.FMZMemberRecepten,open=(c.d.member?.shop?.items||[]).filter(i=>!i.done).length,plan=K.meals(s.records).length;
  wrap.append(h('nav',{class:'voed-tegels','aria-label':t(c,'nutrition')},
   knop('toevoegen','plus',t(c,'vAdd'),t(c,'vAddSub'),...(plan?[t(c,'vElse')]:[])),
   knop('gegeten','vink',t(c,'eatenToday'),n?n===1?t(c,'vAte1'):t(c,'vAte',{n}):t(c,'vAteNone')),
   knop('schema','appel',t(c,'vPlan'),t(c,plan?'vPlanSub':'vPlanNone')),
   RC?knop('recepten','boek',t(c,'vRec'),t(c,'vRecSub',{n:RC.RECIPES.length})):null,
   RC?knop('boodschappen','lijst',t(c,'vShop'),open?t(c,'vShopSub',{n:open}):t(c,'vShopNone')):null));
  return out;
 }
 function voedingToevoegen(c,wrap){
  const {h}=c,mem=c.mem('voeding');
  if(K.meals(c.view.state.records).length)wrap.append(h('p','voed-uitleg',t(c,'vElse')));
  // zoeken + barcode
  const q=h('input',{type:'search',value:mem.query||'',placeholder:t(c,'searchFood'),'aria-label':t(c,'searchFood'),enterkeyhint:'search',
   on:{keydown:ev=>{if(ev.key==='Enter'){ev.preventDefault();c.food.search(ev.target.value);}},input:ev=>{c.food.typed(ev.target.value);}}});
  wrap.append(h('form',{class:'zoek',role:'search',on:{submit:ev=>{ev.preventDefault();c.food.search(q.value);}}},c.icon('zoek'),q,
   h('button',{type:'button',class:'scan'+(K.canScan(c.d.billing)?'':' slot'),'aria-label':t(c,'scan')+(K.canScan(c.d.billing)?'':' ('+t(c,'scanLocked')+')'),'aria-pressed':String(!!mem.scan),on:{click:()=>mem.scan?c.food.closeScan():c.food.openScan()}},c.icon('scan'),K.canScan(c.d.billing)?null:h('span',{class:'slotje','aria-hidden':'true'},c.icon('slot')))));
  // Scanner and results pop up here, right under the search bar (Youri 2026-12-28: they were below the fold).
  const choose=()=>{const cur=K.FOOD_SLOTS.includes(mem.slot)?mem.slot:K.slotNow(K.amsHour(Date.now()));
   return h('div',{class:'maaltijd-keuze',role:'group','aria-label':t(c,'addTo')},h('span','label',t(c,'addTo')),
    h('div','chips',...K.FOOD_SLOTS.map(sl=>h('button',{type:'button','aria-pressed':String(sl===cur),on:{click:()=>{mem.slot=sl;c.rerender();}}},t(c,'slot_'+sl)))));};
  const found=!!(mem.results||mem.unknown);
  if(mem.scan||found)wrap.append(h('div',{class:'zoekpop'+(found?' vol':'')},mem.scan?scanPanel(c,mem):null,found&&!mem.results?.error?choose():null,mem.results?resultsPanel(c,mem):null,mem.unknown?unknownPanel(c,mem):null));
  {const ml=globalThis.FMZMemberMaaltijd?.card(c);if(ml)wrap.append(ml);} // eten invoeren met Youri AI (member_v1/maaltijd.js)
  // Bij welke maaltijd (testklanten 2026-12-22): what the member adds goes with this meal; by default the meal of now.
  if(!found||mem.results?.error)wrap.append(choose());
  // Recently added: one tap adds the last portion again (Youri 2026-12-22).
  const recent=!mem.results&&!mem.unknown&&!mem.scan?K.recentFoods(c.d.member?.log,5):[];
  if(recent.length)wrap.append(card(c,'',h('p','vraag',t(c,'recentTitle')),...recent.map(it=>h('div','gegeten',
   h('span',null,h('b',null,it.name),h('span','label',K.thousands(Math.round(it.kcal*it.grams/100),c.lang)+' kcal · '+it.grams+' g')),
   h('button',{type:'button',class:'knop rand klein','aria-label':t(c,'addAgain',{g:it.grams})+' · '+it.name,on:{click:async ev=>{ev.currentTarget.disabled=true;
    const ok=await c.food.add(it,it.grams);if(ok)c.toast(t(c,'foodAdded',{n:it.name}));else{ev.currentTarget.disabled=false;c.toast(t(c,'notSaved'),true);}}}},c.icon('plus'),it.grams+' g')))));
 }
 function voedingSchema(c,wrap){
  const {h}=c,s=c.view.state,mem=c.mem('voeding'),list=K.meals(s.records);
  if(!list.length){wrap.append(schemaCta(c,'nutrition'));return;}
  {const ab=planAbout(c,c.d.member?.plans?.nutrition,false);if(ab)wrap.append(ab);}
  // maaltijden
  for(const m of list){
   const st=K.mealState(m),open=mem.open===m.id,kc=Math.round(K.mealEnergy(m)/1000);
   const toggle=h('button',{type:'button',class:st==='eaten'?'vinkje':'plus','aria-label':t(c,st==='eaten'?'eaten':'markEaten')+' · '+mealName(c,m),'aria-pressed':String(st==='eaten'),
    disabled:c.mealBusy(m.id)||null,on:{click:async ev=>{ev.currentTarget.disabled=true;const ok=await c.mealAll(m.id,st!=='eaten');if(!ok)c.toast(t(c,'notSaved'),true);}}},c.icon(st==='eaten'?'vink':'plus'));
   // Wens Youri 2026-12-22: make it obvious that a meal opens to show what to eat (hint text + arrow).
   const head=h('div','maal',h('button',{type:'button',class:'t maal-open'+(open?' open':''),style:'background:none;border:0;padding:0;text-align:left;color:inherit','aria-expanded':String(open),on:{click:()=>{mem.open=open?null:m.id;c.rerender();}}},
    h('b',null,mealName(c,m)),h('span',null,m.moment+' · '+K.thousands(kc,c.lang)+' kcal · '+m.items.map(r=>label(c,r.label)).join(', ')),
    h('span','maal-hint',t(c,open?'mealHide':'mealShow'),c.icon('pijl','chev'))),toggle);
   const body=open?h('div',{style:'margin-top:10px'},...m.items.map(r=>itemRow(c,r))):null;
   wrap.append(card(c,'',head,body));
  }
  wrap.append(h('a',{class:'kaart voed-anders',href:K.href('voeding','toevoegen')},c.icon('zoek'),h('span','t',t(c,'vElse')),c.icon('pijl','chev')));
 }
 // overzicht: wat je vandaag hebt gegeten
 const eatenList=(c,s)=>()=>{
  const {h}=c;
  const ate=K.eaten(s.records,(c.d.member?.log||{})[today(c)]?.extra),meals=K.meals(s.records);
  // plan items grouped per meal (one row each); food the member added stays one row per item, with remove
  const rows=[];
  for(const m of meals){const its=ate.filter(e=>!e.extra&&e.meal===m.id);if(!its.length)continue;
   rows.push(h('div','gegeten',h('span',null,h('b',null,mealName(c,m)+' · '+m.moment),h('span','label',its.map(e=>label(c,e.label)+' '+e.grams+' g').join(', '))),
    h('span','waarde',K.thousands(its.reduce((a,e)=>a+e.kcal,0),c.lang)+' kcal',
     // Testronde 4: a plan meal can be taken off again here too (Ontbijt had no ×, the food added by hand did).
     h('button',{type:'button',class:'weg','aria-label':t(c,'removeFood',{n:mealName(c,m)}),disabled:c.mealBusy?.(m.id)||null,on:{click:async ev=>{ev.currentTarget.disabled=true;
      if(!await c.mealAll(m.id,false))c.toast(t(c,'notSaved'),true);}}},c.icon('kruis')))));}
  // Testronde 3: food the member added (also what Youri AI read from words or a photo) is bundled per meal like the plan
  // items: one heading per meal with its total, each item below it with its own remove button.
  const extra=ate.filter(x=>x.extra);
  for(const sl of [...K.FOOD_SLOTS,null]){
   const its=extra.filter(e=>(K.FOOD_SLOTS.includes(e.slot)?e.slot:null)===sl);if(!its.length)continue;
   rows.push(h('div',{class:'gegeten-groep',role:'group','aria-label':sl?t(c,'slot_'+sl):t(c,'addedByYou')},
    h('div','gegeten',h('span',null,h('b',null,sl?t(c,'slot_'+sl):t(c,'addedByYou')),h('span','label',its.map(e=>e.name+' '+e.grams+' g').join(', '))),
     h('span','waarde',K.thousands(its.reduce((a,e)=>a+e.kcal,0),c.lang)+' kcal')),
    ...its.map(e=>h('div','gegeten sub',h('span',null,h('span',null,e.name),h('span','label','· '+e.grams+' g')),
     h('span','waarde',K.thousands(e.kcal,c.lang)+' kcal',h('button',{type:'button',class:'weg','aria-label':t(c,'removeFood',{n:e.name}),on:{click:async ev=>{ev.currentTarget.disabled=true;if(!await c.food.remove(e.id))c.toast(t(c,'notSaved'),true);}}},c.icon('kruis')))))));
  }
  return rows.length?[...rows,h('div','gegeten totaal',h('b',null,t(c,'total')),h('b','waarde',K.thousands(ate.reduce((a,e)=>a+e.kcal,0),c.lang)+' kcal'))]:[h('p','leeg',t(c,'eatenNone'))];
 };
 function itemRow(c,r){
  const {h}=c,key=r.id+':grams',val=c.input[key]??(r.actual.grams??r.planned.grams);
  const g=h('input',{class:'veld',type:'number',inputmode:'numeric',min:String(r.planned.bounds?.min??0),max:String(r.planned.bounds?.max??5000),value:String(val),'aria-label':label(c,r.label)+' '+t(c,'portion'),on:{input:ev=>{c.input[key]=ev.target.value;}}});
  const state=r.actual.state;
  return h('div',{style:'padding:10px 0;border-top:1px solid var(--lijn)'},
   h('p',{style:'font-weight:600'},label(c,r.label)),
   h('p','label',t(c,'planned')+': '+r.planned.grams+' g · '+Math.round((r.planned.per100?.energy||0)/1000)+' kcal '+t(c,'per100')),
   state==='eaten'?h('p',{class:'status ja'},c.icon('vink'),t(c,'eatenLine',{g:r.actual.grams,k:Math.round((r.planned.per100?.energy||0)*r.actual.grams/100/1000)}))
    :state==='not_eaten'?h('p',{class:'status'},t(c,'notEatenLine')):null,
   h('div',{class:'veldrij',style:'margin-top:8px'},g,
    h('button',{type:'button',class:'knop vol klein',on:{click:async ev=>{const p=K.portion(g.value);if(p.error)return c.toast(t(c,p.error),true);const n=p.grams;ev.currentTarget.disabled=true;
     const ok=await c.record(r.id,{state:'eaten',grams:n});if(ok)delete c.input[key];else{ev.currentTarget.disabled=false;c.toast(t(c,'notSaved'),true);}}}},t(c,state==='eaten'?'changeEaten':'eaten'))),
   h('div',{class:'chips',style:'margin-top:8px'},
    h('button',{type:'button','aria-pressed':String(state==='not_eaten'),on:{click:async()=>{const ok=await c.record(r.id,state==='not_eaten'?{state:'missing',grams:null}:{state:'not_eaten',grams:0});if(!ok)c.toast(t(c,'notSaved'),true);}}},t(c,'notEaten'))));
 }
 function scanPanel(c,mem){
  const {h}=c;
  const code=h('input',{class:'veld',type:'text',inputmode:'numeric',pattern:'[0-9]*',maxlength:'14',value:mem.code||'','aria-label':t(c,'typeCode'),placeholder:t(c,'typeCode'),on:{input:ev=>{mem.code=ev.target.value.replace(/\D/g,'');}}});
  if(mem.locked)return card(c,'',h('p','vraag',t(c,'scanLocked')),
   h('a',{class:'knop vol klein',href:K.href('abonnement'),style:'margin-top:10px;display:inline-flex'},t(c,'seeSubs')),
   h('button',{type:'button',class:'link',on:{click:()=>c.food.closeScan()}},t(c,'close')));
  return card(c,mem.camera?'scanvak':'',
   mem.camera?h('button',{type:'button',class:'camera','aria-label':t(c,'stopCam'),on:{click:()=>c.food.closeScan()}},c.food.video(),h('span','camera-stop',t(c,'tapStop'))):null,
   h('p','label',mem.camera?t(c,'pointCamera'):mem.starting?t(c,'cameraLoading'):t(c,'noCamera')),
   mem.camera?h('p','label scan-tip',t(c,'scanTip')):null,
   h('form',{class:'veldrij',style:'margin-top:10px',on:{submit:ev=>{ev.preventDefault();c.food.barcode(code.value);}}},code,h('button',{type:'submit',class:'knop vol klein'},t(c,'find'))),
   mem.camera?null:h('button',{type:'button',class:'link',on:{click:()=>c.food.closeScan()}},t(c,'close')));
 }
 function gramsField(c,key,start){
  const {h}=c;return h('input',{class:'veld',type:'number',inputmode:'numeric',min:'1',max:'5000',value:String(c.input[key]??start),'aria-label':t(c,'portion')+' (g)',on:{input:ev=>{c.input[key]=ev.target.value;}}});
 }
 function resultsPanel(c,mem){
  const {h}=c,res=mem.results;
  if(res.error)return card(c,'',h('p','leeg',res.error),h('button',{type:'button',class:'link',on:{click:()=>{mem.results=null;c.rerender();}}},t(c,'close')));
  const items=res.items||[],off=items.some(it=>it.source==='off');
  return card(c,'',h('p','vraag',t(c,'results')),
   ...items.map(it=>{
    const k=K.foodKey(it),pick=mem.pick===k,key='add:'+k,unit=it.unit==='ml'?'ml':'g';
    const g=pick?gramsField(c,key,100):null;
    const sub=[it.brand,it.size].filter(Boolean).join(' · ');
    return h('div',{class:'vondst'},
     h('button',{type:'button',class:'maal',style:'width:100%;background:none;border:0;padding:0;text-align:left;color:inherit','aria-expanded':String(pick),on:{click:()=>{mem.pick=pick?null:k;c.rerender();}}},
      h('span','t',h('b',null,it.name+(it.own?' · '+t(c,'ownProduct'):'')),sub?h('span',{class:'merk'},sub):null,
       h('span',null,Math.round(it.kcal)+' kcal · '+K.decimal(it.protein,1,c.lang)+' g '+t(c,'protein').toLowerCase()+' '+(unit==='ml'?t(c,'per100ml'):t(c,'per100')))),c.icon('plus','chev')),
     pick&&K.portionsOf(it,c.lang).length?h('div',{class:'chips',style:'margin-top:8px'},...K.portionsOf(it,c.lang).map(p=>h('button',{type:'button',
      on:{click:()=>{c.input[key]=String(p.grams);if(g)g.value=String(p.grams);}}},p.label+' · '+p.grams+' '+unit))):null,
     pick?h('div',{class:'veldrij',style:'margin-top:8px'},g,h('button',{type:'button',class:'knop vol klein',on:{click:async ev=>{
      const p=K.portion(g.value);if(p.error)return c.toast(t(c,p.error),true);ev.currentTarget.disabled=true;
      const ok=await c.food.add(it,p.grams);if(ok){delete c.input[key];c.toast(t(c,'foodAdded',{n:it.name}));}else{ev.currentTarget.disabled=false;c.toast(t(c,'notSaved'),true);}}}},t(c,'add'))):null);
   }),
   res.busy?h('p',{class:'label','aria-live':'polite',style:'margin-top:10px'},t(c,'searchingMore')):null,
   h('p',{class:'label',style:'margin-top:10px'},t(c,'guideValues')),
   off?h('p',{class:'label bron'},t(c,'offSource')):null,items.some(it=>it.source==='bls')?h('p',{class:'label bron'},t(c,'blsSource')):null,
   h('button',{type:'button',class:'link',on:{click:()=>{mem.results=null;mem.pick=null;c.rerender();}}},t(c,'close')));
 }
 // A barcode the member has not saved yet: copy the values from the package once.
 function unknownPanel(c,mem){
  const {h}=c,u=mem.unknown,v=c.input.product||(c.input.product={});
  const field=(k,lab,mode)=>h('label','veldlabel',h('span','label',lab),h('input',{class:'veld',type:'text',inputmode:mode,value:v[k]??'',on:{input:ev=>{v[k]=ev.target.value;}}}));
  const g=gramsField(c,'add:new',100);
  return card(c,'',h('p','vraag',t(c,'newProduct')),h('p','label',u.known?t(c,'newProductKnown'):t(c,'newProductHelp',{code:u.barcode})),
   field('name',t(c,'productNameLabel'),'text'),
   h('div','vier',field('kcal','kcal','numeric'),field('protein',t(c,'protein')+' (g)','decimal'),field('carbs',t(c,'carbs')+' (g)','decimal'),field('fat',t(c,'fat')+' (g)','decimal')),
   h('label','veldlabel',h('span','label',t(c,'portionEaten')),g),
   h('button',{type:'button',class:'knop vol',style:'width:100%;margin-top:12px',on:{click:async ev=>{
    const r=K.productInput({...v,barcode:u.barcode});if(r.error)return c.toast(t(c,r.error),true);
    const p=K.portion(g.value);if(p.error)return c.toast(t(c,p.error),true);ev.currentTarget.disabled=true;
    const ok=await c.food.saveProduct(r.product,p.grams);if(ok){c.input.product={};delete c.input['add:new'];c.toast(t(c,'foodAdded',{n:r.product.name}));}
    else{ev.currentTarget.disabled=false;c.toast(t(c,'notSaved'),true);}}}},t(c,'saveAndAdd')),
   h('button',{type:'button',class:'link',on:{click:()=>{mem.unknown=null;c.input.product={};delete c.input['add:new'];c.rerender();}}},t(c,'close')));
 }

 // ---------- Herstel ----------
 function herstel(c){
  const {h}=c,m=c.d.member||{},day=today(c),mem=c.mem('herstel');
  const out=[kop(c,{title:t(c,'recovery'),sub:K.dateText(day,c.lang)})];
  const wrap=h('div','wrap');out.push(wrap);
  // slaap
  // Sleep and feel are saved in the member's own document (browsertest 2026-12-22: the classic path saved nothing).
  // Empty until filled in: no made-up hours; the first tap starts from 7u 30.
  {const saved=m.sleep?.[day]??null,v=mem.sleep??saved;
   const set=n=>{mem.sleep=Math.max(0,Math.min(1440,n));c.rerender();};
   wrap.append(card(c,'',h('p','vraag',t(c,'sleepQ')),
    h('div','stepper',h('button',{type:'button',class:'min','aria-label':'-15 min',on:{click:()=>set((v??450)-15)}},c.icon('min')),
     h('div',{style:'text-align:center','aria-live':'polite'},h('b',null,v===null?'—':K.sleepText(v,c.lang))),h('button',{type:'button',class:'min','aria-label':'+15 min',on:{click:()=>set((v??450)+15)}},c.icon('plus'))),
    v!==null&&v!==saved?h('button',{type:'button',class:'knop vol',style:'margin-top:12px',on:{click:async ev=>{ev.currentTarget.disabled=true;
     if(await c.member('member_sleep',{day,minutes:v})){mem.sleep=undefined;c.toast(t(c,'saved'));}else ev.currentTarget.disabled=false;}}},t(c,'sleepSave')):null));}
  // gevoel
  {const val=m.feel?.[day]??null,cur=val===null?-1:val<=4?0:val<=7?1:2;
   wrap.append(card(c,'',h('p','vraag',t(c,'feelQ')),h('div','chips',...FEEL.map((score,j)=>h('button',{type:'button','aria-pressed':String(j===cur),on:{click:async()=>{
    if(await c.member('member_feel',{day,value:score}))c.toast(t(c,'feelSaved'));}}},K.W.feel[c.lang][j])))));}
  // spierpijn
  const sore=m.sore?.[day],sc=sore===undefined?-1:SORE.indexOf(SORE.reduce((a,b)=>Math.abs(b-sore)<Math.abs(a-sore)?b:a));
  wrap.append(card(c,'',h('p','vraag',t(c,'soreQ')),h('div','chips',...SORE.map((v,j)=>h('button',{type:'button','aria-pressed':String(j===sc),on:{click:()=>c.member('member_sore',{day,value:v})}},K.W.sore[c.lang][j]))),
   sc===3?h('p','notitie',c.icon('info'),t(c,'injuryNote')):null));
  // gewicht van vandaag: niet verplicht (Youri 2026-12-28). Zelfde meting als bij Voortgang, dus de andere maten van die dag blijven staan.
  {const row=(m.body||[]).find(b=>b.day===day),was=row?.weight??null;
   const kg=h('input',{class:'veld',type:'text',inputmode:'decimal',autocomplete:'off',maxlength:'6',name:'dag-gewicht',value:String(mem.weight??(was===null?'':String(was).replace('.',c.lang===1?'.':','))),
    placeholder:'kg','aria-label':t(c,'weight')+' (kg)',on:{input:ev=>{mem.weight=ev.target.value;}}});
   wrap.append(card(c,'',h('p','vraag',t(c,'weightQ')),h('form',{class:'veldrij',on:{submit:async ev=>{ev.preventDefault();const s=String(kg.value).trim().replace(',','.');
     if(s===''&&was===null){mem.weight=undefined;return;}
     const n=s===''?null:/^\d{2,3}(\.\d+)?$/.test(s)?Math.round(Number(s)*10)/10:NaN;
     if(n!==null&&!(n>=20&&n<=400))return c.toast(t(c,'notSaved'),true);
     const rest={waist:row?.waist??null,chest:row?.chest??null,hips:row?.hips??null},leeg=n===null&&Object.values(rest).every(v=>v===null);
     if(await(leeg?c.member('member_body_remove',{day}):c.member('member_body',{day,weight:n,...rest}))){mem.weight=undefined;c.toast(t(c,'saved'));}}}},
    kg,h('button',{type:'submit',class:'knop vol klein'},t(c,'save'))),h('p',{class:'label',style:'margin-top:8px'},t(c,'weightOpt'))));}
  // water
  const water=m.water?.[day]||0,goal=m.goals?.water||2000,glasses=Math.max(8,Math.ceil(goal/250)),full=Math.round(water/250);
  wrap.append(card(c,'',h('div',{class:'rijtje',style:'justify-content:space-between'},h('p',{class:'vraag',style:'margin:0'},t(c,'water')),h('p','waarde',K.litres(water,c.lang),h('small',null,' / '+K.litres(goal,c.lang)+' L'))),
   h('p',{class:'label',style:'margin:4px 0 10px'},t(c,'tapGlass')),
   h('div','glazen',...Array.from({length:glasses},(_,j)=>h('button',{type:'button',class:j<full?'vol':'','aria-label':((j+1)*250)+' ml','aria-pressed':String(j<full),
    on:{click:()=>c.member('member_water',{day,ml:j+1===full?j*250:(j+1)*250})}})))));
  // stappen
  const steps=m.steps?.[day],sv=mem.steps??(steps??'');
  const inp=h('input',{class:'veld',type:'text',inputmode:'numeric',autocomplete:'off',value:String(sv),placeholder:'0','aria-label':t(c,'steps'),on:{input:ev=>{mem.steps=ev.target.value;}}});
  wrap.append(card(c,'',h('p','vraag',t(c,'stepsQ')),h('form',{class:'veldrij',on:{submit:async ev=>{ev.preventDefault();const n=K.stepsIn(inp.value);
    if(!Number.isSafeInteger(n)||n<0||n>100000)return c.toast(t(c,'notSaved'),true);if(await c.member('member_steps',{day,steps:n}))mem.steps=undefined;}}}, // fase 12: keep the typed value when saving fails
   inp,h('button',{type:'submit',class:'knop vol klein'},t(c,'save'))),h('p',{class:'label',style:'margin-top:8px'},t(c,'stepsNote')),
   h('p',{class:'label'},t(c,'goalSteps',{n:K.thousands(m.goals?.steps||8000,c.lang)}))));
  {const dg=globalThis.FMZMemberDoelen?.bewerk(c);if(dg)wrap.append(dg);} // dagdoelen zien en zelf aanpassen
  return out;
 }

 // ---------- Voortgang ----------
 function voortgang(c){
  const {h}=c,m=c.d.member||{},a=c.d.achieve,mem=c.mem('voortgang'),tab=mem.tab||'weight';
  const out=[kop(c,{title:t(c,'progress'),sub:t(c,'sinceStart')})];
  const wrap=h('div','wrap');out.push(wrap);
  const cur=a?.streak?.current||0;
  wrap.append(card(c,'fjord',h('div','rijtje',h('span','ico',c.icon('vuur')),h('div',null,h('p','label',t(c,'streak')),
   h('p','groot',cur?cur+' '+t(c,cur===1?'weekInRow':'weeksInRow'):t(c,'noStreak')))),
   h('div',{class:'streak','aria-hidden':'true'},...Array.from({length:8},(_,j)=>h('i',{class:j>=8-Math.min(cur,8)?'ja':''})))));
  {const dg=globalThis.FMZMemberDoelen?.kaart(c);if(dg)wrap.append(dg);} // dagdoelen hier en niet bij het schema (Youri 2027-01-02)
  wrap.append(h('div',{class:'tabjes',role:'tablist'},...[['weight','weight'],['measures','measures'],['strength','strength']].map(([k,w])=>
   h('button',{type:'button',role:'tab','aria-selected':String(tab===k),on:{click:()=>{mem.tab=k;c.rerender();}}},t(c,w)))));
  const body=(m.body||[]).slice().sort((x,y)=>x.day.localeCompare(y.day));
  if(tab==='weight'){
   const pts=body.filter(b=>b.weight!==null).map(b=>({day:b.day,value:b.weight}));
   if(c.d.member&&WN())wrap.append(...WN().weightTables(c,body,{card}));
   if(!pts.length)wrap.append(card(c,'',h('p','leeg',t(c,'noMeasure'))));
   else{
    const ch=K.chart(pts,340,130,14),first=pts[0].value,last=pts.at(-1).value,diff=K.decimal(last-first,1,c.lang);
    wrap.append(card(c,'grafiek',h('div',{class:'rijtje',style:'justify-content:space-between'},h('div',null,h('p','label',t(c,'weightNow')),h('p','waarde',K.decimal(last,1,c.lang),h('small',null,' kg'))),
      pts.length>1?h('span','pil',(last-first>0?'+':'')+diff+' kg'):null),
     c.svg(`<path d="${ch.path}" fill="none" stroke="var(--fjord)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`+ch.dots.map(d=>`<circle cx="${d.x}" cy="${d.y}" r="4.5" fill="var(--wit)" stroke="var(--fjord)" stroke-width="2.5"/>`).join(''),
      {viewBox:'0 0 340 130',role:'img','aria-label':t(c,'weight')+': '+pts.map(p=>K.shortDate(p.day,c.lang)+' '+K.decimal(p.value,1,c.lang)+' kg').join(', ')}),
     h('div',{class:'rijtje',style:'justify-content:space-between'},h('span','label',K.shortDate(pts[0].day,c.lang)),h('span','label',K.shortDate(pts.at(-1).day,c.lang)))));
    const wc=WN()?.weightCard(c,pts,{card});if(wc)wrap.append(wc); // gewicht per week
   }
  }else if(tab==='measures'){
   const rows=body.slice().reverse().slice(0,12);
   wrap.append(card(c,'',!rows.length?h('p','leeg',t(c,'noMeasure')):null,...rows.map(b=>h('div','meting',h('b',null,K.dateText(b.day,c.lang,{weekday:false})),
    h('span','label',[b.weight!==null?K.decimal(b.weight,1,c.lang)+' kg':null,b.waist!==null?t(c,'waist')+' '+b.waist:null,b.chest!==null?t(c,'chest')+' '+b.chest:null,b.hips!==null?t(c,'hips')+' '+b.hips:null].filter(Boolean).join(' · '))))));
  }else if(globalThis.FMZMemberRecords&&Object.keys(m.progress?.lifts||{}).length){
   // Records (PR's) kept by the server: they stay when the schema changes (member_v1/records.js).
   wrap.append(...globalThis.FMZMemberRecords.tab(c,m.progress,{card,shortDate:K.shortDate}));
  }else{
   const best=K.bestLifts(c.view.state.records,m.log).map(b=>({name:label(c,b.label),load:b.load,reps:b.reps,unit:b.unit,day:b.day}));
   wrap.append(card(c,'',!best.length?h('p','leeg',t(c,'noStrength')):null,...best.map(b=>h('div','meting',h('b',null,b.name),h('span','label',t(c,'bestSet')+': '+K.kilo(b.load,c.lang)+' '+b.unit+' × '+b.reps+' · '+K.shortDate(b.day,c.lang))))));
  }
  wrap.append(h('a',{class:'knop rand',href:K.href('metingen'),style:'margin-bottom:12px'},c.icon('plus'),t(c,'addMeasure')));
  // foto's
  const photos=c.d.photos?.photos||[];
  wrap.append(card(c,'',h('div',{class:'rijtje',style:'justify-content:space-between'},h('p',{class:'vraag',style:'margin:0'},t(c,'photos')),
   m.client&&c.d.consent?.consent?h('label',{class:'pil',style:'cursor:pointer'},c.icon('camera'),t(c,'addPhoto'),h('input',{type:'file',accept:'image/jpeg,image/png,image/webp',class:'sr',on:{change:ev=>c.photo(ev.target.files?.[0])}})):null),
   !m.client?h('p',{class:'label',style:'margin-top:6px'},t(c,'photosPt')):!c.d.consent?.consent?h('p',{class:'label',style:'margin-top:6px'},t(c,'consentNeeded')):null,
   photos.length?h('div','fotos',...photos.slice(0,9).map(p=>h('figure',null,c.photoImg(p),h('figcaption',null,K.shortDate(K.amsDay(p.at),c.lang))))):null,
   ...photos.filter(p=>p.comment).slice(0,2).map(p=>h('p','notitie',c.icon('chat'),t(c,'youriSaid')+' '+p.comment))));
  // fotocheck door Youri AI (alleen Youri AI-leden zonder PT; PT-klanten beoordeelt Youri zelf)
  // (a PT client sees it only when old Youri AI photos are left, to delete them)
  const FC=globalThis.FMZMemberFotocheck;if(FC){const n=FC.card(c);if(n)wrap.append(n);}
  // Ask Youri AI about your progress (Youri 2026-12-22): opens the chat with the question filled in.
  {const ai=c.d.billing?.tier==='ai'||c.isOwner,AK=globalThis.FMZMemberAiChoice;
   wrap.append(h('a',{class:'kaart fjord cta',href:K.href('ai'),style:'margin-bottom:12px',on:{click:ev=>{ev.preventDefault();
     if(!ai&&AK&&AK.needed(c.d.billing,c.isOwner)){c.mem('aikeuze').open=true;c.rerender();return;}
     const q=t(c,'askProgressQ');c.mem('coach').draft=q;c.mem('ai').draft=q;c.go('ai');}}},
    h('img',{src:c.img.ai,alt:'',width:'52',height:'52',class:'intake-foto'}),
    h('div',null,h('h2',null,t(c,'askProgress')),h('p',null,t(c,'askProgressSub'))),c.icon('pijl')));}
  // prestaties
  // record badges: one per record plus milestones (member_v1/records.js)
  if(globalThis.FMZMemberRecords)wrap.append(globalThis.FMZMemberRecords.badgeCard(c,m.progress,{card}));
  const bs=K.badges(a,c.lang);
  if(bs.length){
   const got=bs.filter(b=>b.earned).length,ico={train:'dumbbell',streak:'vuur',month:'cal'};
   wrap.append(card(c,'',h('div',{class:'rij',style:'align-items:baseline'},h('p',{class:'vraag',style:'margin:0'},t(c,'achievements')),h('span','label',t(c,'badgeCount',{n:got,m:bs.length}))),
    h('ul',{class:'badges',role:'list'},...bs.map((b,i)=>h('li',{class:'badge k-'+b.kind+' n-'+b.id+(b.earned?' ja':''),style:'--p:'+(b.now?Math.round(b.now/b.goal*100):0)+';--i:'+i,'aria-label':b.title+' · '+(b.earned?t(c,'badgeGot'):t(c,'badgeOpen')),
      on:{click:ev=>{const el=ev.currentTarget;el.classList.remove('wiebel');void el.offsetWidth;el.classList.add('wiebel');}}},
     h('span','rozet',(()=>{const f=h('span','medaille');f.innerHTML=K.mini(K.badgePose(b.id));return f;})(),
      h('span','nr',b.kind==='month'?b.first:String(b.goal)),b.earned?h('span',{class:'vonk','aria-hidden':'true'}):null),
     h('b','naam',b.title),
     h('span','label',b.earned?(b.day?K.shortDate(b.day,c.lang):t(c,'badgeGot')):b.now!==null?t(c,'badgeNow',{n:b.now,m:b.goal}):t(c,'badgeOpen')))))));
  }
  return out;
 }

 // ---------- Metingen (invoer) ----------
 function metingen(c){
  const {h}=c,day=today(c),m=c.d.member||{},prev=(m.body||[]).find(b=>b.day===day)||{},mem=c.mem('metingen');
  const out=[kop(c,{title:t(c,'addMeasure'),back:K.href('voortgang')})];
  const wrap=h('div','wrap');out.push(wrap);
  // Fase 12: typed values live in the screen memory, so a repaint or a failed save never loses them.
  const keep=ev=>{mem.body={...mem.body,[ev.target.name]:ev.target.value};};
  const f=(name,lbl,unit,val,step)=>h('label',null,lbl+' ('+unit+')',h('input',{class:'veld',type:'number',inputmode:'decimal',step,name,min:'20',max:name==='weight'?'400':'300',
   value:String(mem.body?.[name]??val??''),on:{input:keep}}));
  const form=h('form',{on:{submit:async ev=>{ev.preventDefault();const fd=new FormData(ev.currentTarget);await metingenSave(c,k=>fd.get(k));}}},
   h('div','velden',h('label',{style:'grid-column:1/-1'},t(c,'date'),h('input',{class:'veld',type:'date',name:'day',value:String(mem.body?.day??day),max:day,on:{input:keep}})),
    f('weight',t(c,'weight'),'kg',prev.weight,'0.1'),f('waist',t(c,'waist'),'cm',prev.waist,'0.5'),f('chest',t(c,'chest'),'cm',prev.chest,'0.5'),f('hips',t(c,'hips'),'cm',prev.hips,'0.5')),
   h('button',{type:'submit',class:'knop vol',style:'margin-top:16px'},t(c,'measureSave')));
  wrap.append(card(c,'',form));
  return out;
 }

 // Save the measurement form; get(name) returns the field text. Kept values are cleared only on success.
 async function metingenSave(c,get){
  const v=k=>{const s=String(get(k)||'').replace(',','.').trim();return s===''?null:Number(s);};
  const rec={day:String(get('day')),weight:v('weight'),waist:v('waist'),chest:v('chest'),hips:v('hips')};
  if(!K.isDayLike(rec.day)||[rec.weight,rec.waist,rec.chest,rec.hips].every(x=>x===null)||[rec.weight,rec.waist,rec.chest,rec.hips].some(x=>x!==null&&!Number.isFinite(x))){c.toast(t(c,'notSaved'),true);return false;}
  const ok=await c.member('member_body',rec);
  if(ok){delete c.mem('metingen').body;c.toast(t(c,'saved'));c.go('voortgang');}
  return ok;
 }

 // ---------- Profiel ----------
 function profiel(c){
  const {h}=c,b=c.d.billing,pref=c.pref||c.view.state.preferences||{language:'nl',theme:'light',units:'metric'},m=c.d.member||{};
  const tier=b?.source==='personal_coaching'?'pt':b?.tier||'free';
  const tierText=label(c,K.W.tiers[tier]||K.W.tiers.free)+(b?.trial?' · '+t(c,'trialLeft',{n:b.trial.daysLeft}):' · '+t(c,'active'));
  const out=[h('header','kop klein',h('div','rij',h('a',{class:'terug',href:K.href('vandaag')},c.icon('terug'),t(c,'today'))),
   h('div','profielkop',h('span','avatar',c.initial),h('div',null,h('h1',{style:'margin:0;font-size:26px'},c.firstName||t(c,'profile')),h('p','sub',tierText))))];
  const wrap=h('div','wrap');out.push(wrap);
  const row=(icon,title,sub,attrs,right)=>h(attrs?.href?'a':'button',{class:'r',type:attrs?.href?null:'button',...attrs},h('span','ico',c.icon(icon)),h('span','t',h('b',null,title),sub?h('span',null,sub):null),right===undefined?c.icon('pijl','chev'):right);
  const appts=(c.d.agenda?.rows||[]).filter(r=>r.status==='planned'&&r.date>=(c.d.agenda?.today||'')).length;
  wrap.append(h('div','lijst',
   row('lijn',t(c,'planChange'),t(c,'planChangeSub'),{on:{click:()=>{const IN=globalThis.FMZMemberIntake;if(IN&&(IN.forAi(c)||c.isOwner))IN.restart(c);else c.go('schemas');}}}),
   m.client?row('cal',t(c,'appts'),appts?t(c,'apptCount',{n:appts}):t(c,'apptNone'),{href:K.href('afspraken')}):null,
   row('dumbbell',t(c,'history'),t(c,'historySub'),{href:K.href('historie')}),
   row('bel',t(c,'notifications'),t(c,'notifSub'),{href:K.href('meldingen')})));
  const sw=(on,fn,lbl)=>h('button',{type:'button',class:'toggle',role:'switch','aria-checked':String(on),'aria-label':lbl,on:{click:fn}});
  const sel=(value,opts,fn,lbl)=>h('select',{'aria-label':lbl,on:{change:ev=>fn(ev.target.value)}},...opts.map(([v,l])=>h('option',{value:v,selected:v===value},l)));
  wrap.append(h('div','lijst',
   h('div','r',h('span','ico',c.icon('maan')),h('span','t',h('b',null,t(c,'dark'))),sw(pref.theme==='dark',()=>c.prefs({...pref,theme:pref.theme==='dark'?'light':'dark'}),t(c,'dark'))),
   h('div','r',h('span','ico',c.icon('chat')),h('span','t',h('b',null,t(c,'language'))),sel(pref.language,[['nl','Nederlands'],['en','English'],['de','Deutsch']],v=>c.prefs({...pref,language:v}),t(c,'language'))),
   h('div','r',h('span','ico',c.icon('liniaal')),h('span','t',h('b',null,t(c,'units'))),sel(pref.units,[['metric',t(c,'metric')],['imperial',t(c,'imperial')]],v=>c.prefs({...pref,units:v}),t(c,'units'))),
   WN()&&c.setTextSize?WN().sizeRow(c,c.textSize||'normaal',c.setTextSize):null)); // tekstgrootte
  {const inv=WN()?.inviteBlock(c);if(inv)wrap.append(inv);} // vriend uitnodigen (growth_v1)
  wrap.append(h('div','lijst',
   row('lint',t(c,'subscription'),tierText,{on:{click:()=>c.go('abonnement')}}),
   // AI-tegoed: what is left; details and the extra pack live in Abonnement.
   b?.aiCredit?.access?row('ster',t(c,'aiCredit'),b.aiCredit.total<=0?creditEmptyText(c,b.aiCredit):b.aiCredit.monthly>0?creditSubText(c,b.aiCredit)+(b.aiCredit.packLeft?t(c,'aiCreditPack',{n:b.aiCredit.packLeft}):''):t(c,'aiCreditPack',{n:b.aiCredit.packLeft}).replace(/^ \+ /,''),{on:{click:()=>c.go('abonnement')},'data-ai-credit':''}):null,
   m.client?h('div','r',h('span','ico',c.icon('sleutel')),h('span','t',h('b',null,t(c,'privacy')),h('span',null,t(c,c.d.consent?.consent?'shareOn':'shareOff'))),
    sw(!!c.d.consent?.consent,()=>c.consent(!c.d.consent?.consent),t(c,'shareOn'))):null,
   // Privacy and the Youri AI consent are for everyone (testklanten 2026-12-22: "Alleen bij Personal Coaching" hid them):
   // the privacy statement, and the AI consent (details and withdrawing on Mijn schema's).
   row('sleutel',m.client?t(c,'privacyDoc'):t(c,'privacy'),t(c,'privacyDocSub'),{href:PRIVACY_URL,target:'_blank',rel:'noopener'}),
   globalThis.FMZMemberPrivacy?globalThis.FMZMemberPrivacy.row(c):null, // Mijn gegevens: downloaden of account verwijderen (AVG, R7)
   row('ster',t(c,'aiConsentRow'),t(c,c.d.coach?.consent?'aiConsentOn':'aiConsentOff'),{on:{click:()=>c.go('schemas')}}),
   globalThis.FMZMemberIntake?.healthRow?.(c,sw)||null, // R7: own consent for the health answers; withdrawing wipes them
   globalThis.FMZMemberTour?row('info',globalThis.FMZMemberTour.againText(c).title,globalThis.FMZMemberTour.againText(c).sub,{on:{click:()=>globalThis.FMZMemberTour.start(c)}}):null,
   globalThis.FMZMemberBronnen?globalThis.FMZMemberBronnen.row(c):null, // waar de adviezen op rusten (App Review 1.4.1)
   c.isOwner?row('info',t(c,'classic'),t(c,'classicSub'),{on:{click:()=>c.classic('today',true)}}):null, // oude schermen: alleen nog voor Youri
   c.isOwner?row('huis',t(c,'owner'),null,{on:{click:()=>c.openOwner()}}):null,
   h('button',{type:'button',class:'r rood',on:{click:()=>c.logout()}},h('span','ico',c.icon('uit')),h('span','t',h('b',null,t(c,'logout'))),null)));
  if(globalThis.FMZMemberUitleg)wrap.append(globalThis.FMZMemberUitleg.list(c)); // uitlegkaartjes (member_v1/uitleg.js)
  wrap.append(h('p','notitie',t(c,'counting'))); // fase 11: anonymous usage counts (privacy)
  return out;
 }

 // ---------- Abonnement ----------
 // The payment panel (billing_v1/ui.js) in the app's own look. It is built once and the same
 // node is put back on every repaint, so a half-filled form (code, tick box) is never lost.
 function abonnement(c){
  const {h}=c,m=c.mem('abonnement');
  const out=[kop(c,{title:t(c,'subscription'),back:K.href('profiel')})];
  const B=globalThis.FMZBilling;
  if(!B||!c.doc){out.push(h('div','wrap',card(c,'',h('p','leeg',K.W.failed[c.lang]))));return out;}
  if(m.ctrl&&m.lang!==c.lang){try{m.ctrl.destroy();}catch{}m.ctrl=null;}
  if(!m.ctrl){
   m.host=c.doc.createElement('div');m.host.className='abo';m.lang=c.lang;
   const returned=m.taken?null:B.takeReturn();m.taken=true;
   m.ctrl=B.create({document:c.doc,host:m.host,language:()=>c.lang,returned,
    request:(op,input)=>c.req(op,input),
    onChanged:()=>c.load(['billing','member','consent']), // a yes to Youri's invitation: the sharing switch in Profiel shows at once
    onPaid:()=>{try{globalThis.FMZInstall?.offer({document:c.doc,language:()=>c.lang,reason:'paid'});}catch{}}});
  }
  // New billing data (trial started on Vandaag or in Youri AI, or this panel's own change): the panel reads it again.
  else if(m.seen!==c.d.billing&&m.seen!==undefined)m.ctrl.refresh?.();
  m.seen=c.d.billing;
  out.push(h('div','wrap',m.host));
  return out;
 }

 // ---------- Meldingen ----------
 function meldingen(c){
  const {h}=c,items=[];
  for(const n of c.d.achieve?.notifications||[])items.push({key:n.key,day:n.day,...noticeText(c,n),icon:n.category==='afspraak'?'cal':n.category==='streak'?'vuur':n.category==='weekupdate'?'ster':'lint',href:n.category==='weekupdate'||String(n.key).includes('duw-schema-')?K.href('ai'):null});
  for(const n of c.d.notify?.messages||[])items.push({key:'ai:'+(n.id||n.key),day:n.date||n.day||'',title:n.title||t(c,'ai'),body:n.body||n.text||'',icon:'ster'});
  if(c.d.member?.unread)items.unshift({key:'chat',day:today(c),title:t(c,'from'),body:'',icon:'chat',href:K.href('chat')});
  const out=[kop(c,{title:t(c,'notifications'),back:K.href('vandaag')})];
  const wrap=h('div','wrap');out.push(wrap);
  if(!items.length)wrap.append(card(c,'',h('p','leeg',t(c,'meldEmpty'))));
  for(const n of items.sort((a,b)=>String(b.day).localeCompare(String(a.day))))
   wrap.append(h(n.href?'a':'section',{class:'kaart'+(n.href?' tegel':''),href:n.href||null},h('div','rijtje',h('span','ico',c.icon(n.icon)),h('div',{style:'flex:1;min-width:0'},h('p',{style:'font-weight:700'},n.title),n.body?h('p',{style:'font-size:15px'},n.body):null,n.day?h('p','label',K.dateText(n.day,c.lang,{weekday:false})):null))));
  // Testronde 3: the reminders screen (member_v1/herinneringen.js), never the old workspace settings (technical texts,
  // other quiet hours).
  wrap.append(h('a',{class:'knop rand',href:K.href('herinneringen'),style:'margin-bottom:12px'},c.icon('bel'),t(c,'notifSettings')));
  return out;
 }
 function herinneringen(c){
  const {h}=c,out=[kop(c,{title:t(c,'reminders'),back:K.href('meldingen')})];
  const card0=globalThis.FMZMemberHerinneringen?.card(c);
  out.push(h('div','wrap',card0||card(c,'',h('p','leeg',c.d.meldingen===null?K.W.failed[c.lang]:t(c,'remindersLoading')))));
  return out;
 }
 // achieve_v1 writes its notices in Dutch; an achievement notice is shown in the member's language.
 function noticeText(c,n){
  const id=/(?:^|-)(?:ach|award)-([a-z]+-\d+)$/.exec(String(n.key||''))?.[1];
  const title=id?K.badgeTitle(id,c.lang):null;
  if(!title||!['prestatie','beloning'].includes(n.category))return {title:n.title,body:n.body};
  return {title:t(c,'achNew',{t:title}),body:t(c,id==='habit-7'?'habitBody':'achBody')};
 }

 // Empty credit: the € 4 stop (or the app's limit) can come before the counter, so say so with the date (honest).
 function creditEmptyText(c,ac){
  if(!ac?.capped)return t(c,'aiCreditEmpty');
  const date=K.dateText(K.amsDay(ac.capUntil??ac.renewsAt),c.lang,{weekday:false});
  return t(c,ac.cappedBy==='total'?'aiCreditPaused':'aiCreditCapped',{date});
 }
 // What is left: per month, or (trial) for the whole trial until its end date.
 const endText=(c,ac)=>K.dateText(K.amsDay(ac.renewsAt),c.lang,{weekday:false});
 function creditLeftText(c,ac,left,all){
  return ac?.period==='trial'?t(c,'aiLeftTrialDash',{left,all,end:endText(c,ac)}):t(c,'aiLeftDash',{left,all});
 }
 function creditSubText(c,ac){
  return ac?.period==='trial'?t(c,'aiCreditTrialSub',{left:ac.leftMonth,monthly:ac.monthly,end:endText(c,ac)}):t(c,'aiCreditSub',{left:ac.leftMonth,monthly:ac.monthly});
 }
 return Object.freeze({X,t,label,maxEffort,noticeText,herinneringen,creditEmptyText,creditLeftText,creditSubText,EFFORT,SORE,FEEL,kop,schemaCta,vandaag,training,bezig,voeding,herstel,voortgang,metingen,metingenSave,profiel,meldingen,abonnement});
});
