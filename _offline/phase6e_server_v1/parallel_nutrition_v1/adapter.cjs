'use strict';
// Pure synthetic discovery. No storage, transport, provider, or implicit plan writes.
const N = require('../../../nutrition-rules-demo/model.js');
const P = require('../../../combined-plan-demo/model.js');
const D = require('../domain.cjs');
const copy = structuredClone;
const positive = x => Number.isSafeInteger(x) && x > 0;
const text = x => typeof x === 'string' && x.length > 0 && x.length <= 160;
const exact = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).sort().join('|') === [...keys].sort().join('|');
const fail = reason => { throw Error(reason); };
const LIMITS = Object.freeze({foods:64, references:64, page:20, query:160});
const LABELS = Object.freeze({
  ok:['Beschikbaar','Available','Verfügbar'],
  empty:['Geen resultaten','No results','Keine Ergebnisse'],
  scope:['Alleen de synthetische ledenkandidaat','Synthetic member candidate only','Nur synthetischer Mitgliedskandidat'],
  actor:['Account of sessie wijkt af','Account or session mismatch','Konto oder Sitzung stimmt nicht überein'],
  stale:['Bron gewijzigd; laad opnieuw','Source changed; reload','Quelle geändert; neu laden'],
  source_missing:['Expliciete bron ontbreekt','Explicit source missing','Explizite Quelle fehlt'],
  source_conflict:['Bronnen of versies conflicteren','Sources or versions conflict','Quellen oder Versionen widersprechen sich'],
  source_invalid:['Bron is onvolledig of ongeldig','Source is incomplete or invalid','Quelle ist unvollständig oder ungültig'],
  expired:['Bron is verlopen of nog niet geldig','Source expired or not yet valid','Quelle abgelaufen oder noch nicht gültig'],
  blocked:['Bestaande voedingsregel blokkeert deze keuze','Existing nutrition rule blocks this choice','Bestehende Ernährungsregel blockiert diese Auswahl'],
  payload:['Ongeldige aanvraag','Invalid request','Ungültige Anfrage'],
  barcode_invalid:['Ongeldige EAN, UPC of GTIN','Invalid EAN, UPC or GTIN','Ungültige EAN, UPC oder GTIN'],
  barcode_unknown:['Exacte barcode ontbreekt in deze testbron','Exact barcode absent from this test source','Exakter Barcode fehlt in dieser Testquelle'],
  excluded:['Product uitgesloten door de huidige bronregels','Product excluded by current source rules','Produkt durch aktuelle Quellenregeln ausgeschlossen'],
  copy_policy_blocked:['Kopieer- en herstelbeleid ontbreekt','Copy and recovery policy missing','Kopier- und Wiederherstellungsregeln fehlen']
});
function label(reason, language = 'nl') {
  return (Object.hasOwn(LABELS, reason) ? LABELS[reason] : LABELS.source_invalid)[Math.max(0, ['nl','en','de'].indexOf(language))];
}
function language(ctx) { return ctx?.view?.state?.preferences?.language || 'nl'; }
function run(ctx, fn) {
  try { const result = fn(); return {...result, label:label(result.reason, language(ctx))}; }
  catch (error) {
    const raw = error.message;
    const reason = Object.hasOwn(LABELS, raw) ? raw :
      /^(consent|medical|safety|preference|excluded|portion|target_bounds|rounding|no_recipe|no_target_rule)/.test(raw) ? 'blocked' :
      /expired/.test(raw) ? 'expired' : 'source_invalid';
    // Never return another actor's source, result, binding or arbitrary exception text.
    return {ok:false, reason, label:label(reason, language(ctx)), items:[]};
  }
}
function normalizeQuery(value) {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}
function normalizeBarcode(value) {
  // Phase4 normalizeGtin14 checksum/padding, with a stricter string-only input boundary.
  // No punctuation stripping: a malformed exact identifier must not become a match.
  if (typeof value !== 'string' || value.length > 32) return '';
  const digits = value.trim();
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(digits)) return '';
  const sum = [...digits.slice(0, -1)].reverse().reduce((n, d, i) => n + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - sum % 10) % 10 === Number(digits.at(-1)) ? digits.padStart(14, '0') : '';
}
function scope(ctx) {
  const v = ctx?.view, s = v?.state;
  if (!v || v.hosted !== false || v.durable !== false || v.role !== 'member' ||
      s?.synthetic_only !== true || s.server_candidate !== true || s.route !== 'B' ||
      s.person !== 'syn21-member' || !text(v.actor) || !text(v.workspace) || !text(ctx.session) ||
      !Number.isSafeInteger(v.version) || v.version !== s.revision || !Number.isSafeInteger(s.clock)) fail('scope');
  if (s.consent !== true || s.healthLatch !== false || s.health !== false) fail('blocked');
  if (s.consentExpires !== null && (!Number.isSafeInteger(s.consentExpires) || s.consentExpires <= s.clock)) fail('expired');
  return v;
}
function checked(ctx) {
  const v = scope(ctx), s = v.state, source = ctx.source;
  if (!source) fail('source_missing');
  if (!exact(source, ['id','version','synthetic_only','actor','workspace','person','catalogId','catalogVersion','catalogHash','at','expires','barcodes','recent']) ||
      source.id !== 'syn-nutrition-discovery-v1' || source.synthetic_only !== true || !positive(source.version)) fail('source_invalid');
  if (source.actor !== v.actor || source.workspace !== v.workspace || source.person !== s.person) fail('actor');
  if (!Number.isSafeInteger(source.at) || !Number.isSafeInteger(source.expires) || source.at > s.clock || source.expires <= s.clock) fail('expired');
  // Reuse accepted explicit namespace links, paired-source validity and frozen rules.
  if (s.link?.id !== 'syn21-link' || !positive(s.link.version) ||
      !s.link.aliases?.includes('syn17-member') || s.link.nutrition !== s.pair?.nutrition?.fixture?.catalog?.id) fail('source_conflict');
  const {catalog, intake} = s.pair.nutrition.fixture;
  if (!Array.isArray(catalog.foods) || catalog.foods.length > LIMITS.foods) fail('source_invalid');
  P.inspect(s.pair, s.clock);
  if (source.catalogId !== catalog.id || source.catalogVersion !== catalog.version || source.catalogHash !== D.hash(catalog)) fail('source_conflict');
  N.catalog(catalog, s.clock);
  const rules = N.context(intake, catalog, s.clock);
  const plan = (s.review?.target || s.active)?.nutrition;
  N.validatePlan(plan, intake, catalog, s.clock);
  const foodById = new Map(catalog.foods.map(f => [f.id, f]));
  const reference = ref => {
    const food = foodById.get(ref.food);
    if (!food || ref.foodVersion !== food.version) fail('source_conflict');
    return food;
  };
  for (const kind of ['barcodes','recent']) {
    const rows = source[kind];
    if (rows === null) continue; // Missing is distinct from an explicitly empty source.
    if (!Array.isArray(rows) || rows.length > LIMITS.references) fail('source_invalid');
    const seen = new Set();
    for (const row of rows) {
      const keys = kind === 'barcodes' ? ['barcode','food','foodVersion'] : ['food','foodVersion','at'];
      if (!exact(row, keys)) fail('source_invalid');
      reference(row);
      if (kind === 'barcodes') {
        const code = normalizeBarcode(row.barcode);
        if (!code) fail('barcode_invalid');
        if (seen.has(code)) fail('source_conflict');
        seen.add(code);
      } else {
        if (!Number.isSafeInteger(row.at) || row.at < 0 || row.at > source.at) fail('source_invalid');
      }
    }
  }
  return {v, s, source, catalog, rules, plan, foodById,
    // Candidate in-memory projections include optional undefined fields. Bind their
    // JSON wire representation, as the existing HTTP caller receives it; required
    // source fields have already been validated above, never defaulted here.
    binding:D.hash(JSON.parse(JSON.stringify({adapter:1, view:v, session:ctx.session, source})))};
}
function bind(ctx) {
  return run(ctx, () => {
    const c = checked(ctx);
    return {ok:true, reason:'ok', binding:c.binding,
      source:{id:c.source.id, version:c.source.version, catalogId:c.catalog.id,
        catalogVersion:c.catalog.version, catalogHash:c.source.catalogHash}};
  });
}
function authorize(ctx, request, keys) {
  const v = scope(ctx);
  if (!request || request.actor !== v.actor || request.workspace !== v.workspace || request.session !== ctx.session) fail('actor');
  if (!exact(request, ['actor','workspace','session','binding',...keys])) fail('payload');
  const c = checked(ctx);
  if (typeof request.binding !== 'string' || request.binding !== c.binding) fail('stale');
  return c;
}
function row(c, food) {
  return {food:food.id, foodVersion:food.version, name:copy(food.name), aliases:copy(food.aliases),
    category:food.category, unit:food.unit, basis:food.basis, per100:copy(food.nutrients),
    allergens:copy(food.allergens), mayContain:copy(food.mayContain),
    ingredients:copy(food.ingredients), validation:food.review,
    catalogId:c.catalog.id, catalogVersion:c.catalog.version,
    ruleId:c.rules.rule.id, ruleVersion:c.rules.rule.version,
    bounds:copy(c.rules.rule.portions[food.category])};
}
function read(ctx, request) {
  return run(ctx, () => {
    const c = authorize(ctx, request, ['mode','query','limit','offset']);
    const {mode, query, limit, offset} = request;
    if (!['search','barcode','recent','favorites'].includes(mode) || typeof query !== 'string' || query.length > LIMITS.query ||
        !positive(limit) || limit > LIMITS.page || !Number.isSafeInteger(offset) || offset < 0 || offset > LIMITS.references ||
        (mode !== 'search' && mode !== 'barcode' && query !== '') || (mode === 'barcode' && offset !== 0)) fail('payload');
    const eligible = c.rules.foods.filter(f => c.rules.rule.substitutions[f.category].includes(f.id));
    const allowed = new Set(eligible.map(f => f.id));
    let foods;
    if (mode === 'search') {
      const q = normalizeQuery(query);
      const rank = food => {
        const names = [food.id,...food.aliases,...food.name].map(normalizeQuery);
        return names.some(x => x === q) ? 0 : names.some(x => x.startsWith(q)) ? 1 : 2;
      };
      foods = eligible.filter(f => [f.id,...f.aliases,...f.name].some(x => normalizeQuery(x).includes(q)))
        .sort((a,b) => rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    } else if (mode === 'barcode') {
      const code = normalizeBarcode(query);
      if (!code) fail('barcode_invalid');
      if (c.source.barcodes === null) fail('source_missing');
      const ref = c.source.barcodes.find(x => normalizeBarcode(x.barcode) === code);
      if (!ref) fail('barcode_unknown');
      if (!allowed.has(ref.food)) fail('excluded');
      foods = [c.foodById.get(ref.food)];
    } else if (mode === 'favorites') {
      // These are current intake preferences, not a second bookmark store.
      foods = c.rules.v.favorites.filter(id => allowed.has(id)).map(id => c.foodById.get(id));
    } else {
      if (c.source.recent === null) fail('source_missing');
      // Only explicit observation times; never infer consumption from a planned item.
      const refs = [...c.source.recent].sort((a,b) => b.at - a.at || (a.food < b.food ? -1 : a.food > b.food ? 1 : 0));
      const ids = [...new Set(refs.map(x => x.food))].filter(id => allowed.has(id));
      foods = ids.map(id => c.foodById.get(id));
    }
    const items = foods.slice(offset, offset + limit).map(f => row(c, f));
    return {ok:true, reason:items.length ? 'ok' : 'empty', binding:c.binding, items,
      total:foods.length, nextOffset:offset + items.length < foods.length ? offset + items.length : null};
  });
}
function prepareEdit(ctx, request) {
  return run(ctx, () => {
    const c = authorize(ctx, request, ['selection']), x = request.selection;
    if (!exact(x, ['meal','item','food','foodVersion','grams']) || !Number.isSafeInteger(x.meal) || x.meal < 0 ||
        !Number.isSafeInteger(x.item) || x.item < 0 || !text(x.food) || !positive(x.foodVersion) || !positive(x.grams)) fail('payload');
    const food = c.foodById.get(x.food), old = c.plan.meals[x.meal]?.items[x.item];
    if (!food || food.version !== x.foodVersion || !old) fail('source_conflict');
    if (!old.alternatives.some(f => f.id === x.food && f.version === x.foodVersion)) fail('excluded');
    const edit = {action:'edit', data:{domain:'nutrition_item', value:copy(x)}};
    // Existing pure candidate transition validates category, portion, totals and approval
    // invalidation. Discard its cloned next state; caller must use the existing review flow.
    D.transition(c.s, edit, 'member');
    return {ok:true, reason:'ok', binding:c.binding, request:edit};
  });
}
module.exports = Object.freeze({bind, read, prepareEdit, label, normalizeBarcode, LIMITS});
