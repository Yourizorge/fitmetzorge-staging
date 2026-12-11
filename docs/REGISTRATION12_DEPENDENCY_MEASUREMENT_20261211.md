# Registratie12 dependency-inventory — 11 december 2026

Status: **LOCAL DRIVER-DOUBLE PASS; geen echte uitvoering/admission**.
Werkbasis `14c803d`, branch `product-parallel-next`. Alleen de nieuwe
`dependency_measurement.py`, `test_dependency_measurement.py` en dit rapport
zijn in deze lane geschreven. Geen wijziging aan cleanup, compositie, begroting,
schema, frozen bronnen, work_register of masterplan.

## Interface en gesloten transportdeel

```python
reader = DependencyMeasurement(
    scope=cleanup_scope, protocol=original_protocol,
    connect=explicit_fresh_connection_provider, providers=providers,
    row_limit=256, audit_limit=256, byte_limit=524288,
)
measurement = reader(scope, phase, point, before_reference)
```

De callable past rechtstreeks op de bestaande `DependencyCleanup.measure`-
interface. De vier single-use slots zijn workspace-before, workspace-after,
subjects-before en subjects-after. After vereist de exacte oorspronkelijke
before-referentie. Fouten stoppen de collector; geen replay, fallback of
automatische nieuwe poging. Iedere meting gebruikt een nieuwe verbinding;
hergebruik wordt geweigerd en gesloten. Import en constructie starten geen
providers en doen geen filesystem-, credential- of netwerk-IO.

De vijf inventoryqueries lezen uitsluitend:

| Projectie | Exacte grens | Bestaande M45-index |
|---|---|---|
| Workspace-head zonder state_text | `id = registered_workspace`, LIMIT 2 | workspace-PK |
| Request-PK, actor, version | `workspace_id = registered_workspace`, LIMIT row_limit+1 | requests-PK `(workspace_id, request_id)` |
| Revision-PK en request-ID | dezelfde workspace, LIMIT row_limit+1 | revisions-PK `(workspace_id, version)` |
| Subject-PK/synthetic/enabled | uitsluitend vier geregistreerde UUIDs, LIMIT 5 | subjects-PK |
| Auditgeschiedenis | `workspace_id = registered_workspace ORDER BY id`, LIMIT audit_limit+1 | `integration_audit_workspace(workspace_id,id)` |

Dit zijn begrensde metadataprojecties van het daadwerkelijke M45-schema,
gegrond in de oorspronkelijke `selected_security.py`-inventory/audit en
`registration_database.py`-seed/cleanup. Geen `SELECT *`, registratiepayload,
Auth-user/sessiontable, globale databasefingerprint of nieuwe mutatiequery.
De SQL is bewust een smallere projectie dan sommige oude queries; er wordt niet
beweerd dat alle nieuwe querybytes identiek aan een oude reader zijn.

Iedere call gebruikt `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`,
exact `SHOW transaction_read_only = on`, vijf SELECTs, en één ROLLBACK-poging.
Het originele `protocol.Session` registreert elke dispatch vóór uitvoering. Ook
een onbekende BEGIN/query/ROLLBACK blijft belast en behoudt de oorspronkelijke
fout. Close wordt nog geprobeerd als de close-begrotingscallback faalt.

## Bounds vóór collectie

De configuratie en reservering worden vóór connect gecontroleerd. De standaard
grenzen zijn één head, 256 rijen per childtable, vier subjects en 256 auditrijen.
Iedere query leest hoogstens één extra sentinelrij. Een sentinel betekent
**weigeren**, niet een stil ingekorte succesvolle inventaris.

Audittekstvelden hebben SQL-side byte- en ASCII-/waardeguards. Een te lange of
ongeldige waarde wordt NULL en daarna geweigerd; nooit stil afgekapt als geldig
bewijs. UUID/int/bool-kolommen blijven typed metadata. Het per-sample
metadata-envelope bedraagt conservatief **347.648 bytes**, inclusief sentinel-
rijen en overhead. Elk geschreven artifact heeft daarnaast een harde grens van
**524.288 bytes**. Kleinere geconfigureerde bytegrenzen die de gereserveerde
metadata niet kunnen dragen worden vóór collectie geweigerd.

| Eenheid | Per sample | Vier vaste slots |
|---|---:|---:|
| Expliciete SQL inclusief BEGIN/SHOW/ROLLBACK | 8 | **32** |
| Connectpogingen | 1 | 4 |
| Driver-closepogingen | 1 | 4 |
| Protocol/lifecycle-recordcalls, maximum | 20 | 80 |
| Artifactwrites, conservatief maximum | 5 | 20 |
| Readbacks, conservatief maximum | 7 | 28 |
| Artifactwrite-bytes, conservatief maximum | 2.621.440 | 10.485.760 |
| Readback-bytes, conservatief maximum | 3.670.016 | 14.680.064 |

