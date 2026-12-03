# Productwerk: voedingsplan controleren en apart toepassen

3 december 2026. Basis `4ce1bfc028ed0672f84acbab2c82bf85415ae8b4`, bestaande productbranch. Status: **LOCAL SYNTHETIC UI PASS / REAL STACK INTEGRATION PENDING**. Geen nieuwe PG17/Auth/CI- of hosted poging. De verbruikte private healthpoging blijft verbruikt; volledige 6E-11-toelating blijft open.

## Gebruikershandeling

In dezelfde appkandidaat kan het zelfstandige fictieve lid een bestaand product en de portie controleren, teruggaan met behouden invoer, een voorstel aanvragen, het actieve en voorgestelde voedingsplan vergelijken, afzonderlijk bevestigen en afzonderlijk toepassen. Een passende historische versie wordt als nieuw voorstel hersteld. Route B krijgt geen trainerstap; Route A krijgt geen nieuwe voedingsedit.

Alle berekeningen en inhoudelijke grenzen komen uit de bestaande frozen 6E-17/18-bronnen. Een productkeuze verandert de ingevoerde grammen niet. De UI controleert uitsluitend de samenhang van ontvangen bronwaarden en toont geplande waarden afzonderlijk van gegeten registraties. De bestaande doelbron, getekende verschillen en waarden per product blijven zichtbaar. Dit is geen calorieadvies, nieuwe formule of deskundige voedingsvalidatie.

## Fouten en behoud

Vooraf vastgelegde gevallen: `PRODUCT_NUTRITION_REVIEW_CASES_20261203.md`. De bronreview vond vÃ³Ã³r definitieve verificatie twee concrete gebreken: cijfermatig onjuiste readback kon door alleen typecontrole slagen, en een bestaande `nutrition_portion`-payload paste niet op de nieuwe readbackcheck. Beide krijgen gerichte regressietests. De oude doelverschillen en productwaarden mogen niet verdwijnen door de nieuwe presentatie.

De browsercontrole vereist een geslaagde POST en precies Ã©Ã©n werkelijk gewijzigde readback voor de foutinjectie. Een expliciete retry moet dezelfde aanvraag met HTTP 200 teruglezen en actief plan/historie behouden. Herstellen moet Ã©Ã©n nieuwe versie maken met expliciete verwijzing naar de oorspronkelijke versie. Geen afwijzing of onbekende uitkomst wordt als opslagbewijs gebruikt.

## Testbewijs

| Controle | Uitkomst | Bewijsgrens |
|---|---|---|
| Gezamenlijke gerichte Node-selectie | 695/695 PASS; 19,000 s | Pure domein-/UI-tests en expliciete fixture-doubles; omvat 92 nieuwe UI-tests en 41 fixturetests, niet optellen |
| Volledige nieuwe voedingsbediening | 509 browserchecks PASS; 34,391 s | NL/EN/DE, licht/donker, 375/1440 px, toetsenbord, invoerbehoud, exacte retry, readback en versieherstel |
| Bestaande herstelroute | 337 browserchecks PASS; 34,640 s | Dezelfde gewijzigde UI, gesimuleerde HTTP/Auth |
| Bestaande meldingen en gedeelde Route A | 348 browserchecks PASS; 45,813 s | Gescheiden lid/trainer/afzonderlijke toepassing en historie |
| Broninventaris/release/security-regressies | 63/63 PASS, nul skips; 22,641 s | Lokale broncontroles en wegwerpbestandstest, geen echte PG/Auth of CI-dispatch |

Alle definitieve receipts bevestigen ongewijzigde bronhashes voor/na. Bewijs onder `supabase/.temp/nutrition-main-20261203/`: `node-r2`, `browser-r2`, `recovery-r1`, `notifications-r1`, `inventory-r1`. Oorspronkelijk `node-r1`: 669/695 PASS, 26 fouten doordat een nieuwe listener binnen de bestaande workout-harnessextractie stond. Listener verplaatst naar de overige registraties; harness en assertions ongewijzigd. De oorspronkelijke receipt blijft behouden. `browser-r1` had 482 functionele controles, maar visueel te smalle mobiele velden; CSS gericht hersteld, echte minimumafmetingen toegevoegd en de volledige voedingsroute opnieuw doorlopen. Oude en nieuwe aantallen worden niet opgeteld.

