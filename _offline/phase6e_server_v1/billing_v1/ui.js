'use strict';
// Abonnement (member) in the browser: display + controller only. The server
// decides prices, access, consent text and what is allowed. All calls go through
// the injected request(); paying happens on the (simulated) Stripe page, and the
// member is told so before leaving the app (never hidden).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZBilling=api;})(globalThis,()=>{
 const W={
  title:['Abonnement','Subscription','Abo'],
  plan:{free:['Gratis','Free','Gratis'],pro:['Pro','Pro','Pro'],ai:['Youri AI','Youri AI','Youri AI']},
  source:{trial:['proefperiode','trial','Testphase'],subscription:['abonnement','subscription','Abo'],referral:['gratis dagen','free days','Gratistage'],complimentary:['gratis van Youri','free from Youri','gratis von Youri'],personal_coaching:['Personal Coaching','Personal Coaching','Personal Coaching']},
  now:['Je hebt nu','You now have','Du hast jetzt'],
  trialLeft:['Proefperiode: nog {n} dagen (tot {date}).','Trial: {n} days left (until {date}).','Testphase: noch {n} Tage (bis {date}).'],
  renews:['Wordt verlengd op {date}.','Renews on {date}.','Verlängert sich am {date}.'],
  ends:['Opgezegd. Je houdt toegang tot {date}.','Cancelled. You keep access until {date}.','Gekündigt. Zugang bis {date}.'],
  pastDue:['Je laatste betaling is niet gelukt. We proberen het opnieuw; lukt het binnen 7 dagen niet, dan ga je terug naar Gratis.','Your last payment failed. We will retry; if it does not succeed within 7 days, you go back to Free.','Deine letzte Zahlung ist fehlgeschlagen. Wir versuchen es erneut; klappt es nicht innerhalb von 7 Tagen, wechselst du zu Gratis.'],
  payingTwice:['Je betaalt nu twee keer: via de website én via de App Store of Google Play. Zeg er één op, dan betaal je niet dubbel.','You are paying twice: on the website and via the App Store or Google Play. Cancel one so you do not pay double.','Du bezahlst doppelt: über die Website und über den App Store oder Google Play. Kündige eins davon.'],
  payingAndFree:['Je hebt gratis toegang van Youri én een betaald abonnement. Youri zet het betaalde abonnement voor je stop.','You have free access from Youri and a paid subscription. Youri will stop the paid one for you.','Du hast gratis Zugang von Youri und ein bezahltes Abo. Youri beendet das bezahlte Abo für dich.'],
  trialBtn:['Probeer Youri AI 30 dagen gratis','Try Youri AI free for 30 days','Youri AI 30 Tage gratis testen'],
  trialNote:['Je krijgt 30 AI-acties voor je hele proef van 30 dagen om Youri AI uit te proberen. Geen betaalgegevens nodig; na 30 dagen stopt het vanzelf. Neem je daarna een abonnement, dan krijg je elke maand 300 AI-acties.','You get 30 AI actions for your whole 30-day trial to try Youri AI. No payment details needed; it stops by itself after 30 days. If you then take a subscription, you get 300 AI actions every month.','Du bekommst 30 KI-Aktionen für deine ganze 30-tägige Testphase zum Ausprobieren von Youri AI. Keine Zahlungsdaten nötig; nach 30 Tagen endet es von selbst. Nimmst du danach ein Abo, bekommst du jeden Monat 300 KI-Aktionen.'],
  trialDone:['Je proefperiode is gestart. Veel plezier met Youri AI!','Your trial has started. Enjoy Youri AI!','Deine Testphase hat begonnen. Viel Spaß mit Youri AI!'],
  choose:['Kies je abonnement','Choose your subscription','Wähle dein Abo'],
  aiCta:['Word gecoacht door Youri AI','Get coached by Youri AI','Lass dich von Youri AI coachen'],
  aiWhat:['Alles van Pro, plus Youri AI met 300 AI-acties per maand: vragen stellen, schema\'s laten maken en je dag aanpassen.','Everything in Pro, plus Youri AI with 300 AI actions per month: ask questions, get plans made and adjust your day.','Alles aus Pro, plus Youri AI mit 300 KI-Aktionen pro Monat: Fragen stellen, Pläne erstellen lassen und deinen Tag anpassen.'],
  proCta:['Kies Pro','Choose Pro','Pro wählen'],proWhat:['Alle trainingsfuncties van de app, zonder Youri AI.','All workout features of the app, without Youri AI.','Alle Trainingsfunktionen der App, ohne Youri AI.'],
  month:['Per maand','Monthly','Monatlich'],year:['Per jaar','Yearly','Jährlich'],
  perMonth:['per maand','per month','pro Monat'],perYear:['per jaar','per year','pro Jahr'],
  promo:['Kortingscode (optioneel)','Discount code (optional)','Rabattcode (optional)'],
  termsA:['Met betalen ga je akkoord met de ','By paying you agree to the ','Mit der Zahlung stimmst du den '],termsB:['algemene voorwaarden','terms and conditions','AGB'],termsC:['. Lees ook de ','. Also read the ','. Lies auch die '],termsD:['privacyverklaring','privacy statement','Datenschutzerklärung'],
  leave:['Je gaat zo naar de beveiligde betaalpagina van Stripe (Apple Pay, Google Pay, iDEAL of kaart). Na het betalen kom je automatisch terug in de app.','You will now go to Stripe\'s secure payment page (Apple Pay, Google Pay, iDEAL or card). After paying you return to the app automatically.','Du gehst jetzt zur sicheren Zahlungsseite von Stripe (Apple Pay, Google Pay, iDEAL oder Karte). Danach kommst du automatisch zurück in die App.'],
  pay:['Doorgaan naar betalen','Continue to payment','Weiter zur Zahlung'],
  cancel:['Abonnement opzeggen','Cancel subscription','Abo kündigen'],
  cancelSure:['Weet je het zeker? Je houdt toegang tot het einde van de betaalde periode.','Are you sure? You keep access until the end of the paid period.','Bist du sicher? Du behältst den Zugang bis zum Ende des bezahlten Zeitraums.'],
  cancelYes:['Ja, opzeggen','Yes, cancel','Ja, kündigen'],
  why:['Waarom stop je? (mag je overslaan)','Why are you stopping? (you may skip this)','Warum hörst du auf? (kannst du überspringen)'],
  whySkip:['Zeg ik liever niet','I’d rather not say','Sage ich lieber nicht'],
  whyNote:['Youri ziet alleen hoe vaak een reden gekozen is, niet door wie.','Youri only sees how often a reason was chosen, not by whom.','Youri sieht nur, wie oft ein Grund gewählt wurde, nicht von wem.'],
  // Fase 11: fixed list, same keys as cijfers_v1/rules.cjs REASONS.
  reasons:[['te_duur',['Te duur','Too expensive','Zu teuer']],['geen_tijd',['Geen tijd om te trainen','No time to train','Keine Zeit zum Trainieren']],
   ['doel_bereikt',['Mijn doel is bereikt','I reached my goal','Mein Ziel ist erreicht']],['mis_iets',['Ik mis iets in de app','Something is missing in the app','Mir fehlt etwas in der App']],
   ['anders_trainen',['Ik train nu op een andere manier','I train another way now','Ich trainiere jetzt anders']],['blessure',['Blessure of gezondheid','Injury or health','Verletzung oder Gesundheit']],
   ['anders',['Andere reden','Another reason','Anderer Grund']]],keep:['Nee, houden','No, keep it','Nein, behalten'],
  resume:['Toch niet opzeggen','Keep subscription','Doch nicht kündigen'],
  withdraw:['Herroepen','Withdraw','Widerrufen'],
  withdrawNote:['Herroepen kan tot {date}. Je abonnement stopt dan direct en je krijgt het geld terug voor de dagen die je nog niet gebruikt hebt (de dag van vandaag telt als gebruikt).','You can withdraw until {date}. Your subscription stops immediately and you get back the money for the days you have not used (today counts as used).','Widerruf bis {date} möglich. Dein Abo endet sofort und du bekommst das Geld für die nicht genutzten Tage zurück.'],
  withdrawSure:['Abonnement direct stoppen? Je krijgt het geld voor de ongebruikte dagen terug.','Stop now? You get back the money for the unused days.','Sofort beenden? Du bekommst das Geld für die ungenutzten Tage zurück.'],
  portal:['Betaalmethode en facturen','Payment method and invoices','Zahlungsmethode und Rechnungen'],
  paid:['Betaling gelukt! Je abonnement is actief.','Payment successful! Your subscription is active.','Zahlung erfolgreich! Dein Abo ist aktiv.'],
  pending:['Je betaling wordt nog verwerkt (bij iDEAL kan dat even duren). Je krijgt toegang zodra hij binnen is.','Your payment is still being processed (iDEAL can take a moment). You get access as soon as it arrives.','Deine Zahlung wird noch verarbeitet (bei iDEAL kann das dauern). Du bekommst Zugang, sobald sie da ist.'],
  pt:['Personal Coaching','Personal Coaching','Personal Coaching'],
  ptIntro:['Personal training bij Youri? Vul hier de code in die je van hem hebt gekregen.','Personal training with Youri? Enter the code he gave you here.','Personal Training bei Youri? Gib hier den Code ein, den du von ihm bekommen hast.'],
  ptCode:['Je PT-code','Your PT code','Dein PT-Code'],ptCodeUse:['Code gebruiken','Use code','Code verwenden'],
  ptCodeDone:['Gelukt! Personal Coaching staat nu aan.','Done! Personal Coaching is now on.','Geschafft! Personal Coaching ist jetzt aktiv.'],
  ptStatus:{open:['Je aanvraag ligt bij Youri.','Your request is with Youri.','Deine Anfrage liegt bei Youri.'],accepted:['Youri heeft je aanvraag geaccepteerd.','Youri accepted your request.','Youri hat deine Anfrage angenommen.'],rejected:['Youri kan je aanvraag nu niet aannemen.','Youri cannot take your request right now.','Youri kann deine Anfrage gerade nicht annehmen.']},
  errors:{ai_no_access:['Een extra pakket kan alleen met Youri AI.','An extra pack needs Youri AI.','Ein Zusatzpaket gibt es nur mit Youri AI.'],
   ai_credit_empty:['Je AI-tegoed is op.','Your AI credit is used up.','Dein KI-Guthaben ist aufgebraucht.'],
   consent_required:['Vink eerst het vakje aan om direct te starten.','Tick the box to start right away first.','Setze zuerst das Häkchen für den sofortigen Start.'],
   promo_invalid:['Deze kortingscode werkt niet (onbekend, verlopen of niet voor dit abonnement).','This discount code does not work (unknown, expired or not for this plan).','Dieser Rabattcode funktioniert nicht (unbekannt, abgelaufen oder nicht für dieses Abo).'],
   payment_pending:['Je vorige betaling wordt nog verwerkt (iDEAL kan even duren). Wacht tot die klaar is.','Your previous payment is still being processed (iDEAL can take a moment). Please wait until it is done.','Deine vorige Zahlung wird noch verarbeitet (iDEAL kann dauern). Bitte warte, bis sie fertig ist.'],
   already_subscribed:['Je hebt al een abonnement.','You already have a subscription.','Du hast bereits ein Abo.'],trial_used:['Je hebt de proefperiode al gebruikt.','You already used the trial.','Du hast die Testphase schon genutzt.'],
   already_ai:['Je hebt Youri AI al.','You already have Youri AI.','Du hast Youri AI bereits.'],cancel_final:['Je opzegging is definitief: je hebt het geld voor de rest van het jaar al teruggekregen. Je kunt na de einddatum opnieuw een abonnement nemen.','Your cancellation is final: you already got the money back for the rest of the year. You can subscribe again after the end date.','Deine Kündigung ist endgültig: du hast das Geld für den Rest des Jahres bereits zurückbekommen. Nach dem Enddatum kannst du neu abschließen.'],already_cancelled:['Je abonnement is al opgezegd.','Your subscription is already cancelled.','Dein Abo ist bereits gekündigt.'],withdraw_expired:['De 14 dagen om te herroepen zijn voorbij. Je kunt wel opzeggen.','The 14 days to withdraw have passed. You can still cancel.','Die 14 Tage zum Widerruf sind vorbei. Kündigen geht weiterhin.'],
   gift_invalid:['Deze code werkt niet (onbekend of verlopen).','This code does not work (unknown or expired).','Dieser Code funktioniert nicht (unbekannt oder abgelaufen).'],gift_used:['Deze code heb je al gebruikt.','You already used this code.','Diesen Code hast du schon verwendet.'],gift_full:['Deze code is al zo vaak gebruikt als mocht.','This code has already been used the maximum number of times.','Dieser Code wurde schon so oft wie erlaubt verwendet.'],
   pt_code_invalid:['Deze code werkt niet. Controleer hem, of vraag Youri om een nieuwe.','This code does not work. Check it, or ask Youri for a new one.','Dieser Code funktioniert nicht. Prüfe ihn oder frag Youri nach einem neuen.'],
   pt_code_locked:['Te vaak een verkeerde code. Probeer het over een uur opnieuw.','Too many wrong codes. Try again in an hour.','Zu oft ein falscher Code. Versuch es in einer Stunde noch einmal.'],
   already_pt:['Je hebt al Personal Coaching.','You already have Personal Coaching.','Du hast bereits Personal Coaching.'],
   pt_request_open:['Je hebt al een aanvraag openstaan.','You already have an open request.','Du hast schon eine offene Anfrage.'],contact_required:['Vink aan dat Youri contact met je mag opnemen.','Tick that Youri may contact you.','Bestätige, dass Youri dich kontaktieren darf.'],
   request_invalid:['Vul je doel in.','Fill in your goal.','Gib dein Ziel ein.'],
   store_only:['Abonneren kan alleen nog in de app (App Store of Google Play).','You can only subscribe in the app now (App Store or Google Play).','Abonnieren geht nur noch in der App (App Store oder Google Play).'],
   store_owned:['Deze aankoop hoort bij een ander FitMetZorge-account.','This purchase belongs to another FitMetZorge account.','Dieser Kauf gehört zu einem anderen FitMetZorge-Konto.'],
   apple_account:['Deze aankoop hoort bij een ander FitMetZorge-account.','This purchase belongs to another FitMetZorge account.','Dieser Kauf gehört zu einem anderen FitMetZorge-Konto.'],
   google_account:['Deze aankoop hoort bij een ander FitMetZorge-account.','This purchase belongs to another FitMetZorge account.','Dieser Kauf gehört zu einem anderen FitMetZorge-Konto.'],
   store_unavailable:['Betalen via de winkel lukt nu even niet. Probeer het later opnieuw.','Paying through the store does not work right now. Please try again later.','Bezahlen über den Store klappt gerade nicht. Versuche es später noch einmal.'],
   google_unavailable:['Betalen via de winkel lukt nu even niet. Probeer het later opnieuw.','Paying through the store does not work right now. Please try again later.','Bezahlen über den Store klappt gerade nicht. Versuche es später noch einmal.'],
   pending:['Je aankoop wacht nog op goedkeuring. Zodra hij rond is, krijg je toegang.','Your purchase is still waiting for approval. You get access as soon as it is done.','Dein Kauf wartet noch auf Freigabe. Sobald er durch ist, bekommst du Zugang.']},
  failed:['Dat lukte niet. Er is niets gewijzigd.','That did not work. Nothing was changed.','Das hat nicht geklappt. Es wurde nichts geändert.'],
  home:['Zet de app op je beginscherm','Add the app to your home screen','App auf den Home-Bildschirm'],
  loading:['Abonnement laden…','Loading subscription…','Abo wird geladen…'],
  // AI-tegoed (ai_tegoed_v1). Members see actions, never tokens or euros per action.
  aiTitle:['AI-tegoed','AI credit','KI-Guthaben'],
  aiLeft:['{left} van {monthly} AI-acties over deze maand','{left} of {monthly} AI actions left this month','{left} von {monthly} KI-Aktionen übrig diesen Monat'],
  aiRenews:['Vernieuwt op {date}.','Renews on {date}.','Erneuert sich am {date}.'],
  // Trial (Youri 2026-12-22): 30 AI actions for the whole trial, never new ones on the 1st of a month.
  aiLeftTrial:['{left} van {monthly} AI-acties over voor je hele proef (tot {end})','{left} of {monthly} AI actions left for your whole trial (until {end})','{left} von {monthly} KI-Aktionen übrig für deine ganze Testphase (bis {end})'],
  aiTrialEnds:['Tijdens je proef komen er geen nieuwe bij. Neem je daarna een abonnement, dan krijg je elke maand 300 AI-acties.','No new ones are added during your trial. If you then take a subscription, you get 300 AI actions every month.','Während der Testphase kommen keine neuen dazu. Nimmst du danach ein Abo, bekommst du jeden Monat 300 KI-Aktionen.'],
  aiPacks:['Plus {n} acties uit je extra pakket (geldig tot {date}).','Plus {n} actions from your extra pack (valid until {date}).','Plus {n} Aktionen aus deinem Zusatzpaket (gültig bis {date}).'],
  aiWarn:['Je tegoed is bijna op. Je coaching blijft gewoon werken; alleen de extra AI-hulp pauzeert als het op is.','Your credit is almost used up. Your coaching keeps working; only the extra AI help pauses when it runs out.','Dein Guthaben ist fast aufgebraucht. Dein Coaching läuft weiter; nur die zusätzliche KI-Hilfe pausiert, wenn es aufgebraucht ist.'],
  aiEmpty:['Je AI-tegoed is op. Je coaching werkt gewoon door. Wil je de extra AI-hulp nu al terug? Koop dan een extra pakket.','Your AI credit is used up. Your coaching keeps working. Want the extra AI help back now? Buy an extra pack.','Dein KI-Guthaben ist aufgebraucht. Dein Coaching läuft weiter. Willst du die zusätzliche KI-Hilfe jetzt zurück? Kauf ein Zusatzpaket.'],
  aiEmptyPlain:['Je AI-tegoed is op. Je coaching werkt gewoon door.','Your AI credit is used up. Your coaching keeps working.','Dein KI-Guthaben ist aufgebraucht. Dein Coaching läuft weiter.'],
  aiWhatIs:['Een AI-actie is één keer dat Youri AI iets voor je doet. Een vraag of kleine aanpassing kost 1, het advies na je intake 2 (training en voeding), een nieuw trainings- of voedingsschema 5 en een fotocheck 5.','An AI action is one time Youri AI does something for you. A question or small adjustment costs 1, the advice after your intake 2 (training and nutrition), a new training or nutrition plan 5 and a photo check 5.','Eine KI-Aktion ist einmal, dass Youri AI etwas für dich erledigt. Eine Frage oder kleine Anpassung kostet 1, die Beratung nach deinem Intake 2 (Training und Ernährung), ein neuer Trainings- oder Ernährungsplan 5 und ein Fotocheck 5.'],
  aiCapped:['Je maandlimiet voor Youri AI is bereikt. Vanaf {date} kun je weer verder. Je coaching werkt gewoon door.','Your monthly limit for Youri AI has been reached. From {date} you can continue. Your coaching keeps working.','Dein Monatslimit für Youri AI ist erreicht. Ab {date} geht es weiter. Dein Coaching läuft normal weiter.'],
  aiCappedTotal:['Youri AI heeft deze maand even pauze: de maandgrens van de app is bereikt. Vanaf {date} kun je weer verder. Je coaching werkt gewoon door.','Youri AI is taking a short pause this month: the app\'s monthly limit has been reached. From {date} you can continue. Your coaching keeps working.','Youri AI macht diesen Monat eine kurze Pause: das Monatslimit der App ist erreicht. Ab {date} geht es weiter. Dein Coaching läuft normal weiter.'],
  aiCappedPack:['Je extra pakket kun je nog wel gebruiken.','You can still use your extra pack.','Dein Zusatzpaket kannst du weiter nutzen.'],
  ptInvite:['Youri nodigt je uit voor Personal Coaching. Zeg je ja, dan wordt Youri je persoonlijke coach en krijg je Youri AI erbij. Je kiest zelf; Nee bedankt kan ook.','Youri invites you to Personal Coaching. If you say yes, Youri becomes your personal coach and you get Youri AI with it. It is your choice; no thanks is fine too.','Youri lädt dich zu Personal Coaching ein. Sagst du ja, wird Youri dein persönlicher Coach und du bekommst Youri AI dazu. Du entscheidest; Nein danke geht auch.'],
  ptInviteYes:['Ja, graag','Yes, please','Ja, gerne'],ptInviteNo:['Nee bedankt','No thanks','Nein danke'],
  ptInviteDone:['Gelukt! Youri is nu je coach.','Done! Youri is now your coach.','Geschafft! Youri ist jetzt dein Coach.'],ptInviteDeclined:['Oké, er verandert niets.','Okay, nothing changes.','Okay, es ändert sich nichts.'],
  aiPackBtn:['Extra pakket kopen: {n} AI-acties voor {price}','Buy an extra pack: {n} AI actions for {price}','Zusatzpaket kaufen: {n} KI-Aktionen für {price}'],
  aiPackNote:['Eenmalige betaling, nooit automatisch. {days} dagen geldig; wordt pas gebruikt als je maandtegoed op is.','One-off payment, never automatic. Valid {days} days; only used once your monthly credit is used up.','Einmalige Zahlung, nie automatisch. {days} Tage gültig; wird erst genutzt, wenn dein Monatsguthaben aufgebraucht ist.'],
  aiPackPay:['Naar betalen','Go to payment','Zur Zahlung'],
  // Kopen in de app (winkel_v1): de winkel van het toestel regelt betalen en opzeggen.
  storeName:{apple:['de App Store','the App Store','den App Store'],google:['Google Play','Google Play','Google Play']},
  storeBuy:['Abonneren via {store}','Subscribe via {store}','Abonnieren über {store}'],
  storeNote:['Je betaalt via {store}. Het abonnement verlengt automatisch; opzeggen kan altijd in {store}, je houdt toegang tot het einde van de periode.','You pay via {store}. The subscription renews automatically; you can cancel any time in {store} and keep access until the end of the period.','Du bezahlst über {store}. Das Abo verlängert sich automatisch; kündigen kannst du jederzeit über {store}, der Zugang bleibt bis zum Ende des Zeitraums.'],
  storeCooling:['Je hebt 14 dagen bedenktijd. Wil je herroepen? Dat kan via {store} of met een mail naar info@fitmetzorge.com.','You have a 14-day cooling-off period. Want to withdraw? You can do so via {store} or by emailing info@fitmetzorge.com.','Du hast 14 Tage Widerrufsrecht. Möchtest du widerrufen? Das geht über {store} oder per E-Mail an info@fitmetzorge.com.'],
  storeLoading:['Prijzen laden…','Loading prices…','Preise werden geladen…'],
  storeDown:['De winkel is nu even niet bereikbaar. Controleer je internet en probeer het opnieuw.','The store cannot be reached right now. Check your connection and try again.','Der Store ist gerade nicht erreichbar. Prüfe deine Verbindung und versuche es erneut.'],
  storeRetry:['Opnieuw proberen','Try again','Erneut versuchen'],
  storeUpgrade:['Overstappen naar Youri AI: {price} {per}','Switch to Youri AI: {price} {per}','Zu Youri AI wechseln: {price} {per}'],
  // Gratis dagen (billing_v1/dagen.cjs): cadeaucode, loyaliteit of een uitgenodigde vriend.
  savedDays:['Er staan {n} gratis dagen {plan} voor je klaar. Ze gaan vanzelf in als je abonnement of andere gratis toegang stopt.','You have {n} free days of {plan} saved. They start by themselves when your subscription or other free access ends.','{n} Gratistage {plan} liegen für dich bereit. Sie starten von selbst, wenn dein Abo oder anderer Gratiszugang endet.'],
  giftTitle:['Cadeaucode','Gift code','Geschenkcode'],giftIntro:['Een code van Youri gekregen? Daarmee krijg je gratis dagen.','Got a code from Youri? It gives you free days.','Einen Code von Youri bekommen? Damit bekommst du Gratistage.'],
  giftUse:['Code gebruiken','Use code','Code verwenden'],
  giftDone:['Gelukt! Je hebt {n} dagen {plan} gekregen.','Done! You got {n} days of {plan}.','Geschafft! Du hast {n} Tage {plan} bekommen.'],
  giftSaved:['Gelukt! {n} dagen {plan} staan klaar voor als je abonnement of andere gratis toegang stopt.','Done! {n} days of {plan} are saved for when your subscription or other free access ends.','Geschafft! {n} Tage {plan} liegen bereit, bis dein Abo oder anderer Gratiszugang endet.'],
  storeRestore:['Aankopen herstellen','Restore purchases','Käufe wiederherstellen'],
  storeRestoreNone:['Geen abonnement gevonden om te herstellen.','No subscription found to restore.','Kein Abo zum Wiederherstellen gefunden.'],
  storeManage:['Beheren in {store}','Manage in {store}','Verwalten über {store}'],
  storeManageElsewhere:['Je abonnement loopt via {store}. Opzeggen of wijzigen doe je daar, op je telefoon.','Your subscription runs via {store}. Cancel or change it there, on your phone.','Dein Abo läuft über {store}. Kündigen oder ändern kannst du dort, auf deinem Handy.'],
  downloadTitle:['Abonneren gaat via de app','Subscribe in the app','Abonnieren in der App'],
  downloadNote:['Download FitMetZorge in de App Store of Google Play en sluit daar je abonnement af. Je logt in met hetzelfde account.','Download FitMetZorge from the App Store or Google Play and subscribe there. You sign in with the same account.','Lade FitMetZorge im App Store oder bei Google Play herunter und schließe dort dein Abo ab. Du meldest dich mit demselben Konto an.'],
  packPaid:['Betaling gelukt! Je extra AI-pakket staat klaar.','Payment successful! Your extra AI pack is ready.','Zahlung erfolgreich! Dein KI-Zusatzpaket ist bereit.'],
  packPending:['Je betaling wordt nog verwerkt. Je pakket komt erbij zodra hij binnen is.','Your payment is still being processed. Your pack is added as soon as it arrives.','Deine Zahlung wird noch verarbeitet. Dein Paket kommt dazu, sobald sie da ist.']
 };
 const L=x=>[0,1,2].includes(x)?x:0,CODES=['nl','en','de'];
 // A success message survives the app's re-render after a change (one time, 10 s).
 let flash=null;
 // English: €19.99; Dutch and German: €19,99 (testronde 3).
 const eur=(c,lang=0)=>'€'+(c/100).toFixed(2).replace('.',lang===1?'.':',');
 const fmt=(ms,lang)=>new Date(ms).toLocaleDateString(['nl-NL','en-GB','de-DE'][lang],{day:'numeric',month:'long',year:'numeric'});
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 // Return from the (simulated) Stripe page: /?billing=paid|pending. Read once.
 function takeReturn(loc=globalThis.location,hist=globalThis.history){
  try{const p=new URLSearchParams(loc.search),v=p.get('billing');if(!v)return null;p.delete('billing');
   hist.replaceState(null,'',loc.pathname+(p.toString()?'?'+p:'')+loc.hash);return ['pending','pack_paid','pack_pending'].includes(v)?v:'paid';}catch{return null;}
 }

 function create({document,host,language,request,navigate=url=>{globalThis.location.href=url;},returned=null,onChanged=()=>{},onPaid=()=>{},winkel}){
  let alive=true,busy=false,interval='month';
  // In de iPhone- of Android-app: kopen via de winkel van het toestel (winkel_v1/winkel.js); in de browser null.
  let store=winkel!==undefined?winkel:(globalThis.FMZWinkel?globalThis.FMZWinkel.detect(globalThis):null),storePrices=null,pricesAsked=false,storeDown=false;
  // In een van onze apps (ook als de winkel niet reageert): nooit Stripe, codevelden of 'zet op beginscherm'.
  const app=winkel!==undefined?winkel?.kind||null:(globalThis.FMZWinkel?.inApp?.(globalThis)||null);
  const lang=L(language()),t=k=>W[k][lang],code=CODES[lang];
  // Terms and privacy are shown before paying (legal duty to give them before the contract).
  const terms=parent=>{const p=el('p',null,'fb-note',parent);p.dataset.fbTerms='';const a=(txt,href)=>{const l=el('a',txt,null,p);l.href=href;l.target='_blank';l.rel='noopener';};
   p.append(t('termsA'));a(t('termsB'),'https://www.fitmetzorge.com/voorwaarden.html');p.append(t('termsC'));a(t('termsD'),'https://www.fitmetzorge.com/privacy.html');p.append('.');};
  const el=(tag,text,cls,parent)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
  const btn=(text,cls,parent,fn)=>{const b=el('button',text,cls,parent);b.type='button';b.onclick=fn;return b;};
  const box=el('section',null,'fmz-billing',host);box.dataset.billing='member';
  const say=(text,kind='')=>{let s=box.querySelector('[data-fb-status]');if(!s){s=el('p','','fb-status',box);s.dataset.fbStatus='';s.setAttribute('role','status');s.setAttribute('aria-live','polite');}s.textContent=text;s.dataset.kind=kind;};
  // "Tick the box first" right below the box, which is scrolled into view and focused (not at the bottom, out of sight).
  const needTick=(cb,label)=>{const msg=W.errors.consent_required[lang];let e=label.parent?.querySelector?.('[data-fb-consent-error]')||label.parentNode?.querySelector?.('[data-fb-consent-error]');
   if(!e){e=el('p',msg,'fb-warn fb-consent-error');e.dataset.fbConsentError='';e.setAttribute('role','alert');label.after(e);}else e.textContent=msg;
   try{label.scrollIntoView({block:'center',behavior:'smooth'});}catch{}cb.focus();cb.onchange=()=>{if(cb.checked)e.remove();};};
  const errorText=r=>W.errors[r?.code]?W.errors[r.code][lang]:t('failed');
  async function call(op,input,done){
   if(busy||!alive)return null;busy=true;box.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const r=await request(op,{...input,language:code});if(!alive)return null;
    if(!r||r.ok===false){
     // The shown state may be older than the server's (e.g. a re-render raced a
     // change): re-read first, then show why it did not work.
     const msg=errorText(r);
     try{const d=await request('billing_read',{language:code});if(alive&&d&&d.ok!==false)paint(d);}catch{}
     if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(msg,'error');}return null;}
    if(done)await done(r);return r;}
   catch{if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(t('failed'),'error');}return null;}
   finally{busy=false;}
  }
  // Zelfde gedrag als call(), voor acties die eerst door de winkel van het toestel gaan.
  async function act(fn,done){
   if(busy||!alive)return null;busy=true;box.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const r=await fn();if(!alive)return null;
    if(!r||r.ok===false){if(r?.code==='cancelled'){box.querySelectorAll('button').forEach(b=>b.disabled=false);return null;}
     box.querySelectorAll('button').forEach(b=>b.disabled=false);say(errorText(r),'error');return null;}
    if(done)await done(r);return r;}
   catch{if(alive){box.querySelectorAll('button').forEach(b=>b.disabled=false);say(t('failed'),'error');}return null;}
   finally{busy=false;}
  }
  const storeName=k=>W.storeName[k]?W.storeName[k][lang]:k;
  const offerInstall=(reason,force=false)=>{try{globalThis.FMZInstall?.offer({document,language,reason,force});}catch{}};
  const reload=async msg=>{const d=await request('billing_read',{language:code});if(!alive)return;paint(d);if(msg){say(msg,'ok');flash={text:msg,at:Date.now()};}onChanged(d);};

  function status(d,parent){
   const s=el('div',null,'fb-now',parent);s.dataset.fbTier=d.tier;
   el('p',t('now')+': ',null,s).append(Object.assign(document.createElement('strong'),{textContent:W.plan[d.tier][lang]+(d.source&&W.source[d.source]?' ('+W.source[d.source][lang]+')':'')}));
   if(d.trial&&d.source==='trial')el('p',fill(t('trialLeft'),{n:d.trial.daysLeft,date:fmt(d.trial.end,lang)}),'fb-note',s);
   const sub=d.subscription;
   if(sub){const price=d.prices[sub.plan][sub.interval];
    el('p',W.plan[sub.plan][lang]+' · '+eur(price,lang)+' '+(sub.interval==='year'?t('perYear'):t('perMonth')),'fb-note',s);
    el('p',sub.cancelAtPeriodEnd||sub.accessUntil<sub.periodEnd?fill(t('ends'),{date:fmt(sub.accessUntil,lang)}):fill(t('renews'),{date:fmt(sub.periodEnd,lang)}),'fb-note',s).dataset.fbRenew=sub.cancelAtPeriodEnd?'ends':'renews';
   }
   if(d.flags.includes('past_due'))el('p',t('pastDue'),'fb-warn',s).dataset.fbFlag='past_due';
   if(d.flags.includes('paying_and_free'))el('p',t('payingAndFree'),'fb-warn',s).dataset.fbFlag='paying_and_free';
   if(d.flags.includes('paying_twice'))el('p',globalThis.FMZWinkel?.names?globalThis.FMZWinkel.names(t('payingTwice'),app):t('payingTwice'),'fb-warn',s).dataset.fbFlag='paying_twice';
  }
  // In de app: abonneren via de App Store / Google Play (prijs van de winkel), herstellen, voorwaarden.
  // Prijzen van de winkel, één keer. Lukt dat niet: in de app een nette melding; in een gewone browser gewoon de website-weergave.
  function loadPrices(d){
   if(!store||pricesAsked)return;pricesAsked=true;
   Promise.resolve().then(()=>store.prices(['nl-NL','en-GB','de-DE'][lang])).then(p=>{storePrices=p||{};if(alive)paint(d);},()=>{if(!alive)return;if(app)storeDown=true;else store=null;paint(d);});
  }
  const storeReq=(op,input)=>request(op,{...input,language:code});
  const buy=product=>act(()=>store.buy({product,request:storeReq}),async()=>{await reload(t('paid'));onPaid();});
  function restoreBtn(parent){if(!store)return;
   btn(t('storeRestore'),null,parent,()=>act(()=>store.restore({request:storeReq}),async r=>{await reload(r.hersteld?t('paid'):t('storeRestoreNone'));})).dataset.fbStoreRestore='';}
  function storeOffers(d,parent){
   loadPrices(d);
   const wrap=el('div',null,'fb-offers',parent);el('h3',t('choose'),null,wrap);
   const pid=p=>'fmz_'+p+'_'+(interval==='year'?'jaar':'maand');
   if(storeDown||!store||storePrices&&!['ai','pro'].every(p=>storePrices[pid(p)])){ // nooit een verzonnen prijs tonen
    el('p',t('storeDown'),'fb-warn',wrap).dataset.fbStoreDown='';
    if(store)btn(t('storeRetry'),'fb-primary',wrap,()=>{storePrices=null;storeDown=false;pricesAsked=false;paint(d);}).dataset.fbStoreRetry='';
    restoreBtn(wrap);return;
   }
   if(!storePrices){el('p',t('storeLoading'),'fb-note',wrap);restoreBtn(wrap);return;}
   const toggle=el('div',null,'fb-toggle',wrap);toggle.setAttribute('role','radiogroup');toggle.setAttribute('aria-label',t('choose'));
   for(const iv of ['month','year']){const b=btn(t(iv),iv===interval?'fb-on':'',toggle,()=>{interval=iv;paint(d);});b.setAttribute('role','radio');b.setAttribute('aria-checked',String(iv===interval));b.dataset.fbInterval=iv;}
   const form=el('div',null,'fb-form',wrap);let plan='ai';
   const cards=el('div',null,'fb-cards',form);
   for(const p of ['ai','pro']){
    const lab=el('label',null,'fb-card'+(p==='ai'?' fb-main':''),cards);const r=el('input',null,null,lab);r.type='radio';r.name='fb_plan';r.value=p;r.checked=p==='ai';r.dataset.fbPlan=p;
    r.onchange=()=>{plan=p;};
    const price=storePrices[pid(p)];
    const body=el('span',null,null,lab);el('strong',p==='ai'?t('aiCta'):t('proCta'),null,body);el('span',price+' '+(interval==='year'?t('perYear'):t('perMonth')),'fb-price',body);el('small',p==='ai'?t('aiWhat'):t('proWhat'),null,body);
   }
   el('p',fill(t('storeNote'),{store:storeName(store.kind)}),'fb-note',form).dataset.fbStoreNote='';
   el('p',fill(t('storeCooling'),{store:storeName(store.kind)}),'fb-note',form).dataset.fbStoreCooling='';
   terms(form);
   const go=btn(fill(t('storeBuy'),{store:storeName(store.kind)}),'fb-primary',form,()=>buy(pid(plan)));go.dataset.fbStoreBuy='';
   restoreBtn(form);
  }
  // Website in winkelmodus: abonneren gaat alleen nog in de app.
  function downloadApp(parent){
   const w=el('div',null,'fb-offers',parent);w.dataset.fbDownload='';el('h3',t('downloadTitle'),null,w);el('p',t('downloadNote'),'fb-note',w);
  }
  function offers(d,parent){
   if(app||store)return storeOffers(d,parent);
   if(d.betalen==='winkels')return downloadApp(parent);
   const wrap=el('div',null,'fb-offers',parent);el('h3',t('choose'),null,wrap);
   const toggle=el('div',null,'fb-toggle',wrap);toggle.setAttribute('role','radiogroup');toggle.setAttribute('aria-label',t('choose'));
   for(const iv of ['month','year']){const b=btn(t(iv),iv===interval?'fb-on':'',toggle,()=>{interval=iv;paint(d);});b.setAttribute('role','radio');b.setAttribute('aria-checked',String(iv===interval));b.dataset.fbInterval=iv;}
   const form=el('form',null,'fb-form',wrap);
   let plan='ai';
   const cards=el('div',null,'fb-cards',form);
   for(const p of ['ai','pro']){
    const o=d.offers.find(x=>x.plan===p&&x.interval===interval);
    const lab=el('label',null,'fb-card'+(p==='ai'?' fb-main':''),cards);const r=el('input',null,null,lab);r.type='radio';r.name='fb_plan';r.value=p;r.checked=p==='ai';r.dataset.fbPlan=p;
    r.onchange=()=>{plan=p;sum.textContent=o2().lines.join(' ');};
    const body=el('span',null,null,lab);el('strong',p==='ai'?t('aiCta'):t('proCta'),null,body);el('span',eur(o.amount,lang)+' '+(interval==='year'?t('perYear'):t('perMonth')),'fb-price',body);el('small',p==='ai'?t('aiWhat'):t('proWhat'),null,body);
   }
   const o2=()=>d.offers.find(x=>x.plan===plan&&x.interval===interval);
   const pl=el('label',t('promo'),'fb-field',form),pi=el('input',null,null,pl);pi.name='fb_promo';pi.autocomplete='off';pi.maxLength=20;pi.dataset.fbPromo='';
   const sum=el('p',o2().lines.join(' '),'fb-summary',form);sum.dataset.fbSummary='';
   const cl=el('label',null,'fb-check',form),cb=el('input',null,null,cl);cb.type='checkbox';cb.name='fb_consent';cb.dataset.fbConsent=d.consent.version;el('span',d.consent.text,null,cl);
   terms(form);
   el('p',t('leave'),'fb-note',form).dataset.fbLeave='';
   const go=el('button',t('pay'),'fb-primary',form);go.type='submit';go.dataset.fbPay='';
   form.onsubmit=e=>{e.preventDefault();
    if(!cb.checked){needTick(cb,cl);return;}
    call('billing_checkout_start',{plan,interval,promo:pi.value.trim()||null,consent:{immediateStart:true,textVersion:d.consent.version}},r=>navigate(r.url));};
  }
  function manage(d,parent){
   const sub=d.subscription,row=el('div',null,'fb-actions',parent);
   // Abonnement uit de App Store / Google Play: opzeggen, betaalmethode en herroepen regelt de winkel.
   if(sub.store){
    if(store&&store.kind===sub.store){const m=btn(fill(t('storeManage'),{store:storeName(sub.store)}),null,row,()=>{store.manage(sub.product);});m.dataset.fbStoreManage='';
     // Pro → Youri AI: de winkel vervangt het lopende abonnement en verrekent zelf.
     if(sub.plan==='pro'){loadPrices(d);const p='fmz_ai_'+(sub.interval==='year'?'jaar':'maand');if(storePrices?.[p]){btn(fill(t('storeUpgrade'),{price:storePrices[p],per:sub.interval==='year'?t('perYear'):t('perMonth')}),'fb-primary',row,()=>buy(p)).dataset.fbStoreUpgrade='';
      el('p',fill(t('storeNote'),{store:storeName(store.kind)}),'fb-note',row);el('p',fill(t('storeCooling'),{store:storeName(store.kind)}),'fb-note',row).dataset.fbStoreCooling='';terms(row);}}
     restoreBtn(row);}
    else el('p',fill(t('storeManageElsewhere'),{store:storeName(sub.store)}),'fb-note',row).dataset.fbStoreElsewhere='';
    return;
   }
   if(sub.cancelAtPeriodEnd)btn(t('resume'),'fb-primary',row,()=>call('billing_resume',{},()=>reload())).dataset.fbResume='';
   else{const c=btn(t('cancel'),null,row,()=>{
     row.replaceChildren();el('p',t('cancelSure'),'fb-note',row);
     // Optional reason (fase 11): never blocks cancelling; counted without who.
     const why=el('label',null,'fb-why',row);el('span',t('why'),null,why);const sel=el('select',null,null,why);sel.dataset.fbReason='';
     el('option',t('whySkip'),null,sel).value='';for(const [k,l] of W.reasons)el('option',l[lang],null,sel).value=k;
     el('p',t('whyNote'),'fb-note fb-small',row);
     btn(t('cancelYes'),'fb-danger',row,()=>call('billing_cancel',sel.value?{reason:sel.value}:{},r=>reload(fill(t('ends'),{date:fmt(r.until,lang)})))).dataset.fbCancelYes='';
     btn(t('keep'),null,row,()=>paint(d));});c.dataset.fbCancel='';}
   if(!app)btn(t('portal'),null,row,()=>call('billing_portal',{},r=>navigate(r.url))).dataset.fbPortal='';
   if(d.canWithdraw){
    const w=el('div',null,'fb-withdraw',parent);el('p',fill(t('withdrawNote'),{date:fmt(d.withdrawUntil,lang)}),'fb-note',w);
    const b=btn(t('withdraw'),'fb-danger-outline',w,()=>{w.replaceChildren();el('p',t('withdrawSure'),'fb-note',w);
     btn(t('withdraw'),'fb-danger',w,()=>call('billing_withdraw',{},r=>reload())).dataset.fbWithdrawYes='';btn(t('keep'),null,w,()=>paint(d));});b.dataset.fbWithdraw='';
   }
  }
  // AI-tegoed: what is left this month, the extra pack, and buying one (one-off, own consent).
  function credit(d,parent){
   const c=d.aiCredit;if(!c||!c.access&&!c.packLeft)return;
   const packSale=!app&&d.betalen!=='winkels'; // extra pakket gaat (nog) via Stripe: niet in de app of in winkelmodus
   const wrap=el('div',null,'fb-credit',parent);wrap.dataset.fbCredit='';el('h3',t('aiTitle'),null,wrap);
   if(c.monthly>0){
    const trialEnd=d.source==='trial'&&Number.isFinite(d.trial?.end)?d.trial.end:null;
    const line=el('p',null,'fb-credit-line',wrap);line.append(Object.assign(document.createElement('strong'),{textContent:fill(t(trialEnd===null?'aiLeft':'aiLeftTrial'),{left:c.leftMonth,monthly:c.monthly,end:trialEnd===null?'':fmt(trialEnd,lang)})}));
    const bar=el('div',null,'fb-bar'+(c.warn?' fb-bar-low':''),wrap);bar.setAttribute('role','meter');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',String(c.monthly));bar.setAttribute('aria-valuenow',String(c.leftMonth));
    bar.setAttribute('aria-label',t('aiTitle'));el('span',null,null,bar).style.width=Math.round(100*c.leftMonth/c.monthly)+'%';
    el('p',trialEnd===null?fill(t('aiRenews'),{date:fmt(c.renewsAt,lang)}):t('aiTrialEnds'),'fb-note',wrap).dataset.fbRenew2=trialEnd===null?'month':'trial';
   }
   if(c.packLeft>0)el('p',fill(t('aiPacks'),{n:c.packLeft,date:fmt(Math.max(...c.packs.map(p=>p.expiresAt)),lang)}),'fb-note',wrap).dataset.fbPackLeft=String(c.packLeft);
   // The € 4 month stop (or the app's total limit) can come before the counter: say so honestly, with the date.
   if(c.access&&c.capped){const p=el('p',fill(t(c.cappedBy==='total'?'aiCappedTotal':'aiCapped'),{date:fmt(c.capUntil??c.renewsAt,lang)})+(c.packLeft>0?' '+t('aiCappedPack'):''),'fb-warn',wrap);p.dataset.fbAiCapped=c.cappedBy||'member';}
   else if(c.access&&c.total<=0)el('p',t(packSale?'aiEmpty':'aiEmptyPlain'),'fb-warn',wrap).dataset.fbAiEmpty='';
   else if(c.warn)el('p',t('aiWarn'),'fb-warn',wrap).dataset.fbAiWarn='';
   el('p',t('aiWhatIs'),'fb-note fb-small',wrap);
   if(!c.access||!packSale)return;
   const p=c.pack,open=btn(fill(t('aiPackBtn'),{n:p.actions,price:eur(p.amount,lang)}),c.total<=0?'fb-primary':'',wrap,()=>{
    open.remove();const f=el('form',null,'fb-form',wrap);
    el('p',fill(t('aiPackNote'),{days:p.validDays}),'fb-note',f);
    const cl=el('label',null,'fb-check',f),cb=el('input',null,null,cl);cb.type='checkbox';cb.name='fb_pack_consent';cb.dataset.fbPackConsent=p.consent.version;el('span',p.consent.text,null,cl);
    terms(f);
    el('p',t('leave'),'fb-note',f);
    const go=el('button',t('aiPackPay'),'fb-primary',f);go.type='submit';go.dataset.fbPackPay='';
    f.onsubmit=e=>{e.preventDefault();if(!cb.checked){needTick(cb,cl);return;}
     call('billing_ai_pack_checkout',{consent:{immediateStart:true,textVersion:p.consent.version}},r=>navigate(r.url));};
   });open.dataset.fbPackOpen='';
  }
  function coaching(d,parent){
   if(app&&!d.ptInvite&&!d.requests.length)return;
   const wrap=el('div',null,'fb-pt',parent);el('h3',t('pt'),null,wrap);
   if(d.ptInvite){const inv=el('div',null,'fb-pt-invite',wrap);inv.dataset.fbPtInvite=d.ptInvite.id;el('p',t('ptInvite'),null,inv);
    const row=el('div',null,'fb-actions',inv);
    btn(t('ptInviteYes'),'fb-primary',row,()=>call('billing_pt_invite_answer',{id:d.ptInvite.id,accept:true},()=>reload(t('ptInviteDone')))).dataset.fbPtInviteYes='';
    btn(t('ptInviteNo'),null,row,()=>call('billing_pt_invite_answer',{id:d.ptInvite.id,accept:false},()=>reload(t('ptInviteDeclined')))).dataset.fbPtInviteNo='';}
   const last=d.requests[d.requests.length-1];
   if(last)el('p',W.ptStatus[last.status][lang],'fb-note',wrap).dataset.fbPtStatus=last.status;
   if(app||last?.status==='open'||d.source==='personal_coaching')return; // in de apps geen codeveld (Apple 3.1.1): daar nodigt Youri uit
   el('p',t('ptIntro'),'fb-note',wrap);
   const f=el('form',null,'fb-form',wrap);
   const cl=el('label',t('ptCode'),'fb-field',f),ci=el('input',null,null,cl);ci.name='fb_pt_code';ci.required=true;ci.maxLength=20;
   ci.autocomplete='off';ci.spellcheck=false;ci.setAttribute('autocapitalize','characters');ci.placeholder='FMZ-XXXX-XXXX';
   const s=el('button',t('ptCodeUse'),'fb-primary',f);s.type='submit';s.dataset.fbPtRedeem='';
   f.onsubmit=e=>{e.preventDefault();call('billing_pt_code_redeem',{code:ci.value},()=>reload(t('ptCodeDone')));};
  }
  // Cadeaucode (gratis dagen): alleen in de browser; in de apps mag geen eigen codeveld.
  function gift(d,parent){
   if(app)return;
   const wrap=el('div',null,'fb-pt',parent);el('h3',t('giftTitle'),null,wrap);el('p',t('giftIntro'),'fb-note',wrap);
   const f=el('form',null,'fb-form',wrap),l=el('label',t('giftTitle'),'fb-field',f),i=el('input',null,null,l);
   i.name='fb_gift';i.required=true;i.maxLength=20;i.autocomplete='off';i.spellcheck=false;i.setAttribute('autocapitalize','characters');
   const s=el('button',t('giftUse'),null,f);s.type='submit';s.dataset.fbGiftRedeem='';
   f.onsubmit=e=>{e.preventDefault();call('billing_gift_redeem',{code:i.value.trim()},r=>reload(fill(t(r.saved?'giftSaved':'giftDone'),{n:r.days,plan:W.plan[r.tier][lang]})));};
  }
  function savedDays(d,parent){
   for(const tier of ['ai','pro']){const n=(d.savedDays||[]).filter(x=>x.tier===tier).reduce((a,x)=>a+x.days,0);
    if(n)el('p',fill(t('savedDays'),{n,plan:W.plan[tier][lang]}),'fb-ok',parent).dataset.fbSaved=tier;}
  }
  function paint(d){
   box.replaceChildren();box.dataset.fbTier=d.tier;el('h2',t('title'),null,box);
   if(returned){const k={pending:'pending',pack_paid:'packPaid',pack_pending:'packPending'}[returned]||'paid';el('p',t(k),/pending/.test(returned)?'fb-warn':'fb-ok',box).dataset.fbReturned=returned;}
   status(d,box);savedDays(d,box);credit(d,box);
   if(d.trialAvailable&&!d.subscription){const tr=el('div',null,'fb-trial',box);btn(t('trialBtn'),'fb-primary',tr,()=>call('billing_trial_start',{},async()=>{await reload(t('trialDone'));offerInstall('trial');})).dataset.fbTrial='';el('p',t('trialNote'),'fb-note',tr);}
   if(d.subscription)manage(d,box);else if(d.tier!=='ai'||['trial','referral'].includes(d.source))offers(d,box);
   else if(app)restoreBtn(el('div',null,'fb-actions',box));
   coaching(d,box);gift(d,box);
   if(!app&&globalThis.FMZInstall&&globalThis.FMZInstall.platform()!=='installed'){const r=el('div',null,'fb-actions',box);btn(t('home'),null,r,()=>offerInstall('manual',true)).dataset.fbInstall='';}
  }
  box.textContent=t('loading');
  request('billing_read',{language:code}).then(d=>{if(!alive)return;paint(d);if(flash&&Date.now()-flash.at<10000)say(flash.text,'ok');flash=null;if(returned==='paid')onPaid(d);}).catch(()=>{if(alive)box.textContent=t('failed');});
  // Testronde 3: a trial started elsewhere (Vandaag, Youri AI) showed the old texts here until a new login: read again.
  const refresh=()=>request('billing_read',{language:code}).then(d=>{if(!alive)return;paint(d);if(flash&&Date.now()-flash.at<10000)say(flash.text,'ok');}).catch(()=>{});
  return {destroy(){alive=false;host.replaceChildren();},refresh};
 }
 // Used by the Vandaag tip's trial button.
 async function startTrial(request,lang=0){
  const r=await request('billing_trial_start',{language:CODES[L(lang)]});
  return r&&r.ok?{ok:true,text:W.trialDone[L(lang)]}:{ok:false,text:W.errors[r?.code]?W.errors[r.code][L(lang)]:W.failed[L(lang)]};
 }
 return {create,startTrial,takeReturn,words:W};
});
