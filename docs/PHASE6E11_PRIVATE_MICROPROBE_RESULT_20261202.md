# Eenmalige private microproef: INCOMPLETE, poging verbruikt

Run `46924629628`, attempt 1, eindigde met `failure`. De ene toegestane
handmatige dispatch is geaccepteerd; de poging is verbruikt en er is geen retry.
De uitvoerende workflow is daarna bevestigd uitgeschakeld. De meetreceipt zegt
`INCOMPLETE`, `READY=false`, `total_internal_sql=null` en `WAL_complete=false`.
Dit document is een onafhankelijke lokale beoordeling van de door Main
gevalideerde readback en vaste bron; geen nieuwe remoteverificatie of uitvoering.

[Originele private run](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/46924629628).

## Bron- en bewijsbinding

| Binding | Exacte waarde |
|---|---|
| Publieke broncommit | `7cd9d89d3c92a75967a26114687d0a7fb69d92f9` |
| Private uitvoeringscommit | `0eb960e03fa886a5fa335fd6a356f2cfc3d5efc9` |
| Workflow SHA256 | `ded63f4369c9862a840177e2c128f18da097204b341f1154ae70ebbe271f937f` |
| Bronnenmanifest SHA256 | `32c1fb14eb863f5dfef6e34072d93db2704feeba91a42af8b6ff8c8206316d4d` |
| Origineel result.json SHA256, volgens private readback | `df85090ab48f85d5de57f342062c370635d6a85db3e1437fce366d71f2b88bb1` |

Alle negen lokale manifestbronnen zijn opnieuw gehasht en komen overeen.
De geraadpleegde bronnen zijn `plan.py` en `measure.py` onder
`_offline/phase6e11/measurement_v1/`. De meetcode is niet gewijzigd.

De lokale `closure-20261202-corrected/main/result-readback.json` heeft SHA256
`ea56a5bfef7131b481f8421d38b9993a4d161100258511706c0b69f4882c62eb`.
`main/disable.json` heeft SHA256
`0b3d54df9b1353c98ec0c5230c685066308e22394de7b11b080f399493ff30bf`.
Deze oorspronkelijke receipts blijven buiten publieke Git/Pages; hier staan
uitsluitend gesaneerde technische bevindingen.

## Bereikte uitvoering en stop

PG rapporteerde `server_version_num=170006` in beide snapshots. Dit is de
serverversie, geen libpq-versiemeting. De Auth-migratiecontainer is gestart,
`migrate_wait` is bevestigd en de bron vereist daarbij exitcode 0. De snapshot
na migratie is aanwezig. Auth-serve start en de passieve readiness-stap zijn
bevestigd; dat bewijst nog geen werkende health- of account-API.

De eerste HTTP-aanroep, `GET /health`, bleef onbevestigd:
`phase=measurement`, `last_dispatch_phase=auth_1`, `error_class=Error`,
`guard_code=external_failure`, `outcome_unknown=true`. De gesaneerde receipt
bewijst geen verdere oorzaak of HTTP-status. Geen ruwe fouttekst is opgehaald.
Account-create, login en delete zijn niet bereikt. Daarom blijven
`account_action_confirmed=false`, `account_users_sessions_absent=false` en
`account_absence_original=null`; dit is **geen accountcleanup-PASS**.

## Waargenomen aantallen tegenover vooraf vastgelegde limieten

Eenheden zijn afzonderlijk gehouden. Deze tabel is geen totaal-SQL-begroting.

| Eenheid | Originele receipt | Vooraf vastgelegd |
|---|---:|---:|
| Meetprogrammatijd, inclusief uitgevoerde cleanup | 25,099 s | 300 s werk + aparte 120 s cleanup; job 15 min |
| Docker CLI werkcalls | 27 | 42 |
| Docker CLI cleanupcalls | 20 | 24 |
| Expliciete psql-dispatches | 3 | 6 |
| Gereserveerde expliciete SQL-tekstslots | 17 | 20 |
| Auth HTTP-pogingen | 1, onbevestigd | 4 |
| OpenSSL CLI-pogingen | 1 | 1 |
| Gecreëerde containers | 3 | 3 totaal, maximaal 2 gelijktijdig volgens uitvoeringsplan |
| Gecreëerd netwerk | 1 | 1 |

