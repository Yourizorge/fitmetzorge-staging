# Fotocheck door Youri AI (lokale app)

Datum: 18 december 2026 · Eigenaar: Youri · Plek: lokale staging-app, niet live.

## Waarom
Youri (18 dec): Youri AI moet progressiefoto's kunnen vergelijken en zeggen wat gegroeid is, wat
achterloopt en wat je kunt doen om dat te laten groeien. "Ik beoordeel alleen PT-klanten", dus dit
is voor leden met het Youri AI-pakket. Zij moeten toestemming geven, horen dat de foto's alleen
hiervoor gebruikt worden, en de foto's moeten goed beveiligd zijn.

## Besluiten van Youri
- Alleen voor leden met Youri AI die **geen** PT-klant zijn. PT-klanten houden "Foto voor Youri";
  Youri AI beoordeelt hun foto's nooit, ook niet als voorstel (antwoord 18 dec).
- Aparte toestemming, met uitleg: alleen voor deze beoordeling, goed beveiligd.

## Doelen
1. **Toestemmingsscherm** (versie `fotocheck-1`), vóór de eerste foto. Tekst (nl/en/de):
   - foto's worden alleen gebruikt om je voortgang te beoordelen;
   - alleen jij ziet ze; Youri en andere mensen niet;
   - ze worden versleuteld bewaard en nooit gedeeld of gebruikt om AI te trainen;
   - je kunt ze altijd wissen; intrekken wist alles direct.
   Knoppen: "Ik geef toestemming" / "Niet nu". Intrekken in Instellingen en op de fotocheck-kaart.
2. **Fotoset**: 3 vaste houdingen (voor, zij, achter) met korte uitleg (zelfde licht, zelfde plek,
   strakke kleding, ontspannen staan). Pas compleet met alle 3. Foto's worden in de browser
   verkleind en opnieuw opgeslagen (geen locatie- of toestelgegevens), max. 90 kB per foto.
3. **Beoordeling**: max. 1 per 14 dagen, vergelijkt de nieuwe set met de vorige (of geeft bij de
   eerste set een startpunt). Uitkomst:
   - **gegroeid/verbeterd** (0–3 punten), **loopt achter** (0–3 punten), **tips** (2–3), elk met een
     oefening uit de bestaande oefeningenlijst; plus één korte zin in Youri's toon.
   - **Droger of meer vet** mag (Youri, 18 dec: "dat is wel de realiteit vaak"): een vaste keuze
     `drier` / `same` / `more_fat` / `unclear`, die de app met vaste, eerlijke en respectvolle tekst
     toont, met een tip erbij (bv. voeding of stappen). Geen percentages, kilo's of getallen over vet
     of gewicht, en geen oordeel over uiterlijk (mooi, lelijk, dik, dun). Geen medisch advies; bij
     pijn: verwijzing naar huisarts/fysio.
4. **Vergelijken**: nieuwe en vorige set naast elkaar per houding, met de beoordeling eronder.
5. **Bewaren en wissen**: max. 12 sets (± half jaar); oudste vervalt. "Alles wissen" knop.
   Intrekken van toestemming wist alles direct. Youri AI gestopt → alles gewist na 30 dagen.
6. Gratis/Pro-lid ziet een korte uitleg "Onderdeel van Youri AI" (geen AI-kosten). PT-klant ziet
   niets nieuws.

## Niet-doelen
- **Geen echte AI-aanroep nu.** De beoordeling loopt via een vaste nep-beoordeling (deterministisch)
  achter een "provider"-aansluiting, zoals Youri AI nu werkt. De echte AI (Claude met
  beeldherkenning) gaat pas aan na Youri's ja, omdat het per beoordeling geld kost.
- Tips zetten nog niets in het schema (later, als het schema van Youri AI-leden eigen opslag heeft).
- Youri (eigenaar) kan deze foto's niet zien: geen eigenaar-ops. Alleen een anoniem aantal in Cijfers.

## Aanpakken
- **A (gekozen): nieuwe module `fotocheck_v1`** (regels, service, Python-store, front, UI), zoals
  cijfers_v1. Eigen database-schema, eigen toestemming, losgekoppeld van PT-foto's.
- B: PT-foto's (coach_v1) uitbreiden. Afgewezen: die zijn voor Youri zichtbaar; mengen maakt de
  belofte "alleen jij ziet ze" lastig te bewaken.
- C: foto's alleen in de browser bewaren. Afgewezen: weg bij nieuwe telefoon; vergelijken over
  maanden kan niet.

## Beveiliging
- Foto's versleuteld met AES-256-GCM in de Node-service, voordat ze naar de opslag gaan; sleutel per
  lid afgeleid (HKDF) uit een hoofdsleutel in een bestand buiten git (`FMZ_FOTO_KEY_FILE`). Zonder
  sleutel: functie uit (`fotocheck_unavailable`), nooit onversleuteld bewaren.
- Alleen het lid zelf leest of schrijft zijn foto's (actor uit de sessie, nooit uit het verzoek).
  Eigenaar en andere leden krijgen `member_only`/`not_found`.
- Alleen jpeg/png/webp, magic-bytes gecontroleerd, max. 90 kB, max. 3 per set.
- Bij echte AI later: alleen de 2 sets van dat lid gaan mee, zonder naam; geen opslag bij de
  aanbieder (zero retention waar mogelijk); budgetgrens per maand.

## Toetsbaar
- Zonder toestemming geen upload; intrekken wist alles (test).
- PT-klant of niet-AI-lid: `not_eligible`.
- Tweede beoordeling binnen 14 dagen: `too_soon` met datum.
- Uitkomst-controle wijst verboden woorden en onbekende oefeningen af (test).
- Opslag bevat geen leesbare foto-bytes (test vergelijkt met origineel).
