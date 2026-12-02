# Productcohesie: onafhankelijke contractreview en één integratieplan

2 december 2026. Productbasis `ff7b85f85110ad8a9eac5915c3475740b3c97eb9`,
branch `product-parallel-next`. Dit document vult het bestaande
`PHASE6E_SERVER_INTEGRATION_REGISTER.md` aan; het is geen nieuw masterplan.
Agent 4 schrijft uitsluitend dat register, dit rapport en twee nieuwe
contracttestbestanden. Na concrete foutreproductie is het eigenaarschap door Main
uitgebreid met uitsluitend `protocol.py` en `test_protocol.py`. UI, preview,
broninventarissen en publicatie blijven bij Agent 3/Main. Geen database-, Auth-,
Docker-, netwerk- of hosted uitvoering door Agent 4.

## Wat daadwerkelijk is onderzocht

De zeven bestaande gebruikersfuncties staan in het integratieregister met normale
navigatie, opslagvorm, route en status. Zij delen in de kandidaat dezelfde
`server.py`-ingang. `ComposedStore` mount primaire en historische werkruimtes
expliciet server-side, eist hetzelfde Auth-object en weigert overlappende IDs.
Een browser kiest daarmee geen databaseadapter, actor of trainerbevoegdheid.

De actuele bewijsniveaus blijven afzonderlijk:

- Echte UI/Edge-browser en echte IndexedDB voor bestaande herstelconcepten.
- Pure, deterministische domeintransities voor plannen en historische registratie.
- Gesimuleerde HTTP/Auth en serverstaat in previewprocesgeheugen.
- Bestaande echte databaseadapters en RLS-broncode, nog **niet op deze actuele
  samengestelde bron met echte PG17/GoTrue uitgevoerd**.

Alle zeven productfuncties blijven daarom `INTEGRATION-PENDING`. De nieuwe
veiligere navigatie is een UI-handeling zonder nieuwe servermutatie; zij vormt
geen achtste backend of zelfstandig opslagbewijs. Historische PG/Auth-PASS van
een oudere bron wordt niet doorgetrokken naar deze kandidaat.

## Request-, response- en autorisatiecontract

| Ingang | Daadwerkelijke bron en grens | Vereiste controle in echte integratie |
| --- | --- | --- |
| `POST /api/login` | Exact `{email,password}`; lokale Auth `/token?grant_type=password`, daarna `/user`-verificatie en toegewezen werkruimte; servergeheugen bewaart token. Browser krijgt alleen HttpOnly/SameSite-cookie. | Echte uitgifte, subject/session-binding, ontbrekende toewijzing en accountwissel; geen fixturecookie als Auth-bewijs. |
| `GET /api/today` | Hostcontrole, lokale sessie max. 900 s, per gemounte werkruimte `store.read`; ontoegankelijke werkruimtes worden weggelaten. Response `{views,csrf}`. | Twee leden, gekoppelde A-trainer en geweigerde controle; serverprojectie, RLS en live sessie. Trainerprojectie is geen recht op privéchat/gezondheid. |
| `POST /api/action` | Host + Origin + JSON + max. 131072 bytes + sessie + CSRF; exact `{workspace,request_id,version,request}`. Server beslist mount/rol; optionele release-slice beperkt actie. | Geen browseractor/rol, kruiswerkruimte, stale versie en ingetrokken/ verlopen sessie; daarna echt request-/transactie-/auditbewijs. |
| Primaire actie | `Store.execute`: live Auth-sessie in transactie, private rol, vergrendelde workspace, consent vóór receiptlookup, actor + payloadhash op idempotencyreceipt, verwachte versie. | Zelfde key/payload levert oude receipt zonder nieuwe versie; gewijzigde payload of actor wordt geweigerd; gedeeltelijke writes rollen terug. |
| Historische actie | `RegistrationStore`: expliciete workspace/memberbinding, oorspronkelijke snapshot/sourcehash, consent, CAS en append-only revisions. `journey=True` voegt bestaande start/finish toe. | Opslaan, herladen, opnieuw aanmelden, nul/leeg, aparte RIR/RPE, expliciet afronden; historische snapshot blijft onafhankelijk van huidig plan. |
| Actieresponse | Nieuwe verwerking `{version,idempotent:false,before_sha,after_sha,writes}`; replay `{version,idempotent:true}`. UI leest daarna expliciet opnieuw. | Commitbevestiging zonder geslaagde herlezing blijft `committed_unread`; verloren antwoord blijft onzeker en behoudt dezelfde request-id. |
| `POST /api/logout` | CSRF; Auth local-scope logout vóór lokale sessieverwijdering. UI vergrendelt privéweergave meteen. | Auth-fout is geen bevestigde serverintrekking; oude UI-callback mag niet in volgende account werken. |

Requesthash: SHA256 van de server-gecanonicaliseerde `expected` + `request`.
Workspace/request-ID en actor horen bij de receipt; hergebruik in andere
workspace is geen globale idempotencytoestemming. Geen `user_metadata`-rol of
browserconsent verleent toegang. De lokale HTTP-URL is een loopbackkandidaat,
geen hosted transport- of TLS-vrijgave.

