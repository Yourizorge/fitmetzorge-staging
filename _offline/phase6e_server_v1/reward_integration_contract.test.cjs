'use strict';
// Independent contract tests against the actual synthetic model and sidecar.
// No HTTP/Auth/PG, real accounts, browser, clock mutation, or entitlement grants.
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {createModel} = require('./meal_moment_preview.cjs');
const {create} = require('./product_rewards.cjs');
const Reminder = require('./reminder_policy.cjs');
const T = Date.parse('2026-03-28T12:00:00Z');
const emptyCounts = {meals:0, own_workouts:0, workouts:0, checkins:0};

function fixture(time = T) {
  const model = createModel('cohesion');
  const accounts = ['member', 'member2', 'trainer', 'routea', 'coach1', 'trainee1', 'blocked'];
  // Initialize ordinary fixture views before comparing read/write boundaries.
  for (const account of accounts) model.views(account);
  const clock = {time};
  const rewards = create(model, {now:() => clock.time});
  const view = (account = 'member', workout = false) => model.views(account).find(v => !!v.capabilities.journey12 === workout);
  const body = (operation, input = {}, account = 'member', workout = false) => {
    const v = view(account, workout);
    return {workspace:v.workspace, version:v.version, operation, input};
  };
  const perform = (operation, input = {}, account = 'member', workout = false) => rewards.perform(account, body(operation, input, account, workout));
  const read = (account = 'member', workout = false) => perform('rewards_read', {}, account, workout);
  const receipt = (requestId, account = 'member', workout = false) => perform('rewards_receipt', {requestId}, account, workout);
  const open = (requestId = randomUUID(), account = 'member', workout = false) => perform('rewards_open', {requestId}, account, workout);
  const zone = (account = 'member', workout = false, requestId = randomUUID()) => perform('rewards_zone', {zone:'Europe/Amsterdam', requestId}, account, workout);
  const snapshot = () => accounts.map(a => ({account:a, views:model.views(a)}));
  function execute(action, data = {}, account = 'member', workout = false) {
    const before = view(account, workout);
    const request = {workspace:before.workspace, version:before.version, request_id:randomUUID(), request:{action, data}};
    const ack = model.execute(account, request);
    const committed = snapshot();
    assert.doesNotThrow(() => rewards.after(account, before, request, ack), 'sidecar must not replace the committed acknowledgement');
    assert.deepEqual(snapshot(), committed, 'sidecar must not change any committed domain state');
    return {before, request, ack, committed};
  }
  function recovery(value, id, account = 'member') {
    const rows = view(account).state.recovery.rows;
    const row = id ? rows.find(r => r.id === id) : rows.at(-1);
    return execute('recovery', {id:row.id, version:row.version, value}, account);
  }
  return {model, rewards, clock, view, body, perform, read, receipt, open, zone, snapshot, execute, recovery};
}
const badge = (result, id) => result.badges.find(b => b.id === id);
const noGrants = result => {
  assert.equal(result.synthetic_only, true);
  assert.equal(result.external_actions_allowed, false);
  for (const key of ['grants', 'entitlements', 'accessSource', 'trial_creation_allowed']) assert.equal(Object.hasOwn(result, key), false);
};

test('existing fixture registrations and recovery values never seed counts or earned trophies', () => {
  const f = fixture(), before = f.snapshot();
  assert.ok(f.view('member', true).state.registrations.length > 0);
  assert.ok(f.view('routea').state.recovery.rows.some(r => r.value !== null));
  for (const account of ['member', 'routea', 'trainee1']) for (const workout of [false, true]) {
    const r = f.read(account, workout);
    assert.deepEqual(r.counts, emptyCounts); assert.deepEqual(r.earnedHistory, []);
    assert.ok(r.badges.every(b => b.earned === false && b.currentProgress === 0));
    assert.equal(r.streak.status, 'zone_missing'); noGrants(r);
  }
  assert.deepEqual(f.snapshot(), before);
});

