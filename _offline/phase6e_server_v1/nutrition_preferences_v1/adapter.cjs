'use strict';
// Pure preparation for the existing intake transition. No storage, dispatch or plan application.
// Frozen contract: nutrition-rules-demo/model.js context(); domain.cjs intake branch.
// Current UI gap: panels.js intakeData/Changes cover training preferences and food allergies only.
// bind({view,session}) returns exact current {status,value} cells and catalog name arrays [NL,EN,DE].
// prepare(ctx,{actor,workspace,session,binding,selection:{favorites,excluded}}) accepts canonical ID arrays.
// Explicit saving writes both cells as known arrays (including []); missing/unknown source stays blocked.
// No repair policy. Main owns explicit review/save, server identity, exact readback and separate plan build.
const D = require('../domain.cjs');
const N = require('../../../nutrition-rules-demo/model.js');
const P = require('../../../combined-plan-demo/model.js');
const clone = structuredClone;
// Match the JSON candidate view; derived display rows may contain undefined properties in-process.
const hash = value => D.hash(JSON.parse(JSON.stringify(value)));
const equal = (a,b) => hash(a) === hash(b);
const exact = (x,keys) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).sort().join('|') === [...keys].sort().join('|');
const text = x => typeof x === 'string' && x.length > 0 && x.length <= 160;
const fail = reason => { throw Error(reason); };
const LABELS = Object.freeze({
  ok:['Voedingsvoorkeuren beschikbaar','Food preferences available','Lebensmittelvorlieben verfügbar'],
  prepared:['Voedingsvoorkeuren controleren','Review food preferences','Lebensmittelvorlieben prüfen'],
  unchanged:['Geen gewijzigde voedingsvoorkeuren','No changed food preferences','Keine geänderten Lebensmittelvorlieben'],
  scope:['Alleen de synthetische ledenintake','Synthetic member intake only','Nur synthetische Mitglieder-Intake'],
  stale:['Bron of sessie gewijzigd; laad opnieuw','Source or session changed; reload','Quelle oder Sitzung geändert; neu laden'],
  actor:['Account of sessie wijkt af','Account or session mismatch','Konto oder Sitzung stimmt nicht überein'],
  source_invalid:['Voedingsbron ontbreekt of is ongeldig','Food source missing or invalid','Lebensmittelquelle fehlt oder ist ungültig'],
  blocked:['Bestaande voedingsregels blokkeren deze keuze','Existing nutrition rules block this choice','Bestehende Ernährungsregeln blockieren diese Auswahl'],
  consent:['Toestemming ontbreekt of is verlopen','Consent missing or expired','Einwilligung fehlt oder ist abgelaufen'],
  expired:['Bron verlopen of nog niet geldig','Source expired or not yet valid','Quelle abgelaufen oder noch nicht gültig'],
  conflict:['Voorkeur conflicteert met bestaande uitsluitingen of allergieregels','Preference conflicts with existing exclusions or allergy rules','Vorliebe widerspricht bestehenden Ausschlüssen oder Allergieregeln'],
  payload:['Ongeldige voorkeurselectie','Invalid preference selection','Ungültige Vorliebenauswahl']
});
function label(reason, language='nl') {
  return (LABELS[reason] || LABELS.source_invalid)[Math.max(0,['nl','en','de'].indexOf(language))];
}
function run(ctx, fn) {
  const language = ctx?.view?.state?.preferences?.language;
  try { const result=fn(); return {...result,label:label(result.reason,language)}; }
  catch(e) {
    const reason=Object.hasOwn(LABELS,e.message)?e.message:
      /expired/.test(e.message)?'expired':
      /preference_conflict/.test(e.message)?'conflict':
      /consent/.test(e.message)?'consent':
      /^(nutrition:)?(medical|safety|preference_unavailable|no_recipe|target_bounds)/.test(e.message)?'blocked':'source_invalid';
    // No original errors, foreign identity, source fields or intake payload on failure.
    return {ok:false,reason,label:label(reason,language)};
  }
}
function checked(ctx) {
  const v=ctx?.view,s=v?.state;
  if (!v || v.role!=='member' || v.hosted!==false || v.durable!==false ||
      v.capabilities?.registration12!==false || s?.synthetic_only!==true ||
      s.server_candidate!==true || s.route!=='B' || s.person!=='syn21-member' ||
      !text(v.actor) || !text(v.workspace) || !text(ctx.session) ||
      !Number.isSafeInteger(v.version) || v.version<0 || v.version!==s.revision ||
      !Number.isSafeInteger(s.clock) || s.clock<0) fail('scope');
  if (s.consent!==true || !(s.consentExpires===null ||
      Number.isSafeInteger(s.consentExpires)&&s.consentExpires>s.clock)) fail('consent');
  if (s.healthLatch!==false || s.health!==false) fail('blocked');
  if (!s.pair?.nutrition?.fixture || !s.pair?.training?.fixture ||
      !s.active || !Array.isArray(s.history) || !Array.isArray(s.intakeHistory)) fail('source_invalid');
  if (!Number.isSafeInteger(s.recovery?.sources?.expires)) fail('source_invalid');
  if (s.recovery.sources.expires<=s.clock) fail('expired');
  if (s.link?.id!=='syn21-link' || !Number.isSafeInteger(s.link.version) || s.link.version<1 ||
      !s.link.aliases?.includes('syn17-member') ||
      s.link.nutrition!==s.pair.nutrition.fixture.catalog?.id) fail('source_invalid');
  const {catalog,intake}=s.pair.nutrition.fixture;
  if (!Array.isArray(catalog?.foods) || catalog.foods.length>64) fail('source_invalid');
  // Frozen validation owns all eligibility, allergies, exclusions, source periods and recipes.
  P.inspect(s.pair,s.clock);
  N.catalog(catalog,s.clock);
  const rules=N.context(intake,catalog,s.clock);
  const binding={actor:v.actor,workspace:v.workspace,session:ctx.session,viewVersion:v.version,
    sourceHash:hash(s),catalogId:catalog.id,catalogVersion:catalog.version,catalogHash:hash(catalog)};
  return {v,s,catalog,intake,rules,binding};
}
function bind(ctx) {
  return run(ctx,()=>{
    const c=checked(ctx);
    return {ok:true,reason:'ok',synthetic_only:true,binding:c.binding,
      foods:c.catalog.foods.map(f=>({id:f.id,version:f.version,name:clone(f.name)})),
      current:{favorites:clone(c.intake.favorites),excluded:clone(c.intake.excluded)}};
  });
}
function prepare(ctx,input) {
  return run(ctx,()=>{
    const c=checked(ctx);
    if (!exact(input,['actor','workspace','session','binding','selection']) ||
        !exact(input.selection,['favorites','excluded'])) fail('payload');
    if (input.actor!==c.v.actor || input.workspace!==c.v.workspace || input.session!==ctx.session) fail('actor');
    if (!exact(input.binding,Object.keys(c.binding)) || !equal(input.binding,c.binding)) fail('stale');
    const data={training:clone(c.s.pair.training.fixture.intake),nutrition:clone(c.intake)};
    for (const key of ['favorites','excluded']) {
      const values=input.selection[key];
      if (!Array.isArray(values) || values.length>c.catalog.foods.length ||
          Object.keys(values).length!==values.length ||
          new Set(values).size!==values.length ||
          !values.every(id=>typeof id==='string'&&c.catalog.foods.some(f=>f.id===id))) fail('payload');
      data.nutrition[key]={status:'known',value:clone(values)};
    }
    if (equal(data.nutrition,c.intake)) fail('unchanged');
    N.context(data.nutrition,c.catalog,c.s.clock);
    const pair=clone(c.s.pair);
    pair.nutrition.fixture.intake=clone(data.nutrition);
    P.inspect(pair,c.s.clock);
    const request={action:'intake',data};
    // Exercise the existing pure transition, never dispatch or persist its result.
    D.transition(c.s,request,'member');
    return {ok:true,reason:'prepared',synthetic_only:true,binding:c.binding,request};
  });
}
module.exports=Object.freeze({bind,prepare,label});

