(function(root){'use strict';
// Display/controller only. Node owns reminder policy; host owns transport and before-adopt validation.
const kinds=Object.freeze(['training','nutrition','checkin']);
const words={
 title:['Herinneringen in deze app','Reminders in this app','Erinnerungen in dieser App'],
 simulation:['Simulatie: geen echte push, achtergrondtaken of bewezen duurzame opslag. Alleen expliciet opslaan verstuurt een aanvraag.','Simulation: no real push, background tasks or proven durable storage. Only explicit saving sends a request.','Simulation: keine echten Push-Nachrichten, Hintergrundaufgaben oder nachgewiesene dauerhafte Speicherung. Nur ausdrückliches Speichern sendet eine Anfrage.'],
 training:['Training','Training','Training'],nutrition:['Voeding','Nutrition','Ernährung'],checkin:['Check-in','Check-in','Check-in'],
 zone:['IANA-tijdzone','IANA time zone','IANA-Zeitzone'],zoneHelp:['Vul een zone in, bijvoorbeeld Europe/Amsterdam. Leeg betekent geen gekozen zone; je apparaat kiest deze niet voor je. Bestaande afspraken behouden hun oorspronkelijke tijdstip.','Enter a zone, for example Europe/Amsterdam. Empty means no selected zone; your device does not choose it for you. Existing appointments retain their original instant.','Gib eine Zone ein, zum Beispiel Europe/Amsterdam. Leer bedeutet keine gewählte Zone; dein Gerät wählt sie nicht für dich. Bestehende Termine behalten ihren ursprünglichen Zeitpunkt.'],
 review:['Wijzigingen controleren','Review changes','Änderungen prüfen'],old:['Nu opgeslagen','Currently stored','Derzeit gespeichert'],next:['Jouw keuze','Your choice','Deine Auswahl'],
 on:['Aan','On','Ein'],off:['Uit','Off','Aus'],unset:['Niet gekozen','Not selected','Nicht gewählt'],
 cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],send:['Herinneringskeuzes opslaan','Save reminder choices','Erinnerungsauswahl speichern'],
 reviewTitle:['Herinneringskeuzes controleren','Review reminder choices','Erinnerungsauswahl prüfen'],
 note:['Dit wijzigt alleen deze drie keuzes en de weergavetijdzone. Het plan, de afspraken en bronregistraties veranderen niet. Inschakelen maakt geen ontbrekende afspraak aan.','This changes only these three choices and the display time zone. The plan, appointments and source records do not change. Enabling does not create a missing appointment.','Dies ändert nur diese drei Optionen und die Anzeigezeitzone. Plan, Termine und Quelldaten bleiben unverändert. Aktivieren erstellt keinen fehlenden Termin.'],
 unavailable:['De huidige herinneringsbron of toegang ontbreekt. Er wordt niets verstuurd.','The current reminder source or access is unavailable. Nothing is sent.','Die aktuelle Erinnerungsquelle oder der Zugriff fehlt. Nichts wird gesendet.'],
 invalid:['Controleer de drie keuzes en de IANA-zone. De server valideert de zone bij opslaan.','Check the three choices and the IANA zone. The server validates the zone when saving.','Prüfe die drei Optionen und die IANA-Zone. Der Server validiert die Zone beim Speichern.'],
 dirty:['Er staat andere onbewaarde invoer. Bewaar of herstel die eerst; deze aanvraag slaat andere velden niet op.','Other input is unsaved. Save or revert it first; this request does not save other fields.','Andere Eingaben sind ungespeichert. Speichere sie zuerst oder setze sie zurück; diese Anfrage speichert keine anderen Felder.'],
 pending:['Een eerdere aanvraag blijft onzeker. Herhaal alleen die oorspronkelijke aanvraag bewust; geen nieuwe aanvraag of automatische herhaling.','An earlier request remains uncertain. Explicitly retry only that original request; no new request or automatic retry.','Eine frühere Anfrage bleibt ungewiss. Wiederhole nur diese ursprüngliche Anfrage ausdrücklich; keine neue Anfrage oder automatische Wiederholung.'],
 changed:['De bron, sessie of invoer veranderde. Sluit deze controle en lees de huidige gegevens.','The source, session or input changed. Close this review and read the current data.','Quelle, Sitzung oder Eingabe geändert. Schließe diese Prüfung und lies die aktuellen Daten.'],
 unchanged:['Deze keuzes zijn al opgeslagen; er wordt niets verstuurd.','These choices are already stored; nothing is sent.','Diese Optionen sind bereits gespeichert; nichts wird gesendet.'],
 sending:['Keuzes versturen…','Sending choices…','Auswahl wird gesendet…'],
 saved:['De exacte keuzes zijn teruggelezen. Dit bevestigt geen push of achtergrondbezorging.','The exact choices were read back. This does not confirm push or background delivery.','Die genaue Auswahl wurde zurückgelesen. Dies bestätigt keine Push- oder Hintergrundzustellung.'],
 unverified:['Opslaan is niet bevestigd. Invoer blijft behouden; er wordt niet automatisch herhaald.','Saving is unconfirmed. Input is retained; there is no automatic retry.','Speichern ist nicht bestätigt. Eingaben bleiben erhalten; keine automatische Wiederholung.'],
 today:['Herinneringsbronnen vandaag','Today’s reminder sources','Heutige Erinnerungsquellen'],
 openSeen:['Herinnering bekijken','View reminder','Erinnerung ansehen'],seenTitle:['Herinnering uit de huidige bron','Reminder from the current source','Erinnerung aus der aktuellen Quelle'],
 seenSend:['Bekeken registreren','Record as viewed','Als angesehen erfassen'],
 seenNote:['Alleen openen registreert niets. Met de knop registreer je bewust deze ontvangen herinnering als bekeken; dit past geen plan toe.','Opening alone records nothing. The button explicitly records this received reminder as viewed; it does not apply a plan.','Öffnen allein erfasst nichts. Die Schaltfläche erfasst diese empfangene Erinnerung ausdrücklich als angesehen; sie wendet keinen Plan an.'],
 seenSaved:['De exacte bekeken-registratie is teruggelezen. Geen bewijs van push of achtergrondbezorging.','The exact viewed record was read back. No proof of push or background delivery.','Der genaue Gesehen-Eintrag wurde zurückgelesen. Kein Nachweis einer Push- oder Hintergrundzustellung.'],
 trialTitle:['Laatste lokale proefdag','Final local trial day','Letzter lokaler Testtag'],
 trialEnds:['Vast eindtijdstip van de ontvangen proefbron','Fixed end instant of the received trial source','Fester Endzeitpunkt der empfangenen Testquelle'],
 trialNote:['Deze melding verandert de proefperiode niet en verlengt niets. Er wordt niets automatisch verstuurd.','This notice does not change or extend the trial. Nothing is sent automatically.','Dieser Hinweis ändert oder verlängert den Testzeitraum nicht. Nichts wird automatisch gesendet.'],
 trialUnavailable:['Proefdagmelding niet beschikbaar','Trial-day notice unavailable','Testtaghinweis nicht verfügbar'],
 entitlement_source_missing:['Er is geen proefperiodebron ontvangen.','No trial source was received.','Keine Testzeitraumquelle empfangen.'],
 source:['Brondetails','Source details','Quelldetails'],eligible:['Beschikbaar volgens de ontvangen bron','Available according to the received source','Laut empfangener Quelle verfügbar'],
 readOnly:['Dit is de ontvangen beoordeling, geen bewijs dat een melding is bezorgd of gezien. Alleen lezen schrijft niets en kiest geen andere tijd.','This is the received assessment, not proof that a reminder was delivered or seen. Reading alone writes nothing and chooses no other time.','Dies ist die empfangene Bewertung, kein Nachweis einer zugestellten oder gesehenen Erinnerung. Lesen schreibt nichts und wählt keine andere Zeit.'],
 noOutcomes:['Er zijn geen verdere bronuitkomsten ontvangen.','No further source outcomes were received.','Keine weiteren Quellergebnisse empfangen.'],
 original:['Oorspronkelijk UTC-tijdstip','Original UTC instant','Ursprünglicher UTC-Zeitpunkt'],
 local:['Ontvangen lokale weergave','Received local display','Empfangene lokale Anzeige'],
 version:['Versie','Version','Version'],
 zone_missing:['Kies eerst expliciet een tijdzone.','First explicitly select a time zone.','Wähle zuerst ausdrücklich eine Zeitzone.'],
 category_disabled:['Deze categorie staat uit.','This category is off.','Diese Kategorie ist ausgeschaltet.'],
 dated_occurrence_missing:['Een gedateerde afspraak ontbreekt. Er wordt geen datum verzonnen.','A dated appointment is missing. No date is invented.','Ein datierter Termin fehlt. Es wird kein Datum erfunden.'],
 dated_nutrition_occurrence_missing:['De voedingsbron bevat geen gedateerde maaltijdafspraak. Een maaltijdmoment is daarvoor niet genoeg.','The nutrition source has no dated meal appointment. A meal time alone is insufficient.','Die Ernährungsquelle enthält keinen datierten Mahlzeitentermin. Eine Mahlzeitenzeit allein reicht nicht aus.'],
 already_shown:['Volgens de ontvangen registratie al getoond; niet opnieuw aanbieden.','Already shown according to the received record; do not offer again.','Laut empfangenem Eintrag bereits gezeigt; nicht erneut anbieten.'],
 daily_cap:['De daglimiet is volgens de bron bereikt.','The source reports that the daily limit was reached.','Laut Quelle ist das Tageslimit erreicht.'],
 daily_cap_candidate:['Een andere bron heeft voor deze categorie en dag voorrang.','Another source takes precedence for this category and day.','Eine andere Quelle hat für diese Kategorie und diesen Tag Vorrang.'],
 not_due:['Volgens het brontijdstip nog niet aan de beurt.','Not due yet according to the source instant.','Laut Quellzeitpunkt noch nicht fällig.'],
 missed_local_day:['Deze bron hoort bij een andere lokale dag; niet alsnog aanbieden.','This source belongs to a different local day; do not offer it late.','Diese Quelle gehört zu einem anderen lokalen Tag; nicht nachträglich anbieten.'],
 ambiguous_local_time:['Dit lokale tijdstip bestaat tweemaal bij de klokovergang. Een expliciete bronkeuze ontbreekt; er is niets automatisch gekozen.','This local time occurs twice during the clock change. An explicit source choice is missing; nothing was selected automatically.','Diese Ortszeit tritt bei der Zeitumstellung zweimal auf. Eine ausdrückliche Quellauswahl fehlt; nichts wurde automatisch gewählt.'],
 nonexistent_local_time:['Dit lokale tijdstip bestaat niet bij de klokovergang. Geen automatische verschuiving; een geldige bronkeuze is nodig.','This local time does not exist during the clock change. No automatic shift; a valid source choice is needed.','Diese Ortszeit existiert bei der Zeitumstellung nicht. Keine automatische Verschiebung; eine gültige Quellauswahl ist nötig.'],
 source_expired:['De bron is verlopen.','The source has expired.','Die Quelle ist abgelaufen.'],
 source_not_yet_valid:['De bron is nog niet geldig.','The source is not valid yet.','Die Quelle ist noch nicht gültig.'],
 occurrence_outside_source:['De afspraak valt buiten de geldigheid van de bron.','The appointment falls outside the source validity.','Der Termin liegt außerhalb der Gültigkeit der Quelle.'],
 deadline_expired:['De brontermijn is verstreken.','The source deadline has passed.','Die Quellfrist ist verstrichen.'],
 consent:['Toestemming ontbreekt; geen herinneringsactie beschikbaar.','Consent is absent; no reminder action is available.','Zustimmung fehlt; keine Erinnerungsaktion verfügbar.'],
 unknown:['Deze bronuitkomst is niet beschikbaar voor een actie.','This source outcome is unavailable for an action.','Dieses Quellergebnis steht für keine Aktion zur Verfügung.']
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const w=(key,l)=>words[key]?.[Number.isInteger(l)&&l>=0&&l<=2?l:0]||words.unknown[0];
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===keys.slice().sort().join('|');
const equal=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(key=>Object.hasOwn(b,key)&&equal(a[key],b[key]));};
const defaults=()=>({zone:null,enabled:{training:false,nutrition:false,checkin:false}});
function preferences(p){return exact(p,['zone','enabled'])&&(p.zone===null||typeof p.zone==='string'&&p.zone.length<=100&&/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(p.zone))&&exact(p.enabled,kinds)&&kinds.every(k=>typeof p.enabled[k]==='boolean');}
function identity(v){return v&&typeof v.actor==='string'&&v.actor.length>0&&typeof v.workspace==='string'&&v.workspace.length>0&&v.role==='member'&&Number.isSafeInteger(v.version)&&v.version>=0&&v.state?.consent===true;}
function projection(v){const r=v?.reminders;return r&&preferences(r.preferences)&&Number.isSafeInteger(r.version)&&r.version>0&&r.identity_authority==='synthetic_domain_alias_only'&&r.backend_status==='INTEGRATION_PENDING'?r:null;}
function read(form){try{const zone=form.querySelector('[data-reminder-zone]').value;const p={zone:zone===''?null:zone,enabled:Object.fromEntries(kinds.map(k=>[k,form.querySelector('[data-reminder-kind="'+k+'"]').checked]))};return preferences(p)?p:null;}catch{return null;}}
function settings(view,l=0){
 const r=projection(view),p=r?.preferences||defaults(),enabled=identity(view)&&!!r;
 return '<section class="card" data-reminder-settings><h2>'+w('title',l)+'</h2><p>'+w('simulation',l)+'</p><form data-reminder-form><fieldset'+(enabled?'':' disabled')+'><legend>'+w('title',l)+'</legend>'+kinds.map(k=>'<label style="display:flex;align-items:center;gap:.5rem;min-height:44px"><input type="checkbox" name="reminder_'+k+'" data-reminder-kind="'+k+'"'+(p.enabled[k]?' checked':'')+'>'+w(k,l)+'</label>').join('')+'<label style="display:block" for="reminder-zone">'+w('zone',l)+'</label><input id="reminder-zone" name="reminder_zone" data-reminder-zone type="text" maxlength="100" autocomplete="off" spellcheck="false" aria-describedby="reminder-zone-help" value="'+esc(p.zone||'')+'" placeholder="Europe/Amsterdam" style="box-sizing:border-box;width:100%;min-width:0;min-height:44px"><p id="reminder-zone-help">'+w('zoneHelp',l)+'</p><button type="submit" data-reminder-review style="min-height:44px;max-width:100%;white-space:normal">'+w('review',l)+'</button></fieldset></form>'+(!enabled?'<p role="status">'+w('unavailable',l)+'</p>':'')+'</section>';
}
function candidate(r,key){
 if(!r||r.status!=='evaluated'||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||!Array.isArray(r.candidates)||!Array.isArray(r.origins))return null;
 const es=r.candidates.filter(e=>e.key===key);if(es.length!==1)return null;const e=es[0];
 const os=r.origins.filter(o=>o.id===e.id&&o.kind===e.kind&&o.planVersion===e.version&&o.originalUtc===e.scheduledAt&&o.displayZone===e.zone&&o.displayDate===e.date&&o.displayTime===e.time);
 return os.length===1&&kinds.includes(e.kind)&&r.preferences.enabled[e.kind]&&e.reference&&typeof e.reference.sha256==='string'&&/^[a-f0-9]{64}$/.test(e.reference.sha256)?{event:e,origin:os[0]}:null;
}
function trialHTML(r,l){
 const t=r.trial;
 if(t?.visible===true&&t.kind==='trial_final_day'&&typeof t.key==='string'&&Number.isSafeInteger(t.source_version)&&t.source_version>0&&Number.isSafeInteger(t.endsAt)&&t.endsAt>=946684800000&&t.endsAt<4133980800000&&typeof t.zone==='string'&&typeof t.date==='string')return '<section data-reminder-trial><h3>'+w('trialTitle',l)+'</h3><p>'+esc(t.date+' · '+t.zone)+'</p><p>'+w('trialEnds',l)+': <time data-reminder-trial-end data-value="'+t.endsAt+'" datetime="'+new Date(t.endsAt).toISOString()+'">'+new Date(t.endsAt).toISOString()+'</time></p><p>'+w('trialNote',l)+'</p></section>';
 if(t?.visible===false&&['zone_missing','entitlement_source_missing'].includes(t.reason))return '<section data-reminder-trial-unavailable><h3>'+w('trialUnavailable',l)+'</h3><p>'+w(t.reason,l)+'</p></section>';
 return '';
}
function today(view,l=0){
 const r=projection(view);
 if(!identity(view)||!r)return '<section class="card" data-reminder-today><h2>'+w('today',l)+'</h2><p>'+w('unavailable',l)+'</p></section>';
 const lines=[],reason=x=>w(Object.hasOwn(words,x)?x:'unknown',l),origins=Array.isArray(r.origins)?r.origins:[];
 for(const kind of kinds)if(!r.preferences.enabled[kind])lines.push('<li data-reminder-disabled="'+kind+'">'+w(kind,l)+': '+w('category_disabled',l)+'</li>');
 for(const x of (Array.isArray(r.missing)?r.missing:[]).slice(0,24))lines.push('<li data-reminder-outcome="'+esc(x.reason)+'">'+(kinds.includes(x.kind)?w(x.kind,l)+': ':'')+reason(x.reason)+'</li>');
 for(const x of (Array.isArray(r.outcomes)?r.outcomes:[]).slice(0,24)){const o=origins.find(o=>o.id===x.id);lines.push('<li data-reminder-outcome="'+esc(x.reason)+'">'+(kinds.includes(o?.kind)?w(o.kind,l)+': ':'')+reason(x.reason)+'</li>');}
 for(const e of (Array.isArray(r.candidates)?r.candidates:[]).slice(0,24)){
  const c=candidate(r,e.key);if(!c){lines.push('<li>'+w('unknown',l)+'</li>');continue;}
  const o=c.origin;lines.push('<li data-reminder-candidate="'+esc(e.id)+'"><strong>'+w(e.kind,l)+': '+w('eligible',l)+'</strong><p>'+w('local',l)+': '+esc(e.date+' '+e.time+' · '+e.zone)+'</p><details><summary>'+w('source',l)+'</summary><p style="overflow-wrap:anywhere">'+w('original',l)+': '+esc(o.originalUtc)+' · '+esc(o.sourceDate)+' '+esc(o.sourceTime)+' UTC</p><p style="overflow-wrap:anywhere">'+esc(e.reference.id)+' · '+w('version',l)+' '+esc(e.reference.version)+' · '+esc(e.reference.sha256)+'</p></details><button type="button" data-reminder-seen data-reminder-key="'+esc(e.key)+'" style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+w('openSeen',l)+'</button></li>');
 }
 if(r.status==='blocked')lines.push('<li>'+reason(r.reason)+'</li>');
 return '<section class="card" data-reminder-today><h2>'+w('today',l)+'</h2><p>'+w('simulation',l)+'</p><p>'+w('readOnly',l)+'</p>'+(lines.length?'<ul>'+lines.join('')+'</ul>':'<p>'+w('noOutcomes',l)+'</p>')+trialHTML(r,l)+'</section>';
}
function freeze(x){if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;}
function create(host){
 const doc=host.document,known=new WeakMap(),say=k=>w(k,host.language());
 function snapshot(view,epoch,data,action='reminder_preferences'){return freeze({view:structuredClone(view),epoch,data:structuredClone(data),action});}
 function current(b){return b.epoch===host.epoch()&&identity(host.view())&&equal(b.view,host.view());}
 function bind(form){form.onsubmit=e=>{e.preventDefault();open(form);};return form;}
 function openSeen(trigger,original=null){
  if(host.busy()||doc.querySelector('#reminder-review-dialog')||(!original&&!trigger?.isConnected))return;
  const v=host.view(),epoch=host.epoch(),r=projection(v),record=original&&known.get(original),key=original?.request?.data?.key||trigger?.dataset?.reminderKey;
  const c=candidate(r,key);
  if(!identity(v)||!c||typeof host.confirmed!=='function'||typeof host.dirtyFields!=='function'){host.message(say('unavailable'),true);return;}
  if(original&&(!record||record.binding.action!=='reminder_seen'||!equal(original,record.envelope)||host.pending()!==original)){host.message(say('pending'),true);return;}
  const b=record?.binding||snapshot(v,epoch,{key},'reminder_seen');
  if(!current(b)){host.message(say('changed'),true);return;}
  const first=doc.activeElement,dialog=doc.createElement('dialog'),e=c.event;
  dialog.id='reminder-review-dialog';dialog.setAttribute('aria-labelledby','reminder-review-title');
  dialog.style.cssText='box-sizing:border-box;width:min(42rem,calc(100% - 24px));max-width:calc(100% - 24px);max-height:min(calc(100dvh - 24px),calc(100% - 24px));overflow:auto;overflow-wrap:anywhere';
  dialog.innerHTML='<h2 id="reminder-review-title" tabindex="-1">'+say('seenTitle')+'</h2><p>'+say('seenNote')+'</p><p>'+say('simulation')+'</p><h3>'+say(e.kind)+'</h3><p>'+esc(e.date+' '+e.time+' · '+e.zone)+'</p><details><summary>'+say('source')+'</summary><p>'+esc(e.reference.id)+' · '+say('version')+' '+esc(e.reference.version)+' · '+esc(e.reference.sha256)+'</p><p>'+say('original')+': '+esc(c.origin.originalUtc)+'</p></details><p data-reminder-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-reminder-cancel style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+say('cancel')+'</button><button type="button" data-reminder-send style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+say('seenSend')+'</button></div>';
  doc.querySelector('#content').append(dialog);
  const send=dialog.querySelector('[data-reminder-send]'),cancel=dialog.querySelector('[data-reminder-cancel]'),status=dialog.querySelector('[data-reminder-feedback]');let inFlight=false,attempted=false;
  function problem(){
   if(!current(b)||(!original&&(!trigger.isConnected||trigger.dataset.reminderKey!==key)))return 'changed';
   if(host.pending()&&host.pending()!==original||original&&(host.pending()!==original||!equal(original,record.envelope)))return 'pending';
   const fields=host.dirtyFields();if(!Array.isArray(fields)||fields.length||host.hasOtherInput?.()===true)return 'dirty';return null;
  }
  const issue=problem();if(issue){send.disabled=true;status.textContent=say(issue);}
  dialog.oncancel=ev=>{if(inFlight)ev.preventDefault();};
  dialog.onclose=()=>{dialog.remove();if(epoch===host.epoch()&&host.view()?.actor===b.view.actor&&host.view()?.workspace===b.view.workspace&&host.view()?.state?.consent===true){if(first?.isConnected)first.focus();else if(trigger?.isConnected)trigger.focus();}};
  cancel.onclick=()=>{if(!inFlight)dialog.close();};
  send.onclick=async()=>{
   if(inFlight||attempted||send.disabled||host.busy()||!dialog.isConnected)return;
   const issue=problem();if(issue){send.disabled=true;status.textContent=say(issue);return;}
   inFlight=true;attempted=true;send.disabled=true;cancel.disabled=true;status.textContent=say('sending');let payload=original,outcome;
   try{if(!payload){payload={workspace:b.view.workspace,version:b.view.version,request_id:root.crypto.randomUUID(),request:{action:'reminder_seen',data:structuredClone(b.data)}};known.set(payload,{binding:b,envelope:structuredClone(payload)});}outcome=await host.submit(payload,b);}
   catch{outcome='unverified';}finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
   const after=host.view();
   if(epoch!==host.epoch()||!identity(after)||after.actor!==b.view.actor||after.workspace!==b.view.workspace){dialog.remove();return;}
   let confirmed=false;
   try{const next=projection(after);confirmed=outcome==='confirmed'&&!host.pending()&&!!next&&next.version===b.view.reminders.version+1&&equal(next.preferences,b.view.reminders.preferences)&&(await host.confirmed(b,after,b.data,'reminder_seen'))===true;}catch{}
   if(epoch!==host.epoch()||!identity(host.view())||host.view().actor!==b.view.actor||host.view().workspace!==b.view.workspace){dialog.remove();return;}
   if(host.view()!==after||host.pending())confirmed=false;
   if(confirmed){if(dialog.isConnected)dialog.close();host.message(say('seenSaved'));return;}
   if(dialog.isConnected)status.textContent=say(host.pending()?'pending':outcome==='stale'?'changed':'unverified');
  };
  dialog.showModal();dialog.querySelector('h2').focus();return dialog;
 }
 function open(form,original=null){
  if(!form?.isConnected||host.busy()||doc.querySelector('#reminder-review-dialog'))return;
  const v=host.view(),epoch=host.epoch(),p=projection(v),data=original?.request?.data||read(form),record=original&&known.get(original),existing=record?.binding;
  if(!identity(v)||!p||typeof host.confirmed!=='function'||typeof host.dirtyFields!=='function'){host.message(say('unavailable'),true);return;}
  if(!preferences(data)){host.message(say('invalid'),true);return;}
  if(original&&(!existing||!equal(original,record.envelope)||host.pending()!==original||original.request?.action!=='reminder_preferences'||original.workspace!==existing.view.workspace||original.version!==existing.view.version||!equal(data,existing.data))){host.message(say('pending'),true);return;}
  const b=existing||snapshot(v,epoch,data),initialForm=read(form);
  if(!current(b)){host.message(say('changed'),true);return;}
  if(!original&&equal(p.preferences,data)){host.message(say('unchanged'));return;}
  const first=doc.activeElement,dialog=doc.createElement('dialog');
  dialog.id='reminder-review-dialog';dialog.setAttribute('aria-labelledby','reminder-review-title');
  dialog.style.cssText='box-sizing:border-box;width:min(42rem,calc(100% - 24px));max-width:calc(100% - 24px);max-height:min(calc(100dvh - 24px),calc(100% - 24px));overflow:auto;overflow-wrap:anywhere';
  function summary(pref){return '<dl>'+kinds.map(k=>'<dt>'+say(k)+'</dt><dd>'+say(pref.enabled[k]?'on':'off')+'</dd>').join('')+'<dt>'+say('zone')+'</dt><dd style="overflow-wrap:anywhere">'+esc(pref.zone??say('unset'))+'</dd></dl>';}
  dialog.innerHTML='<h2 id="reminder-review-title" tabindex="-1">'+say('reviewTitle')+'</h2><p>'+say('note')+'</p><p>'+say('simulation')+'</p><section><h3>'+say('old')+'</h3>'+summary(p.preferences)+'</section><section><h3>'+say('next')+'</h3>'+summary(data)+'</section><p data-reminder-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-reminder-cancel style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+say('cancel')+'</button><button type="button" data-reminder-send style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+say('send')+'</button></div>';
  doc.querySelector('#content').append(dialog);
  const send=dialog.querySelector('[data-reminder-send]'),cancel=dialog.querySelector('[data-reminder-cancel]'),status=dialog.querySelector('[data-reminder-feedback]');
  let inFlight=false,attempted=false;
  function otherInput(){const fields=host.dirtyFields();return !Array.isArray(fields)||fields.some(f=>!form.contains(f))||host.hasOtherInput?.()===true;}
  function problem(){if(!current(b)||!form.isConnected||!equal(read(form),initialForm))return 'changed';if(host.pending()&&host.pending()!==original)return 'pending';if(original&&(host.pending()!==original||!equal(original,record.envelope)))return 'pending';if(otherInput())return 'dirty';return null;}
  const issue=problem();if(issue){send.disabled=true;status.textContent=say(issue);}
  dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
  dialog.onclose=()=>{dialog.remove();if(epoch===host.epoch()&&host.view()?.actor===b.view.actor&&host.view()?.workspace===b.view.workspace&&host.view()?.state?.consent===true){if(first?.isConnected)first.focus();else if(form.isConnected)form.querySelector('[data-reminder-review]')?.focus();}};
  cancel.onclick=()=>{if(!inFlight)dialog.close();};
  send.onclick=async()=>{
   if(inFlight||attempted||send.disabled||host.busy()||!dialog.isConnected)return;
   const issue=problem();if(issue){send.disabled=true;status.textContent=say(issue);return;}
   inFlight=true;attempted=true;send.disabled=true;cancel.disabled=true;status.textContent=say('sending');
   let payload=original,outcome;
   try{if(!payload){payload={workspace:b.view.workspace,version:b.view.version,request_id:root.crypto.randomUUID(),request:{action:'reminder_preferences',data:structuredClone(b.data)}};known.set(payload,{binding:b,envelope:structuredClone(payload)});}outcome=await host.submit(payload,b);}
   catch{outcome='unverified';}
   finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
   const after=host.view();
   if(epoch!==host.epoch()||!identity(after)||after.actor!==b.view.actor||after.workspace!==b.view.workspace){dialog.remove();return;}
   let confirmed=false;
   // Mandatory host hook structurally checks the readback; server Node alone executes policy.
   try{const n=projection(after),prior=b.view.reminders;confirmed=outcome==='confirmed'&&!host.pending()&&!!n&&equal(n.preferences.enabled,b.data.enabled)&&n.version===prior.version+(equal(prior.preferences,n.preferences)?0:1)&&(await host.confirmed(b,after,b.data))===true;}catch{}
   if(epoch!==host.epoch()||!identity(host.view())||host.view().actor!==b.view.actor||host.view().workspace!==b.view.workspace){dialog.remove();return;}
   if(host.view()!==after||host.pending())confirmed=false;
   if(confirmed){if(dialog.isConnected)dialog.close();host.message(say('saved'));return;}
   if(dialog.isConnected)status.textContent=say(host.pending()?'pending':outcome==='stale'?'changed':'unverified');
  };
  dialog.showModal();dialog.querySelector('h2').focus();return dialog;
 }
 return Object.freeze({bind,open,openSeen,bindingFor:p=>known.get(p)?.binding||null});
}
const api=Object.freeze({render:settings,settings,today,read,create,words,kinds});
if(typeof module==='object')module.exports=api;else root.FMZReminderUI=api;
})(globalThis);

