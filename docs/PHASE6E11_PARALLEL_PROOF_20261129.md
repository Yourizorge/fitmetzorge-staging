# 6E-11 — afzonderlijke bewijsbranch, 29 november 2026

Branch `phase6e11-proof`, basis `bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`.
**READY=false / hosted NO-GO.** De ene nieuwe PG17/Auth-componentpoging en de
hosted poging zijn beide ongebruikt. Geen owneracceptatie of freeze.

## Concreet hersteld

- Twee afzonderlijke schone worktrees gemaakt vanaf 4.770 byte-identieke Gitblobs.
  De oorspronkelijke vijf wijzigingen en alle oudere untracked bestanden blijven
  in de oorspronkelijke `main`-werkboom. Geen reset, force-push of overdracht.
- De proofcomponent herkent uitsluitend de exacte handmatige GitHub-workflow op
  `phase6e11-proof`, job `component`, poging 1, dezelfde repository en dezelfde
  workflow-/commit-SHA. Geen vervalste `GITHUB_REF`, algemene branchtoelating of
  verruiming van hosted autoriteit. De productbranch krijgt deze toelating niet.
- Achttien bestaande Pythonbronnen ontbraken in een verse checkout terwijl de
  kandidaat ze wel vereiste. Hun bytes zijn uit de behouden lokale bronnen
  toegevoegd na vergelijking met twee bestaande kandidaatmanifesten en gerichte
  broncontrole op geheimen. Geen JSON-uitvoeringsbewijs of credential gekopieerd.
  Manifest SHA256: `681cf48e0576c809d6cbb933dcfec97aac619916e3b4eda0a26a30789656fa57`.
- Een nieuw Pythonproces op de main- én proofidentiteit kan de kandidaat laden,
  bronbinding controleren en de handoff herstellen. Negatief ontbrekende bron
  bewaart de oorspronkelijke importfout. Netwerk/processen/database-uitvoering
  blijven tijdens deze tests geblokkeerd; dit is geen PG17/Auth-startbewijs.
- De openbare workflow exporteert alleen een kleine gesloten JSON-samenvatting.
  Geen wildcard-upload van ruwe receipts, logs, Auth- of WAL-gegevens. Onbekende
  velden en exceptiontekst worden niet overgenomen. De samenvatting blijft
  `UNVERIFIED` en `READY=false`.
- De actuele bronbinding voor de gereviewde branchguards is afzonderlijk van
  historische pins gehouden. De oorspronkelijke SQL, frozen contracten,
  byteparen en meetbewijzen worden niet herschreven of achteraf opgewaardeerd.

## Werkelijke uitvoering en beperkingen

De bestaande volledige lokale selectie is op de definitieve proofbronnen uitgevoerd:
**452 PASS, 0 failures, 0 errors, 0 skips**, 134,203 seconden. De runner controleerde
alle geladen projectbronnen tegen vooraf bepaalde hashes en opnieuw na afloop;
netwerk-, subprocess- en database-uitvoering waren verboden. Dit is een actuele
lokale regressiecontrole, geen toelating op het oude manifest en geen GitHub-CI.

Afzonderlijk uitgevoerd: 36 branch-/publieke-exporttests; 3 tests met een nieuw
Pythonproces; 18 gerichte broncontracttests. De zeven aanvullende bronoverlaytests
zijn daarna met verplichte, op zeven bestands-SHA's gepinde baseline ook uit hun
definitieve repositorypad uitgevoerd: 7 PASS in 2,984 seconden. Die zeven vallen
binnen de eerdere 18 en worden niet nogmaals opgeteld. De gerichte suites kunnen
de volledige selectie overlappen; er wordt geen opgeteld totaal geclaimd.

De eerste volledige poging blijft rood: 447 uitgevoerde tests uit 452 geselecteerde,
twee failures en twee errors door historische bronpins voor de gewijzigde guards;
vijf tests kwamen door een setupfout niet aan bod. Alleen de actuele bronselector
en bijbehorende tests zijn gecorrigeerd. Historische pins, byteparen en oorspronkelijke
uitslagen blijven behouden. De volledige tweede poging gebruikt de nieuwe bronset.

Lokale originele testreceipts blijven buiten Git; deze gesaneerde hashes binden de
gerapporteerde uitkomsten, zonder ruwe uitvoer openbaar te maken:

| Lokaal receipt | SHA256 |
|---|---|
| `proof-full-selection-r1.json` (historisch rood) | `3d70651e656ab4e5b88951e44c3326906d77dd857a13f101e0ee9b947835f074` |
| `proof-full-selection-r2.json` (452 PASS) | `e9318b52243005d3ca3c7dc6f0cb1bd9f9a2163764ae872159a20d8a0e848390` |
| `branch-tests-r4.json` (36 PASS) | `9ac424ed67f06574bdbbf1403ecb03e00f010c239880ec1da77a791c929e7099` |
| `resume-tests-r2.json` (3 PASS) | `7a2144aea20e386ce23cafb87584405b60f73e71d115a45c28ebdcb7b12971d6` |
| `proof-source-contract-tests-r2.json` (18 PASS) | `cfd68eb8d2275d5273dd6d44dc83befc69ad24bcbf08e1bc8335d917c01cd614` |

