# Negatieve voedingsintegratie â€” offline voorbereiding

Status: **PREPARED_NOT_EXECUTED / INTEGRATION-PENDING / READY=false**.
Uitgangspunt: productcommit `03897e383ca9d3f4b9eb0eafbb3bba2776415c9a`.
Dit document beschrijft de vastgelegde agentlevering. Mains gecombineerde
eindtest, definitieve telling en commitbinding worden afzonderlijk vastgelegd.
Geen werkelijke PG/Auth-, browser-, netwerk-, stack- of CI-uitvoering heeft
voor deze levering plaatsgevonden. Er is geen nieuwe poging verbruikt.

## Tellingen zonder vermenging

| Eenheid | Betekenis |
|---|---|
| 173 â†’ 186 | Voorbereide stappen in de totale selected runner, na toevoeging van 13 stappen |
| 19 | Bestaande voedingsreeks: positieve handelingen plus replay, stale, afwijzingen en rollback-injecties |
| 13 | Nieuwe negatieve reeks: zes intake/edit-paren plus Ã©Ã©n expliciete intake-reset |
| 32 | Samen 19 + 13 voedingsstappen; **niet** 32 positieve stappen plus nog 13 negatieve |
| 33 PASS | Lokale pure selectie: 16 positieve-contracttests + 16 negatieve-contracttests + Ã©Ã©n volledige domeinreekstest |

Testaantallen, voorbereide handelingen en SQL/Auth-dispatches zijn verschillende
eenheden. Geen van deze aantallen bewijst een werkelijk uitgevoerde integratie.

## Exacte nieuwe reeks

De 13 stappen staan na `B_nutrition_restore_apply` en vÃ³Ã³r `B_compare`.
De backend legt de daadwerkelijke B-before-snapshot daar apart vast. Elke
intake kopieert de oorspronkelijke intake uit die baseline en wijzigt uitsluitend
het genoemde veld. Bronproducten en productversies worden uit de bestaande
catalogus en alternatieven gebonden; ontbrekende opties worden niet aangevuld.

| Scenario | Intakewijziging | Aangevraagde edit | Vereiste afwijzing |
|---|---|---|---|
| `excluded_product` | `excluded = known(['potato'])` | Bestaande potato-optie | `excluded` |
| `allergy_soy` | `allergies = known(['soy'])` | Bestaande tofu-optie, met bewezen soja in bronmetadata | `excluded` |
| `missing_allergies` | `allergies = missing(null)` | Portie 225 g op maaltijd/item 0/0 | `missing_allergies` |
| `missing_target` | `target = missing(null)` | Dezelfde portie-edit | `missing_target` |
| `no_target` | `target = not_applicable(null)` | Dezelfde portie-edit | `no_target_rule` |
| `target_version` | Bestaand doel-ID met volgende versie, vooraf gecontroleerd afwezig in catalogus | Dezelfde portie-edit | `source_conflict` |

De stap-ID's zijn `B_nutrition_negative_<scenario>_intake` en
`B_nutrition_negative_<scenario>_edit`, gevolgd door
`B_nutrition_negative_reset`. Intake gebruikt `intake15`; edit gebruikt
`plans16_17`. Alle stappen blijven op de bestaande B-werkruimte/lidroute.

De reset is een **nieuwe intakehandeling** met de vastgelegde baseline-invoer.
Zij draait geen revisies, sourceGeneration of historie terug. De pure tests
controleren behoud van actief plan/historie en zeven opeenvolgende intake-
generatiewijzigingen. De volledige domeinreekstest controleert ook de latere
ongewijzigde stappen vanaf `B_compare`; deze selectie slaagde.

## Bewijsgrenzen en foutafhandeling

- Positieve en negatieve voedingsstappen hebben gescheiden, expliciete ID-sets.
  Een onbekende prefix wordt niet stil als een gedekte stap behandeld.
- De nieuwe prepare-route gebruikt de bestaande snapshot en write-setberekening.
  Er is geen extra SQL-read of stil retry-pad toegevoegd.
- De measure-route controleert de apart teruggelezen after-snapshot. Bij een
  mismatch wordt een gesloten status/code in de after-receipt opgenomen; de
  runner slaat after/audit op vÃ³Ã³r `validate_outcome` de fout doorgeeft. De
  regressietest bevestigt dat daarna geen volgende stap start.
