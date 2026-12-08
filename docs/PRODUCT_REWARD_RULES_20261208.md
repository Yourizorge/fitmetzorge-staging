# Geaccepteerde rewardregels — synthetische ledger

8 december 2026. De owner accepteerde onderstaande concrete drempels, correctie-
en historiegedrag, dagelijkse app-openingstreak en trofeeënkast. Dit vervangt de
eerdere status waarin alleen de algemene rewardrichting was geaccepteerd.
Geen rechten, betaling, trial, medisch/fysiek advies of echte backendtoelating.

| Categorie/API-code | Telt unieke bronnen | Badge-ID's |
|---|---|---|
| `meals` | maaltijdregistraties | `meals:1`, `meals:10`, `meals:50` |
| `own_workouts` | eigen trainingsschema's | `own_workouts:1`, `own_workouts:5` |
| `workouts` | afgeronde trainingssessies | `workouts:1`, `workouts:10`, `workouts:25` |
| `checkins` | check-inregistraties | `checkins:1`, `checkins:7`, `checkins:30` |

Exact **11** posities. Geen aparte streakbadge of andere drempels toegevoegd.

## Callable API

Nieuw: `_offline/phase6e_server_v1/rewards_ledger.cjs` en gelijknamige testmodule.
Alle transitions zijn pure functies en retourneren uitsluitend de state:

```js
const L = require('./rewards_ledger.cjs');
let state = L.initial({actor: 'synthetic-member-a', zone: null});
state = L.record(state, {
  actor: 'synthetic-member-a', category: 'checkins',
  id: actualStoredSourceId, revision: actualStoredRevision,
  valid: true, at: actualSourceRevisionTimestamp
}, explicitServerNow);
state = L.chooseZone(state, {actor: 'synthetic-member-a', zone: 'Europe/Amsterdam'}, explicitServerNow);
state = L.open(state, {actor: 'synthetic-member-a', requestId: originalOpeningRequestId}, explicitServerNow);
const projection = L.view(state, explicitServerNow);
```

Geen bron maken voor een niet-opgeslagen set, UI-voorstel, mislukte actie of een
niet-beschikbare maaltijd-/schemafunctie. De caller levert alleen exact eigen,
bevestigde opslagbronnen. Onbeschikbare categorieën blijven op nul **waargenomen
bronnen**; dat is geen bewijs dat een echte account geen gegevens heeft.
De reducer leest geen Store, netwerk, klok of browserzone en verifieert geen Auth.

Actor moet exact passen. IDs zijn niet-lege opaque metadata (maximaal 128 tekens),
geen token of gegevensinhoud. Eventschema is exact; revisie positief integer,
`valid` echt boolean, `at` een expliciete integer UTC-timestamp en niet na `now`.
Hogere revisies mogen gaten bevatten; `at` mag niet teruglopen voor dezelfde bron.
Zelfde revisie met gewijzigde validiteit/tijd is conflict; oudere revisie is stale.
Exact replay telt niets bij, maar bewaart een latere geaccepteerde `now` in
`lastNow`. Bij gelijke klok blijft dezelfde objectidentity behouden. ID is stabiel binnen
de categorie; een edit is geen nieuw ID. Een onbekende bron kan niet als deletion
worden ingevoerd. Voor een bekende bron betekent hogere revisie met `valid:false`
een verwijdering/ongeldigverklaring; herstel met hogere revisie is mogelijk.

Actuele telling gebruikt de laatste geldige revisie per categorie/ID. Bij het
eenmalig behalen bewaart de ledger `earnedAt` (waargenomen server-now) en de
geldige bron-ID's/revisies die de drempel droegen. Edits/verwijderingen van deze
bewijsbronnen geven `earned_source_changed`, ook wanneer de huidige telling
later weer voldoende is. Verdiende historie wordt niet geschrapt of opnieuw
uitgegeven. Wijzigingen aan andere bronnen annoteren die oude badge niet.

## Exacte view voor Main

