# Trainerdetails: optionele alleen-lezen component

8 december 2026. **Component gereed; 65/65 nieuwe pure tests PASS; gecombineerde
selectie 122/122 PASS.** Main integreert. Geen backendadmission of nieuwe trial.

Gelezen: `AGENTS.md`, bestaande `parallel_trainer_v1/projection.cjs` en echte
cohesion-fixture-uitvoer, `account_center.js`, `restore_ui.js` en `ui.css`.
Werkboom uitsluitend
`C:/Users/Fitme/.codex/visualizations/2026/09/04/01a06c9a-4691-7720-b276-562e17d82ef7/closure-20261129/product`,
branch `product-parallel-next`; HEAD bij verificatie `c08fe0a`.
De beperktere huidige opdracht gaat vóór algemene stagingautonomie in AGENTS.

## Component-API voor Main

Module: `_offline/phase6e_server_v1/trainer_detail_ui.js`.
UMD-global `FMZTrainerDetailUI`; CommonJS export voor pure lokale tests.
Styles: `_offline/phase6e_server_v1/trainer_detail_ui.css`.

```js
const detail = FMZTrainerDetailUI.create({
  document,
  host, // leeg, uitsluitend voor deze component bestemd DOM-element
  context: () => ({actor, workspace, session, version}),
  read: async () => projectedResult,
  language: () => 0 // 0 NL, 1 EN, 2 DE
});
// Main roept dit aan VÓÓR vervanging van paneel, cliënt of sessie:
detail.destroy();
```

`read()` krijgt geen argumenten/rolpayload. Main bindt de gelezen projectie aan
het exacte account en gekoppelde lid. `context` is een UI-correlatiebinding,
geen autorisatie. `session` is een ondoorzichtige sessie-/generatie-ID (string of
niet-negatief veilig geheel getal), geen credential; de waarde wordt nooit getoond.
Actor, werkruimte en versie zijn die van de actieve view.

De component begint gesloten, zonder read. `open()` en `refresh()` leveren een
Promise<boolean>; true betekent uitsluitend dat een passende `available`- of
`empty`-projectie is weergegeven. `close()` wist details en invalideert responses.
`sync()` wist verouderde details bij gewijzigde context en ververst anders alleen
de presentatie/taal; geen automatische read. `invalidate(reason)` wist direct en
toont een vaste melding voor `revoked`, `expired`, `changed` of `unavailable`.
`destroy()` wist inhoud, verwijdert listeners en maakt alle lopende responses
ongeldig. Main blijft verantwoordelijk voor tijdige context-/intrekkingsmeldingen.

Voor pure rendering: `render(projectedResult, {context, language:0, id})` levert
HTML zonder side effects. `id` is optioneel en uitsluitend voor lokale ARIA-binding.
Gebruik de controller voor interactie en async-correlatie.

De bestaande projectie levert geen `expires` en maakt geen onderscheid tussen
ingetrokken en verlopen relatie/toestemming. Daarom toont de UI bij die redenen
een gecombineerde melding en verzint zij geen eindtijd. Alleen een expliciete
hostmelding via `invalidate('revoked'|'expired')` krijgt die specifieke tekst.

## Gedrag en gegevensgrens

De component is een optionele sectie bij de huidige cliënt, geen tweede finder,
filter, conceptfunctie, inboxprioritering of voorstelservice. Main plaatst een
dedicated `host` in het bestaande Trainerpaneel en laadt JS/CSS zelf. Er zijn geen
wijzigingen aan gedeelde UI, assetinventarissen, serverroutes of runtime-assets.