- Een specifieke afwijscode, ongewijzigde state, audit/write-pair en bevestigde
  protocolterminal blijven afzonderlijk nodig. De pure doubles leveren geen
  PostgreSQL-rollback-, Auth- of duurzame receiptbewijzen.
- Onzekere dispatch/commit blijft onzeker en wordt niet teruggeboekt. Oude of
  onvolledige stapbegrotingen en onbekende stapkosten worden geweigerd.
- Frozen domein-/voedingsbronpins blijven behouden. De gewijzigde runner/backend
  en nieuwe modules vallen onder de actuele `source_manifest` en registerbinding.
  `selected_protocol_terminal.py` en zijn test zijn expliciet aan die bronlijst
  toegevoegd; de bestaande boolean terminalgate is niet anders aangesloten.

## Verlopen doel: rode bevinding blijft behouden

De eerste lokale selectie gaf **9 PASS en 1 ERROR**, totaal 10 tests in 9,998 s.
De fout was `negative_expiry_masked_by_other_source`: de aanname dat de huidige
volledige app-route op het doelvervalmoment specifiek `expired_target` bereikt,
was onjuist. Een andere bron verloopt eerder/op dat moment. De oorspronkelijke
rode uitvoer blijft bewaard in
`supabase/.temp/nutrition-negative-20261203/agent-review/tests-r1.txt`.

De aangepaste tests leggen beide verschillende feiten vast:

1. De volledige bestaande domeinroute geeft met uitsluitend een synthetisch
   gewijzigde klok op het doelvervalmoment **`expired_source`**. Er zijn geen
   bronvervaldata verlengd of bronregels omzeild.
2. De afzonderlijke frozen voedingsvalidator, direct als pure functie getest
   met dezelfde brongegevens, accepteert `target.expires - 1` en weigert
   `target.expires` met **`expired_target`**. Dit is bewijs van die validator,
   niet van bereikbaarheid via de volledige app-route.

Er bestaat geen toegelaten runtime-klokhook in deze levering. De expiry-test
voegt daarom geen klokmutatie of extra expiry-stap aan de 186 stappen toe.

## Lokale verificatie en bronfreeze

De gerichte selectie bestond uit:

```text
test_selected_nutrition_negative
test_selected_nutrition
test_selected_integration_runner.DomainScheduleTests
```

Uitgevoerd met Python `-B`, de bestaande lokale Node-worker en de Windows
extended-tempomgeving binnen de genegeerde stagingmap. Resultaat:
**33 tests PASS, 81,129 s**. Originele uitvoer:
`supabase/.temp/nutrition-negative-20261203/agent-review/tests-r2.txt`.
Het eerdere 119PASS-bewijs blijft historisch en is niet als nieuwe uitvoering
overgenomen. De laatste terminal-bronlijstaanvulling valt onder Mains brede
eindcontrole; de gerichte selectie wordt niet als volledige eindmanifesttest
gepresenteerd.

SHA256 bij sourcefreeze, bestanden onder `_offline/phase6e_server_v1/`:

| Bestand | SHA256 |
|---|---|
| `selected_integration_runner.py` | `94f351a72a6133f1812e731d8ab21eec58af257bf2f0ff500c1d05b7ebcb7ef2` |
| `selected_integration_backend.py` | `463e3e3767e9690c5bec7ce14613c257f9d9da92e2a7e8605e32775876275ce2` |
| `selected_nutrition_contract.py` | `3a129cdb8be2970df406a343eadbe0d00b07591e19a41a446596c08ea1e62e42` |
| `test_selected_nutrition.py` | `22d6411612cdf59818b0893be741d5ed447e7f46690d60ac954426bcaf830f75` |
| `test_selected_integration_runner.py` | `1169ca03d0683e5c0edea4b007c6a2f0722f0ca47f9fb9bdb1e8f617cd3c6863` |
| `selected_nutrition_negative_contract.py` | `e760f55a8ff03412a37695f13f311aab9f334e6123594aee6594637738393411` |
| `test_selected_nutrition_negative.py` | `81128c1292fb59bf20aa9939309de7741747d81aece308ec1f731b0fd2063a97` |

**Auth/interne SQL, verbindingslevenscyclus, HTTP-reads, observers, WAL/IO,
cleanup/safety en looptijd blijven zonder volledige runtimebovengrens.**
Onbekend is niet nul. Geen budgetverhoging, toelating, uitvoering, commit of push
volgt uit deze voorbereiding of dit document.
