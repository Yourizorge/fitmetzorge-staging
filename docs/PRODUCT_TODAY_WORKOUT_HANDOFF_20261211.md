# Vandaag en de bestaande trainingsregistratie — 11 december 2026

Status: **LOCAL SYNTHETIC UI PASS / SERVER INTEGRATION PENDING**.
Basis: productbranch `product-parallel-next`, `14c803d4061148c20ac9b97e5b32fd681f1c8b2d`.
Geen owneracceptatie, volledige-app-PASS, nieuwe private proef of hosted uitvoering.

## Nieuwe gebruikershandeling

De bestaande opt-in productkandidaat toont bij Vandaag een kaart **Mijn
trainingssessie**. Het lid kan zijn bestaande registratie direct openen en met
**Terug naar Vandaag** terugkeren. Dit gebeurt binnen dezelfde app en hetzelfde
synthetische account; er is geen nieuwe losse demotoepassing.

De kaart toont de status gestart/expliciet afgerond, het oorspronkelijke aantal
geplande sets, de werkelijk als uitgevoerd geregistreerde sets, de opgeslagen
registratieversie en de oorspronkelijke schemaversie. Een gedeeltelijke sessie
blijft bijvoorbeeld **1 van 6** na afronding. Afwezigheid van een registratie
wordt afzonderlijk benoemd. KG 0, RIR 0 en leeg RPE blijven ongewijzigd.

De kaart noemt deze sessie uitdrukkelijk niet de training van vandaag of het
actuele plan: de beschikbare historische snapshot bewijst die koppeling niet.
Een later aangepast plan overschrijft de historische opdracht niet.

Bij onopgeslagen invoer blijft de bestaande navigatiereview leidend: blijven
behoudt de invoer; bewust verlaten wijzigt geen geregistreerde gegevens. Opslaan,
afronden, corrigeren, bevestigen en toepassen blijven bestaande afzonderlijke
handelingen. Deze nieuwe navigatie voert zelf geen domeinwrite uit.

## Binding en foutbediening

De projectie vereist precies één lidsoverzicht en één journey12-sessie voor
dezelfde actor, beide reeds aanwezig in de opgehaalde viewset. Werkruimte,
versie, bron, snapshot, persoon, sessie, oefening en setidentiteit moeten passen.
Een dubbele of ontbrekende koppeling, ontbrekende set, dubbele rij, verkeerde
bron of misvormde response geeft een begrijpelijke onbeschikbaarmelding zonder
renderfout. Een trainer krijgt geen ledenkaart.

Een klik bewaart actor/viewreferenties, bronstaat en sessie-epoch. Ook na de
bestaande dialoog wordt opnieuw gecontroleerd. Een ondertussen gewijzigde
doelview veroorzaakt geen navigatie; de gebruiker ziet dat hij het overzicht
opnieuw moet openen. Logout verwijdert de oude kaart en callbacks. De kaart is
een gebruikersinterfacecontrole, geen vervanging van serverautorisatie.

Bestaande registratie blijft leesbaar na intrekking in die sessie. De bestaande
workoutlogica blokkeert nieuwe verwerking; de kaart maakt geen nieuwe
toestemming of medische vrijgave. Package 21 blijft uit.

## Verificatie en oorspronkelijke uitkomsten

Definitieve brongebonden resultaten staan in
`PRODUCT_TODAY_WORKOUT_RECEIPT_20261211.json`:

- 125 gerichte unit-/HTTP-/regressietests: handoff, bestaande extensies,
  feedback, navigatie, afronding, workout12 en registration12.
- 12 handoff-browsergevallen: NL/EN/DE × licht/donker × 390/1440 px, 276
  assertions. Toetsenbord, bereikbare knop, geen horizontale overflow,
  nul writes door navigeren, blijven/verlaten met invoer, apart opslaan en
  afronden, verse readback na refresh en opnieuw inloggen, gewijzigde bron
  tijdens dialoog, accountscheiding en traineruitsluiting.
- De bestaande opt-in productbrowserregressie is daarnaast uitgevoerd; de
  receipt vermeldt het afzonderlijke assertionaantal. Geen optelling met
  historische of overlappende runs als unieke testgevallen.

De mobiele donkere screenshot is visueel bekeken. Schermafmetingen en
toetsenbordbediening zijn browseremulatie op Edge, geen fysieke telefoontest.

Historisch behouden: de eerste unitrun botste op de opzettelijk immutable
fixture; de test verandert nu een expliciete transportkopie. Browser-r1 had
een te brede selector voor de opslagknop. R2 slaagde vóór de laatste
foutfeedbackcorrecties. R3 slaagde qua bediening maar had gewijzigde bronbytes
tijdens uitvoering en is daarom geen brongebonden eindtoelating. R4 is de
definitieve stabiele handoff-run. Geen van deze lokale runs gebruikt een
private PostgreSQL/Auth-poging.

## Demonstratieroute

Start lokaal `node _offline/phase6e_server_v1/product_extensions_preview.cjs
--port=<vrije lokale poort>` en open het getoonde loopbackadres op dezelfde
computer. Gebruik de zichtbare fictieve previewlogin. Vandaag → Mijn
trainingssessie → Trainingssessie bekijken. Verander een invoerveld, kies Terug
naar Vandaag en eerst Blijven; de invoer blijft staan. Sla daarna expliciet op,
rond afzonderlijk af en keer terug. Vandaag toont de opgeslagen versie en het
werkelijk geregistreerde aantal. Een gedeeltelijke registratie blijft gedeeltelijk.

Dit gebruikt de bestaande gesimuleerde HTTP/Auth en procesgeheugenopslag.
Refresh en opnieuw aanmelden behouden de gegevens binnen dezelfde serverrun;
een herstart verliest die gegevens. Het is geen echte login, duurzame database,
stagingpublicatie of telefoonlink. Geen nieuwe Pages-runtime of main-merge.

## Resterende vrijgavegrens

De echte endpoint-/context-, meet-, audit-, terminal- en cleanupketen moet op
de actuele bron worden toegelaten en uitgevoerd voordat actuele PG/Auth/RLS,
duurzaamheid en de volledige ownertelefoontest kunnen worden geclaimd.
Deze kaart voegt daar geen serverbewijs aan toe. De eerdere private poging
blijft verbruikt; een nieuwe poging vereist een apart begrensd voorstel/GO.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
