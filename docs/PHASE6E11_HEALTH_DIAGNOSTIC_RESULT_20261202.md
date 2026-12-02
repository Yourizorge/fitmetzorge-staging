# Eenmalige healthdiagnose: connection_refused, INCOMPLETE

De toegestane [private health-only run 46933499583](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/46933499583), attempt 1, eindigde met `failure`.
De nieuwe foutclassificatie registreert **connection_refused tijdens de
requestaanroep**. Er is geen bevestigde healthresponse. De onderliggende
oorzaak blijft **CAUSE_UNDETERMINED**: de receipt onderscheidt een probleem in
de gepubliceerde route/listener niet van procesgedrag op dat moment.

De diagnosepoging is verbruikt. Workflow `438630456` is bevestigd uitgeschakeld;
geen retry is toegestaan. De eerdere componentpoging `46924629628` blijft
eveneens verbruikt en haar historische healthoorzaak blijft UNKNOWN. Het nieuwe
resultaat wordt niet teruggeprojecteerd op die eerdere run.

## Exacte bron en onafhankelijke lokale controle

| Binding | Waarde |
|---|---|
| Uitgevoerde publieke broncommit | `350676e1c2f35173fbb47453124033a6b3c09988` |
| Private uitvoeringscommit | `1238d8ff7c76406455d6cb3922ca3cefb1f22b6f` |
| Bronnenmanifest SHA256 | `b4b2d4b3621e5bf30e8d3c0c4af612472ae8d9b86a874d19d47bc7f7d1d01568` |
| Workflow SHA256 | `9b04495c006f6b30efc3181b28c0700787e848765825c16e309f551f70899f84` |
| Origineel result.json SHA256 | `8658c58c9b83202811ce9e64d88195b91fd31544de627f23dc630eea5dd50b5e` |

Agent1 heeft uitsluitend lokaal de bewaarde Main-readback en vaste bron gelezen.
Alle 12 bronhashes en het nieuwe `admission.validate_metadata`-resultschema
zijn gecontroleerd. De canonieke serialisatie van de ingelezen measurement
matcht de originele `result.json`-memberhash uit de readback. Ook runbinding,
healthvelden, eventvolgorde, aantallen en disable-receipt zijn met offline
assertions gecontroleerd: PASS. Dit is geen herhaalde componentuitvoering.

Lokale receipts onder `supabase/.temp/health-execution-20261202/agent1/`:

- `result-readback.json`: SHA256 `96280b32af164e755d718054eac8e43d4c4330c8a157309af946e21599d11b05`.
- `disable.json`: SHA256 `b0ab1d28fcc6caadc51d6a915a9bfa41b4e0869fa58b6685711876baa304da40`.
- `offline-result-review.json`: eigen lokale assertions, zonder netwerkverzoeken.

De native ZIP-digests zijn door Main gecontroleerd; Agent1 heeft geen ZIP opnieuw
gedownload. Geen rawarchive, log, Auth-body, credential of secret is in dit
publieke document opgenomen. Kandidaatbytes en historische receipts zijn niet
gewijzigd.

## Wat de nieuwe healthreceipt wel zegt

| Veld | Waargenomen waarde |
|---|---|
| `category` | `connection_refused` |
| `last_observed_stage` | `request_entered` |
| `request_entered` / `request_returned` | true / false |
| `headers_received` | false |
| `http_status` / `body_bytes` | null / null |
| `close_attempted` / `close_confirmed` | true / true |
| `secondary_close` / `secondary_store` | null / null |

In de gepinde classifier is `connection_refused` de gesloten classificatie van
`ConnectionRefusedError`. De nieuw aangemaakte Python `HTTPConnection` richtte
zich volgens de bron op `127.0.0.1:59999`, `GET /health`, zonder proxy of redirect.
De Python-requestaanroep keerde niet normaal terug. Er is geen HTTP-foutstatus
of body geobserveerd en geen aanwijzing in deze receipt dat een secundaire
close-/opslagfout de primaire fout verving. `close_confirmed` betekent dat de
lokale client-close terugkeerde, niet dat er een succesvolle TCP- of Auth-sessie was.
`request_entered` bewijst evenmin dat Auth de request ontving.

De generieke hoofdregel `Error/external_failure` blijft aanwezig; de aanvullende
gesloten `health`-velden leveren de concrete transportcategorie. Dat is een
verbetering in foutonderscheid, geen health-PASS of vastgestelde stackoorzaak.

## Verloop en grenzen

De run is aangemaakt om `2026-12-02T17:29:47Z`. De meetprogrammatijd, inclusief
cleanup, is **32,574 seconden**. De 49 events hebben geen individuele timestamps;
deze totale duur mag niet worden omgezet in verzonnen fasetijden.

PG meldt serverversie 170006. Migratie-wait en snapshots vóór/na migratie zijn
bevestigd. Auth-start (event 27) en passieve readiness (28) zijn bevestigd;
de healthaanroep (29) is onbevestigd. Daarna volgen uitsluitend cleanup-events
30–49, allemaal bevestigd en zonder onbekende uitkomst.

