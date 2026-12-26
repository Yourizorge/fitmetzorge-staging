'use strict';
// Mijn gegevens (R7 wissen, AVG art. 15/17/20, 2026-12-23): download all own data as a JSON file, or delete the account.
// Display + controller only: the server (privacy_v1/service.cjs) checks who asks, stops Stripe first and wipes.
// The file is made in memory and handed to the browser as a download; nothing is kept on the phone (no localStorage).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberPrivacy=api;})(globalThis,()=>{
 const T={
  title:['Mijn gegevens','My data','Meine Daten'],
  rowSub:['Downloaden of je account verwijderen','Download or delete your account','Herunterladen oder Konto löschen'],
  dlTitle:['Mijn gegevens downloaden','Download my data','Meine Daten herunterladen'],
  dlText:['Je krijgt één bestand (JSON) met alles wat de app over jou bewaart: je profiel, intake, schema\'s, trainingen, voeding, records, je gesprekken met Youri AI, je meldingen en je toestemmingen. Bewaar het goed: er staan gezondheidsgegevens in.',
   'You get one file (JSON) with everything the app keeps about you: your profile, intake, plans, workouts, nutrition, records, your chats with Youri AI, your notifications and your consents. Keep it safe: it contains health data.',
   'Du bekommst eine Datei (JSON) mit allem, was die App über dich speichert: Profil, Intake, Pläne, Trainings, Ernährung, Rekorde, deine Gespräche mit Youri AI, deine Mitteilungen und Einwilligungen. Bewahre sie gut auf: Sie enthält Gesundheitsdaten.'],
  dlBtn:['Download mijn gegevens','Download my data','Meine Daten herunterladen'],dlBusy:['Bestand maken…','Making the file…','Datei wird erstellt…'],
  dlDone:['Je bestand staat klaar in je downloads.','Your file is in your downloads.','Deine Datei liegt in deinen Downloads.'],
  dlReady:['Je bestand is klaar. Tik op de knop om het te bewaren.','Your file is ready. Tap the button to save it.','Deine Datei ist fertig. Tippe auf den Knopf, um sie zu speichern.'],dlSave:['Bestand bewaren','Save file','Datei speichern'],
  delTitle:['Account verwijderen','Delete account','Konto löschen'],
  delWarn:['Dit kun je niet ongedaan maken.','This cannot be undone.','Das kann nicht rückgängig gemacht werden.'],
  delList:[['Je profiel, intake, schema\'s, trainingen, voeding, metingen, foto\'s en je gesprekken met Youri AI worden gewist.',
    'Loopt er een abonnement, dan zeggen we dat eerst op. Ben je nog binnen 14 dagen na de eerste betaling, dan krijg je het deel terug dat je niet gebruikt hebt; anders stopt het zonder terugbetaling.',
    'Betaal je via de App Store of Google Play? Dat abonnement kunnen wij niet stoppen. Zeg het zelf op in je telefoon (iPhone: Instellingen → je naam → Abonnementen; Android: Google Play → Betalingen en abonnementen), anders blijft Apple of Google afschrijven.',
    'Je pushmeldingen stoppen en je login wordt verwijderd. Daarna word je uitgelogd.',
    'Wat de wet ons verplicht te bewaren blijft: betalingen en facturen (7 jaar, voor de belastingdienst) en het bewijs van je toestemming. Die staan alleen nog onder een anoniem accountnummer, zonder je naam of e-mail.'],
   ['Your profile, intake, plans, workouts, nutrition, measurements, photos and your chats with Youri AI are erased.',
    'If a subscription is running, we cancel it first. Within 14 days of the first payment you get back the part you did not use; otherwise it stops without a refund.',
    'Paying through the App Store or Google Play? We cannot stop that subscription. Cancel it yourself on your phone (iPhone: Settings → your name → Subscriptions; Android: Google Play → Payments & subscriptions), or Apple or Google will keep charging you.',
    'Your push notifications stop and your login is deleted. Then you are signed out.',
    'What the law requires us to keep stays: payments and invoices (7 years, for the tax office) and the proof of your consent. They remain only under an anonymous account number, without your name or e-mail.'],
   ['Dein Profil, Intake, Pläne, Trainings, Ernährung, Messungen, Fotos und deine Gespräche mit Youri AI werden gelöscht.',
    'Läuft ein Abo, kündigen wir es zuerst. Innerhalb von 14 Tagen nach der ersten Zahlung bekommst du den ungenutzten Teil zurück; sonst endet es ohne Erstattung.',
    'Zahlst du über den App Store oder Google Play? Dieses Abo können wir nicht beenden. Kündige es selbst auf deinem Handy (iPhone: Einstellungen → dein Name → Abonnements; Android: Google Play → Zahlungen und Abos), sonst bucht Apple oder Google weiter ab.',
    'Deine Push-Mitteilungen enden und dein Login wird gelöscht. Danach wirst du abgemeldet.',
    'Was wir gesetzlich aufbewahren müssen, bleibt: Zahlungen und Rechnungen (7 Jahre, für das Finanzamt) und der Nachweis deiner Einwilligung. Sie stehen nur noch unter einer anonymen Kontonummer, ohne Namen oder E-Mail.']],
  paidStore:['Let op: je abonnement via de App Store of Google Play loopt nog. Zeg het zelf op in je telefoon, anders blijft Apple of Google afschrijven.','Note: your App Store or Google Play subscription is still running. Cancel it yourself on your phone, or Apple or Google will keep charging you.','Achtung: dein Abo über den App Store oder Google Play läuft noch. Kündige es selbst auf deinem Handy, sonst bucht Apple oder Google weiter ab.'],
  tip:['Tip: download eerst je gegevens als je ze wilt bewaren.','Tip: download your data first if you want to keep it.','Tipp: Lade zuerst deine Daten herunter, wenn du sie behalten willst.'],
  word:['VERWIJDER','DELETE','LÖSCHEN'],
  typeLabel:['Typ {w} om te bevestigen','Type {w} to confirm','Tippe {w} zur Bestätigung'],
  delBtn:['Account definitief verwijderen','Delete account for good','Konto endgültig löschen'],keep:['Account houden','Keep account','Konto behalten'],
  delBusy:['Bezig met verwijderen…','Deleting…','Wird gelöscht…'],
  wrong:['Typ het woord precies zo over.','Type the word exactly as shown.','Tippe das Wort genau so ab.'],
  done:['Je account is verwijderd. Je wordt nu uitgelogd.','Your account has been deleted. You are being signed out.','Dein Konto wurde gelöscht. Du wirst jetzt abgemeldet.'],
  failed:['Dat lukte niet. Probeer het later opnieuw of mail info@fitmetzorge.com.','That did not work. Try again later or e-mail info@fitmetzorge.com.','Das hat nicht geklappt. Versuch es später noch einmal oder schreib an info@fitmetzorge.com.'],
  stripe:['Je abonnement kon niet worden opgezegd, dus er is niets verwijderd. Probeer het later opnieuw of mail info@fitmetzorge.com.',
   'Your subscription could not be cancelled, so nothing was deleted. Try again later or e-mail info@fitmetzorge.com.',
   'Dein Abo konnte nicht gekündigt werden, deshalb wurde nichts gelöscht. Versuch es später noch einmal oder schreib an info@fitmetzorge.com.'],
  payOpen:['Er staat nog een betaling open (bijvoorbeeld een iDEAL-betaling die nog wordt verwerkt, of een betaalpagina die nog openstaat). Daarom is er niets verwijderd. Probeer het over een dag opnieuw of mail info@fitmetzorge.com.',
   'A payment is still open (for example an iDEAL payment that is still being processed, or a payment page that is still open). So nothing was deleted. Try again in a day or e-mail info@fitmetzorge.com.',
   'Eine Zahlung ist noch offen (zum Beispiel eine iDEAL-Zahlung, die noch bearbeitet wird, oder eine noch offene Zahlungsseite). Deshalb wurde nichts gelöscht. Versuch es in einem Tag noch einmal oder schreib an info@fitmetzorge.com.'],
  // Some steps failed (privacy_v1 complete:false): never claim the account is gone; Youri finishes it (owner log shows what is open).
  partly:['Het verwijderen is begonnen, maar nog niet helemaal klaar. Youri maakt het binnen een maand af; je hoeft daar niets voor te doen. Vragen? Mail info@fitmetzorge.com.',
   'The deletion has started but is not fully finished yet. Youri will finish it within a month; you do not need to do anything. Questions? E-mail info@fitmetzorge.com.',
   'Das Löschen hat begonnen, ist aber noch nicht ganz abgeschlossen. Youri schließt es innerhalb eines Monats ab; du musst nichts tun. Fragen? Schreib an info@fitmetzorge.com.'],
  out:['Je wordt nu uitgelogd.','You are being signed out.','Du wirst jetzt abgemeldet.'],
  limited:['Even wachten: probeer het over een uur opnieuw.','Please wait: try again in an hour.','Bitte warten: in einer Stunde erneut versuchen.'],
  back:['Profiel','Profile','Profil']
 };
 const pick=(row,l)=>row[l]||row[0];
 // Same word check as the server (privacy_v1/service.cjs confirmed): any of the three words, any case.
 const okWord=w=>typeof w==='string'&&['VERWIJDER','DELETE','LÖSCHEN'].includes(w.trim().toLocaleUpperCase('nl'));
 const errText=(code,l)=>pick(code==='stripe_failed'?T.stripe:code==='payment_open'?T.payOpen:code==='rate_limited'?T.limited:code==='confirm_needed'?T.wrong:T.failed,l);
 // In de iPhone- en Android-app alleen de eigen winkel noemen (winkel_v1/winkel.js).
 const shop=(c,x)=>{const W=(c.win||globalThis).FMZWinkel;return W?.names?W.names(x,W.inApp(c.win||globalThis)):x;};
 const apple=c=>(c.win||globalThis).FMZWinkel?.inApp?.(c.win||globalThis)==='apple';
 // iPhone-app: een download bestaat daar niet; het deelvenster van iOS bewaart het bestand (Bewaar in Bestanden) of deelt het.
 async function share(c,m){
  const w=c.win||globalThis,{file,data}=m.ready;
  try{
   const body=JSON.stringify(data,null,2);let f=new w.File([body],file,{type:'application/json'});
   if(!w.navigator.canShare?.({files:[f]}))f=new w.File([body],file.replace(/\.json$/,'.txt'),{type:'text/plain'});
   await w.navigator.share({files:[f]});m.ready=null;m.msg=null;
  }catch(e){if(e?.name!=='AbortError')m.msg={ok:false,text:pick(T.failed,c.lang)};}
  c.rerender();
 }
 // Hand the JSON to the browser as a file download (memory only).
 function save(win,file,data){
  const blob=new win.Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=win.URL.createObjectURL(blob),a=win.document.createElement('a');
  a.href=url;a.download=file;a.rel='noopener';win.document.body.append(a);a.click();a.remove();
  win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
 }
 async function download(c,m){
  if(m.dlBusy)return;m.dlBusy=true;m.msg=null;c.rerender();
  let r;try{r=await c.req('privacy_export',{});}catch{r=null;}
  m.dlBusy=false;
  if(r?.ok&&apple(c)){m.ready={file:r.file,data:r.data};m.msg={ok:true,text:pick(T.dlReady,c.lang)};} // tweede tik: iOS wil het deelvenster direct na een tik
  else if(r?.ok){try{save(c.win||globalThis,r.file,r.data);m.msg={ok:true,text:pick(T.dlDone,c.lang)};}catch{m.msg={ok:false,text:pick(T.failed,c.lang)};}}
  else m.msg={ok:false,text:errText(r?.code,c.lang)};
  c.rerender();
 }
 async function remove(c,m,leave){
  if(m.delBusy)return;
  if(!okWord(m.word)){m.delErr=pick(T.wrong,c.lang);c.rerender();return;}
  m.delBusy=true;m.delErr=null;c.rerender();
  let r;try{r=await c.req('privacy_delete',{confirm:m.word});}catch{r=null;}
  m.delBusy=false;
  if(r?.ok){m.gone=true;m.partly=r.complete===false;m.out=r.loggedOut!==false;m.store=r.paid==='store';c.rerender();if(!m.out)return r;(leave||(()=>{const w=c.win||globalThis;w.setTimeout(()=>{try{w.location.replace('/');}catch{w.location.reload();}},m.store?12000:2500);}))();return r;}
  m.delErr=errText(r?.code,c.lang);c.rerender();return r;
 }
 // Row on Profiel.
 function row(c){
  const {h}=c;
  return h('a',{class:'r',href:c.K.href('gegevens')},h('span','ico',c.icon('slot')),h('span','t',h('b',null,pick(T.title,c.lang)),h('span',null,pick(T.rowSub,c.lang))),c.icon('pijl','chev'));
 }
 // The screen #gegevens.
 function screen(c,{kop}){
  const {h}=c,l=c.lang,m=c.mem('gegevens');
  const head=kop(c,{title:pick(T.title,l),back:c.K.href('profiel')});
  if(m.gone)return [head,h('div','wrap gegevens',h('section',{class:'kaart',role:'status'},h('h2','vraag',pick(T.delTitle,l)),h('p',null,m.partly?pick(T.partly,l)+(m.out?' '+pick(T.out,l):''):pick(T.done,l)),m.store?h('p',{class:'notitie rood'},h('b',null,shop(c,pick(T.paidStore,l)))):null))];
  const dl=(h('section',{class:'kaart','aria-labelledby':'gg-dl'},
   h('h2',{class:'vraag',id:'gg-dl'},pick(T.dlTitle,l)),h('p','label',pick(T.dlText,l)),
   h('button',{type:'button',class:'knop vol',disabled:m.dlBusy?'':null,'aria-busy':m.dlBusy?'true':null,on:{click:()=>download(c,m)}},c.icon('lijst'),pick(m.dlBusy?T.dlBusy:T.dlBtn,l)),
   m.msg?h('p',{class:'notitie'+(m.msg.ok?'':' rood'),role:m.msg.ok?'status':'alert'},m.msg.text):null,
   m.ready?h('button',{type:'button',class:'knop vol',on:{click:()=>share(c,m)}},pick(T.dlSave,l)):null));
  const word=pick(T.word,l),fid='gg-woord',eid='gg-fout';
  const field=h('input',{class:'veld',id:fid,type:'text',autocomplete:'off',autocapitalize:'characters',spellcheck:'false',value:m.word||'',
   'aria-describedby':m.delErr?eid:null,'aria-invalid':m.delErr?'true':null,on:{input:ev=>{m.word=ev.target.value;if(m.delErr){m.delErr=null;}}}});
  const del=(h('section',{class:'kaart gevaar','aria-labelledby':'gg-del'},
   h('h2',{class:'vraag',id:'gg-del'},pick(T.delTitle,l)),h('p',{class:'rood'},h('b',null,pick(T.delWarn,l))),
   h('ul','gg-lijst',...pick(T.delList,l).map(x=>h('li',null,shop(c,x)))),h('p','label',pick(T.tip,l)),
   h('label',{class:'veldlabel',for:fid},pick(T.typeLabel,l).replace('{w}',word),field),
   m.delErr?h('p',{class:'notitie rood',id:eid,role:'alert'},m.delErr):null,
   h('div','gg-knoppen',
    h('button',{type:'button',class:'knop gg-weg',disabled:m.delBusy?'':null,'aria-busy':m.delBusy?'true':null,on:{click:()=>remove(c,m)}},c.icon('kruis'),pick(m.delBusy?T.delBusy:T.delBtn,l)),
    h('a',{class:'knop rand',href:c.K.href('profiel')},pick(T.keep,l)))));
  return [head,h('div','wrap gegevens',dl,del)];
 }
 return Object.freeze({T,okWord,errText,row,screen,download,remove,save});
});
