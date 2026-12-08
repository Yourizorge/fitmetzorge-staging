# Eenmalige private metadata-proef — 8 december 2026

De owner heeft exacte kandidaat `34035671db8050901222c6cb836c67c16614df77`
goedgekeurd: één nieuwe dispatch, maximaal acht minuten runner, twaalf expliciete
runner-GETs, maximaal 92 operatoraanvragen, twee kleine artifactuploads, 90 dagen
private bewaring, geen retry. Geen accounts, containers, PostgreSQL/Auth of hosted
Supabase. De bestaande harde betaalgrens blijft €0. Interne native GitHub-actie-
aanvragen zijn niet volledig geteld; volledige SQL/WAL-toelating volgt hier niet.

## Voorbereiding

- 23 kandidaattests en Actions-contextvalidatie PASS; manifest zes bronnen exact.
- Operatorhelpers staan uitsluitend in de genegeerde stagingwerkboom onder
  `supabase/.temp/intent-execution-20261208/main`.
- Lokale reviews herstelden de begrenzing van polls, behoud van primaire fouten,
  disable-verificatie na onbekende PUT-uitkomst en een workflow-inventarisconflict.
  Een bestandsnaam die de standaard Python-module `operator` overschaduwde is vóór
  extern gebruik hernoemd naar `intent_operator.py`.
- De definitieve selectie vóór eerste externe aanvraag bevatte 47 lokale tests.
  Doubles bewijzen geen externe uitvoering. De oorspronkelijke 45-testreceipt
  blijft bewaard, evenals de later toegevoegde negatieve test.

## Werkelijke voorcontrole en lokale stop

Preflight: 17 GETs, private repository-ID `1479036277`, bevoegde owner,
90-dagenretentie, zeven oude workflows disabled, nieuwe workflow/poging afwezig.
Beide verwachte 404s horen bij de nog niet geïnstalleerde workflow.

De eerste installatieaanroep stopte vóór API-initialisatie: de operator verwachtte
dat beide behouden readerbestanden al in de private tree aanwezig waren.
`closed_readback.py` was aanwezig met de exacte blob; `intent_readback.py` ontbrak.
Dit is een foutieve inventarisaannname, geen afwijking van de goedgekeurde kandidaat.
Werkelijke kosten op dit stoppunt: 17 GETs, nul installatiewrites, nul dispatches.

De beperkte correctie accepteert alleen het toevoegen van dat al goedgekeurde
bestand binnen dezelfde acht paden. Een bestaand readerbestand moet exact dezelfde
blob, type en mode hebben; overige blobs blijven gelijk. Kandidaatcode, hashes,
rechten, limieten en private workflowbytes veranderen niet. De oorspronkelijke
stop blijft intact. Lokale hervatting vereist aantoonbaar nul installatieslots
of mutatiemarkers en krijgt een nieuwe eenmalige receipt. Geen requestrefund.

## Uitkomst: READBACK_VERIFIED

De enige run en de onafhankelijke artifactteruglezing zijn daadwerkelijk geslaagd.
READY blijft false: deze proef heeft geen PostgreSQL/Auth gestart.

De aanvullende lokale operatorselectie na de ontbrekende-bestandcorrectie:
**56/56 PASS**. De eerdere lokale stop/receipts zijn niet verwijderd of aangepast.
De private installatie is bevestigd op commit
`cfaa44c2d9d816662a7dada126d4aadcb11304b1`: acht exacte bestanden, alle overige
blobs ongewijzigd. Workflow-ID `445365206`.

Eén dispatch is geaccepteerd met HTTP 200; poging verbruikt. Run
[`48041641167`](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/48041641167),
eerste poging, exacte private SHA, owneractor en `workflow_dispatch` bevestigd.
De eerste poll zag de run bezig; de tweede zag `completed/success`. Er waren
geen herhaalde dispatches. Vervolgens is uitsluitend de nieuwe workflow disabled
en teruggecontroleerd; ook de zeven oude workflows zijn nog disabled. De private
repository en 90-dagenretentie zijn opnieuw bevestigd.

