# Lichaamsvoortgang — geïsoleerde synthetische leesadapter

8 december 2026. **SOURCE FROZEN / 80 pure tests PASS.** Bestaande productwerkboom,
branch `product-parallel-next`, start-HEAD `eea5e06`. Main integreert UI/HTTP later
of parallel; echte backendtoelating blijft pending.

Alleen deze vier nieuwe bestanden zijn door deze levering geschreven:

- `_offline/phase6e_server_v1/body_progress_v1/adapter.cjs`
- `_offline/phase6e_server_v1/body_progress_v1/fixtures.cjs`
- `_offline/phase6e_server_v1/body_progress_v1/adapter.test.cjs`
- `docs/PRODUCT_BODY_PROGRESS_20261208.md`

Geen bestaande runtime/frozen bron, oude panelen, badges, UI, HTTP-route, migratie of
gedeeld register aangepast. Geen commit/push/deploy/CI, hosted/PG/Auth, echte data,
nieuwe dependency, agent of kostenactie.

## Werkelijke bronbasis en gekozen lacune

Gelezen: `AGENTS.md`, de actuele aanvulling en functietabel in
`docs/MASTERPLAN_REMAINING_EXECUTABLE_20261203.md`,
`docs/PHASE5_PROGRESS_ARCHITECTURE.md`,
`docs/PHASE5_PROGRESS_IMPLEMENTATION.md`, `assets/phase5-progress.js` en uitsluitend
de lokale definitietekst van
`supabase/migrations/20260831145357_phase5_progress_foundation.sql`.
De masterplantabel noemt expliciet de nog ontbrekende read-only koppeling van
gewicht/lichaamsmaten naar de nieuwe kandidaat. De Phase 5-documenten bevestigen
COMPLETE / OWNER-ACCEPTED / FROZEN, inclusief metrisch/imperiaal en historie.

De minimale ondersteunde bron is de **actieve, gedateerde dashboardhistorie** van
`fmz_phase5_get_progress_dashboard`. Zij is geen volledige tabel-/revisie-export.

| Bron | Ondersteunde velden | Bestaande eenheid |
|---|---|---|
| Gewichtrij | `id`, `log_date`, `updated_at`, `weight_kg` | kg |
| Meetrij | `id`, `log_date`, `updated_at`, zeven onderstaande `*_cm`-velden | cm |
| Dashboard | `timezone_name`, `today`, `window_start`, `window_end`, `access`, `history_window_days`, `history_locked`, `unit_system`, `weights`, `measurements` | expliciet bronvenster en voorkeur |

De zeven meetvelden zijn `waist_cm`, `chest_cm`, `hips_cm`, `upper_arm_left_cm`,
`upper_arm_right_cm`, `thigh_left_cm` en `thigh_right_cm`. Zij mogen afzonderlijk
null zijn; de bestaande tabel vereist ten minste één ingevulde lichaamsmeting.
Gewicht is niet nullable. Getallen blijven canonical `numeric(6,2)`-waarden met
de bestaande SQL-invoergrenzen. Deze technische invoergrenzen zijn geen nieuwe
medische normen, doelen of advies.

De genormaliseerde tabellen bevatten ook `measured_at`, offset, status,
supersedes-links en andere revisiemetadata. **Die velden worden niet door de
dashboardrijen geleverd.** Deze adapter reconstrueert ze niet en accepteert geen
raw archived/superseded tabelrijen als actieve dashboardrijen. `updated_at` blijft
de bestaande expliciete wijzigingstoken; `source_version` is de synthetische
snapshotversie, geen verzonnen native rij-revisienummer.

`notes` en `trend_kg` kunnen in de bestaande RPC-input aanwezig zijn, maar worden
niet geprojecteerd. Hetzelfde geldt voor goal/BMI/strength/recovery/nutrition-
context. Geen BMI, trend, delta, streefgewicht, foto of medische doelberekening.
Historische live-statussen uit de Phase 5-documenten zijn geen nieuwe livechecks.

## Hergebruik eenheden en null-semantiek