Een normale sample schrijft intent, inventory, observation en result; een
failure-artifact verklaart de extra marge. Oude before/latest-originelen worden
opnieuw byte-exact gelezen vóór een volgende sample. De externe readbackprovider
moet dezelfde maximale leesgrens afdwingen; dit is geen onbeperkte file-reader.
Deze logische byte-/aanroepreserveringen zijn geen claim over fysieke filesystem-
of database-IO. Callbackproviders blijven zelf apart te begroten.

**Een geïndexeerd WHERE-predicaat plus LIMIT bewijst geen begrensde fysieke scan.**
De planner kan een andere toegang kiezen; dead tuples, TOAST, buffers, trigger-
belasting, interne SQL en WAL worden hiermee niet gemeten of begrensd. Er is
geen EXPLAIN of echte PG-query uitgevoerd. `provider_sql`, native connect/close-
kosten, interne SQL, volledige WAL en `full_bound` blijven `None`;
`complete_budget=False`. Main beheert de afzonderlijke gecombineerde begroting.

## Bewijs en concrete ontbrekende providers

De exacte bestaande cleanupscope bindt run/source/register, workspace, vier
actors en cleanup-request. Na de initiële vergelijking gebruikt de reader
uitsluitend zijn eigen kopie, zodat latere mutatie van caller-input geen andere
querykeys kan dispatchen.

Het transport controleert onder meer head-eigendom/route B, requestactor B,
subjectscope/synthetic-markering, duplicate PK's, request→revision-koppeling,
audit-run/workspace/actor/PK-hashes, oplopende audit-ID's en oorspronkelijke INSERT-
audit voor nog zichtbare app-PK's. Audit bevat ook de oorspronkelijke timestamp
als epochtekst. Bij volgende metingen moet de volledige eerdere metadatahistorie
ongewijzigd behouden blijven. Nieuwe workspace-after-writes moeten DELETEs met
de exacte cleanup-request zijn; appwrites tijdens de subjectfase worden geweigerd.

De auditcursor is het maximum van de **eigen workspace-audit**, geen globale
databasewatermark. Een oude cleanupquery die globaal `id > cursor` leest kan dus
onverwachte andere rijen aantreffen en gesloten stoppen. Exclusieve scope en
onafhankelijke terminalcontrole blijven nodig; de reader maskeert dat niet.

Verplichte geïnjecteerde callbacks:

| Callback | Contract |
|---|---|
| `verify_sources(scope, pins, query_hashes)` | Originele bron/schema/protocol/querybinding én concrete verbinding aan dezelfde toegelaten stack; externe manifest moet ook deze nieuwe module binden |
| `authorize(sample_binding, costs)` | Originele toestemming en volledige work/safety-reserve vóór IO; gedeeltelijke `costs()` is geen admission |
| `schema_seed(sample_binding)` | Origineel actueel schema-/seed-/dependencybewijs met gestopte producers en volledige relevante FK-scope |
| `terminal(sample_binding, events, lifecycle)` | Onafhankelijke serverterminal, onafhankelijke reader en nul onbekende dispatches, gekoppeld aan exact deze eventdigest |
| `attest(sample_binding, observation, schema_seed, terminal)` | Originele finale attestatie op exact deze observatiedigest; bij subjects-after ook originele subject-DELETE-writes |
| `verify_original(kind, proof)` | De onafhankelijke oorspronkelijke duurzame bewijsbron controleren, niet alleen de aangeleverde hash |
| `charge(unit, count)` / `record(event)` | Precharge en originele registratie; gemeenschappelijk runbudget zonder tellerreset |
| `save_new(name, bytes)` / `read_back(name)` | Exclusieve immutable opslag, digestretour, begrensde byte-exacte readback |

Providerbewijzen binden `scope_sha256`, phase, point, before-reference en unieke
reader-ID. Schema/seedbewijs moet `schema_verified`, `owned_seed_verified`,
`producers_stopped` en `dependency_scope_verified` bevestigen en vreemde
afhankelijkheden uitsluiten. M45 heeft **geen index op alle member/trainer/owner-
verwijzingen**. Daarom wordt hier geen actorbrede workspace-scan toegevoegd.
Een echte oorspronkelijke verifier voor die volledige inkomende FK-closure
ontbreekt nog; dit blijft een harde voorwaarde, geen conclusie uit vier rijen.

M45 heeft bovendien **geen subject-audittrigger**. De reader leest of verzint geen
subjectdelete-audit. Voor subjects-after moet de aparte originele observer vier
exacte DELETE-PK's, actor, cleanup-request, workspace en één xid leveren. Alleen
verdwenen subjectrijen zijn onvoldoende. Ontbrekend of verkeerd bewijs wordt
geweigerd; oorspronkelijke data worden niet door verwachte waarden vervangen.