Voor de geporteerde zeven tests bestaat alleen de bewaarde oorspronkelijke
tooluitvoer; daarvoor is achteraf geen nieuw uitvoeringsreceipt vervaardigd.

GitHub-run [43095501354](https://github.com/Yourizorge/fitmetzorge-staging/actions/runs/43095501354)
heeft bij de nieuwe read-only controle nul jobs en nul artefacten. Hij blijft een
historische infrastructuurfout, geen database- of testresultaat. De latere oude
importfout blijft eveneens historisch; er is geen tweede poging gestart.

PG17-start: **niet uitgevoerd**. Auth-start: **niet uitgevoerd**. Nieuwe CI-run-ID:
**geen**. Container-/volume-/Auth-cleanup: **niet opnieuw uitgevoerd**; deze taak
heeft zulke proefobjecten niet aangemaakt. Geen hosted verbinding, JIT, migration,
Auth-actie, fixturecleanup of ownertelefoonvenster.

De achttien bronherstelbestanden staan exact in de geteste kandidaat en zijn geen
toestemming om hun hosted entrypoints uit te voeren. De openbare samenvatting is
geen duurzaam privéarchief: oorspronkelijke runnerbestanden zouden momenteel
alleen op de efemere runner blijven. Daarom mag deze voorbereide workflow nog
niet als bewijsvolledige nieuwe componentproef worden gestart.

## Kosten, WAL en foutpaden

Zie [de volledige 47-postenreview](PHASE6E11_COST_REVIEW_20261129.md):

- **0 CLOSED, 19 PARTIAL, 28 OPEN**; alle 47 volledige bovengrenzen ontbreken nog.
- De limiet blijft **2.338 normaal + 11 veiligheidsreserve = 2.349 absoluut**.
- `11 × 524 = 5.764` is een oude blanket-reservering, geen gemeten minimum.
  De 27 geplande managed Auth-dispatches zijn evenmin een volledige SQL-bovengrens.
- Startup, managed interne commando's, owned teardown en afsluiting moeten in
  dezelfde begrensde begroting passen. Onbekend is niet nul; onzekere dispatches
  worden niet teruggeboekt. Een kleiner testlabel sluit deze kosten niet vanzelf.
- De veertien echte foutpaden zijn niet op deze bron uitgevoerd. Ontbrekende
  terminal-/Auth-/cleanupbewijzen blijven UNVERIFIED.
- WAL-dekking blijft OPEN. Plan-node counters bewijzen niet de volledige
  startup-/utility-/achtergrond-/cleanupperiode. Geen nieuwe WAL-proef uitgevoerd.

## Volgende exacte beslisgrens

Eerst de kleinste echte component volledig begrenzen inclusief owned cleanup en
veilig afsluiten, plus duurzame private retentie van originele bewijsstukken.
Pas daarna mag de ene ongebruikte poging worden verbruikt. De 47 volledige
eindketenkosten hoeven niet allemaal gesloten te zijn om een afzonderlijke,
aantoonbaar begrensde component toe te laten. Er is nu geen onderbouwd nieuw
maximum; een willekeurige budgetverhoging wordt niet gevraagd.

Na een toekomstige echte componentuitkomst: uitsluitend de concrete fout of
resterende noodzakelijke bewijsgrens behandelen. Geen automatische tweede run,
geen ownertelefoontest, geen hosted M45, geen 6E-12-serverrelease of 6E-21-vrijgave.

## Productspoor en behoud

Het productspoor is onafhankelijk op `product-parallel-next` vastgelegd en gepusht:
`5dd8aeaeb1f0a20662190ddd61211f70168d3e4a`. Het voegt herstelconceptvergelijking toe;
75 browser/fixturecontroles, 109 gerichte Node-tests en 64 release-/securitytests.
Dit is UI-PASS met werkelijke IndexedDB, gesimuleerde HTTP/Auth en HOSTED-PENDING.
Geen samenvoeging met dit bewijsspoor of `main`.

Alle 152 bestaande runtime-assets zijn in beide worktrees byte-identiek aan de
behouden runtime-inventaris. De oorspronkelijke vijf dirty bestanden én de gehele
statuslijst zijn gelijk aan de startmeting. Vier private paden gaven op Pages
404; geen 503 als afscherming aangemerkt. Geen Pages-publicatie gestart en geen
nieuwe ruwe uitvoerings-/Auth-/WAL-artefacten openbaar gemaakt.

Agents used: 2 bestaande agents. External AI calls/cost: 0 / EUR 0.00.
Real-member AI enabled: NO. Hosted Supabase touched: NO. Production touched: NO.
Hosted 6E-11 attempt used: NO. PG17/Auth component attempt used: NO.
`READY=false`.
