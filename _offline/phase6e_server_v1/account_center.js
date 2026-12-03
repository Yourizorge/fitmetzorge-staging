'use strict';
const FMZAccountCenter = (() => {
  const words = {
    account: ['Account en toegang', 'Account and access', 'Konto und Zugang'],
    clients: ['Cliëntwerkruimtes', 'Client workspaces', 'Klientenbereiche'],
    workspace: ['Werkruimte', 'Workspace', 'Arbeitsbereich'],
    assigned: ['Toegewezen werkruimtes', 'Assigned workspaces', 'Zugewiesene Arbeitsbereiche'],
    noWorkspaces: ['Geen toegewezen werkruimtes beschikbaar.', 'No assigned workspaces available.', 'Keine zugewiesenen Arbeitsbereiche verfügbar.'],
    noClients: ['Geen gekoppelde cliëntwerkruimtes beschikbaar.', 'No linked client workspaces available.', 'Keine verknüpften Klientenbereiche verfügbar.'],
    workspace_denied: ['Dit account heeft geen toegang tot een toegewezen werkruimte. Gebruik het toegewezen account of laat de bestaande koppeling controleren.', 'This account cannot access an assigned workspace. Use the assigned account or have the existing link checked.', 'Dieses Konto hat keinen Zugang zu einem zugewiesenen Arbeitsbereich. Zugewiesenes Konto verwenden oder bestehende Verknüpfung prüfen lassen.'],
    accessTitle: ['Toegangsstatus', 'Access status', 'Zugangsstatus'],
    source_missing: ['Geen geverifieerde toegangsbron aangeleverd. Abonnement en proefperiode zijn onbekend.', 'No verified access source supplied. Subscription and trial status are unknown.', 'Keine verifizierte Zugangsquelle vorhanden. Abonnement und Testzeitraum sind unbekannt.'],
    source_invalid: ['De toegangsbron kan niet worden beoordeeld. Er wordt geen toegangsniveau getoond.', 'The access source cannot be assessed. No access tier is shown.', 'Die Zugangsquelle kann nicht bewertet werden. Keine Zugangsstufe wird angezeigt.'],
    readOnlyAccess: ['Alleen-lezen status van een geverifieerde synthetische bron.', 'Read-only status from a verified synthetic source.', 'Schreibgeschützter Status einer verifizierten synthetischen Quelle.'],
    tier: ['Niveau volgens bron', 'Tier from source', 'Stufe laut Quelle'],
    free: ['Free', 'Free', 'Free'], pro: ['Pro', 'Pro', 'Pro'], ai: ['AI', 'AI', 'KI'],
    source: ['Bron', 'Source', 'Quelle'],
    assessed: ['Beoordeeld op', 'Assessed at', 'Bewertet am'],
    trial: ['Proefperiode', 'Trial', 'Testzeitraum'],
    trial_active: ['Actief volgens bron', 'Active according to source', 'Laut Quelle aktiv'],
    trial_scheduled: ['Nog niet gestart volgens bron', 'Not yet started according to source', 'Laut Quelle noch nicht begonnen'],
    trial_expired: ['Verlopen volgens bron', 'Expired according to source', 'Laut Quelle abgelaufen'],
    trial_revoked: ['Ingetrokken volgens bron', 'Revoked according to source', 'Laut Quelle widerrufen'],
    noTrial: ['Geen proefperiode in deze bron.', 'No trial in this source.', 'Kein Testzeitraum in dieser Quelle.'],
    starts: ['Begin volgens bron', 'Start from source', 'Beginn laut Quelle'],
    ends: ['Einde volgens bron', 'End from source', 'Ende laut Quelle'],
    fallback: ['Niveau op het broneindmoment', 'Tier at the source end time', 'Stufe zum Endzeitpunkt der Quelle'],
    fallbackNote: ['Bepaald met dezelfde bronversie; latere bronwijzigingen kunnen de uitkomst wijzigen.', 'Calculated from the same source version; later source changes can change the outcome.', 'Aus derselben Quellversion berechnet; spätere Änderungen können das Ergebnis ändern.'],
    retained: ['Historie blijft behouden volgens deze toegangspolicy.', 'History is retained under this access policy.', 'Der Verlauf bleibt gemäß dieser Zugangsregel erhalten.'],
    noActivation: ['Geen automatische verlenging, betaling of externe AI ingeschakeld.', 'No automatic renewal, payment or external AI enabled.', 'Keine automatische Verlängerung, Zahlung oder externe KI aktiviert.'],
    accessNotices: ['Proefperiodestatus uit de bron', 'Trial status from source', 'Testzeitraumstatus laut Quelle'],
    seven_days: ['Laatste zeven dagen bereikt', 'Last seven days reached', 'Letzte sieben Tage erreicht'],
    one_day: ['Laatste dag bereikt', 'Last day reached', 'Letzter Tag erreicht'],
    expired: ['Eindmoment bereikt', 'End time reached', 'Endzeitpunkt erreicht'],
    noticeRule: ['Dit zijn bronstatussen, geen bevestigde bezorgingen. Tijdzone en bezorgregel voor de laatste dag zijn nog niet vastgesteld.', 'These are source statuses, not confirmed deliveries. The final-day timezone and delivery rule are unresolved.', 'Dies sind Quellstatus, keine bestätigten Zustellungen. Zeitzone und Zustellregel für den letzten Tag sind noch ungeklärt.'],
    notificationDelivery: ['Meldingen in de app', 'In-app notifications', 'Mitteilungen in der App'],
    inAppOnly: ['Bestaande meldingen zijn in de app beschikbaar. Push, e-mail en achtergrondbezorging zijn niet ingeschakeld.', 'Existing notifications are available in the app. Push, email and background delivery are not enabled.', 'Bestehende Mitteilungen sind in der App verfügbar. Push, E-Mail und Hintergrundzustellung sind nicht aktiviert.'],
    notificationPreferences: ['Er is nog geen ondersteunde actie om meldingsvoorkeuren te wijzigen.', 'There is no supported action to change notification preferences yet.', 'Eine unterstützte Aktion zum Ändern der Mitteilungseinstellungen fehlt noch.'],
    pendingNotices: ['Openstaande meldingen', 'Pending notifications', 'Ausstehende Mitteilungen'],
    openToday: ['Vandaag bekijken', 'Open today', 'Heute öffnen'],
    openWorkspace: ['Overzicht openen', 'Open overview', 'Übersicht öffnen'],
    openProposal: ['Voorstel bekijken', 'Review proposal', 'Vorschlag ansehen'],
    memberReview: ['Wacht op lidbevestiging', 'Awaiting member confirmation', 'Mitgliedsbestätigung ausstehend'],
    trainerReview: ['Wacht op trainergoedkeuring', 'Awaiting trainer approval', 'Trainerfreigabe ausstehend'],
    separateApply: ['Wacht op afzonderlijke toepassing door het lid', 'Awaiting separate application by the member', 'Separate Anwendung durch das Mitglied ausstehend'],
    noProposal: ['Geen openstaand voorstel', 'No pending proposal', 'Kein ausstehender Vorschlag'],
    consentTitle: ['Toestemming', 'Consent', 'Einwilligung'],
    consentGranted: ['Vastgelegd; de server controleert toestemming opnieuw bij iedere actie.', 'Recorded; the server checks consent again for every action.', 'Erfasst; der Server prüft die Einwilligung bei jeder Aktion erneut.'],
    consentUnknown: ['Toestemmingsstatus niet aangeleverd.', 'Consent status not supplied.', 'Einwilligungsstatus nicht angegeben.'],
    sourceRole: ['Rol in deze werkruimte', 'Role in this workspace', 'Rolle in diesem Arbeitsbereich'],
    historicalWorkspace: ['Historische workout', 'Historical workout', 'Historisches Training'],
    navigation: ['Account- en werkruimtenavigatie', 'Account and workspace navigation', 'Konto- und Bereichsnavigation'],
    currentWorkspace: ['Huidige werkruimte', 'Current workspace', 'Aktueller Arbeitsbereich'],
    clientSearch: ['Zoek op werkruimte-ID', 'Search by workspace ID', 'Nach Arbeitsbereich-ID suchen'],
    clientPhase: ['Beoordelingsfase', 'Review stage', 'Prüfungsphase'],
    clientAll: ['Alle fasen', 'All stages', 'Alle Phasen'],
    clientUnknown: ['Beoordelingsfase onbekend', 'Review stage unknown', 'Prüfungsphase unbekannt'],
    clientResults: ['Getoonde werkruimtes', 'Workspaces shown', 'Angezeigte Arbeitsbereiche'],
    clientNoMatch: ['Geen werkruimtes passen bij je zoekopdracht en fase. Wis de filters om alles te bekijken.', 'No workspaces match your search and stage. Clear the filters to see all.', 'Keine Arbeitsbereiche passen zur Suche und Phase. Filter zurücksetzen, um alle anzuzeigen.'],
    clientClear: ['Filters wissen', 'Clear filters', 'Filter zurücksetzen'],
    clientRefresh: ['Overzicht vernieuwen', 'Refresh overview', 'Übersicht aktualisieren'],
    clientLoading: ['Overzicht wordt opgehaald. Je filters blijven behouden.', 'Fetching overview. Your filters are kept.', 'Übersicht wird geladen. Deine Filter bleiben erhalten.'],
    clientLoaded: ['Overzicht opnieuw opgehaald. De aantallen komen uit deze bron.', 'Overview fetched again. Counts reflect this source.', 'Übersicht erneut geladen. Die Zahlen stammen aus dieser Quelle.'],
    clientFailed: ['Vernieuwen mislukt. Je filters en het vorige overzicht zijn behouden; de getoonde fase kan verouderd zijn. Probeer zelf opnieuw.', 'Refresh failed. Your filters and the previous overview were kept; the displayed stage may be outdated. Retry explicitly.', 'Aktualisierung fehlgeschlagen. Filter und vorige Übersicht bleiben erhalten; die angezeigte Phase kann veraltet sein. Erneut versuchen.'],
    clientSource: ['Alleen toegewezen werkruimtes uit het opgehaalde overzicht. Zoeken, filteren en openen keuren niets goed. Zoekfilters blijven alleen binnen deze aanmeldsessie bewaard.', 'Only assigned workspaces from the fetched overview. Search, filters and opening approve nothing. Search filters are kept only within this sign-in session.', 'Nur zugewiesene Arbeitsbereiche aus der geladenen Übersicht. Suchen, Filtern und Öffnen erteilen keine Freigabe. Suchfilter bleiben nur während dieser Anmeldung erhalten.']
  };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const w = (key, language) => words[key]?.[language] || key;
  const tierKnown = tier => ['free', 'pro', 'ai'].includes(tier);

  function accessStatus(value) {
    if (value == null || value.status === 'source_missing') return 'source_missing';
    if (value.status !== 'verified_synthetic' || value.read_only !== true || value.synthetic_only !== true ||
        !value.source || typeof value.source.id !== 'string' || !value.source.id || !Number.isSafeInteger(value.source.version) || value.source.version < 1 ||
        !Number.isSafeInteger(value.evaluated_at) || !value.policy || !tierKnown(value.policy.tier) ||
        value.policy.source_version !== value.source.version || !Array.isArray(value.policy.notices) ||
        value.policy.external_ai_enabled !== false || value.policy.payment_action_allowed !== false ||
        value.policy.trial_creation_allowed !== false || value.policy.automatic_renewal !== false || value.policy.retained_history !== true) return 'source_invalid';
    if (value.trial && (!['active','scheduled','expired','revoked'].includes(value.trial.status) ||
        !Number.isSafeInteger(value.trial.start) || !Number.isSafeInteger(value.trial.end) ||
        value.trial.fallback && (!tierKnown(value.trial.fallback.tier) || value.trial.fallback.at !== value.trial.end))) return 'source_invalid';
    return 'verified_synthetic';
  }

  function date(value, language) {
    const d = new Date(value);
    if (!Number.isFinite(d.getTime())) return String(value);
    return new Intl.DateTimeFormat(['nl-NL', 'en-GB', 'de-DE'][language], {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
    }).format(d) + ' UTC';
  }

  function accessPanel(value, language) {
    const status = accessStatus(value), text = key => w(key, language);
    let html = `<section class="account-access" data-access-status="${status}"><h2>${text('accessTitle')}</h2>`;
    if (status !== 'verified_synthetic') return html + `<p>${text(status)}</p></section>`;
    const row = (key, data) => `<dt>${text(key)}</dt><dd>${escape(data)}</dd>`;
    html += `<p>${text('readOnlyAccess')}</p><dl>${row('tier', text(value.policy.tier))}${row('source', value.source.id + ' · v' + value.source.version)}${row('assessed', date(value.evaluated_at, language))}</dl>`;
    if (value.trial) {
      const trial = value.trial;
      html += `<h3>${text('trial')}</h3><p>${text('trial_' + trial.status)}</p><dl>${row('starts', date(trial.start, language))}${row('ends', date(trial.end, language))}`;
      if (trial.fallback) html += row('fallback', text(trial.fallback.tier));
      html += '</dl>';
      if (trial.fallback) html += `<p class="small">${text('fallbackNote')}</p>`;
    } else html += `<p>${text('noTrial')}</p>`;
    const notices = value.policy.notices.filter(n => n && ['seven_days', 'one_day', 'expired'].includes(n.kind));
    if (notices.length) html += `<h3>${text('accessNotices')}</h3><ul>${notices.map(n => `<li>${text(n.kind)}</li>`).join('')}</ul>`;
    return html + `<p class="small">${text('noticeRule')}</p><p>${text('retained')}</p><p>${text('noActivation')}</p></section>`;
  }

  function workspaceLabel(view, language, t) {
    const type = view.capabilities?.registration12 ? w('historicalWorkspace', language) : 'Route ' + (view.state?.route || '?');
    return `${type} · ${t(view.role)} · ${view.workspace}`;
  }

  function reviewStatus(view) {
    const review = view.state?.review;
    if (!review) return 'noProposal';
    if (!review.member) return 'memberReview';
    if (view.state.route === 'A' && !review.trainer) return 'trainerReview';
    return 'separateApply';
  }

  const clientStages = ['all', 'trainerReview', 'memberReview', 'separateApply', 'noProposal', 'clientUnknown'];
  function clientStage(view) {
    const state = view.state, review = state?.review;
    if (review === null) return 'noProposal';
    if (!review || !['A', 'B'].includes(state.route) || typeof review.member !== 'boolean' ||
        state.route === 'A' && typeof review.trainer !== 'boolean') return 'clientUnknown';
    return reviewStatus(view);
  }
  function createClientFilter() {
    let owner = null, generation = null, query = '', stage = 'all', phase = 'idle';
    return {
      clear() { owner = null; generation = null; query = ''; stage = 'all'; phase = 'idle'; },
      bind(view, epoch) {
        const actor = view?.role === 'trainer' && typeof view.actor === 'string' && view.actor ? view.actor : null;
        if (actor !== owner || epoch !== generation) { query = ''; stage = 'all'; phase = 'idle'; }
        owner = actor; generation = epoch;
      },
      edit(next) {
        if (!owner) return;
        if (typeof next.query === 'string') query = next.query.slice(0, 120);
        if (clientStages.includes(next.stage)) stage = next.stage;
      },
      status(next) { if (['idle', 'loading', 'loaded', 'failed'].includes(next)) phase = next; },
      snapshot() { return {query, stage, phase}; }
    };
  }
  function clientSelection(views, current, filter = {}) {
    const list = current?.role === 'trainer' && typeof current.actor === 'string' && current.actor ?
      views.filter(v => v.actor === current.actor && v.role === 'trainer' && !v.capabilities?.registration12) : [];
    const query = typeof filter.query === 'string' ? filter.query.trim().toLowerCase().slice(0, 120) : '';
    const stage = clientStages.includes(filter.stage) ? filter.stage : 'all';
    const counts = Object.fromEntries(clientStages.map(key => [key, key === 'all' ? list.length : list.filter(v => clientStage(v) === key).length]));
    const matches = list.filter(v => String(v.workspace).toLowerCase().includes(query) && (stage === 'all' || clientStage(v) === stage));
    return {list, matches, counts};
  }
  function clientResults(views, current, language, t, filter = {}) {
    const {list, matches} = clientSelection(views, current, filter), text = key => w(key, language);
    return `<p id="client-result-count" role="status" aria-live="polite" aria-atomic="true">${text('clientResults')}: ${matches.length} / ${list.length}</p>` +
      (!list.length ? `<p data-no-workspaces>${text('noClients')}</p>` : !matches.length ? `<p data-client-no-match>${text('clientNoMatch')}</p>` : directory(matches, current, language, t, true));
  }
  function trainerDirectory(views, current, language, t, filter = {}) {
    const text = key => w(key, language), selection = clientSelection(views, current, filter);
    const status = filter.phase === 'loading' ? 'clientLoading' : filter.phase === 'failed' ? 'clientFailed' : filter.phase === 'loaded' ? 'clientLoaded' : 'clientSource';
    return `<section class="client-filters" aria-label="${text('clients')}"><p>${text('clientSource')}</p><div class="client-filter-fields"><label for="client-search">${text('clientSearch')}<input id="client-search" type="search" maxlength="120" autocomplete="off" value="${escape(filter.query || '')}" aria-controls="client-results"></label><label for="client-phase">${text('clientPhase')}<select id="client-phase" aria-controls="client-results">${clientStages.map(key => `<option value="${key}" ${key === (filter.stage || 'all') ? 'selected' : ''}>${text(key === 'all' ? 'clientAll' : key)} (${selection.counts[key]})</option>`).join('')}</select></label></div><div class="actions"><button type="button" data-client-clear>${text('clientClear')}</button><button type="button" data-client-refresh ${filter.phase === 'loading' ? 'disabled' : ''} aria-describedby="client-read-status">${text('clientRefresh')}</button></div><p id="client-read-status" role="status" aria-live="polite" class="${filter.phase === 'failed' ? 'warning' : 'small'}">${text(status)}</p></section><div id="client-results" aria-busy="${filter.phase === 'loading'}">${clientResults(views, current, language, t, filter)}</div>`;
  }

  function directory(views, current, language, t, trainerOnly = false) {
    const list = views.filter(v => !trainerOnly || v.role === 'trainer' && !v.capabilities?.registration12);
    const text = key => w(key, language);
    if (!list.length) return `<p data-no-workspaces>${text(trainerOnly ? 'noClients' : 'noWorkspaces')}</p>`;
    return `<ul class="workspace-list">${list.map(view => {
      const s = view.state || {}, historical = view.capabilities?.registration12;
      return `<li><h3>${escape(workspaceLabel(view, language, t))}</h3>${view.workspace === current?.workspace ? `<p class="small">${text('currentWorkspace')}</p>` : ''}<p>${t('version')} ${escape(view.version)}${historical ? '' : ' · ' + text(trainerOnly ? clientStage(view) : reviewStatus(view))}</p>${s.consent === false ? `<p class="warning">${t('consent')}</p>` : ''}${s.healthLatch ? `<p class="warning">${t('safety')}</p>` : ''}<div class="actions"><button type="button" data-workspace="${escape(view.workspace)}" data-destination="${historical ? 'training' : 'today'}">${text('openWorkspace')}</button>${!historical && s.review && (!trainerOnly || clientStage(view) !== 'clientUnknown') ? `<button type="button" data-workspace="${escape(view.workspace)}" data-destination="review">${text('openProposal')}</button>` : ''}</div></li>`;
    }).join('')}</ul>`;
  }

  function notifications(current, language, t) {
    const text = key => w(key, language);
    return `<section class="account-notifications"><h2>${text('notificationDelivery')}</h2><p>${text('inAppOnly')}</p><p class="small">${text('notificationPreferences')}</p><p>${text('pendingNotices')}: ${(current.notices || []).filter(n => n.status === 'pending').length}</p><button type="button" data-account-tab="today">${text('openToday')}</button></section>`;
  }

  function panel(current, views, tab, language, t, clientFilter) {
    if (tab === 'clients') return trainerDirectory(views, current, language, t, clientFilter);
    if (tab !== 'account') return null;
    const text = key => w(key, language);
    if (!current) return `<p data-no-workspaces>${text('noWorkspaces')}</p>${accessPanel(null, language)}`;
    const s = current.state || {};
    const consent = s.consent === false ? t('consent') : s.consent === true ? text('consentGranted') : text('consentUnknown');
    return `<dl class="account-identity"><dt>${text('sourceRole')}</dt><dd>${escape(t(current.role))}</dd><dt>${text('workspace')}</dt><dd>${escape(current.workspace)}</dd></dl><h2>${text('consentTitle')}</h2><p>${consent}</p>${canWithdraw(current)?`<button type="button" data-action="revoke">${withdrawWords.open[language]}</button>`:''}${accessPanel(current.access, language)}${current.role === 'member' && !current.capabilities?.registration12 ? notifications(current, language, t) : ''}<h2>${text('assigned')}</h2>${directory(views, current, language, t)}`;
  }

  function tabs(current) {
    if (!current) return ['account'];
    if (current.capabilities?.registration12) return ['training', 'account'];
    if (current.role === 'member') return ['today','training','nutrition','recovery','intake','review','progress','history','settings','account'];
    return current.role === 'trainer' ? ['clients','today','review','account'] : ['today','review','account'];
  }

  const withdrawWords={
    open:['Toestemming voor deze werkruimte bekijken / intrekken','Review / withdraw consent for this workspace','Einwilligung für diesen Arbeitsbereich prüfen / widerrufen'],
    title:['Toestemming intrekken voor deze werkruimte','Withdraw consent for this workspace','Einwilligung für diesen Arbeitsbereich widerrufen'],
    scope:['Dit geldt alleen voor de hieronder genoemde werkruimte, niet voor andere werkruimtes of aparte Health-, foto-, AI- of trainerkoppelingen.','This affects only the workspace identified below, not other workspaces or separate Health, photo, AI or trainer permissions.','Dies betrifft nur den unten genannten Arbeitsbereich, nicht andere Arbeitsbereiche oder separate Health-, Foto-, KI- oder Trainerfreigaben.'],
    stops:['Nieuwe verwerking en nieuwe wijzigingen in deze werkruimte worden geblokkeerd. Een open voorstel vervalt.','New processing and changes in this workspace will be blocked. Any pending proposal is invalidated.','Neue Verarbeitung und Änderungen in diesem Arbeitsbereich werden gesperrt. Ein offener Vorschlag wird ungültig.'],
    keeps:['Bestaande historie blijft leesbaar. Er worden geen registraties of lokale concepten verwijderd. Je wordt niet uitgelogd.','Existing history remains readable. No records or local drafts are deleted. You will not be signed out.','Bisheriger Verlauf bleibt lesbar. Keine Einträge oder lokalen Entwürfe werden gelöscht. Du wirst nicht abgemeldet.'],
    noRestore:['Deze kandidaat biedt geen heractivering van deze toestemming. Openen en teruggaan wijzigen niets.','This candidate does not offer reactivation of this consent. Opening and going back change nothing.','Dieser Kandidat bietet keine erneute Aktivierung dieser Einwilligung. Öffnen und Zurückgehen ändern nichts.'],
    cancel:['Terug · niets intrekken','Go back · withdraw nothing','Zurück · nichts widerrufen'],confirm:['Toestemming nu intrekken','Withdraw consent now','Einwilligung jetzt widerrufen'],close:['Melding sluiten','Close message','Meldung schließen'],
    sending:['Intrekking wordt verzonden. Wacht op de bevestiging.','Sending withdrawal. Wait for confirmation.','Widerruf wird gesendet. Bestätigung abwarten.'],
    rejected:['Het verzoek is afgewezen. Intrekking is niet bevestigd. Controleer de melding; je invoer blijft behouden. Je kunt bewust opnieuw proberen.','The request was rejected. Withdrawal is not confirmed. Check the message; your input is kept. You may explicitly try again.','Die Anfrage wurde abgelehnt. Der Widerruf ist nicht bestätigt. Meldung prüfen; Eingaben bleiben erhalten. Ein bewusster neuer Versuch ist möglich.'],
    uncertain:['De uitkomst is onzeker. Sluit deze melding en gebruik de bestaande controleknop bij de aanvraagmelding. Alleen dezelfde aanvraag wordt dan opnieuw gecontroleerd; er is geen automatische herhaling.','The outcome is uncertain. Close this message and use the existing retry control in the request message. Only the same request is checked again; there is no automatic retry.','Das Ergebnis ist ungewiss. Meldung schließen und die bestehende Wiederholen-Schaltfläche bei der Anfragemeldung verwenden. Nur dieselbe Anfrage wird erneut geprüft; keine automatische Wiederholung.'],
    committed_unread:['Het verzoek is door de server bevestigd, maar de actuele toestemmingsstatus kon niet worden opgehaald. Verzend niet opnieuw. Sluit deze melding en haal het overzicht expliciet op.','The server confirmed the request, but the current consent status could not be fetched. Do not resubmit. Close this message and explicitly fetch the overview.','Der Server hat die Anfrage bestätigt, aber der aktuelle Einwilligungsstatus konnte nicht geladen werden. Nicht erneut senden. Meldung schließen und Übersicht ausdrücklich laden.'],
    changed:['De werkruimte, sessie of bron is veranderd. Er wordt vanuit deze controle niets verzonden. Open de actuele werkruimte opnieuw.','The workspace, session or source changed. Nothing will be sent from this review. Reopen the current workspace.','Arbeitsbereich, Sitzung oder Quelle wurde geändert. Aus dieser Prüfung wird nichts gesendet. Aktuellen Arbeitsbereich erneut öffnen.'],
    confirmed:['Toestemming voor deze werkruimte is ingetrokken volgens het opnieuw opgehaalde overzicht. Historie en lokale concepten zijn niet verwijderd.','Consent for this workspace is withdrawn according to the refreshed overview. History and local drafts were not deleted.','Laut erneut geladener Übersicht wurde die Einwilligung für diesen Arbeitsbereich widerrufen. Verlauf und lokale Entwürfe wurden nicht gelöscht.']
  };
  function canWithdraw(view){return view?.role==='member'&&view.capabilities?.full_day21===false&&typeof view.actor==='string'&&!!view.actor&&typeof view.workspace==='string'&&!!view.workspace&&Number.isSafeInteger(view.version)&&view.version>=0&&view.state?.consent===true;}
  function withdrawBinding(view,epoch){return {actor:view.actor,workspace:view.workspace,version:view.version,epoch,raw:JSON.stringify(view)};}
  function withdrawCurrent(binding,view,epoch){return !!view&&binding.epoch===epoch&&view.actor===binding.actor&&view.workspace===binding.workspace&&view.role==='member';}
  function withdrawDispatch(binding,view,epoch){return canWithdraw(view)&&withdrawCurrent(binding,view,epoch)&&view.version===binding.version&&JSON.stringify(view)===binding.raw;}
  function withdrawConfirmed(binding,view,epoch){return withdrawCurrent(binding,view,epoch)&&view.version===binding.version+1&&view.state?.consent===false;}
  function withdrawDialog(view,language){const text=k=>withdrawWords[k][language];return `<h2 id="consent-review-title" tabindex="-1">${text('title')}</h2><p>${text('scope')}</p><dl><dt>${w('workspace',language)}</dt><dd>${escape(view.workspace)}</dd><dt>${['Versie','Version','Version'][language]}</dt><dd>${view.version}</dd></dl><ul><li>${text('stops')}</li><li>${text('keeps')}</li></ul><p>${text('noRestore')}</p><p data-consent-status role="status" aria-live="polite"></p><div class="actions"><button type="button" data-consent-cancel>${text('cancel')}</button><button type="button" data-consent-confirm>${text('confirm')}</button></div>`;}
  // Change label text only: never replace controls, clear typed credentials or
  // dispatch authentication while changing the presentation language.
  function paintLogin(document, language) {
    const index = Number.isInteger(language) && language >= 0 && language <= 2 ? language : 0;
    const labels = {
      '#login h1': words.login || ['Inloggen', 'Sign in', 'Anmelden'],
      '#login button': words.login || ['Inloggen', 'Sign in', 'Anmelden'],
      '[data-login-email]': ['E-mail', 'Email', 'E-Mail'],
      '[data-login-password]': ['Wachtwoord', 'Password', 'Passwort'],
    };
    for (const [selector, text] of Object.entries(labels)) {
      const node = document.querySelector(selector);
      if (node) node.textContent = text[index];
    }
  }
  return {words, accessStatus, accessPanel, workspaceLabel, reviewStatus, directory, notifications, panel, tabs, paintLogin,
    withdrawWords,canWithdraw,withdrawBinding,withdrawCurrent,withdrawDispatch,withdrawConfirmed,withdrawDialog,
    clientStages, clientStage, createClientFilter, clientSelection, clientResults, trainerDirectory};
})();
if (typeof module !== 'undefined') module.exports = FMZAccountCenter;
