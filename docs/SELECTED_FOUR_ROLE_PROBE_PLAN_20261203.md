# Volgende geselecteerde proef: vier echte rolidentiteiten en afsluiting

Status: **PREPARED_NOT_EXECUTED / NO_GO voor uitvoering**. Productbasis
`48264a9c7621220630d8b0d525c2c06cb4b5b7c5`. Main bouwt de afzonderlijke kandidaat
`_offline/phase6e11/four_role_probe_v1`; deze levering verandert die producer niet.
Geen CI, netwerk, PG/Auth, containers, Gitmutaties of private opslag uitgevoerd.
De gebruikte accountpoging47133974075 blijft verbruikt.

## Besluit over de kleinste scope

De gekozen **eerste fase** is exact vier nieuwe synthetische accounts:
`a`, `b`, `trainer`, `outsider`. Per account: vooraf afwezigheid; create;
login; echte `/user`-verificatie; afzonderlijke live-sessiewitness;
verse ownershipwitness vóór cleanup; global logout; sessies nul; exact-owned delete; users/sessions
nul. Eenmalige health hoort bij startup, niet als vervanging voor deze handelingen.
Er is geen vijfde owneraccount, relogin, refresh-tokenactie of verborgen retry.

Dit bewijst bij een latere geslaagde uitvoering account-/sessie-identiteiten,
**nog niet de app-RLS-rolrechten**. Die betekenis ontstaat pas door de volgende
Store-suffix. Geen appmigrations,205-stappenrun of clean47-claim in deze kandidaat.
Alle47 kostenposten sluiten is geen nieuwe voorwaarde voor dit afzonderlijke
component; zijn eigen scope, bevoegdheid, reserves en resterende blinde kosten
moeten wel vóór dispatch expliciet beoordeeld zijn.

De werkelijk nuttige vervolgsuffix staat apart als **CORE_UNJOINED**: twee eigen
A/B-workspaces, zes toegangsreads, twee preferences-writes, twee exacte
idempotency-replays en twee reads via verse Store-verbindingen. Dit is echte
corepersistentie zodra uitgevoerd, geen hernieuwde healthdemo. Main kiest deze
suffix nu niet voor de nieuwe accountkandidaat; er is geen impliciete GO voor.

## Uitvoerbaar offline contract voor de producer

Nieuwe bestanden in `_offline/phase6e_server_v1/`:

- `four_role_probe_plan.py`: `account_schedule()` geeft41 geordende intententries
  (21 Auth +20 metadata); `auth_register()` en `metadata_register()` geven de
  exacte entry-ID's, rollen en afsluitreserves. `register(metadata_driver='psql')`
  berekent het accountprofiel; `core=True` voegt uitsluitend de ongekoppelde
  Store-planning toe. Dit is geen executor of bevoegdheidstoken.
- `test_four_role_probe_plan.py`: gerichte bron-/tellingen-/reserve-/unknown-tests.

Voorbeeld vanaf productroot, uitsluitend lokale bestanden lezen:

```text
python -B _offline/phase6e_server_v1/four_role_probe_plan.py --root . --proof-root ../proof --metadata-driver psql
python -B -m unittest discover -s _offline/phase6e_server_v1 -p test_four_role_probe_plan.py -v
```

`--core` maakt een apart plan, geen uitvoering. Bronwijziging ten opzichte van de
15 vaste bytepins faalt. Deze15 reviewbronnen zijn **niet** de volledige
transitieve uitvoeringsmanifest. Main bindt de uiteindelijke producer, transport,
metadatareader, libraries, workflow en oorspronkelijke export aan zijn nieuwe
werkelijke source-/private commit; oude commits worden niet als nieuwe binding
hergebruikt. Alle oorspronkelijke bronnen blijven ongewijzigd.

### Producer-/metadata-aansluiting

Main bezit `selected_auth_metadata.py` en de producer. Reader-API:

```text
binding(registry, role, actor=None, session=None)
read(connect, registry, role, actor=None, session=None,
     observer=..., lifecycle_observer=...)
expected(result, 'absent'|'created'|'session_live'|'logged_out'|'deleted')
```

Registry is exact vier unieke `fmz-<32hex>@example.invalid`-adressen, vooraf
duurzaam vastgelegd. Actor/session zijn uitsluitend originele canonical UUID's
uit bevestigde responses en de bestaande LocalAuth-verificatie. Geen lookup
adopteert stilzwijgend een bestaand account. Alle twintig resultaten worden
gebonden aan rol/registry/actor/session, source/run en hun oorspronkelijke
SQL-/lifecycle-events. Alleen gesloten counts/booleans en hashes verlaten de reader.

Native `read()` gebruikt exact `BEGIN`, `SET TRANSACTION READ ONLY`,
`SHOW transaction_read_only`, scoped SELECT, `COMMIT`; status `on` wordt vóór de
scoped SELECT gevalideerd. Eén extra expliciete `ROLLBACK` is per transactie
gereserveerd. `connect` en `close` blijven afzonderlijke lifecycle-kosten.

Mains nieuwe psql-adapter hergebruikt het bestaande Unix-socketpad zonder nieuwe PG
loopbackpublicatie. Hij moet dezelfde query en parameterbinding behouden,
readonly vóór de metadatalezing controleren, resultaat exact valideren en
oorspronkelijke process exit/result bewaren. De concrete scriptvariant gebruikt
`ROLLBACK` als vijfde statement, niet COMMIT+mogelijk zesde ROLLBACK. Eén
psql-dispatch is **vijf** SQL-commando's bij succes. Met `ON_ERROR_STOP` kan een fout psql voortijdig beëindigen:
impliciete serverrollback is dan geen ontvangen expliciete ROLLBACK-receipt.
Een onzekere uitkomst blijft onzeker; geen reconnect/retry om haar groen te maken.
De nieuwe adapter moet afzonderlijk getest worden; de native readertests bewijzen
niet dat deze andere terminalvariant correct werkt.

Het bewezen transport accepteert nog één nonce-adres en vier routes. Main moet
zijn nieuwe, afzonderlijke variant vastleggen met de preregisterde vier adressen
en alleen `health/create/login/user/logout/delete`. `/user` gebruikt de werkelijke
bearer en bestaande LocalAuth-claimcontrole; logout is exact
`POST /logout?scope=global`, niet een willekeurige URL. De owned-network/container
inspectie vóór ieder connect, volledige resource-ID/labels/image/subnet en
kernelpeer vóór secrets blijven vereist. Geen proxy/DNS/redirect/algemene private-
IP-exceptie. Geen wijziging aan bestaande LocalAuth-URL-allowlist.

## Bronafgeleide aantallen en reserves

Onderstaande **voorgestelde nieuwe dispatchreservering** geldt alleen als de
nieuwe producer precies dit register implementeert. Het is geen verhoging van
het oude accountprobeplafond50 of van de latere2349-toelating. Bij extra
commandocalls moet Main opnieuw tellen vóór goedkeuring, niet een spareslot lenen.

| Eenheid | Normaal deel | Afsluiting vooraf apart | Totaal / beperking |
|---|---:|---:|---|
| Auth HTTP |13: health +4×create/login/user|8:4logout+4delete|21; geen relogin/retry |
| Owned route-inspects |26|16|42;2 per werkelijk Auth-connect |
| Metadata snapshots |8|12|20; before_create/live/before_cleanup/after_revoke/after_delete |
| Metadata expliciete SQL, psql |40|60|100; vijfde statement is ROLLBACK |
| Metadata met native COMMIT+rollbackreserve |48|72|120; niet de gekozen producerroute |
| Setup + IO-snapshots + finale aggregate SQL |15+2|2+1|20; interne Authmigratie uitgesloten |
| Expliciete SQL normaal / gereserveerd psql |57 /57|63 /63|120 /120; **geen intern SQL-totaal** |
| Docker basis zonder Auth-inspects/metadata |35|6|41; finale aggregate behouden |
| Metadata via psql in Docker |8|12|20 |
| Fysieke container/netwerkcleanup |0|24|afzonderlijk gereserveerd |
| Docker met psql-reader |69|58|127=103+24; metadata en psql niet dubbel tellen |
| Docker met native-reader |61|46|107; PG-route/driverkosten daarmee niet opgelost |
| psql bij psql-reader |11|15|26:setup1+IO4+metadata20+aggregate1; subset Docker |