## Writesets en bewaarbehoud

- Gewijzigde primaire actie: workspace UPDATE, revision INSERT, request INSERT,
  plus exact de berekende outbox INSERT/UPDATEs. Audit vergelijkt volgorde,
  tabel/bewerking, één xid, actorhash en rij-/versiesleutel.
- Primaire no-op: requestreceipt, eventueel brongebonden outboxwijzigingen;
  geen verzonnen nieuwe planversie.
- Historische registratie/start/finish/revoke: workspace UPDATE, revision INSERT,
  request INSERT, met dezelfde exact gebonden auditcontrole. Geen planapply.
- GET, navigeren, trainerfilter en lokale conceptvergelijking veranderen geen
  plan. IndexedDB-vervanging is uitsluitend lokaal en geen serverwrite.
- Toestemming is workspacegebonden: intrekken in de primaire werkruimte trekt
  de afzonderlijke historische werkruimte niet automatisch in. Beide moeten
  zichtbaar de eigen status tonen; geen algemene accountintrekking claimen.
- Consent wordt in beide echte adapters vóór receiptlookup gecontroleerd. De
  eerdere preview keek een receipt eerst na; een previewreplay is daarom nooit
  bewijs van actuele serverautorisatie.
- Oude historie blijft leesbaar binnen bestaande toegang. Verwijdering,
  fixturecleanup en Auth-session-deletes vereisen eigen bewijs; een leeg eindscherm
  of verwijderde cookie bewijst geen database-delete.

## Onafhankelijk lokaal bewijs

`test_product_cohesion_contract.py`: **27 tests PASS** op daadwerkelijke
`server.py`-handlers en adaptermethoden. Een onderschepte HTTP-serverfactory
voorkomt een luistersocket. Backendresponses zijn fakes; enkele adaptertests
gebruiken voorgeschreven rijen om volgorde te bewijzen, niet de werking van SQL.
Ontbrekende `psycopg` wordt alleen voor import vervangen door een placeholder die
op iedere connect/DSN-operatie hard faalt. Geen dependency geïnstalleerd.

Getest: echte routefouten, ontbrekende/verlopen sessie, Host/Origin/CSRF, precieze
envelope, account- en werkruimtebinding, release-slicerollen, `finish12` niet in
de minimale slice, consent vóór replay, verkeerde payload, dezelfde retrykey,
echt afgebroken handlerpad zonder herhaling, foutcodes en logoutuitkomst.
Die tests bewijzen **geen** echte tokenhandtekening, netwerktransport, RLS,
duurzaamheid, transactiecommit, fysieke rollback of audittrigger.

`product_cohesion_contract.test.cjs`: **8 tests PASS** op bestaande pure
domein-/conceptlogica. Getest: A/B-goedkeuringsscheiding, broncorrectie,
toegestaan herstel als nieuwe versie, gezondheidsgrens, maaltijdvoorstel versus
actief plan, consent/historie, accountgebonden herstelconcept, bevestigde conflict-
 versus onbekende POST-uitkomst, historische workout en uitgesloten autosync.

Eerste ontwikkelrun: Python 22/23 en Node 6/8. Testverwachtingen zijn gecorrigeerd:
een ongeldig session-ID geeft `identifier`, en beginplanversie 1 is niet automatisch
een herstelbare bron (`restore_source`). De definitieve test controleert eerst
die afwijzing en daarna herstel van de aantoonbaar toegestane versie 2 als versie
4. Geen productcode, trainerregels of frozen contracten hiervoor veranderd.
Oude en nieuwe aantallen worden niet opgeteld.

**Gerichte protocolcorrectie — 17 tests PASS (5 bestaande + 12 nieuwe).**
De oude bron (`protocol.py` SHA256
`6524b23ffb9cb602688f89c2a7459433434f1af46c64429da5d4c241d48c9054`)
is lokaal gereproduceerd met alleen synthetische Python-fakes: een primaire
`ValueError` werd vervangen door `OSError` bij close en door `RuntimeError` bij
de completed-observer. Receipt `protocol-before.json` blijft behouden.

De minimale correctie behoudt de oorspronkelijke exception en traceback,
probeert rollback/sluiten eenmaal en bewaart secundaire fase/klassemetadata
zonder fouttekst, SQL of parameters. Geldt ook voor de geleende
`Session.transaction` en `KeyboardInterrupt`/`SystemExit`. Een mislukte observer
vóór dispatch verstuurt geen query; een mislukte observer na een geslaagde query
blijft een fout. Een geslaagde commit met closefout wordt niet tot PASS gemaakt
of automatisch herhaald. Onbekende commituitkomst blijft onbekend.

Geen transacties, SQL-opdrachten, querybeleid, limieten of eigenaarschap van
geleende verbindingen toegevoegd. Foutmetadata heeft maximaal acht items; een
onmogelijke metadata-annotatie mag zelf de primaire fout niet vervangen. De
eerste extra test gebruikte een onbruikbare exception die ook Python's eigen
`__traceback__` blokkeerde; de testfixture staat nu uitsluitend die native
tracebackmutatie toe. Dit vereiste geen ruimere runtimewijziging.