De drie psql-dispatches zitten al in de Docker-werkcalls; ze mogen niet opnieuw
als extra Docker-calls worden opgeteld. De 17 SQL-slots zijn de bronreservering
15 voor setup plus twee observaties, geen telling van alle uitgevoerde SQL.
De eerste `pg_ready`-call bleef onbevestigd; een volgende slaagde binnen de
vooraf begrensde readiness-lus. De onbevestigde call blijft meegeteld, zonder
refund. De totale programmatijd is geen afzonderlijke tijdmeting per fase.
Interne registry-, upload- en andere transportcalls zijn niet als nul geteld
en hebben hier geen volledige numerieke telling.

## Migratievenster: wel observaties, geen volledige bound

| Snapshotveld | Vóór migratie | Na migratie |
|---|---:|---:|
| `calls` | 104 | 719 |
| `auth_calls` | 0 | 614 |
| `temp_blks_read` | 0 | 0 |
| `temp_blks_written` | 0 | 0 |
| `dealloc` | 0 | 0 |
| Actuele Auth-backends / TLS-backends | 0 / 0 | 0 / 0 |

De twee snapshots hebben dezelfde `stats_reset`. De bron telt `auth_calls`
als `sum(calls)` in `pg_stat_statements` voor de rol `supabase_auth_admin`.
**614 is die waargenomen rolgebonden tellerverandering, niet alle SQL, geen
worstcasebound en geen bewijs dat de totale keten binnen 2349 past.**
`calls` heeft een ander filter (de huidige database); de verschillen 615 en
614 zijn niet twee disjuncte aantallen die mogen worden opgeteld.

De nulwaarden voor tempblokken gelden voor deze twee snapshots en bewijzen
geen volledige tijdelijke-I/O-grens. LSN- en `pg_stat_wal`-waarden zijn aanwezig,
maar geen volledig afgedekt WAL-venster. Initialisatie vóór bruikbare counters,
mislukte/ongeobserveerde handelingen en shutdown blijven onvolledig. De vensters
`after_actions` en `after_auth_stop` ontbreken. Nul actuele TLS-backends na een
beëindigde migratie bewijst noch weerlegt TLS tijdens die migratie.

## Fysieke cleanup en private bewaring

Alle twintig cleanup-events zijn bevestigd. De exacte drie owned containers
zijn verwijderd en hun afwezigheid is gecontroleerd; `containers_absent=true`.
Ook netwerkidentiteit, verwijdering en afwezigheid zijn bevestigd. Dit is bewijs
voor deze fysieke cleanup, niet voor accountverwijdering of volledige
shutdown-SQL/WAL-capture. De route gebruikte volgens de vaste bron tmpfs en
geen nieuw Docker-volume; er is geen algemene audit van de runneropslag geclaimd.

Intent-upload/readback vóór de eerste containerstart, metadata-exportvalidatie,
metadata-upload en workflowreadback hebben succesvolle stappen. Main verifieerde
de twee native archive-digests en memberhashes; de metadata heeft zeven members,
de intent één. Beide artifacts hebben expiry `2027-03-02T16:20:27Z` bij 90 dagen
retentie. De workflowreadbackstap voor digest, members, expiry en anonieme
weigering slaagde. De originals blijven uitsluitend private artifacts.

`disable.json` bevestigt `DISABLED_VERIFIED` voor workflow `438528109`; ook de
oude storageworkflow blijft `disabled_manually`. Geen run of artifact is gewist.
De eerdere rode enable-readback blijft bewaard; een latere onafhankelijke
`active`-controle ging vooraf aan de enige dispatch-POST.

## Resterende grens

De geïsoleerde direct-PG-route is geen equivalent van de oorspronkelijke
Supabase CLI-startupketen. Auth-health/accountgedrag, volledige interne SQL,
startup/shutdown en volledige WAL blijven onbewezen. De historische 47 posten
worden niet heringedeeld; cap 2349 blijft ongewijzigd. Componentfailure,
bruikbare deelobservaties en bevestigde fysieke cleanup worden afzonderlijk
gerapporteerd. Geen nieuwe kandidaat, bronfix of uitvoeringspoging volgt uit
dit document.

De kleinste volgende beslisgrens is een afzonderlijk begrensde diagnose van de
eerste Auth-healthverbinding, met vooraf gecontroleerde fase-/foutclassificatie.
De huidige export bevat daarvoor geen concrete transport- of HTTP-foutklasse.
Dit rapport geeft geen toestemming om de verbruikte poging opnieuw uit te voeren,
een andere kandidaat te activeren of meetvelden stilzwijgend te verruimen.
Geen hosted Supabase, echte ledengegevens, productie of externe AI-aanroep.
