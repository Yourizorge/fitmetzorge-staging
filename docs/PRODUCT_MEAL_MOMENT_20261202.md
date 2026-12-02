# Eetmoment van de eerste geplande maaltijd wijzigen

Status: **LOCAL-TESTED / BROWSER-PASS / INTEGRATION-PENDING**.
Eén nieuwe gebruikershandeling in de bestaande lokale appkandidaat. Geen
PG/Auth-uitvoering, hosted actie, nieuwe CI-poging of publieke runtimewijziging.
De onafhankelijke browsercontrole en productbranchcommit zijn door Main uitgevoerd.

## Aantoonbaar open onderdeel

Het masterplan noemt maaltijdmomenten en voedingsplannen in
`MASTER_BUILD_PLAN.md:1091`. De productkandidaat op
`de76969cd02638555725d35e50e68a6e144bf284` had al de serverdomeinactie
`edit` / `nutrition_moment` in `domain.cjs:220`. Die actie verandert uitsluitend
het tijdstip van de eerste maaltijd in een **voorstel**. De bestaande
voedings-UI in `panels.js` had bediening voor producten en porties, maar geen
bediening voor deze tijdswijziging.

De nieuwe UI maakt precies die bestaande actie bereikbaar. Er is geen nieuwe
serveractie, databasemigratie, caloriecalculator, agenda of herinnering toegevoegd.
Andere maaltijden kunnen via deze actie niet worden verschoven. De UI noemt
daarom expliciet **maaltijd 1 in dit plan**, niet de chronologisch vroegste maaltijd.

## Gebruikershandeling

1. Open **Voeding** in een lidwerkruimte voor Route B.
2. Kies **Eetmoment wijzigen**. Alleen bronopgegeven tijdstippen die niet al door
   een andere maaltijd worden gebruikt zijn beschikbaar.
3. Kies een ander tijdstip en controleer de vergelijking **Van / Naar**.
4. Pas de keuze desgewenst aan of annuleer zonder request of planwijziging.
5. Verzend expliciet het voorstel. Een succesvolle herlezing moet dezelfde
   voorgestelde tijd, planbasis en verwachte volgende versie tonen voordat de UI
   de nieuwe voorstelstatus meldt.
6. Open het bestaande voorstel. **Bevestigen** en **Afzonderlijk toepassen** blijven
   afzonderlijke handelingen; verzenden en bevestigen wijzigen het actieve plan niet.

De andere maaltijden, producten, hoeveelheden en bestaande historie blijven
behouden. De bestaande domeinregels berekenen het voorstel. Het veranderen van
het tijdstip logt geen gegeten voeding en activeert geen notificatie of 6E-21.

## Fouten, behoud en bronbinding

- Bij een afwijzing blijven keuze en vergelijking beschikbaar voor handmatige
  controle. Er is geen automatische POST, retry of toepassing.
- Bij een verloren antwoord blijft de uitkomst onzeker. De bestaande algemene
  retryknop hergebruikt dezelfde aanvraag-ID en payload. De nieuwe UI start geen
  tweede aanvraag en wist geen onzeker verzoek.
- Als de server het verzoek bevestigt maar de herlezing mislukt, blijft de keuze
  zichtbaar. **Overzicht ophalen** doet alleen een expliciete GET; opnieuw
  verzenden wordt niet aangeboden.
- Een bestaand voorstel wordt niet overschreven. Er is dan alleen een verwijzing
  naar de bestaande beoordeling. Ontbrekende brongegevens, geen vrije tijd,
  ingetrokken toestemming, verlopen bron of een veiligheidsblokkade geven geen
  nieuwe verzendmogelijkheid.
- Route A, traineraccounts en historische registratie-12-werkruimtes krijgen
  deze lidbediening niet. De UI-controle is geen vervanging van serverautorisatie.
- De keuze blijft binnen dezelfde account/workspace/epoch tijdens taal- en
  tabwissels behouden. Een gewijzigde response maakt een eerdere controle
  ongeldig; opnieuw beoordelen is dan vereist. Een late afronding uit een oude
  context kan de keuze van een ander account niet overschrijven.
- Verzenden gebruikt de bestaande gewrapte `act`-route. Een eerder bewaard
  herstelconcept blijft een andere gewone actie blokkeren; deze UI omzeilt de
  wachtrijcontrole niet. De bestaande aanvraagfunctie retourneert nu een expliciete
  uitkomstcode aan deze caller, zonder de bestaande fout-, commit- of retryregels
  te vervangen.

Teksten zijn beschikbaar in NL, EN en DE. De bestaande thema's, responsive
formulierlayout, toetsenbordbediening en statusmeldingen worden hergebruikt.

## Reproduceerbare synthetische preview

Start vanaf de productwerkboom met de bestaande Node-runtime:

```powershell
node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18776
```

Open `http://127.0.0.1:18776`. Stop alleen dit previewproces met Ctrl+C.
Een andere expliciete vrije loopbackpoort mag; gebruik die ook bij de browsercheck.
De bestaande algemene databasebanner wordt alleen in de preview-HTML verborgen.
De prominente banner vermeldt in alle drie talen dat HTTP/Auth gesimuleerd zijn
en dat toestand uitsluitend in servergeheugen staat. Alleen de previewtekst voor
een succesvolle opslagmelding is vervangen door een expliciete simulatiemelding;
de productievertaling is niet aangepast.

Fixtureaccounts gebruiken `fixture-only`:

| Account | Toestand |
| --- | --- |
| `member@example.invalid` | Route B, eerste maaltijd 08:00; 20:00 als vrij alternatief |
| `member2@example.invalid` | Afzonderlijke actor, workspace, toestand en idempotencyregister |
| `existing@example.invalid` | Een eerder voorstel staat al klaar |
| `blocked@example.invalid` | Toestemming ingetrokken via de echte pure domeinactie |
| `empty@example.invalid` | Expliciete alleen-lezen fixture zonder vrij alternatief |
| `routea@example.invalid` | Route A, geen eigen maaltijdtijd-editor |
| `trainer@example.invalid` | Trainer, geen lidbediening |

De preview voert voor de gewone fixtures de echte bestaande pure domeintransities
uit, inclusief afzonderlijke bevestiging/toepassing en dezelfde-payload replay.
Deze toestand gaat verloren bij het stoppen van de preview. Zij is geen bewijs
van databasepersistentie, echte Auth, RLS of backendintegratie.

Voor Main's onafhankelijke Edge-controle:

```powershell
node _offline/phase6e_server_v1/meal_moment_browser.cjs http://127.0.0.1:18776 <bestaand-playwright-pad> <nieuwe-private-outputmap> msedge
```

Optioneel `--first` achteraan voert alleen NL/licht/375 uit. De volledige selectie
is NL/licht/375, NL/donker/1440, EN/licht/1440, EN/donker/375, DE/licht/375 en
DE/donker/1440, plus 200% CSS-layoutzoom bij EN/desktop. `captureStable` wordt
ongewijzigd uit de bestaande trainerbrowser hergebruikt. Er zijn geen force-clicks,
vaste sleeps of gesimuleerde geslaagde klikdispatches.

Het script controleert annuleren, taal-/tabbehoud, expliciete afwijzing, afzonderlijke
bevestiging/toepassing, accountscheiding, een werkelijk verwerkt maar afgebroken
fixtureantwoord en een verwerkte aanvraag met mislukte herlezing. Het rapporteert
die bevindingen uitsluitend als echte UI met gesimuleerde transport-/Auth-grenzen.
Na een afgebroken browserrun kan de geheugentoestand gewijzigd zijn; bewaar de rode
receipt en herstart voor een nieuwe schone onafhankelijke run het previewproces.

## Bron- en testpakket

De functie zit in de bestaande `panels.js`, `ui.js` en `ui.css`. De nieuwe pure
test, preview en browsercheck staan expliciet in `ci.py` en `release_train.py`.
Er is geen nieuwe runtime-scriptdependency of wijziging aan de serviceworker:
deze blijft uitsluitend de algemene accountvrije offlinepagina cachen.

De gerichte pure selectie omvat de nieuwe maaltijdmomentchecks, echte bestaande
domeintransities, sessieraces en de eerdere historie-, registratie-, workout-,
presentatie-, account-, trainer-, verbindings- en herstelconceptregressies.
Releasebronbinding en integratievoorbereiding worden afzonderlijk gecontroleerd.
Ruwe receipts, screenshots en exacte werkboomhashes blijven in de private
agentdelivery. Main heeft de echte Edge-browsercontrole afzonderlijk uitgevoerd.

Alle 152 publieke assets, frozen domeinbronnen, migraties en oude bewijsbestanden
blijven behouden. Echte PG/Auth-integratie blijft **INTEGRATION-PENDING**.

## Onafhankelijke eindcontrole op 2 december 2026

- 206 gerichte Node-/domein-/UI-regressietests PASS, nul skips.
- 29 releasebroncontroles en 3 integratievoorbereidingscontroles PASS.
- Na uitsluitend de hieronder beschreven browsertestcorrectie: 43 gerichte
  maaltijdtests opnieuw PASS. Deze overlappen de 206; zij worden niet erbij opgeteld.
- Echte headless Microsoft Edge: 187 nieuwe maaltijdcontroles PASS in de zes
  beschreven combinaties, inclusief 200% CSS-layoutzoom. 375 px is mobiele
  emulatie, geen fysieke telefoontest.
- De bestaande registratiehistorie opnieuw gecontroleerd: 218 browsercontroles
  PASS, waaronder invoerbehoud, toetsenbord en schermcombinaties.
- Beide browserruns hadden onveranderde bronbytes tijdens uitvoering. Main
  inspecteerde de NL/licht/mobiel- en NL/donker/desktop-screenshots.

De eerste pure run faalde op een bestaande anti-scroll-hackassertie door
`focus({preventScroll:true})` in de nieuwe bediening. De bediening gebruikt nu
gewone `focus()`; de bestaande assertie is niet afgezwakt. De rode log blijft bewaard.
De eerste echte browserrun liep vervolgens vast bij Route A: een lege, terecht
onzichtbare editorhost werd onjuist als zichtbaar verwacht. De test wacht nu op
de aanwezige host en controleert afzonderlijk dat er geen editor is. Controlepunt
en fixtureaccount staan nu in gesaneerde foutdiagnostiek. De rode run van
16:32:13 UTC blijft bewaard; de geslaagde herhaling startte om 16:35:16 UTC.
Deze correctie verandert geen productregel of servergedrag.

Bewijs staat afzonderlijk van Git/Pages onder
`closure-20261202-corrected/main/product-final.json`,
`meal-browser-20261202T163516Z/receipt.json` en
`closure-20261202-go/history-browser-20261202T163327Z/receipt.json`.
De oorspronkelijke agentbronbinding en testcorrectiedelta blijven apart bewaard.
Dit zijn lokale UI-/simulatiebewijzen; geen GitHub-productintegratierun,
databasepersistentie, echte Auth, hosted toelating of owneracceptatie.

De volgende grens is de afzonderlijk toegelaten PG17/Auth-productintegratie:
dezelfde bediening verbinden aan de bestaande serveractie en opnieuw bewijzen
dat opslag, opnieuw inloggen, autorisatie, conflicten en idempotency duurzaam
werken. Daarvoor is in deze microproef geen extra componentpoging toegestaan.
