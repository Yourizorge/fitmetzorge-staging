'use strict';
// Pure adapters and a minimal DOM double. No browser, HTTP, Auth or database.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const UI = require('./account_tools_ui.js');
const Access = require('./parallel_access_v1/adapter.cjs');
const Data = require('./parallel_data_v1/request_plan.cjs');
const source = fs.readFileSync(__dirname + '/account_tools_ui.js', 'utf8');
const T = Date.UTC(2026, 11, 8), DAY = 86400000;
const categories = ['training', 'nutrition', 'recovery', 'plans', 'preferences'];
const initialContext = () => ({actor:'synthetic-member-a', workspace:'synthetic-workspace-a', session:1, version:1});
function projection({tier = null, expired = false, trialStatus = null, sourceExpired = false} = {}) {
  if (tier === null) return Access.project({now:T});
  const c = initialContext();
  const grants = tier === 'free' ? [] : [{id:'existing-paid', kind:'paid', tier, start:T-DAY, end:T+DAY, revoked:false}];
  if (expired || trialStatus) grants.push({id:'synthetic-trial', kind:'trial', tier:'ai', start:T-30*DAY,
    end:T, revoked:trialStatus === 'revoked'});
  if (trialStatus === 'active') { grants.at(-1).start = T-DAY; grants.at(-1).end = T+29*DAY; }
  if (trialStatus === 'scheduled') { grants.at(-1).start = T+DAY; grants.at(-1).end = T+31*DAY; }
  const envelope = {scope:{synthetic_only:true, actor:c.actor, workspace:c.workspace}, issuedAt:T-DAY,
    expiresAt:sourceExpired ? T : T+DAY, source:{id:'synthetic-access', version:1, synthetic_only:true, verified:true, grants}};
  return Access.project({envelope, expected:{actor:c.actor, workspace:c.workspace, sourceId:envelope.source.id,
    version:1, sha256:Access.digest(envelope)}, now:T});
}
function exportPlan(selection, {subject = 'synthetic-member-a', rows = true} = {}) {
  return Data.planExport({synthetic_only:true, subject, revision:1, generated_at:T-1, expires_at:T+100,
    resources:rows ? [{id:'synthetic-training', subject, category:'training', revision:2, count:0, snapshot_sha256:'a'.repeat(64)},
      {id:'synthetic-nutrition', subject, category:'nutrition', revision:3, count:7, snapshot_sha256:'b'.repeat(64)}] : []},
  {synthetic_only:true, actor:subject, subject, revision:1, session_expires:T+100, can_export:true}, selection, T);
}
class Node {
  constructor(attrs = {}) { this.attrs = attrs; this.listeners = new Map(); this.textContent = ''; this.disabled = false; this.checked = false; this.isConnected = true; this.nodes = []; }
  set innerHTML(html) {
    this.html = html; this.nodes = [];
    // Only the component's static marker attributes are needed by this double.
    for (const match of html.matchAll(/<\w+\b([^>]*)>/g)) {
      const attrs = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
      if (Object.keys(attrs).some(k => k.startsWith('data-'))) this.nodes.push(new Node(attrs));
    }
  }
  get innerHTML() { return this.html || ''; }
  querySelectorAll(selector) {
    const [, attr, value] = selector.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
    return this.nodes.filter(n => Object.hasOwn(n.attrs, attr) && (value === undefined || n.attrs[attr] === value));
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  setAttribute(k, v) { this.attrs[k] = v; }
  appendChild(node) { this.nodes.push(node); node.parent = this; }
  addEventListener(type, handler) { this.listeners.set(type, handler); }
  removeEventListener(type, handler) { if (this.listeners.get(type) === handler) this.listeners.delete(type); }
  fire(type, target = this) { return this.listeners.get(type)?.({target}); }
  remove() { this.isConnected = false; if (this.parent) this.parent.nodes = this.parent.nodes.filter(n => n !== this); }
}
function harness(options = {}) {
  const state = {context:initialContext(), language:0, read:async () => projection(), plan:async selection => exportPlan(selection)};
  Object.assign(state, options);
  const host = new Node(), calls = {access:0, previews:[]};
  const handle = UI.create({document:{createElement:() => new Node()}, host,
    context:() => typeof state.context === 'function' ? state.context() : state.context,
    language:() => state.language, readAccess:() => { calls.access++; return state.read(); },
    previewExport:selection => { calls.previews.push([...selection]); return state.plan(selection); }});
  const root = host.nodes[0];
  return {state, host, root, calls, handle, node:key => root.querySelector(`[data-node="${key}"]`),
    input:key => root.querySelector(`[data-category="${key}"]`),
    button:key => root.querySelector(`[data-account-tools-action="${key}"]`),
    click:key => root.querySelector(`[data-account-tools-action="${key}"]`).fire('click'),
    choose(key, checked = true) { const input = root.querySelector(`[data-category="${key}"]`); input.checked = checked; root.fire('change', input); }};
}
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; }

