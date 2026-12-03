# Concrete selected producer wiring — 3 december 2026

Read-only broninventaris vanaf product `48264a9`; uitsluitend dit document toegevoegd. Geen module geïmporteerd/uitgevoerd, geen test, browser, PG/Auth, container, CI, hosted verbinding of dispatch. De vierrollenbootstrap wordt afzonderlijk voorbereid; hieronder staat wat de huidige bronnen werkelijk aansluiten. Historische receipts worden niet tot nieuwe toelating gepromoveerd.

## Eerstvolgende bruikbare verticale keten

Bereid één **registration12-B**-handeling voor, met dezelfde vier vooraf geregistreerde rollen `a/b/trainer/outsider` in één wegwerpomgeving:

1. De nieuwe bootstrap levert exact `dsn/auth/admin/claims/tokens/accounts/playwright`, oorspronkelijke creatie-/sessie-referenties en cleanup-eigendom. Geen vijfde owner creëren en weglaten; geen accounts opnieuw maken na overdracht.
2. Gebruik de bestaande `LocalAuth`-loopbackroute, native PG met verify-full en CA, `RegistrationStore(dsn, auth, {workspace: b_uuid}, enabled=True, journey=False, observer=..., lifecycle_observer=...)` en `server.Application(store, [workspace], enabled=True, release_slice='registration12')`. `full_day21` blijft false.
3. Werkelijke HTTP-login van B, `register12` met de bestaande originele snapshot en onafhankelijke RIR/RPE, nameting/audit; nieuwe database-read en logout/login/read tonen dezelfde registratie. Herhaling van exact request_id/payload/expected_version geeft idempotente bevestiging zonder extra revisie. Trainer en outsider worden geweigerd voor deze workspace.
4. Eén injectiefout in de bestaande transactiestap, onafhankelijke nameting, geen gedeeltelijke registratie; cleanup van uitsluitend eigen fixture en accounts met blijvend deletebewijs en afgesloten producers.

Dit is een concreet voorbereidingsdoel, geen execution-GO of nieuwe budgettoekenning. Het huidige `selected_integration_runner.execute()` doorloopt alle 205 stappen; er bestaat geen veilige impliciete `steps()[:n]`-modus. Een kleine slice moet een expliciet brongebonden profiel/register krijgen of via de bestaande registration12-adapters samengesteld worden. Geen gates wegfilteren om een prefix uitvoerbaar te noemen. De volledige geselecteerde keten blijft apart gesloten.

De private owned-route blijft intern. Een worker in een ander netwerk krijgt niet stilzwijgend een ruimere LocalAuth-URL. Voor containeruitvoering moeten worker en Auth-client dezelfde toegelaten loopback-topologie gebruiken; het app-serveradres blijft eveneens 127.0.0.1. De bootstrap/topologiecontrole is Wegeners spoor. `registration_transport.Candidate.disposable()` is geen directe shortcut: die vereist nog drie identiteiten en de publieke staging-CI-repository; de gewone lokale RegistrationStore heeft die onjuiste brug niet nodig.

## Bestaande caller/callee-mapping

Paden zonder prefix hieronder staan onder `_offline/phase6e_server_v1/`. `E/` betekent `_offline/phase6e11/endchain_v1/`. Dit zijn concrete interfaces, geen nieuwe PASS-implementaties.