test('reads do not record opens, select a timezone, seed events, or move the ledger clock', () => {
  const f = fixture(), domain = f.snapshot(), first = f.read();
  assert.equal(f.view().version, 0, 'version zero is a valid fixture binding');
  assert.deepEqual(f.read(), first);
  f.clock.time += 86400000; assert.deepEqual(f.read().counts, emptyCounts);
  f.clock.time = T; // A read must not have advanced stored lastNow.
  assert.deepEqual(f.read(), first);
  assert.equal(f.open().zone, null); assert.equal(f.read().streak.current, null);
  f.zone(); const opened = f.read();
  assert.equal(opened.streak.days.length, 1);
  f.clock.time += 86400000; assert.equal(f.read().streak.days.length, 1);
  f.clock.time = T; assert.deepEqual(f.read(), opened);
  assert.deepEqual(f.snapshot(), domain);
});

for (const [trainer, member] of [['trainer', 'routea'], ['coach1', 'trainee1']])
  test('linked trainer ' + trainer + ' cannot read or write member reward ledger', () => {
    const f = fixture(); f.zone(member); const before = f.read(member), domain = f.snapshot();
    assert.equal(f.view(trainer).workspace, f.view(member).workspace);
    assert.notEqual(f.view(trainer).actor, f.view(member).actor);
    for (const [operation, input] of [['rewards_read', {}], ['rewards_open', {requestId:'trainer-open'}],
      ['rewards_zone', {zone:'Europe/Amsterdam', requestId:'trainer-zone'}]]) {
      assert.throws(() => f.perform(operation, input, trainer), /reward_scope/);
      assert.throws(() => f.rewards.perform(trainer, f.body(operation, input, member)), /reward_scope/);
    }
    // The observer also ignores trainer views, rather than relabeling them member.
    assert.doesNotThrow(() => f.rewards.after(trainer, f.view(trainer), {}, {idempotent:false}));
    assert.deepEqual(f.read(member), before); assert.deepEqual(f.snapshot(), domain);
  });

test('unregistered, foreign workspace, stale version and forged identity/time fields are denied', () => {
  const f = fixture(), before = f.snapshot(), b = f.body('rewards_read');
  assert.throws(() => f.rewards.perform('unregistered', b), /login_required/);
  assert.throws(() => f.rewards.perform('member2', b), /reward_scope/);
  assert.throws(() => f.rewards.perform('member', {...b, version:b.version + 1}), /reward_scope/);
  for (const extra of [{actor:f.view('member2').actor}, {role:'member'}, {now:T}, {consent:true}])
    assert.throws(() => f.rewards.perform('member', {...b, ...extra}), /reward_payload/);
  for (const input of [{requestId:'x', actor:f.view().actor}, {requestId:'x', now:T}, {requestId:'x', date:'2026-03-28'}])
    assert.throws(() => f.perform('rewards_open', input), /reward_payload/);
  for (const operation of ['grant', 'reward_record', 'finish12']) assert.throws(() => f.perform(operation), /reward_scope/);
  assert.deepEqual(f.snapshot(), before); assert.deepEqual(f.read().counts, emptyCounts);
});

test('daily opens are actor-level across workspaces, replay IDs and distinct requests', () => {
  const f = fixture(), before = f.snapshot();
  const a = f.zone('member', false, 'first-open');
  assert.equal(a.streak.current, 1);
  assert.deepEqual(f.read('member', true), a);
  f.open('first-open', 'member', true); f.open('another-open', 'member', true); f.open('third-open');
  const r = f.read(); assert.equal(r.streak.days.length, 1); assert.equal(r.streak.current, 1);
  assert.equal(f.read('member2').streak.status, 'zone_missing');
  f.zone('member2'); assert.equal(f.read('member2').streak.days.length, 1);
  assert.notEqual(f.read().actor, f.read('member2').actor);
  assert.deepEqual(f.snapshot(), before); noGrants(r);
});

test('replaying yesterday request ID cannot manufacture a new day; fresh ID can', () => {
  const f = fixture(); f.zone('member', false, 'first-open');
  f.clock.time += 86400000;
  assert.equal(f.open('first-open', 'member', true).streak.days.length, 1);
  const next = f.open('next-open', 'member', true);
  assert.deepEqual(next.streak.days.map(d => d.date), ['2026-03-28', '2026-03-29']);
  assert.equal(next.streak.current, 2);
});

