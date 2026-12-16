'use strict';
const FMZPanels=(()=>{
const recoveryWords={
 title:['Herstelregistratie controleren','Review recovery record','Erholungseintrag prüfen'],check:['Waarde controleren','Review value','Wert prüfen'],save:['Deze registratie bewaren','Save this record','Diesen Eintrag speichern'],cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],
 intro:['Controleer de datum en waarde. Een leeg veld betekent ontbrekend, niet nul.','Check the date and value. An empty field means missing, not zero.','Datum und Wert prüfen. Ein leeres Feld bedeutet fehlend, nicht Null.'],
 boundary:['Alleen deze registratie wordt gewijzigd. Eerdere versies blijven behouden. Een oud voorstel kan vervallen; een nieuw voorstel moet je apart beoordelen en toepassen. Dit is geen medisch advies.','Only this record changes. Earlier versions are retained. An old proposal may become invalid; review and apply any new proposal separately. This is not medical advice.','Nur dieser Eintrag wird geändert. Frühere Versionen bleiben erhalten. Ein alter Vorschlag kann ungültig werden; neue Vorschläge separat prüfen und anwenden. Dies ist kein medizinischer Rat.'],
 sleep:['Slaap (minuten)','Sleep (minutes)','Schlaf (Minuten)'],recovery:['Herstelgevoel (1–10)','Recovery feeling (1–10)','Erholungsgefühl (1–10)'],missing:['Ontbreekt','Missing','Fehlt'],date:['Datum','Date','Datum'],before:['Bewaarde waarde','Saved value','Gespeicherter Wert'],after:['Jouw invoer','Your input','Deine Eingabe'],
 clearing:['Je maakt deze waarde expliciet ontbrekend. Dit wist eerdere registratieversies niet.','You are explicitly marking this value as missing. Earlier record versions are not erased.','Du markierst diesen Wert ausdrücklich als fehlend. Frühere Eintragsversionen werden nicht gelöscht.'],
 invalid:['Gebruik hele minuten (0–1440) of een heel herstelcijfer (1–10). Leeg blijft ontbrekend; je invoer is behouden.','Use whole minutes (0–1440) or a whole recovery score (1–10). Empty stays missing; your input is retained.','Ganze Minuten (0–1440) oder einen ganzzahligen Erholungswert (1–10) eingeben. Leer bleibt fehlend; deine Eingabe bleibt erhalten.'],
 unavailable:['Deze registratie kan met de huidige bron of toegang niet worden gewijzigd.','This record cannot be changed with the current source or access.','Dieser Eintrag kann mit der aktuellen Quelle oder dem aktuellen Zugriff nicht geändert werden.'],
 unchanged:['Deze waarde is gelijk aan de bewaarde waarde. Er is niets verstuurd.','This value matches the saved value. Nothing was sent.','Dieser Wert entspricht dem gespeicherten Wert. Es wurde nichts gesendet.'],
 changed:['De bron, invoer of sessie is veranderd. Controleer opnieuw.','The source, input or session changed. Review again.','Quelle, Eingabe oder Sitzung haben sich geändert. Erneut prüfen.'],
 sending:['Registratie verwerken…','Processing record…','Eintrag wird verarbeitet…'],
 pending:['Een eerdere aanvraag of lokaal concept blijft behouden. Controleer die eerst; er wordt geen nieuwe registratie verstuurd.','An earlier request or local draft is retained. Review it first; no new record is sent.','Eine frühere Anfrage oder ein lokaler Entwurf bleibt erhalten. Zuerst prüfen; kein neuer Eintrag wird gesendet.'],
 otherEdits:['Ook andere velden zijn gewijzigd. Alleen deze registratie wordt verstuurd.','Other fields have also changed. Only this record will be sent.','Weitere Felder wurden ebenfalls geändert. Nur dieser Eintrag wird gesendet.'],
 discardOthers:['De overige onbewaarde wijzigingen bij herlezing verwerpen','Discard the other unsaved changes when reloading','Andere ungespeicherte Änderungen beim erneuten Laden verwerfen'],
 notConfirmed:['Bewaren is hier niet bevestigd. Je invoer blijft staan. Controleer de melding en het eventuele lokale concept; er volgt geen automatische herhaling.','Saving is not confirmed here. Your input is retained. Check the message and any local draft; there is no automatic retry.','Speichern ist hier nicht bestätigt. Deine Eingabe bleibt erhalten. Meldung und gegebenenfalls lokalen Entwurf prüfen; keine automatische Wiederholung.'],
 saved:['De juiste registratieversie is teruggelezen. Het actieve plan en eerdere historie zijn behouden.','The matching record version was read back. The active plan and earlier history were preserved.','Die passende Eintragsversion wurde zurückgelesen. Aktiver Plan und früherer Verlauf blieben erhalten.'],
 unverified:['De antwoordgegevens bevestigen deze wijziging niet. Controleer de verbinding en lees opnieuw; geen automatische herhaling.','The returned data does not confirm this change. Check the connection and read again; no automatic retry.','Die Antwortdaten bestätigen diese Änderung nicht. Verbindung prüfen und erneut lesen; keine automatische Wiederholung.'],
 facts:['Wat de gelezen registraties laten zien','What the read records show','Was die gelesenen Einträge zeigen'],
 noFacts:['Er is geen volledige, brongebonden vergelijking beschikbaar. Ontbrekende waarden worden niet aangevuld.','No complete source-bound comparison is available. Missing values are not filled in.','Kein vollständiger quellengebundener Vergleich verfügbar. Fehlende Werte werden nicht ergänzt.'],
 previous:['Gemiddelde eerste drie dagen','Average of first three days','Durchschnitt der ersten drei Tage'],recent:['Gemiddelde laatste drie dagen','Average of last three days','Durchschnitt der letzten drei Tage'],difference:['Verschil','Difference','Unterschied'],
 approximate:['Gemiddelden afgerond op maximaal twee decimalen; geen hersteladvies of automatisch gewijzigd plan.','Averages rounded to at most two decimals; no recovery advice or automatically changed plan.','Durchschnitte auf höchstens zwei Dezimalstellen gerundet; keine Erholungsempfehlung oder automatische Planänderung.'],
 minutes:['minuten','minutes','Minuten'],points:['punten (1–10)','points (1–10)','Punkte (1–10)'],details:['Brondetails','Source details','Quelldetails'],version:['Versie','Version','Version'],
 proposal:['Bekijk het afzonderlijke check-invoorstel','Review the separate check-in proposal','Separaten Check-in-Vorschlag prüfen'],notice:['Bekijk meldingen en feiten op Vandaag','View notifications and facts on Today','Mitteilungen und Fakten unter Heute ansehen']
};
const recoveryEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function recoveryBinding(view,id,epoch){
 const s=view?.state,rows=s?.recovery?.rows,row=Array.isArray(rows)&&rows.find(r=>r.id===id);
 if(view?.role!=='member'||view.capabilities?.full_day21!==false||view.capabilities?.registration12||s?.consent!==true||!view.actor||!view.workspace||!Number.isSafeInteger(view.version)||!row||rows.filter(r=>r.id===id).length!==1||!['sleep','recovery'].includes(row.metric)||!Number.isSafeInteger(row.version)||!Number.isSafeInteger(row.day)||!Array.isArray(s.recoveryHistory)||!Array.isArray(s.history)||!Number.isFinite(s.clock)||!Number.isFinite(s.recovery.sources?.expires)||s.clock>=s.recovery.sources.expires)return null;
 return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,raw:JSON.stringify(view),row:structuredClone(row),state:structuredClone(s)};
}
function recoveryInput(binding,raw){
 if(!binding||typeof raw!=='string')return null;
 const value=raw===''?null:Number(raw),min=binding.row.metric==='sleep'?0:1,max=binding.row.metric==='sleep'?1440:10;
 if(raw!==''&&(raw.trim()===''||!Number.isSafeInteger(value)||value<min||value>max))return null;
 return {id:binding.row.id,version:binding.row.version,value};
}
function recoveryCurrent(binding,view,epoch){return !!binding&&binding.epoch===epoch&&view?.actor===binding.actor&&view.workspace===binding.workspace&&JSON.stringify(view)===binding.raw;}
function recoveryConfirmed(b,view,epoch,data){
 const s=view?.state,old=b?.state;if(!b||epoch!==b.epoch||view?.actor!==b.actor||view.workspace!==b.workspace||view.role!=='member'||s?.consent!==true||view.version!==b.version+1||!data||data.id!==b.row.id||data.version!==b.row.version||data.value===b.row.value||!recoveryEqual(recoveryInput(b,data.value===null?'':String(data.value)),data))return false;
 const expected=old.recovery.rows.map(r=>r.id===data.id?{...r,value:data.value,version:r.version+1}:r);
 const assessed=new Set(['sourceRevision','sourceGeneration','recovery','status','reason','recoveryHistory','notices','facts','audit','revision','sourceHash','review','progress','comparisonExample','proposal','member','trainer','comparison','unresolvedComparisons','editorOptions']);
 const preserved=[...new Set([...Object.keys(old),...Object.keys(s)])].filter(k=>!assessed.has(k)).every(k=>recoveryEqual(s[k],old[k]));
 const review=s.review,reviewBound=review===null||review?.kind==='checkin'&&review.source===s.sourceHash&&review.sourceRevision===s.sourceRevision&&review.base===s.active?.version&&review.member===false&&review.trainer===false&&review.restores===null&&recoveryEqual(review.rule,s.recovery?.rule)&&s.recovery?.rule?.status==='active'&&s.recovery.rule.expires>s.clock&&recoveryEqual(review.target?.cadence,{option:s.recovery.rule.option,at:s.recovery.agenda?.allowedTimes?.[0]})&&recoveryEqual(review.target?.training,s.active?.training)&&recoveryEqual(review.target?.nutrition,s.active?.nutrition);
 return preserved&&reviewBound&&s.proposal===null&&s.member===false&&s.trainer===false&&s.comparison===null&&s.revision===old.revision+1&&recoveryEqual(s.audit,[...old.audit,{revision:s.revision,action:'recovery',role:'member',source:s.sourceHash,plan:s.active?.version}])&&recoveryEqual(s.recovery,{...old.recovery,rows:expected})&&recoveryEqual(s.recoveryHistory,[...old.recoveryHistory,expected])&&s.sourceRevision===old.sourceRevision+1&&s.sourceGeneration===old.sourceGeneration+1&&typeof s.sourceHash==='string'&&/^[a-f0-9]{64}$/.test(s.sourceHash)&&s.sourceHash!==old.sourceHash;
}
function recoveryDate(day,language){return !Number.isSafeInteger(day)||!Number.isFinite(new Date(day).getTime())?recoveryWords.missing[language]:new Intl.DateTimeFormat(['nl','en','de'][language],{dateStyle:'medium',timeZone:'UTC'}).format(new Date(day));}
function recoveryDialog(b,data,language){
 const w=k=>recoveryWords[k][language],e=noticeEsc,value=v=>v===null?w('missing'):String(v);
 return `<h2 id="recovery-review-title" tabindex="-1">${w('title')}</h2><p>${w(b.row.metric)}</p><p>${w('boundary')}</p><dl><dt>${w('date')}</dt><dd>${e(recoveryDate(b.row.day,language))}</dd><dt>${w('before')}</dt><dd>${e(value(b.row.value))}</dd><dt>${w('after')}</dt><dd>${e(value(data.value))}</dd></dl>${data.value===null?`<p class="warning">${w('clearing')}</p>`:''}<details><summary>${w('details')}</summary><p>${e(b.row.id)} · ${w('version')} ${b.row.version}</p></details><p data-recovery-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-recovery-send>${w('save')}</button><button type="button" data-recovery-cancel>${w('cancel')}</button></div>`;
}
function recoveryFacts(view,language){
 const s=view?.state,w=k=>recoveryWords[k][language],e=noticeEsc,locale=['nl','en','de'][language],format=n=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n),rows=s?.recovery?.rows;
 const facts=Array.isArray(s?.facts)?s.facts:[];
 const valid=f=>{
  if(!['sleep','recovery'].includes(f?.metric)||!Array.isArray(rows)||rows.filter(r=>r.metric===f.metric).length!==6||new Set(rows.map(r=>r.id)).size!==rows.length||!Array.isArray(f.refs)||f.refs.length!==6||f.refs.some(r=>!r||!Number.isSafeInteger(r.day)||!Number.isFinite(new Date(r.day).getTime()))||new Set(f.refs.map(x=>x.id)).size!==6||f.previous?.divisor!==3||f.current?.divisor!==3||f.delta?.divisor!==3)return false;
  const found=f.refs.map(ref=>rows.find(r=>r.id===ref.id&&r.version===ref.version&&r.day===ref.day));
  if(found.some((r,i)=>!r||r.day!==Math.floor(s.clock/86400000)*86400000-(6-i)*86400000))return false;
  if(found.some((r,i)=>!r||r.metric!==f.metric||r.unit!==f.unit||r.unit!==(f.metric==='sleep'?'min':'score_1_10')||r.method!==(f.metric==='sleep'?'declared_sleep_minutes_v1':'self_report_1_10_v1')||r.coverage!=='complete'||r.quality!=='confirmed'||!Number.isSafeInteger(r.value)||r.value<(f.metric==='sleep'?0:1)||r.value>(f.metric==='sleep'?1440:10)||i>0&&r.day-found[i-1].day!==86400000))return false;
  const sums=[found.slice(0,3),found.slice(3)].map(xs=>xs.reduce((sum,r)=>sum+r.value,0));return f.previous.sum===sums[0]&&f.current.sum===sums[1]&&f.delta.numerator===sums[1]-sums[0];
 };
 const sources=s?.recovery?.sources,windowCurrent=Number.isSafeInteger(s?.clock)&&Number.isSafeInteger(sources?.issued)&&Number.isSafeInteger(sources?.expires)&&sources.issued<=s.clock&&s.clock<sources.expires&&Number.isSafeInteger(sources.version)&&sources.version>0;
 const comparable=windowCurrent&&facts.length===2&&new Set(facts.map(f=>f?.metric)).size===2&&facts.every(valid);
 return `<section class="recovery-facts" data-recovery-facts><h2>${w('facts')}</h2>${comparable?facts.map(f=>`<article><h3>${w(f.metric)}</h3><dl>${[['previous',f.previous.sum/3],['recent',f.current.sum/3],['difference',f.delta.numerator/3]].map(([k,n])=>`<dt>${w(k)}</dt><dd>${e(format(n))} ${w(f.metric==='sleep'?'minutes':'points')}</dd>`).join('')}</dl><details><summary>${w('details')}</summary><p>${e(recoveryDate(f.refs[0].day,language))} – ${e(recoveryDate(f.refs[5].day,language))}</p><p>${e(f.previous.sum)}/3 → ${e(f.current.sum)}/3; Δ ${e(f.delta.numerator)}/3</p><p>${f.refs.map(r=>e(r.id)+' v'+e(r.version)).join(' · ')}</p></details></article>`).join('')+`<p>${w('approximate')}</p>`:`<p data-recovery-incomplete>${w('noFacts')}</p>`}${comparable&&s?.review?.kind==='checkin'&&s.review.source===s.sourceHash&&s.review.sourceRevision===s.sourceRevision&&s.review.base===s.active?.version?`<button type="button" data-tab="review">${w('proposal')}</button>`:''}</section>`;
}
function recoveryForm(row,view,language){
 const w=k=>recoveryWords[k][language],e=noticeEsc,enabled=!!recoveryBinding(view,row.id,0),min=row.metric==='sleep'?0:1,max=row.metric==='sleep'?1440:10;
 return `<form class="record recovery-record" data-recovery="${e(row.id)}"><h3>${w(row.metric)}</h3><p>${e(recoveryDate(row.day,language))} · ${w('version')} ${e(row.version)}</p><div class="row"><label>${w(row.metric)}<input type="number" name="value" value="${e(row.value??'')}" min="${min}" max="${max}" step="1" ${enabled?'':'disabled'}></label><button type="submit" ${enabled?'':'disabled'}>${w('check')}</button></div></form>`;
}
const intakeWords={
 journey:['Van mogelijkheden naar beoordeeld plan','From availability to a reviewed plan','Von Möglichkeiten zum geprüften Plan'],check:['Wijzigingen controleren','Review changes','Änderungen prüfen'],title:['Intakewijziging controleren','Review intake change','Intakeänderung prüfen'],
 boundary:['Bewaren legt je invoer vast en maakt een eerder voorstel ongeldig. Het actieve plan verandert niet. Maak daarna afzonderlijk een nieuw voorstel; bevestigen en toepassen blijven aparte stappen.','Saving records your input and invalidates an earlier proposal. The active plan does not change. Then create a new proposal separately; confirming and applying remain separate steps.','Speichern erfasst deine Angaben und macht einen früheren Vorschlag ungültig. Der aktive Plan ändert sich nicht. Danach separat einen neuen Vorschlag erstellen; Bestätigen und Anwenden bleiben getrennte Schritte.'],
 oldProposal:['Er staat nog een voorstel open. Bewaren trekt dat voorstel in; het wordt niet automatisch vervangen of toegepast.','A proposal is still open. Saving withdraws it; it is not automatically replaced or applied.','Ein Vorschlag ist noch offen. Speichern zieht ihn zurück; er wird nicht automatisch ersetzt oder angewendet.'],
 savedSource:['1. Bewaar gewijzigde mogelijkheden','1. Save changed availability','1. Geänderte Möglichkeiten speichern'],create:['2. Maak afzonderlijk een voorstel','2. Create a proposal separately','2. Separat einen Vorschlag erstellen'],review:['3. Beoordeel, bevestig en pas afzonderlijk toe','3. Review, confirm and apply separately','3. Prüfen, bestätigen und separat anwenden'],
 reassess:['Invoer bewaard. Het oude plan blijft actief. De bestaande regels moeten eerst een nieuw voorstel kunnen maken.','Input saved. The old plan remains active. Existing rules must first be able to create a new proposal.','Angaben gespeichert. Der alte Plan bleibt aktiv. Bestehende Regeln müssen zuerst einen neuen Vorschlag erstellen können.'],
 ready:['Er staat een gezamenlijk planvoorstel klaar. Open Voorstel; er is nog niets toegepast.','A joint plan proposal is ready. Open Proposal; nothing has been applied yet.','Ein gemeinsamer Planvorschlag ist bereit. Vorschlag öffnen; noch wurde nichts angewendet.'],
 saved:['Je gewijzigde intake is passend teruggelezen. Het actieve plan en de historie zijn behouden.','Your changed intake was read back correctly. The active plan and history were preserved.','Deine geänderte Intake wurde passend zurückgelesen. Aktiver Plan und Verlauf blieben erhalten.'],
 built:['Het nieuwe gezamenlijke voorstel is teruggelezen. Bevestigen en toepassen blijven afzonderlijk.','The new joint proposal was read back. Confirmation and application remain separate.','Der neue gemeinsame Vorschlag wurde zurückgelesen. Bestätigung und Anwendung bleiben separat.'],
 unverified:['De uitkomst is niet bevestigd door passende readback. Controleer expliciet opnieuw; er is geen automatische herhaling of toepassing.','The outcome was not confirmed by matching readback. Check explicitly again; no automatic retry or application.','Das Ergebnis wurde nicht durch passende Rücklesung bestätigt. Explizit erneut prüfen; keine automatische Wiederholung oder Anwendung.'],
 invalid:['Vul de aantallen expliciet in. Een leeg veld wordt niet als nul verstuurd. Je invoer blijft staan.','Enter the numbers explicitly. An empty field is not sent as zero. Your input is retained.','Zahlen ausdrücklich eingeben. Ein leeres Feld wird nicht als Null gesendet. Deine Eingaben bleiben erhalten.'],
 unchanged:['Er zijn geen gewijzigde intakevelden om te bewaren.','There are no changed intake fields to save.','Es gibt keine geänderten Intake-Felder zum Speichern.'],
 saveFirst:['Je hebt nog onbewaarde intakevelden. Controleer en bewaar die eerst; een voorstel wordt nooit van stilzwijgend genegeerde invoer gemaakt.','You have unsaved intake fields. Review and save them first; a proposal never silently ignores your input.','Es gibt ungespeicherte Intake-Felder. Zuerst prüfen und speichern; Angaben werden für einen Vorschlag nie stillschweigend ignoriert.'],
 existing:['Er staat al een voorstel open. Beoordeel of wijs dat eerst af; deze knop vervangt het niet stilzwijgend.','A proposal is already open. Review or reject it first; this button does not silently replace it.','Ein Vorschlag ist bereits offen. Zuerst prüfen oder ablehnen; diese Schaltfläche ersetzt ihn nicht stillschweigend.'],
 buildTitle:['Nieuw voorstel uit bewaarde intake','New proposal from saved intake','Neuer Vorschlag aus gespeicherter Intake'],
 buildBoundary:['Alleen de bestaande serverregels mogen een gezamenlijk trainings- en voedingsvoorstel maken. Ontbrekende of ongeldige bronnen blijven geblokkeerd; er worden geen waarden aangevuld.','Only the existing server rules may create a joint training and nutrition proposal. Missing or invalid sources remain blocked; no values are filled in.','Nur die bestehenden Serverregeln dürfen einen gemeinsamen Trainings- und Ernährungsvorschlag erstellen. Fehlende oder ungültige Quellen bleiben gesperrt; keine Werte werden ergänzt.'],
 before:['Bewaard','Saved','Gespeichert'],after:['Jouw wijziging','Your change','Deine Änderung'],save:['Intake afzonderlijk bewaren','Save intake separately','Intake separat speichern'],build:['Voorstel afzonderlijk maken','Create proposal separately','Vorschlag separat erstellen'],cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingaben behalten'],close:['Sluiten','Close','Schließen'],sending:['Aanvraag versturen…','Sending request…','Anfrage wird gesendet…'],
 failed:['Niet bevestigd. Je invoer blijft behouden; sluit deze controle en beoordeel opnieuw.','Not confirmed. Your input is retained; close this review and check again.','Nicht bestätigt. Deine Eingaben bleiben erhalten; diese Prüfung schließen und erneut prüfen.'],
 unknown:['Een aanvraag heeft een onzekere uitkomst. De oorspronkelijke aanvraag blijft behouden; geen nieuwe aanvraag verstuurd.','A request has an uncertain outcome. The original request is retained; no new request is sent.','Eine Anfrage hat ein ungewisses Ergebnis. Die ursprüngliche Anfrage bleibt erhalten; keine neue Anfrage wird gesendet.'],
 changed:['De bron, invoer of sessie is veranderd. Controleer opnieuw.','The source, input or session changed. Review again.','Quelle, Eingaben oder Sitzung haben sich geändert. Erneut prüfen.'],
 goal:['Doel','Goal','Ziel'],experience:['Ervaring','Experience','Erfahrung'],minutes:['Minuten','Minutes','Minuten'],frequency:['Trainingen per week','Workouts per week','Trainings pro Woche'],days:['Beschikbare dagen','Available days','Verfügbare Tage'],equipment:['Materiaal','Equipment','Ausrüstung'],favorites:['Voorkeursoefeningen','Preferred exercises','Bevorzugte Übungen'],excluded:['Uitgesloten oefeningen','Excluded exercises','Ausgeschlossene Übungen'],allergies:['Allergiegegevens','Allergy information','Allergieangaben'],rir:['RIR gebruiken','Use RIR','RIR verwenden'],rpe:['RPE gebruiken','Use RPE','RPE verwenden'],yes:['Ja','Yes','Ja'],no:['Nee','No','Nein'],empty:['Geen / leeg','None / empty','Keine / leer'],
 mon:['Maandag','Monday','Montag'],tue:['Dinsdag','Tuesday','Dienstag'],wed:['Woensdag','Wednesday','Mittwoch'],thu:['Donderdag','Thursday','Donnerstag'],fri:['Vrijdag','Friday','Freitag'],sat:['Zaterdag','Saturday','Samstag'],sun:['Zondag','Sunday','Sonntag']
};
function intakeBinding(view,epoch){
 if(view?.role!=='member'||view.state?.route!=='B'||view.state.consent!==true||!view.actor||!view.workspace||!Number.isSafeInteger(view.version)||!view.state.pair?.training?.fixture?.intake||!view.state.pair?.nutrition?.fixture?.intake||!Array.isArray(view.state.intakeHistory)||!Array.isArray(view.state.history))return null;
 return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,raw:JSON.stringify(view),state:structuredClone(view.state)};
}
function intakeCurrent(b,view,epoch){return !!b&&b.epoch===epoch&&view?.actor===b.actor&&view.workspace===b.workspace&&JSON.stringify(view)===b.raw;}
function intakeData(view,entries){
 if(!intakeBinding(view,0)||!Array.isArray(entries))return null;
 const v=Object.fromEntries(entries),all=name=>entries.filter(x=>x[0]===name).map(x=>x[1]),number=name=>typeof v[name]==='string'&&v[name].trim()!==''&&Number.isSafeInteger(Number(v[name]))?Number(v[name]):null;
 const minutes=number('minutes'),frequency=number('frequency');if(minutes===null||frequency===null||minutes<0||frequency<1)return null;
 const training=structuredClone(view.state.pair.training.fixture.intake),nutrition=structuredClone(view.state.pair.nutrition.fixture.intake);
 const selection=name=>{
  const selected=all(name),original=training[name];
  if(!Array.isArray(original)||original.length!==selected.length)return selected;
  const remaining=new Map();for(const item of original)remaining.set(item,(remaining.get(item)||0)+1);
  for(const item of selected){const count=remaining.get(item)||0;if(!count)return selected;remaining.set(item,count-1);}
  return original; // Same membership AND multiplicity: retain the exact saved order, never sort/deduplicate source.
 };
 Object.assign(training,{goal:v.goal,experience:v.experience,minutes,frequency,rir:v.rir==='on',rpe:v.rpe==='on',days:selection('days'),equipment:selection('equipment'),favorites:selection('favorites'),excluded:selection('excluded')});
 if(!['known','missing'].includes(v.allergyStatus)||typeof v.allergies!=='string')return null;
 nutrition.allergies={status:v.allergyStatus,value:v.allergyStatus==='known'?v.allergies.split(',').map(x=>x.trim()).filter(Boolean):null};return {training,nutrition};
}
function intakeChanges(view,data){
 if(!data)return [];const before=view.state.pair,rows=[];
 for(const key of ['goal','experience','minutes','frequency','days','equipment','favorites','excluded','rir','rpe'])if(JSON.stringify(before.training.fixture.intake[key])!==JSON.stringify(data.training[key]))rows.push({key,before:before.training.fixture.intake[key],after:data.training[key]});
 if(JSON.stringify(before.nutrition.fixture.intake.allergies)!==JSON.stringify(data.nutrition.allergies))rows.push({key:'allergies',before:before.nutrition.fixture.intake.allergies,after:data.nutrition.allergies});return rows;
}
function intakeConfirmed(b,view,epoch,data,action){
 const s=view?.state,before=b?.state,equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!b||epoch!==b.epoch||view?.actor!==b.actor||view.workspace!==b.workspace||view.role!=='member'||view.version!==b.version+1||!s||!equal(s.active,before.active)||!equal(s.history,before.history))return false;
 if(action==='build')return equal(s.pair,before.pair)&&equal(s.intakeHistory,before.intakeHistory)&&s.sourceHash===before.sourceHash&&s.review?.kind==='joint_plan'&&s.review.source===s.sourceHash&&s.review.base===s.active.version&&s.review.member===false&&s.review.trainer===false;
 return action==='intake'&&equal(s.pair?.training?.fixture?.intake,data?.training)&&equal(s.pair?.nutrition?.fixture?.intake,data?.nutrition)&&s.review===null&&s.intakeHistory.length===before.intakeHistory.length+1&&equal(s.intakeHistory.slice(0,-1),before.intakeHistory)&&equal(s.intakeHistory.at(-1),s.pair)&&s.pair.revision===before.pair.revision+1&&s.status==='reassess';
}
function intakeJourney(view,language){
 const w=k=>intakeWords[k][language],s=view.state;return `<section class="intake-journey"><h2>${w('journey')}</h2><ol><li>${w('savedSource')}</li><li>${w('create')}</li><li>${w('review')}</li></ol><p>${w('boundary')}</p>${s.status==='reassess'?`<p data-intake-stage="saved">${w('reassess')}</p>`:s.review?.kind==='joint_plan'?`<p data-intake-stage="proposal">${w('ready')}</p><button type="button" data-tab="review">${w('review')}</button>`:''}</section>`;
}
function intakeDialog(view,data,action,language,caption=globalThis.FMZDisplay?.caption){
 const w=k=>intakeWords[k][language],e=noticeEsc;
 const format=x=>{
  if(Array.isArray(x))return x.map(format).join(', ')||w('empty');
  if(typeof x==='boolean')return w(x?'yes':'no');
  if(x&&typeof x==='object')return x.status==='known'&&Array.isArray(x.value)?words.known[language]+': '+format(x.value):words.unknown[language];
  const named=view.state.pair.training.fixture.catalog.exercises.find(item=>item.id===x)?.label||x;
  return intakeWords[x]?.[language]||String(caption?caption(named,language):named??w('empty'));
 };
 const rows=action==='intake'?intakeChanges(view,data):[{key:'days',before:view.state.pair.training.fixture.intake.days,after:view.state.pair.training.fixture.intake.days}];
 return `<h2 id="intake-review-title" tabindex="-1">${w(action==='intake'?'title':'buildTitle')}</h2><p>${w(action==='intake'?'boundary':'buildBoundary')}</p>${view.state.review?`<p class="warning">${w('oldProposal')}</p>`:''}${rows.map(r=>`<section class="intake-change"><h3>${w(r.key)}</h3><dl><dt>${w('before')}</dt><dd>${e(format(r.before))}</dd>${action==='intake'?`<dt>${w('after')}</dt><dd>${e(format(r.after))}</dd>`:''}</dl></section>`).join('')}<p data-intake-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-intake-send>${w(action==='intake'?'save':'build')}</button><button type="button" data-intake-cancel>${w('cancel')}</button></div>`;
}
const noticeWords={
 title:['Melding bekijken','Review notification','Mitteilung ansehen'],open:['Bekijken','Review','Ansehen'],close:['Sluiten','Close','Schließen'],
 empty:['Geen meldingen in deze werkruimte.','No notifications in this workspace.','Keine Mitteilungen in diesem Arbeitsbereich.'],
 unavailable:['Meldingsgegevens ontbreken of zijn niet geldig. Vernieuw om opnieuw te controleren.','Notification data is missing or invalid. Refresh to check again.','Mitteilungsdaten fehlen oder sind ungültig. Zum Prüfen neu laden.'],
 boundary:['Bekijken verandert geen plan en bevestigt geen voorstel. Alleen de aparte knop markeert deze melding als bekeken.','Reading changes no plan and approves no proposal. Only the separate button marks this notification as seen.','Ansehen ändert keinen Plan und bestätigt keinen Vorschlag. Nur die separate Schaltfläche markiert diese Mitteilung als gesehen.'],
 pending:['Nog niet bekeken','Not yet seen','Noch nicht gesehen'],seen:['Bekeken','Seen','Gesehen'],expired:['Verlopen','Expired','Abgelaufen'],superseded:['Vervangen','Superseded','Ersetzt'],withdrawn:['Toestemming ingetrokken','Consent withdrawn','Einwilligung widerrufen'],declined:['Afgewezen','Declined','Abgelehnt'],applied:['Toegepast','Applied','Angewendet'],
 records_changed:['Registraties bijgewerkt','Records updated','Einträge aktualisiert'],proposal_pending:['Voorstel beschikbaar','Proposal available','Vorschlag verfügbar'],
 details:['Brondetails (technisch)','Source details (technical)','Quelldetails (technisch)'],workspace:['Werkruimte','Workspace','Arbeitsbereich'],version:['Gelezen werkruimteversie','Read workspace version','Gelesene Arbeitsbereichsversion'],source:['Technische bronverwijzing','Technical source reference','Technischer Quellenverweis'],expires:['Geldig tot (serverwaarde)','Expires at (server value)','Gültig bis (Serverwert)'],
 sleep:['Slaap (minuten)','Sleep (minutes)','Schlaf (Minuten)'],recovery:['Herstelregistratie','Recovery record','Erholungseintrag'],
 loading:['Bronverband controleren…','Checking source linkage…','Quellenbezug wird geprüft…'],
 historical:['Geen koppeling naar actuele feiten of een actueel voorstel: status, geldigheid of bron past niet. Deze melding blijft alleen leesbaar.','No link to current facts or a current proposal: status, validity or source does not match. This notification remains read-only.','Kein Link zu aktuellen Fakten oder einem aktuellen Vorschlag: Status, Gültigkeit oder Quelle stimmt nicht überein. Diese Mitteilung bleibt schreibgeschützt.'],
 facts:['Feiten uit dezelfde gelezen bron','Facts from the same read source','Fakten aus derselben gelesenen Quelle'],noFacts:['Deze bron bevat geen vergelijkbare feiten. Er worden geen waarden aangevuld.','This source contains no comparable facts. No values are filled in.','Diese Quelle enthält keine vergleichbaren Fakten. Es werden keine Werte ergänzt.'],
 proposal:['Exact bijbehorend voorstel openen','Open the exact matching proposal','Genau zugehörigen Vorschlag öffnen'],mark:['Afzonderlijk markeren als bekeken','Explicitly mark as seen','Separat als gesehen markieren'],
 sending:['Markering versturen…','Sending seen marker…','Gesehen-Markierung wird gesendet…'],confirmed:['Deze melding is als bekeken teruggelezen. Het plan is niet gewijzigd.','This notification was read back as seen. The plan was not changed.','Diese Mitteilung wurde als gesehen zurückgelesen. Der Plan wurde nicht geändert.'],
 unverified:['Bekeken-status niet bevestigd door passende readback. Vernieuw expliciet en controleer; er is geen automatische herhaling.','Seen status was not confirmed by matching readback. Refresh explicitly and check; there is no automatic retry.','Gesehen-Status nicht durch passende Rücklesung bestätigt. Explizit neu laden und prüfen; keine automatische Wiederholung.'],
 failed:['Niet bevestigd. De melding blijft zichtbaar; sluit en controleer opnieuw.','Not confirmed. The notification remains visible; close and check again.','Nicht bestätigt. Die Mitteilung bleibt sichtbar; schließen und erneut prüfen.'],
 pendingRequest:['Een eerdere aanvraag heeft nog geen zekere uitkomst. Die aanvraag blijft behouden; er wordt geen nieuwe markering verstuurd.','An earlier request has an uncertain outcome. That request is retained; no new marker is sent.','Ein früherer Auftrag hat ein ungewisses Ergebnis. Er bleibt erhalten; keine neue Markierung wird gesendet.'],
 changed:['De gelezen werkruimte of sessie is veranderd. Open de melding opnieuw.','The read workspace or session changed. Open the notification again.','Der gelesene Arbeitsbereich oder die Sitzung hat sich geändert. Mitteilung erneut öffnen.']
};
const noticeEsc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const noticeHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function noticeRows(view){
 if(view?.role!=='member'||!Array.isArray(view.notices))return null;
 const rows=view.notices,ids=new Set();
 for(const n of rows){if(!n||!noticeHex(n.id)||!noticeHex(n.source)||!['records_changed','proposal_pending'].includes(n.kind)||!['pending','seen','expired','superseded','withdrawn','declined','applied'].includes(n.status)||typeof n.expires_at!=='string'||!Number.isFinite(Date.parse(n.expires_at))||!Array.isArray(n.history)||ids.has(n.id))return null;ids.add(n.id);}
 return rows;
}
function noticeList(view,language){
 const w=k=>noticeWords[k][language],rows=noticeRows(view);
 return `<section id="notification-inbox" aria-labelledby="notification-inbox-title"><h2 id="notification-inbox-title">${w('title')}</h2><p class="small">${w('boundary')}</p>${rows===null?`<p class="warning">${w('unavailable')}</p>`:!rows.length?`<p>${w('empty')}</p>`:rows.map(n=>`<article data-notice-card="${n.id}"><h3>${w(n.kind)}</h3><p data-notice-status="${n.id}">${w(n.status)}</p><button type="button" data-notice="${n.id}">${w('open')}</button></article>`).join('')}</section>`;
}
function noticeBinding(view,id,epoch){
 const n=noticeRows(view)?.find(n=>n.id===id);
 if(!n||typeof view.actor!=='string'||!view.actor||typeof view.workspace!=='string'||!view.workspace||!Number.isSafeInteger(view.version)||view.version<0||!view.state)return null;
 return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,id,kind:n.kind,source:n.source,expires:n.expires_at,state:JSON.stringify(view.state),raw:JSON.stringify(view)};
}
function noticeCurrent(binding,view,epoch){return !!binding&&binding.epoch===epoch&&view?.actor===binding.actor&&view.workspace===binding.workspace&&JSON.stringify(view)===binding.raw;}
function noticeConfirmed(binding,view,epoch){
 const n=noticeRows(view)?.find(n=>n.id===binding?.id);
 return !!binding&&binding.epoch===epoch&&view?.actor===binding.actor&&view.workspace===binding.workspace&&view.version===binding.version&&JSON.stringify(view.state)===binding.state&&n?.status==='seen'&&n.kind===binding.kind&&n.source===binding.source&&n.expires_at===binding.expires;
}
// Matches outbox.key's sorted JSON + ensure_ascii, not a new server authority.
// Unsupported numeric encodings fail closed instead of guessing Python floats.
async function noticeEventKey(review){
 const sort=value=>{if(typeof value==='number'&&!Number.isSafeInteger(value))throw Error('notice_numeric_encoding');if(Array.isArray(value))return value.map(sort);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])]));return value;};
 const raw=JSON.stringify(sort({source:review.source,kind:review.kind,target:review.target,base:review.base})).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
 return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function noticeTarget(view,id,now=Date.now()){
 const n=noticeRows(view)?.find(n=>n.id===id),s=view?.state;
 if(!n||!['pending','seen'].includes(n.status)||!Number.isFinite(now)||Date.parse(n.expires_at)<=now||s?.consent!==true||s.sourceHash!==n.source)return null;
 if(n.kind==='records_changed')return Array.isArray(s.notices)&&s.notices.some(x=>x.id===n.id&&x.status==='current')&&Array.isArray(s.facts)?'facts':null;
 const r=s.review;if(!r||r.source!==n.source||r.base!==s.active?.version)return null;
 try{return await noticeEventKey(r)===n.id?'review':null;}catch(_){return null;}
}
function noticeDialog(view,id,language){
 const n=noticeRows(view)?.find(n=>n.id===id);if(!n)return '';
 const w=k=>noticeWords[k][language],e=noticeEsc;
 return `<h2 id="notice-review-title" tabindex="-1">${w(n.kind)}</h2><p>${w('boundary')}</p><p data-notice-detail-status>${w(n.status)}</p><div data-notice-target><p>${w('loading')}</p></div><details data-notice-source><summary>${w('details')}</summary><dl>${[['workspace',view.workspace],['version',view.version],['source',n.source],['expires',n.expires_at]].map(([k,v])=>`<dt>${w(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl></details><p data-notice-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-notice-mark disabled>${w('mark')}</button><button type="button" data-notice-close>${w('close')}</button></div>`;
}
function noticeFacts(view,language){
 const w=k=>noticeWords[k][language],e=noticeEsc,rows=view.state.facts;
 const valid=x=>x&&typeof x.metric==='string'&&typeof x.unit==='string'&&[x.previous?.sum,x.previous?.divisor,x.current?.sum,x.current?.divisor,x.delta?.numerator,x.delta?.divisor].every(Number.isFinite)&&x.previous.divisor>0&&x.current.divisor>0&&x.delta.divisor>0;
 return `<h3>${w('facts')}</h3>${rows.length&&rows.every(valid)?rows.map(f=>`<p>${e(noticeWords[f.metric]?.[language]||words[f.metric]?.[language]||f.metric)}: ${f.previous.sum}/${f.previous.divisor} → ${f.current.sum}/${f.current.divisor}; Δ ${f.delta.numerator}/${f.delta.divisor} ${e(f.unit)}</p>`).join(''):`<p>${w('noFacts')}</p>`}`;
}
const words={nutrition_moment:['Eetmoment eerste maaltijd','First meal time','Essenszeit der ersten Mahlzeit'],progress:['Voortgang','Progress','Fortschritt'],settings:['Instellingen','Settings','Einstellungen'],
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
 historyExercise:['Oefening','Exercise','Übung'],historyAllExercises:['Alle oefeningen','All exercises','Alle Übungen'],
 historyExerciseOpen:['Opgeslagen sets bekijken','View saved sets','Gespeicherte Sätze ansehen'],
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
const historyExerciseName=(id,language)=>({'syn-squat':['Squat','Squat','Kniebeuge'],'syn-row':['Roeien','Row','Rudern'],'syn-press':['Drukken','Press','Drücken']})[id]?.[language]||id;
function historyExercises(view,language){
 const exercises=view?.state?.snapshot?.exercises;
 if(!historyRows(view)||!Array.isArray(exercises)||exercises.some(x=>typeof x?.exercise_id!=='string'||!x.exercise_id||x.exercise_id.length>160))return [];
 return [...new Set(exercises.map(x=>x.exercise_id))].map(id=>({id,label:historyExerciseName(id,language)}));
}
function historyExerciseButton(view,exercise,language){
 const rows=historyRows(view);
 if(!rows?.length||!historyExercises(view,language).some(x=>x.id===exercise))return '';
 const e=historyEscape;
 return `<button type="button" class="history-shortcut" data-history-exercise="${e(exercise)}" aria-haspopup="dialog" aria-controls="registration-history-dialog">${historyWord('historyExerciseOpen',language)} · ${e(historyExerciseName(exercise,language))}</button>`;
}
function historyDetail(view,revision,language,exercise=null){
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
  const value=n=>n===null?w('historyMissing'):e(n),caption=id=>historyExerciseName(id,language);
  const measurements=(set,isPlan)=>`<dl><dt>${w('historyWeight')}</dt><dd>${value(set.load.value)} ${e(set.load.unit)}</dd><dt>${w('historyReps')}</dt><dd>${isPlan?`${e(set.reps.min)}–${e(set.reps.max)}`:value(set.reps)}</dd><dt>RIR</dt><dd>${value(set.rir)}</dd><dt>RPE</dt><dd>${value(set.rpe)}</dd></dl>`;
  // Validate the entire original revision before filtering. A corrupt hidden
  // exercise must not become a valid record just because it is not selected.
  if(exercise!==null&&(typeof exercise!=='string'||!historyExercises(view,language).some(x=>x.id===exercise)))return unavailable();
  const selected=[...planned].filter(([,p])=>exercise===null||p.exercise===exercise);
  if(!selected.length)return unavailable();
  const marked=selected.filter(([key])=>actual.get(key)?.completed).length;
  const html=`${exercise===null?'':`<h3 data-history-exercise-title>${e(historyExerciseName(exercise,language))}</h3>`}<p data-history-summary>${w('historyVersion')} ${e(r.revision)} · ${marked}/${selected.length} ${w('historyMarked')}</p><p class="small">${w('historyPlan')} ${e(snap.plan_ref.revision)} · ${e(snap.workout_id)}</p>`+selected.map(([key,p])=>{
   const a=actual.get(key);return `<article data-history-set><h3>${e(caption(p.exercise))} · ${w('historySet')} ${e(p.set.index)}</h3><div class="history-measurements"><section><h4>${w('historyPlanned')}</h4>${measurements(p.set,true)}</section><section><h4>${w('historyActual')}</h4>${a?`${measurements(a,false)}<p>${w(a.completed?'historyMarked':'historyUnmarked')}</p><p class="small">${w(a.quality==='confirmed'?'historyConfirmed':'historyDisputed')}</p>`:`<p>${w('historyAbsent')}</p>`}</section></div></article>`;
  }).join('');
  return {ok:true,html};
 }catch(_){return unavailable();}
}
function historyDialog(view,revision,language,exercise=null){
 const records=historyRows(view)||[],w=k=>historyWord(k,language);
 return `<div class="history-dialog-heading"><h2 id="registration-history-title" tabindex="-1">${w('recordHistory')}</h2><button type="button" data-history-close>${w('historyClose')}</button></div><p>${w('historyReadOnly')}</p><div class="history-filters"><label for="history-revision-select">${w('historyVersion')}<select id="history-revision-select">${records.map(r=>`<option value="${r.revision}" ${r.revision===revision?'selected':''}>${w('historyVersion')} ${r.revision}</option>`).join('')}</select></label><label for="history-exercise-select">${w('historyExercise')}<select id="history-exercise-select"><option value="" ${exercise===null?'selected':''}>${w('historyAllExercises')}</option>${historyExercises(view,language).map(x=>`<option value="${historyEscape(x.id)}" ${x.id===exercise?'selected':''}>${historyEscape(x.label)}</option>`).join('')}</select></label></div><p data-history-status role="status" aria-live="polite"></p><div data-history-body></div>`;
}
const navigationWords={
 title:['Je hebt nog open invoer','You have unfinished input','Du hast noch offene Eingaben'],
 intro:['Wil je dit scherm verlaten? Er wordt niets automatisch opgeslagen of verzonden.','Leave this screen? Nothing is saved or submitted automatically.','Diese Ansicht verlassen? Nichts wird automatisch gespeichert oder gesendet.'],
 fields:['Gewijzigde velden die nog niet zijn opgeslagen','Changed fields not yet saved','Geänderte, noch nicht gespeicherte Felder'],
 meal:['Je nog niet verzonden eetmomentkeuze wordt bij doorgaan gesloten. Een al verzonden voorstel blijft behouden.','Continuing closes your unsubmitted meal-time choice. An already submitted proposal is kept.','Beim Fortfahren wird deine noch nicht gesendete Essenszeitauswahl geschlossen. Ein bereits gesendeter Vorschlag bleibt erhalten.'],
 persistent:['Bewaarde lokale concepten, opgeslagen historie en verzonden voorstellen worden niet verwijderd. Dit venster slaat je scherminvoer niet als concept op.','Saved local drafts, recorded history and submitted proposals are not deleted. This window does not save your screen input as a draft.','Gespeicherte lokale Entwürfe, Verlauf und gesendete Vorschläge werden nicht gelöscht. Dieses Fenster speichert deine Bildschirmeingaben nicht als Entwurf.'],
 uncertain:['Er is een aanvraag met onbekende uitkomst. Navigeren bevestigt of annuleert deze niet. Controleer dezelfde aanvraag in de oorspronkelijke werkruimte voordat je opnieuw wijzigt.','A request has an unknown outcome. Navigation neither confirms nor cancels it. Check the same request in its original workspace before making another change.','Das Ergebnis einer Anfrage ist unbekannt. Navigation bestätigt oder storniert sie nicht. Dieselbe Anfrage im ursprünglichen Arbeitsbereich prüfen, bevor du erneut etwas änderst.'],
 stay:['Blijven · invoer behouden','Stay · keep input','Bleiben · Eingaben behalten'],
 leave:['Doorgaan zonder scherminvoer op te slaan','Continue without saving screen input','Ohne Speichern der Bildschirmeingaben fortfahren'],
 changed:['De bron of sessie is veranderd. Deze oude navigatiekeuze wordt niet uitgevoerd. Sluit dit venster en controleer het huidige scherm.','The source or session changed. This old navigation choice will not run. Close this window and check the current screen.','Quelle oder Sitzung geändert. Diese alte Navigationsauswahl wird nicht ausgeführt. Fenster schließen und aktuelle Ansicht prüfen.']};
function navigationFieldChanged(field){
 if(!field||field.disabled||field.readOnly)return false;
 if(['checkbox','radio'].includes(field.type))return field.checked!==field.defaultChecked;
 if(field.type==='select-one'||field.type==='select-multiple')return JSON.stringify(field.selected)!==JSON.stringify(field.original);
 return field.value!==field.defaultValue||field.invalid===true;
}
function navigationBinding(view,epoch,tab){return {actor:view.actor,workspace:view.workspace,epoch,tab,raw:JSON.stringify(view)};}
function navigationCurrent(binding,view,epoch,tab){return !!binding&&!!view&&binding.actor===view.actor&&binding.workspace===view.workspace&&binding.epoch===epoch&&binding.tab===tab&&binding.raw===JSON.stringify(view);}
function navigationDialog(fields,meal,pending,language){
 const w=k=>navigationWords[k]?.[language]||navigationWords[k]?.[0];
 return `<h2 id="navigation-review-title" tabindex="-1">${w('title')}</h2><p>${w('intro')}</p>${fields?`<p>${w('fields')}: <strong>${fields}</strong></p>`:''}${meal?`<p>${w('meal')}</p>`:''}${pending?`<p class="warning" data-navigation-unknown>${w('uncertain')}</p>`:''}<p>${w('persistent')}</p><p data-navigation-status role="status" aria-live="polite"></p><div class="actions"><button type="button" data-navigation-stay>${w('stay')}</button><button type="button" data-navigation-leave>${w('leave')}</button></div>`;
}
const finishWords={
 title:['Workoutregistratie afronden','Finish workout record','Trainingseintrag abschließen'],
 scope:['Je rondt de opgeslagen registratie van deze oorspronkelijke sessie af. Dit start geen huidige workout en slaat onopgeslagen velden niet op.','Finish the saved record of this original session. This does not start a current workout or save unsaved fields.','Den gespeicherten Eintrag dieser ursprünglichen Sitzung abschließen. Das startet kein aktuelles Training und speichert keine ungespeicherten Felder.'],
 saved:['Opgeslagen als geregistreerd','Saved as recorded','Als erfasst gespeichert'],total:['Sets in opgeslagen registratie','Sets in saved record','Sätze im gespeicherten Eintrag'],
 partial:['Gedeeltelijke registratie. Ontbrekende sets worden niet ingevuld of als uitgevoerd gemarkeerd.','Partial record. Missing sets are not filled in or marked as performed.','Teilweiser Eintrag. Fehlende Sätze werden weder ergänzt noch als ausgeführt markiert.'],
 facts:['Afronden bewaart de registratie; het is geen bewijs dat alle geplande sets zijn uitgevoerd.','Finishing preserves the record; it is not proof that every planned set was performed.','Abschließen bewahrt den Eintrag; es beweist nicht, dass alle geplanten Sätze ausgeführt wurden.'],
 dirty:['Er staan onopgeslagen wijzigingen in je setvelden. Ga terug en sla ze bewust op voordat je afrondt. Er is niets verzonden.','Your set fields contain unsaved changes. Go back and save them explicitly before finishing. Nothing was sent.','Deine Satzfelder enthalten ungespeicherte Änderungen. Zurückgehen und ausdrücklich speichern, bevor du abschließt. Nichts wurde gesendet.'],
 empty:['Sla eerst minstens één als geregistreerd gemarkeerde set op. Er is nog niets af te ronden.','First save at least one set marked as recorded. There is nothing to finish yet.','Zuerst mindestens einen als erfasst markierten Satz speichern. Es gibt noch nichts abzuschließen.'],
 unavailable:['De oorspronkelijke registratiebron is niet volledig beschikbaar. Afronden is niet mogelijk; je invoer blijft behouden.','The original record source is incomplete. Finishing is unavailable; your input is kept.','Die ursprüngliche Eintragsquelle ist unvollständig. Abschließen ist nicht möglich; deine Eingaben bleiben erhalten.'],
 already:['Deze registratie is al afgerond. Er wordt geen tweede afsluiting gemaakt.','This record has already been finished. No second closure will be created.','Dieser Eintrag ist bereits abgeschlossen. Es wird kein zweiter Abschluss erstellt.'],
 back:['Terug · invoer behouden','Back · keep input','Zurück · Eingaben behalten'],send:['Opgeslagen registratie afronden','Finish saved record','Gespeicherten Eintrag abschließen'],close:['Sluiten','Close','Schließen'],
 sending:['Afronding wordt verzonden. Wacht op bevestiging.','Submitting completion. Await confirmation.','Abschluss wird gesendet. Bestätigung abwarten.'],
 rejected:['De aanvraag is afgewezen. Je invoer blijft behouden; er is geen afronding bevestigd.','The request was rejected. Your input is kept; completion is not confirmed.','Die Anfrage wurde abgelehnt. Eingaben bleiben erhalten; kein Abschluss bestätigt.'],
 uncertain:['De uitkomst is onbekend. Sluit dit venster en controleer uitsluitend dezelfde aanvraag via de bestaande melding.','The outcome is unknown. Close this window and check only the same request using the existing message.','Das Ergebnis ist unbekannt. Dieses Fenster schließen und ausschließlich dieselbe Anfrage über die vorhandene Meldung prüfen.'],
 committed_unread:['De aanvraag is verwerkt, maar de nieuwe registratie kon niet worden opgehaald. Controleer het overzicht; afronding is hier nog niet bevestigd.','The request was processed but the updated record could not be fetched. Check the overview; completion is not confirmed here yet.','Die Anfrage wurde verarbeitet, der aktualisierte Eintrag konnte jedoch nicht geladen werden. Übersicht prüfen; der Abschluss ist hier noch nicht bestätigt.'],
 changed:['De bron of sessie is veranderd. Sluit deze controle en bekijk het actuele overzicht.','The source or session changed. Close this review and check the current overview.','Quelle oder Sitzung geändert. Diese Prüfung schließen und aktuelle Übersicht ansehen.'],
 confirmed:['De opgehaalde registratie bevestigt de afronding. Opgeslagen sets en oorspronkelijke historie zijn behouden.','The fetched record confirms completion. Saved sets and original history are preserved.','Der geladene Eintrag bestätigt den Abschluss. Gespeicherte Sätze und ursprünglicher Verlauf bleiben erhalten.']};
function finishSource(view){
 try{
  if(view?.role!=='member'||view.capabilities?.registration12!==true||view.capabilities?.journey12!==true||view.capabilities?.full_day21!==false||typeof view.actor!=='string'||!view.actor||typeof view.workspace!=='string'||!view.workspace||!Number.isSafeInteger(view.version))return null;
  const s=view.state,phase=s.session12,rows=historyRows(view),draft=s.draft;
  if(s.consent!==true||s.full_day21!==false||!rows||!['ready','started','finished'].includes(phase?.status)||!Array.isArray(phase.closures)||!Array.isArray(draft?.sets)||!draft.sets.length||new Set(draft.sets.map(r=>r.id)).size!==draft.sets.length)return null;
  const last=rows.at(-1);
  if(last&&!historyDetail(view,last.revision,0).ok)return null;
  const expected=draft.sets.map(row=>{const a=last?.sets.find(x=>x.id===row.id);return {id:row.id,load:a?.load.value??null,reps:a?.reps??null,rir:a?.rir??null,rpe:a?.rpe??null,done:a?.completed===true};});
  if(last&&(last.sets.length!==draft.sets.length||last.sets.some(r=>!draft.sets.some(d=>d.id===r.id))))return null;
  const saved=last?.sets.filter(x=>x.completed).length||0,total=last?.sets.length||draft.sets.length;
  const already=phase.status==='finished'||!!last&&phase.closures.some(c=>c.registration_revision===last.revision);
  return {saved,total,expected,revision:last?.revision??null,phase:phase.status,already,canFinish:phase.status==='started'&&saved>0&&!already};
 }catch(_){return null;}
}
function finishInputsMatch(source,inputs){
 if(!source||!Array.isArray(inputs)||inputs.length!==source.expected.length)return false;
 return inputs.every((r,i)=>{const a=source.expected[i];return r.id===a.id&&typeof r.done==='boolean'&&r.done===a.done&&['load','reps','rir','rpe'].every(k=>{const v=r[k];return v!==undefined&&v!==null&&typeof v!=='number'?false:v===a[k];});});
}
function finishBinding(view,epoch){return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,raw:JSON.stringify(view)};}
function finishCurrent(binding,view,epoch){return !!binding&&view?.role==='member'&&view.actor===binding.actor&&view.workspace===binding.workspace&&epoch===binding.epoch;}
function finishDispatch(binding,view,epoch){return finishCurrent(binding,view,epoch)&&view.version===binding.version&&JSON.stringify(view)===binding.raw&&finishSource(view)?.canFinish===true;}
async function finishConfirmed(binding,view,epoch){
 try{
  if(!finishCurrent(binding,view,epoch)||view.version!==binding.version+1||view.state?.session12?.status!=='finished'||view.state.consent!==true)return false;
  const raw=JSON.stringify(view),before=JSON.parse(binding.raw),source=finishSource(before),s=view.state,prior=before.state.session12.closures,closures=s.session12.closures,last=closures.at(-1);
  if(!(source?.canFinish&&finishSource(view)&&closures.length===prior.length+1&&JSON.stringify(closures.slice(0,-1))===JSON.stringify(prior)&&JSON.stringify(s.registrations)===JSON.stringify(before.state.registrations)&&JSON.stringify(s.snapshot)===JSON.stringify(before.state.snapshot)&&s.source===before.state.source&&last.source===s.source&&last.snapshot_hash===s.draft.snapshot_hash&&/^[a-f0-9]{64}$/.test(last.registration_hash)&&last.registration_revision===source.revision&&last.completed===source.saved&&last.total===source.total&&last.physical_advice_authorized===false))return false;
  // Reuse the existing canonical JSON + WebCrypto SHA-256 implementation.
  // This checks response consistency, not server authority or physical execution.
  const queue=typeof module!=='undefined'?require('./draft_queue.js'):globalThis.FMZDraftQueue;
  if(typeof queue?.fingerprint!=='function')return false;
  const expected=await queue.fingerprint(before.state.registrations.at(-1));
  return last.registration_hash===expected&&JSON.stringify(view)===raw;
 }catch(_){return false;}
}
function finishDialog(view,language,dirty){
 const w=k=>finishWords[k]?.[language]||finishWords[k]?.[0],source=finishSource(view),reason=!source?'unavailable':source.already?'already':dirty?'dirty':!source.canFinish?'empty':null,e=historyEscape;
 return `<h2 id="workout-finish-title" tabindex="-1">${w('title')}</h2><p>${w('scope')}</p><p class="small">${e(view.workspace)}</p>${source?`<dl><dt>${w('saved')}</dt><dd>${source.saved}</dd><dt>${w('total')}</dt><dd>${source.total}</dd></dl><p>${w(source.saved<source.total?'partial':'facts')}</p>`:''}<p data-finish-status role="status" aria-live="polite" class="warning">${reason?w(reason):''}</p><div class="actions"><button type="button" data-finish-back>${w('back')}</button><button type="button" data-finish-confirm ${reason?'disabled':''}>${w('send')}</button></div>`;
}
const momentWords={
 title:['Eetmoment eerste geplande maaltijd','Time of the first planned meal','Zeit der ersten geplanten Mahlzeit'],
 boundary:['Dit wijzigt alleen het tijdstip van maaltijd 1 in dit plan. Je maakt eerst een voorstel; bevestigen en toepassen blijven afzonderlijke stappen. Dit is geen registratie van gegeten voeding of herinnering.','This changes only the time of meal 1 in this plan. First create a proposal; confirmation and application remain separate steps. This does not log food eaten or set a reminder.','Dies ändert nur die Uhrzeit von Mahlzeit 1 in diesem Plan. Zuerst wird ein Vorschlag erstellt; Bestätigung und Anwendung bleiben separate Schritte. Kein Verzehrprotokoll und keine Erinnerung.'],
 current:['Actief tijdstip','Active time','Aktuelle Zeit'],choose:['Ander beschikbaar tijdstip','Another available time','Andere verfügbare Zeit'],
 edit:['Eetmoment wijzigen','Change meal time','Essenszeit ändern'],check:['Wijziging controleren','Review change','Änderung prüfen'],send:['Voorstel verzenden','Submit proposal','Vorschlag senden'],back:['Keuze aanpassen','Edit choice','Auswahl ändern'],cancel:['Annuleren · actief plan behouden','Cancel · keep active plan','Abbrechen · aktiven Plan behalten'],
 review:['Te controleren: eerste maaltijd','Review: first meal','Prüfen: erste Mahlzeit'],from:['Van','From','Von'],to:['Naar','To','Zu'],
 unchanged:['De andere eetmomenten, producten en hoeveelheden blijven gelijk. Voedingswaarden worden uitsluitend door de bestaande serverregels berekend.','Other meal times, foods and quantities stay the same. Nutrition values are calculated only by the existing server rules.','Andere Essenszeiten, Lebensmittel und Mengen bleiben unverändert. Nährwerte berechnen ausschließlich die bestehenden Serverregeln.'],
 source:['Alleen tijdstippen uit de huidige bron; tijden die een andere maaltijd al gebruikt zijn niet beschikbaar.','Only times from the current source; times used by another meal are unavailable.','Nur Zeiten aus der aktuellen Quelle; bereits durch andere Mahlzeiten belegte Zeiten sind nicht verfügbar.'],
 cancelled:['Geannuleerd. Er is niets verzonden; het actieve plan is behouden.','Cancelled. Nothing was sent; the active plan is unchanged.','Abgebrochen. Nichts gesendet; der aktive Plan bleibt unverändert.'],
 invalid:['Kies een ander beschikbaar tijdstip voordat je verdergaat.','Choose a different available time before continuing.','Vor dem Fortfahren eine andere verfügbare Zeit auswählen.'],
 sending:['Voorstel wordt verzonden. Je keuze blijft zichtbaar.','Submitting proposal. Your choice remains visible.','Vorschlag wird gesendet. Deine Auswahl bleibt sichtbar.'],
 success:['Het opgehaalde overzicht bevat het voorstel. Het actieve plan is nog niet gewijzigd. Bekijk het voorstel voordat je afzonderlijk bevestigt en toepast.','The fetched overview contains the proposal. The active plan has not changed. Review it before confirming and applying separately.','Die geladene Übersicht enthält den Vorschlag. Der aktive Plan ist unverändert. Vor separater Bestätigung und Anwendung den Vorschlag prüfen.'],
 failed:['De server heeft het verzoek afgewezen. Je keuze is behouden. Controleer de melding en je keuze; er wordt niet automatisch opnieuw verzonden.','The server rejected the request. Your choice is kept. Check the message and your choice; no automatic retry is made.','Der Server hat die Anfrage abgelehnt. Die Auswahl bleibt erhalten. Meldung und Auswahl prüfen; kein automatischer erneuter Versand.'],
 unknown:['De uitkomst is onzeker. Je keuze blijft behouden. Gebruik alleen de bestaande knop Opnieuw controleren bij de melding; die controleert dezelfde aanvraag. Niet opnieuw als nieuw voorstel verzenden.','The outcome is uncertain. Your choice is kept. Use only the existing retry control in the message to check the same request. Do not send it again as a new proposal.','Das Ergebnis ist ungewiss. Die Auswahl bleibt erhalten. Nur die bestehende Wiederholen-Schaltfläche in der Meldung verwenden, um dieselbe Anfrage zu prüfen. Nicht als neuen Vorschlag senden.'],
 unread:['De server bevestigde het verzoek, maar het nieuwe overzicht ontbreekt. Je keuze blijft behouden. Haal het overzicht zelf opnieuw op; verzend niet opnieuw.','The server confirmed the request, but the updated overview is missing. Your choice is kept. Fetch the overview explicitly; do not resubmit.','Der Server hat die Anfrage bestätigt, aber die neue Übersicht fehlt. Die Auswahl bleibt erhalten. Übersicht ausdrücklich neu laden; nicht erneut senden.'],
 stale:['De bron is gewijzigd. Je keuze is bewaard maar kan niet meer vanuit deze controle worden verzonden. Bekijk het huidige voorstel of begin opnieuw vanuit de actuele bron.','The source changed. Your choice is kept but cannot be sent from this review. View the current proposal or start again from the current source.','Die Quelle wurde geändert. Die Auswahl bleibt erhalten, kann aber nicht aus dieser Prüfung gesendet werden. Aktuellen Vorschlag ansehen oder mit der aktuellen Quelle neu beginnen.'],
 blocked:['Een nieuw eetmoment kan nu niet worden voorgesteld: brongegevens ontbreken, toestemming is ingetrokken of er geldt een veiligheidsblokkade.','A new meal time cannot be proposed now: source data is missing, consent is withdrawn or a safety restriction applies.','Eine neue Essenszeit kann derzeit nicht vorgeschlagen werden: Quelldaten fehlen, die Einwilligung wurde widerrufen oder eine Sicherheitssperre gilt.'],
 existing:['Er staat al een voorstel klaar. Bekijk dit eerst; deze keuze overschrijft geen bestaand voorstel.','A proposal already exists. Review it first; this control does not overwrite an existing proposal.','Ein Vorschlag liegt bereits vor. Zuerst prüfen; diese Auswahl überschreibt keinen bestehenden Vorschlag.'],
 noTimes:['Er is geen ander vrij tijdstip in de huidige bron. Het actieve plan blijft behouden.','The current source contains no other free time. The active plan is unchanged.','Die aktuelle Quelle enthält keine andere freie Zeit. Der aktive Plan bleibt unverändert.'],
 open:['Voorstel bekijken','View proposal','Vorschlag ansehen'],refresh:['Overzicht ophalen','Fetch overview','Übersicht laden'],selected:['Behouden keuze','Retained choice','Beibehaltene Auswahl']};
function momentSource(view){
 if(view?.role!=='member'||view.capabilities?.registration12||view.state?.route!=='B'||view.capabilities?.full_day21!==false)return null;
 const s=view.state,meals=s.active?.nutrition?.meals,m=s.pair?.nutrition?.fixture?.intake?.moments,time=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 const blocked={reason:'blocked',current:'',times:[],existing:!!s.review};
 if(!view.actor||!view.workspace||!Number.isSafeInteger(view.version)||!Number.isSafeInteger(s.active?.version)||!Array.isArray(meals)||!meals.length||!meals.every(x=>time(x.moment))||new Set(meals.map(x=>x.moment)).size!==meals.length||m?.status!=='known'||!Array.isArray(m.value)||!m.value.every(time)||new Set(m.value).size!==m.value.length||!meals.every(x=>m.value.includes(x.moment)))return blocked;
 const times=m.value.filter(x=>!meals.slice(1).some(y=>y.moment===x)),current=meals[0].moment;
 const expiry=[s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires,s.recovery?.sources?.expires];
 const reason=s.consent!==true||s.healthLatch!==false||!Number.isFinite(s.clock)||!expiry.every(Number.isFinite)||s.clock>=Math.min(...expiry)?'blocked':s.review?'existing':times.length<2?'noTimes':null;
 return {reason,current,times,existing:!!s.review,version:view.version,plan:s.active.version,review:s.review?{kind:s.review.kind,base:s.review.base,moment:s.review.target?.nutrition?.meals?.[0]?.moment}:null};
}
function createMealMoment(){
 let key=null,stamp=null,latestStamp=null,source=null,phase='idle',value='',attempt=null;
 const clear=()=>{key=null;stamp=null;source=null;phase='idle';value='';attempt=null;};
 const bind=(view,epoch)=>{
  const next=momentSource(view);if(!next){clear();return null;}
  const k=JSON.stringify([view.actor,view.workspace,epoch]),signature=JSON.stringify(view);
  if(k!==key){clear();key=k;stamp=signature;value=next.current;}
  else if(signature!==stamp){if(['idle','cancelled'].includes(phase)){stamp=signature;value=next.current;}else if(phase!=='sending')phase='stale';}
  latestStamp=signature;source=next;return snapshot();
 };
 const snapshot=()=>source?{source:structuredClone(source),phase,value}:null;
 const change=v=>{if(!source||source.reason||!['editing','review','failed','invalid'].includes(phase))return false;value=String(v);phase='editing';return true;};
 const begin=()=>{if(!source||source.reason||!['idle','cancelled'].includes(phase))return false;phase='editing';return true;};
 const check=()=>{if(!source||source.reason||!['editing','failed','invalid'].includes(phase))return false;phase=source.times.includes(value)&&value!==source.current?'review':'invalid';return phase==='review';};
 const cancel=()=>{if(!source||['sending','unknown','unread'].includes(phase))return false;stamp=latestStamp;value=source.current;phase='cancelled';attempt=null;return true;};
 const send=()=>{
  if(!source||source.reason||phase!=='review'||!source.times.includes(value)||value===source.current)return null;
  attempt={key,value,version:source.version,plan:source.plan,request:{action:'edit',data:{domain:'nutrition_moment',value}}};phase='sending';return attempt;
 };
 const finish=(token,outcome)=>{if(token!==attempt||token.key!==key)return false;
  const observed=source.reason==='existing'&&source.version===token.version+1&&source.plan===token.plan&&source.review?.kind==='nutrition_moment'&&source.review.base===token.plan&&source.review.moment===token.value;
  phase=outcome==='confirmed'?(observed?'success':'stale'):({rejected:'failed',uncertain:'unknown',committed_unread:'unread'})[outcome]||'stale';
  if(phase==='success')stamp=latestStamp;attempt=null;return true;
 };
 return {bind,snapshot,begin,change,check,cancel,send,finish,clear};
}
function momentPanel(state,language){
 if(!state)return '';
 const w=k=>momentWords[k]?.[language]||momentWords[k]?.[0]||k,e=historyEscape,{source:s,phase,value}=state;
 const button=(action,key,disabled=false)=>`<button type="button" data-meal-moment="${action}" ${disabled?'disabled':''}>${w(key)}</button>`;
 let html=`<section class="meal-moment" aria-labelledby="meal-moment-title"><h2 id="meal-moment-title" tabindex="-1">${w('title')}</h2><p>${w('boundary')}</p><p>${w('current')}: <strong>${e(s.current||'—')}</strong></p>`;
 const pending=['sending','unknown','unread'].includes(phase);
 if(['editing','review','failed','invalid','sending','unknown','unread','stale'].includes(phase)){
  html+=`<label for="meal-moment-choice">${w('choose')}<select id="meal-moment-choice" ${phase==='review'||pending||phase==='stale'?'disabled':''}>${[...new Set([...s.times,value])].map(x=>`<option value="${e(x)}" ${x===value?'selected':''}>${e(x)}</option>`).join('')}</select></label><p class="small">${w('source')}</p>`;
  if(phase==='review')html+=`<h3>${w('review')}</h3><dl class="meal-moment-comparison"><dt>${w('from')}</dt><dd>${e(s.current)}</dd><dt>${w('to')}</dt><dd>${e(value)}</dd></dl><p>${w('unchanged')}</p><div class="actions">${button('send','send')}${button('back','back')}${button('cancel','cancel')}</div>`;
  else if(!pending)html+=`<div class="actions">${phase==='stale'?'':button('check','check',!!s.reason)}${button('cancel','cancel')}</div>`;
 }
 if(['idle','cancelled'].includes(phase)&&!s.reason)html+=button('begin','edit');
 html+=`<p id="meal-moment-status" role="status" aria-live="polite" class="${['failed','invalid','unknown','unread','stale'].includes(phase)?'warning':'small'}">${momentWords[phase]?w(phase):''}</p>`;
 if(s.reason)html+=`<p class="${s.reason==='existing'?'small':'warning'}">${w(s.reason)}</p>`;
 if(s.existing)html+=`<button type="button" data-tab="review">${w('open')}</button>`;
 if(phase==='unread')html+=button('refresh','refresh');
 return html+'</section>';
}
const nutritionPlanWords={
 active:['Actief voedingsplan','Active nutrition plan','Aktiver Ernährungsplan'],pending:['Voorstel · nog niet actief','Proposal · not active yet','Vorschlag · noch nicht aktiv'],
 boundary:['Dit zijn geplande waarden, niet wat je hebt gegeten. Totalen zijn ontvangen van de server; deze pagina berekent geen nieuw voedingsdoel.','These are planned values, not what you ate. Totals were received from the server; this page calculates no new nutrition target.','Dies sind Planwerte, nicht das Gegessene. Summen wurden vom Server empfangen; diese Seite berechnet kein neues Ernährungsziel.'],
 editActive:['Bewerk het actieve plan tot een apart voorstel.','Edit the active plan to create a separate proposal.','Den aktiven Plan bearbeiten, um einen separaten Vorschlag zu erstellen.'],
 editPending:['Je bewerkt het bestaande voorstel, niet het actieve plan. Eerdere bevestigingen vervallen.','You are editing the existing proposal, not the active plan. Earlier confirmations expire.','Du bearbeitest den bestehenden Vorschlag, nicht den aktiven Plan. Frühere Bestätigungen verfallen.'],
 open:['Voorstel apart bekijken, bevestigen en toepassen','Review, confirm and apply the proposal separately','Vorschlag separat prüfen, bestätigen und anwenden'],
 title:['Product en portie controleren','Review food and portion','Lebensmittel und Portion prüfen'],
 before:['Huidige bewerkingsbron','Current editing source','Aktuelle Bearbeitungsquelle'],after:['Jouw wijziging','Your change','Deine Änderung'],
 send:['Voorstel aanvragen','Request proposal','Vorschlag anfordern'],cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],
 note:['Versturen wijzigt het actieve plan en gegeten registraties niet. De server controleert de bestaande regels en levert het voorstel met totalen. Bevestigen en toepassen blijven aparte stappen.','Sending does not change the active plan or eaten records. The server checks the existing rules and returns the proposal with totals. Confirmation and application remain separate steps.','Senden ändert weder den aktiven Plan noch Essenseinträge. Der Server prüft die bestehenden Regeln und liefert den Vorschlag mit Summen. Bestätigen und Anwenden bleiben separate Schritte.'],
 invalid:['Kies een beschikbaar product en een heel aantal gram binnen de getoonde grenzen. Leeg is geen nul; je invoer blijft staan.','Choose an available food and whole grams within the displayed bounds. Empty is not zero; your input is retained.','Ein verfügbares Lebensmittel und ganze Gramm innerhalb der angezeigten Grenzen wählen. Leer ist nicht Null; die Eingabe bleibt erhalten.'],
 unavailable:['De bewerkingsbron is niet beschikbaar of past niet meer. Lees opnieuw; er is niets verstuurd.','The editing source is unavailable or no longer matches. Read again; nothing was sent.','Die Bearbeitungsquelle fehlt oder passt nicht mehr. Erneut lesen; nichts wurde gesendet.'],
 changed:['De bron, sessie of invoer is veranderd. Sluit deze controle en lees de huidige gegevens.','The source, session or input changed. Close this review and read the current data.','Quelle, Sitzung oder Eingabe geändert. Diese Prüfung schließen und aktuelle Daten lesen.'],
 unchanged:['Product en portie zijn ongewijzigd; niets verstuurd.','Food and portion are unchanged; nothing sent.','Lebensmittel und Portion unverändert; nichts gesendet.'],
 otherEdits:['Andere onbewaarde velden worden niet meegestuurd.','Other unsaved fields will not be sent.','Andere ungespeicherte Felder werden nicht gesendet.'],
 discard:['De overige onbewaarde wijzigingen na geldige herlezing verwerpen','Discard other unsaved changes after a valid readback','Andere ungespeicherte Änderungen nach gültigem Rücklesen verwerfen'],
 pendingRequest:['Een eerder verzoek heeft nog geen zekere uitkomst. Bewaar dit verzoek; er volgt geen nieuwe verzending.','An earlier request has an uncertain outcome. Keep that request; no new request is sent.','Der Ausgang einer früheren Anfrage ist ungewiss. Diese Anfrage behalten; keine neue wird gesendet.'],
 sending:['Voorstel wordt aangevraagd…','Requesting proposal…','Vorschlag wird angefordert…'],
 unverified:['Dit antwoord bevestigt het aangevraagde voorstel niet. Je invoer blijft behouden; geen automatische herhaling.','This response does not confirm the requested proposal. Your input is retained; no automatic retry.','Diese Antwort bestätigt den angeforderten Vorschlag nicht. Die Eingabe bleibt erhalten; keine automatische Wiederholung.'],
 saved:['Het passende voorstel is teruggelezen. Het actieve plan en registraties zijn ongewijzigd. Bekijk en bevestig het voorstel apart.','The matching proposal was read back. The active plan and records are unchanged. Review and confirm the proposal separately.','Der passende Vorschlag wurde zurückgelesen. Aktiver Plan und Einträge sind unverändert. Den Vorschlag separat prüfen und bestätigen.'],
 details:['Brondetails','Source details','Quelldetails'],version:['Versie','Version','Version'],bounds:['Toegestane portie','Allowed portion','Erlaubte Portion'],step:['stap','step','Schritt'],food:['Product','Food','Lebensmittel'],missing:['Ontbreekt','Missing','Fehlt'],
 difference:['Ontvangen verschil met het bestaande doel · geen automatische correctie','Received difference from the existing target · no automatic adjustment','Empfangene Abweichung vom bestehenden Ziel · keine automatische Anpassung'],target:['Bestaande doelbron','Existing target source','Bestehende Zielquelle'],
 energy:['Energie','Energy','Energie'],protein:['Eiwit','Protein','Eiweiß'],carb:['Koolhydraten','Carbohydrates','Kohlenhydrate'],fat:['Vet','Fat','Fett']
};
const nutritionSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function nutritionPlanBinding(view,meal,item,epoch){
 const s=view?.state,p=s?.review?.target||s?.active,n=p?.nutrition,c=s?.pair?.nutrition?.fixture?.catalog,row=n?.meals?.[meal]?.items?.[item];
 if(view?.role!=='member'||view.capabilities?.full_day21!==false||view.capabilities?.registration12||s?.route!=='B'||s.consent!==true||s.healthLatch||!view.actor||!view.workspace||!Number.isSafeInteger(view.version)||!Number.isSafeInteger(meal)||!Number.isSafeInteger(item)||meal<0||item<0||!row||!Array.isArray(s.history)||!Array.isArray(s.records)||!Array.isArray(c?.foods)||!Array.isArray(c.rules)||!Number.isFinite(s.clock))return null;
 const expires=[c.expires,s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires,s.recovery?.sources?.expires];
 if(expires.some(x=>!Number.isFinite(x)||x<=s.clock)||c.effective>s.clock||n.catalogId!==c.id||n.catalogVersion!==c.version||n.source!==JSON.stringify(c)||n.intake!==JSON.stringify(s.pair.nutrition.fixture.intake))return null;
 if(s.review&&(s.review.base!==s.active?.version||s.review.source!==s.sourceHash||s.review.sourceRevision!==s.sourceRevision))return null;
 const rules=c.rules.filter(r=>r.id===n.ruleId&&r.version===n.ruleVersion);if(rules.length!==1||!Array.isArray(row.alternatives))return null;
 const rule=rules[0],choices=[];
 for(const a of row.alternatives){
  const found=c.foods.filter(f=>f.id===a.id&&f.version===a.version);if(found.length!==1||choices.some(f=>f.id===a.id))return null;
  const f=found[0],category=rule.categories?.[item],b=rule.portions?.[f.category];
  if(f.category!==category||!rule.substitutions?.[category]?.includes(f.id)||!b||![b.min,b.max,b.step].every(Number.isSafeInteger)||b.min<1||b.max<b.min||b.step<1||f.unit!=='g')return null;
  choices.push({...structuredClone(f),bounds:structuredClone(b)});
 }
 const chosen=choices.find(f=>f.id===row.food&&f.version===row.foodVersion);
 if(!chosen||!nutritionSame(chosen.bounds,row.bounds)||!Number.isSafeInteger(row.grams))return null;
 return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,meal,item,raw:JSON.stringify(view),state:structuredClone(s),row:structuredClone(row),choices};
}
function nutritionPlanInput(b,food,raw,domain='nutrition_item'){
 const f=b?.choices.find(f=>f.id===food),grams=typeof raw==='string'&&raw.trim()!==''?Number(raw):NaN;
 if(!f||!Number.isSafeInteger(grams)||grams<f.bounds.min||grams>f.bounds.max||(grams-f.bounds.min)%f.bounds.step!==0)return null;
 if(domain==='nutrition_portion')return food===b.row.food?{domain,value:{meal:b.meal,item:b.item,grams}}:null;
 if(domain!=='nutrition_item')return null;
 return {domain:'nutrition_item',value:{meal:b.meal,item:b.item,food:f.id,foodVersion:f.version,grams}};
}
function nutritionPlanCurrent(b,view,epoch){return !!b&&epoch===b.epoch&&view?.actor===b.actor&&view.workspace===b.workspace&&JSON.stringify(view)===b.raw;}
function nutritionTotalsValid(v){return !!v&&['energy','protein','carb','fat'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0)&&Object.keys(v).length===4;}
// Verify only received facts with frozen 17 amount/sum/difference semantics.
// No generated target, replacement totals, rounding, or dietary recommendation.
function nutritionReceivedMatches(n){
 const keys=['energy','protein','carb','fat'],sum=rows=>{
  if(!Array.isArray(rows)||!rows.every(nutritionTotalsValid))return null;
  const total={energy:0,protein:0,carb:0,fat:0};
  for(const row of rows)for(const k of keys){total[k]+=row[k];if(!Number.isSafeInteger(total[k]))return null;}
  return total;
 };
 if(!n||!Array.isArray(n.meals)||!nutritionTotalsValid(n.total)||!nutritionTotalsValid(n.target?.totals))return false;
 for(const m of n.meals){
  if(!Array.isArray(m?.items)||!nutritionTotalsValid(m.totals))return false;
  for(const row of m.items){
   if(!row||!Number.isSafeInteger(row.grams)||row.grams<0||!nutritionTotalsValid(row.per100)||!nutritionTotalsValid(row.nutrients))return false;
   for(const k of keys){const product=row.per100[k]*row.grams;if(!Number.isSafeInteger(product)||product%100!==0||row.nutrients[k]!==product/100)return false;}
  }
  if(!nutritionSame(sum(m.items.map(i=>i.nutrients)),m.totals))return false;
 }
 return nutritionSame(sum(n.meals.map(m=>m.totals)),n.total)&&!!n.difference&&Object.keys(n.difference).length===4&&keys.every(k=>Number.isSafeInteger(n.difference[k])&&n.difference[k]===n.total[k]-n.target.totals[k]);
}
function nutritionPlanConfirmed(b,view,epoch,data){
 const s=view?.state,o=b?.state,d=data?.value,r=s?.review,n=r?.target?.nutrition,prior=o?.review?.target||o?.active,food=data?.domain==='nutrition_portion'?b?.row.food:d?.food;
 if(!b||epoch!==b.epoch||view?.actor!==b.actor||view.workspace!==b.workspace||view.role!=='member'||view.version!==b.version+1||s?.consent!==true||!nutritionSame(nutritionPlanInput(b,food,String(d?.grams),data?.domain),data)||!r||r.kind!==data.domain||r.base!==o.active.version||r.source!==s.sourceHash||r.sourceRevision!==s.sourceRevision||r.member!==false||r.trainer!==false||r.restores!==null||!nutritionReceivedMatches(n))return false;
 const changed=new Set(['review','sourceRevision','sourceHash','revision','status','reason','proposal','member','trainer','comparison','facts','notices','audit','progress','unresolvedComparisons','editorOptions']);
 if([...new Set([...Object.keys(o),...Object.keys(s)])].some(k=>!changed.has(k)&&!nutritionSame(o[k],s[k])))return false;
 if(s.revision!==o.revision+1||s.sourceRevision!==o.sourceRevision+1||s.status!=='pending'||s.reason!==data.domain||s.proposal!==null||s.member!==false||s.trainer!==false||s.comparison!==null||!nutritionSame(s.facts,[])||typeof s.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(s.sourceHash)||!nutritionSame(s.audit,[...o.audit,{revision:s.revision,action:'edit',role:'member',source:s.sourceHash,plan:s.active.version}]))return false;
 const expectedRule={training:o.pair.training.fixture.catalog.id,trainingVersion:o.pair.training.fixture.catalog.version,nutrition:o.pair.nutrition.fixture.catalog.id,nutritionVersion:o.pair.nutrition.fixture.catalog.version};
 if(!nutritionSame(r.rule,expectedRule)||!nutritionSame({...r.target,nutrition:null},{...prior,nutrition:null})||!n||!nutritionTotalsValid(n.total)||!nutritionSame({...n,meals:null,total:null,difference:null},{...prior.nutrition,meals:null,total:null,difference:null})||!n.difference||Object.keys(n.difference).length!==4||!['energy','protein','carb','fat'].every(k=>Number.isSafeInteger(n.difference[k]))||!Array.isArray(n.meals)||n.meals.length!==prior.nutrition.meals.length)return false;
 const f=b.choices.find(x=>x.id===food&&(data.domain==='nutrition_portion'?x.version===b.row.foodVersion:x.version===d.foodVersion));
 return n.meals.every((m,mi)=>{
  const old=prior.nutrition.meals[mi];if(mi!==b.meal)return nutritionSame(m,old);
  if(!m||!nutritionSame({...m,items:null,totals:null},{...old,items:null,totals:null})||!nutritionTotalsValid(m.totals)||!Array.isArray(m.items)||m.items.length!==old.items.length)return false;
  return m.items.every((x,ii)=>ii!==b.item?nutritionSame(x,old.items[ii]):nutritionTotalsValid(x.nutrients)&&nutritionSame(x,{...b.row,food:f.id,foodVersion:f.version,name:f.name,grams:d.grams,per100:f.nutrients,nutrients:x.nutrients,allergens:f.allergens,mayContain:f.mayContain,bounds:f.bounds}));
 });
}
function nutritionTotalsHTML(v,language,signed=false,attribute='data-nutrition-total'){const w=k=>nutritionPlanWords[k][language],e=noticeEsc;return ['energy','protein','carb','fat'].map(k=>{const valid=Number.isSafeInteger(v?.[k])&&(signed||v[k]>=0);return `<span ${attribute}="${k}"${valid?` data-value="${v[k]}"`:''}>${w(k)}: ${valid?e(v[k]/1000)+' '+(k==='energy'?'kcal':'g'):w('missing')}</span>`;}).join(' · ');}
function nutritionPlanDialog(b,data,language){
 const w=k=>nutritionPlanWords[k][language],e=noticeEsc,f=b.choices.find(f=>f.id===data.value.food),label=n=>Array.isArray(n)?n[language]:n;
 return `<h2 id="nutrition-plan-review-title" tabindex="-1">${w('title')}</h2><p>${w('note')}</p><p>${w(b.state.review?'editPending':'editActive')}</p><dl><dt>${w('before')}</dt><dd>${e(label(b.row.name))} · ${b.row.grams} g<br>${e(b.row.food)} v${b.row.foodVersion}</dd><dt>${w('after')}</dt><dd>${e(label(f.name))} · ${data.value.grams} g<br>${e(f.id)} v${f.version}</dd><dt>${w('bounds')}</dt><dd>${f.bounds.min}–${f.bounds.max} g · ${w('step')} ${f.bounds.step} g</dd></dl><details><summary>${w('details')}</summary><p>${e(b.workspace)} · ${w('version')} ${b.version} · ${e(b.state.sourceHash)} · ${e(b.state.active.nutrition.catalogId)} v${b.state.active.nutrition.catalogVersion}</p></details><p data-nutrition-plan-feedback role="status" aria-live="polite"></p><div class="actions"><button type="button" data-nutrition-plan-send>${w('send')}</button><button type="button" data-nutrition-plan-cancel>${w('cancel')}</button></div>`;
}
function nutritionPlanPanel(view,language){
 const s=view.state,w=k=>nutritionPlanWords[k][language],e=noticeEsc,label=n=>Array.isArray(n)?n[language]:n;
 const section=(plan,pending)=>{const n=plan?.nutrition;if(!n)return `<p>${w('missing')}</p>`;
 return `<section data-nutrition-plan-${pending?'pending':'active'}><h2>${w(pending?'pending':'active')}</h2><p>${w('version')} ${e(pending?s.review.base:plan.version)}${pending?' · '+e(s.review.sourceRevision):''}</p><p>${nutritionTotalsHTML(n.total,language)}</p><p>${w('difference')}: ${nutritionTotalsHTML(n.difference,language,true,'data-nutrition-difference')}</p><details><summary>${w('details')}</summary><p>${e(n.catalogId)} v${e(n.catalogVersion)} · ${e(n.ruleId)} v${e(n.ruleVersion)}</p>${n.target?`<p>${w('target')}: ${e(n.target.id)} v${e(n.target.version)}</p><p>${nutritionTotalsHTML(n.target.totals,language,false,'data-nutrition-target')}</p>`:''}</details>${(n.meals||[]).map(m=>`<article><h3>${e(m.moment)} · ${e(label(m.name))}</h3><p>${nutritionTotalsHTML(m.totals,language,false,'data-nutrition-meal-total')}</p><ul>${m.items.map(i=>`<li>${e(label(i.name))} · ${e(i.grams??w('missing'))} g · ${e(i.food)} v${e(i.foodVersion)}<p>${nutritionTotalsHTML(i.nutrients,language,false,'data-nutrition-item-total')}</p></li>`).join('')}</ul></article>`).join('')}</section>`;};
 let html=`<p>${w('boundary')}</p>`+section(s.active,false);
 if(s.review)html+=section(s.review.target,true)+`<p><button type="button" data-tab="review">${w('open')}</button></p>`;
 const base=s.review?.target||s.active;html+=`<p>${w(s.review?'editPending':'editActive')}</p>`;
 for(const [mi,m]of (base?.nutrition?.meals||[]).entries())for(const [ii,i]of m.items.entries()){
  const b=nutritionPlanBinding(view,mi,ii,0);if(!b){if(s.route==='B')html+=`<p data-nutrition-plan-unavailable>${w('unavailable')}</p>`;continue;}
  html+=`<form data-portion="${mi}:${ii}" class="nutrition-plan-editor"><h3>${e(m.moment)} · ${e(label(i.name))}</h3><div class="row"><label>${w('food')}<select name="food">${b.choices.map(f=>`<option value="${e(f.id)}"${f.id===i.food?' selected':''}>${e(label(f.name))}</option>`).join('')}</select></label><label>g<input name="grams" type="number" value="${e(i.grams)}" min="${i.bounds.min}" max="${i.bounds.max}" step="${i.bounds.step}" required></label><button>${w('title')}</button></div><p data-nutrition-plan-bounds>${w('bounds')}: ${i.bounds.min}–${i.bounds.max} g · ${w('step')} ${i.bounds.step} g</p></form>`;
 }
 return html;
}
function progress(view,language){
 const renderer=typeof FMZProgressView!=='undefined'?FMZProgressView:null;
 const content=typeof renderer?.render==='function'?renderer.render(view,language):`<p role="status">${['Voortgangsweergave niet beschikbaar.','Progress display unavailable.','Fortschrittsanzeige nicht verfügbar.'][language]}</p>`;
 const available=view?.role==='member'&&view.state?.consent===true&&view.capabilities?.full_day21===false&&view.capabilities.registration12!==true&&view.state.comparisonExample&&typeof view.state.comparisonExample==='object';
 return content+(available?`<button type="button" data-compare>${['Vergelijk beschikbare bronregistraties','Compare available source records','Verfügbare Quelleinträge vergleichen'][language]}</button>`:'')+`<button type="button" data-tab="history">${['Historie','History','Verlauf'][language]}</button>`;
}
function panel(s,current,tab,h){
 const {esc,t,label,num,language,views}=h,w=k=>words[k]?.[language]||t(k),p=s.review?.target||s.active;
 const totals=v=>v?Object.entries(v).map(([k,n])=>`${esc(k)}: ${n/1000} ${k==='energy'?'kcal':'g'}`).join(' · '):t('missing');
 const select=(name,values,value)=>`<label>${w(name==='allergyStatus'?'allergies':name)}<select name="${name}">${values.map(([id,name])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(label(name))}</option>`).join('')}</select></label>`;
 const checks=(name,values,selected)=>`<fieldset><legend>${w(name)}</legend>${values.map(([id,caption])=>`<label class="check"><input type="checkbox" name="${name}" value="${esc(id)}" ${selected.includes(id)?'checked':''}>${esc(label(caption))}</label>`).join('')}</fieldset>`;
 if(tab==='training'&&!current.capabilities.full_day21){
  let html=`<h2>${t('planned')}</h2>`;
  // Stored plan exercises carry only the catalog id; show the catalog name (as plan_apply_review.js does).
  const catalogExercises=s.pair?.training?.fixture?.catalog?.exercises||[];
  const exerciseName=e=>e.label||catalogExercises.find(z=>z.id===e.exercise)?.label||e.exercise;
  for(const [si,session] of p.training.sessions.entries()){
   html+=`<section><h3>${esc(label(session.day))}</h3>${s.route==='B'?`<form data-session="${si}"><div class="row">${select('day',s.pair.training.fixture.intake.days.map(x=>[x,x]),session.day)}<button>${t('review')}</button></div></form>`:''}`;
   for(const [ei,e] of session.exercises.entries()){
    const opt=s.editorOptions.training[si]?.[ei];
    html+=`<article><p>${esc(label(exerciseName(e)))} · ${e.sets} × ${e.reps} · ${esc(h.weight?h.weight(e.load,e.requestedUnit):e.load??t('missing'))} · ${e.rest} s</p><p class="small">${esc(e.rule)} v${e.ruleVersion}</p>`;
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
  return nutritionPlanPanel(current,language);
 }
 if(tab==='intake'&&s.route==='B'){
  const f=s.pair.training.fixture,i=f.intake,n=s.pair.nutrition.fixture.intake;
  const choices=f.catalog.exercises.map(e=>[e.id,e.label]);
  return intakeJourney(current,language)+`<form id="intake-form"><h2>${w('preferences')}</h2><div class="form-grid">${select('goal',['fitness','strength','muscle'].map(x=>[x,x]),i.goal)}${select('experience',['beginner','experienced'].map(x=>[x,x]),i.experience)}${num('minutes',i.minutes,'min="0" step="1"')}${num('frequency',i.frequency,'min="1" step="1"')}</div>${checks('days',['mon','tue','wed','thu','fri','sat','sun'].map(x=>[x,intakeWords[x][language]]),i.days)}${checks('equipment',[...new Set(f.catalog.exercises.map(x=>x.equipment))].map(x=>[x,x]),i.equipment)}${checks('favorites',choices,i.favorites)}${checks('excluded',choices,i.excluded)}<div class="row"><label class="check"><input type="checkbox" name="rir" ${i.rir?'checked':''}>RIR</label><label class="check"><input type="checkbox" name="rpe" ${i.rpe?'checked':''}>RPE</label></div><fieldset><legend>${w('allergies')}</legend>${select('allergyStatus',[['known',w('known')],['missing',w('unknown')]],n.allergies.status)}<label>${w('allergies')}<input name="allergies" value="${esc((n.allergies.value||[]).join(', '))}"></label></fieldset><button>${intakeWords.check[language]}</button></form><div class="actions"><button data-action="build">${t('build')}</button><button data-action="revoke">${t('revoke')}</button></div>`;
 }
 if(tab==='progress')return progress(current,language);
 if(tab==='settings')return `<form data-preferences><h2>${w('settings')}</h2><div class="form-grid">${select('language',[['nl','Nederlands'],['en','English'],['de','Deutsch']],s.preferences.language)}${select('theme',[['light',t('light')],['dark',t('dark')]],s.preferences.theme)}${select('units',[['metric',w('metric')],['imperial',w('imperial')]],s.preferences.units)}</div><p>${w('sourceUnits')}</p><button>${FMZPanels.preferencesWords.check[language]}</button></form>${FMZAccountCenter.notifications(current,language,t)}<p><button type="button" data-account-tab="account">${t('account')}</button></p>`;
 return null;
}
return {words,panel,historyRows,historyExercises,historyExerciseButton,historyIndex,historyDetail,historyDialog,momentWords,momentSource,createMealMoment,momentPanel,finishWords,finishSource,finishInputsMatch,finishBinding,finishCurrent,finishDispatch,finishConfirmed,finishDialog,navigationWords,navigationFieldChanged,navigationBinding,navigationCurrent,navigationDialog,noticeWords,noticeRows,noticeList,noticeBinding,noticeCurrent,noticeConfirmed,noticeEventKey,noticeTarget,noticeDialog,noticeFacts,intakeWords,intakeBinding,intakeCurrent,intakeData,intakeChanges,intakeConfirmed,intakeJourney,intakeDialog,recoveryWords,recoveryBinding,recoveryInput,recoveryCurrent,recoveryConfirmed,recoveryDialog,recoveryFacts,recoveryForm,nutritionPlanWords,nutritionPlanBinding,nutritionPlanInput,nutritionPlanCurrent,nutritionPlanConfirmed,nutritionPlanDialog,nutritionPlanPanel,nutritionTotalsHTML};})();
Object.assign(FMZPanels,(()=>{
 const P=FMZPanels,e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const checkinWords={
  title:['Opgeslagen check-in controleren','Review saved check-in','Gespeicherten Check-in prüfen'],
  open:['Check-in controleren en afronden','Review and complete check-in','Check-in prüfen und abschließen'],
  confirm:['Deze registratieversie afronden','Complete this record version','Diese Eintragsversion abschließen'],
  cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],
  boundary:['Je rondt alleen de hieronder opgeslagen herstelregistratie af. Dit bewaart geen onbewaarde invoer en betekent niet dat alle dagregistraties compleet zijn. Het actieve plan verandert niet; een eventueel voorstel beoordeel en pas je apart toe.','You are completing only the saved recovery record below. This does not save unsaved input or mean all daily records are complete. The active plan does not change; review and apply any proposal separately.','Du schließt nur den unten gespeicherten Erholungseintrag ab. Ungespeicherte Eingaben werden nicht gespeichert; nicht alle Tageseinträge gelten dadurch als vollständig. Der aktive Plan bleibt unverändert; einen Vorschlag separat prüfen und anwenden.'],
  missing:['De laatste herstelregistratie heeft nog geen opgeslagen waarde. Vul die eerst in, controleer en bewaar haar expliciet.','The latest recovery record has no saved value yet. Enter it, review it and save it explicitly first.','Der letzte Erholungseintrag hat noch keinen gespeicherten Wert. Zuerst eingeben, prüfen und ausdrücklich speichern.'],
  unavailable:['De registratie of bron is niet beschikbaar. Lees opnieuw; er is niets afgerond.','The record or source is unavailable. Read again; nothing has been completed.','Eintrag oder Quelle nicht verfügbar. Erneut lesen; nichts wurde abgeschlossen.'],
  dirty:['Er staat onbewaarde invoer. Ga terug en bewaar of herstel die invoer eerst. Afronden slaat deze velden niet op.','There is unsaved input. Go back and save or revert it first. Completing does not save these fields.','Es gibt ungespeicherte Eingaben. Zurückgehen und zuerst speichern oder zurücksetzen. Abschließen speichert diese Felder nicht.'],
  pending:['Een eerdere aanvraag heeft nog geen zekere uitkomst. Controleer die oorspronkelijke aanvraag; er wordt geen nieuwe verstuurd.','An earlier request has an uncertain outcome. Check that original request; no new request is sent.','Der Ausgang einer früheren Anfrage ist ungewiss. Die ursprüngliche Anfrage prüfen; keine neue wird gesendet.'],
  sending:['Afronding wordt verstuurd…','Sending completion…','Abschluss wird gesendet…'],
  changed:['Registratie, bron of sessie gewijzigd. Sluit deze controle en lees de huidige gegevens.','Record, source or session changed. Close this review and read the current data.','Eintrag, Quelle oder Sitzung geändert. Diese Prüfung schließen und aktuelle Daten lesen.'],
  unverified:['De afronding van deze registratieversie is niet bevestigd. Geen automatische herhaling; lees opnieuw of controleer de oorspronkelijke aanvraag.','Completion of this record version is not confirmed. No automatic retry; read again or check the original request.','Der Abschluss dieser Eintragsversion ist nicht bestätigt. Keine automatische Wiederholung; erneut lesen oder die ursprüngliche Anfrage prüfen.'],
  saved:['Afronding van de juiste registratieversie teruggelezen. Het actieve plan en registraties zijn behouden.','Completion of the matching record version was read back. The active plan and records were preserved.','Der Abschluss der passenden Eintragsversion wurde zurückgelesen. Aktiver Plan und Einträge blieben erhalten.'],
  done:['Deze opgeslagen registratieversie is al afgerond.','This saved record version is already complete.','Diese gespeicherte Eintragsversion ist bereits abgeschlossen.'],
  changedRow:['Er is een nieuwere opgeslagen registratieversie. De eerdere afronding geldt niet voor deze versie.','There is a newer saved record version. The earlier completion does not cover this version.','Es gibt eine neuere gespeicherte Eintragsversion. Der frühere Abschluss gilt nicht für diese Version.'],
  details:['Brondetails','Source details','Quelldetails'],date:['Datum','Date','Datum'],value:['Opgeslagen waarde','Saved value','Gespeicherter Wert'],version:['Registratieversie','Record version','Eintragsversion']
 };
 function checkinBinding(view,epoch){
  const s=view?.state,row=Array.isArray(s?.recovery?.rows)?s.recovery.rows.at(-1):null,b=P.recoveryBinding(view,row?.id,epoch);
  if(typeof s?.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(s.sourceHash)||!Number.isSafeInteger(s.sourceRevision)||!Number.isSafeInteger(s.sourceGeneration))return null;
  if(!b||row.value===null||!Number.isSafeInteger(row.value)||!Number.isFinite(new Date(row.day).getTime())||typeof s.recovery.agenda?.checkin?.id!=='string'||!s.recovery.agenda.checkin.id.trim())return null;
  const bound=P.recoveryInput(b,String(row.value));
  if(!bound||[s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires].some(x=>!Number.isFinite(x)||x<=s.clock))return null;
  const expected={id:s.recovery.agenda.checkin.id,record:row.id,version:row.version};
  if(s.completion?.version===row.version&&!same(s.completion,expected))return null;
  return {...b,expected,done:same(s.completion,expected)};
 }
 function checkinCurrent(b,view,epoch){return P.recoveryCurrent(b,view,epoch);}
 async function checkinConfirmed(b,view,epoch){
  try{
  const bindingRaw=JSON.stringify(b),viewRaw=JSON.stringify(view);
  const s=view?.state,o=b?.state;
  if(!b||b.done||epoch!==b.epoch||view?.actor!==b.actor||view.workspace!==b.workspace||view.role!=='member'||s?.consent!==true||view.version!==b.version+1||!same(s.completion,b.expected))return false;
  const changed=new Set(['completion','sourceRevision','sourceGeneration','review','proposal','member','trainer','comparison','facts','notices','status','reason','sourceHash','revision','audit','progress','unresolvedComparisons','editorOptions','comparisonExample']);
  if([...new Set([...Object.keys(o),...Object.keys(s)])].some(k=>!changed.has(k)&&!same(o[k],s[k])))return false;
  const review=s.review,reviewBound=review===null||review?.kind==='checkin'&&review.source===s.sourceHash&&review.sourceRevision===s.sourceRevision&&review.base===s.active?.version&&review.member===false&&review.trainer===false&&review.restores===null&&same(review.rule,s.recovery?.rule)&&s.recovery?.rule?.status==='active'&&s.recovery.rule.expires>s.clock&&same(review.target?.cadence,{option:s.recovery.rule.option,at:s.recovery.agenda?.allowedTimes?.[0]})&&same(review.target?.training,s.active?.training)&&same(review.target?.nutrition,s.active?.nutrition);
  if(!(reviewBound&&s.proposal===null&&s.member===false&&s.trainer===false&&s.comparison===null&&s.sourceRevision===o.sourceRevision+1&&s.sourceGeneration===o.sourceGeneration+1&&s.revision===o.revision+1&&typeof s.sourceHash==='string'&&/^[a-f0-9]{64}$/.test(s.sourceHash)&&same(s.audit,[...o.audit,{revision:s.revision,action:'complete',role:'member',source:s.sourceHash,plan:s.active.version}])))return false;
  const queue=typeof module!=='undefined'?require('./draft_queue.js'):globalThis.FMZDraftQueue;
  if(typeof queue?.fingerprint!=='function')return false;
  const original=structuredClone(o),records=[];
  // domain.view adds only this derived source field to each raw record.
  // Verify that projection before removing it from invalidate's material.
  for(const row of original.records){
   const {source,...record}=row;
   if(source!==await queue.fingerprint({planned:record.planned,planVersion:record.planVersion,unit:record.unit}))return false;
   records.push(record);
  }
  const expected=await queue.fingerprint({pair:original.pair,recovery:original.recovery,records,health:original.healthLatch});
  return s.sourceHash===expected&&JSON.stringify(b)===bindingRaw&&JSON.stringify(view)===viewRaw;
  }catch(_){return false;}
 }
 function checkinPanel(view,language){
  const w=k=>checkinWords[k][language],b=checkinBinding(view,0),missing=view?.state?.consent===true&&Array.isArray(view.state.recovery?.rows)&&view.state.recovery.rows.at(-1)?.value===null;
  return `<section class="checkin-completion" data-checkin-completion><h2>${w('title')}</h2><p>${w('boundary')}</p><p data-checkin-completion-status>${w(b?.done?'done':!b?missing?'missing':'unavailable':view.state.completion?'changedRow':'open')}</p>${b?`<p>${w('version')} ${b.row.version}</p>`:''}<button type="button" data-action="complete"${!b||b.done?' disabled':''}>${w('open')}</button></section>`;
 }
 function checkinDialog(b,language,dirty){
  const w=k=>checkinWords[k][language],row=b?.row,date=row?new Intl.DateTimeFormat(['nl','en','de'][language],{dateStyle:'medium',timeZone:'UTC'}).format(new Date(row.day)):'';
  return `<h2 id="checkin-complete-title" tabindex="-1">${w('title')}</h2><p>${w('boundary')}</p>${b?`<dl><dt>${w('date')}</dt><dd>${e(date)}</dd><dt>${w('value')}</dt><dd>${e(row.value)} · ${P.recoveryWords[row.metric][language]}</dd><dt>${w('version')}</dt><dd>${row.version}</dd></dl><details><summary>${w('details')}</summary><p>${e(b.expected.id)} · ${e(row.id)} · ${e(b.workspace)} · ${e(b.state.sourceHash)} · ${b.state.sourceRevision}</p></details>`:''}<p data-checkin-feedback role="status" aria-live="polite">${w(dirty?'dirty':!b?'unavailable':b.done?'done':'open')}</p><div class="actions"><button type="button" data-checkin-confirm${dirty||!b||b.done?' disabled':''}>${w('confirm')}</button><button type="button" data-checkin-cancel>${w('cancel')}</button></div>`;
 }
 return {checkinWords,checkinBinding,checkinCurrent,checkinConfirmed,checkinPanel,checkinDialog};
})());
Object.assign(FMZPanels,(()=>{
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const preferencesWords={
  title:['Weergavevoorkeuren controleren','Review display preferences','Anzeigeeinstellungen prüfen'],
  check:['Wijzigingen controleren','Review changes','Änderungen prüfen'],
  confirm:['Deze voorkeuren opslaan','Save these preferences','Diese Einstellungen speichern'],
  cancel:['Terug · invoer behouden','Back · keep input','Zurück · Eingabe behalten'],
  boundary:['Alleen de weergave verandert. Bronwaarden, invoereenheden, registraties en het fysieke plan blijven ongewijzigd. De taal en het thema worden pas na passende teruglezing toegepast.','Only the display changes. Source values, input units, records and the physical plan stay unchanged. Language and theme apply only after matching readback.','Nur die Anzeige ändert sich. Quellwerte, Eingabeeinheiten, Einträge und der physische Plan bleiben unverändert. Sprache und Design werden erst nach passender Rücklesung angewendet.'],
  language:['Taal','Language','Sprache'],theme:['Thema','Theme','Design'],units:['Weergave-eenheden','Display units','Anzeigeeinheiten'],
  light:['Licht','Light','Hell'],dark:['Donker','Dark','Dunkel'],metric:['Metrisch','Metric','Metrisch'],imperial:['Imperiaal','Imperial','Imperial'],
  old:['Opgeslagen','Saved','Gespeichert'],next:['Gekozen','Selected','Ausgewählt'],
  unchanged:['Deze voorkeuren zijn al opgeslagen; er is niets verstuurd.','These preferences are already saved; nothing was sent.','Diese Einstellungen sind bereits gespeichert; nichts wurde gesendet.'],
  unavailable:['Voorkeuren of toegang ontbreken. Lees de huidige gegevens opnieuw; er is niets verstuurd.','Preferences or access are unavailable. Read the current data again; nothing was sent.','Einstellungen oder Zugriff nicht verfügbar. Aktuelle Daten erneut lesen; nichts wurde gesendet.'],
  dirty:['Er staat andere onbewaarde invoer. Bewaar of herstel die eerst; deze actie slaat die velden niet op.','There is other unsaved input. Save or revert it first; this action does not save those fields.','Es gibt weitere ungespeicherte Eingaben. Zuerst speichern oder zurücksetzen; diese Aktion speichert diese Felder nicht.'],
  pending:['Een eerdere aanvraag is nog onzeker. Controleer die oorspronkelijke aanvraag; er wordt geen nieuwe verstuurd.','An earlier request is still uncertain. Review that original request; no new request is sent.','Eine frühere Anfrage ist noch ungewiss. Die ursprüngliche Anfrage prüfen; keine neue wird gesendet.'],
  changed:['Invoer, bron of sessie gewijzigd. Sluit deze controle en beoordeel opnieuw.','Input, source or session changed. Close this review and review again.','Eingabe, Quelle oder Sitzung geändert. Diese Prüfung schließen und erneut prüfen.'],
  sending:['Voorkeuren worden verstuurd…','Sending preferences…','Einstellungen werden gesendet…'],
  saved:['De juiste voorkeuren zijn teruggelezen en toegepast. Bronwaarden en registraties zijn behouden.','The matching preferences were read back and applied. Source values and records were preserved.','Die passenden Einstellungen wurden zurückgelesen und angewendet. Quellwerte und Einträge blieben erhalten.'],
  unverified:['Opslag van deze voorkeuren is niet bevestigd. Je invoer en huidige weergave blijven behouden. Geen automatische herhaling.','Saving these preferences is not confirmed. Your input and current display are kept. No automatic retry.','Das Speichern dieser Einstellungen ist nicht bestätigt. Eingaben und aktuelle Anzeige bleiben erhalten. Keine automatische Wiederholung.']
 };
 function preferencesInput(value){
  if(!value||Object.keys(value).sort().join(',')!=='language,theme,units'||!['nl','en','de'].includes(value.language)||!['light','dark'].includes(value.theme)||!['metric','imperial'].includes(value.units))return null;
  return {language:value.language,theme:value.theme,units:value.units};
 }
 function preferencesBinding(view,epoch){
  try{
   const s=view?.state,p=preferencesInput(s?.preferences);
   if(!p||!Number.isSafeInteger(epoch)||view.role!=='member'||view.capabilities?.full_day21!==false||view.capabilities.registration12===true||s.consent!==true||typeof view.actor!=='string'||!view.actor||typeof view.workspace!=='string'||!view.workspace||!Number.isSafeInteger(view.version)||view.version<0||view.version!==s.revision||!Array.isArray(s.audit)||!Number.isSafeInteger(s.active?.version)||typeof s.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(s.sourceHash))return null;
   if(!Number.isFinite(s.clock)||[s.pair?.link?.expires,s.pair?.training?.expires,s.pair?.nutrition?.expires,s.recovery?.sources?.expires].some(x=>!Number.isFinite(x)||x<=s.clock))return null;
   return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,raw:JSON.stringify(view),state:structuredClone(s),capabilities:structuredClone(view.capabilities),preferences:p};
  }catch(_){return null;}
 }
 function preferencesCurrent(b,view,epoch){return !!b&&epoch===b.epoch&&JSON.stringify(view)===b.raw&&!!preferencesBinding(view,epoch);}
 function preferencesConfirmed(b,view,epoch,value){
  try{
   const p=preferencesInput(value),s=view?.state,o=b?.state;
   if(!p||!b||same(p,b.preferences)||epoch!==b.epoch||view?.actor!==b.actor||view.workspace!==b.workspace||view.role!=='member'||!same(view.capabilities,b.capabilities)||s?.consent!==true||view.version!==b.version+1||s.revision!==o.revision+1||!same(s.preferences,p))return false;
   if([...new Set([...Object.keys(o),...Object.keys(s)])].some(k=>!['preferences','revision','audit'].includes(k)&&!same(o[k],s[k])))return false;
   return same(s.audit,[...o.audit,{revision:s.revision,action:'preferences',role:'member',source:o.sourceHash,plan:o.active.version}]);
  }catch(_){return false;}
 }
 function preferencesDialog(b,value,language,problem){
  const w=k=>preferencesWords[k][language],p=preferencesInput(value),caption=(k,v)=>k==='language'?({nl:'Nederlands',en:'English',de:'Deutsch'}[v]||'—'):preferencesWords[v]?.[language]||'—';
  return `<h2 id="preferences-review-title" tabindex="-1">${w('title')}</h2><p>${w('boundary')}</p>${b&&p?['language','theme','units'].map(k=>`<section class="preferences-change" data-preferences-change="${k}"><h3>${w(k)}</h3><dl><dt>${w('old')}</dt><dd data-preferences-old="${k}">${e(caption(k,b.preferences[k]))}</dd><dt>${w('next')}</dt><dd data-preferences-next="${k}">${e(caption(k,p[k]))}</dd></dl></section>`).join(''):''}<p data-preferences-feedback role="status" aria-live="polite">${w(problem||'check')}</p><div class="actions"><button type="button" data-preferences-confirm${problem?' disabled':''}>${w('confirm')}</button><button type="button" data-preferences-cancel>${w('cancel')}</button></div>`;
 }
 return {preferencesWords,preferencesInput,preferencesBinding,preferencesCurrent,preferencesConfirmed,preferencesDialog};
})());
Object.assign(FMZPanels,(()=>{
 const P=FMZPanels,same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const checkinTimeWords={
  title:['Check-inmoment controleren','Review check-in time','Check-in-Zeit prüfen'],
  boundary:['Je maakt alleen een voorstel voor een toegestaan check-inmoment. Het actieve plan verandert niet. Bevestig en pas het voorstel daarna afzonderlijk toe; Route A vraagt ook trainergoedkeuring. Geen nieuwe agenda of tijdzone wordt ingesteld.','You are only proposing an allowed check-in time. The active plan stays unchanged. Confirm and apply the proposal separately afterwards; Route A also requires trainer approval. No new schedule or time zone is configured.','Du schlägst nur eine zulässige Check-in-Zeit vor. Der aktive Plan bleibt unverändert. Danach separat bestätigen und anwenden; Route A benötigt auch Trainerfreigabe. Kein neuer Zeitplan und keine Zeitzone werden eingerichtet.'],
  active:['Actief moment','Active time','Aktive Zeit'],pendingTime:['Huidig voorstel','Current proposal','Aktueller Vorschlag'],selected:['Gekozen moment','Selected time','Gewählte Zeit'],
  confirm:['Dit tijdvoorstel versturen','Send this time proposal','Diesen Zeitvorschlag senden'],cancel:P.preferencesWords.cancel,
  dirty:['Andere velden zijn nog onbewaard. Ga terug en bewaar of herstel die eerst; een tijdvoorstel slaat ze niet op.','Other fields are unsaved. Go back and save or revert them first; a time proposal does not save them.','Andere Felder sind ungespeichert. Zurückgehen und zuerst speichern oder zurücksetzen; ein Zeitvorschlag speichert sie nicht.'],
  unavailable:['Geen geldig check-inmoment beschikbaar bij deze bron, registraties of toegang. Er wordt niets verstuurd.','No valid check-in time is available for this source, records or access. Nothing is sent.','Für diese Quelle, Einträge oder diesen Zugriff ist keine gültige Check-in-Zeit verfügbar. Nichts wird gesendet.'],
  unchanged:['Dit moment staat al in het huidige voorstel of plan. Er wordt niets verstuurd.','This time is already in the current proposal or plan. Nothing is sent.','Diese Zeit steht bereits im aktuellen Vorschlag oder Plan. Nichts wird gesendet.'],
  pending:P.preferencesWords.pending,changed:P.preferencesWords.changed,sending:['Tijdvoorstel versturen…','Sending time proposal…','Zeitvorschlag wird gesendet…'],
  saved:['Het juiste tijdvoorstel is teruggelezen. Het actieve plan is nog ongewijzigd; beoordeel, bevestig en pas apart toe.','The matching time proposal was read back. The active plan is still unchanged; review, confirm and apply separately.','Der passende Zeitvorschlag wurde zurückgelesen. Der aktive Plan bleibt unverändert; separat prüfen, bestätigen und anwenden.'],
  unverified:['Dit tijdvoorstel is niet bevestigd. Je invoer blijft staan; geen automatische herhaling of toepassing.','This time proposal is not confirmed. Your input is kept; no automatic retry or application.','Dieser Zeitvorschlag ist nicht bestätigt. Deine Eingaben bleiben erhalten; keine automatische Wiederholung oder Anwendung.'],
  review:['Bekijk het afzonderlijke voorstel','Review the separate proposal','Separaten Vorschlag prüfen'],details:P.checkinWords.details
 };
 function checkinTimeBinding(view,epoch){
  const b=P.preferencesBinding(view,epoch),s=b?.state,rows=s?.recovery?.rows,times=s?.recovery?.agenda?.allowedTimes,q=s?.recovery?.rule;
  if(!b||s.healthLatch!==false||!Number.isSafeInteger(s.sourceRevision)||!Number.isSafeInteger(s.sourceGeneration)||!Array.isArray(rows)||rows.length!==12||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!['sleep','recovery'].includes(r.metric)||!Number.isSafeInteger(r.value)||r.coverage!=='complete'||r.quality!=='confirmed')||!Array.isArray(times)||!times.length||new Set(times).size!==times.length||times.some(t=>typeof t!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||q?.status!=='active'||typeof q.option!=='string'||!q.option||!Number.isFinite(q.at)||q.at>s.clock||!Number.isFinite(q.expires)||q.expires<=s.clock)return null;
  return {...b,times:structuredClone(times),target:structuredClone(s.review?.target||s.active),option:q.option};
 }
 function checkinTimeInput(b,value){return b&&typeof value==='string'&&b.times.includes(value)?{domain:'time',value}:null;}
 function checkinTimeCurrent(b,v,epoch){return P.preferencesCurrent(b,v,epoch)&&!!checkinTimeBinding(v,epoch);}
 async function checkinTimeConfirmed(b,v,epoch,data){
  try{
   const snapshot=JSON.stringify([b,v,data]),s=v?.state,o=b?.state;
   if(!b||!same(checkinTimeInput(b,data?.value),data)||v?.actor!==b.actor||v.workspace!==b.workspace||v.role!=='member'||epoch!==b.epoch||s?.consent!==true||!same(v.capabilities,b.capabilities)||v.version!==b.version+1||s.revision!==o.revision+1)return false;
   const changed=new Set(['sourceRevision','sourceHash','review','proposal','member','trainer','comparison','facts','notices','status','reason','revision','audit','progress','unresolvedComparisons','comparisonExample']);
   if([...new Set([...Object.keys(s),...Object.keys(o)])].some(k=>!changed.has(k)&&!same(s[k],o[k])))return false;
   const target={...structuredClone(b.target),cadence:{option:b.option,at:data.value}};
   if(!same(s.review,{target,base:o.active.version,source:s.sourceHash,sourceRevision:o.sourceRevision+1,kind:'time',rule:o.recovery.rule,restores:null,member:false,trainer:false})||s.sourceRevision!==o.sourceRevision+1||s.proposal!==null||s.member!==false||s.trainer!==false||s.comparison!==null||!same(s.facts,[])||s.status!=='pending'||s.reason!=='time')return false;
   if(!same(s.notices,o.notices.map(n=>n.status==='current'?{...n,status:'superseded'}:n))||!same(s.audit,[...o.audit,{revision:s.revision,action:'edit',role:'member',source:s.sourceHash,plan:o.active.version}]))return false;
   if(!same(s.progress,{...o.progress,comparison:null,missingWindows:['training','nutrition']})||!same(s.unresolvedComparisons,[{metric:'training',reason:'complete_comparable_multi_day_window_missing'},{metric:'nutrition',reason:'complete_comparable_multi_day_window_missing'}])||!same(s.comparisonExample,{...o.comparisonExample,revision:(o.comparisonHistory.at(-1)?.revision||0)+1}))return false;
   const queue=typeof module!=='undefined'?require('./draft_queue.js'):globalThis.FMZDraftQueue;if(typeof queue?.fingerprint!=='function')return false;
   const original=structuredClone(o),records=[];
   for(const {source,...row}of original.records){if(source!==await queue.fingerprint({planned:row.planned,planVersion:row.planVersion,unit:row.unit}))return false;records.push(row);}
   const expected=await queue.fingerprint({pair:original.pair,recovery:original.recovery,records,health:original.healthLatch});
   return s.sourceHash===expected&&JSON.stringify([b,v,data])===snapshot;
  }catch(_){return false;}
 }
 function checkinTimeForm(view,language){
  const s=view?.state,b=checkinTimeBinding(view,0),w=k=>checkinTimeWords[k][language],selected=(s?.review?.target||s?.active)?.cadence?.at,times=b?.times||[];
  return `<section class="checkin-time"><h2>${w('title')}</h2><p>${w('boundary')}</p><p data-checkin-time-active>${w('active')}: ${esc(s?.active?.cadence?.at||'—')}</p>${s?.review?`<p data-checkin-time-pending>${w('pendingTime')}: ${esc(s.review.target?.cadence?.at||'—')}</p>`:''}${!b?`<p role="status">${w('unavailable')}</p>`:''}<form data-time><label>${w('selected')}<select name="at"${!b?' disabled':''}>${times.map(t=>`<option value="${esc(t)}"${t===selected?' selected':''}>${esc(t)}</option>`).join('')}</select></label><button type="submit"${!b?' disabled':''}>${w('title')}</button></form></section>`;
 }
 function checkinTimeDialog(b,data,l,problem){
  const w=k=>checkinTimeWords[k][l];
  return `<h2 id="checkin-time-review-title" tabindex="-1">${w('title')}</h2><p>${w('boundary')}</p>${b?`<dl><dt>${w('active')}</dt><dd>${esc(b.state.active.cadence.at)}</dd>${b.state.review?`<dt>${w('pendingTime')}</dt><dd>${esc(b.target.cadence.at)}</dd>`:''}<dt>${w('selected')}</dt><dd>${esc(data?.value||'—')}</dd></dl><details><summary>${w('details')}</summary><p>${esc(b.workspace)} · ${b.version} · ${esc(b.state.recovery.rule.id)} v${b.state.recovery.rule.version} · ${esc(b.state.sourceHash)} · ${b.state.sourceRevision}</p></details>`:''}<p data-checkin-time-feedback role="status" aria-live="polite">${w(problem||'title')}</p><div class="actions"><button type="button" data-checkin-time-send${problem?' disabled':''}>${w('confirm')}</button><button type="button" data-checkin-time-cancel>${w('cancel')}</button></div>`;
 }
 return {checkinTimeWords,checkinTimeBinding,checkinTimeInput,checkinTimeCurrent,checkinTimeConfirmed,checkinTimeForm,checkinTimeDialog};
})());
FMZPanels.restoreReadbackWords={
 read:['Voorstel opnieuw controleren','Check proposal again','Vorschlag erneut prüfen'],
 reading:['Het verstuurde voorstel teruglezen…','Reading back the submitted proposal…','Der gesendete Vorschlag wird zurückgelesen…'],
 open:['Dit terugzetvoorstel bekijken','View this restore proposal','Diesen Wiederherstellungsvorschlag ansehen'],
 input:['Je invoer blijft staan. Bewaar of herstel deze eerst voordat je het voorstel opnieuw terugleest.','Your input is retained. Save or revert it before reading the proposal again.','Deine Eingaben bleiben erhalten. Speichere sie oder setze sie zurück, bevor du den Vorschlag erneut liest.']
};
FMZPanels.planApplyRecoveryWords={
 read:['Toegepaste versie opnieuw controleren','Check applied version again','Angewendete Version erneut prüfen'],
 reading:['De toegepaste planversie en historie teruglezen…','Reading back the applied plan version and history…','Angewendete Planversion und Verlauf werden zurückgelesen…'],
 open:['Bekijk opgeslagen planversie','View saved plan version','Gespeicherte Planversion ansehen'],
 input:['Je invoer blijft staan. Bewaar of herstel deze eerst voordat je de toegepaste versie opnieuw terugleest.','Your input is retained. Save or revert it before reading the applied version again.','Deine Eingaben bleiben erhalten. Speichere sie oder setze sie zurück, bevor du die angewendete Version erneut liest.']
};
if(typeof module!=='undefined')module.exports=FMZPanels;
