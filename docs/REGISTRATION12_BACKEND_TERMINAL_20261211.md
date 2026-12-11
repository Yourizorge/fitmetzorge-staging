# Registratie12 — één onafhankelijke PG17-backendobservatie

11 december 2026. Werkbasis `d28eb064`, branch `product-parallel-next`.
Status: **uitvoerbaar opt-in transport; 25 lokale tests PASS; geen echte PG-run**.
Alleen `registration12_host_v1/backend_terminal.py`, `test_backend_terminal.py`
en dit rapport zijn in deze lane geschreven. Bestaande providers, frozen bronnen,
workflow, register, runtime en schema zijn ongewijzigd.

## Interface en exacte uitspraak

```python
observer = BackendTerminal(
    binding=binding, target=target, observer=observer_role,
    runtime={"protocol": original_protocol,
             "native_observation": original_native_observation},
    connect=fresh_direct_connection_provider, providers=providers,
)
result = observer.observe({"prebinding": original_prebinding,
                           "seal": original_seal,
                           "records": original_native_records})
```

Import en constructie doen geen provider-, filesystem-, credential- of netwerk-IO.
Iedere instantie verbruikt maximaal één poging, ook bij een fout. Parallelle
reentry, replay en automatische polling/retries ontbreken.

`binding` heeft exact `run_id`, `action_id`, `call_id` (canonieke UUIDs),
`source_sha256` en `register_sha256`. `call_id` is de oorspronkelijke native
Session-ID, niet een achteraf uit een PID verzonnen ID.

`target` heeft exact `system_identifier`, `postmaster_start_us`, `database`,
`database_oid`, `role`, `role_oid`, `pid`, `backend_start_us`. De tijden zijn
positieve decimale epoch-microsecondstrings. De rol is de oorspronkelijke
**login/sessionrol**, geen bewijs voor een latere SET ROLE, JWT-actor of RLS-rol.
Database/rolnamen zijn begrensde synthetische ASCII-identifiers.
`observer` heeft alleen de vooraf toegelaten `role` en `role_oid`.

Een positief resultaat betekent uitsluitend: **de oorspronkelijk gebonden
doelbackend was niet aanwezig in deze ene serveractiviteitsmeting**, via een
andere, verse backend op dezelfde oorspronkelijk gebonden server.
Het krijgt `status=TARGET_BACKEND_ABSENT`,
`target_backend_absent_at_sample=True` en `target_backend_terminal_verified=True`.
Die laatste vlag is uitsluitend deze beperkte doelbackend-uitspraak.

`complete`, `READY`, `full_terminal_verified`, `auth_complete`, `full_wal` en
`observer_backend_terminal_proven` blijven **False**. Server-COMMIT/ROLLBACK-
bevestiging blijft **None**. Geen bewijs voor het verdwijnen van OS-processen,
prepared transactions, workers, andere sessies of alle resources. Een onbekende
mutatie-uitkomst wordt nooit door afwezigheid van de backend opgehelderd.

## Oorspronkelijk bewijs vóór de query

De oorspronkelijke `native_observation.replay` en daardoor de bestaande
`selected_protocol_terminal.validate` worden werkelijk gebruikt. Eén exact
verwachte Session-ID, hashketen, bron/run/action, SQL-paren en cross-channelvolgorde
moeten kloppen. Connect/close moeten driver-returned zijn, er moet SQL zijn, en
geen dispatch mag onbevestigd zijn. Een onbekende query gevolgd door succesvolle
ROLLBACK/close blijft geweigerd. SQL na close wordt geweigerd.

De verplichte originelen zijn:

| Origineel | Exacte semantische binding |
|---|---|
| `prebinding` | `binding`, `target`, `observer`, `phase=BEFORE_TARGET_DISPATCH`, `direct_session=True`, `reference`; onafhankelijk vóór de eerste doel-SQL vastgelegd |
| `seal` | `binding`, `prebinding_reference`, `records_sha256`, `producer_quiescent=True`, `connection_reusable=False`, `reference`; de originele volledige native stream na close |
| `observer_connection` | `request_sha256`, `fresh=True`, `direct_session=True`, `same_server_endpoint=True`, `prior_sql_dispatches=0`, `reference`; concrete nieuwe handle en sample-ID |

De prebinding kan bijvoorbeeld door een onafhankelijke oorspronkelijke meting
na target-connect maar vóór zijn eerste dispatch worden vastgelegd. Deze module
voert die meting niet uit en begroot haar niet als gratis. Een retrospectief
gevonden PID, een application_name of alleen een zelfberekende hash voldoet niet.

Verplichte callbacks:

| Callback | Verantwoordelijkheid |
|---|---|
| `verify_sources(binding, pins, query_hashes, runtime)` | Originele bron/permissionbinding, authentieke gebruikte modules; ook deze nieuwe module opnemen in extern manifest |
| `authorize(binding, target, observer, costs)` | Volledige originele toestemming en work/rollback/close/artifactreserve vóór connect |
| `verify_original(kind, proof)` | De genoemde producer, volgorde en immutable originele bytes onafhankelijk controleren; geen zelfverklaard dict goedkeuren |
| `verify_connection(connection, request)` | De nieuwe handle authentiek aan dezelfde directe server/endpoint binden, inclusief toegelaten TLS/route, geen pooling of eerdere SQL/statistiekreads |
| `charge(unit, count)` | Precharge in gezamenlijk budget; geen credits op fouten |
| `record(event)` | Originele protocol-/lifecyclemetadata, zonder SQL-tekst/parameters |
| `save_new(name, bytes)`, `read_back(name)` | Exclusieve immutable opslag, digestretour en begrensde byte-exacte readback |

De request voor `verify_connection` bevat binding, target, observer en unieke
sample-ID. De resultaatproof daarvan moet zelf via `verify_original` worden
gecontroleerd. Pooling, routing naar een replica/clone of een andere instance is
geen geldige directe verbinding. Alleen cluster-ID is daarom onvoldoende.
De handle moet aantoonbaar `autocommit=True` hebben, zoals de bestaande
`Store.connect()`, zodat geen impliciete driver-BEGIN buiten het expliciete
protocol ontstaat. De queryprovider gebruikt dict-rows; bestaande handles worden
niet hergebruikt of geherconfigureerd.

## PG17-query en beperkingen

Er is één metadataquery tussen `BEGIN TRANSACTION READ ONLY`, exact
`SHOW transaction_read_only = on` en één `ROLLBACK`-poging. Zij gebruikt
`pg_stat_get_activity(exact_pid)` en `pg_stat_get_activity(pg_backend_pid())`,
nooit de NULL-PID/all-backendsvariant. Querytekst, application_name, clientadres,
credentials, SSL-details en willekeurige logtekst staan niet in de projectie.
De functie heeft in PG17 een concrete PID-variant; de gebruikte veldnamen zijn
ook gecontroleerd tegen de oorspronkelijke PG17-catalogus.
[PG17 statistiekfuncties](https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-STATS-FUNCS),
[PG17 oorspronkelijke catalogus](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/include/catalog/pg_proc.dat).

De sample controleert cluster-ID, postmaster-start, database/OID, login/effectieve
observerrol, target-loginrol, PG17-versie, primary-status, tracking en volledige
statistiekzichtbaarheid. Observer-PID moet verschillen; zijn start moet later
zijn dan die van de target. PG17 kan informatie over andere rollen verbergen;
deze adapter vereist daarom effectief `pg_read_all_stats`-gebruik en verleent
zelf geen rechten. Een verse transactie met deze query als eerste activity-read
vermijdt hergebruik van een oudere transactiesnapshot. De oorspronkelijke
fresh-handle-provider is hiervoor verplicht.
[PG17 zichtbaarheid en statistieksnapshots](https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-STATS-VIEWS),
[PG17 rolprivileges](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-INFO-ACCESS-TABLE).