test('failed zone/open input is atomic and never changes the domain', () => {
  const f = fixture(), domain = f.snapshot(), initial = f.read();
  for (const zone of [null, '', 'Europe/Invalid'])
    assert.throws(() => f.perform('rewards_zone', {zone, requestId:'zone'}), /zone_invalid/);
  assert.throws(() => f.perform('rewards_zone', {zone:'Europe/Amsterdam', requestId:''}), /open_invalid/);
  assert.deepEqual(f.read(), initial);
  f.zone(); const bound = f.read();
  assert.throws(() => f.perform('rewards_zone', {zone:'UTC', requestId:'different-zone'}), /zone_immutable/);
  assert.deepEqual(f.read(), bound); assert.deepEqual(f.snapshot(), domain);
});

test('actual finish12 then after counts once; successful idempotent retry never counts twice', () => {
  const f = fixture();
  const tx = f.execute('finish12', {}, 'member', true);
  assert.equal(tx.ack.idempotent, false);
  const earned = f.read(); assert.equal(earned.counts.workouts, 1);
  assert.equal(badge(earned, 'workouts:1').earned, true);
  assert.equal(earned.earnedHistory.find(b => b.id === 'workouts:1').sources[0].id, tx.before.workspace);
  const firstReceipt = f.receipt(tx.request.request_id, 'member', true);
  assert.deepEqual(firstReceipt.badgeIds, ['workouts:1']);
  assert.equal(firstReceipt.actor, tx.before.actor); assert.equal(firstReceipt.workspace, tx.before.workspace);
  assert.equal(firstReceipt.version, tx.ack.version); assert.equal(firstReceipt.requestId, tx.request.request_id);
  const retry = f.model.execute('member', tx.request); assert.equal(retry.idempotent, true);
  f.clock.time += 1000;
  assert.doesNotThrow(() => f.rewards.after('member', tx.before, tx.request, retry));
  assert.deepEqual(f.read().counts, earned.counts); assert.deepEqual(f.read().earnedHistory, earned.earnedHistory);
  assert.deepEqual(f.receipt(tx.request.request_id, 'member', true), firstReceipt);
  assert.deepEqual(f.read('member', true), f.read()); assert.deepEqual(f.read('member2').counts, emptyCounts);
  noGrants(f.read());
});

test('workout reopen invalidates progress; corrected registration/refinish never creates another workout', () => {
  const f = fixture(); f.execute('finish12', {}, 'member', true);
  const history = f.read().earnedHistory;
  f.clock.time += 1000; f.execute('start12', {}, 'member', true);
  assert.equal(f.read().counts.workouts, 0);
  assert.equal(badge(f.read(), 'workouts:1').status, 'earned_source_changed');
  assert.equal(badge(f.read(), 'workouts:1').currentlySatisfied, false);
  const input = structuredClone(f.view('member', true).state.draft);
  input.sets[0].completed = true; input.sets[0].reps = 9; input.sets[0].rir = 0;
  input.sets[0].rpe = null; input.sets[0].load.value = 0;
  f.clock.time += 1000; f.execute('register12', {input}, 'member', true);
  assert.equal(f.read().counts.workouts, 0, 'registration alone is not a finish');
  f.clock.time += 1000; f.execute('finish12', {}, 'member', true);
  const result = f.read(); assert.equal(result.counts.workouts, 1);
  assert.equal(result.earnedHistory.length, history.length);
  assert.equal(result.earnedHistory[0].earnedAt, history[0].earnedAt);
  assert.equal(result.earnedHistory[0].sourceChanged, true);
  assert.equal(result.counts.own_workouts, 0);
});

test('failed execute and unchanged recovery acknowledgement never create reward events', () => {
  const f = fixture(); f.execute('finish12', {}, 'member', true); const before = f.read();
  assert.throws(() => f.execute('finish12', {}, 'member', true), /workout_not_started/);
  assert.deepEqual(f.read(), before);
  const row = f.view().state.recovery.rows.at(-1);
  const noOp = f.recovery(row.value, row.id);
  assert.equal(noOp.ack.version, noOp.before.version);
  assert.deepEqual(f.read(), before);
});

