# Trainer: toegewezen werkruimtes vinden en voorstellen openen

Status: **UI-PASS / INTEGRATION-PENDING**. De definitieve preview heeft 140
browserchecks PASS voor zes combinaties en 200% CSS-layoutzoom. Main heeft ook
de mobiele lichte en desktop donkere screenshot visueel gecontroleerd.
Echte PG17/Auth-integratie blijft **INTEGRATION-PENDING**. Geen publicatie van de
publieke runtime, hosted actie, externe AI, migration of uitbreiding van 6E-21.

## Gebruikersprobleem en bron

De traineromgeving in `MASTER_BUILD_PLAN.md:1177` omvat dashboard, cliënten en
cliëntdossiers. De bestaande productkandidaat op `f28f0a28936e5699716c7a5bd7fae5ae7199c989`
had in `_offline/phase6e_server_v1/account_center.js`, functie `directory`, alleen
een volledige lijst toegewezen werkruimtes. Een trainer moest alle kaarten
nalopen om een voorstel te vinden dat op trainergoedkeuring wachtte.

Deze ene uitbreiding voegt aan **Cliëntwerkruimtes** toe:

- Zoeken op het bestaande werkruimte-ID, gecombineerd met een beoordelingsfase.
- Aantallen per fase en een zichtbaar aantal resultaten; onbekende bronvelden
  krijgen een afzonderlijke onbekende fase, geen afgeleide goedkeuring.
- Expliciet openen van het bestaande voorstel en terugkeren met dezelfde filters.
- Filters wissen en het overzicht handmatig opnieuw ophalen met laad-, fout- en
  succesmelding. Een mislukte serverlezing behoudt de filters en vorige resultaten
  met een waarschuwing dat hun fase verouderd kan zijn.

Dit is geen zoekfunctie op persoonsnamen: die staan niet in deze minimale bron.
Het filter gebruikt alleen reeds aangeleverde werkruimtes van hetzelfde account,
met trainerrol en zonder historische registratie-12-werkruimtes. Een eigen
lidwerkruimte wordt niet tot trainerwerkruimte gepromoveerd. Zoeken en openen
verzenden geen goedkeuring, passen geen plan toe en voegen geen toegangsrecht toe.

## Gegevens en foutafhandeling

De bestaande `GET /api/today` en de serverprojectie blijven ongewijzigd. Alleen
**Overzicht vernieuwen** doet een nieuwe GET; filterbediening doet geen request.
Er is geen polling, automatische retry, nieuwe databasekolom of storagekey.
Zoekinvoer blijft tijdens tab- en taalwissels binnen dezelfde aanmeldsessie in
geheugen. Account- of sessiewisseling reset die invoer. Ze wordt niet duurzaam
opgeslagen en wordt niet naar de server gestuurd.

401/403 lopen door de bestaande sessieblokkering en wissen de accountweergave.
500/503 bewaren de vorige bron met een foutmelding. Een antwoord uit een oude
sessie mag de nieuwe actor, filters of busy-status niet overschrijven.
De gewone afzonderlijke trainergoedkeuring en lidtoepassing blijven bestaan.
De filterfase is geen bewijs dat een mutatie toegestaan is.

## Lokale synthetische preview

Vanuit de productcheckout, met bestaande Node-installatie:

```powershell
node _offline/phase6e_server_v1/trainer_directory_preview.cjs --port=18772
```

Open `http://127.0.0.1:18772`. Stop uitsluitend dit previewproces met **Ctrl+C**.
De launcher bindt uitsluitend loopback en vereist een expliciete poort. Er is
geen database of echte Auth; HTTP-antwoorden en cookie-login zijn fixtures in
geheugen. Alle `/api/action`-aanvragen worden geweigerd. Serverwaarden verdwijnen
bij stoppen. De echte appcode wordt rechtstreeks uit de productcheckout geladen.
Alleen de geserveerde preview-HTML verbergt de oorspronkelijke database-boundary
en toont een prominente NL/EN/DE-banner: geen database, geen opslag, gesimuleerde
HTTP/Auth. De echte `ui.html`, UI-runtime en publieke assets zijn hierdoor niet gewijzigd.

Demo:

1. Meld aan met `trainer@example.invalid`, wachtwoord `fixture-only`.
2. Kies de fase die op trainergoedkeuring wacht. Alleen werkruimte eindigend op
   `101` hoort daarbij; zoek op dat suffix en open het voorstel.
3. Keer terug naar Cliëntwerkruimtes. De filters blijven staan. Wissel taal/thema.
4. Zoek op een niet-bestaand ID en wis daarna de filters. Vernieuwen is expliciet.
5. Meld af en gebruik `trainer2@example.invalid` met hetzelfde fixturewachtwoord:
   uitsluitend diens eigen Route A-werkruimte `201`, met lege zoekfilters.
6. `empty@example.invalid` heeft geen toegewezen werkruimte. De eigen Route B-
   lidwerkruimte `106` van de eerste fixture hoort niet in het traineroverzicht.

Het scherm heeft NL/EN/DE-teksten, bestaande licht/donkerkleuren, native
zoek-/select-/knopbediening, een resultaatstem voor hulptechnologie en een
meeschalend filterraster. Werkruimte-ID's mogen afbreken op smalle schermen.

## Gerichte verificatie