| Huidige caller → provider | Werkelijk bruikbare code | Ontbrekende aansluiting / betekenis |
|---|---|---|
| `LocalBackend.verify_gate(name, receipt)` → `Assembly.verify_original(name, receipt)` | `selected_context_adapter.Assembly`; `selected_security_witness.OriginalReplay(folder,index_ref,binding,expected_sources).verify_original(receipt)` | Originele bytevergelijking werkt; per gate ontbreekt een echte, brongebonden `semantic_verifier(receipt)`. Een hash of PASS-string is geen semantische producent. |
| `attach()` → `attach_budget(meter, ctx)` → exact True | `protocol.Session.execute()` en `LocalBackend.observe()` rekenen SQL vóór verzending; `observe_native()` behoudt precharge bij observerfout. | Externe verbinding/start/close, Auth, subprocess en observerkosten aan dezelfde meter koppelen. `E/auth_failure_tracked.ParentBudget.reserve(method,path)` rekent HTTP-eenheden, nadrukkelijk geen gemeten interne SQL. Geen dubbel tellen of interne SQL op nul zetten. |
| `perform(identity)` → `identity(ctx, admission)` | Contextidentiteiten/DSN zijn offline gevalideerd; echte `LocalAuth.verify(token)` en `Store.bind()` controleren gebruiker/sessie bij gebruik. | Echte metadataidentiteit van dezelfde PG/Auth-stack plus accounts/session/run/source controleren; `ctx`-velden alleen zijn geen serverbewijs. Provider mag geen bootstrap uitvoeren. |
| `snapshot()` → `io_before()` | `E/integral_io.QueryIO(query,on_failure=None)` heeft `start/sample/bind/checkpoint/close`; `OriginalReplay.native_io(case,before,after,intent)` leest bestaande originals. | Backend verwacht `complete`, `control_sha`, `reference`. QueryIO levert geen beschermd-datacontrolehash of volledig WAL-bewijs. Live metingen en beschermde scope moeten apart gebonden worden. Niet direct `complete=True` rondom delta zetten. |
| `prepare(step)` → `auth_before(step.id)` | `E/auth_failure_tracked.Registry` kan request-start/terminal/drain vastleggen; `E/auth_evidence.AuthEvidence.before(role,operation,action)` laat het oude vóórregistratiepatroon zien. | Nieuwe vierrollen/per-step producer nodig: registry-cursor, exact actor/run/step, verwachte writeset, bounded scoped Auth-metadata en auditcursor duurzaam bewaren. Eén stap kan meerdere `/user`- of loginrequests bevatten; step-ID is geen HTTP-request-ID. |
| `measure()` → `io_after(before.protection_reference)` | `E/integral_io.delta(before,after,expected,readonly)`; `E/auth_protocol.difference(before,after)`; originele replay hierboven. | Exacte registratie van queryfamilies, reset/eviction/monotoniciteit en oorspronkelijke samples. Volledige IO/WAL- en control-preservation-claims vereisen meer dan geregistreerde query-ID-delta. Achtergrond apart houden. |
| `measure()` → `auth_after(step.id, auth_before)` | Registry originele requestmetadata; `AuthEvidence.after(role,operation,before,result)` heeft bestaand duurzaam save-before-validation-patroon. | Nieuwe producer geeft pas bij echte dekking `{complete: True, unexpected_writes: 0, reference: ...}`. Verbind request, actor, xid en gehashte sleutel met INSERT/UPDATE/DELETE en onafhankelijke before/after; ontbrekende events of onbekende commit blijven dicht. Oude Contract/routeaantallen zijn niet toepasbaar op nieuwe password-login. |
| `measure()` → `protocol_terminal(step_events)` → exact True | `selected_protocol_terminal.validate(sql_events,lifecycle_events,expected_sessions=...)`; `NativeObservation.sql/lifecycle/finish`; `native_observation.read_original(...)`. | Observatie blijft OBSERVATIONS_ONLY. Driver-return bewijst geen servercommit, quiescence of database-absence. Nog nodig: onafhankelijke serverterminal- en connectioninventorybinding. Geen `return result['recorded_pairs_complete']` als volledige gate. |
| `perform(security)` → `security(ctx, composed, ids)` | `selected_security.Matrix(ctx,store,scope,gate,journal).run()` heeft echte Store/RLS-paden voor expiry/revoke/CAS/onbekende commit/scoped delete. | Niet rechtstreeks `Matrix(ctx, composed, ...)`: vereist exact RegistrationStore, journey=False, één dedicated binding, twee extra dedicated sessies, eigen bron-/fixture-/budgetscope en zeven nested gate-methoden. ComposedStore en zes gedeelde mounts voldoen niet. |
| `browser_checks()` → `browser_preflight(script,ctx)` / `browser_receipt(receipt)` | Werkelijke `selected_integration_browser.cjs`, maximaal 60s binnen resterend budget, exact account B, `app_writes=0`, `login_logout_requests=2`. | Verifieer exacte script/Node/Playwright/browserclosure, subprocessuitkomst en externe Auth-witness. Assembly valideert uitsluitend het lokale require-entrybestand. Geen vervanging door brede composed_browser of package21. |
| `perform(stop)` → `stop_producers()` | `LocalBackend.stop_http()`; Registry `close_and_drain()` kan echte producerseals leveren. | Stop HTTP, workerthreads, Authrequests en eigen native handles; bewijs echte drain/absence. Een lopende thread of onbekende dispatch is niet afwezig. Nog geen final fixturedelete bij incompleet meetpaar. |
| `perform(final)` → `finalize_owned_auth(ctx, run_id)` | `TrackedAuth.delete_owned(proof,subject,ledger,key)` / `E/auth_failure_parent_finalizer.finalize(...)` tonen seal + eigendom + before/after + delete-patroon. | Bestaande helpers zijn drie-rollen/oude-run/platformgebonden; nieuwe vierrollen-finalizer met exact dezelfde actorinventaris en geen retry nodig. Eindeindstand alleen bewijst de deletes niet. |
| `finish()` → `closeout(ctx, ids, run_id)` | `OriginalReplay.finish()` herleest originele bytes; backend `verify_sources()` en observerherstel bestaan. | Combineer echte workspace-/Auth-absence, protected control, producerstop, private readback, IO/WAL en bronnen; niet afleiden uit lege app-tabellen alleen. |
| `abort(..., allow_fixture_delete=...)` | Backend bewaart primaire exception, probeert stop en gate-abort afzonderlijk, herstelt eigen observer. Assembly houdt cleanup na fout/verval bereikbaar. | Provider sluit alleen eigen resources, bewaart onbekende toestand en registreert secundaire fout. Fixturedelete uitsluitend bij expliciete backendtoelating en oorspronkelijke ownership/evidence. |
| `prepare()` → `database_now()` | Echte adminhandle is aanwezig; bestaande SQL-klokvelden worden door Store gebruikt. | Eén vooraf begrote, gemeten metadatavraag naar dezelfde databaseklok; geen machineklok als serverbewijs. Resultaat aan sample/actie binden. |

