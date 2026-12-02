# Samenhang: navigeren met onopgeslagen invoer

## Selectie vóór implementatie

Basis: `ff7b85f85110ad8a9eac5915c3475740b3c97eb9`, schone productwerkboom,
branch `product-parallel-next`. Agent3 bezit UI/preview/tests en dit rapport;
Agent4 bezit het integratieregister en onafhankelijke contracttests/integratieplan.
Geen registerwijzigingen door Agent3.

Gebruikersprobleem: `ui.js::openTab`, `#workspace.onchange` en `#lang.onchange`
roepen direct `render()` aan. Daardoor verdwijnen gewijzigde herstel-, intake-
of 6E-12 setvelden zonder bewuste keuze. Een gedeeltelijk voorbereid eetmoment
en een onzekere aanvraag vragen eveneens een duidelijke overgang tussen schermen.

Masterplan: `MASTER_BUILD_PLAN.md:792` (consumentennavigatie), `:806–808`
(volledige mobiele ledenflow), `:1004–1025` (Training/registratie en offline-safe
gedrag). De nieuwe gebruikershandeling verbindt bestaande onderdelen: van
gewijzigde invoer naar een ander onderdeel, andere werkruimte of andere taal,
met een expliciete keuze om te blijven of uitsluitend onopgeslagen scherminvoer
te verlaten. Er wordt niet automatisch opgeslagen of verzonden.

Acceptatie: annuleren/Escape bewaart exacte waarden inclusief leeg/nul en
checkboxen; terugkeer focust het betreffende invoerveld. Expliciet doorgaan
navigereert eenmaal, behoudt opgeslagen IndexedDB-concepten en onzekere aanvragen,
en beweert geen bevestiging van die aanvragen. Dialogen mogen niet doorwerken
na account-, bron- of sessiewisseling. Logout/401 blijven onmiddellijke
veiligheidsacties. NL/EN/DE, thema's, mobiel/desktop, toetsenbord en 200% zoom.

Backendafhankelijkheid: bestaande routes en autorisatie blijven ongewijzigd.
De nieuwe navigatie heeft geen eigen backendmutatie. Eén bestaand previewprofiel
wordt uitgebreid om herstelconcepten, bestaande voorstellen, consent en de
6E-12 werkruimte in dezelfde kandidaat te bekijken. HTTP/Auth is gesimuleerd;
serverstaat leeft in procesgeheugen, bestaande lokale concepten in echte IndexedDB.
Actuele echte PG/Auth-integratie blijft INTEGRATION-PENDING.

Uitgesloten: nieuwe backend, 6E-21, echte leden/AI, hosted, proofuitvoering,
stackstart, CI, main/Pages, commit/push door Agent3. Oude features/receipts blijven
behouden. Hieronder staat de oplevering van deze vooraf vastgelegde selectie.

## Geïmplementeerde flow

Normale tab-, werkruimte- en taalwissels gebruiken nu dezelfde navigatiecontrole.
Werkruimtekaarten (`data-workspace`) en de werkruimtekiezer delen dezelfde
`openWorkspace`-route. Ook de expliciete verbindingsknop vraagt bij open invoer
of een onzekere aanvraag eerst dezelfde bewuste keuze, vóór één bestaande GET.
De UI vergelijkt actuele formulierwaarden met de gerenderde oorspronkelijke
waarden, inclusief checkboxen, selecties, null/leeg versus nul en ongeldige
gedeeltelijke nummerinvoer. Een klik op de reeds actieve tab herschrijft de
pagina niet. Themawissels veranderen geen invoer en vragen geen bevestiging.

Bij open invoer kiest de gebruiker tussen blijven en expliciet doorgaan zonder
de scherminvoer op te slaan. Werkruimte- en taalselectors blijven tot die keuze
op hun oorspronkelijke waarde staan. Blijven/Escape behoudt de exacte invoer
en focust het eerste gewijzigde veld. Doorgaan voert alleen de gekozen
navigatie uit; er is geen save/POST, automatisch concept of verwijdering.
Een nog niet verzonden eetmomentkeuze wordt alleen na expliciet doorgaan gesloten.
Een al verzonden voorstel blijft een afzonderlijk serverobject.

