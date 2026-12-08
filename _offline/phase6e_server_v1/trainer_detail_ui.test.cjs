'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const UI = require('./trainer_detail_ui.js');
const P = require('./parallel_trainer_v1/projection.cjs');
const F = require('./parallel_trainer_v1/fixtures.cjs');
const clone = structuredClone;
const original = F.fixture();
const projection = P.project(original.snapshot, original.current, 'nl');
const baseContext = {actor: original.current.actor, workspace: original.current.workspace, session: 7, version: original.current.source.revision};
const markup = (p = projection, language = 0, context = baseContext) => UI.render(p, {language, context});
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };

// Small DOM/event/focus double only. No browser, HTTP, storage or server claims.
function mount(document = {activeElement: null}) {
  let html = '', nodes = [];
  const listeners = new Map();
  const host = {
    ownerDocument: document,
    get innerHTML() { return html; },
    set innerHTML(value) {
      nodes.forEach(n => { n.parent = null; }); html = value; nodes = [];
      for (const match of value.matchAll(/<(button|h3|summary)\b([^>]*)>/g)) {
        const attrs = Object.fromEntries([...match[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(m => [m[1], m[2] ?? '']));
        const node = {parent: host, tag: match[1], disabled: Object.hasOwn(attrs, 'disabled'),
          getAttribute: name => Object.hasOwn(attrs, name) ? attrs[name] : null,
          hasAttribute: name => Object.hasOwn(attrs, name), focus() { document.activeElement = node; },
          closest(selector) { return selector === '[data-td-control]' && Object.hasOwn(attrs, 'data-td-control') ? node : null; }};
        nodes.push(node);
      }
    },
    contains: node => !!node && node.parent === host,
    querySelector(selector) {
      if (selector === '[data-td-heading]') return nodes.find(n => n.hasAttribute('data-td-heading')) || null;
      const m = /^\[data-td-control="([a-z]+)"\]$/.exec(selector);
      return m ? nodes.find(n => n.getAttribute('data-td-control') === m[1]) || null : null;
    },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    emit(type, event) { for (const listener of listeners.get(type) || []) listener(event); },
    listenerCount: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0)
  };
  return {host, document};
}
function harness(read = async () => clone(projection), initialContext = clone(baseContext)) {
  const dom = mount(); let current = initialContext, language = 0, calls = 0, argumentsSeen = [];
  const controller = UI.create({...dom, context: () => current, language: () => language,
    read: function () { calls++; argumentsSeen.push([...arguments]); return read(); }});
  return {...dom, controller, calls: () => calls, argumentsSeen: () => argumentsSeen,
    context: value => { current = value; }, language: value => { language = value; }};
}
const state = h => /data-td-state="([a-z]+)"/.exec(h.host.innerHTML)?.[1];
const lacksFacts = html => { assert.doesNotMatch(html, /class="fmz-td-facts"|class="fmz-td-source"|55 kg|syn-current-relation/); };

test('actual current projection renders planned facts, refs and explicit pending proof', () => {
  const before = JSON.stringify(projection), html = markup();
  assert.match(html, /data-td-state="ready"/);
  assert.match(html, /55 kg/); assert.match(html, /Niet vastgelegd/);
  assert.match(html, /serverbewijs ontbreekt/);
  assert.match(html, /syn-current-relation/); assert.match(html, /syn-existing-consent/);
  assert.ok(html.includes(projection.sources.digest));
  assert.ok(html.includes(projection.facts.at(-1).source.pointer));
  assert.match(html, /geen exact vervalmoment/);
  assert.match(html, /Oefeningspositie 1 · Setpositie 1/);
  assert.equal((html.match(/class="fmz-td-set"/g) || []).length, 12);
  assert.equal(JSON.stringify(projection), before);
  assert.doesNotMatch(html, /data-action|<form|<input|<a\b|onclick|<script/);
});

test('empty is explicit no-proposal, retains only permitted plan version', () => {
  const f = clone(original); f.snapshot.view.state.review = null;
  f.current.source.digest = P.sourceDigest(f.snapshot);
  const p = P.project(f.snapshot, f.current), html = markup(p);
  assert.match(html, /data-td-state="empty"/); assert.match(html, /Geen voorstel/);
  assert.match(html, /Planversie/); assert.doesNotMatch(html, /fmz-td-set"|55 kg|Voorsteltype/);
});

for (const [reason, expected] of [['relation_unavailable', 'relation'], ['consent_unavailable', 'consent'],
  ['source_invalid', 'invalid'], ['identity_mismatch', 'changed'], ['access_version_mismatch', 'changed'],
  ['stale_source', 'changed'], ['trusted_context_required', 'unavailable']]) {
  test(`friendly ${reason} has no retained facts`, () => {
    const p = {synthetic_only: true, read_only: true, server_proof: 'pending', status: 'unavailable', reason, facts: [], sources: null};
    const html = markup(p); assert.ok(html.includes(`data-td-state="${expected}"`)); lacksFacts(html);
    if (['relation', 'consent'].includes(expected)) assert.match(html, /ingetrokken of verlopen/);
  });
}

test('real revoked relation and consent projection outputs render without widening the readset', () => {
  for (const key of ['relation', 'consent']) {
    const f = clone(original); f.current[key].status = 'revoked';
    const html = markup(P.project(f.snapshot, f.current));
    assert.ok(html.includes(`data-td-state="${key}"`)); lacksFacts(html);
  }
});

for (const [name, change] of [
  ['missing synthetic marker', p => { delete p.synthetic_only; }],
  ['claimed proof', p => { p.server_proof = 'verified'; }],
  ['write permission', p => { p.read_only = false; }],
  ['unknown status', p => { p.status = 'granted'; }],
  ['unknown reason', p => { p.reason = '<script>SECRET</script>'; }],
  ['missing consent reference', p => { delete p.sources.consent; }],
  ['invalid relation reference', p => { p.sources.relation.id = '<img src=x onerror=SECRET>'; }],
  ['missing source digest', p => { delete p.sources.digest; }],
  ['private fact', p => { p.facts.push({key: 'medical', value: 'SECRET'}); }],
  ['duplicate fact', p => { p.facts.push(clone(p.facts[0])); }],
  ['missing metadata', p => { p.facts.shift(); }],
  ['partial set', p => { p.facts.pop(); }],
  ['unpaired proposed plan', p => { p.facts = p.facts.filter(f => !f.key.startsWith('proposed.')); }],
  ['mixed workspace fact', p => { p.facts[2].source.workspace = '25000000-0000-4000-8000-000000000001'; }],
  ['stale fact revision', p => { p.facts[2].source.revision++; }],
  ['mixed fact digest', p => { p.facts[2].source.digest = '0'.repeat(64); }],
  ['private pointer', p => { p.facts[2].source.pointer = '/privatechat/SECRET'; }],
  ['HTML in known field', p => { p.facts[1].value = '<img src=x onerror=SECRET>'; }],
  ['HTML unit', p => { p.facts[7].unit = '</dd><script>SECRET</script>'; }],
  ['string numeric zero', p => { p.facts[7].value = '0'; }],
  ['missing value', p => { delete p.facts[7].value; }],
  ['NaN', p => { p.facts[7].value = NaN; }],
  ['Infinity', p => { p.facts[7].value = Infinity; }],
  ['negative value', p => { p.facts[7].value = -1; }],
  ['stale plan version', p => { p.sources.plan_version++; }],
  ['trainer bit without member confirmation', p => { p.facts.find(f => f.key === 'proposal.trainer').value = true; }]
]) test(`invalid ${name} is closed with fixed text`, () => {
  const p = clone(projection); change(p); const html = markup(p);
  assert.match(html, /data-td-state="invalid"/); lacksFacts(html); assert.doesNotMatch(html, /SECRET|<script|<img/);
});

test('unknown private properties and raw lines are never rendered, even when valid output exists', () => {
  const p = clone(projection), privateFields = {privatechat: 'SECRET_CHAT', medical: 'SECRET_MEDICAL', media: '<img src=x>', email: 'SECRET_EMAIL'};
  for (const item of [p, p.sources, p.sources.consent, p.sources.relation, p.facts[0], p.facts[0].source]) Object.assign(item, privateFields);
  p.lines = ['<script>SECRET_CHAT</script>', 'PRIVATE_MEMBER_NAME'];
  assert.equal(markup(p), markup());
  assert.doesNotMatch(markup(p), /SECRET|PRIVATE|<script|<img/);
  const html = UI.render(p, {context: baseContext, id: 'bad" onclick="SECRET'});
  assert.match(html, /id="fmz-trainer-detail-title"/); assert.doesNotMatch(html, /onclick|SECRET/);
});

test('null, zero and false preserve separate meanings and only original units', () => {
  const f = clone(original);
  for (const plan of [f.snapshot.view.state.active.training, f.snapshot.view.state.review.target.training]) {
    const set = plan.exercises[0].sets[0]; set.load.value = 0; set.rir = 0; set.rpe = null;
  }
  f.current.source.digest = P.sourceDigest(f.snapshot);
  const html = markup(P.project(f.snapshot, f.current));
  assert.match(html, /<dd>0 kg<\/dd>/); assert.match(html, /Geplande RIR<\/dt><dd>0<\/dd>/);
  assert.match(html, /Geplande RPE<\/dt><dd>Niet vastgelegd<\/dd>/);
  assert.match(html, /volgens bron<\/dt><dd>Nee<\/dd>/);
});

test('NL/EN/DE rendering translates locally without trusting upstream lines', () => {
  const outputs = [0, 1, 2].map(n => markup(projection, n));
  assert.match(outputs[0], /Details huidige cliënt/); assert.match(outputs[1], /Current client details/); assert.match(outputs[2], /Details zum aktuellen Klienten/);
  assert.match(outputs[1], /server proof pending/); assert.match(outputs[2], /Servernachweis steht aus/);
  assert.match(outputs[1], /Not recorded/); assert.match(outputs[2], /Nicht erfasst/);
  for (const html of outputs) { assert.ok(html.includes(projection.sources.digest)); assert.match(html, /55 kg/); }
  assert.equal(markup(projection, 99), outputs[0]);
});

test('known source workspace/version mismatch clears data; browser role adds no authority', () => {
  for (const change of [c => { c.workspace = '25000000-0000-4000-8000-000000000001'; }, c => { c.version++; }]) {
    const c = clone(baseContext); change(c); const html = markup(projection, 0, c);
    assert.match(html, /data-td-state="changed"/); lacksFacts(html);
  }
  assert.equal(markup(projection, 0, {...baseContext, role: 'owner'}), markup(projection, 0, {...baseContext, role: 'member'}));
  assert.match(markup(projection, 0, {role: 'trainer'}), /data-td-state="invalid"/);
});

test('create is closed with no read; open uses exact zero-argument Main callback and focuses heading', async () => {
  const h = harness(); assert.equal(h.calls(), 0); assert.equal(state(h), 'closed');
  assert.match(h.host.innerHTML, /aria-expanded="false"/); lacksFacts(h.host.innerHTML);
  const p = h.controller.open(); assert.equal(state(h), 'loading'); assert.equal(h.document.activeElement.hasAttribute('data-td-heading'), true);
  assert.equal(await p, true); assert.equal(state(h), 'ready'); assert.equal(h.calls(), 1);
  assert.deepEqual(h.argumentsSeen(), [[]]); assert.match(h.host.innerHTML, /aria-expanded="true"/);
  h.controller.destroy();
});

test('single pending read is reused; refresh clears old facts before reading', async () => {
  let wait = deferred(); const h = harness(() => wait.promise);
  const first = h.controller.open(); const duplicate = h.controller.refresh();
  assert.equal(first, duplicate); await Promise.resolve(); assert.equal(h.calls(), 1);
  wait.resolve(clone(projection)); assert.equal(await first, true);
  wait = deferred(); const refresh = h.controller.refresh(); lacksFacts(h.host.innerHTML);
  assert.equal(state(h), 'loading'); assert.equal(h.host.querySelector('[data-td-control="refresh"]').disabled, true);
  wait.resolve(clone(projection)); assert.equal(await refresh, true); h.controller.destroy();
});

for (const field of ['actor', 'workspace', 'session', 'version']) test(`late response is suppressed after ${field} changes without destroy`, async () => {
  const wait = deferred(), h = harness(() => wait.promise); const pending = h.controller.open(); await Promise.resolve();
  const changed = clone(baseContext); changed[field] = field === 'session' || field === 'version' ? changed[field] + 1 : '25000000-0000-4000-8000-000000000001';
  h.context(changed); wait.resolve(clone(projection));
  assert.equal(await pending, false); assert.equal(state(h), 'changed'); lacksFacts(h.host.innerHTML); h.controller.destroy();
});

test('context change before callback invocation prevents the read entirely', async () => {
  const h = harness(), pending = h.controller.open(); h.context({...baseContext, session: 8});
  assert.equal(await pending, false); assert.equal(h.calls(), 0); assert.equal(state(h), 'changed'); h.controller.destroy();
});

test('close and reopen preserve newer result when old read resolves last', async () => {
  const one = deferred(), two = deferred(); let index = 0;
  const h = harness(() => [one, two][index++].promise);
  const first = h.controller.open(); await Promise.resolve(); h.controller.close();
  assert.equal(state(h), 'closed'); lacksFacts(h.host.innerHTML);
  const second = h.controller.open(); await Promise.resolve(); two.resolve(clone(projection)); assert.equal(await second, true);
  const shown = h.host.innerHTML; one.resolve({bad: true}); assert.equal(await first, false); assert.equal(h.host.innerHTML, shown);
  h.controller.destroy();
});

test('old rejection cannot erase new successful read', async () => {
  const one = deferred(), two = deferred(); let index = 0;
  const h = harness(() => [one, two][index++].promise); const first = h.controller.open(); await Promise.resolve();
  h.controller.invalidate('revoked'); const second = h.controller.refresh(); await Promise.resolve();
  two.resolve(clone(projection)); await second; const shown = h.host.innerHTML;
  one.reject(Error('SECRET_FAILURE')); assert.equal(await first, false); assert.equal(h.host.innerHTML, shown); h.controller.destroy();
});

test('destroy removes handlers, clears facts and does not touch reused mount after late result', async () => {
  const wait = deferred(), h = harness(() => wait.promise), pending = h.controller.open(); await Promise.resolve();
  assert.equal(h.host.listenerCount(), 2); h.controller.destroy(); assert.equal(h.host.listenerCount(), 0); assert.equal(h.host.innerHTML, '');
  const newController = UI.create({document: h.document, host: h.host, context: () => ({...baseContext, session: 8}), read: async () => clone(projection), language: () => 1});
  await newController.open(); const shown = h.host.innerHTML;
  wait.resolve(clone(projection)); assert.equal(await pending, false); assert.equal(h.host.innerHTML, shown);
  h.controller.close(); h.controller.sync(); h.controller.invalidate('expired'); h.controller.destroy();
  assert.equal(await h.controller.open(), false); assert.equal(await h.controller.refresh(), false); assert.equal(h.host.innerHTML, shown);
  newController.destroy();
});

test('destroy before queued callback prevents read', async () => {
  const h = harness(), pending = h.controller.open(); h.controller.destroy();
  assert.equal(await pending, false); assert.equal(h.calls(), 0); assert.equal(h.host.innerHTML, '');
});

for (const reason of ['revoked', 'expired', 'changed', 'unavailable']) test(`explicit host ${reason} clears data and invalidates pending result`, async () => {
  const wait = deferred(), h = harness(() => wait.promise), pending = h.controller.open(); await Promise.resolve();
  h.controller.invalidate(reason); assert.equal(state(h), reason); lacksFacts(h.host.innerHTML);
  wait.resolve(clone(projection)); assert.equal(await pending, false); assert.equal(state(h), reason); assert.equal(h.calls(), 1); h.controller.destroy();
});

test('sync clears already displayed data when context changes and never fetches', async () => {
  const h = harness(); await h.controller.open(); h.context({...baseContext, session: 'new-session'}); h.controller.sync();
  assert.equal(state(h), 'changed'); lacksFacts(h.host.innerHTML); assert.equal(h.calls(), 1); h.controller.destroy();
});

test('language sync uses copied allowlisted result and does not reread or trust later mutations', async () => {
  const p = clone(projection), h = harness(() => p); await h.controller.open();
  p.facts[7].value = 999; p.lines = ['SECRET']; p.sources.consent.id = 'SECRET';
  h.language(2); h.controller.sync(); assert.match(h.host.innerHTML, /Details zum aktuellen Klienten/);
  assert.match(h.host.innerHTML, /55 kg/); assert.doesNotMatch(h.host.innerHTML, /999|SECRET/); assert.equal(h.calls(), 1); h.controller.destroy();
});

for (const read of [() => { throw Error('SECRET_TRANSPORT'); }, () => Promise.reject(Error('<script>SECRET</script>'))]) test('sync/async read failure has fixed friendly error and no data', async () => {
  const h = harness(read); assert.equal(await h.controller.open(), false); assert.equal(state(h), 'error');
  lacksFacts(h.host.innerHTML); assert.doesNotMatch(h.host.innerHTML, /SECRET|<script/); h.controller.destroy();
});

test('Escape closes and returns focus; native buttons/summaries remain keyboard targets', async () => {
  const h = harness(); const open = h.host.querySelector('[data-td-control="open"]'); open.focus();
  h.host.emit('click', {target: open}); await h.controller.open();
  assert.equal(state(h), 'ready'); assert.match(h.host.innerHTML, /<summary>Exacte bronpaden<\/summary>/);
  let prevented = false; h.host.emit('keydown', {key: 'Escape', preventDefault() { prevented = true; }});
  assert.equal(prevented, true); assert.equal(state(h), 'closed'); assert.equal(h.document.activeElement.getAttribute('data-td-control'), 'open');
  assert.doesNotMatch(h.host.innerHTML, /tabindex="[1-9]/); h.controller.destroy();
});

test('async completion never steals focus from another form', async () => {
  const wait = deferred(), h = harness(() => wait.promise), pending = h.controller.open(); await Promise.resolve();
  const external = {form: true}; h.document.activeElement = external; wait.resolve(clone(projection)); await pending;
  assert.equal(h.document.activeElement, external); h.controller.destroy();
});

test('missing/malformed context does not read and never uses role as a substitute', async () => {
  for (const c of [null, {role: 'trainer'}, {...baseContext, session: null}, {...baseContext, version: '1'}]) {
    const h = harness(undefined, c); assert.equal(await h.controller.open(), false); assert.equal(h.calls(), 0); assert.equal(state(h), 'invalid'); h.controller.destroy();
  }
});

test('unique local ARIA ids for two independent mounts', () => {
  const a = harness(), b = harness();
  const id = h => /aria-labelledby="([^"]+)"/.exec(h.host.innerHTML)[1]; assert.notEqual(id(a), id(b));
  a.controller.destroy(); b.controller.destroy();
});

test('UMD supports isolated browser global and AMD without requires or new dependencies', () => {
  const code = fs.readFileSync(path.join(__dirname, 'trainer_detail_ui.js'), 'utf8');
  const browser = vm.createContext({}); vm.runInContext(code, browser); assert.equal(typeof browser.FMZTrainerDetailUI.create, 'function');
  assert.equal(browser.FMZTrainerDetailUI.render(projection, {context: baseContext, language: 1}), markup(projection, 1));
  let amd; const define = (deps, factory) => { assert.equal(deps.length, 0); amd = factory(); }; define.amd = true;
  vm.runInNewContext(code, {define}); assert.equal(typeof amd.render, 'function');
});

test('scoped CSS uses product light/dark tokens, responsive wrapping and visible keyboard focus', () => {
  const css = fs.readFileSync(path.join(__dirname, 'trainer_detail_ui.css'), 'utf8');
  for (const token of ['--surface', '--fg', '--line', '--muted', '--green', '--warn']) assert.ok(css.includes(`var(${token}`));
  assert.match(css, /min-height: 44px/); assert.match(css, /focus-visible/); assert.match(css, /overflow-wrap: anywhere/);
  assert.match(css, /minmax\(min\(100%, 21rem\), 1fr\)/); assert.match(css, /max-width: 480px/); assert.match(css, /\[hidden\] \{ display: none/);
  assert.doesNotMatch(css, /@import|url\(|position:\s*fixed|animation:|transition:/);
  const selectors = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g);
  for (const [, selector] of selectors) if (!selector.trim().startsWith('@')) assert.ok(selector.trim().startsWith('.fmz-trainer-detail'), selector);
});
