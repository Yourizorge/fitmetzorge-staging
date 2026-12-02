# Phase 6E Server Integration Register
## Gezamenlijke productreview en integratievoorbereiding — 2 december 2026

Actuele basis `ff7b85f85110ad8a9eac5915c3475740b3c97eb9`,
`product-parallel-next`; onderstaande oudere secties blijven historisch.
Nieuwe gebruikersflow: bewust blijven of verlaten bij onopgeslagen invoer tijdens
tab-, werkruimtekeuze- of taalwisseling. Geen autosave, automatische bevestiging
of grotere backendbevoegdheid. Selectie/masterplan en UI-bewijs staan in
`PRODUCT_COHESION_20261202.md`; één gezamenlijke integratievoorbereiding en
onafhankelijke contractreview in `PRODUCT_COHESION_INTEGRATION_20261202.md`.

| Onderdeel | Bereikbaar via normale navigatie | Opslagvorm in huidig bewijs | Bestaande backendroute | Actuele integratiestatus |
| --- | --- | --- | --- | --- |
| Herstelconcept en conflictvergelijking | Herstel → opslaan; na bevestigd conflict de bestaande conceptbalk → opnieuw beoordelen | Echte IndexedDB voor concept; serverstaat in fixturegeheugen | `GET /api/today`; `POST /api/action` recovery; herbeoordelen/rebasen is eerst lokaal, versturen afzonderlijk | UI/pure contractbewijs; actuele echte PG/Auth pending |
| Verbindingsstatus | Bovenbalk → Verbinding controleren | Alleen browserstatus; concept blijft IndexedDB | `GET /api/today`, nooit automatische action-POST | HTTP gesimuleerd; actuele echte connectie/sessie pending |
| Trainerzoeken en filters | Trainer → Cliëntwerkruimtes → zoeken/fase/openen | Filters in aanmeldsessie; alleen ontvangen workspaceprojectie | `GET /api/today` met serverselectie; geen nieuwe zoek- of bevoegdheden-API | UI-filterbewijs; echte toewijzing/RLS op actuele bron pending |
| Registratiehistorie | Historische 6E-12-werkruimte → Training → historie/versie | Gelezen snapshots uit echte pure registration-transities in previewgeheugen | `GET /api/today` → `RegistrationStore.read`; geen schrijfroute voor alleen bekijken | Oude snapshots lokaal gecontroleerd; actuele duurzame herlezing pending |
| Eetmomentvoorstel | Route B → Voeding → eetmoment kiezen/controleren → voorstel; Review → bevestigen/toepassen | Pure domeintransities, fixturegeheugen en fixture-receipts | `POST /api/action` edit `{domain:nutrition_moment,value}`, daarna afzonderlijk confirm/apply | Geen gegeten-registratie of echt serverbewijs; integratie pending |
| Toestemming bekijken/intrekken | Account → huidige werkruimte → gevolgencontrole → apart intrekken | Fixturegeheugen; historie en bestaande lokale concepten behouden | `POST /api/action` revoke; daarna expliciete today-herlezing | Workspacegebonden, geen accountbrede intrekking; echte Auth/DB pending |
| Workout controleren/afronden | Historische 6E-12-werkruimte → Training → opslaan → afrondingsreview → bevestigen | Pure workout12-transities/closures in fixturegeheugen | `POST /api/action` start12/register12/finish12 → journey-enabled RegistrationStore | Alleen bestaande historische lifecycle; minimale hosted slice bevat finish12 niet; integratie pending |

De gezamenlijke preview gebruikt bestaande appcomponenten en normaal navigeerbare
werkruimtes. Refresh behoudt fixtureprocesstaat zolang het proces leeft; dat is
geen duurzame databaseopslag. Auth/cookies blijven expliciet gesimuleerd. Nieuwe
navigatie bewaart geen onopgeslagen velden als nieuw IndexedDB-concept.

