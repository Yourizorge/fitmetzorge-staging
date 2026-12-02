# Eenmalige route-/listenerdiagnose — uitvoeringsrapport

Dit rapport hoort uitsluitend bij de nieuwe owneropdracht van 2 december 2026.
De eerdere componentpoging `46924629628` en healthpoging `46933499583` blijven
verbruikt; historische fouten worden niet achteraf tot PASS verklaard.

## Voorcontrole

Publieke bewijsbasis: `80a65db2eb8a06ff495753cc0346d44ec3eedf42`.
Productbasis: `ff7b85f85110ad8a9eac5915c3475740b3c97eb9`.
Stagingmain: `bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`.

Main heeft de bestaande private bewijsrepository, repository-ID, owneractor,
90-dagenretentie, eerdere afgesloten runs en uitgeschakelde workflows read-only
gecontroleerd. Nieuwe poging-ID: `phase6e11-route-diagnostic-20261202`.
De oorspronkelijke vijf werkboomwijzigingen, de 152 runtime-assets per werkboom,
de uitgevoerde historische manifestbronnen en bewijsbestanden zijn ongewijzigd.
Receipt: `supabase/.temp/route-execution-20261202/main/preflight.json`.

## Uitvoering en exacte bronbinding

De ene dispatch is geaccepteerd op 2026-12-02 18:15:37 UTC. Run
[46937560674](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/46937560674)
is werkelijk uitgevoerd en geëindigd met `failure` / **INCOMPLETE**. De poging
is verbruikt. Er is geen tweede dispatch, rerun of uitvoeringsretry gedaan.

| Binding | Exacte waarde |
| --- | --- |
| Publieke kandidaat | `2ccb3a6626c68ecb931f1597ebd746d107528d42` |
| Private uitvoeringscommit | `914bd522093fcd59affdf05c0e58e9da041c607d` |
| Manifest SHA256 | `2815c7c9070f7206dd956318c81eaffd30eb37ea0be647fbee28c8c9ae1a61e7` |
| Workflow SHA256 | `cebcf31ffefe9a35e731e22641dc37e17a2a162b50f0e73d0453664324f7e37a` |
| Private workflow | `438670930`, `phase6e-route-diagnostic.yml` |
| PostgreSQL / Auth | 17.6 / verwachte v2.197.0 bevestigd door interne health |
| Docker Server | 28.0.4 |

Veertien manifestbronnen plus manifest en actieve workflowkopie zijn privé
byte-identiek geïnstalleerd. Main draaide onafhankelijk 60 lokale tests PASS
op stabiele bron; de auteursrun met dezelfde 60 tests wordt niet opgeteld.
Actions-contextvalidatie met actionlint 1.7.12: exit 0. De drie shellscripts
slagen voor syntaxcontrole. Dit waren voorbereidingstests, geen Dockeruitvoering.

## Wat de echte diagnose heeft bewezen

1. De eigen Auth-container draaide in alle vier bevestigde snapshots, zonder
   restart of OOM. PID 1 was `auth`; de netnamespace toonde een listener op
   `:::9999`. Dit is geen inode-/PID-binding van de socket.
2. De aangevraagde hostpublicatie `127.0.0.1:59999` stond wel in de configuratie,
   maar de effectieve Docker-poortpublicaties waren viermaal leeg. De controle
   stopte de runnerroute met `RouteError / route_mapping_unavailable`.
3. Er is daarom **geen nieuwe runner-GET verstuurd**. `health.category=not_started`
   is geen gemeten connection-refused of timeout. De foutregistratie noemt fase
   `measurement`, met laatste metadata-dispatch `route_proc`.
4. De bestaande BusyBox-clientmogelijkheden zijn eerst werkelijk gecontroleerd.
   Daarna gaf precies één interne IPv4 `GET /health` HTTP **200**, een bruikbaar
   antwoord van 107 bytes en de verwachte versie. Deze aanvraag liep circa
   0,071 seconde. Er zijn nul account-, login- of accountdelete-aanvragen gedaan.
5. De interne PASS verving de primaire runnerroutefout niet. Het oorspronkelijke
   resultaat blijft `cause=UNDETERMINED`, `comparison_complete=false` en
   `status=INCOMPLETE`; de interpretatie hieronder is een afzonderlijk oordeel.

