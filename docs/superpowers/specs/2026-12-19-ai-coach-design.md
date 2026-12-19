# Youri AI als echte coach (Claude) — ontwerp (2026-12-19)

Goedgekeurd door Youri op 2026-12-19 ("Nee niet meelezen" + "Ja bouw maar").

## Waarom
Youri AI is de kern van de betaalde app (besluit 2026-12-16). Youri wil een coach die "echt alles
kan": elke vraag over sport, voeding en herstel beantwoorden, schema's maken en aanpassen,
trackers uitleggen en bijhouden, tips geven en foto's beoordelen, in Youri's stem. Leden betalen
daarvoor; het moet binnen het AI-tegoed van ~€3 per lid per maand blijven (zie
`2026-12-19-ai-tegoeden-design.md`).

## Wat leden kunnen (Youri's woorden en besluiten)
- **Vrije chat** in het scherm Youri AI (typen of inspreken): elke vraag over training, voeding,
  herstel, de app en hun eigen voortgang. Antwoord in Youri's stem, in NL/EN/DE.
- **Trainingsschema**:
  - zelf maken: oefeningen kiezen uit de lijst van 898 (met animatie), sets/herhalingen/rust per
    dag. Gratis, onbeperkt, altijd aan te passen;
  - laten maken: het lid typt wat hij wil ("3 dagen, thuis met dumbbells, focus billen en rug") en
    Youri AI maakt het. Max **2 per kalendermaand** (Amsterdam);
  - altijd aanpassen: zelf (gratis) of via Youri AI ("vervang de squat", "maak dinsdag korter").
- **Voedingsschema**: laten maken op basis van doel, voorkeuren, uitsluitingen en allergieën. Max
  **2 per kalendermaand**; kleine aanpassingen ("geen vis", "meer eiwit 's ochtends") onbeperkt
  binnen het tegoed. Zelf aanpassen: gratis.