Een bestaand `pendingRequest` krijgt een aparte waarschuwing en blijft exact
dezelfde aanvraag. Navigeren bevestigt of annuleert deze niet. Opgeslagen
IndexedDB-concepten worden niet gelezen of gewijzigd door de navigatiecontrole.
Hun bestaande vergelijking, lokale vervanging en afzonderlijke verzending
blijven beschikbaar via de bestaande queue-UI. Scherminvoer is daarmee duidelijk
onderscheiden van een daadwerkelijk lokaal opgeslagen concept.

De keuze is gebonden aan de oorspronkelijke view, actor, werkruimte, broninhoud,
sessie-epoch en tab. Veranderde of verwijderde dialogen kunnen geen oude
navigatie uitvoeren. Tijdens een lopende request/login/logout wordt geen nieuwe
navigatie gestart. Logout, 401 en sessie-invalidering blijven veiligheidsacties
en worden nooit door een bewaarprompt tegengehouden.

Deze controle beschermt de genoemde navigatieroutes en expliciete verbindingsknop. Zij verandert geen
serveropslag, conflictresolutie, requestretry, browser-reload of sessieautoriteit.
De bestaande HTTP-/retrycode en automatische Auth-locks blijven ongewijzigd.
Annuleren van een verbindingscheck geeft nul GETs; doorgaan start één bestaande
check zonder POST. Een leesfout behoudt de oude invoer; een onzekere aanvraag
en het opgeslagen lokale concept worden door die check niet verwijderd.

## Samenhang en bewijsniveau

Het nieuwe `cohesion`-profiel hergebruikt de bestaande previewserver en echte
app-HTML/scripts. Eén synthetisch lid heeft een primaire ledenwerkruimte en een
afzonderlijke oorspronkelijke 6E-12 registratiewerkruimte. Bestaande accountrollen
blijven consistent; trainers krijgen geen ledenregistratiewerkruimte. Er is
geen tweede nagebouwde demonstratie-interface.

| Onderdeel in gedeelde review | Wat wordt uitgevoerd | Bewijsgrens |
| --- | --- | --- |
| Navigatie bij open invoer | Werkelijke bestaande UI, lokale controle en expliciete keuze | Geen opslag-/autorisatiebeslissing |
| Concept/conflictvergelijking | Bestaande queue met echte IndexedDB en expliciete nieuwe conceptversie | HTTP/Auth en bronwijziging synthetisch |
| Verbinding en verloren antwoord | Bestaande readback/retry-UI, vaste foutdoubles | Geen echte Auth-/netwerktoelating |
| Trainerfilter | Bestaande toegewezen-workspaceprojectie/filter | Gesimuleerde toewijzing |
| Historie en finish12 | Bestaande oorspronkelijke snapshot en pure `workout12`-transities | Procesgeheugen, geen duurzame PG-opslag |
| Eetmoment en consent | Bestaande UI en pure domeinactie | Voorstel/actief plan/werkruimtetoestemming blijven afzonderlijk |

De volledige integratiematrix en echte backendtestvoorbereiding blijven bij
Agent4 in het bestaande register. Dit rapport is geen tweede masterplan.
Actuele echte productintegratie: **INTEGRATION-PENDING**, `READY=false`.

## Gerichte tests en bronfreeze

**305 pure tests PASS, 0 fouten, 0 skips**, Node-duur 10,082s. Browser-syntaxcheck
exit 0. Selectie: `navigation_review.test.cjs`, `workout_finish.test.cjs`,
`consent_review.test.cjs`, `meal_moment.test.cjs`, `registration_history.test.cjs`,
`ui_session.test.cjs`, `offline_queue_ui.test.cjs`, `trainer_directory.test.cjs`,
`connection_status.test.cjs`. Deze selectie overlapt historische producttests;
oude totalen worden niet opgeteld.