De zes basis-afsluitcalls zijn finale aggregate1, `after_actions`1, Auth
identity/stop/identity3 en `after_auth_stop`1. Ze mogen niet verdwijnen uit de
closingreserve. Voor de psql-variant is de complete bronopdeling dus69 normaal
en58 closing. Main koos in de concrete kandidaat een globale werkcap128 plus
24 fysieke cleanup:152 harde Dockerpogingen. De bronketen gebruikt daarvan
maximaal103+24;25 rekenkundige restslots zijn geen nieuwe toegestane acties.
De oorspronkelijke50/24-guards moeten in een **nieuwe** kandidaat worden vervangen
door het gereviewde nieuwe register; historische code/receipts blijven intact.

Tijd/resourcecontract blijft voorlopig hetzelfde als de bewezen microstack:
300s werk +120s onafhankelijke afsluiting, job15min, één attempt,0 automatische
restarts,3 creates/maximaal2 gelijktijdige containers,1 intern netwerk,0 volumes.
PG1CPU/1536MiB/128PIDs/512MiB datatmpfs; Auth per container0,5CPU/512MiB/64PIDs.
PG readiness maximaal10, Auth maximaal40 passieve polls binnen één exec; geen
extra healthlus. Auth-socket maximaal5s absoluut, ownership-inspect maximaal3s.
Alle overige bestaande per-commanddeadlines blijven gebonden aan de resterende
fase. Vóór iedere dispatch wordt geboekt; fouten/lost replies boeken niet terug.

Deze grenzen begrenzen pogingen, **garanderen geen volledige afsluiting**:
8 Authcalls +16 inspecties kunnen hun nominale individuele deadlines gezamenlijk
tot88s gebruiken, nog vóór12 metadata-psqls. Main reserveert80s binnen300s voor
Authclosing, door nieuwe bootstrapacties vanaf220s te blokkeren; fysieke cleanup
krijgt daarna apart120s. Dit kan niet ieder slechtste-gevalpad volledig afmaken.
De absolute deadlines voorkomen uitloop, maar daemon-/runnerverlies blijft
INCOMPLETE. Geen deadlineverruiming of garantie op succesvolle worst-casecleanup.

Initdb, Authmigratie, alle `/user`-/logout-/delete-interne SQL, triggers,
backgroundwerk, driverstartup/close, shutdown en mislukte utility blijven
`null` als volledige bovengrens. De optelsom120 sluit deze niet; de alternatieve
native COMMIT-reader zou140 expliciete slots reserveren, evenmin volledige SQL.
Nieuwe native/registry/action-interne HTTP wordt niet stilzwijgend nul.

## Oorspronkelijk bewijs en foutafsluiting

Per normale stap: vooraf geladen/source-bound intent, charged dispatchordinal,
gesaneerde eindcategorie, werkelijke response-/process-return en metadatareader-
original. HTTP200/204 alleen bewijst geen DB-toestand. Per rol:

1. `absent`: geen exact geregistreerd emailaccount.
2. `live`: `/user` actor = token `sub`; token/session UUID klopt; exact één
   eigen sessie bestaat en is op dat moment live.
3. `before_cleanup`: vers exact email/actor-eigendom en huidige sessietoestand;
   onbekende creatie wordt hierdoor niet tot eigenaar gepromoveerd.
4. `after_revoke`: account bestaat, eigen sessies nul. Dit is geen claim dat alle
   ooit uitgegeven JWT's cryptografisch zijn ingetrokken.
