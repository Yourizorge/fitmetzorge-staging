# Overzetten uit appfmz (fase 9D) en concept-factuur aanpassen

Goedgekeurd door Youri op 2026-12-18 ("Ja bouw het zo").

## Waarom
Youri wil een klein aantal bestaande appfmz-klanten in de nieuwe app hebben voordat de app live gaat. appfmz blijft tot die tijd in gebruik. Hij moet zijn PT-facturen per klant kunnen aanpassen: een training eraf halen of korting geven.

## Besluiten van Youri
- Er gaan alleen vier klanten mee. De rest gaat niet over.
- Twee van de vier krijgen **gewoon Youri AI, gratis en voor altijd**. Dat wordt een eigenaar-toegang zonder einddatum. Hun oude schema gaat niet mee, Youri AI maakt hun plan.
- Twee van de vier worden **PT-klant** met het pakket "Personal training Progressie": € 380 per maand, 8 sessies.
  - Er wordt niet via de app betaald. Youri stuurt zelf een factuur.
  - In Geld krijgen ze een vast pakket, zodat er elke maand een concept-factuur klaarstaat.
  - Hun gegevens zijn meteen gedeeld met Youri.
  - Hun doel uit appfmz komt mee als privénotitie.
- Er gaat geen geschiedenis mee: geen gewicht, voeding of slaap.
- Er gaan nooit wachtwoorden mee. Accounts hebben geen bruikbaar wachtwoord tot er een uitnodiging is, en die gaat pas op Youri's ja.
- Echte klantgegevens komen nooit in git. Ze staan alleen in `Documents/FitMetZorge/_lokaal/migratie/`.

## Concept-factuur aanpassen
- Elke concept-factuur krijgt de knop **Aanpassen**. Die opent het factuurformulier, gevuld met de bestaande regels. De klant ligt vast.
- In het formulier staat de knop **Korting toevoegen**. Daarmee voeg je een regel toe met een vast bedrag of een percentage van het totaal. Die regel wordt opgeslagen als een regel met een negatief bedrag.
- Je kunt het aantal van een regel aanpassen, bijvoorbeeld 8 → 7 trainingen, en regels toevoegen of weghalen.
- Opslaan vervangt het bestaande concept. Het id blijft hetzelfde.

## Overzetten
Zo werkt het lokaal:
1. `migratie_v1/plan.cjs` maakt van de uitlezing en Youri's besluiten een plan: accounts plus stappen. Het weigert onbekende velden en elk wachtwoordveld.
2. Accounts worden lokaal aangemaakt:
   - De lijst staat in `_lokaal/migratie/lokale-accounts.json`, buiten git.
   - `durable_local.py` maakt elk account aan met alleen een hoofdwerkruimte en een wachtwoord dat niet werkt.
   - De lokale app toont naam en e-mail.
3. `migratie_v1/run.cjs` logt lokaal in als eigenaar en voert de stappen uit via de bestaande eigenaar-functies:
   - gratis toegang;
   - PT toevoegen;
   - de Geld-klant met pakket;
   - toestemming meteen gedeeld;
   - de doel-notitie.

   Het schrijft een bonnetje van alles wat het heeft aangemaakt.
4. **Terugdraaien** werkt met het bonnetje:
   - toegang intrekken, waardoor de PT-relatie en de toestemming vanzelf vervallen;
   - het pakket in Geld leegmaken en concepten van die klanten weghalen;
   - de notitie weghalen;
   - de accounts verwijderen met `durable_local.py accounts-remove`.

Het oefenen gebeurt in aparte lokale databases (nepklanten: `fmz_staging_lokaal_oefen`; de vier echte: `fmz_staging_lokaal_overzet`), zodat de testdatabase schoon blijft. De accountlijst wordt alleen gelezen als `FMZ_LOCAL_ACCOUNTS` gezet is, en `accounts-remove` weigert de gewone testdatabase.

Bekend: Geld kan geen klant verwijderen. Terugdraaien maakt het pakket leeg en haalt de concepten weg, maar de lege klantkaart blijft staan.

Toestemming bij het overzetten gaat via een nieuwe eigenaar-functie `coach_consent_import`. Die werkt alleen als de klant een actieve PT-relatie heeft en de toestemming nooit zelf heeft aan- of uitgezet. Het lid kan het daarna altijd zelf uitzetten.

## Aanpakken die zijn overwogen
- **A. Via de bestaande eigenaar-functies plus een accountlijst buiten git.** Gekozen: het gebruikt dezelfde regels als de app zelf.
- **B. Rechtstreeks in de database schrijven.** Afgevallen: dat omzeilt de controles van de app.
- **C. Wachten tot staging.** Afgevallen: Youri wil eerst lokaal zien hoe het werkt.

## Wat nog niet hoeft
- Het overzetten op staging of productie: dat loopt via Supabase-auth en is een aparte stap.
- Uitnodigingen versturen.
