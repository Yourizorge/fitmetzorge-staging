# Opgeslagen workoutregistratie bewust afronden

Productbasis: `db42c36365b96bc777c3eb12c5f2d3822d31877f`, branch
`product-parallel-next`. De selectie vóór bouw staat in het bestaande
`PHASE6E_SERVER_INTEGRATION_REGISTER.md`; masterplanbron is
`MASTER_BUILD_PLAN.md:1004–1025` (Training Engine, workout completion en
offline-safe gedrag). Commit/push uitsluitend door Main.

De bestaande 6E-12 route heeft al `start12`, `register12` en `finish12`.
Voorheen verstuurde de afrondknop direct `finish12`, ook wanneer velden in het
formulier nog niet waren opgeslagen. Nu controleert het lid eerst de opgeslagen
registratie en het aantal als geregistreerd gemarkeerde sets. De bestaande
`workout12.cjs`-transities en `registration_store.py` zijn ongewijzigd.

## Gedrag en grenzen

- Openen, teruggaan en Escape slaan niets op en verzenden geen afronding.
  Invoer en focus blijven behouden. Een lopende verzending blokkeert dubbel
  bevestigen en het verbergen van de lopende status via Escape.
- Onopgeslagen gewicht, herhalingen, RIR, RPE of geregistreerd-checkboxwaarden
  blokkeren afronden. De invoer wordt bij bevestigen opnieuw gecontroleerd.
  Eerst bewust opslaan; de bestaande opslagknop rondt de sessie niet af.
- Leeg/null is niet nul. Opgeslagen gewicht 0 en RIR 0 blijven 0; ontbrekende
  RPE blijft leeg. Ongeldige en ontbrekende waarden worden niet stilzwijgend
  ingevuld of als gelijk behandeld.
- Zonder opgeslagen gemarkeerde set is afronden niet beschikbaar. Een
  gedeeltelijke registratie blijft gedeeltelijk: ontbrekende sets worden niet
  ingevuld of als uitgevoerd gemarkeerd. Er volgt geen medische of trainingsclaim
  en geen bevestiging dat de volledige workout fysiek is uitgevoerd.
- De nieuwe eindmelding vereist dezelfde actor, werkruimte en sessie-epoch,
  versie +1, status `finished`, precies één passende nieuwe closure en behoud
  van eerdere closures, registratiehistorie, snapshot en bron.
  `registration_hash` wordt exact vergeleken met de hash van de gekozen opgeslagen
  registratie, met de bestaande canonieke JSON/WebCrypto SHA-256 uit
  `draft_queue.js`. De test vergelijkt deze met de bestaande 6E-12 bronhash.
  Een verkeerde maar geldige 64-hexhash wordt geweigerd. Dit is technische
  consistentiecontrole, geen vervanging van serverautorisatie of fysiek bewijs.
- Een late response of hashberekening mag na logout/accountwissel geen oude
  melding of focus herstellen. Bij ontbrekende bronmetadata is er geen positieve
  afrondingsclaim. Een serverafwijzing bewaart invoer; een verloren antwoord of
  mislukte herlezing blijft onzeker. Geen automatische retry of nieuwe aanvraag:
  alleen de bestaande expliciete controle van dezelfde aanvraag blijft mogelijk.
- Na bevestigde afronding is er geen tweede afrondknop. De bestaande expliciete
  start/correctieroute blijft bestaan; dezelfde ongewijzigde registratie kan ook
  daarna niet nogmaals worden afgesloten.

Scope uitsluitend de bestaande **afzonderlijke oorspronkelijke 6E-12 sessie**.
Geen huidige-plansessie verzonnen en geen traineractie op een ledenregistratie.
Algemene `record`, `finish_workout` en `finish_day` blijven uitgesloten 6E-21;
geen aanpassing van deze domeinacties, frozen bronnen of publieke runtime-assets.

## Bewijs

**261 pure tests PASS, 0 fouten, 0 skips**, Node-duur 8,367s. Actuele selectie:
`workout_finish.test.cjs`, `workout12.test.cjs`, `registration_history.test.cjs`,
`meal_moment.test.cjs`, `consent_review.test.cjs`, `offline_queue_ui.test.cjs`,
`ui_session.test.cjs`, `trainer_directory.test.cjs`, `draft_queue.test.cjs`.
De eerdere 43- en 253-testselecties overlappen en worden niet opgeteld.

Receipt: `supabase/.temp/product-next-health-20261202/tests-r3.json` met originele
`tests-r3.stdout.txt` en `tests-r3.stderr.txt`, bronhashes vóór/na en exit 0.
De tests roepen de gewijzigde UI-handler, broncontrole en bestaande echte pure
transities aan. DOM-/transportdoubles zijn geen echte browser- of backendproef.