5. `after_delete`: email/actor/sessies nul op dat meetmoment.

De huidige producer heeft geen afzonderlijke DB-meting direct na create.
Create-identiteit wordt eerst uit de oorspronkelijke response bevestigd; live
metadata bevestigt later de eigen account-/sessiekoppeling. Dit mag niet als
vijfde extra snapshot worden gerapporteerd.

Eerst app-/workerproducer stoppen en reap/exit bevestigen, daarna diens exacte
fixturecleanup indien die ooit is toegelaten, dan Authlogout/delete; Auth blijft
daarvoor beschikbaar. Daarna Auth-stop → originele after-stopbackendquery →
exacte eigen container/netwerkverwijdering → afwezigheid → export/readback.
In de gekozen accountfase is er geen appworker of appfixture te verzinnen.

Bij gedeeltelijke bootstrap sluit alleen de werkelijk geregistreerde en
bevestigde subset af; alle vier identities blijven in het intentregister staan.
Onbekende create/login/commit/delete krijgt geen autoretry en geen geclaimde
revocation. Een onbekende actor wordt niet uit een globale scan geadopteerd.
De fysieke vernietiging van uitsluitend deze nieuwe cluster blijft fallback,
maar is geen achteraf vervaardigde account-/sessiedeletiereceipt. Primary error
blijft behouden; opname-/close-/cleanupfouten zijn gesaneerde secundaire fouten.
Geen ontbrekende terminalreceipt als PASS interpreteren.

Bewijs blijft in private native artifacts met90dagenretentie en bestaande
hard-$0-afspraak. PublicGit/Pages uitsluitend code/gesaneerde samenvatting;
geen tokens, wachtwoorden, env, DSN, raw Authbody, querywaarden of raw logs.
Nieuwe exportomvang volgt uit de werkelijke producer; de oude8files/128KiB-per-
member/1MiB-export mag niet zonder bytecheck tot passend worden verklaard.
Nieuwe attempt/source/privatecommit/workflow/member/archivehashes worden pas na
werkelijke creatie ingevuld. Intentreadback gaat vóór stackcreatie; exportreadback
en anonieme weigering blijven afzonderlijke bewijzen.

## Stackpins en bewaarde observatie

Geen CLI-upgrade of canonical45/47-replay voor deze directe microstack:

- PostgreSQL17.6: `supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb`;
  config-ID `sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f`.
- GoTrue2.197.0: `supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b`;
  werkelijke image-ID opnieuw exact inspecteren, niet uit de registrydigest raden.
- Auth→PG verify-full/eigen CA blijft ongewijzigd. Runner→Auth blijft de
  gecontroleerde owned bridge, geen fictieve browser-TLS-claim.
- Later clean47 gebruikt de bestaande gepinde CLI2.117.0; deze kandidaat oefent
  die CLI-startupketen niet en sluit haar kosten dus niet.

Oude echte run47133974075:41 Dockerwerk,19 cleanup,4 Auth,6 psql/20 tekstslots,
29,765s. Alle vier Authstatussen200 en users/sessions0;41 omvat de onzekere eerste
readinessdispatch. Drie countervensters: calls615/58/1, Auth614/56/0,
pg_stat_wal1309053/64/8703bytes versus LSN1326304/8960/0bytes. Dit is waarneming,
geen lineair schaalbare vierrollenbovengrens. Bron:
`../proof/docs/PHASE6E11_ACCOUNT_PROBE_RESULT_20261203.md` en de bytegebonden
`../proof/_offline/phase6e11/account_observation_v1/retained-run-47133974075.json`
(SHA256 `35b8d5e0757aeaaecf86feff3ff0d93352ffe580e373e975e14c26db522a6875`).

