# Planinspanning controleren — 3 december 2026

Basis: productbranch `product-parallel-next`, commit
`31f4723dfac7c7e57a320e785df6ffa5c6017474`. Uitsluitend lokale synthetische
productkandidaat; geen nieuwe trainingsregels of backendvrijgave.

De bestaande planeditor kon RIR/RPE afzonderlijk wijzigen, maar de gedeelde
samenvatting voor Vandaag, actief/voorstel en historie liet beide weg.
`ui.js::planSummary()` toont nu de oorspronkelijke waarden afzonderlijk met
`data-plan-effort="rir"` en `data-plan-effort="rpe"`, bijvoorbeeld
`RIR: 0 · RPE: 8`. Null/ontbrekend gebruikt de bestaande NL/EN/DE-tekst
`Ontbreekt / Missing / Fehlt`. Geen omrekening, norm of medische interpretatie.

Route B behoudt de bestaande samenvattingsvorm, met ge-escapete bronwaarden.
Route A gebruikt een andere bestaande bronstructuur: oefeningen met afzonderlijke
sets in plaats van `training.sessions`. Die structuur was eerder leeg in deze
samenvatting. Zij toont nu per set index, exacte herhalingsrange, gewicht met
oorspronkelijke eenheid, beschikbare `rest`, RIR en RPE. De huidige A-fixture
bevat geen set-rustwaarde: die blijft expliciet ontbrekend. Er wordt geen rust
uit een andere regel afgeleid. Geen nieuwe component of CSS.

Broncontracten: geaccepteerde 6E-16-freeze (onafhankelijke inspanningsdoelen,
begrensd bewerken, afzonderlijk bevestigen/toepassen) en 6E-18-contract regels
42–44 en 50–67 (exacte snapshots, null versus nul, historie en nieuwe herstelversie).
Frozen contracten, domeinvalidators en overige UI-code zijn ongewijzigd.

## Gericht bewijs

`node --test _offline/phase6e_server_v1/plan_effort_review.test.cjs`:
**35/35 PASS, nul skips, 4062,3004 ms**. Beide gewijzigde JS-bronnen slagen voor
`node --check`. De tests voeren de echte gedeelde renderer en bestaande pure
domeintransities uit; geen browser, HTTP, PostgreSQL, Auth of CI.

- Alle vier onafhankelijke RIR/RPE-combinaties in NL/EN/DE.
- Route B: catalogusbegrensde wijziging, afzonderlijke bevestiging/toepassing,
  herstel met nieuwe bevestiging en versie; oorspronkelijke historie blijft gelijk.
- Route A: toegestane check-intijdwijziging en herstel vereisen opnieuw lid- en
  trainergoedkeuring; een fysieke oefeningsedit wordt geweigerd. Trainerbronwaarden
  blijven ongewijzigd, ook wanneer dezelfde samenvatting wordt hergebruikt.
- Ontbrekend/nul, exacte reps/load/eenheid/rust, afzonderlijke inspanningswaarden
  en HTML-escaping. Injecties voor presentatiegrenzen worden uitdrukkelijk niet
  als geldige trainerwijziging of serverautorisatie gepresenteerd.
- Bestaande grenzen weigeren RPE 0, ongeldige RIR, onbekende oefening, klachten,
  ingetrokken toestemming en verlopen bronnen. Rendering muteert geen bron.

De oorspronkelijke rode runs blijven bewaard. `red.txt` bevat tevens de
gecorrigeerde aanname over de A-bronvorm; `red-r2.txt` reproduceert de ontbrekende
weergave (4 PASS / 24 FAIL). Daarna `green.txt` 28/28, en de uitgebreidere
`green-r2.txt` 35/35. Deze overlappende selecties worden niet opgeteld.
Bewijs: `supabase/.temp/plan-effort-agent4-20261203/receipt.json`.

Bron-SHA256:
- `ui.js`: `63ea0532a20b94e0e81c491cc853bb13a934b829f78c258f0acf5499223fec11`
- `plan_effort_review.test.cjs`: `2ab3a0ca8c4b30f935af9f5a0d751acbb1227f48b5d56a827607657049aa296e`

Code buiten `planSummary()` bleef byte-identiek. Main verzorgt testinventaris,
synthetische browsercontrole en eindreview. De nieuwe test bouwt een geldige
B-payload via `effortEdit()` uit de bestaande oefening en catalogusgrenzen; zij
voegt geen progressieregel toe. Geen commit, push, Pages- of hosted uitvoering
door deze werkstroom. Actuele serverintegratie blijft **INTEGRATION_PENDING**.

## Onafhankelijke Main-controle en complete synthetische bediening

Main heeft de bestaande cohesion-preview gericht aangesloten op uitsluitend de bestaande Route B-acties `training_exercise` en `restore`. De oorspronkelijke domeinvalidators en vaste account-/workspaceregistratie blijven leidend. Route A krijgt geen fysieke edit; andere profielen krijgen deze uitbreiding niet. Er is geen nieuwe autorisatie of serverroute voor echte accounts.

