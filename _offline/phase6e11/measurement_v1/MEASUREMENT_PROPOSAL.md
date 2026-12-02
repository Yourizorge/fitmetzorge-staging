# Eén private PG17/Auth-microproef — besluitvoorstel 2 december 2026

**Niet uitgevoerd. Wacht op specifieke GO. `READY=false`.** Dit voorstel verbruikt
de reeds toegestane, nog ongebruikte componentpoging; het voegt geen poging toe.
Baseline is proofcommit `6e20453cfabed979ba64e1e4c42cbf1065a0c5bd`.
Main integreert/commit de hier voorbereide nieuwe bestanden en vult bij dispatch
de uiteindelijke exacte publieke broncommit, bronmanifesthash en workflowhash in.
Geen bestaande frozen bron, admissionguard, 47-postenregister of receipt is gewijzigd.

## De ene goedkeuringsvraag

**Geeft u GO voor één geïsoleerde private PG17/Auth-microproef volgens deze
code en limieten, waarbij interne initdb-/Auth-migratie-/serve-/account-/shutdown-
kosten tijdens uitvoering worden waargenomen in plaats van vooraf volledig
bewezen begrensd, inclusief de hieronder beschreven onvolledige meetdekking?**

Deze GO omvat uitsluitend uitvoering door eigenaar `Yourizorge` in de bestaande
private repository `Yourizorge/fitmetzorge-staging-evidence` (ID `1479036277`),
branch `main`, één manual dispatch, `run_attempt=1`, met de eigen tijdelijke
jobtoken (`contents: read`, `actions: read`) en native artifactruntime. Geen PAT,
nieuw extern credential, collaborator of ruimere repositoryrechten. De lokale
wachtwoorden, JWT-signingsleutel en TLS-sleutel worden uitsluitend voor deze
wegwerpomgeving gegenereerd. Geen publieke runner krijgt private credentials.

De uitzondering is **geen** toestemming voor hosted Supabase, een volledige
6E-11-/productintegratierun, canonieke migratiereplay, een retry, een extra account,
betaald verbruik of wijziging van **2338+11=2349** voor latere admission.
Het eigenaar-bevestigde harde $0-betaalplafond blijft gelden. Geen OCI- of andere
nieuwe algemene toelatingspoort toegevoegd. Native upload-/checkout-/registry-
interne HTTP-aantallen blijven onbekend en afzonderlijk zichtbaar; de vaste
stapdeadlines begrenzen hun looptijd, niet hun SQL- of requestaantal.

Main boekt de bestaande componentpoging bij de **ene geaccepteerde dispatch**,
ook wanneer preflight, artifactopslag of startup faalt. De daadwerkelijke
PG-start is een latere, afzonderlijk geregistreerde gebeurtenis. Eerst wordt
een originele intent native privé geüpload én exact teruggelezen. Pas daarna
mogen images worden opgehaald en containers worden gemaakt/gestart.
De nieuwe technische naam `phase6e11-one-measurement-20261202` is uitsluitend
de binding van die bestaande poging, geen nieuw quotum. Main schakelt de private
workflow na afloop uit; een afgewezen run, mislukte upload of verlopen intent
geeft geen automatische toestemming voor nog een dispatch.

## Exacte proef en hergebruik

1. Verifieer private repo-ID, eigenaar/triggering actor, branch, manual event,
   poging 1, exact private workflowcommit, workflowbytes en alle bronbytes.
2. Controleer eenmaal de eerste maximaal 100 artifacts; bij 100 of meer: stop,
   geen paginering. Een bestaande intent met dezelfde naam blokkeert uitvoering.
3. Upload/readback de intent met 90 dagen retentie en anonieme 404.
4. Pull beide bestaande registrydigests eenmaal; inspecteer digest/config-ID.
5. Maak één uniek gelabeld intern Docker-netwerk. Maak PG met een eigen minimale
   `initdb`/`postgres`-entrypoint, eigen zelfondertekend lokaal TLS-certificaat,
   autovacuum uit, geen Supabase CLI en geen andere Supabase-diensten.
