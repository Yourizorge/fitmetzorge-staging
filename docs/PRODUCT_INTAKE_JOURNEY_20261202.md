# Trainingsmogelijkheden wijzigen en een nieuw plan beoordelen

Vooraf gekozen vanaf `18e0737`: de bestaande Route B-intake verbinden met een expliciete gevolgencontrole en de bestaande afzonderlijke stappen `intake` → `build` → `confirm` → `apply`. Masterplan: Onboarding And Goal Engine (trainingsmogelijkheden/beschikbare dagen); bestaand integratieregister pakketten 15 (editable B intake) en 18 (joint review).

De UI had al alle invoervelden, maar verstuurde het formulier direct en kon `build` uitvoeren terwijl gewijzigde velden nog niet bewaard waren. De gedeelde cohesion-preview ondersteunde `intake/build` nog niet. Dit pakket vult die bestaande gebruikersketen aan; geen nieuw backendmodel of trainingsregel.

Schrijfset: bestaande `panels.js`, `ui.js`, `ui.css`, `meal_moment_preview.cjs`, nieuwe gerichte `intake_journey.test.cjs` en `intake_journey_browser.cjs`, dit rapport. Main beheert broninventaris/register en browser/commit. Andere agentbestanden, waaronder `selected_security.py`, blijven ongemoeid.

Werkelijke PG/Auth-integratie blijft **INTEGRATION-PENDING**. UI/preview gebruiken uitsluitend synthetische gegevens en de bestaande pure domeintransities. Geen training/timer/frozenwijziging, 6E21 uit.

## Gebruikershandeling

Het bestaande intakeformulier blijft de enige invoerroute. De knop Controleer wijzigingen toont oude en nieuwe waarden plus de consequentie voor een eventueel eerder voorstel. Annuleren/Escape behoudt alle invoer en focust het eerste gewijzigde veld. Een leeg numeriek veld wordt niet stilzwijgend nul. Onbekende voedingsbronwaarden worden niet aangevuld.

Bewaren gebruikt uitsluitend `intake`; passende readback moet exact dezelfde ingevoerde trainings-/voedingsbron, dezelfde actor/werkruimte, de volgende werkruimteversie en ongewijzigd actief plan/historie tonen. Een oud voorstel wordt door de bestaande domeintransitie ongeldig. Daarna is `build` een aparte actie met eigen controle. Onbewaarde velden of een al openstaand voorstel blokkeren deze knop zonder POST. Alleen bestaande serverregels mogen een gezamenlijk voorstel produceren. `confirm` en `apply` blijven afzonderlijke bestaande acties; toepassing maakt een nieuwe planversie.

De dialoog is gebonden aan volledige gelezen view, formulierwaarden en sessie-epoch. Een pending aanvraag blijft identiek behouden; er komt geen nieuwe aanvraag, autosave of verborgen retry. Bekende afwijzing bewaart de invoer. HTTP200 zonder passende readback is geen bevestiging. Sessie-/accountwissel kan een oude dialoog niet laten verzenden of een late uitkomst voor een ander account tonen.

## Aanvullende bewezen presentatieregressie

Main reproduceerde werkelijk in Edge: EN/donker sprong na één connection-check GET, zonder action-POST, terug naar NL/licht. Origineel bewijs blijft in `supabase/.temp/notices-main-20261202/presentation-repro.json`; geen overschrijving.

De minimale correctie zit in `refresh`: binnen dezelfde accountsessie blijft de actuele toolbarpresentatie behouden. Eerste login/actorwissel gebruikt beschikbare servervoorkeuren. Alleen een expliciete `preferences`-actie vraagt bij readback om servervoorkeuren opnieuw toe te passen. De fix introduceert geen storage, nieuwe write of automatische opslag van de toolbar. De bestaande offline-shellcode blijft ongewijzigd.