Herhaalbare veilige opdrachten vanaf deze productwerkboom:

```text
python -B _offline/phase6e_server_v1/test_product_cohesion_contract.py
node --test _offline/phase6e_server_v1/product_cohesion_contract.test.cjs
python -B _offline/phase6e_server_v1/test_protocol.py
python -B _offline/phase6e_server_v1/test_product_cohesion_contract.py --plan
```

`--plan` hergebruikt de bestaande `workday_release.closure`: het leest en hasht
de actuele server/UI/domein/test/migratiebronnen, maximaal 512 bestanden. Output
blijft `executed=false`, `READY=false`, `INTEGRATION-PENDING`. Dit is een
literal-importinventaris, geen authenticatie of compleet uitvoeringsbudget.
De werkboom verandert parallel; Main moet het uiteindelijke manifest opnieuw
genereren en aan de definitieve productcommit binden.

Definitieve eigen run `supabase/.temp/product-cohesion-agent4-20261202/final-r4/`:
alle drie processen exit 0; 17 protocol-, 27 handler/adapter- en 8 pure tests.
De 17 gecontroleerde bronbestanden zijn vóór/na byte-identiek. Het voorbereide
manifest bevat 104 bestanden, export-SHA256
`edd0e0db0fb6b3828c15ec3ba92762cad6abf08cc5ecfe87d8539282ef64ee1f`.
Dit manifest is een checkpoint voor Main, geen binding aan een nog te maken
commit. Receipt en stdout/stderr blijven genegeerd in de productwerkboom.

## Eén reproduceerbare echte integratieproef — voorbereid, niet gestart

**I0 — toelating en bron.** Eerst afzonderlijk toestemming en eindig budget voor
een wegwerp-PG/Auth-component. Geen hergebruik van de healthdiagnose. Bind één
schone productcommit, `--plan`-manifest, CLI/PG/GoTrue-images en daadwerkelijke
image-digests. `ci_auth.py` noemt `supabase/gotrue:v2.197.0`; controleer de
vastgelegde PG17-stack en alle bestaande bronbindingsvoorwaarden vóór uitvoering.
Ruwe toegestane metadata uitsluitend in de afgesproken private bewijsroute.

**I1 — schema.** Gebruik het bestaande `local_app`-profiel: 45 canonical
migrations plus de twee bestaande lokale appmigrations = 47. Controleer originele
volgorde/identiteit, echte extensies, private rol/grants/RLS en lokale lege dry-run.
Dit betekent niet dat staging hosted 47 migrations heeft. Geen nieuwe migration
of brede uitrol nodig voor deze UI-cohesie.

**I2 — echte identiteiten en mounts.** Eén geregistreerde A-lid/trainerrelatie,
B-lid en geweigerde synthetische controle, unieke fixtureownership. Dezelfde
geverifieerde Auth voor `Store(full_day21=False)` en een afzonderlijke historische
`RegistrationStore(journey=True)`; beide via `ComposedStore`. B heeft geen
trainerstap. Historisch lid en primaire B delen de accountidentiteit maar niet
de workspace/source. Default-off zonder operatorconfiguratie.

**I3 — één normale gebruikersreis.** Login, Vandaag, herstelconcept/conflict-
vergelijking, expliciete hercontrole, Voeding/eetmomentvoorstel, afzonderlijk
bevestigen/toepassen, historie, historische Training opslaan/controleren/afronden,
Account/toestemming. Trainer ziet uitsluitend gekoppelde A-werkruimtes en
beoordeelt apart. De navigatiebewaking heeft nul POSTs; gecontroleerd verlaten
verwijdert alleen onopgeslagen scherminvoer, niet IndexedDB of serverhistorie.

**I4 — duurzame waarnemingen.** Leg per mutatie vooraf de actie, actor, workspace,
versie, request-ID/hash en writeset vast. Bewaar directe voor-/nameting met de
bestaande begrensde meetmethode. Onafhankelijke read-only DB-controle vergelijkt
head/revisions/receipts/audit/outbox. Na refresh en opnieuw inloggen moeten
waarden, goedkeuringen, closures en historie dezelfde bronversies houden.

**I5 — negatieve matrix op dezelfde samenstelling.** Andere actor/workspace,
verlopen/ingetrokken sessie, consent, browserrol, gewijzigde payload met dezelfde
key, twee writers op dezelfde versie, verloren antwoord, timeout en commit met
mislukte herlezing. Foutinjectie na head/revision/receipt/outbox mag geen halve
toepassing laten staan. Herstel is een nieuwe brongebonden versie, nooit
historie wissen. Controleer accountwissel tijdens open dialoog en laat 401/403
privacyvergrendeling voorrang hebben boven een 'blijven'-keuze.

**I6 — afronding.** Stop producer; bewaar oorspronkelijke fout en secundaire
cleanupfouten apart; ruim uitsluitend exact eigen fixtures/sessies/accounts op.
Bewijs deletes en onafhankelijke afwezigheid, behoud control-workspace,
hashes/teruglezen van originele bewijzen. Onbekende commit of cleanup blijft
onbewezen. Geen claim `READY=true` uit alleen geslaagde UI of health.