## Kleinste nieuwe producent die nu onafhankelijk gebouwd kan worden

**Main: `selected_auth_evidence.py`; Wegener: bootstrap/lifecycle.** Geen overlap wanneer de witness nooit accounts creëert, tokens uitgeeft, containers start of een Auth-URL kiest.

De witness ontvangt een reeds gevalideerde vierrollen-inventaris, admitted SQL-dispatch/meter, originele registryreader, eventobserverreferentie, writesets, klok/deadline en immutable save. Bouw:

- Pure verificatie van exacte vier rollen/UUID's/run/source/step; geen prefix- of e-mailautoriteit.
- Echte begrensde read-only SQL voor de eigen Auth-records. Exporteer uitsluitend technische tellingen, gehashte rij-/sessiesleutels en relevante toestand; geen tokens, wachtwoorden, metadata-inhoud of requestbody. Houd connection/BEGIN/read-onlycontrole/query/ROLLBACK/close zichtbaar in het budget.
- `auth_before(step_id)` slaat meting, registrycursor en writesetbinding op vóór dispatch.
- `auth_after(step_id,before)` leest onafhankelijk na, vergelijkt request- én eventregistratie, bewaart originele nameting vóór verdict, detecteert missing/extra/duplicate/out-of-scope writes en behoudt primaire fout bij een tweede meetfout.
- Zonder brongebonden rij-eventobserver: alleen metadata-observatie beschikbaar, expliciet incomplete write/delete-dekking. Een vóór/na-stateverschil mag geen verzonnen auditrij produceren.
- Geen vaste oude GoTrue-aantallen overnemen. Vierrollen/password-login gebruiken een nieuw vooraf expliciet contract voor de werkelijk toegelaten requestpaden; kosten onbekend houden waar geen geldige bovengrens bestaat.

