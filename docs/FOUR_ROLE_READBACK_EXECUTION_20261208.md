# Vierrollenproef: echte Auth-flow en originele readback bevestigd

De eenmalige private run **48056416150** is `completed/success`.
De onafhankelijke teruglezing van beide originele artifacts geeft
**OBSERVATIONS_ONLY**. Vier synthetische identiteiten doorliepen de begrensde
Auth-flow en scoped afsluiting. **READY=false; geen volledige app- of
hostedtoelating.** De poging is verbruikt; de workflow is disabled.

Dit rapport is uitsluitend uit behouden lokale, gevalideerde receipts en de
gebonden bron samengesteld. Geen nieuwe API-, netwerk-, PG/Auth- of
containerhandeling is voor dit rapport uitgevoerd. Ruwe artifacts, tokens,
Auth-bodies, SQL-tekst, individuele accountidentiteiten en WAL-payloads worden
niet gepubliceerd.

## Exacte bron en uitvoering

| Binding | Waarde |
|---|---|
| Publieke kandidaat | `839b964e8359bbeefad53d7a990b69aa2688b9ae` |
| Manifest SHA256 | `8b2bbac7cf050bba70038421f6245b9590aba8209d7f63c544b1f12e497d1021` |
| Workflow SHA256 | `ede5be19b7f0a8780b234b91b8133389bc0924b262bfed28528dc2d0faaab5e1` |
| Private installatiecommit | `2e4307a13561c53c225d70d932b00b9482929541` |
| Run / poging / event | `48056416150 / 1 / workflow_dispatch` |
| Workflow-ID | `445458856` |
| Private repository-ID | `1479036277` |
| Lokale dispatch-intent | 8 december 2026 12:07:22.632 UTC |
| Dispatch-HTTP 200 ontvangen | 12:07:27.715 UTC; request gereserveerd om12:07:26.032 UTC |
| Terminale toestand waargenomen | 12:10:01.064 UTC |
| Totale meetduur inclusief afsluiting | 33,834 seconden |

De brongebonden fasebewaring werkte in deze nieuwe uitvoering. Dit verandert
de historische readbackfout van run47179389002 niet achteraf in een PASS en
bewijst de oorspronkelijke oorzaak daarvan niet. De eerdere metadata-only run
48041641167 blijft een afzonderlijke, verbruikte proef.

## Wat de echte Auth-flow bewijst

Alle **21** Auth-aanvragen hebben een bevestigde response, geverifieerde peer en
bevestigde sluiting: één health, vier create, vier login, vier user-verificaties,
vier logout en vier delete. De vier producerlabels zijn a, b, trainer en outsider;
dit zijn geen aangetoonde app-RLS-rechten.

De originele rolmetadata bevestigt vier subjects en vier actuele sessies.
Na logout zijn voor elk van die vier identiteiten de scoped sessies afwezig.
Na delete zijn de scoped users/sessies afwezig; de aanvullende gezamenlijke
exact-owned eindquery levert users=0 en sessions=0.

**JWT-revocatie is niet bewezen.** De producer houdt
jwt_revocation_proven=false en all_auth_objects_absent=false. Scoped afwezigheid
van deze users/sessies is geen uitputtende inventaris van alle Auth-objecten,
geen product-contextbinding en geen bewijs van autorisatie in de app.

## Werkelijke commando's, onzekerheid en cleanup

| Afzonderlijke eenheid | Waargenomen | Bestaande grens |
|---|---:|---:|
| Docker-werkcalls | 95 | 128 |
| Docker-cleanupcalls | 19 | 24 |
| Docker totaal | 114 | 152 |
| psql-dispatches, inbegrepen in Docker-werk | 26 | 26 |
| Gereserveerde expliciete SQL-tekstslots | 120 | 120 |
| Auth HTTP | 21 | 21 |
| Accounts | 4 | 4 |
| OpenSSL | 1 | 1 |
| Containers gemaakt / verwijderd | 3 / 3 | 3 gemaakt, maximaal 2 tegelijk |
| Intern netwerk gemaakt / verwijderd | 1 / 1 | 1 |
| Tijd | totaal 33,834 s | 300 s werk +120 s cleanup; job15 min |

Een psql-dispatch is niet één SQL-statement. De 120 slots zijn evenmin een meting
van alle interne Auth-/PostgreSQL-statements. De units worden niet bij elkaar
opgeteld alsof ze dezelfde teller zijn.

**Eén oorspronkelijke werkdispatch blijft onconfirmed/unknown:** event14,
pg_ready, heeft confirmed=false, outcome_unknown=true en geen terugkeertijd.
Event15 bevestigt daarna readiness. Dit waren twee van maximaal tien bestaande
readinesschecks, geen tweede proef of dispatch. Het eerste slot blijft
verbruikt; er is geen refund en geen claim dat alle native werkcalls bevestigd zijn.
De meting en rolproducer rapporteren nul terminale fouten; dat wist event14 niet.

Alle **19 afsluitcalls** zijn bevestigd zonder onbekende uitkomst. Drie
exact-owned containers en het interne netwerk zijn verwijderd; de afzonderlijke
network_absence-observatie is bevestigd. Deze parent-cleanup volgt op de scoped
Auth-afsluiting. Zij bewijst geen volledige startup-/shutdownkost of WAL-dekking.

## Beschikbare SQL-, temp-I/O- en WAL-observaties

