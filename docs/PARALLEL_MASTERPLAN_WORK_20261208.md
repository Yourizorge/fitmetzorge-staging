# Parallel masterplanwerk — 8 december 2026

Status: **LOCAL MODULES TESTED / APP INTEGRATION PENDING**. Vier workers
totaal: drie afgebakende agents en Main. Geen extra subagents. Iedere agent
schrijft uitsluitend in zijn eigen nieuwe map; Main beoordeelt, integreert,
commit en pusht. Bestaande productbranch `product-parallel-next`; basis `66d6121`.

De opdracht is tegelijk beginnen aan onafhankelijk werk. Zij maakt geen nieuw
budget voor PG/Auth of hosted uitvoering vrij. De ene vierrollenpoging blijft
verbruikt; werk aan productmodules kan wel onafhankelijk daarvan doorgaan.

| Werkstroom | Afgebakend bouwresultaat | Nog nodig vóór een werkende serverfunctie |
|---|---|---|
| Free/Pro/AI | Brongebonden projectie van bestaande rechten/trial/fallback | Authentieke issuer, eigen actor/werkruimte, duurzame grantbron en servervalidatie; betalingen afzonderlijk |
| Gegevensbeheer | Eigen metadata-exportselectie en revalidatie; ontbrekende verwijdervoorwaarden zichtbaar | Echte exportinhoud/download, herauthenticatie, retentie/uitzonderingen, veilige deleteketen met bewijs |
| Voeding | Bestaande bronregels hergebruiken in synthetische catalogusadapter | Geselecteerde appcaller, duurzame eigen favorieten/recent, bronproviders en datarechten |
| Trainer | Beperkte read-only projectie binnen bestaande relatie en toegestane gegevens | Auth/RLS, verse relatie en toestemming, serverprojectie; geen privéchattoegang |
| Badges/beloningen | Brede concrete voorbeelden op ownerverzoek | Exacte triggers, drempels, correcties, rust/vakantie en presentatiekeuze vóór beloningswrites |
| Wearables/hardlopen/media/sociaal | Afhankelijkheden en aparte scopes behouden | Provider-/OS-keuze, doel/consent, bronkwaliteit, private opslag/retentie en afzonderlijke toelating |

Deze nieuwe modules zijn nog niet in bestaande runtime of appserver gemount.
Een caller die zijn eigen autorisatievelden invult is geen bewijs van serverrechten.
Geen technische unit-test wordt gepresenteerd als actuele login-, PG-, RLS- of
duurzaamheidstest. De bestaande product/UI-functies worden niet nogmaals gebouwd.

## Wat niet opnieuw als open besluit wordt gevraagd

De prijzen, 30-daagse trial, geen automatische betaling, gegevensbehoud bij
terugval en afzonderlijke Route A/B-stappen staan al vast. Ook het synthetische
akkoord op in-appcategorieën, tijdzone en laatste proefdag blijft behouden.
De nieuwe beloningsvraag is nog geen akkoord op 1/10/25 workouts: de owner vraagt
juist om meer voorbeelden, waaronder voeding bijhouden en zelf workouts maken.
Zie [beloningsvoorstellen](REWARD_PRODUCT_OPTIONS_20261208.md).

## Afbakening latere externe functies

- Betaling: geen echte checkout, webhooks, incasso, providercredentials of
  entitlementwijzigingen; de nog te kiezen provider en bonusstapeling blijven apart.
- Wearables/hardlopen: geen OAuth, GPS, import of echte accountkoppeling. Een
  latere bron moet provider/record/versie/tijdvak/eenheid/eigenaar/toestemming en
  conflict-/duplicaatgedrag aantoonbaar binden. Handmatige invoer blijft mogelijk.
- Foto/video: geen uploads of analyses. Private opslag, eigen toegang, apart
  analyse-akkoord, bewaarbeleid en kwaliteit/deskundige voorwaarden ontbreken nog.
- Sociaal: het masterplan bevat aanvankelijk persoonlijke achievements, geen
  openbare feed. Een publieke sociale functie vereist een aparte productkeuze.
- Copilot: geen externe AI-call of privéchatinzage. Een feitelijke trainerprojectie
  is geen werkende AI-Copilot en verleent geen nieuwe gegevensrechten.

## Volgende integratie

Na code- en testreview zijn de modules en uitslagen hieronder vastgelegd.
De callers en echte opslag-/autorisatietests blijven afzonderlijk toe te
laten. Gegevensbeheer/deletion, beloningsmotor en externe functies worden niet
automatisch geactiveerd. Geen main-merge, Pages-release, nieuwe migrations of
wijziging van de vijf oorspronkelijke werkboomwijzigingen/152 runtime-assets.

