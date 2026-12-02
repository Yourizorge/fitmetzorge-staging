# Auth-health: oorzaak onbekend; gerichte offline kandidaat

**CAUSE_UNDETERMINED.** De bestaande run bewijst niet waarom de eerste healthcall
faalde. Wel zijn twee concrete foutafhandelingsproblemen offline aangetoond en
alleen in een nieuwe kandidaat gecorrigeerd: connection-close kon een primaire
fout overschrijven; de CLI ving zijn eigen succesvolle `SystemExit(0)` en eindigde
daardoor alsnog met 1. De laatste fout verklaart niet het onbevestigde health-event.
Daarnaast werd een ontvangen HTTP-status pas na body-read geregistreerd; ontbrekende
status bewijst dus niet dat er geen headers waren ontvangen.

## Bronnen en behoud

Onderzochte bron: `7cd9d89d3c92a75967a26114687d0a7fb69d92f9`, met rapportbaseline
`80ad1034c3ccb86cc44bd91e2ddbf432de4e1d84` op `phase6e11-proof`.
Gebruikt: `PHASE6E11_PRIVATE_MICROPROBE_RESULT_20261202.md`, de bestaande lokale
`closure-20261202-corrected/main/result-readback.json` en `disable.json`, en
Main-preflight `supabase/.temp/health-followup-20261202/main/preflight.json`.
Geen ruwe logs of private artifacts zijn naar deze repository gekopieerd.
Alle negen uitgevoerde manifestbronnen blijven byte-identiek; oudere receipts
zijn ongewijzigd. De readbackhash is
`ea56a5bfef7131b481f8421d38b9993a4d161100258511706c0b69f4882c62eb`.

Main-preflight bevestigde opnieuw de disabled workflow en de bestaande failure;
Agent1 deed geen netwerkverzoeken. Dit rapport behandelt uitsluitend staging.

## Tijdlijn: volgorde is bekend, nauwkeurige fasetijden niet

Run `46924629628`, attempt 1, is aangemaakt om `2026-12-02T16:20:25Z`.
De meetreceipt vermeldt 25,099 seconden voor het programma inclusief cleanup.
De events hieronder hebben **geen individuele timestamps**.

| Stap | Origineel bewijs | Grens |
|---|---|---|
| Auth-migratie afgerond | Event 22 `migrate_wait` bevestigd; bron vereist exit 0; event 23 snapshot aanwezig | Geen volledige interne SQL-telling |
| Auth-serve gestart | Event 27 `start_auth` bevestigd | Geen blijvende healthgarantie |
| Passieve readiness | Event 28 `auth_passive` bevestigd | Luistersocket in container; niet host-HTTP |
| Healthaanvraag voorbereid | Event 29 `auth_1` vooraf geregistreerd | Bewijst reservering, niet verzending |
| Request/responseverwerking | Event 29 onbevestigd; `Error/external_failure`, geen status | Niet te onderscheiden: constructie, verzending, headers, body, parsing, opslag of close |
| Cleanup begonnen | Event 30 eerste `closing=true` | Geen aparte starttijd |
| Cleanup voltooid | Events 30–49 bevestigd; drie containers en netwerk afwezig | Geen accountafwezigheids- of volledige shutdown/WAL-claim |

De identieke `stats_reset` in de twee snapshots is geen fasetimestamp.
De eerder gemeten `auth_calls` 0→614 blijft een rolgebonden migratievenster,
geen totaal-SQL en geen upper bound.

## Route uit de werkelijke bron

`measurement_v1/measure.py::Measurement.http` draait als Python-proces op de
runner, buiten de containers. Het gebruikt rechtstreeks `http.client.HTTPConnection`
met IPv4-adres `127.0.0.1`, poort 59999, HTTP (geen HTTPS), `GET /health`,
timeout 5, body `None` en Content-Type JSON. De healthcall heeft geen Authorization.
Deze client gebruikt hier geen proxy-opener of redirects. De nieuwe wiretest
roept de echte stdlib HTTP-requestbuilder aan met een socketdouble en ongewenste
proxy-envwaarden; er wordt geen socket geopend.