Twee originele artifacts zijn afzonderlijk teruggelezen. Voor beide kloppen de
native ZIP-hash, bron-/privatecommit-/runbinding, exacte memberidentiteit en
retentie. Anonieme metadata geeft voor beide 404. De resultreceipt bevat
`READBACK_VERIFIED`, fase `complete`, en bindt de werkelijke intent-ZIP- en
memberhash. Er zijn geen ontbrekende receipts gereconstrueerd of geüpload.
Een aanvullende lokale controle heeft de bronvastgelegde canonieke intentencoding
opnieuw berekend: 571 bytes en exact dezelfde memberhash. Dat is een vergelijking,
geen aangemaakt uitvoeringsbewijs. De tweede reviewer controleerde de gesaneerde
receipts en bronhashes lokaal; hij downloadde de private ZIPs niet opnieuw.

| Bewijs | SHA256 |
|---|---|
| Intent ZIP | `aa828a1318e39a663e9e96e12bbf63616367f00e658be7824b336767cc56969a` |
| Intent member | `36f3b24894130e0f91668c2ac30f142a202605e826c4a7e0354aabff89310ddc` |
| Result ZIP | `076c368a1189e76dafea000aa6b87520509c78fc68e09a39d7353b21d753a933` |
| Result member | `3d75717dcca4beab5dc0281b5d94db4be413b78ee3a97fad93349f180392c68e` |

Beide artifacts melden verval op **8 maart 2027, 10:37:39 UTC** (11:37:39
Nederlandse tijd). Originele artifacts blijven uitsluitend in de private repository.
Geen ruwe download, signed URL, token, API-response of Auth-inhoud in dit rapport.

| Operatorfase | Werkelijk / maximum |
|---|---:|
| Preflight | 17 / 17 |
| Installatie | 16 / 16 |
| Dispatchguard | 14 / 14 |
| Dispatch | 1 / 1 |
| Polls | 2 / 20 |
| Sluiting | 12 / 14 |
| Onafhankelijke readback | 10 / 10 |
| Totaal operator | **72 / 92** |

Daarnaast: acht preflight-GETs en vier readback-GETs op de runner, **12 / 12**.
Samen 84 expliciete aanvragen; native checkout-/uploadinternals blijven onbekend.
Alle operatorreserveringen hebben een opgeslagen uitkomst; nul onbekende
transportuitkomsten. Eén create-only dispatchmarker, geen tweede poging.
Geen account-, container-, database-, fixture- of hosted cleanup nodig: die zijn
niet gestart. De code-installatie blijft privé; alleen de workflowbediening is uit.

## Wat hierdoor wel en niet gesloten is

Het exact gebonden private runnerpad kan nu een klein origineel intentartifact
opslaan, teruglezen en aan zijn resultaat koppelen; ook onafhankelijke teruglezing
en uitschakeling zijn bewezen. Dit sluit deze opslag-/terugleesblokkade voor deze
afgebakende kandidaat. De oorspronkelijke oorzaak van run `47179389002` blijft
UNKNOWN; die run blijft verbruikt/INCOMPLETE.

Nog open: actuele vierrollen-Auth en sessie-intrekking, integrale workflows en
autorisatie, terminal-/write-/delete-/cleanupbewijs, volledig begrensde SQL-kosten
en WAL-dekking. Een volgende vierrollen-kandidaat moet de bewezen reader exact
hergebruiken en opnieuw brongebonden worden toegelaten. Deze toestemming is
verbruikt; geen nieuwe PG/Auth- of volledige integratierun gestart. Geen 6E-11-
PASS, ownertelefoontest, freeze, hosted activatie of main-/Pages-release afgeleid.

De lokale originele operatorreceipts, hashes en oorspronkelijke stop blijven
behouden onder de genoemde ignored map. Het gesaneerde overzicht staat in
`INTENT_READBACK_EXECUTION_RECEIPT_20261208.json`.

De productpreview op `http://127.0.0.1:18779/` is opnieuw gestart met de huidige
kandidaat. Dertien opt-in assets zijn tegen lokale bronbytes gecontroleerd;
vier private paden geven 404. Dit is uitsluitend localhost, geen Pages- of
telefoonpublicatie. De 152 bestaande runtime-assets per werkboom, vijf oorspronkelijke
wijzigingen en veertig historische receipts zijn opnieuw gelijk bevonden.
Publieke staging-main bleef `bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`.

Het gelijktijdige productwerk staat los van deze proef: commit
`fd30a669d8587f25a46ed9519d6df94121b4df6e`, 942 tests, 228 body-, 192 login- en
504 compositiebrowserchecks, alle lokale synthetische checks PASS. Geen nieuwe
backendclaim. Zie `PRODUCT_BODY_AUTH_INTEGRATION_20261208.md`.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
