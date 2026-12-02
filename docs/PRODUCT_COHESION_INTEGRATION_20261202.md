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
