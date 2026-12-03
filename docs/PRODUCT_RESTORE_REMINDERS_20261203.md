# Samenhangende versieherstel- en herinneringsbediening

3 december 2026. Productbranch `product-parallel-next`; vertrekpunt
`aff61578d6b88a1067d43f5bce9e828a6e7a3f64`. Geen merge naar main of Pages-wijziging.
Status: **LOCAL SYNTHETIC PASS / INTEGRATION PENDING**. Definitieve hashes en controle-uitkomsten staan in het gelijknamige JSON-manifest.

## Wat een lid nu kan

- Een historische versie openen en naast huidig/voorgesteld plan beoordelen.
  Openen en annuleren schrijven niets. Terugzetten blijft een nieuw voorstel;
  Route A vereist opnieuw lid en trainer, Route B lidbevestiging. Toepassen is
  afzonderlijk en maakt een nieuwe versie. Historie en registraties blijven staan.
- In Herstel afzonderlijk kiezen voor training-, voeding- en check-inherinneringen,
  een tijdzone invoeren, verschillen controleren en bewust opslaan. Annuleren
  bewaart de invoer. Categorieën beginnen uit, de tijdzone is aanvankelijk onbekend.
- In Vandaag zien welke bron een herinnering draagt, welke datum/versie hoort bij
  de bron en waarom een bron niet bruikbaar is. Bekijken is read-only; de aparte
  actie **Bekeken registreren** schrijft uitsluitend de synthetische ledger.
- Per categorie maximaal één herinnering per lokale dag krijgen. Een herhaald
  verzoek of gewijzigde tijdzone mag deze grens niet omzeilen. Bestaande voorstel-
  en goedkeuringsmeldingen blijven afzonderlijk.
- Op de laatste actieve lokale proefdag het exacte bestaande eindtijdstip zien.
  Geen verlenging, nieuw recht, betaling of automatische verzending.

Dit gebruikt dezelfde lokale appkandidaat. De browserpreview simuleert HTTP/Auth
en bewaart toestand in het serverprocesgeheugen. Refresh en opnieuw aanmelden
behouden die simulatie zolang hetzelfde proces leeft; herstart wist haar.
Dit bewijst geen nieuwe duurzame PostgreSQL-opslag of echte accountautorisatie.

## Ownerbesluiten en inhoudsgrenzen

De owner antwoordde **“Akkoord met dit synthetische pakket”** op het gezamenlijke
voorstel voor herinneringen, tijdzone en proefperiode. Zie
`OWNER_DECISIONS_20261203.md`. Dit is productrichting, geen fysieke acceptatie
van deze implementatie of deskundige beoordeling.

Bestaande UTC-bronnen blijven exact behouden. Nieuwe ongeldige/dubbele lokale
zomertijden leveren in het pure contract een expliciete keuze/blokkade op.
De huidige adapter gebruikt bestaande expliciete UTC-afspraken; hij introduceert
geen nieuwe agenda-editor of automatische DST-keuze. Zonder datum wordt geen
maaltijdafspraak verzonnen. Zonder geldige brontermijn wordt geen melding gemaakt.
Synthetische demoafspraken zijn nieuw en duidelijk herkenbaar; historische
workout-, voedings- en registratiesnapshots worden daarvoor niet aangepast.

Geen medische criteria, calorieformules of nieuwe progressieregels. Betalingen,
bonusregels, streakbeleid, echte wearables/media en nieuwe verwijderingsroutes
blijven uitgesteld. 6E-21 blijft uit en niet owner-accepted.

## Technische correcties en behoud

- Nieuwe voorkeuren/ledger zitten in een aparte namespace. Ontbrekend is een
  veilige default; een aanwezige ongeldige namespace wordt niet stilzwijgend gereset.
- Serverkandidaat heeft expliciete `reminders_enabled=False`. Zonder opt-in worden
  nieuwe acties vóór Auth/DB geweigerd en wordt geen extra reminder-worker gestart.
  De geselecteerde integratieroute schakelt dit niet in.
- De adapter wordt lazy geladen. Een exacte reversibele bronvergelijking tegen
  `aff6157` toont dat buiten de benoemde nieuwe reminderbranches alle oorspronkelijke
  domain/worker-bytes blijven staan. Alleen actuele kandidaatpins zijn daarna
  bijgewerkt; geen historisch bewijs is gepromoveerd.
- Een onafhankelijke browserverifier controleert de volledige ontvangen
  reminderprojectie, bronhashes, ledger, daglimiet en proefeinde vóór adoptie.
  Sessiewissel en toegangverlies worden ook na async hashing opnieuw gecontroleerd.
