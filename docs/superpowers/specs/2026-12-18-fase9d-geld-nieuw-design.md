# Fase 9D — Nieuw geldsysteem: makkelijk en zelf te regelen

Datum: 18 december 2026 · Eigenaar: Youri · Plek: lokale staging-app, niet live.

## Waarom
Youri: "Ik wil dat je zelf een nieuw geld systeem ontwikkelt wat makkelijk is en zelf te regelen valt … laat me foto's zien."
Eerder: "Ik doe alles zelf … heel eenvoudig systeem", factuurstelsel, geen KOR.
appfmz heeft een volledige boekhouding (grootboek, debet/credit). Die is te ingewikkeld. De
nieuwe app heeft al Geld (geld_v1): App/PT/Alles, regels, PT-facturen, btw-hulp, kilometers.
Wat mist om het écht zelf te kunnen: de bank bijhouden, grote aankopen afschrijven, en een
jaaroverzicht voor de inkomstenbelasting. Plus een scherm dat in één oogopslag zegt hoe het gaat
en wat er nog moet gebeuren.

## Doelen
1. **Bank afvinken**: Youri zet het CSV-bestand van zijn bank erin (ING, Rabobank, ABN AMRO, bunq,
   of een ander bestand met datum/bedrag/naam/omschrijving). Elke bankregel krijgt een voorstel:
   - een verstuurde PT-factuur met hetzelfde bedrag → "Factuur … betaald" (zet hem op betaald);
   - een regel die al in Geld staat (zelfde bedrag, ±5 dagen) → koppelen;
   - een Stripe-uitbetaling → "Al geteld" (de app-betalingen staan er al in);
   - anders een nieuwe regel met een geraden soort (bekende namen, of wat Youri eerder koos).
   Youri tikt **Klopt**, kiest iets anders, of zegt **Privé**. Met "Onthoud dit" kiest de app de
   volgende keer bij dezelfde naam meteen hetzelfde. Ongedaan maken kan.
   Dubbel inlezen van hetzelfde bestand voegt niets dubbel toe.
2. **Bezittingen**: grote aankopen (vanaf € 450 zonder btw) met datum, prijs, jaren (5–10,
   standaard 5) en restwaarde. De app rekent de afschrijving per jaar uit (per maand naar rato in
   het eerste jaar) en de waarde nu. Verkocht/weg: datum invullen, dan stopt het afschrijven.
3. **Jaaroverzicht** (voor de aangifte inkomstenbelasting): omzet en kosten zonder btw,
   afschrijvingen, kilometeraftrek, winst; per App, PT en Alles. Plus "Wat je hebt en wat je nog
   moet": te ontvangen (open facturen), bezittingen (waarde nu), btw nog te betalen.
   Download als CSV. Duidelijke zin: "Dit is een hulp; de aangifte doe je zelf."
4. **Nieuw Geld-scherm**: bovenaan het belangrijkste getal ("Over voor jou") met een staafje per
   maand (binnen tegen uit), daarnaast **Te doen**: bankregels om af te vinken, te late facturen,
   btw-deadline, bonnen zonder foto. Daaronder tabbladen: Overzicht · Bank · Facturen ·
   Bezittingen · Jaar · Btw. Telefoon eerst; fjordkleuren; zelfde stijl als de agenda.

## Niet-doelen
- Geen grootboek, debet/credit of afletteren in boekhoudtaal.
- Geen bankkoppeling via internet (PSD2) — alleen het bestand dat Youri zelf downloadt.
- Geen aangifte indienen; geen belastingadvies. Investeringsaftrek: alleen een hint om het na te vragen.
- **Geen gegevens uit de live appfmz** lezen of overzetten. Dat komt pas na een apart "ja" van Youri.
- Niets aan appfmz of de live database veranderen.

## Aanpakken
- **A (gekozen): geld_v1 uitbreiden.** De documentopslag ('settings' + 'y<jaar>') krijgt de lijsten
  `bank` (per jaar) en `rules`/`assets` (in settings). Geen databaseverandering nodig; bestaande
  regels, facturen en btw-sommen blijven gelijk en getest.
- B: nieuw geld_v2 naast geld_v1. Afgewezen: dubbel werk en twee waarheden.
- C: een simpel scherm op de boekhouding van appfmz. Afgewezen: raakt de live app.

## Regels
- Bedragen in centen, datums 'YYYY-MM-DD' (Amsterdam). Alleen de eigenaar. De server rekent alles uit.
- Bankbestand: max 2 MB en 3000 regels per keer; bankregels max 20 000 per jaar. Onbekend formaat →
  duidelijke melding met wat er wél moet staan (datum, bedrag, naam).
- Een bankregel heeft status `open`, `linked`, `private` of `transfer`. Koppelen aan een factuur zet
  die op betaald met de bankdatum. Een nieuwe regel uit de bank is een gewone regel (bewerkbaar).
  Ongedaan maken haalt de koppeling weg (en de nieuwe regel, als die door de bank was gemaakt; een
  factuur gaat terug naar "verstuurd").
- Afgesloten kwartalen blijven dicht: daarin geen nieuwe regels maken.
- Afschrijving: (prijs − restwaarde) / jaren per jaar, eerste en laatste jaar per maand naar rato;
  nooit onder de restwaarde.
- Bankgegevens zijn echte gegevens: blijven lokaal, worden niet geprint in logs; tests gebruiken nepgegevens.

## Voor de bouwer (eigen keuzes, Claude)
- Raden van soort met een vaste woordenlijst (KPN/Vodafone/Odido → telefoon; NS → OV; Google,
  Apple, Microsoft, Adobe → software; verzekering → verzekering; huur/zaal → huur; bank/kosten → bankkosten).
- Factuur herkennen: bedrag gelijk én (factuurnummer in de omschrijving of klantnaam lijkt op de naam); alleen bedrag gelijk = zwakker voorstel.
- Grafiek: zes maanden, eigen CSS-staafjes met tekst erbij (geen kleur als enige signaal).
