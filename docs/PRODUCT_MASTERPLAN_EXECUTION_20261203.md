# Doorlopende lokale masterplanuitvoering — 3 december 2026

Dit werk bouwt voort op productcommit `e094cc2210f0387ca035f8faba674e5d319b4a7d` op `product-parallel-next`. Geen reset, nieuwe demo, main-merge, Pages-wijziging of hosted handeling. Dezelfde bestaande appkandidaat is uitgebreid. Geen owneracceptatie of freeze.

## Nieuwe gebruikershandelingen

- **Instellingen:** opgeslagen en gekozen taal, thema en weergave-eenheden vergelijken; expliciet bewaren; passend teruglezen vóór succes en wijziging van de weergave. Bronwaarden en fysieke plannen veranderen niet. Onzekere verzending gebruikt uitsluitend het oorspronkelijke verzoek na nieuwe expliciete controle.
- **Check-inmoment:** bestaand en gekozen toegestaan tijdstip controleren; andere onbewaarde invoer blokkeert verzending. Er ontstaat alleen een voorstel. Route A houdt lid/trainer/toepassing; Route B houdt bevestigen/activeren. Broncorrectie, veiligheidsvoorwaarden en ingetrokken toegang blijven gelden.
- **Trainingswijziging:** dag of oefening/sets/reps/rust/RIR/RPE bekijken voordat een voorstel wordt bewaard. Validatie hergebruikt de ongewijzigde catalogusmodellen. Null blijft leeg, RIR 0 blijft 0, RPE volgt de bestaande regel. Oude registraties en het actieve schema blijven behouden. Fout, annuleren en onzekere uitkomst behouden invoer; duplicaten maken geen extra voorstelversie.
- **Voortgang:** vergelijkbare bestaande bronreeksen tonen met begrijpelijke waarden, exacte berekening en bronversies. Versietellingen zijn geen lichamelijke vooruitgangsscore. Ontbrekende of ongeldige vergelijkingen tonen geen verzonnen conclusie. Nieuwe bronregistraties laten oude actuele vergelijkingen vervallen; hun geschiedenis blijft behouden.

De preview gebruikt gesimuleerde HTTP/Auth en procesgeheugen. Een refresh of opnieuw inloggen kan waarden binnen hetzelfde fixtureproces teruglezen; dit is geen database- of duurzame serveropslagbewijs. Pakket 21 blijft uit.

## Voorbereide integratie en observatie

De geselecteerde keten heeft 205 voorbereide stappen: de oorspronkelijke 186 plus 19 check-incontroles. Geen van deze nieuwe stappen is hiermee als echte PG17/Auth-uitvoering opgevoerd. Werkelijke interne startup/Auth/SQL/WAL/cleanupkosten blijven onbekend; 2.349 is ongewijzigd en geen automatische toelating.

Store, RegistrationStore, scoped registratie-meetfunctie en de optionele geselecteerde backendcallback dragen native lifecyclemetadata door. Een metadata-only recorder bewaart afzonderlijke onveranderlijke events en leest oorspronkelijke bytes terug met hash-, bron-, run-, actie- en sessiecontroles. Ontbrekende of extra events en onzekere opslag sluiten fail-closed. Dit blijft OBSERVATIONS_ONLY: geen driverreturn als servercommit, geen gereconstrueerde terminalreceipt, geen volledige WAL- of Auth-PASS.

Zie `NATIVE_OBSERVATION_WIRING_20261203.md`, `SELECTED_CHECKIN_INTEGRATION_20261203.md` en `MASTERPLAN_REMAINING_EXECUTABLE_20261203.md`.

## Gevonden fouten en correcties