De read wordt uitsluitend na openen of expliciet opnieuw lezen uitgevoerd.
Gelijktijdige reads voor dezelfde context delen één Promise. Iedere vervanging,
sluiting, invalidatie en destroy verhoogt de lokale generatie; oude resultaten en
oude fouten kunnen een nieuw paneel niet overschrijven. Zowel vóór het aanroepen
van `read()` als na het wachten worden actor, werkruimte, sessie en versie opnieuw
vergeleken. Bij refresh verdwijnen de eerdere feiten meteen; fouten behouden geen
oude cliëntgegevens. `destroy()` vóór de ingeplande read voorkomt ook die aanroep.
Een reeds gestarte hostread wordt niet technisch geannuleerd, maar zijn antwoord
wordt genegeerd. Er is geen polling, automatische retry, fetch, storage of timer.

De projectie bevat geen actor-/sessieveld. Main moet dus zelf zorgen dat de
argumentloze `read()` uitsluitend de exacte actuele account-/lidbron teruggeeft;
de UI kan dat niet reconstrueren uit browserrollen. Zij controleert alleen de
response-werkruimte/-versie en interne bronrefconsistentie naast haar vastgelegde
context. Digestvergelijking is geen herberekening, handtekening of serverbewijs.

Alleen bekende gestructureerde velden worden weergegeven: plan-/basisversie,
voorsteltype, bestaande bevestigingsbits, cadence en geplande load/reps/RIR/RPE.
Bronnen staan in native `<details>` met werkruimte-/versie-/inhoudsrefs,
relatie-/consentrefs en exacte paden per feit. Arrayposities worden expliciet
**oefeningspositie/setpositie** genoemd: de projectie bevat geen afzonderlijk
setnummer waarmee die positie mag worden vereenzelvigd. Geen echte registraties,
trend- of gezondheidsconclusie wordt toegevoegd.

De browsermodule gebruikt geen Node-imports en ondersteunt global, AMD en
CommonJS. `projection.lines` en onbekende extra velden worden nooit gekopieerd;
lokale NL/EN/DE-teksten worden opgebouwd uit getypeerde feiten. Bekende velden met
onverwachte vrije tekst, onjuiste pointers, dubbele/onvolledige feiten, gemengde
bronrefs of een vermeende server-PASS maken de weergave onbruikbaar zonder data.
Alle dynamische weergegeven waarden worden HTML-geëscapet. Nul, null en false
blijven onderscheiden; geen eenhedenconversie of nieuwe inhoudelijke drempelregel.

Beschikbare meldingen: lezen, geen voorstel, relatie/toestemming niet beschikbaar
of ingetrokken/verlopen, gewijzigde bron/sessie, ongeldig antwoord en leesfout.
Main kan daarnaast een bevestigde intrekking of verlopen geldigheid melden.
Een onbekende fout toont vaste tekst zonder exception-/privateveldinhoud.
Iedere toestand draagt expliciet het synthetische, alleen-lezen label met
ontbrekend serverbewijs. Er is geen goedkeuren/toepassen-/contact-/consentactie.

Toetsenbord: native buttons en disclosure-summaries, zichtbare focus, headingfocus
bij openen, Escape sluit en geeft focus terug aan openen; async voltooiing verplaatst
geen focus vanuit andere formulieren. Geen focus trap of positieve tabindex.
`role=status`, `aria-live=polite`, `aria-atomic`, `aria-busy`, unieke ARIA-IDs en
open/dichtstatus zijn aanwezig. Main vernietigt de component bij paneel-/context-
vervanging zoals afgesproken; native disclosure-openstand wordt niet opgeslagen.

CSS blijft onder `.fmz-trainer-detail`, gebruikt de bestaande light/dark-tokens,
wrapt lange refs, heeft native controls van minimaal 44px en grids die bij kleine
breedte tot één kolom kunnen krimpen. Geen animatie, pop-up of reward/streakbeleid
in dit trainerincrement. De ruimere beloningsrichting is geen exacte policybron
en is niet als trainerfunctie geïmplementeerd.

## Verificatie en bestanden

Uitsluitend deze vier bestanden zijn door deze taak toegevoegd:

| Bestand | Functie |
|---|---|
| `_offline/phase6e_server_v1/trainer_detail_ui.js` | UMD-renderer, minimalisering/formatcontrole, context-/responsecontroller |
| `_offline/phase6e_server_v1/trainer_detail_ui.css` | Afgeschermde responsive styling met bestaande thematokens |
| `_offline/phase6e_server_v1/trainer_detail_ui.test.cjs` | Pure rendering-, adversariële invoer-, lifecycle-, focus- en UMD-tests |
| `docs/PRODUCT_TRAINER_DETAIL_UI_20261208.md` | API, resultaten en integratiegrenzen |

Uitgevoerd met Node `v24.19.0`, vanuit de genoemde werkboom:

```powershell
node --test _offline/phase6e_server_v1/trainer_detail_ui.test.cjs
node --test --test-concurrency=2 _offline/phase6e_server_v1/trainer_detail_ui.test.cjs _offline/phase6e_server_v1/parallel_trainer_v1/projection.test.cjs _offline/phase6e_server_v1/cohesion_route_a.test.cjs
node --check _offline/phase6e_server_v1/trainer_detail_ui.js
```

| Selectie | Resultaat |
|---|---|
| Nieuwe componenttests | **65 PASS, 0 FAIL, 0 SKIP**, 394.054 ms |
| Component + bestaande projectie + bestaande Route A | **122 PASS, 0 FAIL, 0 SKIP**, 1564.9043 ms |
| JavaScript syntaxcheck | PASS |

Selecties overlappen; niet optellen. Originele testuitvoer staat in de lokale
taaktoolresultaten; geen extra resultaatbestanden buiten eigendom geschreven.
De tests gebruiken echte bestaande synthetische projectie-uitvoer en eenvoudige
DOM/event/focus-doubles. Ze bewijzen nul reads vóór openen, nul rolpayload,
stale-responseonderdrukking voor alle vier contextvelden, close/reopen-races,
destroy met hergebruikte host, oude rejects, intrekking, fouten, veilige weergave,
bronconsistentie, null/0/false, NL/EN/DE en browser-global/AMD/CommonJS-laden.
CSS-controles zijn structureel, geen gemeten contrast-/viewport-/layouttest.

Na de runs gelezen SHA-256 van de werkende bestanden (geen atomaire voor/na-claim
voor de hele parallel gewijzigde werkboom):

| Bron | SHA-256 |
|---|---|
| `trainer_detail_ui.js` | `97BEA24D4F63ED2B8C535256D7F9B98C8965A9CD23768CE1D66F77212B49265F` |
| `trainer_detail_ui.css` | `B8D348A4FED51A426C8C7E2433374A928AACD99DA15A57F6E1ACC92F1547A4D4` |
| `trainer_detail_ui.test.cjs` | `3A8D379B10E60DFD8E2692B24C7E7BD3D832BBC6146C8C869564A1EB3B2AF298` |
| Gelezen `parallel_trainer_v1/projection.cjs` | `670FDEC4FCF9D5AEE759EF739B27E98A6143B1D5EF7FED3F806F978CC032050B` |

## Grenzen voor Main

Nog te doen door Main: dedicated host plaatsen, module/style inventariseren,
read-callback exact aan de huidige cliënt en serveraccount koppelen, destroy vóór
context-/paneelvervanging, plus echte browsercontrole voor toetsenbord,
screenreader, NL/EN/DE, licht/donker, 320px en zoom. Exacte expiry ontbreekt in het
huidige projectieresultaat: geen automatische tijdsafhandeling claimen; Main moet
bevestigde expiry/revocation tijdig doorgeven of opnieuw lezen. Achteraf verstrijken
of intrekken wordt niet autonoom waargenomen door een reeds weergegeven resultaat.

Geen commit/push, main/Pages, hosted, PG/Auth, CI, migratie, provider, kosten,
nieuwe dependency, agent of nieuwe trial door deze taak. Frozen bronnen zijn
alleen gelezen. Andere zichtbare parallelle edits behoren niet tot deze taak.
De echte backendadmission blijft pending; deze tests leveren geen echte toegang,
duurzaamheid, medische/privacyvalidatie of owneracceptatie op.
