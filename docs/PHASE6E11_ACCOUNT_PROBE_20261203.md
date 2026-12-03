# Eén private synthetische accountproef — bronstabiele voorbereiding

De owner heeft één **nieuwe** begrensde PG17/GoTrue-componentpoging toegestaan. Main verzorgt onafhankelijke review, commitbinding, private installatie, de ene dispatch, readback en uitschakeling. Deze levering voert niets uit. Historische pogingen blijven verbruikt; eerdere `OBSERVATIONS_ONLY` en de onbekende oorzaak van read-export bij run47046717001 blijven ongewijzigd.

Bronkeuze: proofbaseline `a0a61c1d00767012642992daa4975219156407c4`; product gelezen op `aff61578d6b88a1067d43f5bce9e828a6e7a3f64`. Nieuwe map `_offline/phase6e11/account_probe_v1`. De vier uitgevoerde historische kandidaatdirectories zijn niet gewijzigd. De productselectie van205 voorbereide stappen, Store/LocalAuth en zijn bestaande loopbackallowlist worden niet uitgevoerd of verruimd.

## Exacte identiteit en entrypoints

- ATTEMPT: `phase6e11-account-probe-20261203`.
- OWNER_GO: `APPROVE_ONE_PRIVATE_ACCOUNT_PROBE_UNKNOWN_INTERNAL_COSTS`.
- Private repository: `Yourizorge/fitmetzorge-staging-evidence`, ID1479036277; owner/triggering actor `Yourizorge`, private `main`, uitsluitend `workflow_dispatch`, `run_attempt=1`.
- Inactieve template: `_offline/phase6e11/account_probe_v1/workflow.candidate.yml`.
- Private bestemming: `.github/workflows/phase6e-account-probe.yml`.
- Admission: `python3 -B _offline/phase6e11/account_probe_v1/admission.py preflight`, vervolgens native intentupload/read-intent; pas daarna `measure.py`. Exportvolgorde: check-export, private nativeupload90dagen, read-export.
- Manifest-SHA256: `7b1f280b5ee6c4317dbaf366fe75ab81e1846639783756355d14177c0ff50bb8`.
- Workflow-SHA256: `c315fefcabfa5e25c43b236cb5f7e8a73e15b5eaf75a0d0005259699c7229066`.

Manifest:13 bestanden — negen nieuwe kandidaatbestanden, drie bestaande bronreferenties en één behouden testdoublebron. Installatie:15 bestanden inclusief manifest en exacte actieve workflowkopie. Main bindt de nog te maken publieke broncommit en afzonderlijke private installatiecommit; hier staat geen verzonnen commit. Native jobtoken heeft alleen `contents: read` en `actions: read`; geen PAT of nieuwe credentials. Een geaccepteerde dispatch verbruikt de poging, ook bij preflightfalen. Geen rerun/reactivatie; native intentcontrole vervangt Mains permanente one-shotregistratie na artifactexpiry niet.

## Kleinste keten en route

Hergebruik van de bestaande directe microstack: gepinde PostgreSQL-registrydigest `6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb`, afzonderlijk image-config-ID `66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f`; GoTrue-registrydigest `1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b`. De bestaande image-inspect/digestcontrole bindt het werkelijke Auth-image-ID. Geen stackupgrade, Supabase-CLI-start of canonieke migrationreplay.

Volgorde: eigen intern netwerk → PG/initdb → bestaande schema/rolsetup → observer vóór migratie → auth migrate eenmaal → observer na migratie → auth serve → begrensde passieve readiness → GET /health → POST /admin/users → POST /token?grant_type=password → DELETE van exact teruggegeven UUID → eigen SQL-users/sessions-afwezigheidsquery → observer na acties → exacte Auth-stop → observer na Auth-stop → bestaande fysieke cleanup.

Eén synthetisch `nonce@example.invalid`-account, lokaal willekeurig wachtwoord/JWT-secret en lokaal tijdelijk service-role-token. Geen bestaande gebruikeradoptie. De loginreply moet dezelfde account-ID en een niet-lege access_token bevatten; dit is geen afzonderlijke cryptografische token-/sessieterminalproef. Delete2xx alleen bewijst geen afwezigheid: pas de daaropvolgende originele numerieke users/sessions-query kan `account_users_sessions_absent=true` opleveren. Onbekende creatie/login/delete wordt nooit herhaald; fysieke vernietiging van uitsluitend deze eigen nieuwe cluster is de fallback, geen verzonnen accountdeletionbewijs.