- Review vond een stale retry zonder actuele pendingcontext en ontbrekende dependency-afhandeling in de nieuwe trainingbediening; beide blokkeren nu veilig. Cataloguslabels worden per gekozen taal weergegeven.
- De eerste progressbrowsercontrole bereikte een echte fixture-HTTP-afwijzing: de geldige vergelijking was 9.224 bytes, terwijl de fixture 4.096 toeliet. De fixture volgt nu de al bestaande appservergrens van 131.072 bytes. Een aparte loopback-HTTP-test bewijst overschrijdingsweigering zonder write, geldige verwerking en exact idempotent herhalen. Geen productie- of hosted limiet aangepast.
- De trainingsdialoog had op mobiel een te smalle labelkolom en bij 200% zoom een onjuiste hoogtebegrenzing. De eigen dialoogkolommen en zichtbare hoogte zijn gecorrigeerd; bestaande dialogs blijven behouden.
- De oude sessietest verwachtte directe herverzending van preferences. Hij controleert nu eerst de verplichte review zonder POST, vervolgens het exacte oorspronkelijke verzoek; de volledige browserflow toetst de daadwerkelijke reviewbediening.
- Een tijdelijke Windows-encodingfout tijdens het aanpassen van twee kandidaat-previewbestanden is gericht hersteld vóór verificatie. Geen frozen of historische bron gewijzigd.

## Verificatie en vrijgave

Definitieve bronstabiele controles:

| Controle | Resultaat | Bewijst |
| --- | --- | --- |
| UI/domein/fixtureselectie | 1.103 PASS | Pure regels, DOM-doubles en expliciete synthetische fixtures |
| Contract/security/protocol/native/registratie | 293 PASS | Uitvoerbare voorbereiding en foutpaden met driver/Auth-doubles |
| Bron-/release-/securityinventaris | 63 PASS | Actuele bronbinding, frozen behoud en default-off grenzen |
| Instellingenbrowser | 984 PASS | NL/EN/DE, licht/donker, mobiel/desktop, exact teruglezen, invoerbehoud |
| Trainingsbewerkingsbrowser | 745 PASS | Beide editvormen, nul/leeg, catalogusregels, fouten, dubbele handeling en aparte toepassing |
| Check-inmomentbrowser | 395 PASS | Bron-/tijdreview, onbewaarde velden, oude/new versies, toegang en herstel |
| Voortgangbrowser | 210 PASS | Leesbare bronfeiten, ontbrekende bron, correctie, accountscheiding |
| Bestaande check-incompletion | 494 PASS | Regressie van expliciete afronding en bronhashcontrole |
| Bestaande voedingsplanreview | 509 PASS | Regressie van brongebonden maaltijd-/portiekeuzes |

Deze aantallen zijn afzonderlijke selecties en overlappen; geen totaal of voltooiingspercentage. Alle browsercontroles gebruiken gesimuleerde HTTP/Auth en procesgeheugen. Mobiel is geëmuleerd (375 px), desktop 1.440 px; geen nieuwe fysieke ownertelefoontest geclaimd. Dialoog-/progressscreenshots zijn visueel bekeken. 200% zoom en toetsenbordbediening zijn waar opgenomen afzonderlijk gecontroleerd.

Het gesaneerde [manifest](PRODUCT_MASTERPLAN_EXECUTION_20261203.json) bevat 197 bronhashes, originele lokale receiptpaden en hashes, zonder ruwe uitvoerings-/Auth-artifacts. Native componentcommit: `a6df2d20db59bfc7914ecc19e851073f032bca55`. De productwijzigingen komen in de daaropvolgende commit op dezelfde branch; main en Pages blijven ongewijzigd.

De eerdere inventarisrun bleef rood door een wijziging van de backendbron tijdens de controle; de bronbewaker heeft dat terecht geweigerd. De definitieve herhaling draaide nadat alle agents de code hadden vrijgegeven en slaagde zonder bronwijziging. De eerste check-inmomentbrowserrun slaagde inhoudelijk maar had een gelijktijdige training-CSS-wijziging; de definitieve herhaling is wel bronstabiel. Eerdere uitgevoerde stappen worden hiermee niet achteraf gepromoveerd. Eerdere rode en onvolledige uitvoer wordt niet overschreven of achteraf PASS gemaakt. Testtotalen zijn geen percentage appvoltooiing; overlappende controles worden niet opgeteld.