De routes delen Host/Origin/CSRF/sessiegrenzen, servergemonteerde werkruimtes en
request-ID/verwachte versie. Beide echte adapters controleren consent vóór
idempotency-replay en live sessie vóór workspacewrites. Toestemming in de ene
werkruimte is niet automatisch toestemming/intrekking in de andere.

Onafhankelijke tests: **27 Python-handler/adaptercontracttests + 8 pure
kruiscontracttests PASS**, niet opgeteld bij historische of overlappende suites.
Geen socket, PG, Auth-stack of hosted test gestart. Database/RLS/commit/cleanup-
bewijs blijft open. Main heeft `test_product_cohesion_contract.py` en
`product_cohesion_contract.test.cjs` opgenomen in de definitieve
`ci.py`/`release_train.py`-bronbinding en testuitvoering.

Definitieve lokale inventaris-/contractcontrole na herstel van oorspronkelijke
LF in uitsluitend beide inventarisbestanden: **96/96 PASS**, bron vóór/na gelijk.
De eerdere 65/66-meting met veranderende bron en 95/96-meting met lang temp-pad
blijven historisch afgewezen. Finale receipt en het opnieuw gegenereerde
104-bestandenplan staan in `PRODUCT_COHESION_INTEGRATION_20261202.md`.
Geen echte PG/Auth-proef uitgevoerd en geen backendtoelating afgeleid.

Aanvullende lokale review: de protocoladapter kon de primaire SQL-/domeinfout
vervangen door een observer- of closefout. Minimaal hersteld in `protocol.py`;
**17 protocoltests PASS**, inclusief interrupt, rollback- en closefouten,
onbekende commituitkomst en gesanitiseerde secundaire metadata. Dit is lokaal
foutafhandelingsbewijs, geen bewijs van een echte databasetransactie.

Concrete vervolgrens: één geselecteerde, brongebonden echte productproef op een
toegelaten wegwerpstack met `full_day21=False`. De oudere brede
`database_tests.run` zet deze vlag aan en is niet ongewijzigd geschikt. Geen
componentpoging, budget of 6E-21-acceptatie wordt door dit register verleend.
**Alle zeven functies: INTEGRATION-PENDING. 6E-11 READY=false.**

## Volgende producthandeling — selectie vóór bouw, 2 december 2026

Basis `db42c36365b96bc777c3eb12c5f2d3822d31877f`, schone productwerkboom.
Keuze: **de bestaande 6E-12 workoutregistratie bewust afronden na controle van
opgeslagen sets en onopgeslagen invoer**. Masterplan `MASTER_BUILD_PLAN.md:1004–1025`
(Training Engine: workout completion, setregistratie en offline-safe gedrag).
`ui.js::renderRegistration` biedt al start/opslaan/afronden, maar de generieke
actiehandler verstuurt `finish12` direct. Daardoor ontbreekt de controle op
onopgeslagen velden en de uitleg dat gedeeltelijke registratie geen volledig
uitgevoerde workout bewijst. `workout12.cjs::transition` en `registration_store.py`
bieden de bestaande opslag-/afrondingsroute; deze blijven ongewijzigd.

De nieuwe UI laat vóór afronden de opgeslagen aantallen zien, blokkeert afronden
bij onopgeslagen invoer, bewaart invoer bij terugkeer/fouten en bevestigt alleen
een passende herlezen closure. Geen automatische save, start of afronding.
Scope uitsluitend `journey12`/`finish12`; algemene `finish_workout`, `record` en
`finish_day` blijven uitgesloten 6E-21. Geen huidige-plansessie of trainerbevoegdheid
wordt verzonnen. Bestaande vijf verbeteringen en consent blijven behouden.

Review hergebruikt de bestaande preview met een expliciet workoutprofiel op
poort **18780**: HTTP/Auth gesimuleerd, echte pure bestaande 6E-12 transities in
procesgeheugen. Duurzame actuele PG/Auth-integratie blijft INTEGRATION-PENDING.
Nieuwe logs alleen `supabase/.temp/product-next-health-20261202/`.