De nieuwe browserrunner stelt presentatie alleen als expliciete gebruikerskeuze na login in. Na connection-check, intakebewaring, build, confirm en apply wordt gecontroleerd zonder herstelactie. De intakeaccounts hebben bewust NL/licht op de server, zodat EN/DE/donker werkelijk afwijkende toolbar-keuzes zijn. Expliciet opslaan onder Instellingen krijgt een aparte controle en precies één bestaande `preferences`-POST.

## Gerichte tests en bronfreeze

**Eerdere gerichte selectie R7: 216 PASS, 0 failures, 0 skips, 54,4 s.** De acht bestanden zijn `intake_journey`, `presentation_session`, `notification_review`, `cohesion_route_a`, `navigation_review`, `ui_session`, `offline_queue_ui` en `connection_status` (`*.test.cjs`). Dit is geen optelling met de eerdere 41 intake- of 13 presentatietests en geen claim dat de gehele app/PG-integratie opnieuw is uitgevoerd.

Brongebonden receipt: `supabase/.temp/product-intake-20261202/agent3/tests-r7.json` met originele stdout/stderr. Browser-syntax PASS staat in dezelfde receipt. R2/R3/R4a/R5/R6 blijven historisch: gecombineerde runs overschreden de lokale limiet of waren onvolledig; die zijn geen volledige PASS. R5 overlapt de gerichte presentatiefix en telt niet als bewijs voor de finale gehele bronset.

Testsetup bouwt de grote cohesion-fixture nu eenmaal per betrokken testbestand. Route A-mutaties gebruiken afzonderlijke bestaande actor-/werkruimteparen; meldingen-tests gebruiken onafhankelijke viewclones en één expliciete muterende testcase. Geen asserties, scenario's, productieguards of tijdslimieten verwijderd/verhoogd. De timer blijft 60 seconden per testproces; R7 begrenst parallelle workers tot twee.

Nieuwe tests: `intake_journey.test.cjs`, `presentation_session.test.cjs`; nieuwe browserrunner: `intake_journey_browser.cjs`. Bestaande `notification_review.test.cjs` en `cohesion_route_a.test.cjs` bevatten uitsluitend de beschreven setupoptimalisatie. Main beheert `ci.NEW`/release-inventaris. Andere agentbestanden worden niet teruggeschreven of meegeclaimd.

**UI/preview/browserbron frozen voor Main. Echte browser- en visuele controle PENDING.** Zes NL/EN/DE × licht/donker × 375/1440-combinaties, 200%-zoom, toetsenbord/bbox, invoerbehoud, lost reply/exact retry, sessieverlies, ontbrekende bron, rollen/accountscheiding en Instellingenvoorrang staan in de runner. Geen browserrun door deze agent.

## Lokale review — maximaal tien stappen

Aanvullende startupcorrectie vóór deze browserreview: de oude cohesion-factory bouwde alle 67 synthetische accounts vooraf. Gemeten factorytijd was 9.312 ms. De preview maakt nu uitsluitend de opgevraagde geregistreerde eigenaar aan; gedeelde Route A-eigenaars en hun receipts blijven één gedeelde toestand, ook wanneer de trainer eerst leest. Nieuwe gemeten factorytijd: 1,35 ms; moduleladen circa 593 ms, eerste eigen intake-/workoutviews circa 500 ms. Dit zijn pure lokale constructormetingen zonder listener; daadwerkelijke HTTP-start binnen de ongewijzigde vijf seconden blijft ter controle door Main.

**Eerdere startup-/vertalingsregressie R9: 234 PASS, 0 failures, 0 skips; 25,359 s procesduur.** Receipt: `supabase/.temp/product-intake-20261202/agent3/tests-r9.json`, met originele stdout/stderr en bronhashes. Selectie: `preview_lazy`, `intake_journey`, `notification_review`, `cohesion_route_a`, `workout_finish`, `consent_review`, `meal_moment`, `presentation_session`. Niet optellen met R7. Zeven nieuwe lazy-tests dekken nul eager fixtures, exact-owned initialisatie, trainer/member-volgorde, onbekende accounts, historisch consent, workout nul/null en een fresh child zonder listener binnen vijf seconden. Main neemt `preview_lazy.test.cjs` op in de inventaris.

