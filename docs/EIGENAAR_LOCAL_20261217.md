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
Gewicht, metingen en stappen in het dossier (worden in de lokale app nog niet opgeslagen; komen mee bij de overstap, 9D), volledige overname van de oude trainersapp (9D). Waar gegevens ontbreken staat "Nog niet in de nieuwe app".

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

## Fase 9C — agenda (17 december 2026)

- **Agenda** (menu, onder Dashboard): week, dag en lijst. Op de telefoon wordt de week een lijst per dag. Klik op een lege plek in de week om daar een afspraak te maken, of gebruik "Nieuwe afspraak".
- **Nieuwe afspraak**: klant (PT-klanten en app-leden), soort (Intake, Personal training, Check-in, Meting, Voedingscheck, Online coaching, Evaluatiegesprek; duur en locatie vullen zich vanzelf in), datum, tijd, herhalen (elke week, elke 2 weken of elke maand, 12 keer), herinnering voor de klant (1 dag of 1 uur van tevoren, of geen), notitie voor de klant en een privé-notitie. Overlapt het met een andere afspraak, dan zie je een waarschuwing; opslaan mag toch.
- **Afspraak openen**: wijzigen, annuleren ("alleen deze" of "deze en volgende" bij een reeks) en aanwezigheid (Aanwezig, Niet gekomen, Afgemeld).
- **Dashboard**: "Vandaag" toont de afspraken van vandaag; bij Te doen staat "Aanwezigheid invullen" voor afspraken van de afgelopen 14 dagen.
- **PT-klanten**: kolom "Volgende afspraak"; in het dossier een tab Agenda met komende afspraken en de telling van deze maand.
- **Klant**: kaart "Je afspraken met Youri" op Vandaag, met meldingen bij een nieuwe, verzette of geannuleerde afspraak en een herinnering. De privé-notitie ziet de klant nooit. Afspraakmeldingen tellen niet mee voor het maximum van 3 meldingen per dag.
- **Niet in deze versie**: zelf boeken door de klant, eigen soorten afspraken, groepslessen, factureren vanuit de agenda. "Testen" (tijdreizen) schuift afspraken niet mee.
- Schermen: `docs/screens/eigenaar-14-agenda-week.jpg`, `eigenaar-15-agenda-afspraak.jpg`, `eigenaar-16-agenda-nieuw.jpg`, `eigenaar-17-agenda-lijst.jpg`, `eigenaar-18-dashboard-vandaag.jpg`, `eigenaar-19-dossier-agenda.jpg`, `eigenaar-20-agenda-telefoon.jpg`, `klant-3-afspraken.jpg`.

### Nieuw agenda-ontwerp met Youri AI-spraak (17 december 2026)
- Bovenaan de agenda staat **Youri AI plant voor je**: druk op de microfoon en zeg de afspraak, of typ hem ("Morgen om 10 uur personal training met Anna, elke week"). Youri AI maakt er een voorstel van: tijd, soort, klant, dag, plek, herhalen en herinnering. Pas na **Inplannen** staat hij erin. Met **Aanpassen** open je het gewone formulier, al ingevuld.
- Mist er iets, dan vraagt Youri AI het: "Met wie?" (met de best passende klanten bovenaan) of "Hoe laat?". Overlapt het met een andere afspraak, dan zie je dat al in het voorstel.
- Youri AI werkt met vaste regels in de browser, zonder AI-dienst. De browser zet je spraak om in tekst; Chrome doet dat via Google, Safari/iPhone via Apple. Werkt spraak niet in je browser, dan typ je of gebruik je de microfoon van je telefoontoetsenbord.
- Standaard zie je nu **de dag**: een strook met de week (stipjes per afspraak), kaarten in tijdsvolgorde, vrije tijd ertussen (klik "Plan hier"), een rode streep voor "nu", en bij afspraken die al begonnen zijn meteen de knoppen Aanwezig / Niet gekomen / Afgemeld. Rechts: wat nog ingevuld moet worden en de week in cijfers. **Week** toont het rooster over de volle breedte.
- Verbeterd na de controle: herinneringen voor afspraken komen ook 's nachts en vroeg in de ochtend meteen (niet pas om 07:00); de grens van 300 afspraken per klant telt alleen komende afspraken; aanwezigheid kan alleen bij afspraken die begonnen zijn en niet geannuleerd zijn; wie een afspraak binnen het herinneringsvenster maakt, krijgt geen dubbele melding; bij "deze en volgende annuleren" krijgt de klant ook bericht als het halverwege stopt.

