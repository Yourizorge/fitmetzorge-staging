# Registratie12 — oorspronkelijke backendbinding vóór doel-SQL

11 december 2026. Werkbasis `d4cb890`, `product-parallel-next`.
Status: **concrete lokale aansluiting gebouwd; 21 tests PASS met doubles**.
Alleen `backend_binding.py`, `test_backend_binding.py` en dit rapport zijn nieuw.
Geen bestaande of frozen producent, protocol, terminalmodule of register gewijzigd.

## Gesloten aansluiting

De oorspronkelijke `protocol.transaction()` maakt zijn Session-UUID aan vóór
connect. De originele lifecycle-callback ontvangt die UUID bij connect-start
en opnieuw bij connect-completed, vóór de eerste `Session.execute('BEGIN')`.
Dat is de gebruikte hook: geen nieuw verzonnen call-ID en geen capture achteraf.

```python
binding = BackendBinding(
    binding=run_action_source_register,
    expected=original_server_database_login_identity,
    observer=admitted_observer_role,
    runtime={"protocol": original_protocol,
             "native_observation": original_native_observation},
    connect_target=admitted_target_factory,
    connect_observer=admitted_fresh_observer_factory,
    providers=providers,
    max_target_sql=32,
    operation="read",  # kies de oorspronkelijke native operation
)
value = binding.run(work)  # work krijgt de echte oorspronkelijke Session
terminal_input = binding.terminal_input()
```

`binding` heeft `run_id`, `action_id`, `source_sha256`, `register_sha256`.
`expected` heeft `system_identifier`, `postmaster_start_us`, `database`,
`database_oid`, `role`, `role_oid`, uit de vooraf toegelaten oorspronkelijke
server/endpointbron. `observer` heeft `role` en `role_oid`.
De adapter voegt uitsluitend de daadwerkelijk waargenomen Session-UUID, PID en
backend-start toe. `operation` moet in de bestaande native operationlijst staan;
de gekozen waarde wordt behouden in de originele events en intentkosten.

De concrete volgorde is:

1. Authentieke bron-/workcallbackbinding en oorspronkelijke volledige admission
   verifiëren; immutable intent opslaan en byte-exact teruglezen.
2. De originele transaction maakt de call-ID; de originele factory levert de
   doelhandle. De wrapper leest alleen `PGconn.backend_pid`, `db` en `user`.
3. Via een aparte verse read-only observer de **bestaande exacte**
   `BackendTerminal.SAMPLE` uitvoeren voor deze PID. De doelbackend moet nog
   idle en zichtbaar zijn. Cluster, postmaster-start, database/OID, loginrol/OID,
   backend-start en onafhankelijke observeridentiteit worden gecontroleerd.
4. Observer ROLLBACK/close proberen, capture-originelen en prebinding immutable
   opslaan/readback. Pas daarna mag de originele doel-`BEGIN` plaatsvinden.
5. De echte `NativeObservation` schrijft alle oorspronkelijke targetevents.
   Na originele driver-close worden die originelen herlezen, de bronnen opnieuw
   gecontroleerd en de seal op de exacte oorspronkelijke recorddigest opgeslagen.

