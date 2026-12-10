# Registratie12-B: uitvoerbaar gedeeltelijk phase/command-register â€” 10 december 2026

Status: **LOCAL SOURCE/DI PASS; EXECUTION ADMISSION BLOCKED**.
Werkbasis `4d73e9f`, branch `product-parallel-next`. Alleen de twee nieuwe
registerbestanden en dit rapport zijn in deze lane geschreven. Geen wijziging
aan consumer, bootstrap, guard, hostcomponenten, oude kandidaten of app/runtime.

## Interface en gesloten deel

`registration12_host_v1/execution_register.py` biedt:

- `build(root)`, met `root` de map `phase6e_server_v1`: leest 16 gepinde lokale
  bronnen, controleert exacte bytes en hergebruikt de oorspronkelijke pure
  `selected_auth_bootstrap.register()` en `auth_budget.build()`-functies.
  Alleen die functies en hun letterlijke constanten worden uit de AST geladen;
  geen bootstrap/provider-module wordt geÃ¯mporteerd of gestart.
- `require_admission(register)`: faalt voor dit onvolledige register altijd.
  Een gewijzigde dictionary met `READY=True`, een oud plafond of zelf ingevulde
  reserves verleent geen toelating.
- `CommandLedger(register, run_id=...)`: Ã©Ã©n gedeeld, thread-safe **in-memory
  DI-register**. `before(slot, scope=..., unit=..., count=1)` registreert vooraf;
  `finish(number, outcome=..., actual=...)` legt RETURNED, UNKNOWN, PARTIAL of
  NOT_DISPATCHED vast. `stop()` sluit gewoon werk, `snapshot()` levert metadata.
  Onzekere dispatch, een gedeeltelijk uitgevoerde batch en zelfs een vooraf
  gereserveerde maar niet gedispatchte batch blijven volledig belast. Een gemeten
  overschrijding wordt zichtbaar bijgeteld en stopt het gewone werk.

Het register heeft **93 commandoblokken**, **336 afzonderlijke componentgebonden
capaciteits-/foutprefixen** en **22 expliciet onbekende providerscopes**.
HTTP en SQL zijn afzonderlijke projecties: de lijst pretendeert geen verzonnen
totaalvolgorde van geneste HTTP- en SQL-events. De consumer blijft eigenaar van
fasevolgorde en bewijscontroles; de guard blijft eigenaar van parent-cleanup.

Niet alleen de aangeleverde digest wordt gecontroleerd: de volledige inhoud
moet exact overeenkomen met een onafhankelijk opnieuw opgebouwd canoniek
register uit de lokaal gepinde bronnen. Zelfconsistent herhashen van hogere
kostenlimieten, aangepaste eenheden of werk dat als cleanup wordt gelabeld faalt.

## Expliciete kosten per fase

Onderstaande getallen zijn uitsluitend bronafgeleide **expliciete** paden.
`â€”` betekent geen dispatch in deze getelde component, geen nulclaim voor de hele
fase. Iedere gemeten fase heeft daarnaast witnesses met nog onbekende kosten.
Ook inrichting, stop, volledige cleanup en interne serverkosten vallen buiten
de getallen. De tweede SQL-kolom is een conservatieve componentcapaciteit voor
het bestaande protocol, geen volledig uitvoeringsplafond of nieuwe toestemming.

| Fase | Auth HTTP | SQL normaal | SQL componentcapaciteit |
|---|---:|---:|---:|
| Vierrollen-bootstrap | 12 | 40 | 48 |
| fixture: alleen onafhankelijke controle, niet seed | â€” | 4 | 4 |
| http_start | â€” | â€” | â€” |
| login_b | 4 | 8 | 9 |
| read_original | 1 | 8 | 9 |
| register | 2 | 28 | 30 |
| read_registered | 1 | 8 | 9 |
| logout_b | 1 | â€” | â€” |
| logged_out_denial | â€” | â€” | â€” |
| relogin_b | 4 | 8 | 9 |
| read_relogin | 1 | 8 | 9 |
| same_id_replay | 2 | 24 | 26 |
| read_replay | 1 | 8 | 9 |
| trainer_denial | 4 | 8 | 8 |
| outsider_denial | 4 | 8 | 8 |
| rollback_after_receipt | 2 | 27 | 28 |
| read_rollback | 1 | 8 | 9 |
| logout_final | 1 | â€” | â€” |
| Volledige vierrollen parent-Auth-cleanup | 8 | 60 | 72 |

