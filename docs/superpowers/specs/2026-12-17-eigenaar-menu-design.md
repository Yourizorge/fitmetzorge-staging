# Fase 9A — Eigenaar-menu: dashboard, PT-klanten, app-leden (lokale app)

Status: ontwerp, ter goedkeuring door Youri. Lokaal in de durable app (`_offline/phase6e_server_v1`), synthetische data.

## Waarom

Youri (eigenaar én enige trainer) wil op één plek zijn hele bedrijf runnen in de nieuwe app, zodat appfmz ooit uit kan. appfmz blijft draaien tot de nieuwe app helemaal af is (Youri, 17-12-2026). Hij gaf de vrijheid om het "zo overzichtelijk en makkelijk mogelijk" opnieuw te ontwerpen.

Youri's eigen woorden over het dashboard: "Dashboard voor het hele bedrijf met taken die er nog gedaan moeten worden. Welke PT klanten aandacht nodig hebben, kort klein overzichtje financiën. Hoeveel leden etc." en "Mijn PT klanten moet ik kunnen coachen en ik moet kunnen zien wie de betaalde functie van de app gebruiken." "Alles moet in een eigenaar menu."

## Fase 9 in stukken (Claude's indeling, Youri gaf de vrijheid)

- **9A (dit ontwerp):** Eigenaar-menu (laptop eerst), Dashboard, PT-klanten met dossier (lezen + notities + toestemming), App-leden; bestaande eigenaarschermen (Geld, Abonnementen-beheer, Beloningen, Streaks) verhuizen naar het menu.
- **9B:** Schema- en voedingsbouwer (trainer maakt en publiceert een schema voor een PT-klant; trainingslog per oefening).
- **9C:** Agenda (afspraken, herhalen, herinneringen, aanwezigheid; afspraken in het dossier en op het dashboard).
- **9D:** Administratie-pariteit met appfmz (wat geld_v1 nog mist t.o.v. appfmz: bank/kas-afletteren, bezittingen en schulden, rapporten) en het meenemen van bestaande gegevens uit appfmz (migratie met terugdraaiplan).
- Niet in fase 9: chat/berichten (bestaat in appfmz ook niet), inschrijving met contract (staat in appfmz uit), Copilot/AI-inbox (fase 10), uitgebreide cijfers (fase 11).

## Doelen (9A)

1. Eén **Eigenaar-menu**, alleen zichtbaar voor de eigenaar, ontworpen voor de laptop (desktop eerst), bruikbaar op tablet, met snelle acties op de telefoon.
2. **Dashboard** met: Te doen, Aandacht PT-klanten, Leden in cijfers, Geld kort, Vandaag.
3. **PT-klanten**: lijst + dossier per klant om te coachen.
4. **App-leden**: wie gebruikt welke betaalde functie.
5. Alle bestaande eigenaarschermen bereikbaar via het menu in plaats van onderaan Instellingen.

## Niet-doelen / anti-doelen

- Niet: gezondheidsgegevens zichtbaar van leden die geen PT-klant zijn, of van PT-klanten zonder toestemming (Youri koos A, 17-12-2026).
- Niet: nieuwe gegevens verzinnen. Wat de nieuwe app nog niet meet (gewicht, stappen, slaap, voedingslog in de durable app) wordt eerlijk getoond als "Nog niet in de nieuwe app" en niet nagebootst.
- Niet: iets in appfmz of productie aanraken. Geen echte ledengegevens.
- Anti-doel: een druk scherm. Het dashboard moet in 10 seconden zeggen wat er vandaag moet gebeuren.

## Wat Youri ziet

### Indeling (laptop, ≥1024 px)