Implementatie bronbevroren voor Main: **261 pure tests PASS, 0 fouten/skips**,
**281 echte Edge-browserchecks PASS**, zes combinaties en zeven screenshots;
Main's visuele inspectie PASS: NL mobiel en DE donker desktop, leesbaar zonder
overflow. Rapport `PRODUCT_WORKOUT_FINISH_20261202.md` bevat
de begrensde gebruikersroute, de exacte hashcontrole en de opslaggrenzen.
Geen volledige-workoutclaim uit gedeeltelijke registratie; actuele echte
Auth/DB-integratie blijft INTEGRATION-PENDING.

## Actuele productkandidaat — 2 december 2026

Deze aanvulling gebruikt het bestaande register. De oudere secties hieronder
blijven historisch; hun bewijs is geen actuele integratieverklaring. Productbasis:
`d13f5db664f78f88745998866411bf0f344e700a`, branch `product-parallel-next`.

| Functie | UI klaar | Opslagvorm in huidig bewijs | Echte Auth/DB voor actuele bron | Open afhankelijkheid |
| --- | --- | --- | --- | --- |
| Herstelconcept opnieuw beoordelen | Edge/IndexedDB UI-PASS, zie `PRODUCT_PARALLEL_DRAFT_REVIEW_20261129.md` | Echte IndexedDB voor lokaal concept; gesimuleerde HTTP/Auth en serverstaat in UI-proef | Nee | Bestaande echte serverroute + voorbereide directe DB-asserties nog op dezelfde actuele bron uitvoeren |
| Expliciete verbindingshercontrole | UI-PASS, zie `PRODUCT_CONNECTION_AND_INTEGRATION_20261201.md` | Alleen actuele browserstatus; geen durable verbindingsclaim; HTTP/Auth gesimuleerd | Nee | Bereikbaarheid van echte toegestane app/Auth in actuele integratieproef |
| Trainerwerkruimtes zoeken/filteren | UI-PASS, zie `PRODUCT_TRAINER_DIRECTORY_20261202.md` | Filters in sessiegeheugen; toegewezen-workspaceprojectie via gesimuleerde HTTP/Auth | Nee | Actuele servertoewijzing, rolcontrole en RLS opnieuw brongebonden bewijzen |
| Registratiehistorie bekijken | BROWSER-PASS, zie `PRODUCT_REGISTRATION_HISTORY_20261202.md` | Alleen gelezen snapshot; fixturewaarden uit bestaande pure domeintransities, geen nieuwe opslag | Nee | Bestaande registratiebackend aanwezig; actuele Auth/DB-herlezing nog pending |
| Eerste geplande eetmoment wijzigen | BROWSER-PASS, zie `PRODUCT_MEAL_MOMENT_20261202.md` | Echte pure domeintransities, maar servertoestand/idempotencyregister alleen in previewprocesgeheugen | Nee | Echte bestaande `edit`/`confirm`/`apply`-routes nog op actuele bron uitvoeren |
| Werkruimtetoestemming intrekken met gevolgencontrole | Functioneel en visueel Edge-PASS; 132 pure tests en 250 browserchecks, zie `PRODUCT_WORKSPACE_CONSENT_20261202.md` | Gesimuleerde HTTP/Auth; echte pure domeintransities in procesgeheugen; bestaand concept in echte IndexedDB behouden | Nee | Bestaande `revoke`-route met actuele Auth/DB, duurzame herlezing en accountisolatie nog uitvoeren |

Historische echte PG17/GoTrue-appintegratie bestaat voor **oudere** bron
`5c6ca4aa57621a15c71afde006c90b0063eac138`, run `41474475311`, beschreven in
`PHASE6E_PARALLEL_RESULT_20261102.md:171`. Zij geldt niet automatisch voor de
bovenstaande gewijzigde code. Geen rij hierboven claimt actuele echte integratie.
Echte productintegratie blijft **INTEGRATION-PENDING**, 6E-21 en real-member AI uit.

### Geselecteerde volgende gebruikershandeling — vóór implementatie

