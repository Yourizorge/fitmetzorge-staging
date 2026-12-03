(function(root){'use strict';
// UI adapter only. Host owns authenticated transport, readback adoption and Auth loss.
const words={
 title:['Vorige planversie controleren','Review an earlier plan version','Frühere Planversion prüfen'],
 note:['Dit maakt alleen een terugzetvoorstel voor de gekozen versie. Het actieve plan en de historie blijven nu ongewijzigd. Bevestig en pas afzonderlijk toe; Route A vraagt ook trainergoedkeuring. Toepassen maakt een nieuwe versie en wist geen oude historie.','This only proposes restoring the selected version. The active plan and history stay unchanged now. Confirm and apply separately; Route A also requires trainer approval. Applying creates a new version and does not erase old history.','Dies erstellt nur einen Wiederherstellungsvorschlag für die gewählte Version. Aktiver Plan und Verlauf bleiben jetzt unverändert. Separat bestätigen und anwenden; Route A benötigt auch Trainerfreigabe. Anwenden erstellt eine neue Version und löscht keinen alten Verlauf.'],
 active:['Nu actief','Currently active','Derzeit aktiv'],selected:['Gekozen eerdere versie','Selected earlier version','Gewählte frühere Version'],version:['Versie','Version','Version'],
 replacement:['Een bestaand voorstel wordt vervangen door dit terugzetvoorstel. Eerdere goedkeuringen gelden niet voor het nieuwe voorstel.','An existing proposal will be replaced by this restore proposal. Earlier approvals do not apply to the new proposal.','Ein bestehender Vorschlag wird durch diesen Wiederherstellungsvorschlag ersetzt. Frühere Freigaben gelten nicht für den neuen Vorschlag.'],
 source:['Brondetails','Source details','Quelldetails'],cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],send:['Terugzetvoorstel versturen','Send restore proposal','Wiederherstellungsvorschlag senden'],
 unavailable:['Deze historische versie past niet bij de huidige bron, toegang of veiligheidsvoorwaarden. Er wordt niets verstuurd.','This historical version does not match the current source, access or safety conditions. Nothing is sent.','Diese frühere Version passt nicht zur aktuellen Quelle, zum Zugriff oder zu den Sicherheitsbedingungen. Nichts wird gesendet.'],
 unchanged:['Dit terugzetvoorstel staat al klaar. Beoordeel dat voorstel; er wordt geen nieuwe aanvraag verstuurd.','This restore proposal is already available. Review that proposal; no new request is sent.','Dieser Wiederherstellungsvorschlag liegt bereits vor. Prüfe ihn; keine neue Anfrage wird gesendet.'],
 dirty:['Er staat onbewaarde invoer. Bewaar of herstel die eerst; terugzetten bewaart deze velden niet.','There is unsaved input. Save or revert it first; restoring does not save these fields.','Es gibt ungespeicherte Eingaben. Zuerst speichern oder zurücksetzen; Wiederherstellen speichert diese Felder nicht.'],
 pending:['Een eerdere aanvraag blijft onzeker. Controleer uitsluitend die oorspronkelijke aanvraag; er wordt geen nieuwe verstuurd.','An earlier request remains uncertain. Review only that original request; no new one is sent.','Eine frühere Anfrage bleibt ungewiss. Prüfe nur diese ursprüngliche Anfrage; keine neue wird gesendet.'],
 changed:['De bron, versie of sessie is veranderd. Sluit deze controle en lees de huidige gegevens.','The source, version or session changed. Close this review and read the current data.','Quelle, Version oder Sitzung geändert. Diese Prüfung schließen und aktuelle Daten lesen.'],
 sending:['Terugzetvoorstel versturen…','Sending restore proposal…','Wiederherstellungsvorschlag wird gesendet…'],
 saved:['Het exacte terugzetvoorstel is teruggelezen. Het actieve plan is nog ongewijzigd; bevestigen en toepassen blijven apart.','The exact restore proposal was read back. The active plan is still unchanged; confirmation and application remain separate.','Der genaue Wiederherstellungsvorschlag wurde zurückgelesen. Der aktive Plan bleibt unverändert; Bestätigung und Anwendung bleiben getrennt.'],
 unverified:['Dit terugzetvoorstel is niet betrouwbaar bevestigd. Invoer blijft behouden; geen automatische herhaling of toepassing.','This restore proposal is not reliably confirmed. Input is retained; no automatic retry or application.','Dieser Wiederherstellungsvorschlag ist nicht zuverlässig bestätigt. Eingaben bleiben erhalten; keine automatische Wiederholung oder Anwendung.']
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function create(host){
 const P=root.FMZRestoreReview,doc=host.document,w=k=>words[k][host.language()];
 const selection=x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0?x:typeof x==='string'&&/^[1-9]\d*$/.test(x)&&Number.isSafeInteger(Number(x))?Number(x):null;
 function find(data){const version=selection(data?.version);return version===null?null:doc.querySelector(`[data-action="restore"][data-version="${version}"]`);}
 function open(trigger,retryPayload=null){
  const view=host.view(),epoch=host.epoch();
  if(!trigger?.isConnected||host.busy()||doc.querySelector('#restore-review-dialog'))return;
  if(!P||!['binding','input','changed','current','confirmed'].every(k=>typeof P[k]==='function')||typeof host.planSummary!=='function'||typeof host.dirtyFields!=='function'){host.message(w('unavailable'),true);return;}
  const version=selection(trigger.dataset?.version),b=P.binding(view,version,epoch);
  if(!b){host.message(w('unavailable'),true);return;}
  const data=P.input(b);if(!data){host.message(w('unavailable'),true);return;}
  if(P.changed(b)!==true){host.message(w('unchanged'));return;}
  const fields=()=>host.dirtyFields(),dirty=()=>{const f=fields();return !Array.isArray(f)||f.length>0||host.hasOtherInput?.()===true;};
  const first=Array.isArray(fields())?fields()[0]:null;
  const isRetry=()=>!!retryPayload&&host.pending()===retryPayload&&retryPayload.request?.action==='restore'&&retryPayload.workspace===b.workspace&&retryPayload.version===b.version&&JSON.stringify(retryPayload.request.data)===JSON.stringify(data);
  const problem=()=>retryPayload&&!isRetry()||host.pending()&&!isRetry()?'pending':dirty()?'dirty':null;
  const dialog=doc.createElement('dialog');dialog.id='restore-review-dialog';dialog.setAttribute('aria-labelledby','restore-review-title');
  // Local scoped layout; no shared stylesheet mutation or auto-mounted styles.
  dialog.style.cssText='box-sizing:border-box;width:min(56rem,calc(100% - 24px));max-height:min(calc(100dvh - 24px),calc(100% - 24px));overflow:auto;padding:20px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--fg)';
  dialog.innerHTML=`<h2 id="restore-review-title" tabindex="-1" style="margin-top:0">${w('title')}</h2><p>${w('note')}</p>${b.replacesReview?`<p>${w('replacement')}</p>`:''}<div class="compare"><section data-restore-active style="min-width:0"><h3>${w('active')} · ${w('version')} ${b.active.version}</h3>${host.planSummary(b.active)}</section><section data-restore-selected style="min-width:0"><h3>${w('selected')} · ${w('version')} ${b.selectedVersion}</h3>${host.planSummary(b.prior)}</section></div><details><summary>${w('source')}</summary><p>${esc(b.workspace)} · ${b.version} · ${esc(b.source)} · ${b.sourceRevision} · ${b.sourceGeneration}</p></details><p data-restore-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-restore-cancel style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">${w('cancel')}</button><button type="button" data-restore-send style="min-width:44px;min-height:44px;max-width:100%;white-space:normal">${w('send')}</button></div>`;
  doc.querySelector('#content').append(dialog);
  const send=dialog.querySelector('[data-restore-send]'),cancel=dialog.querySelector('[data-restore-cancel]'),feedback=dialog.querySelector('[data-restore-feedback]');let inFlight=false;
  const valid=()=>dialog.isConnected&&trigger.isConnected&&view===host.view()&&epoch===host.epoch()&&selection(trigger.dataset.version)===version&&P.current(b,host.view(),host.epoch());
  const issue=problem();if(issue){send.disabled=true;feedback.textContent=w(issue);}
  dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
  dialog.onclose=()=>{dialog.remove();if(epoch===host.epoch()&&view===host.view()){if(first?.isConnected)first.focus();else if(trigger.isConnected)trigger.focus();}};
  cancel.onclick=()=>{if(!inFlight)dialog.close();};
  send.onclick=async()=>{
   if(inFlight||host.busy()||send.disabled||!dialog.isConnected)return;
   if(!valid()){send.disabled=true;feedback.textContent=w('changed');return;}
   const issue=problem();if(issue){send.disabled=true;feedback.textContent=w(issue);return;}
   inFlight=true;send.disabled=true;cancel.disabled=true;feedback.textContent=w('sending');
   let outcome;
   try{outcome=await host.submit(retryPayload||{workspace:b.workspace,request_id:root.crypto.randomUUID(),version:b.version,request:{action:'restore',data}});}
   catch{outcome='unverified';}
   finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
   if(!dialog.isConnected)return;
   const after=host.view();
   if(epoch!==host.epoch()||after?.actor!==b.actor||after?.workspace!==b.workspace||after?.role!=='member'||after?.state?.consent!==true){dialog.remove();return;}
   if(outcome==='confirmed'&&P.confirmed(b,after,host.epoch(),data)){dialog.close();host.message(w('saved'));return;}
   feedback.textContent=w(host.pending()?'pending':outcome==='stale'?'changed':'unverified');
  };
  dialog.showModal();dialog.querySelector('h2').focus();return dialog;
 }
 return Object.freeze({open,find});
}
const api=Object.freeze({create,words});if(typeof module==='object')module.exports=api;else root.FMZRestoreUI=api;
})(globalThis);
