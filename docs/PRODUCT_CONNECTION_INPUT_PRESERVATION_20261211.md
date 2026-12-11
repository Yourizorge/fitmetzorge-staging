# Verbinding controleren met behoud van nieuwe invoer

De bestaande knop **Verbinding controleren** opent al een navigatiereview bij
onbewaarde invoer. Die review beschermde uitsluitend de invoer vóór de GET.
Een lid kon daarna, terwijl de GET wachtte, verder typen. De late `refresh()`
nam het antwoord over en renderde het formulier opnieuw, waardoor die nieuwe
invoer verdween. Dit was een concrete open fout in de bestaande kernhandeling
voor fout-/invoerbehoud; er is geen nieuwe productregel of tweede preview gebouwd.

De handeling controleert nu de serververbinding terwijl nieuwe invoer behouden
blijft. Ze meldt in NL/EN/DE dat de weergave niet is vernieuwd. De gebruiker kan
daarna opnieuw controleren en via de bestaande review expliciet verwerpen, of
annuleren en verder werken. Er wordt geen opslag of actiebevestiging geclaimd.

## Wijzigingen

- `_offline/phase6e_server_v1/ui.js`: een tijdelijke, alleen in geheugen bewaarde
  momentopname voor deze expliciete read. Controleert oorspronkelijke view/tab,
  veldidentiteit, waarden, selecties, checkboxen, ongeldige numerieke invoer,
  lokaal eetmoment en pending request vóór overname van het antwoord. Ook na
  asynchrone projectievalidatie wordt opnieuw gecontroleerd. De gewone
  action/readbackpaden behouden hun bestaande gedrag.
- `_offline/phase6e_server_v1/connection_status.js`: onderscheidt behouden
  invoer, gewijzigde weergave en verloren toegang van een niet-verzonden read.
  Nieuwe verbindingsactiviteit wist oude lokale feedback.
- `_offline/phase6e_server_v1/connection_status.test.cjs`: drie taalcontroles
  voor feedback, eenmalige expliciete read en het wissen van oude feedback.
- Nieuwe `connection_input_preservation.test.cjs`: 22 tests op de echte
  geëxtraheerde UI-/accesshandlers met lokale doubles.
- Nieuwe `connection_input_preservation_browser.cjs`: de bestaande cohesion-app
  met bestaande extensions, twaalf taal/thema/viewportcombinaties, geen nieuw
  fixturemodel of productworkflow.

Late antwoorden mogen een nieuw account of een andere view niet overnemen.
Verse intrekking/ontbrekende toegang en de bestaande 401-sessielock gaan vóór
invoerbehoud. Transportfouten blijven oorspronkelijke fouten. Een expliciete
vooraf goedgekeurde discard blijft mogelijk als tijdens de read niets nieuws
wordt ingevoerd. Onzekere aanvragen worden niet opnieuw verzonden of verwijderd.

## Bewijs en grenzen

- Held-GET unitregressie vóór de fix: **FAIL**; dezelfde regressie na de fix: PASS.
- Gerichte selectie: **218/218 PASS**, inclusief verbinding, navigatie, sessie,
  presentatie, intakebehoud, restore/apply-readbackherstel en startup access.
  Originele output: `supabase/.temp/connection-input-20261211/unit-r1.txt`.
- Finale browser r2: **12 combinaties / 324 assertions PASS**; NL/EN/DE,
  light/dark, 390/1440 px, toetsenbord Enter/Escape, focusbehoud, 44px-bediening
  en geen horizontale overflow. GET tijdens typen, expliciet verwerpen,
  transportfout, intrekking, huidige 401 en late 200/401 na een nieuwe login.
- Geen domain-action-POSTs in de browsermatrix; geen externe requests.
  Aanmelden gebruikt expliciete synthetische Auth-aanvragen. De bestaande
  extensionverzoeken blijven onderdeel van de bestaande app.
- Originele r2-receipt en twaalf screenshots:
  `supabase/.temp/connection-input-20261211/r2/receipt.json`.
  Begin-/eindhashes van de beschreven bronset zijn gelijk (`source_stable=true`).
- Browser r1 blijft als FAIL bewaard: het harnas vroeg in combinatie 7 een
  niet-bestaande `cohesion7` aan. De bestaande fixture heeft zes accounts per
  groep. Alleen het harnas is gecorrigeerd naar hergebruik van bestaande accounts
  in afzonderlijke browsercontexts; de matrix schrijft geen domaingegevens.
  Er is geen timeout verhoogd en de bestaande fixture is niet aangepast.

Dit bewijst synthetische browser-/HTTP-/Authbediening en procesgeheugengedrag,
geen echte PG/Auth, duurzame opslag, serveradmission of owneracceptatie.
De productagent wijzigde geen probe/hostcode, register/masterplandocumenten,
frozen bronnen of gepubliceerde runtime-assets en voerde geen commit, push of
hosted uitvoering uit. De hoofdthread verwerkt dit resultaat afzonderlijk op
de productbranch; zie het gezamenlijke checkpoint voor de integratiestatus.

## Eindhashes (SHA256)

| Bestand | SHA256 |
|---|---|
| ui.js | `755326a3f83083c5df2dd0a8ddc809d763de0500a2998e628a73a8802002e5b3` |
| connection_status.js | `1094fc60563e2c92438a67fda3d0552e04d0270d9bd23f363bfdcfc7a1b1f342` |
| connection_status.test.cjs | `6bc2de1cffc33c808c0d928dad6239b4088e70e0ab65a2c23d9aa2a2bc43988b` |
| connection_input_preservation.test.cjs | `63bf640d8908052da16234b2086d67bdc0a91ee3c557d8b13effd8a8ee05916e` |
| connection_input_preservation_browser.cjs | `eb5e7fad1c588f7ab809449b32e2a09c6fb35d1ac65f011ba249e1437f4b5f79` |
