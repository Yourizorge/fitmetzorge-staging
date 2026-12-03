(function(root){'use strict';
const words={
 title:['Goedgekeurd plan afzonderlijk toepassen','Apply the approved plan separately','Freigegebenen Plan separat anwenden'],
 note:['Je past uitsluitend het getoonde, bevestigde voorstel toe als een nieuwe planversie. Eerdere planversies en registraties blijven in de historie. Dit verzendt geen andere invoer.','You apply only the displayed, confirmed proposal as a new plan version. Earlier plan versions and records remain in history. This does not submit other input.','Du wendest nur den angezeigten, bestätigten Vorschlag als neue Planversion an. Frühere Planversionen und Einträge bleiben im Verlauf. Andere Eingaben werden nicht gesendet.'],
 active:['Nu actief','Currently active','Derzeit aktiv'],target:['Bevestigd voorstel','Confirmed proposal','Bestätigter Vorschlag'],version:['Nieuwe planversie','New plan version','Neue Planversion'],
 reset:['Het trainings- of voedingsplan wijzigt. De huidige registratievelden beginnen leeg voor het nieuwe plan; oude ingevulde registraties blijven uitsluitend bij hun oorspronkelijke historische planversie.','Training or nutrition changes. Current record fields start empty for the new plan; earlier completed records remain only with their original historical plan version.','Training oder Ernährung ändern sich. Aktuelle Eingabefelder beginnen für den neuen Plan leer; frühere ausgefüllte Einträge bleiben ausschließlich bei ihrer ursprünglichen historischen Planversion.'],
 keep:['Alleen het check-inmoment wijzigt. Huidige registraties en afrondingen blijven ongewijzigd aan hun oorspronkelijke planversie gekoppeld.','Only the check-in schedule changes. Current records and completions stay unchanged and linked to their original plan version.','Nur der Check-in-Zeitplan ändert sich. Aktuelle Einträge und Abschlüsse bleiben unverändert ihrer ursprünglichen Planversion zugeordnet.'],
 source:['Brondetails','Source details','Quelldetails'],cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],send:['Dit plan nu toepassen','Apply this plan now','Diesen Plan jetzt anwenden'],
 unavailable:['Toepassen is niet beschikbaar: actuele bron, toegang of vereiste bevestiging ontbreekt. Er wordt niets verstuurd.','Applying is unavailable: a current source, access or required confirmation is missing. Nothing is sent.','Anwenden ist nicht verfügbar: aktuelle Quelle, Zugriff oder erforderliche Bestätigung fehlt. Nichts wird gesendet.'],
 dirty:['Er staat onbewaarde invoer. Bewaar of herstel die eerst; toepassen bewaart die velden niet.','There is unsaved input. Save or revert it first; applying does not save those fields.','Es gibt ungespeicherte Eingaben. Zuerst speichern oder zurücksetzen; Anwenden speichert diese Felder nicht.'],
 pending:['Een eerdere aanvraag blijft onzeker. Herhaal alleen de oorspronkelijke aanvraag bewust; geen nieuwe aanvraag of automatische toepassing.','An earlier request remains uncertain. Explicitly retry only the original request; no new request or automatic application.','Eine frühere Anfrage bleibt ungewiss. Wiederhole nur die ursprüngliche Anfrage ausdrücklich; keine neue Anfrage oder automatische Anwendung.'],
 changed:['De bron, het voorstel of de sessie veranderde. Sluit deze controle en lees de huidige gegevens.','The source, proposal or session changed. Close this review and read the current data.','Quelle, Vorschlag oder Sitzung geändert. Schließe diese Prüfung und lies die aktuellen Daten.'],
 sending:['Afzonderlijk toepassen…','Applying separately…','Separates Anwenden…'],
 saved:['De exacte nieuwe planversie en bijbehorende historie zijn teruggelezen.','The exact new plan version and its history were read back.','Die genaue neue Planversion und ihr Verlauf wurden zurückgelesen.'],
 unverified:['Toepassen is niet betrouwbaar bevestigd. Invoer blijft behouden; geen automatische herhaling of tweede toepassing.','Application is not reliably confirmed. Input is retained; no automatic retry or second application.','Die Anwendung ist nicht zuverlässig bestätigt. Eingaben bleiben erhalten; keine automatische Wiederholung oder zweite Anwendung.']
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const diffWords={
 changes:['Wat wijzigt','What changes','Was sich ändert'],full:['Volledige plannen bekijken','Inspect full plans','Vollständige Pläne ansehen'],
 inspect:['Er zijn ook andere bron- of structuurwijzigingen. Bekijk de volledige plannen; dit overzicht is niet volledig.','Other source or structure changes are present. Inspect the full plans; this summary is incomplete.','Weitere Quellen- oder Strukturänderungen liegen vor. Prüfe die vollständigen Pläne; diese Übersicht ist unvollständig.'],
 more:['Meer wijzigingen: bekijk de volledige plannen.','More changes: inspect the full plans.','Weitere Änderungen: vollständige Pläne ansehen.'],
 none:['Geen afzonderlijke veldwijziging weergegeven. Controleer de volledige plannen vóór toepassen.','No individual field change is displayed. Inspect the full plans before applying.','Keine einzelne Feldänderung angezeigt. Prüfe die vollständigen Pläne vor dem Anwenden.'],
 missing:['Ontbreekt','Missing','Fehlt'],null:['Niet opgegeven','Not provided','Nicht angegeben'],empty:['Lege tekst','Empty text','Leerer Text'],
 training:['Training','Training','Training'],exercise:['Oefening','Exercise','Übung'],set:['Set','Set','Satz'],meal:['Maaltijd','Meal','Mahlzeit'],item:['Product','Food','Lebensmittel'],cadence:['Check-in','Check-in','Check-in'],
 day:['Dag','Day','Tag'],sets:['Sets','Sets','Sätze'],reps:['Herhalingen','Repetitions','Wiederholungen'],min:['Herhalingen vanaf','Minimum repetitions','Mindestwiederholungen'],max:['Herhalingen tot','Maximum repetitions','Höchstzahl Wiederholungen'],
 load:['Belasting','Load','Last'],unit:['Eenheid','Unit','Einheit'],rir:['RIR','RIR','RIR'],rpe:['RPE','RPE','RPE'],rest:['Rust (seconden)','Rest (seconds)','Pause (Sekunden)'],
 grams:['Hoeveelheid (g)','Amount (g)','Menge (g)'],moment:['Tijdstip','Time','Zeitpunkt'],option:['Brongebonden moment','Source-bound schedule','Quellengebundener Zeitpunkt'],at:['Tijd','Time','Uhrzeit'],version:['Bronversie','Source version','Quellversion']
};
const days={mon:['maandag','Monday','Montag'],tue:['dinsdag','Tuesday','Dienstag'],wed:['woensdag','Wednesday','Mittwoch'],thu:['donderdag','Thursday','Donnerstag'],fri:['vrijdag','Friday','Freitag'],sat:['zaterdag','Saturday','Samstag'],sun:['zondag','Sunday','Sonntag']};
// Literal received-field comparison only. Unknown fields/structure are never interpreted as unchanged.
function differences(active,target,language=0){
 const l=[0,1,2].includes(language)?language:0,w=k=>diffWords[k][l],rows=[];let unlisted=false,more=false,visited=0;
 function field(path){
  let m=path.match(/^training\.sessions\.(\d+)\.day$/);if(m)return {label:w('training')+' '+(+m[1]+1)+' · '+w('day'),kind:'day'};
  m=path.match(/^training\.sessions\.(\d+)\.exercises\.(\d+)\.(exercise|sets|reps|load|requestedUnit|rir|rpe|rest)$/);
  if(m)return {label:w('training')+' '+(+m[1]+1)+' · '+w('exercise')+' '+(+m[2]+1)+' · '+w(m[3]==='requestedUnit'?'unit':m[3]),kind:m[3]};
  m=path.match(/^training\.exercises\.(\d+)\.(exercise_id|catalog_revision)$/);
  if(m)return {label:w('exercise')+' '+(+m[1]+1)+' · '+w(m[2]==='exercise_id'?'exercise':'version'),kind:m[2]};
  m=path.match(/^training\.exercises\.(\d+)\.sets\.(\d+)\.(reps\.(min|max)|load\.(value|unit)|rir|rpe|rest)$/);
  if(m){const k=m[3]==='load.value'?'load':m[3]==='load.unit'?'unit':m[4]||m[3];return {label:w('exercise')+' '+(+m[1]+1)+' · '+w('set')+' '+(+m[2]+1)+' · '+w(k),kind:k};}
  m=path.match(/^nutrition\.meals\.(\d+)\.moment$/);if(m)return {label:w('meal')+' '+(+m[1]+1)+' · '+w('moment'),kind:'moment'};
  m=path.match(/^nutrition\.meals\.(\d+)\.items\.(\d+)\.(food|foodVersion|grams|unit)$/);
  if(m)return {label:w('meal')+' '+(+m[1]+1)+' · '+w('item')+' '+(+m[2]+1)+' · '+w(({food:'item',foodVersion:'version'})[m[3]]||m[3]),kind:m[3]};
  m=path.match(/^cadence\.(option|at|version)$/);if(m)return {label:w('cadence')+' · '+w(m[1]),kind:m[1]};
  return null;
 }
 function value(x,present,kind){
  if(!present||x===undefined)return w('missing');if(x===null)return w('null');if(x==='')return w('empty');
  if(typeof x==='string'&&kind==='day'&&days[x])return days[x][l]+' ('+x+')';
  if(typeof x==='string'&&kind==='option'&&x==='after_workout')return ['Na de training','After training','Nach dem Training'][l]+' ('+x+')';
  if(!['string','number','boolean'].includes(typeof x)||String(x).length>100||typeof x==='number'&&!Number.isFinite(x)){unlisted=true;return null;}
  return String(x);
 }
 function walk(a,b,parts,hasA=true,hasB=true){
  if(++visited>4096||parts.length>16){unlisted=true;return;}
  if(hasA===hasB&&Object.is(a,b))return;
  const path=parts.join('.');
  // Target restore metadata may carry an older version; the actual next version is shown separately.
  if(path==='version')return;
  if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
   if(Array.isArray(a)&&a.length!==b.length)unlisted=true;
   const keys=new Set([...Object.keys(a),...Object.keys(b)]);
   for(const k of keys){if(visited>4096){unlisted=true;break;}walk(a[k],b[k],[...parts,k],Object.hasOwn(a,k),Object.hasOwn(b,k));}
   return;
  }
  const f=field(path);if(!f){unlisted=true;return;}
  const before=value(a,hasA,f.kind),after=value(b,hasB,f.kind);if(before===null||after===null)return;
  if(rows.length<6)rows.push({path,label:f.label,before,after});else more=true;
 }
 walk(active,target,[]);return {rows,unlisted,more};
}
function differencesHTML(active,target,l){
 const d=differences(active,target,l),w=k=>diffWords[k][l];
 return '<section data-plan-apply-differences aria-labelledby="plan-apply-differences-title"><h3 id="plan-apply-differences-title">'+w('changes')+'</h3>'+
 (d.rows.length?'<ul>'+d.rows.map(r=>'<li data-plan-apply-difference="'+esc(r.path)+'"><strong>'+esc(r.label)+'</strong>: <span data-plan-apply-before>'+esc(r.before)+'</span> → <span data-plan-apply-after>'+esc(r.after)+'</span></li>').join('')+'</ul>':'<p>'+w('none')+'</p>')+
 (d.unlisted?'<p data-plan-apply-unlisted>'+w('inspect')+'</p>':'')+(d.more?'<p data-plan-apply-more>'+w('more')+'</p>':'')+'</section>';
}
function create(host){
 const P=root.FMZPlanApplyReview,doc=host.document,known=new WeakMap(),w=k=>words[k][host.language()];
 const same=(a,b)=>{if(Object.is(a,b))return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(x=>Object.hasOwn(b,x)&&same(a[x],b[x]));};
 function open(trigger,original=null){
  if(host.busy()||doc.querySelector('#plan-apply-review-dialog')||(!original&&!trigger?.isConnected))return;
  if(!P||['binding','current','request'].some(k=>typeof P[k]!=='function')||typeof host.dirtyFields!=='function'||typeof host.confirmed!=='function'||typeof host.planSummary!=='function'){host.message(w('unavailable'),true);return;}
  const view=host.view(),epoch=host.epoch(),record=original&&known.get(original),b=record?.binding||P.binding(view,epoch);
  if(!b||!P.current(b,view,epoch)){host.message(w('unavailable'),true);return;}
  if(original&&(!record||host.pending()!==original||!same(record.envelope,original)||!P.request(b,original))){host.message(w('pending'),true);return;}
  const fields=host.dirtyFields(),first=Array.isArray(fields)&&fields[0]||doc.activeElement||trigger,dialog=doc.createElement('dialog');
  dialog.id='plan-apply-review-dialog';dialog.setAttribute('aria-labelledby','plan-apply-review-title');dialog.style.cssText='box-sizing:border-box;width:min(48rem,calc(100% - 24px));max-width:calc(100% - 24px);max-height:min(calc(100dvh - 24px),calc(100% - 24px));overflow:auto;overflow-wrap:anywhere';
  dialog.innerHTML='<h2 id="plan-apply-review-title" tabindex="-1">'+w('title')+'</h2><p>'+w('version')+': '+b.nextVersion+'</p>'+differencesHTML(b.active,b.target,host.language())+'<p data-plan-apply-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-plan-apply-cancel style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+w('cancel')+'</button><button type="button" data-plan-apply-send style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">'+w('send')+'</button></div><p data-plan-apply-record-effect>'+w(b.physicalChanged?'reset':'keep')+'</p><p>'+w('note')+'</p><details data-plan-apply-full><summary style="min-height:44px">'+diffWords.full[host.language()]+'</summary><section data-plan-apply-active><h3>'+w('active')+'</h3>'+host.planSummary(b.active)+'</section><section data-plan-apply-target><h3>'+w('target')+'</h3>'+host.planSummary(b.target)+'</section></details><details><summary style="min-height:44px">'+w('source')+'</summary><p>'+esc(b.workspace)+' · '+esc(b.source)+' · '+b.sourceRevision+' / '+b.sourceGeneration+'</p></details>';
  doc.querySelector('#content').append(dialog);
  const send=dialog.querySelector('[data-plan-apply-send]'),cancel=dialog.querySelector('[data-plan-apply-cancel]'),feedback=dialog.querySelector('[data-plan-apply-feedback]');let inFlight=false,attempted=false;
  const live=()=>epoch===host.epoch()&&host.view()?.actor===b.actor&&host.view()?.workspace===b.workspace&&host.view()?.role==='member'&&host.view()?.state?.consent===true;
  function problem(){
   if(!P.current(b,host.view(),host.epoch())||(!original&&!trigger?.isConnected))return 'changed';
   if(host.pending()&&host.pending()!==original||original&&(host.pending()!==original||!same(record.envelope,original)))return 'pending';
   const f=host.dirtyFields();if(!Array.isArray(f)||f.length||host.hasOtherInput?.()===true)return 'dirty';return null;
  }
  const issue=problem();if(issue){send.disabled=true;feedback.textContent=w(issue);}
  dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
  dialog.onclose=()=>{dialog.remove();if(live()){if(first?.isConnected)first.focus();else if(trigger?.isConnected)trigger.focus();}};
  cancel.onclick=()=>{if(!inFlight)dialog.close();};
  send.onclick=async()=>{
   if(inFlight||attempted||send.disabled||host.busy()||!dialog.isConnected)return;const issue=problem();if(issue){send.disabled=true;feedback.textContent=w(issue);return;}
   inFlight=true;attempted=true;send.disabled=true;cancel.disabled=true;feedback.textContent=w('sending');let outcome,payload=original;
   try{if(!payload)payload={workspace:b.workspace,version:b.version,request_id:root.crypto.randomUUID(),request:{action:'apply',data:{}}};if(!P.request(b,payload))throw Error('apply_request');if(!original)known.set(payload,{binding:b,envelope:structuredClone(payload)});outcome=await host.submit(payload,b);}
   catch{outcome='unverified';}finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
   if(!live()){dialog.remove();return;}const after=host.view();let verified=false;
   try{verified=outcome==='confirmed'&&!host.pending()&&(await host.confirmed(b,after))===true;}catch{}
   if(!live()){dialog.remove();return;}if(host.view()!==after||host.pending())verified=false;
   if(verified){if(dialog.isConnected)dialog.close();host.message(w('saved'));return;}
   if(dialog.isConnected)feedback.textContent=w(host.pending()?'pending':outcome==='stale'?'changed':'unverified');
  };
  dialog.showModal();dialog.querySelector('h2').focus();return dialog;
 }
 return Object.freeze({open,bindingFor:p=>known.get(p)?.binding||null});
}
const api=Object.freeze({create,words,differences});if(typeof module==='object')module.exports=api;else root.FMZPlanApplyUI=api;
})(globalThis);

