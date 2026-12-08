(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.FMZTrainerDetailUI = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  // Presentation/correlation only. Main owns trusted reads and access revocation.
  // Never infer permission from a browser role or render raw projection.lines.
  const words = {
    title: ['Details huidige cliënt', 'Current client details', 'Details zum aktuellen Klienten'],
    open: ['Voorsteldetails bekijken', 'View proposal details', 'Vorschlagsdetails ansehen'],
    close: ['Details sluiten', 'Close details', 'Details schließen'],
    refresh: ['Opnieuw lezen', 'Read again', 'Erneut lesen'],
    fixture: ['Synthetische gegevens · alleen lezen · serverbewijs ontbreekt.', 'Synthetic data · read only · server proof pending.', 'Synthetische Daten · schreibgeschützt · Servernachweis steht aus.'],
    boundary: ['Dit zijn bestaande geplande waarden. Bekijken bevestigt, keurt goed of past niets toe.', 'These are existing planned values. Viewing does not confirm, approve or apply anything.', 'Dies sind bestehende Planwerte. Ansehen bestätigt, genehmigt oder übernimmt nichts.'],
    loading: ['Details worden gelezen…', 'Reading details…', 'Details werden gelesen…'],
    ready: ['Voorstel uit de gelezen bron.', 'Proposal from the read source.', 'Vorschlag aus der gelesenen Quelle.'],
    empty: ['Geen voorstel in deze bron. Alleen de huidige planversie is beschikbaar.', 'No proposal in this source. Only the current plan version is available.', 'Kein Vorschlag in dieser Quelle. Nur die aktuelle Planversion ist verfügbar.'],
    unavailable: ['Details zijn niet beschikbaar. Lees opnieuw om de actuele bron te controleren.', 'Details are unavailable. Read again to check the current source.', 'Details sind nicht verfügbar. Erneut lesen, um die aktuelle Quelle zu prüfen.'],
    relation: ['De trainerrelatie is niet beschikbaar, ingetrokken of verlopen. Details zijn gewist.', 'The trainer relationship is unavailable, revoked or expired. Details have been cleared.', 'Die Trainerverknüpfung ist nicht verfügbar, widerrufen oder abgelaufen. Details wurden entfernt.'],
    consent: ['De toestemming is niet beschikbaar, ingetrokken of verlopen. Details zijn gewist.', 'Consent is unavailable, revoked or expired. Details have been cleared.', 'Die Einwilligung ist nicht verfügbar, widerrufen oder abgelaufen. Details wurden entfernt.'],
    revoked: ['De toegang is ingetrokken. Details zijn gewist.', 'Access has been revoked. Details have been cleared.', 'Der Zugriff wurde widerrufen. Details wurden entfernt.'],
    expired: ['De geldigheid is verlopen. Lees opnieuw voor actuele details.', 'Validity has expired. Read again for current details.', 'Die Gültigkeit ist abgelaufen. Für aktuelle Details erneut lesen.'],
    changed: ['Cliënt, sessie of bronversie is veranderd. Lees de huidige details opnieuw.', 'The client, session or source version changed. Read the current details again.', 'Klient, Sitzung oder Quellversion geändert. Aktuelle Details erneut lesen.'],
    invalid: ['De ontvangen details zijn niet bruikbaar. Er worden geen waarden getoond.', 'The received details are invalid. No values are displayed.', 'Die empfangenen Details sind ungültig. Es werden keine Werte angezeigt.'],
    error: ['Lezen is niet gelukt. Probeer opnieuw; eerdere details zijn gewist.', 'Reading failed. Try again; previous details have been cleared.', 'Lesen fehlgeschlagen. Erneut versuchen; bisherige Details wurden entfernt.'],
    source: ['Bron en geldigheid', 'Source and validity', 'Quelle und Gültigkeit'],
    expiry: ['Deze projectie levert geen exact vervalmoment. Opnieuw lezen vraagt een nieuwe broncontrole.', 'This projection supplies no exact expiry time. Reading again requests a new source check.', 'Diese Projektion liefert keinen genauen Ablaufzeitpunkt. Erneutes Lesen fordert eine neue Quellenprüfung an.'],
    workspace: ['Werkruimte', 'Workspace', 'Arbeitsbereich'], revision: ['Bronversie', 'Source revision', 'Quellversion'],
    digest: ['Inhoudsreferentie', 'Content reference', 'Inhaltsreferenz'],
    relationRef: ['Relatiebron', 'Relationship source', 'Verknüpfungsquelle'], consentRef: ['Toestemmingsbron', 'Consent source', 'Einwilligungsquelle'],
    planRef: ['Actieve planbron', 'Active plan source', 'Aktive Planquelle'], proposalRef: ['Voorstelbron', 'Proposal source', 'Vorschlagsquelle'],
    version: ['Planversie', 'Plan version', 'Planversion'], base: ['Basisversie voorstel', 'Proposal base version', 'Basisversion des Vorschlags'],
    kind: ['Voorsteltype', 'Proposal type', 'Vorschlagstyp'],
    member: ['Lidbevestiging volgens bron', 'Member confirmation from source', 'Mitgliedsbestätigung laut Quelle'],
    trainer: ['Trainergoedkeuring volgens bron', 'Trainer approval from source', 'Trainerfreigabe laut Quelle'],
    option: ['Voorgestelde frequentie', 'Proposed frequency', 'Vorgeschlagene Häufigkeit'], at: ['Voorgesteld tijdstip (bron)', 'Proposed time (source)', 'Vorgeschlagene Uhrzeit (Quelle)'],
    active: ['Actief plan', 'Active plan', 'Aktiver Plan'], proposed: ['Voorgesteld plan', 'Proposed plan', 'Vorgeschlagener Plan'],
    position: ['Oefeningspositie', 'Exercise position', 'Übungsposition'], set: ['Setpositie', 'Set position', 'Satzposition'],
    load: ['Gepland gewicht', 'Planned load', 'Geplantes Gewicht'], repsMin: ['Herhalingen vanaf', 'Repetitions minimum', 'Wiederholungen mindestens'],
    repsMax: ['Herhalingen tot', 'Repetitions maximum', 'Wiederholungen höchstens'], rir: ['Geplande RIR', 'Planned RIR', 'Geplante RIR'], rpe: ['Geplande RPE', 'Planned RPE', 'Geplante RPE'],
    factSources: ['Exacte bronpaden', 'Exact source paths', 'Genaue Quellpfade'],
    missing: ['Niet vastgelegd', 'Not recorded', 'Nicht erfasst'], yes: ['Ja', 'Yes', 'Ja'], no: ['Nee', 'No', 'Nein'],
    checkin: ['Check-in', 'Check-in', 'Check-in'], time: ['Tijdstip', 'Time', 'Uhrzeit'], restore: ['Herstelvoorstel', 'Restoration proposal', 'Wiederherstellungsvorschlag'],
    daily: ['Dagelijks', 'Daily', 'Täglich'], after_workout: ['Na training', 'After workout', 'Nach dem Training']
  };
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const lang = value => [0, 1, 2].includes(value) ? value : 0;
  const int = (value, min = 0) => Number.isSafeInteger(value) && value >= min;
  const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const reference = value => value && typeof value.id === 'string' && /^syn-[a-z0-9-]{1,80}$/.test(value.id) && int(value.version, 1);
  const check = condition => { if (!condition) throw Error('invalid_projection'); };
  function context(value) {
    if (!value || !uuid(value.actor) || !uuid(value.workspace) || !int(value.version) ||
      !(int(value.session) || typeof value.session === 'string' && value.session.length > 0)) return null;
    return Object.freeze({actor: value.actor, workspace: value.workspace, session: value.session, version: value.version});
  }
  const same = (a, b) => !!a && !!b && ['actor', 'workspace', 'session', 'version'].every(k => a[k] === b[k]);
  const fields = {load: 'load/value', repsMin: 'reps/min', repsMax: 'reps/max', rir: 'rir', rpe: 'rpe'};
  const meta = {
    'active.version': ['version', '/state/active/version'], 'proposal.kind': ['kind', '/state/review/kind'],
    'proposal.base': ['base', '/state/review/base'], 'proposal.member': ['member', '/state/review/member'],
    'proposal.trainer': ['trainer', '/state/review/trainer'], 'proposal.option': ['option', '/state/review/target/cadence/option'],
    'proposal.at': ['at', '/state/review/target/cadence/at']
  };
  function inspect(value, binding) {
    try {
      check(value?.synthetic_only === true && value.read_only === true && value.server_proof === 'pending');
      if (value.status === 'unavailable') {
        check(Array.isArray(value.facts) && value.facts.length === 0 && value.sources === null);
        const reasons = {source_invalid: 'invalid', trusted_context_required: 'unavailable', relation_unavailable: 'relation', consent_unavailable: 'consent', identity_mismatch: 'changed', access_version_mismatch: 'changed', stale_source: 'changed'};
        check(Object.hasOwn(reasons, value.reason));
        return {phase: reasons[value.reason], data: null};
      }
      check(['available', 'empty'].includes(value.status) && value.reason === (value.status === 'empty' ? 'no_proposal' : 'current_proposal'));
      const b = context(binding), s = value.sources;
      check(b && s && uuid(s.workspace) && int(s.revision) && digest(s.digest) && int(s.plan_version, 1));
      if (s.workspace !== b.workspace || s.revision !== b.version) return {phase: 'changed', data: null};
      check(reference(s.relation) && reference(s.consent) && s.active?.pointer === '/state/active' && digest(s.active.digest));
      check(value.status === 'empty' ? s.proposal === null : s.proposal?.pointer === '/state/review' && digest(s.proposal.digest));
      check(Array.isArray(value.facts) && value.facts.length > 0);
      const keys = new Set(), groups = new Map();
      const facts = value.facts.map(f => {
        check(f && typeof f.key === 'string' && !keys.has(f.key)); keys.add(f.key);
        const isMeta = Object.hasOwn(meta, f.key), match = /^(active|proposed)\.(\d+)\.(\d+)\.(load|repsMin|repsMax|rir|rpe)$/.exec(f.key);
        check(isMeta || match);
        let pointer;
        if (isMeta) {
          pointer = meta[f.key][1]; check(f.unit === null);
          if (['active.version', 'proposal.base'].includes(f.key)) check(f.value === s.plan_version);
          else if (['proposal.member', 'proposal.trainer'].includes(f.key)) check(typeof f.value === 'boolean');
          else if (f.key === 'proposal.kind') check(['checkin', 'time', 'restore'].includes(f.value));
          else if (f.key === 'proposal.option') check(['daily', 'after_workout'].includes(f.value));
          else check(typeof f.value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f.value));
        } else {
          check(int(Number(match[2])) && int(Number(match[3])) && String(Number(match[2])) === match[2] && String(Number(match[3])) === match[3]);
          pointer = `${match[1] === 'active' ? '/state/active/training' : '/state/review/target/training'}/exercises/${match[2]}/sets/${match[3]}/${fields[match[4]]}`;
          check(f.value === null || typeof f.value === 'number' && Number.isFinite(f.value) && f.value >= 0);
          check(match[4] === 'load' ? ['kg', 'lb'].includes(f.unit) : f.unit === null);
          const group = match.slice(1, 4).join('.'); groups.set(group, (groups.get(group) || 0) + 1);
        }
        check(f.source && f.source.workspace === s.workspace && f.source.revision === s.revision && f.source.digest === s.digest && f.source.pointer === pointer);
        return {key: f.key, value: f.value, unit: f.unit, source: {workspace: s.workspace, revision: s.revision, digest: s.digest, pointer}};
      });
      if (value.status === 'empty') check(facts.length === 1 && keys.has('active.version'));
      else {
        check(Object.keys(meta).every(k => keys.has(k)) && groups.size >= 2);
        for (const [group, count] of groups) check(count === 5 && groups.has(group.replace(/^(active|proposed)/, group.startsWith('active') ? 'proposed' : 'active')));
        const get = key => facts.find(f => f.key === key).value;
        check(!get('proposal.trainer') || get('proposal.member'));
      }
      const ref = r => ({id: r.id, version: r.version});
      return {phase: value.status === 'empty' ? 'empty' : 'ready', data: {
        synthetic_only: true, read_only: true, server_proof: 'pending', status: value.status, reason: value.reason, facts,
        sources: {workspace: s.workspace, revision: s.revision, digest: s.digest, plan_version: s.plan_version,
          relation: ref(s.relation), consent: ref(s.consent), active: {pointer: s.active.pointer, digest: s.active.digest},
          proposal: s.proposal === null ? null : {pointer: s.proposal.pointer, digest: s.proposal.digest}}
      }};
    } catch { return {phase: 'invalid', data: null}; }
  }
  function render(value, options = {}) {
    const language = lang(options.language), w = key => words[key][language];
    const id = typeof options.id === 'string' && /^[a-z][a-z0-9_-]*$/i.test(options.id) ? options.id : 'fmz-trainer-detail';
    const localPhases = ['closed', 'loading', 'revoked', 'expired', 'changed', 'unavailable', 'error', 'invalid', 'relation', 'consent'];
    const state = localPhases.includes(options.phase) ? {phase: options.phase, data: null} : inspect(value, options.context);
    const {phase, data} = state, opened = phase !== 'closed';
    const button = (action, disabled = false) => `<button type="button" data-td-control="${action}"${disabled ? ' disabled' : ''}${['open', 'close'].includes(action) ? ` aria-expanded="${action === 'close'}" aria-controls="${id}-body"` : ''}>${w(action)}</button>`;
    const display = f => f.value === null ? w('missing') : typeof f.value === 'boolean' ? w(f.value ? 'yes' : 'no') : typeof f.value === 'string' && Object.hasOwn(words, f.value) ? w(f.value) : String(f.value);
    const pair = (label, content) => `<div><dt>${esc(label)}</dt><dd>${content}</dd></div>`;
    const fact = (f, label) => pair(label, `${esc(display(f))}${f.unit && f.value !== null ? ' ' + esc(f.unit) : ''}`);
    const paths = rows => `<details class="fmz-td-paths"><summary>${w('factSources')}</summary><dl>${rows.map(f => pair(Object.hasOwn(meta, f.key) ? w(meta[f.key][0]) : w(f.key.split('.').at(-1)), `<code>${esc(f.source.pointer)}</code>`)).join('')}</dl></details>`;
    let body = '';
    if (data) {
      const s = data.sources, metadata = data.facts.filter(f => Object.hasOwn(meta, f.key));
      body += `<dl class="fmz-td-facts">${metadata.map(f => fact(f, w(meta[f.key][0]))).join('')}</dl>${paths(metadata)}`;
      for (const side of ['active', 'proposed']) {
        const groups = new Map();
        for (const f of data.facts.filter(f => f.key.startsWith(side + '.') && !Object.hasOwn(meta, f.key))) {
          const key = f.key.split('.').slice(1, 3).join('.'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(f);
        }
        if (groups.size) body += `<section class="fmz-td-plan"><h4>${w(side)}</h4><div class="fmz-td-sets">${[...groups].map(([key, rows]) => {
          const [exercise, set] = key.split('.').map(Number);
          return `<article class="fmz-td-set"><h5>${w('position')} ${exercise + 1} · ${w('set')} ${set + 1}</h5><dl class="fmz-td-facts">${rows.map(f => fact(f, w(f.key.split('.').at(-1)))).join('')}</dl>${paths(rows)}</article>`;
        }).join('')}</div></section>`;
      }
      body += `<details class="fmz-td-source"><summary>${w('source')}</summary><p>${w('expiry')}</p><dl>${
        pair(w('workspace'), `<code>${esc(s.workspace)}</code>`) + pair(w('revision'), esc(s.revision)) + pair(w('digest'), `<code>${esc(s.digest)}</code>`) +
        pair(w('relationRef'), `<code>${esc(s.relation.id)}</code> · v${esc(s.relation.version)}`) + pair(w('consentRef'), `<code>${esc(s.consent.id)}</code> · v${esc(s.consent.version)}`) +
        pair(w('planRef'), `<code>${esc(s.active.pointer)} · ${esc(s.active.digest)}</code>`) + (s.proposal ? pair(w('proposalRef'), `<code>${esc(s.proposal.pointer)} · ${esc(s.proposal.digest)}</code>`) : '')}</dl></details>`;
    }
    return `<section class="fmz-trainer-detail" lang="${['nl', 'en', 'de'][language]}" data-td-state="${phase}" aria-labelledby="${id}-title"><h3 id="${id}-title" data-td-heading tabindex="-1">${w('title')}</h3><p class="fmz-td-fixture" role="note">${w('fixture')}</p><div class="fmz-td-controls">${opened ? button('refresh', phase === 'loading') + button('close') : button('open')}</div><div id="${id}-body"${opened ? '' : ' hidden'} aria-busy="${phase === 'loading'}"><p data-td-status role="status" aria-live="polite" aria-atomic="true">${opened ? w(phase) : ''}</p>${data ? `<p>${w('boundary')}</p>` : ''}${body}</div></section>`;
  }
  let serial = 0;
  function create(config) {
    const {document: doc, host, read} = config || {};
    if (!doc || !host || typeof host.addEventListener !== 'function' || typeof host.querySelector !== 'function' || typeof config.context !== 'function' || typeof config.language !== 'function' || typeof read !== 'function') throw Error('trainer_detail_host');
    const id = `fmz-trainer-detail-${++serial}`;
    let destroyed = false, opened = false, generation = 0, pending = null, bound = null, phase = 'closed', data = null;
    const liveContext = () => { try { return context(config.context()); } catch { return null; } };
    const language = () => { try { return lang(config.language()); } catch { return 0; } };
    function paint(focus) {
      if (destroyed) return;
      const active = doc.activeElement;
      const target = focus || (host.contains(active) ? active?.getAttribute?.('data-td-control') || (active?.hasAttribute?.('data-td-heading') ? 'heading' : null) : null);
      host.innerHTML = render(data, {language: language(), context: bound, phase, id});
      if (target) host.querySelector(target === 'heading' ? '[data-td-heading]' : `[data-td-control="${target}"]`)?.focus();
    }
    function clear(next) {
      generation++; pending = null; data = null; phase = next;
    }
    function refresh(focus) {
      if (destroyed) return Promise.resolve(false);
      const captured = liveContext();
      if (pending && same(captured, bound)) return pending;
      opened = true; clear('loading'); bound = captured;
      if (!captured) { phase = 'invalid'; paint(focus); return Promise.resolve(false); }
      paint(focus);
      const request = generation;
      pending = (async () => {
        // Defer invocation so a synchronous close/destroy prevents even the read.
        await Promise.resolve();
        if (destroyed || request !== generation) return false;
        if (!same(captured, liveContext())) { clear('changed'); paint(); return false; }
        let value, failed = false;
        try { value = await read(); } catch { failed = true; }
        if (destroyed || request !== generation) return false;
        pending = null;
        if (!same(captured, liveContext())) { clear('changed'); paint(); return false; }
        const result = failed ? {phase: 'error', data: null} : inspect(value, captured);
        phase = result.phase; data = result.data; paint();
        return phase === 'ready' || phase === 'empty';
      })();
      return pending;
    }
    function open() {
      if (destroyed) return Promise.resolve(false);
      return refresh(opened ? undefined : 'heading');
    }
    function close() {
      if (destroyed) return;
      const focus = host.contains(doc.activeElement);
      opened = false; clear('closed'); bound = null; paint(focus ? 'open' : undefined);
    }
    function sync() {
      if (destroyed) return;
      if (opened && !same(bound, liveContext())) clear('changed');
      paint();
    }
    function invalidate(reason = 'unavailable') {
      if (destroyed) return;
      clear(opened ? (['revoked', 'expired', 'changed', 'unavailable'].includes(reason) ? reason : 'unavailable') : 'closed');
      paint();
    }
    function click(event) {
      const button = event.target?.closest?.('[data-td-control]');
      if (!button || !host.contains(button) || button.disabled) return;
      const action = button.getAttribute('data-td-control');
      if (action === 'open') void open();
      else if (action === 'refresh') void refresh();
      else if (action === 'close') close();
    }
    function keydown(event) { if (event.key === 'Escape' && opened) { event.preventDefault(); close(); } }
    function destroy() {
      if (destroyed) return;
      clear('closed'); bound = null; opened = false; destroyed = true;
      host.removeEventListener('click', click); host.removeEventListener('keydown', keydown); host.innerHTML = '';
    }
    host.addEventListener('click', click); host.addEventListener('keydown', keydown); paint();
    return Object.freeze({open, refresh: () => refresh(), close, sync, invalidate, destroy});
  }
  return Object.freeze({create, render});
});