De intakecontrole gebruikt nu bestaande `display.caption`-vertalingen voor doel, ervaring en materiaal. Allergiegegevens tonen gelokaliseerd bekend/ontbrekend plus veilig ge-escapete waarden, zonder JSON-object of bronmutatie. R8 blijft bewaard als 231 PASS/3 FAIL: de drie nieuwe testasserties matchten ten onrechte het geldige HTML-attribuut `role="status"`; R9 controleert specifiek JSON-sleutels met dubbele punt, zowel rauw als HTML-ge-escapet. Geen runtimewijziging voor deze testcorrectie. UI, preview en browsercode zijn bevroren; echte browser/visuele controle blijft PENDING.

1. Vanuit deze productworktree: `node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18788 --profile=cohesion`. Laat oudere previews draaien; stop alleen dit eigen proces met Ctrl+C.
2. Open `http://127.0.0.1:18788`. De banner benoemt synthetische HTTP/Auth en alleen servergeheugen, zonder database of duurzame opslag.
3. Gebruik `member@example.invalid` / `fixture-only` voor handmatige review. De browser gebruikt afzonderlijk `intake1..6`, `lostintake1..6`, `invalidintake1..6`.
4. Kies Intake; vervang bijvoorbeeld maandag door dinsdag. Laat de overige bewaarde trainings- en voedingsvelden staan.
5. Controleer wijzigingen; annuleer eenmaal en controleer exact invoerbehoud. Bewaar daarna expliciet. Het actieve plan mag niet veranderen.
6. Maak afzonderlijk een voorstel. Ontbrekende/ongeldige bron blijft geblokkeerd; de fixture `invalidintake1` heeft expliciet een ontbrekend voedingsdoel.
7. Open Voorstel, bevestig en pas afzonderlijk toe. Alleen toepassen wijzigt de actieve planversie; Historie blijft behouden.
8. Kies EN/donker in de toolbar en controleer de verbinding. Taal/thema moeten blijven, zonder action-POST. Expliciet opgeslagen Instellingen mogen daarna voorrang krijgen.
9. Main-browser: `node _offline/phase6e_server_v1/intake_journey_browser.cjs http://127.0.0.1:18788 <bestaand-playwright-pad> <worktree/supabase/.temp/output> msedge [--first]`. Een herhaalde volledige run vraagt een verse preview vanwege gewijzigde synthetische testaccounts.
10. Pure tests gebruiken bestaande Node/Python; `FMZ_PYTHON` wijst voor de onafhankelijke outboxcontrole naar de bestaande Python-executable. Geen installatie, stackstart, CI, hosted uitvoering of nieuwe accounts buiten de fixture.

## Grens

Correctie na Main-browser `intake-r2` (originele FAIL bewaard): de gerenderde checkboxvolgorde voor materiaal is `dumbbell,mat,band`, terwijl de huidige verse intake-fixture `mat,dumbbell,band` bewaart. De oorspronkelijke vergelijking zag dat als onbewaarde invoer. `intakeData` behoudt nu voor days/equipment/favorites/excluded de exact gekloonde bronarray wanneer waarden én multipliciteit gelijk zijn. Geen sortering of deduplicatie van bronnen. Toegevoegde, verdwenen of vervangen waarden/duplicaten blijven zichtbaar als wijziging en worden niet stilzwijgend gecorrigeerd. Het zichtbare selectlabel voor `allergyStatus` gebruikt de bestaande vertaling van Allergieën; de technische veldnaam blijft gelijk.