De ene eerdere private healthproef blijft verbruikt. Er is geen nieuwe componentpoging, CI-dispatch, externe Auth, database, JIT of hosted cleanup uitgevoerd. Geen actuele echte backendintegratie-PASS. `READY=false` zolang de oorspronkelijke Auth-, terminal-, kosten-, WAL-, databehoud- en cleanupgates openstaan.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.

## Korte demonstratieroute in dezelfde appkandidaat

Main start een verse loopback-preview met `meal_moment_preview.cjs --port=18808 --profile=cohesion`. Alleen het zichtbare fictieve `member@example.invalid` / `fixture-only` is nodig; dit zijn geen echte inloggegevens. De banner vermeldt de simulatiegrens.

1. Instellingen: wijzig taal/thema/eenheden; bekijk de controle; annuleer en zie behoud; bewaar bewust.
2. Training: wijzig een toegestaan aantal herhalingen of catalogusoefening; bekijk huidig/voorgesteld. Bewaren verandert het actieve schema niet. Bevestigen en activeren blijven apart onder Voorstel.
3. Herstel: kies een bestaand toegestaan check-inmoment; controleer de bron. Andere gewijzigde herstelvelden blokkeren de tijdwijziging tot ze zijn bewaard of door het lid teruggezet.
4. Voortgang: vergelijk beschikbare bronregistraties. Bekijk waarden, berekening en versies. Na een relevante broncorrectie verdwijnen actuele vergelijkingsconclusies; de historie blijft behouden.

Dit is geen nieuwe losse demo en geen publicatie van privébronnen. Alleen de expliciet gemounte vier ongewijzigde synthetische modellen worden geladen; privé-, docs- en generieke repositorypaden geven lokaal 404. De echte stagingpublicatie is niet gewijzigd.

## Werkelijke resterende grenzen

De vier concrete lokale masterplangaten P1–P4 zijn afgebouwd. De hele app is daarmee **niet** integraal vrijgegeven:

- De actuele 205-stappenappcompositie heeft geen nieuwe echte PG17/GoTrue-run met originele Auth-, request-, transactie-, protected-data-, terminal- en cleanupbewijzen. De oude healthproef bewijst die gebeurtenissen niet. De eerder eenmalig toegestane poging is verbruikt; er is geen nieuwe dispatch gedaan.
- Volledige interne SQL/Auth/startup/close- en WAL-kosten zijn niet met echte metingen gesloten. Deze lokale ronde sluit geen historische onbekende kostenpost op basis van een double. Budget 2.349 blijft ongewijzigd.
- Main-merge, gewijzigde Pages-runtime en hosted toepassing blijven buiten deze productbranchuitvoering. Daarna geldt de bestaande afzonderlijke release-/ownerreviewvolgorde; 6E-21 blijft ongeaccepteerd/default-off.
- Voor latere beloningen, provider-/wearable-/mediafuncties en gegevensbeheer ontbreken specifieke product-, retentie-, toestemmings- of deskundige voorwaarden. Het resterende register noemt per functie de concrete grens; daarvoor wordt geen nieuw beleid verzonnen.

De noodzakelijke vervolgstap is een exact brongebonden uitvoeringsvoorstel voor de echte geselecteerde Auth/PG-compositie, met oorspronkelijke onafhankelijke observaties, volledige begroting en veilige afsluiting. Geen nieuwe health-only-herhaling en geen nieuwe losse preview als vervanging voor dat bewijs. Normaal codewerk is niet de nieuwe toestemmingsvraag; een nieuwe daadwerkelijke componentpoging of bevoegdheids-/budgetverruiming is dat wel.
