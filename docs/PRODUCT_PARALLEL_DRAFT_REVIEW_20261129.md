# Productspoor — herstelconcept opnieuw beoordelen

Branch `product-parallel-next`, schone basis `bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`.
Status: **UI-PASS / HOSTED-PENDING**. Geen nieuwe LOCAL-INTEGRATION-PASS,
owneracceptatie, freeze of 6E-21-vrijgave.

## Gekozen gebruikersverbetering

Een lid kon een lokaal bewaard herstelconcept opnieuw verzenden of weggooien,
maar na een bevestigd versieconflict niet zorgvuldig met de nieuwste waarde
vergelijken. Dat maakte de bestaande herstelregistratie onnodig moeilijk.

Nu kan het lid de nieuwste opgeslagen waarde, eigen conceptwaarde, datum en
versie naast elkaar bekijken. Annuleren behoudt het concept. Een expliciete
keuze maakt een nieuw lokaal concept met de beoordeelde bronversies en een nieuw
request-ID. **Verzenden blijft een afzonderlijke handeling.** De bestaande server
blijft identiteit, toestemming, versies en idempotency controleren.

Een gewijzigde GET of verloren opslagantwoord geeft geen recht om een nieuwe
aanvraag te maken. Bij een onbekende commituitkomst blijft de oorspronkelijke
aanvraag behouden. Een bevestigd conflict is vereist. Een gelijktijdig gewijzigd
concept, ander account, trainerrol, ingetrokken toestemming, bronwijziging of
opslagfout blokkeert vervangen. Ontbrekend en nul blijven verschillend. Bestaande
plan- en registratiehistorie wordt niet herschreven; de lokale conceptvervanging
claimt geen extra serverhistorie.

## Korte afhankelijkheidssplitsing

| Onderdeel | Actuele afbakening |
|---|---|
| Reeds gebouwd | Lokale appkandidaat met A/B, registratie, plannen, historie, Vandaag en accountgebonden concepten; eerdere PG/Auth-resultaten blijven historisch bewijs van hun eigen bron |
| Gedeeltelijk gebouwd, nu aangevuld | Begrijpelijk herstel van een bevestigd conflict in een herstelconcept |
| Nog niet bewezen voor deze bron | De nieuwe UI bovenop de echte lokale PG17/GoTrue-stack |
| Hosted/M45-afhankelijk | Vrijgave van de serverintegratie en bijbehorende hosted bewijsketen; geen migration uitgevoerd |
| Onafhankelijk lokaal | Vergelijking, broncontrole, atomaire IndexedDB-vervanging, browserbediening en preview |
| Real-member AI | Volledig uit en niet nodig voor deze functie |
| 6E-21 | Blijft uit; dit werk betreft bestaande herstelregistratie, geen volledige workout-/daguitbreiding |

Gebruikte bronnen: het bestaande masterplan, serverintegratieregister,
`work_register.json`, lokale appoplevering en de huidige `draft_queue.js`,
`queue_ui.js`, `domain.cjs` en serverroute. Bestaande regels zijn hergebruikt.

## Gewijzigde bestanden

Binnen `_offline/phase6e_server_v1/`:

- `draft_review.js`, `draft_queue.js`, `queue_ui.js`: vergelijking en veilige lokale vervanging.
- `ui.html`, `ui.css`, `server.py`: laden en tonen in de bestaande appkandidaat.
- `ci.py`, `release_train.py`, `workday_release.py`: expliciete bron- en testinventaris.
- `account_center_fixture_browser.cjs`, `offline_shell_local.cjs`: bestaand lokaal testserveraanbod bijgewerkt.
- `draft_review.test.cjs`, `draft_review_ui.test.cjs`, `draft_review_browser.cjs`: gerichte tests en interactieve preview.
- `draft_review_INTEGRATION.md`: reproductie en integratiegrenzen.

Geen wijzigingen aan databasecode, migrations, frozen contracten, 6E-11-bronnen
of de 152 bestaande publieke runtime-assets. Geen samenvoeging met `main` of
`phase6e11-proof` en geen Pages-publicatie.