```text
{
  synthetic_only:true, actor, zone, evaluated_at,
  counts:{meals, own_workouts, workouts, checkins},
  badges:[{id, category, threshold, currentProgress, earned,
    status, earnedAt, sourceChanged, currentlySatisfied}],
  earnedHistory:[{id, category, threshold, earnedAt,
    sources:[{id,revision}], sourceChanged}],
  streak:{status,current,best,days:[{date,at,requestId}],
    history:[{start,end,length}]},
  external_actions_allowed:false
}
```

`badges` bevat altijd de 11 vaste posities. Status is `locked`, `earned` of
`earned_source_changed`; een locked positie heeft `earnedAt:null`.
`currentProgress` is het actuele categorietotaal, niet op de drempel afgekapt.
Main kan nieuwe uitgifte bepalen met het verschil van earned ID's vóór/na de
oorspronkelijke actie. Een bestaande earned ID is nooit een nieuwe award.

## Expliciete zone en kalenderdagen

`initial` vereist het veld `zone`, maar accepteert null. Badges werken dan gewoon.
`open` valideert actor/input/klok en bewaart alleen de klokwatermark: geen request,
dag of guessed zone wordt geboekt. `view.streak` geeft `zone_missing`, current/best
null en lege dagen/historie. Een latere zonekeuze vult eerdere bezoeken niet in.

`chooseZone` kiest één keer expliciet een geldige IANA-zone. Intl canonicaliseert
aliases bij de keuze (`Etc/UTC` wordt `UTC`). Dezelfde canonieke zone is inhoudelijk
een no-op maar bewaart wel een latere klokwatermark;
een andere zone wordt geweigerd. Geen reset/rebaseline/migratiepad toegevoegd.
De caller mag hiervoor een expliciete synthetische voorkeur gebruiken, nooit de
automatische browserzone. Tijdzones en kalenderinterpretatie zijn runtime-Intl/
tzdata-afhankelijk; hier lokaal getest, niet universeel serverbewezen.

Openingen krijgen hun datum uitsluitend uit de vaste zone en expliciete server-
now; het request accepteert geen datum/tijd/zone. Unieke request-ID's blijven
bewaard, ook als zij dezelfde dag betreffen. Replay op een latere dag maakt geen
nieuwe opening. Dagen bevatten de eerste opening per lokale kalenderdag.
Opeenvolging gebruikt ISO-kalenderdagordinals, niet UTC-afstanden van 24 uur.
Vandaag of gisteren als laatste bezochte dag houdt current actueel; na een
volledig overgeslagen dag wordt current nul. Een volgend bezoek start een nieuwe
reeks; best en alle eerdere reeksen blijven. Geen medische/gedragswaardering.

Alle timestamps zijn veilige integers in het bestaande synthetische bereik
2000–2100. Ontbrekende/null/fractionele klok en tijd vóór de laatst geaccepteerde
transition worden geweigerd. Ook geaccepteerde `record`-/`open`-replays, dezelfde
zonekeuze en `open` zonder zone verhogen `lastNow` als `now` later is. Zij voegen
geen bron, badge, request of streakdag toe. Main moet dus ook bij deze no-ops de
geretourneerde state bewaren. De oude inputstate blijft immutable; callers mogen
geen oudere branch adopteren. Afgewezen invoer verandert niets. Pure `view` is
alleen een projectie en wijzigt geen state/watermark; de caller moet zijn eigen
serverklok betrouwbaar leveren.
De reducer kan niet vaststellen of de caller over `now` liegt.

## Geheugen en integratiegrens

States en views zijn diep immutable. Alleen states uit deze module-instance
worden geaccepteerd; JSON-import of zelf gewijzigde state is `state_unbound`.
Main bewaart state rechtstreeks in de synthetische servermemory en serialiseert
alleen `view`. Dit is bescherming tegen toevallige ongecontroleerde state-adoptie,
geen issuerhandtekening. Een serverrestart/import/concurrente duurzame opslag is
niet opgelost. Pure branches kunnen afzonderlijk worden doorgerekend; Main moet
de juiste actuele state selecteren en atomair vervangen.