**Toestemming voor de huidige werkruimte vanuit Account intrekken, met
gevolgencontrole en bevestigde eindstatus.** Masterplanbron:
`MASTER_BUILD_PLAN.md:1158` (Account & Privacy, privacy/toestemmingen).

Op de productbasis toont `account_center.js`, functie `panel`, alleen de
toestemmingsstatus. Er is daar geen intrekhandeling. Bestaande `revoke`-knoppen
elders in `ui.js` verzenden direct; zij bieden geen gevolgen-/werkruimtecontrole
en geen annulering vóór verzenden. De bestaande domeinactie is wel beschikbaar
in `domain.cjs` en `registration12.cjs`.

De nieuwe flow voegt de Account-ingang en een gemeenschappelijke controle vóór
de bestaande intrekactie toe. Annuleren/openen bewaart invoer; alleen expliciete
bevestiging verzendt. Historie en lokale concepten blijven behouden. Een verloren
antwoord of mislukte herlezing wordt niet als bevestigde intrekking gepresenteerd.
De functie is werkruimtegebonden, geen nieuwe Health-/AI-/foto-/trainerconsent,
geen accountverwijdering, algemene uitlogactie of heractivering.

Opslag: de bestaande backendroute blijft verantwoordelijk. De lokale review
gebruikt de bestaande loopbackpreview met duidelijk gesimuleerde HTTP/Auth en
toestand in procesgeheugen; echte IndexedDB alleen waar bestaande concepten
worden gecontroleerd. Geen nieuwe backend of opslagautoriteit. Nieuwe logs
uitsluitend in genegeerd `supabase/.temp/agent-product-consent-20261202/`;
reviewpoort **18778**, bestaande previews blijven onaangeraakt.

Afgerond: Account-ingang en alle bestaande intrekknoppen delen dezelfde controle.
Main bevestigde functionele én visuele browsercontrole op de gecorrigeerde bron:
250 checks inclusief 10 korte regressiechecks en 35 geometriechecks. De eerdere
215-checkrun blijft functioneel PASS / visueel FAIL; 131/215 zijn geen extra tests.
Actuele echte backendintegratie blijft INTEGRATION-PENDING.

---

2026-10-12. Current staging integration addendum, not a new product package.

The owner has lifted the support-answer dependency for SU-487979. Historical
support-hold reports and frozen receipts remain unchanged as historical evidence.
Technical proof gates still apply. 6E-11 remains TECHNICAL NO-GO; 6E-21 remains
READY FOR OWNER REVIEW, not owner-accepted or frozen.

Machine-readable detail: [_offline register](../_offline/phase6e11/integration_v1/register.json).
It covers every package0-20 once, distinguishes11 from accepted packages, and
records frontend/server/RLS/Edge/notification/dependency/test/rollback fields.
The 54 local admission/checklist tests are NOT server authorization or proof that
a supplied receipt is authentic. Only independently checked, hashed hosted
receipts may populate the checklist. No browser can grant an admission.

## Integration Map

| Accepted source | Remains frontend | Required synthetic server increment |
| --- | --- | --- |
| 0-2 | Warning/concept copy, clarification, reliable facts | Verified message/context/consent binding and purpose-limited O5 lifecycle; access, facts, recommendations and execution separate |
| 3-6 | Planned/actual/next/reason display | Versioned trainer authority, goals, snapshots, W1/W2, exact unit/self-report validation |
| 7-8 | Dual-route controls and diffs | Server A/B authority, catalog bounds, independent approvals and atomic application |
| 9-10 | Existing test login/window UI | Historically accepted backend exists; new11 claims require new proof, not reuse of old acceptance |
| 12 | Registration/reflection and history view | First next slice: durable synthetic registration revisions with original session/goal/plan snapshots |
| 13 | Proactive source/comparison card | Versioned comparable source windows, durable dedupe and stale-card retirement |
| 14 | Bounded change review | Current explicit rule/option authority, atomic new plan versions and approval invalidation |
| 15 | Editable B intake | Versioned required fields, consent, allergy exclusions, catalog matching; A unchanged |
| 16 | Training editor | Whole-plan exercise/set/unit/rule validation, separate RIR/RPE and null/zero |
| 17 | Nutrition editor and totals | Exact recipe/product/portion versions and calculations; no invented targets or substitutions |
| 18 | Joint review | Atomic training/nutrition aggregate; failures cannot publish one half |
| 19 | Agenda, registrations and check-ins | Versioned occurrences, source comparisons and allowed cadence; timezone/scheduling contract still needed |
| 20 | Coherent Today view | Authorized version-bound read model, source invalidation and minimal deduplicated in-app events |