test('recovery row revisions correct one check-in; null invalidates without erasing earned history', () => {
  const f = fixture(); const tx = f.recovery(7);
  const id = tx.request.request.data.id, earned = f.read();
  assert.equal(earned.counts.checkins, 1);
  assert.equal(earned.earnedHistory.find(b => b.id === 'checkins:1').sources[0].id, tx.before.workspace + ':' + id);
  f.clock.time += 1000; f.recovery(8, id);
  assert.equal(f.read().counts.checkins, 1);
  assert.equal(badge(f.read(), 'checkins:1').sourceChanged, true);
  const beforeComplete = f.read(); f.execute('complete');
  assert.deepEqual(f.read(), beforeComplete, 'complete does not duplicate the saved row');
  f.clock.time += 1000; f.recovery(null, id);
  const removed = f.read(); assert.equal(removed.counts.checkins, 0);
  assert.equal(badge(removed, 'checkins:1').status, 'earned_source_changed');
  assert.equal(removed.earnedHistory[0].earnedAt, earned.earnedHistory[0].earnedAt);
  f.clock.time += 1000; f.recovery(7, id);
  assert.equal(f.read().counts.checkins, 1); assert.equal(f.read().earnedHistory.length, earned.earnedHistory.length);
  const other = f.view().state.recovery.rows.find(r => r.id !== id);
  assert.notEqual(other.value, null, 'the other row is existing fixture history');
  const value = other.metric === 'sleep' ? (other.value === 480 ? 481 : 480) : (other.value === 7 ? 8 : 7);
  f.clock.time += 1000; f.recovery(value, other.id);
  assert.equal(f.read().counts.checkins, 1, 'editing seeded history is not another registration'); assert.equal(f.read().counts.meals, 0);
});

test('replayed recovery receipt does not change progress after a correction', () => {
  const f = fixture(), first = f.recovery(7); f.clock.time += 1000;
  f.recovery(8, first.request.request.data.id); const corrected = f.read();
  const ack = f.model.execute('member', first.request); assert.equal(ack.idempotent, true);
  f.rewards.after('member', first.before, first.request, ack);
  assert.deepEqual(f.read(), corrected);
});

for (const readFirst of [false, true]) test('Route A seeded 450 to 451 correction earns nothing; first capture via ' + (readFirst ? 'read' : 'after'), () => {
  const f = fixture(), account = 'routea';
  const row = f.view(account).state.recovery.rows.find(r => r.id === 'syn19-sleep-0');
  assert.equal(row.value, 450);
  if (readFirst) assert.deepEqual(f.read(account).counts, emptyCounts);
  const corrected = f.recovery(451, row.id, account);
  assert.equal(corrected.ack.version, corrected.before.version + 1);
  assert.equal(f.view(account).state.recovery.rows.find(r => r.id === row.id).value, 451);
  assert.deepEqual(f.read(account).counts, emptyCounts);
  assert.deepEqual(f.read(account).earnedHistory, []);
  assert.deepEqual(f.receipt(corrected.request.request_id, account).badgeIds, []);
  const replay = f.model.execute(account, corrected.request); assert.equal(replay.idempotent, true);
  f.rewards.after(account, corrected.before, corrected.request, replay);
  assert.deepEqual(f.read(account).counts, emptyCounts);
});

for (const readFirst of [false, true]) test('seeded Route A first clear and resave permanently stay zero; first capture via ' + (readFirst ? 'read' : 'after'), () => {
  const f = fixture(), account = 'routea';
  const row = f.view(account).state.recovery.rows.find(r => r.value !== null);
  assert.ok(row, 'actual Route A fixture must contain a pre-seeded nonnull row');
  if (readFirst) assert.deepEqual(f.read(account).counts, emptyCounts);
  const cleared = f.recovery(null, row.id, account);
  assert.equal(cleared.ack.version, cleared.before.version + 1);
  assert.equal(f.view(account).state.recovery.rows.find(r => r.id === row.id).value, null);
  assert.deepEqual(f.read(account).counts, emptyCounts); assert.deepEqual(f.read(account).earnedHistory, []);
  assert.deepEqual(f.read(account, true).counts, emptyCounts);
  assert.deepEqual(f.receipt(cleared.request.request_id, account).badgeIds, []);
  f.clock.time += 1000;
  const saved = f.recovery(row.value, row.id, account);
  assert.deepEqual(f.read(account).counts, emptyCounts);
  assert.deepEqual(f.receipt(saved.request.request_id, account).badgeIds, []);
  assert.deepEqual(f.read(account).earnedHistory, []);
});