### Concrete open integratiepunten vóór uitvoering

1. De huidige brede `database_tests.run` construeert `Store(...,full_day21=True)`;
   `ci.py` voert die brede suite vóór de composed-browserproef uit. Start deze
   oude runner daarom niet blind voor deze 6E-21-uitgesloten kandidaat. Een
   geselecteerde productrunner moet alle stappen I0–I6 binden met 21 uit.
2. De minimale release-slice `registration12` laat alleen `register12`/`revoke`
   toe. `start12`/`finish12` horen bij de latere bestaande `workout12`-slice.
   De huidige lokale preview maakt deze hosted vrijgave niet groter.
3. Echte RLS, Auth, duurzame outbox, CAS/rollback en deletebewijs blijven
   onuitgevoerd op deze bron. De 27 handler-/adaptertests vervangen dit niet.
4. De lokaal gevonden close-/observerfout is hierboven hersteld en met 17 tests
   gecontroleerd. De echte onafhankelijke transactie-/terminalwaarneming blijft
   nodig; de lokale fakes bewijzen geen fysieke rollback of geslaagde close.
5. Budget, terminalbewijs, WAL/SQL-dekking en private bewijsbewaring zijn
   componentvoorwaarden. De grens 2.349 voor latere hosted uitvoering verandert
   niet; deze voorbereiding kent geen nieuw uitvoeringsbudget toe.

## Onafhankelijke review van de nieuwe navigatie

Bronreview: `requestNavigation` bindt actor/workspace/epoch/tab én volledige
bronweergave; verwijderde oude view kan niet doorwerken. Er is geen fetch, save,
receiptvervanging of IndexedDB-delete in de nieuwe navigatie. Annuleren/Escape
behoudt de DOM-waarden en focust de eerste gewijzigde invoer; expliciet doorgaan
is enkelvoudig. Onbekende requests behouden de oorspronkelijke key en tekst.
Logout en sessieverlies lopen buiten de navigatiedialoog om en vergrendelen
privéweergave direct. Metrische eenheden, null/0 en RIR/RPE worden niet omgerekend.

De eerste onafhankelijke review vond twee omwegen: de expliciete verbindingsknop
en `data-workspace`-links. Agent 3 heeft beide in dezelfde bewaking opgenomen:
de verbindingsknop via `reviewNavigation`, werkruimtelinks via `openWorkspace`
met gecontroleerde bestemming. Dit is onafhankelijk opnieuw in de bron bekeken.
De interne refresh na een verzonden actie blijft onder de bestaande request-/
sessieafhandeling vallen; de navigatiecontrole mag verplichte privacyvergrendeling
niet uitstellen. Main voert nieuwe browsercontroles uit op de gecorrigeerde bron;
de eerdere 312-checkrun wordt niet als bewijs van deze latere correctie gebruikt.

Main rapporteert de brongebonden browser-/visuele resultaten apart in
`PRODUCT_COHESION_20261202.md`. Agent 4 start geen tweede preview of browserrun
tegen dezelfde veranderlijke fixture. Geen fysieke owneracceptatie geclaimd.

Een aanvullende run van vijf Python-suites gaf 65/66 doordat tijdens
`test_workday_release` de bron van `connection_status.js` door Agent 3 veranderde
van `bbfa2514d95228618705a01bbc0ba3f23fc02575f4a488f0cdcd785a6034e440`
naar `52705079f2420087d9e94eb2646f4f39f5c043ff3f334f32cc4f86ff450215e8`.
Dit is een terecht afgewezen, gemengde bronmeting; geen product- of CI-PASS.
Deze meting blijft als afgewezen historisch bewijs bestaan. Er is niets aan
frozen dependencies veranderd om deze test groen te maken.

## Definitieve broninventariscontrole na LF-normalisatie

Main heeft uitsluitend de oorspronkelijke LF-regelafbrekingen van `ci.py` en
`release_train.py` hersteld; geen semantische wijziging. Daarna zijn exact dezelfde
vijf suites uitgevoerd: `test_workday_release`, `test_release_train`,
`test_release_packet`, `test_protocol`, `test_product_cohesion_contract`.
**96/96 PASS, exit 0, 15,733 s volgens de definitieve run; bron vóór/na gelijk.**
Agent 4 heeft alle bronhashes uit die receipt opnieuw met de actuele bestanden
vergeleken. Dit sluit de lokale inventaris-/contractcontrole, niet echte PG/Auth.

De eerdere 65/66-run blijft geen PASS. Ook Main's eerdere 95/96 met één
`FileNotFoundError` door een lang Windows-temp-pad blijft geen PASS. De daarop
volgende 96/96-herhaling gebruikte de bestaande genegeerde korte map
`supabase/.temp/t`; daarvoor was geen codecorrectie nodig. Die herhaling blijft
afzonderlijk bewijs van de bron vóór de uiteindelijke LF-normalisatie.