De consumer blijft exact **29 Auth HTTP** en **155 expliciete SQL-dispatches**
op het normale pad: tien reads Ã— 8, write/replay/geplande rollback 12/8/11 en elf
samples Ã— 4. De applicatie-SQL-componentcapaciteit is 123 tegenover 111 normaal;
samples blijven afzonderlijk 44. `protocol.transaction()` kan na een onzekere
BEGIN/COMMIT nog Ã©Ã©n ROLLBACK dispatchen. De geplande rollback en de sampler
bevatten die ROLLBACK al. De oorspronkelijke metadatareader heeft 5 normale
commando's en capaciteit 6 per slot.

Samengenomen geven de bekende onderdelen **49 Auth HTTP** en **255 expliciete
SQL-dispatches normaal**, met **287 SQL-componentcapaciteit**. Auth en SQL worden
nooit opgeteld als Ã©Ã©n eenheid. Deze deelcapaciteiten mogen niet de onbekende
kosten vervangen. Een bootstrap-healthcall of andere endpointcontrole is niet
stiekem toegevoegd als een bekende nul; de provider ontbreekt nog.

## Stop, cleanup en onbekende providers

De oorspronkelijke bootstrap-reserve blijft apart beschikbaar: vÃ³Ã³r gewoon werk
8 parent-cleanup Auth-aanvragen en 72 expliciete metadata-SQL-capaciteit. Het
verbruik van cleanup verhoogt de totale belasting en vermindert uitsluitend die
eigen beschikbare componentcapaciteit; het geeft nooit eerder werk terug.
Onzekere rollen geven geen eigendom of delete-recht. Het bestaande originele
bootstrapregister met zijn foutprefixen is als provenance opgenomen, inclusief
zijn eigen `complete_budget=False`; zijn historische hosted grens wordt niet
geadopteerd als nieuwe uitvoeringsgrens.

**Volledige stopreserve, volledige cleanupreserve en volledige bound zijn op
ieder commandopunt `None`.** Dit geldt ook vÃ³Ã³r context-export en vÃ³Ã³r de eerste
mutatie. De bekende componentreserve is geen complete reserve.

Nog concreet nodig:

| Onderdeel | Ontbrekende provider/bound |
|---|---|
| Inrichting | Eigen stackstart en foutstop, clean47/dry-run manifest, exacte subject/workspace/revision-seed, observerinstallatie en controls |
| Endpoints | Echte LocalAuth-loopback identiteits-/routecontrole; eigen PG-loopbackcertificaat/CA met verify-full; metadata-inspectie alleen volstaat niet |
| Admission | Originele bron-/identiteits-/gatebewijzen en exacte kosten van hun verificatie |
| Per gemeten fase | `auth_before/after`, `io_before/after`, `protocol_terminal`; 17 gewone fases plus workspace-cleanup. Aanroepen tellen is geen SQL- of WAL-bewijs |
| Veilig stoppen | Eigen HTTP Ã©n native producers, ook bij pre-context-fouten; server-terminalbewijs onafhankelijk van driver.close |
| Dependencycleanup | Exact eigen workspace Ã©n subjects/FK-afhankelijkheden; originele before/after, writeset en behoud van audit |
| Guard | Normaal close + vier rolchecks, met originele verse verifier. Vijf guardchecks betekent niet vijf SQL-statements |
| Sluiting | Eigen observer/control-herstel, native stackstop, afwezigheidsbewijs en failure-reserve |
| Evidence/meter | Duurzame originele intent/result-writer en readback; Ã©Ã©n rungebonden meter met observeradapters, zonder per-objectreset of dubbel tellen van batch plus geneste SQL |
| Onbewijsbare belasting | Auth-interne SQL, triggers/audit/overige impliciete SQL, volledige WAL/IO, native connect/close en volledige work-/safety-deadlines |

Dockercommando's, expliciete SQL, interne server-SQL, Auth HTTP, native operaties,
evidence-IO, WAL-bytes en seconden hebben verschillende eenheden. Geen onbekende
waarde is ingevuld met nul, de oude 21 Auth, 300+120 seconden, 128+24 Docker of een
ander historisch proefplafond.

