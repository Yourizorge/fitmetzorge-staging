# Voedingsplan: product en portie controleren

Uitgangspunt: productbranch `product-parallel-next`, `4ce1bfc028ed0672f84acbab2c82bf85415ae8b4`. Bestaande 6E-17/18-bediening; geen nieuwe voedingsnorm of doelberekening. Deze levering wijzigt alleen `panels.js`, `ui.js`, `ui.css`, voegt `nutrition_plan_review.test.cjs` toe en dit rapport. Main beheert previewaansluiting, browserharness, inventaris en integratieregister.

## Gebruikershandeling

Voeding toont het **actieve plan** en een eventueel **voorstel dat nog niet actief is** afzonderlijk. De kaarten tonen uitsluitend ontvangen totalen, maaltijd- en productwaarden, bronversies en het ontvangen verschil met het bestaande doel. Een negatief verschil, bijvoorbeeld −75 kcal, blijft negatief zichtbaar; er volgt geen correctie. Brondetails bevatten de bestaande doelbron. Dit zijn geplande waarden, geen gegeten registraties.

Een product-/portiewijziging opent eerst een controle met oud product/versie/gram en nieuw product/versie/gram. De selectiekeuze neemt grenzen uit de ontvangen catalogusregel en productcategorie over, maar verandert de gramwaarde niet. Leeg wordt niet nul. Annuleren bewaart selectie, invoer en focus. Bij andere onbewaarde velden is een expliciete verwerpkeuze nodig; deze velden worden niet meegestuurd.

Verzenden gebruikt de bestaande `edit`-actie. Het actieve plan verandert niet. Het ontvangen voorstel bekijken, bevestigen en toepassen blijven afzonderlijke bestaande handelingen. Oude `nutrition_portion`-aanvragen blijven ondersteund en nemen het product uit hun vastgelegde bronrij.

## Controle vóór UI-adoptie

Een HTTP 200 alleen is geen bevestiging. De UI controleert vóór hertekenen actor, werkruimte, sessiegeneratie, versie, bronmetadata, aanvraagtype, productversie, portie, voorstelbasis en ingetrokken eerdere goedkeuringen. Actief plan, historie, registraties, klachtstatus, voltooiing en overige niet-betrokken gegevens moeten behouden blijven.

Ontvangen voedingswaarden worden gecontroleerd met de bestaande exacte 6E-17-semantiek: per-100-bron × gram / 100 zonder afronding, gehele veilige getallen, maaltijd-/plansommen en verschil met de ontvangen doelbron. De onafhankelijke tests vergelijken dit met `nutrition-rules-demo/model.js` (`amount` en `sum`). Dit is consistentiecontrole van bestaande gegevens, geen nieuwe calorieformule, aanbeveling of gegenereerd doel. De getoonde waarden blijven de ontvangen waarden; ontbrekende waarden worden niet ingevuld.

Een afwijkende teruglezing wordt niet geadopteerd, houdt invoer vast en geeft geen succesclaim. Toestemmingsverlies of een verdwenen werkruimte heeft voorrang: de oude editor wordt verwijderd of de ingetrokken, alleen-lezen weergave overgenomen. Bij een verloren antwoord blijft de oorspronkelijke aanvraag onzeker; alleen expliciete herhaling verstuurt dezelfde aanvraag. Geen automatisch opnieuw proberen.

De bronbinding is een technische consistentiecontrole, geen zelfstandige autorisatie of cryptografisch bewijs van echte serveruitvoering. De bestaande Auth-/HTTP-controles blijven leidend. PlanSummary, herstel, login, backend, frozen modellen, migraties en publieke assets zijn door deze agent niet gewijzigd.

## Gerichte uitvoering

**268 pure tests PASS, nul failures/cancelled/skips**, Node-duur 4,714 s. Dit omvat 92 voedingstests plus bestaande herstel-, sessie-, navigatie- en presentatiecontroles. Niet optellen met eerdere losse testuitvoeringen.

Originele brongebonden uitvoer staat in het ignored pad:

- `supabase/.temp/nutrition-plan-review-20261203/agent3/tests-r1.json`
- `supabase/.temp/nutrition-plan-review-20261203/agent3/tests-r1.stdout.txt`
- `supabase/.temp/nutrition-plan-review-20261203/agent3/tests-r1.stderr.txt`

Node eindigde met exit 0 en de bronhashes voor/na zijn gelijk. Pas na duurzaam schrijven van deze bestanden mislukte het afdrukken van een Unicode-vinkje naar de Windows-cp1252-console. Dat is een rapportagefout van de omhullende opdracht, geen testfalen; de oorspronkelijke uitvoer blijft bewaard.

