# Badges, dagelijkse openingsreeks en trofeeënkast — 8 december 2026

Productbranch `product-parallel-next`; basis `d3b58bc6d56ec299cc1e526c1ec2b194ff0eb2a6`.
Vier agents en Main werkten in afgebakende bestanden; Main integreert en commit.
Dit is een uitbreiding van dezelfde bestaande synthetische coachkandidaat,
geen aparte fictieve backend en geen nieuwe PG/Auth- of hosted uitvoering.

## Ownerbesluit en werking

De owner accepteerde de voorgestelde eerste telregels en voegde expliciet toe:
“ik wil ook wel een dagelijkse streak van dagelijks openen ergens in beeld en
er moet een badge troffeen kast komen verder akkoord”. Dit accepteert de
synthetische productregels, niet de nog te testen implementatie of echte opslag.

| Activiteit | Unieke bronnen voor badges | Actuele aansluiting |
|---|---|---|
| Maaltijden registreren | 1, 10, 50 | Reducer getest; registratiebron niet aangesloten |
| Eigen workouts maken | 1, 5 | Reducer getest; schema-aanmaakbron niet aangesloten |
| Workouts expliciet afronden | 1, 10, 25 | Bestaande `finish12`-keten |
| Check-ins registreren | 1, 7, 30 | Nieuwe registratie van een lege herstelrij |

Vandaag en Account tonen dezelfde trofeeënkast met elf posities. De compacte
kop toont behaalde badges en huidige/langste openingsreeks. Nog niet gekoppelde
categorieën zijn expliciet als zodanig gemarkeerd; geplande maaltijden worden
niet als gegeten geteld. Package21 blijft uit.

De eerste tijdzonekeuze is expliciet. De demo gebruikt de serverprocesklok,
niet een browserdatum. Herhaald openen telt eenmaal per lokale kalenderdag;
zomertijd en middernacht volgen kalenderdagen, geen venster van 24 uur.
Een ontbrekende dag onderbreekt de huidige reeks; langste reeks en historie
blijven behouden. Geen straf, bonus, abonnementseffect of trainingsstreak.
De gekozen zone staat binnen deze versie vast; eerdere dagen worden niet ingevuld.

Een nieuw verdiende badge verschijnt als korte popup na passende actie-readback.
De melding neemt geen focus over, kan gesloten of voor de sessie gedempt worden
en respecteert reduced motion. Bestaande gewone opslagfeedback blijft behouden.
Een mislukte of onzekere opslag en alleen een voorstel verdienen geen badge.

## Bronbinding en correcties

De optionele `product_rewards.cjs`-sidecar ontvangt uitsluitend de bestaande
bevestigde domeinactie. Actor, werkruimte, request en verwachte versieovergang
worden gecontroleerd. De browser kan geen badge, actor, telling of tijd invoeren.
Een aparte receipt koppelt een nieuwe badge aan exact de oorspronkelijke request
en bijbehorende huidige werkruimteversie. Geen dubbele popup bij replay.

De bestaande historische workoutwerkruimte vertegenwoordigt één sessie.
Heropenen of opnieuw registreren maakt daarvan geen tweede unieke workout.
Correcties herberekenen de voortgang; verdiende badges blijven met een melding
dat hun oorspronkelijke bron is gewijzigd. Check-inbewerkingen en expliciet
afronden tellen niet als nieuwe, extra registratie. Vooraf ingevulde fixturebronnen
zijn uitgesloten, ook na wissen en opnieuw opslaan. Een aanvankelijk lege rij
kan wel één nieuwe bijdrage leveren.

Bij een sidecarfout blijft de al bevestigde hoofdactie intact, maar wordt de
beloning geblokkeerd. Dit bewijst geen atomaire database-transactie: de latere
serverintegratie moet de bronmutatie en belonings-outbox transactioneel koppelen.

Onafhankelijke review vond en liet herstellen:
- Een replay liet de vertrouwde klokgrens achterlopen. Ook geaccepteerde no-ops
  bewaren nu de hoogste waargenomen tijd zonder extra registratie.