De adapter gebruikt exact de bestaande runtimefactoren:

```text
KG_TO_LB = 2.2046226218
CM_TO_IN = 1 / 2.54
```

Canonical kg/cm blijven onveranderd in `raw`. `projected` bevat een afzonderlijke
onafgeronde conversiewaarde met expliciete eenheid. Alleen `text` volgt de bestaande
formattering: één decimaal, locales `nl-NL`, `en-GB`, `de-DE`.

Null wordt vóór conversie apart behandeld en blijft null; geen `Number(null)` en
geen fictieve nulmeting. Strings, ontbrekende meetvelden, niet-eindige waarden,
extra decimalen en ongeldige canonical waarden worden geweigerd. Geen unit-guessing
uit getalgrootte. Geen conversie terug naar opslag en geen eenheidsvoorkeur-write.
De onafhankelijke tests lezen en executeren alleen de bestaande pure
Phase 5-conversie-/formatfuncties om deze semantiek te vergelijken; zij starten
de originele browserruntime niet en wijzigen hem niet.

## Definitieve API voor Main

CommonJS module `body_progress_v1/adapter.cjs` exporteert:

```js
{read, sourceHash, MEASURE_FIELDS}
```

Fixturemodule exporteert uitsluitend `fromView`. Voorbeeld vanuit
`_offline/phase6e_server_v1/`:

```js
const B = require('./body_progress_v1/adapter.cjs');
const F = require('./body_progress_v1/fixtures.cjs');

const {source, expected} = F.fromView(registeredView, {session: serverSession});
const result = B.read(source, expected, {
  unitSystem: 'imperial', // metric | imperial
  language: 'nl'         // nl | en | de
});
```

`sourceHash(source)` levert SHA256 over de volledige, deterministisch gesorteerde
JSON-broninhoud. Het is een vergelijkingstoken, geen handtekening of Auth-bewijs.
Ongeldige niet-JSON-waarden worden niet stil gecorrigeerd.

De envelope is **synthetische adaptermetadata**, geen nieuwe Phase 5-RPC:

```js
source = {
  synthetic_only: true, role: 'member', id: 'phase5-body-progress-v1',
  contract: '20260901-phase5-unit-switch1', version,
  actor, workspace, session, viewVersion, observedAt, consent,
  dashboard: {
    access, history_window_days, history_locked,
    timezone_name, unit_system, today, window_start, window_end,
    weights, measurements
  }
};

expected = {
  actor, workspace, session, viewVersion,
  sourceVersion, sourceHash, now, consent
};
```

`observedAt` en `now` zijn expliciete gehele epoch-milliseconden. Er is geen eigen
klok, veronderstelde actualiteitstermijn of verborgen zonefallback. Main levert de
actuele expected-context, nooit een door de browser geclaimde actor of hash.
Zowel de expected- als bronconsent moet expliciet true zijn. Source/version,
serversessie, actor en workspace moeten exact passen. Gewijzigde inhoud bij
dezelfde versie met een oude expected-hash geeft `stale`.

Succesresponse:

```js
{
  ok:true, reason:'ok', label,
  synthetic_only:true, read_only:true,
  active_rows_only:true, revision_history_available:false,
  unitSystem:'imperial',
  binding:{actor, workspace, viewVersion, sourceVersion, sourceHash},
  source:{
    id, version, contract, observedAt,
    timezone_name, today, window_start, window_end,
    access, history_window_days, history_locked, unit_system
  },
  weightRows:[{
    id, log_date, updated_at, source_version,
    raw:{weight_kg:75.5},
    projected:{weight_kg:{value,unit:'lb',text}}
  }],
  measurementRows:[{
    id, log_date, updated_at, source_version,
    raw:{waist_cm:82, /* alle zeven velden, eventueel null */},
    projected:{waist_cm:{value,unit:'in',text}, /* alle zeven velden */}
  }]
}
```

