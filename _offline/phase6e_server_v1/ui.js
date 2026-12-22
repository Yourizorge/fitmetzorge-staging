'use strict';
const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let language=0,tab='today',views=[],current=null,csrf='',busy=false,guide=0;
let pendingRequest=null;
let authInFlight=false;
let authFormStatus=null;
function paintAuthFormPending(){
 const form=$('#login');
 // Form reset in the queue lock preserves disabled controls. Capture FormData
 // before this paint; keep the form locked through the verified login readback.
 for(const control of Array.from(form.elements||[]))control.disabled=authInFlight;
 form.setAttribute('aria-busy',String(authInFlight));
 if(!authFormStatus){authFormStatus=document.createElement('p');authFormStatus.setAttribute('role','status');authFormStatus.setAttribute('aria-live','polite');form.append(authFormStatus);}
 authFormStatus.hidden=!authInFlight;
 authFormStatus.textContent=authInFlight?['Even wachten…','Please wait…','Bitte warten…'][language]:'';
}
const mealMoment=FMZPanels.createMealMoment();
const guideSteps=[
 ['Controleer route, planversie en geplande waarden. Dit zijn geen uitgevoerde registraties.','Check route, plan version and planned values. These are not actual records.','Route, Planversion und Sollwerte prüfen. Dies sind keine Istwerte.'],
 ['Sla een herstelregistratie op. Een relevante wijziging geeft feiten en een melding, zonder chatvraag.','Save a recovery record. A relevant change shows facts and a notice without a chat question.','Erholungseintrag speichern. Relevante Änderungen zeigen Fakten und einen Hinweis ohne Chatfrage.'],
 ['Bekijk het voorstel en de bron. Bevestigen verandert het actieve plan nog niet. Route A vraagt ook trainergoedkeuring.','Inspect proposal and source. Confirmation does not change the active plan. Route A also needs trainer approval.','Vorschlag und Quelle prüfen. Bestätigung ändert den aktiven Plan noch nicht. Route A benötigt auch Trainerfreigabe.'],
 ['Pas afzonderlijk toe. Vernieuw de pagina en log opnieuw in: versie en historie moeten blijven bestaan.','Apply separately. Reload and sign in again: the version and history must remain.','Separat anwenden. Neu laden und erneut anmelden: Version und Verlauf müssen erhalten bleiben.'],
 ['Wijzig een relevante bron. Een oud voorstel mag niet meer worden toegepast. Herstellen maakt na nieuwe goedkeuring een nieuwe versie.','Change a relevant source. The old proposal can no longer be applied. Restoring creates a new version after new approval.','Relevante Quelle ändern. Der alte Vorschlag darf nicht mehr angewendet werden. Wiederherstellen erzeugt nach neuer Freigabe eine neue Version.'],
 ['Trek toestemming in. Nieuwe verwerking moet stoppen; eerdere historie blijft leesbaar.','Withdraw consent. New processing must stop; prior history remains readable.','Einwilligung widerrufen. Neue Verarbeitung muss stoppen; bisheriger Verlauf bleibt lesbar.']];
const extraWords={compare:['Zes fictieve dagen vergelijken','Compare six fictional days','Sechs fiktive Tage vergleichen'],
 comparisonNote:['Afzonderlijk vastgelegde synthetische bronreeks; geen aanvulling van ontbrekende dagregistraties.','Separately declared synthetic source series, not a completion of missing daily records.','Separat festgelegte synthetische Quellenreihe, keine Ergänzung fehlender Tageseinträge.'],
 guide:['Begeleide controle','Guided check','Geführte Prüfung'],previous:['Vorige stap','Previous step','Voriger Schritt'],next:['Volgende stap','Next step','Nächster Schritt'],
 registration:['Registratie bewaard; alleen betrouwbare feiten beschikbaar.','Record saved; only reliable facts available.','Eintrag gespeichert; nur belastbare Fakten verfügbar.'],
 comparison:['Vergelijking van de expliciete bronreeks. Geen nieuw fysiek voorschrift.','Comparison of the explicit source series. No new physical prescription.','Vergleich der expliziten Quellenreihe. Keine neue körperliche Vorgabe.'],
 expired_source:['De bron is verlopen. Een actuele, geldige bron is nodig.','The source expired. A current valid source is required.','Die Quelle ist abgelaufen. Eine aktuelle gültige Quelle ist erforderlich.'],
 plan_binding:['Dit plan past niet meer bij de bron van deze regel.','This plan no longer matches the source of this rule.','Dieser Plan passt nicht mehr zur Quelle dieser Regel.'],
 intake:['Intake gewijzigd: opnieuw beoordelen.','Intake changed: reassessment required.','Angaben geändert: erneut prüfen.'],
 applied:['De afzonderlijk bevestigde wijziging is toegepast.','The separately confirmed change was applied.','Die separat bestätigte Änderung wurde angewendet.'],
 checkin:['Brongebonden check-invoorstel.','Source-bound check-in proposal.','Quellengebundener Check-in-Vorschlag.']};
const words={today:['Vandaag','Today','Heute'],training:['Training','Training','Training'],nutrition:['Voeding','Nutrition','Ernährung'],recovery:['Herstel','Recovery','Erholung'],intake:['Intake','Intake','Angaben'],review:['Voorstel','Proposal','Vorschlag'],history:['Historie','History','Verlauf'],
 boundary:['Lokale synthetische serverkandidaat. Geen echte leden of AI. Opgeslagen in de lokale testdatabase; niet op Supabase-staging.','Local synthetic server candidate. No real members or AI. Saved in the local test database, not Supabase staging.','Lokaler synthetischer Serverkandidat. Keine echten Mitglieder oder KI. Speicherung in der lokalen Testdatenbank, nicht Supabase-Staging.'],
 save:['Opslaan','Save','Speichern'],saved:['Opgeslagen in lokale database','Saved in local database','In lokaler Datenbank gespeichert'],planned:['Gepland','Planned','Geplant'],recorded:['Geregistreerd','Recorded','Erfasst'],missing:['Ontbreekt','Missing','Fehlt'],version:['Versie','Version','Version'],status:['Status','Status','Status'],
 login:['Inloggen','Sign in','Anmelden'],logout:['Uitloggen','Sign out','Abmelden'],password:['Wachtwoord','Password','Passwort'],light:['Licht','Light','Hell'],dark:['Donker','Dark','Dunkel'],
 finish:['Workout afronden','Finish workout','Training abschließen'],finishday:['Dagregistratie afronden','Finish day log','Tagesprotokoll abschließen'],partial:['Gedeeltelijke registratie, geen volledige daginname.','Partial log, not a complete daily intake.','Teilprotokoll, keine vollständige Tagesaufnahme.'],
 confirm:['Lid: bevestigen','Member: confirm','Mitglied: bestätigen'],approve:['Trainer: goedkeuren','Trainer: approve','Trainer: genehmigen'],apply:['Afzonderlijk toepassen','Apply separately','Separat anwenden'],reject:['Afwijzen','Reject','Ablehnen'],block:['Blokkeren','Block','Sperren'],restore:['Terugzetvoorstel','Restore proposal','Wiederherstellung vorschlagen'],
 build:['Plan ter beoordeling maken','Create plan for review','Plan zur Prüfung erstellen'],health:['Klacht gemeld','Symptom reported','Beschwerde gemeldet'],resolved:['Klachten voorbij gemeld','Symptoms reported resolved','Beschwerden als vorbei gemeldet'],revoke:['Toestemming intrekken','Withdraw consent','Einwilligung widerrufen'],
 checkin:['Check-in','Check-in','Check-in'],sleep:['Slaap (minuten)','Sleep (minutes)','Schlaf (Minuten)'],recoveryvalue:['Herstelregistratie','Recovery record','Erholungseintrag'],complete:['Check-in afronden','Complete check-in','Check-in abschließen'],time:['Check-inmoment','Check-in time','Check-in-Zeit'],
 none:['Geen nieuw voorstel','No new proposal','Kein neuer Vorschlag'],facts:['Brongebonden feiten','Source-bound facts','Quellengebundene Fakten'],reason:['Reden en bron','Reason and source','Grund und Quelle'],
 pending:['Wacht op afzonderlijke bevestiging en toepassing.','Awaiting separate confirmation and application.','Separate Bestätigung und Anwendung erforderlich.'],
 safety:['Fysieke planvorming geblokkeerd. Zelf gemeld herstel is geen medische vrijgave.','Physical plan creation blocked. Reported recovery is not medical clearance.','Körperliche Planung gesperrt. Gemeldete Erholung ist keine medizinische Freigabe.'],
 consent:['Toestemming ingetrokken; nieuwe verwerking geblokkeerd. Historie blijft beschikbaar.','Consent withdrawn; new processing blocked. History remains available.','Einwilligung widerrufen; neue Verarbeitung gesperrt. Verlauf bleibt verfügbar.'],
 failure:['Niet opgeslagen. Controleer de melding; eerdere versies zijn behouden.','Not saved. Check the message; previous versions remain.','Nicht gespeichert. Meldung prüfen; frühere Versionen bleiben erhalten.'],
 conflict:['De bron is gewijzigd. Vernieuw en beoordeel opnieuw.','The source changed. Refresh and review again.','Die Quelle wurde geändert. Neu laden und erneut prüfen.'],
 rate_limited:['Te veel pogingen. Probeer het over 10 minuten opnieuw.','Too many attempts. Try again in 10 minutes.','Zu viele Versuche. Versuche es in 10 Minuten erneut.'],
 noAuth:['Inloggen lukt niet. Controleer je e-mail en wachtwoord.','Sign-in did not work. Check your e-mail and password.','Anmeldung fehlgeschlagen. Prüfe E-Mail und Passwort.'],
 email_unconfirmed:['Je e-mailadres is nog niet bevestigd. Tik op de knop in de mail die we je stuurden (kijk ook bij Ongewenst). Geen mail? Kies hieronder "Bevestigingsmail opnieuw sturen".','Your e-mail address is not confirmed yet. Tap the button in the e-mail we sent you (also check spam). No e-mail? Choose "Send confirmation e-mail again" below.','Deine E-Mail-Adresse ist noch nicht bestätigt. Tippe auf den Button in unserer E-Mail (auch im Spam-Ordner). Keine E-Mail? Wähle unten „Bestätigungsmail erneut senden“.'],
 original:['Oorspronkelijke snapshot','Original snapshot','Ursprünglicher Snapshot'],goal:['Doel','Goal','Ziel'],experience:['Ervaring','Experience','Erfahrung'],days:['Beschikbare dagen','Available days','Verfügbare Tage'],minutes:['Minuten','Minutes','Minuten'],
 note:['Synthetische bronwaarden, niet deskundig gevalideerd.','Synthetic source values, not professionally validated.','Synthetische Quellenwerte, nicht fachlich validiert.'],
 eaten:['Gegeten','Eaten','Gegessen'],notEaten:['Niet gegeten','Not eaten','Nicht gegessen'],set:['Set','Set','Satz'],new:['Nieuw','New','Neu'],total:['Subtotaal','Subtotal','Zwischensumme']};