```powershell
node --test _offline/phase6e_server_v1/trainer_directory.test.cjs _offline/phase6e_server_v1/account_center.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs _offline/phase6e_server_v1/connection_status.test.cjs _offline/phase6e_server_v1/draft_review_ui.test.cjs
python -B _offline/phase6e_server_v1/test_release_train.py
python -B _offline/phase6e_server_v1/test_draft_review_real.py
```

Main voert de browsercontrole uit met de reeds aanwezige Playwright-module en
Edge. De test start geen previewserver zelf:

```powershell
node _offline/phase6e_server_v1/trainer_directory_browser.cjs http://127.0.0.1:18772 "<bestaande-playwright-module>" "<private-screenshotmap>" msedge
```

Optioneel `--first` achter `msedge` selecteert uitsluitend NL/light/375. De volledige
selectie is NL/light/375, NL/dark/1440, EN/light/1440, EN/dark/375, DE/light/375,
DE/dark/1440 plus 200% CSS-layoutzoom. Dit is geen fysieke telefoonacceptatie.
De browser test onder meer filtering zonder POST, terugkeren zonder invoerverlies,
laden, geïntercepteerde 503/401, expliciete retry en accountscheiding. Een fout
houdt de succesasserties intact en bewaart alleen technische diagnose en een
synthetische screenshot. Screenshots en ruwe testreceipts blijven buiten Git.

Pure tests gebruiken expliciete transportdoubles; ze bewijzen geen echte
browser/DB/Auth-flow. De eerste onafhankelijke browserruns faalden op
`explicit_retry_success`: de full-page screenshot veranderde de viewport/scroll,
waardoor pointerdown op de knop maar pointerup op een label terechtkwam. Main
bevestigde differentieel 23 checks PASS met dezelfde echte klikken en bron zonder
screenshotcalls. De rechtstreekse GET slaagde ook. Dit was een testcapturefout,
geen bewezen backend- of UI-logicafout. De tijdelijke productie-focusworkaround
is teruggenomen; de originele rode receipts blijven behouden.

De capturehelper bewaart voortaan viewport en scroll, zet beide na de screenshot
terug en vereist vier overeenkomende animation frames. Bij afwijking stopt de
test binnen 60 frames of twee seconden, zonder force-click of synthetische click.
Main bevestigde daarna de focused run mét capture: 23 checks PASS, bron onveranderd
(`browser-20261202T152607Z`). De volledige zes combinaties met capture gaven
140 checks PASS, bron onveranderd (`browser-20261202T152633Z`). Rood
`browser-20261202T151848Z` blijft historisch capturebewijs. Deze resultaten gelden
voor de echte UI met gesimuleerde HTTP/Auth; ze bewijzen geen PG17-integratie.
De definitieve herhaling na de previewbannerwijziging is eveneens 140 PASS,
zonder gewijzigde bron tijdens uitvoering (`browser-20261202T153018Z`).
Receipt SHA-256: `a92c9356c039c59d35d2930f8ddcaf86c3788c8eda2d2957476dee5357e56f2b`.
Deze herhalingen worden niet als extra unieke tests opgeteld.

De definitieve gerichte pure selecties geven afzonderlijk **90 Node-tests**,
**29 releasebehoudtests** en **3 integratievoorbereidingstests**, alle PASS en
zonder skips. Zij zijn aan 223 bronbestanden gebonden in de private lokale
`agent2/MANIFEST-final.json`; SHA-256
`ce2d67c988b05105ce29861c70f7cd2e8f6642332137f7ed06a8fbf7a829d8b6`.
De eerdere Python-runs stopten op Windows-tempdirectoryproblemen; die rode
receipts blijven behouden. De gecorrigeerde tijdelijke testlocatie vereiste
geen wijziging aan product- of testasserties.

Main voerde daarnaast de bestaande echte-browserregressies uit:
verbindingsstatus **55 checks PASS**, conceptherstel **75 checks PASS**. Ook die
gebruiken gesimuleerde HTTP/Auth, bij conceptherstel met echte browser-IndexedDB.
Receipt `prior-ui-20261202T152846Z`, SHA-256
`381cadfe24891ef367cc25c1e103dc9fcebf2aac8b5e7e951a5e34e2d08aecbf`.
Geen van deze aantallen bewijst echte PG17/Auth-integratie of fysieke acceptatie.

De screenshots blijven lokaal buiten Git; exacte namen:
`browser-20261202T153018Z/trainer-0-light-375-directory.png` en
`browser-20261202T153018Z/trainer-0-dark-1440-directory.png`.
Main publiceert uitsluitend deze gesaneerde rapportage en gecontroleerde code
op `product-parallel-next`; geen merge naar main of gewijzigde Pages-runtime.

## Integratie en behoud

Er komt geen extra runtime-script bij: de bestaande `account_center.js`, `ui.js`
en `ui.css` bevatten de UI. CI- en release-inputlijsten nemen de drie nieuwe
test-/previewbestanden expliciet op. Geen verandering aan serviceworker/cache,
publieke assets, migrations, eerdere integratievoorbereiding of herstelconcept.
6E-21 blijft uit; bronbinding en releasegates blijven gelden.

De volgende echte integratiestap vereist eerst een afzonderlijk toegelaten,
begrensde PG17/Auth-omgeving. Daarin moeten bestaande toegewezen Route A-
trainerwerkruimtes uit de echte serverprojectie worden gelezen, een afzonderlijk
goedgekeurde bronwijziging zichtbaar worden na handmatig vernieuwen, en
verlopen/andere accounts worden geweigerd. Deze productwijziging geeft daarvoor
geen uitvoeringsbevoegdheid en consumeert geen componentpoging.
