# Kleinste PG17/Auth-component: concrete beslisgrens

Bron: `phase6e11-proof`, `6ee8d14979dc33c8fa026622a5bce6704c0ef17b`.
Read-only broncontrole op 1 december 2026; geen stack, database, netwerk of CI
gestart. **Componentbegroting onvolledig; dispatch NO_GO; READY=false.** De
componentpoging en hosted poging blijven ongebruikt. Alle 47 eindketenposten
hoeven niet gesloten te zijn om een kleinere component toe te laten, maar wel
alle kosten die die component werkelijk kan veroorzaken.

## Huidige uitvoerroute en eerste blokkade

`_offline/phase6e11/endchain_v1/pg_auth_component/parent.py:64–76` voert
onvoorwaardelijk `gate.install → clean47 → workers → elf Auth-cases` uit.
Er bestaat hier geen startup-only selector. Alleen een ander label, minder
rapportage of het niet bekijken van een receipt verandert de uitvoering niet.

De eerste onvolledig begrensde handeling is
`_offline/phase6e11/ci41/runner.py:139`: één `supabase db start`, timeout 600s.
Het configblok op regels 132–136 wijzigt uitsluitend projectnaam en PG-major.
De concrete startup-implementatie kan bij een nieuw volume ook de enabled
Realtime-, Storage- en Auth-migratiejobs starten. De timeout is geen SQL-cap.

De lokale CLI-broncache staat op commit
`21db855916f2c2b12f61cde923a27094b8528b23`. De onderzochte TypeScript-route is
geen reden voor een Go-versus-TypeScriptblokkade. Wel zijn dit concrete kosten:

- `apps/cli/src/command-internal/db-bootstrap/start-database.ts:234–240` bouwt
  de Postgrescontainerspecificatie en maakt/start de container.
- `db-bootstrap/postgres.service.ts:439–445` configureert een periodieke
  `pg_isready`-healthcheck en `restartPolicy: "unless-stopped"`. De drie
  healthcheck-retries zijn geen maximum voor de gehele containerlevensduur en
  geen restartbudget. Een brongebonden eindig maximum voor alle gevolgen tot
  bevestigde stop ontbreekt.
- `db-bootstrap/db-setup.ts:758–839` kan Realtime migreren/seeden, de
  Storage-migratiescript uitvoeren en `gotrue migrate` starten. Volledige SQL-
  en foutpadgrenzen van deze jobs en de PG-image-initialisatie ontbreken in de
  componenttoelating. Eén outer CLI-call telt niet als bewijs dat dit één SQL is.

Raw bronhashes van die drie gelezen upstreambestanden, in dezelfde volgorde:

```text
e628d3a50c1691af287e4426fa8f6ad2f4ac24738260cd43c90e2793158252cf
cc898a0e73bf2cf9d7be0390af4925a9acd47a9f5d68811834cfa4640965721b
71732e50bbb51042a56f5d518dc9e09846b57862f7011d95247e840d34df032b
```

Dit is een begrensde inspectie van bestaande bronbestanden, geen claim dat de
hele cache ongewijzigd is of dat een releasebinary opnieuw onafhankelijk is
geverifieerd. Er is geen nieuwe algemene OCI-attestatie-eis toegevoegd.

## Deelgrenzen en teleenheden

De grens blijft **2338 normaal +11 veiligheidsreserve =2349 absoluut**.
De bestaande meter onderscheidt native/protocolcommando's en vooraf gereserveerde
managed Auth-/CLI-kosten (`runtime_budget.py:33–60`, `admission_budget.py:1–8`).
Proces-, HTTP-, SQL- en byteaantallen worden afzonderlijk geregistreerd. Zij
mogen niet zonder de bestaande kostmapping bij elkaar worden opgeteld.

