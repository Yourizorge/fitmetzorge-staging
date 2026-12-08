# Trofeeënkast en dagelijkse openingsreeks — 8 december 2026

**SOURCE FROZEN / 60 lokale componenttests PASS.** Main heeft de callbacks en
optionele beschikbaarheidsvelden aangesloten; finale browserhercontrole volgt na
de hieronder vastgelegde minimale enkelvoudcorrectie.
Actuele echte backendtoelating blijft pending. Geen nieuwe trialautorisatie.

Uitsluitend deze nieuwe bestanden zijn door deze levering gewijzigd:

- `_offline/phase6e_server_v1/reward_cabinet_ui.js`
- `_offline/phase6e_server_v1/reward_cabinet_ui.css`
- `_offline/phase6e_server_v1/reward_cabinet_ui.test.cjs`
- `docs/PRODUCT_REWARD_CABINET_20261208.md`

Werkboom: bestaande `closure-20261129/product`, branch `product-parallel-next`.
`AGENTS.md`, bestaande rewardpresentatie en nieuwe ledgerprojectie gelezen.
Eerdere frozen componenten, ledger, server, Main-mount, publieke runtime-assets
en andere gedeelde bestanden zijn niet gewijzigd. Geen aparte demo of catalogus.

## Geleverde bediening

De component heeft een compacte samenvatting bovenaan een native `<details>`.
Ook dichtgeklapt blijven het aantal behaalde badges en de beschikbare huidige/
langste openingsreeks, tijdzone en laatst geregistreerde bron-dag zichtbaar.
Opengeklapt toont zij de volledige kast en categorievoortgang. Main kan dezelfde
component op Vandaag, training of account mounten; standaard ingeklapt.

De expliciet geaccepteerde lijst telt **11 badges**, niet 12:

| Ledgercategorie | Drempels |
|---|---|
| `meals` | 1, 10, 50 |
| `own_workouts` | 1, 5 |
| `workouts` | 1, 10, 25 |
| `checkins` | 1, 7, 30 |

Badge-ID's volgen exact `category:threshold`. Status is uitsluitend de ontvangen
`locked`, `earned` of `earned_source_changed`. Een eerder behaalde badge met een
gewijzigde bron blijft herkenbaar als eerdere prestatie zichtbaar. De UI leidt
geen verdiensten uit een teller af en beslist niet over correcties of heruitgifte.
Het compacte behaalde aantal telt alleen expliciet behaalde badge-statussen.

Per categorie komt het getal uit `counts`. De native voortgangsbalk gebruikt de
hoogste goedgekeurde categoriedrempel als maximum en begrenst uitsluitend zijn
visuele waarde daarop; het getoonde echte aantal blijft ongewijzigd. Bij
`availability:false` verschijnt "Registratie nog niet gekoppeld" en geen balk.
Daardoor wordt een ontbrekende registratiebron niet als bekende nul gepresenteerd.
De 11 badgeplaatsen blijven zichtbaar.

De openingsreeks komt volledig uit `streak.current` en `streak.best`. Een ontvangen
`broken` status krijgt neutrale huidige/langste-tellers; geen straf, schuldtekst,
punten, prijs, abonnement, entitlement of popup wordt toegevoegd. Een bron-dag is
uitsluitend `streak.days.at(-1).date`, benoemd als **laatst geregistreerde dag**.
Bij ontbrekende dagen verschijnt geen verzonnen datum. De UI berekent geen vandaag,
kalenderdag, DST-overgang of reeks en leest geen browserklok.

## Definitieve API

UMD-global `FMZRewardCabinetUI`, plus CommonJS en AMD:

```js
const component = FMZRewardCabinetUI.create({
  document,
  host,
  context: () => ({actor, workspace, session, version}),
  read: async () => ledgerView,
  configure: async zone => ledgerView,
  language: () => 0,     // 0/1/2 of nl/en/de; vaste waarde ook ondersteund
  expanded: false       // optioneel; true opent de kast bij mount
});

component.destroy();
```

`create` doet één initiële read. De knop "Opnieuw laden" doet opnieuw een read.
Het enige andere callbackpad is de expliciete tijdzoneconfiguratie. Er is geen
app-openactie, badge-/recordwrite, automatische retry, polling of browseropslag.
`configure` mag ontbreken; dan verschijnt geen configuratieformulier.

`read()` en `configure(zone)` retourneren rechtstreeks de ledgerprojectie, **geen
extra envelope**. Vereiste gebruikte bronvelden:

```js
{
  synthetic_only: true,
  actor,
  zone: null /* of expliciete IANA-zone */,
  evaluated_at,
  counts: {meals, own_workouts, workouts, checkins},
  badges: [{
    id, category, threshold, currentProgress, earned,
    status, earnedAt, sourceChanged, currentlySatisfied
  }],
  streak: {
    status: 'zone_missing' /* of not_started, active, broken */,
    current: null /* of gehele teller */, best: null /* of gehele teller */,
    days: [{date: 'YYYY-MM-DD', /* overige bronvelden worden niet getoond */}]
  },
  external_actions_allowed: false,
  // Optioneel; afwezig betekent de gewone ledgerprojectie zonder hostannotatie:
  availability: {meals:false, own_workouts:false, workouts:true, checkins:true},
  storage: 'process_memory'
}
```

Extra velden, waaronder `earnedHistory` en `streak.history`, zijn toegestaan maar
worden niet naar zichtbare inhoud gekopieerd. Alleen de benoemde samenvattingsvelden
worden verwerkt. Actor/workspace/session, bron-ID's, request-ID's, ruwe foutmeldingen
of andere privé-inhoud worden niet gerenderd. `storage:'process_memory'` geeft een
korte melding dat prestaties alleen voor deze serverrun worden bewaard.

Ontbrekende/ongeldige bronvelden worden niet aangevuld. De 11 vaste badge-identiteiten,
hun thresholds en de interne statusvelden moeten onderling passen. Null blijft
ontbrekend; bij `zone:null` moeten current/best null zijn. Een validatieprobleem
geeft een generieke ontbrekende-bronstatus zonder gedeeltelijke voortgang.
`{ok:false,reason:'pending'}` kan een aparte pendingstatus doorgeven; andere
afwijzingen/transportfouten krijgen gesloten, vertaalde feedback.

Main heeft bevestigd en de gelezen mount gebruikt: `read` wacht op Main's eigen
app-openhandeling, daarna `rewards_read`; `configure` stuurt de expliciete zone via
Main's servercallback. Main levert `availability` en `storage` zoals hierboven.
Deze component schrijft of bepaalt die hostvelden niet.

## Expliciete tijdzonekeuze

De dropdown begint leeg en heeft uitsluitend:

- `Europe/Amsterdam`
- `Europe/Berlin`
- `Europe/London`
- `UTC`

Er wordt geen locatie, browserzone of Nederland-default afgeleid. Alleen een
expliciete submit roept `configure(zone)` aan. Main verzorgt serverrequest,
idempotency en eventuele daaropvolgende openingsregistratie.

Tijdens de callback is de keuze nog niet bevestigd en is dubbele submit geblokkeerd.
Het antwoord moet voor dezelfde actor/context zijn en exact de gekozen zone bevatten.
Daarna verdwijnt het keuzepad en staat de ontvangen zone alleen-lezen in de kast.
Verdwijnen of veranderen van een eenmaal ontvangen zone binnen dezelfde instance/
eigenaar wordt geweigerd. De ledger blijft verantwoordelijk voor immutabiliteit over
remounts, sessies en serverrequests heen.

Bij een verloren of onbetrouwbaar configure-antwoord blijft de keuze in het
invoerelement bewaard, maar de configuratieactie wordt geblokkeerd totdat een
expliciete read de huidige bron heeft bevestigd. Een read die een vastgelegde zone
teruggeeft sluit de keuze zonder tweede write. Alleen een passende, nog lege bron
maakt een volgende expliciete poging mogelijk. Geen optimistische zoneclaim.

## Binding en lifecycle

De contextfunctie wordt vóór uitvoering en na asyncresultaten gelezen. Wissels van
actor, workspace, session of version onderdrukken het antwoord. De ontvangen actor
moet exact gelijk zijn. Een `evaluated_at` ouder dan het laatst geaccepteerde moment
binnen dezelfde eigenaar wordt eveneens geweigerd. Bron-/zoneconflicten, pending en
fouten krijgen afzonderlijke veilige feedback. Geen ruwe servertekst wordt gebruikt.

De ledger echoot alleen actor en evaluatiemoment, geen workspace/session/domainversie.
De UI bewaakt daarom de vastgelegde callercontext; dit bewijst geen actuele echte
serverautorisatie of volledige bronversie. Main blijft verantwoordelijk voor de
actuele gebonden callback, sessie-/workspacecontrole en volgorde van app-open/read.

Main roept `destroy()` aan bij paneel-, account-/sessie- of taalwisseling. Context
wordt niet gepolld: destroy zorgt ook voor onmiddellijke verwijdering van reeds
zichtbare inhoud na logout. Destroy is idempotent, verwijdert alleen eigen nodes en
listeners en blokkeert late antwoorden. Remount op dezelfde host vernietigt de
vorige component automatisch. Andere hostinhoud blijft behouden.

Losse presentatie is optioneel beschikbaar:

```js
const safeMarkup = FMZRewardCabinetUI.renderCompact(ledgerView, language);
```

