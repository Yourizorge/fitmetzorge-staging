# Registratie12-B dependencycleanup — 11 december 2026

Status: **LOCAL FAKE-CONNECTION TESTS PASS; REAL EXECUTION NOT ADMITTED**.
Werkbasis `aab31f9`, branch `product-parallel-next`. Alleen de nieuwe
`dependency_cleanup.py`, `test_dependency_cleanup.py` en dit rapport zijn in
deze lane geschreven. Consumer, guard, bootstrap, compositie, begroting,
migraties en oude kandidaten blijven ongewijzigd.

## Werkende adapter en oorspronkelijke bronnen

`DependencyCleanup(binding=..., workspace=..., actors=..., cleanup_request=...,
protocol=..., connect=..., providers=...)` is rechtstreeks aanroepbaar volgens
het bestaande consumercontract:

```python
proof = cleanup(ctx, workspace, allow_fixture_delete=True)
```

Import en constructie voeren geen provider- of filesystem-IO uit. Alle providers
zijn verplicht geïnjecteerd; er is geen standaarddriver, credentialdiscovery,
Auth-delete of nieuwe productworkflow. Eén instance accepteert één poging.
Parallelle toegang en herhaling na succes, fout of onbekende commit worden vóór
nieuwe provideraanroepen geweigerd. `save_new` moet daarnaast naamhergebruik over
instances/processen heen afwijzen; het in-memory slot is geen duurzame runlease.

De adapter gebruikt letterlijk bestaande querytemplates:

- `selected_integration_backend.py`: exacte parent-lock met fixture/member/owner.
- `selected_security.py`: transaction-local sessie/actor/requestbinding, de drie
  deletes met workspace-, fixture-run- en memberpredicaat, en audit vanaf de
  oorspronkelijke cursor met maximum 257 rijen.
- `registration_database.py`: subject-delete uitsluitend voor de expliciete
  UUID-array. Geen nieuwe brede delete en geen verwijdering van audit.
- `protocol.py`: originele transaction/rollback/close/secondary-errorsemantiek.

De oorspronkelijke M45-DDL bepaalt de PK's: workspace `[id]`, revision
`[workspace_id, version]`, request `[workspace_id, request_id]` en subject
`[user_id]`. De key-hashes volgen M45 `jsonb_build_array(...)::text`, inclusief
komma-spatie. De tests controleren de templates tegen de originele AST en de
zeven bronhashes, zonder die workflows te starten.

De oude `guarded_cleanup_candidate_v1/cleanup_fixture.py` is ook gelezen. Die
bewees één rij in `fmz_guard_probe.subjects`; hij is geen provider voor de echte
M45-workspaces of vier subjectrijen. Zijn positieve guardbewijs wordt niet
hergebruikt.

## Uitvoering en bewijsvoorwaarden

De scope bindt de bestaande consumerbinding, één workspace, vier verschillende
geregistreerde actor-UUIDs (`a`, `b`, `trainer`, `outsider`) en één cleanup-request.
De actuele contextclaims moeten exact bij die vier actors horen. Er worden geen
tokens of accountcredentials gelezen of bewaard.

Vóór de eerste mutatie moeten originele, onafhankelijk geverifieerde admission-
en seedbewijzen onder andere volledige budget-/cleanupdekking, hetzelfde
bootstrapleven, gestopte producers, exclusieve dependency-scope, exact M45 en een
gereed subject-write-observer bevestigen. Een `True` uit een testdouble is geen
origineel bewijs: de daadwerkelijke `verify_original`-provider moet de originele
duurzame bronnen controleren en de gepresenteerde metadata daaraan toetsen.

1. Onafhankelijke read-only before-meting: exacte eigendom/PK-inventaris,
   auditbaseline, geen vreemde afhankelijkheden, vier eigen subjectrijen.
2. Workspace-transactie: parent lock opnieuw controleren; auditcontext binden;
   requests, revisions en workspace verwijderen. RETURNING-aantallen moeten
   overeenkomen met before. De **volledige DELETE-PK-multiset**, actor, request,
   workspace en één xid moeten overeenkomen met de originele M45-audit.
   Deze delete-audit wordt vóór COMMIT onveranderbaar opgeslagen en teruggelezen.
