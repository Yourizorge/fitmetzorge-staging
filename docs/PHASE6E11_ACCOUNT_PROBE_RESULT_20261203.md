# 6E-11 — echte private PG17/Auth-accountproef

**OBSERVATIONS_ONLY. De ene private workflow is SUCCESS; 6E-11 blijft READY=false.**

Op 3 december 2026 is de nieuw toegestane componentpoging precies eenmaal
geaccepteerd. Geen retry, hosted Supabase, productintegratierun of nieuwe
owneracceptatie. De eerdere pogingen en hun fouten blijven behouden.

## Bron en uitvoering

| Onderdeel | Vastgelegde identiteit |
|---|---|
| Publieke bron | `e246deb82ae1234d7d35cd750980afa6cd97dec6` op `phase6e11-proof` |
| Manifest SHA256 | `7b1f280b5ee6c4317dbaf366fe75ab81e1846639783756355d14177c0ff50bb8` |
| Workflow SHA256 | `c315fefcabfa5e25c43b236cb5f7e8a73e15b5eaf75a0d0005259699c7229066` |
| Private workflowcommit | `0dda67a684a3c47a736a96bf848966381fee890c` |
| Private run | [47133974075](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/47133974075), poging 1 |
| Job / workflow | `144350940332` / `439762035` |
| Poging | `phase6e11-account-probe-20261203` — **VERBRUIKT** |

Alle 15 geïnstalleerde bestanden zijn tegen Git-blobidentiteiten en de 13
manifestbronnen gecontroleerd. Vooraf 39/39 pure voorbereidingstests en volledige
Actions-contextvalidatie met actionlint 1.7.12; geen YAML-only toelating.
De aparte publieke/private commits blijven afzonderlijk gebonden.

## Wat werkelijk is bewezen

- PostgreSQL 17.6 en GoTrue 2.197.0 draaiden in de gepinde wegwerpstack.
- Eén healthaanvraag, één accountaanmaak, één login en één delete leverden ieder
  HTTP 200. Elk verzoek had exact eigen container-/netwerkbinding en bevestigde
  kernelpeer vóór verzending. Login bevestigde dezelfde account-ID en een token;
  geen zelfstandige volledige JWT-/sessierevocatieproef afleiden.
- De daaropvolgende numerieke databasequery bevestigde **users=0, sessions=0**
  voor dat eigen synthetische account. Delete is dus niet alleen uit HTTP 200 afgeleid.
- Auth gebruikte een TLS-backend naar PG tijdens de gemeten actieperiode;
  na de expliciete Auth-stop waren er nul Auth-backends. Runner→Auth gebruikte
  het geïsoleerde eigen Docker-netwerk, geen beweerde browser-TLS-integratie.
- Alle 19 cleanupcommando's waren bevestigd: de drie eigen containers en het
  eigen netwerk zijn verwijderd, inclusief afsluitende afwezigheidscontroles.
- De oorspronkelijke export, native archivehash, exacte members, teruglezen en
  anonieme weigering slaagden ook binnen de workflow. Main las beide archives
  onafhankelijk terug en controleerde native hashes en bron/runbinding.
- Bewijsrepository werkelijk privé, retentie 90 dagen, beide anonieme controles
  HTTP 404. Workflow na afloop **disabled_manually**; eerdere workflows bleven uit.

Dit is een geïsoleerde componentproef, geen uitvoering van de appkandidaat,
Route A/B-eindketen of migrations op Supabase-staging.

## Gemeten omvang en beperkingen

| Maatstaf | Waarneming | Harde grens |
|---|---:|---:|
| Dockerwerk | 41 | 50 |
| Dockercleanup | 19 | 24 |
| Auth-aanvragen / accounts | 4 / 1 | 4 / 1 |
| psql-dispatches / expliciete SQL-slots | 6 / 20 | 6 / 20 |
| OpenSSL | 1 | 1 |
| Totaal meetvenster inclusief cleanup | 29,765 s | 300 s werk + 120 s cleanup |

Event 14, de eerste begrensde PG-readinesscontrole, bleef als onzekere uitkomst
geregistreerd en meegeteld. De tweede toegestane readinesspoll slaagde. Geen
terugboeking of nieuwe volledige uitvoering. Alle vier Auth-resultaten en alle
cleanupresultaten zijn bevestigd; primaire fouten zijn niet achteraf gewist.

Vier numerieke meetpunten hadden dezelfde statistiek-resetepoch, nul deallocaties
en nul gemeten tijdelijke blokken. Waargenomen verschillen:

| Venster | Getrackte calls | Auth-calls | pg_stat_wal bytes | LSN-verschil bytes |
|---|---:|---:|---:|---:|
| vóór→na Auth-migratie | 615 | 614 | 1.309.053 | 1.326.304 |
| na migratie→na acties | 58 | 56 | 64 | 8.960 |
| na acties→na Auth-stop | 1 | 0 | 8.703 | 0 |

De verschillende WAL-/LSN-vensters tonen juist waarom deze snapshots geen volledige
WAL-toerekening bewijzen. Initdb/vóór statistiekinstallatie, ongetrackte of mislukte
utility, asynchrone rapportage en PG-shutdown blijven buiten volledige dekking.
**Totale interne SQL onbekend; volledige WAL-dekking ontbreekt.** De 47-postenstatus
is niet opgewaardeerd: nul extra posten volledig gesloten; hosted maximum 2.349
ongewijzigd. De microproef heft geen integratiepoort op.

## Privébewijzen en volgende grens

Intentartifact `15737887056`, SHA256
`7786bbe7b0ecdbf79b5955294c56047566c71789a3a983925c4dad6918b8dcfb`.
Metadataartifact `15738776312`, SHA256
`9cd5c3a01e1ef4bccc5bda02d87360cfa33c9ea68ebf64135f1621f85b860132`.
Beide verlopen op **3 maart 2027, 15:03:41 UTC**. Originele uitvoeringsbestanden
blijven uitsluitend in de private native artifactopslag; dit rapport bevat geen
wachtwoorden, tokens, verbindingsstrings, accountinhoud of ruwe Auth-responses.

Gesaneerde lokale verificatiereceipts staan onder
`supabase/.temp/account-execution-20261203/main/`: `candidate-check.json`,
`install-verify.json`, `dispatch.json`, `result-readback.json`,
`independent-check-receipt.json`, `storage-check.json`, `disable.json`.
De onafhankelijke checker bevestigt de inhoudelijke eventvolgorde, meetvensters,
afwezigheidsquery en cleanup; hij claimt geen tweede fysieke inspectie van een
inmiddels vernietigde runner.

Volgende technisch noodzakelijke stap: de voorbereide appintegratie en volledige
fout-/afsluitketen toelaten met dezelfde bron/runbinding, sluitende begroting en
voldoende WAL-dekking. Daarvoor is deze gebruikte eenmalige componentpoging geen
nieuwe uitvoeringsmachtiging. Onafhankelijke lokale appbouw loopt door.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
