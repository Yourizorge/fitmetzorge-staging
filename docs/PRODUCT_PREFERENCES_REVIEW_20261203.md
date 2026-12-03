# Voorkeuren controleren en brongebonden opslaan — 3 december 2026

Basis: productbranch `product-parallel-next`, commit `e094cc2210f0387ca035f8faba674e5d319b4a7d`. Main meldt **984 browserchecks PASS** voor voorkeuren en afzonderlijk **210 PASS** voor progress. Deze aantallen worden niet opgeteld bij de pure tests; een aparte visuele acceptatie is hier niet geclaimd. Echte Browser → Auth → server → PG-integratie blijft **INTEGRATION-PENDING**.

## Gebruikershandeling

Instellingen toont de reeds opgeslagen taal, het thema en de weergave-eenheden. **Wijzigingen controleren** opent een dialoog met opgeslagen → gekozen per veld en de uitleg dat bronwaarden, invoereenheden, registraties en het fysieke plan niet veranderen. Niets wordt verstuurd door openen, kiezen, annuleren of Escape. Ongewijzigde waarden krijgen een uitleg en geen nieuwe aanvraag.

Alleen NL/EN/DE, licht/donker en metrische/imperiale weergave zijn beschikbaar. Dit hergebruikt `presentation.preferences`, de bestaande `domain.transition('preferences')` en `display.js`; geen systeemthema, nieuwe conversieformule, voorkeurbeleid of planning. De bestaande cohesion-preview ondersteunt voorkeuren al; hiervoor is geen fixture-allowlist uitgebreid. De afzonderlijk door Main gevraagde bronacties staan hieronder.

Annuleren bewaart alle keuzes en zet focus terug op het eerste gewijzigde veld. Andere onbewaarde velden blokkeren verzending; ze worden niet stilzwijgend weggegooid. De bestaande navigatiecontrole beschermt verlaten van Instellingen. Een andere onzekere aanvraag blijft intact en blokkeert een nieuwe voorkeurenaanvraag.

## Teruglezing en fouten

De oorspronkelijke actor, werkruimte, sessiegeneratie, volledige ontvangen bronweergave en werkruimteversie zijn vastgelegd. Vóór verzending moet die binding nog passen. Vóór adoptie van de teruglezing moeten actor/werkruimte/rol/capabilities, de exacte gekozen voorkeuren, revisie +1 en de exact aangevulde bestaande audit passen. Alle andere statevelden moeten gelijk blijven, inclusief fysieke plannen, records, bronhash, bronnen, historie, gezondheid en eventuele bestaande review/goedkeuring.

Pas daarna worden taal en thema uit deze expliciete opslag toegepast. Een HTTP 200 zonder passende teruglezing geeft **geen opgeslagen-status** en vervangt noch de huidige weergave noch de invoer. Een 409 bewaart de invoer. Een onbevestigde commit/readback blijft onzeker; deze controle is technische responseconsistentie, geen zelfstandig autorisatie- of uitvoeringsbewijs.

Een verloren antwoord behoudt het oorspronkelijke requestobject en ID. **Opnieuw proberen** opent eerst dezelfde controle; er volgt geen automatische POST. Annuleren bewaart request en herhaalknop. Expliciete bevestiging verstuurt exact de oorspronkelijke aanvraag. Gewijzigde keuzes/bron/versie blokkeren deze herhaling. Na een herladen pagina wordt geen verloren oorspronkelijke binding gereconstrueerd.

Verse ingetrokken toestemming, verdwenen werkruimte of sessieverlies heeft voorrang boven invoerbehoud: de oude private editor verdwijnt. Een expliciete serverafwijzing wegens toestemming wist eveneens de oude weergave. Late antwoorden van een oude sessie leveren geen adoptie of succes voor een nieuwe actor op. Er is geen wijziging aan Auth, serverautorisatie of automatische retries.

## Bestandsscope en selectors

Gewijzigd: `_offline/phase6e_server_v1/panels.js`, `ui.js`, `ui.css`.
Nieuw: `preferences_review.test.cjs`, `preferences_fixture.test.cjs`, `preferences_review_browser.cjs` en dit rapport.
Domein, frozen bronnen, protocol, check-inlogica, runtime en publieke assets zijn door deze levering niet gewijzigd. Inventories en integratieregister blijven bij Main. De later gevraagde previewaansluiting verandert alleen `meal_moment_preview.cjs` en de progress-delegatie in `panels.js`, met nieuwe `checkin_time_fixture.test.cjs`.

- Begin: `#tab-settings`, `form[data-preferences]`; velden `[name=language]`, `[name=theme]`, `[name=units]`.
- Dialoog: `#preferences-review-dialog`, kop `#preferences-review-title`.
- Acties: `[data-preferences-confirm]`, `[data-preferences-cancel]`.
- Status: `[data-preferences-feedback]`; succes buiten de gesloten dialoog in `#message`.
- Vergelijking: `[data-preferences-change="language|theme|units"]`, `[data-preferences-old="…"]`, `[data-preferences-next="…"]`.
- Onzekere aanvraag: bestaande `#message button` opent opnieuw de dialoog zonder directe POST.

## Aanvullende expliciete bronacties voor Main