| Onderdeel | Wat de huidige bron daadwerkelijk begrenst | Wat ontbreekt / kleinere proef |
|---|---|---|
| Workflow/setup | Private Pythonvenv, exacte packageversies, jobtimeout 25 min; dat zijn proces-/configgrenzen | Geen afgeleide volledige databasecommandogrens; dependency-installaties en exportverkeer zijn aparte categorieën |
| Base-install | Drie outer CLI-calls: version, init, db start; dit betreft uitsluitend de base-methode | Inner startup-SQL, imagescripts, migratiejobs, health/restart/foutpadkosten onbekend |
| clean47 | De bestaande inventory telt voor canonical 1–44 1552 body-statements en 2256 verklaarde CLI-slots | Geen totaal of nieuw meetbewijs; observer/isolation/native/setup ontbreken hierin. Kan vervallen in een nieuwe startup-smokevariant, niet in de huidige entry |
| Auth serve-start | Bestaand sourcecontract: conditioneel maximaal 3 SQL, inclusief zijn beschreven foutprefixen | Alleen de gepinde serve-only route met alle bestaande precondities; niet `gotrue migrate`, HTTP-acties, volledige lifetime of WAL |
| Auth-testverkeer | Elf bestaande cases; 27 geplande managed dispatches volgens de behouden review | `11*524=5764` is een blanket-reservering, geen gemeten minimum of bewezen SQL-bovengrens. Minder cases verwijdert de benodigde startup niet |
| Lokale ATTEST | Eén expliciete native SQL op `pg_auth_component/runner.py:113` | Moet zichtbaar in lokale componentkosten blijven; de comment “not charged to hosted 2349” maakt dit niet kosteloos |
| Auth-containercleanup | `lifecycle.py:175,204–205`: maximaal 16 Dockercommando's, inclusief maximaal 7 sluitcommando's (5 stop/2 remove) | Dit is geen SQL-grens en geen bewijs van volledige cleanup na een echte fout. Tel 16+7 niet dubbel; trek ze niet als SQL van de reserve 11 af |
| DB-cleanup | Parent inspecteert/stopt bij bevestigde ownership | Bij installatiefout kan `owned=None` blijven (`parent.py:56,105`). Bij succes wordt het volume behouden (`:103`); volledige owned container-/volumeverwijdering is niet geïmplementeerd |
| Openbare export | Eén gesloten JSON-samenvatting, maximaal 4096 bytes; geen raw glob-upload | Geen duurzaam origineel bewijs. Bestandsgrootte is geen SQL-/HTTP-cap |
| Private bewaring | Mains aparte private opslag-smoke PASS: native artifact, terugleeshash, anonieme 404 en ingestelde 90 dagen; harde $0-betaalgrens bevestigd door owner | Publieke componentrunner naar private opslag nog niet geïmplementeerd. Bundel-, upload-, teruglees-, verificatie- en foutafsluitingskosten per componentrun blijven onbekend, niet nul |

Voor private bewaring worden repo-/rechtencontrole en de onschuldige
write/read/hash-smoke als preflight geboekt, afzonderlijk van de ene PG/Auth-poging.
Componentupload en het teruglezen van originele bytes horen vervolgens in de
componentbegroting, ook na een uitvoeringsfout. Een HTTP-upload is niet een
managed Supabase Auth-request en wordt niet willekeurig naar SQL omgerekend.
Er is geen automatische retry aangenomen. Zie Mains afzonderlijke
[private-retentienotitie](PHASE6E11_PRIVATE_RETENTION_20261201.md) voor de werkelijke
bestemming, rechten, bewaartermijn en verificatie; deze review verleent geen
opslagautoriteit.

Aanvulling op basis van Mains lokale `closure-20261201/private-storage-readback.json`:
private opslagrun **46610783326** is geslaagd, artifact **15469105130** bevat
een ZIP van 326 bytes met 192 bytes harmless receipt. De teruggelezen ZIP-SHA256
is `62f47ca9a4f4d696fa74b8fe5c4c2049508fe392aa9ac1588c50698af9485c70`;
de inhoud-SHA256 is `03ae69c2833b0c0c30258f22f84e3d305798ae9fc9205d0093f31067450fff62`.
Anonieme artifacttoegang gaf 404; de ingestelde vervaldatum is
`2027-03-01T08:51:23Z` (90-dagenbeleid, geen claim dat toekomstige verwijdering
al is waargenomen). Volgens Main ging één geweigerde dispatch (HTTP422, geen job)
vooraf aan één geaccepteerde run met gecorrigeerde branchref. Dit verbruikte geen
PG/Auth-componentpoging. Opslag-SQL is nul; HTTP- en runneraantallen blijven
afzonderlijk. Interne upload-actionverzoeken zijn niet als nul of als volledig
geteld aangemerkt. Deze opslagproef bewijst niet het nog ontbrekende
publieke-componentrunner → private-repository transport. De 90-dagenretentie
geldt voor artifacts/logs, niet voor ruwe receipts in Git-historie.