for (const readFirst of [false, true]) test('initially empty member row is a genuine first registration; first capture via ' + (readFirst ? 'read' : 'after'), () => {
  const f = fixture(), row = f.view().state.recovery.rows.find(r => r.value === null);
  assert.ok(row, 'real model must supply an initially empty row');
  if (readFirst) assert.deepEqual(f.read().counts, emptyCounts);
  const saved = f.recovery(7, row.id);
  assert.equal(saved.before.state.recovery.rows.find(r => r.id === row.id).value, null);
  assert.deepEqual(f.read().counts, {...emptyCounts, checkins:1});
  assert.deepEqual(f.receipt(saved.request.request_id).badgeIds, ['checkins:1']);
  assert.deepEqual(f.read().earnedHistory[0].sources, [{id:saved.before.workspace + ':' + row.id, revision:row.version + 1}]);
  // The same domain row ID is seeded in Route A. Exclusion is workspace-specific.
  const seeded = f.view('routea').state.recovery.rows.find(r => r.id === row.id);
  assert.notEqual(seeded.value, null);
  const correction = f.recovery(seeded.value === 8 ? 7 : 8, row.id, 'routea');
  assert.deepEqual(f.read('routea').counts, emptyCounts);
  assert.deepEqual(f.receipt(correction.request.request_id, 'routea').badgeIds, []);
  assert.equal(f.read().counts.checkins, 1);
});

test('badge receipts are scoped to request and actor even for linked trainer or another member', () => {
  // Route A has no initially empty recovery row; use its real workout finish.
  const f = fixture(), tx = f.execute('finish12', {}, 'routea', true);
  const r = f.receipt(tx.request.request_id, 'routea', true);
  assert.deepEqual(r, {synthetic_only:true, actor:tx.before.actor, workspace:tx.before.workspace,
    version:tx.ack.version, requestId:tx.request.request_id, badgeIds:['workouts:1']});
  const other = f.receipt(tx.request.request_id, 'member2');
  assert.deepEqual(other.badgeIds, []); assert.equal(other.actor, f.view('member2').actor);
  assert.throws(() => f.rewards.perform('member2', f.body('rewards_receipt', {requestId:tx.request.request_id}, 'routea', true)), /reward_scope/);
  assert.equal(f.view('trainer').workspace, f.view('routea').workspace);
  assert.throws(() => f.receipt(tx.request.request_id, 'trainer'), /reward_scope/);
  assert.throws(() => f.rewards.perform('trainer', f.body('rewards_receipt', {requestId:tx.request.request_id}, 'routea', true)), /reward_scope/);
  assert.throws(() => f.rewards.perform('unknown', f.body('rewards_receipt', {requestId:tx.request.request_id}, 'routea', true)), /login_required/);
  assert.deepEqual(f.receipt('unrelated-request', 'routea', true).badgeIds, []);
  for (const input of [{requestId:tx.request.request_id, actor:tx.before.actor}, {requestId:tx.request.request_id, version:tx.ack.version}, {requestId:null}])
    assert.throws(() => f.perform('rewards_receipt', input, 'routea', true), /reward_payload/);
  assert.deepEqual(f.receipt(tx.request.request_id, 'routea', true), r);
});

test('receipt reads are repeatable detached copies and do not alter domain, ledger, or notification', () => {
  const f = fixture(), tx = f.recovery(7);
  const domain = f.snapshot(), ledger = f.read(), receipt = f.receipt(tx.request.request_id);
  assert.deepEqual(receipt.badgeIds, ['checkins:1']);
  const changedCopy = f.receipt(tx.request.request_id); changedCopy.badgeIds.push('workouts:25');
  assert.deepEqual(f.receipt(tx.request.request_id), receipt);
  assert.deepEqual(f.read(), ledger); assert.deepEqual(f.snapshot(), domain);
  f.clock.time += 1000;
  const ack = f.model.execute('member', tx.request); assert.equal(ack.idempotent, true);
  f.rewards.after('member', tx.before, tx.request, ack);
  assert.deepEqual(f.receipt(tx.request.request_id), receipt);
  assert.deepEqual(f.read().earnedHistory, ledger.earnedHistory);
});