test('CommonJS, browser global and AMD expose the same minimal creation contract', () => {
  assert.deepEqual(Object.keys(UI), ['create']);
  const browser = vm.createContext({}); vm.runInContext(source, browser);
  assert.equal(typeof browser.FMZAccountToolsUI.create, 'function');
  let amd; const define = (_, factory) => { amd = factory(); }; define.amd = true;
  vm.runInNewContext(source, {define}); assert.equal(typeof amd.create, 'function');
});
test('missing source stays UNKNOWN and starts only the access callback', async () => {
  const h = harness(); assert.match(h.node('access').textContent, /UNKNOWN/); await settle();
  assert.equal(h.node('access').getAttribute('data-access-status'), 'UNKNOWN');
  assert.match(h.node('accessHelp').textContent, /Onbekend betekent niet Free of verlopen/);
  assert.deepEqual(h.calls, {access:1, previews:[]});
  assert.equal(h.button('preview').disabled, true); assert.deepEqual(Object.keys(h.handle), ['destroy']);
});
for (const tier of ['free', 'pro', 'ai']) test('exact adapter projection displays ' + tier, async () => {
  const result = projection({tier}); const before = JSON.stringify(result);
  const h = harness({read:async () => result}); await settle();
  assert.equal(h.node('access').getAttribute('data-access-status'), tier === 'free' ? 'free' : 'current');
  assert.match(h.node('access').textContent, new RegExp(tier === 'free' ? 'Free' : tier === 'pro' ? 'Pro' : 'AI'));
  assert.equal(JSON.stringify(result), before);
});
for (const tier of ['free', 'pro']) test('expired trial remains separate from current ' + tier, async () => {
  const h = harness({read:async () => projection({tier, expired:true})}); await settle();
  assert.match(h.node('access').textContent, /Proefperiode: Verlopen/);
  assert.match(h.node('access').textContent, tier === 'free' ? /Free/ : /Actueel — Pro/);
});
for (const [trialStatus, caption] of [['active','Actief'], ['revoked','Ingetrokken'], ['scheduled','Gepland']]) test('trial status ' + trialStatus + ' is not relabeled expired', async () => {
  const h = harness({read:async () => projection({tier:'free', trialStatus})}); await settle();
  assert.match(h.node('access').textContent, new RegExp('Proefperiode: ' + caption));
});
test('source expiry is UNKNOWN, not Free or expired trial', async () => {
  const h = harness({read:async () => projection({tier:'free', sourceExpired:true})}); await settle();
  assert.match(h.node('access').textContent, /UNKNOWN/); assert.match(h.node('accessHelp').textContent, /bron is verlopen/);
  assert.doesNotMatch(h.node('access').textContent, /Free|Proefperiode/);
});
test('selection preview renders metadata, zero rows and missing categories distinctly', async () => {
  const h = harness(); await settle(); h.choose('training'); h.choose('recovery'); await h.click('preview');
  assert.deepEqual(h.calls.previews, [['training', 'recovery']]);
  assert.match(h.node('results').innerHTML, /synthetic-training/); assert.match(h.node('results').innerHTML, /<dd>0<\/dd>/);
  assert.match(h.node('results').innerHTML, /Ontbrekende bronnen: Herstel/); assert.match(h.node('feedback').textContent, /onvolledig/);
  assert.doesNotMatch(h.node('results').innerHTML, /synthetic-member|session|href=|download/);
});
test('successful preview is detached, selection is retained and no automatic export occurs', async () => {
  const p = exportPlan(['training']); const h = harness({plan:async () => p}); await settle(); h.choose('training'); await h.click('preview');
  p.resources[0].count = 123456; h.state.language = 1; await h.click('refresh');
  assert.doesNotMatch(h.node('results').innerHTML, /123456/); assert.equal(h.input('training').checked, true);
  assert.equal(h.calls.previews.length, 1); assert.match(h.node('feedback').textContent, /Download is not available/);
});
test('fixture UUID actor maps only to its exact synthetic subject without rebinding context', async () => {
  const context = {...initialContext(), actor:'15000000-0000-4000-8000-000000000001'};
  const h = harness({context, plan:async selection => exportPlan(selection, {subject:'synthetic-' + context.actor})});
  await settle(); h.choose('training'); await h.click('preview');
  assert.match(h.node('results').innerHTML, /synthetic-training/); assert.equal(h.state.context.actor, context.actor);
  h.state.plan = async selection => exportPlan(selection, {subject:'synthetic-15000000-0000-4000-8000-000000000002'});
  await h.click('preview'); assert.equal(h.node('results').innerHTML, ''); assert.equal(h.input('training').checked, true);
});
for (const sync of [false, true]) test('recoverable ' + (sync ? 'throw' : 'rejection') + ' retains selection and supports retry', async () => {
  const error = () => { throw Error('SECRET private response <script>'); };
  const h = harness({plan:sync ? error : async () => error()}); await settle(); h.choose('nutrition'); await h.click('preview');
  assert.equal(h.input('nutrition').checked, true); assert.equal(h.button('preview').disabled, false);
  assert.equal(h.node('results').innerHTML, ''); assert.doesNotMatch(h.node('feedback').textContent, /SECRET|script/);
  h.state.plan = async selection => exportPlan(selection); await h.click('preview');
  assert.match(h.node('results').innerHTML, /synthetic-nutrition/); assert.equal(h.calls.previews.length, 2);
});
test('access failure removes previous projection, keeps export selection and permits retry', async () => {
  const h = harness({read:async () => projection({tier:'pro'})}); await settle(); h.choose('training');
  h.state.read = () => { throw Error('secret'); }; await h.click('refresh');
  assert.match(h.node('access').textContent, /UNKNOWN/); assert.equal(h.input('training').checked, true);
  assert.equal(h.button('refresh').disabled, false); h.state.read = async () => projection(); await h.click('refresh');
  assert.match(h.node('accessHelp').textContent, /Onbekend betekent/);
});
for (const field of ['actor', 'workspace', 'session', 'version']) for (const rejects of [false, true])
  test(`stale ${field} suppresses access and export ${rejects ? 'errors' : 'results'}`, async () => {
    const a = deferred(), p = deferred(), h = harness({read:() => a.promise, plan:() => p.promise});
    h.choose('training'); const pending = h.click('preview');
    h.state.context = {...h.state.context, [field]:typeof h.state.context[field] === 'number' ? 2 : 'synthetic-other'};
    if (rejects) { a.reject(Error('old')); p.reject(Error('old')); }
    else { a.resolve(projection({tier:'pro'})); p.resolve(exportPlan(['training'])); }
    await pending; await settle();
    assert.match(h.node('access').textContent, /UNKNOWN/); assert.equal(h.node('results').innerHTML, '');
    assert.match(h.node('feedback').textContent, /accountcontext is veranderd/);
    assert.equal(h.input('training').checked, field === 'version');
  });
