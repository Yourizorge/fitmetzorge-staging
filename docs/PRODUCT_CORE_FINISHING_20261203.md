# Kernapp: afzonderlijk toepassen en integratievoorbereiding

3 december 2026. Productbranch `product-parallel-next`; basis `6bad893e7bba8cf021aebb4b96629dd7f2bbd9b8`.

## Gebruikersresultaat

Een lid controleert nu de exacte verschillen tussen het actieve en het bevestigde plan voordat toepassen mogelijk is. De mobiele dialoog zet de wijzigingen bovenaan en houdt volledige plannen uitklapbaar. Annuleren schrijft niets. Onbewaarde invoer, een andere sessie, vervallen bron of ontbrekende goedkeuring blokkeren verzending.

Route A vereist lid plus trainer; Route B heeft geen trainerstap. Beide houden de afzonderlijke toepassing. Alleen de exact teruggelezen nieuwe versie, oorspronkelijke historie, registratiegevolgen en meldingsstatus leveren succes op. Bij een verloren antwoord blijft uitsluitend de oorspronkelijke aanvraag beschikbaar voor bewuste herhaling; geen automatische tweede toepassing. Herstel maakt een nieuwe versie.

Een fysieke planwijziging begint volgens het bestaande contract met lege registratievelden voor dat nieuwe plan; de oorspronkelijke registraties blijven bij hun historische plan. Alleen een wijziging van het check-inmoment bewaart de huidige registraties en afrondingen. Geen nieuwe progressie-, voedings- of medische regel toegevoegd.

## Integratievoorbereiding

De nieuwe assets en tests zijn expliciet opgenomen in de bestaande server- en releasebestandslijsten. Alleen de twee nieuwe UI-modules krijgen een lokale statische route; generieke offline- of repositorypaden worden niet toegevoegd. De oudere browserharnassen worden aangepast aan de werkelijk bediende reviewstap, zonder programmatische toepassing als vervanging voor gebruikersbediening.

Het herinneringscontract bevat 31 afzonderlijk voorbereide stappen voor voorkeuren, bekijken, opnieuw inloggen, daglimieten, dubbele verwerking, intrekking, fouten en cleanup. De bestaande geselecteerde 205 stappen blijven ongewijzigd. Herinneringen blijven standaard uit en deze extra stappen zijn niet toegelaten voor uitvoering. Type-strikte vergelijking en verplichte positieve transactie-ID voorkomen dat ontbrekend auditbewijs of booleaanse/nummerverwisseling als behoud wordt geaccepteerd. Echte SQL/Auth/WAL- en cleanupkosten blijven onbekend.

## Verificatie

De originele receipts en 28 gewijzigde code-/testbronhashes staan in [het controlemanifest](PRODUCT_CORE_FINISHING_20261203.json). Pure tests, synthetische HTTP/browsercontroles en echte PG/Auth-integratie blijven afzonderlijke bewijssoorten. De browserpreview gebruikt procesgeheugen en gesimuleerde HTTP/Auth; herstart is geen duurzame opslag. Mobiel is geëmuleerd, geen fysieke ownertest.

| Selectie | Uitkomst | Bewijssoort |
|---|---:|---|
| Apply-helper, UI en echte hostcode | 154/154 | Pure tests/doubles; geen optelling met eerdere 112/129 |
| Bestaande UI/domeinregressies, twee disjuncte selecties | 968 + 562 PASS | Pure domeincode en expliciete fixtures; niet opnieuw als huidige backendtest gepresenteerd |
| Afzonderlijk toepassen, zes taal/thema/schermcombinaties | 408 PASS | Synthetische HTTP/Auth-browser, definitieve bytes |
| Trainingsbewerking, dezelfde zes combinaties in twee groepen | 397 + 391 PASS | Disjuncte combinaties 0–2 en 3–5; tijdlimiet niet verhoogd |
| Afzonderlijke RIR/RPE, herladen, herlogin en herstel | 564 PASS | Synthetisch; behoud binnen hetzelfde previewproces |
| Eetmoment, annuleren, onbekend antwoord, afwijzen | 325 PASS | Synthetisch, zes combinaties |
| Check-inmoment | 437 PASS | Eigen stabiele run; uitsluitend CSS-regelafbreking nadien genormaliseerd |
| Voedingsplanbewerking/herstel | 623 PASS | Eigen stabiele run; uitsluitend CSS-regelafbreking nadien genormaliseerd |
| Intake en instellingen | 411 PASS | Eigen stabiele run; uitsluitend CSS/harnas-regelafbreking nadien genormaliseerd |
| Reminder-meetcontract | 33/33 PASS | Pure SQL/Auth-doubles, 31 niet-geselecteerde stappen |
| Contextadapter plus twee inventoryasserties | 30/30 PASS | 28 adaptertests + 2 inventorytests; geen echte verbinding |
| Definitieve bron-/release-/security-inventaris | 86/86 PASS | Offline controles; geen CI-dispatch of databaseopbouw |

De laatste drie browserselecties worden niet achteraf als uitvoering van de nieuwe ruwe bytes geclaimd: het manifest bewaart beide hashes en de uitsluitend CRLF/LF-wijziging. De definitieve 408-checksrun toetst de uiteindelijke CSS. Overlappende suites worden niet opgeteld. De volledige bron-/release-/security-inventariscontrole is **86/86 PASS**, 0 skips, op ongewijzigde Python-bronnen. Een eerdere ronde had 85 PASS en een 30-seconden-timeout in de geneste CI-inheritancetest. Alleen drievoudig laden van dezelfde bronketen is vervangen door eenmaal laden per testklasse; iedere test houdt een eigen Gate, tempmap en mocks. De gerichte hercontrole slaagde in 12,797 seconden en de volledige selectie in 119,531 seconden; de timeout bleef 30 seconden. De oorspronkelijke foutreceipt is behouden.

