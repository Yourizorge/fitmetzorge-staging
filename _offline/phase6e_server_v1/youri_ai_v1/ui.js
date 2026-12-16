'use strict';
// Youri AI "Weinig tijd vandaag" card for the loopback candidate.
// Browser display only: the server decides access, builds the proposal and
// records the member decision. Nothing is applied without the confirm click,
// and a confirmation never changes the accepted plan.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZYouriAI=api;})(globalThis,()=>{
 const words={
  title:['Youri AI','Youri AI','Youri AI'],
  subtitle:['Weinig tijd vandaag?','Short on time today?','Wenig Zeit heute?'],
  intro:['Vertel hoeveel minuten je hebt. Ik houd de belangrijkste oefeningen en maak een voorstel. Jij beslist.','Tell me how many minutes you have. I keep the most important exercises and make a proposal. You decide.','Sag mir, wie viele Minuten du hast. Ich behalte die wichtigsten Übungen und mache einen Vorschlag. Du entscheidest.'],
  loading:['Youri AI laden…','Loading Youri AI…','Youri AI wird geladen…'],
  session:['Welke training wil je vandaag doen?','Which workout do you want to do today?','Welches Training möchtest du heute machen?'],
  minutes:['Hoeveel minuten heb je?','How many minutes do you have?','Wie viele Minuten hast du?'],
  equipment:['Wat heb je bij de hand?','What do you have at hand?','Was hast du zur Hand?'],
  make:['Maak voorstel','Make proposal','Vorschlag erstellen'],
  confirm:['Ja, dit doe ik vandaag','Yes, I will do this today','Ja, das mache ich heute'],
  decline:['Nee, bedankt','No, thanks','Nein, danke'],
  confirmed:['Bevestigd voor vandaag. Je trainingsplan zelf is niet gewijzigd.','Confirmed for today. Your training plan itself is unchanged.','Für heute bestätigt. Dein Trainingsplan selbst bleibt unverändert.'],
  declined:['Geen probleem. Je geplande training blijft staan.','No problem. Your planned workout stays as it is.','Kein Problem. Dein geplantes Training bleibt bestehen.'],
  stale:['Je plan is intussen veranderd. Maak een nieuw voorstel.','Your plan changed in the meantime. Make a new proposal.','Dein Plan hat sich inzwischen geändert. Erstelle einen neuen Vorschlag.'],
  superseded:['Vervangen door een nieuwer voorstel.','Replaced by a newer proposal.','Durch einen neueren Vorschlag ersetzt.'],
  pending:['Voorstel — er verandert niets totdat jij bevestigt.','Proposal — nothing changes until you confirm.','Vorschlag — nichts ändert sich, bis du bestätigst.'],
  kept:['Dit doe je','You do this','Das machst du'],dropped:['Valt vandaag af','Skipped today','Entfällt heute'],
  sets:['sets','sets','Sätze'],reps:['herh.','reps','Wdh.'],rest:['rust','rest','Pause'],sec:['sec','s','s'],
  deterministic:['Gemaakt met vaste trainingsregels in de app; er is geen externe AI gebruikt.','Made with fixed training rules in the app; no external AI was used.','Mit festen Trainingsregeln der App erstellt; keine externe KI verwendet.'],
  synthetic:['Synthetisch voorbeeld (alleen preview)','Synthetic example (preview only)','Synthetisches Beispiel (nur Vorschau)'],
  trial:['Proefperiode AI Coach actief (synthetisch)','AI Coach trial active (synthetic)','AI-Coach-Testphase aktiv (synthetisch)'],
  equipmentNames:{dumbbell:['Dumbbells','Dumbbells','Kurzhanteln'],band:['Elastiek','Resistance band','Widerstandsband'],mat:['Mat','Mat','Matte'],barbell:['Halterstang','Barbell','Langhantel'],kettlebell:['Kettlebell','Kettlebell','Kettlebell'],machine:['Machine','Machine','Gerät'],bench:['Bank','Bench','Bank']},
  failed:['Dat lukte niet. Er is niets gewijzigd.','That did not work. Nothing was changed.','Das hat nicht geklappt. Es wurde nichts geändert.'],
  locked:{
   entitlement_unknown:['Youri AI hoort bij AI Coach, de proefperiode of begeleiding door een trainer. Je toegang kon niet worden bevestigd, dus deze hulp staat uit.','Youri AI is part of AI Coach, the trial or personal coaching. Your access could not be confirmed, so this help is off.','Youri AI gehört zu AI Coach, der Testphase oder Personal Coaching. Dein Zugang konnte nicht bestätigt werden, daher ist diese Hilfe aus.'],
   entitlement_not_ai:['Youri AI hoort bij AI Coach, de proefperiode of begeleiding door een trainer. Je huidige abonnement bevat dit niet.','Youri AI is part of AI Coach, the trial or personal coaching. Your current plan does not include it.','Youri AI gehört zu AI Coach, der Testphase oder Personal Coaching. Dein aktuelles Abo enthält das nicht.'],
   consent:['Je hebt verwerking uitgezet. Youri AI doet daarom niets met je gegevens.','You turned processing off. Youri AI therefore does nothing with your data.','Du hast die Verarbeitung ausgeschaltet. Youri AI macht daher nichts mit deinen Daten.'],
   safety:['Je hebt een gezondheidsklacht gemeld. Youri AI maakt dan geen trainingsvoorstellen. Train niet door bij ernstige klachten en zoek hulp; bel 112 bij nood.','You reported a health complaint. Youri AI then makes no training proposals. Do not keep training with serious complaints and seek help; call 112 in an emergency.','Du hast eine Beschwerde gemeldet. Youri AI macht dann keine Trainingsvorschläge. Trainiere bei ernsthaften Beschwerden nicht weiter und hol dir Hilfe; im Notfall 112.'],
   route_a_not_in_slice1:['Je wordt begeleid door een trainer. Deze korte-trainingshulp is voor begeleide leden nog niet beschikbaar; overleg met je trainer.','You are coached by a trainer. This short-workout help is not yet available for coached members; check with your trainer.','Du wirst von einem Trainer betreut. Diese Kurztraining-Hilfe ist für betreute Mitglieder noch nicht verfügbar; sprich mit deinem Trainer.'],
   other:['Youri AI is hier niet beschikbaar.','Youri AI is not available here.','Youri AI ist hier nicht verfügbar.']
  }
 };
 const L=x=>[0,1,2].includes(x)?x:0;
 const t=(key,lang)=>words[key][L(lang)];
 const lockedText=(reason,lang)=>(words.locked[reason]||words.locked.other)[L(lang)];
 const pick=(x,lang)=>Array.isArray(x)?x[L(lang)]:String(x);
 function create({document,host,language,read,propose,decide}){
  let alive=true,busy=false;const lang=L(language());
  const root=document.createElement('section');root.className='fmz-youri-ai';root.setAttribute('aria-labelledby','youri-ai-title');host.append(root);
  const el=(tag,text,cls,parent=root)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;};
  const head=el('div',null,'ya-head');
  const img=el('img',null,'ya-avatar',head);img.alt='';img.width=56;img.height=56;img.decoding='async';img.src='/youri-ai-avatar.webp';
  const names=el('div',null,null,head);const h=el('h2',t('title',lang),null,names);h.id='youri-ai-title';el('p',t('subtitle',lang),'ya-sub',names);
  const body=el('div',null,'ya-body');const status=el('p','', 'ya-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  body.textContent=t('loading',lang);
  function renderProposal(target,data){
   const p=data.proposal;target.replaceChildren();if(!p)return;
   const box=el('div',null,'ya-proposal',target);box.dataset.proposalStatus=p.status;
   if(p.source==='synthetic_demo')el('p',t('synthetic',lang),'ya-tag',box);
   el('p',p.result.summary,'ya-summary',box);
   if(p.result.status!=='proposal')return;
   el('p',p.result.warmup,'ya-note',box);
   el('h3',t('kept',lang),null,box);const ul=el('ul',null,'ya-list',box);
   for(const x of p.result.exercises){const li=el('li',null,null,ul);li.dataset.exercise=x.id;
    el('strong',x.label,null,li);
    el('span',` — ${x.sets} ${t('sets',lang)} × ${x.reps} ${t('reps',lang)}, ${t('rest',lang)} ${x.rest} ${t('sec',lang)}${x.load?` · ${x.load.value} ${x.load.unit}`:''}`,null,li);
    el('p',p.explanation?.texts?.[x.id]||x.explanation,'ya-why',li);}
   if(p.result.dropped.length){el('h3',t('dropped',lang),null,box);const ud=el('ul',null,'ya-list ya-dropped',box);
    for(const x of p.result.dropped){const li=el('li',null,null,ud);li.dataset.exercise=x.id;el('strong',x.label,null,li);el('p',x.explanation,'ya-why',li);}}
   el('p',t('deterministic',lang),'ya-note',box);
   if(p.status==='pending'){
    el('p',t('pending',lang),'ya-pending',box);
    const row=el('div',null,'ya-actions',box);
    for(const decision of ['confirm','decline']){const b=el('button',t(decision,lang),decision==='confirm'?'ya-primary':null,row);b.type='button';b.dataset.youriDecision=decision;
     b.onclick=async()=>{if(busy||!alive)return;busy=true;row.querySelectorAll('button').forEach(x=>x.disabled=true);
      try{const next=await decide({proposal:p.id,decision,requestId:crypto.randomUUID()});if(!alive)return;renderProposal(target,next);status.textContent='';}
      catch(e){if(!alive)return;status.textContent=e?.message==='version_conflict'?t('stale',lang):t('failed',lang);row.querySelectorAll('button').forEach(x=>x.disabled=false);}
      finally{busy=false;}};}
   }else if(['confirmed','declined','stale','superseded'].includes(p.status))el('p',t(p.status,lang),'ya-outcome',box);
  }
  function renderForm(data){
   body.replaceChildren();
   if(data.gate.trial?.status==='active')el('p',t('trial',lang),'ya-tag',body);
   el('p',t('intro',lang),'ya-intro',body);
   const form=el('form',null,'ya-form',body);
   const sLabel=el('label',null,null,form);el('span',t('session',lang),null,sLabel);
   const select=el('select',null,null,sLabel);select.name='session';
   for(const s of data.sessions){const o=el('option',`${pick(s.title,lang)} · ±${s.planned_minutes} min`,null,select);o.value=s.key;}
   const demo=data.sessions.find(s=>s.source==='synthetic_demo');if(demo&&data.sessions.every(s=>s.source==='synthetic_demo'||s.planned_minutes<=Math.min(...data.minute_options)))select.value=demo.key;
   // Defaults are not unsaved input for the existing navigation review.
   const settle=()=>{for(const o of select.options)o.defaultSelected=o.selected;form.querySelectorAll('input').forEach(i=>{i.defaultChecked=i.checked;});};
   const mf=el('fieldset',null,'ya-minutes',form);el('legend',t('minutes',lang),null,mf);
   data.minute_options.forEach((m,i)=>{const lab=el('label',null,'ya-chip',mf);const r=el('input',null,null,lab);r.type='radio';r.name='minutes';r.value=String(m);if(m===20||i===0&&!data.minute_options.includes(20))r.checked=true;el('span',m+' min',null,lab);});
   const ef=el('fieldset',null,'ya-equipment',form);el('legend',t('equipment',lang),null,ef);
   const paint=()=>{ef.querySelectorAll('label').forEach(x=>x.remove());const s=data.sessions.find(x=>x.key===select.value);
    for(const id of s?.equipment||[]){const lab=el('label',null,'ya-chip',ef);const c=el('input',null,null,lab);c.type='checkbox';c.name='equipment';c.value=id;c.checked=true;el('span',(words.equipmentNames[id]||[id,id,id])[lang],null,lab);}};
   select.onchange=()=>{paint();form.querySelectorAll('input[name=equipment]').forEach(i=>{i.defaultChecked=true;});};paint();settle();
   const submit=el('button',t('make',lang),'ya-primary',form);submit.type='submit';
   const result=el('div',null,'ya-result',body);
   form.onsubmit=async e=>{e.preventDefault();if(busy||!alive)return;busy=true;submit.disabled=true;status.textContent='';
    try{const minutes=Number(form.querySelector('input[name=minutes]:checked')?.value);
     const equipment=[...form.querySelectorAll('input[name=equipment]:checked')].map(x=>x.value);
     const next=await propose({session:select.value,minutes,equipment,language:['nl','en','de'][lang]});if(!alive)return;settle();renderProposal(result,next);}
    catch{if(alive)status.textContent=t('failed',lang);}finally{busy=false;submit.disabled=false;}};
   if(data.proposal)renderProposal(result,data);
  }
  read().then(data=>{
   if(!alive)return;
   if(data.gate.status!=='available'){body.replaceChildren();const p=el('p',lockedText(data.gate.reason,lang),'ya-locked',body);p.dataset.youriGate=data.gate.reason;root.dataset.youriGate=data.gate.status;return;}
   root.dataset.youriGate='available';renderForm(data);
  }).catch(()=>{if(alive){body.textContent=t('failed',lang);root.dataset.youriGate='error';}});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return {create,words,lockedText};
});