Bestaande `auth_metadata_v1/audit.py` bindt exact drie historische identiteiten/adressen, zeven Auth-tabellen en oude routes. `auth_metadata_v1/auth_contract.py` bindt GoTrue v2.196.0 en issue/verify/getUser/refresh/logout/revoked_denial, terwijl `ci_auth.py` v2.197.0/password-login gebruikt. Deze bronnen blijven ongewijzigd; alleen hun hash-key/xid/delete-linkage-principe is herbruikbaar. Een nieuwe lokale observer kan worden voorbereid, maar is niet aanwezig of geïnstalleerd door deze inventarisatie.

## Sessies, deletes en onbekende commit: echte compatibiliteitsgrenzen

`TrackedAuth` is geen subtype van `store.LocalAuth`; zowel Assembly als LocalBackend vereisen `isinstance(auth, LocalAuth)`. Bovendien beperken `bind_owner()`/`delete_owned()` de rollen tot a/trainer/b. Een wrapper die alleen dezelfde methoden aanbiedt, passeert de huidige echte typegrens niet. De nieuwe producent moet de bestaande LocalAuth-contracten behouden, de echte call-dispatch registreren en exact vier rollen beheren, zonder runtimecontrole weg te patchen.

De securitymatrix verlangt `scope.active_session/expired_session/revoked_session`, `ctx.security_claims` en passende securitytokens, plus één dedicated registration12-workspace. Assembly accepteert zulke extra top-level contextvelden nu niet. Een concrete `security(ctx,composed,ids)`-provider moet deze beperkte subscope uit eigen toegelaten producentreferenties samenstellen; niet op het laatste moment ongeobserveerde logins starten of bestaande gedeelde sessies intrekken. De matrix verwacht:

- `verify_security_admission(scope,ctx)`;
- `before_security(case,expected_writes,before_sha)`;
- `after_security(case,external_before,before_sha,expected_writes)`;
- `verify_original(receipt)`;
- `auth_logout_cost(scope, revoked_claims)`;
- `cancel_security_connections(connections,deadline=...)`;
- `security_closeout(scope, deadline=...)`.

`OriginalReplay.before_security/after_security/security_closeout` gooien bewust WitnessBlocked; ze zijn geen live implementaties. `Matrix.expected()` vormt de intent uit de geverifieerde eigen before-state zonder Auth-read vóór de externe witness. Behoud dit.

Bij commit_ack_lost is de oorspronkelijke commituitkomst onzeker totdat een onafhankelijke verbinding requestreceipt, revisie, statehash, audit-xid en eindtoestand heeft verzoend. Bij commit_not_sent mogen die writes niet bestaan. Alleen een rollback-return is geen bewijs dat een eerdere commit is teruggedraaid. De matrix bewaart deze verschillen en eventuele expiry-recovery; de nieuwe externe witness moet de ontbrekende terminaliteit leveren, niet de matrix vervangen.

`auth_zero.scope()` is eveneens drie-rollen/historische-registergebonden en `expression()` betrekt oude registratietabellen. Het is geen directe vierrollen-absence-query. Nieuwe cleanup controleert exact de eigen user/identity/session/refresh-/cascade-inventaris, eventdeletes en nul achtergebleven eigen resources; geen globale Auth-zero claim.

## Sourcebinding en native observatie: geen verborgen directe koppeling

Assembly bindt providerbestand, geladen code, run, register en autorisatie. LocalBackend berekent daarnaast zelfstandig `selected_integration_runner.source_manifest(root)`. Die entrylijst noemt de nieuwe contextadapter/providermap niet expliciet; de adaptertests patchen deze functie naar de eigen sources. Main moet de **zelfde volledige union** van runner-, adapter-, concrete provider- en dynamisch geladen witnessbronnen gebruiken en de echte manifestfunctie zonder patch vergelijken vóór uitvoering. release_train.TOOLING opnemen is niet op zichzelf bewijs dat deze andere manifestfunctie dezelfde source_sha maakt. Nieuwe handlers buiten de closure mogen niet zelfstandig PASS retourneren.

`NativeObservation(journal,run_id=...,action_id=...,source_sha256=...).sql/lifecycle` kan als opt-in observer worden aangesloten. De callbacks zijn werkelijk aanwezig in Store/RegistrationStore/MeasuredRegistration; SQL-precharge blijft eerst. Maar:

- Backend `observe_native()` stuurt app-native events naar de optionele recorder; admin `observe()` doet dit niet. Admin/extern startup-close mogen dus niet als opgenomen gelden.
- De optionele observer hangt aan de volledige backend; NativeObservation zelf is aan één action-ID gebonden. Nog nodig: een kleine expliciete action/session-router of bewust runbrede inventory met afzonderlijke actionrefs. Geen willekeurige stapbinding voor een verbinding die over meerdere stappen leeft.
- `protocol_terminal(events)` ontvangt alleen de SQL-events van die stap. Lifecycle-events, zelfstandig vastgestelde sessie-inventaris en onafhankelijke serverterminaliteit moeten uit de producent komen. `read_original()` bewijst originele bestanden, geen actieve producerautoriteit.
- OriginalReplay-index heeft maximaal 128 records. De tien admissionreceipts passen; 205 volledige actieparen passen niet als één onbeperkte index. Gebruik brongebonden begrensde indexen per actie/fase met originele referenties, niet een stille capaciteitsverhoging.
- QueryIO's EXPLAIN/bind/sample/checkpoint/close zijn echte commando's; een replay telt nul extra SQL maar de oorspronkelijke producer niet. Utility/startup/Auth/close-kosten en volledige WAL blijven afzonderlijke gaten.

## Gates vóór uitvoering versus uitkomsten ná uitvoering

De tien verplichte admissionnamen blijven `execution_authorization`, `clean47`, `empty_local_dry_run`, `private_evidence`, `bootstrap_auth_route`, `internal_sql_budget`, `io_wal`, `scoped_auth_witness`, `auth_cleanup`, `protected_control`. Assembly vereist originele same-run/source-receipts én hun echte semantische verifiers. De codes hiervoor staan niet in de test-Providers als bruikbare productieimplementatie: die zijn expliciete doubles.

Het bestaande API heeft een sequencinggrens: alle tien admissiongates moeten al geldig zijn vóór attach. Daarom kan een provider niet een nog toekomstige cleanup/WAL/terminaluitkomst invullen om zijn eigen uitvoering toe te laten. Leg concreet vast welke echte voorafgaande toelatingsbewijzen deze gates verifiëren en welke uitkomsten pas de afsluitreceipt vullen. Ontbrekend oorspronkelijk bewijs blijft dicht; een historische proef of bytegelijkheid levert geen nieuwe same-run uitkomst.

De afsluiting vereist exact `complete/source_unchanged/owned_workspaces_absent/owned_auth_absent/protected_control_preserved/producer_stopped/private_readback_verified/io_complete/wal_complete=True`, juiste source_sha en gehele nullen voor `own_temp_writes/writes_outside_allowlist/unknown_dispatches`. De read-only originele readers kunnen alleen hun eigen deel bewijzen. Geen van de 47 totale kostenposten wordt door deze mapping gesloten; onbekend blijft null. De 205 stappen en cap 2349 zijn niet gewijzigd.

## Direct uitvoerbare bouwvolgorde, zonder een proef te starten

1. Wegener voltooit exacte vierrollenbootstrap + loopback/LocalAuth-compatibele context + private ownership/lifecycle. Onafhankelijke read-only review volgt op bronvaste handoff.
2. Main bouwt de hierboven beschreven vierrollen Auth-metadata/writesetproducent. Begin met echte begrensde SQL en originele binding, geen lege receipts of automatische complete-velden.
3. Bind één gedeelde bronclosure en een exact registration12-B-sliceregister aan de nieuwe context; neem setup, login, readbacks, denial, replay, foutpad, observer, cleanup en sluiting allemaal op. HTTP-counts niet als interne SQL-bovengrens presenteren.
4. Sluit live protected-control, serverterminal, originele IO/WAL en eindafwezigheid aan. De bestaande readers/validators blijven bruikbaar; ontbrekende producenten blijven fail-closed.
5. Pas daarna kan Main een concrete eenmalige, begrote verticale uitvoeringsbeslissing voorleggen/gebruiken binnen bestaande toestemming. Dit document start geen poging, verandert geen grants en claimt geen integratie-PASS.