`PGconn.backend_pid` verwijst naar de serverbackend die de verbinding afhandelt;
de PID is op zichzelf geen cluster- of endpointbewijs. De andere metadata komt
uit de onafhankelijke query. De module leest geen password, conninfo, token of
ruwe driverfouttekst.
[PG17 libpq-status](https://www.postgresql.org/docs/17/libpq-status.html#LIBPQ-PQBACKENDPID),
[Psycopg PGconn.backend_pid](https://www.psycopg.org/psycopg3/docs/api/pq.html#psycopg.pq.PGconn.backend_pid).

De metadataquery blijft PID-gerichte activiteit, zonder querytekst, brede
databasefingerprint, cancel/terminate of privilegegrant.
[PG17 statistiekfuncties](https://www.postgresql.org/docs/17/monitoring-stats.html#MONITORING-STATS-FUNCS).
De gepinde originele terminal-shapevalidator wordt hergebruikt; er is geen
tweede, lossere definitie van geldige metadata.

## Echte prebinding/seal-provider voor BackendTerminal

`terminal_input()` levert `{binding, target, observer, evidence}` met de bestaande
`BackendTerminal`-shapes. `verify_original(kind, proof)` accepteert uitsluitend
de door deze instantie zelf oorspronkelijk opgebouwde prebinding en seal.
Per soort is één verificatie toegestaan. Zij vergelijkt de exacte proof en
herleest alle eigen immutable originelen; veranderde bytes blijven een fout.
Een mislukte verificatie kan niet opnieuw worden geprobeerd.

Bij de terminalprovider worden alleen `prebinding` en `seal` naar deze callback
gerouteerd. `observer_connection` blijft een afzonderlijke authentieke provider
voor de latere terminalverbinding. Er wordt geen willekeurig proof-dict, hash
of andere proofsoort goedgekeurd.

De oorspronkelijke driver-/eventketen bepaalt de seal. Ontbrekende events,
onbekende SQL, een tainted observer of een niet gesloten doelhandle leveren geen
seal. Een geplande Python-fout buiten SQL blijft dezelfde oorspronkelijke
exception, ook als een bekende ROLLBACK en driver-close wel beperkt terminal-
bewijs bruikbaar maken. Dat wordt nooit als geslaagde oorspronkelijke actie
geretourneerd. Een late SQL-poging na close, ook vanaf een andere thread, wordt
vóór driverdispatch geweigerd en maakt de provider ongeldig.

`producer_quiescent=True` in deze seal betreft alleen deze afgesloten,
exclusieve originele protocolaanroep. Het is geen bewijs dat een HTTP-host,
andere worker, alle consumers of de volledige bootstrap zijn gestopt.

## Verplichte externe authenticiteit en deadlines

Alle callbacks zijn expliciet geïnjecteerd; import/constructie start geen IO.

| Callback | Vereiste verantwoordelijkheid |
|---|---|
| `verify_sources(base, pins, runtime, work)` | Authentieke bronbinding van modules én workcallback; externe manifest bindt ook deze nieuwe module en factories |
| `admit(base, expected, observer, costs)` | Originele run-/endpointtoestemming en volledige reserve leveren |
| `verify_admission(receipt)` | Originele admissionbytes/producer/autoriteit verifiëren, niet alleen callerfields |
| `verify_handle(kind, handle, receipt)` | De exacte concrete target-/observerhandle aan dezelfde toegelaten directe server/endpoint koppelen, inclusief TLS, nieuwheid en exclusief gebruik |
| `charge(unit, count)` | Gedeelde precharge, geen terugbetaling bij onbekende uitkomsten |
| `record(event)` | Oorspronkelijke metadata van de aparte capture-observer bewaren |
| `save_new(name, bytes)`, `read_back(name)` | Exclusieve immutable opslag plus begrensde byte-exacte teruglezing |

De admissionreceipt bevat de exacte basisbinding, `endpoint_reference`,
`reference`, `direct_endpoint=True`, `exclusive_target=True`,
`complete_reservation=True` en positieve oorspronkelijke bounds voor
`connect_timeout_ms`, `statement_timeout_ms`, `close_timeout_ms`, `io_timeout_ms`.
Ontbrekende bounds blokkeren vóór connect. Die velden zijn **geen zelfverkregen
timeoutbewijs**: de authentieke providers moeten ze daadwerkelijk afdwingen.
De wrapper implementeert geen timeoutthreads, kill/cancel of pollingretry.

Directheid/exclusiviteit omvat: geen pooler, geen vooraf gebruikte verbinding,
geen parallelle raw-handle-SQL, geen onbeheerde workthreads of alternatieve
dispatch buiten het originele Session-protocol. De wrapper controleert PID en
PGconn-objectidentiteit vóór iedere doel-dispatch; gewijzigde/reset handles
blokkeren. Beide verbindingen moeten `autocommit=True` gebruiken. De bestaande
`Store.connect()` heeft al autocommit, dict-rows, connect-/statement-/locktimeout;
dit is broninformatie, geen bewijs dat een willekeurige geïnjecteerde handle die
configuratie werkelijk gebruikt. Closure-/artifact-/providerdeadlines blijven
een afzonderlijke oorspronkelijke admissionvoorwaarde.

## Expliciete kosten en reserveringen

Laat `N=max_target_sql`, met 3 ≤ N ≤ 128; standaard 32. Dit is een lokaal
afgedwongen capaciteit, geen gekozen uitvoeringsbudget of nieuwe toestemming.

| Eenheid | Deze wrapper |
|---|---:|
| Nieuwe prebinding-SQL normaal/capaciteit | **4 / 4** |
| Prebinding work / rollbackreserve | **3 / 1** |
| Oorspronkelijke target-SQL normaal | **onbekend**, afhankelijk van brongebonden work |
| Target-SQL-capaciteit / rollbackreserve daarbinnen | **N / 1** |
| Gecombineerde expliciete capaciteit | **4 + N** |
| Target connect/close | **1 / 1** |
| Extra capture-observer connect/close | **1 / 1** |
| Capture-observer recordcalls | maximaal **12** |
| Target-native records | maximaal **2N + 4** |
| Artifactwrites | maximaal **2N + 10** |
| Readbacks inclusief twee terminalverificaties | maximaal **4 × (2N + 10)** |
| Bytes per artifact | maximaal **262.144** |
| Sourcechecks / handlechecks | maximaal **3 / 2** |
| Latere terminal-afwezigheidsquery | **niet uitgevoerd door deze wrapper** |

Schrijf-/readbackbyte-reserves zijn bovenstaande aanroepmaxima maal 262.144.
Standaard N=32 betekent capaciteit 36 expliciete SQL, 74 artifactwrites en
296 readbacks; dit zijn conservatieve plafonds, geen uitgevoerde aantallen.
De latere bestaande `BackendTerminal` voegt zijn eigen 4 SQL en één eigen
connect/close toe. De oorspronkelijke target-SQL mag bij integratie niet nogmaals
als nieuwe SQL bovenop een bestaand targetregister worden opgeteld.

De prebinding heeft BEGIN READ ONLY, exact SHOW, één metadataquery en één
ROLLBACK-poging. Van N targetslots blijft één gereserveerd voor ROLLBACK, ook
wanneer een COMMIT-dispatch onbekend wordt. Een geweigerde dispatch bereikt de
driver niet; werkelijk begonnen/onbekende dispatches blijven belast. Nooit
credits voor latere cleanup. Capaciteit kan niet door objecthergebruik resetten.

Providerkosten, interne/native SQL, fysieke scanbound en volledige WAL blijven
`None`. Een complete wallclockbound blijft eveneens `None`; lokale doubles
bewijzen geen echte deadline. `complete_budget=False` blijft gelden.

## Wat nog niet gesloten is

- De ontbrekende call-ID-hook is nu concreet aangesloten op het oorspronkelijke
  protocol. Er wordt geen metadata na afsluiting teruggeprojecteerd naar vóór SQL.
- Een echte oorspronkelijke endpoint-/admissionverifier en fresh/exclusive
  handleprovider blijven nodig. Deze lane installeert geen provider voor een
  echte database en maakt geen nieuwe execution-authority.
- De bestaande app/consumer/Store-transacties worden niet automatisch omgeleid.
  Main moet de gekozen brongebonden aanroep expliciet via deze wrapper laten
  verlopen en kosten/reserves aansluiten. Frozen producenten zijn ongewijzigd.
- `dependency_measurement` heeft zijn eigen lifecycle-/BEGIN-variant; die wordt
  hier niet stil geconverteerd. Alleen de echte oorspronkelijke native stream
  uit deze aanroep kan worden verzegeld.
- Zowel de capture-observer als de latere terminalobserver hebben zelf slechts
  driver-closebewijs. Er is geen observerrecursie, server-COMMIT/ROLLBACKbewijs,
  volledige resourceafwezigheid, Auth/WAL-bewijs of volledige admission.

## Lokale tests en bronfreeze

**21 tests PASS**, 0,217 s unittest-tijd, pinned Python; alleen lokale doubles.
De ketentest gebruikt werkelijk de ongewijzigde `protocol.transaction`,
`NativeObservation` en `BackendTerminal`. De positieve kleine test telt
**4 capture + 3 target + 4 terminal = 11 SQL**, uitsluitend driverdoubles.
Er worden geen vooraf verzonnen prebinding/seal-dicts aan de terminaltest gevoerd:
de nieuwe wrapper produceert en verifieert ze via zijn echte callbacks.

Negatieven dekken verkeerde/missende PID/rol/cluster, ontbrekende directheid/
deadlines/admission, bronwijziging, alle capture-SQL-foutposities, onbekende
targetquery, behouden oorspronkelijke fout bij rollback/closefouten,
prebinding-readback vóór SQL, gewijzigde originele bytes, call/source-mismatch,
PID-reset, budget-/rollbackreserve, post-close/cross-thread dispatch, hergebruik,
operationbinding en verboden credentialaccessors.

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_host_v1 -p test_backend_binding.py -v
```

| Bestand | SHA-256 |
|---|---|
| backend_binding.py | `d5d3c6dabbdfdd31053e02d7c334adfed3fd4a36ee20c4a52b02b51d60b01a37` |
| test_backend_binding.py | `731be41859627a318aa8176c472c1a37e0747b996732221f5626df76a48e73a3` |

Geen echte PG/Auth/Docker/privateCI/hosted/staging-netwerkaanvraag, credential-
read, bestaande bronwijziging, commit/push of extra agent. Alleen officiële
openbare PG17/Psycopg-documentatie is geraadpleegd.

## Hoofdthread-integratie

Het actuele opt-in register bindt de nieuwe bron en noemt capturekosten
afzonderlijk als ongeplande kosten. Het aantal targets blijft onbekend;
de target-workquery's tellen uitsluitend bij hun oorspronkelijke actie.
De samengestelde selectie heeft 236 PASS: 214 eerdere hosttests, de 21 nieuwe
bindingtests en één nieuwe registertest. Zie
`REGISTRATION12_BINDING_RECEIPT_20261211.json`. De bovenstaande zelfstandige
agentuitkomst blijft historisch herkenbaar; geen echte backend-PASS toegevoegd.
