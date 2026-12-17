# Geld – eigen administratie (lokaal, 17 december 2026)

Alleen in de lokale app (`start-lokaal.ps1`, http://127.0.0.1:18780). Gebruik alleen
nepgegevens. Dit is een hulpmiddel en geen belastingadvies. Laat de eerste aangifte
controleren door een adviseur.

## Waar staat het?
Log in als `youri@example.invalid` (wachtwoord `fixture-only`). Ga naar **Instellingen**.
Onder **Beheer** staat **Geld**.

## Eerst eenmalig
Open **Instellingen** (onderaan in Geld) en vul in: bedrijfsnaam, adres, e-mail, KvK,
btw-nummer en IBAN. Zet ook het eerste factuurnummer. Zonder naam, KvK en IBAN kun je geen
factuur versturen.

## Dagelijks gebruik
- **App / PT / Alles**: wissel welk deel van je bedrijf je ziet. De periode wissel je met ◀ ▶,
  en je kiest kwartaal, maand of jaar.
- **Vier getallen**: Binnen, Uit, Btw betalen (of terug) en Over voor jou.
- **Geld uit**: vul het bedrag in zoals op de bon (inclusief btw, bijvoorbeeld `12,50`) en
  kies waarvoor. Maak eventueel een foto van de bon. Kies App, PT of Gedeeld. Bij Gedeeld
  bepaal je zelf welk deel bij de app hoort.
- **Geld binnen**: voor overige inkomsten. App-betalingen, terugbetalingen en Stripe-kosten
  komen automatisch binnen. PT-betalingen boek je via een factuur.
- **Factuur maken**: kies een lid met Personal Coaching of een nieuwe klant. Kies "Opslaan
  en versturen". De factuur krijgt een nummer zonder gaten (FMZ-2026-41, -42, …). Krijg je
  het geld, klik dan op **Betaald**. De app werkt met het **factuurstelsel**: een factuur
  telt voor omzet en btw mee op de dag dat je hem verstuurt, ook als de klant pas in het
  volgende kwartaal betaalt. "Betaald" is alleen een vinkje dat het geld binnen is. Klopt een factuur niet, gebruik dan **Corrigeren**. De
  app maakt dan een creditfactuur:
  - Was de factuur nog niet betaald? Dan heffen ze elkaar op en hoeft niemand iets te doen.
  - Was hij al betaald? Dan staat de creditfactuur open tot je het geld teruggeboekt hebt.
    Klik daarna op **Terugbetaald**.
  - In beide gevallen telt de creditfactuur als min-omzet op de dag dat hij verstuurd wordt.
  - Per ongeluk op Betaald geklikt? Gebruik **Toch niet betaald**.
- **Vast pakket**: bij een nieuwe klant kun je een vast bedrag per 4 weken of per maand
  instellen. Op de dag dat de volgende factuur moet komen, staat er vanzelf een concept klaar.
- **Kilometers**: per rit vul je van, naar en het aantal km in. De aftrek (standaard 23 cent
  per km) staat onder de getallen.

## Btw-aangifte (per kwartaal)
Een week voor de uiterste datum verschijnt bovenaan een melding. **Btw-hulp** laat per vakje
zien wat je bij de Belastingdienst invult: hele euro's, naar beneden afgerond. AI-kosten van
buiten de EU zet de app vanzelf in vakje 4a en trekt ze weer af in 5b. Klaar? Klik dan op
**Kwartaal afsluiten**. Daarna kan er in dat kwartaal niets meer veranderen, tot je het
weer opent. Automatische app-betalingen worden wel altijd geboekt.

## Downloads
- **Download Excel**: een CSV-bestand (puntkomma, decimale komma) dat Excel direct opent.
  De naam is bijvoorbeeld `fitmetzorge-alles-2026-q4.csv`.
- **Download PDF**: opent een overzicht. Kies in het printvenster "Opslaan als PDF".

## Wat is (nog) niet echt
- E-mails worden niet verstuurd. Je ziet ze onder "Verstuurde e-mails (lokaal)".
- AI-kosten worden niet automatisch geboekt. Voer de echte rekening van de aanbieder zelf in
  als **Geld uit → AI-kosten**.
- Geen koppeling met de bank en geen grootboek. Dat is bewust, zodat het eenvoudig blijft.

## Opslag
Lokale PostgreSQL, database `fmz_staging_lokaal`, schema `fmz_geld_local` (documenten,
bonnen en migraties). Bonnen: foto of PDF, maximaal 5 MB.