3. Na sluiten: onafhankelijke after-meting én onafhankelijk server-terminalbewijs
   worden afzonderlijk geprobeerd, ook na fouten of UNKNOWN. Oude audit moet
   behouden zijn; de nieuwe audit moet exact overeenkomen met de writer-audit.
4. Alleen daarna: nieuwe before-meting, gelijk aan de vorige after voor rijen en
   auditgeschiedenis. Aparte subjecttransactie met auditcontext en de originele
   exact-UUID subject-delete. Opnieuw onafhankelijke after en terminal.
5. Pas na de volledige vergelijking en duurzame readback ontstaat het bestaande
   consumerbewijs met `owned_workspaces_absent`, `owned_subjects_absent`,
   `auth_fk_dependencies_absent` en de exacte `dependency_scope_sha256`.

Het consumerbewijs is niet zelf een globale admission of parent-delete-machtiging:
`READY=False`, `auth_cleanup_allowed=False`. De consumer moet nog zijn eigen
Auth/IO/WAL/terminal AFTER-paar voltooien. `GuardedBootstrap` moet vervolgens
vóór close en vóór iedere betrokken rol opnieuw originele actuele dependency-
afwezigheid verifiëren. De adapter levert geen kunstmatige guard-closure.

UNKNOWN COMMIT blijft de oorspronkelijke fout, ook als een latere meting lege
tabellen ziet. Er is geen mutatieretry of promotie naar succes. Ontbrekend bewijs
laat de parentgate gesloten. Fouten bij rollback, close, after, terminal en
foutregistratie vervangen de primaire fout niet. Driver-close blijft gescheiden
van onafhankelijk server-terminalbewijs.

## Providerinterface en concrete ontbrekende onderdelen

`providers` bevat exact deze callbacks:

| Callback | Verplichting |
|---|---|
| `verify_sources(scope, pins)` | Originele bronbytes én daadwerkelijke protocol/connection-handles binden aan dezelfde toegelaten stack; ook deze adapterbron opnemen in de externe manifestbinding |
| `admit(scope, costs)` | Originele toegestane actie, volledige reservering/deadlines, vier eigen seed-PK's, producerstop, exclusieve dependency-scope, exacte schema-/FK-closure en beschikbare subjectobserver |
| `measure(scope, phase, point, before_reference)` | Duurzaam oorspronkelijk read-only before/after-bewijs, telkens onafhankelijke reader-ID; exacte PK-lijsten, head-eigendom, auditcursor/-geschiedenis en nieuwe writes |
| `terminal(scope, phase, events, lifecycle)` | Onafhankelijke serverterminal gekoppeld aan de digest van exact deze SQL/lifecycle-events; geen onbekende dispatches als positief resultaat |
| `verify_original(kind, proof)` | De originele admission/measurement/terminalregistratie onafhankelijk controleren, inclusief scope, betekenis, actualiteit en eigen verbindingen; niet alleen de aangeleverde referentie hashen |
| `observer(event)` / `lifecycle_observer(event)` | Vooraf registreren/begroten en originelen behouden; één gemeenschappelijk runbudget, geen lokale reset |
| `save_new(name, bytes)` / `read_back(name)` | Exclusieve immutable opslag, digestretour en byte-exacte readback; geen overwrite of stil hergebruik |

Meetbewijzen gebruiken JSON-metadata: `scope_sha256`, `complete`, `reference`,
`phase`, `point`, `before_reference`, `reader_id`, `independent_connection`,
`transaction_read_only`, `server_terminal`, `schema_verified`,
`producers_stopped`, `owned_seed_verified`, `foreign_dependencies`, `head`,
`rows`, `audit_cursor` en `audit_history_sha256`. `rows` bevat de vier genoemde
tabellen als exacte PK-arrays. After bevat daarnaast
`retained_before_audit_sha256` en de volledige `writes`-multiset. Iedere write
bevat `workspace_id`, `request_id`, `table_name`, `operation`, `key_sha`,
`actor_sha` en `xid`.