Technische capaciteit is 10.000 gezamenlijke bronrevisies/openingrequests; vol
betekent failclosed, geen stille eviction of historieopruiming. Dit is geen
retentiebeleid. Geen geselecteerde integratiestappen of full21 geactiveerd.

## Badgepopup

De afzonderlijke `reward_feedback.js` heeft aanvullend `notifyBadge(receipt)`.
Exacte velden: bestaande actor/workspace/session/epoch/source/version-binding,
`receiptId`, `requestId`, `badgeId`, `outcome:'confirmed'`, `readback:'matched'`.
Geen `action` of vrije titel. Alleen bovenstaande 11 ID's; vaste NL/EN/DE-titels
en `Nieuwe badge!` / `New badge!` / `Neues Abzeichen!`.

Main gebruikt dit uitsluitend wanneer de servermemory-sidecar voor de originele
request een werkelijk nieuw earned ID teruggeeft, na passende readback. Voor die
request wordt **óf** `notify` **óf** `notifyBadge` aangeroepen: dezelfde dedupekeys
weigeren een tweede conflicterende melding. De popup controleert niet zelfstandig
of de server de badge terecht verdiend verklaart. Quiet blijft gelden.

Badgekaart: `data-reward-kind="badge"`, `data-reward-badge="workouts:1"` (etc.).
Gewone feedback, dismiss, quiet en contextverlies wissen beide attributen.

## Verificatie en codefreeze

```powershell
node --test _offline/phase6e_server_v1/rewards_ledger.test.cjs _offline/phase6e_server_v1/reward_feedback.test.cjs
```

Vóór de onderstaande P2-correctie: **56/56 PASS**, 0 skips, 433,2956 ms: 23 ledger- en 33
popup-tests. Eerdere ledger-only selectie 23/23, 211,2957 ms blijft een afzonderlijk
checkpoint, niet optellen. Geen browser-, PG/Auth-, CI- of netwerkuitvoering.
Tests omvatten alle drempels, edits/replay/conflict/correctie/verwijdering,
historiebehoud, verkeerde actor/null/tijd, ontbrekende zone, first-choice,
DST 23/25 uur en herhaald uur, middernacht/schrikkeljaar, readonly snapshots,
exacte popup-ID's, talen, quiet en gedeelde dedupe/selectors.

P2-review Volta, daarna gecorrigeerd: opening A op 1 december, replay A met
`now` 3 december, daarna nieuwe B met `now` 2 december werd door de oude no-op
ten onrechte toegelaten. Alle geaccepteerde no-op-paden behouden nu de hogere
watermark zonder extra telling. Gerichte finale uitvoering:
`node --test _offline/phase6e_server_v1/rewards_ledger.test.cjs`:
**28/28 PASS**, 0 skips, 268,2525 ms. Inclusief exacte reproductie, record-/zone-
replay, ontbrekende zone en foutpaden met behoud van de oude inputstate.
Popupbronnen zijn hierbij niet gewijzigd of opnieuw getest; geen nieuwe
gecombineerde 61-testuitvoering claimen.

| Bron | SHA256 |
|---|---|
| `rewards_ledger.cjs` | `8f52dfa92985a9ef7ffa2dfc9db903215e1f2f49818d1ca8fa8950de4b1ab411` |
| `rewards_ledger.test.cjs` | `0131a4b98806d3463674b6927da45a80299752a17b8118a69af906113cdd9ce2` |
| `reward_feedback.js` | `38b6a991a081da3ae48186f7cf064bd87c02316b1099efb5083ad65f461cc3c7` |
| `reward_feedback.css` | `8477ef15b318a7453d8870ba86c9522b629776d4ae935360241d7853ee40583c` |
| `reward_feedback.test.cjs` | `1ef852579c70fe1851409540f20f02f7c6defd648a1a2ea5c3d3cadf6f560d50` |
