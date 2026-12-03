# Check-in bewust afronden op een opgeslagen registratie

Baseline: productbranch `product-parallel-next`, `03897e3`. Dit sluit de bestaande 6E-19-gebruikershandeling aan: de laatste **opgeslagen** herstelrij controleren, expliciet afronden en de passende voltooiing teruglezen. Bronselectie: `MASTER_BUILD_PLAN.md` (Daily Check-in en Recovery/Health), `work_register.json` onderdeel `recovery`, en de bestaande `domain.cjs`-actie `complete`.

## Gedrag en grenzen

Herstel toont een afzonderlijke check-insectie. De controle vermeldt datum, opgeslagen waarde, rijversie en uitklapbare brongegevens. Onbewaarde velden blokkeren afronden: de gebruiker moet teruggaan en die eerst zelf bewaren of terugzetten. Annuleren bewaart invoer en herstelt focus. Afronden voert geen impliciete `recovery`, planbevestiging of `apply` uit.

Een ontbrekende waarde, ongeldige/verlopen bron, ongeldige check-in-ID, gewijzigde sessie/actor/werkruimte of gewijzigde rij blokkeert verzending. Een al passende completion wordt zichtbaar als afgerond en niet nogmaals aangeboden. Een nieuw opgeslagen rijversienummer valt niet onder de eerdere afronding.

De bestaande domeinregel blijft leidend: completion bevat check-in-ID, rij-ID en rijversie. Afronden betekent **niet** dat alle dagregistraties volledig zijn, dat ontbrekende waarden zijn aangevuld of dat klachten medisch zijn vrijgegeven. Een eventueel nieuw check-invoorstel blijft een afzonderlijke controle-/bevestig-/toepasroute. Er is geen nieuwe agenda, scheduler, gezondheidsregel of meldingstransport toegevoegd.

## Brongebonden teruglezing

De UI controleert vóór adoptie actor, werkruimte, sessiegeneratie, volgende werkruimteversie en exacte completion-identiteit. Actief plan, historie, herstelrijen, registraties en overige niet-betrokken gegevens moeten behouden blijven. Nieuwe reviewmetadata mag geen oude goedkeuring hergebruiken en moet aan de ontvangen bron, revisie, actieve basis en bestaande cadansregel hangen.

Een afwijkend antwoord geeft geen succesclaim en overschrijft de huidige invoer niet. Verse ingetrokken toestemming of een verdwenen werkruimte heeft voorrang: de oude editor wordt verwijderd of de ingetrokken alleen-lezen weergave overgenomen.

Een verloren antwoord behoudt de oorspronkelijke aanvraag. De herhaalknop opent opnieuw de controle zonder direct POST. Annuleren behoudt zowel request als herhaalknop; expliciet bevestigen verstuurt exact hetzelfde object en dezelfde request-ID. Nieuwe onbewaarde velden blokkeren ook deze herhaling. Een andere pending aanvraag wordt nooit vervangen.

`complete` verhoogt `sourceGeneration`, maar de bestaande `domain.invalidate` berekent `sourceHash` uitsluitend uit pair/recovery/records/health. Bij ongewijzigde materiële brongegevens blijft die hash dus gelijk. De onafhankelijke test controleert dat tegen de echte pure domeintransitie; een eis “hash moet veranderen” zou geldige afrondingen blokkeren. Dit zijn technische responseconsistentiecontroles, geen vervanging van serverautorisatie of zelfstandig cryptografisch uitvoeringsbewijs.

De finale correctie berekent de verwachte hash asynchroon met de bestaande `draft_queue.fingerprint`: recursively gesorteerde JSON-sleutels, `JSON.stringify`, UTF-8 en WebCrypto SHA-256, exact zoals de domein-canonicalisatie. De bewaarde oorspronkelijke `{pair,recovery,records,health:healthLatch}` is het materiaal. Het uitsluitend door `domain.view` toegevoegde rijveld `source` wordt eerst tegen zijn eigen bestaande bronmateriaal geverifieerd en daarna verwijderd uit de raw-recordprojectie. Er wordt geen notice/ASCII-encoding of nieuwe SHA-implementatie gebruikt.

Gecoördineerd vervalsen van `sourceHash`, `review.source` en de laatste auditbron wordt geweigerd. Zowel `refresh` als `submitRequest` wacht expliciet op de controle; na de digest worden sessie, huidige weergave en toegang opnieuw gecontroleerd vóór adoptie of succesmelding. Hashfouten, gewijzigde snapshots en late antwoorden blijven zonder oude-accountadoptie. De test met afwijkende initiële hashvorm gebruikt een expliciete vooraf ingevulde testsnapshot, niet een claim dat de frozen standaardconstructor deze toestand aanmaakt.

## Bestanden

Eigen wijzigingen:

- `_offline/phase6e_server_v1/panels.js`
- `_offline/phase6e_server_v1/ui.js`
- `_offline/phase6e_server_v1/ui.css`
- `_offline/phase6e_server_v1/meal_moment_preview.cjs`: uitsluitend `complete` toegevoegd aan de bestaande cohesion-allowlist.
- `_offline/phase6e_server_v1/checkin_complete.test.cjs`
- `_offline/phase6e_server_v1/checkin_complete_fixture.test.cjs`
- `_offline/phase6e_server_v1/checkin_complete_browser.cjs`
- Dit rapport.

Geen listener is in de oude functie-extractieblokken gezet. Domein, frozen modellen, server/protocol, migraties, 152 publieke assets, inventory en releasebestanden zijn door deze agent niet gewijzigd.

## Uitgevoerde pure tests

