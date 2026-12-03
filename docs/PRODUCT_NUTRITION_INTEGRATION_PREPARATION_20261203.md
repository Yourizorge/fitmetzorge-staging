# Voedingsroute in de bestaande integratievoorbereiding

3 december 2026; productbranch na `cdd727cbfee96e90bbccf0f35d1eff754985e942`. Definitieve voorbereidingsstatus: **PREPARED_NOT_EXECUTED / READY=false**. Geen echte PG17/Auth, CI-dispatch, container, account, hosted Supabase of release gestart.

De eerdere read-only gapreview blijft historisch behouden in `PRODUCT_NUTRITION_INTEGRATION_GAP_20261203.md`. Deze aanvulling bouwt de concrete test-/adapteraansluiting. Zij is geen uitgevoerd integratiebewijs.

## Werkende offline aansluiting

De bestaande runner bevat nu 173 stappen, waarvan 19 voedingsstappen (17 toegevoegd). Productvervanging, exact herhalen, gewijzigde duplicate, verouderde aanvraag, verkeerde productversie, bevestigen, portiecorrectie met vervallen bevestiging, geweigerde toepassing, opnieuw bevestigen, vier bestaande apply-foutpunten, afzonderlijk toepassen, exacte apply-replay en herstellen met nieuwe bevestiging/toepassing zijn expliciet geregistreerd.

De herstelbasis komt uit de gecontroleerde actuele B-workspace vóór de voedingsreeks. Zij wordt niet opnieuw vastgelegd of teruggebracht naar een vast versienummer. In de volledige bestaande domeinprefix is dit een andere versie dan in een geïsoleerd beginfixture. De reeks staat vóór `B_compare`, omdat die bestaande bronwijziging historische herstelcompatibiliteit terecht laat vervallen. Er wordt geen historie herschreven om een test passend te maken.

`selected_nutrition_contract.py` controleert de onafhankelijk teruggelezen staat: bron-/product-/recept-/doelversies, bestaande portie- en doelgrenzen, exacte per-100-berekeningen, subtotalen, totaal, verschil, maaltijdbehoud, ongewijzigde training en registraties, goedkeuringsgrenzen en herstel als nieuwe historie-entry. Het contract genereert geen voedingsdoel of advies. De bestaande domain/store/protocol/frozen modules blijven ongewijzigd.

De bestaande before/after-snapshot wordt hergebruikt: er is geen extra SQL-route toegevoegd. Het intent bevat de gehashte herstelbasis en actieve versie. Een inhoudelijke mismatch wordt als gesloten foutcode in de verkregen nameting vastgelegd; de runner bewaart after/observed voordat validate_outcome stopt. Ontbrekende meting, audit- of terminalinformatie blijft afzonderlijk blokkerend. Een eerdere actiefout blijft primair. De eerstvolgende mutatie is pas mogelijk na pair_validated.

## Bewijs en grenzen

Main heeft de definitieve bronset lokaal gecontroleerd:

| Selectie | Resultaat | Tijd | Reikwijdte |
|---|---|---|---|
| Nutrition/notices/runner/backend/protocol | 119/119 PASS, 0 skips | 61,109 s | Domeinprefix met alle 19 voedingsstappen, onafhankelijke controles, fout-/writesetcontracten; expliciete SQL/Auth-doubles |
| CI-inventaris/release/security | 63/63 PASS, 0 skips | 23,219 s | Bronselectie en beveiligingsgrenzen; geen CI-dispatch |

Bronhashes waren voor en na beide selecties gelijk. De sets worden niet bij eerdere overlappende agenttests opgeteld. De eerdere rode agentselecties blijven bestaan: Windows-temp-padlengte en een verkeerd gequote test-temprefix veroorzaakten testomgevingfouten. Main gebruikte de bestaande lange-padwrapper, zonder runtime-/journalversoepeling. Doubles kunnen uitsluitend FAKE_CONTRACT_PASS leveren. Geen echte PostgreSQL-rollback, Auth of GitHub-CI afgeleid.