test('receipt cannot move across workspace or version; correction and old replay produce no new badge', () => {
  const f = fixture(), first = f.recovery(7);
  const oldBody = f.body('rewards_receipt', {requestId:first.request.request_id});
  assert.deepEqual(f.receipt(first.request.request_id).badgeIds, ['checkins:1']);
  assert.deepEqual(f.receipt(first.request.request_id, 'member', true).badgeIds, []);
  f.clock.time += 1000;
  const correction = f.recovery(8, first.request.request.data.id);
  assert.throws(() => f.rewards.perform('member', oldBody), /reward_scope/);
  assert.deepEqual(f.receipt(first.request.request_id).badgeIds, []);
  assert.deepEqual(f.receipt(correction.request.request_id).badgeIds, []);
  const corrected = f.read(), retry = f.model.execute('member', first.request);
  assert.equal(retry.idempotent, true); f.rewards.after('member', first.before, first.request, retry);
  assert.deepEqual(f.receipt(first.request.request_id).badgeIds, []);
  assert.deepEqual(f.read(), corrected);
});

test('one genuine registration plus seven seed corrections cannot earn the seven-checkin trophy', () => {
  const f = fixture(), rows = f.view().state.recovery.rows.filter(r => r.value !== null).slice(0, 7);
  assert.equal(rows.length, 7);
  const fresh = f.view().state.recovery.rows.find(r => r.value === null);
  assert.ok(fresh);
  const saved = f.recovery(7, fresh.id);
  assert.deepEqual(f.receipt(saved.request.request_id).badgeIds, ['checkins:1']);
  for (const row of rows) {
    f.clock.time += 1000;
    const value = row.metric === 'sleep' ? (row.value === 480 ? 481 : 480) : (row.value === 7 ? 8 : 7);
    const corrected = f.recovery(value, row.id);
    assert.equal(f.read().counts.checkins, 1);
    assert.deepEqual(f.receipt(corrected.request.request_id).badgeIds, []);
  }
  assert.deepEqual(f.read().earnedHistory.map(b => b.id), ['checkins:1']);
  assert.equal(badge(f.read(), 'checkins:7').earned, false);
  assert.equal(badge(f.read(), 'checkins:7').currentProgress, 1);
  f.clock.time += 1000;
  const removed = f.recovery(null, fresh.id);
  assert.equal(f.read().counts.checkins, 0); assert.deepEqual(f.receipt(removed.request.request_id).badgeIds, []);
  f.clock.time += 1000;
  const restored = f.recovery(7, fresh.id);
  assert.equal(f.read().counts.checkins, 1); assert.deepEqual(f.receipt(restored.request.request_id).badgeIds, []);
  assert.equal(f.read().earnedHistory.length, 1);
});

test('revoked workspace blocks opens/zone selection and domain actions, retaining historical read', () => {
  const f = fixture(); f.zone(); f.recovery(7); const prior = f.read();
  f.execute('revoke'); const revoked = f.view(); assert.equal(revoked.state.consent, false);
  assert.throws(() => f.open(), /consent/); assert.throws(() => f.zone(), /consent/);
  const row = revoked.state.recovery.rows.at(-1);
  assert.throws(() => f.recovery(8, row.id), /consent/);
  assert.deepEqual(f.read(), prior); assert.deepEqual(f.read('member2').counts, emptyCounts);
  assert.throws(() => f.open('blocked-open', 'blocked'), /consent/);
  assert.deepEqual(f.read('blocked').counts, emptyCounts);
});

