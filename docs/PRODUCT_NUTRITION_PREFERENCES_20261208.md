# Voedingsvoorkeuren in de bestaande synthetische app

8 december 2026. Productbranch `product-parallel-next`; startbron
`e46aa99dda7a8173478ea251e3e9fffb2573f2bb`. Dit productbewijs bevat
geen main-merge, Pages-release, hosted Supabase of nieuwe PG/Auth-uitvoering.
6E-21 blijft uit.

## Nieuwe gebruikershandeling

Een Route B-lid kan onder Voeding favoriete en uitgesloten catalogusproducten
kiezen, de oude en nieuwe keuzes bekijken, teruggaan zonder invoerverlies en
afzonderlijk bewaren. Bewaren gebruikt de bestaande `intake`-handeling. Het
actieve plan, trainingsintake, allergiegegevens en historische plannen blijven
behouden; een bestaand voorstel en zijn goedkeuringen vervallen. Een nieuw plan
maken, bevestigen en activeren blijven afzonderlijke bestaande handelingen.

De twee lijsten krijgen bij expliciet bewaren status `known`, ook bij een lege
lijst. De oorspronkelijke status `not_applicable` of `missing` wordt niet als
reeds opgeslagen lege lijst gepresenteerd. Ontbrekende of ongeldige bronnen
blijven geblokkeerd. Route A en trainers krijgen deze nieuwe bediening niet.

De adapter hergebruikt de geaccepteerde 6E-17/18-catalogusvalidatie en het
bestaande domein. Hij verzint geen product, recept, portie of voedingsnorm.
Een product in de catalogus is niet automatisch een ondersteunde favoriet:
aardappel heeft in deze synthetische bron geen passend favorietenrecept en
blijft geblokkeerd. Favoriet en uitsluiting mogen niet conflicteren; bestaande
allergie-, bronversie-, verval-, toestemming- en veiligheidsgrenzen blijven gelden.

## Integratie en herstel

- `nutrition_preferences_v1`: brongebonden read-only voorbereiding en tests.
- `nutrition_preferences_ui.js/css`: NL/EN/DE, expliciete review, toetsenbord,
  foutmelding, invoerbehoud, sessiewissel en ontoegankelijke bron.
- `product_extensions.cjs/ui.js`: aansluiting op dezelfde opt-in loopbackapp.
  Actor en werkruimte komen uit de gesimuleerde servercontext. Andere
  onbewaarde velden, een maaltijdmoment of zoek-/selectie-invoer blokkeren het
  bewaren voordat een aanvraag wordt verstuurd.
- `ui.js`: intake/build-readback wordt nu vóór renderen gecontroleerd.
  Verkeerde of oude teruglezing vervangt het scherm niet. Na een bevestigde
  write met onjuiste readback volgt geen automatische tweede write.
  De intakebronhash wordt opnieuw berekend met dezelfde canonicalisatie als
  het domein. Alleen het door `domain.view()` toegevoegde recordveld `source`
  wordt daarvoor verwijderd; alle opgeslagen bronvelden blijven in de hash.

De host controleert bovendien dat de voorbereide aanvraag alleen de twee
voedingsvoorkeurvelden verandert. Een afwijkend training- of allergieveld in
een antwoord wordt niet verstuurd.

## Bewijs en grenzen

De definitieve selectie r2 heeft **LOCAL SYNTHETIC PASS**. De oorspronkelijke
uitvoer is gesaniteerd vastgelegd in
[het publieke testreceipt](PRODUCT_NUTRITION_PREFERENCES_TEST_RECEIPT_20261208.json).

| Afzonderlijke testgroep | Resultaat | Matrix |
| --- | --- | --- |
| Unitselectie, 32 testbestanden | 1221/1221 PASS; 0 fail, skipped of cancelled | Lokale synthetische tests |
| Voedingsvoorkeuren, echte browser | 528 checks PASS | 12 combinaties: NL/EN/DE × licht/donker × 390/1440 px |
| Bestaande appcompositie, echte browser | 504 checks PASS | Dezelfde 12 combinaties |

