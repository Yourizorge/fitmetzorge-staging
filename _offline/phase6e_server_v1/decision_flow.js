'use strict';
// Opt-in candidate wiring. Existing HTTP/domain/authorization remain authoritative.
(()=>{
 const R=FMZDecisionReview;let record=null;
 const words={
  title:['Voorstelstatus','Proposal status','Vorschlagsstatus'],
  member:['Lidbevestiging','Member confirmation','Mitgliedsbestätigung'],trainer:['Trainergoedkeuring','Trainer approval','Trainerfreigabe'],
  done:['Bevestigd','Confirmed','Bestätigt'],waiting:['Nog nodig','Still required','Noch erforderlich'],
  separate:['Het actieve plan verandert pas na afzonderlijk toepassen.','The active plan changes only after separate application.','Der aktive Plan ändert sich erst durch separates Anwenden.'],
  noTrainer:['Route B: geen trainerstap.','Route B: no trainer step.','Route B: kein Trainerschritt.'],
  awaitingMember:['Dit voorstel wacht op jouw afzonderlijke bevestiging.','This proposal awaits your separate confirmation.','Dieser Vorschlag wartet auf deine separate Bestätigung.'],
  awaitingTrainer:['Het lid heeft bevestigd. Trainergoedkeuring is nog nodig; het actieve plan is ongewijzigd.','The member has confirmed. Trainer approval is still required; the active plan is unchanged.','Das Mitglied hat bestätigt. Trainerfreigabe fehlt noch; der aktive Plan ist unverändert.'],
  awaitingApply:['De benodigde bevestigingen zijn vastgelegd. Afzonderlijk toepassen blijft nodig en wordt opnieuw gecontroleerd.','The required confirmations are recorded. Separate application is still required and will be checked again.','Die erforderlichen Bestätigungen sind erfasst. Separates Anwenden bleibt nötig und wird erneut geprüft.'],
  dirty:['Je hebt nog onbewaarde invoer. Bewaar of herstel die eerst; er is niets bevestigd of afgewezen.','You have unsaved input. Save or restore it first; nothing was confirmed or rejected.','Es gibt ungespeicherte Eingaben. Zuerst speichern oder wiederherstellen; nichts wurde bestätigt oder abgelehnt.'],
  sending:['Besluit versturen…','Sending decision…','Entscheidung wird gesendet…'],
  confirmed:['Je besluit is passend teruggelezen. Het actieve plan is ongewijzigd.','Your decision was read back correctly. The active plan is unchanged.','Deine Entscheidung wurde passend zurückgelesen. Der aktive Plan ist unverändert.'],
  unverified:['Het besluit is ontvangen, maar de teruggelezen gegevens kloppen nog niet aantoonbaar. Haal alleen het resultaat opnieuw op; pas nog niets toe.','The decision was received, but its readback is not verified. Fetch only the result again; do not apply anything yet.','Die Entscheidung wurde empfangen, aber die Rücklesung ist nicht verifiziert. Nur das Ergebnis erneut abrufen; noch nichts anwenden.'],
  unknown:['De uitkomst is onbekend. Je kunt uitsluitend dezelfde aanvraag opnieuw controleren; er is geen automatisch nieuw besluit verstuurd.','The outcome is unknown. You can check only the same request again; no automatic new decision was sent.','Das Ergebnis ist unbekannt. Nur dieselbe Anfrage erneut prüfen; keine automatische neue Entscheidung gesendet.'],
  ackError:['De ontvangstbevestiging past niet bij deze aanvraag. Er volgt geen herhaling of toepassing. Meld opnieuw aan om de actuele serverstatus te bekijken; dit besluit blijft onbevestigd.','The acknowledgement does not match this request. No retry or application follows. Sign in again to view current server state; this decision remains unverified.','Die Empfangsbestätigung passt nicht zu dieser Anfrage. Keine Wiederholung oder Anwendung. Erneut anmelden, um den aktuellen Serverstatus zu sehen; diese Entscheidung bleibt unbestätigt.'],
  failed:['Het besluit is niet bevestigd. De eerdere invoer en planversie blijven zichtbaar.','The decision was not confirmed. Previous input and plan version remain visible.','Die Entscheidung wurde nicht bestätigt. Bisherige Eingaben und Planversion bleiben sichtbar.'],
  changed:['De bron of sessie is veranderd. Er is geen nieuw besluit verstuurd.','The source or session changed. No new decision was sent.','Quelle oder Sitzung geändert. Keine neue Entscheidung gesendet.'],
  read:['Alleen resultaat opnieuw ophalen','Fetch result only','Nur Ergebnis erneut abrufen'],
  retry:['Dezelfde aanvraag controleren','Check the same request','Dieselbe Anfrage prüfen']
 };
 Object.assign(words,{
  signInAgain:['Opnieuw aanmelden voor actuele status','Sign in again for current status','Für aktuellen Status erneut anmelden'],
  accessNote:['Je kunt opnieuw aanmelden om de actuele status te bekijken en toestemming afzonderlijk in te trekken. Deze intrekking is nog niet verstuurd; het eerdere besluit blijft onbevestigd.','You can sign in again to view current status and separately withdraw consent. No withdrawal has been sent; the earlier decision remains unverified.','Erneut anmelden, um den aktuellen Status zu sehen und die Einwilligung separat zu widerrufen. Kein Widerruf gesendet; die frühere Entscheidung bleibt unbestätigt.']
 });
 const w=k=>words[k][language],active=r=>record===r&&r.epoch===uiSessionEpoch()&&current===r.view&&views.includes(r.view)&&R.current(r.binding,current,r.epoch);
 function dirty(){const e=navigationEdits();return e.fields.length>0||!!e.meal;}
 function controls(){
  document.querySelectorAll('[data-decision-recovery]').forEach(x=>x.remove());const r=record;
  if(!r||!active(r)||!$('#content')?.isConnected)return;
  const section=document.createElement('section');section.dataset.decisionRecovery='';section.className='decision-recovery';
  const note=document.createElement('p');note.setAttribute('role','status');note.textContent=w(r.badAck?'ackError':r.ack?'unverified':'unknown');section.append(note);
  const button=document.createElement('button');button.type='button';button.textContent=w(r.ack?'read':'retry');button.dataset.decisionReadAgain='';
  button.disabled=!!r.badAck;button.onclick=()=>r.ack?readAgain(r):execute(r.payload);section.append(button);
  const help=document.createElement('p');help.textContent=w('accessNote');section.append(help);
  const signin=document.createElement('button');signin.type='button';signin.dataset.decisionSignInAgain='';signin.textContent=w('signInAgain');
  signin.onclick=()=>{if(!busy&&!authInFlight&&active(r))$('#logout').click();};section.append(signin);$('#content').prepend(section);
 }
 async function read(r){
  if(!active(r)||dirty()||r.badAck)return false;
  const j=await api('today');checkUiSession(r.epoch);if(!active(r))return false;
  if(r.view.role==='member'){
   if(!acceptRecoveryReadAccess(j,r.view)){record=null;pendingRequest=null;return 'auth';}
  }else if(!Array.isArray(j?.views)||!j.views.some(v=>v.actor===r.view.actor&&v.workspace===r.view.workspace&&v.role==='trainer')){
   lockQueueSession();message(w('changed'),true);return 'auth';
  }
  if(typeof j.csrf!=='string'||!j.csrf||!R.scope(r.scope,j.views,r.binding))return false;
  const next=j.views.find(v=>v.workspace===r.view.workspace);
  const verified=await R.confirmed(r.binding,next,r.epoch);checkUiSession(r.epoch);
  if(!active(r)||dirty()||!verified)return false;
  views=j.views;csrf=j.csrf;current=next;pendingRequest=null;record=null;render();message(w('confirmed'));return true;
 }
 async function readAgain(r){
  if(busy||authInFlight||!active(r)||!r.ack)return 'blocked';
  if(dirty()){message(w('dirty'),true);return 'blocked';}busy=true;
  try{const result=await read(r);if(result===true)return 'confirmed';if(result==='auth')return 'auth';if(active(r)){message(w('unverified'),true);controls();}return 'unverified';}
  catch(e){if(e.invalidatedSession)return 'auth';if(uiFailureEpoch(e,r.epoch)!==null&&active(r)){message(w('unverified'),true);controls();}return 'unverified';}
  finally{if(r.epoch===uiSessionEpoch())busy=false;}
 }
 async function execute(payload){
  if(busy||authInFlight)return 'busy';
  const epoch=uiSessionEpoch(),view=current;
  if(dirty()){message(w('dirty'),true);return 'blocked';}
  let r=record;
  if(r){
   if(!active(r)||pendingRequest!==r.payload||!R.request(r.binding,payload)){message(w('changed'),true);return 'stale';}
   if(r.ack)return await readAgain(r);
  }else{
   const binding=R.binding(view,payload?.request?.action,epoch);
   if(pendingRequest||!binding||!R.request(binding,payload)){message(w('changed'),true);return 'rejected';}
   r={binding,view,scope:structuredClone(views),epoch,payload:structuredClone(payload),ack:false};record=r;pendingRequest=r.payload;
  }
  busy=true;message(w('sending'));
  try{
   const ack=await api('action',r.payload);checkUiSession(epoch);if(!active(r))return 'stale';r.ack=true;
   if(!ack||ack.version!==r.binding.version+1||typeof ack.idempotent!=='boolean'){r.badAck=true;message(w('ackError'),true);controls();return 'unverified';}
   const result=await read(r);if(result===true)return 'confirmed';if(result==='auth')return 'auth';
   if(active(r)){message(w('unverified'),true);controls();}return 'unverified';
  }catch(e){
   if(uiFailureEpoch(e,epoch)===null||!active(r))return 'stale';
   if(e.invalidatedSession)return 'auth';
   if(r.ack){message(w('unverified'),true);controls();return 'committed_unread';}
   if(e.confirmed){record=null;pendingRequest=null;message(w('failed'),true);return 'rejected';}
   message(w('unknown'),true);controls();return 'uncertain';
  }finally{if(epoch===uiSessionEpoch())busy=false;}
 }
 const originalSubmit=submitRequest;
 submitRequest=function(payload){if(R.actions.includes(payload?.request?.action))return execute(payload);if(record){message(w(record.ack?'unverified':'unknown'),true);controls();return Promise.resolve('blocked');}return originalSubmit(payload);};
 const originalLock=lockQueueSession;
 lockQueueSession=function(...args){record=null;document.querySelectorAll('[data-decision-recovery]').forEach(x=>x.remove());return originalLock(...args);};
 function mount(){
  document.querySelectorAll('[data-decision-status]').forEach(x=>x.remove());
  const s=current?.state,p=s?.review;if($('#app').hidden||current?.capabilities?.registration12||!p||!['review','today','clients'].includes(tab)){controls();return;}
  const phase=!p.member?'awaitingMember':s.route==='A'&&!p.trainer?'awaitingTrainer':'awaitingApply';
  for(const para of document.querySelectorAll('#content > p'))if(para.textContent===t('pending')){para.textContent=w(phase);para.dataset.decisionPhase=phase;}
  const section=document.createElement('section');section.dataset.decisionStatus='';section.className='decision-status';
  const title=document.createElement('h2');title.textContent=w('title');section.append(title);
  const list=document.createElement('ol');
  for(const [key,value]of [['member',p.member],...(s.route==='A'?[['trainer',p.trainer]]:[])]){const li=document.createElement('li');li.textContent=w(key)+': '+w(value===true?'done':'waiting');list.append(li);}section.append(list);
  const note=document.createElement('p');note.textContent=(s.route==='B'?w('noTrainer')+' ':'')+w('separate');section.append(note);$('#content').prepend(section);
  for(const button of document.querySelectorAll('[data-action]'))if(R.actions.includes(button.dataset.action))button.disabled=!R.binding(current,button.dataset.action,uiSessionEpoch())||!!record;
  controls();
 }
 const originalRender=render;render=function(...args){const result=originalRender(...args);mount();return result;};
 if(current&&!$('#app').hidden)mount();
})();
