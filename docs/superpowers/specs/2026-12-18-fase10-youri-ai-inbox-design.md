# Fase 10 — Youri AI-inbox (privé trainer-copilot, lokale app)

Datum: 18 december 2026 · Eigenaar: Youri · Plek: lokale staging-app, niet live.

## Waarom
Masterplan fase 10: een privé Copilot en "AI Coach Inbox" voor de trainer. Youri koos (17 dec):
"doen we eerst fase 10 dan fase 9" na dit voorstel: een inbox in het Eigenaar-menu waar Youri AI
zelf meldt wie aandacht nodig heeft, met de cijfers erbij en een voorstel dat Youri goedkeurt,
aanpast of later doet. Niets gaat vanzelf naar een klant; klanten zien de inbox nooit.

## Doelen
1. **Menu-item "Youri AI"** in het Eigenaar-menu met een inbox: één kaart per melding, belangrijkste
   bovenaan. Filter: Alle / per klant. Teller ook als taak op het Dashboard.
2. **Meldingen (signalen)** per actieve PT-klant **met toestemming**, alleen uit gegevens die de app
   al heeft, elk met "Waarom" (de cijfers):
   - blessure of ziekte gemeld;
   - PT stopt binnen 14 dagen;
   - 7+ dagen niet getraind;
   - 2+ keer niet gekomen deze maand (agenda);
   - slaap gemiddeld < 7 uur (min. 3 nachten, laatste 7);
   - herstelgevoel gemiddeld ≤ 5 van 10 (min. 3 metingen, laatste 7);
   - traint minder dan het schema (gem. laatste 4 weken < schemadagen − 1, schema ≥ 3 dagen);
   - eet-dagboek weinig bijgehouden (< 50% afgevinkt over afgesloten dagen, min. 3) of eiwit
     gemiddeld < 80% van het doel (min. 3 dagen);
   - schema ouder dan 6 weken, of nog geen schema;
   - check-in nodig (14 dagen geen notitie);
   - nieuwe foto's om te beoordelen;
   - compliment: streak van 4, 8, 12… weken.
3. **Voorstel per melding**, door Youri te bewerken vóór goedkeuren:
   - **Bericht** → bij Goedkeuren krijgt de klant het als melding in de app ("Bericht van Youri").
   - **Schema-concept** (lichtere week: 1 set minder per oefening; minder dagen; nieuw blok;
     eerste schema) → bij Goedkeuren komt het als **concept** in de schema-bouwer, nooit gepubliceerd.
   - **Notitie** (check-in voorbereiding met de cijfers) → bij Goedkeuren opgeslagen als privénotitie.
   - **Afspraak** (evaluatiegesprek) → opent de agenda met het formulier al ingevuld.
   - **Openen** (foto's) → opent het juiste tabblad.
   Knoppen: **Goedkeuren**, **Aanpassen** (tekst/voorstel bewerken), **Later** (24 uur weg),
   **Niet nodig** (weg tot er iets nieuws is).
4. Een melding komt terug als de oorzaak opnieuw optreedt (sleutel bevat het datapunt, bv. de
   laatste trainingsdag of de schemaversie), niet elke keer dat de pagina laadt.

## Niet-doelen
- Geen echte AI/taalmodel, geen netwerk, geen kosten: vaste regels (zoals Youri AI in 9B/9C/9D).
- Niets automatisch naar klanten; geen schema publiceren vanuit de inbox.
- Geen gewicht/metingen/stappen (nog niet lokaal; komt bij de overstap, fase 9-rest).
- Geen klanten vergelijken of bedrijfscijfers (fase 11). Geen medisch advies: bij blessure
  verwijst het voorstel naar huisarts/fysio.

## Aanpakken
- **A (gekozen): pure regelmodule `coach_v1/inbox.cjs` + service-ops in coach_v1.** Gebruikt dezelfde
  toestemmingsgecontroleerde dossiergegevens als 9A/9B; status (afgehandeld) in het trainerdocument.
- B: signalen in de Python-store berekenen. Afgewezen: dubbele logica, lastiger testen.
- C: meldingen in de bestaande "Aandacht"-kaart stoppen. Afgewezen: geen ruimte voor voorstel en goedkeuren.

## Regels
- Alleen de eigenaar (owner_only). Member-ops geven nooit inbox-gegevens (test).
- Alleen klanten met actieve relatie én toestemming; de server haalt gegevens via memberView.
- Status: `inbox_done[key]=at` (Goedkeuren/Niet nodig), max. 500, ouder dan 120 dagen vervalt.
  "Later" gebruikt de bestaande snooze (24 uur).
- Bericht: 1–400 tekens; schema-concept moet `planOk` zijn; notitie ≤ 4000 tekens.
- Goedkeuren controleert opnieuw dat de melding nog bestaat (anders `not_found`).
- Uiterlijk: zelfde stijl als het Eigenaar-menu (fjord), kaarten met rode rand alleen bij blessure,
  telefoon eerst, knoppen ≥ 44 px, nooit kleur als enige signaal.

## Aan de bouwer
Exacte zinnen van de voorstellen, volgorde binnen dezelfde prioriteit, kaartopmaak.