6. Stel uitsluitend in deze lege cluster de Auth-schema-/rolprerequisites en
   `pg_stat_statements` in. Observeer numerieke counters vóór Auth-migratie.
7. Start één Auth-migratiecontainer; wacht maximaal 45 s op exit 0. Start daarna
   één serve-container met de uit de gepinde bestaande bron gelezen configuratie.
8. Eén health-GET, één synthetische admin-accountcreatie (`@example.invalid`),
   één password-login en één DELETE van de exact teruggegeven account-ID.
   Login moet dezelfde ID en een niet-lege access token opleveren; tokens blijven
   uitsluitend in geheugen. Eén observerquery bevestigt users/sessions-afwezigheid.
9. Observeer counters, stop Auth, observeer afwezige Auth-backends, stop PG en
   verwijder uitsluitend de exact eigen containers en het bevestigde lege netwerk.
10. Exporteer uitsluitend de oorspronkelijke gesloten producer-metadata naar
    native private artifacts; lees terug en vergelijk oorspronkelijke bytes/hash.

PG-registrydigest:
`supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb`.
Bijbehorende bestaande tag: `17.6.1.167`; de afzonderlijke vereiste imageconfig-ID
is `sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f`.
Er wordt op registrydigest gepulld, **niet** op die config-ID.

Auth:
`supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b`,
versie `2.197.0`, bestaande `auth migrate`/`auth serve`-entrypoints.
`plan.origin_values()` leest de bestaande imagepins, serveconfig en passieve
readinesscode als AST-data; frozen CI/lifecycleguards worden niet geïmporteerd
of omzeild. Het eigendomsprincipe is overgenomen uit de bestaande component:
intent vóór create, exacte ID+naam+image+labels, geen name-only verwijdering.

**Dit is een andere meetroute dan `supabase db start`.** Geen clean47, product-
workers, elf Auth-foutcases of veertien volledige eindketenpaden. Een resultaat
sluit de oude CLI-startupkosten of het 47-postenregister niet. De eigen CA is geen
Supabase-CA; alleen Auth→PG gebruikt hier verify-full. De observer werkt via de
Unix-socket binnen de eigen PG-container, expliciet zonder TLS-claim.

## Vastgelegde limieten en aparte eenheden

