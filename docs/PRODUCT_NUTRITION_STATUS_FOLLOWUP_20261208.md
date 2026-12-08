# Voedingsvoorkeuren: statuscorrectie en eindcontrole

8 december 2026. Afzonderlijke productbranch; geen main-merge, Pages-release,
Supabase-handeling of actuele app-/servertoelating.

Een visuele controle vond dat na succesvol voorbereiden van de keuze-review de
tekst "Bron laden…" bleef staan, ook na teruggaan. De status wordt nu expliciet
"Keuzes controleren". Selecties, focus en de afzonderlijke bewaarhandeling blijven
behouden. De bevestiging na opslaan gebruikt gewone NL/EN/DE-taal; technische
terugleescontrole blijft in de code.

[Brongebonden receipt](PRODUCT_NUTRITION_STATUS_FOLLOWUP_RECEIPT_20261208.json):

- R4: 1.221/1.221 unittests, geen mislukkingen of skips; 284 bronbestanden vóór/na gelijk.
- R4: 552 voorkeurenchecks en afzonderlijk 504 compositiechecks, elk in twaalf
  browsercombinaties: NL/EN/DE, licht/donker, 390/1440 px. Geen fysieke telefoontest.
- Daarna uitsluitend drie vertalingen van de opgeslagen-status aangepast;
  21/21 gerichte UI-tests inclusief alle talen PASS. Exacte omgekeerde tekstvervanging
  reproduceert de R4-bronhash; de overige R4-bronnen zijn ongewijzigd.
- De tests overlappen. Aantallen worden niet opgeteld als onafhankelijke testdekking.
- R2 blijft als oorspronkelijk PASS-receipt bestaan. R3 blijft timeout/incomplete:
  SIGTERM/ETIMEDOUT, geen terminalreceipt. Er was een sprong in de hostklok;
  de precieze oorzaak daarvan is UNKNOWN. R4 is een nieuwe lokale run, geen hergebruik
  van een remote uitvoeringspoging. Het lokale limietprofiel bleef gelijk.

Main heeft de NL-desktopweergave en mobiele screenshots visueel bekeken. De review
staat centraal en toont de oude en nieuwe productkeuzes. Invoerbehoud, verkeerde
teruglezing, blokkades, dubbele bediening, accountwissel, focus en Escape zijn
onderdeel van de browser-/unitcontroles.

## Demonstratie

Start de bestaande loopbackpreview met
`node _offline/phase6e_server_v1/product_extensions_preview.cjs --port=18779`.
Gebruik uitsluitend de zichtbare fictieve accounts. Open Voeding → Voedingsvoorkeuren,
kies bijvoorbeeld Rijst en sluit Tofu uit. Controleer de keuzes, ga terug om behoud
te zien, open opnieuw en bewaar. Het actieve plan verandert niet automatisch.
Een bestaande voorstelreview vervalt; nieuw voorstellen en toepassen blijven apart.

HTTP, Auth en opslag zijn in deze preview gesimuleerd in procesgeheugen. Herladen en
opnieuw inloggen binnen dezelfde server bewaren de simulatiestaat; een serverherstart
wist deze. Dit is geen duurzame PG-opslag, medisch of voedingskundig oordeel, of
vrijgave voor echte leden. De nieuwe on-gemonteerde registration12-consumer is
uitdrukkelijk buiten deze 284-bestanden-appselectie gehouden en krijgt eigen DI-tests.

De private vierrollenproef is afzonderlijk vastgelegd in
[het uitvoeringsrapport](FOUR_ROLE_READBACK_EXECUTION_20261208.md).
Die OBSERVATIONS_ONLY-uitkomst is geen bewijs dat deze productkandidaat al met
vier echte rollen en duurzame database werkt. READY en telefoonvrijgave blijven false.
