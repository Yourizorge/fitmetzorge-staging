(function(root){'use strict';
// Review UI only. The existing transport/server remains authoritative.
const words={
 title:['Trainingswijziging controleren','Review training change','Trainingsänderung prüfen'],
 note:['Dit bewaart alleen een voorstel. Je bevestigt en activeert het daarna afzonderlijk. Het actieve plan en je historie blijven behouden.','This saves a proposal only. You confirm and activate it separately afterwards. Your active plan and history remain unchanged.','Dies speichert nur einen Vorschlag. Du bestätigst und aktivierst ihn danach getrennt. Dein aktiver Plan und Verlauf bleiben erhalten.'],
 before:['Huidige keuze','Current choice','Aktuelle Auswahl'],after:['Voorgestelde keuze','Proposed choice','Vorgeschlagene Auswahl'],
 source:['Catalogus en bronversie','Catalog and source version','Katalog und Quellversion'],
 mon:['Maandag','Monday','Montag'],tue:['Dinsdag','Tuesday','Dienstag'],wed:['Woensdag','Wednesday','Mittwoch'],thu:['Donderdag','Thursday','Donnerstag'],fri:['Vrijdag','Friday','Freitag'],sat:['Zaterdag','Saturday','Samstag'],sun:['Zondag','Sunday','Sonntag'],
 day:['Trainingsdag','Training day','Trainingstag'],exercise:['Oefening','Exercise','Übung'],sets:['Sets','Sets','Sätze'],reps:['Herhalingen','Repetitions','Wiederholungen'],rest:['Rust in seconden','Rest in seconds','Pause in Sekunden'],rir:['RIR (zelfrapportage)','RIR (self-report)','RIR (Selbstbericht)'],rpe:['RPE (zelfrapportage)','RPE (self-report)','RPE (Selbstbericht)'],missing:['Niet ingevuld','Not entered','Nicht eingetragen'],
 send:['Voorstel bewaren','Save proposal','Vorschlag speichern'],cancel:['Terug naar invoer','Back to input','Zurück zur Eingabe'],
 unavailable:['Deze wijziging past niet bij de huidige toegang, bron of veiligheidsvoorwaarden. Je invoer blijft staan.','This change does not match the current access, source or safety conditions. Your input is retained.','Diese Änderung passt nicht zum aktuellen Zugriff, zur Quelle oder zu den Sicherheitsbedingungen. Deine Eingaben bleiben erhalten.'],
 invalid:['Deze waarden passen niet binnen de bestaande catalogusregel. Controleer de invoer; er is niets verstuurd.','These values do not fit the existing catalog rule. Check your input; nothing was sent.','Diese Werte passen nicht zur bestehenden Katalogregel. Prüfe deine Eingaben; es wurde nichts gesendet.'],
 unchanged:['Je keuze is gelijk aan het bestaande plan of voorstel. Er is niets verstuurd.','Your choice matches the existing plan or proposal. Nothing was sent.','Deine Auswahl entspricht dem bestehenden Plan oder Vorschlag. Es wurde nichts gesendet.'],
 dirty:['Er staat nog andere gewijzigde invoer op deze pagina. Bewaar die eerst of zet die zelf terug; zo gaat niets verloren.','There is other changed input on this page. Save it first or restore it yourself so nothing is lost.','Auf dieser Seite gibt es weitere geänderte Eingaben. Speichere sie zuerst oder setze sie selbst zurück, damit nichts verloren geht.'],
 pending:['De uitkomst van een eerder verzoek is nog onzeker. Gebruik alleen de controle van datzelfde verzoek.','The outcome of an earlier request is still uncertain. Use only the review of that same request.','Das Ergebnis einer früheren Anfrage ist noch ungewiss. Prüfe nur dieselbe Anfrage erneut.'],
 sending:['Voorstel wordt gecontroleerd en bewaard…','Checking and saving proposal…','Vorschlag wird geprüft und gespeichert…'],
 saved:['Voorstel teruggelezen bij dezelfde bron en werkruimte. Bevestigen en activeren blijven aparte stappen.','Proposal read back against the same source and workspace. Confirmation and activation remain separate steps.','Vorschlag mit derselben Quelle und demselben Arbeitsbereich zurückgelesen. Bestätigung und Aktivierung bleiben getrennte Schritte.'],
 unverified:['Opslag is nog niet betrouwbaar bevestigd. Je invoer blijft staan; het actieve plan is niet door deze bediening toegepast.','Saving has not been reliably confirmed. Your input is retained; this control did not apply the active plan.','Das Speichern ist noch nicht zuverlässig bestätigt. Deine Eingaben bleiben erhalten; diese Bedienung hat den aktiven Plan nicht angewendet.'],
 changed:['De bron, sessie of invoer is veranderd. Sluit deze controle en beoordeel de actuele gegevens opnieuw.','The source, session or input changed. Close this review and check the current data again.','Quelle, Sitzung oder Eingabe hat sich geändert. Schließe diese Prüfung und prüfe die aktuellen Daten erneut.']
};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function create(host){
 const P=root.FMZTrainingEditReview,doc=host.document;
 const w=k=>words[k][host.language()];
 function selection(form){if(form?.dataset.session!==undefined)return {domain:'training_session',session:Number(form.dataset.session)};
  if(form?.dataset.exercise){const [session,index]=form.dataset.exercise.split(':').map(Number);return {domain:'training_exercise',session,index};}return null;}
 function raw(form,b){if(b.selection.domain==='training_session')return {day:form.elements.namedItem('day')?.value};
  return Object.fromEntries(['exercise','sets','reps','rest','rir','rpe'].map(k=>[k,form.elements.namedItem(k)?.value??b.row[k]]));}
 function find(data){return data?.domain==='training_session'?doc.querySelector(`[data-session="${data.value?.session}"]`):doc.querySelector(`[data-exercise="${data.value?.session}:${data.value?.index}"]`);}
 function open(form,trigger,retryPayload=null){
  const view=host.view(),epoch=host.epoch();if(!form?.isConnected||host.busy()||doc.querySelector('#training-edit-dialog'))return;
  if(!P||!['binding','input','changed','current','confirmed'].every(k=>typeof P[k]==='function')){host.message(w('unavailable'),true);return;}
  const b=P.binding(view,selection(form),epoch);if(!b){host.message(w('unavailable'),true);return;}
  const input=raw(form,b),data=P.input(b,input),encoded=JSON.stringify(input),request=retryPayload;
  if(!data||[...form.elements].some(e=>e.validity?.badInput)){host.message(w('invalid'),true);return;}
  if(P.changed(b,data)!==true){host.message(w('unchanged'));return;}
  const isRetry=()=>!!request&&host.pending()===request&&request.request?.action==='edit'&&request.workspace===b.workspace&&request.version===b.version&&JSON.stringify(request.request.data)===JSON.stringify(data);
  const other=()=>host.dirtyFields().some(el=>el.form!==form);
  const previous=b.selection.domain==='training_session'?{day:b.day}:b.row,next=data.value;
  const fields=b.selection.domain==='training_session'?['day']:['exercise','sets','reps','rest','rir','rpe'];
  const display=(key,value)=>{if(value==null)return w('missing');if(key==='day')return words[value]?w(value):value;if(key==='exercise'){const choice=b.choices.find(e=>e.id===value),caption=choice?.label||choice?.name||value;return Array.isArray(caption)?caption[host.language()]:caption;}return value;};
  const dialog=doc.createElement('dialog');dialog.id='training-edit-dialog';dialog.setAttribute('aria-labelledby','training-edit-title');
  dialog.innerHTML=`<h2 id="training-edit-title" tabindex="-1">${w('title')}</h2><p>${w('note')}</p><dl>${fields.map(k=>`<dt>${w(k)}</dt><dd><span>${w('before')}: ${esc(display(k,previous[k]))}</span><br><strong>${w('after')}: ${esc(display(k,next[k]))}</strong></dd>`).join('')}</dl><details><summary>${w('source')}</summary><p>${esc(b.catalog.id)} v${b.catalog.version} · ${esc(b.source)} · ${b.sourceRevision}</p></details><p data-training-edit-feedback role="status"></p><div class="actions"><button type="button" data-training-edit-cancel>${w('cancel')}</button><button type="button" data-training-edit-send>${w('send')}</button></div>`;
  doc.querySelector('#content').append(dialog);
  const send=dialog.querySelector('[data-training-edit-send]'),cancel=dialog.querySelector('[data-training-edit-cancel]'),feedback=dialog.querySelector('[data-training-edit-feedback]');let inFlight=false;
  const valid=()=>dialog.isConnected&&form.isConnected&&view===host.view()&&epoch===host.epoch()&&JSON.stringify(raw(form,b))===encoded&&P.current(b,host.view(),host.epoch());
  const state=()=>(request&&!isRetry()||host.pending()&&!isRetry())?'pending':other()?'dirty':null;
  const problem=state();if(problem){send.disabled=true;feedback.textContent=w(problem);}
  dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(epoch===host.epoch()&&view===host.view()&&form.isConnected)(trigger?.isConnected?trigger:form.querySelector('input,select,button'))?.focus();};cancel.onclick=()=>{if(!inFlight)dialog.close();};
  send.onclick=async()=>{
   if(inFlight||host.busy()||send.disabled)return;
   if(!valid()){send.disabled=true;feedback.textContent=w('changed');return;}
   const problem=state();if(problem){send.disabled=true;feedback.textContent=w(problem);return;}
   inFlight=true;send.disabled=true;cancel.disabled=true;feedback.textContent=w('sending');
   let outcome;try{outcome=await host.submit(request||{workspace:b.workspace,request_id:root.crypto.randomUUID(),version:b.version,request:{action:'edit',data}});}catch{outcome='unverified';}
   finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
   if(!dialog.isConnected)return;
   if(outcome==='confirmed'){dialog.close();return;}
   feedback.textContent=w(host.pending()?'pending':outcome==='stale'?'changed':'unverified');
  };
  dialog.showModal();dialog.querySelector('h2').focus();return dialog;
 }
 return Object.freeze({open,find});
}
const api={create,words};if(typeof module==='object')module.exports=api;else root.FMZTrainingEditUI=Object.freeze(api);
})(globalThis);
