# Slaap- en herstelhistorie in de lokale appkandidaat

Status: **LOCAL SYNTHETIC UI PASS / BACKEND INTEGRATION PENDING**.
Geen owneracceptatie, freeze, Pages-publicatie of volledige appvrijgave.

## Nieuwe gebruikershandeling

In de bestaande tab Herstel kan een lid **Opgeslagen waarden en correcties
bekijken** openen. Alle aanwezige slaap- en herstelregistraties zijn selecteerbaar.
Per registratie staan de oorspronkelijk opgeslagen waarde, latere correcties,
registratieversies en de oorspronkelijk gekoppelde schemaversie bij elkaar.
De datum volgt de bewaarde UTC-bron; er wordt geen lokale tijdzone verzonnen.

Voorbeeld uit de uitvoerbare synthetische bron: 450 minuten slaap wordt
gecorrigeerd naar 0 minuten en daarna naar ontbrekend. De historie toont
afzonderlijk **450 min → 0 min → Ontbrekend; niet nul**, als versies 1, 2 en 3.
Een snapshot die dezelfde ongewijzigde registratie opnieuw bevat, telt niet
als een nieuwe registratieversie. Een ontbrekende eerdere versie blijft
zichtbaar als ontbrekend; de app reconstrueert haar niet.

Het openen, selecteren en sluiten verricht geen schrijfhandeling. Nog niet
opgeslagen formulierinvoer blijft behouden, ook bij Escape. De bestaande
afzonderlijke registratiecontrole en expliciete opslag blijven leidend.
Een wijziging van bron of sessie maakt het geopende resultaat onbruikbaar.
De trainerweergave krijgt deze privéregistraties niet.

Een verlopen bron kan alleen als historische registratie worden bekeken.
Ingetrokken toestemming geeft geen nieuwe verwerkingsbevoegdheid; bestaande
leesbare historie blijft volgens het geaccepteerde contract beschikbaar.
Er wordt geen herstelgrens, advies, trainingswijziging of medische vrijgave
aan de waarden verbonden.

## Uitvoering en bewijs

De nieuwe projection/component en stylesheet worden alleen door de bestaande
opt-in productkandidaat geladen. De bestaande domain-transition, opslagroute,
Auth, runtime, frozen contracten en Package 21 blijven ongewijzigd.

- Nieuwe pure projectietests: 24.
- Gerichte gecombineerde JS-selectie: 247 PASS (inclusief bestaande relevante
  herstel-, navigatie-, training- en producttests; geen optelling van overlappende runs).
- Nieuwe browsermatrix: 12 gevallen / 269 assertions PASS, NL/EN/DE,
  licht/donker, 390/1440 px, toetsenbord, invoerbehoud, nul/ontbrekend,
  bronwijziging, accountwisseling, intrekking en fouten.
- De bijbehorende receipt bevat de definitieve bestaande browserregressies,
  bronhashes en oorspronkelijke lokale bewijsreferenties.

De eerste browserrun vond dat Tab vanaf de laatste knop naar browserchrome
kon gaan. Dit is gericht hersteld met een begrensde focuscyclus; Escape en
focusherstel blijven native. De eerste rode run blijft bewaard, de tweede
brongebonden run is PASS. De mobiele donkere weergave is visueel gecontroleerd.
Dit is browseremulatie, geen fysieke telefoontest.

## Demonstratieroute

1. Start `node _offline/phase6e_server_v1/product_extensions_preview.cjs --port=18791`.
2. Gebruik de uitsluitend fictieve previewlogin `member@example.invalid`
   met het reeds bestaande previewwachtwoord `fixture-only`.
3. Open **Herstel → Opgeslagen waarden en correcties bekijken**.
4. Kies een slaapregistratie of de nog ontbrekende herstelregistratie.
5. Sluit het venster, wijzig een bestaande waarde en bevestig expliciet
   de bestaande opslagcontrole. Open de historie opnieuw: beide versies
   blijven zichtbaar, zonder schemawijziging.

Deze preview gebruikt echte lokale HTTP-bediening met **gesimuleerde Auth
en procesgeheugen**. Herladen en opnieuw aanmelden bij hetzelfde serverproces
behouden de fixturestaat; herstarten van het proces wist die simulatie.
Dit bewijst geen duurzame databaseopslag, RLS of echte serverintegratie.
Geen extra PostgreSQL/Auth-proef gestart.

## Resterende grens

Voor vrijgave moet dezelfde historie aan de bestaande duurzame bron-/Auth-
en autorisatieketen worden aangesloten en werkelijk op de toegelaten stack
worden bewezen. De lokale projectie is geen toegangscontrole op een server.
6E-11 en de totale app blijven **READY=false**.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