- Verloren antwoord bewaart de oorspronkelijke requestbinding. Alleen een bewuste
  herhaalactie gebruikt hetzelfde verzoek. Teruggelezen HTTP 200 alleen is geen PASS.
- Intrekking/missende werkruimte wint van projectiefouten; een oude bevoegde editor
  mag niet blijven staan. Idempotente fixture-replay heropent geen ingetrokken toegang.

De aanvankelijke rode regressierun blijft bewaard. Hij wees op ontbrekende
projectieverifier in een testharness, pogingen om een bewust bevroren object in
negatieve tests te wijzigen en een verouderde kandidaatpin. De harness gebruikt
nu de echte verifier, negatieve tests wijzigen een kopie en de pin is alleen na
de onafhankelijke bronvergelijking bijgewerkt. Een latere brede run liep tegen de bestaande 120-secondenlimiet aan; dat
blijft INCOMPLETE. Dezelfde selectie is vervolgens zonder bronwijziging en
zonder ruimere tijdslimiet opgesplitst en volledig gecontroleerd. De eerste
inventarisrun had groene tests maar een gelijktijdige testbronwijziging; alleen
de herhaalde stabiele broncontrole geldt als definitief bewijs.

Review vond bovendien een
toegangverliespad bij gewone refresh; dit is gericht gecorrigeerd en getest.

## Bewijs en grenzen

De definitieve selectie heeft **1.530/1.530** pure/fixturetests PASS, uitgevoerd
in twee niet-overlappende groepen met dezelfde bron (968 + 562). Daarnaast:
293 contracttests, 83 inventaris-/releasecontroles, 12 default-offcontroles,
378 reminder-browserchecks en 504 restore-browserchecks, elk afzonderlijk PASS
en zonder skips. De browsermatrix heeft zes taal/thema/formaatcombinaties per route.

Het JSON-manifest bevat bronhashes, afzonderlijke testselecties, browseruitkomsten
en behoudcontroles. Overlappende gerichte tests worden niet bij elkaar opgeteld.
Mobiele checks zijn browseremulatie op 375 px; desktop 1440 px, NL/EN/DE en licht/donker.
Er is geen fysieke telefoontest door de agent geclaimd.

De afzonderlijke private accountproef is run `47133974075`, bron `e246deb`,
uitkomst **OBSERVATIONS_ONLY**. Die bewees één synthetisch account aanmaken,
inloggen, verwijderen en eigen cleanup op een wegwerpstack. Zij draaide deze
nieuwe appbron niet. Interne SQL/WAL-dekking en de volledige integratietoelating
blijven open; **READY=false**. De proef is verbruikt en de workflow uitgeschakeld.

Volgende technisch noodzakelijke stap: de actuele kandidaat afzonderlijk binden
aan de voorbereide PG17/GoTrue-appintegratie, inclusief transacties, opslag,
concurrentie, audit, cleanup en begrensde uitvoeringskosten. Geen automatische
nieuwe dispatch of hosted mutatie. Historische groene stackruns blijven historisch.

Voor deze nieuwe slice moet een toekomstige geïsoleerde integratierun concreet
bewijzen: default-off weigering vóór databasewerk, expliciete serveropt-in,
lid/trainer-/werkruimtescheiding, voorkeuren na refresh en nieuwe login,
maximaal één ledgerregel bij gelijktijdige dubbele requests, behoud van exacte
UTC/bronnen bij zonewijziging, intrekking vóór replay, volledige rollback bij
een fout tussen state/audit/outbox en gecontroleerde eigen fixturecleanup.
De bestaande geselecteerde keten blijft ongewijzigd uitgeschakeld voor reminders;
de extra worker-, SQL-, Auth- en cleanupkosten van opt-in zijn nog niet gemeten.
De grens 2.349 en de eerdere pogingadministratie worden niet aangepast.

## Korte previewroute

Gebruik uitsluitend de lokale cohesion-preview. Fictieve login
`remindertrialfinal1@example.invalid`, fixture-invoer `fixture-only` (geen echt geheim).
Open Herstel, kies `Europe/Amsterdam` en categorieën, controleer en sla op.
Open Vandaag: check-in is brongebonden beschikbaar; voeding mist een gedateerde
afspraak en training valt buiten haar brontermijn. Bekijk de check-in, registreer
bewust als bekeken, ververs: geen tweede kandidaat. Bekijk de exacte proefeindtijd.
Gebruik een tweede fictieve account voor een schone onafhankelijke toestand.
De bestaande A/B-historieroute toont terugzetten als nieuw voorstel, nooit als
directe overschrijving.

External AI calls/cost: **0 / EUR 0,00**. Real-member AI enabled: **NO**.
Production touched: **NO**. Geen hosted Supabase-, JIT-, migration-, Edge- of
fixturehandeling door dit productpakket.