**Finale gerichte selectie R11: 243 PASS, 0 failures, 0 skips; 27,421 s procesduur.** Dezelfde acht bestanden als R9, met negen aanvullende regressies: vier checkboxgroepen inclusief dubbele waarden, fresh-rendered-form→expliciete buildcontrole voor geldige en ontbrekende bron, drie vertaalde labels. De UI-handler wordt met gerenderde checkboxvolgorde getest; geen request bij alleen openen, één expliciete aanvraag, ontbrekende bron blijft door de echte pure domeintransitie afgewezen. Geen echte HTTP/Auth/PG-claim. Receipt `supabase/.temp/product-intake-20261202/agent3/tests-r11.json`; freeze `MANIFEST-prebrowser-r3.json` in dezelfde map. Niet optellen met R9. R10 blijft 241 PASS/2 FAIL: de nieuwe tests hadden aanvankelijk een onjuiste letterlijk veronderstelde bronvolgorde; de assertions gebruiken nu de feitelijke bestaande fixturevolgorde. Runtime, preview en browsercode zijn na deze gerichte correctie bevroren voor Main R3. Browser/visuele acceptatie is nog PENDING.

Dit is een complete lokale UI-/fixtureketen, geen nieuwe backend/protocolautoriteit en nog geen actuele duurzame PG/Auth-integratie. Ruwe receipts blijven ignored; Main doet review, browser, commit/push. Geen productie/Pages/public-mainwijziging door deze agent.

## Onafhankelijke Main-browsercontrole

De eerste poging `intake-r1` bereikte geen browser: de eager opbouw van alle
fictieve accounts overschreed de bestaande vijfseconden-startgrens. De preview
bouwt nu uitsluitend de gevraagde geregistreerde werkruimte op. Trainer en lid
blijven dezelfde bronstaat delen. De grens is niet verhoogd.

`intake-r2` vond vervolgens een echte eerste-gebruikfout: dezelfde aangevinkte
materialen verschenen in een andere DOM-volgorde en werden ten onrechte als
onbewaarde wijziging gezien. De correctie behoudt de oorspronkelijke volgorde
bij gelijke selectie én multipliciteit; zij sorteert of dedupliceert geen
bronwaarden. Beide rode receipts blijven ongewijzigd.

Finale gerichte pure selectie: **243 PASS**, nul fouten/skips, 27,421 seconden.
Mains werkelijke browsercontrole `intake-r3`: **345 checks PASS**, 75,531 seconden,
zes NL/EN/DE × licht/donker × 375/1440-combinaties, 200%-zoom en toetsenbord.
Bronhashes vóór/na gelijk; eigen testpreview na afloop gestopt. Receipt:
`supabase/.temp/notices-main-20261202/intake-r3/receipt.json`.
De zeven screenshots staan in dezelfde map; Main heeft Nederlands/mobiel,
Engels/200%-zoom en Duits/donker visueel bekeken. Dit is emulatie, geen nieuwe
fysieke ownertelefoontest of deskundige taalbeoordeling.

Bewezen in de bestaande UI met gesimuleerde HTTP/Auth: annuleren en afwijzen
behouden invoer; bewaren verandert geen actief plan; build, confirm en apply
blijven afzonderlijk; een verloren antwoord bewaart exact de oorspronkelijke
aanvraag; een ontbrekende bron produceert geen plan; sessieverlies wist de
privéweergave en een volgende account erft geen invoer. Toolbarpresentatie blijft
bij refresh gelijk, terwijl expliciet opgeslagen Instellingen voorrang krijgen.
De bovenstaande uitkomsten zijn geen actuele PostgreSQL/Auth- of hosted-PASS.

De bestaande melding-/gedeelde Route A-reis is vanwege de preview- en
refreshcorrecties ook op dezelfde bron opnieuw doorlopen: **348 browserchecks
PASS**, 105,703 seconden, zes taal/thema/viewportcombinaties, bronhashes gelijk.
Receipt `supabase/.temp/notices-main-20261202/notifications-r4/receipt.json`.
Ook deze testpreview is gestopt. Dit is geen optelling met de eerdere 348-checkrun.
