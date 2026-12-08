'use strict';

// Pure, synthetic-only proposal detail projection. This is NOT an authorizer.
// `current` must be supplied independently by a trusted synthetic source, never
// assembled from browser roles or from the snapshot being checked. No I/O/cache.
const {hash} = require('../domain.cjs');
const {clientStage, words: accountWords} = require('../account_center.js');
const SCOPE = 'existing_route_a_proposal_details';
const words = {
  title: ['Voorsteldetails met bron', 'Proposal details with source', 'Vorschlagsdetails mit Quelle'],
  boundary: ['Synthetisch, alleen lezen. Serverbewijs ontbreekt. Bevestigen, trainergoedkeuring en toepassen blijven apart.', 'Synthetic, read only. Server proof is pending. Confirmation, trainer approval and application remain separate.', 'Synthetisch, schreibgeschützt. Servernachweis steht aus. Bestätigung, Trainerfreigabe und Anwendung bleiben getrennt.'],
  unavailable: ['Details niet beschikbaar uit een actuele toegestane bron.', 'Details unavailable from a current permitted source.', 'Details aus einer aktuellen zulässigen Quelle nicht verfügbar.'],
  missing: ['Niet vastgelegd', 'Not recorded', 'Nicht erfasst'],
  yes: ['Ja', 'Yes', 'Ja'], no: ['Nee', 'No', 'Nein'],
  active: ['Actief plan', 'Active plan', 'Aktiver Plan'],
  proposed: ['Voorgesteld plan', 'Proposed plan', 'Vorgeschlagener Plan'],
  exercise: ['Oefening', 'Exercise', 'Übung'], set: ['Set', 'Set', 'Satz'],
  version: ['Planversie', 'Plan version', 'Planversion'], base: ['Basisversie', 'Base version', 'Basisversion'],
  kind: ['Voorsteltype', 'Proposal type', 'Vorschlagstyp'],
  member: ['Lidbevestiging volgens bron', 'Member confirmation from source', 'Mitgliedsbestätigung laut Quelle'],
  trainer: ['Trainergoedkeuring volgens bron', 'Trainer approval from source', 'Trainerfreigabe laut Quelle'],
  load: ['Gepland gewicht', 'Planned load', 'Geplantes Gewicht'],
  repsMin: ['Geplande herhalingen vanaf', 'Planned repetitions minimum', 'Geplante Wiederholungen mindestens'],
  repsMax: ['Geplande herhalingen tot', 'Planned repetitions maximum', 'Geplante Wiederholungen höchstens'],
  rir: ['Geplande RIR', 'Planned RIR', 'Geplante RIR'], rpe: ['Geplande RPE', 'Planned RPE', 'Geplante RPE'],
  option: ['Voorgestelde frequentie', 'Proposed frequency', 'Vorgeschlagene Häufigkeit'],
  at: ['Voorgesteld tijdstip (bron)', 'Proposed time (source)', 'Vorgeschlagene Uhrzeit (Quelle)'],
  checkin: ['Check-in', 'Check-in', 'Check-in'], time: ['Tijdstip', 'Time', 'Uhrzeit'],
  restore: ['Herstelvoorstel', 'Restoration proposal', 'Wiederherstellungsvorschlag'],
  daily: ['Dagelijks', 'Daily', 'Täglich'], after_workout: ['Na training', 'After workout', 'Nach dem Training']
};
const fail = code => { throw Error(code); };
const requireThat = (ok, code) => { if (!ok) fail(code); };
const integer = (x, min = 0) => Number.isSafeInteger(x) && x >= min;
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const syntheticId = x => typeof x === 'string' && /^syn-[a-z0-9-]{1,80}$/.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
function ref(x) {
  requireThat(x && syntheticId(x.id) && integer(x.version, 1), 'source_invalid');
  return {id: x.id, version: x.version};
}
function number(x) {
  // Display only; no new training/medical thresholds, inference or defaults.
  requireThat(x === null || typeof x === 'number' && Number.isFinite(x) && x >= 0, 'source_invalid');
  return x;
}
function training(t) {
  requireThat(t && syntheticId(t.workout_id) && Array.isArray(t.exercises) && t.exercises.length > 0, 'source_invalid');
  const ids = new Set();
  const exercises = t.exercises.map(e => {
    requireThat(e && syntheticId(e.exercise_id) && !ids.has(e.exercise_id) && integer(e.catalog_revision, 1) && Array.isArray(e.sets) && e.sets.length > 0, 'source_invalid');
    ids.add(e.exercise_id);
    const indices = new Set();
    return {exercise_id: e.exercise_id, catalog_revision: e.catalog_revision, sets: e.sets.map(s => {
      requireThat(s && integer(s.index, 1) && !indices.has(s.index) && s.load && ['kg', 'lb'].includes(s.load.unit) && s.reps, 'source_invalid');
      indices.add(s.index);
      const reps = {min: number(s.reps.min), max: number(s.reps.max)};
      requireThat(reps.min === null || reps.max === null || reps.min <= reps.max, 'source_invalid');
      return {index: s.index, reps, load: {value: number(s.load.value), unit: s.load.unit}, rir: number(s.rir), rpe: number(s.rpe)};
    })};
  });
  return {workout_id: t.workout_id, exercises};
}
function normalized(snapshot) {
  const v = snapshot?.view, s = v?.state;
  requireThat(snapshot?.synthetic_only === true && uuid(snapshot.member) && v?.role === 'trainer' && uuid(v.actor) && uuid(v.workspace) && integer(v.version) && s?.revision === v.version && s.route === 'A' && integer(s.active?.version, 1), 'source_invalid');
  requireThat(v.capabilities?.registration12 === false && v.capabilities.full_day21 === false, 'source_invalid');
  const active = {version: s.active.version, training: training(s.active.training)};
  let review = null;
  if (s.review !== null) {
    const r = s.review;
    requireThat(r && ['checkin', 'time', 'restore'].includes(r.kind) && r.base === active.version && typeof r.member === 'boolean' && typeof r.trainer === 'boolean' && (!r.trainer || r.member), 'source_invalid');
    const c = r.target?.cadence;
    requireThat(c && ['daily', 'after_workout'].includes(c.option) && typeof c.at === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(c.at), 'source_invalid');
    review = {kind: r.kind, base: r.base, member: r.member, trainer: r.trainer, target: {training: training(r.target.training), cadence: {option: c.option, at: c.at}}};
    // Accepted Route A check-in/time/restore proposals do not edit physical plans.
    requireThat(hash(review.target.training) === hash(active.training), 'source_invalid');
  }
  // No raw labels, status/reason, private sourceHash, records, health, nutrition,
  // chat, notes, media, names or contact data enter the digest or output.
  return {member: snapshot.member, relation: ref(snapshot.relation), consent: ref(snapshot.consent),
    view: {actor: v.actor, workspace: v.workspace, role: 'trainer', version: v.version,
      state: {revision: v.version, route: 'A', active, review}}};
}
function sourceDigest(snapshot) { return hash(normalized(snapshot)); }
function currentWindow(source, now) {
  return integer(source?.valid_from) && integer(source?.expires) && source.valid_from <= now && now < source.expires;
}
function project(snapshot, current, locale = 'nl') {
  const language = ['nl', 'en', 'de'].indexOf(locale);
  const lang = language < 0 ? 0 : language, w = key => words[key][lang];
  const result = {synthetic_only: true, read_only: true, server_proof: 'pending', status: 'unavailable', reason: 'source_invalid', facts: [], sources: null, lines: [w('title'), w('boundary')]};
  try {
    requireThat(current?.synthetic_only === true && current.server_proof === 'pending' && integer(current.evaluated_at), 'trusted_context_required');
    const {relation: r, consent: c, source: src} = current;
    requireThat(r?.status === 'active' && currentWindow(r, current.evaluated_at), 'relation_unavailable');
    requireThat(c?.status === 'granted' && c.scope === SCOPE && currentWindow(c, current.evaluated_at), 'consent_unavailable');
    requireThat(uuid(current.actor) && uuid(current.member) && uuid(current.workspace) &&
      [r, c, src].every(x => x && x.trainer === current.actor && x.member === current.member && x.workspace === current.workspace), 'identity_mismatch');
    const n = normalized(snapshot), v = n.view, s = v.state;
    requireThat(n.member === current.member && v.actor === current.actor && v.workspace === current.workspace, 'identity_mismatch');
    requireThat(hash(n.relation) === hash(ref(r)) && hash(n.consent) === hash(ref(c)), 'access_version_mismatch');
    requireThat(currentWindow(src, current.evaluated_at) && src.revision === v.version && src.plan_version === s.active.version && digest(src.digest) && src.digest === hash(n), 'stale_source');

    const binding = {workspace: v.workspace, revision: v.version, digest: src.digest};
    result.sources = {...binding, plan_version: s.active.version, relation: n.relation, consent: n.consent,
      active: {pointer: '/state/active', digest: hash(s.active)},
      proposal: s.review === null ? null : {pointer: '/state/review', digest: hash(s.review)}};
    const stage = clientStage(v); // Existing display phase, never permission to act.
    result.status = s.review === null ? 'empty' : 'available';
    result.reason = s.review === null ? 'no_proposal' : 'current_proposal';
    result.lines.push(accountWords[stage][lang]);
    const add = (key, value, pointer, label, unit = null) => {
      result.facts.push({key, value, unit, source: {...binding, pointer}});
      const display = value === null ? w('missing') : typeof value === 'boolean' ? w(value ? 'yes' : 'no') : typeof value === 'string' && Object.hasOwn(words, value) ? w(value) : String(value);
      result.lines.push(`${label}: ${display}${unit === null ? '' : ' ' + unit}`);
    };
    // No stale active plan fallback when a current access/source check fails.
    add('active.version', s.active.version, '/state/active/version', w('version'));
    if (s.review !== null) {
      const p = s.review;
      for (const key of ['kind', 'base', 'member', 'trainer']) add(`proposal.${key}`, p[key], `/state/review/${key}`, w(key));
      for (const key of ['option', 'at']) add(`proposal.${key}`, p.target.cadence[key], `/state/review/target/cadence/${key}`, w(key));
      for (const [section, plan, prefix] of [['active', s.active.training, '/state/active/training'], ['proposed', p.target.training, '/state/review/target/training']]) {
        plan.exercises.forEach((e, ei) => e.sets.forEach((set, si) => {
          const label = `${w(section)} · ${w('exercise')} ${ei + 1} · ${w('set')} ${set.index}`;
          const base = `${prefix}/exercises/${ei}/sets/${si}`;
          for (const [field, value, path, unit] of [['load', set.load.value, 'load/value', set.load.unit], ['repsMin', set.reps.min, 'reps/min', null], ['repsMax', set.reps.max, 'reps/max', null], ['rir', set.rir, 'rir', null], ['rpe', set.rpe, 'rpe', null]]) {
            add(`${section}.${ei}.${si}.${field}`, value, `${base}/${path}`, `${label} · ${w(field)}`, unit);
          }
        }));
      }
    }
    return result;
  } catch (error) {
    const known = ['trusted_context_required', 'relation_unavailable', 'consent_unavailable', 'identity_mismatch', 'access_version_mismatch', 'stale_source', 'source_invalid'];
    return {...result, status: 'unavailable', reason: known.includes(error.message) ? error.message : 'source_invalid', facts: [], sources: null, lines: [w('title'), w('boundary'), w('unavailable')]};
  }
}
module.exports = {project, sourceDigest, SCOPE};
