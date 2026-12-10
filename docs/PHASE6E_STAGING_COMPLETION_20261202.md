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

1. **Proofwerkboom:** de afzonderlijk toegestane containerrouteproef is uitgevoerd.
   De twee healthantwoorden zijn 200, maar de oorspronkelijke producer-readback
   faalde zonder specifieke foutcode. Originele bytes blijven behouden; een nieuwe
   offline consumer onderzoekt foutafhandeling zonder een nieuwe uitvoering.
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

Het vorige gecontroleerde checkpoint had 142 expliciete stappen, bewaakt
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

1. De afzonderlijk toegestane kandidaat `a12faac82fdfb8829102d55d3822a40c8bb79bb1`
   is eenmaal uitgevoerd in private run `47046717001`; de poging is verbruikt en
   de workflow is uitgeschakeld. Twee healthaanvragen geven 200 met de verwachte
   Authversie, nul accounts, 42/50 werk- en 20/24 cleanupcommando's, fysieke
   container-/netwerkverwijdering bevestigd. Meetresultaat: OBSERVATIONS_ONLY.
   GitHub-run: failure door oorspronkelijke read-export; exacte oorzaak UNKNOWN.
   Latere onafhankelijke archiefcontrole vervangt die ontbrekende producer-PASS niet.
   [Volledig resultaat](https://github.com/Yourizorge/fitmetzorge-staging/blob/fc1b6983a22a59b55311c44bfe9f4e3d2879e3b4/docs/PHASE6E11_OWNED_ROUTE_RESULT_20261203.md).
2. De health-200 bewijst geen accountflow. De geselecteerde
   actuele PG17/Auth/47-migrationcompositie vereist echte originele Auth-,
   terminal-, writeset-, cleanup-, kosten- en WAL-bewijzen. De lokale security- en
   meetdoubles leveren die oorspronkelijke gebeurtenissen niet. Onbekend blijft onbekend.
3. Daarna volgen alleen de afzonderlijk toegelaten staging-slices en fysieke review.
   Er is geen main-merge, Pages-runtimewijziging, hosted verbinding, migration,
   owner-testvenster of owneracceptatie verricht. De eerdere echte CI-resultaten
   blijven uitsluitend bewijs voor hun eigen historische broncommits.

De actuele voorbereiding heeft 156 stappen, inclusief 14 controles voor bestaande
meldingen. Die uitbreiding heeft geen uitvoeringsbudget of CI-toelating: interne
Auth-, verbindings-, meet- en afsluitkosten blijven onbekend waar onbewezen.
`SELECTED_NOTICE_INTEGRATION_20261203.md` houdt de exacte grens bij.

**ACTIEF — NIET AFGEROND.** Hosted en ownertelefoontest blijven NO-GO totdat de
vereiste echte integratie- en veiligheidsbewijzen gesloten zijn. Afhankelijke
stappen wachten op hun concrete gate; onafhankelijk toegestaan werk gaat door.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.

## Gecontroleerde voortzetting 3 december 2026

Herstelregistraties hebben nu een expliciete controle- en bewaarstap, passende readback, brongebonden feiten en bescherming van andere invoer. Toegangsverlies wist de editor ook bij een tweede preflight. Loginlabels volgen NL/EN/DE zonder een aanmeldactie bij taalwisseling. Meldingen zijn aangesloten op de 156-stappenvoorbereiding; een inconsistente koprevisie wordt vóór writes geweigerd.

De finale gerichte selectie slaagt met 509 controles; de herstelbrowser met 337. De bestaande intake-, meldingen-, navigatie-, toestemming- en conceptroutes zijn afzonderlijk gecontroleerd. Dit zijn pure/double- en synthetische HTTP-bewijzen, geen actuele PG17/GoTrue-integratie. De oude CI-regels hierboven blijven historische brongebonden resultaten. Zie `PRODUCT_BUILD_CHECKPOINT_20261203.md` voor de volledige uitsplitsing, rode voorgangers, exacte bronhashes en de echte uitvoeringsgrens.

Daarna is een tweede concrete gebruikershandeling voltooid: brongebonden RIR/RPE zichtbaar vergelijken en herstellen. De actuele pure selectie heeft 562 PASS, de nieuwe synthetische browserroute 324 PASS, de bestaande gedeelde Route A 348 PASS en bron-/freezecontrole 63 PASS. Zie `PRODUCT_PLAN_EFFORT_REVIEW_20261203.md`. Dit is dezelfde productkandidaat, geen losse demo of actuele PG/Auth-PASS.

## Nieuwste gecontroleerde kandidaat: check-in en integratievoorbereiding

De eerdere 156/173-stappenstanden hierboven zijn historische checkpoints. De huidige kandidaat bevat 186 voorbereide stappen, waaronder 13 nieuwe negatieve voedingsstappen, en een opt-in native lifecyclelezer. Beide blijven zonder echte uitvoerings-/kosten-/WAL-toelating.

Een lid kan nu de exact opgeslagen herstelrij bewust als check-in afronden, met behoud van invoer, passende teruglezing en bescherming tegen gemanipuleerde bronhashes. Finale lokale selectie: 790 UI, 241 contract/security/protocol en 63 inventariscontroles PASS; browser afzonderlijk check-in 494, voeding 509 en herstel 337 PASS. Dit zijn pure/double- en synthetische HTTP/Auth-controles; geen actuele PostgreSQL/Auth- of hosted-PASS. Zie `PRODUCT_CHECKIN_AND_INTEGRATION_CHECKPOINT_20261203.md`.

## Actuele voortzetting: gedeelde instellingen, training, check-inmoment en voortgang

De 186-stappenstand hierboven is historisch. De huidige voorbereiding telt 205 stappen; native SQL/lifecycleobservatie is optioneel aangesloten zonder admissionclaim. Vier concrete lokale gebruikershandelingen zijn afgebouwd en bronstabiel getest. Zie [actuele uitvoering](PRODUCT_MASTERPLAN_EXECUTION_20261203.md) en [resterend masterplanwerk](MASTERPLAN_REMAINING_EXECUTABLE_20261203.md). Geen nieuwe PG/Auth-run, main-merge, Pages- of hosted-publicatie.

## Nieuwste lokale voortzetting — 10 december 2026

De actuele voortgang staat in `PRODUCT_PARALLEL_CHECKPOINT_20261210.md`:
exact teruglezen na bevestigde terugzet-/toepasacties, invoerbehoud bij vertraagde
responses en vijf concrete modules voor de nog uitgeschakelde registratiehost.
De oorspronkelijke 205-stappenvoorbereiding is hierdoor niet uitgevoerd of
toegelaten. De beperkte cleanup-proef run48591742805 is afzonderlijk afgerond
als OBSERVATIONS_ONLY en verbruikt; zie `GUARDED_CLEANUP_EXECUTION_20261210.md`.
Actuele appcompositie, volledige kosten/WAL en serverintegratie blijven pending.
Geen automatische retry, main-merge, Pages-wijziging of ownertelefoontest.
