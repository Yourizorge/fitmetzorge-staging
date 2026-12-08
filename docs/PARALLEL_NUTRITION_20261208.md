# Parallel nutrition — synthetische catalogusadapter

8 december 2026. Bestaande productwerkboom, branch `product-parallel-next`,
start- en eind-HEAD `66d6121`. **LOCAL SYNTHETIC PASS; MAIN INTEGRATION PENDING.**
Deze levering schrijft alleen dit rapport en
`_offline/phase6e_server_v1/parallel_nutrition_v1/`.

## Gebouwd en hergebruikt

Een pure, synchrone CommonJS-adapter levert zoeken, exacte barcodeherkenning,
recente producten en favorieten. Geen nieuwe voedings-UI, reviewdialoog,
portieberekening, applicatiekopie, opslag of providerroute.

Gelezen broncontracten:

- `AGENTS.md`; de specifiekere offline opdracht bepaalt deze werkgrens.
- `docs/MASTER_BUILD_PLAN.md`, Nutrition Engine en open besluit over copy recovery;
  `docs/MASTERPLAN_REMAINING_EXECUTABLE_20261203.md`, catalogus-/kopieerrijen.
- `docs/PHASE6E17_STATUS_AND_CONTRACT.md` en
  `docs/PHASE6E17_FREEZE_RECEIPT.md`; idem 6E-18. De receipts bevestigen uitsluitend
  offline/synthetische acceptatie; oude pending-koppen zijn historisch.
- `docs/PRODUCT_NUTRITION_MAIN_REVIEW_20261203.md` en
  `docs/PRODUCT_NUTRITION_PLAN_REVIEW_20261203.md`: bestaande bediening blijft intact.
- `docs/PHASE4_NUTRITION_PRODUCT_CONTRACT_SCHEMA_SLICE1.md`, §§11–14;
  `docs/PHASE4_NUTRITION_FUNCTIONAL_SLICE3.md`;
  `assets/phase4-nutrition-slice2.js` en `assets/phase4-nutrition-slice3.js`.

De adapter importeert de bestaande frozen 17-validator, 18-bronkoppeling en de
pure kandidaattransitie. Alle productnamen, aliases, ingrediënten, allergenen,
may-contain, per-100-waarden en portiegrenzen komen uit de aangeleverde bestaande
catalogus. Geen nieuw nutriënt, portie, doel, recept of allergie-uitzondering.
De bestaande validator controleert bronnen, intake, doel en huidig/voorgesteld plan.

Zoeken gebruikt NFKC, samengevoegde witruimte en hoofdletterongevoelige vergelijking
van ID, bestaande aliases en NL/EN/DE-namen. Exacte naam gaat vóór prefix, daarna
deelstring; ID bepaalt gelijke rang. Geen fuzzy- of merkgegevens verzonnen.
Catalogus maximaal 64 producten, 64 expliciete referenties per bronlijst, 20 per
pagina, zoekterm maximaal 160 tekens. De huidige bron bevat acht testproducten.

Barcode gebruikt de bestaande Phase4-checksum en GTIN-14-padding; een onafhankelijke
test vergelijkt de pure helper met de daadwerkelijk gelezen Phase4-functie.
De invoergrens is bewust strikter: alleen tekst met 8/12/13/14 cijfers, buitenste
spaties toegestaan. Geen numerieke conversie of verwijderen van letters/streepjes.
Onbekende exacte barcode geeft `barcode_unknown`, zonder zoeken of externe fallback.
Dubbele genormaliseerde barcode geeft `source_conflict`, ook bij hetzelfde product.

**Recent** gebruikt uitsluitend expliciete synthetische observaties met tijd,
product-ID en exacte versie. Nieuwste eerst, ID als tie-break, één resultaat per
product. Een gepland product is nooit een consumptie-observatie. Dit is geen nieuwe
dagregistratie: de fixturebron introduceert uitsluitend herkenbaar synthetische
testobservaties. **Favorieten** projecteert de bestaande intakevoorkeuren, inclusief
gesloten aliasresolutie; dit is geen tweede bookmark-opslag. Een favoriete allergie
blijft geblokkeerd door frozen 17. Alle vier leesroutes volgen dezelfde uitsluitingen.