De browser doorloopt eerst de expliciete RIR/RPE-intakekeuze en bestaande planvorming. Daarna: RIR 0/RPE 8 invoeren, een bevestigde 409 met behouden invoer, opnieuw bewust voorstellen, oude en nieuwe bronwaarden vergelijken, bevestigen, apart toepassen, verversen/herlogin in hetzelfde previewproces en een eerdere versie opnieuw voorstellen/bevestigen/toepassen. Oude historie blijft exact behouden. Een ander fictief account ziet uitsluitend zijn eigen oorspronkelijke waarden.

- Nieuwe browserroute: **324 PASS**, NL/EN/DE × licht/donker × 375/1440, toetsenbord en controle op horizontale overflow. Screenshot visueel gecontroleerd. HTTP/Auth en serveropslag zijn gesimuleerd; refresh/herlogin binnen hetzelfde proces is geen duurzame databaseclaim.
- Gezamenlijke gerichte selectie: **562 PASS**, nul skips. Dit omvat de 35 renderer-/domeintests, drie fixture-isolatietests en eerdere productregressies; niet optellen met eerdere overlappende selecties.
- Bestaande meldingen-/gedeelde Route A-browserroute: **348 PASS** op de nieuwe renderer, inclusief lid/trainer/afzonderlijk toepassen en herstel.
- Broninventaris/freeze/releasegrenzen opnieuw **63 PASS** na toevoegen van de drie nieuwe test-/browserbestanden. Geen CI-dispatch.

De eerste nieuwe browserrun gebruikte ten onrechte `.two` in plaats van de bestaande `.compare`-container. De tweede bereikte reload/herlogin maar kon aanmelden starten voordat de vorige logout klaar was. De helper wacht nu op het bestaande `busy/authInFlight`-signaal; geen sleep, forceclick of ruimere timeout. De uitgebreide pure selectie vond ook een oudere presentatiefixture zonder `view.state`; die fixture bevat nu de werkelijk vereiste staat. Geen runtime-aanpassing om deze testfouten te verbergen. Rode receipts blijven bewaard.

Bestaande onafhankelijke proofcontrole: de nieuwe offline reader kon niet opnieuw op producer-originalbytes worden uitgevoerd omdat de bewaarde lokale map alleen metadata/hashes bevatte, niet de originele ZIP en afzonderlijke producerleden. Er is niets gereconstrueerd of opgehaald en geen nieuwe receipt als PASS gemaakt. Historische read-export blijft UNKNOWN. Dit is geen blokkade voor deze brongebonden UI-wijziging en geen backendtoelating.

## Demonstratie

Op de bestaande localhost-cohesionpreview: log fictief in, open Intake en schakel RIR/RPE in. Controleer en bewaar; maak het planvoorstel, bevestig en pas apart toe. Open Training, wijzig RIR/RPE van de eerste oefening en kies Voorstel. Het scherm Voorstel toont beide waarden in Gepland en Nieuw. Na afzonderlijke bevestiging/toepassing kun je in Historie de vorige versie herstellen, opnieuw beoordelen en apart toepassen. De preview bewaart alleen procesgeheugen, geen echte accounts/database; stoppen reset deze fictieve serverstaat.

Actuele PG17/Auth/hosted integratie blijft INTEGRATION-PENDING. Geen nieuwe poging, main-merge, Pages-runtimewijziging, owneracceptatie of 6E21-activering. External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.

## Definitieve bron- en receiptbinding

| Bestand | SHA256 |
|---|---|
| `ui.js` | `63ea0532a20b94e0e81c491cc853bb13a934b829f78c258f0acf5499223fec11` |
| `meal_moment_preview.cjs` | `e7819b7b1d2ae3a16c8820ccfc4cea14f5b0a21b09ae0764719e8d1ac5840bba` |
| `plan_effort_review.test.cjs` | `2ab3a0ca8c4b30f935af9f5a0d751acbb1227f48b5d56a827607657049aa296e` |
| `plan_effort_fixture.test.cjs` | `8e7116cb9bb96262b43bc63cdceddadbad9079f20b33f39b545415b4fb712b36` |
| `plan_effort_browser.cjs` | `2f0c9e9bd8edb0ca5b9d87377bdba2315a91b6c5317f48673a90fe14edb8b74a` |
| `presentation.test.cjs` | `b60811dde22081299c56530660d242e9999dcfd311a7feff8c2d224f680520ed` |
| `ci.py` | `a3a6c6bbe444e3a3d29f3205bfab83718289c076adad6f87490977cb2cabbc88` |
| `release_train.py` | `40f345ace55353d8a5bb5e5a84466ec3469431ed87ede000cbbb9d99134e6a92` |
| `work_register.json` | `fb42b31f0771b0e3bd891b59262c2fb7641ea898c344d23e717ca82f3d2b4a2a` |

Alle receipts onder genegeerd `supabase/.temp/build-main-20261203/`.

| Receipt | SHA256 |
|---|---|
| `effort-ui-r2/receipt.json` | `e974227b081eae4cfc3f0e87ba2eb00b5ed4b6e8fdb86cba933187151260863e` |
| `effort-r3/receipt.json` | `8a26110a39cfa2c5adb7db50588083c3d99a8708e7107bed701d7ecb9d7169e1` |
| `effort-route-a-regression/receipt.json` | `811be5464926fd26302e7f4aa736f68f31aea545b58dafea4f6065d0ee861ec0` |
| `effort-inventory/receipt.json` | `1cd15f015a0a813f41eb9a55ba0063dcb311930de6740fe6eb2aef6a1513df46` |