De UI, domein-, store- en protocolbronnen zijn sinds cdd727c ongewijzigd; de 695 lokale UI/fixturetests en 509 voedingsbrowserchecks zijn daarom niet onnodig herhaald. De behoudscontrole van 09:51:24 UTC bevestigt 152 runtime-assets per worktree, de vijf oorspronkelijke wijzigingen, vier uitgevoerde kandidaatmanifesten en 40 historische receipts ongewijzigd. Geen historische incomplete poging naar PASS gepromoveerd.

Nog niet afgedekt door de nieuwe echte integratiereeks: negatieve intake-/allergie-/ontbrekende-doelbrongevallen, een schrijvende browserroute tegen echte Auth/PG, daadwerkelijke rollback/cleanup en onafhankelijke volledige WAL-dekking. Daarvoor bestaan deels pure fixturegevallen; die zijn geen serverbewijs. De bestaande integratiebrowser blijft read-only en maakt deze lacune niet onzichtbaar.

Iedere nieuwe registerpost heeft total_bound=null. Auth-interne SQL, HTTP-voorlezingen, verbindingslevenscyclus, observers, WAL/IO, afsluiting/cleanup en looptijd blijven zonder onderbouwde volledige bovengrens. De grens 2.349 is niet veranderd en er is geen nieuwe uitvoeringspoging toegestaan. Oude brongebonden toelating geldt niet voor deze gewijzigde samenstelling. Eerst complete bron-/register-/budgetgebonden toelating, daarna pas een expliciet toegestane echte integratieproef.

De UI op commit cdd727c en haar 509 voedingsbrowserchecks blijven een afzonderlijk lokaal synthetisch resultaat; deze Python-aanvulling wijzigt de bediening niet. Package 21, real-member AI en productie blijven uit. Geen main-merge, Pages-release, nieuwe schema's, runtime-assets of frozen bronwijzigingen.

## Exacte bronbinding

| Bestand onder `_offline/phase6e_server_v1/` | SHA256 |
|---|---|
| `selected_integration_runner.py` | `17ceb8db8ed8b20048d3853bf12b8797233cdfd9f18ff36cd97d311ba15c413c` |
| `selected_integration_backend.py` | `b1b380e1e5ed5fd79340af23b3606fb17f09270608b8313afe5e39feb5d8da81` |
| `selected_nutrition_contract.py` | `7a331a2e17e632a1c98e08fd4745d304bb50886a7a6994f50855559cc3f538e0` |
| `test_selected_integration_runner.py` | `fd6e62dfe381bbfe1235df1aae2b80b6d1ed08d3a09b9396b5b8059eb0933f5b` |
| `test_selected_nutrition.py` | `e97e51dd13d30064633b0af27e97eddf00a62356dc113b2b9adaa3c8ac3da5f4` |
| `ci.py` | `45d513b9c07033c78fb9158071b01115d748bd0b6e275d390e69ce925d56a438` |
| `release_train.py` | `038253164d6828a16de5ed9f5c566a77cd3ff8d56498863eb5407b8c8c2b19ea` |

Manifest van de voorbereide reeks: `b06cce489dbddaa0b7f7e1229d3fcd5d7b76a508c114c35dafb909b4cc23031a`. Dit is bronbinding, geen uitvoeringstoelating.

Originele lokale receipts: `supabase/.temp/nutrition-integration-main-20261203/{nutrition-r1,inventory-r1}/receipt.json`; private/ignored bestanden blijven buiten Git en Pages. Log-SHA256:

- `nutrition-r1`: `6216a298425597d2e5248d2db7824eb022eca48e71830a3c8477c302f2acc5e4`.
- `inventory-r1`: `17da08e1e9bdf5d47006ee6cdf334f5d28150f6370a6cde07d95c42287af0519`.

Volgende concrete grens: complete commandobegroting inclusief Auth/interne SQL, afsluiting en onafhankelijke WAL/IO, plus een nieuw brongebonden uitvoeringsakkoord. De echte integratiereeks en backendschrijvende browserroute zijn nog niet uitgevoerd. De healthproef blijft verbruikt en OBSERVATIONS_ONLY; 6E-11 READY=false.