WAL-toerekening blijft onvolledig vóór statistiekinstallatie, bij utility/fouten,
asynchronie/backgroundwerk en shutdown. De nieuwe accountmetingen zijn geen
vierde herhaling van de historische strikte-WALdiagnose of forceflush. Bestaande
strikte WAL-/tempgrenzen worden niet versoepeld; volledig WAL-bewijs blijftfalse.
Geen extra onafhankelijke wheel/OCI-attestatie als verzonnen nieuwe poort:
de reeds vereiste source/config/loaded-code/OCI-provenance blijft leidend.

## Wat de echte205-stappenketen en47kostenposten nog missen

De actuele `selected_integration_runner.steps()` telt205:177 actions,9 reads,
6 history,6 relogin en elk1 identity/fixtures/security/browser/stop/cleanup/final.
Registerhash: `fafeac21ccbc08ccdcef96d4e5160433f550a0c6cef2be40ca2d2ad481f64b29`.
Zijn tien vereiste gates blijven exact bestaan. Geen geselecteerde accountproef
geeft `clean47`, `internal_sql_budget`, `io_wal` of fullselectedPASS terug.

De47statussen hieronder zijn overgenomen uit de exact gebonden bewaarde import;
**alle47 `accepted_full_upper_bound=null`, `full_cost_post_closed=false`**.
`observation` betekent relevant oud bewijs, niet een opnieuw geboekte kostenpost.
Ook de historisch `bounded` meterregel sluit het volledige postbudget niet.

| # | Post-ID | Historische classificatie | Oude runrelevantie |
|---|---|---|---|
|1|`case.platform.install:platform_startup_implicit_SQL_and_process_inventory`|unknown|observation|
|2|`actual_join:exception:8695`|unknown|not_exercised|
|3|`actual_join:native:1407`|unknown|not_exercised|
|4|`actual_meter_requires_2352`|bounded|not_exercised|
|5|`auth.auth_start:managed_sql_bound`|unknown|observation|
|6|`auth.auth_stop:managed_stop_or_driver_close_sql`|unknown|observation|
|7|`auth.create.a_member:128_is_declared_reservation_not_managed_upper_bound`|unknown|observation|
|8|`auth.create.a_trainer:128_is_declared_reservation_not_managed_upper_bound`|unknown|observation|
|9|`auth.create.b_member:128_is_declared_reservation_not_managed_upper_bound`|unknown|observation|
|10|`auth.derived_cost_contract:effective_native_driver_and_OCI_startup_provenance`|unknown|not_exercised|
|11|`auth.engine.a:delete:128_delete_reservation_not_managed_upper_bound`|unknown|observation|
|12|`auth.engine.b:delete:128_delete_reservation_not_managed_upper_bound`|unknown|observation|
|13|`auth.engine.close:driver_close_SQL`|unknown|not_exercised|
|14|`auth.engine.connect:driver_implicit_SQL`|unknown|not_exercised|
|15|`auth.engine.trainer:delete:128_delete_reservation_not_managed_upper_bound`|unknown|observation|
|16|`auth.fixture_closeout:C_physical_suffix_actual_state_and_terminal_join`|unknown|not_exercised|
|17|`auth.fixture_closeout:fixture_connections_suspend_reconnect_and_fault_edges`|unknown|not_exercised|
|18|`auth.health:managed_sql_bound`|unknown|observation|
|19|`auth.observer_close:managed_stop_or_driver_close_sql`|unknown|not_exercised|
|20|`auth.observer_connect:driver_implicit_sql`|unknown|not_exercised|
|21|`auth.observer_reconnect:driver_implicit_SQL`|unknown|not_exercised|
|22|`auth.observer_suspend:driver_close_sql`|unknown|not_exercised|
|23|`auth.parent_cleanup:actual_parent_engine_and_shared_fixture_proof_prefix_join`|unknown|not_exercised|
|24|`auth.profile:profile_connections_suspend_reconnect_and_fault_edges`|unknown|not_exercised|
|25|`auth.scope:scope_connection_implicit_SQL`|unknown|not_exercised|
|26|`case.auth.context:child_normal_and_all_fault_suffixes`|unknown|not_exercised|
|27|`case.auth.context:conditional_cleanup_edges`|unknown|not_exercised|
|28|`case.bootstrap.clean47:canonical47_rebuild_CLI_protocol_observers_and_isolation`|unknown|not_exercised|
|29|`case.bootstrap.failure_closeout:fresh_connection_implicit_SQL`|unknown|not_exercised|
|30|`case.core:actual_prefix_recovery_and_managed_partition_join`|unknown|not_exercised|
|31|`case.core:actual_recovery_state_expansion`|unknown|not_exercised|
|32|`case.core:hosted_projection_requires_exact_caller_scope`|unknown|not_exercised|
|33|`case.quota_read:20_explicit_plus_unbound_connection`|unknown|not_exercised|
|34|`root:auth_closure`|unknown|not_exercised|
|35|`root:auth_create`|unknown|observation|
|36|`root:auth_start`|unknown|observation|
|37|`root:auth_stop`|unknown|observation|
|38|`root:auth_target`|unknown|not_exercised|
|39|`root:case_finally`|unknown|not_exercised|
|40|`root:clean47`|unknown|not_exercised|
|41|`root:cli_isolation`|unknown|not_exercised|
|42|`root:core_recovery`|unknown|not_exercised|
|43|`root:fixture_closure`|unknown|not_exercised|
|44|`root:fixture_tracking`|unknown|not_exercised|
|45|`root:platform_install`|unknown|observation|
|46|`root:quota_read`|unknown|not_exercised|
|47|`source_inventory:transitive_dynamic_import_and_subprocess_input_closure`|unknown|not_exercised|