| Categorie | Vooraf vastgelegd |
|---|---|
| Workflow | 15 min; checkout/preflight/intentupload/intentreadback elk maximaal 1 min; meetstap 8 min; exportcontrole/upload/readback elk maximaal 1 min |
| Meetprogramma | 300 s normale fase + eigen cleanupdeadline 120 s; outer `timeout` stuurt TERM na 300 s en KILL pas 125 s later |
| Imagepull | Twee dispatches, elk maximaal 90 s binnen normale deadline; geen uitvoeringsretry |
| CPU/geheugen | PG 1 CPU/1536 MiB; Auth migrate en serve elk 0,5 CPU/512 MiB; maximaal twee gelijktijdig; swap niet boven memorycap |
| Processen | PG maximaal 128 container-PIDs, iedere Auth-container 64; maximaal 192 gelijktijdige container-PIDs; CLI/action interne hostprocessen niet als nul geteld |
| Schijf | PGDATA tmpfs 512 MiB; /tmp per container 32 MiB; read-only root; geen volumes; log-driver none. Minimaal 8 GiB vrije runnerdisk vóór pull; maximaal 4 GiB geïnspecteerde unpacked grootte per image, **achteraf** gecontroleerd, geen vooraf harde registry-downloadbytecap |
| Containers/netwerk | Drie containercreaties, maximaal twee draaiend; één intern netwerk; nul automatische restarts/healthchecks/force/prune |
| Readiness | Maximaal 10 `pg_isready`-dispatches, elk 3 s, tussenpoos 2 s; één Auth-passieve dockerexec met maximaal 40 polls/12 s; geen Auth-loginretry |
| Docker CLI | Maximaal 42 werkcalls plus 24 onafhankelijke cleanupcalls; cleanupreserve niet beschikbaar voor normaal werk |
| Overige CLI | Eén openssl-dispatch; Supabase CLI-dispatches: 0. De psql-processen hieronder zijn tevens Docker-exec-dispatches, niet nogmaals extra Dockercalls |
| Eigen expliciete SQL | Zes psql-dispatches: één script met 15 vaste statements, vier counterqueries, één accountabsencequery: 20 tekstcommando's gereserveerd; een mislukte dispatch krijgt geen refund. **Geen totaal van interne SQL** |
| Auth HTTP | Exact maximaal vier dispatches: health/create/login/delete; één account, geen retries. Lost create/delete outcome blijft onbekend; clustervernietiging vervangt geen beweerde HTTP-bevestiging |
| Eigen opslag-/bron-HTTP | Preflight maximaal 11 GETs (repo, negen raw bronbestanden, artifactlijst); intentreadback 4; eindreadback 4: maximaal **19 eigen GETs**. Elke instantie heeft daarnaast een defensieve cap 24; die is **geen globale cap 24** |
| Interne transport-HTTP | Checkout, beide native upload-actions en imagepull intern: onbekend, niet nul; action/registry-library protocolretries zijn geen extra PG/Auth-poging en worden niet als nul bewezen |
| Export | Maximaal 8 bestanden, 128 KiB per bestand, 1 MiB totaal; native ZIP-download maximaal 2 MiB; CLI-stdout per proces maximaal 64 KiB, nooit als raw export |
| Retentie | Beide native artifacts 90 dagen; readback controleert actuele expiry, ZIP-digest, exacte memberbytes en anonieme 404; geen ruwe bewijsstukken in Git |

Bij alle tien PG-readinesspogingen en verder normaal verloop gebruikt de echte
commandogeneratie in de pure test 41 werkcalls: één slot blijft ongebruikt.
De 20 expliciete SQL-slots tellen niet native connects, Auth-internals of initdb
weg. Dit zijn operationele limieten voor een meetuitzondering, geen verhoging of
vervanging van de toekomstige 2349-admissiongrens.

## Privileges, privacy en meetblinde vlekken

`supabase_auth_admin` blijft NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOBYPASSRLS,
eigenaar van alleen het eigen schema `auth`, met usage op public/extensions.
NOLOGIN-rollen anon/authenticated/service_role krijgen hier geen extra
databaseprivileges. Een ontbrekend migratierecht leidt tot stoppen; geen
privilege-escalatie of tweede migratiepoging. De lokale CLI-bron ondersteunt de
rol/search_path-herkomst; de volledige Auth v2.197.0-migratiebronset was lokaal
niet beschikbaar. Daarom is succesvolle uitvoering van alle migraties **niet
vooraf bewezen**. Pgcrypto/uuid-ossp en het Auth-schema zijn expliciete onderdelen
van deze kleine nieuwe cluster, geen wijziging aan bestaande schemas.

`initdb`-loopbackregels worden alleen aangevuld met
`hostssl postgres supabase_auth_admin <bevestigd-eigen-intern-subnet> scram-sha-256`.
Het CIDR komt uit de exacte interne netwerkinspectie, geen `0.0.0.0/0`, algemene
trust of globale hostregel. Alleen Auth publiceert een poort, op `127.0.0.1:59999`.

Geen `log_statement=all`, SQL-tekst, querytekst, stderr/logs, raw Auth-body,
DSN, JWT, wachtwoord, PEM of private key wordt geëxporteerd. De producer maakt
uitsluitend fase/ordinal/confirmatie/countermetadata. Export controleert zowel
positieve veld-/waarde-schema's als een deny-scan. Gesaneerde guardcodes en
primaire/secundaire foutvolgorde vervangen ruwe exceptionmessages niet stilzwijgend
door succes. Elke dispatch krijgt eerst een duurzame cumulatieve prefixsnapshot;
na antwoord volgt een nieuwe atomische snapshot van dezelfde volledige prefix.
Dit bewaart de laatste complete prefix, niet alle oude snapshotbestanden.