`account_transport.request` accepteert vier vaste acties, geen URL. Vóór **ieder** connect worden selectief exact het eigen netwerk en de eigen Auth-container gelezen. `Expected`, `inspect_commands`, `bind/_bind` en `DeadlineSocket` zijn AST-identiek aan de gereviewde owned-routebron. Exacte labels, volledige create-time-ID's, image-ID, nul restarts, runningstatus, één endpoint, eigen deelnemerssubset en IPv4/subnetbinding blijven vereist. Daarna opent één AF_INET-socket zonder DNS/proxy/tunnel/fallback; de kernelpeer moet overeenkomen vóór headers/body, dus vóór bearer/wachtwoord.

Verschil met de oudere healthadapter: één volledig inspectiepaar direct vóór elk nieuw connect; geen tweede eerder inspectiepaar binnen hetzelfde verzoek. Vier requests kosten daardoor acht checks. Er is geen eerder vrije URL of algemeen RFC1918-doel. Inspect/connect is niet atomair; de onveranderde eigen-resourcegrens en peercontrole verminderen TOCTOU maar leveren geen cryptografische procesidentiteit. Runner→Auth is lokaal plaintext op het eigen bridge-netwerk; Auth→PG blijft bestaande verify-full/TLS met eigen lokale CA. Unix-obserververkeer is geen TLS-verbinding. Geen claim dat alle verbindingen TLS gebruiken.

## Volledig eindig dispatcherregister

`plan.command_register()` bevat de geordende bronafleiding. Een normale complete keten heeft40 Dockerwerkcalls bij eerste PG-readinesssucces,49 bij succes op de tiende. Eén extra werk-slot blijft ongebruikt onder het bestaande harde plafond50; het is geen extra toegestane actie of retry.

| Eenheid | Grens/inhoud |
|---|---|
| Dockerwerk | maximaal50; normale bronketen49 inclusief8 routechecks en6 psql-execs |
| Cleanup |24 vooraf afzonderlijk gereserveerd; maximaal74 Docker-CLI-calls inclusief werk |
| psql / SQL-tekstslots |6 /20: setup15; vier numerieke observers1 elk; afwezigheidsquery1 |
| Auth HTTP |4: health/create/login/delete; geen redirects, retries of interne tweede health |
| PG-readiness |maximaal10 pg_isready-programma's in10 Docker-execs |
| Auth-readiness |één Docker-exec met bestaande maximaal40 passieve polls/39 sleeps, nul extra HTTP |
| Overige programma's |één openssl; zes startup-shellprogramma's; auth migrate/serve elk eenmaal; geneste programma's zijn geen extra Docker-call |
| Workflow |vijf Python-entrypoints, één timeoutwrapper; gepinde checkout en twee nativeuploads |
| GitHub expliciete GETs |15 preflight:13 bronnen+repo+intentinventory;4 intentreadback+4 exportreadback; totaal23; per HTTP-instance guard24 |
| Containers/netwerk/volumes |3 creates, maximaal2 tegelijk, één intern netwerk, nul volumes/restarts |
| Tijd |300s werk +120s cleanup; job15min; bestaande TERM-wrapper met125s kill-after; geen herstart |
| PG resources |1CPU,1536MiB memory/swap,128PIDs,512MiB datatmpfs |
| Auth per container |0,5CPU,512MiB memory/swap,64PIDs; alle containers32MiB overige tmpfs |
| Route/I/O |inspect maximaal3s elk; socket-I/O absolute deadline maximaal5s na socketstart en niet voorbij werkdeadline |
| Metadata |maximaal8 producerbestanden,128KiB/member,1MiB export; normale export7 JSON-leden; nul containerlogs |

Onzekere dispatch blijft belast. Foutprefixen stoppen vervolgwerk; cleanup mag bij falende journal blijven proberen uitsluitend de exact eigen resources te stoppen/verwijderen. Hard deadline/runner- of daemonverlies kan daadwerkelijke cleanup verhinderen en blijft zichtbaar als onvolledig bewijs, nooit cleanupPASS. Nativeaction-/registry-interne HTTP, initdb-, migratie-, Auth-, mislukte commando- en shutdown-SQL blijven onbekend, niet nul. Hun tijd en dispatchers zijn begrensd, niet hun totale interne SQL-aantal. Hosted cap2349 verandert niet; dit component bewijst niet dat een hosted-equivalente keten daarbinnen past.

## Originele metadata en gesloten readback

