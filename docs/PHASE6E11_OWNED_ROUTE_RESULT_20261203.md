# 6E-11 — exact-owned healthroute, één private uitvoering

**Uitkomst: healthroute bevestigd / OBSERVATIONS_ONLY. Workflow FAILURE.
6E-11 READY=false; geen volledige integratietoelating.**

De owner gaf op 3 december 2026 expliciet toestemming voor één nieuwe poging op
bron `a12faac82fdfb8829102d55d3822a40c8bb79bb1`. Deze toestemming is gebruikt:
precies één geaccepteerde dispatch, geen retry. De eerdere pogingen blijven
verbruikt en hun oorspronkelijke bewijs is ongewijzigd.

## Exacte bron- en runbinding

| Onderdeel | Binding |
|---|---|
| Publieke goedgekeurde kandidaat | `a12faac82fdfb8829102d55d3822a40c8bb79bb1` |
| Manifest SHA256 | `d769bf0c4d5dd8b5a3c223964370698818ea70b55665201f34d7388fd749976f` |
| Workflow SHA256 | `3750b6658433778887ca79281d6ee2b7971256d2a9edd286d19d90f1a758bf1f` |
| Private workflowcommit | `d668c9c30300387202df2a7b6fd6b91ce2a4f4f7` |
| Private repository | `Yourizorge/fitmetzorge-staging-evidence`, ID 1479036277 |
| Nieuwe poging | `phase6e11-owned-route-20261202` (vastgelegde identifier; uitvoering op 3 december) |
| Run / job | `47046717001` / `144048219551` |
| Workflow | `439226453`, na uitvoering `disabled_manually` |
| Dispatch | 3 december 2026, 07:00:14 Europe/Amsterdam; run_attempt=1 |

[Private run — alleen voor bevoegde gebruikers](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/47046717001).
De 16 manifestbronnen, het manifest en de actieve workflowkopie zijn vóór
uitvoering exact gecontroleerd: 18 geïnstalleerde bestanden, zonder inhoudelijke
wijziging. De bestaande 32/32 kandidaattests en Actions-contextvalidatie werden
alleen hergebruikt nadat dezelfde hashes bevestigd waren. Er is geen nieuwe
productintegratie-, account- of hosted-Supabase-run gestart.

## Wat de echte proef bewijst

- De runner bereikt de exact aan container-, image-, netwerk-, nonce-, bron- en
  runidentiteit gekoppelde container-IPv4-route. Vier selectieve ownershipreads
  en een kernelpeercontrole zijn vastgelegd.
- Die ene directe GET /health ontvangt HTTP 200, 107 bodybytes en de verwachte
  GoTrue-versie 2.197.0. Laatste fase: `version_checked`; socketclose bevestigd.
- De ene containerinterne vergelijkingsaanvraag ontvangt eveneens HTTP 200,
  107 bytes en dezelfde verwachte versie. Geen accountaanmaak, login of delete.
- PostgreSQL meldt 170006 (17.6); de Docker-serverversie is 28.0.4. De gepinde
  Postgres- en Auth-imagebindingen bleven behouden.
- Alle vier snapshots tonen nog steeds een ingestelde loopbackmapping zonder
  effectieve publicatie. De nieuwe directe route werkt desondanks. Het oude
  veld `cause=UNDETERMINED` wordt niet achteraf veranderd.
- Inspecties en connect zijn niet atomair; geen TLS- of cryptografische
  procesidentiteitsclaim voor deze lokale plaintext-healthroute.
- De autonome measurementstap en gesloten metadata-export eindigden succesvol.
  De measurementproducent registreert `OBSERVATIONS_ONLY`, niet full PASS.

## Begroting en waargenomen belasting

| Eenheid | Werkelijk | Toegestane grens / betekenis |
|---|---:|---|
| Measurement inclusief cleanup | 24,484 s | 300 s werk + 120 s cleanup |
| Cleanup vanaf eerste cleanupdispatch | circa 0,536 s | 120 s |
| Dockerwerk | 42 | 50 |
| Dockercleanup | 20 | 24 |
| Healthaanvragen | 2 | 2 |
| Accountaanvragen | 0 | 0 |
| Containercreaties / maximaal gelijktijdig | 3 / 2 | 3 / 2 |
| Eigen intern netwerk | 1 | 1 |
| OpenSSL-dispatches | 1 | 1 |
| Expliciete psql-dispatches | 3 | 3 |
| Gereserveerde expliciete SQL-tekstslots | 17 | Geen volledige interne SQL-telling |

Gebeurtenis 14, de eerste `pg_ready`-dispatch, blijft
`confirmed=false/outcome_unknown=true`. Een volgende vooraf begrensde
readinesscontrole slaagt. De onzekere dispatch blijft volledig meegerekend;
geen terugboeking en geen herhaling van de gehele uitvoering.

De twee numerieke snapshots meten uitsluitend **before_migrate → after_migrate**:
615 waargenomen statementcalls, waarvan 614 Auth-calls; WAL-tellerdelta
1.309.053 bytes; tijdelijke blokken gelezen/geschreven: 0/0. Het stats-resetpunt
is gelijk en er is geen geregistreerde deallocatie in dit venster.

Dit zijn geen bovengrenzen of volledige toerekeningen voor startup, health,
achtergrondprocessen of shutdown. `total_internal_sql=null`,
`WAL_complete=false`, `startup_capture_complete=false` en
`shutdown_capture_complete=false` blijven behouden. De latere hostedgrens
2.349 verandert niet. Geen oude 47 kostenposten worden door deze microproef
stilzwijgend als gesloten gemarkeerd.