De vier originele snapshots komen uit measure.py:OBSERVE. PostgreSQL rapporteert
server_version_num=170006. calls betreft pg_stat_statements voor de huidige
database; auth_calls betreft de supabase_auth_admin-rol. De WAL-kolom is de
waargenomen pg_stat_wal.wal_bytes-teller.

| Snapshot | calls | auth_calls | temp gelezen/geschreven | WAL-teller bytes |
|---|---:|---:|---:|---:|
| before_migrate | 104 | 0 | 0 / 0 | 5.601.288 |
| after_migrate | 719 | 614 | 0 / 0 | 6.910.341 |
| after_actions | 1.096 | 889 | 0 / 0 | 6.936.268 |
| after_auth_stop | 1.097 | 889 | 0 / 0 | 6.938.880 |

Afgeleide verschillen tussen opeenvolgende WAL-tellers zijn **1.309.053**,
**25.927** en **2.612** bytes; tussen de eerste en laatste snapshot
**1.337.592** bytes. Dit zijn verschillen van waargenomen cumulatieve counters,
geen complete WAL-opname en geen exclusieve attributie aan één Auth-handeling.
Een afzonderlijke pg_stat_wal-resetbinding is niet opgenomen.

De pg_stat_statements-resetwaarde is gelijk in de vier samples; dealloc is daar
steeds0. Tempblokken zijn op die samples0. Dat bewijst geen universele temp0-bound
of volledige tijddekking. Eén Auth-backend met TLS is bij after_actions
waargenomen en nul bij after_auth_stop; dit is geen bewijs dat alle verbindingen
over TLS liepen — de bestaande SQL-observer gebruikt zijn eigen Unix-socketpad.

Voor- en naloop buiten de observatievensters, interne/impliciete SQL,
achtergrondwerk, vertraagde counterpublicatie en volledige startup/shutdown
blijven buiten complete dekking. **1097 calls en 889 auth_calls zijn geen totale
SQL-begroting.** complete_SQL/complete_WAL blijven false; total_internal_sql=null.

## Poll-stop behouden, geen extra uitvoering

De eerste geldige poll zag om12:07:42.165 UTC in_progress. Een te vroege volgende
aanroep faalde lokaal op poll_spacing, vóór een nieuwe poll-startmarker en vóór
HTTP. De oorspronkelijke STOP_NO_RETRY-receipt blijft ongewijzigd.

De veiligheidsafhandeling bevestigde om12:08:27.629 UTC
DISABLED_VERIFIED, binnen dezelfde uitvoeringsafhandeling en vóór de latere
terminale observatie. Er is geen job geannuleerd. Disable blokkeerde nieuwe
dispatches; het beëindigde deze bestaande job niet. De exacte werkelijke
job-eindtijd volgt niet uit deze bewaarde samenvatting.

Een volgende geplande observatie startte om12:09:57.370 UTC, ruim na de
40-secondenafstand en binnen het oorspronkelijke900-secondenvenster. Zij
bevestigde dezelfde run/bron als completed/success. Er zijn precies twee
poll-HTTP-aanvragen en één dispatch-POST, zonder HTTP-retry van de lokale
spacingafwijzing. Het oorspronkelijke sluitbewijs bleef geldig voor readback.

Werkelijk operatorverbruik: **89/109 calls**:
preflight18, install30, dispatchguard15, dispatch1, poll2, close13, readback10.
Dat zijn84 GETs,3 POSTs,1 PATCH en1 PUT. Alle89 hebben een resultaatreceipt;
dit zegt niets over de afzonderlijke onbekende native pg_ready-uitkomst.

De succesvolle vaste runnerroute impliceert30 expliciete GETs
(22 bron/identiteit/inventaris +4 intent-readback +4 export-readback).
Dit is bronafgeleid, niet een inventaris van interne checkout/upload/pull-HTTP.
Die interne aantallen blijven onbekend.

## Originele private artifacts en hashes

Beide native archivehashes, exacte memberidentiteiten, bron/privatecommit/runbinding
en90-dagenretentie zijn gecontroleerd. Anonieme metadata geeft voor beide404.
De repository is privé; de nieuwe workflow en acht oude workflows zijn disabled.

| Artifact | ID | Native ZIP-SHA256 |
|---|---:|---|
| intent | 16166012068 | 95d287ff16f48ccca80cad402a8ab1d2fba4044d3f2d84184c4662ed7bab33f6 |
| metadata | 16163759762 | 405dad22acc7ee449337981a3bbe590d7defc0cc8a94eb6d13f6ae8e58bd21b0 |

Beide verlopen volgens de geverifieerde metadata op
**8 maart 2027 12:07:28 UTC**. De measurementmetadata bevat acht originele members,
samen246.601 bytes; de intentmember is2169 bytes. Alleen technische hashes,
groottes en toegestane aggregaten worden hier gepubliceerd. De oorspronkelijke
memberbytes blijven uitsluitend in private native artifacts.

De machineleesbare companion
[FOUR_ROLE_READBACK_EXECUTION_RECEIPT_20261208.json](FOUR_ROLE_READBACK_EXECUTION_RECEIPT_20261208.json)
bevat alle memberhashes en de hashes van de lokale readback-, terminal-, dispatch-,
poll-stop- en sluitreceipts. Hoofdreceipt readback.json:
77d2a5506eb9746efc5b1c91370ac823b0196de8495e621e0038673d0d5114cc.

Deze proef sluit geen volledige47-kostenposten en wijzigt cap2349 niet.
Store/context/RLS/relogin, volledige appintegratie en telefoongereedheid blijven
afzonderlijk onbewezen. Er is geen nieuwe uitvoeringstoestemming in dit rapport.
