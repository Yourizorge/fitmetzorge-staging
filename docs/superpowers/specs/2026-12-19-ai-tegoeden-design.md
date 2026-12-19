# AI-tegoed voor Youri AI — ontwerp (2026-12-19)

Goedgekeurd door Youri op 2026-12-19 ("Bouw alles maar wat jou voorstel is").

## Waarom
Elk echt Claude-gebruik kost Youri geld. Wie veel AI gebruikt, betaalt daar zelf extra voor,
zodat het abonnement van €19,99 winstgevend blijft. Nooit automatisch extra afschrijven.

## Wat leden zien
- Abonnement toont: "AI-tegoed: 212 van 300 over deze maand, vernieuwt op 1 januari" + balk.
- Bij 80% verbruikt: één melding in de app (en een mail in de lokale outbox), één keer per maand.
- Op: de vaste-regelscoaching blijft gewoon werken; alleen de Claude-delen pauzeren. Knop
  "Extra pakket kopen": 200 AI-acties voor €4,99, losse Stripe-betaling, 12 maanden geldig.
- Leden zien nooit tokens of euro's per actie.

## Regels
- Maandtegoed alleen voor Youri AI-toegang: betaald abonnement 300, proefperiode 30,
  Personal Coaching en "gratis van Youri" 300 (Youri kan per persoon een ander getal instellen).
- Kosten per actie: training inkorten 1, dagcoaching-voorstel 1, nieuw schema 2, schema
  aanpassen 1, fotocheck 5.
- Verbruik eerst van het maandtegoed, daarna van pakketten (eerst het pakket dat het eerst verloopt).
- Maand = kalendermaand in Amsterdam. Ongebruikt maandtegoed vervalt; pakketten niet (12 maanden).
- Tellen gebeurt alleen bij een echte (of nagebootste) Claude-aanroep. Zolang Youri AI op vaste
  regels draait, kost niets iets en telt er niets.
- Pakket kopen kan alleen met Youri AI-toegang, met vinkje "direct ingaan" (herroepingsrecht).

## Eigenaar
- Beheer: per lid het verbruik zien en het maandgetal aanpassen (leeg = standaard).
- Cijfers: geschatte AI-kosten per maand naast de app-omzet (schatting: 1 cent per actie,
  Claude Sonnet 5.5).
- Geld: pakketbetalingen en Stripe-kosten worden geboekt zoals abonnementen.

## Aanpak (gekozen)
- A (gekozen): tellen in AI-acties, opgeslagen in het bestaande billing-document per lid
  (zelfde optimistische revisie, geen nieuwe tabel). Eenvoudig voor leden.
- B (afgewezen): euro-tegoed per maand: eerlijker, maar abstract voor leden.
- C (afgewezen): duurder abonnement in plaats van pakketten: geen keuze voor zware gebruikers.

## Grenzen
- Geen echte Claude-aanroep en geen API-sleutel zonder Youri's aparte ja. Lokaal test een
  nagebootste Claude (FMZ_AI_PROVIDER=sim) het tellen.
- Alleen Stripe-sandbox (testmodus). Live pas na Youri's ja.