Veertien volledige foutpaden blijven elk met onbekend totaal: pre_migration,
post_migration, mid_auth, controller, route_a, route_b, restore, lost_response,
duplicate, timeout, partial_fixture_cleanup, cleanup_failure, final_check_failure,
closure_failure. Deze proef loopt die matrix niet. Normaal2340+vereiste reserves2352
uit het eerdere meterpad past niet in2349; deze accountscope levert geen krediet
of fictieve vrijgave. Latere doelopdeling2338+11=2349 blijft ongewijzigd en onbewezen.

Ontbrekende upstreambron voor volledige kostenafleiding: exact GoTrue2.197.0
startup/migrate/API/logout/delete/driverpaden uit de gemapte bronrevision, PG17.6
initdb/entrypoint/shutdown uit het gepinde image, en voor later de CLI2.117.0
release-implementatie. Main kan zo nodig uitsluitend read-only ophalen vanaf
`https://github.com/supabase/auth/tree/v2.197.0`,
`https://github.com/supabase/cli/tree/v2.117.0` en de gepinde imageprovenance.
Deze URLs zijn verzoekpunten, niet hier opgehaalde of geverifieerde broninhoud.

## CORE_UNJOINED: volgende echte appkoppeling, geen huidige goedkeuring

De twaalf geselecteerde Store-calls kosten onder de expliciete bronvoorwaarden
normaal110 `Session.execute`-calls, plus één mogelijke rollback na het eerste
onverwachte foutpad, waarna werk stopt. Iedere call doet zelf een echte `/user`:
dus33 Auth totaal met accountbootstrap/cleanup, niet21 of25. Aanvullende schema-,
fixture-, direct-DB-witness-, protectedcontrol- en cleanupcommando's ontbreken nog
uit een complete begroting; nativeconnects/closes zijn geen nul.

Vereist: twee ongewijzigde appmigrations als afzonderlijk gedocumenteerde
component-installatie, niet canonical47; alle SQL/dependencies eerst expliciet
inventariseren. PG-loopbackverify-full/eigen CA/HBA voor Store moet echt werken
zonder diens guard te wijzigen. Vier subjects; A member=a/trainer=trainer/owner=a,
B member=b/trainer=null/owner=b. Outsider nooit als owner invullen: dat geeft
terecht leesrecht en zou de ontkenningstest ongeldig maken.