Counters zijn originele waarnemingen van `pg_stat_statements`/`pg_stat_wal`,
inclusief calls, auth_calls, temp_blks_read/written, reset/dealloc, LSN,
wal_bytes en Auth-/TLS-backendtellingen. Zij dekken **niet** initdb en de tijd
vóór extensioncreatie, alle mislukte/utility/interne statements, exacte per-request-
toerekening, vertraagde statsflush, geheugen-/kernel-/startup-I/O, of PG-shutdown
ná de laatste query. Observerkosten zitten in die statistiekvensters. Een reset,
dealloc of ontbrekend venster wordt niet gerepareerd of naar nul omgerekend.

LSN/pg_stat_wal zijn geen volledige WAL-classificatie. Geen pg_waldump, forceflush,
checkpointforcering, vierde oude WAL-diagnose of verlengde oude diagnose-timeout.
`total_internal_sql=null`, `WAL_complete=false`, `READY=false` blijven staan,
ook als de login werkt. De mogelijke uitkomsten zijn **OBSERVATIONS_ONLY** en
**INCOMPLETE**; nooit volledige admission-PASS.

## Cleanup en falen

Intent met naam, unieke nonce, exacte image en source/run-labels staat vóór create
duurzaam lokaal; de overkoepelende intent staat reeds native privé teruggelezen.
Ook een verloren create/start-reply houdt daarom een cleanupkandidaat over.
Alleen exact bevestigde eigendom mag worden gestopt/verwijderd; bij afwijkende
ID, label, netwerk of image: geen adoptie. Er is één stop per nog draaiende eigen
container (10 s grace), inspectie, één rm zonder force en een absencecontrole.
Daarna uitsluitend het exact eigen, lege netwerk verwijderen. Geen algemene
volume-/imagecleanup. Imagecache blijft onderdeel van de tijdelijke runner.

Een latere metadata-writefout blokkeert fysieke cleanup niet en blijft een fout.
Een onbekende dispatch krijgt geen refund, retry of achteraf succeslabel. TERM
in de normale fase gaat naar de zelfstandige cleanupreserve; runnerverlies,
SIGKILL, daemon-onzekerheid of uitgeputte cleanupdeadline kunnen sluiting
onbewezen laten. Dat blijft INCOMPLETE, ook met later afwezige objecten. De
ephemere runner en privé bewaarde prefix zijn geen verzonnen sluitbewijs.

## Exacte installatie en uitvoering door Main, uitsluitend na GO

1. Review deze zes nieuwe code/test/workflowbestanden. Genereer create-only
   `sources.json` met `python -B _offline/phase6e11/measurement_v1/seal.py --output
   _offline/phase6e11/measurement_v1/sources.json`. Dat bindt zes nieuwe bestanden
   en de drie ongewijzigde bestaande bronbestanden uit `plan.ORIGINS`.
2. Main commit/pusht uitsluitend beoordeelde code op de bewijsbranch. Bewaar de
   resulterende **volledige publieke commit-SHA**; geen Gitmutatie door Agent1.
3. Kopieer exact die negen codebestanden, met hun relatieve paden, plus
   `sources.json` naar de bestaande private repository. Kopieer tevens exact
   `workflow.candidate.yml` als `.github/workflows/phase6e-measure-once.yml`.
   Alleen gecontroleerde code gaat in Git, geen inputdirectory/originals/receipts.
4. Main verifieert de private commit en workflowhash, en geeft bij de ene manual
   dispatch vier inputs: owner_go exact
   `APPROVE_ONE_PRIVATE_MEASUREMENT_UNKNOWN_INTERNAL_COSTS`, source_commit,
   source_manifest_sha256 en workflow_sha256. De workflow vergelijkt de mirrored
   bestanden anoniem met `raw.githubusercontent.com` op die exacte publieke SHA.
   `GITHUB_SHA` blijft de echte private workflowcommit; geen spoof/bypass_origin.