Het DI-ledger is nog geen duurzame transport-/protocoladapter. Een transactie kan
vooraf als volledige batch inclusief rollbackmarge gereserveerd worden; daarbij
mogen de geneste observer-events niet nogmaals als nieuwe kosten geboekt worden.
Een latere adapter voor individuele dispatches moet de afzonderlijke veiligheids-
ROLLBACK en terminalchecks aantoonbaar aansluiten. Die adapter wordt hier niet
gefingeerd. De testboekhouding verleent geen toestemming voor een echte rollback,
delete of stop. Bestaande consumer-/guardvoorwaarden blijven verplicht.

De nieuwe registerdigest is bovendien **niet** de bestaande consumer
`binding.register_sha256`: die consumer verwacht nog exact `sha(profile())`.
Een toekomstige volledige admission-provider moet beide afzonderlijk binden;
dit rapport wijzigt geen consumerbinding om een budget klaar te verklaren.

## Lokale verificatie en bronbinding

Definitieve gerichte run: **15 tests PASS**, 7,948 s unittest-tijd, met pinned
Python en `-B`. Command vanuit product:

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_host_v1 -p test_execution_register.py -v
```

Betekenisvolle dekking: normale projectie, alle 336 componentprefixen, stops in
alle 17 consumerfases met behoud van eerdere kosten, partial/unknown/zero-dispatch
zonder refund, onafhankelijke cleanup, unit-/scopescheiding, overschrijdingen,
parallelle charges, dubbele completions, kopie-isolatie, bronwijziging en
herhashte registervervalsing. De originele AST-geÃ«xtraheerde Store/protocolcode
doorloopt 39 dispatch-foutpunten via een fake driver, inclusief onzekere COMMIT
en foutende ROLLBACK; de oorspronkelijke primaire fout en connection-close
blijven behouden. Import/build worden onder verboden netwerk-/procesproviders
gecontroleerd en laden geen bootstrap/app-provider.

Eerdere ontwikkelruns faalden gesloten bij gewijzigde Main-compositiebytes en
een ontbrekende UNKNOWN-constante in de beperkte AST-loader. Die loader is
hersteld; bovenstaande run is op de definitieve gepinde compositie. Geen eerdere
ontwikkelrun wordt als definitief resultaat opgevoerd. De volledige hostsuite
blijft Main's afzonderlijke eindrun.

| Bron | SHA-256 |
|---|---|
| execution_register.py | `5711a2c96d1b74c5337d7611fab0f296d6b42230c5f632f445773d119139f1a9` |
| test_execution_register.py | `2895a39d0fbaccac918ae60ba99728b8b7919af1e221a4f103f37a02da514760` |
| Main composition.py, alleen gelezen/gepind | `8c8d4e26e9bcd0a8be33b61504644c8630ad776562108f1966d86c0d3b740c87` |
| Canonieke registerinhoud | `722e1af91a14e4797b2a4887850a94e57728f51f1b0a0e134742413ff19764a0` |

Onafhankelijke read-only review van de compositie vóór de afsluitende
opmaakcorrectie (`c9a165cb11c413117851116b238e871758e49c1761c3680a64acf79f5891aaa5`)
en haar 18 testgevallen: geen
nieuwe concrete P1/P2 gevonden in de bekeken wiring. Originele witnesses worden
doorgegeven, lokale HTTP-close blijft onafhankelijk, primaire fasefouten worden
vÃ³Ã³r quiesce opgeslagen en een latere stopfout blijft afzonderlijk. Dit is een
bronreview, geen onafhankelijke uitvoering van de compositietests en geen bewijs
voor daadwerkelijke endpoints, Auth, PG, RLS, persistence of volledige WAL.

Geen providers gestart, netwerkverzoeken, PG/Auth/Docker/private-CI/hosted-acties,
nieuwe workflow, commit, push of wijziging aan work_register/masterplan. Geen
hergebruik van de verbruikte private one-shot als nieuwe uitvoeringsmachtiging.

Main-eindbinding: na de onafhankelijke review is uitsluitend een extra lege eindregel verwijderd en zijn regeleinden/bronpins consistent gemaakt. De gecombineerde r2-hostsuite heeft 90 PASS op exacte eindbytes; de r1-receipt blijft afzonderlijk bewaard. Geen inhoudelijke compositiewijziging na review.
