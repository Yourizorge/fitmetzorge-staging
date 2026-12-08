'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {hash} = require('../domain.cjs');
const {createModel} = require('../meal_moment_preview.cjs');
const {project, sourceDigest} = require('./projection.cjs');
const {fixture, fromViews, NOW} = require('./fixtures.cjs');
const copy = structuredClone;
const read = f => project(f.snapshot, f.current);
const freshBinding = f => { f.current.source.digest = sourceDigest(f.snapshot); return f; };
const pointer = (obj, path) => path.slice(1).split('/').reduce((value, key) => value[key], obj);
function denied(f, reason) {
  const out = read(f);
  assert.equal(out.status, 'unavailable');
  if (reason) assert.equal(out.reason, reason);
  assert.deepEqual(out.facts, []);
  assert.equal(out.sources, null);
  assert.equal(out.server_proof, 'pending');
  return out;
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}

test('real existing minimal trainer fixture yields exact planned facts and source pointers', () => {
  const f = fixture(), out = read(f);
  assert.equal(out.status, 'available');
  assert.equal(out.read_only, true);
  assert.equal(out.synthetic_only, true);
  assert.equal(out.server_proof, 'pending');
  assert.equal(out.facts.length, 67); // version + six proposal fields + 2 x 6 x 5 set fields
  for (const fact of out.facts) {
    assert.deepEqual(fact.value, pointer(f.snapshot.view, fact.source.pointer));
    assert.equal(fact.source.workspace, f.current.workspace);
    assert.equal(fact.source.revision, f.current.source.revision);
    assert.equal(fact.source.digest, f.current.source.digest);
  }
  assert.equal(out.sources.active.pointer, '/state/active');
  assert.equal(out.sources.proposal.pointer, '/state/review');
  assert.deepEqual(out.sources.relation, f.snapshot.relation);
  assert.deepEqual(out.sources.consent, f.snapshot.consent);
  assert.ok(out.lines.some(s => s.includes('Gepland gewicht: 55 kg')));
});

for (const [name, mutate, reason] of [
  ['wrong trainer', f => { f.current.actor = fixture('coach1', 'trainee1').current.actor; }, 'identity_mismatch'],
  ['browser role alone', f => { f.current = undefined; }, 'trusted_context_required'],
  ['member role spoof', f => { f.snapshot.view.role = 'member'; }, 'source_invalid'],
  ['non synthetic context', f => { f.current.synthetic_only = false; }, 'trusted_context_required'],
  ['claimed server proof', f => { f.current.server_proof = 'verified'; }, 'trusted_context_required'],
  ['non synthetic snapshot', f => { f.snapshot.synthetic_only = false; }, 'source_invalid'],
  ['revoked relation', f => { f.current.relation.status = 'revoked'; }, 'relation_unavailable'],
  ['revoked consent', f => { f.current.consent.status = 'revoked'; }, 'consent_unavailable'],
  ['wrong consent scope', f => { f.current.consent.scope = 'health'; }, 'consent_unavailable'],
  ['missing consent', f => { delete f.current.consent; }, 'consent_unavailable'],
  ['relation version changed', f => { f.current.relation.version++; }, 'access_version_mismatch'],
  ['consent version changed', f => { f.current.consent.version++; }, 'access_version_mismatch'],
  ['foreign snapshot member', f => { f.snapshot.member = fixture('coach1', 'trainee1').snapshot.member; }, 'identity_mismatch'],
  ['foreign consent member', f => { f.current.consent.member = fixture('coach1', 'trainee1').snapshot.member; }, 'identity_mismatch'],
  ['foreign relation workspace', f => { f.current.relation.workspace = fixture('coach1', 'trainee1').current.workspace; }, 'identity_mismatch'],
  ['foreign source member', f => { f.current.source.member = fixture('coach1', 'trainee1').snapshot.member; }, 'identity_mismatch'],
  ['foreign proposal content', f => { f.snapshot.view.state.review.target.cadence.at = '20:00'; }, 'stale_source'],
  ['foreign physical plan graft', f => { for (const t of [f.snapshot.view.state.active.training, f.snapshot.view.state.review.target.training]) t.exercises[0].sets[0].load.value = 99; }, 'stale_source'],
  ['stale workspace revision', f => { f.current.source.revision++; }, 'stale_source'],
  ['stale active plan version', f => { f.current.source.plan_version++; }, 'stale_source'],
  ['stale proposal base', f => { f.snapshot.view.state.review.base++; }, 'source_invalid'],
  ['stale approval bit', f => { f.snapshot.view.state.review.member = true; }, 'stale_source'],
  ['stale content digest', f => { f.current.source.digest = '0'.repeat(64); }, 'stale_source'],
  ['expired source', f => { f.current.source.expires = NOW; }, 'stale_source'],
  ['expired relation', f => { f.current.relation.expires = NOW; }, 'relation_unavailable'],
  ['expired consent', f => { f.current.consent.expires = NOW; }, 'consent_unavailable'],
  ['future source', f => { f.current.source.valid_from = NOW + 1; }, 'stale_source'],
  ['future relation', f => { f.current.relation.valid_from = NOW + 1; }, 'relation_unavailable'],
  ['future consent', f => { f.current.consent.valid_from = NOW + 1; }, 'consent_unavailable'],
  ['missing evaluated time', f => { delete f.current.evaluated_at; }, 'trusted_context_required'],
  ['unknown review', f => { delete f.snapshot.view.state.review; }, 'source_invalid'],
  ['unknown approval', f => { f.snapshot.view.state.review.member = null; }, 'source_invalid'],
  ['trainer approval without member', f => { f.snapshot.view.state.review.trainer = true; }, 'source_invalid'],
  ['Route B', f => { f.snapshot.view.state.route = 'B'; }, 'source_invalid'],
  ['registration12 view', f => { f.snapshot.view.capabilities.registration12 = true; }, 'source_invalid'],
  ['full day21 view', f => { f.snapshot.view.capabilities.full_day21 = true; }, 'source_invalid']
]) test(name + ' fails closed without retaining facts', () => { const f = fixture(); mutate(f); denied(f, reason); });