Definitieve testreceipt:
`supabase/.temp/product-cohesion-20261202/main/final-lf-tests/receipt.json`,
SHA256 `547767c6695b3ff494161d9e3170e00509c5acc5daae01d5bbfd4a54186feef2`.
Beide nieuwe contracttests zijn nu bevestigd opgenomen in `ci.py` en
`release_train.py`; Main heeft tevens de uitvoeringsingangen toegevoegd.

Agent 4 heeft uitsluitend `--plan` opnieuw uitgevoerd, geen integratie gestart:
`supabase/.temp/product-cohesion-agent4-20261202/final-lf-plan/integration-plan.json`.
Het plan bevat nog steeds **104 bestanden**. De inhoudshash van die bronlijst is
`ac47579abfdc0ba55dbdd0419d42e10b6863f3f6b36b5851967355e7e938e9b4`;
de export-SHA256 blijft
`edd0e0db0fb6b3828c15ec3ba92762cad6abf08cc5ecfe87d8539282ef64ee1f`.
De CI-/release-inventarissen zijn daarnaast afzonderlijk gebonden in
`final-lf-plan/receipt.json`:

- `ci.py`: `3e7fec19029437f1b674e173eeafde21ef55fcc840e3c72893337118bf187870`.
- `release_train.py`: `a402f6a6264fbf185cc9651df1355668f63c74c7dbd8044ee307d82406cfcbdc`.

Status manifest: `MANIFEST_PREPARED_NOT_EXECUTED`. Alle zeven productfuncties
blijven voor echte actuele backendintegratie `INTEGRATION-PENDING`; `READY=false`.

External AI calls/cost: 0 / EUR 0.00. Real-member AI: NO. Hosted Supabase: NO.
Production / APPFMZ / website / JARVIS: NO. `READY=false`.

## Aanvulling: uitvoerbare geselecteerde serverrunner op productbron 6c93f20

De eerdere 104-bestandenplanning en 96/96-inventarisreceipt hierboven blijven
historisch bewijs van die bron. Deze aanvulling voegt een aparte uitvoerbare
kandidaat toe; geen bestaande brede CI-run of bootstrap wordt gestart.

Nieuwe bestanden in `_offline/phase6e_server_v1/`:

- `selected_integration_runner.py`: vast 142-stappenregister, toelating,
  fase-/stapbudgetten, cleanupreserve, afzonderlijke cleanupdeadline, duurzame
  meetparen en gesloten foutafhandeling. CLI biedt alleen `--plan`.
- `selected_integration_backend.py`: echte bestaande `Store`,
  `RegistrationStore`, `ComposedStore`, `Application`, HTTP-client en
  transactiemeter. Geen vervangende productregels of eigen Auth-autoriteit.
- `selected_integration_browser.cjs`: afzonderlijke latere echte browsercontrole
  tegen de toegelaten loopbackapp; NL/EN/DE, licht/donker, 390/1280 px,
  toetsenbord, herladen en logout. Applicatie-POSTs worden vóór verzending
  geblokkeerd. Precies één login en één logout; geen browser-/Auth-retry.
- `test_selected_integration_runner.py`: offline controles van de orkestratie,
  echte adaptermethoden met expliciete fakes, en de acties tegen de bestaande
  deterministische domeinregels. Geen fake resultaten als PG/Auth-bewijs.

### Wat werkelijk uitvoerbaar is en wat de omvattende adapter nog moet leveren

| Stap | Uitvoerbare kandidaat | Nog vereiste echte context/bewijs |
|---|---|---|
| I0 | Bron-/register-/budgetbinding, controle originele gate-receipts, default-off toelating | Nieuwe afzonderlijke uitvoeringsmachtiging; private originele receipts; actuele commit/manifest; alle kosten begrensd |
| I1 | Geselecteerde identity-stap met scoped meting | Omvattende gate moet exact PG17, systeemidentiteit, gepinde images, schone 47-opbouw, rechten en lege lokale dry-run werkelijk verifiëren |
| I2 | Zes unieke rungebonden werkruimtes en oorspronkelijke revisies in één gebonden transactie; vooraf exacte insert-intent | Vier exact geregistreerde synthetische Auth-identiteiten/subjects en onafhankelijke control-workspace vooraf door toegelaten context |
| I3 | Route A/B via echte HTTP-handler, bestaande serverselectie, aparte registratie12/workout12; brongebonden edits, reflectie, goedkeuring, toepassing, afwijzing en nieuwe herstelversie | Echte lokale PG/Auth-context en begrensde Auth-requestmeter; geen browserrollen |
| I4 | Herlezing/herlogin, oorspronkelijke historie, afzonderlijke browseringang; directe scoped before/after/audit-witness per stap | Auth-writebinding en onafhankelijke terminal-/IO-/clock-witness; geen oude browserrun herlabelen |
| I5 | Exacte afwijsreden per grens, verkeerd account/trainer, ontbrekende goedkeuring, replay versus gewijzigde payload, stale versie, injectie na head/revision/receipt/outbox, missing bron, gezondheid en consent; echte RLS-querypaden | Omvattende `security`-poort moet onder meer echte verlopen/ingetrokken sessies, gelijktijdige CAS en onzekere commit/verloren antwoord bewijzen; deze aanvullende matrix is nog niet uitgevoerd of door een callback-PASS bewezen |
| I6 | Producerstop, exacte scoped deletes, blijvende auditrijen, onafhankelijke nameting, bron-/eindcontrole en begrensde veiligheidsafsluiting | Omvattende adapter verwijdert uitsluitend eigen Auth-subjects/accounts/sessies en bewijst afwezigheid, WAL/IO, private readback en controlbehoud; geen volledige cleanupclaim uit alleen app-deletes |