Object.assign(words,{member:['Lid','Member','Mitglied'],trainer:['Trainer','Trainer','Trainer'],owner:['Eigenaar','Owner','Eigentümer'],load:['Gewicht','Weight','Gewicht'],reps:['REPS','REPS','WDH'],sets:['Sets','Sets','Sätze'],rest:['Rust (s)','Rest (s)','Pause (s)'],grams:['Gram','Grams','Gramm']});
const t=k=>words[k]?.[language]||extraWords[k]?.[language]||k, label=x=>FMZDisplay.caption(x,language);
function weight(value,unit){const pref=views.find(v=>!v.capabilities.registration12)?.state.preferences?.units||'metric';return FMZDisplay.text(value,unit,pref,t('missing'));}
Object.assign(words,FMZPanels.words);
Object.assign(words,FMZAccountCenter.words);
const clientFilter=FMZAccountCenter.createClientFilter();
const reason=k=>extraWords[k]?.[language]||words[k]?.[language]||t('none');
Object.assign(words,{notices:['Meldingen','Notifications','Mitteilungen'],seen:['Bekeken','Seen','Gesehen'],declined:['Afgewezen','Declined','Abgelehnt'],superseded:['Vervangen door nieuwere gegevens','Replaced by newer records','Durch neuere Daten ersetzt'],expired:['Verlopen','Expired','Abgelaufen'],applied:['Toegepast','Applied','Angewendet'],withdrawn:['Toestemming ingetrokken','Consent withdrawn','Einwilligung widerrufen'],records_changed:['Je registraties zijn bijgewerkt. Bekijk de feiten.','Your records changed. Review the facts.','Deine Einträge wurden geändert. Prüfe die Fakten.'],proposal_pending:['Er staat een voorstel klaar om te bekijken.','A proposal is ready to review.','Ein Vorschlag kann geprüft werden.'],markseen:['Markeren als bekeken','Mark as seen','Als gesehen markieren'],full_day21_disabled:['De volledige dagregistratie is hier nog niet ingeschakeld.','Full day recording is not enabled here yet.','Die vollständige Tageserfassung ist hier noch nicht aktiviert.']});
function message(text,error=false){$('#message').textContent=text;$('#message').className=error?'error':'';}
async function api(path,data){
 const monitor=globalThis.FMZConnection;let ticket,responded=false;
 try{ticket=monitor?.begin();}catch(_){/* Non-authoritative status only. */}
 try{const r=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json','Origin':location.origin,'X-CSRF':csrf}:{},body:data?JSON.stringify(data):undefined});const j=await r.json();responded=r.status<500;if(!r.ok){const e=Error(j.code);e.confirmed=r.status<500;throw e;}return j;}
 finally{try{if(ticket)monitor.finish(ticket,responded);}catch(_){/* Preserve the original HTTP result/error. */}}
}
function captureConnectionRead(){
 const view=current,source=JSON.stringify(view),screen=tab,pending=JSON.stringify(pendingRequest),meal=JSON.stringify(mealMoment.snapshot());
 const controls=()=>[...$('#content').querySelectorAll('input,select,textarea')];
 const value=el=>JSON.stringify([el.value,el.checked,el.validity?.badInput===true,el.options?[...el.options].map(o=>[o.value,o.selected]):null]);
 const fields=controls().map(el=>({el,value:value(el)}));
 return {
  view,
  current:()=>current===view&&tab===screen&&JSON.stringify(current)===source,
  unchanged:()=>{const now=controls();return now.length===fields.length&&fields.every((f,i)=>now[i]===f.el&&f.el.isConnected&&value(f.el)===f.value)&&JSON.stringify(pendingRequest)===pending&&JSON.stringify(mealMoment.snapshot())===meal;}
 };
}
globalThis.FMZCheckConnection=async function(){
 if(busy||authInFlight)return false;
 const epoch=uiSessionEpoch();busy=true;
 try{const result=await refresh({preserveInput:true});return result===false?'view_changed':result??true;}
 finally{if(epoch===uiSessionEpoch())busy=false;}
};
function error(e){const code=e.message;message(words[code]?t(code):code.includes('consent')?t('consent'):code.includes('safety')?t('safety'):code.includes('conflict')?t('conflict'):code.includes('login')||code.includes('auth')?t('noAuth'):t('failure'),true);}
const uiSessionEpoch=()=>globalThis.FMZQueueSession?.epoch()??0;
function checkUiSession(epoch){if(epoch!==uiSessionEpoch())throw Object.assign(Error('login_required'),{staleSession:true});}
function uiFailureEpoch(err,epoch){const now=uiSessionEpoch();if(err.invalidatedSession&&err.invalidatedEpoch===now)mealMoment.clear();return !err.staleSession&&(epoch===now||err.invalidatedSession&&err.invalidatedEpoch===now)?now:null;}
async function refresh({applyPreferences=false,recoveryReadback=null,nutritionReadback=null,checkinReadback=null,preferencesReadback=null,checkinTimeReadback=null,trainingReadback=null,restoreReadback=null,reminderReadback=null,planApplyReadback=null,intakeReadback=null,preserveInput=false}={}){const epoch=uiSessionEpoch(),manual=preserveInput?captureConnectionRead():null,readbackOrigin=restoreReadback||planApplyReadback?current:null,j=await api('today');checkUiSession(epoch);if(manual&&!manual.current())return 'view_changed';if((restoreReadback||planApplyReadback)&&current!==readbackOrigin)return false;const previous=current,next=j.views.find(v=>v.workspace===previous?.workspace)||j.views.find(v=>!v.capabilities.registration12)||j.views[0]||null;
 const accessReadback=intakeReadback||checkinTimeReadback||preferencesReadback||checkinReadback||nutritionReadback||recoveryReadback||reminderReadback||restoreReadback||trainingReadback||planApplyReadback;
 if(accessReadback&&!acceptRecoveryReadAccess(j,accessReadback.binding?.view||accessReadback.binding||previous))return 'access_lost';
 if(!accessReadback&&previous?.role==='member'&&!acceptRecoveryReadAccess(j,previous))return 'access_lost';
 if(manual?.view&&j.views.some(v=>v.actor!==manual.view.actor))return 'view_changed';
 if(!reminderReadback&&next?.role==='member'&&next.reminders){const verified=await FMZReminderProjection.valid(next);checkUiSession(epoch);if(current!==previous)return false;if(!verified)throw Object.assign(Error('reminder_projection_unverified'),{confirmed:true});}
 if(checkinTimeReadback&&!acceptRecoveryReadAccess(j,checkinTimeReadback.binding||previous))return 'access_lost';
 if(checkinTimeReadback){const verified=await FMZPanels.checkinTimeConfirmed(checkinTimeReadback.binding,next,epoch,checkinTimeReadback.data);checkUiSession(epoch);if(current!==previous)return false;if(!acceptRecoveryReadAccess(j,checkinTimeReadback.binding||previous))return 'access_lost';if(!verified||!FMZPanels.checkinTimeCurrent(checkinTimeReadback.binding,previous,epoch))return false;}
 if(preferencesReadback&&!acceptRecoveryReadAccess(j,preferencesReadback.binding||previous))return 'access_lost';
 if(preferencesReadback&&(!FMZPanels.preferencesCurrent(preferencesReadback.binding,previous,epoch)||!FMZPanels.preferencesConfirmed(preferencesReadback.binding,next,epoch,preferencesReadback.data)))return false;
 if(checkinReadback&&!acceptRecoveryReadAccess(j,checkinReadback.binding||previous))return 'access_lost';
 if(checkinReadback){const verified=await FMZPanels.checkinConfirmed(checkinReadback.binding,next,epoch);checkUiSession(epoch);if(current!==previous)return false;if(!acceptRecoveryReadAccess(j,checkinReadback.binding||previous))return 'access_lost';if(!verified||!FMZPanels.checkinCurrent(checkinReadback.binding,previous,epoch))return false;}
 if(nutritionReadback&&!acceptRecoveryReadAccess(j,nutritionReadback.binding||previous))return 'access_lost';
 if(nutritionReadback&&!FMZPanels.nutritionPlanConfirmed(nutritionReadback.binding,next,epoch,nutritionReadback.data))return false;
 if(recoveryReadback&&!acceptRecoveryReadAccess(j,recoveryReadback.binding||previous))return 'access_lost';
 if(recoveryReadback&&!FMZPanels.recoveryConfirmed(recoveryReadback.binding,next,epoch,recoveryReadback.data))return false;
 if(reminderReadback&&!acceptRecoveryReadAccess(j,reminderReadback.binding.view))return 'access_lost';
 if(reminderReadback){const verified=await FMZReminderReview.confirmed(reminderReadback.binding,next,epoch,reminderReadback.data,reminderReadback.action);checkUiSession(epoch);if(current!==previous)return false;if(!acceptRecoveryReadAccess(j,reminderReadback.binding.view))return 'access_lost';if(!verified||!FMZReminderReview.current(reminderReadback.binding,previous,epoch))return false;}
 if(restoreReadback&&!acceptRecoveryReadAccess(j,restoreReadback.binding||previous))return 'access_lost';
 if(restoreReadback&&(current!==previous||!FMZRestoreReview.current(restoreReadback.binding,previous,epoch)||!FMZRestoreReview.confirmed(restoreReadback.binding,next,epoch,restoreReadback.data)))return false;
 if(restoreReadback?.retainInput){const edits=navigationEdits();if(edits.fields.length||edits.meal||edits.pending)return false;}
 if(planApplyReadback&&!acceptRecoveryReadAccess(j,planApplyReadback.binding||previous))return 'access_lost';
 if(planApplyReadback){const verified=await FMZPlanApplyReview.confirmed(planApplyReadback.binding,next,epoch);checkUiSession(epoch);if(current!==previous)return false;if(!acceptRecoveryReadAccess(j,planApplyReadback.binding||previous))return 'access_lost';if(!verified||!FMZPlanApplyReview.current(planApplyReadback.binding,previous,epoch))return false;if(planApplyReadback.retainInput){const edits=navigationEdits();if(edits.fields.length||edits.meal||edits.pending)return false;}}
 if(trainingReadback&&!acceptRecoveryReadAccess(j,trainingReadback.binding||previous))return 'access_lost';
 if(trainingReadback){const verified=await FMZTrainingEditReview.confirmed(trainingReadback.binding,next,epoch,trainingReadback.data);checkUiSession(epoch);if(current!==previous)return false;if(!acceptRecoveryReadAccess(j,trainingReadback.binding||previous))return 'access_lost';if(!verified||!FMZTrainingEditReview.current(trainingReadback.binding,previous,epoch))return false;}
 if(intakeReadback){
  if(!FMZPanels.intakeCurrent(intakeReadback.binding,previous,epoch)||!FMZPanels.intakeConfirmed(intakeReadback.binding,next,epoch,intakeReadback.data,intakeReadback.action))return false;
  if(intakeReadback.action==='intake'){
   // domain.view adds the per-row display source; invalidate hashes the stored
   // records without that derived field. Keep every other original field.
   const s=next.state,records=s.records.map(({source,...row})=>row);
   const digest=await FMZDraftQueue.fingerprint({pair:s.pair,recovery:s.recovery,records,health:s.healthLatch});
   checkUiSession(epoch);if(current!==previous)return false;
   if(!acceptRecoveryReadAccess(j,intakeReadback.binding||previous))return 'access_lost';
   if(!FMZPanels.intakeCurrent(intakeReadback.binding,previous,epoch)||digest!==s.sourceHash)return false;
  }
 }
 if(manual){if(!manual.current())return 'view_changed';if(!manual.unchanged())return 'input_retained';}
 views=j.views;csrf=j.csrf;current=next;if(!previous&&current?.role==='trainer')tab='clients';const pref=current?.state.preferences;if(pref&&(applyPreferences||!previous||previous.actor!==current?.actor)){language=['nl','en','de'].indexOf(pref.language);$('#lang').value=String(language);document.documentElement.lang=pref.language;document.body.dataset.theme=pref.theme;$('#theme').value=pref.theme;}$('#login').hidden=true;$('#app').hidden=false;$('#logout').hidden=false;render();}
async function submitRequest(payload){
 const epoch=uiSessionEpoch();let settledEpoch=epoch,committed=false;busy=true;
 const noticeBinding=payload.request?.action==='notice_seen'&&payload.workspace===current?.workspace?FMZPanels.noticeBinding(current,payload.request.data?.id,epoch):null;
 const intakeOperation=['intake','build'].includes(payload.request?.action)&&current?.state.route==='B';
 const intakeBinding=intakeOperation&&payload.workspace===current?.workspace?FMZPanels.intakeBinding(current,epoch):null;
 const recoveryOperation=payload.request?.action==='recovery';
 const recoveryBinding=recoveryOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZPanels.recoveryBinding(current,payload.request.data?.id,epoch):null;
 const nutritionOperation=payload.request?.action==='edit'&&['nutrition_item','nutrition_portion'].includes(payload.request.data?.domain);
 const nutritionBinding=nutritionOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZPanels.nutritionPlanBinding(current,payload.request.data?.value?.meal,payload.request.data?.value?.item,epoch):null;
 const checkinOperation=payload.request?.action==='complete';
 const checkinBinding=checkinOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZPanels.checkinBinding(current,epoch):null;
 const trainingOperation=payload.request?.action==='edit'&&['training_session','training_exercise'].includes(payload.request.data?.domain);
 const trainingSelection=trainingOperation?{domain:payload.request.data.domain,session:payload.request.data.value?.session,...(payload.request.data.domain==='training_exercise'?{index:payload.request.data.value?.index}:{})}:null;
 const trainingBinding=trainingOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZTrainingEditReview.binding(current,trainingSelection,epoch):null;
 const planApplyOperation=payload.request?.action==='apply';
 const planApplyBinding=planApplyOperation?(planApplyEditor().bindingFor(payload)||FMZPlanApplyReview.binding(current,epoch)):null;
 const reminderOperation=['reminder_preferences','reminder_seen'].includes(payload.request?.action);
 const reminderBinding=reminderOperation?reminderEditor().bindingFor(payload):null;
 const restoreOperation=payload.request?.action==='restore';
 const restoreBinding=restoreOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZRestoreReview.binding(current,payload.request.data?.version,epoch):null;
 const preferencesOperation=payload.request?.action==='preferences';
 const preferencesBinding=preferencesOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZPanels.preferencesBinding(current,epoch):null;
 const checkinTimeOperation=payload.request?.action==='edit'&&payload.request.data?.domain==='time';
 const checkinTimeBinding=checkinTimeOperation&&payload.workspace===current?.workspace&&payload.version===current.version?FMZPanels.checkinTimeBinding(current,epoch):null;
 try{if(planApplyOperation&&(!planApplyBinding||!FMZPlanApplyReview.current(planApplyBinding,current,epoch)||FMZPlanApplyReview.request(planApplyBinding,payload)!==true))throw Object.assign(Error('apply_source'),{confirmed:true});if(reminderOperation&&(!reminderBinding||!FMZReminderReview.current(reminderBinding,current,epoch)))throw Object.assign(Error('reminder_source'),{confirmed:true});if(restoreOperation&&!restoreBinding)throw Object.assign(Error('restore_source'),{confirmed:true});await api('action',payload);checkUiSession(epoch);committed=true;pendingRequest=null;const refreshed=planApplyOperation?await refresh({planApplyReadback:{binding:planApplyBinding}}):reminderOperation?await refresh({reminderReadback:{binding:reminderBinding,data:payload.request.data,action:payload.request.action}}):restoreOperation?await refresh({restoreReadback:{binding:restoreBinding,data:payload.request.data}}):trainingOperation?await refresh({trainingReadback:{binding:trainingBinding,data:payload.request.data}}):checkinTimeOperation?await refresh({checkinTimeReadback:{binding:checkinTimeBinding,data:payload.request.data}}):preferencesOperation?await refresh({applyPreferences:true,preferencesReadback:{binding:preferencesBinding,data:payload.request.data}}):checkinOperation?await refresh({checkinReadback:{binding:checkinBinding}}):nutritionOperation?await refresh({nutritionReadback:{binding:nutritionBinding,data:payload.request.data}}):recoveryOperation?await refresh({recoveryReadback:{binding:recoveryBinding,data:payload.request.data}}):intakeOperation?await refresh({intakeReadback:{binding:intakeBinding,data:payload.request.data,action:payload.request.action}}):await refresh({applyPreferences:payload.request?.action==='preferences'});checkUiSession(epoch);
  if(planApplyOperation){if(refreshed==='access_lost')return 'auth';const target=current,verified=refreshed!==false&&await FMZPlanApplyReview.confirmed(planApplyBinding,target,epoch);checkUiSession(epoch);if(current!==target)return 'stale';message(t(verified?'applied':'savedReadFailed'),!verified);if(!verified)showPlanApplyRecovery(planApplyBinding);return verified?'confirmed':'unverified';}
  if(reminderOperation){if(refreshed==='access_lost')return 'auth';const target=current,verified=refreshed!==false&&await FMZReminderReview.confirmed(reminderBinding,target,epoch,payload.request.data,payload.request.action);checkUiSession(epoch);if(current!==target)return 'stale';return verified?'confirmed':'unverified';}
  if(checkinTimeOperation){if(refreshed==='access_lost')return 'auth';const confirmedView=current,verified=refreshed!==false&&await FMZPanels.checkinTimeConfirmed(checkinTimeBinding,confirmedView,epoch,payload.request.data);checkUiSession(epoch);if(current!==confirmedView)return 'stale';message(FMZPanels.checkinTimeWords[verified?'saved':'unverified'][language],!verified);if(verified){const link=document.createElement('button');link.type='button';link.dataset.tab='review';link.textContent=FMZPanels.checkinTimeWords.review[language];$('#message').append(link);}return verified?'confirmed':'unverified';}
  if(restoreOperation){if(refreshed==='access_lost')return 'auth';const verified=refreshed!==false&&FMZRestoreReview.confirmed(restoreBinding,current,epoch,payload.request.data);showRestoreReadback(restoreBinding,payload.request.data,verified);return verified?'confirmed':'unverified';}
  if(trainingOperation){if(refreshed==='access_lost')return 'auth';const confirmedView=current,verified=refreshed!==false&&await FMZTrainingEditReview.confirmed(trainingBinding,confirmedView,epoch,payload.request.data);checkUiSession(epoch);if(current!==confirmedView)return 'stale';message(FMZTrainingEditUI.words[verified?'saved':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(preferencesOperation){if(refreshed==='access_lost')return 'auth';const verified=refreshed!==false&&FMZPanels.preferencesConfirmed(preferencesBinding,current,epoch,payload.request.data);message(FMZPanels.preferencesWords[verified?'saved':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(checkinOperation){if(refreshed==='access_lost')return 'auth';const confirmedView=current,verified=refreshed!==false&&await FMZPanels.checkinConfirmed(checkinBinding,confirmedView,epoch);checkUiSession(epoch);if(current!==confirmedView)return 'stale';message(FMZPanels.checkinWords[verified?'saved':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(nutritionOperation){if(refreshed==='access_lost')return 'auth';const verified=refreshed!==false&&FMZPanels.nutritionPlanConfirmed(nutritionBinding,current,epoch,payload.request.data);message(FMZPanels.nutritionPlanWords[verified?'saved':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(payload.request?.action==='notice_seen'){const verified=FMZPanels.noticeConfirmed(noticeBinding,current,epoch);message(FMZPanels.noticeWords[verified?'confirmed':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(intakeOperation){if(refreshed==='access_lost')return 'auth';const verified=refreshed!==false&&FMZPanels.intakeConfirmed(intakeBinding,current,epoch,payload.request.data,payload.request.action);message(FMZPanels.intakeWords[verified?(payload.request.action==='intake'?'saved':'built'):'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  if(recoveryOperation){if(refreshed==='access_lost')return 'auth';const verified=refreshed!==false&&FMZPanels.recoveryConfirmed(recoveryBinding,current,epoch,payload.request.data);message(FMZPanels.recoveryWords[verified?'saved':'unverified'][language],!verified);return verified?'confirmed':'unverified';}
  message(t('saved'));return 'confirmed';}
 catch(e){
  settledEpoch=uiFailureEpoch(e,epoch);if(settledEpoch===null)return 'stale';
  if(e.invalidatedSession){if(committed)message(t('savedReadFailed'),true);return 'auth';}
  if(intakeOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},intakeBinding||current);return 'auth';}
  if(checkinTimeOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},checkinTimeBinding||current);return 'auth';}
  if(planApplyOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},planApplyBinding||current);return 'auth';}
  if(reminderOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},reminderBinding?.view||current);return 'auth';}
  if(restoreOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},restoreBinding||current);return 'auth';}
  if(trainingOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},trainingBinding||current);return 'auth';}
  if(preferencesOperation&&e.confirmed&&/consent|workspace_denied/.test(e.message)){pendingRequest=null;acceptRecoveryReadAccess({views:[],csrf:''},preferencesBinding||current);return 'auth';}
  if(committed){if(restoreOperation)showRestoreReadback(restoreBinding,payload.request.data,false);else{message(t('savedReadFailed'),true);if(planApplyOperation)showPlanApplyRecovery(planApplyBinding);}return 'committed_unread';}
  else if(e.confirmed){pendingRequest=null;error(e);return 'rejected';}
  else{pendingRequest=payload;message(t('uncertain'),true);const b=document.createElement('button');b.textContent=t('retry');b.onclick=()=>{if(uiSessionEpoch()===epoch&&!busy&&pendingRequest&&current?.workspace===pendingRequest.workspace){if(pendingRequest.request?.action==='apply')return planApplyEditor().open(null,pendingRequest);if(pendingRequest.request?.action==='reminder_preferences')return reminderEditor().open($('[data-reminder-form]'),pendingRequest);if(pendingRequest.request?.action==='reminder_seen')return reminderEditor().openSeen(null,pendingRequest);if(pendingRequest.request?.action==='restore'){const ui=restoreEditor();return ui.open(ui.find(pendingRequest.request.data),pendingRequest);}if(pendingRequest.request?.action==='edit'&&['training_session','training_exercise'].includes(pendingRequest.request.data?.domain)){const ui=trainingEditor();return ui.open(ui.find(pendingRequest.request.data),b,pendingRequest);}if(pendingRequest.request?.action==='edit'&&pendingRequest.request.data?.domain==='time')return openCheckinTimeReview($('form[data-time]'),b,pendingRequest);if(pendingRequest.request?.action==='preferences')return openPreferencesReview($('form[data-preferences]'),b,pendingRequest);if(pendingRequest.request?.action==='complete')return openCheckinComplete(b,pendingRequest);return submitRequest(pendingRequest);}};$('#message').append(b);return 'uncertain';}
 }finally{if(settledEpoch!==null&&settledEpoch===uiSessionEpoch())busy=false;}
}
// Acknowledged Apply only: retain the original approved proposal binding, never
// repeat its mutation. Unknown POSTs continue through the existing replay path.
function showPlanApplyRecovery(binding){
 const host=$('#content'),epoch=uiSessionEpoch(),view=current;
 const sameContext=()=>epoch===uiSessionEpoch()&&current===view&&views.includes(view)&&current?.actor===binding?.actor&&current?.workspace===binding?.workspace&&current?.role==='member'&&current?.state?.consent===true;
 if(!host?.isConnected||!sameContext()||!FMZPlanApplyReview.current(binding,current,epoch))return;
 const w=k=>FMZPanels.planApplyRecoveryWords[k][language];
 document.querySelectorAll('[data-apply-recovery],[data-apply-read-again]').forEach(n=>n.remove());
 const group=document.createElement('div');group.dataset.applyRecovery='';group.className='actions';host.prepend(group);
 const button=document.createElement('button');button.type='button';button.dataset.applyReadAgain='';button.textContent=w('read');button.setAttribute('aria-describedby','message');group.append(button);
 const buttons=[button],dialog=$('#plan-apply-review-dialog');
 if(dialog){const local=button.cloneNode(true);dialog.querySelector('.actions').append(local);buttons.push(local);}
 const feedback=text=>{message(text,true);const status=$('#plan-apply-review-dialog [data-plan-apply-feedback]');if(status)status.textContent=text;};
 const dirty=()=>{const edits=navigationEdits();return edits.fields.length||edits.meal||edits.pending;};
 const read=async()=>{
  if(busy||authInFlight||!sameContext()||!FMZPlanApplyReview.current(binding,current,epoch))return;
  if(dirty()){feedback(w('input'));navigationEdits().fields[0]?.focus();return;}
  busy=true;buttons.forEach(b=>b.disabled=true);let failureEpoch=epoch;
  try{
   message(w('reading'));
   const result=await refresh({planApplyReadback:{binding,retainInput:true}});checkUiSession(epoch);
   if(result==='access_lost')return;
   const after=current,verified=result!==false&&await FMZPlanApplyReview.confirmed(binding,after,epoch);checkUiSession(epoch);
   if(current!==after)return;
   if(!verified){if(sameContext())feedback(dirty()?w('input'):FMZPlanApplyUI.words.unverified[language]);return;}
   message(FMZPlanApplyUI.words.saved[language]);
   const follow=document.createElement('div');follow.dataset.applyRecovery='';follow.className='actions';$('#content').prepend(follow);
   const open=document.createElement('button');open.type='button';open.dataset.applyOpenHistory='';open.textContent=w('open')+' '+binding.nextVersion;follow.append(open);
   const live=()=>epoch===uiSessionEpoch()&&current===after&&views.includes(after)&&after.role==='member'&&after.state.consent===true;
   open.onclick=async()=>{if(busy||authInFlight||!live())return;const exact=await FMZPlanApplyReview.confirmed(binding,after,epoch);if(!live()||!exact)return;requestNavigation(()=>{if(live()){tab='history';render();$('#tab-history')?.focus();}},open);};
   open.focus();
  }catch(e){failureEpoch=uiFailureEpoch(e,epoch);if(failureEpoch===epoch&&sameContext())feedback(FMZPlanApplyUI.words.unverified[language]);}
  finally{if(failureEpoch!==null&&failureEpoch===uiSessionEpoch())busy=false;if(sameContext())buttons.forEach(b=>b.disabled=false);}
 };
 buttons.forEach(b=>b.onclick=read);
}
async function act(action,data={}){if(busy||pendingRequest||!current)return;return submitRequest({workspace:current.workspace,request_id:crypto.randomUUID(),version:current.version,request:{action,data}});}
const button=(a,k,attrs='')=>`<button type="button" data-action="${a}" ${attrs}>${esc(t(k))}</button>`;
const num=(name,value,attrs='')=>`<label>${esc(words[name.replace(/\d+$/,'')]?t(name.replace(/\d+$/,'')):name.replace(/\d+$/,'').toUpperCase())}<input type="number" name="${name}" value="${value??''}" ${attrs}></label>`;
function source(s){return `<p class="small">${t('version')} ${s.active.version} · ${esc(s.route)} · ${esc(t(current.role))} · ${t('recorded')} ${current.version}</p>`;}
// The kind of a plan version in words a member understands.
function planKind(kind){return ({original:['Startplan','Starting plan','Startplan'],joint_plan:['Samen met Youri opgesteld','Made together with Youri','Gemeinsam mit Youri erstellt']}[kind||'original']||['Aangepast plan','Adjusted plan','Angepasster Plan'])[language];}
// The check-in moment in words; an unknown option is shown as stored.
function cadenceWord(o){return ({daily:['dagelijks','daily','täglich'],after_workout:['na de training','after training','nach dem Training']}[o]||[o||'',o||'',o||''])[language];}
function planSummary(p){
 const effort=e=>`<span class="plan-inspanning"${e.rir==null&&e.rpe==null?' data-leeg':''}> · <span data-plan-effort="rir">RIR: ${esc(e.rir??t('missing'))}</span> · <span data-plan-effort="rpe">RPE: ${esc(e.rpe??t('missing'))}</span></span>`;
 // skin_v1: an unknown weight shows nothing for members instead of 'Ontbreekt kg'.
 const load=e=>e.load==null?`<span class="plan-gewicht" data-leeg> · ${esc(t('missing'))} ${esc(e.requestedUnit||'')}</span>`:` · ${esc(e.load)} ${esc(e.requestedUnit||'')}`;
 const training=Array.isArray(p.training?.sessions)?p.training.sessions.map(w=>`<li>${esc(label(w.day))}: ${(w.exercises||[]).map(e=>`${esc(label(exerciseName(e)))} ${esc(e.sets)} × ${esc(e.reps)}${load(e)} · ${esc(e.rest)} s${effort(e)}`).join('; ')}</li>`).join(''):
  (p.training?.exercises||[]).map(e=>`<li>${esc(e.labels?.[['nl','en','de'][language]]||e.exercise_id)}<ul>${(e.sets||[]).map(s=>`<li>${t('set')} ${esc(s.index)} · ${t('reps')}: ${esc(s.reps?.min??t('missing'))}–${esc(s.reps?.max??t('missing'))} · ${t('load')}: ${esc(s.load?.value??t('missing'))} ${esc(s.load?.unit??t('missing'))} · ${t('rest')}: ${esc(s.rest??t('missing'))}${effort(s)}</li>`).join('')}</ul></li>`).join('');
 return `<h3>${t('training')}</h3><ul>${training}</ul>${p.nutrition?`<h3>${t('nutrition')}</h3><ul>${p.nutrition.meals.map(m=>`<li>${esc(m.moment)} ${esc(label(m.name))}: ${m.items.map(i=>`${esc(label(i.name))} ${i.grams} g`).join(', ')}</li>`).join('')}</ul>`:''}<p>${t('checkin')}: ${esc(typeof cadenceWord==='function'?cadenceWord(p.cadence?.option):(p.cadence?.option||''))} ${esc(p.cadence?.at||'')}</p>`;
}
// Stored plan exercises carry only the catalog id; show the catalog name (as plan_apply_review.js does).
function exerciseName(e){
 const view=typeof current==='undefined'?null:current;
 return e.label||e.name||view?.state?.pair?.training?.fixture?.catalog?.exercises?.find(z=>z.id===(e.exercise||e.id))?.label||e.exercise||e.id;
}
function reflection(summary){return `<details><summary>${esc(summary.workout)} · ${summary.recorded}/${summary.total} ${t('recorded')}</summary>${summary.lines.map(r=>`<p>${esc(label(r.label))} · ${t('set')} ${r.index}<br>${t('planned')}: ${r.planned.reps.min}–${r.planned.reps.max} reps, ${r.planned.load??t('missing')} ${esc(r.unit)}<br>${t('recorded')}: ${r.actual.reps??t('missing')} reps, ${r.actual.load??t('missing')} ${esc(r.unit)}, RIR ${r.actual.rir??t('missing')}, RPE ${r.actual.rpe??t('missing')}<br><small>${t('version')} ${r.planVersion}/${r.recordVersion} · ${esc(r.planned.rule)} v${r.planned.ruleVersion}</small></p>`).join('')}</details>`;}
let trainingEditController;
let restoreController=null,reminderController=null,planApplyController=null;
function planApplyEditor(){return planApplyController||(planApplyController=FMZPlanApplyUI.create({document,view:()=>current,epoch:uiSessionEpoch,language:()=>language,busy:()=>busy||authInFlight,pending:()=>pendingRequest,dirtyFields:()=>navigationEdits().fields,hasOtherInput:()=>navigationEdits().meal,planSummary,message,submit:submitRequest,confirmed:(b,v)=>FMZPlanApplyReview.confirmed(b,v,uiSessionEpoch())}));}
function reminderEditor(){return reminderController||(reminderController=FMZReminderUI.create({document,view:()=>current,epoch:uiSessionEpoch,language:()=>language,busy:()=>busy||authInFlight,pending:()=>pendingRequest,dirtyFields:()=>navigationEdits().fields,hasOtherInput:()=>navigationEdits().meal,message,submit:submitRequest,confirmed:(b,v,data,action='reminder_preferences')=>FMZReminderReview.confirmed(b,v,uiSessionEpoch(),data,action)}));}
function restoreEditor(){return restoreController||(restoreController=FMZRestoreUI.create({document,view:()=>current,epoch:uiSessionEpoch,language:()=>language,busy:()=>busy||authInFlight,pending:()=>pendingRequest,dirtyFields:()=>navigationEdits().fields,hasOtherInput:()=>navigationEdits().meal,planSummary,message,submit:submitRequest}));}
// Only an acknowledged restore reaches this follow-up. Retain its exact original
// verifier binding; recovery reads today and never repeats the accepted mutation.
function showRestoreReadback(binding,data,verified){
 const epoch=uiSessionEpoch(),view=current,w=k=>FMZPanels.restoreReadbackWords[k][language];
 const sameContext=()=>epoch===uiSessionEpoch()&&current===view&&views.includes(view)&&current?.actor===binding?.actor&&current?.workspace===binding?.workspace&&current?.role==='member'&&current?.state?.consent===true;
 if(!sameContext()||binding.epoch!==epoch)return;
 if(verified?!FMZRestoreReview.confirmed(binding,current,epoch,data):!FMZRestoreReview.current(binding,current,epoch))return;
 document.querySelectorAll('[data-restore-followup],[data-restore-read-again]').forEach(n=>n.remove());
 message(FMZRestoreUI.words[verified?'saved':'unverified'][language],!verified);
 const group=document.createElement('div');group.dataset.restoreFollowup='';group.className='actions';$('#content').prepend(group);
 const button=document.createElement('button');button.type='button';button.textContent=w(verified?'open':'read');button.setAttribute('aria-describedby','message');group.append(button);
 if(verified){
  button.dataset.restoreOpenProposal='';
  button.onclick=()=>{if(!sameContext()||!FMZRestoreReview.confirmed(binding,current,epoch,data))return;requestNavigation(()=>{if(sameContext()&&FMZRestoreReview.confirmed(binding,current,epoch,data)){tab='review';render();$('#tab-review')?.focus();}},button);};
  button.focus();return;
 }
 button.dataset.restoreReadAgain='';const buttons=[button],dialog=$('#restore-review-dialog');
 if(dialog){const local=button.cloneNode(true);dialog.querySelector('.actions').append(local);buttons.push(local);}
 const feedback=text=>{message(text,true);const status=$('#restore-review-dialog [data-restore-feedback]');if(status)status.textContent=text;};
 const read=async()=>{
  if(busy||authInFlight||!sameContext()||!FMZRestoreReview.current(binding,current,epoch))return;
  const edits=navigationEdits();
  if(edits.fields.length||edits.meal||edits.pending){feedback(w('input'));edits.fields[0]?.focus();return;}
  busy=true;buttons.forEach(b=>b.disabled=true);let failureEpoch=epoch;
  try{
   message(w('reading'));
   const result=await refresh({restoreReadback:{binding,data,retainInput:true}});checkUiSession(epoch);
   if(result==='access_lost')return;
   if(result!==false&&FMZRestoreReview.confirmed(binding,current,epoch,data)){showRestoreReadback(binding,data,true);return;}
   if(sameContext())feedback(FMZRestoreUI.words.unverified[language]);
  }catch(e){failureEpoch=uiFailureEpoch(e,epoch);if(failureEpoch===epoch&&sameContext())feedback(FMZRestoreUI.words.unverified[language]);}
  finally{if(failureEpoch!==null&&failureEpoch===uiSessionEpoch())busy=false;if(sameContext())buttons.forEach(b=>b.disabled=false);}
 };
 buttons.forEach(b=>b.onclick=read);
}
function trainingEditor(){return trainingEditController||(trainingEditController=FMZTrainingEditUI.create({document,view:()=>current,epoch:uiSessionEpoch,language:()=>language,busy:()=>busy||authInFlight,pending:()=>pendingRequest,dirtyFields:()=>navigationEdits().fields,message,submit:submitRequest}));}
function planEditor(s){if(s.route!=='B'||!s.pair)return '';const p=s.review?.target||s.active;
return `<h2>${t('planned')}</h2>${p.training.sessions.map((w,si)=>w.exercises.map((e,ei)=>`<form class="record" data-exercise="${si}:${ei}"><h3>${esc(label(w.day))} · ${esc(label(exerciseName(e)))}</h3><p class="small">${esc(e.rule)} v${e.ruleVersion}</p><div class="fields">${num('sets',e.sets,'min="1" step="1"')}${num('reps',e.reps,'min="1" step="1"')}${num('rest',e.rest,'min="0" step="1"')}<button>${t('review')}</button></div></form>`).join('')).join('')}${p.nutrition.meals.map((m,mi)=>m.items.map((i,ii)=>`<form class="record" data-portion="${mi}:${ii}"><h3>${esc(m.moment)} · ${esc(label(i.name))}</h3><p class="small">${i.bounds.min}–${i.bounds.max} g · ${i.bounds.step} g · ${esc(i.food)} v${i.foodVersion}</p><div class="row">${num('grams',i.grams,`min="${i.bounds.min}" max="${i.bounds.max}" step="${i.bounds.step}"`)}<button>${t('review')}</button></div></form>`).join('')).join('')}`;}
function records(s,kind){const rows=s.records.filter(x=>x.kind===kind);return rows.map((r,i)=>{const group=kind==='training'?r.workout:r.meal,previous=i?rows[i-1]:null,start=!previous||(kind==='training'?previous.workout:previous.meal)!==group;
return `${start?`<h2>${esc(group)} ${esc(r.day||r.moment)}</h2>`:''}<form class="record" data-record="${esc(r.id)}"><h3>${esc(label(r.label))}${kind==='training'?' · '+t('set')+' '+r.index:''}</h3><p class="small">${t('planned')}: ${kind==='training'?`${r.planned.load??t('missing')} ${r.unit}, ${r.planned.reps.min}–${r.planned.reps.max} reps`:`${r.planned.grams} g · ${r.planned.food} v${r.planned.foodVersion}`} · ${t('version')} ${r.planVersion}/${r.revision}</p><div class="${kind==='training'?'fields':'food-fields'}">${kind==='training'?num('load',r.actual.load,'min="0" step="any"')+num('reps',r.actual.reps,'min="0" step="1"')+num('rir',r.actual.rir,'min="0" max="10"')+num('rpe',r.actual.rpe,'min="1" max="10" step="0.5"'):`<label>${t('status')}<select name="state">${[['missing','missing'],['eaten','eaten'],['not_eaten','notEaten']].map(([v,k])=>`<option value="${v}" ${v===r.actual.state?'selected':''}>${t(k)}</option>`).join('')}</select></label>${num('grams',r.actual.grams,'min="0" step="1"')}`}<button type="submit">${t('save')}</button></div></form>${kind==='training'&&(!rows[i+1]||rows[i+1].workout!==group)?button('finish_workout','finish',`data-workout="${esc(group)}"`):''}`;}).join('');}
function navigation(){const tabs=FMZAccountCenter.tabs(current);if(!tabs.includes(tab))tab=tabs[0];$('#tabs').setAttribute('role','tablist');$('#tabs').setAttribute('aria-label',t('navigation'));$('#tabs').innerHTML=tabs.map(k=>`<button type="button" id="tab-${k}" data-tab="${k}" role="tab" aria-controls="content" aria-selected="${k===tab}" tabindex="${k===tab?0:-1}">${esc(t(k))}</button>`).join('');$('#content').setAttribute('role','tabpanel');$('#content').setAttribute('aria-labelledby','tab-'+tab);$('#content').tabIndex=0;}
function navigationEdits(){
 const fields=[...$('#content').querySelectorAll('form input[name],form select[name],form textarea[name]')].filter(el=>{
  if(['submit','button','reset','hidden'].includes(el.type))return false;
  let selected,original;
  if(el.options){const options=[...el.options];selected=options.filter(o=>o.selected).map(o=>o.value);original=options.filter(o=>o.defaultSelected).map(o=>o.value);if(!original.length&&!el.multiple&&options.length)original=[options[0].value];}
  return FMZPanels.navigationFieldChanged({type:el.type,value:el.value,defaultValue:el.defaultValue,checked:el.checked,defaultChecked:el.defaultChecked,disabled:el.disabled,readOnly:el.readOnly,invalid:el.validity?.badInput===true,selected,original});
 });
 const meal=tab==='nutrition'&&['editing','review','invalid','failed','stale'].includes(mealMoment.snapshot()?.phase);
 return {fields,meal,pending:!!pendingRequest};
}
function requestNavigation(proceed,trigger){
 if(busy||authInFlight||$('#navigation-review-dialog'))return false;
 if(!current){proceed();return true;}
 const work=navigationEdits();if(!work.fields.length&&!work.meal&&!work.pending){proceed();return true;}
 const view=current,binding=FMZPanels.navigationBinding(view,uiSessionEpoch(),tab),focus=work.fields[0]||trigger;
 const valid=()=>current===view&&views.includes(view)&&FMZPanels.navigationCurrent(binding,current,uiSessionEpoch(),tab);
 const dialog=document.createElement('dialog');dialog.id='navigation-review-dialog';dialog.setAttribute('aria-labelledby','navigation-review-title');dialog.innerHTML=FMZPanels.navigationDialog(work.fields.length,work.meal,work.pending,language);$('#content').append(dialog);
 const stay=dialog.querySelector('[data-navigation-stay]'),leave=dialog.querySelector('[data-navigation-leave]');let leaving=false;
 dialog.onclose=()=>{dialog.remove();if(!leaving&&valid()&&focus?.isConnected)focus.focus();};stay.onclick=()=>dialog.close();
 leave.onclick=()=>{
  if(leaving||busy||authInFlight||!dialog.isConnected)return;
  if(!valid()){leave.disabled=true;dialog.querySelector('[data-navigation-status]').textContent=FMZPanels.navigationWords.changed[language];return;}
  leaving=true;leave.disabled=true;
  if(work.meal)mealMoment.cancel(); // Only an unsubmitted local choice; never a request/draft deletion.
  dialog.close();proceed();
 };
 dialog.showModal();dialog.querySelector('#navigation-review-title').focus();return false;
}
function openTab(next){if(!FMZAccountCenter.tabs(current).includes(next))return;if(next===tab){$('#tab-'+tab)?.focus();return;}requestNavigation(()=>{tab=next;render();$('#tab-'+tab)?.focus();},$('#tab-'+next));}
function openWorkspace(id,destination,trigger){
 const next=views.find(view=>view.workspace===id);if(!next)return;
 const tabs=FMZAccountCenter.tabs(next),target=tabs.includes(destination)?destination:tabs[0];
 if(next===current&&target===tab)return;
 requestNavigation(()=>{current=next;tab=target;render();$('#tab-'+tab)?.focus();},trigger);
}
function render(){FMZAccountCenter.paintLogin?.(document,language);navigation();$('#boundary').textContent=t('boundary');$('#logout').textContent=t('logout');$('#theme').options[0].text=t('light');$('#theme').options[1].text=t('dark');$('#lang').setAttribute('aria-label',t('language'));$('#theme').setAttribute('aria-label',t('theme'));workspaceOptions();clientFilter.bind(current,uiSessionEpoch());const account=FMZAccountCenter.panel(current,views,tab,language,t,clientFilter.snapshot());if(account!==null){$('#title').textContent=t(tab);$('#status').textContent=current?FMZAccountCenter.workspaceLabel(current,language,t):t('noWorkspaces');$('#content').innerHTML=account;return;}if(!current)return;if(current.capabilities?.registration12)return renderRegistration();const s=current.state;$('#title').textContent=t('today');$('#status').innerHTML=source(s);let html='';
if(tab==='today'){html=`${s.healthLatch?`<p class="warning">${t('safety')}</p>`:''}${s.consent===false?`<p class="warning">${t('consent')}</p>`:''}<div class="summary"><div>${t('training')}<strong>${s.active.training?.sessions?.length||0}</strong></div><div>${t('nutrition')}<strong>${s.active.nutrition?.meals?.length??'—'}</strong></div><div>${t('version')}<strong>${s.active.version}</strong></div></div><h2>${t('planned')}</h2>${planSummary(s.active)}<h2>${t('review')}</h2><p>${s.review?t('pending'):t('none')}</p><p>${esc(reason(s.reason||'none'))}</p><h2>${t('facts')}</h2>${(s.facts||[]).map(f=>`<p>${esc(f.metric)}: ${f.previous.sum}/${f.previous.divisor} → ${f.current.sum}/${f.current.divisor}; Δ ${f.delta.numerator}/${f.delta.divisor} ${esc(f.unit)}</p>`).join('')}<p class="small">${t('note')}</p>`;}
if(tab==='training')html=records(s,'training')+`<h2>${t('history')}</h2>${(s.workoutClosures||[]).map(c=>`<p>${esc(c.id)} · ${esc(c.summary.workout)} · ${c.summary.recorded}/${c.summary.total} · ${t('version')} ${c.plan.version}</p>`).join('')}`;
if(tab==='nutrition'){const f=s.foodSummary;html=`<p>${f.recorded}/${f.total} ${t('recorded')}</p><p>${t('partial')}</p><p>${t('total')}: ${f.totals?Object.entries(f.totals).map(([k,v])=>`${esc(k)} ${v/1000} ${k==='energy'?'kcal':'g'}`).join(' · '):t('missing')}</p>${f.delta?`<p>Δ ${Object.entries(f.delta).map(([k,v])=>esc(k)+' '+v/1000).join(' · ')}</p>`:''}${records(s,'nutrition')}${button('finish_day','finishday')}`;}
if(tab==='recovery')html=`<p>${t('checkin')}: ${esc(s.active.cadence.at)} · ${esc(cadenceWord(s.active.cadence.option))}</p><p>${FMZPanels.recoveryWords.intro[language]}</p>${FMZPanels.recoveryFacts(current,language)}${s.recovery.rows.map(r=>FMZPanels.recoveryForm(r,current,language)).join('')}${FMZPanels.checkinPanel(current,language)}${FMZPanels.checkinTimeForm(current,language)}<div class="actions">${button('health','health','data-value="current"')}${button('health','resolved','data-value="reported_resolved"')}</div>`;
if(tab==='intake'){const i=s.pair?.training.fixture.intake;html=s.route==='B'?`<form id="intake-form"><div class="form-grid"><label>${t('goal')}<select name="goal">${['fitness','strength','muscle'].map(v=>`<option ${v===i.goal?'selected':''}>${v}</option>`).join('')}</select></label><label>${t('experience')}<select name="experience">${['beginner','experienced'].map(v=>`<option ${v===i.experience?'selected':''}>${v}</option>`).join('')}</select></label>${num('minutes',i.minutes,'min="0"')}<label>${t('days')}<input name="days" value="${esc(i.days.join(','))}"></label></div><button type="submit">${t('save')}</button></form><div class="actions">${button('build','build')}</div>`:`<p>Route A: ${t('reason')} · trainer</p>`;html+=`<div class="actions">${button('revoke','revoke')}</div>`;}
if(tab==='review'){const p=s.review;html=p?`<p>${t('pending')}</p><p>${t('reason')}: ${esc(t(p.kind))}</p><details><summary>${t('reason')}</summary><pre>${esc(JSON.stringify(p.rule||{},null,2))}</pre></details><div class="compare"><div><h2>${t('planned')}</h2>${planSummary(s.active)}</div><div><h2>${t('new')}</h2>${planSummary(p.target)}</div></div><p>${t('confirm')}: ${p.member?'✓':'—'} · ${s.route==='A'?t('approve')+': '+(p.trainer?'✓':'—'):''}</p><div class="actions">${current.role==='member'?button('confirm','confirm')+button('apply','apply')+button('reject','reject'):current.role==='trainer'?button('approve','approve')+button('block','block'):''}</div>`:`<p>${t('none')}</p><p>${esc(reason(s.reason||'none'))}</p>`;}
if(tab==='history')html=s.history.map(p=>`<article><h2>${t('version')} ${p.version}</h2><p class="small">${esc(planKind(p.kind))}</p>${planSummary(p)}${p.version!==s.active.version?button('restore','restore',`data-version="${p.version}"`):''}</article>`).join('');
if(tab==='training')html+=`<h2>${t('facts')}</h2>`+(s.reflections||[]).map(reflection).join('');
if(tab==='review')html+=planEditor(s);
if(current.role==='member')html=FMZPanels.panel(s,current,tab,{esc,t,label,num,language,views,weight})??html;
if(tab==='nutrition')html='<div id="meal-moment-host">'+FMZPanels.momentPanel(mealMoment.bind(current,uiSessionEpoch()),language)+'</div>'+html;
if(tab==='today'&&current.role==='member')html=FMZPanels.noticeList(current,language)+FMZReminderUI.today(current,language)+html;
if(tab==='recovery'&&current.role==='member')html+=FMZReminderUI.settings(current,language);
if(tab==='today'&&current.role==='member')html+=`<h2>${extraWords.compare[language]}</h2><p>${extraWords.comparisonNote[language]}</p><button data-compare>${extraWords.compare[language]}</button>`;
if(tab==='recovery'&&current.planning?.status==='planned')html+=`<p>${esc(current.planning.occurrence.date)} ${esc(current.planning.occurrence.at)} ${esc(current.planning.occurrence.zone)} · ${t('version')} ${current.planning.occurrence.source_version}</p>`;
html=`<details><summary>${extraWords.guide[language]} ${guide+1}/${guideSteps.length}</summary><p>${guideSteps[guide][language]}</p><div class="row"><button data-guide="-1" ${guide===0?'disabled':''}>${extraWords.previous[language]}</button><button data-guide="1" ${guide===guideSteps.length-1?'disabled':''}>${extraWords.next[language]}</button></div></details>`+html;
$('#content').innerHTML=html;$('#title').textContent=t(tab);const rf=$('[data-reminder-form]');if(rf)reminderEditor().bind(rf);}

function paintMealMoment(focus){
 const host=$('#meal-moment-host');if(tab!=='nutrition'||!host)return;
 host.innerHTML=FMZPanels.momentPanel(mealMoment.bind(current,uiSessionEpoch()),language);
 const target=focus==='choice'?host.querySelector('#meal-moment-choice'):host.querySelector('#meal-moment-title');
 target?.focus();
}
$('#content').addEventListener('change',e=>{
 if(e.target.id!=='meal-moment-choice'||!e.target.isConnected||tab!=='nutrition'||busy||authInFlight||pendingRequest)return;
 mealMoment.bind(current,uiSessionEpoch());if(mealMoment.change(e.target.value))paintMealMoment('choice');
});
async function handleMealMoment(button){
 if(!button?.isConnected||tab!=='nutrition'||button.closest('#meal-moment-host')!==$('#meal-moment-host')||busy||authInFlight)return;
 const action=button.dataset.mealMoment;mealMoment.bind(current,uiSessionEpoch());
 if(action==='refresh'){const epoch=uiSessionEpoch();try{await globalThis.FMZCheckConnection();}catch(e){if(uiFailureEpoch(e,epoch)!==null)error(e);}return;}
 if(pendingRequest)return;
 if(action==='begin')mealMoment.begin();
 else if(action==='check')mealMoment.check();
 else if(action==='back')mealMoment.change(mealMoment.snapshot()?.value);
 else if(action==='cancel')mealMoment.cancel();
 else if(action==='send'){
  const token=mealMoment.send();if(!token)return paintMealMoment();
  paintMealMoment();const outcome=await act(token.request.action,token.request.data);mealMoment.bind(current,uiSessionEpoch());
  if(mealMoment.finish(token,outcome))paintMealMoment();return;
 }
 paintMealMoment(['begin','back'].includes(action)?'choice':undefined);
}
$('#content').addEventListener('click',e=>{const reminder=e.target.closest('[data-reminder-seen]');if(reminder){reminderEditor().openSeen(reminder);return;}const button=e.target.closest('[data-meal-moment]');if(button)void handleMealMoment(button);});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-compare'))act('compare_window',{bundle:current.state.comparisonExample});if(b.dataset.guide){guide=Math.max(0,Math.min(guideSteps.length-1,guide+Number(b.dataset.guide)));render();}});
async function openNoticeReview(trigger){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),id=trigger?.dataset.notice;
 if(!trigger?.isConnected||busy||authInFlight||!views.includes(view)||$('#notice-review-dialog'))return;
 const binding=P.noticeBinding(view,id,epoch);if(!binding)return;
 const dialog=document.createElement('dialog');dialog.id='notice-review-dialog';dialog.setAttribute('aria-labelledby','notice-review-title');dialog.innerHTML=P.noticeDialog(view,id,language);$('#content').append(dialog);
 const mark=dialog.querySelector('[data-notice-mark]'),close=dialog.querySelector('[data-notice-close]'),feedback=dialog.querySelector('[data-notice-feedback]'),host=dialog.querySelector('[data-notice-target]');
 const w=k=>P.noticeWords[k][language],valid=()=>dialog.isConnected&&current===view&&views.includes(view)&&P.noticeCurrent(binding,current,uiSessionEpoch());let inFlight=false;
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()&&trigger.isConnected)trigger.focus();};close.onclick=()=>{if(!inFlight)dialog.close();};
 dialog.showModal();dialog.querySelector('#notice-review-title').focus();
 const target=await P.noticeTarget(view,id);if(!valid())return;
 host.innerHTML=target==='facts'?P.noticeFacts(view,language):target==='review'?`<button type="button" data-notice-proposal>${w('proposal')}</button>`:`<p>${w('historical')}</p>`;
 const proposal=host.querySelector('[data-notice-proposal]');if(proposal)proposal.onclick=()=>{if(!valid()||busy||authInFlight)return;dialog.close();requestNavigation(()=>{if(current===view&&views.includes(view)&&P.noticeCurrent(binding,current,uiSessionEpoch())){tab='review';render();$('#tab-review')?.focus();}},trigger);};
 const n=P.noticeRows(view).find(n=>n.id===id);
 mark.hidden=n.status!=='pending'||!target;mark.disabled=mark.hidden||!!pendingRequest;
 if(pendingRequest)feedback.textContent=w('pendingRequest');
 mark.onclick=async()=>{
  if(inFlight||busy||authInFlight||mark.disabled||!valid())return;
  if(pendingRequest){mark.disabled=true;feedback.textContent=w('pendingRequest');return;}
  // Expiry/source can change while a dialog is open. Check again before dispatch.
  inFlight=true;mark.disabled=true;const latest=await P.noticeTarget(view,id);
  if(!valid()){inFlight=false;return;}
  if(!latest){inFlight=false;feedback.textContent=w('changed');return;}
  if(busy||authInFlight||pendingRequest){inFlight=false;feedback.textContent=w('pendingRequest');return;}
  close.disabled=true;feedback.textContent=w('sending');let outcome;
  try{outcome=await act('notice_seen',{id});}catch(_){outcome='uncertain';}
  finally{inFlight=false;if(dialog.isConnected)close.disabled=false;}
  if(!valid())return;
  feedback.textContent=w(outcome==='uncertain'?'pendingRequest':outcome==='unverified'||outcome==='committed_unread'?'unverified':'failed');
  // No hidden retry or optimistic status; close and read again after rejection.
 };
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-notice]');if(b)void openNoticeReview(b);});
function renderRegistration(){
 const s=current.state;$('#title').textContent=t('training');$('#boundary').textContent=t('boundary');$('#logout').textContent=t('logout');
 $('#status').textContent='6E-12 · '+t('version')+' '+current.version;
 workspaceOptions();
 const latest=s.registrations.at(-1),draft=s.draft;
 $('#content').innerHTML=`<h2>${t('original')}</h2><p>${t('note')}</p><form data-registration12>${draft.sets.map((row,i)=>{
 const planned=s.snapshot.exercises.find(e=>e.exercise_id===row.exercise_id).sets.find(e=>e.index===row.set_index),actual=latest?.sets.find(e=>e.id===row.id);
 return `<article><h3>${esc(({ 'syn-squat':['Squat','Squat','Kniebeuge'],'syn-row':['Roeien','Row','Rudern'],'syn-press':['Drukken','Press','Drücken'] })[row.exercise_id]?.[language]||row.exercise_id)} · ${t('set')} ${row.set_index}</h3><p>${t('planned')}: ${planned.load.value} ${esc(planned.load.unit)} · ${planned.reps.min}–${planned.reps.max} reps</p><p>${t('recorded')}: ${actual?`${actual.load.value??t('missing')} ${esc(actual.load.unit)} · ${actual.reps??t('missing')} reps`:t('missing')}</p><div class="fields">${num('load'+i,actual?.load.value??null,'min="0" step="any"')}${num('reps'+i,actual?.reps??null,'min="0" step="1"')}${num('rir'+i,actual?.rir??null,'min="0" max="10"')}${num('rpe'+i,actual?.rpe??null,'min="1" max="10" step="0.5"')}</div><label><input type="checkbox" name="done${i}" ${actual?.completed?'checked':''}>${t('recorded')}</label></article>`;
 }).join('')}<button ${s.consent?'':'disabled'}>${t('save')}</button></form>${FMZPanels.historyIndex(current,language)}${s.consent?button('revoke','revoke'):`<p>${t('consent')}</p>`}`;
 bindRegistrationHistory(current,$('#registration-history-dialog'));
 for(const [i,row] of draft.sets.entries()){
  const plan=s.snapshot.exercises.find(e=>e.exercise_id===row.exercise_id).sets.find(e=>e.index===row.set_index);
  const article=$('[name=load'+i+']').closest('article'),paragraph=document.createElement('p');
  paragraph.className='small';paragraph.dataset.weightDisplay='';paragraph.textContent=t('planned')+': '+weight(plan.load.value,plan.load.unit);article.prepend(paragraph);
  const inputLabel=$('[name=load'+i+']').closest('label');inputLabel.firstChild.textContent=t('load')+' ('+row.load.unit+')';
 }
 if(current.capabilities.journey12){
  const phase=s.session12,form=$('[data-registration12]');
  for(const el of form.elements)el.disabled=!s.consent||phase.status!=='started';
  const banner=document.createElement('section');banner.innerHTML=`<p>${t('historicalNote')}</p><p>${t(phase.status)}</p>${s.consent?(phase.status==='started'?button('finish12','finish12'):button('start12','start12')):''}`;$('#content').prepend(banner);
  const facts=document.createElement('section');facts.innerHTML=`<h2>${t('facts')}</h2>${phase.closures.map(c=>`<p>${t('version')} ${c.registration_revision}: ${c.completed}/${c.total} ${t('recorded')} · ${c.completed<c.total?t('partialWorkout'):t('finished')}</p>`).join('')}`;$('#content').append(facts);
 }
 // Read-only shortcuts remain usable when consent or workout phase disables
 // entry controls. Open the existing history dialog without rendering the form.
 const historyExercises=new Set();
 for(const [i,row] of draft.sets.entries())if(!historyExercises.has(row.exercise_id)){
  historyExercises.add(row.exercise_id);
  $('[name=load'+i+']').closest('article').insertAdjacentHTML('beforeend',FMZPanels.historyExerciseButton(current,row.exercise_id,language));
 }
}
const registrationHistoryContexts=new WeakMap();
function bindRegistrationHistory(view,dialog){
 if(!dialog)return;
 // Technical binding to the rendered response, not an authorization decision.
 // Auth actor/workspace UUIDs differ from frozen domain subject/workspace IDs.
 const epoch=uiSessionEpoch(),actor=view.actor,workspace=view.workspace,state=view.state,source=JSON.stringify(state);
 registrationHistoryContexts.set(dialog,()=>current===view&&views.includes(view)&&epoch===uiSessionEpoch()&&dialog.isConnected&&view.role==='member'&&view.capabilities?.registration12===true&&typeof actor==='string'&&actor.length>0&&typeof workspace==='string'&&workspace.length>0&&view.actor===actor&&view.workspace===workspace&&view.state===state&&JSON.stringify(state)===source);
}
function openRegistrationHistory(button){
 const view=current,dialog=$('#registration-history-dialog'),valid=registrationHistoryContexts.get(dialog);
 if(!button?.isConnected||!dialog?.isConnected||dialog.open||!valid||!valid())return;
 let revision=button.dataset.historyRevision===undefined?Math.max(...(FMZPanels.historyRows(view)||[]).map(r=>r.revision)):Number(button.dataset.historyRevision),exercise=button.dataset.historyExercise??null;
 dialog.innerHTML=FMZPanels.historyDialog(view,revision,language,exercise);
 const paint=value=>{
  if(!valid()){if(dialog.open)dialog.close();dialog.replaceChildren();return;}
  const detail=FMZPanels.historyDetail(view,value,language,exercise);
  dialog.querySelector('[data-history-body]').innerHTML=detail.html;
  dialog.querySelector('[data-history-status]').textContent=detail.ok?t('historyVersion')+' '+value:t('historyUnavailable');
 };
 dialog.querySelector('[data-history-close]').onclick=()=>dialog.close();
 dialog.querySelector('#history-revision-select').onchange=e=>{revision=Number(e.target.value);paint(revision);};
 dialog.querySelector('#history-exercise-select').onchange=e=>{exercise=e.target.value||null;paint(revision);};
 dialog.onclose=()=>{dialog.replaceChildren();if(valid()&&button.isConnected)button.focus();};
 paint(revision);dialog.showModal();dialog.querySelector('#registration-history-title').focus();
}
$('#content').addEventListener('click',e=>{const b=e.target.closest('[data-history-revision],[data-history-exercise]');if(b)openRegistrationHistory(b);});

document.addEventListener('submit',e=>{if(!e.target.hasAttribute('data-registration12'))return;e.preventDefault();const values=Object.fromEntries(new FormData(e.target)),input=structuredClone(current.state.draft);
 input.sets.forEach((r,i)=>{r.load.value=values['load'+i]===''?null:Number(values['load'+i]);for(const k of ['reps','rir','rpe'])r[k]=values[k+i]===''?null:Number(values[k+i]);r.completed=values['done'+i]==='on';});act('register12',{input});});
$('#lang').onchange=e=>{
 const next=Number(e.target.value);e.target.value=String(language);if(!Number.isInteger(next)||next<0||next>2||next===language)return;
 requestNavigation(()=>{language=next;$('#lang').value=String(next);document.documentElement.lang=['nl','en','de'][language];$('#boundary').textContent=t('boundary');$('#login h1').textContent=t('login');$('#login button').textContent=t('login');render();$('#lang').dispatchEvent(new Event('change'));},e.target);
};$('#theme').onchange=e=>document.body.dataset.theme=e.target.value;$('#workspace').onchange=e=>{const next=e.target.value;if(current)e.target.value=current.workspace;openWorkspace(next,tab,e.target);};
$('#login').onsubmit=async e=>{
 e.preventDefault();if(authInFlight||busy)return;
 const data=Object.fromEntries(new FormData(e.target));authInFlight=true;busy=true;paintAuthFormPending();clientFilter.clear();mealMoment.clear();
 let epoch=uiSessionEpoch(),settledEpoch=epoch;
 try{
  // The queue wrapper changes the generation synchronously for authentication.
  const request=api('login',data);epoch=uiSessionEpoch();settledEpoch=epoch;busy=true;
  await request;checkUiSession(epoch);e.target.reset();await refresh();checkUiSession(epoch);message('');
 }catch(err){settledEpoch=uiFailureEpoch(err,epoch);if(settledEpoch!==null){error(err);
  // A refused login locks the session and resets the form; give back only the e-mail this person just typed.
  const email=Array.from(e.target.elements||[]).find(el=>el.name==='email');if(email&&!email.value&&typeof data.email==='string')email.value=data.email;}}
 finally{authInFlight=false;if(settledEpoch!==null&&settledEpoch===uiSessionEpoch())busy=false;paintAuthFormPending();}
};
$('#logout').onclick=async()=>{
 if(authInFlight||busy)return;authInFlight=true;busy=true;paintAuthFormPending();clientFilter.clear();mealMoment.clear();
 let epoch=uiSessionEpoch(),settledEpoch=epoch;
 try{
  const request=api('logout',{});epoch=uiSessionEpoch();settledEpoch=epoch;busy=true;
  await request;checkUiSession(epoch);current=null;views=[];csrf='';pendingRequest=null;tab='today';for(const id of ['content','tabs','status','workspace'])$('#'+id).replaceChildren();$('#app').hidden=true;$('#logout').hidden=true;$('#login').hidden=false;$('#login').reset();message('');
 }catch(err){settledEpoch=uiFailureEpoch(err,epoch);if(settledEpoch!==null)error(err);}
 finally{authInFlight=false;if(settledEpoch!==null&&settledEpoch===uiSessionEpoch())busy=false;paintAuthFormPending();}
};
function workoutFinishInputs(view){
 const form=$('[data-registration12]');if(!form||!Array.isArray(view?.state?.draft?.sets))return null;
 return view.state.draft.sets.map((row,i)=>{const values={id:row.id};for(const k of ['load','reps','rir','rpe']){const el=form.querySelector(`[name="${k}${i}"]`);values[k]=!el||!el.validity.valid?NaN:el.value===''?null:Number(el.value);}const done=form.querySelector(`[name="done${i}"]`);values.done=done?done.checked:null;return values;});
}
function openWorkoutFinish(trigger){
 const P=FMZPanels,view=current;
 if(!trigger?.isConnected||busy||authInFlight||!views.includes(view)||view?.role!=='member'||view.capabilities?.journey12!==true||view.capabilities?.registration12!==true||view.capabilities?.full_day21!==false||$('#workout-finish-dialog'))return;
 const epoch=uiSessionEpoch(),binding=P.finishBinding(view,epoch),text=k=>P.finishWords[k][language],source=P.finishSource(view),dirty=!P.finishInputsMatch(source,workoutFinishInputs(view));
 const dialog=document.createElement('dialog');dialog.id='workout-finish-dialog';dialog.setAttribute('aria-labelledby','workout-finish-title');dialog.innerHTML=P.finishDialog(view,language,dirty);$('#content').append(dialog);
 const back=dialog.querySelector('[data-finish-back]'),confirm=dialog.querySelector('[data-finish-confirm]'),status=dialog.querySelector('[data-finish-status]');let inFlight=false;
 const sameAccount=()=>P.finishCurrent(binding,current,uiSessionEpoch())&&views.includes(current);
 const show=k=>{if(dialog.isConnected&&sameAccount())status.textContent=text(k);};
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(sameAccount()&&current===view&&trigger.isConnected)trigger.focus();};back.onclick=()=>{if(!inFlight)dialog.close();};
 if(pendingRequest){confirm.disabled=true;show('uncertain');}
 confirm.onclick=async()=>{
  if(inFlight||busy||authInFlight||pendingRequest||confirm.disabled||!dialog.isConnected)return;
  if(current!==view||!P.finishDispatch(binding,current,uiSessionEpoch())){confirm.disabled=true;show('changed');return;}
  if(!P.finishInputsMatch(source,workoutFinishInputs(view))){confirm.disabled=true;show('dirty');return;}
  inFlight=true;confirm.disabled=true;back.disabled=true;show('sending');let outcome;
  try{outcome=await act('finish12');}catch(_){outcome='uncertain';}finally{inFlight=false;if(dialog.isConnected)back.disabled=false;}
  if(!sameAccount())return;
  if(outcome==='confirmed'){
   const confirmedView=current,verified=await P.finishConfirmed(binding,confirmedView,uiSessionEpoch());
   if(!sameAccount()||current!==confirmedView)return;
   if(verified){if(dialog.isConnected)dialog.close();message(text('confirmed'));return;}
  }
  const reason=['rejected','uncertain','committed_unread'].includes(outcome)?outcome:'changed';show(reason);
  if(dialog.isConnected){back.textContent=text('close');confirm.disabled=reason!=='rejected'||pendingRequest||current!==view||!P.finishDispatch(binding,current,uiSessionEpoch());}
 };
 dialog.showModal();dialog.querySelector('#workout-finish-title').focus();return dialog;
}
function updateNutritionBounds(form){
 const input=form?.querySelector('[name=grams]'),food=form?.querySelector('[name=food]');if(!input||!food||!form.isConnected)return;
 const [meal,item]=form.dataset.portion.split(':').map(Number),b=FMZPanels.nutritionPlanBinding(current,meal,item,uiSessionEpoch()),choice=b?.choices.find(f=>f.id===food.value),status=form.querySelector('[data-nutrition-plan-bounds]'),w=k=>FMZPanels.nutritionPlanWords[k][language];
 input.setCustomValidity(choice?'':w('unavailable'));
 if(choice){for(const k of ['min','max','step'])input[k]=String(choice.bounds[k]);if(status)status.textContent=`${w('bounds')}: ${choice.bounds.min}–${choice.bounds.max} g · ${w('step')} ${choice.bounds.step} g`;}
 else if(status)status.textContent=w('unavailable');
}
function openNutritionPlanReview(form){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),w=k=>P.nutritionPlanWords[k][language],input=form?.querySelector('[name=grams]'),select=form?.querySelector('[name=food]');
 if(!form?.isConnected||!input||!views.includes(view)||busy||authInFlight||$('#nutrition-plan-review-dialog'))return;
 const [meal,item]=form.dataset.portion.split(':').map(Number),binding=P.nutritionPlanBinding(view,meal,item,epoch),raw=input.value,food=select?.value||binding?.row.food,data=P.nutritionPlanInput(binding,food,raw);
 if(!binding){message(w('unavailable'),true);return;}
 if(!data||input.validity?.badInput){message(w('invalid'),true);input.focus();return;}
 if(data.value.food===binding.row.food&&data.value.grams===binding.row.grams){message(w('unchanged'));input.focus();return;}
 const edits=()=>navigationEdits().fields.filter(el=>el.form!==form),other=edits(),values=()=>JSON.stringify(other.map(el=>[el.value,el.checked])),otherRaw=values();
 const dialog=document.createElement('dialog');dialog.id='nutrition-plan-review-dialog';dialog.setAttribute('aria-labelledby','nutrition-plan-review-title');dialog.innerHTML=P.nutritionPlanDialog(binding,data,language);$('#content').append(dialog);
 if(other.length){const warning=document.createElement('section');warning.innerHTML=`<p>${w('otherEdits')} (${other.length})</p><label class="check"><input type="checkbox" data-nutrition-plan-discard> ${w('discard')}</label>`;dialog.querySelector('[data-nutrition-plan-feedback]').before(warning);}
 const send=dialog.querySelector('[data-nutrition-plan-send]'),cancel=dialog.querySelector('[data-nutrition-plan-cancel]'),status=dialog.querySelector('[data-nutrition-plan-feedback]'),discard=other.length?dialog.querySelector('[data-nutrition-plan-discard]'):null;let inFlight=false;
 if(discard){send.disabled=true;discard.onchange=()=>{send.disabled=!discard.checked||!!pendingRequest;};}
 const valid=()=>dialog.isConnected&&form.isConnected&&current===view&&views.includes(view)&&input.value===raw&&(select?.value||binding.row.food)===food&&P.nutritionPlanCurrent(binding,current,uiSessionEpoch())&&other.every(el=>el.isConnected)&&values()===otherRaw&&edits().length===other.length&&edits().every((el,i)=>el===other[i]);
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()&&input.isConnected)input.focus();};cancel.onclick=()=>{if(!inFlight)dialog.close();};
 if(pendingRequest){send.disabled=true;status.textContent=w('pendingRequest');}
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected||discard&&!discard.checked)return;
  if(!valid()){send.disabled=true;status.textContent=w('changed');return;}
  if(pendingRequest){send.disabled=true;status.textContent=w('pendingRequest');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;status.textContent=w('sending');
  try{await act('edit',data);}catch(_){ }
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(!valid())return;status.textContent=w(pendingRequest?'pendingRequest':'unverified');
 };
 dialog.showModal();dialog.querySelector('#nutrition-plan-review-title').focus();return dialog;
}
function openCheckinTimeReview(form,trigger=null,retryPayload=null){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),binding=P.checkinTimeBinding(view,epoch),input=form?.querySelector('[name=at]'),w=k=>P.checkinTimeWords[k][language];
 if(!form?.isConnected||!input||!views.includes(view)||busy||authInFlight||$('#checkin-time-review-dialog'))return;
 const value=input.value,data=P.checkinTimeInput(binding,value),edits=()=>navigationEdits().fields.filter(el=>el.form!==form),first=edits()[0]||input;
 const retry=()=>!!retryPayload&&pendingRequest===retryPayload&&retryPayload.request?.action==='edit'&&retryPayload.workspace===binding?.workspace&&retryPayload.version===binding?.version&&JSON.stringify(retryPayload.request.data)===JSON.stringify(data);
 const dirty=()=>edits().length>0||navigationEdits().meal;
 const problem=!binding||!data?'unavailable':pendingRequest&&!retry()?'pending':dirty()?'dirty':binding.target.cadence?.at===value&&binding.target.cadence?.option===binding.option?'unchanged':null;
 const dialog=document.createElement('dialog');dialog.id='checkin-time-review-dialog';dialog.setAttribute('aria-labelledby','checkin-time-review-title');dialog.innerHTML=P.checkinTimeDialog(binding,data,language,problem);$('#content').append(dialog);
 const send=dialog.querySelector('[data-checkin-time-send]'),cancel=dialog.querySelector('[data-checkin-time-cancel]'),feedback=dialog.querySelector('[data-checkin-time-feedback]');let inFlight=false;
 send.disabled=!!problem;
 const same=()=>dialog.isConnected&&current===view&&views.includes(view)&&epoch===uiSessionEpoch();
 const valid=()=>same()&&form.isConnected&&input.value===value&&P.checkinTimeCurrent(binding,current,epoch);
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
 dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()){if(first.isConnected)first.focus();else if(trigger?.isConnected)trigger.focus();}};
 cancel.onclick=()=>{if(!inFlight)dialog.close();};
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected)return;
  if(!valid()){send.disabled=true;feedback.textContent=w('changed');return;}
  if(dirty()){send.disabled=true;feedback.textContent=w('dirty');return;}
  if(pendingRequest&&!retry()){send.disabled=true;feedback.textContent=w('pending');return;}
  if(retryPayload&&!retry()){send.disabled=true;feedback.textContent=w('changed');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;feedback.textContent=w('sending');
  try{if(retryPayload)await submitRequest(retryPayload);else await act('edit',data);}catch(_){ }
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(same())feedback.textContent=w(pendingRequest?'pending':'unverified');
 };
 dialog.showModal();dialog.querySelector('#checkin-time-review-title').focus();return dialog;
}
function preferencesFormValue(form){
 if(!form?.isConnected)return null;
 return FMZPanels.preferencesInput(Object.fromEntries(['language','theme','units'].map(k=>[k,form.querySelector(`[name="${k}"]`)?.value])));
}
function openPreferencesReview(form,trigger=null,retryPayload=null){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),binding=P.preferencesBinding(view,epoch),value=preferencesFormValue(form),w=k=>P.preferencesWords[k][language];
 if(!form?.isConnected||!views.includes(view)||busy||authInFlight||$('#preferences-review-dialog'))return;
 const initial=JSON.stringify(value),edits=navigationEdits(),first=edits.fields.find(el=>el.form===form)||form.querySelector('select'),other=()=>{const work=navigationEdits();return work.fields.some(el=>el.form!==form)||work.meal;};
 const retry=()=>!!retryPayload&&pendingRequest===retryPayload&&retryPayload.request?.action==='preferences'&&retryPayload.workspace===binding?.workspace&&retryPayload.version===binding?.version&&JSON.stringify(P.preferencesInput(retryPayload.request.data))===initial;
 const problem=!binding||!value?'unavailable':pendingRequest&&!retry()?'pending':other()?'dirty':JSON.stringify(binding.preferences)===initial?'unchanged':null;
 const dialog=document.createElement('dialog');dialog.id='preferences-review-dialog';dialog.setAttribute('aria-labelledby','preferences-review-title');dialog.innerHTML=P.preferencesDialog(binding,value,language,problem);$('#content').append(dialog);
 const send=dialog.querySelector('[data-preferences-confirm]'),cancel=dialog.querySelector('[data-preferences-cancel]'),status=dialog.querySelector('[data-preferences-feedback]');let inFlight=false;
 send.disabled=!!problem;
 const same=()=>dialog.isConnected&&current===view&&views.includes(view)&&epoch===uiSessionEpoch();
 const valid=()=>same()&&P.preferencesCurrent(binding,current,epoch)&&form.isConnected&&JSON.stringify(preferencesFormValue(form))===initial;
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
 dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()){if(first?.isConnected)first.focus();else if(trigger?.isConnected)trigger.focus();}};
 cancel.onclick=()=>{if(!inFlight)dialog.close();};
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected)return;
  if(!valid()){send.disabled=true;status.textContent=w('changed');return;}
  if(other()){send.disabled=true;status.textContent=w('dirty');return;}
  if(pendingRequest&&!retry()){send.disabled=true;status.textContent=w('pending');return;}
  if(retryPayload&&!retry()){send.disabled=true;status.textContent=w('changed');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;status.textContent=w('sending');
  try{if(retryPayload)await submitRequest(retryPayload);else await act('preferences',value);}catch(_){ }
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  // A validated refresh replaces this dialog. Failed reads leave the original
  // form intact; only an explicit reopening can dispatch another attempt.
  if(same())status.textContent=w(pendingRequest?'pending':'unverified');
 };
 dialog.showModal();dialog.querySelector('#preferences-review-title').focus();return dialog;
}
function openCheckinComplete(trigger,retryPayload=null){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),binding=P.checkinBinding(view,epoch),w=k=>P.checkinWords[k][language],edits=navigationEdits();
 if(!trigger?.isConnected||!views.includes(view)||busy||authInFlight||$('#checkin-complete-dialog'))return;
 const first=edits.fields[0],dirty=edits.fields.length>0||edits.meal,dialog=document.createElement('dialog');
 dialog.id='checkin-complete-dialog';dialog.setAttribute('aria-labelledby','checkin-complete-title');dialog.innerHTML=P.checkinDialog(binding,language,dirty);$('#content').append(dialog);
 const send=dialog.querySelector('[data-checkin-confirm]'),cancel=dialog.querySelector('[data-checkin-cancel]'),status=dialog.querySelector('[data-checkin-feedback]');let inFlight=false;
 const same=()=>dialog.isConnected&&current===view&&views.includes(view)&&epoch===uiSessionEpoch();
 const valid=()=>same()&&P.checkinCurrent(binding,current,epoch)&&!binding.done;
 const retry=()=>retryPayload&&pendingRequest===retryPayload&&retryPayload.request?.action==='complete'&&retryPayload.workspace===binding?.workspace&&retryPayload.version===binding?.version;
 send.disabled=dirty||!binding||binding.done||!!pendingRequest&&!retry();
 if(pendingRequest&&!retry())status.textContent=w('pending');
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
 dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()){if(first?.isConnected)first.focus();else if(trigger.isConnected)trigger.focus();}};
 cancel.onclick=()=>{if(!inFlight)dialog.close();};
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected)return;
  if(!valid()){send.disabled=true;status.textContent=w('changed');return;}
  const now=navigationEdits();if(now.fields.length||now.meal){send.disabled=true;status.textContent=w('dirty');return;}
  if(pendingRequest&&!retry()){send.disabled=true;status.textContent=w('pending');return;}
  if(retryPayload&&!retry()){send.disabled=true;status.textContent=w('changed');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;status.textContent=w('sending');
  try{if(retryPayload)await submitRequest(retryPayload);else await act('complete');}catch(_){ }
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(!same())return;status.textContent=w(pendingRequest?'pending':'unverified');
 };
 dialog.showModal();dialog.querySelector('#checkin-complete-title').focus();return dialog;
}
function openRecoveryReview(form){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),w=k=>P.recoveryWords[k][language],input=form?.querySelector('[name=value]');
 if(!form?.isConnected||!input||!views.includes(view)||busy||authInFlight||$('#recovery-review-dialog'))return;
 const binding=P.recoveryBinding(view,form.dataset.recovery,epoch),raw=input.value,data=P.recoveryInput(binding,raw);
 if(!binding){message(w('unavailable'),true);return;}
 if(!data||input.validity?.badInput){message(w('invalid'),true);input.focus();return;}
 if(data.value===binding.row.value){message(w('unchanged'));input.focus();return;}
 const edits=()=>navigationEdits().fields.filter(el=>el.form!==form),other=edits(),values=()=>JSON.stringify(other.map(el=>[el.value,el.checked]));const otherRaw=values();
 const dialog=document.createElement('dialog');dialog.id='recovery-review-dialog';dialog.setAttribute('aria-labelledby','recovery-review-title');dialog.innerHTML=P.recoveryDialog(binding,data,language);$('#content').append(dialog);
 if(other.length){const warning=document.createElement('section');warning.innerHTML=`<p>${w('otherEdits')} (${other.length})</p><label class="check"><input type="checkbox" data-recovery-discard> ${w('discardOthers')}</label>`;dialog.querySelector('[data-recovery-feedback]').before(warning);}
 const send=dialog.querySelector('[data-recovery-send]'),cancel=dialog.querySelector('[data-recovery-cancel]'),status=dialog.querySelector('[data-recovery-feedback]');let inFlight=false;
 const discard=other.length?dialog.querySelector('[data-recovery-discard]'):null;if(discard){send.disabled=true;discard.onchange=()=>{send.disabled=!discard.checked||!!pendingRequest;};}
 const sameEdits=()=>{const live=edits();return live.length===other.length&&live.every((el,i)=>el===other[i]);};
 const valid=()=>dialog.isConnected&&form.isConnected&&current===view&&views.includes(view)&&input.value===raw&&P.recoveryCurrent(binding,current,uiSessionEpoch())&&other.every(el=>el.isConnected)&&values()===otherRaw&&sameEdits();
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()&&input.isConnected)input.focus();};cancel.onclick=()=>{if(!inFlight)dialog.close();};
 if(pendingRequest){send.disabled=true;status.textContent=w('pending');}
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected||discard&&!discard.checked)return;
  if(!valid()){send.disabled=true;status.textContent=w('changed');return;}
  if(pendingRequest){send.disabled=true;status.textContent=w('pending');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;status.textContent=w('sending');
  try{await act('recovery',data);}catch(_){/* Existing request/draft handling retains uncertain outcomes. */}
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(!valid())return;status.textContent=w(pendingRequest?'pending':'notConfirmed');
 };
 dialog.showModal();dialog.querySelector('#recovery-review-title').focus();return dialog;
}
function openIntakeReview(form,action,trigger){
 const P=FMZPanels,view=current,epoch=uiSessionEpoch(),binding=P.intakeBinding(view,epoch),w=k=>P.intakeWords[k][language];
 if(!binding||!form?.isConnected||!views.includes(view)||busy||authInFlight||$('#intake-review-dialog'))return;
 const entries=[...new FormData(form)],data=P.intakeData(view,entries),raw=JSON.stringify(entries),changed=P.intakeChanges(view,data),first=navigationEdits().fields[0];
 if(!data){message(w('invalid'),true);first?.focus();return;}
 if(action==='intake'&&!changed.length){message(w('unchanged'));return;}
 if(action==='build'&&(changed.length||first)){message(w('saveFirst'),true);first?.focus();return;}
 if(action==='build'&&view.state.review){message(w('existing'),true);return;}
 const dialog=document.createElement('dialog');dialog.id='intake-review-dialog';dialog.setAttribute('aria-labelledby','intake-review-title');dialog.innerHTML=P.intakeDialog(view,data,action,language);$('#content').append(dialog);
 const send=dialog.querySelector('[data-intake-send]'),cancel=dialog.querySelector('[data-intake-cancel]'),status=dialog.querySelector('[data-intake-feedback]');let inFlight=false;
 const valid=()=>dialog.isConnected&&current===view&&views.includes(view)&&P.intakeCurrent(binding,current,uiSessionEpoch())&&form.isConnected&&JSON.stringify([...new FormData(form)])===raw;
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};dialog.onclose=()=>{dialog.remove();if(current===view&&epoch===uiSessionEpoch()){const focus=first?.isConnected?first:trigger?.isConnected?trigger:form.querySelector('button');focus?.focus();}};
 cancel.onclick=()=>{if(!inFlight)dialog.close();};
 if(pendingRequest){send.disabled=true;status.textContent=w('unknown');}
 send.onclick=async()=>{
  if(inFlight||busy||authInFlight||send.disabled||!dialog.isConnected)return;
  if(!valid()){send.disabled=true;status.textContent=w('changed');return;}
  if(pendingRequest){send.disabled=true;status.textContent=w('unknown');return;}
  inFlight=true;send.disabled=true;cancel.disabled=true;status.textContent=w('sending');let outcome;
  try{outcome=await act(action,action==='intake'?data:{});}catch(_){outcome='uncertain';}
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(!valid())return;
  status.textContent=w(outcome==='uncertain'?'unknown':outcome==='unverified'||outcome==='committed_unread'?'unverified':'failed');cancel.textContent=w('close');
 };
 dialog.showModal();dialog.querySelector('#intake-review-title').focus();return dialog;
}
function openConsentReview(trigger){
 const view=current,epoch=uiSessionEpoch(),A=FMZAccountCenter;
 if(!trigger?.isConnected||busy||authInFlight||!views.includes(view)||!A.canWithdraw(view)||$('#consent-review-dialog'))return null;
 const binding=A.withdrawBinding(view,epoch),dialog=document.createElement('dialog');
 dialog.id='consent-review-dialog';dialog.setAttribute('aria-labelledby','consent-review-title');dialog.innerHTML=A.withdrawDialog(view,language);$('#content').append(dialog);
 const confirm=dialog.querySelector('[data-consent-confirm]'),cancel=dialog.querySelector('[data-consent-cancel]'),status=dialog.querySelector('[data-consent-status]');let inFlight=false;
 const sameAccount=()=>A.withdrawCurrent(binding,current,uiSessionEpoch())&&views.includes(current);
 const text=key=>A.withdrawWords[key][language];
 const show=key=>{if(dialog.isConnected&&sameAccount()){status.textContent=text(key);status.className='warning';}};
 dialog.oncancel=e=>{if(inFlight)e.preventDefault();};
 dialog.onclose=()=>{dialog.remove();if(sameAccount()&&current===view&&trigger.isConnected)trigger.focus();};
 cancel.onclick=()=>{if(!inFlight)dialog.close();};
 if(pendingRequest?.request?.action==='revoke'){confirm.disabled=true;show('uncertain');cancel.textContent=text('close');}
 confirm.onclick=async()=>{
  if(inFlight||busy||authInFlight||confirm.disabled||!dialog.isConnected)return;
  if(current!==view||!A.withdrawDispatch(binding,current,uiSessionEpoch())){confirm.disabled=true;show('changed');return;}
  inFlight=true;confirm.disabled=true;cancel.disabled=true;show('sending');let outcome;
  try{outcome=await act('revoke');}catch(_){outcome='uncertain';}
  finally{inFlight=false;if(dialog.isConnected)cancel.disabled=false;}
  if(!sameAccount())return;
  if(outcome==='confirmed'&&A.withdrawConfirmed(binding,current,uiSessionEpoch())){if(dialog.isConnected)dialog.close();message(text('confirmed'));return;}
  const reason=['rejected','uncertain','committed_unread'].includes(outcome)?outcome:'changed';
  show(reason);if(dialog.isConnected){cancel.textContent=text('close');confirm.disabled=reason!=='rejected'||current!==view||!A.withdrawDispatch(binding,current,uiSessionEpoch());}
 };
 dialog.showModal();dialog.querySelector('#consent-review-title').focus();return dialog;
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tab||b.dataset.accountTab)openTab(b.dataset.tab||b.dataset.accountTab);if(b.dataset.action){const a=b.dataset.action;if(a==='build'&&current?.state.route==='B'){openIntakeReview($('#intake-form'),'build',b);return;}if(a==='apply'){planApplyEditor().open(b);return;}if(a==='restore'){restoreEditor().open(b);return;}if(a==='revoke'){openConsentReview(b);return;}if(a==='complete'){openCheckinComplete(b);return;}if(a==='finish12'){openWorkoutFinish(b);return;}act(a,a==='restore'?{version:Number(b.dataset.version)}:a==='health'?{value:b.dataset.value}:a==='finish_workout'?{workout:b.dataset.workout}:{});}});
$('#tabs').addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key)||!e.target.matches('[role=tab]'))return;e.preventDefault();const tabs=FMZAccountCenter.tabs(current),index=tabs.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;openTab(tabs[next]);});
$('#content').addEventListener('submit',e=>{e.preventDefault();const f=e.target,fd=new FormData(f),v=Object.fromEntries(fd),s=current.state;if(f.hasAttribute('data-preferences'))return openPreferencesReview(f,e.submitter);if(f.dataset.record){const r=s.records.find(x=>x.id===f.dataset.record),actual=r.kind==='training'?Object.fromEntries(['load','reps','rir','rpe'].map(k=>[k,v[k]===''?null:Number(v[k])])):{state:v.state,grams:v.state==='missing'?null:v.state==='not_eaten'?0:v.grams===''?null:Number(v.grams)};act('record',{id:r.id,version:r.revision,planVersion:r.planVersion,unit:r.unit,source:r.source,actual});}else if(f.dataset.recovery)openRecoveryReview(f);else if(f.hasAttribute('data-time'))openCheckinTimeReview(f,e.submitter);else if(f.id==='intake-form')openIntakeReview(f,'intake');});
$('#content').addEventListener('submit',e=>{const f=e.target,s=current.state,v=Object.fromEntries(new FormData(f)),p=s.review?.target||s.active;
if(f.dataset.exercise)trainingEditor().open(f,e.submitter);
else if(f.dataset.portion)openNutritionPlanReview(f);
else if(f.dataset.session!==undefined)trainingEditor().open(f,e.submitter);});
function workspaceOptions(){$('#workspace').setAttribute('aria-label',t(current?.role==='trainer'?'clients':'workspace'));$('#workspace').disabled=views.length===0;$('#workspace').innerHTML=views.length?views.map(v=>`<option value="${esc(v.workspace)}" ${v===current?'selected':''}>${esc(FMZAccountCenter.workspaceLabel(v,language,t))}</option>`).join(''):`<option>${esc(t('noWorkspaces'))}</option>`;}

