'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const M = require('../meal_moment_preview.cjs');
const A = require('./adapter.cjs');
const F = require('./fixtures.cjs');
const copy = structuredClone;
function fixture(name = 'next3') {
  const model = M.createModel('cohesion');
  const ctx = () => {const view = model.view(name); return {view,session:'syn-integration-session',source:F.syntheticSource(view)};};
  const envelope = (request, request_id = randomUUID()) => ({workspace:model.view(name).workspace,
    version:model.view(name).version,request_id,request});
  const go = request => model.execute(name, envelope(request));
  return {model,name,ctx,envelope,go};
}
function common(c) {
  const b = A.bind(c); assert.equal(b.ok,true,JSON.stringify(b));
  return {actor:c.view.actor,workspace:c.view.workspace,session:c.session,binding:b.binding};
}
function prepared(c, base = common(c)) {
  return A.prepareEdit(c,{...base,selection:{meal:0,item:0,food:'potato',foodVersion:1,grams:200}});
}
test('real candidate model API: discovery -> review -> confirm -> separate apply; exact retry', () => {
  const f = fixture(), c = f.ctx(), original = copy(f.model.views(f.name)), base = common(c);
  const result = A.read(c,{...base,mode:'barcode',query:'00000024',limit:20,offset:0});
  assert.equal(result.ok,true); assert.equal(result.items[0].food,'potato');
  const p = prepared(c,base); assert.equal(p.ok,true,JSON.stringify(p));
  assert.deepEqual(f.model.views(f.name),original,'discovery/preflight has no writes');
  const body = f.envelope(p.request);
  f.model.execute(f.name,body);
  const pending = copy(f.model.views(f.name));
  assert.deepEqual(pending[0].state.active,original[0].state.active);
  assert.deepEqual(pending[0].state.history,original[0].state.history);
  assert.deepEqual(pending[0].state.records,original[0].state.records);
  assert.equal(pending[0].state.review.target.nutrition.meals[0].items[0].food,'potato');
  assert.equal(f.model.execute(f.name,body).idempotent,true);
  assert.deepEqual(f.model.views(f.name),pending);
  const conflicting = copy(body); conflicting.request.data.value.grams = 225;
  assert.throws(() => f.model.execute(f.name,conflicting), /conflict/);
  assert.deepEqual(f.model.views(f.name),pending);
  assert.throws(() => f.go({action:'apply',data:{}}), /approvals/);
  f.go({action:'confirm',data:{}});
  assert.deepEqual(f.ctx().view.state.active,original[0].state.active);
  f.go({action:'apply',data:{}});
  const applied = f.ctx().view.state;
  assert.equal(applied.active.version,original[0].state.active.version+1);
  assert.equal(applied.active.nutrition.total.energy,1625000);
  assert.deepEqual(applied.active.training,original[0].state.active.training);
  assert.deepEqual(applied.history.slice(0,-1),original[0].state.history);
  assert.deepEqual(f.model.views(f.name).slice(1),original.slice(1));
});
test('current candidate revision invalidates old selector and keeps pending review intact', () => {
  const f = fixture(), c = f.ctx(), base = common(c);
  f.go(prepared(c).request);
  const latest = f.ctx(), before = copy(f.model.views(f.name));
  assert.equal(prepared(latest,base).reason,'stale');
  assert.deepEqual(f.model.views(f.name),before);
});
test('another synthetic candidate actor cannot consume this source or token', () => {
  const f = fixture(), a = f.ctx(), base = common(a);
  const view = f.model.view('next4'), b = {view,session:a.session,source:F.syntheticSource(view)};
  assert.notEqual(a.view.actor,b.view.actor);
  const before = copy(f.model.views('next4'));
  assert.equal(prepared(b,base).reason,'actor');
  b.source = a.source;
  assert.equal(A.bind(b).reason,'actor');
  assert.deepEqual(f.model.views('next4'),before);
});
test('selection while an approved review exists requires fresh confirmation', () => {
  const f = fixture(); f.go(prepared(f.ctx()).request); f.go({action:'confirm',data:{}});
  const c = f.ctx(), p = A.prepareEdit(c,{...common(c),selection:{meal:0,item:0,food:'potato',foodVersion:1,grams:225}});
  assert.equal(p.ok,true,JSON.stringify(p)); f.go(p.request);
  const s = f.ctx().view.state;
  assert.equal(s.review.member,false); assert.equal(s.review.trainer,false);
  assert.throws(() => f.go({action:'apply',data:{}}), /approvals/);
});