## Exacte caller-API

Module: `_offline/phase6e_server_v1/parallel_nutrition_v1/adapter.cjs`.
Exports: `bind`, `read`, `prepareEdit`, `normalizeBarcode`, `label`, `LIMITS`.

Alle functies zijn synchroon. Context:

```js
const ctx = {
  view,                 // huidige model.view(name), member, Route B
  session,              // expliciete sessiegeneratie van de synthetische caller
  source                // onderstaande versiegebonden fixturebron
};
```

`view` is de huidige bestaande kandidaat-envelope met `actor`, `workspace`,
`role:'member'`, `version === state.revision`, `durable:false`, `hosted:false` en
de volledige synthetische kandidaatstaat. De frozen namespacekoppeling naar
`syn21-member`/`syn17-member` wordt gecontroleerd. De envelope-actor is de afzonderlijke
synthetische kandidaat-actor; hij hoeft dus niet letterlijk `syn21-member` te heten.
Trainer, Route A, ontbrekende synthetische markeringen en hosted/durable envelopes
vallen buiten deze adapter. Dit is consistentiecontrole, geen echte autorisatie.

`source` heeft exact deze velden:

```js
{
  id: 'syn-nutrition-discovery-v1', version: 1, synthetic_only: true,
  actor: view.actor, workspace: view.workspace, person: view.state.person,
  catalogId, catalogVersion, catalogHash, // domain.cjs::hash(catalog)
  at, expires,                         // gehele synthetische bronklokwaarden
  barcodes: [{barcode, food, foodVersion}],
  recent: [{food, foodVersion, at}]
}
```

`barcodes:null`/`recent:null` betekent ontbrekende bron; `[]` betekent expliciet leeg.
Alle referenties moeten op de exacte huidige catalogusversies aansluiten. Een stale
recent of barcode wordt niet stil naar een nieuwe versie omgezet. Recente observaties
mogen niet na het bronmoment liggen. Favorieten komen uit de gevalideerde intake.

Executable voorbeeld vanuit de productroot, uitsluitend een in-memory fixture:

```js
const A = require('./_offline/phase6e_server_v1/parallel_nutrition_v1/adapter.cjs');
const F = require('./_offline/phase6e_server_v1/parallel_nutrition_v1/fixtures.cjs');
const M = require('./_offline/phase6e_server_v1/meal_moment_preview.cjs');
const model = M.createModel('cohesion'); // start geen server
const view = model.view('next3');
const ctx = {view, session:'syn-review-session-1', source:F.syntheticSource(view)};
const bound = A.bind(ctx);
if (!bound.ok) throw Error(bound.reason);
const common = {
  actor:view.actor, workspace:view.workspace,
  session:ctx.session, binding:bound.binding
};
const page = A.read(ctx, {
  ...common, mode:'barcode', query:'00000024', limit:20, offset:0
});
if (!page.ok) throw Error(page.reason);
const prepared = A.prepareEdit(ctx, {
  ...common,
  selection:{meal:0, item:0, food:page.items[0].food,
    foodVersion:page.items[0].foodVersion, grams:200}
});
```

De twee codes in `fixtures.cjs` zijn expliciete testidentifiers voor rice/potato,
geen echte verpakkingsidentiteit. De recente observaties zijn eveneens expliciete
testdata. Deze fixturehelper hoort niet in een echte product- of providerimport.
De 200 gram in het voorbeeld is een expliciete callerkeuze; de adapter kiest geen
portie en verandert ingevoerde grammen niet bij een productselectie.