Installed foundation11 includes private workspaces, source_versions/source_heads,
plans/proposals, B state/versions, events/inbox, M41 intents and M42 receipts.
These do NOT constitute storage implementations of12-20. Native metadata currently
shows0 workspaces,0 active11 windows,0 M42 receipts and disabled bridge controls.
Three registered synthetic identities and nine historical windows remain preserved.

## First Executable Slice After The Edge Gate

Target registration-12, not bulk publication of demos:
1. Finish corrected Edge read-only identity/TLS/rollback proof, then required
   synthetic Auth/request/audit proofs using the existing M42 contracts.
2. Specify additive private registration/revision storage keyed to synthetic
   workspace/member/session snapshot. Exact goal/plan/exercise/set references
   remain immutable. A correction creates a new revision, not a rewritten record.
3. Port existing accepted12 validators, not new training/nutrition advice.
   Preserve planned versus actual, null versus zero, independent RIR/RPE.
   Do not silently incorporate unaccepted21 full-workout/day extension.
4. Bind every mutating request to validated server actor/session, source versions,
   consent, idempotency key and canonical payload hash. No browser role authority.
   A requires member/trainer/separate apply; B member/separate activate.
5. Locally/CI prove clean additive build, private grants/RLS and exact write sets.
   Then one scoped hosted sequence proves refresh/relogin, wrong-person denial,
   concurrency/stale basis, duplicate requests, rollback and immutable history.
6. Publish only that gated synthetic slice after complete pairs and cleanup proof.
   No migration for this slice was created or applied in the present diagnosis.

## Common Security And Test Gates

Authenticated server identity is necessary but insufficient: verify live session,
synthetic participant/window, route, relationship, consent, source/rule versions
and scoped operation. Do not use editable user_metadata or a service key in the UI.
No real-member rows may be admitted as synthetic test fixtures.

Every action requires prior allowed INSERT/UPDATE/DELETE rows, exact transaction
witness and sealed scoped before/after pair. Unexpected/missing writes block the
next action and cleanup. Preserve deletes in audit. No heavy whole-database scan
after each action. A final stable protection check remains necessary; metadata
counts are not its replacement.

Auth generate_link/verify/refresh/logout/control-create/control-delete need
separate proven synthetic routes. Unprovable optional account routes remain
technically excluded. No global owner/member logout, unproven cascade or
management writes to managed Auth tables.

For each slice: restart/refresh/relogin; cross-member/route denial; expiry/revocation;
missing/conflicting source; same-key replay versus changed payload; concurrent
version conflict; fault after each write; exact old/new immutable history;
approved restoration as NEW version; scoped delete and protected-data preservation.
Notification work is a later transactional in-app outbox, never a claim that a
browser-memory card already runs in the background.

Rollback: disable the new synthetic entry first, preserve evidence and histories,
then restore an eligible earlier choice through a new version with fresh required
approvals. Delete only owned temporary fixture IDs after complete audit pairs.
No destructive downgrade, migration-history rewrite or frozen-source replacement.

## Unchanged Content Boundaries

D1-D12, O1-O5 and all later accepted choices remain binding. No general health
subscription/access block, automatic trainer health sharing, medical clearance
from self-report/time/deletion, invented norms, calorie formulas or human medical
approval service. Missing rules remain missing.

Synthetic training/nutrition values are not expert validated. Medical, training,
nutrition, privacy, legal and NL/EN/DE review remain relevant before real use.
Provider processing additionally needs the accepted consent/DPA/DPIA/ZDR/EU-route
and cost conditions. None is activated by this integration register.