test('context is captured by value, including in-place session mutation', async () => {
  const pending = deferred(), h = harness({read:() => pending.promise});
  h.state.context.session++; pending.resolve(projection({tier:'pro'})); await settle();
  assert.match(h.node('access').textContent, /UNKNOWN/);
});
test('selection changes invalidate late success and allow a new preview immediately', async () => {
  const old = deferred(), h = harness({plan:() => old.promise}); await settle();
  h.choose('training'); const pending = h.click('preview'); h.choose('training', false); h.choose('nutrition');
  h.state.plan = async selected => exportPlan(selected); await h.click('preview');
  old.resolve(exportPlan(['training'])); await pending;
  assert.match(h.node('results').innerHTML, /synthetic-nutrition/); assert.doesNotMatch(h.node('results').innerHTML, /synthetic-training/);
});
test('stale preview rejection cannot clear a newer successful preview or reenable a newer pending one', async () => {
  const old = deferred(), next = deferred(), h = harness({plan:() => old.promise}); await settle();
  h.choose('training'); const first = h.click('preview'); h.choose('nutrition');
  h.state.plan = () => next.promise; const second = h.click('preview'); old.reject(Error('old')); await first;
  assert.equal(h.button('preview').disabled, true); next.resolve(exportPlan(['training','nutrition'])); await second;
  assert.match(h.node('results').innerHTML, /synthetic-nutrition/);
});
test('duplicate pending clicks do not duplicate callbacks; empty selection cannot preview', async () => {
  const a = deferred(), p = deferred(), h = harness({read:() => a.promise, plan:() => p.promise});
  await h.click('refresh'); await h.click('preview'); assert.equal(h.calls.access, 1); assert.equal(h.calls.previews.length, 0);
  h.choose('training'); const pending = h.click('preview'); await h.click('preview'); assert.equal(h.calls.previews.length, 1);
  a.resolve(projection()); p.resolve(exportPlan(['training'])); await pending; await settle();
});
test('destroy removes only its own root, detaches handlers and ignores late completion', async () => {
  const a = deferred(), p = deferred(), h = harness({read:() => a.promise, plan:() => p.promise});
  const sibling = new Node(); h.host.appendChild(sibling); h.choose('training'); const pending = h.click('preview');
  h.handle.destroy(); h.handle.destroy(); const text = h.node('access').textContent;
  a.resolve(projection({tier:'pro'})); p.reject(Error('late')); await pending; await settle();
  assert.deepEqual(h.host.nodes, [sibling]); assert.equal(h.node('access').textContent, text);
  assert.equal(h.button('refresh').listeners.size, 0); assert.equal(h.root.listeners.size, 0);
});
test('detached root never adopts a result', async () => {
  const a = deferred(), h = harness({read:() => a.promise}); h.root.isConnected = false;
  a.resolve(projection({tier:'pro'})); await settle(); assert.match(h.node('access').textContent, /UNKNOWN/);
});
for (const context of [null, {}, {...initialContext(), session:null}, {...initialContext(), version:undefined}, () => { throw Error('no session'); }])
  test('missing or invalid context dispatches nothing', async () => {
    const h = harness({context}); await settle(); h.choose('training'); await h.click('refresh'); await h.click('preview');
    assert.deepEqual(h.calls, {access:0, previews:[]}); assert.equal(h.button('refresh').disabled, true);
  });