**354 PASS, nul failures/cancelled/skips**, 6,406 s procesduur. Deze gerichte selectie omvat de 95 check-in-/fixturetests en bestaande herstel-, voeding-, workout-finish- en sessieregressies. Niet optellen met eerdere losse testuitvoeringen. De eerdere 342 PASS blijft historisch bewijs van vóór de hashcorrectie.

Originele brongebonden receipt en uitvoer:

- `supabase/.temp/checkin-completion-20261203/agent3/pure-r3.json`
- `supabase/.temp/checkin-completion-20261203/agent3/pure-r3.stdout.txt`
- `supabase/.temp/checkin-completion-20261203/agent3/pure-r3.stderr.txt`

Node exit 0; alle bronhashes voor en na gelijk. Eigen gewijzigde/nieuwe bronbestanden hebben LF-bytes. De eerste 73-testsselectie had één onjuiste testaanname over ontbrekende herstelwaarden; de oorspronkelijke tooluitvoer is als zodanig beschreven in `pure-r1-observation.json`, niet als gereconstrueerde stdout. De gerepareerde test gebruikt een echte bestaande domeintransitie die een andere waarde ontbrekend maakt.

Dekking: nieuwe en herhaalde afronding, gewijzigde rij, exacte versie/id, null/missing/brontypes, rollen/accountscheiding, oude goedkeuringen, fysieke-planbehoud, corrupte teruglezing, consent/sessieverlies, dirty-inputblokkade, focus, oorspronkelijke retry-ID en ongewijzigde andere previewprofielen.

## Browserhandoff — hercontrole na hashcorrectie nodig

Main rapporteerde vóór deze correctie 778 UI-tests, 458 check-inbrowserchecks en 337 herstelbrowserchecks PASS. Die resultaten blijven historisch; ze bewijzen de nieuwe async-hashcontrole niet. De nieuwe harness voegt `forged_hash` toe: een werkelijk ontvangen fixtureantwoord wordt op de drie samenhangende hashvelden gewijzigd, waarna de echte UI geen adoptie of succes mag tonen. Deze agent voert die browser niet uit.

Main voert de echte browsercontrole uit. De harness is alleen syntactisch gecontroleerd door deze agent. Hij gebruikt de bestaande cohesion-preview, bestaande fixtureaccounts en gesimuleerde 409/verloren reply/verkeerde readback/consent/401. Hij bevat zes NL/EN/DE × licht/donker × 375/1440-combinaties, native toetsenbord-/Escapecontrole, gemeten 44px-bediening, viewport-/overflowchecks en screenshots. Er is geen zoomcontrole in deze harness.

Selectors: `[data-checkin-completion]`, `[data-checkin-completion-status]`, `[data-action="complete"]`, `#checkin-complete-dialog`, `#checkin-complete-title`, `[data-checkin-confirm]`, `[data-checkin-cancel]`, `[data-checkin-feedback]`.

Reproduceerbare review, negen stappen:

1. Main kiest een vrije loopbackpoort; bijvoorbeeld `node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18796 --profile=cohesion`. Bestaande previews blijven staan.
2. Open `http://127.0.0.1:18796`; de banner verklaart synthetische HTTP/Auth en procesgeheugen, zonder echte database.
3. Handmatig: `member@example.invalid` / `fixture-only`. De browser gebruikt eigen verse `notice1..6`, `unreadnotice1..6`, `lostnotice1..6`, `trainee1..6`, `cohesion1..6`, `next1..6`, `intake1..6`.
4. Open Herstel. Ontbreekt de laatste opgeslagen waarde, vul die dan in en bewaar via de bestaande herstelcontrole.
5. Wijzig daarna een veld zonder opslaan. Open check-incontrole: afronden is geblokkeerd; teruggaan bewaart en focust de invoer. Bewaar of herstel deze invoer zelf.
6. Controleer de opgeslagen datum/waarde/versie en rond expliciet af. Controleer de teruggelezen status en behoud van actief plan/registraties.
7. Wijzig de laatste herstelrij via de bestaande bewaarroute. De eerdere afronding geldt niet voor deze nieuwe rijversie.
8. Browser: `node _offline/phase6e_server_v1/checkin_complete_browser.cjs http://127.0.0.1:18796 "<bestaand-playwright-pad>" "supabase/.temp/checkin-completion-20261203/main/browser-r1" msedge`. Gebruik een verse eigen preview per volledige run; stop uitsluitend dat proces met Ctrl+C.
9. Pure reproductie: `node --test --test-concurrency=2 --test-timeout=15000 _offline/phase6e_server_v1/checkin_complete.test.cjs _offline/phase6e_server_v1/checkin_complete_fixture.test.cjs _offline/phase6e_server_v1/recovery_review.test.cjs _offline/phase6e_server_v1/nutrition_plan_review.test.cjs _offline/phase6e_server_v1/workout_finish.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs`.

Echte Browser → Auth → server → PG-integratie blijft **INTEGRATION-PENDING**. Geen actuele PG/Auth-, hosted-, scheduler- of productieclaim; geen commit/push/dispatch door deze agent.

## Afgeronde Main-hercontrole

Na de async-hashcorrectie: 790 UI-/fixturetests, 494 check-inbrowserchecks, 509 voedingsbrowserchecks en 337 herstelbrowserchecks PASS. Geen fysieke telefoontest of PG/Auth-integratie. De eerdere handoff en uitslagen hierboven blijven historisch. Definitieve bronhashes, receipts en behoud staan in `PRODUCT_CHECKIN_AND_INTEGRATION_CHECKPOINT_20261203.md`.