Mobiele lichte en desktop donkere screenshots zijn visueel bekeken. Productkeuze en grammen hebben gemeten minimumruimte; de mobiele knop heeft een eigen rij. Tien definitieve screenshots zijn lokaal bewaard bij `browser-r2`. Dit zijn browseremulaties, geen fysieke telefoontest. De nieuwe voedingsharness bewijst geen zoomtest; bestaande herstel-/meldingenharnassen bevatten hun eigen 200%-controle.

Bestandsbehoud vóór/na: 152 runtime-assets in beide worktrees, vijf oorspronkelijke canonical wijzigingen/status, vier uitgevoerde kandidaatmanifesten en 40 historische receipts exact behouden. De lokale broninventaris/freezecontroles slagen. Geen historische fout of incomplete poging wordt alsnog PASS genoemd.

## Lokale demonstratieroute

Gebruik uitsluitend de loopback-preview en haar fictieve accountinstructies. Kies **Voeding**, wijzig rijst 200 g naar het toegestane alternatief aardappel 250 g, kies **Product en portie controleren** en controleer de oude/nieuwe bron. **Terug** bewaart invoer. **Voorstel aanvragen** verandert het actieve plan nog niet. Open **Voorstel**, bevestig als lid en kies daarna afzonderlijk toepassen. Onder **Historie** kan versie 1 opnieuw ter beoordeling worden gekozen en na nieuwe bevestiging als nieuwe versie worden toegepast.

HTTP/Auth zijn gesimuleerd en de testserver bewaart alleen procesgeheugen. Refresh/herlogin binnen hetzelfde proces is geen duurzame databaseclaim. Herstart van de testserver reset deze fictieve staat. De 6E-21-dagregistratie blijft uit. Geen fysieke owneracceptatie wordt geclaimd.

## Resterende backendgrens

`PRODUCT_NUTRITION_INTEGRATION_GAP_20261203.md` legt de concrete lacune vast: de voorbereide 156-stappenreeks heeft Ã©Ã©n portie-edit, geen volledige voedingsreeks voor productvervanging, bevestigen/toepassen en dezelfde voedingsversie herstellen. De bestaande read-only integratiebrowser blokkeert writes. Kosten voor Auth, SQL, verbindingen, WAL/IO, browser en cleanup zijn niet volledig bewezen. Een volgende echte stackuitvoering vereist een afzonderlijk volledig toegelaten bron-/budgetgebonden kandidaat; deze preview verleent die toestemming niet.

Geen main-merge, Pages-release, Supabase-, JIT-, migration-, Edge- of accountactie. Productie, APPFMZ, website en JARVIS blijven onaangeraakt. External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.

## Definitieve bronhashes

| Bestand onder `_offline/phase6e_server_v1/` | SHA256 |
|---|---|
| `panels.js` | `ff7c6cc4262ffb0fbb0333e90b116da47739cfb94a15c439f7b58b84c8469c86` |
| `ui.js` | `80e1b0d69559e5f7ca36dc68b7a0cd06091605fbb16619d1b4b014ad99f96447` |
| `ui.css` | `dddb4617bd481f598c1518524274a11338cf2f2916485a288adb3a689c54d6e4` |
| `meal_moment_preview.cjs` | `80c0183ecc89f2bff8f451421ce5c5896525e51974a4e6ace1c5a0647358605b` |
| `nutrition_plan_review.test.cjs` | `57420beae7bee0f9e107ca4ebd555e76eef97a49cf86e7dbe90500fa1c429808` |
| `nutrition_plan_fixture.test.cjs` | `7c968049dd6b5fa0e941980127c33f25f8cf6c91e33c4c92e6f3f01620c92fbb` |
| `nutrition_plan_review_browser.cjs` | `9244172bb9b74b042d69372c2cb3ac598465d2c22cad58326ed274f5f2a2acdb` |