## Uitgevoerd bewijs

| Controle | Resultaat en beperking |
|---|---|
| Gerichte Node-regressies | 109 PASS, 0 skips; inclusief 39 nieuwe model/UI-tests en bestaande concept-/sessieregressies |
| Definitieve previewwijziging | 12 betreffende tests opnieuw PASS; inbegrepen in de 109, niet opnieuw opgeteld |
| Browser en fixture-HTTP | 75 controles PASS, echte Edge/IndexedDB, gesimuleerde HTTP/Auth/serverstaat |
| Release-/behoudscontracten | 46 tests PASS; securitymodule eerst importfout door ontbrekend lokaal dependency-pad, daarna afzonderlijk 18 PASS met bestaande gepinde libraries |
| Mobiel/desktop | 375/1440 px, zes NL/EN/DE/licht/donker-combinaties, desktop 200% CSS-layoutzoom, focus en toetsenbord |
| Opslag/herstel | Werkelijke IndexedDB over herladen en opnieuw inloggen; afzonderlijke verzending, offline behoud, idempotent herhalen na onleesbare bevestiging |
| Echte lokale database/Auth | Niet opnieuw uitgevoerd; geen integratie-PASS afgeleid uit de fixture |
| Hosted | Niet uitgevoerd |

De eerdere browserfouten zijn niet verzwegen: Edge startte eerst niet in de
Windows-sandbox. Daarna wachtten tests te vroeg op tijdelijk verborgen panelen
en het begin van uitloggen. De definitieve test wacht op voltooide handelingen.
Een vernietigde socket werd door Chromium transparant herhaald; de zichtbare
onbekende uitkomst wordt nu deterministisch met een onleesbaar antwoord na de
gesimuleerde commit getest. Dit wijzigt geen applicatiecode of idempotencyregels.

Zes screenshots zijn lokaal gemaakt als `draft-review-<taal>-<thema>-<breedte>.png`.
De hoofdthread heeft de Nederlandse mobiele en donkere desktopweergave en de
Engelse donkere mobiele weergave visueel gecontroleerd. Geen fysieke telefoon-
of deskundige taaltest geclaimd.

## Reproduceerbare lokale preview

Vanuit deze branch, met Node:

```sh
node _offline/phase6e_server_v1/draft_review_browser.cjs --preview --port=18771
```

Open `http://127.0.0.1:18771`. Uitsluitend fictieve previewlogin:
`review@example.invalid` / `fixture-only`. Geen echt account of geheim.

1. Open **Herstel** en wijzig een herstelwaarde; kies **Opslaan**.
2. De fixture maakt bewust één bronconflict. Kies **Herstelconcept opnieuw beoordelen**.
3. Bekijk nieuwste waarde en eigen concept. Annuleren bewaart het oude concept.
4. Kies **Deze waarde als nieuw concept bewaren**. Er is nog niets verzonden.
5. Ververs of log opnieuw in: het concept blijft staan. Verzend vervolgens apart.

De banner en opslagmeldingen benoemen de simulatie. Serverwaarden verdwijnen
bij procesherstart; alleen concepten gebruiken echte IndexedDB. Dit is geen
duurzame database, echte Auth of telefoonvenster. Andere appknoppen zijn geen
claim van volledige backendwerking in deze beperkte fixture. Stop met Ctrl+C.

## Volgende productstap en integratie

Verifieer deze bestaande serverroute met echte lokale PG17/GoTrue, inclusief
herstart, cross-account weigering en gelijktijdige versiewijzigingen. Daarna pas
een expliciete integratiekandidaat: combineer broninventariswijzigingen met het
bewijsspoor, voer gerichte sourcebinding-, concept-, sessie-, release- en browser-
regressies uit, en behoud de afzonderlijke hosted toelatingsgrens. Geen automatische
merge of nieuwe hosted uitvoering.

Agents used: 2 bestaande agents. External AI calls/cost: 0 / EUR 0.00.
Real-member AI enabled: NO. Hosted Supabase touched: NO. Production touched: NO.