- **Trackers**: uitleg ("waarom 2 liter?"), en bijhouden via de chat ("ik heb net 500 ml
  gedronken", "8000 stappen") → voorstel met Ja-knop.
- **Tips**: op vraag, en gericht op eigen gegevens (check-ins, trainingen, trackers).
- **Fotocheck**: Claude beoordeelt de voortgangsfoto's vriendelijk en eerlijk.

## Vaste regels (besluiten Youri, blijven gelden)
- Alles wat iets in de app verandert is een **voorstel** dat het lid bevestigt (Ja / Nee / Aanpassen).
- PT-klanten: een nieuw schema of grote wijziging moet Youri eerst goedkeuren (Route A, bestaande
  trainer-inbox); een eendagswijziging mag het lid zelf.
- **Niet meelezen**: Youri ziet de AI-gesprekken van leden niet. Hij ziet alleen de voorstellen en
  schema's die AI maakte (bij PT-klanten ter goedkeuring) en de kosten in Cijfers.
- Claude only, officiële Anthropic SDK, model `claude-sonnet-5-5` (kostenplan goedgekeurd).
- Alleen volwassenen; voor gebruik eerst aparte toestemming "mijn gegevens gaan naar Claude
  (Anthropic) om mij te coachen" (versie bewaard, intrekbaar → AI uit, vaste regels blijven).
- Gratis leden: geen Claude (alleen de bestaande algemene tip + proefperiode).

## Kosten en tegoed
Maandtegoed 300 AI-acties (≈ €3 aan Claude). Verbruik per handeling:
| Handeling | Acties |
|---|---|
| Chatantwoord / uitleg / tip | 1 |
| Kleine aanpassing schema of voeding via AI | 1 |
| Trainingsschema laten maken | 5 (max 2 per maand) |
| Voedingsschema laten maken | 5 (max 2 per maand) |
| Fotocheck | 5 |
| Tracker invullen via chat | 1 (het is een chatantwoord) |
| Zelf maken / zelf aanpassen | 0 |
Voorbeeldmaand: 4 schema's (20) + 4 fotochecks (20) laat ~260 vragen over.
Limiet 2+2 bereikt → nieuw schema kan weer op de 1e, kleine aanpassingen blijven kunnen. Een
extra pakket verhoogt alleen de acties, niet de schemalimiet (Youri kan per lid in Beheer de
limiet verhogen — builder: een veld naast "AI per maand").
Tegoed op → chat zegt dat en verwijst naar Abonnement; zelf maken/aanpassen blijft werken.
Mislukt Claude (storing, weigering, ongeldig voorstel) → geen verbruik.

## Veiligheid (harde grenzen, door de app gecontroleerd, niet alleen door de prompt)
- Oefeningen alleen uit `oefeningen_v1/catalog.json`; sets 1–6, herhalingen 1–30, rust 15–300 s,
  2–6 trainingsdagen; onbekende oefening → voorstel geweigerd en opnieuw gevraagd (max 1 keer).
- Voeding: niet onder max(1500 kcal man / 1200 vrouw, BMR-schatting) en niet meer dan 750 kcal
  tekort per dag; uitgesloten producten en allergieën nooit in het voorstel; producten uit de
  bestaande voedingslijst (`member_v1/foods.js`) of als vrije tekst zonder waarden gemarkeerd.
- Pijn, blessure, medicijnen, zwangerschap, eetstoornis-signalen, medische vragen → geen schema
  of advies, wel doorverwijzen naar Youri / huisarts (bestaande tekst `pain`).
- Geen diagnoses, geen supplementen-/medicijnadvies, geen crashdiëten.
- Fotocheck: alleen houding, zichtbare voortgang en motivatie; nooit gewicht/vetpercentage
  schatten, nooit opmerkingen over lichaamsvormen die kunnen kwetsen.

## Aanpak
- **A (gekozen)**: chat op de Messages API (server), Claude krijgt een paar eigen app-functies
  ("tools"): `schema_voorstel`, `voeding_voorstel`, `aanpassing_voorstel`, `tracker_voorstel`,
  `lees_gegevens`. Elke functie maakt alleen een voorstel; de server controleert het tegen de
  regels hierboven en de limieten. Gesprek + eigen gegevens als context; prompt caching voor de
  vaste systeemtekst.
- B (afgewezen): losse knoppen per functie zonder vrije chat — goedkoper maar kan geen "alles".
- C (afgewezen): Managed Agents (Anthropic host de lus) — extra kosten per looptijd, minder grip
  op tegoed, limieten en veiligheid in de eigen server.

## Bewaren
- Gesprekken: per lid op de server, laatste 30 dagen, alleen voor het lid zelf zichtbaar; lid kan
  het gesprek wissen. Naar Claude gaan alleen de laatste ~20 berichten + samenvatting van
  eigen gegevens (geen naam, e-mail of foto's behalve bij fotocheck).
- Schema's: zelf gemaakte en AI-gemaakte schema's in de bestaande plan-opslag met bron
  ("zelf" / "Youri AI" / "trainer"); oude versies blijven in de historie.

## Volgorde van bouwen (elk deel apart testbaar en bruikbaar)
1. Toestemming + vrije chat (vragen, uitleg, tips) met tegoed.
2. Trainingsschema: zelf maken/aanpassen, laten maken, aanpassen via AI, limiet 2.
3. Voedingsschema: laten maken, aanpassen, limiet 2.
4. Trackers bijhouden via de chat.
5. Fotocheck met Claude.
6. Cijfers: echte kosten uit `usage` van Claude i.p.v. de schatting van 1 cent.

## Niet in deze stap
- Verhuizen naar de appfmz-server (pas als alles af is, daarna test Youri).
- Push-berichten die AI zelf verzint; e-mail.

## Keuzes van Claude na de controle (Youri kan ze terugdraaien)
1. Deze kostentabel geldt voor de nieuwe Claude-functies. De bestaande regelfuncties (korter
   trainen 1, dagcoaching 1) blijven; de intake-functie "nieuw schema" wordt 5 als Claude het maakt
   (was 2 in het tegoedontwerp, toen Claude alleen herformuleerde). De vaste-zinnen-chat wordt
   vervangen door de Claude-chat; zonder tegoed/toestemming valt de chat terug op de vaste zinnen.
2. Acties worden verbruikt zodra Claude een geldig voorstel of antwoord gaf (het werk is gedaan),
   ook als het lid "Nee" zegt. De limiet 2+2 telt pas bij "Ja, gebruiken" (dus een afgewezen
   voorstel kost geen schemaplek). Ongeldig na 1 herkansing → geen verbruik.
3. PT-klant: nieuw trainings- of voedingsschema = Youri keurt goed (bestaande trainer-inbox);
   aanpassingen die de dagen/structuur behouden (oefening vervangen, sets, één maaltijd) = lid
   alleen + korte notitie voor Youri. Een openstaande goedkeuring blokkeert de chat niet.
4. Inspreken: de bestaande knop (spraakherkenning van de browser) blijft; de toestemmingstekst
   noemt dat spraak via de browser loopt.
5. Lichaamsgegevens: leeftijd, lengte en gewicht komen uit de intake; geslacht wordt bij het eerste
   voedingsschema gevraagd (man/vrouw/zeg ik liever niet). Ontbreekt iets → Claude vraagt het eerst;
   bij "liever niet" geldt de hoogste ondergrens (1500 kcal). Onder 18 → geen voedingsschema.
6. Kosten: een chatbeurt telt altijd als 1 actie, hoe vaak Claude ook iets opzoekt; max 4 opzoek-
   stappen per beurt, antwoord max ~800 tokens, laatste 20 berichten. De echte kosten (usage)
   worden per lid opgeslagen; Cijfers waarschuwt als een lid boven €4 per maand komt.
7. Foto's: de Claude-toestemming heeft een apart vinkje "ook mijn foto's laten beoordelen"; zonder
   dat vinkje blijft de fotocheck op de bestaande regels.

## Aan de bouwer
- Exacte prompts, tool-schema's, opslagvorm van gesprekken, schermindeling (in de huisstijl
  fjord), BMR-formule (Mifflin-St Jeor), samenvatting van eigen gegevens.