Alle inventory/observation-bestanden blijven `OBSERVATIONS_ONLY` en
`complete=False`. Een resultaat krijgt pas `complete=True` nadat de originele
schema/seed-, terminal- en finale attestaties geverifieerd zijn. Dat resultaat
blijft `READY=False` en `full_wal=False`; de consumer en parent guard behouden hun
eigen voorwaarden. Als `attest` expliciet `None` retourneert, blijft alleen een
onvolledige observatie bewaard en stopt de collector. Ontbrekende callbacks
worden al bij constructie geweigerd.

Begrensde ontvangen projecties, inclusief een overflow-sentinel, worden als
inventory-originelen bewaard, ook als latere validatie/terminal faalt. Een driver
die zelfs de server-side row/bytegrens schendt levert geen aangenomen origineel;
de eerdere begrensde projecties en incomplete eventregistratie blijven zichtbaar.
Primaire fouten worden niet vervangen door rollback-, close-, terminal- of
failure-writerfouten. Geen onzeker resultaat wordt door een succesvolle latere
read alsnog naar succes gepromoveerd.

`failure.json` bewaart nu `primary_error` en maximaal acht `secondary_errors`,
ieder met `stage`, `error_type` en `error_class`. De stage komt uitsluitend uit
een vaste interne allowlist; bronverificatie, schema/seed, afzonderlijke SQL-
projecties, rollback, close, terminal, opslag en readback blijven onderscheidbaar.
Een exacte `MeasurementBlocked` met één stringargument mag uitsluitend zijn
code exporteren als deze hoogstens 96 tekens bevat en volledig voldoet aan
`^measurement_[a-z_]+$`. Anders is de categorie `provider_failure`. Klassen
komen uit een vaste allowlist, met `BaseException` als fallback; geen ruwe
exceptiontekst, provider-classnaam, driverbericht of pad wordt overgenomen.

Ook een fout bij herlezen van een eerder origineel krijgt een nieuwe incomplete
pogingreferentie, zonder nieuwe SQL. Primaire metadata wordt vóór cleanup
vastgelegd; een latere rollback-/close-/terminalfout overschrijft deze niet.
Als juist het opslaan of herlezen van het failure-artifact zelf faalt, kan dat
artifact niet als duurzaam bevestigd gelden. Die secundaire fout blijft aan
de oorspronkelijke exception gekoppeld; er volgt geen extra opslagretry.
De bestaande reserveringen en vijf-artifactmarge veranderen niet.

## Lokale verificatie en handoff

Eerdere run: **20 tests PASS**, 0,129 s. Definitieve gerichte run na de
foutmetadata-correctie: **25 tests PASS**, 0,243 s unittest-tijd, pinned Python
en uitsluitend lokale driver-/providerdoubles.

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_host_v1 -p test_dependency_measurement.py -v
```

De volledige wiringtest gebruikt de **ongewijzigde echte `DependencyCleanup`**,
deze callable reader en het **originele `protocol`**, met fake drivers. Beide
cleanupfasen doorlopen daarbij hun exacte bestaande queries: **32 reader-SQL +
12 writer-SQL**, vier reader- en twee writerverbindingen, alle gesloten. De vier
subjectwrites komen uit de aparte observerdouble van de writer, nooit uit
verdwenen rijen. Dit is contract-/bedradingbewijs, geen echte cleanup, PG, RLS,
Auth, admission of persistencebewijs.

Overige regressies: verkeerde actor/workspace, veranderde caller-scope,
truncatie/sentinels, duplicate PK's, ontbrekende seed-audit, verloren/gewijzigde
auditgeschiedenis, alle acht SQL-foutposities, onbekende BEGIN, exact read-only,
rollback/close/terminal/failure-recordproblemen, corrupte originals/readback,
readerhergebruik, parallelle reentry en ontbrekende/onjuiste subjectattestatie.
De vijf extra regressies controleren bron-/seed-/original-providerfouten vóór
SQL, veilige codes versus geheime meldingen/custom-classnamen, primaire SQL-
fout versus secundaire rollback/close/terminal, opslag versus readback/corruptie,
en een mislukte oude-original-readback zonder nieuwe SQL.

| Bestand | SHA-256 |
|---|---|
| dependency_measurement.py | `15c7bee33678e15b98972c3f0f780a49363e4e2ae7cc2bdb08c7d1c12f19c5c2` |
| test_dependency_measurement.py | `87454ea2f15777308c7c71f287dde152c570ac6540fde7b021c1295d5c5a9fd7` |

Geen echte DB/Auth/Docker/providerprocessen/netwerk/private probe, credentials,
migratie, runtime/frozen wijziging, commit/push of extra agent. Het gedeelde
register is uitsluitend door Main aangepast.