Een nog bestaande PID blokkeert altijd, ook idle, aborted, disabled of onbekend.
Afwijkende backend-start/database/rol bij dezelfde PID is een identityconflict,
geen bewijs van succesvolle eerdere afsluiting. Gedeeltelijke NULL-metadata of
een afwezige PID met andere niet-NULL targetvelden wordt niet als afwezigheid
geaccepteerd. Clustercontrole gebruikt `pg_control_system().system_identifier`;
vereiste executeprivileges worden niet aangemaakt.
[PG17 control-datafuncties](https://www.postgresql.org/docs/17/functions-info.html#FUNCTIONS-CONTROLDATA).

Dit begrenst de expliciete aanvraag en geretourneerde metadata, **niet** de interne
fysieke scan, snapshotopbouw of cataloguskosten van PostgreSQL. Geen brede
beschermde-databasefingerprint, expliciete all-backendsquery, reset-, cancel- of
terminatefunctie wordt uitgevoerd.

## Kosten, afsluiting en foutbewijs

| Eenheid | Eén sample, maximum |
|---|---:|
| Expliciete SQL normaal/capaciteit | **4 / 4** |
| Work-SQL / afzonderlijke rollbackreserve | **3 / 1** |
| Connect- / driver-closepogingen | **1 / 1** |
| Protocol/lifecycle-recordcalls | **12** |
| Oorspronkelijke targetrecords | **260**: maximaal 128 SQL-paren + 4 lifecycle |
| Vooraf aangeleverde evidencebytes | **196.608** |
| Sample-rows / samplebytes | **2 / 4.096**; alleen exact 1 rij kan slagen |
| Artifactwrites / readbacks | **4 / 4** |
| Bytes per artifact | **262.144** |
| Schrijfbytes / readbackbytes | **1.048.576 / 1.048.576** |
| Sourcechecks / originalchecks / connectioncheck | **2 / 3 / 1** |

Iedere SQL-poging wordt vóór dispatch belast via het originele protocol.
Ook een onbekende BEGIN krijgt maximaal één ROLLBACK-poging. Close wordt
geprobeerd als de close-meter of startrecorder faalt. Driver `close()` return én
`connection.closed is True` zijn vereist, maar blijven alleen driverbewijs.
De observer roept niet opnieuw zichzelf aan om zijn eigen terminal te bewijzen.

Intent bewaart de originele geverifieerde targetstream en bindings. Observation
bewaart de begrensde sample en originele eigen events, ook wanneer een latere
controle faalt. Result en failure zijn gescheiden immutable artifacts. Een
readbackfout retourneert geen positief resultaat, ook als een resultbestand al
geschreven is. Alleen een geverifieerde return met exacte referentie is het
beperkte contract; een los gevonden resultbestand is onvoldoende.

Failure bewaart vaste stage, veilige foutcategorie/klasse en maximaal acht
secundaire fouten. Ruwe exceptiontekst en provider-classnamen worden niet
geëxporteerd. De eerste fout blijft dezelfde exception. Faalt ook de failure-
writer, dan blijft dat een secundaire fout zonder retry. Vóór autorisatie worden
geen artifacts geschreven; een bron-/autorisatiefout wordt rechtstreeks geweigerd.

Providerkosten, oorspronkelijke prebindingcollectie, native startup/close-SQL,
interne SQL, fysieke scanbound en volledige WAL blijven **onbekend** (`None`).
`complete_budget=False`; de vier SQL-calls zijn geen totale uitvoeringsbegroting.

**Er is geen afgedwongen connect-, statement- of wallclockdeadline in deze
adapter.** Een geblokkeerde driver/provider kan blijven wachten. Origineel
geautoriseerde, concrete connect-/statementdeadlines en begrensde close-,
record-, opslag-/readback- en verificatiecallbacks zijn verplichte externe
provider-/admissionvoorwaarden. `authorize` moet ontbreken daarvan weigeren;
een provider die alleen `True` teruggeeft vervult die voorwaarden niet. Deze
deadlineproviders en hun volledige kosten/reserveringen zijn momenteel **niet
geleverd of bewezen**. Er wordt geen willekeurig maximum bedacht of via extra
SET-statements ingevoerd. De korte runtijd van lokale doubles bewijst geen
begrensde echte uitvoeringsduur. De component blijft daarom ongepland totdat
Main deze brongebonden providers en grenzen afzonderlijk kan toelaten.

## Resterende concrete integratiegrens

1. `protocol`/`native_observation` binden Session-UUIDs en driver-events, maar
   leggen momenteel geen oorspronkelijke PID/backend-start/serverbinding vast.
   `endpoint_context` bindt cluster/database/rol, maar geen exacte targetbackend.
   Een originele vóór-dispatch bindingprovider ontbreekt dus nog.
2. De originale sealverifier en fresh/direct observer-handleverifier zijn
   verplichte geïnjecteerde providers, geen hier geproduceerde PASS-receipts.
3. `dependency_measurement.terminal(sample, sql_events, lifecycle_events)` heeft
   een andere input/lifecyclevorm en een andere BEGIN-variant dan de bestaande
   native validator. Deze nieuwe interface is **geen drop-in adapter** daarvoor.
   De echte originele stream/binding moet eerst beschikbaar worden gemaakt en
   expliciet gekoppeld; er worden geen ontbrekende events aangevuld.
4. De observer heeft zelf een nieuwe serverbackend. Zijn driverafsluiting is
   geregistreerd, maar zijn onafhankelijke serverterminal blijft open. Dat
   vereist een eindige aparte outer witness/cleanupstrategie; geen recursieve
   oneindige observerketen en geen volledige admissionclaim.

## Lokale verificatie en bronfreeze

Eerdere run: 24 tests PASS, 0,285 s. Definitieve run inclusief controle op
impliciete driver-BEGIN: **25 tests PASS**, 1,149 s unittest-tijd, pinned Python.
Alle verbindingen en
originele providerbewijzen zijn lokale doubles; echte oorspronkelijke protocol-
en native validators zijn uitgevoerd. Positieve fake-evidence is uitsluitend
testbedrading, geen originele PG-/serverreceipt.

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_host_v1 -p test_backend_terminal.py -v
```

Getest: echte oorspronkelijke eventketen, alle vier SQL-foutposities,
actief/idle/unknown, PID/startconflict, verkeerde cluster/database/rol, onvolledige
zichtbaarheid, pending/onbekende dispatch, SQL na close, hergebruikte observer,
achteraf/missende prebinding, quiesce/seal, primaire versus cleanupfouten,
driver-close zonder gesloten handle, opslag/readback, sourcewijziging,
caller-mutatie, geheime fouttekst en single-use/reentry.

| Bestand | SHA-256 |
|---|---|
| backend_terminal.py | `cfc66a636ea3c4a562e447488fbfc7c09f1d51d331b4748ac4cda1726fc08ee7` |
| test_backend_terminal.py | `ed613e16e0bb79076b353d86a36498ac337e480dff5c74594fe4070b3dd89535` |

Alleen openbare officiële documentatie is via web gelezen. Geen echte
PG/Auth/Docker/process/probe/privateCI/hosted/staging-netwerkaanvraag, credential-
read, bestaande bronwijziging, migratie, commit/push of extra agent.
