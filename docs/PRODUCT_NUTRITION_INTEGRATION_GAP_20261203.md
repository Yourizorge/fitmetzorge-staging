# Voedingsbewerking: ontbrekende integratiedekking

Status: **INTEGRATION-PENDING**. Read-only bronreview op product-HEAD
`4ce1bfc028ed0672f84acbab2c82bf85415ae8b4`.
De huidige **156 voorbereide stappen zijn geen uitgevoerd integratiebewijs**.
Deze notitie wijzigt geen register, broncode, toelating of uitvoeringsbudget.
Er zijn voor deze review geen tests, PG/Auth-, netwerk-, CI- of hostedhandelingen
uitgevoerd. Er is geen extra poging gestart of toegestaan.

## Wat de bestaande reeks wel en niet bevat

`_offline/phase6e_server_v1/selected_integration_runner.py:157–160` bevat
`B_nutrition`, gevolgd door een geweigerde apply (`B_invalidated`) en daarna
intake/build. `selected_integration_backend.py:95` vertaalt `nutrition` uitsluitend
naar `nutrition_portion` met `meal:0`, `item:0`, `grams:225`.

| Onderdeel | Huidige voorbereide dekking |
|---|---|
| Portievoorstel | Eén vaste portiebewerking; geen bewijs van uitvoering |
| Product vervangen | Geen `nutrition_item`-stap in de runner |
| Doelregel en bronversies | Bestaande domeinvalidatie wordt aangeroepen; voedingsspecifieke bewijsasserties en negatieve integratiestappen ontbreken |
| Bevestigen, toepassen en herstellen | Ontbreekt voor dit voedingsvoorstel; de eerdere reeks betreft recovery/tijd |
| Uitsluitingen, allergenen en ontbrekende bronnen | Aangetroffen in pure fixturetests, niet als deze echte integratiereeks |
| UI-schrijfroute | `selected_integration_browser.cjs:24` blokkeert alle `/api/action`-POSTs; die browsercontrole bewijst geen voedingsschrijfhandeling |

De pure gevallen in `nutrition_plan_fixture.test.cjs` zijn nuttige specificaties,
maar geen bewijs van werkelijke Auth, duurzame databaseopslag, rollback of
cleanup. Een fixture-UI-PASS mag deze ontbrekende integratie niet afmelden.

## Minimale aanvulling voor een volgend register

1. Voeg vóór `B_intake` een voedingsreeks toe met een vastgelegde beginsnapshot:
   productvervanging, bevestigen, portie wijzigen, apply geweigerd wegens vervallen
   bevestiging, opnieuw bevestigen en afzonderlijk toepassen. Controleer dat
   actief plan en historie vóór apply behouden blijven, dat de voedingswaarden
   daarna exact kloppen en dat het trainingsplan ongewijzigd blijft.
2. Bewaar vóór deze reeks de daadwerkelijke `active.version`, het voedingsplan,
   historie en bronbinding. Herstel die versie via een nieuw voorstel, geweigerde
   ongeconfirmeerde apply, bevestigen en toepassen. Controleer de nieuwe actieve
   versie, behoud van de oude historie en de expliciete `restores`-binding.
   Hergebruik niet blind `restore2`: die vaste selector hoort bij de bestaande
   tijdreeks en bewijst niet de juiste voedingsbaseline.
3. Voeg voedingsspecifieke negatieve gevallen toe: verkeerde productversie,
   conflicterende of ontbrekende doelbron, uitgesloten product/allergeen,
   ongeldige portiestap, stale aanvraag, gewijzigde duplicate en exacte replay.
   Hergebruik de vier bestaande rollback-injectiepunten op de voedings-apply.
   Controleer bij afwijzing/rollback dat geen wijzigingen zijn gecommitteerd;
   behandel onzekere commituitkomsten niet als bewezen rollback.
4. Als de gebruikershandeling zelf moet worden bewezen, is ook een afzonderlijk
   begrensd schrijfscenario tegen de echte app nodig. Behoud het onderscheid met
   de huidige read-only browsercontrole en de gesimuleerde fixturebrowser.

## Backendmapping en bewijsasserties

- Product: `edit` met `{domain:"nutrition_item", value:{meal,item,food,foodVersion,grams}}`.
  Bind alternatief en versie aan de vastgelegde rij in `review.target || active`.
- Portie: `edit` met `{domain:"nutrition_portion", value:{meal,item,grams}}`.
  Bind categorie, min/max/stap en berekening aan de bestaande catalogusregel.
- Onderscheid de gecontroleerde workspace-headversie van `active.version`,
  `foodVersion`, catalogus-/regelversie en `intake.target.value.{id,version}`.
  De bestaande voedingsregel gebruikt een bestaande doelbron; dit is geen
  toestemming om een nieuwe doel- of calorieformule te introduceren.
- Herstel gebruikt de opgeslagen actieve versie van vóór de voedingsbewerking.
  Controleer ook broncompatibiliteit; maak een veranderde bron niet stil passend.
- Verwachte writes volgen de bestaande Store-route: workspace-update,
  revision-insert, request-insert en de exacte mutaties uit `outbox.changes`.
  Nieuwe negatieve selectors hebben een expliciete `denial_code`-mapping nodig.

## Kosten en toelating blijven open

**Auth-kosten, volledige SQL-kosten, WAL/IO en benodigde tijd zijn onbekend.**
Onbekend is niet nul. Het aantal voorbereide stappen is geen commandobovengrens.

Alleen de zichtbare succesvolle, gewijzigde `Store.execute`-tak is bronmatig
`13+n` SQL-dispatches bij normale terminalafhandeling, met `n` de outboxmutaties.
Dit is geen totale stapbegroting: Auth, verbindingslevenscyclus, HTTP-voorlezingen,
observers, browserhandelingen, cleanup en onzekere commit-/foutpaden zijn hierin
niet volledig begrensd. Er is geen volledige tijdgrens of passendheid binnen
2349 bewezen. De bestaande limiet wordt niet verhoogd of omzeild.

Main verwerkt eventuele vervolgstappen en hun reserves in het register.
Deze notitie verleent geen extra poging en start geen integratie.

## Bronbinding van de review

De twee beoordeelde bestanden waren bij afronding van de read-only review
ongewijzigd:

| Bestand onder `_offline/phase6e_server_v1/` | SHA256 |
|---|---|
| `selected_integration_runner.py` | `566f6073e4193f241b9f49b7a2c1880c061bf8d23abaeba08733d815b091bee5` |
| `selected_integration_backend.py` | `d8e224aa61c9520735b115893d4b80408216d91b31af09c2e624e35b8b137bec` |

Dit zijn review-snapshotbindingen, geen claim over een later samengestelde of
uitgevoerde kandidaat. Er is bij het vastleggen van deze notitie geen test rerun
of nieuwe uitvoeringsreceipt gemaakt.

## Latere voorbereiding

De bovenstaande read-only bronreview blijft historisch behouden. De daarna gebouwde 173-stappenreeks met 19 voedingsstappen en haar lokale contracttests staan in [de integratievoorbereiding](PRODUCT_NUTRITION_INTEGRATION_PREPARATION_20261203.md). Dit sluit de adaptervoorbereiding, niet de echte PG/Auth-, kosten- of WAL-bewijspoorten.
