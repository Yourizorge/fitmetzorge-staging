# Nutrition discovery UI — 8 december 2026

Status: **component source frozen / local synthetic tests PASS**. Main integreert
in de bestaande kandidaat. Actuele echte backendtoelating blijft pending.

Werkboom: bestaande `closure-20261129/product`, branch `product-parallel-next`.
`AGENTS.md`, bestaande adapter, voedingspanel-/reviewfuncties en UMD-/testpatronen
gelezen. Uitsluitend deze vier nieuwe bestanden zijn eigendom van deze levering:

- `_offline/phase6e_server_v1/nutrition_discovery_ui.js`
- `_offline/phase6e_server_v1/nutrition_discovery_ui.css`
- `_offline/phase6e_server_v1/nutrition_discovery_ui.test.cjs`
- `docs/PRODUCT_NUTRITION_DISCOVERY_UI_20261208.md`

Geen adapter, frozen bron, gedeeld UI-/HTML-/serverbestand of runtime-asset gewijzigd.
Parallelle werkbestanden zijn behouden. Geen nieuwe demo, catalogus of dependency.

## Gedrag

UMD-component met zoeken, exacte barcode, recent en favorieten. Leest uitsluitend
Main-callbacks. Zoektekst en barcode hebben afzonderlijke behouden invoer; tabwissels
voeren voor recent/favorieten alleen een leesaanvraag uit. Zoeken/barcode versturen
pas na expliciete formulierverzending. Geen camera of externe lookup.

Resultaten tonen productnaam, product-ID/-versie en catalogus-ID/-versie. Kiezen
toont daarnaast de regel-ID/-versie. De gebruiker kiest expliciet een planregel uit
de aangeleverde destinations. Alleen die bron levert een bestaande gramwaarde;
een andere productkeuze verandert de ingetypte grammen niet. Een niet-passend
product/alternative kan niet worden voorbereid. De adapter beslist vervolgens
over portie, gehele-planregels en andere voedingsvoorwaarden.

Een resultaat kiezen wijzigt geen plan en roept `prepare` niet aan. De aparte knop
"Selectie controleren" vraagt een voorbereiding. Alleen de exact teruggelezen
`edit/nutrition_item`-request gaat naar Main voor de bestaande review. Geen `act`,
opslaan, bevestigen, apply, logging, favorite-mutatie of rewardactie in de component.

Ontbrekende bron, lege lijst, ongeldige/onbekende barcode, conflict, stale en
callbackfouten hebben NL/EN/DE-feedback. Fouten behouden query/barcode/grammen en
gekozen bestemming. Een actor-/werkruimte-/sessiewissel wist oude invoer en
resultaten; een bron-/versiewissel bij dezelfde eigenaar bewaart tekstinvoer maar
verwijdert oude resultaten en selectie. Geen selectie over een andere bron heen.

## Definitieve API voor Main

Browserglobal `FMZNutritionDiscoveryUI`; CommonJS export en AMD worden ondersteund.

```js
const component = FMZNutritionDiscoveryUI.create({
  document,
  host,                     // bestaand mount-element in het voedingspanel
  context: () => ({
    actor, workspace, session, version, binding, enabled,
    destinations: [{meal, item, name, grams, alternatives:[{id, version}]}]
  }),
  language: () => language,  // 0/1/2 of 'nl'/'en'/'de'; ook een vaste waarde mag
  read: async ({mode, query, limit, offset}) => adapterReadResult,
  prepare: async ({selection}) => adapterPrepareResult,
  onPrepared: request => { /* Main vult bestaand formulier en opent review */ }
});

component.destroy();
```

`context` moet steeds de actuele binding en actuele identiteit teruggeven.
`session` mag een niet-lege string of een niet-negatieve gehele generatie zijn.
`version` is de actuele niet-negatieve gehele kandidaatversie. `enabled:true` is
verplicht. Destinations zijn exact de bronrijen uit de nutrition-bind-response,
maximaal 64, met unieke `(meal,item)`-paren. Namen mogen NL/EN/DE-arrays of tekst zijn.
Geen bestemming wordt automatisch gekozen.

`read` ontvangt **exact** `{mode,query,limit:20,offset}`. Barcode staat als ongewijzigde
tekst in `query` bij `mode:'barcode'`; geen extra `barcode`-veld. Voor recent/favorites
is `query:''`. Main voegt zijn eigen serverbinding toe. Het resultaat is de volledige
adapter-readresponse: `{ok,binding,items,total,nextOffset,...}`. Elk resultaat behoudt
de bestaande adaptervelden voor product-, catalogus- en regelversie. Paginering volgt
uitsluitend expliciete `nextOffset`; geen verzonnen cursor of rij.

`prepare` ontvangt **exact**:

```js
{selection:{food, foodVersion, meal, item, grams}}
```

De callback moet de **volledige** prepareEdit-response teruggeven:

```js
{ok:true, binding, request:{action:'edit', data:{
  domain:'nutrition_item', value:{food,foodVersion,meal,item,grams}
}}}
```

Alleen `request` teruggeven is onvoldoende: de component moet `binding` controleren.
Na exact veld-/waardenvergelijking ontvangt `onPrepared` uitsluitend de bovenstaande
`request`. Object-keyvolgorde is irrelevant; extra of ontbrekende requestvelden,
andere actie, productversie, portie of bestemming worden geweigerd. `onPrepared`
mag synchroon of async zijn; een fout geeft feedback met behouden invoer.

Main controleert opnieuw de actuele view, sessie, busy/uncertain-state en andere
onbewaarde velden voordat het bestaande formulier wordt gevuld en
`openNutritionPlanReview(form,'nutrition_item',button)` wordt geopend. De component
maakt geen opslag- of succesvolle-applyclaim. Zij schrijft niets in Main-formulieren.