Het register bevat 1 I1-, 1 I2-, 70 I3-, 5 I4-, 62 I5- en 3 I6-stappen.
I0 is de toelating vóór de eerste stap. Negatieve controles zijn tussen normale
acties ingevoegd op de toestand waarvoor hun verwachte afwijzing geldig is.
`registration12` krijgt uitsluitend register/revoke; start/finish horen expliciet
bij `workout12(journey=True)`. De primaire Store krijgt altijd
`full_day21=False`; drie 21-acties worden afzonderlijk afgewezen.

### Context- en bootstrapgrens

Gebruik `execute(admission, LocalBackend(ctx, gate), journal,
actual_sources=manifest)` alleen in een later toegelaten omvattende runner.
`LocalBackend` maakt geen context aan. Het oude `ci_auth.environment` heeft een
vaste openbare-repobinding, tien healthpolls en loopbackroutes; deze worden niet
hergebruikt als toestemming, versoepeld of stilzwijgend binnengehaald. De nieuwe
private proef behoudt haar interne netwerkgrens. Een passende narrow adapter en
bewezen Auth-clientroute ontbreken nog en zijn expliciete afhankelijkheden.

De ctx levert alleen server-side `dsn`, bestaande geverifieerde `auth`, gemeten
`protocol.Session`-admin, claims/tokens/accounts voor `a`, `b`, `trainer`,
`outsider` en reeds toegelaten Playwright-pad. De huidige LocalBackend accepteert
alleen de bestaande LocalAuth-/verify-full-loopbackroute. Er wordt geen nieuwe
interne URL, host, portforward of credentialroute verzonnen.

De gate moet originele receipts verifiëren, de volledige externe kostenmeter
aansluiten, scoped Auth-before/after leveren, bron-/PG-/migratiebinding toetsen,
IO/WAL en beschermde control waarnemen, een databaseklok leveren, protocolterminals
controleren, de resterende beveiligingsmatrix uitvoeren en uitsluitend eigen
Auth-lifecycle/producercleanup afsluiten. De browserpoort controleert vooraf de
exacte script-/dependencybytes, login/logoutkosten en producerafsluiting; hij
installeert niets. Een ontbrekende methode of onvolledig bewijs stopt uitvoering.
Attach zelf mag geen ongeboekte dispatch doen; de meter weigert een dispatch
zonder actieve geregistreerde stap. Finish is uitsluitend verificatie: nieuwe
writes buiten de laatste geregistreerde stap zijn niet toegestaan.

### Bewijs en grenzen van de nieuwe meetmethode

Voor iedere stap worden intent en before duurzaam opgeslagen vóór dispatch.
Na een actiefout wordt een nameting geprobeerd. Wanneer ook die meting faalt,
blijft de actiefout primair en wordt uitsluitend de klasse/fase van de nameting
als secundaire metadata bewaard. Geen exceptiontekst, SQL-parameters, tokens
of credentials worden geëxporteerd. Cleanupfouten vervangen de eerste fout niet.
Ontbrekende nameting blokkeert volgende acties en fixturedelete; stop/close
blijft als afzonderlijke begrensde veiligheidsroute beschikbaar.

De scoping leest uitsluitend de zes toegelaten synthetische workspace-ID's,
maximaal 1.024 rijen per app-tabel. Auditmetadata wordt vanaf de vóór-cursor
onafhankelijk gelezen, zonder requestfilter dat extra writes zou verbergen,
maximaal 2.048 regels. Exacte tabel/bewerking/rijhash/actor/workspace/request en
één transactie moeten overeenkomen; dubbele regels tellen mee. Deletevolgorde is
een multiset, geen aanname over PostgreSQL-rijvolgorde. Opgeslagen intent wordt
bij nameting niet opnieuw geordend of veranderd. Auditrijen worden niet gewist.

De scopehash bevat versies, sleutels, statehashes, receipts en de geordende
semantische outboxhistorie. Outbox-`at`-tijdstippen worden niet als voorspelde
timestamps verzonnen: werkelijke klok-/tijdgrenzen moeten afzonderlijk door de
omvattende witness worden gecontroleerd. De private app-audit ziet geen volledige
Auth-/subject-/achtergrondschrijfdekking; die wordt niet afgeleid uit nul appwrites.
Daarom zijn afzonderlijke Auth-, protected-control-, IO/WAL- en eindpoorten vereist.