```
┌───────────────┬──────────────────────────────────────────────────────┐
│ FitMetZorge   │ Dashboard                          [Zoek lid…]       │
│ Eigenaar      ├──────────────────────────┬───────────────────────────┤
│ ▸ Dashboard   │ Te doen (5)              │ Aandacht PT-klanten (2)   │
│   PT-klanten  │ □ PT-aanvraag: member4   │ member3 · 9 dagen niet    │
│   App-leden   │ □ 1 mislukte betaling    │   getraind                │
│   Geld        │ □ Btw Q4 indienen 31-1   │ member2 · blessure gemeld │
│   Abonnementen│ □ 2 bonnetjes verwerken  │                           │
│   Groei       ├──────────────────────────┼───────────────────────────┤
│   Instellingen│ Leden 4  Free 1 · Pro 1 · │ Geld deze maand           │
│               │ AI 1 · PT 1 · proef 1     │ € 1.240  (vorige € 1.150) │
│ ← Naar de app │ nieuw 2 · opgezegd 0      │ open € 180 · te laat € 0  │
└───────────────┴──────────────────────────┴───────────────────────────┘
```

- Links een vaste menubalk (240 px). Onderaan "← Naar de app" (terug naar de gewone tabbladen).
- Tablet (768–1023 px): menubalk klapt in tot iconen met tekst eronder. Telefoon (<768 px): menu wordt een uitklapmenu bovenaan; dashboard-kaarten onder elkaar, in de volgorde Te doen → Aandacht → Vandaag → Geld → Leden.
- Elk item op het dashboard is klikbaar en opent het juiste scherm (taak → dat lid/die factuur; aandacht → dossier).
- Adres per scherm in de URL-hash (`#eigenaar/dashboard`, `#eigenaar/pt/<id>/training`) zodat terugknop en herladen werken.

### Dashboard

- **Te doen**: één lijst, belangrijkste bovenaan. Bronnen in 9A (alles wat er lokaal al is):
  - open PT-aanvraag (billing `pt_request` status open) → "PT-aanvraag beoordelen: {naam}"
  - mislukte betaling (abonnement `past_due`) → "Betaling mislukt: {naam}"
  - btw-periode af te sluiten (geld_v1 vat-melding) → "Btw {periode} indienen vóór {datum}"
  - onverwerkte bonnetjes / concept-facturen (geld_v1) → "{n} bonnetjes verwerken", "{n} concept-facturen versturen"
  - PT-klant zonder notitie of contact in 14 dagen → "Check-in met {naam}"
  - PT-klant die nog geen toestemming gaf → "Wacht op toestemming: {naam}" (alleen info)
  - Een taak verdwijnt vanzelf als de oorzaak weg is. "Later" verbergt een taak 24 uur (eigenaar-instelling, bewaard).
- **Aandacht PT-klanten** (alleen PT-klanten met toestemming), regels in volgorde:
  1. blessure/ziek gemeld (healthLatch) — "blessure gemeld"
  2. 7+ dagen niet getraind (growth trainingsdagen) — "{n} dagen niet getraind"
  3. streak gebroken deze week na ≥2 weken (achieve) — "streak gebroken"
  4. abonnement/PT loopt binnen 7 dagen af — "PT stopt {datum}"
  Maximaal 5 getoond, met "Alle {n}" link naar PT-klanten gefilterd op aandacht.
- **Leden in cijfers**: totaal, per pakket (Free, Pro, Youri AI, Personal Coaching), in proefperiode, nieuw deze maand, opgezegd deze maand. Bron: billing.
- **Geld kort**: omzet deze maand en vorige maand, openstaand, te laat, volgende btw-datum. Bron: geld_v1.
- **Vandaag**: "Geen agenda in deze versie — komt in 9C" totdat 9C klaar is; daarna de afspraken van vandaag.

### PT-klanten

Lijst (tabel op laptop): Naam · Status (actief / aandacht / wacht op toestemming) · Laatste training · Streak · Trainingen deze maand · PT sinds · Volgende afspraak (9C). Filter: Alle / Aandacht / Wacht op toestemming. Zoeken op naam. Knop "PT-klant toevoegen" (bestaand lid kiezen → zelfde als `owner_pt_add`).

**Dossier** (klik op klant): kop met naam, pakket, PT sinds, toestemming-status; tabbladen:

- **Overzicht**: aandachtpunten, streak, trainingen per week (laatste 8 weken, staafjes), laatste notitie, doel uit intake.
- **Training**: trainingsdagen en afgeronde trainingen (sets) uit de nieuwe app; actuele plan/voorstel-status. Schema maken komt in 9B (knop zichtbaar maar uitgeschakeld met uitleg).
- **Voeding**: wat de nieuwe app al heeft (voedingsvoorkeuren); voedingslog "Nog niet in de nieuwe app".
- **Voortgang & herstel**: herstelmeldingen en blessure-status, prestaties; gewicht/stappen/slaap "Nog niet in de nieuwe app".
- **Notities**: privénotities van Youri (alleen eigenaar ziet ze, lid nooit), nieuwste boven, met datum; toevoegen, bewerken, verwijderen (verwijderen vraagt bevestiging). Max 4000 tekens per notitie.
- **Historie**: tijdlijn van gebeurtenissen (PT gestart, toestemming gegeven/ingetrokken, betalingen, prestaties, notities).

Zonder toestemming toont het dossier alleen kop, Notities en Historie, met de uitleg "{naam} heeft nog geen toestemming gegeven om gegevens te delen."

### App-leden

Tabel: Naam · Pakket · Sinds · Proef tot · Opgezegd per · Laatst actief · Streak · Prestaties · Beloningen. Filter op pakket en status. Klik → zijpaneel met dezelfde velden + knoppen die al bestaan in Abonnementen-beheer (toegang geven/intrekken, PT-klant maken). Geen gezondheidsgegevens (keuze A).

## Toestemming (AVG)

- Een PT-klant moet zelf toestemming geven: in Instellingen van het lid een kaart "Gegevens delen met je trainer" met uitleg wat Youri ziet (trainingen, streak, herstel/blessure, voedingsvoorkeuren, intake-doel) en een knop "Toestaan"; intrekken kan altijd ("Stoppen met delen").
- Bij de start van PT (aanvraag geaccepteerd of door Youri toegevoegd) krijgt het lid een melding "Youri is je trainer. Wil je je gegevens met hem delen?" (via achieve_v1-inbox, categorie abonnement).
- Toestemming is gekoppeld aan de relatie (trainer + lid). Stopt PT of trekt het lid in, dan ziet Youri vanaf dat moment alleen nog kop, Notities en Historie.
- Elke inzage-wijziging komt in de Historie.

## Hoe (Claude's keuzes, Youri liet de techniek vrij)

- **Benaderingen overwogen:**
  1. *Eigen eigenaar-console in de nieuwe app* (gekozen): een apart scherm met menubalk, gevuld uit de bestaande diensten (billing, growth, achieve, geld) plus een nieuwe kleine `coach_v1`-dienst voor relaties, toestemming, notities en taak-uitstel. Desktop-eerst zonder de leden-app te veranderen.
  2. *Meer tabbladen in de bestaande leden-app*: afgewezen — telefoon-eerst, wordt onoverzichtelijk, botst met "laptop eerst" voor trainers in het masterplan.
  3. *Trainerkant in appfmz laten en koppelen*: afgewezen — appfmz is productie en blijft ongewijzigd; het doel is één app.
- **Nieuwe module `coach_v1`** (zelfde opbouw als growth_v1/achieve_v1: rules, store + PostgreSQL-tabel via de pipe, service, front, ui):
  - document per relatie `trainer:member` met `consent` (boolean + tijdstip), `notes[]`, `events[]`; document per trainer met `snoozed{taskKey: until}`.
  - trainer = eigenaar (`OWNER_ACTOR`); de relatie bestaat zolang billing een actieve `personal_coaching`-toegang voor het lid heeft.
  - **Isolatie**: elke dossier-operatie controleert dat de vrager de trainer van die relatie is. Er komt een tweede synthetische trainer in de tests om te bewijzen dat trainer A nooit klanten of notities van trainer B ziet (masterplan-gate).