// Directory controls operate on the already fetched projection; only the
// explicit refresh button reads again. No approval or automatic POST here.
function updateClientDirectory(){
 if(tab!=='clients'||current?.role!=='trainer')return;
 clientFilter.bind(current,uiSessionEpoch());const state=clientFilter.snapshot(),results=$('#client-results');if(!results)return;
 results.innerHTML=FMZAccountCenter.clientResults(views,current,language,t,state);results.setAttribute('aria-busy',String(state.phase==='loading'));
 const status=$('#client-read-status');status.textContent=t(state.phase==='loading'?'clientLoading':state.phase==='failed'?'clientFailed':state.phase==='loaded'?'clientLoaded':'clientSource');status.className=state.phase==='failed'?'warning':'small';
 $('[data-client-refresh]').disabled=state.phase==='loading';
}
$('#content').addEventListener('input',e=>{if(e.target.id!=='client-search'||tab!=='clients')return;clientFilter.bind(current,uiSessionEpoch());clientFilter.edit({query:e.target.value});updateClientDirectory();});
$('#content').addEventListener('change',e=>{if(e.target.id!=='client-phase'||tab!=='clients')return;clientFilter.bind(current,uiSessionEpoch());clientFilter.edit({stage:e.target.value});updateClientDirectory();});
$('#content').addEventListener('change',e=>{const form=e.target.closest('form[data-portion]');if(form&&e.target.name==='food')updateNutritionBounds(form);});
async function refreshClientDirectory(){
 if(tab!=='clients'||current?.role!=='trainer'||busy||authInFlight)return;
 const epoch=uiSessionEpoch();clientFilter.bind(current,epoch);clientFilter.status('loading');busy=true;updateClientDirectory();
 try{await refresh();checkUiSession(epoch);clientFilter.status('loaded');}
 catch(e){if(epoch===uiSessionEpoch()&&!e.staleSession)clientFilter.status('failed');}
 finally{if(epoch===uiSessionEpoch()){busy=false;updateClientDirectory();}}
}
$('#content').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||tab!=='clients'||current?.role!=='trainer')return;
 if(b.hasAttribute('data-client-clear')){clientFilter.edit({query:'',stage:'all'});$('#client-search').value='';$('#client-phase').value='all';updateClientDirectory();$('#client-search').focus();}
 if(b.hasAttribute('data-client-refresh'))void refreshClientDirectory();
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-workspace]');if(b)openWorkspace(b.dataset.workspace,b.dataset.destination||tab,b);});
$('#boundary').textContent=t('boundary');
document.addEventListener('DOMContentLoaded',()=>{void refresh().catch(()=>{});},{once:true});