Keys zoals `waist_cm` blijven canonical veldidentiteiten. Main leest de
**presentatie-eenheid uit `projected[field].unit`**, niet uit de key. Een ontbrekende
waarde is `{value:null,unit:'cm'|'in',text:null}`. Iedere rij heeft dezelfde positieve
`source_version` als `source.version`. Beide rijlijsten tellen maximaal 366 rijen;
grotere snapshots geven een fout en worden niet stil afgekapt. Rijen worden op
kopieën oplopend op `log_date` gesorteerd.

Een expliciet leeg venster geeft `ok:true,reason:'empty'`. Het legitieme bestaande
gesloten Free-venster geeft `ok:true,reason:'history_locked'`, de oorspronkelijke
windowmetadata en lege lijsten. Fouten geven `ok:false`, gesloten `reason` en
NL/EN/DE-`label`, `binding:null`, `source:null`, twee lege rijlijsten en dezelfde
read-only/synthetic flags. Geen gedeeltelijke data of ruwe exceptiontekst.
Redenen omvatten `scope`, `actor`, `stale`, `consent`, `source_missing`,
`source_invalid`, `units`, `time`, `conflict`, `window`, `capacity`, `payload`.

De serversessie is uitsluitend input en komt niet in de resultaatbinding/output.
Main vergelijkt `binding.actor/workspace/viewVersion` en zijn actuele browsercontext
voor/na het verzoek. Eenheden/taal zijn expliciete leesopties; Main controleert ook
of de ontvangen `unitSystem` past bij de gevraagde presentatie.

## Tijd, venster en behoud

Datums zijn expliciete geldige `YYYY-MM-DD`-dagen. `updated_at` vereist RFC3339 met
offset of Z; PostgreSQL-fracties tot zes decimalen blijven in de bronstring behouden
en worden tot microseconden vergeleken met het snapshotmoment. Future snapshots en
updates worden geweigerd. `today` moet passen bij de opgegeven bronzone en
`observedAt`; geen machine-/browserzone wordt gebruikt.

Het bestaande dashboardvenster wordt gevalideerd: Free heeft 30 lokale dagen met
start `today-29`; full heeft de expliciet aangeleverde 7–3650 dagen. Een ontbrekende
toegangsbron wordt niet naar Free omgezet. De adapter verleent geen entitlement en
vraagt geen extra historie op. Elke rij moet binnen de aangeleverde grenzen liggen.
Dubbele UUID's of meerdere actieve rijen op dezelfde dag binnen één meetsoort geven
een conflict. Gedeeltelijk ongeldige bronnen geven helemaal geen rijen terug.

De adapter muteert geen bron, oude response, plan, registratie, snapshot of
voorkeur. Er is geen write-/archive-/restore-API. Actieve historische waarden zijn
niet gelijk aan de volledige immutable revisiehistorie; die laatste is expliciet
niet beschikbaar in deze levering.

## Afbakening fixtures

`fromView(view,{session})` accepteert uitsluitend een geregistreerde **primaire**
memberview die Main aanlevert: `hosted:false`, `durable:false`,
`capabilities.registration12:false`, `state.synthetic_only:true`,
`state.server_candidate:true`, route A/B, passende view/state-revisie en expliciete
geldige `state.clock`, units en consent. Alle trainers en historische/actieve
workout-envelopes worden geweigerd. Andere opties, waaronder een actoroverride,
worden niet geaccepteerd. Geen sessie wordt afgeleid.

Dit is een **extra expliciete synthetische reeks**, geen afleiding uit de echte
lichaamsgegevens, intake of personalisatie van de geregistreerde actor. De fixture
bevat twee gewichten (75.5 en 75.25 kg) en twee gedeeltelijk ingevulde metingen.
Datums zijn twee en één dag vóór de aangeleverde synthetische klok, met expliciete
fixturezone UTC en middag-updatebronnen. De bron bevat een expliciet Free-testvenster;
dit is geen bewering over een werkelijk abonnement. Bronversie is `view.version+1`.
Toestemmingsintrekking/verloop levert geen succesvolle adapterread op.