test('logout before a click clears old metadata and selection without dispatching', async () => {
  const h = harness(); await settle(); h.choose('training'); await h.click('preview'); h.state.context = null; await h.click('preview');
  assert.equal(h.node('results').innerHTML, ''); assert.equal(h.input('training').checked, false); assert.equal(h.calls.previews.length, 1);
});
test('callback mutation of its selection cannot alter guarded selection', async () => {
  const h = harness({plan:async selection => { selection.push('nutrition'); return exportPlan(selection); }}); await settle();
  h.choose('training'); await h.click('preview'); assert.equal(h.input('training').checked, true); assert.equal(h.input('nutrition').checked, false);
  assert.equal(h.node('results').innerHTML, ''); assert.match(h.node('feedback').textContent, /kon niet/);
});
for (const mutate of [p => { p.subject = 'synthetic-other'; }, p => { p.download_available = true; },
  p => { p.execution_allowed = true; }, p => { p.deletion.execution_allowed = true; }, p => { p.resources[0].content = 'PRIVATE'; },
  p => { p.resources[0].id = '<img src=x onerror=alert(1)>'; }, p => { p.resources[0].count = null; },
  p => { p.resources[0].snapshot_sha256 = 'SECRET'; }, p => { p.resources.push({...p.resources[0]}); },
  p => { p.resources[0].category = 'chat'; }, p => { p.missing = ['nutrition']; }, p => { p.categories = ['nutrition']; },
  p => { p.status = 'complete'; }, p => { p.synthetic_only = false; }])
  test('malformed or unsafe preview is withheld, retaining selection: ' + mutate.toString(), async () => {
    const p = exportPlan(['training']); mutate(p); const h = harness({plan:async () => p}); await settle();
    h.choose('training'); await h.click('preview'); assert.equal(h.node('results').innerHTML, '');
    assert.match(h.node('feedback').textContent, /kon niet/); assert.equal(h.input('training').checked, true);
  });