Elke geregistreerde stap moet een positief onderbouwd commandoplafond krijgen;
onbekend is geen nul. Normale route plus extra veiligheidsreserve moeten passen,
evenals ieder faseplafond. Iedere dispatch wordt vooraf geteld, ook als hij faalt.
Cleanup heeft een eigen, niet-verlengbare deadline van maximaal 120 seconden.
De tests gebruiken fictieve budgetten om de meter te testen; dit zijn geen
gemeten kosten, geen voorgesteld componentbudget en geen verhoging van 2.349.
Een geblokkeerde gate geeft geen extra componentpoging.

Status: **SELECTED RUNNER PREPARED / REAL INTEGRATION UNVERIFIED / READY=false**.
Geen echte PG/Auth-, container-, CI-, hosted- of browseruitvoering uitgevoerd.
Geen nieuwe uitvoeringsmachtiging, owneracceptatie, freeze, commit of publicatie.

### Definitieve lokale controle van de geselecteerde kandidaat

**63/63 PASS, exit 0, 31,047 s; alle zes gebonden test-/runnerbestanden vóór en
na gelijk.** Dit zijn 46 nieuwe runner/backend-controles en 17 bestaande
protocolregressies; geen PG/Auth- of browseruitvoering. De browserconfigvalidator
is uitgevoerd zonder Playwright te laden. De volledige geselecteerde
actiereeks is daarnaast tegen de bestaande pure domeinregels getest met
uitdrukkelijk gesimuleerde opslag/receipts.

Receipt: `supabase/.temp/selected-integration-agent4-20261202/review-r4/receipt.json`.
SHA256: `6cdd023c3fed88004206710fe91c96debd649e0ca41c3dd346e2d7ab7e3f37af`.
De eerdere 59-, 61- en 62-testreceipts blijven afzonderlijk bestaan en worden niet
opgeteld. Een tussentijdse gerichte 45-testcontrole had 44 PASS en één ERROR door
ontbrekende `run_id` in een nieuwe testfixture; dat blijft een mislukte controle.
De testfixture is daarna gecorrigeerd, niet de vereiste runbinding versoepeld.

Bronhashes van de nieuwe bestanden:

- runner: `368170bfe4ced19d926e6f03019d9cfafb3ddcb05d7a0e50a8124259ccba4211`;
- backend: `e5f6bf5f9a2015736ced9100ee3c097c529e72f710aeb45a18d8697f35e8d06e`;
- browseringang: `349fa6f9a362f3b9b87a00549ac0d03d425e70677e3636695f2ff1d6a472fb05`;
- testmodule: `ec1cb9022b9a6e8e61f0ba57f9d0bac776a54f440e97f96ae68b07f4339d2b23`.

Laatste planexport zonder uitvoering:
`supabase/.temp/selected-integration-agent4-20261202/selected-plan-r2/plan.json`.
142 stappen, 148 bronbestanden; bronlijst-SHA256
`4386d2edba417f9fb00a42e27ce227967802ee45752774ebb54aacef1398b159`,
export-SHA256 `2132b9dc98b45103615ba760587352589bb6c07d83a3a9ebec6a2e50f8a50471`.
Dit is een momentopname van de gedeelde kandidaat, geen toekomstige commit- of
CI-binding; Main moet na integratie en inventarisaanpassing opnieuw binden.

Aanvullende behoudsguards: de echte ctx moet exact overeenkomen met de vier
vooraf geregistreerde actor-UUID's; de uitvoeringsmachtiging bindt óók het budget,
register, actorlijst en fixtureverval. Een bestaande fixturecollision geeft nooit
opruimbevoegdheid. Die ontstaat alleen na duurzame validatie van het eigen
insertmeetpaar. Als de HTTP-thread niet is gestart, wordt niet op
`BaseServer.shutdown()` gewacht. Bij stopfout blijft de afzonderlijke gate-close
bereikbaar met fixturedelete uit. De omvattende adapter moet zijn eigen
blokkerende operaties/producerafsluiting binnen de opgegeven deadline afdwingen;
de dispatcher verstrekt geen onbeperkte cleanupbevoegdheid.

Voor Main: neem de vier nieuwe bestanden op in de CI-/release-inventarissen en
roep de nieuwe testmodule aan. Agent 4 heeft die gedeelde inventarissen niet
gewijzigd. De nieuwe runner wordt niet door oude brede CI automatisch toegelaten.

### Onafhankelijke Main-aanscherping van meetparen

De bronnen zijn opgenomen in de CI-/release-inventaris. Main vond vervolgens
dat een verkeerd getypeerde meetwaarde, zoals `io_complete="yes"` of
`own_temp_writes=false`, door Python-truthiness als voldoende kon gelden.
De meetpaarvalidator vereist nu exact boolean `true`, een integer nul voor
eigen tempwrites, volledige SHA256-waarden, canonieke UUID-vormen en de vier
expliciete app-tabellen met INSERT/UPDATE/DELETE. Ook wanneer twee verkeerd
gevormde beschrijvingen onderling overeenkomen, worden ze niet als bewijs
toegelaten. Auth-schrijfbewijs blijft een afzonderlijke gate.

