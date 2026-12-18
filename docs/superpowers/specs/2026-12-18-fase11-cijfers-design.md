# Fase 11: Cijfers voor de eigenaar

Goedgekeurd door Youri op 2026-12-18 ("Ja bouw het zo"), na toetsing door drie experts: meten, ondernemer en privacy (AVG).

## Waarom
Youri wil zien hoe het bedrijf gaat en wat leden het meest en het minst gebruiken, "zodat we kunnen monitoren waarom mensen blijven of weggaan … zodat we dan kunnen blijven verbeteren".

## Wat er komt
Er komt een eigenaar-pagina **Cijfers** in het menu, tussen Geld en Abonnementen. De pagina heeft vijf blokken.

1. **Omzet per maand**
   - Het geld dat is binnengekomen volgens Geld, incl. btw, apart voor app en PT, plus het totaal.
   - De afgelopen 12 maanden staan als staafjes naast elkaar. Bij deze maand staat ook vorige maand.
   - Daarnaast de vaste maandomzet: de lopende app-abonnementen per maand plus de vaste PT-pakketten in Geld.
2. **Leden**
   - Het aantal leden nu per soort toegang: gratis, Pro, Youri AI (betaald), proef, PT, en gratis van Youri (cadeau of vriendenbeloning).
   - Per maand, over 6 maanden, het aantal nieuwe leden en het aantal dat stopte.
   - Proef naar betaald: "x van y proefperiodes werden betaald".
3. **Gebruik**
   - Per onderdeel hoeveel verschillende leden het deze week en vorige week gebruikten. Daarbij staat "x van y actieve leden".
   - De lijst is gesorteerd van meest naar minst gebruikt.
   - Ook staat erbij hoeveel leden 2 weken of langer niets deden. Dit is alleen een aantal, met een link naar PT-klanten. Daar ziet Youri al namen, alleen bij PT-klanten met toestemming.
4. **AI-kosten tegenover omzet**
   - De AI-kosten per maand tegenover de app-omzet.
   - Lokaal zijn er nog geen echte AI-aanroepen. Dan staat er "Nog niet gemeten". De koppeling (`aiCostMonth`) ligt klaar.
5. **Waarom mensen opzeggen**
   - Bij opzeggen kan het lid één reden kiezen uit een vaste lijst, zonder open tekstvak. Het mag de vraag ook overslaan, en opzeggen werkt altijd.
   - De pagina toont de redenen pas vanaf 5 opzeggingen in totaal. Tot die tijd staat er de tip om het persoonlijk te vragen.

## Privacyregels (gekozen bij de toetsing)
- Gebruik wordt bewaard als **aantallen per onderdeel per week, zonder wie**.
  - Tijdens de lopende week houdt de app per onderdeel tijdelijk een lijst met onherkenbare codes bij. Elke code is een HMAC met een geheim dat alleen die week bestaat. Zo telt de app elk lid maar één keer.
  - Na afloop van de week worden de codes en het geheim weggegooid. Alleen de aantallen blijven over.
- **Minimale groep van 5.** De server stuurt nooit een aantal van 1 tot en met 4. In plaats daarvan staat er "minder dan 5". Een week met minder dan 5 actieve leden toont "te weinig om te tonen".
- **Geen percentages onder 20 leden.** Dan staan er alleen aantallen.
- Opzegredenen worden opgeslagen als aantal per maand per reden, zonder wie.
- Het verband tussen gebruik en blijven, per lid, komt pas later. Dat gebeurt alleen als leden er zelf voor kiezen (opt-in), en pas bij tientallen leden.
- **Teksten:**
  - In de ledenapp, bij Privacy en toestemming, komt één zin over het tellen.
  - In de PT-toestemmingstekst staat nu ook "wanneer je de app voor het laatst gebruikte".
  - Voor de privacyverklaring op de website komt er een alinea in `docs/privacy-alinea-cijfers.md`. Die publiceren gebeurt pas op Youri's ja.
- Gratis leden tellen mee bij gebruik, maar niet bij omzet.

## Aanpakken die zijn overwogen
- **A. Per lid bewaren wat diegene gebruikt, en alleen aantallen tonen.** Dit adviseerden de meetexpert en de ondernemer. Afgevallen vanwege de AVG: het gaat om gezondheidsfuncties.
- **B. Alleen aantallen per onderdeel, met een minimale groep.** Dit adviseerde de privacy-expert. **Gekozen**, samen met de tijdelijke codes voor het tellen van "verschillende leden".
- **C. Niets meten, alleen gesprekken voeren.** Afgevallen, want Youri wil het gebruik zien. Het persoonlijke gesprek blijft wel de tip bij opzeggers.

## Opbouw
- Nieuwe module `cijfers_v1`, op dezelfde manier opgebouwd als achieve_v1:
  - `store.cjs`, met het document van de eigenaar;
  - `cijfers_store.py`, schema `fmz_cijfers_local`, tag `"cijfers":1`;
  - `rules.cjs` met pure functies;
  - `service.cjs` met de owner-op `cijfers_read`;
  - `front.cjs`;
  - `ui.js` en `ui.css`.
- Gebruik wordt geteld in `durable_local_front.cjs` bij geslaagde operaties van leden: operatienaam → onderdeel. Een app-open (`/api/today`) telt als "actief".
- `billing_cancel` krijgt een optioneel veld `reason` uit een vaste lijst.

## Wat nog niet
- AI die de cijfers uitlegt.
- Het verband tussen gebruik en blijven per lid.
- Export.