## Fase 9D — nieuw geldsysteem (18 december 2026)
- **Geld** heeft een nieuw scherm. Bovenaan staat **Over voor jou** (wat er na kosten en btw overblijft) met staafjes per maand voor binnen en uit, en rechts **Te doen**: bankregels afvinken, te late facturen, btw-aangifte met datum, uitgaven zonder bon en klaarstaande facturen. Tik op een punt en je gaat er meteen heen.
- Tabbladen: Overzicht · Bank · Facturen · Bezittingen · Jaar · Btw · Instellingen. Op de telefoon zijn de tabbladen knopjes.
- **Bank**: download bij je bank een CSV-bestand (ING, Rabobank, ABN AMRO, bunq of een ander) en lees het in. Een bestand nog een keer inlezen geeft geen dubbele regels. Bij elke regel staat een voorstel met **Klopt**: factuur betaald, hoort bij een bestaande regel, nieuwe uitgave in de juiste soort, Stripe-uitbetaling (al geteld) of Privé (supermarkt, geldautomaat). Bij **Iets anders** kies je zelf; met "Onthoud dit" doet de app het de volgende keer zelf. Onder **Klaar** kun je alles **ongedaan maken**.
- Bankgegevens blijven lokaal in de database en komen niet in logbestanden.
- **Bezittingen**: aankopen vanaf € 450 zonder btw schrijf je af over 5 tot 10 jaar (per maand vanaf de aankoop, met restwaarde, en het stopt als je het verkoopt).
- **Jaar**: omzet en kosten zonder btw, afschrijving, kilometers en winst, plus "Wat je hebt en wat je nog moet" (open facturen, waarde bezittingen, btw nog af te dragen in hele euro's). Een hint over investeringsaftrek verschijnt als je die mogelijk krijgt. Download als Excel (CSV). Dit is een hulp; de aangifte doe je zelf.
- Sneller: het Geld-scherm haalt elk jaar nog maar één keer op (van bijna 2 naar ongeveer 0,4 seconde). Korte maandnamen zijn nu "mrt" in plaats van "maa".
- Verbeterd na de controle: bankbestanden tot 2 MB; een factuur die je al op betaald had gezet telt niet dubbel (ook creditfacturen); de tab Bank toont open regels van elk kwartaal; je eigen percentage telt; bestanden zonder min-teken (Knab) worden goed gelezen; een grote aankoop via de bank (**Bezitting**) geeft de btw terug en wordt afgeschreven in plaats van dubbel als kosten; het jaaroverzicht toont de stand op 31 december.
- **Niet in deze versie**: bank automatisch koppelen (PSD2), grootboek, belastingadvies, gegevens overzetten uit appfmz (eerst apart vragen).
- Schermen: `docs/screens/geld-0-voor.jpg` (oud), `geld-1-overzicht.jpg`, `geld-2-bank.jpg`, `geld-3-bezittingen.jpg`, `geld-4-jaar.jpg`, `geld-5-telefoon.jpg`, `geld-6-bank-telefoon.jpg`.

### Youri AI in Geld (18 december 2026)
- Onder "Over voor jou" staat **Vraag het Youri AI**. Typ je vraag of zeg hem met de microfoon. Bijvoorbeeld: "Wat moet ik nog doen?", "Hoeveel heb ik over dit kwartaal?", "Hoeveel btw moet ik betalen?", "Waar zet ik een bon?", "Hoe lees ik de bank in?", "Wie heeft nog niet betaald?", "Ik heb een laptop gekocht", "Waar verander ik mijn IBAN?" of "Waarom gaat het fout?".
- Youri AI antwoordt kort met de bedragen van de gekozen periode, en een knop **Breng me erheen** die meteen het goede tabblad of formulier opent. Bij "Waarom gaat het fout?" legt hij de laatste melding uit en zegt wat je kunt doen.
- Hij werkt met vaste regels in je browser, zonder AI-dienst: je vragen en je geld gaan nergens heen. Spraak zet je browser om in tekst (Chrome via Google, iPhone via Apple).
- Bonnetjes: bij Geld uit of via Bewerken (ook bij regels uit de bank) voeg je een foto of PDF toe. De app leest de bon nog niet zelf uit.
- Schermen: `docs/screens/geld-7-youri-ai.jpg`, `geld-8-youri-ai-telefoon.jpg`.

## Fase 10 — Youri AI-inbox (18 december 2026)
- Nieuw menu-item **Youri AI** (tweede in het eigenaar-menu). Vaste regels, geen echte AI of internet: alles draait lokaal.
- Youri AI kijkt alleen naar PT-klanten die toestemming gaven en meldt: blessure of klacht, abonnement stopt binnen 14 dagen, 7 dagen niet getraind, 2× niet gekomen deze maand, slecht slapen of herstel, minder trainen dan het schema, voedingsdagboek of eiwit te laag, geen schema of schema ouder dan 6 weken, check-in na 14 dagen zonder notitie, nieuwe foto's, en een compliment bij elke 4 weken streak.
- Elke melding toont **waarom** (de cijfers) en een **voorstel**: een bericht (aan te passen, max. 400 tekens), een schema-concept, een notitie voor het dossier, een afspraak in de agenda of een tabblad openen.
- Knoppen: goedkeuren (bijv. "Versturen naar Piet"), **Later** (24 uur weg), **Niet nodig** (weg tot de oorzaak verandert). Filter per klant bovenaan.
- Niets gaat naar een klant zonder jouw klik. Een schema wordt een concept: je klant ziet het pas als jij publiceert. Een afspraak opent het agendaformulier, al ingevuld; jij kiest de tijd.
- Het dashboard toont "Youri AI heeft N meldingen voor je" met een link.
- Gewicht en oefengewichten gebruikt Youri AI niet (die deelt de klant-app niet met de trainer).
- Foto's: `docs/screens/inbox-1-overzicht.jpg`, `inbox-2-schema-voorstel.jpg`, `inbox-3-verstuurd.jpg`, `inbox-4-telefoon.jpg`, `inbox-5-tablet-schema.jpg`.