Dit retourneert uitsluitend een ontsnapte compacte HTML-string, geen controller.
Main moet hier zelf de actuele actor/context controleren voordat de string wordt
ingevoegd. Styling verwacht een `.fmz-reward-cabinet`-ancestor. De ingebouwde
details-samenvatting heeft die ancestor en is de primaire integratieroute.

## NL/EN/DE, toetsenbord en layout

Alle productteksten hebben NL/EN/DE-labels; bron-ID's zijn geen gebruikerslabels.
Native details/summary, select, form, button, progress en lijstsemantiek ondersteunen
toetsenbordgebruik. Status is een polite live region. Lezen verplaatst geen focus;
na expliciete configuratie gaat focus vanaf de verdwijnende controls naar summary.

CSS blijft binnen `.fmz-reward-cabinet`, erft bestaande licht/donker-variabelen en
heeft zichtbare focus, forced-colors-steun en minimaal 44px-bediening. Badgekolommen
gaan van drie naar twee naar één; compacte labels en streaktellers mogen afbreken.
Geen horizontale kaartstrip, externe media/font, animatie of nieuwe dependency.

## Uitgevoerde tests

Vanuit de productroot:

```powershell
node --require ./_offline/phase6e_server_v1/parallel_nutrition_v1/offline_guard.cjs --test --test-timeout=15000 _offline/phase6e_server_v1/reward_cabinet_ui.test.cjs
```

**60/60 PASS; 0 failures/cancelled/skips; exit 0.** Definitieve gerapporteerde
Node-duur: 453.1561 ms. De eerdere 49- en 51-testsselecties worden niet opgeteld.

Minimale correctie na Main-browserreview: compacte samenvatting, losse compacte
renderer en volledige huidige/langste-reeks tonen nu `1 dag`, `1 day`, `1 Tag`.
Bij 0 en 2 blijft het meervoud `dagen`, `days`, `Tage`. Negen nieuwe tests controleren
de drie numerieke waarden in NL/EN/DE voor beide tellers in alle weergaven, met
ongewijzigde ledgerinput. Alleen JS, test en dit rapport zijn hiervoor aangepast;
CSS, callbacks, telregels en overige bestanden blijven ongewijzigd.

De tests gebruiken DOM-doubles en de echte nieuwe `rewards_ledger.cjs`-reducer met
uitsluitend expliciete synthetische testtijden/bronnen. Gecontroleerd: alle 11
drempels; locked/earned/source-changed; actuele gecorrigeerde teller; ontbrekende
bronbeschikbaarheid; nul versus null; bron-dag/zone; neutrale onderbroken reeks;
vier expliciete zones; dubbele/afgewezen/onzekere configuratie; readback na verloren
antwoord; oudere evaluatie; verkeerde actor en contextwissels tijdens read/configure;
destroy/remount; privévelden; UMD; focus en CSS-bronvoorwaarden. De bestaande netwerkguard
blokkeert transport-/listenerpogingen. Geen server, echte accountflow, PG/Auth of
browser gestart door deze levering.

Dit eigen testbewijs is geen gerenderde mobiele/desktop-/zoom-/screenreader-acceptatie.
Main rapporteerde vóór de enkelvoudcorrectie 504 browserchecks PASS over 12 combinaties.
De screenshotreview vond de tekst `1 dagen`; dit rapport claimt geen eigen browserrun.
Main voert de finale r2-hercontrole uit en bindt die aan de gecorrigeerde compositie. De
synthetische ledger en process-memory sidecar bewijzen geen duurzame opslag,
echte producerautoriteit of backendtoelating. Geen productie- of releaseclaim.

## Source freeze voor Main

Definitieve bestanden; geen codewijzigingen na dit freeze-signaal zonder melding:

| Bestand | SHA256 |
|---|---|
| `reward_cabinet_ui.js` | `381c0e7070359576f40b012aaf9e303bf271ab2dc716c8098a4e6210fc6353df` |
| `reward_cabinet_ui.css` | `68ac5de9f8a7fdfa156a72d90a014fff32aef2d528d1b381d59782937211ea59` |
| `reward_cabinet_ui.test.cjs` | `ad380984d9b2345e814bc527668cea33a3da5afdce24383fe7573de592f7c8ac` |

Gelezen ledgerdependency tijdens afsluiting:
`rewards_ledger.cjs` SHA256
`7737db118418dfbb3e7a3248d0ae02eb03732c1b3bca6c1898c77ebf7a668514`.
Dit is een bronmomentopname, geen freezeclaim namens de ledgeragent.

Geen commit/push/main/Pages/hosted/PG/Auth/CI/migratie, publieke runtime-/frozen
wijziging, nieuwe agent, echte gegevens/account, kostenactie of trial uitgevoerd.