`Measurement.main/create` publiceert `127.0.0.1:59999:9999` voor Auth op het
owned interne Docker-netwerk. De uit gepinde bron gelezen configuratie zet
`GOTRUE_API_HOST=0.0.0.0`, `GOTRUE_API_PORT=9999`.
De passieve bron `runtime_registered_startup.py::READINESS_SCRIPT` zoekt in
`/proc/net/tcp` én `tcp6` naar poorthex `270F` en LISTEN-state `0A`; hij bindt
de match niet aan IPv4, specifiek bindadres of PID. Host-publicatiebereikbaarheid
is daarmee niet bewezen. Procesuitval ná readiness blijft mogelijk.

De HTTP-timeout betreft blokkerende socketoperaties, geen gegarandeerde totale
requestdeadline van vijf seconden. De afzonderlijke programmagrens blijft nodig.
Oude bron leest maximaal 65.537 bytes vóór statuscontrole, vereist een 2xx-status,
parseert JSON en controleert daarna de Auth-versie. Zonder geretourneerde body
kan de status dus ontbreken. Er is geen bewezen mismatch in URL, poort of
protocol; netwerkconfiguratie en timeouts zijn niet op basis van een gok aangepast.

Referenties, door Main voor deze taak gecontroleerd:
[Python http.client](https://docs.python.org/3/library/http.client.html) en
[Docker port publishing](https://docs.docker.com/engine/network/port-publishing/).
Deze documentatie vervangt geen observatie uit de uitgevoerde run.

## Hypothesen

| Hypothese | Ondersteuning / tegenbewijs | Ontbrekend bewijs; offline toets |
|---|---|---|
| Verkeerde requestopbouw | Geen mismatch gevonden in vaste URL/poort; synthetische wiretest klopt | Werkelijke bytes/bezorging niet gemeten; requestbuilder offline getoetst |
| Publicatie/listener onbereikbaar | Container-LISTEN is geen hostbereikbaarheid | Connectfout/status ontbreekt; refusal/timeout offline onderscheidbaar |
| Timing/procesuitval | Readiness en HTTP zijn afzonderlijke stappen | Geen processtaat op foutmoment; niet met doubles werkelijk vast te stellen |
| Headers ontvangen, body/JSON defect | Status werd pas ná read geregistreerd | Body/transportklasse ontbreekt; bodyfout met ontvangen headers offline gereproduceerd |
| Primair overschreven door close | Concrete `finally: conn.close()`-fout aangetoond | Niet bewezen dat close in deze run faalde; dubbele fout offline gereproduceerd |
| Opslag-/clientfout | Historische categorie `Error` is te breed | Nieuwe gesloten classificatie; historische oorzaak niet terug te winnen |

## Nieuwe kandidaat, echte offline tests

Alle nieuwe uitvoeringsbron staat in `_offline/phase6e11/health_diagnostic_v1/`.
Het is een kleine variant van de bestaande route, geen tweede runtimeframework.
Startup tot en met health en owned cleanup zijn hergebruikt; account-create,
login, delete en hun extra snapshots zijn verwijderd. Ongewijzigde methoden en
de volledige main-prefix tot health zijn met AST-vergelijking gecontroleerd.

`health_request.py` doet precies één vaste request. Gesloten categorieën omvatten
refusal, adresresolutie, timeout, verbroken verbinding, HTTP-statusfout, onleesbaar
antwoord, te grote response, versieverschil, metadatafout en onbekende clientfout.
TLS wordt niet als oorzaak verzonnen voor deze plaintext-route. Geen ruwe
exceptiontekst, headers, body, tokens, SQL, DSN, sleutels of envdump in export.
`last_observed_stage` betekent Python-operatie gestart/teruggekeerd; nooit dat
een pakket of request aantoonbaar bij Auth is aangekomen. Bekende headers/status
worden vóór body-read vastgelegd. Primaire exceptions behouden hun objectidentiteit
bij close-, checkpoint-, onverwachte cleanup- en final-exportfouten.
Bij onbruikbare opslag kan metadata ontbreken; dat blijft INCOMPLETE.

**31 tests PASS, 0 skips, 5,824s**: werkelijke requestcode, stdlib-wirebuilder,
`Measurement.http/run`, partial-owned cleanup, onzeker dispatch zonder refund,
tiende readinesspoll, afwezigheid van accountacties, oude bronreproductie en drie
echte `runpy`-tests van de nieuwe `__main__`-exitroute. Docker/transport zijn doubles;
echte socket- en procescreatie zijn in de relevante tests geblokkeerd.
Dit is geen echte PG/Auth-integratie. De eerdere 28 zijn een overlappende selectie,
geen extra 28 unieke tests.

Receipt: `supabase/.temp/health-followup-20261202/agent1/tests-r2.json`, met
originele stdout/stderr. Commando in de kandidaatmap:
`python -B -m unittest -v test_health_request test_candidate`, met
`HEALTH_TEST_ROOT`, `TEMP` en `TMP` naar de gitignored agent1-outputmap.
Main actionlint 1.7.12: volledige Actions-contextvalidatie PASS op onderstaande
workflowhash; ShellCheck/Pyflakes extern niet uitgevoerd. Receipt:
`supabase/.temp/health-followup-20261202/main/workflow-validation.json`.

## Eén voorstel, niet uitgevoerd

Doel: één eerste healthaanvraag vanaf dezelfde runnerroute onderscheiden en
daarna afsluiten. Geen account, login, nieuwe netwerkroute of uitgebreidere rechten.
Nieuwe poging-ID: `phase6e11-health-diagnostic-20261202`; dit is nadrukkelijk
een **nieuwe** diagnose waarvoor aparte GO nodig is, geen hergebruik van de
verbruikte componentpoging.

| Grens | Voorstel |
|---|---|
| Auth HTTP | Exact maximaal 1 GET `/health`; geen redirect/retry; 0 accounts |
| Containers/netwerk | 3 gecreëerd, maximaal 2 tegelijk; 1 owned intern netwerk; 0 nieuwe volumes |
| Tijd | Werk 300s + onafhankelijke cleanup 120s; job 15min; bestaande externe TERM/KILL-grens |
| Docker CLI | 35 werkcalls inclusief maximaal 10 PG-readinesspolls; cleanupcap 24; geen refund bij onzekerheid |
| Expliciete psql/SQL-tekst | Maximaal 3 dispatches en 17 tekstslots; inbegrepen in Docker-calls, geen totale interne SQL-bound |
| Overige lokale acties | 1 OpenSSL; passieve Auth-readiness maximaal 40 polls binnen 12s, geen extra HTTP |
| Resources | PG 1 CPU/1536MiB/128 pids; Auth elk 0,5 CPU/512MiB/64 pids; data-tmpfs 512MiB, /tmp 32MiB per container |
| Bewijs | Bestaande private repository, 90d native artifacts; maximaal 8 bestanden, 128KiB per bestand, 1MiB export; geen rawlogs |

De vaste route gebruikt 26 werkcalls bij eerste succesvolle PG-readiness;
maximaal negen extra polls geeft 35. Dit is pure dispatcherboekhouding, geen
claim over interne SQL, netwerkrequests of volledige startupkosten. Registrypulls,
native upload/checkout en interne Auth/SQL blijven onbekend en niet nul.
De voorbereidende/readback-code doet bij normaal succes 14+4+4=22 expliciete GETs
voor 12 bronbestanden; native-actiontransport zit daar niet bij. Oude 2349-grens
en alle 47-post-/WAL-voorwaarden blijven afzonderlijk ongewijzigd.

Manifest: `health_diagnostic_v1/sources.json`, 12 exacte bronnen, SHA256
`b4b2d4b3621e5bf30e8d3c0c4af612472ae8d9b86a874d19d47bc7f7d1d01568`.
Workflow SHA256:
`9b04495c006f6b30efc3181b28c0700787e848765825c16e309f551f70899f84`.
**Exacte kandidaatcommit: `350676e1c2f35173fbb47453124033a6b3c09988`.** Alle 12 manifestbronnen zijn onafhankelijk tegen de Git-objecten van deze commit gecontroleerd. De latere rapportcommit verandert deze kandidaatbytes niet.

Uitvoerbare route na die binding en expliciete GO: Main installeert de 12
manifestbronnen plus manifest en exact de inactieve `workflow.candidate.yml`
als `.github/workflows/phase6e-health-diagnostic.yml` in de bestaande private
repository. Er is nu geen actieve workflow toegevoegd. De kandidaat vereist
owner-actor, private repo-ID, attempt 1, exacte public/private commit- en
workflowhashbinding en de nieuwe GO-string
`APPROVE_ONE_PRIVATE_HEALTH_DIAGNOSTIC_UNKNOWN_INTERNAL_COSTS`.
De bestaande oude GO wordt geweigerd. Geen `GITHUB_SHA`-spoofing.
De stappen zijn bestaande admission-preflight → native intent upload/readback →
`python3 -B _offline/phase6e11/health_diagnostic_v1/measure.py` → beperkte export
en private readback. Main gebruikt hiervoor de **nieuwe** schema-validator;
de historische readbackvalidator wordt niet stilzwijgend op nieuwe velden toegepast.

Een geaccepteerde dispatch verbruikt de nieuwe poging, ook bij infrastructuur-
of preflightfalen. Geen automatische retry of reactivatie. Main sluit de
workflow daarna, bewaart rood bewijs en controleert readback. Intentcontrole,
owner-only uitvoering en concurrency verminderen duplicatie; na expiratie is
Main's blijvende eenmalige-pogingadministratie nodig. Runnerverlies/SIGKILL kan
cleanup onbewijsbaar laten. Geen fictieve cleanup-PASS bij zulke uitval.

**Enige GO-vraag, na Main's exacte commitbinding:** mag precies één nieuwe
private health-only diagnose van deze manifest-/workflowbytes draaien, met de
bovenstaande grenzen en expliciete uitzondering om onbekende interne
startup/Auth/shutdown-kosten te observeren, inclusief verbruik bij geaccepteerde
dispatch en zonder retry? Tot dat besluit: niet installeren/activeren/dispatchen.

Agents: maximaal twee bestaande; geen nieuwe agent. Eerdere componentpoging:
verbruikt. Nieuwe diagnose: niet gestart. Hosted poging: ongebruikt. Private
workflow volgens bestaande Main-preflight: uitgeschakeld. Echte productintegratie:
INTEGRATION-PENDING. Real-member AI: NO. Hosted Supabase: NO. Production/APPFMZ/
website/JARVIS: NO. Externe AI-calls/kosten door Agent1: geen. `READY=false`.

## Definitieve bronbinding en kruisreview

Kandidaat `350676e1c2f35173fbb47453124033a6b3c09988`; manifest-SHA256 `b4b2d4b3621e5bf30e8d3c0c4af612472ae8d9b86a874d19d47bc7f7d1d01568`.
Main vergeleek elk manifestbestand met zowel de werkboom als het Git-object.
De productagent controleerde de diagnose op bevoegdheden, retries en bronbinding:
geen bevinding; exact een health-GET, nul accounts, aparte GO noodzakelijk.
De publieke workflows zijn uitsluitend handmatig of workflow-call gestuurd;
de nieuwe workflow staat buiten `.github/workflows` en blijft inactieve bron.
Er is geen installatie, activering of dispatch verricht.