## Wat een kleinere proef kan uitsluiten

Een aparte expliciete componentroute kan appmigraties/clean47, de drie workers
en de elf foutcases overslaan. Dat is een wijziging van de proefscope, geen
automatische wijziging van productsemantiek of toelating van producttests.
Het levert geen canonical44-, foutmatrix-, productintegratie- of eindketenbewijs.
De bestaande canonical-componentreader vereist de echte 44 oorspronkelijke
refsets; afwezigheid daarvan wordt niet vervangen door een fake rootreceipt of
een lege PASS.

Een betekenisvolle minimale accountproef houdt nog koude PG17-start, de benodigde
Auth-schemavoorbereiding, serve-start, een synthetische gebruikersactie en owned
afsluiting over. Alleen serve/health bewijst geen gebruikersflow. Realtime/Storage
kunnen in beginsel door expliciete configuratie worden uitgesloten, maar daarmee
verdwijnen PG-initialisatie, benodigde Auth-migraties en cleanup niet. De huidige
parent/Context-route wordt door die configuratie niet vanzelf een kleine proef.

Er is nu **geen complete bewezen normale of foutpadbovengrens** voor zo'n nieuwe
variant. Er is evenmin bewezen dat een budgetverhoging nodig is. Daarom is geen
nieuwe runtimevariant gebouwd die de eerste onbekende handeling toch zou mogen
uitvoeren, en geen algemene begrotingslaag toegevoegd.

## Exacte beslisgrens

Binnen de huidige regel: eerst een eindig brongebonden startup-/Auth-/cleanupplan
en de concrete private bewijsroute afronden; tot die tijd de poging ongebruikt
houden. Benodigd zijn de volledige relevante init/migrate/stop-effecten en hun
bronbinding, vooraf begrensde retry/restartpaden en ownership vanaf mogelijke
gedeeltelijke creatie. Een timeout, HTTP200, gereserveerde 128 of later meetresultaat
is daarvoor geen vervangend voorafgaand bovengrensbewijs.

Als de eigenaar juist een eerste meting wil toestaan terwijl zulke interne kosten
nog onbekend zijn, is dat een expliciete uitzondering op de huidige toelatings-
en meetregel. Die toestemming staat niet in deze opdracht en is niet afgeleid uit
de private-repository-GO. Er wordt geen willekeurig nieuw maximum voorgesteld.

## Verificatie en overdracht

Een read-only AST-/broncheck bevestigt de vaste parent-callvolgorde, de drie
base-install CLI-calls en 600s deadline, het conditionele Auth-servecontract,
de inclusieve Dockercleanupgrenzen, de gesloten publieke upload en de genoemde
upstreamcalls. Geen kandidaatmodule of stack uitgevoerd. Geen productiecode,
workflow, historische pin, reader of selectie aangepast; alleen deze notitie.
De eerdere 452 tests zijn niet opnieuw uitgevoerd of als nieuw bewijs opgevoerd.

Volledige 47-postenstatus blijft de behouden **0 CLOSED /19 PARTIAL /28 OPEN**;
de hierboven benoemde deelgrenzen zijn geen nieuwe gesloten volledige posten.
WAL en actuele fout-/cleanupbewijzen blijven onbewezen. Private retentie wordt
door Main behandeld. Productwerk loopt onafhankelijk door. Bronanalyse stabiel;
geen extra agent, commit, push, dispatch of netwerk-/DB-handeling door Agent1.
