# Geïntegreerde stagingapp — uitvoerbaar afbouwregister

Owneropdracht: zelfstandig verder naar een bruikbare stagingapp, uitsluitend
binnen bestaande geaccepteerde productcontracten. Geen productie of andere
projecten. Dit register beschrijft concrete gebruikersgedragingen en hun
bewijsgrens; testaantallen zijn geen percentage van een voltooide app.

Uitgangspunt 2 december 2026: product `6c93f2003cc101794ada2ed4f07e64e905207997`,
proof `022f29dca91c649098dc7b62f55353acc112eb39`, remote main
`bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`. Beide werkbomen aanvankelijk schoon.
De vijf oorspronkelijke mainwijzigingen en 152 gepubliceerde assets blijven
behouden. Bestaande aparte branches; geen impliciete mainmerge of publicatie
van een onbewezen serverintegratie.

## Werkvolgorde en concrete acceptatie

| Gebruikershandeling | Bestaande bouwsteen | Af te sluiten werk / test | Vrijgavegrens |
| --- | --- | --- | --- |
| Inloggen en alleen eigen/toegewezen werkruimtes zien | `server.py`, `Store`, `RegistrationStore`, `ComposedStore` | Eén geselecteerde echte Auth/PG-run met accountwissel, verkeerde actor, sessieverloop en privacyvergrendeling | Actuele echte integratie ontbreekt; browserrol verleent geen toegang |
| Intake en brongebonden plannen bewerken | Geaccepteerde catalogusmodellen 15–18, `domain.cjs`, bestaande UI | Dezelfde bronstaat en serverversies herlezen; fout/consent/bronconflict behoudt oude versie | Geen verzonnen catalogusregel, medische vrijgave of 6E-21-activering |
| Historische workout registreren en bewust afronden | `registration12.cjs`, `workout12.cjs`, oorspronkelijke snapshot en UI | Werkelijke duurzame opslag, refresh/herlogin, null/0, RIR/RPE, conflict en finish12 | Minimale hosted registratie-12 en latere workout12-slice blijven afzonderlijk |
| Voorstel beoordelen, bevestigen en afzonderlijk toepassen | Bestaande A/B-transities en private adapter | Route A beide goedkeuringen, B geen trainer; dubbele aanvraag, onbekende commit, atomiciteit | Echte transacties/audit/RLS en volledige voor-/nameting nog bewijzen |
| Historie bekijken en als nieuwe versie herstellen | Bestaande historie, review en restore | Oude waarden exact behouden; nieuwe goedkeuringen, nieuwe versie; fout geen halve toepassing | Geen terugschrijven over oorspronkelijke historie |
| Herstelregistratie, signalen en check-ins gebruiken | 13/19/20, `windows.cjs`, `outbox.py` | Alleen vergelijkbare bronnen; correcties maken oude signalen ongeldig; broncontrole en meldingstoegang | Geen slaapnormen, calorieformules of nieuwe fysieke voorschriften |
| Tussen schermen bewegen zonder stil invoerverlies | Nieuwe gedeelde navigatiecontrole | Behoud bij annuleren, onbekende aanvragen, opgeslagen IndexedDB-concepten; sessieverlies heeft voorrang | Browser/pure tests bewezen; echte actuele backend nog pending |
| Meldingen begrijpen en een bestaande vervolghandeling openen | Bestaande outbox/readmodel en `notice_seen` | Volgende complete UI-flow selecteren uit actuele bronnen; geen nieuwe bezorgregels verzinnen | Alleen bestaande in-app-events; geen push/e-mail of achtergrondbezorgclaim |
| Instellingen en toegang begrijpen | Bestaande taal/eenheden/toegangspresentatie | Betrouwbare bronstatus, ontbrekend als onbekend; bestaande voorkeuren en rollen behouden | Geen betaling, trial- of entitlementbeleid verzinnen |

## Parallel werk binnen deze opdracht

1. **Proofwerkboom:** nieuwe routekandidaat voorbereiden voor de waargenomen
   ontbrekende hostpoortpublicatie op een intern Docker-netwerk. Uitgevoerde
   diagnosebytes blijven ongewijzigd. Geen nieuwe echte poging zonder concrete
   toelating; eerdere poging is verbruikt.
2. **Productwerkboom / UI:** één volgende volledige bestaande gebruikersflow
   aansluiten op dezelfde kandidaat. Pure en echte browsercontroles met
   expliciet gesimuleerde HTTP/Auth; geen nieuwe losse demonstratieapp.
3. **Productwerkboom / server:** de geselecteerde echte integratieproef I0–I6
   uitvoerbaar maken, met 6E-21 uit, bestaande adapters, originele receipts en
   gerichte cleanup. Lokale fake-tests leveren geen Auth/RLS/SQL-bewijs.
4. **Main:** zelfstandige review, relevante regressies, bronbinding, visuele
   controle, behoud van bestaande wijzigingen, logische branchcommits en push.
   Maximaal vier bestaande agents totaal; geen verdere delegatie.

## Wanneer de app werkelijk testklaar is