`measure.py` bewaart oorspronkelijke gesloten events, vier maximaal bereikbare counterwindows, Auth-requestmetadata en fysieke cleanup. Geen raw Authreply/token, DSN, SQL-tekst, environment, inspectdump, argv of PEM in export. HTTP-status wordt direct na ontvangen headers vastgelegd, ook bij latere body-/close-/storefout. Primary exception blijft dezelfde bij responseclose, socketclose, checkpoint en terminalexportfalen; secondaires zijn vaste codes.

`closed_readback.py` maakt het ontbreken van fasebewijs uit de oude generieke catch toetsbaar zonder de historische oorzaak te raden. Fasen: identity/source/members/metadata/binding/expiry/redirect/transport/nativehash/membercompare/anon/receiptwrite. Vaste codes, geen exceptiontekst/URLs/content. Verificatie: artifactnaam, run-ID en private head-SHA; echte90dagenmetadata; toegestane HTTPS-storageorigin zonder jobtokenforwarding; native archive-SHA256; exacte oorspronkelijke memberbytes, unieke ZIP-/JSON-namen en limieten; anonieme404. HTTP503 wordt niet geaccepteerd. Bij fout komt een create-only lokale gesloten failurereceipt plus een gesloten regel in het private joblog; falende receiptwrite vervangt de primaire fout niet. Succesreceipt wordt fsync/readbackgecontroleerd.

De vier counterwindows zijn geen volledig WAL-/SQL-bewijs: initdb/tijd vóór statistiekinstallatie, ongetrackte/mislukte utility, reset/eviction, asynchronie en PG-shutdown blijven blind spots. Geen logs/log_statement=all, geen forceflush. `READY=false`, `total_internal_sql=null`, `WAL_complete=false`, geen hostedpoging.

## Verificatie en handoff

39/39 pure tests PASS, nul skips; unittest17,277s, receiptvenster17,610s. Alle13 bronhashes vóór/na gelijk. Originele stdout/receipt: `supabase/.temp/ap3/{stdout.txt,receipt.json}`; stdout-SHA256 `d8787f4173e978fe18d759320cafab128493c26d80eed3ad8c2f790364c0affe`. Classificatie uitsluitend `SYNTHETIC_OFFLINE_ONLY`, geen gemeten PG/Auth. De eerdere rode `ap1`/`ap2` outputs blijven behouden: telverwachting versus bestaande spareslot, daarna een Windows-platformdouble; geen verborgen echte run.

Vanaf proof, `ACCOUNT_PROBE_TEST_ROOT` ingesteld op een bestaande ignored taakmap:

```text
python -B -m unittest discover -s _offline/phase6e11/account_probe_v1 -p test_probe.py -v
```

Tests gebruiken echte commandgeneratie en HTTP-serialisatie met Docker-/socketdoubles: normaal en tiende-readinesspad, elk van vier Auth-foutprefixen, partial create/lost reply, ownership/peerweigering vóór secretverzending, duplicateJSON, headerstatus, primary/secondary fouten, cleanup ondanks journalfalen, private actor/attempt/sourcebinding, exact native artifact-returnread en fase-injecties. Geen echte stack, credentials of netwerk.

Actionlint1.7.12 volledige workflowcontext PASS, ShellCheck/Pyflakes uitgeschakeld. Originele receipt/versie/stdout: `supabase/.temp/aplint1`. Bestaande validator: `closure-20261202-corrected/main/actionlint-1.7.12/actionlint.exe`, SHA256 `54ca21be3de4c7cfa26914aa8b61bd76bf573ef3caac5f80d110558cdf241718`. Commando: `actionlint.exe -shellcheck= -pyflakes= _offline/phase6e11/account_probe_v1/workflow.candidate.yml`.

Bronnen zijn bevroren voor Mains onafhankelijke review. Het source manifest bindt de concrete levering; Main vult uitsluitend echte commit-/workflow-/manifestinputs in voor de reeds toegekende ene poging. Geen nieuwe toestemming gevraagd en geen uitvoering door deze agent. Productintegratie205, volledige native/WAL-toelating en historisch read-exportoorzaak blijven aparte onbewezen zaken.

Documentatiecontext, door Main voor deze taak gecontroleerd: [zelfgehoste Auth API](https://supabase.com/docs/reference/self-hosting-auth/introduction), [Docker bridge](https://docs.docker.com/engine/network/drivers/bridge/), [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/), [Python http.client](https://docs.python.org/3/library/http.client.html), [GitHub native artifacts](https://docs.github.com/en/actions/how-tos/writing-workflows/choosing-what-your-workflow-does/storing-and-sharing-data-from-a-workflow).
