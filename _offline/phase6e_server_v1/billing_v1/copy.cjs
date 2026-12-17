'use strict';
// Fixed texts for billing_v1 (NL / EN / DE). Mails go to a LOCAL outbox only.
const L=['nl','en','de'];
const eur=c=>'€'+(c/100).toFixed(2).replace('.',',');
const date=(ms,lang)=>new Date(ms).toLocaleDateString({nl:'nl-NL',en:'en-GB',de:'de-DE'}[lang]||'nl-NL',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Amsterdam'});
const PLAN={pro:['Pro','Pro','Pro'],ai:['Youri AI','Youri AI','Youri AI']};
const INTERVAL={month:['per maand','per month','pro Monat'],year:['per jaar','per year','pro Jahr']};
const pick=(arr,lang)=>arr[Math.max(0,L.indexOf(lang))];
const CONSENT_VERSION='consent-2026-12-17-v1';
const CONSENT=['Ik wil direct starten. Ik weet dat ik binnen 14 dagen kan herroepen en dan alleen betaal voor de dagen die ik heb gebruikt.',
 'I want to start right away. I know I can withdraw within 14 days and then only pay for the days I used.',
 'Ich möchte sofort starten. Ich weiß, dass ich innerhalb von 14 Tagen widerrufen kann und dann nur die genutzten Tage bezahle.'];

function summaryLines({plan,interval,amount,lang}){
 return [
  pick(PLAN[plan],lang)+' · '+eur(amount)+' '+pick(INTERVAL[interval],lang)+' '+pick(['(incl. 21% btw)','(incl. 21% VAT)','(inkl. 21% MwSt.)'],lang),
  pick(['Wordt automatisch verlengd tot je opzegt.','Renews automatically until you cancel.','Verlängert sich automatisch, bis du kündigst.'],lang),
  pick(['Opzeggen kan altijd in de app (Instellingen → Abonnement). Je houdt toegang tot het einde van de betaalde periode.',
   'You can cancel any time in the app (Settings → Subscription). You keep access until the end of the paid period.',
   'Du kannst jederzeit in der App kündigen (Einstellungen → Abo). Du behältst den Zugang bis zum Ende des bezahlten Zeitraums.'],lang)
 ];
}

const MAIL={
 subscription_started:(d,lang)=>({subject:pick(['Welkom bij {plan}','Welcome to {plan}','Willkommen bei {plan}'],lang).replace('{plan}',pick(PLAN[d.plan],lang)),
  body:[pick(['Je abonnement is gestart.','Your subscription has started.','Dein Abo hat begonnen.'],lang),...summaryLines({...d,lang}),
   pick(['Toestemming direct starten: {v}. Herroepen kan tot {until} via de knop "Herroepen" in de app.','Consent to start right away: {v}. You can withdraw until {until} with the "Withdraw" button in the app.','Zustimmung zum sofortigen Start: {v}. Widerruf bis {until} über die Schaltfläche „Widerrufen“ in der App.'],lang)
    .replace('{v}',d.consentVersion||'-').replace('{until}',date(d.withdrawUntil,lang))].join('\n')}),
 subscription_cancelled:(d,lang)=>({subject:pick(['Je opzegging is ontvangen','Your cancellation is confirmed','Deine Kündigung ist bestätigt'],lang),
  body:pick(['Je abonnement stopt op {date}. Tot die dag houd je toegang. Bedacht? Tik in de app op "Toch niet opzeggen".','Your subscription ends on {date}. You keep access until then. Changed your mind? Tap "Keep subscription" in the app.','Dein Abo endet am {date}. Bis dahin behältst du den Zugang. Umentschieden? Tippe in der App auf „Doch nicht kündigen“.'],lang).replace('{date}',date(d.until,lang))}),
 subscription_withdrawn:(d,lang)=>({subject:pick(['Je herroeping is verwerkt','Your withdrawal is processed','Dein Widerruf ist bearbeitet'],lang),
  body:pick(['Je abonnement is direct gestopt. Je krijgt {amount} terug voor de dagen die je niet gebruikt hebt.','Your subscription stopped immediately. You will get {amount} back for the days you did not use.','Dein Abo wurde sofort beendet. Du bekommst {amount} für die nicht genutzten Tage zurück.'],lang).replace('{amount}',eur(d.amount))}),
 payment_failed:(d,lang)=>({subject:pick(['Je betaling is niet gelukt','Your payment failed','Deine Zahlung ist fehlgeschlagen'],lang),
  body:pick(['We proberen het de komende dagen opnieuw. Lukt het binnen 7 dagen niet, dan ga je terug naar Gratis. Je kunt je betaalmethode wijzigen in de app.','We will retry over the next days. If it does not succeed within 7 days, you go back to Free. You can change your payment method in the app.','Wir versuchen es in den nächsten Tagen erneut. Klappt es nicht innerhalb von 7 Tagen, wechselst du zurück zu Gratis. Du kannst deine Zahlungsmethode in der App ändern.'],lang)}),
 renewal_reminder:(d,lang)=>({subject:pick(['Je jaarabonnement wordt binnenkort verlengd','Your yearly subscription renews soon','Dein Jahresabo verlängert sich bald'],lang),
  body:pick(['Op {date} wordt je jaarabonnement verlengd voor {amount}. Wil je dat niet? Zeg dan vóór die datum op in de app.','On {date} your yearly subscription renews for {amount}. Don\'t want that? Cancel in the app before that date.','Am {date} verlängert sich dein Jahresabo für {amount}. Willst du das nicht? Kündige vorher in der App.'],lang).replace('{date}',date(d.at,lang)).replace('{amount}',eur(d.amount))}),
 pt_request_owner:d=>({subject:'Nieuwe aanmelding Personal Coaching',body:['Een lid wil Personal Coaching.','Lid: '+d.member,'Doel: '+d.goal,'Voorkeursdagen: '+(d.days.join(', ')||'-'),'Toelichting: '+(d.note||'-'),'Bekijk en beantwoord de aanvraag in de app (Beheer → Personal Coaching).'].join('\n')})
};
function mail(kind,data,lang='nl'){const f=MAIL[kind];if(!f)throw Error('mail_kind');return f(data,lang);}
module.exports=Object.freeze({LANGS:L,eur,date,CONSENT,CONSENT_VERSION,summaryLines,mail,pick});
