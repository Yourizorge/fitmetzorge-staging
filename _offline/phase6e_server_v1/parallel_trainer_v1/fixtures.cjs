'use strict';
// Test/example inputs only. No Auth, listener, browser roles or persisted grants.
const {createModel} = require('../meal_moment_preview.cjs');
const {sourceDigest, SCOPE} = require('./projection.cjs');
const model = createModel('cohesion');
const NOW = Date.UTC(2026, 11, 8, 12);
function fromViews(trainer, member) {
  const identity = {trainer: trainer.actor, member: member.actor, workspace: member.workspace};
  const snapshot = {synthetic_only: true, member: member.actor,
    relation: {id: 'syn-current-relation', version: 1}, consent: {id: 'syn-existing-consent', version: 1},
    view: structuredClone(trainer)};
  const window = {valid_from: NOW - 1000, expires: NOW + 1000};
  // This expected source is captured once BEFORE a test mutates its snapshot.
  // It is not a recipe for deriving real authority from a submitted payload.
  const current = {synthetic_only: true, server_proof: 'pending', evaluated_at: NOW,
    actor: trainer.actor, member: member.actor, workspace: member.workspace,
    relation: {...identity, ...snapshot.relation, ...window, status: 'active'},
    consent: {...identity, ...snapshot.consent, ...window, status: 'granted', scope: SCOPE},
    source: {...identity, ...window, revision: trainer.version, plan_version: trainer.state.active.version, digest: sourceDigest(snapshot)}};
  return {snapshot, current};
}
function fixture(trainer = 'trainer', member = 'routea') {
  return fromViews(model.view(trainer), model.view(member));
}
module.exports = {fixture, fromViews, NOW};

if (require.main === module) {
  const {project} = require('./projection.cjs'), {snapshot, current} = fixture();
  console.log(JSON.stringify(project(snapshot, current, process.argv[2] || 'nl'), null, 2));
}