Voor preferences uitsluitend ontvangen initiëlebron0, bestaande taal/theme/units
actie `de/dark/imperial`, rev1, fysiekeplan/history ongewijzigd. De echte lokale
Node-domaincheck bevestigde op beide routes rev0→1, geen current notices/review;
de toekomstige producer moet dit opnieuw brongebonden controleren vóór de
13-SQL-writebegroting (geen outboxupdates) gebruikt wordt. Directe PG-snapshots
moeten exacthead/revision/receipt/writeset en onveranderde replay bewijzen; een
Store-return alleen is onvoldoende. Geen unknowncommit-retry als idempotencytest.

## Kleinste nog benodigde ownerbeslissing

Pas nadat Main de concrete nieuwe bytes, producerregister, tests, cleanup- en
private-readbackreview gereed heeft: **één nieuwe private vierrollen-accountpoging
op precies die manifest/workflow, met bovenstaande harde dispatch/tijd/reserves
en expliciet aanvaarde nog onbekende interne SQL/WAL-dekking als observatie**.
Geen toestemming voor core/205/hosted en geen wijziging van2349. Als de owner ook
voor dit component een bewezen volledig internSQLmaximum2349 verlangt, blijft
de kandidaat NO_GO zolang dat maximum onbekend is; een tijdslimiet is geen
vervangend SQL-bewijs. Geen dispatch vóór deze concrete beslissing, geen autoretry.

## Gerichte verificatie

Eerste registerversie:16/16 pure tests PASS,0skips,0,170s; tussenversie20/20PASS
na correctie van twee verwisselde testtellingen (14 foutpaden versus15 bronpins).
Deze eerdere cijfers zijn historisch, niet bewijs voor de producer-aangepaste
eindversie. Eindrun wordt hieronder ingevuld; geen brede suites of stackproeven.

Eindrun: **20/20 pure tests PASS,0failures/0errors/0skips,0,156s**; tooloutput
`8fa56d`. Daarna dezelfde echte offline CLI-preflight op15 bytepins:21 Auth,
20 metadata,120 expliciete SQL,69/58 Dockerbronopdeling, totaalSQLnull,READYfalse.
Geen subprocess met Docker/DB/Auth, geen uitvoeringsbewijs uit doubles.

Alleen drie nieuwe bestanden; vóórhash is voor elk `ABSENT`. Exacte codehashes:

| Nieuw bestand | SHA256 na tests |
|---|---|
| `_offline/phase6e_server_v1/four_role_probe_plan.py` | `debcf0946437fc7e89ed8a543f6c021fa49dc2e81cd2bac73917b5265949b206` |
| `_offline/phase6e_server_v1/test_four_role_probe_plan.py` | `ea931ce06eeeb69a43baef4c8dd920845fe343d64c1f4254272b4f85426660b1` |

Dit document is het derde bestand. Geen bestaande runtime-/frozen-/proofbron
door deze levering gewijzigd. Sourcefreeze betreft uitsluitend deze eigen
levering, niet Mains nog bewegende kandidaat. Eindstatus van de twee gemelde
bevindingen staat onderaan; hun oorspronkelijke beschrijving blijft bewaard.

### Expliciete kandidaatpin na Mains source-unioncorrectie

Mains wijziging in `selected_integration_runner.py` is onafhankelijk met Gitbasis
48264a9 vergeleken: alleen `source_manifest()` wijzigt in de AST. Toegevoegd zijn
contextadapter/Bootstrap/metadata/securitywitness met hun tests en de vaste
`selected_security_witness.MODULES`-bronclosure. Alle overige AST, tien gates en
de205 geordende stappen blijven gelijk; registerhash hierboven blijft exact.
Geen blinde repin of uitbreiding van uitvoeringsmachtiging.

- Oude raw runnerpin, behouden als `PRIOR_RUNNER_PIN`:
  `476464cc77a267b4e8cfc652ae16ae0170f46ed7901604accf4d3975fd71342e`.
