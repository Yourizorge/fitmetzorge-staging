'use strict';
// Fixed texts for billing_v1 (NL / EN / DE). Stored in the member's outbox and e-mailed by billing_v1/mailer.cjs when it is on.
const L=['nl','en','de'];
const eur=c=>'€'+(c/100).toFixed(2).replace('.',',');
const date=(ms,lang)=>new Date(ms).toLocaleDateString({nl:'nl-NL',en:'en-GB',de:'de-DE'}[lang]||'nl-NL',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Amsterdam'});
const PLAN={pro:['Pro','Pro','Pro'],ai:['Youri AI','Youri AI','Youri AI']};
const INTERVAL={month:['per maand','per month','pro Monat'],year:['per jaar','per year','pro Jahr']};
const pick=(arr,lang)=>arr[Math.max(0,L.indexOf(lang))];
const CONSENT_VERSION='consent-2026-12-17-v1';
// AI-tegoed: an extra pack is digital content that starts at once (own consent text).
const PACK_CONSENT_VERSION='pack-consent-2026-12-19-v1';
const PACK_CONSENT=['Ik wil dat het pakket direct ingaat. Ik weet dat ik mijn herroepingsrecht verlies zodra ik AI-acties uit het pakket gebruik.',
 'I want the pack to start right away. I know I lose my right of withdrawal once I use AI actions from the pack.',
 'Ich möchte, dass das Paket sofort startet. Ich weiß, dass ich mein Widerrufsrecht verliere, sobald ich KI-Aktionen aus dem Paket nutze.'];
const CONSENT=['Ik wil direct starten. Ik weet dat ik binnen 14 dagen kan herroepen en dan alleen betaal voor de dagen die ik heb gebruikt.',
 'I want to start right away. I know I can withdraw within 14 days and then only pay for the days I used.',
 'Ich möchte sofort starten. Ich weiß, dass ich innerhalb von 14 Tagen widerrufen kann und dann nur die genutzten Tage bezahle.'];

function summaryLines({plan,interval,amount,lang}){
 return [
  pick(PLAN[plan],lang)+' · '+eur(amount)+' '+pick(INTERVAL[interval],lang)+' '+pick(['(incl. 21% btw)','(incl. 21% VAT)','(inkl. 21% MwSt.)'],lang),
  pick(['Wordt automatisch verlengd tot je opzegt.','Renews automatically until you cancel.','Verlängert sich automatisch, bis du kündigst.'],lang),
  pick(['Opzeggen kan altijd in de app (Profiel → Abonnement). Je houdt toegang tot het einde van de betaalde periode.',
   'You can cancel any time in the app (Profile → Subscription). You keep access until the end of the paid period.',
   'Du kannst jederzeit in der App kündigen (Profil → Abo). Du behältst den Zugang bis zum Ende des bezahlten Zeitraums.'],lang)
 ];
}

const MAIL={
 subscription_started:(d,lang)=>({subject:pick(['Welkom bij {plan}','Welcome to {plan}','Willkommen bei {plan}'],lang).replace('{plan}',pick(PLAN[d.plan],lang)),
  body:[pick(['Je abonnement is gestart.','Your subscription has started.','Dein Abo hat begonnen.'],lang),...summaryLines({...d,lang}),
   pick(['Toestemming direct starten: {v}. Herroepen kan tot {until} via de knop "Herroepen" in de app.','Consent to start right away: {v}. You can withdraw until {until} with the "Withdraw" button in the app.','Zustimmung zum sofortigen Start: {v}. Widerruf bis {until} über die Schaltfläche „Widerrufen“ in der App.'],lang)
    .replace('{v}',d.consentVersion||'-').replace('{until}',date(d.withdrawUntil,lang))].join('\n')}),
 subscription_cancelled:(d,lang)=>({subject:pick(['Je opzegging is ontvangen','Your cancellation is confirmed','Deine Kündigung ist bestätigt'],lang),
  body:pick(['Je abonnement stopt op {date}. Tot die dag houd je toegang. Bedacht? Tik in de app op "Toch niet opzeggen".','Your subscription ends on {date}. You keep access until then. Changed your mind? Tap "Keep subscription" in the app.','Dein Abo endet am {date}. Bis dahin behältst du den Zugang. Umentschieden? Tippe in der App auf „Doch nicht kündigen“.'],lang).replace('{date}',date(d.until,lang))
   +(d.refund>0?'\n'+pick(['Je krijgt {amount} terug voor de maanden na die datum die je al betaald had.','You get {amount} back for the months after that date that you had already paid.','Du bekommst {amount} für die bereits bezahlten Monate nach diesem Datum zurück.'],lang).replace('{amount}',eur(d.refund)):'')}),
 subscription_withdrawn:(d,lang)=>({subject:pick(['Je herroeping is verwerkt','Your withdrawal is processed','Dein Widerruf ist bearbeitet'],lang),
  body:pick(['Je abonnement is direct gestopt. Je krijgt {amount} terug voor de dagen die je niet gebruikt hebt.','Your subscription stopped immediately. You will get {amount} back for the days you did not use.','Dein Abo wurde sofort beendet. Du bekommst {amount} für die nicht genutzten Tage zurück.'],lang).replace('{amount}',eur(d.amount))}),
 payment_failed:(d,lang)=>({subject:pick(['Je betaling is niet gelukt','Your payment failed','Deine Zahlung ist fehlgeschlagen'],lang),
  body:pick(['We proberen het de komende dagen opnieuw. Lukt het binnen 7 dagen niet, dan ga je terug naar Gratis. Je kunt je betaalmethode wijzigen in de app.','We will retry over the next days. If it does not succeed within 7 days, you go back to Free. You can change your payment method in the app.','Wir versuchen es in den nächsten Tagen erneut. Klappt es nicht innerhalb von 7 Tagen, wechselst du zurück zu Gratis. Du kannst deine Zahlungsmethode in der App ändern.'],lang)}),
 renewal_reminder:(d,lang)=>({subject:pick(['Je jaarabonnement wordt binnenkort verlengd','Your yearly subscription renews soon','Dein Jahresabo verlängert sich bald'],lang),
  body:pick(['Op {date} wordt je jaarabonnement verlengd voor {amount}. Wil je dat niet? Zeg dan vóór die datum op in de app.','On {date} your yearly subscription renews for {amount}. Don\'t want that? Cancel in the app before that date.','Am {date} verlängert sich dein Jahresabo für {amount}. Willst du das nicht? Kündige vorher in der App.'],lang).replace('{date}',date(d.at,lang)).replace('{amount}',eur(d.amount))}),
 ai_pack_bought:(d,lang)=>({subject:pick(['Je extra AI-pakket staat klaar','Your extra AI pack is ready','Dein zusätzliches KI-Paket ist bereit'],lang),
  body:pick(['Je hebt {n} extra AI-acties gekocht voor {amount} (incl. 21% btw). Ze zijn geldig tot {date} en worden pas gebruikt als je maandtegoed op is.','You bought {n} extra AI actions for {amount} (incl. 21% VAT). They are valid until {date} and are only used once your monthly credit is used up.','Du hast {n} zusätzliche KI-Aktionen für {amount} (inkl. 21% MwSt.) gekauft. Sie gelten bis {date} und werden erst genutzt, wenn dein Monatsguthaben aufgebraucht ist.'],lang)
   .replace('{n}',d.actions).replace('{amount}',eur(d.amount)).replace('{date}',date(d.until,lang))}),
 ai_credit_low:(d,lang)=>({subject:pick(['Je AI-tegoed is bijna op','Your AI credit is almost used up','Dein KI-Guthaben ist fast aufgebraucht'],lang),
  // Trial (Youri 2026-12-22): 30 AI actions for the whole trial, so no "new credit next month".
  body:d.trial?pick(['Je hebt 80% van de 30 AI-acties van je proef gebruikt. Ze gelden voor je hele proef (tot {date}); er komen tijdens de proef geen nieuwe bij. Is het eerder op, dan blijft je coaching gewoon werken. Wil je daarna verder met Youri AI, dan kies je zelf een abonnement in de app (Profiel → Abonnement). Er wordt nooit automatisch iets afgeschreven.','You have used 80% of the 30 AI actions of your trial. They are for your whole trial (until {date}); no new ones are added during the trial. If they run out earlier, your coaching keeps working. Want to continue with Youri AI afterwards? Choose a subscription yourself in the app (Profile → Subscription). Nothing is ever charged automatically.','Du hast 80% der 30 KI-Aktionen deiner Testphase genutzt. Sie gelten für deine ganze Testphase (bis {date}); während der Testphase kommen keine neuen dazu. Sind sie früher aufgebraucht, funktioniert dein Coaching weiter. Möchtest du danach mit Youri AI weitermachen, wählst du selbst ein Abo in der App (Profil → Abo). Es wird nie automatisch etwas abgebucht.'],lang).replace('{date}',date(d.renewsAt,lang))
  :pick(['Je hebt deze maand 80% van je AI-tegoed gebruikt. Op {date} krijg je weer nieuw tegoed. Is het eerder op, dan blijft je coaching gewoon werken en kun je in de app (Profiel → Abonnement) een extra pakket kopen. Er wordt nooit automatisch iets afgeschreven.','You have used 80% of your AI credit this month. New credit arrives on {date}. If it runs out earlier, your coaching keeps working and you can buy an extra pack in the app (Profile → Subscription). Nothing is ever charged automatically.','Du hast diesen Monat 80% deines KI-Guthabens genutzt. Am {date} bekommst du neues Guthaben. Ist es früher aufgebraucht, funktioniert dein Coaching weiter und du kannst in der App (Profil → Abo) ein Zusatzpaket kaufen. Es wird nie automatisch etwas abgebucht.'],lang).replace('{date}',date(d.renewsAt,lang))}),
 // R8 klein (2026-12-23, privacy_v1 clean-up): the same warning as in the app, by e-mail; d.at = the deletion day.
 privacy_cleanup:(d,lang)=>({subject:pick(['Je FitMetZorge-account wordt binnenkort verwijderd','Your FitMetZorge account will be deleted soon','Dein FitMetZorge-Konto wird bald gelöscht'],lang),
  body:[pick(['Je hebt de FitMetZorge-app al lang niet geopend en je hebt geen abonnement. Volgens onze privacyverklaring verwijderen we dan je account en je gegevens. Dat gebeurt op {date}.',
    'You have not opened the FitMetZorge app for a long time and you have no subscription. Under our privacy statement we then delete your account and your data. This happens on {date}.',
    'Du hast die FitMetZorge-App lange nicht geöffnet und hast kein Abo. Laut unserer Datenschutzerklärung löschen wir dann dein Konto und deine Daten. Das passiert am {date}.'],lang).replace('{date}',date(d.at,lang)),
   pick(['Log in om je account te bewaren: https://appfmz.nl','Log in to keep your account: https://appfmz.nl','Melde dich an, um dein Konto zu behalten: https://appfmz.nl'],lang),
   pick(['Wil je je gegevens eerst downloaden? Dat kan in de app bij Profiel → Mijn gegevens.','Want to download your data first? You can do that in the app under Profile → My data.','Möchtest du deine Daten vorher herunterladen? Das geht in der App unter Profil → Meine Daten.'],lang)].join('\n')}),
 pt_code_used:d=>({subject:'PT-code gebruikt',body:d.member+" heeft PT-code '"+d.label+"' gebruikt. Personal Coaching staat nu aan voor dit lid."}),
 pt_request_owner:d=>({subject:'Nieuwe aanmelding Personal Coaching',body:['Een lid wil Personal Coaching.','Lid: '+d.member,'Doel: '+d.goal,'Voorkeursdagen: '+(d.days.join(', ')||'-'),'Toelichting: '+(d.note||'-'),'Bekijk en beantwoord de aanvraag in de app (Beheer → Personal Coaching).'].join('\n')})
};
function mail(kind,data,lang='nl'){const f=MAIL[kind];if(!f)throw Error('mail_kind');return f(data,lang);}
module.exports=Object.freeze({LANGS:L,eur,date,CONSENT,CONSENT_VERSION,PACK_CONSENT,PACK_CONSENT_VERSION,summaryLines,mail,pick});