test('unexpected sidecar clock failure blocks only that actor and cannot alter committed domain ack', () => {
  const f = fixture(); f.zone(); f.clock.time = NaN;
  const tx = f.recovery(7);
  assert.equal(tx.ack.idempotent, false); assert.equal(tx.ack.version, tx.before.version + 1);
  assert.equal(f.view().state.recovery.rows.at(-1).value, 7);
  f.clock.time = T;
  assert.throws(() => f.read(), /reward_unverified/);
  assert.throws(() => f.receipt(tx.request.request_id), /reward_unverified/);
  assert.throws(() => f.read('member', true), /reward_unverified/);
  assert.deepEqual(f.read('member2').counts, emptyCounts);
  assert.deepEqual(f.snapshot(), tx.committed);
});

test('mismatched after acknowledgement fails closed without reversing the committed main action', () => {
  const f = fixture(), before = f.view(); const row = before.state.recovery.rows.at(-1);
  const body = {workspace:before.workspace, version:before.version, request_id:randomUUID(), request:{action:'recovery', data:{id:row.id, version:row.version, value:7}}};
  const ack = f.model.execute('member', body), committed = f.snapshot();
  assert.doesNotThrow(() => f.rewards.after('member', before, body, {...ack, version:ack.version + 1}));
  assert.deepEqual(f.snapshot(), committed); assert.throws(() => f.read(), /reward_unverified/);
  assert.deepEqual(f.read('member2').counts, emptyCounts);
});

for (const sample of [
  {name:'spring 23-hour day', start:'2026-03-28T23:00:00Z', within:['2026-03-29T00:59:59.999Z', '2026-03-29T01:00:00Z', '2026-03-29T21:59:59.999Z'], next:'2026-03-29T22:00:00Z', dates:['2026-03-29','2026-03-30'], hours:23},
  {name:'autumn 25-hour day and repeated 02:30', start:'2026-10-24T22:00:00Z', within:['2026-10-25T00:30:00Z','2026-10-25T01:30:00Z','2026-10-25T22:59:59.999Z'], next:'2026-10-25T23:00:00Z', dates:['2026-10-25','2026-10-26'], hours:25}
]) test('Amsterdam daily-open calendar: ' + sample.name, () => {
  const f = fixture(Date.parse(sample.start)); f.zone();
  assert.equal(Reminder.projectUtc(f.clock.time, 'Europe/Amsterdam').date, sample.dates[0]);
  for (const [i, utc] of sample.within.entries()) {
    f.clock.time = Date.parse(utc);
    const result = f.open('same-day-' + i, 'member', i % 2 === 0);
    assert.deepEqual(result.streak.days.map(d => d.date), [sample.dates[0]]); assert.equal(result.streak.current, 1);
    assert.equal(Reminder.projectUtc(f.clock.time, 'Europe/Amsterdam').date, sample.dates[0]);
  }
  f.clock.time = Date.parse(sample.next); assert.equal((f.clock.time - Date.parse(sample.start)) / 3600000, sample.hours);
  const next = f.open('next-day', 'member', true);
  assert.deepEqual(next.streak.days.map(d => d.date), sample.dates); assert.equal(next.streak.current, 2); assert.equal(next.streak.best, 2);
  assert.deepEqual(next.counts, emptyCounts); noGrants(next);
});

test('midnight boundaries use local date rather than UTC date; absence of opens does not append days', () => {
  const f = fixture(Date.parse('2026-03-28T22:59:59.999Z')); f.zone();
  assert.deepEqual(f.read().streak.days.map(d => d.date), ['2026-03-28']);
  f.clock.time++; f.open('midnight');
  assert.deepEqual(f.read().streak.days.map(d => d.date), ['2026-03-28','2026-03-29']);
  f.clock.time = Date.parse('2026-04-02T12:00:00Z');
  const read = f.read(); assert.equal(read.streak.days.length, 2); assert.equal(read.streak.best, 2);
  assert.equal(read.streak.current, 0);
});

test('server clock rollback cannot write another opening or change existing source counts', () => {
  const f = fixture(); f.zone(); const before = f.read(), domain = f.snapshot();
  f.clock.time--;
  assert.throws(() => f.open(), /clock_backwards/);
  f.clock.time = T; assert.deepEqual(f.read(), before); assert.deepEqual(f.snapshot(), domain);
});
