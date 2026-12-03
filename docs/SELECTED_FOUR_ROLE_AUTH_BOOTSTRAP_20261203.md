# Exact vierrollen-bootstrap — uitvoerbare offline voorbereiding

Nieuwe bron: `_offline/phase6e_server_v1/selected_auth_bootstrap.py` en gerichte tests. Geen wijziging aan ci_auth, Store, protocol, Assembly, 205 selected stappen, inventories, gepinde images, historische kandidaten of receipts. Deze code is geen nieuwe uitvoeringsmachtiging.

## Callable interface

`Bootstrap(binding, transport=..., evidence=..., meter=..., save=..., authorize=..., service_token=..., accounts=None, clock=time.time)`.

- binding bevat exact run_id, source_commit en source_sha256.
- `transport(method, path, token=None, data=None)` retourneert één gedecodeerd object na een bevestigde 2xx-response. De transportprovider moet vóór elke aanvraag de actuele exact-owned target/peer controleren en grootte/tijd begrenzen. Geen retry, redirect, generieke URL of install. Geen defaulttransport meegeleverd.
- `evidence(stage, registry=..., role=..., actor=None, session=None)` retourneert exact de nieuwe Main-reader `selected_auth_metadata.read`. Alleen hashes, aantallen en booleans; geen rijen, e-mails, tokens of SQL-parameters. Stage is before_create, live, before_cleanup, after_revoke of after_delete. De producer controleert scopehash en QUERY-hash en bewaart de gevalideerde metadata in de oorspronkelijke resultreceipt.
- `meter.before(slot, domain)` reserveert de volledige registerrij vóór de provider. Het registreert geen terugbetaling bij fouten of een onzekere uitkomst. De eigenlijke provider moet dispatches en terminaliteit daarnaast meten; deze reservering is geen meting.
- `save(name, metadata)` bewaart create-only gesloten metadata. De eerste reservation moet duurzaam zijn vóór create. Latere recorderfouten blokkeren een volgende normale actie, maar geen reeds gereserveerde exact-owned cleanup. Primaire fouten en gesloten secundaire metadata blijven behouden.
- `authorize(binding, register)` moet echte oorspronkelijke externe toelating controleren. Alleen exact True wordt geaccepteerd. De module levert geen positieve verifier; een willekeurige lambda is uitsluitend een testdouble, geen uitvoeringspoort.
- `with probe.managed(): ...` roept start en vervolgens eenmaal close aan. Expliciete `start()`/`close()` kan ook. Een herhaalde start wordt geweigerd; close herhaalt geen remote handeling.

Import vereist uitsluitend stdlib plus Main's selected_auth_metadata en bestaande protocol. Geen psycopg/store/import of verbinding nodig voor de private producer. Alleen de expliciet aangeroepen productbrug importeert Store/LocalAuth.

## Volgorde, eigendom en fouten

Vaste volgorde a, b, trainer, outsider. Iedere rol heeft een unieke synthetische fmz-UUID@example.invalid en nieuw tijdelijk wachtwoord. Vooraf wordt de exacte e-mail als afwezig bewezen. Daarna eenmaal create, login, GET /user, vervolgens exact actor/session/live-databasebewijs. Subject, sessie, rol authenticated en verval worden gecontroleerd; dezelfde actor/sessie voor twee rollen wordt geweigerd.

De stdlib-verifier volgt de bestaande LocalAuth.verify-criteria (werkelijke /user-subject, JWT-sub/session_id/role/exp) en voegt een strikte bounded decoder toe. Dit is geen zelfstandige JWT-handtekeningverificatie: die afhankelijkheid ligt bij de werkelijke Auth-/user-response. Een paritytest gebruikt de ongewijzigde LocalAuth.verify. De database-reader controleert vervolgens de exacte auth.sessions/user/not_after-relatie.

Eigendom wordt direct na de geldige create-response in privégeheugen vastgelegd, vóór de resultaatcheckpoint/login. Een onbekende create blijft pending: **geen adoptie of delete op alleen e-mail**. Bekende andere rollen worden nog afzonderlijk gesloten. Een onbekende login/logout kan nog serverwerk hebben lopen; die actor wordt niet verder gemuteerd. De ouder behoudt dan de verantwoordelijkheid voor de exact-owned wegwerpstack en terminalbewijs.

Cleanup controleert actor én e-mail opnieuw, doet hoogstens eenmaal global logout, leest sessieafwezigheid, doet hoogstens eenmaal delete en leest afwezigheid opnieuw. Een logout-ACK met resterende sessies blijft INCOMPLETE, ook wanneer de latere eigen delete slaagt. Bij verlopen tokens wordt geen logout met dat token verzonden; de exact-owned delete plus nameting kan nog wel plaatsvinden, zonder logout-/JWT-revocatieclaim.

Een onzekere delete wordt nooit herhaald. De nameting kan users/sessions-afwezigheid bevestigen terwijl de oorspronkelijke transportuitkomst onzeker blijft. Dit bewijst niet dat alle Auth-tabellen, achtergrondwerk of JWT's verdwenen/ongeldig zijn. Het resultaat houdt jwt_revocation_proven en all_auth_objects_absent op false. Alleen de applicatiecontrole op de werkelijk ontbrekende sessie kan die sessie voor Store-toegang weigeren.