| Eenheid | Originele receipt | Vooraf vastgelegd |
|---|---:|---:|
| Docker CLI werkcalls | 27 | 35 |
| Docker CLI cleanupcalls | 20 | 24 |
| Expliciete psql-dispatches | 3 | 3 |
| Gereserveerde expliciete SQL-tekstslots | 17 | 17 |
| Auth HTTP-pogingen | 1 | 1 |
| OpenSSL CLI-pogingen | 1 | 1 |
| Accounts aangemaakt via deze route | 0 | 0 |
| Containers gecreëerd | 3 | 3; maximaal 2 gelijktijdig volgens plan |
| Tijdgrenzen | 32,574 s totale programmatijd | 300 s werk + aparte 120 s cleanup; job 15 min |

De psql-dispatches zijn al onderdeel van de Docker-calls. SQL-tekstslots zijn
geen totaal van interne SQL. De eerste onbevestigde PG-readiness-call blijft
meegeteld; er is geen refund van onzeker dispatch. Interne registry-, upload-,
startup-, Auth- en shutdownkosten worden niet als nul of volledig begrensd voorgesteld.

De drie exact-owned containers zijn verwijderd en afwezig bevonden; hetzelfde
geldt voor het netwerk. `containers_absent=true`. Accountactie en
accountafwezigheidscontrole zijn niet uitgevoerd: `account_action_confirmed=false`,
`account_users_sessions_absent=false`, `account_absence_original=null`.
Fysieke cleanup is dus bevestigd, geen accountcleanup-PASS.

## Tellerobservaties en private bewaring

Alleen `before_migrate` en `after_migrate` zijn aanwezig. `calls` is 104→719,
`auth_calls` 0→614; tempblokken gelezen/geschreven zijn in beide snapshots nul,
met dezelfde `stats_reset` en `dealloc=0`. **614 is geen totale SQL-telling of
worstcasebound.** Nul tempblokken in deze twee snapshots is geen volledige
I/O-grens. LSN/WAL-samples dekken niet de complete startup of shutdown.
`total_internal_sql=null`, `startup_capture_complete=false`,
`shutdown_capture_complete=false`, `WAL_complete=false`.

Intent-upload/readback vóór containerstart en metadata-export/readback na de
failure hebben succesvolle workflowstappen. Main verifieerde beide private
native artifacts, hun memberhashes en 90-dagen-expiry `2027-03-02T17:29:49Z`:

- Metadata-artifact `15636221936`, zeven members, digest
  `sha256:4306926aeb29c6b39378a456c1338eb5f4e4cee93d7d7b2f8c9ef02a9658c08f`.
- Intent-artifact `15635491268`, één member, digest
  `sha256:9fd1ef41b0868e6399fedc58df5f5436a2378facd615af053b16533170694d13`.

De workflowreadbackstap voor digest, members, expiry en anonieme weigering
slaagde. Originals blijven in private native storage; lokaal staat alleen
gesaneerde schema-metadata. `DISABLED_VERIFIED` is vastgelegd om
`2026-12-02T17:31:13.757783+00:00`. Main heeft ook beide oudere workflows
disabled gehouden; geen run of artifact is verwijderd.

## Exacte volgende beslisgrens

De volgende vraag is waar de bronroute en de werkelijke bereikbaarheid uit
elkaar lopen: runner-loopback/publicatie → containeradres/listener, tegenover
proces- of listeneruitval tussen readiness en request. Hiervoor ontbreken in
de huidige receipt de werkelijk effectieve port-publicatie, het bindadres en
de adresfamilie van de gevonden luistersocket, en de gelijktijdige processtaat
op het requestmoment. De passieve readiness accepteert een LISTEN-match in
`tcp` of `tcp6`; zij bewijst geen bereikbaarheid vanaf de runner.

Een beperkte bronafleiding is wel mogelijk: event 32 `stop_auth` bestaat en de
vaste code verstuurt dat commando alleen na een inspectie met `Running=true`.
Dat wijst op een draaiende container tijdens cleanup, niet op een bewezen
werkende listener op het eerdere requestmoment. Het rechtvaardigt geen conclusie
dat de publicatie fout was of dat Auth zelf defect is.

De beslisgrens is daarom eerst een gerichte beoordeling van reeds beschikbare
route-/listener-/procesbron en bewaarde metadata, zonder gewijzigde configuratie,
timeout of rechten. Als de benodigde toestand niet bewaard is, blijft dat bewijs
ontbreken. Dit document ontwerpt geen fix of nieuwe proef en autoriseert geen
stackstart, heractivatie, dispatch of retry.

Historische healthoorzaak: UNKNOWN. Onderliggende oorzaak nieuwe run:
CAUSE_UNDETERMINED; transportcategorie wel geobserveerd. Beide lokale pogingen:
verbruikt. Hosted poging: ongebruikt; cap 2349 ongewijzigd. Geen volledige
47-posten-, WAL- of admissionclaim. Private workflow uitgeschakeld; echte
productintegratie INTEGRATION-PENDING; real-member AI uit. Geen hosted Supabase,
productie, APPFMZ, website, JARVIS of externe AI-aanroep door Agent1. `READY=false`.

## Afsluiting door Main

De installatie, eenmalige dispatch, twee begrensde statuslezingen, intrekking
en private readback zijn uitgevoerd door Main. De bestaande GitHub-credentialroute
is gebruikt; geen nieuwe credential, ruimere rechten of betaalde voorziening
is geactiveerd. De eerder door de owner bevestigde harde grens voor extra betaald
Actions-verbruik blijft gelden. Geen tweede dispatch of automatische vervolgproef.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Hosted Supabase / production / APPFMZ / website / JARVIS touched: NO.
De publieke stagingmain en Pages zijn niet gewijzigd.