5. Geen nieuwe secrets of betaald verbruik. Native artifactupload gebruikt de
   bestaande job-runtime, API-readback alleen dezelfde private jobtoken.
   Gestarte run moet na afloop door Main uitgeschakeld worden; artifactlookup
   beschermt niet tegen verlopen/verwijderde intents. Een preflightfout vóór
   intentupload blijft in Mains eenmalige pogingregister verbruikt.

De eerdere opslagproef **46610783326** bewijst bestemming/retentie/readback,
niet deze nieuwe uitvoering of toekomstige transfer. Geen extra opslag-smoke.
De hier aangesloten private workflow voert de opslag in dezelfde private repo
uit, zodat geen openbaar→privaat persoonlijk token nodig is.

## Pure verificatie en overdracht

Voer vanuit `_offline/phase6e11/measurement_v1` uit met bestaande Python:
`MEASUREMENT_TEST_ROOT=<bestaande-private-agent1-map> python -B -m unittest -v test_measurement`.
De tests gebruiken fake processen/HTTP rondom de daadwerkelijke nieuwe code:
commandogeneratie, verloren create-reply, gewijzigde ownership, deadline,
disk-/journalfouten, geen refund/retry, exacte lokale TLS-hostregel,
actor/source/intent-afwijzing, byte-identieke artifactreadback en gesloten export.
Op Windows vervangen de tests uitsluitend POSIX-directorymodi door geërfde ACLs
in hun eigen outputmap; dit is geen Linux-permissie-/containerbewijs.

Agent1 levert de originele stdout/stderr, exitcode en bronhashes afzonderlijk
onder `closure-20261202/agent1`. Geen oude 452-suite herhaald of als nieuw bewijs
opgevoerd. Main review/seal/commit/dispatch blijven gescheiden. Geen extra agent,
netwerk-, DB-, Auth-, stack-, CI-, hosted- of Gitmutatie door Agent1.

## Vastgelegde voorbereiding — geen uitvoeringsbewijs

De definitieve gerichte selectie slaagt met **24 tests, nul skips** (originele
receipt `tests-20261202T152123579130Z.json`, SHA-256
`f2930253d0d9449bcbceec0b1625d81d3006183e30f8ca76bbae5950d3cbe329`).
Dit zijn tests met proces-/HTTP-doubles, geen Linux-, PG17-, Auth- of CI-PASS.
Eerdere rode receipts blijven bewaard en tellen niet mee als nieuwe successen.

Main heeft de kandidaat gereviewd en het create-only manifest gegenereerd:

- `sources.json`: SHA-256 `27957ea2ac89920bf8d1ecb050536ea2f0beb46c54ee8a9c2995fd38e7a5f0f5`.
- `workflow.candidate.yml`: SHA-256 `a3bd6eb42cdb6dfe70b1c01d0f28b8ac4770ae9c7d6ffecbee4f34212ef00678`.
- De definitieve publieke commit is de commit waarin dit manifest staat; Main
  vermeldt de volledige SHA in het opleverbericht. Dispatch blijft geblokkeerd
  tot de hierboven beschreven specifieke GO.
- Geen actieve workflow geïnstalleerd, componentpoging niet gebruikt, hosted
  poging niet gebruikt; register blijft 0 CLOSED / 19 PARTIAL / 28 OPEN.

Relevante officiële referentie voor de beperkte TLS-hostregel:
[PostgreSQL 17 pg_hba.conf](https://www.postgresql.org/docs/17/auth-pg-hba-conf.html).
Deze bron beschrijft dat uitsluitend een passende hostssl-regel een SSL-verbinding
toelaat; de eigen synthetische configuratie is nog niet echt uitgevoerd.