Geen service/admin-token in de context, repr, diagnostics of receipts. De aparte context voor de backend bevat wel de bestaande private Session-handle en tijdelijk benodigde accounttokens/wachtwoorden; die context mag nooit worden gepubliceerd of geserialiseerd. De producer exporteert uitsluitend gesloten observaties.

## Expliciet register, niet de volledige stackbegroting

| Pad | Auth-aanvragen maximaal | Metadata-aanroepen | Expliciete SQL bij normale reader-return | SQL-reservering |
|---|---:|---:|---:|---:|
| Vierrollen-bootstrap | 12 | 8 | 40 | 48 |
| Vierrollen-cleanup | 8 | 12 | 60 | 72 |
| Gecombineerde producer | 20 | 20 | 100 | 120 |

De bestaande Main-reader doet BEGIN, SET READ ONLY, SHOW, SELECT, COMMIT: vijf commando's. Een onzekere COMMIT kan één ROLLBACK toevoegen: zes gereserveerd per callback. Een source-bound psql-variant met BEGIN/SET/SHOW/SELECT/ROLLBACK moet haar eigen vijf werkelijke slots en falende prefix eveneens bewijzen; deze producer neemt die niet automatisch als native Session-bewijs over.

`register()` bevat alle 40 afzonderlijke slots plus 40 fout-stopgrenzen met toegestane prefixes en conservatieve cleanupreserveringen. Bootstrapfouten openen geen volgende rol. Cleanupfouten verhinderen niet de overige bekende eigen rollen. De envelopes zijn veilige reserveringen, **geen minimale kosten of waarnemingen**. Normaal zijn maximaal 83 recorderaanroepen voorzien (reservation, twee per slot, complete en close); parent moet aggregatie/export apart begrenzen.

De outer healthaanvraag, stack/migratie/setup, route-inspects, Docker/psql-processen, transportterminaliteit, native connect/close, interne Auth-SQL, application-callvolume en volledige WAL zijn niet in deze producergetallen inbegrepen. Zij staan expliciet UNKNOWN/None waar de producer ze niet kan begrenzen. Geen nieuwe totale 2349-toelating, geen sluiting van de 47 posten. Main's nieuwe private kandidaat moet alle outer kosten afzonderlijk én in het totaal opnemen.

## Bestaand bewijs en resterende productbrug

Read-only herkomst: sibling proof/account_probe_v1, daadwerkelijke run 47133974075 op bron e246deb82ae1234d7d35cd750980afa6cd97dec6; oorspronkelijke poging verbruikt. Bewezen patronen: exact-owned requesttarget/peer, eenmalige create/login/delete, numerieke afterproof en primaire foutbewaring. Deze oude proef bewees geen vier rollen, volledige JWT-/sessierevocatie, 205 appstappen of volledige WAL.

Behouden oorspronkelijke SHA256:

- account_transport.py: `4ec2dfbb602636eb53aa9d0f31ba944815ba97fa051af6008c124a21f8fb37ee`
- measure.py: `9fce95b56194565d6486bece078979edac1bb9ab0380beb43f23b12d51c84456`
- accountproefrapport: `5cb984902b6390396557ccac616731765c701d81b3519aa27feed7dfcb7845b0`.

De vijf-/drierollen-factory ci_auth.environment wordt niet gebruikt en owner wordt niet weggefilterd. `context(base, verify_route=...)` kan na deze nieuwe vierrollen-producent de vereiste private maps leveren. Base is exact dsn/admin/auth/playwright. Store valideert de bestaande lokale TLS-DSN, en een echte externe routeverifier moet aantonen dat de bestaande loopback-LocalAuth hetzelfde toegelaten Auth bereikt. De directe owned-networkroute is geen loopbackalias en wordt hier niet als zodanig toegelaten. Bij een geëxporteerde context is bevestigde quiescence verplicht vóór destructive cleanup.

Daarna blijven Assembly's echte semantische providers, originele run/source-gates, alle kosten, IO/WAL en terminalbewijs vereist. De huidige private vierrollencomponent mag dus start/close van deze producer beproeven zonder te claimen dat context/Assembly of de 205 selected stappen zijn uitgevoerd.

## Tests en overdracht

`python -B -m unittest test_selected_auth_bootstrap -v` vanuit `_offline/phase6e_server_v1`. Alleen protocol/transport/PG-doubles; geen browser, netwerk, stack, CI of echte accounts. Testdata is expliciet SYNTHETIC. De tests controleren normale flow, alle 20 bootstrap- en 20 cleanupstopposities, onbekende create/login/logout/delete, verkeerde identiteit/sessie/verval, scoped ownership, onzekere COMMIT plus ROLLBACK, recorderfouten en primaire/secondary-preservatie.

Eerste selectie 25/25 PASS in 3.125s; definitieve receipt na aanvulling van de machineleesbare foutprefixen staat onder `supabase/.temp/selected-auth-bootstrap-20261203/r2/`. De receipt bindt exacte bronnen vóór/na en bepaalt het uiteindelijke testresultaat. Alleen FAKE_CONTRACT_PASS, READY=false. Main beheert sourcecatalogs, samenstelling van één begrensd voorstel en eventuele afzonderlijke uitvoeringsgoedkeuring/installatie/dispatch.
