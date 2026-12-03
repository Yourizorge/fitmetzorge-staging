(function(root){
 'use strict';
 // Presentation of windows.compare results only. No new comparison, source,
 // authority, date window, recommendation or persistence is created here.
 const words={
  title:['Voortgang uit registraties','Progress from records','Fortschritt aus Einträgen'],
  versions:['Bewaarde versies','Saved versions','Gespeicherte Versionen'],
  versionNote:['Dit zijn aantallen versies, geen score voor lichamelijke vooruitgang.','These are version counts, not a physical progress score.','Dies sind Versionszahlen, keine Bewertung körperlicher Fortschritte.'],
  planVersions:['Planversies','Plan versions','Planversionen'],planVersion:['Huidige planversie','Current plan version','Aktuelle Planversion'],
  registrationVersions:['Registratieversies','Record versions','Eintragsversionen'],recoveryVersions:['Herstelregistratieversies','Recovery record versions','Versionen der Erholungseinträge'],intakeVersions:['Intakeversies','Intake versions','Intakeversionen'],
  comparison:['Vergelijking van bronregistraties','Comparison of source records','Vergleich der Quelleinträge'],
  boundary:['Afzonderlijk vastgelegde synthetische bronreeks. Dit vult ontbrekende dagregistraties niet aan en is geen advies, diagnose of trainingsvrijgave.','Separately recorded synthetic source series. This does not fill missing daily records or provide advice, a diagnosis or clearance to train.','Separat erfasste synthetische Quellenreihe. Sie ergänzt keine fehlenden Tageseinträge und ist weder Beratung noch Diagnose oder Trainingsfreigabe.'],
  previous:['Eerste drie dagen','First three days','Erste drei Tage'],current:['Laatste drie dagen','Last three days','Letzte drei Tage'],delta:['Verschil: laatste min eerste','Difference: last minus first','Differenz: letzte minus erste'],
  mean:['Gemiddelde per dag','Daily average','Tagesdurchschnitt'],sum:['Totaal over drie dagen','Total over three days','Summe über drei Tage'],
  sleep:['Slaapregistratie','Sleep record','Schlafeintrag'],recovery:['Zelf gemeld herstelgevoel','Self-reported recovery feeling','Selbstberichtetes Erholungsgefühl'],nutrition:['Geregistreerde voeding','Logged nutrition','Erfasste Ernährung'],training:['Geregistreerde voltooide sets','Recorded completed sets','Erfasste abgeschlossene Sätze'],
  min:['minuten','minutes','Minuten'],score_1_10:['punten (zelfrapportage 1–10)','points (self-report 1–10)','Punkte (Selbstbericht 1–10)'],kcal_logged:['geregistreerde kcal','logged kcal','erfasste kcal'],sets:['sets','sets','Sätze'],
  exact:['Exacte berekening en bronversies','Exact calculation and source versions','Exakte Berechnung und Quellversionen'],
  revision:['Vergelijkingsversie','Comparison version','Vergleichsversion'],source:['Bronbinding','Source binding','Quellenbindung'],bundle:['Bronbundel','Source bundle','Quellenpaket'],
  rounding:['≈ betekent alleen afgeronde weergave; de exacte berekening staat bij de bronnen.','≈ only indicates display rounding; the exact calculation is shown with the sources.','≈ kennzeichnet nur eine gerundete Anzeige; die exakte Berechnung steht bei den Quellen.'],
  noDates:['Kalenderdatums zijn niet in deze vergelijkingsuitkomst opgeslagen; er worden geen datums afgeleid.','Calendar dates are not stored in this comparison result; no dates are inferred.','Kalenderdaten sind in diesem Vergleichsergebnis nicht gespeichert; es werden keine Daten abgeleitet.'],
  missing:['Ontbreekt','Missing','Fehlt'],missingWindow:['Geen actuele volledige, vergelijkbare bronreeks beschikbaar. Er wordt geen conclusie getoond.','No current complete, comparable source series is available. No conclusion is shown.','Keine aktuelle vollständige, vergleichbare Quellenreihe verfügbar. Es wird keine Schlussfolgerung angezeigt.'],
  invalid:['De gelezen vergelijking of bronversies passen niet bij elkaar. Er worden geen vergelijkingswaarden getoond.','The read comparison or source versions do not match. Comparison values are not shown.','Der gelesene Vergleich oder die Quellversionen stimmen nicht überein. Vergleichswerte werden nicht angezeigt.'],
  access:['Deze voortgang is niet beschikbaar binnen de huidige toegang of toestemming.','This progress is unavailable under the current access or consent.','Dieser Fortschritt ist mit dem aktuellen Zugriff oder der Einwilligung nicht verfügbar.'],
  comparison_expired:['De vergelijkingsbron is verlopen.','The comparison source has expired.','Die Vergleichsquelle ist abgelaufen.'],
  comparison_incomplete:['De bronreeks is niet volledig.','The source series is incomplete.','Die Quellenreihe ist unvollständig.'],
  comparison_incomparable:['De registraties zijn niet vergelijkbaar.','The records are not comparable.','Die Einträge sind nicht vergleichbar.'],
  comparison_binding:['De bronkoppeling komt niet overeen.','The source binding does not match.','Die Quellenbindung stimmt nicht überein.'],
  comparison_manifest:['De bronversies komen niet overeen.','The source versions do not match.','Die Quellversionen stimmen nicht überein.'],
  complete_comparable_multi_day_window_missing:['Een volledig vergelijkbaar meerdaags venster ontbreekt.','A complete comparable multi-day window is missing.','Ein vollständig vergleichbares mehrtägiges Zeitfenster fehlt.']
 };
 const metrics={sleep:{unit:'min',divisor:3},recovery:{unit:'score_1_10',divisor:3},nutrition:{unit:'kcal_logged',divisor:3},training:{unit:'sets',divisor:1}};
 const counts=['planVersions','planVersion','registrationVersions','recoveryVersions','intakeVersions'];
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),int=Number.isSafeInteger,hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 function checked(s){
  const c=s.comparison;
  if(!exact(c,['bundleHash','basis','revision','facts','physical_advice_authorized','automatic_actions_allowed','sourceTruth'])||!hash(c.bundleHash)||!hash(c.basis)||!int(c.revision)||c.revision<1||c.physical_advice_authorized!==false||c.automatic_actions_allowed!==false||c.sourceTruth!=='synthetic_source_validation_not_live_authenticity'||!Array.isArray(c.facts)||c.facts.length!==4||!equal(s.facts,c.facts)||!Array.isArray(s.comparisonHistory)||!equal(s.comparisonHistory.at(-1),c))return null;
  // The existing server read model supplies the current basis via W.example.
  // Compare only its binding, never borrow its generated rows or dates as logs.
  if(c.basis!==s.comparisonExample?.source||s.comparisonExample?.planVersion!==s.active?.version||!equal(s.progress?.comparison,c))return null;
  const seen=new Set(),refs=new Set();
  for(const f of c.facts){
   if(!exact(f,['metric','unit','previous','current','delta','refs'])||!Object.hasOwn(metrics,f.metric)||seen.has(f.metric))return null;
   seen.add(f.metric);const m=metrics[f.metric];
   if(f.unit!==m.unit||!exact(f.previous,['sum','divisor'])||!exact(f.current,['sum','divisor'])||!exact(f.delta,['numerator','divisor']))return null;
   if(![f.previous.sum,f.current.sum,f.delta.numerator].every(int)||f.previous.sum<0||f.current.sum<0||f.previous.divisor!==m.divisor||f.current.divisor!==m.divisor||f.delta.divisor!==m.divisor||f.delta.numerator!==f.current.sum-f.previous.sum)return null;
   if(!Array.isArray(f.refs)||f.refs.length!==6)return null;
   for(const r of f.refs){if(!exact(r,['id','version'])||typeof r.id!=='string'||!/^syn-[a-z0-9-]+$/.test(r.id)||!int(r.version)||r.version<1||refs.has(r.id))return null;refs.add(r.id);}
  }
  return c;
 }
 function render(view,language=0){
  const l=[0,1,2].includes(language)?language:0,w=k=>words[k][l],s=view?.state;
  const section=content=>`<section class="progress-view" data-progress-view style="overflow-wrap:anywhere"><h2>${w('title')}</h2>${content}</section>`;
  if(view?.role!=='member'||!view.actor||!view.workspace||s?.consent!==true||view.capabilities?.full_day21!==false||view.capabilities?.registration12)return section(`<p role="status" data-progress-status="access">${w('access')}</p>`);
  const versions=`<h3>${w('versions')}</h3><p>${w('versionNote')}</p><dl>${counts.map(k=>`<dt>${w(k)}</dt><dd data-progress-count="${k}">${int(s.progress?.[k])&&s.progress[k]>=0?esc(s.progress[k]):w('missing')}</dd>`).join('')}</dl>`;
  const intro=`${versions}<h3>${w('comparison')}</h3><p>${w('boundary')}</p>`;
  if(s.comparison==null){
   const reasons=Array.isArray(s.unresolvedComparisons)?s.unresolvedComparisons.filter(r=>r&&Object.hasOwn(metrics,r.metric)&&Object.hasOwn(words,r.reason)&&r.reason==='complete_comparable_multi_day_window_missing'):[];
   const reason=['comparison_expired','comparison_incomplete','comparison_incomparable','comparison_binding','comparison_manifest'].includes(s.reason)?`<p>${w(s.reason)}</p>`:'';
   return section(`${intro}<p role="status" data-progress-status="missing">${w('missingWindow')}</p>${reason}${reasons.length?`<ul>${reasons.map(r=>`<li>${w(r.metric)}: ${w(r.reason)}</li>`).join('')}</ul>`:''}`);
  }
  const c=checked(s);if(!c)return section(`${intro}<p role="status" data-progress-status="invalid">${w('invalid')}</p>`);
  const fmt=new Intl.NumberFormat(['nl','en','de'][l],{maximumFractionDigits:2});
  const value=(n,d)=>(n%d?'≈ ':'')+fmt.format(n/d);
  const fact=f=>`<article data-progress-metric="${f.metric}"><h4>${w(f.metric)}</h4><p>${w(metrics[f.metric].divisor===1?'sum':'mean')} · ${w(f.unit)}</p><dl><dt>${w('previous')}</dt><dd data-progress-value="previous">${esc(value(f.previous.sum,f.previous.divisor))} ${w(f.unit)}</dd><dt>${w('current')}</dt><dd data-progress-value="current">${esc(value(f.current.sum,f.current.divisor))} ${w(f.unit)}</dd><dt>${w('delta')}</dt><dd data-progress-value="delta">${esc(value(f.delta.numerator,f.delta.divisor))} ${w(f.unit)}</dd></dl><details><summary>${w('exact')}</summary><p>${w('previous')}: ${esc(f.previous.sum)} ÷ ${f.previous.divisor}; ${w('current')}: ${esc(f.current.sum)} ÷ ${f.current.divisor}; ${w('delta')}: (${esc(f.current.sum)} − ${esc(f.previous.sum)}) ÷ ${f.delta.divisor} = ${esc(f.delta.numerator)} ÷ ${f.delta.divisor}</p><ol>${f.refs.map(r=>`<li>${esc(r.id)} · v${r.version}</li>`).join('')}</ol></details></article>`;
  return section(`${intro}<p data-progress-status="available">${w('revision')}: ${c.revision}</p><p>${w('noDates')}</p><p>${w('rounding')}</p>${Object.keys(metrics).map(m=>fact(c.facts.find(f=>f.metric===m))).join('')}<details><summary>${w('source')}</summary><dl><dt>${w('source')}</dt><dd><code>${esc(c.basis)}</code></dd><dt>${w('bundle')}</dt><dd><code>${esc(c.bundleHash)}</code></dd></dl></details>`);
 }
 const api={render};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FMZProgressView=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