Deze aantallen blijven afzonderlijk; ze worden niet opgeteld en vormen geen
voltooiingspercentage. Het originele r2-bronmanifest bevat 284 code-/assetbestanden
en heeft SHA256 `b12b98d2e9176ddb53c6e8decfdef6b77ff10abed4c134d54f9f6969289609ac`. Alle 284 hashes zijn bij het maken van dit
document gecontroleerd tegen de aanwezige bron. De terminal, unituitvoer,
commandoselectie, beide browserreceipts en screenshotbestanden zijn met hun
oorspronkelijke SHA256 opgenomen; accountlabels en ruwe logs zijn niet gepubliceerd.

R1 blijft **TIMEOUT / INCOMPLETE, NIET PASS**. Main meldde de timeout; het
oorspronkelijke commandoreceipt heeft exit `null`, zonder terminalreceipt of
afgeronde unitsamenvatting. De originele r1-hashes blijven afzonderlijk bewaard
in het publieke receipt en worden niet door r2 vervangen.

Dit productbewijs omvat uitsluitend synthetische HTTP/Auth en procesgeheugen.
De afzonderlijk nieuw geautoriseerde private vierrollenuitvoering wordt door
Main beheerd en is geen onderdeel van dit receipt of deze PASS-claim.

Browsercontroles gebruiken de echte browser met synthetische HTTP/Auth en procesgeheugen.
Verversen en opnieuw aanmelden binnen hetzelfde previewproces behouden de
keuzes; het stoppen van dat proces wist deze simulatie. Dit is geen duurzame
databaseopslag, actuele backendintegratie of fysieke telefoontest.

Tijdens de bouw zijn daadwerkelijke gebreken gecorrigeerd: oude intake-readback
kon invoer wissen; de dirty-guard miste maaltijdmoment/naamloze zoekinvoer;
een ingetrokken of verlopen bron liet de editor actief; en een afwijkende
bronhash werd aanvankelijk geaccepteerd. De eerste hashcorrectie vergat het
afgeleide displayveld `records[].source`; de daaropvolgende gerichte correctie
sluit aan op de bestaande domeinprojectie. Geen historische fout wordt achteraf
tot PASS verklaard. De eerste positieve voorkeurentest gebruikte ten onrechte
aardappel; de bestaande bronweigering is behouden en als negatief geval getest.

## Demonstratieroute

Open de lokale opt-in preview, meld aan met het expliciet fictieve previewaccount,
ga naar **Voeding → Voedingsvoorkeuren**, kies Rijst of Bonen als favoriet en
Tofu als uitgesloten product. Kies **Keuzes controleren**. Terug behoudt de
keuzes; **Voorkeuren bewaren** bewaart alleen de intake. Controleer dat het
actieve plan gelijk blijft. Verversen/uitloggen/inloggen in hetzelfde proces
behoudt de voorkeuren. Een ander fictief account krijgt zijn eigen lijsten.

Een favoriet én uitsluiting voor hetzelfde product geeft een blokkade. Een
onbewaarde portiewijziging, zoekvraag of maaltijdmoment blijft behouden en
voorkomt dat deze save het andere werk overschrijft.

Externe AI-calls/kosten: 0 / EUR 0,00. Real-member AI: NO. Production touched: NO.

Main-controle: alle 284 geteste appbronhashes blijven gelijk. De 152 bestaande
runtime-assets per werkboom, vijf oorspronkelijke wijzigingen en 40 historische
receipts blijven behouden. De lokale preview op http://127.0.0.1:18779/ levert
alle 15 uitbreidingsassets bytegelijk; vier gecontroleerde private paden geven
404. Dit is alleen loopbackcontrole, geen Pages-publicatie of telefoonvrijgave.
De onafhankelijke bronreview vond geen resterende materiële blokkade.
