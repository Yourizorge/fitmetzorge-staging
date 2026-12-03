# Check-inmoment: expliciet tijdvoorstel — 3 december 2026

**Code overgedragen aan Main; echte integratie INTEGRATION-PENDING.** Main bezit inmiddels `ui.js`, `panels.js`, `ui.css` en `meal_moment_preview.cjs` en integreert de training-UI. Deze levering overschrijft die bestanden niet meer.

De bestaande `edit/time`-actie heeft nu een controle vóór verzending. Die toont het actieve moment, een eventueel bestaand voorstel en het gekozen moment uit de ontvangen `allowedTimes`. De actie maakt uitsluitend een voorstel: bevestigen, eventuele Route A-trainergoedkeuring en toepassen blijven apart. Geen nieuwe agenda, tijdzone, scheduler of gezondheidsregel.

Andere onbewaarde velden blokkeren verzending. Annuleren bewaart alle waarden en herstelt focus op de eerste betrokken invoer. Ongewijzigde tijd/optie stuurt niets. Een eerdere onzekere aanvraag blijft behouden; een expliciete retry opent opnieuw de controle en verstuurt exact het oorspronkelijke object/ID. Een andere pending aanvraag wordt nooit vervangen.

Vóór adoptie controleert de UI de oorspronkelijke actor/werkruimte/sessiegeneratie, volgende revisie, exacte targetcadans/regel/base, nieuwe bronrevisie, ontbrekende goedkeuringen en behoud van fysieke plannen, records, herstelrijen, historie en bron-generatie. De bronhash wordt met de bestaande WebCrypto/canonical-helper uit het oorspronkelijke invalidate-materiaal berekend. Na de async digest worden huidige weergave, sessie en toegang opnieuw gecontroleerd. Een afwijkend antwoord geeft geen succes en behoudt invoer. Verse ingetrokken toestemming of sessieverlies verwijdert de oude editor met voorrang.

## Gericht bewijs

`supabase/.temp/checkin-time-review-20261203/agent3/tests-r2.json` + `tests-r2.txt`: **81/81 PASS, 0 skips, 6.571 s**, bron vóór/na gelijk. Selectie: `checkin_time_review.test.cjs` en `checkin_time_fixture.test.cjs`. Het zijn pure tests en echte ongewijzigde domeintransities in de synthetische procesgeheugenfixture, geen HTTP/Auth/PG-uitvoering.

R1 blijft bewaard: twee fouten in de nieuwe tests, daarna gecorrigeerd. De nutrition-tampertest benaderde een niet-bestaande `totals`-projectie; de access-loss-test verwachtte ten onrechte verwijdering van historische reviewmetadata uit een ingetrokken alleen-lezen weergave. Geen productieguard is voor deze testcorrecties versoepeld.

Main heeft het browserharnas uitgevoerd: **395 checks PASS over alle zes combinaties**. Tijdens deze uitvoering wijzigde Main uitsluitend gedeelde training-CSS; daarom blijft een finale herhaling op ongewijzigde bron **PENDING**. Deze ronde wordt niet als finale bronstabiele acceptatie gepresenteerd. Het harnas dekt NL/EN/DE licht/donker 375/1440, 200% CSS-zoom, keyboard, 44px-acties/overflow, andere onbewaarde invoer, 409, afwijkende teruglezing, originele lost-response retry, consent-/sessieverlies en expliciet confirm/apply. Geen vaste sleeps, forceclicks, impliciete registraties of automatische retry.

Voorkeuren **984** en progress **210** browserchecks zijn afzonderlijk door Main gemeld als PASS; deze resultaten en de 395 tijdflowchecks worden niet opgeteld bij de pure tests. Main heeft de synthetische HTTP-bodygrens afgestemd op de bestaande servergrens voor de echte vergelijkingsbundel; dat is een wijziging van Main, niet van deze handoff.

Alle bron- en testbestanden zijn nu bevroren onder Main's integratiebeheer. Alleen dit bestaande rapport is bijgewerkt; geen nieuwe bestanden, tests, processen of uitvoeringspogingen gestart. De eerdere handoffmanifesten blijven historische snapshots en zijn niet overschreven voor deze documentwijziging.

## Main-browserstart

Gebruik een **verse** eigen cohesion-preview: de voorkeuren-/progress-harnassen gebruiken deels dezelfde synthetische accountfamilies. Laat bestaande previews staan.

Vanuit de productwerkboom:

```powershell
$node = 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
$pw = 'C:/Users/Fitme/OneDrive/Documenten/Fit Met Zorge/Zip github fitmetzorge staging/fitmetzorge-staging-main/supabase/.temp/phase4fb-staging-deploy/supabase/.temp/phase6e-pinned-playwright-1561/node_modules/playwright'
& $node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18801 --profile=cohesion
# Tweede Main-terminal:
& $node _offline/phase6e_server_v1/checkin_time_review_browser.cjs http://127.0.0.1:18801 $pw supabase/.temp/checkin-time-review-20261203/main/browser-r1 msedge
```

Poort 18801 is slechts een voorstel. Main start/stopt de eigen preview (Ctrl+C); de agent start niets. De banner blijft expliciet: synthetische HTTP/Auth, servergeheugen, geen DB of duurzame opslag.

Handmatige route: log in als `notice1@example.invalid` / `fixture-only` op een verse preview, open Herstel, kies 20:00, controleer/annuleer en controleer opnieuw. Een onbewaarde herstelwaarde blokkeert verzending. Na een passende teruglezing opent de aparte link het voorstel; pas expliciete bevestiging en toepassing veranderen de actieve cadans. Een volledig ontbrekende bronreeks toont geen verzendbare tijdkeuze.

Selectors: `form[data-time] [name=at]`, `#checkin-time-review-dialog`, `[data-checkin-time-send]`, `[data-checkin-time-cancel]`, `[data-checkin-time-feedback]`, `[data-checkin-time-active]`, `[data-checkin-time-pending]`. Succes staat in `#message`, met aparte `[data-tab=review]`-link.

Nieuwe zelfstandige bestanden: `checkin_time_review.test.cjs`, `checkin_time_fixture.test.cjs`, `checkin_time_review_browser.cjs`, dit rapport. Staticlijsten, source inventories, traininghelpers, integratieregister en verdere gedeelde fixes zijn van Main.