**M45 heeft geen audittrigger op subjects.** De originele subject-delete heeft
ook geen RETURNING. Daarom zijn een verdwenen rij, driver-rowcount of alleen de
M45-audit onvoldoende. Deze adapter vereist vóór enige delete een aparte
originele subjectobserver; de subject-after moet zijn vier DELETE-PK's en xid
uit die observer bevatten (`subject_writes_origin=independent_original_observer`).
Deze daadwerkelijke observer en zijn inrichting/kosten worden hier niet
uitgevonden of geïnstalleerd. Ontbreekt hij, dan stopt de adapter vóór connect.

Ook nog niet geleverd: de volledige oorspronkelijke dependency-/FK-meting en
terminalprovider, de duurzame opslag-/budgetadapter en een originele provisioner
voor deze exacte vier-subjectscope. De oude `registration_database.run()` seedt
drie subjects (`a`, trainer, `b`), terwijl dit nieuwe contract expliciet alle vier
vereist. Er wordt dus geen ontbrekende outsider-rij verondersteld of gemaakt.
Een oude drie-subjectfixture, M46/outboxschema, onbekende inkomende FK of
onbewezen seedownership blijft geweigerd. De externe admission-/measurement-
provider moet de gehele relevante FK-closure controleren, niet alleen de hier
genoemde M45-tabellen.

## Bronafgeleide kosten en sluiting

| Writeronderdeel | Normale expliciete SQL | Componentreserve |
|---|---:|---:|
| Workspace: BEGIN, lock, bind, 3 deletes, audit, COMMIT | 8 | 9 |
| Subjects: BEGIN, bind, delete, COMMIT | 4 | 5 |
| Totaal | **12** | **14** |

De extra slot per component dekt de originele ROLLBACK-poging na een onzekere
BEGIN/COMMIT. Omdat een workspacefout de subjectfase stopt, is de grootste
expliciete writer-foutprefix **13**, niet een bewering dat beide foutmarges
achtereen uitgevoerd worden. Een gereserveerde/ongekende dispatch wordt niet
teruggegeven. Op het normale pad zijn er twee connectpogingen, twee driver-close-
pogingen, vier onafhankelijke meetaanroepen en twee terminalaanroepen. De adapter
zelf doet nul Auth-HTTP-aanvragen. Native lifecycle-events zijn geen SQL-nulclaim.

Alle provider-SQL, subjectobserver-installatie/verwijdering, native connect/close-
kosten, interne SQL/triggerbelasting, WAL en volledige bound blijven `None`.
`costs().complete_budget=False`: deze deelbegroting kan nooit zelf de originele
volledige admission vervangen. Er is geen claim van echte PG/RLS/persistence,
volledige Auth-cleanup, WAL-dekking of klaarstaande volgende private run.

## Lokale tests en bronhashes

**22 tests PASS**, 0,165 s unittest-tijd, pinned Python en uitsluitend fake
connections/providers. De tests voeren het originele `protocol.transaction()`
uit, zonder PG-driver, netwerk, containers of credentials.

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_host_v1 -p test_dependency_cleanup.py -v
```

Dekking: normale exacte delete-audit; bron-/admissionweigering vóór connect;
vreemde/ontbrekende/duplicate PK's; ownerwissel onder lock; gelijk aantal maar
verkeerde PK-audit; alle twaalf SQL-foutposities; verloren COMMIT-ack; ontbrekend
after/terminal/subject-writebewijs; foutende rollback/close/registratie met behoud
van primaire fout; immutable readback; reader-/writerhergebruik; scope-/fase-
binding; parallelle reentry; single-use zonder nieuwe provider-IO bij replay.

| Bestand | SHA-256 |
|---|---|
| dependency_cleanup.py | `4245498173e4efa0746fc7af5f131d78fa53c3c8677060c2bb3729ecc82ed46a` |
| test_dependency_cleanup.py | `286f0729a00169bb7f3ce95612879755ebab7de6810dc46d878f59e96a7ce74d` |

Geen echte PG/Auth/Docker/private-CI/hosted-uitvoering, dispatch, credentialread,
commit/push, wijziging van budget/compositie/masterplan of extra agent.