Originele receipt en stdout/stderr:
`supabase/.temp/product-cohesion-20261202/agent3/tests-r2.json`,
`tests-r2.stdout.txt`, `tests-r2.stderr.txt`. Zij bevatten actuele bronhashes
vóór/na, exitstatus en de exacte selectie. DOM-doubles en pure domeintransities
zijn geen echte browser/PG/Auth-proef.

**Actuele browsercontrole r2: 342 echte Edge-browserchecks PASS**, zes NL/EN/DE
licht/donker-combinaties op 375/1440px, 200% CSS-layoutzoom en toetsenbordcontrole.
Deze bron omvat ook de guards voor werkruimtekaarten en de expliciete verbindingsknop.
Exit 0, UI-bron ongewijzigd tijdens de run. Originele receipt, stdout/stderr en
screenshots: `supabase/.temp/product-cohesion-20261202/main/browser-20261202T180839Z/`.
**Main's visuele review van r2: PASS**, NL licht 375px en DE donker 1440px:
leesbare dialoog, afbrekende knoppen zonder horizontale overflow, duidelijke
keuze tussen blijven en scherminvoer verlaten, correcte simulatiebanner.
Receipt: `supabase/.temp/product-cohesion-20261202/main/visual-review-r2.json`.
Dit is geen fysieke telefoontest. De verse reviewpreview draait op 18784.
Main voegde na deze run twee onafhankelijke contracttests aan de inventarissen
toe; er wijzigde daarbij geen UI-code. Dit rapport claimt geen browseruitvoering
van die aanvullende inventariswijziging.

De eerdere 302 pure tests en onderstaande 312 browserchecks blijven historisch;
zij worden niet bij de actuele **305 pure tests / 342 browserchecks** opgeteld.

**Historische browserbron: 312 echte Edge-browserchecks PASS**, zes NL/EN/DE licht/donker,
375/1440px-combinaties, 200% CSS-layoutzoom, native toetsenbord/focus en bbox-
asserties; zeven screenshots. Exit 0, bron vóór/na ongewijzigd.
**Main's visuele inspectie: PASS** op NL licht 375px en DE donker 1440px:
leesbare afbrekende knoppen, geen overflow, correcte simulatiebanner en uitleg.
De route verbindt de bestaande onderdelen en controleert echte
IndexedDB-behoud, één expliciete synthetische bronwijziging per combinatie,
geen automatische retry en dezelfde oorspronkelijke onzekere aanvraag.
Originele browserreceipt, stdout/stderr en screenshots:
`supabase/.temp/product-cohesion-20261202/main/browser-20261202T175839Z/`.
Pure tests en browserchecks zijn afzonderlijke bewijslagen, geen
opgeteld uniek totaal. Actuele eigen bestanden/hashes voor de nieuwe browserrun:
`supabase/.temp/product-cohesion-20261202/agent3/MANIFEST-prebrowser-r2.json`.
**Agent4's onafhankelijke review is afgerond**, zoals door Main bevestigd:
27 handlerchecks met doubles, 8 pure checks en 17 protocolchecks. Dit zijn
afzonderlijke selecties uit het integratiedocument; zij worden hier niet
opgeteld bij de 305 pure tests of 342 browserchecks en bewijzen geen echte PG/Auth-integratie.

## Preview en demonstratie

Vanuit de productwerkboom met de bestaande Node-runtime:

```text
node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18784 --profile=cohesion
```

Alleen `http://127.0.0.1:18784` op de uitvoerende machine. Main start en beheert
de preview. Stop alleen deze instantie met Ctrl+C in de eigen terminal;
laat bestaande previews op 18774/18776/18778/18780/18782 ongemoeid. De banner vermeldt
gesimuleerde HTTP/Auth en procesgeheugen zonder duurzame database.