- Nieuwe raw kandidaatpin:
  `c25cba325ccdf0116a59eecc2fe984b1bf8bae4bc7f72fcbcd60c87596f97ca6`.
- Historische eigen planner vóór die pinactualisatie:
  `d370a1874472a22cb4fbc7350313af74adfce439412b051d8b62d6fd03a2e779`.
- Nieuwe eigen planner staat in de hashtabel; testbestandbytes ongewijzigd.
- Gerichte eindcontrole na de actualisatie: **20/20 PASS,0skips,0,130s**,
  tooloutput `3b07f8`; onafhankelijke AST/registercontrole `7f5fcb`.

Main heeft de psql-bron eveneens aangepast naar `SHOW`→`\\gset`→`\\if` vóór
de scoped SELECT, met ROLLBACK als vijfde SQL-statement. Bronmatig blijft dit
vijf SQL-commando's; een werkelijke psql/PG-uitvoering is hier niet geclaimd.

### Onafhankelijke review concrete kandidaat — nog geen goedkeuring

Read-only review vond twee P2's, aan Main gemeld:

- `role_schema.event()` accepteert exact vijf velden, maar de werkelijke
  `selected_auth_bootstrap._invoke()` voegt bij SQL-events `evidence` toe.
  Zonder gesloten validatie van dat veld weigert export de normale SQL-resultaten
  en diagnostics.events. Geen algemene allow-extra-fields-oplossing.
- De220s-check gebeurt alleen in `Meter.before()`. Een nieuwe bootstrapdispatch
  die op219s start krijgt nog300s als absolute eindgrens en kan de beloofde80s
  closingreserve verkleinen. Bind de dispatch zelf aan220s; closing gebruikt300s.
  Dat garandeert nog steeds geen succesvolle afsluiting binnen80s.

Tussencontrole vóór de laatste deadlinecorrectie: Main had de eerste bevinding aangepast met
uitsluitend optioneel SQL-`evidence` en dezelfde gesloten `metadata()`-validator;
geen extra-vrijetekstvelden toegelaten. Gerichte exportregressie blijft door Main
te bevestigen. De220s-dispatchdeadline was bij deze controle nog niet aangepast.
De hardcoded entry/register/routeclaims moeten bovendien
tegen de uiteindelijke source-seal worden herbevestigd.

### Definitieve planfreeze na gerichte herreview

Beide gemelde P2's zijn **bronmatig gesloten** in de hieronder gelezen bytes:
optioneel `evidence` is uitsluitend voor SQL toegestaan en gaat door de gesloten
metadata-validator. Zowel de echte HTTP-transportdeadline als de Dockerdeadline
voor `before_create/create/login/verify/live` is nu uiterlijk `normal_end-80`;
cleanupstages behouden `normal_end`. De fysieke cleanupbank blijft apart.
Dit begrenst dispatches, niet gegarandeerde totale reap/cleanupvoltooiing; die
bestaande beperking en onbekende interne SQL/WAL blijven expliciet gelden.

| Read-only gecontroleerde kandidaatbron | SHA256 |
|---|---|
| `four_role_probe_v1/four_roles.py` | `002dc99a1bad2c91eebb28828a7a28d06992b91060add2f1c0a62aa16964bc7e` |
| `four_role_probe_v1/measure.py` | `31004771a24ea7d64548c2bf2818cd11f63d91995424bbbd269797ca7f10c8a7` |
| `four_role_probe_v1/role_schema.py` | `5ce3c78c7ee9d1a307120b4df33e0763e810292c3b4af49e2663e8ff519337dc` |

Mijn planner/testbron zijn na de20/20-eindrun niet gewijzigd; hun rawhashes in
de tabel blijven geldig. Alleen dit document is bijgewerkt. Geen suites,
stack of netwerk herhaald. Dit sluit mijn afgebakende bronreview, niet Mains
integrale kandidaatvalidatie, Agent4-review of de nieuwe ownerbeslissing.
**Plan en eigen testbron bevroren; READY=false, CORE_UNJOINED,2349 ongewijzigd.**