Voor `read` zijn alle acht velden na context verplicht: de vier `common`-velden
plus `mode`, `query`, `limit`, `offset` (acht velden totaal).
Modes: `search`, `barcode`, `recent`, `favorites`. Voor recent/favorites is
`query:''` verplicht, voor barcode `offset:0`. Een pagina bevat `items`, `total`,
`nextOffset`, `binding`, `ok`, `reason`, `label`. Elk item bevat exacte
`food`/`foodVersion`, catalogus-/regelversies, namen, aliases, ingrediënten,
allergenen/may-contain, `per100`, `basis`, `unit`, `category`, `bounds` en
`validation:'synthetic_unreviewed'`. Geen berekende of standaardgramwaarde.

Een geslaagde `prepareEdit` levert uitsluitend:

```js
{
  ok:true, reason:'ok', label, binding,
  request:{action:'edit', data:{domain:'nutrition_item',
    value:{meal, item, food, foodVersion, grams}}}
}
```

De adapter voert de bestaande pure `domain.transition` uit als preflight en gooit
de teruggegeven kopiestaat weg. Daardoor gelden ook hele-plangrenzen en intrekking
van eerdere goedkeuring. Hij bewaart/verzendt/activeert niets. Main kan na de bestaande
review de aanvraag in de bestaande envelope plaatsen:

```js
{
  workspace: currentView.workspace,
  version: currentView.version,
  request_id: originalRequestId,
  request: prepared.request
}
```

Vóór deze stap moet Main dezelfde selectie opnieuw controleren tegen de **huidige**
context en oorspronkelijke binding. Behoud de exacte envelope bij onzekere uitkomst;
de bestaande kandidaat verwerkt idempotency. Geen nieuwe UUID of nieuwste versie
op een retry plakken. Bevestigen en toepassen blijven afzonderlijke bestaande acties.

`bind/read/prepareEdit` leveren bij afwijzing `{ok:false,reason,label,items:[]}`,
zonder resultaten, request of binding uit een andere actorcontext. De redenen hebben
NL/EN/DE-labels. Een lege geldige pagina is `ok:true,reason:'empty'`.
Bindings omvatten de JSON-weergave van de volledige actuele envelope, sessie en
broninhoud: ook wijziging zonder versiebump, sessiewissel of goedkeuring maakt een
oude selectie stale. Een caller die bewust een oude context blijft aanleveren kan
hiermee geen actuele serverautoriteit bewijzen; Main moet een actuele snapshot leveren.

## Kopiëren en dagvervanging: expliciet geblokkeerd

Geen copy-/replace-actie toegevoegd. Het bestaande Phase4-contract specificeert
meal add/merge met stabiele operation-ID; lege bestemming bevestigen en transactioneel
kopiëren; niet-lege dag expliciet add/replace/cancel; replacement atomair. Hetzelfde
contract vereist nog een undo/recovery-record of gelijkwaardig veilig herstel vóór
implementatie. Het masterplan vermeldt dit nog als open besluit. De kandidaat heeft
geen copy-transitie. Bestaand versieherstel van een plan specificeert geen herstel
van vervangen daadwerkelijke dagregistraties.

Ontbrekende concrete policy: welke bron-/bestemmingsversies en oorspronkelijke
registraties het herstelrecord vastlegt; wie het mag herstellen; gedrag bij nieuwe
registraties na vervanging; precies-once herhaling en herstel na onbekende commit;
behoud van oorspronkelijke snapshots/audit en bewaartermijn van herstelbewijs.
Deze levering kiest daarvoor geen waarden of gedrag. Ook geen gedeeltelijke
maaltijd-/dagcopy die deze grens omzeilt. `copy_policy_blocked` is beschikbaar als
vertaalde reden; copy blijft een ongeldige `read`-mode en er is geen write-API voor.

## Uitgevoerde verificatie

Vanuit de productroot:

```powershell
node --require ./_offline/phase6e_server_v1/parallel_nutrition_v1/offline_guard.cjs _offline/phase6e_server_v1/parallel_nutrition_v1/verify.cjs
```

De runner voert uit:

```text
node --require <absolute offline_guard.cjs> --test --test-concurrency=2 --test-timeout=15000 --test-reporter=tap
  _offline/phase6e_server_v1/parallel_nutrition_v1/adapter.test.cjs
  _offline/phase6e_server_v1/parallel_nutrition_v1/candidate.test.cjs
  _offline/phase6e_server_v1/nutrition_plan_fixture.test.cjs
  _offline/phase6e_server_v1/nutrition_plan_review.test.cjs
```

**220/220 PASS, 0 failures/skips/cancelled, exit 0.** 83 nieuwe adaptertests,
4 nieuwe kandidaatkoppelingstests en 133 bestaande voedingsfixture-/reviewtests.
79 dependency-/test-/UI-bronbestanden hebben dezelfde SHA256 vóór en na de run.
Receipt, originele TAP-uitvoer en stderr:
`_offline/phase6e_server_v1/parallel_nutrition_v1/evidence/2026-12-08T08-48-18-155Z/`.
De runner schrijft iedere herhaling naar een nieuw subpad binnen het eigendom.

De tests behandelen conflict, stale, ontbrekende bron/waarde, onbekende barcode,
verkeerde actor/werkruimte/sessie, exact versiegebruik, allergieën/may-contain,
favorietconflict, portie-/hele-plangrenzen, nul versus ontbrekend, inputimmutabiliteit,
NL/EN/DE, exact retry, gewijzigde replay, nieuwe goedkeuring en afzonderlijke apply.
De echte bestaande kandidaatmodelcode wordt als in-memory fixture gebruikt; de
server wordt niet gestart. De testpreloader laat socket/listener-, DNS-, HTTP(S)-,
fetch- of WebSocketpogingen falen, ook als geteste code de uitzondering opvangt.

Eerste losse adapterrun: 80/80. Eerste kandidaatcontrole: 0/4 door optionele
`undefined`-projectievelden waarop de bestaande hashhelper geen JSON kon vormen.
Binding aangepast naar de JSON-wireweergave, zonder vereiste bronvelden aan te vullen;
gerichte hercontrole 4/4, daarna bovenstaande definitieve 220-selectie. Deze runs
worden niet opgeteld. Geen historische receipt of bestaand testbestand gewijzigd.

## Gewijzigde paden en resterende integratie

Nieuw onder `_offline/phase6e_server_v1/parallel_nutrition_v1/`:

- `adapter.cjs`: synchrone lees-/selectieadapter.
- `fixtures.cjs`: expliciete synthetische barcode-/recentbron, bestaande voedingsbron.
- `adapter.test.cjs`, `candidate.test.cjs`: nieuwe controles.
- `offline_guard.cjs`, `verify.cjs`: netwerkslot en reproduceerbare lokale runner.
- `evidence/2026-12-08T08-48-18-155Z/{receipt.json,stdout.tap,stderr.txt}`.

Daarnaast uitsluitend `docs/PARALLEL_NUTRITION_20261208.md`.
Andere parallelle werkbestanden en `work_register.json` zijn niet door deze levering
gewijzigd. Geen shared file, runtime-asset, registratie, migratie of frozen bron aangepast.

Main moet de private module nog expliciet in zijn synthetische kandidaatinventaris
opnemen, een huidige actor/workspace/session-envelope aanleveren, versiegebonden
ontdekkingsbronnen beheren en de bestaande selector/review met deze API verbinden.
Vervolgens aparte browsercontrole en bronbinding van die integratie. De module heeft
geen HTTP-route of browserbundle. Favorietmutaties, duurzame recents, eigen producten,
entitlements, echte catalogus-/providerrechten, logging en copy zijn niet geleverd.
De huidige echte PG/Auth-integratie blijft apart pending; full-day21 blijft uit.

Geen netwerk, echte gegevens/accounts, provider, kostenactie, PG/Auth, hosted run,
commit, push, migratie, nieuwe agent of publicatie uitgevoerd. Geen productie aangeraakt.