Ownerreview: **`member@example.invalid` / `fixture-only`**. Browseraccounts zijn
afzonderlijk `cohesion1..6` en `next1..6`; het ownerreview-account blijft ongebruikt.

1. Meld aan, kies taal/thema en ga naar Herstel.
2. Wijzig een waarde zonder op te slaan en kies Voeding. Lees de bewaarkeuze.
3. Kies Blijven of Escape: exacte invoer en focus blijven behouden.
4. Kies een andere taal of werkruimte: ook deze keuze wacht op expliciete toestemming.
5. Kies bewust Doorgaan naar de 6E-12 werkruimte; dit slaat oude scherminvoer niet op.
6. Wijzig een setveld, bekijk historie en keer terug. De setinvoer blijft behouden;
   workout afronden blokkeert zolang die invoer niet bewust is opgeslagen.
7. Annuleer, of sla bewust op en rond de opgeslagen registratie afzonderlijk af.
8. Ga in de primaire werkruimte naar Voeding, bereid een eetmomentvoorstel voor
   en navigeer weg: Blijven behoudt de keuze, Doorgaan sluit alleen het lokale conceptscherm.
9. Bekijk bij Account de bestaande gevolgencontrole voor consent; annuleren verstuurt niets.
10. Log uit. De volgende account krijgt geen oude scherminvoer, dialoog of accountconcepten.

Main-browsercommando:

```text
node _offline/phase6e_server_v1/navigation_review_browser.cjs http://127.0.0.1:18784 <playwright-module> <repo-ignored-output> msedge
```

Optioneel `--first`. Screenshots gebruiken de bestaande stabiele capturefunctie;
geen forceclicks, synthetische DOM-clicks of blinde sleeps. De conflict-/offline-
foutdoubles zijn expliciet testopbouw, geen echte backenduitvoering.

## Bestanden en volgende grens

Agent3 schrijft uitsluitend `_offline/phase6e_server_v1/ui.js`, `ui.css`,
`panels.js`, `meal_moment_preview.cjs`, `navigation_review.test.cjs`,
`navigation_review_browser.cjs`, `connection_status.js`, `ci.py`, `release_train.py`
en dit rapport. De gerichte uitbreiding naar `connection_status.js` is door Main
geautoriseerd voor uitsluitend de expliciete verbindingsknop.
Agent4 bezit register, onafhankelijke contracttests en integratieplan.
Broninventarissen noemen de nieuwe test/browser expliciet. Geen nieuwe runtime-
assetroute of serviceworker-accountcache toegevoegd.

Main heeft de definitieve broninventaris gecontroleerd: **96/96 Python-tests
PASS** in 15,733 seconden, bron vóór/na gelijk. Selectie: workday_release,
release_train, release_packet, protocol en product_cohesion_contract. De 17
protocol- en 27 handler/adaptertests zijn hierin opgenomen; niet extra optellen.
Receipt: `supabase/.temp/product-cohesion-20261202/main/final-lf-tests/receipt.json`.
De eerdere 95/96-run bleef bewaard als Windows-temp-padfout; een korter genegeerd
pad loste dit op zonder productcodewijziging. De CI-/release-inventarissen hebben
hun oorspronkelijke LF-regelafbreking terug; alleen de bedoelde regels verschillen.
Het actuele voorbereide integratieplan bindt 104 bronnen en beide inventarissen
afzonderlijk. Geen echte stack of integratierun gestart.

De taakgebonden bron wordt uitsluitend op `product-parallel-next` vastgelegd en
gepusht. Echte server-/Auth-/PG-integratie
volgt alleen na de afzonderlijke uitvoeringsgate; de route-/listenerdiagnose
vervangt die integratie niet. Geen main/Pages, hosted, stackstart, extra agent,
real-member AI of externe API-uitvoering door Agent3.