Dezelfde kandidaat moet de normale lid-/trainerreis doorlopen met echte
toegelaten synthetische Auth en database, inclusief herladen/herlogin,
autorisatie, versieconflicten, dubbele verwerking, behoud van historie en
onafhankelijk cleanupbewijs. Daarna volgen alleen de toegelaten staging-slices
en een afgeschermde fysieke ownerreview. Een fixturepreview of health-200
voldoet niet aan deze definitie.

6E-21 blijft ongeaccepteerd. Geen echte leden-AI, externe provider, betaald
verbruik of echte ledengegevens. Medische, voedingskundige, privacy-, juridische
en taalbeoordelingen worden niet vervangen door technische tests. Foto/video,
wearables, echte betalingen en niet-besloten productbeleid zijn geen sluiproute
om deze kandidaat als de volledige toekomstige productroadmap af te melden.

## Actuele status

Gecontroleerd checkpoint: brongebonden meldingen openen, apart als bekeken
markeren en één gedeelde Route A-preview met afzonderlijke lidbevestiging,
trainergoedkeuring, toepassing en herstel zijn gebouwd. 351 gerichte pure tests
en 348 echte browserchecks zijn geslaagd; de browser gebruikt gesimuleerde
HTTP/Auth en procesgeheugen. Het gevonden zoomprobleem is hersteld. Dit is geen
duurzaamheids- of backendbewijs. Zie `PRODUCT_NOTIFICATIONS_20261202.md`.

Daarna is de Route B-intakereis afgemaakt: wijzigingen controleren, invoer behouden,
apart bewaren, een brongebonden voorstel maken, bevestigen en afzonderlijk toepassen.
De UI controleert passende readback. Een ongewijzigde checkboxselectie wordt niet
meer door andere DOM-volgorde als wijziging behandeld. Taal/thema blijven na een
GET behouden, met expliciete Instellingen als voorrang. De preview initialiseert
alleen de gevraagde eigen fictieve werkruimte. 243 gerichte pure tests en 345
browserchecks slagen; de meldingen-/gedeelde Route A-regressie slaagt opnieuw met
348 browserchecks. Zie `PRODUCT_INTAKE_JOURNEY_20261202.md`.

De geselecteerde integratierunner heeft 142 expliciete stappen, bewaakt
registratie12/workout12 afzonderlijk en houdt 6E21 uit. Verkeerd getypeerde
bewijsvelden blokkeren nu, cleanup vergrendelt de exacte eigen workspace en een
gedeeltelijke aansluiting wist geen bestaande observer. De securitymatrix
registreert een onzekere expiry-wijziging vóór dispatch en behoudt de oorspronkelijke
CAS-/commitfout. Originele bestanden en numerieke IO-delta's zijn met de bestaande
lezers verbonden. Dit is lokale code-/controlvalidation, geen PostgreSQL/Auth-PASS.
De volledige oorspronkelijke gate-adapter, toelating en echte uitvoering blijven nodig.

De finale technische selectie bevat 232 unieke controles: 231 slagen in de
gezamenlijke run; één gedownloade-layoutsubprocess overschrijdt 30 seconden en
slaagt daarna afzonderlijk op exact dezelfde bron in 24,516 seconden, zonder
verhoogde limiet. De rode gezamenlijke run blijft rood. Dit is scoped lokaal
testbewijs, geen nieuwe CI- of volledige integratie-PASS. Windows-verlengde paden
en bronverpakking zijn gericht hersteld; geen bestaande SQL/migration aangepast.

## Concrete resterende uitvoeringsgrenzen

1. De laatst uitgevoerde private diagnose is verbruikt en blijft INCOMPLETE.
   De nieuwe exact-eigen-containerroute is alleen offline bewezen. Kandidaat
   `a12faac82fdfb8829102d55d3822a40c8bb79bb1` met 32 kandidaatcontroles en
   Actions-validatie is klaar; een afzonderlijke expliciete pogingbeslissing is
   gevraagd. Er is geen nieuwe private installatie, dispatch of Auth-proef gedaan.
2. Een eventuele health-PASS bewijst nog geen accountflow. De geselecteerde
   actuele PG17/Auth/47-migrationcompositie vereist echte originele Auth-,
   terminal-, writeset-, cleanup-, kosten- en WAL-bewijzen. De lokale security- en
   meetdoubles leveren die oorspronkelijke gebeurtenissen niet. Onbekend blijft onbekend.
3. Daarna volgen alleen de afzonderlijk toegelaten staging-slices en fysieke review.
   Er is geen main-merge, Pages-runtimewijziging, hosted verbinding, migration,
   owner-testvenster of owneracceptatie verricht. De eerdere echte CI-resultaten
   blijven uitsluitend bewijs voor hun eigen historische broncommits.

**ACTIEF — NIET AFGEROND.** Hosted en ownertelefoontest blijven NO-GO totdat de
vereiste echte integratie- en veiligheidsbewijzen gesloten zijn. Afhankelijke
stappen wachten op hun concrete gate; onafhankelijk toegestaan werk gaat door.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
