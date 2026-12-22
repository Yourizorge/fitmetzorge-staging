# Stappen en slaap automatisch (Apple Gezondheid / Google Health Connect / iPhone-Opdracht)

Datum: 2026-12-22. Status: **voorbereid, staat uit**. Besluit van Youri: alvast bouwen wat kan, aanzetten pas als er een app in de App Store / Play Store is (of na een apart ja voor de iPhone-Opdracht).

## Waarom

Leden vullen stappen en slaap nu met de hand in. Een telefoon weet dat al. Een webapp (PWA) kan Apple Gezondheid en Google Health Connect niet lezen; daarvoor is een echte app nodig (iOS HealthKit, Android Health Connect). Tot die app er is, is een **iPhone-Opdracht** (Shortcuts) een mogelijke tussenstap: die kan de stappen van vandaag uit Gezondheid lezen en naar onze server sturen.

## Wat er al gebouwd is (in deze branch)

1. **Bron per dag** (`member_v1/store.cjs`): stappen en slaap per dag hebben een bron: `zelf`, `apple`, `google` of `opdracht` (`S.SOURCES`).
   - Opslag: `doc.bron = {steps:{dag:bron}, sleep:{dag:bron}}` met alleen koppelingswaarden. Een dag zonder regel is `zelf` (ook alle oude waarden).
   - **Zelf ingevuld wint altijd**: mutatie `health_put` slaat een dag over die het lid zelf invulde. Vult het lid later zelf iets in (`steps` / `sleep`), dan wordt die dag weer `zelf`.
   - Een koppelingswaarde mag wel een oudere koppelingswaarde vervangen.
2. **Serveroperatie** `member_health_sync` (`member_v1/service.cjs`): `{source:'apple'|'google', days:[{day, steps?, sleep? (minuten)}]}`, maximaal 14 dagen terug, nooit in de toekomst, vaste bereiken (stappen 0-100.000, slaap 0-1440 min). Antwoord: het gewone `member_read` plus `synced` en `kept` (dagen die bleven omdat het lid ze zelf invulde).
   - Achter de vlag **`FMZ_GEZONDHEID_KOPPELING`** (alleen `aan`/`on`/`1`/`true` zet hem aan). Standaard uit: de operatie antwoordt `{ok:false, code:'koppeling_uit'}` en verandert niets.
   - Deze operatie loopt via de gewone ingelogde sessie van het lid (voor een toekomstige eigen app met inlog). `opdracht` wordt hier bewust **niet** geaccepteerd: die bron komt alleen via de sleutelroute hieronder.
3. **Profiel**: kopje "Koppelen met Apple Gezondheid / Google Health Connect" met een uitgeschakelde knop "Binnenkort beschikbaar" en de uitleg dat hiervoor de app uit de App Store / Play Store nodig is (NL/EN/DE).
4. `member_read` geeft `bron` mee, zodat het scherm later "van Apple Gezondheid" kan tonen.

Tests: `member_v1/gezondheid.test.cjs`, `member_v1/voeding_extra.test.cjs` (Profiel-kopje).

## Ontwerp iPhone-Opdracht (NIET gebouwd)

Doel: een lid zonder onze native app laat elke avond een Opdracht (Shortcuts-automatisering) de stappen van vandaag naar FitMetZorge sturen.

### Persoonlijke sleutel per lid

- In Profiel maakt het lid zelf een sleutel aan ("Opdracht koppelen"). De app toont de sleutel **één keer**, samen met een downloadlink naar de Opdracht.
- De sleutel is lang en willekeurig (minstens 32 bytes uit `crypto.randomBytes`, base64url), met een herkenbaar voorvoegsel (`fmzs_`) zodat hij in logs of geheimscanners opvalt.
- **Alleen gehasht opgeslagen**: SHA-256 van de sleutel (met een vaste server-pepper uit de omgeving, niet in git) in het ledendocument of een eigen tabel, plus aanmaakdatum en laatste gebruik. De sleutel zelf staat nergens op de server. Vergelijken met `crypto.timingSafeEqual`.
- Eén actieve sleutel per lid; een nieuwe maken trekt de oude in.

### Wat de sleutel mag

- **Alleen deze ene operatie**: een eigen route (bijv. `POST /api/gezondheid/stappen`) die uitsluitend `health_put` met bron `opdracht` doet voor het lid van de sleutel. Geen lezen, geen andere operaties, geen sessie, geen cookies; CSRF is niet nodig omdat er geen cookie meetelt.
- Invoer: `{day, steps}` (later eventueel `sleep`), dezelfde grenzen als `member_health_sync`, maximaal 14 dagen terug.
- Antwoord bevat geen gezondheidsdata terug, alleen `{ok:true}` of een foutcode.

### Misbruik beperken

- **Rate limit**: per sleutel bijvoorbeeld 30 verzoeken per uur en per IP 60 per uur; daarboven `429`. Mislukte sleutels per IP extra streng (na 10 fouten 1 uur blokkeren).
- Alleen via HTTPS; de route staat alleen aan als `FMZ_GEZONDHEID_KOPPELING` aan staat.
- Logs bevatten nooit de sleutel of de waarden, alleen "sleutel gebruikt, ok/fout".

### Intrekken

- In Profiel: "Opdracht ontkoppelen" wist de hash direct; de Opdracht krijgt daarna `401`.
- Bij opzeggen van het account, wissen van de gegevens of verlies van de telefoon: de hash gaat mee weg.
- Youri (eigenaar) kan een sleutel van een lid intrekken zonder hem te zien.

### Privacy

- Stappen en slaap zijn gezondheidsgegevens: ze staan alleen in het eigen ledendocument (niet in localStorage), Youri ziet ze alleen met toestemming van een PT-klant zoals nu.
- Uitleg in de app vóór het koppelen: wat er gestuurd wordt (alleen stappen per dag), dat zelf ingevulde waarden blijven staan, en hoe je ontkoppelt.

## Wat nog moet voordat dit aan kan

1. Youri's ja voor de iPhone-Opdracht (of de keuze om op de echte app te wachten).
2. Sleutel-uitgifte, hash-opslag, de aparte route, rate limit en intrekken bouwen en testen (inclusief een beveiligingscontrole).
3. De Opdracht zelf maken en testen op een iPhone.
4. Voor Apple Gezondheid / Health Connect via een eigen app: de app bouwen; die gebruikt `member_health_sync` met bron `apple` of `google`.
5. Daarna pas `FMZ_GEZONDHEID_KOPPELING=aan` op staging, later productie.