test('two individually permitted trainer/member pairs cannot be mixed', () => {
  const a = fixture(), b = fixture('coach1', 'trainee1');
  assert.equal(read(a).status, 'available'); assert.equal(read(b).status, 'available');
  denied({snapshot: a.snapshot, current: b.current}, 'identity_mismatch');
  denied({snapshot: b.snapshot, current: a.current}, 'identity_mismatch');
});

test('inclusive start, exclusive end use only injected time', () => {
  const f = fixture();
  for (const part of ['relation', 'consent', 'source']) f.current[part].valid_from = NOW;
  assert.equal(read(f).status, 'available');
  f.current.evaluated_at = NOW + 1000;
  denied(f, 'relation_unavailable');
});

test('null remains missing while zero load, reps and RIR remain factual zero', () => {
  const f = fixture();
  for (const t of [f.snapshot.view.state.active.training, f.snapshot.view.state.review.target.training]) {
    Object.assign(t.exercises[0].sets[0], {load: {value: 0, unit: 'kg'}, reps: {min: 0, max: 0}, rir: 0, rpe: null});
  }
  const out = read(freshBinding(f));
  assert.equal(out.status, 'available');
  for (const field of ['load', 'repsMin', 'repsMax', 'rir']) assert.equal(out.facts.find(x => x.key === `active.0.0.${field}`).value, 0);
  assert.equal(out.facts.find(x => x.key === 'active.0.0.rpe').value, null);
  assert.ok(out.lines.some(x => x.endsWith('Gepland gewicht: 0 kg')));
  assert.ok(out.lines.some(x => x.endsWith('Geplande RPE: Niet vastgelegd')));
  assert.ok(!out.lines.join('\n').includes('daadwerkelijk'));
});

for (const value of [undefined, NaN, Infinity, '0', false, {}, -1]) test(`invalid numeric value ${String(value)} is never defaulted to zero`, () => {
  const f = fixture(); f.snapshot.view.state.active.training.exercises[0].sets[0].load.value = value;
  denied(f, 'source_invalid');
});

test('private fields at every source level are excluded, including from the digest', () => {
  const f = fixture(), before = read(f), expectedDigest = sourceDigest(f.snapshot);
  const privateData = {privatechat: 'SECRET_CHAT', medical: 'SECRET_HEALTH', media: 'SECRET_MEDIA', email: 'SECRET_EMAIL', name: 'SECRET_NAME', notes: 'SECRET_NOTES', nutrition: 'SECRET_NUTRITION', records: [{actual: 999}], sourceHash: 'SECRET_SOURCE', labels: {nl: 'SECRET_LABEL'}};
  for (const item of [f.snapshot, f.snapshot.view, f.snapshot.view.state, f.snapshot.view.state.active, f.snapshot.view.state.review, f.snapshot.view.state.review.target,
    f.snapshot.view.state.active.training, f.snapshot.view.state.review.target.training,
    f.snapshot.view.state.active.training.exercises[0], f.snapshot.view.state.review.target.training.exercises[0],
    f.snapshot.view.state.active.training.exercises[0].sets[0], f.snapshot.view.state.review.target.training.exercises[0].sets[0],
    f.snapshot.view.state.active.training.exercises[0].sets[0].load, f.snapshot.view.state.review.target.training.exercises[0].sets[0].load,
    f.current.relation, f.current.consent, f.current.source]) Object.assign(item, copy(privateData));
  assert.equal(sourceDigest(f.snapshot), expectedDigest);
  assert.deepEqual(read(f), before);
  assert.ok(!JSON.stringify(read(f)).includes('SECRET'));
});