**65/65 lokale controles PASS**, nul skips, 31,203 seconden: 48 runnercontroles
plus 17 protocolregressies. Receipt:
`supabase/.temp/notices-main-20261202/pair-types-r1/receipt.json`.
Runner-SHA256 `71875deccbce6e58bcec2ceaba65bc29ce09bb917023bc866318b9be3df31a5d`;
test-SHA256 `5e215ac66256037ed27b2dae0580b7abfd59bce0b88df3517d2a07755b70f088`.
Bronhashes vóór/na gelijk. De eerdere 63-testuitslag blijft historisch geldig
voor haar eigen bron; de aantallen worden niet opgeteld. Geen echte stack of
Auth-sessie uitgevoerd en nog steeds `READY=false`.

### Afgesloten lokale foutpaden — vervolgcheckpoint

Een onafhankelijke review vond nog drie fouten in de daadwerkelijke backendadapter:
bij gedeeltelijke aansluiting kon de bestaande SQL-observer worden gewist;
cleanup controleerde alleen workspace-ID's; de auditcursor werd pas na de
voormeting gelezen. Die fouten zijn gericht hersteld. Alleen een werkelijk
geïnstalleerde eigen observer wordt teruggezet. Cleanup vergrendelt de exacte
workspace/run/member/owner binnen dezelfde transactie vóór deletes. De cursor
staat vóór de scoped reads. Dat laatste bewijst op zichzelf niets over eerder
gestarte transacties die later committen: de onafhankelijke terminal-/controlepoort
blijft verplicht.

Mains finale gerichte runner/backend/protocolselectie: **78/78 PASS**, nul skips,
137,000 seconden; alle Pythonbronhashes vóór/na gelijk. Originele lokale receipt:
`supabase/.temp/notices-main-20261202/runner-r2/receipt.json`.
De cleanup bevat één extra gemeterde SELECT. Deze extra kosten moeten in de
latere concrete toelating passen; er is geen uitvoeringsbudget verhoogd.

De afzonderlijke securitymatrix en oorspronkelijke-bestandslezer zijn eveneens
onafhankelijk getest: **88/88 PASS**, nul skips, 7,157 seconden; bronhashes gelijk.
Receipt `supabase/.temp/notices-main-20261202/security-r1/receipt.json`.
Deze selectie omvat de 17 protocoltests ook; tel beide selecties dus niet op als
unieke tests. Zie `SELECTED_SECURITY_MATRIX_20261202.md` en
`SELECTED_SECURITY_WITNESS_ADAPTER_20261202.md` voor sessie-/CAS-/deletebewijs,
de concrete oorspronkelijke-bestandskoppeling en de resterende live gates.

Geen van deze tests startte PostgreSQL, GoTrue, een private componentrun of een
hosted verbinding. Het bewijst uitvoerbare code en foutafhandeling met expliciete
doubles en pure domeintransities. De actuele kandidaat heeft nog geen volledige
duurzame backendintegratie-PASS. `READY=false`; 6E-21 blijft uit.

### Definitieve samengevoegde lokale controle

De verpakkingscontrole vond daarnaast een Windows-padfout: `disk()` voegde
opnieuw `\\?\` toe aan een reeds verlengd pad. Dat is idempotent gemaakt, met
drie echte Windows-regressies voor exact lezen en paden boven 260 tekens.
De bronregels, hashes en afwijzing van afwijkende frozen bestanden blijven intact.
De bestaande gepinde dependencies pglast 7.20 en psycopg 3.2.10 zijn uitsluitend
uit de aanwezige lokale opslag gebruikt; geen installatie of databaseverbinding.

De samengevoegde selectie bevat **232 unieke controles** uit negen modules.
`final-python-r1`: **231 PASS, één subprocess-timeout**, nul skips, 300,235 s.
De fout was uitsluitend de 30-secondenlimiet van de gedownloade-layoutcontrole,
tijdens parallelle browserbelasting. De geïsoleerde hercontrole van exact die
ene test op dezelfde Pythonbronnen slaagde in **24,516 s**, met dezelfde
30-secondenlimiet. Dit ondersteunt belastinggevoeligheid, bewijst niet dat dit
de enige mogelijke oorzaak is. Geen timer verruimd en geen databasecode daarvoor
gewijzigd. De oorspronkelijke gecombineerde run blijft rood; zij wordt niet
achteraf als één volledige PASS gelabeld. Geen volledige suite blind herhaald.

Receipts onder `supabase/.temp/notices-main-20261202/`:
`final-python-r1/receipt.json` en `layout-isolated-r1/receipt.json`.
Beide hebben ongewijzigde bronhashes vóór/na en dezelfde Pythonbronset.
Eerdere infrastructuur-/dependency-/padfouten in `inventory-r2/r3` blijven
historisch zichtbaar. De definitieve selectie omvat ook de private SQL-/RLS-
broncontroles en negen frozen contracten, zonder PostgreSQL of Auth te starten.

De nieuwe dynamische original-readerafhankelijkheden staan expliciet in de
release-inventaris. Daardoor telt de bronbinding ook die bestaande modules mee.
Een gezonde healthroute, echte Auth-sessie, volledig WAL-bewijs en originele
producerstop-/cleanupbewijzen worden hierdoor niet vervangen of toegelaten.