- **Ledengegevens voor het dossier (Claude's keuze na de bouwerscheck):** de gegevens die een lid zelf in de app invult (afgeronde sets, herstelmeldingen, blessure/ziek, intake-doel, voedingsvoorkeuren) staan in de Python-backend en worden nu alleen aan het lid zelf gegeven. 9A voegt daarom een **nieuwe alleen-lezen trainer-inzage in de backend** toe: de backend geeft een beperkte projectie van één lid terug, alleen als de vrager de trainer van een actieve relatie is én het lid toestemming gaf. De controle gebeurt op de server, niet alleen in de Node-laag. Zonder deze inzage zou Youri niet kunnen coachen. Kost: 9A wordt groter (Python/PG + extra beveiligingsgrens, met eigen tests: geen relatie, geen toestemming, ingetrokken, verkeerde trainer → geweigerd).
- **Trainers (Claude's keuze na de bouwerscheck):** in de app is de trainer altijd de eigenaar. Het datamodel is wel klaar voor meer trainers: relaties worden opgeslagen als `trainer:lid`, en een PT-toegang krijgt het trainer-veld = eigenaar. "Trainer B" bestaat in 9A alleen als synthetische testgebruiker op dienst- en backendniveau om de isolatie te bewijzen. Een echte tweede trainer die kan inloggen (met eigen, beperkte trainersweergave zonder het Eigenaar-menu) komt pas als Youri iemand aanneemt.
- **Lezen uit bestaande diensten** via kleine, geteste functies (zoals `growth.summary`, `billing.endingFor` in fase 8): `billing.ownerOverview`/pakketten/past_due/PT-aanvragen, `growth.summary`, `achieve` streak en prestaties, `geld` maandomzet/open/te laat/btw/bonnetjes; ledengegevens via de nieuwe trainer-inzage hierboven.
- **Scherm**: nieuwe `owner_v1/ui.js` + `ui.css` (vanilla JS, zoals de rest), gemount wanneer de eigenaar inlogt: een knop "Eigenaar" bovenaan opent de console over het hele venster. Bestaande eigenaarschermen (FMZBillingOwner, FMZGeld, FMZGrowth.owner, FMZAchieve.owner) worden in de console in hun menu-item gemount in plaats van onder Instellingen.
- **Uiterlijk**: App-shell (menubalk + filterbare tabel + detail), rustig en zakelijk, dichter dan de leden-app (8–32 px ruimte-schaal), fjordpalet (#30566A hoofd, #23414F tekst/menubalk, #C9DAE1 lijnen/accent, #F7F8F6 achtergrond), systeemlettertype (geen externe fonts i.v.m. CSP), aandacht in rood #9B2C2C alleen voor echte aandacht, nooit kleur als enige signaal (altijd tekst erbij). Klikdoelen ≥ 44 px, zichtbare focus, toetsenbord-navigatie in tabellen, geen animaties behalve korte overgang bij openen van het dossier (respecteert reduced-motion).
- **Tijd**: billing-simulatieklok, Amsterdam-tijd, zoals fase 7/8.

## Klaar wanneer (gate 9A)

- Eigenaar ziet het menu; een lid niet (test).
- Backend-inzage geweigerd zonder relatie, zonder toestemming, na intrekken en voor een andere trainer (test).
- Dashboard toont alle bronnen hierboven met synthetische data; elk item linkt goed.
- PT-klant zonder toestemming: alleen kop/Notities/Historie; met toestemming: alle tabbladen (test).
- Trainer A ziet nooit klanten/notities van trainer B (test).
- Notities nooit zichtbaar voor het lid (test).
- Browsercheck op 1440, 1024, 768 en 375 px.
- Volledige testsuite groen, eindreview, uitleg `docs/EIGENAAR_LOCAL_*.md`.

## Over aan de bouwer

Exacte tabelkolommen-breedtes, icoonkeuze (SVG, geen emoji), hoe de "Later"-knop er uitziet, en de precieze bronnen-functies per dienst, binnen de regels hierboven.
