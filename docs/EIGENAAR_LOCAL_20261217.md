# Eigenaar-menu (lokale app, fase 9A)

Alleen in de lokale testapp (http://127.0.0.1:18780). Synthetische testgegevens, geen echte leden.
Ontwerp: `docs/superpowers/specs/2026-12-17-eigenaar-menu-design.md`. Code: `_offline/phase6e_server_v1/coach_v1` (server) en `owner_v1` (scherm).
Foto's: `docs/screens/eigenaar-*.jpg`.

## Openen
Log in als `youri@example.invalid`. Rechtsboven staat de knop **Eigenaar**, en bij Instellingen staat **Open het eigenaar-menu**. Het menu heeft eigen adressen (`#eigenaar/dashboard`, `#eigenaar/pt/...`), dus de terugknop van de browser werkt. **← Naar de app** of Esc brengt je terug.

## Wat erin staat
- **Dashboard**: Te doen (PT-aanvragen, mislukte betalingen, btw-aangifte, concept-facturen, check-in na 14 dagen zonder notitie, wachten op toestemming), Aandacht PT-klanten (blessure, 7+ dagen niet getraind, streak gebroken, PT stopt binnen 7 dagen), Leden in cijfers, Geld deze maand, Vandaag. **Later** verbergt een taak 24 uur.
- **PT-klanten**: lijst met status, PT-klant toevoegen, en per klant een dossier met Overzicht, Training, Voeding, Voortgang & herstel, Notities en Historie.
- **App-leden**: elk lid met pakket, proef, opzegging, laatste training, streak, prestaties en beloningen. Hier staan nooit gezondheidsgegevens.
- **Geld, Abonnementen, Groei**: de bestaande schermen, nu op één plek. **Instellingen** verwijst naar Geld en Abonnementen.

## Privacy
- Gegevens van een PT-klant zie je alleen als die klant bij Instellingen op **Toestaan** heeft gedrukt, en alleen zolang Personal Coaching loopt. Stopt de klant met delen of stopt PT, dan zie je het meteen niet meer. De server en de database controleren dit allebei.
- Notities zijn alleen voor jou; het lid ziet ze nooit.
- Bij de start van PT krijgt het lid één melding: "Youri is je trainer".

## Nog niet in deze versie
Gewicht, metingen en stappen in het dossier (worden in de lokale app nog niet opgeslagen; komen mee bij de overstap, 9D), schema's maken (9B), agenda (9C), volledige overname van de oude trainersapp (9D). Waar gegevens ontbreken staat "Nog niet in de nieuwe app".

## Bekend
De lokale app is traag (1 tot 3 seconden per scherm), omdat elke opvraging achter elkaar door één lokaal databaseproces gaat. Dat geldt voor de hele lokale app, niet alleen voor dit menu.

## Fase 9B — schema maken, Youri AI sparren, foto's (17 december 2026)

- **Schema maken** (tab in het PT-dossier): trainingsdagen met oefeningen (sets, herhalingen, rust, gewicht, notitie) en een voedingsschema (dagdoel, maaltijden met tijd, onderdelen met kcal/eiwit, totaal tegen het doel). "Concept opslaan" ziet alleen Youri; "Publiceren naar …" zet het in de app van de klant (oude versies blijven bewaard, max. 10). Weggaan met niet-opgeslagen wijzigingen vraagt eerst om bevestiging.
- **Youri AI** (tab): privé gesprek per klant; de klant ziet hier niets van. Testversie met vaste regels, geen echte AI. Kan een trainings- of voedingsvoorstel maken ("Maak een voedingsvoorstel voor 2200 kcal en 140 g eiwit") dat met "Gebruik als concept" in de bouwer komt. Bij pijn/blessure verwijst hij naar huisarts/fysio. Zonder toestemming van de klant geeft hij alleen algemene tips.
- **Foto's**: de klant stuurt foto's vanaf de Training-tab ("Van je coach"), verkleind in de browser tot max. 90 KB (ook op iPhone als JPEG). Youri ziet ze bij Foto's en op het dashboard ("Nieuwe foto's van …"), en kan reageren; de klant ziet de reactie. Alleen met actieve PT en toestemming.
- **Klant**: kaart "Van je coach" bovenaan Training met het gepubliceerde schema, de toelichting en de foto's.
- **Stijl**: websitestijl in het eigenaar-menu (Zilla Slab + Figtree, fjord-band met piste-helling, logo).
- Schermen: `docs/screens/eigenaar-9-schema-maken.jpg`, `eigenaar-9b-voedingsschema.jpg`, `eigenaar-10-youri-ai.jpg`, `eigenaar-11-fotos-beoordelen.jpg`, `klant-1-schema-telefoon.jpg`, `klant-2-fotos-telefoon.jpg`.
- **Zelf typen bij Youri AI** (na 9B): typ oefeningen als `Dag A: squat 3x8-10 60 kg, bankdrukken 3x8 rust 120. Dag B: …` of maaltijden als `Ontbijt 07:30: 60 g havermout, 250 g kwark, 1 banaan. Lunch: …`; Youri AI zet het in een concept (kcal/eiwit geschat met een vaste tabel, onbekend eten blijft leeg). "Maak een schema" of "maak een voedingsschema" zonder details: hij verzint het. Linksboven staat nu alleen het logo. Schermen: `eigenaar-12-youri-ai-zelf-typen.jpg`, `eigenaar-13-getypt-schema-in-bouwer.jpg`.