test('no free text is accepted through known proposal fields', () => {
  for (const field of ['kind', 'base', 'member', 'trainer']) {
    const f = fixture(); f.snapshot.view.state.review[field] = 'SECRET_PRIVATE';
    assert.ok(!JSON.stringify(denied(f)).includes('SECRET_PRIVATE'));
  }
  const f = fixture(); f.snapshot.view.state.review.target.cadence.at = '<img src=x>';
  denied(f, 'source_invalid');
});

test('read-only projection is deterministic and does not mutate or retain input references', () => {
  const f = freeze(fixture()), before = hash(f), a = read(f), b = read(f);
  assert.deepEqual(a, b); assert.equal(hash(f), before);
  a.facts[0].value = 999; a.sources.relation.version = 999;
  assert.deepEqual(read(f), b); assert.equal(hash(f), before);
  const revoked = copy(f); revoked.current.consent.status = 'revoked';
  denied(revoked, 'consent_unavailable');
});

test('NL/EN/DE deterministic text shares identical facts, sources and existing stage semantics', () => {
  const f = fixture(), outputs = ['nl', 'en', 'de'].map(lang => project(f.snapshot, f.current, lang));
  assert.deepEqual(outputs.map(x => x.lines[0]), ['Voorsteldetails met bron', 'Proposal details with source', 'Vorschlagsdetails mit Quelle']);
  for (const out of outputs) { assert.deepEqual(out.facts, outputs[0].facts); assert.deepEqual(out.sources, outputs[0].sources); }
  assert.ok(outputs[1].lines.some(x => x.endsWith('Planned RPE: Not recorded')));
  assert.ok(outputs[2].lines.some(x => x.endsWith('Geplante RPE: Nicht erfasst')));
  assert.deepEqual(project(f.snapshot, f.current, 'unknown'), outputs[0]);
});

test('existing pure Route A confirm/approve/separate apply yields new views, stale reads close', () => {
  const m = createModel('cohesion'); let request = 1;
  const next = () => fromViews(m.view('trainer'), m.view('routea'));
  const act = (who, action, data = {}) => { const v = m.view(who); m.execute(who, {workspace: v.workspace, version: v.version, request_id: `25000000-0000-4000-8000-${String(request++).padStart(12, '0')}`, request: {action, data}}); };
  const before = next(), originalPlan = hash(m.view('routea').state.active);
  assert.equal(read(before).status, 'available');
  act('routea', 'confirm'); const confirmed = next();
  assert.equal(read(confirmed).facts.find(f => f.key === 'proposal.member').value, true);
  assert.equal(read(confirmed).facts.find(f => f.key === 'proposal.trainer').value, false);
  denied({snapshot: before.snapshot, current: confirmed.current}, 'stale_source');
  act('trainer', 'approve'); const approved = next();
  assert.equal(read(approved).facts.find(f => f.key === 'proposal.trainer').value, true);
  assert.equal(hash(m.view('routea').state.active), originalPlan);
  act('routea', 'apply'); const applied = next(), out = read(applied);
  assert.equal(out.status, 'empty'); assert.equal(out.reason, 'no_proposal');
  assert.equal(out.sources.proposal, null); assert.equal(out.facts.length, 1);
  denied({snapshot: approved.snapshot, current: applied.current}, 'stale_source');
  act('routea', 'edit', {domain: 'time', value: '20:00'});
  assert.equal(read(next()).facts.find(f => f.key === 'proposal.kind').value, 'time');
  act('routea', 'confirm'); act('trainer', 'approve'); act('routea', 'apply');
  act('routea', 'restore', {version: applied.snapshot.view.state.active.version});
  const restore = next(); assert.equal(read(restore).facts.find(f => f.key === 'proposal.kind').value, 'restore');
  act('routea', 'reject'); assert.equal(read(next()).status, 'empty');
});
