'use strict';
// Test-only identifiers and observations. These codes do NOT identify real products.
// No nutrition/portion numbers are introduced here; the candidate owns those sources.
const D = require('../domain.cjs');
function syntheticSource(view) {
  const s = view.state, catalog = s.pair.nutrition.fixture.catalog;
  return {id:'syn-nutrition-discovery-v1', version:1, synthetic_only:true,
    actor:view.actor, workspace:view.workspace, person:s.person,
    catalogId:catalog.id, catalogVersion:catalog.version, catalogHash:D.hash(catalog),
    at:s.clock, expires:s.pair.nutrition.expires,
    barcodes:[
      {barcode:'00000017', food:'rice', foodVersion:1},
      {barcode:'00000024', food:'potato', foodVersion:1}
    ],
    recent:[
      {food:'rice', foodVersion:1, at:s.clock - 2000},
      {food:'beans', foodVersion:1, at:s.clock - 1000},
      {food:'rice', foodVersion:1, at:s.clock - 3000}
    ]};
}
function context() {
  const state = D.initial('B');
  const view = {actor:'syn-catalog-actor', workspace:'syn-catalog-workspace', role:'member',
    version:state.revision, state, durable:false, hosted:false};
  return {view, session:'syn-catalog-session-1', source:syntheticSource(view)};
}
module.exports = {context, syntheticSource};