De bestaande accountnaam `empty` duidt een voedingsscenario aan. Zij wordt niet
misbruikt als bewijs dat lichaamsmetingen ontbreken. Alleen expliciet aangeleverde
lege dashboardlijsten geven lege lichaamsgeschiedenis; daarvoor zijn pure tests.
De fixture is deterministic en geheugenloos; nieuwe snapshots zijn geen duurzame
opslag of bewijs van feitelijk gemeten persoonlijke waarden.

## Verificatie en integratiegrens

Uitgevoerd vanuit de productroot:

```powershell
node --require ./_offline/phase6e_server_v1/parallel_nutrition_v1/offline_guard.cjs --test --test-timeout=15000 _offline/phase6e_server_v1/body_progress_v1/adapter.test.cjs
```

**80/80 PASS, 0 failures/cancelled/skips, exit 0**, Node-duur 1339.7789 ms.
Tests gebruiken het bestaande kandidaatmodel uitsluitend in procesgeheugen. De
bestaande netwerkguard verhindert transport-/listenerpogingen. Geen server gestart.

Gedekt: geregistreerde actor versus andere actor, trainer/historical rejection,
sessie/view-/bronversie/hashconflict, consent en verlopen consent, ontbrekende/leeg/
locked/full bronnen, Free-venster, datums/zones/offsets/microseconden, bereik/precisie,
null versus 0, alle zeven velden, 366-grens, dubbele rij/dag, NL/EN/DE, metrisch/
imperiaal, round trips zonder canonical drift, private-field minimization,
immutable input en detached output. De tests vergelijken conversies met de gelezen
frozen runtimefuncties en technische waardegrenzen met de lokale SQL-definities.

Main meldt **drie compositietests PASS** voor conversie/geen mutatie,
role/actor/stale en consent. Dit is apart Main-gerapporteerd bewijs; niet bij de
80 pure tests opgeteld. Main's geïntegreerde bodybrowsermatrix met twaalf
combinaties staat klaar maar is bij deze freeze nog geen door deze agent
waargenomen browser-PASS. UI-/HTTP-/inventariswijzigingen zijn eigendom van Main.

Open: Main's volledige browser/readbackcontrole, actuele echte serverautorisatie,
genormaliseerde persoonlijke bronaanlevering en duurzame opslag. Deze JSON/hash- en
consentcontrole is synthetische consistentie, geen echte Auth of medisch/privacy-
consentbewijs. Volledige revisiehistorie vereist een afzonderlijke goedgekeurde
readbron; originele legacy workspacewaarden blijven buiten deze adapter.

## Bronidentiteit en freeze

Geen verdere codewijzigingen na dit signaal zonder melding aan Main.

| Eigen bestand | SHA256 |
|---|---|
| `body_progress_v1/adapter.cjs` | `ecf211439ef8b268622fdddc4ee7211104e2dd6ef97b58b959e95c0086fca903` |
| `body_progress_v1/fixtures.cjs` | `e9e79fe877b4a0c3d41335fa8d2db9e3828c05661b00240360186b049d43bcff` |
| `body_progress_v1/adapter.test.cjs` | `6c56edd8603915c7595466a44eb7072161fbd3ddc71c3e1c16c26600aa2389cd` |

Gelezen bronmomentopname:

- `assets/phase5-progress.js`:
  `b47b9ac07d1b21a9aad014d824e398690546e385eed7c249a98e95564d704b7b`.
- `20260831145357_phase5_progress_foundation.sql`:
  `deb29504de883b6cb1f0573e7e60744a81be878952c22f85e28d066baf6661d6`.
- `PHASE5_PROGRESS_ARCHITECTURE.md`:
  `e1fcae61bf4747320d4a54491af4518ab5e7aeF81d3be276620304f6828b0876`.
- `PHASE5_PROGRESS_IMPLEMENTATION.md`:
  `fbfdf75eab152989a3400a3150a2913cb710a5c984d276820720607f22145d33`.

De huidige werkboomhash wordt niet verwisseld met historische live-hashes uit
de frozen documenten. De genoemde bronbestanden zijn ongewijzigd ten opzichte
van de huidige Git-werkboombasis; er is geen nieuwe hosted-verificatie uitgevoerd.
