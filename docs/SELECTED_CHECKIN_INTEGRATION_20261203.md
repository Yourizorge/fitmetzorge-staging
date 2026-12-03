# Check-in: uitvoerbare offline voorbereiding

Status: **PREPARED_NOT_EXECUTED**, `READY=false`. Basis is productcommit
`e094cc2210f0387ca035f8faba674e5d319b4a7d`. Geen PG/Auth, HTTP, browser, container,
CI of nieuwe poging uitgevoerd. Deze lokale tests leveren alleen
`FAKE_CONTRACT_PASS`, geen serverbewijs of toelating.

De geselecteerde reeks bevat nu **205 stappen: de bestaande 186 plus 19**.
Een test vergelijkt alle velden en de onderlinge volgorde van de oorspronkelijke
186 met hun canonieke JSON-SHA256
`4c0161ff1685c81d84278ed5a3bdffc2a3f488d51d3b0bcb0a2f96b462350304`.
Historische resultaten voor 186 stappen blijven resultaten van die oude bron.

Per route A en B staan vóór de bestaande recoverystap twee nieuwe acties:
de laatste herstelwaarde leeg vastleggen en `complete` met exacte weigering
`missing`. Na de bestaande recoverywaarde 6 volgen zeven acties: complete,
exacte requestreplay, verse complete-no-op, correctie naar 5, opnieuw complete,
herstel van de waarde naar 6 en complete op die nieuwste rijversie. Na B_revoke
volgt complete met exacte weigering `consent`. Dit gebruikt alleen bestaande
`recovery`/`complete`-regels; geen dagafsluiting, medische uitspraak of planapply.

`selected_checkin_contract.py` bindt de ongewijzigde domain/worker/model-bronnen.
Het controleert de daadwerkelijke voor- en nametingsrij: check-in-ID, record-ID,
recordversie, correctiewaarde, historisch prefix, audit en source-invalidation.
De eerdere completion blijft bij een correctie behouden en dekt de nieuwe
rijversie pas na opnieuw complete. Actief plan, planhistorie, registraties en
overige niet-toegestane veranderingen blijven gelijk. De bestaande volledige
scope/writeset-vergelijking en onafhankelijke terminal-/Auth-/IO-gates blijven
aanvullend verplicht; inhoudelijke checks vervangen die niet.

De backend hergebruikt de bestaande snapshot; er komt geen SQL-read bij.
Een afwijking of ontbrekende/ongeldige nametingsrij wordt eerst als gesloten
metadata in `-after` opgeslagen. Pas daarna stopt `validate_outcome`; een
volgende actie start niet. Exacte replay schrijft geen nieuwe requestreceipt.
Een verse complete-no-op laat de state gelijk, maar kan wel een requestreceipt
en bestaande outboxverwerking hebben: geen nul-writes- of nul-kostenclaim.

De optionele `gate.native_lifecycle_observer` wordt, wanneer aanwezig en callable,
ongewijzigd aan Store en beide RegistrationStores doorgegeven. Afwezig betekent
`None`; een aanwezige ongeldige waarde stopt vóór attach/appstart. Voor
`selected_rls_read` wordt het keyword uitsluitend bij een callback meegegeven.
`GATE_METHODS` en de verplichte terminalgate zijn ongewijzigd. De bronmanifestlijst
bevat ook `native_observation.py` en `test_native_observation.py` van Main.

## Lokale verificatie en grenzen

- `freeze-r3`: **32 tests PASS, 0 skips**, 9,985 s; alle gehashte Python-bronnen
  gelijk vóór/na. Selectie: `test_selected_checkin`, `test_selected_integration_backend`.
- De volledige deterministische domeinreeks inclusief alle 19 nieuwe
  nametingschecks slaagde in `targeted-r1` en `regression-r2`. Dit zijn pure
  Node-transities met synthetische storage/receipts, geen 205 uitgevoerde serverstappen.
- `targeted-r1`: 31 PASS/1 testfixture-error (constructor-double zonder connect).
  Die testfixture is hersteld; geen runtimeworkaround.
- `regression-r2`: 177 PASS/1 FAIL/4 ERROR. Vier journalchecks stuitten op Windows
  `os.link`/WinError 5. Eén native-observerconstructortest bereikte de verboden
  DSN-double. Main-bronnen veranderden tijdens deze bredere run; dit is geen
  groen gecombineerd bewijs. Het originele rode resultaat blijft bewaard.
- Pure Store-tests behandelen complete/replay/fresh-no-op, stale/rebound,
  vier bestaande rollbackpunten en onzekere commit zonder refund. Hun SQL/Auth
  zijn transportdoubles; outboxtransport is expliciet gedubbeld. De volledige
  domeinreeks gebruikt wél de echte pure `outbox.changes`.

Alle receipts staan lokaal onder
`supabase/.temp/checkin-integration-20261203/agent/` in afzonderlijke r1/r2/r3-mappen.
Herhaalbare gerichte opdracht vanuit deze worktree, met de bestaande Node-runtime
in `FMZ_NODE` en bytecode uitgeschakeld:

```text
python -B supabase/.temp/checkin-integration-20261203/agent/run_tests.py <nieuwe-naam> freeze
```

Auth, interne SQL, reads, native lifecycle, WAL/IO, cleanup/safety en tijd blijven
onbekend; alle 19 kostenvelden en `total_bound` blijven `None`. Geen budgetverhoging,
geen extra poging, geen inventories/CI/release-register door deze agent aangepast.

## Stabiele Python-bronnen

Alle paden hieronder liggen onder `_offline/phase6e_server_v1/`.

| Bestand | SHA256 bij freeze-r3 |
| --- | --- |
| selected_checkin_contract.py | 8b4d5b8f910fc5673fcc935db96edf35fb3c401815df7a1648bca74b2e0763de |
| test_selected_checkin.py | 1fd5bbc7331fecf0733ba2e556ac33fdfad38f96ca8b620a3dbaf99b84dca3f6 |
| selected_integration_backend.py | 579cc55493959b41fed284704c01b0d50d0c212b531b7a6713fd5b404502e104 |
| selected_integration_runner.py | 476464cc77a267b4e8cfc652ae16ae0170f46ed7901604accf4d3975fd71342e |
| test_selected_integration_backend.py | 27008beb4ee3702708ba41c271da024a8131448d74af3c4a3b2e3703e52ca301 |
| test_selected_integration_runner.py | ac1b21119153b09ca366469ae8711f2fbff8526cead8b0076bf915ce3a8e90d6 |
| test_selected_nutrition.py | 69a85418d02e7b610d1e3d4cddd2eda842f288399a4e4322bb92d5715ec456d4 |
| test_selected_nutrition_negative.py | 7dab13d650f273d0e3af549f53e09018c064eca17a9409685f3ac632afeffafb |

## Latere native-callbackaansluiting in dezelfde werkronde

De bovenstaande freeze-r3-hashes blijven hun historische checkpoint beschrijven. De latere optionele SQL/lifecycle-callbackaansluiting verandert geen check-incontract of 205-stappenvolgorde. Actuele backend-SHA256: `d616620cbd301615574e7f85dcc7ee35d3fceb3fb584ea7488821fa5d2b836b1`; test-SHA256: `d38685c58368cb4522a15323b9f59d9a2a6262358529af2bce51ac72854dd154`. Finale gecombineerde lokale selectie: 293 PASS; zie het gezamenlijke masterplancheckpoint. Geen echte SQL/Auth-uitvoering of kostendekking afgeleid.