for (const mutate of [p => { p.binding.actor = 'synthetic-other'; }, p => { p.binding.workspace = 'synthetic-other'; },
  p => { p.status = 'granted'; }, p => { p.tier = 'admin'; }, p => { p.server_authorized = true; },
  p => { p.projection.policy.tier = 'free'; }, p => { p.synthetic_only = false; }])
  test('mismatched access projection remains UNKNOWN: ' + mutate.toString(), async () => {
    const p = structuredClone(projection({tier:'pro'})); mutate(p); const h = harness({read:async () => p}); await settle();
    assert.match(h.node('access').textContent, /UNKNOWN/); assert.match(h.node('accessHelp').textContent, /kon niet/);
  });
for (const [language, lang, heading, blocked, preview] of [[0,'nl','Accountgereedschap','Verwijderen is geblokkeerd','Metadata-overzicht gereed'],
  [1,'en','Account tools','Deletion is blocked','Metadata preview ready'], [2,'de','Kontowerkzeuge','Die Löschung ist gesperrt','Metadatenübersicht bereit']])
  test('locale ' + lang + ' covers headings, categories, feedback and deletion', async () => {
    const h = harness({language}); await settle(); h.choose('training'); await h.click('preview');
    assert.equal(h.root.lang, lang); assert.equal(h.root.querySelector('[data-copy="title"]').textContent, heading);
    assert.match(h.root.querySelector('[data-copy="deletionHelp"]').textContent, new RegExp(blocked));
    assert.match(h.node('feedback').textContent, new RegExp(preview));
    for (const c of categories) assert.ok(h.root.querySelector(`[data-copy="${c}"]`).textContent);
    assert.equal(h.root.querySelectorAll('[data-account-tools-action]').length, 2);
  });
test('native controls stay mounted through async renders, preserving browser focus targets', async () => {
  const h = harness(), input = h.input('training'), button = h.button('preview'); await settle();
  h.choose('training'); await h.click('preview'); await h.click('refresh');
  assert.equal(h.input('training'), input); assert.equal(h.button('preview'), button);
  assert.match(h.root.innerHTML, /<fieldset><legend/); assert.match(h.root.innerHTML, /<label><input type="checkbox"/);
  assert.match(h.root.innerHTML, /role="status" aria-live="polite" aria-atomic="true"/);
  assert.doesNotMatch(h.root.innerHTML, /tabindex|href=|download=|type="submit"/);
  assert.doesNotMatch(h.root.innerHTML, /data-action=/);
  assert.match(h.root.querySelector('[data-copy="scope"]').textContent, /geen volledige account-export/);
});
test('CSS is scoped, wraps metadata, inherits theme and provides mobile/focus styles', () => {
  const css = fs.readFileSync(__dirname + '/account_tools_ui.css', 'utf8');
  assert.match(css, /var\(--fg/); assert.match(css, /var\(--surface/); assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /max-width:480px/); assert.match(css, /:focus-visible/); assert.match(css, /forced-colors:active/);
  assert.doesNotMatch(css, /animation:|transition:|@import/);
});
