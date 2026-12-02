# Eerdere trainingsregistraties als alleen-lezen detail

Status: **LOCAL-TESTED / BROWSER-PASS / INTEGRATION-PENDING**.
Dit is één aanvulling op de bestaande registratie-12-app. Er is geen nieuwe
backend, opslag, Auth-sessie of PG-uitvoering aangetoond. Main heeft de
onafhankelijke Edge-controle uitgevoerd. 6E-21 blijft uit.

## Open gebruikersprobleem

`MASTER_BUILD_PLAN.md:1047` vraagt om trainingshistorie die direct als
alleen-lezen detail te openen is. Op uitgangscommit
`0b9194a2399e43d12e570b0f16bbe59dfa566aff` toonde `renderRegistration()` in
`_offline/phase6e_server_v1/ui.js` alleen versienummers en aantallen. De waarden
van eerdere registraties waren niet via die historie te bekijken.

Deze beperkte uitbreiding ontsluit de reeds aangeleverde registratieversies
van de huidige oorspronkelijke sessiesnapshot. Het is geen volledige
sessiezoeker, PR-overzicht of vervanging van de actuele registratie-invoer.

## Gedrag en grenzen

- Elke registratieversie heeft een knop **Details bekijken**. De dialoog toont
  de oorspronkelijke planversie en geplande waarden naast de opgeslagen waarden.
- Versie wisselen, sluiten en Escape veranderen de huidige formulierinvoer niet.
  Openen en wisselen gebruiken de beschikbare response; zij doen geen GET of POST.
- Nul blijft nul; ontbrekende waarden en ontbrekende sets worden expliciet
  benoemd. kg/lb blijven de oorspronkelijke eenheden. Betwiste invoer krijgt
  een afzonderlijk label. Een registratie is geen bewijs van een voltooide workout.
- Bij een lege historie zijn er geen verzonnen versies. Bij inconsistente
  bronvelden toont de detailweergave een foutmelding en geen historische waarden;
  de gebruiker kan een andere versie kiezen of sluiten zonder invoerverlies.
- Na ingetrokken toestemming blijft bestaande historie leesbaar. De bestaande
  opslagblokkering blijft gelden. Er zijn geen herstel-, toepas- of opslagknoppen
  in de dialoog.
- De native modale dialoog ondersteunt toetsenbordfocus, Escape en focusterugkeer.
  Teksten zijn beschikbaar in NL/EN/DE; layout en kleuren gebruiken de bestaande
  lichte/donkere appstyles. Een laadindicator voor deze synchrone lokale detailactie
  zou geen echte laadstap vertegenwoordigen; de bestaande initiële serverlezing
  en aanmeldstatus blijven ongewijzigd.

## Broncontrole is geen autorisatie

`RegistrationStore.authorize`, `row` en `read` in `registration_store.py:17–34`
controleren de bestaande externe workspace-toewijzing en geverifieerde Auth-actor.
De response bevat daar `actor=claims['sub']` en de database-workspace-UUID.
Het bevroren `phase6e12/core.cjs:13–24` gebruikt daarnaast interne synthetische
subject-ID's en `syn-workout-workspace`. Deze identiteiten zijn niet dezelfde
naamruimte. Rechtstreekse gelijkheid tussen het externe UUID en het interne ID
zou geldige bestaande registraties afwijzen.

De detailweergave controleert onderlinge consistentie van de interne
snapshot-, subject-, sessie-, workspace- en bronhashvelden. Een aan de dialoog
gekoppelde WeakMap-controle bindt vervolgens openen, revisiewisselen en
focusterugkeer aan dezelfde weergegeven view, actor, externe workspace,
sessie-epoch en onveranderde broninhoud. Ook een intern consistente vervanging
na het renderen wordt geweigerd. Verwijderde dialogen krijgen geen nieuwe data.
Dit bewijst niet zelfstandig dat een al vóór ontvangst verwisselde serverresponse
aan de actor toebehoort: daarvoor blijft de ongewijzigde serverautorisatie vereist.
De pure controles zijn geen RLS- of echte Auth-integratieproef.

## Reproduceerbare lokale preview voor Main

Voer vanaf de productwerkboom uit met de bestaande Node-runtime:

```powershell
node _offline/phase6e_server_v1/registration_history_preview.cjs --port=18774
```

Open `http://127.0.0.1:18774`. Stop alleen dit previewproces met Ctrl+C.
De launcher vereist een expliciete loopbackpoort; er is geen installatie nodig.
De prominente banner vermeldt in drie talen: gesimuleerde HTTP/aanmelding,
geen database en geen opslag. De normale databasebanner wordt alleen in de
preview-HTML verborgen; de echte apptekst is ongewijzigd.

Fixtureaccounts gebruiken `fixture-only` als duidelijk synthetisch wachtwoord:

| Account | Voorbereide bron |
| --- | --- |
| `member@example.invalid` | Twee versies, nul/ontbrekend/betwist en een ontbrekende set; kg |
| `member2@example.invalid` | Afzonderlijke externe actor/workspace, eigen waarden; lb |
| `empty@example.invalid` | Geen registratieversies |
| `invalid@example.invalid` | Expliciet foutieve bronhash van versie 1; versie 2 blijft controleerbaar |
| `revoked@example.invalid` | Eerdere versies leesbaar; opslaan geblokkeerd |