- Een correctie van een vooraf ingevulde rij kon een eerste badge verdienen.
  Die seedbronnen zijn nu blijvend uitgesloten.
- Wissen van een nooit meegetelde bron kon de gehele kast blokkeren. Dat levert
  nu geen bijdrage of fictieve verwijdering op.

## Finale verificatie

- **708/708** gerichte component-, compositie-, HTTP-fixture- en regressietests
  PASS, geen skips. Exacte selectie en uitvoerhash staan in
  `PRODUCT_REWARDS_TEST_RECEIPT_20261208.json`.
- **504 browsercontroles PASS**, alle twaalf combinaties NL/EN/DE × licht/donker
  × 390/1440 px, met echte Edge/Playwright en synthetische HTTP/Auth. Refresh,
  opnieuw inloggen, één openingsdag, expliciete zone, elf kaarten, badge-popup,
  gewijzigde bron, keyboard, reduced motion en trainerafscherming gecontroleerd.
- De definitieve browserrun (`rewards-final-r3`) behield alle **265 kandidaat-
  codehashes**. Manifest SHA256:
  `3a5f319e4cb39044d2ed97af5f543094be2bc79508f6bebe66c7b49c501a0c5b`.
- R1: 699 tests/504 browserchecks vóór de enkelvoudcorrectie. R2: 708 tests PASS,
  browser stopte bij te vroeg typen tijdens nog lopende logout/form-reset. R3
  wacht expliciet tot `authInFlight` en `busy` klaar zijn. Geen timeout verhoogd.
  Alle application-/unittestbronnen zijn tegenover R2 gelijk: de 708 tests worden
  aantoonbaar hergebruikt, niet opnieuw opgeteld. R1/R2 blijven bewaard.
- 24 screenshots opgeslagen; Nederlandse mobiele licht-/donkerweergave visueel
  bekeken. Telefoonformaten zijn geëmuleerd, geen fysieke owneracceptatie.
- Behoud: 152 runtime-assets per werkboom, vijf oorspronkelijke canonical
  wijzigingen, 40 historische receipt-hashes en vier historische meetmanifesten
  ongewijzigd. Frozen 6E-bronnen, migrations, Edge en workflows niet gewijzigd.
- Werkregister en whitespacecontrole PASS. Geen nieuwe CI/PG/Auth-poging.

## Blijvende bewijsgrenzen

HTTP, login en accounts zijn expliciete fixture-doubles. Logout wist een
fixturecookie; dit is geen bewezen echte sessie-intrekking. De sidecar is
procesgeheugen: refresh en opnieuw inloggen behouden haar tijdens dezelfde
serverrun, maar herstarten verliest haar. De UI benoemt dit zichtbaar.

Geen actuele PostgreSQL/RLS/Auth-toelating, duurzame opslag, productiepublicatie,
fysieke telefoontest, owneracceptatie of gehele-app-PASS afgeleid. De bestaande
vierrollenpoging blijft verbruikt/INCOMPLETE; geen nieuwe dispatch. 6E-11 READY=false.

## Korte lokale demonstratieroute

Open op dezelfde computer `http://127.0.0.1:18779/` en gebruik de zichtbare
synthetische login `member@example.invalid` / `fixture-only` (geen echte credential).
1. Vandaag → Mijn prestaties → kies zelf Europe/Amsterdam. De reeks toont één dag.
2. Open de trofeeënkast: elf posities; niet aangesloten categorieën zijn gemarkeerd.
3. Kies de historische workoutwerkruimte → Training → afronden → bevestigen.
   De eerste workoutbadge verschijnt. Account toont dezelfde verdiende trofee.
4. Ververs of log opnieuw in: dezelfde geheugenrun behoudt de badge en telt geen
   tweede openingsdag. Een correctie behoudt de badge met bronwijzigingsmelding.

Deze localhostlink is geen gepubliceerde telefoonlink. Geen Pages-runtime gewijzigd.
De nog noodzakelijke grens is echte brongebonden PG/Auth/serverintegratie, met
betrouwbare sessies, opslag, correctie-events en autorisatie. De niet aangesloten
maaltijd- en schema-aanmaakroutes blijven afzonderlijke integratiepunten.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
