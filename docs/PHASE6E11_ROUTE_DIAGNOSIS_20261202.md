# 6E-11 â€” voorstel voor Ã©Ã©n private routediagnose, 2 december 2026

> Uitvoeringsupdate: Main voerde deze kandidaat eenmaal uit in run `46937560674`. Uitkomst **INCOMPLETE**, interne health 200, effectieve runnerpoortpublicatie ontbreekt; cleanup en private bewaring bevestigd. De poging is verbruikt en de workflow uitgeschakeld. Zie [het uitvoeringsrapport](PHASE6E11_ROUTE_EXECUTION_RESULT_20261202.md). Onderstaande tekst blijft het oorspronkelijke voorstel en de vooraf bekende beperkingen.

Status: offline kandidaat; geen diagnose door Agent 2 uitgevoerd. Historische oorzaak blijft **CAUSE_UNDETERMINED**. Bronbasis: proofcommit `80a65db2eb8a06ff495753cc0346d44ec3eedf42`. Main bindt de nieuwe commit na onafhankelijke review; hier staat geen verzonnen uitvoeringscommit. `READY=false`; volledige SQL/WAL-bovengrens en productintegratie blijven onbewezen.

## Route en concrete bronbevinding

De uitgevoerde healthbron gebruikt Python `http.client.HTTPConnection` op de runner, vast IPv4 `127.0.0.1:59999`, plaintext HTTP, zonder proxy/redirect/retry. Docker krijgt `-p 127.0.0.1:59999:9999` en een eigen `--internal` netwerk. Auth krijgt `GOTRUE_API_HOST=0.0.0.0`, poort `9999`, opdracht `auth serve`. De gepinde Auth-tag heeft Alpine, `CMD ["auth"]`, geen ENTRYPOINT en voegt CA-certificaten toe. `serve_cmd.go` gebruikt het geconfigureerde host/poortpaar. Dit is brononderbouwing; het bewijst nog geen werkelijk listeneradres in de historische run. [Auth Dockerfile v2.197.0](https://raw.githubusercontent.com/supabase/auth/v2.197.0/Dockerfile), [serve-bron](https://raw.githubusercontent.com/supabase/auth/v2.197.0/cmd/serve_cmd.go).

Een concrete bronafhankelijkheid maakt de publicatiehypothese sterk: Moby v28.5.2 `buildPortsRelatedCreateEndpointOptions`, regels 870â€“875, slaat port-mapping-opties over voor interne netwerken. Dat past bij een ingestelde `HostConfig.PortBindings` zonder effectieve `NetworkSettings.Ports`. De historische Docker-serverversie ontbreekt; dit verklaart de historische weigering daarom niet bewezen. De kandidaat observeert versie en beide velden, en verandert netwerk, poort, privileges of timeout **niet**. [Gepinde Moby-bron](https://raw.githubusercontent.com/moby/moby/v28.5.2/daemon/network.go), [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/).

De bestaande passieve readiness zoekt maximaal 40 keer een LISTEN-regel met poorthex `270F` in tcp/tcp6. Zij bindt die regel niet aan een adres of aan Auth-PID/inode. De nieuwe snapshots decoderen adres en familie, reduceren `/proc/1/comm` tot leesbaar/Auth-ja-nee, en bewaren running/status/exitcode/OOM/restartcount. PID1-naam plus een socketregel bewijst **niet** dat PID1 die socket bezit. Voor/na-snapshots zijn niet atomair; kortstondige procesuitval ertussen blijft mogelijk.

## Kleinste interne vergelijking

Nieuwe bronmap: `_offline/phase6e11/route_diagnostic_v1`. Historische measurement/health-kandidaten blijven exact behouden.

De interne methode gebruikt uitsluitend bestaande `/bin/busybox` in hetzelfde digestgebonden Auth-container: een netwerkloze capabilitycheck controleert nc, timeout, env, sha256sum, sh en vereiste helpopties en registreert de binary-SHA256. Daarna maximaal Ã©Ã©n vaste HTTP/1.0 GET, via `env -i`, timeout en nc naar `127.0.0.1:9999`. Er is geen URL-resolver, redirectvolger, accountactie, installatiestap, extra container of fallbackclient. De bestaande shell heeft dezelfde niet-rootcontainerrechten. [BusyBox nc-documentatie](https://busybox.net/downloads/BusyBox.html).

**Capability is nog niet werkelijk waargenomen.** De Dockerfile alleen bewijst de appletconfiguratie niet. Ontbreken binary/applets/options, dan stopt deze poging vÃ³Ã³r beide healthaanvragen met gesloten foutmetadata en eigen cleanup. Dat wordt niet opgelost met installatie of een tweede poging. Deze grens moet bij de review vÃ³Ã³r dispatch bekend zijn.

Maximaal Ã©Ã©n runneraanvraag en Ã©Ã©n interne aanvraag. Ontbrekende/afwijkende effectieve publicatie of gestopte container blokkeert de runneraanvraag: `health.category=not_started` met routefout, dus **SKIPPED**, niet een nieuwe connection_refused. Een afzonderlijke interne aanvraag kan bij passende eigen container/capability doorgaan. Een werkelijk uitgevoerde maar geweigerde runneraanvraag wordt niet herhaald. De interne aanvraag volgt evenmin redirects.

## Eindig register, gescheiden eenheden

`plan.command_register()` is de uitvoerbare bron. Alle onzekere dispatches blijven belast. Onderstaande bovengrenzen zijn geen conversie naar SQL en vervangen 2.349 niet.

| Domein | Bovengrens / betekenis |
|---|---|
| Bestaande Docker-werkcalls | 35: context 1, image pull/inspect 4, netwerk 3, drie create/startgroepen 12, PG-readiness 10, psql 3, migratiewait 1, passieve readiness 1 |
| Nieuwe Docker-werkcalls | 11: serverversie 1, capability 1, vier selectieve inspecties 4, vier proc-execs 4, interne GET-exec 1 |
| Docker werk totaal | 46; sommige foutpaden gebruiken minder, nooit refund |
| Docker cleanupreserve | Bestaande 24; apart van werkdeadline/counter, totaal maximaal 70 Docker-CLI-calls |
| Observer shell | Maximaal 6 container-sh-invocations: capability 1, proc 4, intern 1; reeds inbegrepen in Docker-calls |
| Capabilityprogramma's | Maximaal 8 bestaande BusyBox-invocations binnen Ã©Ã©n exec; geen netwerk |
| Intern HTTP-programma | env â†’ timeout â†’ nc, elk eenmaal; Ã©Ã©n vaste GET, maximaal 5 seconden interne timeout, Docker-exec maximaal 7 seconden |
| Proc | Vier snapshots; twee tabellen per snapshot, maximaal 512 regels per tabel en 16 doel-listeners per tabel |
| Bestaande startup-/readinessprogramma's | PG-shell 6 expliciete externe invocations; Auth migrate/serve elk eenmaal; maximaal 10 pg_isready en 39 passieve sleeps; geen verruiming |
| Auth HTTP | Maximaal 2 GETs; accounts/login/delete 0 |
| psql / expliciete SQL | 3 psql-dispatches inbegrepen in Dockerwerk; 17 expliciete SQL-tekstcommando's gereserveerd |
| OpenSSL | 1 bestaande lokale certificaatopdracht |
| GitHub expliciete GET | Preflight 16 = private-repo 1 + 14 exacte bronreads + intentinventory 1; intentreadback 4 + exportreadback 4 = maximaal 24; per HTTP-instance guard blijft 24 |
| Workflowprogramma's | 5 Python-entrypoints en 1 timeoutwrapper; twee native artifactuploads |
| Registry-/checkout-/upload-interne HTTP | Onbekend, niet nul; geen retries toegevoegd door de kandidaat |
| Interne SQL / startup / afsluiting | Onbekend, niet nul; bestaande specifieke meetuitzondering, geen volledige bound |

Bestaande limieten blijven 300s werk +120s cleanup, job15min, maximaal drie containercreaties/twee gelijktijdig/Ã©Ã©n intern netwerk, nul volumes/restarts, CPU/RAM/PID/tmpfs ongewijzigd. De Docker-reserve is een beheersgrens; verlies van runner/daemon of SIGKILL bewijst geen cleanup.

## Bewijs en falen

Observaties blijven uitsluitend in de bestaande progress/result-leden. Maximaal zeven toegestane bestandsnamen binnen de bestaande limiet van acht bestanden, 128KiB per bestand en 1MiB export. Selectieve inspect leest alleen relevante velden; geen environment, State.Error, argv of logs. HTTP-headers/body worden alleen tijdelijk in geheugen geparseerd; alleen status, lengte, versie-overeenkomst en gesloten categorie verlaten de parser. Status blijft behouden bij een latere header/body-validatiefout. Bij verloren/afgebroken exec-output blijft de interne status onbekend; daaruit volgt geen bewijs dat headers ontbraken.

Elke checkpointfout is sticky: geen volgende werkdispatch of interne GET. Fysieke exact-owned cleanup blijft mogelijk wanneer schrijven/encoderen faalt. De oorspronkelijke aanvraagfout blijft behouden bij secundaire snapshot-, checkpoint-, close- en exportfouten. Geen automatische retry. Schema- of bewijsfouten blijven INCOMPLETE/NO_GO.

Twee pg_stat-observaties rond migratie blijven ongewijzigd. Zelfs temp=0 daarin bewijst geen volledige WAL- of startupdekking. EÃ©n geslaagde interne health is geen geslaagde runnerroute; beide samen zijn geen Auth-account-, productintegratie- of 6E-11-PASS. `comparison_complete` vereist twee geslaagde healthresultaten en vier bevestigde snapshots, niet bewezen causaliteit of socketownership.

## Bronbinding en operatoroverdracht

- ATTEMPT: `phase6e11-route-diagnostic-20261202`.
- GO: `APPROVE_ONE_PRIVATE_ROUTE_DIAGNOSTIC_UNKNOWN_INTERNAL_COSTS`.
- Private actieve bestemming: `.github/workflows/phase6e-route-diagnostic.yml`.
- Inactieve template: `_offline/phase6e11/route_diagnostic_v1/workflow.candidate.yml`.
- Manifest: `_offline/phase6e11/route_diagnostic_v1/sources.json`, 14 bronbestanden; installatie omvat die 14 plus manifest en actieve workflowkopie = 16 bestanden.
- Private repo/ID/owneractor/triggering actor/mainref/workflow_dispatch/run_attempt1 blijven verplicht. Geen GITHUB_SHA-spoof. Exacte publiccommit/manifest/workflowhash en private commit worden door Main gebonden.
- Duurzame intent-upload/readback vÃ³Ã³r containercreatie; 90 dagen native artifacts. Geaccepteerde dispatch verbruikt de nieuwe poging, ook bij vroege uitval. Main schakelt daarna uit. Historische twee pogingen blijven verbruikt.

## Offline verificatie

Reproduceer vanuit de kandidaatmap met `HEALTH_TEST_ROOT`, TEMP en TMP naar een nieuwe map binnen `supabase/.temp/route-diagnostic-20261202/agent2`:

```text
python -B -m unittest -v test_health_request test_candidate test_route
```

Tests gebruiken de werkelijke kandidaat met transport-/Dockerdoubles, verboden echte sockets/processen, originele historische bronhashcontroles en daadwerkelijk uitgevoerde __main__-exitpaden. Geen PG/Auth/container of nieuwe meetpoging wordt hiermee uitgevoerd. Definitieve uitslag en alle bronhashes staan in de lokale create-only deliveryreceipt bij deze bronset. De eerdere rode lokale testreceipts blijven behouden.

Main valideerde de volledige Actions-context met actionlint1.7.12: exit0, workflow-SHA256 `cebcf31ffefe9a35e731e22641dc37e17a2a162b50f0e73d0453664324f7e37a`. Externe ShellCheck/Pyflakes waren uitgeschakeld. Main controleerde daarnaast de drie shellscripts met syntax-only `sh -n`; dit is geen capability- of netwerkproef.

Geen daadwerkelijke diagnose, Git-mutatie, remote installatie, dispatch, hosted actie of productwijziging door Agent 2. Kortste beslisgrens: onafhankelijke definitieve bronreview door Main, exacte installatie/binding en de reeds toegestane ene private diagnose, of stoppen bij een concrete resterende grens. Geen nieuwe poging wordt stilzwijgend aangevraagd.