**281 echte Edge-browserchecks PASS**, zes taal/thema/breedtecombinaties,
toetsenbord, bbox-layoutasserties en desktop CSS-layoutzoom 200%; zeven screenshots.
Main-browser exit 0 en bron vóór/na identiek. Receipt:
`supabase/.temp/product-next-health-20261202/main/browser-20261202T173418Z/receipt.json`,
met originele `stdout.txt` en `stderr.txt`. Screenshots staan in dezelfde map,
onder andere `workout-finish-0-light-375-review.png` en
`workout-finish-1-light-1440-zoom200.png`. **Main's visuele inspectie: PASS**;
NL mobiel en DE donker desktop tonen een goed leesbare modal zonder overflow.
De 261 pure tests en 281 browserchecks zijn verschillende bewijslagen, geen
opgeteld uniek totaal. Eerdere overlappende selecties worden niet meegeteld.

Definitieve bestandenlijst met before/after-hashes:
`supabase/.temp/product-next-health-20261202/MANIFEST-final-r2.json`.

**Echte actuele integratie: INTEGRATION-PENDING.** De preview gebruikt gesimuleerde
HTTP/Auth. Bestaande echte pure 6E-12 transities en idempotency draaien in
procesgeheugen, zonder duurzame database. Geen echte PG/Auth-stack gestart en
geen wijziging van de bewijsrunstatus. Historische backendresultaten gelden niet
automatisch voor deze bron. Geen hosted, JIT, migratie, CI, Pages of real-member AI.

## Preview en demonstratie

Vanuit de productwerkboom, met de bestaande Node-runtime:

```text
node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18780 --profile=workout
```

Alleen `http://127.0.0.1:18780` op de uitvoerende machine. Main beheert de lopende
preview; start geen tweede instantie op dezelfde poort. Stop uitsluitend deze
preview via Ctrl+C in de eigen terminal. Laat 18774, 18776 en 18778 ongemoeid.
De banner benoemt gesimuleerde HTTP/Auth en procesgeheugen zonder database.

Ownerreview: **`member@example.invalid` / `fixture-only`**. Dit account bleef
buiten de browserroute; `workout1..6` en apart benoemde foutgevallen zijn door
de browser gebruikt. Geen previewherstart nodig voor de eerste ownerreview.

1. Lees de simulatiebanner en meld aan met het fictieve ownerreview-account.
2. Selecteer in de werkruimtekiezer de afzonderlijke 6E-12 registratiewerkruimte.
3. Bekijk de bestaande invoer: de eerste set heeft gewicht 0, RIR 0 en lege RPE;
   één van zes sets is opgeslagen als geregistreerd.
4. Wijzig herhalingen van de eerste set zonder op te slaan. Open afronden:
   de uitleg over onopgeslagen invoer verschijnt en bevestigen is geblokkeerd.
5. Ga terug of druk Escape. De gewijzigde invoer blijft staan. Sla haar bewust
   op met de bestaande formulierknop; de sessie is nog niet afgerond.
6. Open afronden opnieuw. Lees het opgeslagen aantal en de waarschuwing dat
   gedeeltelijke registratie geen volledig uitgevoerde workout bewijst.
7. Annuleer zonder mutatie, of bevestig bewust de opgeslagen registratie.
8. Controleer na bevestiging de afgesloten status en behouden registratiehistorie.
   Een volgende correctie vereist de bestaande expliciete start/correctieroute.

Browser-CLI voor Main, met bestaande Playwright en genegeerde lokale output:

```text
node _offline/phase6e_server_v1/workout_finish_browser.cjs http://127.0.0.1:18780 <playwright-module> <repo-ignored-output> msedge
```

Optioneel `--first` voor de eerste combinatie. De route gebruikt echte clicks,
geen forceclicks, en controleert fout-/herleespaden met expliciete HTTP-doubles.

## Bestanden en volgende stap

Onder `_offline/phase6e_server_v1/`: `panels.js`, `ui.js`, `ui.css`,
`draft_queue.js` (bestaande hashfunctie als `fingerprint` beschikbaar maken),
`meal_moment_preview.cjs`, `composed_browser.cjs`, `workout_finish.test.cjs`,
`workout_finish_browser.cjs`, `ci.py`, `release_train.py`.
Documentatie: dit rapport en het bestaande integratieregister.

De volgende integratiestap is de bestaande `start12/register12/finish12`-route
met echte toegestane Auth/PG, duurzame herlezing en accountisolatie op dezelfde
bron toetsen, zodra de uitvoeringsgate dat toestaat. Dit rapport autoriseert
die uitvoering niet. Bestaande revoke/herlezing-integratie blijft eveneens pending.
