(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.FMZAccountToolsUI = factory();
})(globalThis, function () {
  'use strict';
  // Presentation only. Main owns source selection, time, session and transport.
  const categories = Object.freeze(['training', 'nutrition', 'recovery', 'plans', 'preferences']);
  const words = {
    title: ['Accountgereedschap', 'Account tools', 'Kontowerkzeuge'],
    boundary: ['Lokale synthetische weergave. Dit overzicht verleent geen toegang en exporteert of verwijdert niets.', 'Local synthetic view. This overview grants no access and exports or deletes nothing.', 'Lokale synthetische Ansicht. Diese Übersicht gewährt keinen Zugriff und exportiert oder löscht nichts.'],
    access: ['Toegang bij laatste controle', 'Access at last check', 'Zugriff bei letzter Prüfung'],
    unknown: ['UNKNOWN — toegang onbekend', 'UNKNOWN — access unknown', 'UNKNOWN — Zugriff unbekannt'],
    unknownHelp: ['Er is geen bruikbare toegangsbron. Onbekend betekent niet Free of verlopen.', 'There is no usable access source. Unknown does not mean Free or expired.', 'Es gibt keine verwendbare Zugriffsquelle. Unbekannt bedeutet weder Free noch abgelaufen.'],
    sourceExpired: ['De bron is verlopen; de toegang is UNKNOWN. Controleer opnieuw.', 'The source has expired; access is UNKNOWN. Check again.', 'Die Quelle ist abgelaufen; der Zugriff ist UNKNOWN. Erneut prüfen.'],
    free: ['Free', 'Free', 'Free'], current: ['Actueel', 'Current', 'Aktuell'],
    trial: ['Proefperiode', 'Trial', 'Testphase'],
    active: ['Actief', 'Active', 'Aktiv'], expired: ['Verlopen', 'Expired', 'Abgelaufen'],
    revoked: ['Ingetrokken', 'Revoked', 'Widerrufen'], scheduled: ['Gepland', 'Scheduled', 'Geplant'],
    refresh: ['Toegang opnieuw controleren', 'Check access again', 'Zugriff erneut prüfen'],
    loading: ['Controleren…', 'Checking…', 'Wird geprüft…'],
    accessError: ['Toegang kon niet worden gecontroleerd. Probeer opnieuw; je selectie blijft staan.', 'Access could not be checked. Try again; your selection is retained.', 'Der Zugriff konnte nicht geprüft werden. Erneut versuchen; deine Auswahl bleibt erhalten.'],
    exportTitle: ['Eigen exportselectie bekijken', 'Preview own export selection', 'Eigene Exportauswahl prüfen'],
    metadata: ['Alleen bronmetadata: bron-ID, versie, rijenaantal en hash. Geen gegevensinhoud of download.', 'Source metadata only: source ID, version, row count and hash. No data content or download.', 'Nur Quellmetadaten: Quell-ID, Version, Zeilenanzahl und Hash. Keine Dateninhalte und kein Download.'],
    scope: ['Dit overzicht omvat alleen de vijf genoemde categorieën; het is geen volledige account-export.', 'This overview covers only the five listed categories; it is not a full account export.', 'Diese Übersicht umfasst nur die fünf genannten Kategorien; sie ist kein vollständiger Kontoexport.'],
    choose: ['Kies categorieën', 'Choose categories', 'Kategorien wählen'],
    training: ['Training', 'Training', 'Training'], nutrition: ['Voeding', 'Nutrition', 'Ernährung'],
    recovery: ['Herstel', 'Recovery', 'Erholung'], plans: ['Plannen', 'Plans', 'Pläne'],
    preferences: ['Voorkeuren', 'Preferences', 'Einstellungen'],
    preview: ['Selectie bekijken', 'Preview selection', 'Auswahl prüfen'],
    chooseFirst: ['Kies minstens één categorie om de metadata te bekijken.', 'Choose at least one category to preview metadata.', 'Wähle mindestens eine Kategorie, um die Metadaten zu prüfen.'],
    selected: ['Selectie gewijzigd. Bekijk de metadata opnieuw.', 'Selection changed. Preview the metadata again.', 'Auswahl geändert. Metadaten erneut prüfen.'],
    previewOnly: ['Metadata-overzicht gereed. Downloaden is niet beschikbaar.', 'Metadata preview ready. Download is not available.', 'Metadatenübersicht bereit. Ein Download ist nicht verfügbar.'],
    sourcesMissing: ['Een gekozen bron ontbreekt. Dit overzicht is onvolledig.', 'A selected source is missing. This overview is incomplete.', 'Eine gewählte Quelle fehlt. Diese Übersicht ist unvollständig.'],
    missing: ['Ontbrekende bronnen', 'Missing sources', 'Fehlende Quellen'],
    previewError: ['Het overzicht kon niet worden gecontroleerd. Je selectie blijft staan; probeer opnieuw.', 'The preview could not be checked. Your selection is retained; try again.', 'Die Übersicht konnte nicht geprüft werden. Deine Auswahl bleibt erhalten; erneut versuchen.'],
    source: ['Bron-ID', 'Source ID', 'Quell-ID'], revision: ['Versie', 'Version', 'Version'],
    count: ['Rijen', 'Rows', 'Zeilen'], hash: ['Bronhash', 'Source hash', 'Quellhash'],
    // R7 wissen (AVG, 2026-12-23): downloading and deleting now live in the app (Profiel → Mijn gegevens, privacy_v1);
    // this synthetic overview itself still exports and deletes nothing.
    deletion: ['Gegevens downloaden of account verwijderen', 'Download data or delete account', 'Daten herunterladen oder Konto löschen'],
    deletionHelp: ['Dit overzicht verwijdert niets. Je gegevens downloaden of je account verwijderen doe je in de app bij Profiel → Mijn gegevens. De eigenaar kan een verzoek per mail afhandelen bij App-leden → Privacyverzoek.', 'This overview deletes nothing. To download your data or delete your account, go to Profile → My data in the app. The owner can handle a request by e-mail under App members → Privacy request.', 'Diese Übersicht löscht nichts. Daten herunterladen oder Konto löschen geht in der App unter Profil → Meine Daten. Der Inhaber kann eine Anfrage per E-Mail unter App-Mitglieder → Datenschutzanfrage bearbeiten.'],
    changed: ['De accountcontext is veranderd. Controleer de actuele gegevens opnieuw.', 'The account context changed. Check the current data again.', 'Der Kontokontext hat sich geändert. Aktuelle Daten erneut prüfen.'],
    unavailable: ['Geen actuele accountcontext beschikbaar.', 'No current account context is available.', 'Kein aktueller Kontokontext verfügbar.']
  };
  Object.values(words).forEach(Object.freeze); Object.freeze(words);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const hash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
  const same = (a, b) => a === b || !!a && !!b && ['actor', 'workspace', 'session', 'version'].every(k => a[k] === b[k]);
  const sameIdentity = (a, b) => !!a && !!b && ['actor', 'workspace', 'session'].every(k => a[k] === b[k]);
  function readContext(callback) {
    try {
      const c = callback();
      if (!c || !['actor', 'workspace'].every(k => typeof c[k] === 'string' && c[k].length > 0) ||
          !(typeof c.session === 'string' && c.session.length > 0 || integer(c.session)) || !integer(c.version)) return null;
      return Object.freeze({actor:c.actor, workspace:c.workspace, session:c.session, version:c.version});
    } catch (_) { return null; }
  }
  function accessView(result, context) {
    if (!result || result.synthetic_only !== true || result.read_only !== true || result.server_authorized !== false) throw Error('access');
    if (result.status === 'UNKNOWN' && result.tier === null && result.projection === null)
      return {status:'UNKNOWN', help:result.reason === 'source_expired' ? 'sourceExpired' : 'unknownHelp'};
    const p = result.projection, b = result.binding;
    if (result.status !== 'PROJECTED_SYNTHETIC' || !b || b.actor !== context.actor || b.workspace !== context.workspace ||
        !p || p.status !== 'verified_synthetic' || !['free', 'pro', 'ai'].includes(result.tier) || p.policy?.tier !== result.tier ||
        p.trial && !['active', 'expired', 'revoked', 'scheduled'].includes(p.trial.status)) throw Error('access');
    return {status:result.tier === 'free' ? 'free' : 'current', tier:result.tier, trial:p.trial?.status || null};
  }
  function exportView(plan, selection, context) {
    // The existing fixture actor is a UUID; request_plan's synthetic identifier
    // namespace adds this exact prefix. Never use a returned subject as identity.
    const subject = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(context.actor) ?
      'synthetic-' + context.actor : context.actor;
    if (!plan || plan.format !== 'synthetic-own-data-plan-v1' || plan.synthetic_only !== true ||
        plan.execution_allowed !== false || plan.download_available !== false || plan.subject !== subject ||
        plan.deletion?.execution_allowed !== false || !Array.isArray(plan.categories) ||
        JSON.stringify([...plan.categories].sort()) !== JSON.stringify([...selection].sort()) ||
        !Array.isArray(plan.resources) || plan.resources.length > 100 || !Array.isArray(plan.missing)) throw Error('preview');
    const seen = new Set();
    const resources = plan.resources.map(r => {
      if (!r || Object.keys(r).sort().join('|') !== 'category|count|id|revision|snapshot_sha256' ||
          typeof r.id !== 'string' || !/^synthetic-[a-z0-9-]{1,60}$/.test(r.id) || seen.has(r.id) ||
          !selection.includes(r.category) || !integer(r.count) || !integer(r.revision) || r.revision < 1 || !hash(r.snapshot_sha256)) throw Error('resource');
      seen.add(r.id);
      return {id:r.id, category:r.category, count:r.count, revision:r.revision, snapshot_sha256:r.snapshot_sha256};
    });
    const missing = selection.filter(c => !resources.some(r => r.category === c)).sort();
    if (JSON.stringify([...plan.missing].sort()) !== JSON.stringify(missing) ||
        plan.status !== (missing.length ? 'sources_missing' : 'preview_only')) throw Error('missing');
    return {resources, missing};
  }
  function create({document, host, context, readAccess, previewExport, language} = {}) {
    if (!document?.createElement || !host?.appendChild || typeof context !== 'function') throw Error('account_tools_host');
    const root = document.createElement('section');
    root.className = 'account-tools';
    root.innerHTML = `<h2 data-copy="title"></h2><p data-copy="boundary"></p>
      <section><h3 data-copy="access"></h3><p data-node="access" role="status" aria-live="polite" aria-atomic="true"></p>
      <p data-node="accessHelp"></p><button type="button" data-account-tools-action="refresh" data-copy="refresh"></button></section>
      <section><h3 data-copy="exportTitle"></h3><p data-copy="metadata"></p><p data-copy="scope"></p>
      <fieldset><legend data-copy="choose"></legend><div class="account-tools-categories">${categories.map(c => `<label><input type="checkbox" data-category="${c}"><span data-copy="${c}"></span></label>`).join('')}</div></fieldset>
      <button type="button" data-account-tools-action="preview" data-copy="preview"></button>
      <p data-node="feedback" role="status" aria-live="polite" aria-atomic="true"></p><div data-node="results"></div></section>
      <section><h3 data-copy="deletion"></h3><p data-copy="deletionHelp"></p></section>`;
    host.appendChild(root);
    const node = key => root.querySelector(`[data-node="${key}"]`);
    const refreshButton = root.querySelector('[data-account-tools-action="refresh"]');
    const previewButton = root.querySelector('[data-account-tools-action="preview"]');
    const inputs = categories.map(c => root.querySelector(`[data-category="${c}"]`));
    let activeContext = readContext(context), selection = [], access = null, plan = null;
    let accessBusy = false, previewBusy = false, accessError = false, feedback = 'chooseFirst';
    let accessSequence = 0, previewSequence = 0, destroyed = false;
    function render() {
      if (destroyed) return;
      let locale; try { locale = language?.(); } catch (_) { locale = 0; }
      if (![0, 1, 2].includes(locale)) locale = 0;
      const w = key => words[key][locale];
      root.lang = ['nl', 'en', 'de'][locale];
      root.querySelectorAll('[data-copy]').forEach(n => { n.textContent = w(n.getAttribute('data-copy')); });
      const status = access?.status || 'UNKNOWN';
      node('access').setAttribute('data-access-status', status);
      node('access').textContent = status === 'UNKNOWN' ? w('unknown') :
        (status === 'free' ? w('free') : `${w('current')} — ${access.tier === 'ai' ? 'AI' : 'Pro'}`) +
        (access.trial ? ` · ${w('trial')}: ${w(access.trial)}` : '');
      node('accessHelp').textContent = !activeContext ? w('unavailable') : accessBusy ? w('loading') :
        accessError ? w('accessError') : status === 'UNKNOWN' ? w(access?.help || 'unknownHelp') : '';
      refreshButton.disabled = !activeContext || accessBusy || typeof readAccess !== 'function';
      previewButton.disabled = !activeContext || !selection.length || previewBusy || typeof previewExport !== 'function';
      inputs.forEach((input, i) => { input.checked = selection.includes(categories[i]); input.disabled = !activeContext; });
      node('feedback').textContent = w(!activeContext ? 'unavailable' : feedback);
      node('results').setAttribute('aria-busy', String(previewBusy));
      node('results').innerHTML = !plan ? '' :
        (plan.missing.length ? `<p>${w('missing')}: ${plan.missing.map(w).join(', ')}</p>` : '') +
        plan.resources.map(r => `<article class="account-tools-source"><h4>${w(r.category)}</h4><dl>${[
          ['source', r.id], ['revision', r.revision], ['count', r.count], ['hash', r.snapshot_sha256]
        ].map(([label, value]) => `<dt>${w(label)}</dt><dd>${esc(value)}</dd>`).join('')}</dl></article>`).join('');
    }
    function synchronize() {
      const next = readContext(context);
      if (!same(activeContext, next)) {
        if (!sameIdentity(activeContext, next)) selection = [];
        activeContext = next; accessSequence++; previewSequence++;
        access = null; plan = null; accessBusy = false; previewBusy = false; accessError = false; feedback = 'changed';
        render();
      }
      return next;
    }
    function current(captured, sequence, kind) {
      if (destroyed || !root.isConnected) return false;
      synchronize();
      return same(captured, activeContext) && sequence === (kind === 'access' ? accessSequence : previewSequence);
    }
    async function refresh() {
      if (destroyed || !synchronize() || accessBusy || typeof readAccess !== 'function') return;
      const captured = activeContext, sequence = ++accessSequence;
      access = null; accessBusy = true; accessError = false; render();
      try {
        const result = await readAccess();
        if (!current(captured, sequence, 'access')) return;
        access = accessView(result, captured);
      } catch (_) {
        if (!current(captured, sequence, 'access')) return;
        access = null; accessError = true;
      }
      if (!current(captured, sequence, 'access')) return;
      accessBusy = false; render();
    }
    async function preview() {
      if (destroyed || !synchronize() || previewBusy || !selection.length || typeof previewExport !== 'function') return;
      const captured = activeContext, selected = [...selection], sequence = ++previewSequence;
      plan = null; previewBusy = true; feedback = 'loading'; render();
      try {
        // A separate array prevents a callback from changing the guarded selection.
        const result = await previewExport([...selected]);
        if (!current(captured, sequence, 'preview')) return;
        plan = exportView(result, selected, captured);
        feedback = plan.missing.length ? 'sourcesMissing' : 'previewOnly';
      } catch (_) {
        if (!current(captured, sequence, 'preview')) return;
        plan = null; feedback = 'previewError';
      }
      if (!current(captured, sequence, 'preview')) return;
      previewBusy = false; render();
    }
    function change(event) {
      if (destroyed) return;
      const before = activeContext;
      synchronize();
      if (!same(before, activeContext) || !activeContext || !inputs.includes(event.target)) return;
      selection = inputs.filter(input => input.checked).map(input => input.getAttribute('data-category'));
      previewSequence++; previewBusy = false; plan = null; feedback = selection.length ? 'selected' : 'chooseFirst'; render();
    }
    refreshButton.addEventListener('click', refresh);
    previewButton.addEventListener('click', preview);
    root.addEventListener('change', change);
    render();
    // The returned projection is deliberately UNKNOWN while this read is pending.
    void refresh();
    return Object.freeze({destroy() {
      if (destroyed) return;
      destroyed = true; accessSequence++; previewSequence++;
      refreshButton.removeEventListener('click', refresh); previewButton.removeEventListener('click', preview);
      root.removeEventListener('change', change); root.remove();
      activeContext = null; selection = []; access = null; plan = null;
    }});
  }
  return Object.freeze({create});
});