## Cleanup en bewijsbewaring

De 20 cleanupdispatches zijn bevestigd. De drie exact eigen containers zijn
verwijderd, met aansluitende naam-/afwezigheidscontroles. De netwerkcontrole
toont geen resterende deelnemers, gevolgd door verwijdering en een bevestigde
afwezigheidscontrole. Geen cleanupfout is geregistreerd.

Er zijn geen accountacties uitgevoerd. Een aparte users/sessions-afwezigheidsquery
is niet uitgevoerd; de oorspronkelijke accountvelden blijven daarom niet-bewezen.
De volledige wegwerpcontainers zijn verwijderd, maar dit is geen accountflow-
of accountdeletebewijs.

De private workflow is na afloop uitgeschakeld, met bevestigende GET. Ook de vier
oude workflows blijven uit. Geen JIT of hosted fixture is aangemaakt of opgeruimd.

| Privaat origineel | Artifact-ID | Native archief SHA256 |
|---|---|---|
| Intent | 15690646832 | `de7d2864ee3bf1cff8ddd6b339095393d6669bd8f254d65cd5804dbad7654b7d` |
| Metadata, zeven gesloten JSON-leden | 15690921309 | `1dcedc7fa16eb7402e04255450e2b88e07591ed931d73918c5f7536bdff41ae4` |

Retentie en daadwerkelijke vervaltijd zijn gecontroleerd:
**3 maart 2027, 07:00:17 Europe/Amsterdam** (90 dagen).
Main las beide originele archieven terug, controleerde native digest,
memberhashes, gesloten schema's, bron-/privatecommit-/runbinding en retentie.
Een latere onafhankelijke controle gaf voor beide artifactmetadata-endpoints
anoniem HTTP 404. De repository is opnieuw als privé bevestigd.

Originele bestanden blijven uitsluitend in native private artifactopslag.
Dit publieke rapport bevat alleen gesaneerde conclusies, tellingen en hashes.
Geen raw logs, responsebody, tokens, credentials, connection strings of echte
ledeninhoud is toegevoegd. Een bestaande private joblog is alleen in geheugen
gelezen om gesloten foutmarkers te controleren; geen raw log is lokaal bewaard.

## Waarom de workflow toch FAILURE is

Stap 9, **Verify native archive digest original members expiry and anon denial**,
faalde na succesvolle measurement, exportvalidatie en artifactupload.

Het private log bevestigt dat `read-export` startte, het correcte artifact-ID
en het juiste workpad aanwezig waren, en daarna de generieke
`private_measurement_gate` NO_GO-marker plus exitcode 1 verscheen.
De catch bewaart geen specifieke fase of gesloten foutcode. Daarom blijft de
oorspronkelijke afwijsreden **UNKNOWN**.

Bronreview vond geen aantoonbaar onvermijdelijke codefout. Transport,
oorspronkelijke-bytevergelijking, anonieme controle en exclusief schrijven van
het readbackreceipt zijn mogelijke locaties, geen bewezen oorzaken.
De latere onafhankelijke controles bewijzen de nu teruggelezen archieven en
hun afscherming. Zij bewijzen niet dat de oorspronkelijke runnercontrole
slaagde of dat zijn oorspronkelijke lokale bytes achteraf volledig beschikbaar
zijn. De rode workflow wordt niet naar PASS gepromoveerd.

## Behoud en resterend werk

- Publieke main en Pages zijn niet gewijzigd.
- 152 bestaande runtime-assets per werkboom en de vijf oorspronkelijke
  ongecommitteerde wijzigingen zijn behouden.
- Migrations, frozen bronnen, 112 historische meetparen en incomplete stap 113
  zijn niet gewijzigd.
- Er is geen hosted Supabase-, JIT-, Auth-, migration-, Edge- of fixturehandeling.
  Daarom is ook geen nieuwe hosted databehoudsmeting of dry-run geclaimd.
- Productbranch `da53717fd3ff43fa93815036e60395e9d0a6ec9c` blijft ongewijzigd;
  deze proef is geen productintegratietoelating.
- 6E-21 blijft ongeaccepteerd. Geen ownertelefoontest, freeze of servervrijgave.

De concrete volgende onafhankelijke stap is een offline verbetering van de
readback-foutregistratie: eindige fase-/foutcodes, behoud van de primaire fout,
geen waarden of secrets. Gebruik de bestaande private artifacts als bron voor
een afzonderlijk gecontroleerde consumer; geen nieuwe health- of accountproef
nodig om deze lokale logica te testen. Een nieuwe echte uitvoering of account-
/productintegratie vereist haar eigen brongebonden toelating en pogingbesluit.
De huidige nieuwe diagnosepoging is verbruikt.

De directe clientroute is dus niet meer onbewezen voor deze ene stack/run.
Echte accountflow, volledige SQL/WAL-dekking, actuele samengestelde
PG17/Auth-productintegratie en volledige 6E-11-toelating blijven open.

Lokale gesaneerde receipts staan onder
`supabase/.temp/owned-execution-20261203/main/`:
`preflight.json`, `install-verify.json`, `dispatch.json`,
`poll-02.json`, `disable.json`, `result-readback.json`,
`log-marker-read.json`, `independent-check.json` en behoudsmetingen.
Deze genegeerde receipts worden niet naar Git of Pages gekopieerd.

External AI calls/cost: **0 / EUR 0,00**
Real-member AI enabled: **NO**
Production touched: **NO**