External AI calls/cost:0 / EUR0.00. Real-member AI enabled:NO. Production touched:NO.

## Selected executable composition — 2026-12-02, product base 6c93f20

The seven product features retain their previous INTEGRATION-PENDING status.
A new selected runner now implements the shared server action sequence without
calling the broad `ci.py` / `database_tests.run(full_day21=True)` or old Auth
bootstrap. Source: `selected_integration_runner.py`,
`selected_integration_backend.py`, `selected_integration_browser.cjs` and
`test_selected_integration_runner.py` under `_offline/phase6e_server_v1/`.

| Increment | Executable selected scope | Release/integration state |
|---|---|---|
| I0–I1 | Original-proof/source/register/budget gates; exact context identity callback | BLOCKED: new bounded admission and current-source PG17/Auth/47-build proof |
| I2 | Six owned synthetic workspaces, exact transactional inserts and original revisions | PREPARED: four registered local actors/subjects and independent control required |
| I3–I4 | Same-source Route A/B HTTP actions, separate registration12/workout12, refresh/relogin/history and bounded read-only browser navigation | PREPARED: actual context and independent Auth/terminal witness missing |
| I5 | Existing domain transitions, exact denials, scoped audit/IO checks and RLS query paths | OFFLINE CONTROL TESTED ONLY: real expiry/revocation/concurrency/uncertain-commit matrix remains a mandatory external gate |
| I6 | Stop, scoped application deletes with retained audit, postmeasurement and bounded closeout | PREPARED: Auth deletion, subject cleanup, independent absence/control/WAL/private readback still require real proof |

The explicit full register has 142 steps; every step needs a proven positive
cost bound and reserved safe closure. No fake test allocation is an execution
budget. App audit does not establish Auth/background write coverage. An absent
original witness, pair, known-cost bound, safe cleanup or source binding blocks
the corresponding execution. Existing internal-network and loopback constraints
remain unchanged; the narrow context/Auth bridge is not silently implemented by
reusing the old ten-health-poll bootstrap.

Detailed orchestration, real/fake distinction and remaining gate interfaces are
in `PRODUCT_COHESION_INTEGRATION_20261202.md`. There was no actual stack start,
CI dispatch, hosted access, migration, commit/push or Pages publication.
Package 21 remains disabled. READY=false.

Selected-runner offline verification: 63/63 PASS (46 new checks plus 17 existing
protocol regressions), unchanged bound source, no real stack/browser execution.
Private ignored receipt: `supabase/.temp/selected-integration-agent4-20261202/review-r4/receipt.json`.
Its source-bound plan remains PREPARED_NOT_EXECUTED. App cleanup authority is
granted only after the current run's fixture insert pair is durably validated;
an existing fixture collision never becomes permission to delete old evidence.

## Current product follow-up — 2026-12-02

The same candidate now connects notification review, the shared Route A view and
the Route B intake/save/build/confirm/apply journey. Source corrections invalidate
old approvals; saved source order, active plan and previous history are retained.
Browser checks use explicit synthetic HTTP/Auth and process-memory state. They
are working UI paths, not a new complete backend integration.

I5 now has an executable selected security matrix for scoped/foreign access,
expiry/revocation, concurrent CAS, unknown commit and owned cleanup. Its original
file reader uses the existing immutable-byte and numeric-IO readers. Real producer,
Auth-delete, protected-control, terminal and WAL gates remain unverified and
fail closed. The selected cleanup now costs one additional metered ownership-lock
SELECT; no existing execution budget has been enlarged.

See `PHASE6E_STAGING_COMPLETION_20261202.md` for the current work register and
`PRODUCT_COHESION_INTEGRATION_20261202.md` for the latest scoped test outcomes,
including the retained timeout and its separate same-source successful replay.
No current-source CI, hosted release, main merge, Pages change or owneracceptance
is implied. Current-candidate fields in `work_register.json` now make this
distinction explicit while retaining the historical CI information.
