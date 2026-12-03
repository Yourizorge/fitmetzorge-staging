# Voedingsplanfixture — 3 december 2026

Basis: productbranch `product-parallel-next`,
`4ce1bfc028ed0672f84acbab2c82bf85415ae8b4`.

`meal_moment_preview.cjs` laat uitsluitend voor bestaande cohesion-leden op Route B
ook `edit/nutrition_item` en `edit/nutrition_portion` door. De wijziging is één
allowlistregel; de bestaande `domain.cjs` en frozen 6E-17/18-validators voeren de
inhoudelijke beoordeling uit. Geen nieuwe accountnamen, voedingregels, catalogus,
rechten in andere profielen, Route A-uitbreiding of backendwijziging.

## Browserinvoer voor Main

De bestaande `next3`-fixture begint bij maaltijd 0, product 0 met rijst v1, 200 g.
De bron laat aardappel v1 toe en bevat portiegrenzen 50–400 g, stap 25 g.

```json
{"action":"edit","data":{"domain":"nutrition_item","value":{"meal":0,"item":0,"food":"potato","foodVersion":1,"grams":200}}}
```

Daarna, op de actuele workspaceversie:

```json
{"action":"edit","data":{"domain":"nutrition_portion","value":{"meal":0,"item":0,"grams":225}}}
```

Gebruik de bestaande envelope met eigen workspace, actuele versie en nieuw
request-ID. Beide acties wijzigen alleen het voorstel. Een volgende edit maakt
de oude bevestiging ongeldig. Afzonderlijk bevestigen en toepassen blijven nodig;
een terugzetvoorstel vereist opnieuw bevestigen/toepassen en maakt een nieuwe versie.

De frozen calculator levert respectievelijk 1.725.000, 1.625.000 en 1.645.000
energie-milli-eenheden voor origineel, aardappel 200 g en aardappel 225 g
(1725/1625/1645 kcal). Dit zijn synthetische bronwaarden, geen deskundig gevalideerde
inname of voedingsadvies. Een los geldige portie is onvoldoende: 400 g rijst past
binnen de portiegrens maar wordt door de bestaande totale-doelgrenzen geweigerd.

## Lokaal contractbewijs

**44/44 PASS, 6084,9683 ms:** 41 nieuwe `nutrition_plan_fixture.test.cjs`-tests en
3 bestaande `plan_effort_fixture.test.cjs`-regressies. Beide eigen CJS-bestanden
slagen voor `node --check`. Tests gebruiken `createModel()`, zonder HTTP-server.

- Volledige B-product-/portie-edit, bevestigen, toepassen, exacte retry en herstel;
  historische versies en de aparte workoutworkspace blijven intact. NL/EN/DE als
  bestaande voorkeurstaat; dit is geen visuele of inhoudelijke taalvalidatie.
- Product-, recept-, catalogus-, regel- en doelversies en alle totalen opnieuw
  berekend met de echte frozen calculator; geen nieuwe rekenregels.
- Allergie, uitsluiting, ontbrekende bronvelden, verkeerde doel-/productversie,
  onbekend product, ongeldige stap/portie, null/nul, toestemming en gezondheidscontext.
  Deze bronnen worden via de bestaande intake voorbereid; geen verborgen statepatch.
- Stale payload, gewijzigde duplicate, ontbrekende goedkeuring, ongeldige
  aanvraag zonder gedeeltelijke wijziging en scheiding van fixtureaccounts.
- Andere profielen, Route A/trainers en historische workoutwerkruimtes blijven
  buiten de nieuwe voedingseditscope. `full_day21` blijft uit.

Bewijs staat in `supabase/.temp/nutrition-fixture-agent4-20261203/`:
`red.txt` (8 PASS / 33 FAIL vóór aansluiting), `green-r1.txt` (40/41; de aanvankelijk
onjuiste verwachting over 400 g is gecorrigeerd, niet de validator), `green-r2.txt`
(44/44) en `receipt.json`. Overlappende runs worden niet opgeteld.

Bron-SHA256:
- `meal_moment_preview.cjs`: `80c0183ecc89f2bff8f451421ce5c5896525e51974a4e6ace1c5a0647358605b`
- `nutrition_plan_fixture.test.cjs`: `7c968049dd6b5fa0e941980127c33f25f8cf6c91e33c4c92e6f3f01620c92fbb`

Dit bewijst een fixture met procesgeheugen en synthetische identiteitstoewijzing,
geen echte Auth/RLS, duurzame opslag of backendintegratie. UI, browser, testinventaris
en eindintegratie zijn Main/Mencius-eigendom. Geen browser, CI, PG/Auth, hosted actie,
commit of push door dit spoor. Frozen bronnen, domain en store zijn niet gewijzigd.
**INTEGRATION_PENDING** blijft gelden.