De directe oorzaak van de **huidige routeblokkade** is dus aantoonbaar de
ontbrekende effectieve hostpoortpublicatie, niet een onbewezen crash van Auth.
De bron van precies de waargenomen Docker-versie verklaart dit: poortmapping
wordt overgeslagen voor interne netwerken in
[Moby v28.0.4, daemon/network.go, regels 858–866](https://github.com/moby/moby/blob/v28.0.4/daemon/network.go#L858-L866).
Dit past bij de onveranderde `--internal`-opstelling en de vier snapshots.
Er is in deze proef geen netwerkbeveiliging versoepeld om de route te repareren.

Voor de oude healthpoging ontbreken deze gelijktijdige versie-/mappinggegevens.
Dezelfde opstellingskeuze maakt dit een sterke verklaring voor die oude fout,
maar geen retrospectief sluitend oorzakelijk bewijs. De historische oorzaak
blijft daarom **UNKNOWN** waar het oorspronkelijke bewijs ontoereikend is.

## Belasting en veilige afsluiting

| Grootheid | Werkelijk waargenomen | Grens / beperking |
| --- | --- | --- |
| Totale meetprogrammatijd inclusief cleanup | 36,877 s | 300 s normale fase + 120 s cleanup |
| Normale Dockercommando's | 38 | maximaal 46 |
| Cleanup-Dockercommando's | 20 | maximaal 24 |
| Containers | 3 creaties, maximaal 2 gelijktijdig | geen extra clientcontainer |
| HTTP-health | 1 intern; 0 runner | maximaal 1 per route |
| OpenSSL | 1 | behouden certificaatopbouw |
| Expliciete psql-dispatches | 3 | geen volledige interne SQL-telling |
| Expliciete SQL-reservering | 17 | interne startup/Auth/afsluitings-SQL onbekend |
| Temp blocks in twee statistieksnapshots | beide 0 read / 0 write | geen volledige afsluitingsdekking |
| WAL-teller in twee snapshots | 5.601.288 → 6.910.341 bytes | verschil 1.309.053; geen volledige of per-query WAL-dekking |

De eerste begrensde PG-readinesscontrole heeft `confirmed=false` en
`outcome_unknown=true`; de tweede, vooraf toegestane readinesspoll is bevestigd.
De eerste dispatch blijft meegeteld. Dit is geen nieuwe Auth-aanvraag of retry
van de volledige proef. De waargenomen statementstatistieken (104 → 719 totaal,
0 → 614 voor Auth) zijn geen bovengrens of volledige interne commandobegroting.

Alle twintig cleanup-dispatches zijn bevestigd: eigen Auth gestopt/verwijderd,
migrator verwijderd, PG gestopt/verwijderd, eigen netwerk verwijderd en
onafhankelijk afwezig bevonden. `containers_absent=true`; de laatste
`network_absence`-controle is bevestigd. Er zijn geen accounts gemaakt;
de velden voor accountflowbewijs blijven onbewezen en worden niet als PASS
herlabeld. Startup-/shutdown-statistiekdekking en volledige WAL blijven onvolledig.

De workflow is na afloop uitgeschakeld. De ene disable-PUT kreeg HTTP 204;
de onmiddellijke readback was nog niet `disabled_manually`. Die oorspronkelijke
stopreceipt blijft bewaard. Een afzonderlijke latere **read-only** controle
bevestigde `disabled_manually`, zonder tweede PUT. Ook de drie eerdere workflows
bleven uitgeschakeld. Twee te vroege lokale pollaanroepen zijn vóór ieder
HTTP-verzoek geweigerd door de 35-secondengrens; nul extra API-calls, geen
dispatch. Deze lokale stopregistraties blijven behouden.

## Originele bewaring en teruglezen

Beide native artifacts staan uitsluitend privé en hebben 90 dagen retentie,
tot **2 maart 2027, 18:15:38 UTC**. Bron-/runbinding, ZIP-digest en individuele
bestands-SHA256 zijn onafhankelijk teruggelezen en gecontroleerd. De workflow
zelf bevestigde tevens geweigerde anonieme toegang. Geen ruwe artifacts in Git
of Pages; onderstaande identifiers en digests zijn gesaneerde verwijzingen.

Een tweede agent controleerde daarna uitsluitend de lokale terugleesreceipt:
de resultmemberhash, bronbinding, alle twintig cleanup-events en de conclusies
zijn consistent. Dit is een onafhankelijke inhoudsreview, geen tweede remote
download of uitvoering. Receipt: `agent2-readback-review.json` in dezelfde
genegeerde map. Main bevestigde de uiteindelijke disabled-status afzonderlijk.

| Artifact | ID | Native ZIP SHA256 |
| --- | --- | --- |
| intent | `15639785233` | `1c5c39e6682760a13213b8921ceb394ac6b50ad7009fa74290161cee532666f8` |
| metadata, 7 originele JSON-leden | `15638950561` | `b8d2bcaeb0f4ccf25fb1468a2ce0d8658e6de82639ca119defa43e6be5fcd693` |

Originele `result.json` SHA256:
`82f899b05705aa29ec9538c81f55bcd07a6d5563c8cf23de6f88804a7015e475`.
Lokale genegeerde operatorreceipts staan onder
`supabase/.temp/route-execution-20261202/main/`: `candidate-check.json`,
`install-verify.json`, `dispatch.json`, `poll-04.json`, `result-readback.json`,
`disable.json` en `disable-readback-confirmation.json`. Er is niets opnieuw
gemaakt om ontbrekende oorspronkelijke meetgegevens in te vullen.

## Eerstvolgende grens

De route naar de geïsoleerde Auth-service moet als nieuwe kandidaat aansluiten
op de behouden interne netwerkisolatie. Bereid bijvoorbeeld een uitsluitend
aan de eigen container-/netwerkidentiteit gebonden interne clientroute voor,
zonder publieke poort, extra container of algemene egress. De precieze route,
clientmogelijkheden en commandokosten moeten eerst offline worden gevalideerd.
Een nieuwe echte component-/integratie-uitvoering vereist een afzonderlijke
toelating; deze verbruikte diagnose verleent geen vervolgdispatch.

Accountflow, volledige SQL-/WAL-begroting, oorspronkelijke terminal-/Auth-/
cleanupketen en echte productintegratie blijven open. De later benodigde
productrunner moet bovendien 6E-21 uit laten; zie het onafhankelijke
`PRODUCT_COHESION_INTEGRATION_20261202.md` op de productbranch. Geen bundeluitrol.

## Bewijsgrenzen

Het parallelle productresultaat staat op branch `product-parallel-next`, commit
`6c93f2003cc101794ada2ed4f07e64e905207997`. Het verbindt bestaande schermen met
behoud van onopgeslagen invoer en bestaande concepten; 305 pure tests, 342 echte
browserchecks en 96 finale Python-regressies slagen als afzonderlijke lagen.
De Python-selectie omvat de 17 protocol- en 27 handler/adaptertests; niet optellen.
De aanvullende 8 pure kruiscontracttests slagen eveneens. HTTP/Auth en
serveropslag in de preview blijven gesimuleerd; IndexedDB-conceptopslag is echt
lokaal. Geen nieuwe echte product-PG/Auth-run uitgevoerd.
Zie [productrapport](https://github.com/Yourizorge/fitmetzorge-staging/blob/6c93f2003cc101794ada2ed4f07e64e905207997/docs/PRODUCT_COHESION_20261202.md)
en [integratieplan](https://github.com/Yourizorge/fitmetzorge-staging/blob/6c93f2003cc101794ada2ed4f07e64e905207997/docs/PRODUCT_COHESION_INTEGRATION_20261202.md).

Snapshots vóór en na een aanvraag zijn niet atomair. Een interne health-PASS
bewijst geen werkende runnerroute. Een runnerhealth-PASS bewijst geen accountflow,
duurzame productopslag, volledige WAL-dekking of volledige 6E-11-toelating.

`READY=false`. Hosted poging ongebruikt; latere grens 2.349 ongewijzigd.
Geen hosted Supabase, echte ledengegevens, productie, APPFMZ, website of JARVIS.
Geen merge naar main of Pages-publicatie. Externe AI-calls/kosten: 0 / EUR 0,00.