## Opgeleverd en gecontroleerd

| Onderdeel | Concrete API / resultaat | Verificatie |
|---|---|---|
| Toegang | `parallel_access_v1/adapter.cjs`: `project`/`digest`; hergebruikt de bestaande pakket- en herinneringsregels | 21 lokale tests PASS; zes bronhashes voor/na gelijk |
| Gegevensbeheer | `parallel_data_v1/request_plan.cjs`: `planExport`/`revalidate`; eigen bronmetadata, geen daadwerkelijke export/deletion | 13 lokale tests PASS; onafhankelijke read-only review zonder blocker |
| Voeding | `parallel_nutrition_v1/adapter.cjs`: `bind`/`read`/`prepareEdit`; zoeken, exacte barcode, recent/favorieten en selectie voor bestaande review | 220 lokale tests PASS (87 nieuwe, 133 bestaande); 79 bronbestanden voor/na gelijk |
| Trainer | `parallel_trainer_v1/projection.cjs`: actuele minimale voorsteldetails met bronrefs, relatie-/consent-/versiecontrole | 52 gerichte tests PASS; Main's selectie inclusief bestaande regressies uiteindelijk 118 PASS |

Alle tests zijn pure of in-memory synthetische controles. Geen socket/listener,
PG/Auth, echte accountautorisatie of browserbediening is voor dit pakket bewezen.
Voeding verbindt zijn keuze met de bestaande pure reviewtransities; dat is geen
duurzame serverintegratie. De categorie favorieten leest bestaande voorkeuren,
geen nieuwe favorietenopslag. Dag-/maaltijdcopy en herstel van dagvervanging
blijven dicht zolang hun concrete undo-/recoverybeleid ontbreekt.

De trainerselectie vond eerst 116 PASS en één bestaande inventarisfout. De oude
test keek uitsluitend naar `fixture.FILES`, terwijl vier catalogusbestanden al
via `candidate_assets.mount` worden aangeboden. Main koppelt de inventaris nu
aan diezelfde exacte mountlijst plus workoutmodel en controleert het bestaan
van iedere HTML-scriptbron. Eén nieuwe test roept de echte requesthandler met
synthetische request/responseobjecten aan: alle vier gemounte bestanden zijn
bytegelijk en private/onbekende/querypaden geven 404. Geen listener of Auth gestart.
Daarna: 118/118 PASS. De oorspronkelijke rode TAP/receipt blijft bewaard.
De 52 gerichte trainertests zitten in de 118; tel die niet opnieuw op.

De originele TAP-uitvoer bevat enkele testnamen met opzettelijk lege/whitespace-
invoer. Die oorspronkelijke bytes blijven bewaard. De bron-/documentatie-diffcheck
is schoon; alleen die ruwe TAP-regels hebben trailing whitespace. Geen receipts
opgeschoond om een historische uitvoer anders te laten lijken.

Main heeft de voedings- en accessreceipts tegen de huidige bronbestanden
gecontroleerd; alle gebonden bronnen zijn nog gelijk. Het functieregister is
structureel geldig en vermeldt nu ook de **verbruikte** vierrollenpoging
47179389002; de eerdere tekst 'not executed' was verouderd. Dit wijzigt geen
historische uitvoeringsclaim. `READY=false`, geen nieuwe poging geautoriseerd.

Behoudcontrole: 152 bestaande runtime-assets per werkboom, vijf oorspronkelijke
canonical wijzigingen, 40 historische receipthashes en oude kandidaatmanifesten
gelijk. Ook alle 19 bronnen van de uitgevoerde vierrollenproef zijn bytebehouden.
De nieuwe modules staan onder het bestaande voor Pages uitgesloten `_offline`.
Main en Pages zijn niet gewijzigd; alleen de bestaande productbranch wordt gepusht.

Technische rapporten: [toegang](PARALLEL_ACCESS_20261208.md),
[gegevensbeheer](PARALLEL_DATA_MANAGEMENT_20261208.md),
[voeding](PARALLEL_NUTRITION_20261208.md), [trainer](PARALLEL_TRAINER_20261208.md).
Het bredere beloningsvoorstel is nog geen geaccepteerde of geactiveerde motor.

Terugdraaien: dit pakket wijzigt geen database-, account- of gebruikersstaat.
De nieuwe modules zijn niet actief gemount; hun aansluiting kan achterwege blijven.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
