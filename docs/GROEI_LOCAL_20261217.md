# Groei: loyaliteitskorting en vrienden uitnodigen (lokale app)

Alleen in de lokale testapp (http://127.0.0.1:18780). Geen echte betalingen of e-mail.

## Loyaliteitskorting

- Telt alleen **trainingsmaanden**: blokken van 4 weken vanaf de eerste betaalde dag,
  waarin het lid in **minstens 3 van de 4 weken** een training heeft afgerond.
- Een training telt als die in de app is afgerond met minstens 3 sets. Eén per dag.
  De datum zet de server, niet de telefoon.
- Beloningen (één keer per stap):
  - na 2 trainingsmaanden: 25% korting op de volgende maand;
  - na 6: 50% korting;
  - na 12: een gratis maand;
  - daarna elke 6 trainingsmaanden (18, 24, 30, …): 25% korting.
- Maandbetalers krijgen het als **tegoed op de volgende factuur** (bijv. € 5 bij Youri AI).
  Jaarbetalers krijgen in plaats daarvan gratis dagen: 7, 14 of 28.
- Gratis gebruikers en proefperiode: geen loyaliteitskorting.

## Vrienden uitnodigen

- Elk lid ziet in **Instellingen** "Nodig een vriend uit" met een eigen code en deelknop.
- De vriend vult de code in bij de intake ("Heb je een code van een vriend?") of later
  in Instellingen, zolang het account nieuw is.
- Binnen 30 dagen intake afgerond en eerste training gedaan? Dan krijgen **beiden
  14 dagen Youri AI** (wie Youri AI per maand betaalt: 50% tegoed; per jaar: 14 dagen langer).
- Maximaal 2 beloonde uitnodigingen per maand per lid. Eigen code of een bestaand account
  werkt niet.

## Voor Youri

- **Beheer → Beloningen**: alle beloningen. Een beloning die nog niet gegeven is kun je
  **Intrekken**.
- Testen: met "Testen → dagen vooruit" in Beheer schuift ook het trainingslogboek mee.
- Controle gebeurt automatisch elk uur (en direct na een afgeronde training voor uitnodigingen).