Alle gebruikte eigen previewprocessen zijn gestopt. Visueel bekeken: compacte Nederlandse mobiele applydialoog en Duitse donkere desktopvergelijking. Knoppen, tekst en expliciete simulatiegrens zijn zichtbaar. Geen nieuwe Pages-publicatie of fysieke telefooncontrole.

Historische fouten blijven bewaard. De eerste hosttest vond een ontbrekende requestbinding vóór POST en een onvolledige synthetische herstelsetup; beide zijn hersteld zonder de verifier te verzwakken. Een onafhankelijke review vond twee type-/transactiegaten in het nieuwe herinneringscontract; deze zijn met negatieve tests gecorrigeerd.

Dertien rode/incomplete receipts blijven afzonderlijk opgenomen. De trainingsronde die de 300-secondenlimiet raakte blijft INCOMPLETE. Een tussentijdse LF-wijziging maakte een andere trainingsronde ongeldig; beide groepen zijn daarna op stabiele bytes uitgevoerd. Oudere harnassen zijn aangepast aan expliciete apply-/restore-/navigatiecontrole. Een taal-/schermwissel met onbewaarde eetmomentinvoer mag niet langer stil doorgaan. De allergietest vereist nu een werkelijk verzonden en geweigerde aanvraag met ongewijzigde staat; alleen een leeg voorstel telt niet als bewijs. De twee echte PG/Auth-browserharnassen zijn alleen voorbereid en syntactisch gecontroleerd, niet uitgevoerd.

## Strikte aansluiting op de bestaande integratieketen

De [contextadapter](SELECTED_CONTEXT_ADAPTER_20261203.md) koppelt de bestaande backend aan exact vier synthetische rollen, een begrensd register, oorspronkelijke bewijsbestanden en brongebonden verificatiefuncties. Hij start geen stack en maakt geen PASS-bewijzen. Een extra owneridentiteit, onbekende kosten of gewijzigde geladen providercode wordt geweigerd.

Onafhankelijke review vond vier echte codefouten, alle gecorrigeerd en herreviewd: verplichte nameting na een fout bleef niet bereikbaar; verval na attach werd niet opnieuw gecontroleerd; actuele bestandsbytes bewezen niet welke functie geladen was; een cleanupfout overschreef de primaire foutfase. De gecorrigeerde adapter laat maximaal de vooraf gebonden nameting/afsluiting doorgaan en blokkeert nieuwe acties. De 205 bestaande stappen en hun uitvoeringstoestemming zijn ongewijzigd.

De exacte vierrollen-producent en echte semantische producenten voor de oorspronkelijke Auth-, IO/WAL-, budget- en terminalbewijzen ontbreken nog. De bestaande drie-/vijfrollenbootstrap wordt niet stilzwijgend aangepast of gedeeltelijk weggefilterd. De adapter sluit deze uitvoeringsgrens niet.

## Wat nog verhindert dat de telefoonversie gereed is

De huidige volledige appcompositie heeft nog geen toegelaten, brongebonden uitvoering met echte PG17/GoTrue, duurzame opslag, alle onafhankelijke meetparen en cleanup. De kleine private accountproef 47133974075 bewijst health/create/login/delete van één account, niet de app of Route A/B. Die poging is verbruikt. Een nieuwe productintegratie-uitvoering mag niet als dezelfde poging worden gestart.

De bewaarde waarneming is in proofcommit `7a13d7a` opnieuw controleerbaar aan het 47-postenregister gekoppeld: 14 posten krijgen relevante waarnemingen, **nul extra posten zijn volledig gesloten**. Interne SQL en volledige WAL-toerekening blijven open; grens 2349 wordt niet veranderd. Daarom geen nieuwe stackdispatch, hosted Supabase, JIT, migration, fixturecleanup, main-merge, gewijzigde Pages of telefoontestvenster.

6E-21 blijft uit en niet owner-accepted. Frozen bronnen, 152 bestaande runtime-assets, vijf oorspronkelijke werkboomwijzigingen en historische bewijsbestanden blijven beschermd. Dit pakket geeft geen owneracceptatie of freeze.

## Concrete volgende grens en testvolgorde

1. De originele waarnemingen moeten tot een sluitende toegelaten begroting en volledige noodzakelijke WAL-/terminaldekking leiden. De huidige 14 relevante observaties zijn geen 14 gesloten kostenposten; onbekende posten blijven onbekend. Maximum 2349 blijft gelijk.
2. Daarna moet de echte vierrollencontext met oorspronkelijke verificatiefuncties aan exact dezelfde kandidaat worden gekoppeld. De contextadapter is daarvoor voorbereid; een tekstuele PASS of fixture mag deze producenten niet vervangen.
3. Een nieuwe echte productintegratie-uitvoering vereist een afzonderlijk begrensde toelating. De eerdere private een-accountpoging is verbruikt en wordt niet heropend. Nu zijn geen nieuwe externe tests of hosted handelingen gestart.
4. Pas na actuele echte opslag-, login-, autorisatie-, request-/transactie-, conflict-, historie- en cleanupbewijzen kan de afgeschermde stagingtelefoontest worden vrijgegeven. Eerst 6E-11 sluiten; registratie-12 en verdere slices afzonderlijk. Geen bulkactivering en geen 6E-21.

Voor de latere telefoontest is de bediening voorbereid: plan wijzigen → verschillen bekijken → lidbevestiging → bij Route A aparte trainergoedkeuring → **apart toepassen** → historie/herladen/opnieuw inloggen → vorige versie als nieuw voorstel herstellen. Deze route is nu alleen synthetisch browsergetest en is nog geen uitnodiging voor een duurzame ownertest.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO. Production touched: NO.
