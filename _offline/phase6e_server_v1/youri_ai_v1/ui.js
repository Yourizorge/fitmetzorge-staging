'use strict';
// Youri AI day-coaching card for the loopback candidate (Vandaag / Training).
// Browser display only: the server decides access, builds every proposal and
// records the member decision. Nothing is applied without the confirm click; a
// confirmation never changes the accepted plan. A confirmed adapted workout can
// be saved as that day's registration, marked "aangepast door Youri AI".
// Situations: little time (supersets, approved substitutes), low recovery,
// other equipment, missed session (OB-5 .. OB-10).
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZYouriAI=api;})(globalThis,()=>{
 const words={
  title:['Youri AI','Youri AI','Youri AI'],
  subtitle:['Je trainer voor vandaag','Your coach for today','Dein Coach für heute'],
  intro:['Vertel hoe je dag eruitziet. Ik maak een voorstel dat bij je plan past; jij beslist.','Tell me what your day looks like. I make a proposal that fits your plan; you decide.','Sag mir, wie dein Tag aussieht. Ich mache einen Vorschlag, der zu deinem Plan passt; du entscheidest.'],
  loading:['Youri AI laden…','Loading Youri AI…','Youri AI wird geladen…'],
  modes:{short:['Weinig tijd','Short on time','Wenig Zeit'],light:['Laag herstel','Low recovery','Wenig Erholung'],substitute:['Andere spullen','Other equipment','Andere Ausrüstung'],missed:['Training gemist','Missed a workout','Training verpasst']},
  modeIntro:{
   short:['Hoeveel minuten heb je? Ik houd de belangrijkste oefeningen en zet waar het kan twee oefeningen voor verschillende spiergroepen om en om (superset).','How many minutes do you have? I keep the most important exercises and, where possible, alternate two exercises for different muscle groups (superset).','Wie viele Minuten hast du? Ich behalte die wichtigsten Übungen und wechsle, wo möglich, zwei Übungen für verschiedene Muskelgruppen ab (Supersatz).'],
   light:['Hoe voel je je vandaag (1 = slecht, 10 = top)? Bij een score van 3 of lager stel ik een lichtere versie voor.','How do you feel today (1 = bad, 10 = great)? With a score of 3 or lower I propose a lighter version.','Wie fühlst du dich heute (1 = schlecht, 10 = top)? Bei einem Wert von 3 oder niedriger schlage ich eine leichtere Version vor.'],
   substitute:['Wat heb je bij de hand? Ontbreekt iets, dan kies ik alleen uit de vaste vervangingslijst.','What do you have at hand? If something is missing, I only choose from the fixed substitution list.','Was hast du zur Hand? Fehlt etwas, wähle ich nur aus der festen Ersatzliste.'],
   missed:['Een training gemist? Kies welke. Ik geef je drie opties; niets verandert zonder jouw ja.','Missed a workout? Pick which one. I give you three options; nothing changes without your yes.','Ein Training verpasst? Wähle welches. Ich gebe dir drei Optionen; nichts ändert sich ohne dein Ja.']
  },
  session:['Welke training?','Which workout?','Welches Training?'],
  minutes:['Hoeveel minuten heb je?','How many minutes do you have?','Wie viele Minuten hast du?'],
  equipment:['Wat heb je bij de hand?','What do you have at hand?','Was hast du zur Hand?'],
  supersets:['Supersets toestaan','Allow supersets','Supersätze erlauben'],
  substitutions:['Vervangers uit de vaste lijst','Substitutes from the fixed list','Ersatz aus der festen Liste'],
  scores:{sleep:['Slaap','Sleep','Schlaf'],energy:['Energie','Energy','Energie'],recovery:['Herstel','Recovery','Erholung']},
  noScore:['—','—','—'],
  lastCheckin:['Laatste herstelscore uit je check-in: {value}/10 ({day}).','Last recovery score from your check-in: {value}/10 ({day}).','Letzter Erholungswert aus deinem Check-in: {value}/10 ({day}).'],
  complaint:['Ik heb pijn of een klacht','I have pain or a complaint','Ich habe Schmerzen oder eine Beschwerde'],
  missedSession:['Welke training heb je gemist?','Which workout did you miss?','Welches Training hast du verpasst?'],
  weeks:['Hoe lang heb je niet getraind?','How long have you not trained?','Wie lange hast du nicht trainiert?'],
  weekOptions:[['minder dan 1 week','less than 1 week','weniger als 1 Woche'],['1 week','1 week','1 Woche'],['2 weken','2 weeks','2 Wochen'],['3 weken of langer','3 weeks or more','3 Wochen oder länger']],
  noMissed:['Ik zie deze week geen gemiste training in je plan.','I see no missed workout in your plan this week.','Ich sehe diese Woche kein verpasstes Training in deinem Plan.'],
  noShort:['Je trainer heeft voor dit schema nog geen tijdsregels vastgelegd. Inkorten op minuten kan daarom alleen met de synthetische voorbeeldtraining.','Your trainer has not set timing rules for this plan yet. Shortening by minutes is therefore only possible with the synthetic example workout.','Dein Trainer hat für diesen Plan noch keine Zeitregeln festgelegt. Kürzen nach Minuten geht daher nur mit dem synthetischen Beispieltraining.'],
  make:['Maak voorstel','Make proposal','Vorschlag erstellen'],
  confirm:['Ja, dit doe ik vandaag','Yes, I will do this today','Ja, das mache ich heute'],
  confirmMissed:['Ja, zo doen we het','Yes, let\'s do it this way','Ja, so machen wir es'],
  restartHint:['Met "Ja" bevestig je ook deze lichtere herstartweek. Je trainingsplan zelf verandert niet.','With "Yes" you also confirm this lighter restart week. Your training plan itself does not change.','Mit „Ja" bestätigst du auch diese leichtere Neustartwoche. Dein Trainingsplan selbst ändert sich nicht.'],
  decline:['Nee, bedankt','No, thanks','Nein, danke'],
  confirmed:['Bevestigd voor vandaag. Je trainingsplan zelf is niet gewijzigd.','Confirmed for today. Your training plan itself is unchanged.','Für heute bestätigt. Dein Trainingsplan selbst bleibt unverändert.'],
  confirmedMissed:['Bevestigd. Dit geldt alleen voor deze week; je trainingsplan zelf is niet gewijzigd.','Confirmed. This applies to this week only; your training plan itself is unchanged.','Bestätigt. Das gilt nur für diese Woche; dein Trainingsplan selbst bleibt unverändert.'],
  trainerNote:['Je trainer krijgt een korte melding van deze aanpassing voor één dag. Grotere of blijvende wijzigingen lopen via je trainer.','Your trainer gets a short note about this one-day change. Larger or permanent changes go through your trainer.','Dein Trainer bekommt eine kurze Notiz zu dieser Änderung für einen Tag. Größere oder dauerhafte Änderungen laufen über deinen Trainer.'],
  declined:['Geen probleem. Je geplande training blijft staan.','No problem. Your planned workout stays as it is.','Kein Problem. Dein geplantes Training bleibt bestehen.'],
  stale:['Je plan is intussen veranderd. Maak een nieuw voorstel.','Your plan changed in the meantime. Make a new proposal.','Dein Plan hat sich inzwischen geändert. Erstelle einen neuen Vorschlag.'],
  superseded:['Vervangen door een nieuwer voorstel.','Replaced by a newer proposal.','Durch einen neueren Vorschlag ersetzt.'],
  pending:['Voorstel — er verandert niets totdat jij bevestigt.','Proposal — nothing changes until you confirm.','Vorschlag — nichts ändert sich, bis du bestätigst.'],
  kept:['Dit doe je','You do this','Das machst du'],dropped:['Valt vandaag af','Skipped today','Entfällt heute'],
  supersetHead:['Supersets','Supersets','Supersätze'],supersetLine:['{a} + {b}: om en om, daarna {pause} sec pauze','{a} + {b}: alternate, then {pause} s pause','{a} + {b}: abwechselnd, danach {pause} s Pause'],
  replacedBy:['vervangen door','replaced by','ersetzt durch'],
  sets:['sets','sets','Sätze'],reps:['herh.','reps','Wdh.'],rest:['rust','rest','Pause'],sec:['sec','s','s'],
  // [singular, plural]; German minutes are always "Min." (same as the proposal texts).
  setForms:[['set','sets'],['set','sets'],['Satz','Sätze']],min:['min','min','Min.'],
  choose:['Kies wat je wilt','Choose what you want','Wähle, was du willst'],
  options:{move_week:['Verplaatsen binnen deze week','Move within this week','Innerhalb dieser Woche verschieben'],motivate:['Niets verplaatsen, alleen een bericht','Move nothing, just a message','Nichts verschieben, nur eine Nachricht'],next_free:['Naar de eerstvolgende vrije dag','To the next free day','Auf den nächsten freien Tag']},
  day:['Dag','Day','Tag'],
  restartHead:['Herstart','Restart','Neustart'],
  messageHead:['Bericht van Youri','Message from Youri','Nachricht von Youri'],
  register:['Registreer deze aangepaste training','Register this adapted workout','Dieses angepasste Training registrieren'],
  registerIntro:['Vul in wat je gedaan hebt. Alleen de aangepaste oefeningen en sets worden opgeslagen, gemarkeerd als "aangepast door Youri AI". Je oorspronkelijke plan blijft voor de volgende keer gelijk.','Enter what you did. Only the adapted exercises and sets are saved, marked "adapted by Youri AI". Your original plan stays the same for next time.','Trag ein, was du gemacht hast. Nur die angepassten Übungen und Sätze werden gespeichert, markiert als "von Youri AI angepasst". Dein ursprünglicher Plan bleibt für das nächste Mal gleich.'],
  set:['Set','Set','Satz'],done:['gedaan','done','erledigt'],kg:['kg','kg','kg'],
  save:['Opslaan bij vandaag','Save for today','Für heute speichern'],
  saved:['Opgeslagen bij {date} · {title} — aangepast door Youri AI. Je oorspronkelijke plan is niet gewijzigd.','Saved for {date} · {title} — adapted by Youri AI. Your original plan is unchanged.','Gespeichert für {date} · {title} — von Youri AI angepasst. Dein ursprünglicher Plan ist unverändert.'],
  marker:['Aangepast door Youri AI','Adapted by Youri AI','Von Youri AI angepasst'],
  kinds:{short:['korte versie','short version','kurze Version'],light:['lichtere versie','lighter version','leichtere Version'],substitute:['vervangende oefeningen','substitute exercises','Ersatzübungen']},
  history:['Eerder aangepast door Youri AI','Earlier adapted by Youri AI','Früher von Youri AI angepasst'],
  completedSets:[['{n} van {t} set gedaan','{n} van {t} sets gedaan'],['{n} of {t} set done','{n} of {t} sets done'],['{n} von {t} Satz erledigt','{n} von {t} Sätzen erledigt']],
  deterministic:['Gemaakt met vaste trainingsregels in de app; er is geen externe AI gebruikt.','Made with fixed training rules in the app; no external AI was used.','Mit festen Trainingsregeln der App erstellt; keine externe KI verwendet.'],
  listStatus:['Vervangingslijst en berichten: synthetisch, ter goedkeuring door Youri.','Substitution list and messages: synthetic, awaiting approval by Youri.','Ersatzliste und Nachrichten: synthetisch, wartet auf Freigabe durch Youri.'],
  synthetic:['Synthetisch voorbeeld (alleen preview)','Synthetic example (preview only)','Synthetisches Beispiel (nur Vorschau)'],
  trial:['Proefperiode AI Coach actief (synthetisch)','AI Coach trial active (synthetic)','AI-Coach-Testphase aktiv (synthetisch)'],
  equipmentNames:{dumbbell:['Dumbbells','Dumbbells','Kurzhanteln'],band:['Elastiek','Resistance band','Widerstandsband'],mat:['Mat','Mat','Matte'],barbell:['Halterstang','Barbell','Langhantel'],kettlebell:['Kettlebell','Kettlebell','Kettlebell'],machine:['Machine','Machine','Gerät'],bench:['Bank','Bench','Bank']},
  dayNames:{mon:['maandag','Monday','Montag'],tue:['dinsdag','Tuesday','Dienstag'],wed:['woensdag','Wednesday','Mittwoch'],thu:['donderdag','Thursday','Donnerstag'],fri:['vrijdag','Friday','Freitag'],sat:['zaterdag','Saturday','Samstag'],sun:['zondag','Sunday','Sonntag']},
  failed:['Dat lukte niet. Er is niets gewijzigd.','That did not work. Nothing was changed.','Das hat nicht geklappt. Es wurde nichts geändert.'],
  locked:{
   entitlement_unknown:['Youri AI hoort bij AI Coach, de proefperiode of begeleiding door een trainer. Je toegang kon niet worden bevestigd, dus deze hulp staat uit.','Youri AI is part of AI Coach, the trial or personal coaching. Your access could not be confirmed, so this help is off.','Youri AI gehört zu AI Coach, der Testphase oder Personal Coaching. Dein Zugang konnte nicht bestätigt werden, daher ist diese Hilfe aus.'],
   entitlement_not_ai:['Youri AI hoort bij AI Coach, de proefperiode of begeleiding door een trainer. Je huidige abonnement bevat dit niet.','Youri AI is part of AI Coach, the trial or personal coaching. Your current plan does not include it.','Youri AI gehört zu AI Coach, der Testphase oder Personal Coaching. Dein aktuelles Abo enthält das nicht.'],
   consent:['Je hebt verwerking uitgezet. Youri AI doet daarom niets met je gegevens.','You turned processing off. Youri AI therefore does nothing with your data.','Du hast die Verarbeitung ausgeschaltet. Youri AI macht daher nichts mit deinen Daten.'],
   safety:['Je hebt een gezondheidsklacht gemeld. Youri AI maakt dan geen trainingsvoorstellen. Neem contact op met je trainer of arts. Train niet door bij ernstige klachten en zoek hulp; bel 112 bij nood.','You reported a health complaint. Youri AI then makes no training proposals. Contact your trainer or doctor. Do not keep training with serious complaints and seek help; call 112 in an emergency.','Du hast eine Beschwerde gemeldet. Youri AI macht dann keine Trainingsvorschläge. Wende dich an deinen Trainer oder Arzt. Trainiere bei ernsthaften Beschwerden nicht weiter und hol dir Hilfe; im Notfall 112.'],
   route_a_not_in_slice1:['Je wordt begeleid door een trainer. Deze korte-trainingshulp is voor begeleide leden nog niet beschikbaar; overleg met je trainer.','You are coached by a trainer. This short-workout help is not yet available for coached members; check with your trainer.','Du wirst von einem Trainer betreut. Diese Kurztraining-Hilfe ist für betreute Mitglieder noch nicht verfügbar; sprich mit deinem Trainer.'],
   other:['Youri AI is hier niet beschikbaar.','Youri AI is not available here.','Youri AI ist hier nicht verfügbar.']
  },
  trainerTitle:['Youri AI — meldingen over je klanten','Youri AI — notes about your clients','Youri AI — Hinweise zu deinen Kunden'],
  trainerIntro:['Alleen aanpassingen voor één dag die je klant zelf bevestigde. Geen privé-chat en geen gezondheidsdetails.','Only one-day changes your client confirmed. No private chat and no health details.','Nur Änderungen für einen Tag, die dein Kunde selbst bestätigt hat. Kein privater Chat und keine Gesundheitsdetails.'],
  trainerEmpty:['Nog geen meldingen.','No notes yet.','Noch keine Hinweise.'],
  seen:['Gelezen','Mark as read','Gelesen'],isSeen:['gelezen','read','gelesen']
 };
 const L=x=>[0,1,2].includes(x)?x:0;
 const t=(key,lang)=>words[key][L(lang)];
 const lockedText=(reason,lang)=>(words.locked[reason]||words.locked.other)[L(lang)];
 const pick=(x,lang)=>Array.isArray(x)?x[L(lang)]:String(x);
 const fill=(s,v)=>s.replace(/\{(\w+)\}/g,(_,k)=>String(v[k]));
 const MODES=['short','light','substitute','missed'];
 const setsText=(n,lang)=>`${n} ${words.setForms[L(lang)][n===1?0:1]}`;
 const completedText=(n,total,lang)=>fill(words.completedSets[L(lang)][total===1?0:1],{n,t:total});
 const minutesText=(n,lang)=>`${n} ${t('min',lang)}`;

 function create({document,host,language,read,propose,decide,register=null,onRegistered=null}){
  let alive=true,busy=false,data=null,mode='short',wanted=null;const lang=L(language()),code=['nl','en','de'][lang];
  const root=document.createElement('section');root.className='fmz-youri-ai';root.setAttribute('aria-labelledby','youri-ai-title');host.append(root);
  const el=(tag,text,cls,parent=root)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;};
  const head=el('div',null,'ya-head');
  const img=el('img',null,'ya-avatar',head);img.alt='';img.width=56;img.height=56;img.decoding='async';img.src='/youri-ai-avatar.webp';
  const names=el('div',null,null,head);const h=el('h2',t('title',lang),null,names);h.id='youri-ai-title';el('p',t('subtitle',lang),'ya-sub',names);
  const body=el('div',null,'ya-body');const status=el('p','','ya-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  body.textContent=t('loading',lang);
  // Defaults are not unsaved input for the existing navigation review.
  const settle=scope=>{scope.querySelectorAll('select').forEach(s=>{for(const o of s.options)o.defaultSelected=o.selected;});
   scope.querySelectorAll('input').forEach(i=>{if(i.type==='checkbox'||i.type==='radio')i.defaultChecked=i.checked;else i.defaultValue=i.value;});};
  const guard=async(buttons,fn)=>{if(busy||!alive)return;busy=true;buttons.forEach(b=>b.disabled=true);status.textContent='';
   try{await fn();}catch(e){if(alive)status.textContent=e?.message==='version_conflict'?t('stale',lang):t('failed',lang);}
   finally{busy=false;if(alive)buttons.forEach(b=>{if(b.isConnected)b.disabled=false;});}};
  const select=(parent,labelText,name,options,value)=>{const lab=el('label',null,null,parent);el('span',labelText,null,lab);const s=el('select',null,null,lab);s.name=name;
   for(const [v,text] of options){const o=el('option',text,null,s);o.value=String(v);}if(value!==undefined)s.value=String(value);return s;};
  const checkbox=(parent,labelText,name,value,checked)=>{const lab=el('label',null,'ya-chip',parent);const c=el('input',null,null,lab);c.type='checkbox';c.name=name;c.value=value;c.checked=checked;el('span',labelText,null,lab);return c;};
  const sessionText=s=>`${pick(s.title,lang)}${s.planned_minutes?` · ±${minutesText(s.planned_minutes,lang)}`:''}`;

  function renderExercises(box,r){
   el('h3',t('kept',lang),null,box);const ul=el('ul',null,'ya-list',box);
   for(const x of r.exercises){const li=el('li',null,null,ul);li.dataset.exercise=x.id;
    el('strong',x.substitute?`${x.label} → ${x.substitute.label}`:x.label,null,li);
    const effort=x.rir!==null?` · RIR ${x.rir}`:x.rpe!==null?` · RPE ${x.rpe}`:'';
    el('span',` — ${setsText(x.sets,lang)} × ${x.reps} ${t('reps',lang)}${x.rest!==null&&x.rest!==undefined?`, ${t('rest',lang)} ${x.rest} ${t('sec',lang)}`:''}${x.load?` · ${x.load.value} ${x.load.unit}`:''}${effort}`,null,li);
    if(x.explanation)el('p',x.explanation,'ya-why',li);}
   if(r.supersets?.length){el('h3',t('supersetHead',lang),null,box);const us=el('ul',null,'ya-list ya-supersets',box);
    const name=id=>{const x=r.exercises.find(e=>e.id===id);return x.substitute?x.substitute.label:x.label;};
    for(const s of r.supersets)el('li',fill(t('supersetLine',lang),{a:name(s.first),b:name(s.second),pause:s.pause}),null,us);}
   if(r.dropped?.length){el('h3',t('dropped',lang),null,box);const ud=el('ul',null,'ya-list ya-dropped',box);
    for(const x of r.dropped){const li=el('li',null,null,ud);li.dataset.exercise=x.id;el('strong',x.label,null,li);el('p',x.explanation,'ya-why',li);}}
  }
  function renderMissed(box,p){
   const r=p.result,choiceBox=el('fieldset',null,'ya-choices',box);el('legend',t('choose',lang),null,choiceBox);
   const radios=[];
   for(const key of ['move_week','motivate','next_free']){const o=r.options[key];if(!o)continue;
    const wrap=el('div',null,'ya-choice',choiceBox);const lab=el('label',null,'ya-chip',wrap);const radio=el('input',null,null,lab);radio.type='radio';radio.name='youri-choice';radio.value=key;
    radio.disabled=p.status!=='pending'||key==='move_week'&&!o.days.length;el('span',words.options[key][lang],null,lab);
    el('p',o.text,'ya-why',wrap);
    if(key==='move_week'&&o.days.length){const s=select(wrap,t('day',lang),'youri-move-day',o.days.map(d=>[d,words.dayNames[d][lang]]),o.days[0]);s.disabled=p.status!=='pending';}
    if(key==='motivate'&&p.status==='confirmed'&&p.choice?.option==='motivate'){el('h3',t('messageHead',lang),null,wrap);el('blockquote',o.message,'ya-message',wrap);}
    radios.push(radio);}
   const first=radios.find(x=>!x.disabled);if(first&&p.status==='pending')first.checked=true;
   if(p.choice){const c=radios.find(x=>x.value===p.choice.option);if(c)c.checked=true;}
   if(r.restart){el('h3',t('restartHead',lang),null,box);el('p',r.restart.explanation,'ya-why',box);
    const ul=el('ul',null,'ya-list',box);
    for(const s of r.restart.sessions)for(const x of s.rows)if(x.sets!==x.sets_planned)el('li',`${s.title}: ${x.label} ${x.sets_planned} → ${setsText(x.sets,lang)}`,null,ul);
    if(p.status==='pending')el('p',t('restartHint',lang),'ya-note',box).dataset.youriRestartHint='';}
   settle(box);
   return ()=>{const c=choiceBox.querySelector('input[name=youri-choice]:checked');if(!c)return null;
    return {option:c.value,day:c.value==='move_week'?choiceBox.querySelector('select[name=youri-move-day]').value:c.value==='next_free'?r.options.next_free.day:null};};
  }
  function renderRegister(box,p){
   if(p.registered){el('p',fill(t('saved',lang),{date:p.registered.date,title:pick(p.title,lang)}),'ya-outcome ya-saved',box);return;}
   if(!register||p.status!=='confirmed'||!['short','light','substitute'].includes(p.kind)||p.result.status!=='proposal')return;
   const form=el('form',null,'ya-register',box);el('h3',t('register',lang),null,form);el('p',t('registerIntro',lang),'ya-note',form);
   for(const x of p.result.exercises){const fs=el('fieldset',null,'ya-reg-ex',form);el('legend',x.substitute?x.substitute.label:x.label,null,fs);
    for(let i=1;i<=x.sets;i++){const row=el('div',null,'ya-reg-set',fs);row.dataset.exercise=x.id;row.dataset.index=String(i);
     el('span',`${t('set',lang)} ${i}`,null,row);
     const reps=el('label',null,null,row);el('span',t('reps',lang),null,reps);const ri=el('input',null,null,reps);ri.type='number';ri.name='reps';ri.min='0';ri.max='1000';ri.step='1';ri.value=String(x.reps);
     const kg=el('label',null,null,row);el('span',x.load?.unit||t('kg',lang),null,kg);const ki=el('input',null,null,kg);ki.type='number';ki.name='load';ki.min='0';ki.max='10000';ki.step='0.5';ki.value=x.load?String(x.load.value):'';
     const done=el('label',null,'ya-chip',row);const di=el('input',null,null,done);di.type='checkbox';di.name='completed';di.checked=true;el('span',t('done',lang),null,done);}}
   settle(form);
   const save=el('button',t('save',lang),'ya-primary',form);save.type='submit';
   form.onsubmit=e=>{e.preventDefault();guard([save],async()=>{
    const sets=[...form.querySelectorAll('.ya-reg-set')].map(row=>{const v=n=>row.querySelector(`input[name=${n}]`);
     const reps=v('reps').value===''?null:Number(v('reps').value),load=v('load').value===''?null:Number(v('load').value);
     const x=p.result.exercises.find(e=>e.id===row.dataset.exercise);
     return {exercise:row.dataset.exercise,index:Number(row.dataset.index),reps,load,rir:x.rir,rpe:x.rpe,completed:v('completed').checked};});
    const next=await register({proposal:p.id,requestId:crypto.randomUUID(),sets});if(!alive)return;
    settle(form);show(next.proposal);
    if(onRegistered)onRegistered(next);});};
  }
  const result=document.createElement('div');result.className='ya-result';
  // The server texts of a proposal are in the language it was made in; one from
  // another language is not shown under this card's headings (make a new one).
  const own=p=>Boolean(p)&&p.input?.language===code;
  // Every server answer replaces the remembered proposal, so a mode switch never
  // brings back an older one (with its Ja/Nee buttons); a failure clears it.
  function show(p){if(data)data.proposal=p||null;renderResult(own(p)?p:null);}
  // After a confirmed move the week changed (moved workout, free days): re-read.
  async function refresh(){try{const d=await read();if(alive&&d.gate.status==='available'){data=d;renderAll();}}catch{/* keep what is shown */}}
  function renderResult(p){
   result.replaceChildren();if(!p)return;
   const box=el('div',null,'ya-proposal',result);box.dataset.proposalStatus=p.status;box.dataset.kind=p.kind;
   if(p.source==='synthetic_demo')el('p',t('synthetic',lang),'ya-tag',box);
   el('p',p.result.summary,'ya-summary',box);
   if(p.result.warmup&&p.result.status==='proposal')el('p',p.result.warmup,'ya-note',box);
   let choice=null;
   if(p.result.status!=='proposal')return; // informational (e.g. already moved): the summary says it all
   // Missed session: the option chooser only while it can still be answered; once
   // confirmed/declined the outcome text below names what was chosen.
   if(p.kind==='missed'){if(p.status==='pending')choice=renderMissed(box,p);}
   else renderExercises(box,p.result);
   el('p',t('deterministic',lang),'ya-note',box);
   if(p.status==='pending'){
    el('p',t('pending',lang),'ya-pending',box);
    const row=el('div',null,'ya-actions',box);const buttons=[];
    for(const decision of ['confirm','decline']){const b=el('button',decision==='confirm'?t(p.kind==='missed'?'confirmMissed':'confirm',lang):t('decline',lang),decision==='confirm'?'ya-primary':null,row);
     b.type='button';b.dataset.youriDecision=decision;buttons.push(b);
     b.onclick=()=>guard(buttons,async()=>{const next=await decide({proposal:p.id,decision,requestId:crypto.randomUUID(),choice:decision==='confirm'&&choice?choice():null});
      if(!alive)return;show(next.proposal);
      if(p.kind==='missed'&&next.proposal?.status==='confirmed')await refresh();});}
   }else if(p.status==='confirmed'){
    // Missed session: the server text names the chosen option and the restart week.
    el('p',p.kind==='missed'?(p.confirmation||t('confirmedMissed',lang)):t('confirmed',lang),'ya-outcome',box);
    if(p.trainer_note)el('p',t('trainerNote',lang),'ya-note',box);
    renderRegister(box,p);
   }else if(['declined','stale','superseded'].includes(p.status))el('p',t(p.status,lang),'ya-outcome',box);
  }
  function renderForm(){
   const form=el('form',null,'ya-form',body);form.dataset.mode=mode;
   el('p',words.modeIntro[mode][lang],'ya-intro',form);
   const fields=[];
   if(mode==='missed'){
    const list=data.missed.route==='A'?data.sessions.filter(s=>s.source==='plan'):data.missed.candidates;
    if(!list.length){el('p',t('noMissed',lang),'ya-note',form);return;}
    // Plan titles often already name the day ("Training maandag"): add the day only when missing.
    const withDay=s=>{const title=pick(s.title,lang),d=s.day?words.dayNames[s.day][lang]:'';return d&&!title.toLowerCase().includes(d.toLowerCase())?title+' · '+d:title;};
    fields.push(select(form,t('missedSession',lang),'session',list.map(s=>[s.key,withDay(s)])));
    fields.push(select(form,t('weeks',lang),'weeks',data.missed.weeks_options.map((w,i)=>[w,words.weekOptions[i][lang]]),0));
   }else{
    const sessions=mode==='short'?data.sessions.filter(s=>s.can_short):data.sessions;
    if(mode==='short'&&data.sessions.some(s=>!s.can_short))el('p',t('noShort',lang),'ya-note',form);
    const s=select(form,t('session',lang),'session',sessions.map(x=>[x.key,sessionText(x)]));
    const demo=sessions.find(x=>x.source==='synthetic_demo');
    if(mode==='short'&&demo&&sessions.every(x=>x.source==='synthetic_demo'||x.planned_minutes<=Math.min(...data.minute_options)))s.value=demo.key;
    if(mode==='short'){const mf=el('fieldset',null,'ya-minutes',form);el('legend',t('minutes',lang),null,mf);
     data.minute_options.forEach((m,i)=>{const lab=el('label',null,'ya-chip',mf);const r=el('input',null,null,lab);r.type='radio';r.name='minutes';r.value=String(m);if(m===20||i===0&&!data.minute_options.includes(20))r.checked=true;el('span',minutesText(m,lang),null,lab);});}
    if(mode==='light'){const sf=el('fieldset',null,'ya-scores',form);
     for(const k of ['sleep','energy','recovery'])select(sf,words.scores[k][lang],'score-'+k,[['',t('noScore',lang)],...Array.from({length:10},(_,i)=>[i+1,String(i+1)])],k==='recovery'&&data.checkin?.recovery?data.checkin.recovery.value:'');
     if(data.checkin?.recovery)el('p',fill(t('lastCheckin',lang),data.checkin.recovery),'ya-note',form);
     const cf=el('fieldset',null,'ya-complaint',form);checkbox(cf,t('complaint',lang),'complaint','yes',false);}
    if(mode==='short'||mode==='substitute'){const ef=el('fieldset',null,'ya-equipment',form);el('legend',t('equipment',lang),null,ef);
     const paint=()=>{ef.querySelectorAll('label').forEach(x=>x.remove());const cur=data.sessions.find(x=>x.key===s.value);
      for(const id of cur?.equipment||[])checkbox(ef,(words.equipmentNames[id]||[id,id,id])[lang],'equipment',id,true);};
     s.onchange=()=>{paint();ef.querySelectorAll('input').forEach(i=>{i.defaultChecked=true;});};paint();}
    if(mode==='short'){const of=el('fieldset',null,'ya-options',form);checkbox(of,t('supersets',lang),'supersets','yes',true);checkbox(of,t('substitutions',lang),'substitutions','yes',true);}
   }
   settle(form);
   const submit=el('button',t('make',lang),'ya-primary',form);submit.type='submit';
   form.onsubmit=e=>{e.preventDefault();guard([submit],async()=>{
    const q=n=>form.querySelector(n),session=q('select[name=session]').value,input={kind:mode,session,language:code};
    if(mode==='short')Object.assign(input,{minutes:Number(q('input[name=minutes]:checked')?.value),equipment:[...form.querySelectorAll('input[name=equipment]:checked')].map(x=>x.value),
     supersets:q('input[name=supersets]').checked,substitutions:q('input[name=substitutions]').checked});
    if(mode==='substitute')input.equipment=[...form.querySelectorAll('input[name=equipment]:checked')].map(x=>x.value);
    if(mode==='light'){const sc=k=>{const v=q(`select[name=score-${k}]`).value;return v===''?null:Number(v);};
     Object.assign(input,{scores:{sleep:sc('sleep'),energy:sc('energy'),recovery:sc('recovery')},complaint:q('input[name=complaint]').checked});}
    if(mode==='missed')input.weeks_without_training=Number(q('select[name=weeks]').value);
    let next;
    try{next=await propose(input);}catch(e){if(alive)show(null);throw e;} // the old proposal is no longer valid to act on
    if(!alive)return;settle(form);show(next.proposal);});};
  }
  function renderHistory(){
   if(!data.registrations?.length)return;
   const box=el('details',null,'ya-history',body);el('summary',t('history',lang),null,box);const ul=el('ul',null,'ya-list',box);
   for(const r of data.registrations){const n=r.exercises.reduce((a,x)=>a+x.sets.filter(s=>s.completed).length,0),tt=r.exercises.reduce((a,x)=>a+x.sets.length,0);
    const li=el('li',null,null,ul);li.dataset.youriRegistration=r.id;
    el('strong',`${r.date} · ${r.session.title}`,null,li);
    el('span',` — ${t('marker',lang)} (${words.kinds[r.kind][lang]}); ${completedText(n,tt,lang)}`,null,li);}
  }
  function renderAll(){
   body.replaceChildren();
   if(data.gate.trial?.status==='active')el('p',t('trial',lang),'ya-tag',body);
   el('p',t('intro',lang),'ya-intro',body);
   const tabs=el('div',null,'ya-modes',body);tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t('subtitle',lang));
   for(const m of MODES){const b=el('button',words.modes[m][lang],null,tabs);b.type='button';b.dataset.youriMode=m;b.setAttribute('aria-pressed',String(m===mode));
    b.onclick=()=>{if(busy||m===mode)return;mode=m;status.textContent='';renderAll();};}
   renderForm();body.append(result);
   if(own(data.proposal)&&data.proposal.kind===mode)renderResult(data.proposal);else result.replaceChildren();
   el('p',t('listStatus',lang),'ya-note',body);
   renderHistory();
  }
  read().then(d=>{
   if(!alive)return;data=d;
   if(d.gate.status!=='available'){body.replaceChildren();const p=el('p',lockedText(d.gate.reason,lang),'ya-locked',body);p.dataset.youriGate=d.gate.reason;root.dataset.youriGate=d.gate.status;return;}
   root.dataset.youriGate='available';if(own(d.proposal)&&MODES.includes(d.proposal.kind))mode=d.proposal.kind;if(wanted)mode=wanted;renderAll();
  }).catch(()=>{if(alive){body.textContent=t('failed',lang);root.dataset.youriGate='error';}});
  // Opens one mode from outside (Vandaag offer "Laat zien" -> 'short'), exactly
  // like pressing its button; asked before the card loaded, it applies on load.
  function showMode(m){
   if(!alive||!MODES.includes(m))return false;
   if(!data){wanted=m;return true;}
   if(data.gate.status!=='available'||busy)return false;
   if(m!==mode){mode=m;status.textContent='';renderAll();}
   return true;
  }
  return {destroy(){alive=false;host.replaceChildren();},showMode};
 }

 // Trainer side (OB-9): short notes about one-day changes a PT client confirmed.
 function createTrainerNotes({document,host,language,read,seen}){
  let alive=true;const lang=L(language());
  const root=document.createElement('section');root.className='fmz-youri-ai fmz-youri-trainer';root.setAttribute('aria-labelledby','youri-trainer-title');host.append(root);
  const el=(tag,text,cls,parent=root)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;parent.append(n);return n;};
  const head=el('div',null,'ya-head');const img=el('img',null,'ya-avatar',head);img.alt='';img.width=56;img.height=56;img.src='/youri-ai-avatar.webp';
  const h=el('h2',t('trainerTitle',lang),null,head);h.id='youri-trainer-title';
  el('p',t('trainerIntro',lang),'ya-note');const list=el('ul',null,'ya-list ya-notes');
  const paint=data=>{list.replaceChildren();if(!data.notes.length){el('li',t('trainerEmpty',lang),null,list);return;}
   for(const n of data.notes){const li=el('li',null,null,list);li.dataset.youriNote=n.id;li.dataset.status=n.status;el('strong',n.day+' · ',null,li);el('span',pick(n.text,lang),null,li);
    if(n.status!=='seen'){const b=el('button',t('seen',lang),null,li);b.type='button';b.onclick=async()=>{b.disabled=true;try{await seen(n.id);paint(await read());}catch{b.disabled=false;}};}
    else el('span',' ('+t('isSeen',lang)+')','ya-note',li);}};
  read().then(d=>{if(alive)paint(d);}).catch(()=>{if(alive)list.textContent=t('failed',lang);});
  return {destroy(){alive=false;host.replaceChildren();}};
 }
 return {create,createTrainerNotes,words,lockedText,MODES,setsText,completedText,minutesText};
});