De progressweergave delegeert aan `FMZProgressView.render(view, language)`. Ontbreekt die module in een oud pure-testharnas, dan verschijnt alleen een ontbrekend-weergavebericht; geen ongecontroleerde vergelijking. De expliciete `[data-compare]`-knop verschijnt uitsluitend bij een member met toestemming en beschikbare `comparisonExample`. Hij gebruikt de al bestaande UI-handler; alleen de klik verstuurt het bestaande `compare_window`.

De cohesion-allowlist ondersteunt nu `compare_window` voor Route B-members en gedeelde Route A-members, met exact `{bundle}` en de bestaande domeinvalidatie. Trainers en andere profielen krijgen deze actie niet. Route B krijgt ook de bestaande `training_session`- en `time`-editdomeinen; Route A behoudt uitsluitend `time`. Niets wordt vooraf vergeleken. De tests voeren de echte pure domeintransitie uit en tonen dat een latere herstelcorrectie de vergelijking verwijdert. Dit blijft synthetische procesgeheugenwerking, geen echte serverintegratie.

De preview roept daarnaast Main's `candidate_assets.cjs.mount(assets)` aan voor precies vier bestaande read-only frozen modelpaden. Er worden geen frozen bytes gekopieerd of gewijzigd. Main beheert deze helper, scriptvolgorde en overige staticlijsten.

Actuele aansluitingsronde: **162/162 PASS, nul skips, 2.592 s**, bronhashes en uitvoer in `supabase/.temp/preferences-review-20261203/agent3/source-actions-r3.json` en `.txt`. De oorspronkelijke R1-testfout blijft bewaard: het onafhankelijke verwachte domeinresultaat kreeg abusievelijk de view-projectie met `record.source`; de test verifieert en verwijdert nu exact dat afgeleide veld vóór vergelijking met de originele domeintransitie. Productvalidatie is niet versoepeld. Deze 162 overlappen de eerdere voorkeuren-/progress-tests en worden niet opgeteld.

De complete reviewflow voor check-inmoment (`edit/time`) is inmiddels apart geïmplementeerd en overgedragen aan Main; zie `PRODUCT_CHECKIN_TIME_REVIEW_20261203.md`. De fixture-allowlist alleen gold niet als voltooiing van die UI-flow. Main bezit nu de gedeelde UI-/previewbestanden en verdere integratie.

## Reproduceerbare controle

Pure testronde: **470/470 PASS, 0 failures, 0 skips, 9.933 s**. De negen geselecteerde bestanden bevatten nieuwe voorkeuren-/fixturetests en bestaande presentatie-, check-in-, voeding-, navigatie-, workout- en herstelregressies. Exacte selectie en bronhashes: `supabase/.temp/preferences-review-20261203/agent3/tests-r2.json`; originele uitvoer `tests-r2.txt`. R1 (197 PASS) blijft apart bewaard en wordt niet opgeteld. De daaropvolgende 984 browserchecks zijn afzonderlijk door Main als PASS gemeld.

Het browserharnas is geschreven, niet door deze agent uitgevoerd. Main gebruikt een **verse eigen** cohesion-preview zodat de fixtureaccounts niet door eerdere controles zijn verbruikt. Het script controleert zes NL/EN/DE × licht/donker × 375/1440-combinaties, keyboard/cancel, gemeten 44px-acties, overflow/labels en één desktop CSS-zoom200. Daarnaast: geen wijziging, expliciete opslag zonder presentatieherstel in het testscript, 409, afwijkende teruglezing, originele retry na verloren antwoord, ingetrokken toestemming, sessieverlies, andere actor en trainergrens. Screenshots gebruiken bestaande `captureStable`.

Vanuit deze productwerkboom, uitsluitend door Main:

```powershell
$node = 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
$pw = 'C:/Users/Fitme/OneDrive/Documenten/Fit Met Zorge/Zip github fitmetzorge staging/fitmetzorge-staging-main/supabase/.temp/phase4fb-staging-deploy/supabase/.temp/phase6e-pinned-playwright-1561/node_modules/playwright'
& $node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18799 --profile=cohesion
# In een tweede Main-terminal; de eerste preview blijft draaien:
& $node _offline/phase6e_server_v1/preferences_review_browser.cjs http://127.0.0.1:18799 $pw supabase/.temp/preferences-review-20261203/main/browser-r1 msedge
```

Poort 18799 is een voorstel voor Main; geen poort- of processtart door de agent. Stop uitsluitend deze eigen preview met Ctrl+C in de eerste terminal; laat andere previews staan. Het harnas sluit alleen zijn eigen browser.

Korte ownerroute:

1. Main start de bovenstaande verse preview en opent de loopback-URL.
2. Lees de banner: synthetische HTTP/Auth, serverwaarden alleen in procesgeheugen, **geen DB**.
3. Log in als `member@example.invalid` met `fixture-only` (dit account wordt niet door het nieuwe browserharnas gebruikt).
4. Open Instellingen en kies taal/thema/weergave-eenheden.
5. Open Wijzigingen controleren: vergelijk opgeslagen en gekozen; controleer de bron-/invoereenhedenuitleg.
6. Annuleer: keuzes blijven staan. Open opnieuw en bevestig expliciet.
7. Controleer de passende succesmelding en toegepaste taal/thema. Plan en registraties blijven dezelfde.
8. Stop alleen de eigen preview via Ctrl+C wanneer Main klaar is.

Geen browser-PASS, persistente serveropslag, echte Auth/PG of volledige appadmission wordt uit pure tests of deze fixturepreview afgeleid.
