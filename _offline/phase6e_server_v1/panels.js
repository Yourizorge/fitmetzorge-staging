'use strict';
const FMZPanels=(()=>{
const words={progress:['Voortgang','Progress','Fortschritt'],settings:['Instellingen','Settings','Einstellungen'],
 historical:['Historische workout registreren','Record historical workout','Historisches Training erfassen'],start12:['Workout starten / corrigeren','Start / correct workout','Training starten / korrigieren'],finish12:['Workout expliciet afronden','Explicitly finish workout','Training ausdrücklich abschließen'],
 ready:['Nog niet gestart','Not started','Noch nicht gestartet'],started:['Gestart; nog niet afgerond','Started; not finished','Gestartet; nicht abgeschlossen'],finished:['Afgerond','Finished','Abgeschlossen'],
 partialWorkout:['Gedeeltelijk geregistreerd; geen bewijs van een volledig uitgevoerde workout.','Partially recorded; not evidence of a fully performed workout.','Teilweise erfasst; kein Nachweis eines vollständig ausgeführten Trainings.'],
 historicalNote:['Afzonderlijke oorspronkelijke sessiesnapshot; geen uitvoering van het huidige plan.','Separate original session snapshot, not execution of the current plan.','Separater ursprünglicher Sitzungssnapshot, keine Ausführung des aktuellen Plans.'],
 preferences:['Persoonlijke voorkeuren','Personal preferences','Persönliche Vorlieben'],exercise:['Oefening','Exercise','Übung'],day:['Dag','Day','Tag'],food:['Product','Food','Lebensmittel'],
 missing_allergies:['Allergiegegevens ontbreken. Er is geen nieuw voorstel gemaakt.','Allergy information is missing. No new proposal was created.','Allergieangaben fehlen. Es wurde kein neuer Vorschlag erstellt.'],
 food_source:['Deze productversie hoort niet bij de toegestane bron.','This food version does not match the allowed source.','Diese Lebensmittelversion gehört nicht zur zulässigen Quelle.'],
 favorites:['Graag doen','Preferred exercises','Bevorzugte Übungen'],excluded:['Niet doen','Excluded exercises','Ausgeschlossene Übungen'],
 equipment:['Beschikbaar materiaal','Available equipment','Verfügbare Geräte'],frequency:['Trainingen per week','Workouts per week','Trainings pro Woche'],
 allergies:['Allergieën','Allergies','Allergien'],known:['Expliciet bekend','Explicitly known','Ausdrücklich bekannt'],unknown:['Onbekend','Unknown','Unbekannt'],
 language:['Taal','Language','Sprache'],theme:['Thema','Theme','Design'],units:['Eenhedenweergave','Unit display','Einheitenanzeige'],
 metric:['Metrisch','Metric','Metrisch'],imperial:['Imperiaal','Imperial','Imperial'],
 sourceUnits:['Bron- en invoereenheden blijven ongewijzigd.','Source and input units remain unchanged.','Quell- und Eingabeeinheiten bleiben unverändert.'],
 noRule:['Geen passende actuele bronregel. Het bestaande plan is bewaard; er is geen nieuw voorstel.','No matching current source rule. The existing plan is preserved; there is no new proposal.','Keine passende aktuelle Quellregel. Der bestehende Plan bleibt erhalten; kein neuer Vorschlag.'],
 missingWindow:['Nog geen complete vergelijkbare registratiereeks.','No complete comparable record series yet.','Noch keine vollständige vergleichbare Eintragsreihe.'],
 plannedTotal:['Gepland totaal, geen gegeten hoeveelheid','Planned total, not consumed amount','Geplante Summe, keine verzehrte Menge'],
 uncertain:['Opslag nog niet bevestigd. Controleer dezelfde aanvraag; maak geen tweede wijziging.','Save not confirmed. Check the same request; do not create a second change.','Speicherung nicht bestätigt. Dieselbe Anfrage prüfen; keine zweite Änderung erstellen.'],
 retry:['Dezelfde aanvraag controleren','Check same request','Dieselbe Anfrage prüfen'],
 savedReadFailed:['Opgeslagen; het bijgewerkte overzicht kon niet worden geladen.','Saved; the updated overview could not be loaded.','Gespeichert; die aktualisierte Übersicht konnte nicht geladen werden.'],
 recordHistory:['Registratiehistorie','Registration history','Eintragsverlauf'],
 historyOpen:['Details bekijken','View details','Details ansehen'],historyClose:['Sluiten · invoer behouden','Close · keep input','Schließen · Eingaben behalten'],
 historyReadOnly:['Alleen-lezen registratie uit de oorspronkelijke sessiesnapshot. Dit wijzigt je invoer of plan niet en bewijst niet dat de workout is afgerond.','Read-only record from the original session snapshot. This does not change your input or plan and does not prove that the workout was finished.','Schreibgeschützter Eintrag aus dem ursprünglichen Sitzungssnapshot. Eingaben und Plan bleiben unverändert; dies ist kein Nachweis eines abgeschlossenen Trainings.'],
 historyEmpty:['Nog geen opgeslagen registratieversies voor deze sessie.','No saved registration versions for this session yet.','Noch keine gespeicherten Eintragsversionen für diese Sitzung.'],
 historyUnavailable:['Deze registratie past niet bij de beschikbare oorspronkelijke bron. Details kunnen niet betrouwbaar worden getoond. Je huidige invoer blijft behouden.','This record does not match the available original source. Details cannot be shown reliably. Your current input is kept.','Dieser Eintrag passt nicht zur verfügbaren ursprünglichen Quelle. Details können nicht zuverlässig angezeigt werden. Aktuelle Eingaben bleiben erhalten.'],
 historyVersion:['Registratieversie','Registration version','Eintragsversion'],historyPlan:['Oorspronkelijke planversie','Original plan version','Ursprüngliche Planversion'],
 historyPlanned:['Oorspronkelijk gepland','Originally planned','Ursprünglich geplant'],historyActual:['Vastgelegde waarden','Recorded values','Erfasste Werte'],
 historyMarked:['Als geregistreerd gemarkeerd','Marked as recorded','Als erfasst markiert'],historyUnmarked:['Niet als geregistreerd gemarkeerd','Not marked as recorded','Nicht als erfasst markiert'],
 historyAbsent:['Deze set ontbreekt in deze registratieversie.','This set is absent from this registration version.','Dieser Satz fehlt in dieser Eintragsversion.'],
 historyConfirmed:['Bevestigde invoer volgens bron','Confirmed input according to source','Bestätigte Eingabe laut Quelle'],historyDisputed:['Betwiste invoer volgens bron','Disputed input according to source','Umstrittene Eingabe laut Quelle'],
 historyMissing:['Ontbreekt','Missing','Fehlt'],historySet:['Set','Set','Satz'],historyWeight:['Gewicht','Weight','Gewicht'],historyReps:['Herhalingen','Repetitions','Wiederholungen']};
const historyEscape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const historyWord=(key,language)=>words[key]?.[language]||words[key]?.[0]||key;
function historyRows(view){
 if(view?.role!=='member'||!view.actor||view.capabilities?.registration12!==true||view.state?.slice!=='registration12'||!Array.isArray(view.state.registrations))return null;
 const records=view.state.registrations,seen=new Set();
 for(const r of records){if(!r||!Number.isSafeInteger(r.revision)||r.revision<1||seen.has(r.revision)||!Array.isArray(r.sets))return null;seen.add(r.revision);}
 return records;
}
function historyIndex(view,language){
 const records=historyRows(view),w=k=>historyWord(k,language),e=historyEscape;
 const title=`<section data-registration-history><h2>${w('recordHistory')}</h2>`;
 if(!records)return title+`<p class="warning" role="status">${w('historyUnavailable')}</p></section>`;
 if(!records.length)return title+`<p data-history-empty>${w('historyEmpty')}</p></section>`;
 return title+`<p>${w('historyReadOnly')}</p><ul class="history-version-list">${records.map(r=>`<li><button type="button" data-history-revision="${r.revision}" aria-haspopup="dialog" aria-controls="registration-history-dialog">${w('historyOpen')} · ${w('historyVersion')} ${e(r.revision)}</button></li>`).join('')}</ul><dialog id="registration-history-dialog" aria-labelledby="registration-history-title"></dialog></section>`;
}
function historyDetail(view,revision,language){
 const w=k=>historyWord(k,language),e=historyEscape,unavailable=()=>({ok:false,html:`<p class="warning" data-history-unavailable>${w('historyUnavailable')}</p>`});
 try{
  const records=historyRows(view),s=view.state,snap=s.snapshot,r=records?.find(row=>row.revision===revision);
  if(!r||!snap||!Array.isArray(snap.exercises)||!snap.exercises.length||!s.draft||
     r.source_hash!==s.source||typeof s.source!=='string'||!/^[a-f0-9]{64}$/.test(s.source)||
     r.snapshot_id!==snap.id||r.session_id!==snap.session_id||r.subject_id!==snap.subject_id||
     r.snapshot_hash!==s.draft.snapshot_hash||r.workspace_id!==s.draft.workspace_id||
     !/^[a-f0-9]{64}$/.test(r.snapshot_hash)||!Number.isSafeInteger(snap.plan_ref?.revision))return unavailable();
  const planned=new Map(),actual=new Map(),nullable=n=>n===null||typeof n==='number'&&Number.isFinite(n)&&n>=0;
  for(const exercise of snap.exercises){
   if(typeof exercise.exercise_id!=='string'||!Array.isArray(exercise.sets))return unavailable();
   for(const set of exercise.sets){const key=JSON.stringify([exercise.exercise_id,set.index]);
    if(planned.has(key)||!Number.isSafeInteger(set.index)||set.index<1||!['kg','lb'].includes(set.load?.unit)||!nullable(set.load.value)||!Number.isSafeInteger(set.reps?.min)||!Number.isSafeInteger(set.reps?.max)||set.reps.min<0||set.reps.max<set.reps.min||!nullable(set.rir)||!nullable(set.rpe))return unavailable();
    planned.set(key,{exercise:exercise.exercise_id,set});
   }
  }
  if(!planned.size)return unavailable();
  for(const set of r.sets){const key=JSON.stringify([set.exercise_id,set.set_index]),p=planned.get(key);
   if(!p||actual.has(key)||set.subject_id!==snap.subject_id||set.session_id!==snap.session_id||set.snapshot_id!==snap.id||typeof set.completed!=='boolean'||!['confirmed','disputed'].includes(set.quality)||set.load?.unit!==p.set.load.unit||!nullable(set.load.value)||!nullable(set.reps)||set.reps!==null&&!Number.isSafeInteger(set.reps)||!nullable(set.rir)||!nullable(set.rpe))return unavailable();
   actual.set(key,set);
  }
  const value=n=>n===null?w('historyMissing'):e(n),caption=id=>({'syn-squat':['Squat','Squat','Kniebeuge'],'syn-row':['Roeien','Row','Rudern'],'syn-press':['Drukken','Press','Drücken']})[id]?.[language]||id;
  const measurements=(set,isPlan)=>`<dl><dt>${w('historyWeight')}</dt><dd>${value(set.load.value)} ${e(set.load.unit)}</dd><dt>${w('historyReps')}</dt><dd>${isPlan?`${e(set.reps.min)}–${e(set.reps.max)}`:value(set.reps)}</dd><dt>RIR</dt><dd>${value(set.rir)}</dd><dt>RPE</dt><dd>${value(set.rpe)}</dd></dl>`;
  const marked=r.sets.filter(set=>set.completed).length;
  const html=`<p data-history-summary>${w('historyVersion')} ${e(r.revision)} · ${marked}/${planned.size} ${w('historyMarked')}</p><p class="small">${w('historyPlan')} ${e(snap.plan_ref.revision)} · ${e(snap.workout_id)}</p>`+[...planned].map(([key,p])=>{
   const a=actual.get(key);return `<article data-history-set><h3>${e(caption(p.exercise))} · ${w('historySet')} ${e(p.set.index)}</h3><div class="history-measurements"><section><h4>${w('historyPlanned')}</h4>${measurements(p.set,true)}</section><section><h4>${w('historyActual')}</h4>${a?`${measurements(a,false)}<p>${w(a.completed?'historyMarked':'historyUnmarked')}</p><p class="small">${w(a.quality==='confirmed'?'historyConfirmed':'historyDisputed')}</p>`:`<p>${w('historyAbsent')}</p>`}</section></div></article>`;
  }).join('');
  return {ok:true,html};
 }catch(_){return unavailable();}
}
function historyDialog(view,revision,language){
 const records=historyRows(view)||[],w=k=>historyWord(k,language);
 return `<div class="history-dialog-heading"><h2 id="registration-history-title" tabindex="-1">${w('recordHistory')}</h2><button type="button" data-history-close>${w('historyClose')}</button></div><p>${w('historyReadOnly')}</p><label for="history-revision-select">${w('historyVersion')}<select id="history-revision-select">${records.map(r=>`<option value="${r.revision}" ${r.revision===revision?'selected':''}>${w('historyVersion')} ${r.revision}</option>`).join('')}</select></label><p data-history-status role="status" aria-live="polite"></p><div data-history-body></div>`;
}
function panel(s,current,tab,h){
 const {esc,t,label,num,language,views}=h,w=k=>words[k]?.[language]||t(k),p=s.review?.target||s.active;
 const totals=v=>v?Object.entries(v).map(([k,n])=>`${esc(k)}: ${n/1000} ${k==='energy'?'kcal':'g'}`).join(' · '):t('missing');
 const select=(name,values,value)=>`<label>${w(name)}<select name="${name}">${values.map(([id,name])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(label(name))}</option>`).join('')}</select></label>`;
 const checks=(name,values,selected)=>`<fieldset><legend>${w(name)}</legend>${values.map(([id,caption])=>`<label class="check"><input type="checkbox" name="${name}" value="${esc(id)}" ${selected.includes(id)?'checked':''}>${esc(label(caption))}</label>`).join('')}</fieldset>`;
 if(tab==='training'&&!current.capabilities.full_day21){
  let html=`<h2>${t('planned')}</h2>`;
  for(const [si,session] of p.training.sessions.entries()){
   html+=`<section><h3>${esc(label(session.day))}</h3>${s.route==='B'?`<form data-session="${si}"><div class="row">${select('day',s.pair.training.fixture.intake.days.map(x=>[x,x]),session.day)}<button>${t('review')}</button></div></form>`:''}`;
   for(const [ei,e] of session.exercises.entries()){
    const opt=s.editorOptions.training[si]?.[ei];
    html+=`<article><p>${esc(label(e.label||e.exercise))} · ${e.sets} × ${e.reps} · ${esc(h.weight?h.weight(e.load,e.requestedUnit):e.load??t('missing'))} · ${e.rest} s</p><p class="small">${esc(e.rule)} v${e.ruleVersion}</p>`;
    if(s.route==='B'&&opt)html+=`<form data-exercise="${si}:${ei}">${select('exercise',opt.choices.map(x=>[x.id,x.name]),e.exercise)}<div class="fields">${num('sets',e.sets,'min="1" step="1"')}${num('reps',e.reps,'min="1" step="1"')}${num('rest',e.rest,'min="0" step="1"')}${num('rir',e.rir,'min="0" max="10" step="1"')}${num('rpe',e.rpe,'min="1" max="10" step="0.5"')}</div><button>${t('review')}</button></form>`;
    html+='</article>';
   }
   html+='</section>';
  }
  if(s.editorOptions.reason&&s.route==='B')html+=`<p class="warning">${w('noRule')}</p>`;
  for(const v of views.filter(v=>v.capabilities.registration12))html+=`<section><h2>${w('historical')}</h2><p>${w('historicalNote')}</p><button data-workspace="${esc(v.workspace)}">${w('historical')}</button></section>`;
  return html;
 }
 if(tab==='nutrition'&&!current.capabilities.full_day21){
  const n=p.nutrition;if(!n)return `<p>${t('missing')}</p>`;
  return `<h2>${w('plannedTotal')}</h2><p>${totals(n.total)}</p><p>Δ ${totals(n.difference)}</p><p class="small">${esc(n.ruleId)} v${n.ruleVersion} · ${t('note')}</p>`+n.meals.map((m,mi)=>`<section><h2>${esc(m.moment)} · ${esc(label(m.name))}</h2><p>${totals(m.totals)}</p>${m.items.map((i,ii)=>`<article><h3>${esc(label(i.name))}</h3><p>${i.grams} g · ${esc(i.food)} v${i.foodVersion}</p><p>${totals(i.nutrients)}</p>${s.route==='B'?`<form data-portion="${mi}:${ii}"><div class="row">${select('food',i.alternatives.map(a=>[a.id,s.pair.nutrition.fixture.catalog.foods.find(f=>f.id===a.id)?.name||a.id]),i.food)}${num('grams',i.grams,`min="${i.bounds.min}" max="${i.bounds.max}" step="${i.bounds.step}"`)}<button>${t('review')}</button></div></form>`:''}</article>`).join('')}</section>`).join('');
 }
 if(tab==='intake'&&s.route==='B'){
  const f=s.pair.training.fixture,i=f.intake,n=s.pair.nutrition.fixture.intake;
  const choices=f.catalog.exercises.map(e=>[e.id,e.label]);
  return `<form id="intake-form"><h2>${w('preferences')}</h2><div class="form-grid">${select('goal',['fitness','strength','muscle'].map(x=>[x,x]),i.goal)}${select('experience',['beginner','experienced'].map(x=>[x,x]),i.experience)}${num('minutes',i.minutes,'min="0" step="1"')}${num('frequency',i.frequency,'min="1" step="1"')}</div>${checks('days',['mon','tue','wed','thu','fri','sat','sun'].map(x=>[x,x]),i.days)}${checks('equipment',[...new Set(f.catalog.exercises.map(x=>x.equipment))].map(x=>[x,x]),i.equipment)}${checks('favorites',choices,i.favorites)}${checks('excluded',choices,i.excluded)}<div class="row"><label class="check"><input type="checkbox" name="rir" ${i.rir?'checked':''}>RIR</label><label class="check"><input type="checkbox" name="rpe" ${i.rpe?'checked':''}>RPE</label></div><fieldset><legend>${w('allergies')}</legend>${select('allergyStatus',[['known',w('known')],['missing',w('unknown')]],n.allergies.status)}<label>${w('allergies')}<input name="allergies" value="${esc((n.allergies.value||[]).join(', '))}"></label></fieldset><button>${t('save')}</button></form><div class="actions"><button data-action="build">${t('build')}</button><button data-action="revoke">${t('revoke')}</button></div>`;
 }
 if(tab==='progress')return `<h2>${w('progress')}</h2><dl>${Object.entries(s.progress).filter(([k,v])=>typeof v==='number').map(([k,v])=>`<dt>${esc(({planVersions:t('history'),planVersion:t('planned'),registrationVersions:t('recorded'),recoveryVersions:t('recovery'),intakeVersions:t('intake')})[k])}</dt><dd>${v}</dd>`).join('')}</dl><h2>${t('facts')}</h2>${s.comparison?s.comparison.facts.map(f=>`<p>${esc(f.metric)} · ${JSON.stringify(f.delta)} ${esc(f.unit)}</p>`).join(''):`<p>${w('missingWindow')}</p>`}<button data-tab="history">${t('history')}</button>`;
 if(tab==='settings')return `<form data-preferences><h2>${w('settings')}</h2><div class="form-grid">${select('language',[['nl','Nederlands'],['en','English'],['de','Deutsch']],s.preferences.language)}${select('theme',[['light',t('light')],['dark',t('dark')]],s.preferences.theme)}${select('units',[['metric',w('metric')],['imperial',w('imperial')]],s.preferences.units)}</div><p>${w('sourceUnits')}</p><button>${t('save')}</button></form>${FMZAccountCenter.notifications(current,language,t)}<p><button type="button" data-account-tab="account">${t('account')}</button></p>`;
 return null;
}
return {words,panel,historyRows,historyIndex,historyDetail,historyDialog};})();
if(typeof module!=='undefined')module.exports=FMZPanels;