De gewone versies komen uit de echte, bevroren pure `registration12`-transities.
De preview projecteert die synthetische toestand opnieuw bij elke GET. Dat is
geen databasepersistentie. Alle `/api/action`-verzoeken worden afgewezen.

Voor de onafhankelijke browsercontrole, met Main's bestaande Playwright-pad:

```powershell
node _offline/phase6e_server_v1/registration_history_browser.cjs http://127.0.0.1:18774 <playwright-modulepad> <nieuwe-private-outputmap> msedge
```

Optioneel `--first` achteraan controleert alleen NL/licht/375. De volledige
selectie gebruikt NL/licht/375, NL/donker/1440, EN/licht/1440, EN/donker/375,
DE/licht/375 en DE/donker/1440, plus 200% CSS-layoutzoom op EN/desktop.
Zij gebruikt echte klikken en toetsenbordbediening met de bestaande
`captureStable` uit `trainer_directory_browser.cjs`; geen force-clicks,
synthetische geslaagde klikdispatch of vaste sleeps. Zij vereist nul
`/api/action`-verzoeken. Screenshots en ruwe testreceipts blijven buiten Git/Pages.

## Gerichte regressies en verpakking

De 39 nieuwe pure checks dekken versie-inhoud, brongrenzen, lege/foutieve
historie, ongewijzigde invoer, stale callbacks, account/workspace/sourcewissel,
eenheden, vertaling en broninventaris. De bestaande registratie-, workout-,
presentatie-, sessie-, account-, trainer-, verbindings- en herstelconcepttests
worden in dezelfde lokale selectie uitgevoerd. Releasebinding en bestaande
integratievoorbereiding worden afzonderlijk gecontroleerd.

`ci.py` en `release_train.py` nemen de drie nieuwe test/preview/browserbestanden
expliciet op. Er is geen nieuw browser-runtimebestand: de werking zit in de
bestaande `panels.js`, `ui.js` en `ui.css`, die al in de app- en broninventaris
staan. De serviceworker cachet alleen de algemene offlinepagina en haar twee
afhankelijkheden; accountgegevens en appscriptresponses worden niet gecachet.
Die cachegrens is ongewijzigd. Er is geen CI-dispatch uitgevoerd.

Alle publieke assets, bevroren domeinmodules, migraties, oude receipts en
eerdere productfuncties blijven behouden. Main beheert bronreview, onafhankelijke
browsercontrole en eventuele commit/push van uitsluitend de productbranch.

## Uitgevoerde controle op de definitieve bron

- 142 gerichte Node-tests PASS, waaronder de 39 nieuwe historiechecks;
  29 release-/bronbindingtests PASS en 3 integratievoorbereidingstests PASS.
  Dit zijn afzonderlijke technische suites, geen nieuwe databaseproef.
- 218 daadwerkelijke Edge-browsercontroles PASS over de zes genoemde combinaties,
  inclusief 200% CSS-layoutzoom. Nul `/api/action`-verzoeken en nul page-exceptions.
  De bronhashes zijn voor en na uitvoering gelijk. Originele lokale receipt:
  `closure-20261202-go/history-browser-20261202T155957Z/receipt.json`.
- De eerste browserrun `history-browser-20261202T155830Z` blijft rood bewaard.
  De toets verwachtte dat Tab nooit de pagina verlaat. Een afzonderlijke
  focusreproductie liet zien: Tab 3/7 geeft `document.hasFocus=false` en BODY;
  Tab 4/8 keert terug in DIALOG. Er was geen focus in de onderliggende app.
  Alleen de test is gecorrigeerd: in-document focus moet binnen de dialoog
  blijven, browserfocus mag uitsluitend met BODY als actieve fallback, en
  terugkeer naar de dialoog wordt expliciet getest. Geen runtimefocusfix,
  force-click of wijziging aan bestaande gegevens.
- De twee viewportbeelden zijn ook visueel gecontroleerd: mobiel 375 px/licht
  en desktop 1440 px/donker. Dit is emulatie, geen fysieke ownertelefoontest.
- Definitieve lokale broncontrole en testuitvoer staan in
  `closure-20261202-go/product-final-checks.json` en `agent2/tests-r3.json`.
  Eerdere testuitkomsten zijn niet overschreven of opgeteld als extra dekking.

Demonstratieroute: meld aan als `member@example.invalid` met de expliciete
fixturewaarde `fixture-only`. Wijzig een invoerveld zonder opslaan. Open onder
**Registratiehistorie** versie 1: gepland 55 kg tegenover geregistreerd 0 kg,
RIR 0 en ontbrekende RPE blijven afzonderlijk zichtbaar. Kies versie 2: 66 kg.
Sluit het venster; de nog niet opgeslagen invoer moet gelijk blijven. Gebruik
`invalid@example.invalid` voor de duidelijke bronfout of `revoked@example.invalid`
voor leesbare historie met geblokkeerde opslag. Dit zijn geen echte inloggegevens.

Volgende grens: een afzonderlijk toegelaten productintegratierun met echte lokale
PG17/GoTrue moet dezelfde view aan de serveractor en duurzame registraties binden.
De microproeftoestemming verleent die integratierun niet. Geen staging-mainmerge,
Pages-wijziging, owneracceptatie of live-vrijgave.
