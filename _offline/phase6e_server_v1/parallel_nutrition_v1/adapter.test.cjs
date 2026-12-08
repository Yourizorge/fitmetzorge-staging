'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const A = require('./adapter.cjs');
const F = require('./fixtures.cjs');
const D = require('../domain.cjs');
const N = require('../../../nutrition-rules-demo/model.js');
const copy = structuredClone;
const baseRequest = c => {
  const b = A.bind(c); assert.equal(b.ok, true, JSON.stringify(b));
  return {actor:c.view.actor, workspace:c.view.workspace, session:c.session, binding:b.binding};
};
const query = (c, mode = 'search', q = '', extras = {}) =>
  ({...baseRequest(c), mode, query:q, limit:20, offset:0, ...extras});
const edit = (c, extras = {}) => ({...baseRequest(c), selection:{meal:0, item:0, food:'potato', foodVersion:1, grams:200, ...extras}});
function rejectUnchanged(c, operation, reason) {
  const before = copy(c), result = operation();
  assert.equal(result.ok, false, JSON.stringify(result));
  assert.equal(result.reason, reason);
  assert.deepEqual(result.items, []);
  assert.equal(Object.hasOwn(result, 'binding'), false);
  assert.equal(Object.hasOwn(result, 'request'), false);
  assert.deepEqual(c, before);
}
function reviseIntake(c, patch) {
  const s = c.view.state, f = s.pair.nutrition.fixture;
  for (const [k,v] of Object.entries(patch)) f.intake[k] = {status:'known', value:v};
  s.active.nutrition = N.build(f.intake, f.catalog, s.clock);
}
test('all discovery modes preserve complete input; values come exactly from frozen sources', () => {
  const c = F.context(), before = copy(c);
  for (const mode of ['search','barcode','recent','favorites']) {
    const result = A.read(c, query(c, mode, mode === 'barcode' ? '00000024' : ''));
    assert.equal(result.ok, true, JSON.stringify(result));
    for (const row of result.items) {
      const f = c.view.state.pair.nutrition.fixture.catalog.foods.find(f => f.id === row.food);
      assert.deepEqual(row.per100, f.nutrients);
      assert.deepEqual(row.allergens, f.allergens);
      assert.deepEqual(row.mayContain, f.mayContain);
      assert.deepEqual(row.bounds, c.view.state.pair.nutrition.fixture.catalog.rules[0].portions[f.category]);
      assert.equal(Object.hasOwn(row, 'grams'), false);
    }
  }
  assert.deepEqual(c, before);
});
for (const [q, id] of [['  RIJST  ','rice'], ['ＰＯＴＡＴＯ','potato'], ['Kartoffel','potato'], ['groundnut','peanut'], ['Oel','oil']]) {
  test('search existing names/aliases: ' + q, () => {
    const c = F.context();
    assert.equal(A.read(c, query(c, 'search', q)).items[0].food, id);
  });
}
test('pagination is bounded and deterministic; empty is explicit', () => {
  const c = F.context(); let offset = 0, ids = [];
  do {
    const r = A.read(c, query(c, 'search', '', {limit:3, offset}));
    assert.equal(r.ok, true); assert.ok(r.items.length <= 3);
    ids.push(...r.items.map(x => x.food)); offset = r.nextOffset;
  } while (offset !== null);
  assert.equal(ids.length, 8); assert.equal(new Set(ids).size, 8);
  assert.deepEqual(ids, [...ids].sort());
  const empty = A.read(c, query(c, 'search', 'not-a-food'));
  assert.equal(empty.reason, 'empty'); assert.equal(empty.total, 0);
});
test('EAN/UPC/GTIN checksum and padding match existing Phase4 helper for valid digit input', () => {
  const file = fs.readFileSync(path.join(__dirname, '../../../assets/phase4-nutrition-slice3.js'), 'utf8');
  const body = file.slice(file.indexOf('  function normalizeGtin14(value)'), file.indexOf('  function scannerStatusMessage()'));
  const legacy = vm.runInNewContext(body + '\nnormalizeGtin14');
  for (const code of ['00000017','000000000017','0000000000017','00000000000017','00000024','00000025'])
    assert.equal(A.normalizeBarcode(code), legacy(code));
});
for (const code of ['00000024','000000000024','0000000000024','00000000000024']) {
  test('exact code maps only explicitly declared synthetic potato: '+code, () => {
    const c = F.context(), result = A.read(c, query(c, 'barcode', code));
    assert.equal(result.ok, true); assert.deepEqual(result.items.map(x => x.food), ['potato']);
  });
}
for (const code of ['00000025','0000002','potato','code00000024','0000-0024',24,'',null]) {
  test('malformed barcode is never coerced: '+code, () => {
    const c = F.context(), r = query(c, 'barcode', ''); r.query = code;
    rejectUnchanged(c, () => A.read(c, r), typeof code === 'string' ? 'barcode_invalid' : 'payload');
  });
}
test('unknown exact barcode does not fall back to search or manufacture nutrition', () => {
  const c = F.context(); rejectUnchanged(c, () => A.read(c, query(c, 'barcode', '00000031')), 'barcode_unknown');
});
test('missing barcode/recent source differs from empty; no planned foods become recent', () => {
  for (const mode of ['barcode','recent']) {
    const c = F.context(), key = mode === 'barcode' ? 'barcodes' : 'recent';
    c.source[key] = null;
    rejectUnchanged(c, () => A.read(c, query(c, mode, mode === 'barcode' ? '00000024' : '')), 'source_missing');
    c.source[key] = [];
    const r = A.read(c, query(c, mode, mode === 'barcode' ? '00000024' : ''));
    assert.equal(r.reason, mode === 'barcode' ? 'barcode_unknown' : 'empty');
  }
});
test('recent products use explicit observed time, deduplicate identity and retain snapshots', () => {
  const c = F.context(), before = copy(c);
  assert.deepEqual(A.read(c, query(c, 'recent')).items.map(x => x.food), ['beans','rice']);
  assert.deepEqual(c, before);
});
test('favorites use current intake aliases and preserve their source order', () => {
  const c = F.context(); reviseIntake(c, {favorites:['bonen','rijst']});
  assert.deepEqual(A.read(c, query(c, 'favorites')).items.map(x => x.food), ['beans','rice']);
});
test('allergy, may-contain, exclusions and rule exclusions reuse the frozen filter', () => {
  const c = F.context(), f = c.view.state.pair.nutrition.fixture;
  f.catalog.foods.find(x => x.id === 'tofu').mayContain = ['peanut'];
  f.catalog.rules[0].excludedProducts = ['potato'];
  reviseIntake(c, {allergies:['peanut'], excluded:['lentils']});
  c.source.catalogHash = D.hash(f.catalog);
  c.source.recent.push({food:'peanut', foodVersion:1, at:c.source.at});
  c.source.barcodes.push({barcode:'00000031', food:'peanut', foodVersion:1});
  const ids = A.read(c, query(c)).items.map(x => x.food);
  for (const id of ['peanut','tofu','potato','lentils']) assert.ok(!ids.includes(id));
  assert.deepEqual(A.read(c, query(c, 'recent')).items.map(x => x.food), ['beans','rice']);
  rejectUnchanged(c, () => A.read(c, query(c, 'barcode', '00000031')), 'excluded');
});
for (const [name, change, reason] of [
  ['source missing', c => {c.source = null;}, 'source_missing'],
  ['wrong source actor', c => {c.source.actor = 'other';}, 'actor'],
  ['wrong source workspace', c => {c.source.workspace = 'other';}, 'actor'],
  ['wrong synthetic person', c => {c.source.person = 'other';}, 'actor'],
  ['unversioned source', c => {delete c.source.version;}, 'source_invalid'],
  ['wrong catalog version', c => {c.source.catalogVersion++;}, 'source_conflict'],
  ['wrong content digest', c => {c.source.catalogHash = 'wrong';}, 'source_conflict'],
  ['expired sidecar', c => {c.source.expires = c.view.state.clock;}, 'expired'],
  ['future sidecar', c => {c.source.at = c.view.state.clock+1;}, 'expired'],
  ['expired pair', c => {c.view.state.pair.nutrition.expires = c.view.state.clock;}, 'expired'],
  ['unknown recent', c => {c.source.recent[0].food = 'unknown';}, 'source_conflict'],
  ['stale recent', c => {c.source.recent[0].foodVersion = 2;}, 'source_conflict'],
  ['stale barcode', c => {c.source.barcodes[0].foodVersion = 2;}, 'source_conflict'],
  ['ambiguous normalized barcode', c => {c.source.barcodes.push({barcode:'00000000000024', food:'rice', foodVersion:1});}, 'source_conflict'],
  ['future recent', c => {c.source.recent[0].at = c.source.at+1;}, 'source_invalid'],
  ['missing allergy state', c => {c.view.state.pair.nutrition.fixture.intake.allergies = {status:'missing',value:null};}, 'source_invalid'],
  ['favorite allergy conflict', c => {const i = c.view.state.pair.nutrition.fixture.intake; i.allergies={status:'known',value:['peanut']}; i.favorites={status:'known',value:['groundnut']};}, 'source_invalid'],
  ['missing nutrients', c => {delete c.view.state.pair.nutrition.fixture.catalog.foods[0].nutrients.energy;}, 'source_invalid'],
  ['alias conflict', c => {c.view.state.pair.nutrition.fixture.catalog.foods[0].aliases.push('potato');}, 'source_invalid'],
  ['withdrawn consent', c => {c.view.state.consent = false;}, 'blocked'],
  ['medical latch', c => {c.view.state.healthLatch = true;}, 'blocked'],
  ['consent expired', c => {c.view.state.consentExpires = c.view.state.clock;}, 'expired'],
  ['route A', c => {c.view.state.route = 'A';}, 'scope'],
  ['trainer', c => {c.view.role = 'trainer';}, 'scope'],
  ['real source', c => {c.view.state.synthetic_only = false;}, 'scope'],
  ['hosted envelope', c => {c.view.hosted = true;}, 'scope'],
  ['durable envelope', c => {c.view.durable = true;}, 'scope']
]) test('reject '+name+' without mutation or result leakage', () => {
  const c = F.context(), r = query(c); change(c);
  rejectUnchanged(c, () => A.read(c, r), reason);
});
for (const key of ['actor','workspace','session']) test('request from other '+key+' gets no source data', () => {
  const c = F.context(), r = query(c); r[key] = 'other';
  rejectUnchanged(c, () => A.read(c, r), 'actor');
  const e = edit(c); e[key] = 'other'; rejectUnchanged(c, () => A.prepareEdit(c, e), 'actor');
});
for (const [name, change] of [
  ['revision', c => {c.view.state.revision++; c.view.version++;}],
  ['source version', c => {c.source.version++;}],
  ['source content same version', c => {c.source.recent.reverse();}],
  ['plan approvals', c => {c.view.state.member = true;}],
  ['clock', c => {c.view.state.clock++;}],
  ['session', c => {c.session = 'syn-new-session';}]
]) test('stale result binding after '+name, () => {
  const c = F.context(), r = query(c), e = edit(c); change(c);
  if (name === 'session') {r.session = c.session; e.session = c.session;}
  rejectUnchanged(c, () => A.read(c, r), 'stale');
  rejectUnchanged(c, () => A.prepareEdit(c, e), 'stale');
});
for (const extras of [{limit:0},{limit:21},{offset:-1},{offset:0.5},{query:'a'.repeat(161)},{mode:'copy_day'},{extra:'unknown'}]) {
  test('bounded request '+JSON.stringify(extras), () => {
    const c = F.context(); rejectUnchanged(c, () => A.read(c, query(c, 'search', '', extras)), 'payload');
  });
}
test('returned source values are detached; zero stays zero', () => {
  const c = F.context(), before = copy(c), r = A.read(c, query(c, 'barcode', '00000024'));
  assert.equal(r.items[0].per100.fat, 0);
  r.items[0].per100.fat = 999; r.items[0].bounds.min = 999;
  assert.deepEqual(c, before);
});
test('selection prepares existing candidate API without applying or logging', () => {
  const c = F.context(), before = copy(c), r = A.prepareEdit(c, edit(c));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.request, {action:'edit',data:{domain:'nutrition_item',value:{meal:0,item:0,food:'potato',foodVersion:1,grams:200}}});
  assert.deepEqual(c, before);
  const next = D.transition(c.view.state, r.request, 'member');
  for (const field of ['active','history','records','recordHistory','closed','dayClose']) assert.deepEqual(next[field], before.view.state[field]);
  assert.equal(next.review.target.nutrition.meals[0].items[0].food, 'potato');
  assert.equal(next.review.target.nutrition.total.energy, 1625000);
  assert.equal(next.review.member, false); assert.equal(next.review.trainer, false);
});
for (const [name, change, reason] of [
  ['missing grams',{grams:null},'payload'], ['empty grams',{grams:''},'payload'],
  ['zero grams',{grams:0},'payload'], ['portion step',{grams:201},'blocked'],
  ['whole plan bounds',{food:'rice',grams:400},'blocked'],
  ['wrong version',{foodVersion:2},'source_conflict'],
  ['unknown product',{food:'unknown'},'source_conflict'],
  ['wrong category',{food:'oil'},'excluded'], ['negative index',{item:-1},'payload']
]) test('selection refuses '+name+' with full preservation', () => {
  const c = F.context(); rejectUnchanged(c, () => A.prepareEdit(c, edit(c, change)), reason);
});
test('NL/EN/DE reason labels', () => {
  for (const l of ['nl','en','de']) {
    const c = F.context(); c.view.state.preferences.language = l;
    const r = A.read(c, query(c, 'barcode', '00000031'));
    assert.equal(r.label, A.label('barcode_unknown', l)); assert.ok(r.label.length > 10);
    assert.ok(A.label('copy_policy_blocked', l).length > 10);
  }
  assert.equal(new Set(['nl','en','de'].map(l => A.label('stale', l))).size, 3);
});
test('all public operations accept deeply frozen source state', () => {
  const c = F.context(), r = query(c), e = edit(c);
  const freeze = x => {if (x && typeof x === 'object') {Object.values(x).forEach(freeze); Object.freeze(x);} return x;};
  freeze(c); freeze(r); freeze(e);
  assert.equal(A.read(c,r).ok,true); assert.equal(A.prepareEdit(c,e).ok,true);
});
test('JSON wire and in-memory candidate bindings agree despite optional undefined projection fields', () => {
  const c = F.context(); c.view.optionalProjection = undefined;
  assert.equal(A.bind(c).binding,A.bind(JSON.parse(JSON.stringify(c))).binding);
});
test('oversized explicit reference source is rejected, never silently truncated', () => {
  const c = F.context(), r = query(c);
  c.source.recent = Array.from({length:65}, () => copy(c.source.recent[0]));
  rejectUnchanged(c, () => A.read(c,r), 'source_invalid');
});