Tests omvatten onder meer null/lege waarden, grenzen, ongeldige versies, oude bron/sessie, consent, gewijzigde andere velden, behoud van andere invoer, late antwoorden, behouden aanvragen, verkeerde teruglezing, vervalste maar gehele voedingswaarden, overflow/afronding, NL/EN/DE en het verschil tussen actief en voorstel. De echte pure domeintransitie blijft ongewijzigd.

Na Main-review zijn twee gerichte correcties uitgevoerd: de productselector en graminvoer staan op mobiel in twee gridkolommen met de knop op een eigen volle rij; de ongewijzigde product-change-listener staat bij de overige listeners. Daardoor executeert de bestaande workout-testextractie geen losstaande listenerregistratie. De oude harness en zijn assertions zijn niet aangepast. De oorspronkelijke Main-brede rode receipt blijft behouden.

**Gerichte selectie na deze correcties: 135/135 PASS, nul skips**, 3,328 s procesduur: dezelfde 92 voedingstests plus 43 bestaande workout-finishtests. Receipt/stdout/stderr: `supabase/.temp/nutrition-plan-review-20261203/agent3/tests-r2.*`; bronhashes voor/na gelijk. Niet optellen met de eerdere 268-testsselectie.

**Browser/visuele acceptatie: finale hercontrole bij Main.** Main rapporteerde 482 functionele browserchecks PASS op de eerdere stabiele bron, maar constateerde te smalle mobiele invoervelden. Die oude functionele PASS is geen finale visuele acceptatie; de oorspronkelijke receipt blijft historisch. Main meet de nieuwe kolombreedtes in de hercontrole. Deze agent start geen browser, preview, database, Auth-stack, CI of hosted verbinding. Pure VM-handlerdoubles zijn geen browser- of integratiebewijs. De bestaande gezamenlijke preview gebruikt expliciet synthetische HTTP/Auth en procesgeheugen. Echte Browser → Auth → server → PG-integratie blijft afzonderlijk pending.

## Selectors voor onafhankelijke browsercontrole

- `form[data-portion="0:0"]`, `[name="food"]`, `[name="grams"]`
- `#nutrition-plan-review-dialog`, `#nutrition-plan-review-title`
- `[data-nutrition-plan-send]`, `[data-nutrition-plan-cancel]`
- `[data-nutrition-plan-discard]`, `[data-nutrition-plan-feedback]`
- `[data-nutrition-plan-active]`, `[data-nutrition-plan-pending]`
- Kaarttotalen: `> p > [data-nutrition-total="energy|protein|carb|fat"]`; `data-value` is de ontvangen gehele millieenheid.
- `[data-nutrition-difference]`, `[data-nutrition-meal-total]`, `[data-nutrition-item-total]`, `[data-nutrition-target]` gebruiken eveneens de ontvangen `data-value`.
- `[data-nutrition-plan-unavailable]` verklaart ontbrekende/verouderde bewerkingsbronnen.
- `[data-tab="review"]` opent het afzonderlijke bestaande voorstelpad.

## Lokale review — negen stappen

1. Vanuit deze productwerkboom kiest Main een vrije loopbackpoort, bijvoorbeeld: `node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18792 --profile=cohesion`. Bestaande previews blijven staan.
2. Open `http://127.0.0.1:18792`. Controleer de banner: synthetische HTTP/Auth, procesgeheugen, geen echte database.
3. Meld aan als `member@example.invalid` met `fixture-only` voor handmatige review. De volledige Main-browser gebruikt eigen verse fixtureaccounts.
4. Open Voeding. Controleer actief plan, ontvangen product-/maaltijdtotalen en brongegevens. Verander de eerste rij van rijst 200 g naar aardappel 250 g.
5. Open de controle en annuleer: geen POST, waarden en focus behouden. Wijzig daarna ook een tweede veld en controleer de expliciete verwerpkeuze.
6. Vraag expliciet het voorstel aan. Actieve kaart en oude registraties blijven behouden; de tweede kaart toont het nog niet actieve voorstel met ontvangen waarden.
7. Open Voorstel. Bevestig en pas afzonderlijk toe. Historisch herstellen gebruikt opnieuw het bestaande voorstel/goedkeuringspad en maakt een nieuwe versie.
8. Main voert `nutrition_plan_review_browser.cjs` uit met bestaande Playwright/Edge, zijn loopback-URL en een nieuw ignored outputpad. NL/EN/DE, licht/donker, mobiel/desktop/toetsenbord, conflict, verloren antwoord, verkeerde teruglezing en sessieverlies staan in de vooraf vastgelegde Main-cases. Deze harness bevat geen zoomcontrole.
9. Stop uitsluitend de zelf gestarte preview met Ctrl+C. Pure reproductie: `node --test --test-concurrency=2 --test-timeout=15000 _offline/phase6e_server_v1/nutrition_plan_review.test.cjs _offline/phase6e_server_v1/recovery_review.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs _offline/phase6e_server_v1/navigation_review.test.cjs _offline/phase6e_server_v1/presentation_session.test.cjs`.