## Lifecycle en toegang

Voor elke handeling en na iedere async-read/prepare wordt de context opnieuw
gelezen. Verandering in actor, workspace, session, version, binding, enabled of
destinations maakt het antwoord ongeldig. Afzonderlijke requestgeneraties verwerpen
oudere reads en voorbereidingen na gewijzigde invoer, tab of selectie. Resultbinding
moet exact gelijk zijn aan de vastgelegde binding. Na destroy gebeurt geen handoff.

Main moet `destroy()` aanroepen vóór paneel-, actor-/sessie- of taalwissels en
opnieuw mounten. De component pollt de context niet; dit lifecyclecontract zorgt
ook voor onmiddellijke verwijdering van reeds zichtbare oude gegevens bij logout.
Mounten op dezelfde host vernietigt automatisch de vorige component. Destroy is
idempotent, verwijdert alleen de eigen nodes/listeners en laat hostinhoud intact.

De bekeken Main-compositie in `product_extensions_ui.js` gebruikt de afgesproken
`create`, callbackvormen en destroy-controller. Die gedeelde code is niet door deze
levering aangepast of als eigen testbewijs geclaimd.

## Toegankelijkheid en vormgeving

Tabs hebben ARIA-selectie/relaties, één tabstop en pijltjestoetsen, Home/End en
focusverplaatsing. Formulieren ondersteunen native toetsenbordverzending.
Statusmeldingen zijn polite live regions; de component toont busy-status.
Paginering houdt toetsenbordfocus bij resultaten. Labels omringen hun invoerveld.
Alle bron-/resultaattekst wordt met `textContent` geschreven, nooit als HTML.

CSS blijft onder `.nutrition-discovery`, gebruikt bestaande thema-variabelen en
heeft een 480px-layout, flexibele kolommen, tekstafbreking, 44px-bediening,
zichtbare focus en forced-colors-ondersteuning. Geen externe media/font, animatie,
nieuwe kleurmodus of themaopslag. Taalwijzigingen vragen een Main-remount; themakleuren
volgen de geërfde CSS-variabelen zonder remount.

## Eigen lokale verificatie

Vanuit de productroot:

```powershell
node --require ./_offline/phase6e_server_v1/parallel_nutrition_v1/offline_guard.cjs --test --test-timeout=15000 _offline/phase6e_server_v1/nutrition_discovery_ui.test.cjs
```

**51/51 PASS**, 0 failures/cancelled/skips, exit 0, gerapporteerde Node-duur
6554.7136 ms. De eerdere 46-testsselectie is niet bij dit resultaat opgeteld.

De suite gebruikt interactieve DOM-doubles en de echte bestaande pure adapter met
zijn bestaande synthetische fixtures. Zij controleert alle vier tabs, NL/EN/DE,
exacte callbackvormen, barcode-tekstbehoud, invoerbehoud, compatible destination,
ontbrekende/ongeldige grammen, bronversies, verkeerde resultbinding/payload,
actor/workspace/session/version/destination-wissels tijdens read/prepare, oudere
afwijzingen, dubbele prepare, paginering, toetsenbordevents, destroy/remount,
onbetrouwbare tekst, immutable bronnen en UMD exports. De bestaande netwerkguard
blokkeert transport-/listenerpogingen. Geen server, HTTP-, Auth- of PG-stack gestart.

Aanvullende bestaande reviewregressie, ongewijzigde suite:

```powershell
node --require ./_offline/phase6e_server_v1/parallel_nutrition_v1/offline_guard.cjs --test --test-timeout=15000 --test-reporter=dot _offline/phase6e_server_v1/nutrition_plan_review.test.cjs
```

**Exit 0**, 92 succesvolle dot-resultaten. Dit is een afzonderlijke regressierun,
geen samengevoegde browser-/backendtoelating.

## Main-gerapporteerde browsercontrole en grenzen

Main meldde in deze chat: daadwerkelijke browsercyclus search → select potato →
bestaande review → cancel met invoerbehoud → expliciete edit PASS; ook failed read
met behouden query PASS. Dit is Main-gerapporteerd integratiebewijs, geen eigen
browserrun van deze componentlevering. De volledige integratie is nog in uitvoering.

Eigen tests gebruiken DOM-doubles en CSS-broncontroles; zij bewijzen geen gerenderde
mobiele layout, thema-contrast, zoom of screenreaderwerking. Main verzorgt de
resterende gezamenlijke browser-/visuele matrix en bindt die aan de finale compositie.
Geen echt backend-/rechten-/persistentiebewijs en geen nieuwe trialautorisatie.
De brede rewardrichting introduceert hier geen streak-, correctie- of drempelbeleid.

## Source freeze

Na onderstaand freeze-signaal geen codewijzigingen zonder voorafgaande melding aan
Main. SHA256 van de finale componentbronnen:

| Bestand | SHA256 |
|---|---|
| `nutrition_discovery_ui.js` | `30b48789e40c231ea43551f97e7cd466759e6981ac7b8fcd3496a1b79bb99d54` |
| `nutrition_discovery_ui.css` | `eb6be6f81cd2f2d5ce284460238c41808ecb86a797c1273e9045c7d09ac5f8b9` |
| `nutrition_discovery_ui.test.cjs` | `57310252a710b4dcb7eda7befa6299f92ac5cdaa12cd55525dd9da31abb029f2` |

Geen commit/push/main/Pages/hosted/PG/Auth/CI/migratie, runtime-/frozen wijziging,
echte gegevens/account, nieuwe agent, dependency of kostenactie uitgevoerd.
