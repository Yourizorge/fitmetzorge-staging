# Youri AI: kennisbank en vraaggesprek (ontwerp, 2026-12-20)

## Waarom
Youri wil dat Youri AI altijd goed en veilig trainings- en voedingsadvies geeft; slechte adviezen kosten klanten.
"Zichzelf online trainen" kan niet (Claude leert niet van gesprekken); daarom vaste, onderzochte kennis die Youri nakijkt.

## Doelen
1. **Kennisbank**: onderzochte richtlijnen (ACSM, Gezondheidsraad, Voedingscentrum, ISSN e.d.) over training,
   voeding, herstel, slaap en leefstijl, als vaste tekst in Youri AI's instructies. Youri leest een Nederlandse versie
   na voordat het live gaat (staat in de controlelijst voor de verhuizing).
2. **Eerst vragen** bij een nieuw schema:
   - training: doel, niveau, dagen per week, spullen/locatie, leuke en niet-leuke oefeningen, blessures;
   - voeding: doel, lekker en niet lekker, allergieën/uitsluitingen, aantal maaltijden.
   Wat al bekend is wordt niet opnieuw gevraagd. Antwoorden worden bewaard als voorkeuren van het lid.
3. **"Weet ik niet" = veilige standaard**: beginnersniveau, rustige opbouw, basisoefeningen, gewone Nederlandse maaltijden.
4. **Goedkeuring door Youri alleen bij PT-klanten** (bestaat al; ongewijzigd).

## Niet-doelen
Live internet zoeken per vraag (duurder, trager, onbekende bronnen). Een eigen AI-model trainen. Medisch advies.

## Anti-doelen
Een vraaggesprek dat zo lang is dat leden afhaken (max. één bericht met korte vragen per soort schema).
Advies dat buiten de vaste veiligheidsregels gaat.

## Aanpak (gekozen)
- Vaste kennisbank in de instructies (gekozen) vs. live zoeken (afgewezen: kosten, snelheid, controle) vs. niets (afgewezen).
- Vragen afdwingen in de code, niet alleen in de instructies: een nieuw schema wordt geweigerd zolang de voorkeuren
  voor die soort ontbreken; de weigering gaat terug naar Claude met "vraag eerst". Niet in Youri's eigen
  trainersgesprek over een PT-klant.
- Nieuwe tool om voorkeuren op te slaan (gratis, geen voorstel); voorkeuren gaan mee in de samenvatting voor Claude
  en zijn door het lid te zien/wissen via het wissen van zijn AI-gegevens.

## Aan de bouwer
Opslagvorm en limieten van de voorkeuren, de precieze tekst van de kennisbank (uit het onderzoek), tests.
