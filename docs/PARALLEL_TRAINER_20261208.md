# Parallel trainer: brongebonden voorsteldetails

8 december 2026. **Kleine implementatie gereed; 52/52 gerichte synthetische tests PASS.**
De bredere behoudselectie is **116/117**, met één aangetoonde bestaande inventaristestfout.
Main integreert. Geen appintegratie, browsercontrole, echte autorisatie of servervrijgave
door dit pakket. Alle uitvoer bevat `synthetic_only:true`, `read_only:true` en
`server_proof:"pending"`.

Werkboom: `C:/Users/Fitme/.codex/visualizations/2026/09/04/01a06c9a-4691-7720-b276-562e17d82ef7/closure-20261129/product`.
Branch `product-parallel-next`; gelezen HEAD `66d61210371ec74205d3aaafc9e286f8f55dc46b`.
Eigendom uitsluitend `_offline/phase6e_server_v1/parallel_trainer_v1/` en dit document.
Geen bestaande bestanden gewijzigd, commits/push, netwerk, browser, PG/Auth, hosted
uitvoering of nieuwe agents. Andere parallelle wijzigingen in de werkboom zijn niet
van dit pakket en zijn niet teruggeschreven.

## Contractkeuze en ontbrekende functie

De dossier-/Copilotambitie in `MASTER_BUILD_PLAN.md:1177–1214` is geen reeds
toegestane trainer-readset. De concrete grenzen zijn:

| Gelezen bron | Gevolg voor deze implementatie |
|---|---|
| `AGENTS.md`, met de beperktere huidige opdracht | Alleen de genoemde werkboom/paden; Main integreert; geen publicatie |
| `PHASE6E0_OWNER_DECISIONS.md:19`, D6 | Geen nieuwe automatische trainerdeling; samenvattingstoestemming is geen toestemming voor veiligheidsgegevens |
| `PHASE6E5_CONTRACTS.md:21–33,54–56` | Aanwezige registraties zijn geen geautoriseerde AI-readset; hashes zijn inhoudsidentiteit, geen authentieke trainerattestatie |
| `PHASE6E20_STATUS_AND_CONTRACT.md:24–54`, gelezen met `PHASE6E20_FREEZE_RECEIPT.md:1–27` | Geaccepteerd uitsluitend offline/synthetisch; Route A behoudt fysieke trainerbron, geen nieuwe voedingsrechten; lidbevestiging, trainergoedkeuring en toepassing blijven apart |
| `MASTER_BUILD_PLAN.md:764,1168–1174` | Actuele relatie plus passende toestemming; directe intrekking en trainerscheiding |
| `MASTERPLAN_REMAINING_EXECUTABLE_20261203.md:174` | Dossier/Copilot vraagt nog echte projectie-/isolatiebewijzen en afzonderlijke scope |
| `_offline/phase6e_server_v1/store.py:109–136` en `meal_moment_preview.cjs:73–77` | Bestaande minimale trainerprojectie: actieve training, voorsteltraining/cadence, basisversie en bevestigingsbits; geen ledenfeiten/registraties/intake/outbox |

Daarom wordt de uitdrukkelijk toegestane **smalle terugval naar bestaande
voorsteldetails** uitgevoerd. Geen dossier met registraties, analyse van achterstand,
risicoprioriteit, trends, medische signalen of nieuwe AI-inbox.

De reeds aanwezige finder/filter/openfunctie (`account_center.js:116–177`),
verbindingsstatus en concept-/conflictherstel (`draft_review.js`) zijn behouden.
`ui.js:146–151,205` toont al geplande sets en goedkeuringen. De ontbrekende kleine
functie is een afzonderlijk leesresultaat met **per feit een exact bronpad en
versie-/inhoudsbinding**, gecontroleerd tegen een onafhankelijk aangeleverde actuele
relatie/toestemmings-/broncontext. Er wordt geen tweede voorstel-editor gebouwd.

## Implementatie en aanroepcontract

Alle hieronder genoemde modulepaden beginnen met
`_offline/phase6e_server_v1/parallel_trainer_v1/`.

- `projection.cjs`: pure CommonJS-module, `project(snapshot,current,locale)`;
  hergebruikt `domain.cjs::hash` en `account_center.js::clientStage` plus bestaande
  faseteksten. Geen I/O, kloklezing, cache, storage, mutaties of acties.
- `fixtures.cjs`: expliciete synthetische context rond de bestaande gedeelde
  `meal_moment_preview.cjs::createModel('cohesion')`-views. Importeren start geen
  HTTP-server. Alleen fixtureconstructie; geen integratie-autorisatieadapter.
- `projection.test.cjs`: 52 gerichte positieve, negatieve en ketentests.

`snapshot` bevat `synthetic_only:true`, een synthetisch lid-ID, `relation` en
`consent` als `{id,version}`, en de bestaande minimale trainer-`view`.

`current` is een **afzonderlijke vertrouwde synthetische invoer** met
`synthetic_only:true`, `server_proof:'pending'`, geïnjecteerd `evaluated_at`,
`actor`, `member`, `workspace`, plus:

| Deelbron | Vereiste inhoud |
|---|---|
| `relation` | Eigen `id/version`, `status:'active'`, dezelfde `trainer/member/workspace`, `valid_from/expires` |
| `consent` | Eigen `id/version`, `status:'granted'`, dezelfde identiteit en tijdsgrenzen, `scope:'existing_route_a_proposal_details'` |
| `source` | Dezelfde identiteit, actuele `revision`, `plan_version`, allowlist-`digest` en eigen tijdsgrenzen |

De scope-string benoemt alleen deze bestaande minimale projectie. Hij verleent
geen toestemming, maakt geen nieuwe grant en vervangt geen product-/privacybesluit.
Tijden zijn milliseconden; begin inclusief, einde exclusief. Er is geen verzonnen
maximale bronouderdom. De bron moet zelf passende geldigheidsgrenzen leveren.

`sourceDigest(snapshot)` gebruikt bestaande canonieke SHA-256 over uitsluitend de
allowlisted trainerinhoud, lidbinding en relatie-/consentrefs. De verwachte digest
moet **onafhankelijk van de te beoordelen snapshot** uit de actuele bron komen.
De fixture berekent hem eenmaal vóór negatieve tests hun snapshot wijzigen.
Dit patroon mag niet worden omgezet in vertrouwen in een browserpayload of
`role:'trainer'`. Een coherent vervalste vertrouwde context wordt offline niet
ontmaskerd. Echte serverauthenticiteit, atomaire capture en revocation blijven open.

Uitvoer: `available`, `empty` of `unavailable`, vaste reden, feiten, bronrefs en
deterministische NL/EN/DE-regels. Onbekende taal valt vast terug op NL. De bestaande
beoordelingsfase is weergave en verleent geen handelingsrecht. Een fout levert
geen feiten of bronrefs en geen eerder bewaarde fallback. Zonder voorstel resteert
alleen de actuele planversie; ontbrekende/ongeldige review is niet hetzelfde als
expliciet `null`.

Feiten omvatten basis-/planversie, bestaand voorsteltype, lid-/trainerbits,
voorgestelde check-infrequentie/tijd en bestaande geplande load/reps/RIR/RPE.
Elke waarde heeft `{workspace,revision,digest,pointer}`. `pointer` is een JSON Pointer
binnen `snapshot.view`; bijvoorbeeld
`/state/review/target/training/exercises/0/sets/0/load/value`.
`sources.active/proposal.digest` bindt de geminimaliseerde deelbron; dit zijn
**geen** private `state.sourceHash`, database-IDs of bewijs van bronuitvoering.
De oefenings-/setpositie blijft exact; vrije oefeningslabels worden niet gekopieerd.
Voorstellen met fysieke Route A-planwijzigingen vallen buiten deze slice.

Nul blijft nul; `null` blijft ontbrekend; `undefined`, niet-eindige waarden en
tekst worden niet naar nul omgezet. Deze waarden zijn **gepland**, nooit alsnog
als werkelijke registraties gepresenteerd. Geen medische of trainingsformule.
Private chat, medische context, media, notities, voeding, actual records, namen,
e-mail en overige vrije tekst komen niet in uitvoer of inhoudsdigest. Bronrefs
bevatten uitsluitend synthetische opaque werkruimte-/relatie-/consentidentiteit.

Main kan deze module later als afzonderlijke detailprojectie in de bestaande
voorstelroute aansluiten. Daarbij moeten actuele toegang en bron opnieuw worden
aangeleverd, account-/sessiewissels de weergave wissen en bron-/consentwijzigingen
oude details vervangen. Deze module bewaart zelf niets. Een eerder uitgegeven
object trekt zichzelf niet in: de integrerende host moet de actuele read opnieuw
uitvoeren en oude scherminhoud verwijderen. `fixtures.cjs` is daarvoor geen
autoriteitsbron. Bestaande confirm/approve/apply blijven volledig apart.

## Uitgevoerde verificatie

Node `v24.19.0`; alles puur lokaal, zonder listeners of externe diensten.
Vanuit de hierboven genoemde productwerkboom:

```powershell
node --test --test-reporter=tap _offline/phase6e_server_v1/parallel_trainer_v1/projection.test.cjs
node --test --test-concurrency=2 --test-reporter=tap _offline/phase6e_server_v1/parallel_trainer_v1/projection.test.cjs _offline/phase6e_server_v1/cohesion_route_a.test.cjs _offline/phase6e_server_v1/trainer_directory.test.cjs _offline/phase6e_server_v1/draft_review_ui.test.cjs _offline/phase6e_server_v1/domain.test.cjs
```

| Uitvoering | Uitkomst | Originele uitvoer in eigen modulemap |
|---|---|---|
| Gerichte definitieve projectiesuite | **52 PASS, 0 FAIL, 0 SKIP**, 1652.2175 ms | `projection-results.tap` |
| Projectie plus vier bestaande behoudsuites | **116 PASS, 1 FAIL, 0 SKIP**, 5649.9427 ms | `test-results.tap` |

Deze selecties overlappen; aantallen niet optellen. Nieuwe tests dekken verkeerde
trainer, browserrol zonder vertrouwde context, ingetrokken/verlopen/toekomstige
relatie en consent, scope/versiewissel, vermengde leden/werkruimtes/deelbronnen,
verouderde versie/digest/goedkeuring, null/0, privatevelden uitsluiten, injectie in
bekende velden, determinisme, immutabiliteit en taalpariteit. De ketentest gebruikt
de bestaande pure Route A-transities voor confirm/approve/afzonderlijk apply,
tijdvoorstel, herstelvoorstel en afwijzen; oude reads worden daarna geweigerd.

De ene behoudsfout staat in `trainer_directory.test.cjs:117–122`:
de inventarisassertie verwacht ieder script in `fixture.FILES`. Op het ongewijzigde
HEAD ontbreken daarin `training-coach-catalog.js`, `training-intake-data.js`,
`training-rules-catalog.js` en `training-rules-model.js`; ze worden reeds apart
gekoppeld via `candidate_assets.cjs::mount`. De eerste assertie faalt op
`training-coach-catalog.js`. Dit is geen aangetoonde ontbrekende HTTP-route.
`baseline-inventory.json` herhaalt dezelfde inventarispredicaat op `git show HEAD`
en legt gelijke HEAD-/werkboom-blobhashes van test, preview, HTML en assetmodule vast.
Main moet de bestaande inventariscontrole met de mountlijst verenigen binnen zijn
eigen scope. Geen test afgezwakt, overgeslagen of buiten eigendom gecorrigeerd.

`evidence.json` bevat resultaten en na de runs vastgelegde bron-/receipthashes;
dat is geen atomaire voor/na-provenanceclaim of onafhankelijke serverattestatie.
Geen browser-, eigenaaracceptatie-, PG/Auth-, RLS- of hosted-PASS.

## Precieze toekomstige grenzen, niet geïmplementeerd

Dit zijn lokale contractlacunes/voorwaarden, geen onderzoek naar actuele
leveranciersregels of nieuwe juridische besluiten.

| Onderdeel | Vastgelegde richting en ontbrekende beslis-/bewijsbron |
|---|---|
| Wearables / Apple Health / Health Connect | `MASTER_BUILD_PLAN.md:770,1127–1134` en resterend register `:172`: provider/OS en eerste categorieën expliciet selecteren; afzonderlijke categorie-/doeltoestemming en intrekking, entitlement voor automatische sync, handmatige invoer behouden. Broncontract mist provider-record-ID/versie, eenheid, tijdvak/tijdzone, herkomst/kwaliteit, correctie/verwijdering en deterministische dedupe/conflictregels. Native/providerpermissies, veilige credentialroute, voorwaarden/licentie/kosten en daadwerkelijke connectorbewijzen zijn niet geleverd. Bestaande workspaceconsent dekt dit niet. |
| Running / Strava / Garmin / COROS / Fitbit | Masterplan `:770`: eerst gezaghebbende activiteit-/GPS-/importidentiteit, pause/resume, achtergrond-/batterij-/permissiongedrag en verloren verbinding; daarna gespecificeerde conflicten tussen handmatige en providerregistratie. Geen kilometers, trainingsbelasting of gezondheidsadvies afleiden uit deze trainerprojectie. |
| Progressfoto's, video, audio en fotoherkenning | Masterplan `:772,1119,1170`, register `:173`: apart upload-/opslagdoel, privéopslag en serverrechten/signed toegang, consent/intrekking en verwijderings-/retentieafhandeling. AI-fotoanalyse vraagt afzonderlijke opt-in; videotechniek een eigen veiligheids-/nauwkeurigheidstoets; voice/meal-photo een bevestiging plus vertrouwde bronresolutie. Provider, gegevensroute, verwerker/transfer, assetlicentie en kosten moeten eerst concreet zijn. Geen automatisch trainerdelen, diagnose of zekere vetpercentageclaim. |
| Sociale feed / delen / trainercommunicatie | Masterplan `:768`: eerste release heeft persoonlijke badges/streaks, geen publieke social feed; `:764` ook geen open trainermarktplaats. Een feed vraagt eerst een expliciet nieuw productbesluit. Voor later delen/berichten ontbreken afgebakende inhoud, ontvanger/doelgroep, opt-in per doel, intrekking, blokkeren/moderatie en retentie-/verwijderingsgedrag; externe media-/berichtleverancier en notificatiecategorie/caps vereisen eigen keuze. Relatie- of voorstelconsent mag niet tot sociale publicatie worden opgewaardeerd. D6 vereist bij latere safetydeling vooraf zichtbare inhoud/ontvanger en expliciete toestemming. |
| Trainer Copilot / bredere dossier-inbox | Masterplan `:1189–1214`: intern traineroppervlak gescheiden van leden; geen directe automatische cliëntwijziging. Exacte toegestane feitencategorieën, provenance, scope/intrekking en eventuele signaal-/prioriteitsregels zijn nog nodig vóór bredere analyse. Privé-ledenchat en medische signalen worden niet afgeleid uit een bestaande trainerlink. Providerkeuze, kosten, verwerking/retentie en onafhankelijke actuele trainer-/lidisolatie blijven apart. |

Alleen dit voorstel-detailincrement is geleverd. Bovenstaande functies zijn niet
gebouwd of geactiveerd; hun beslissingen blijven bij de bestaande bevoegde eigenaar.

## Main-vervolg na deze oorspronkelijke agentreceipt

Main heeft de gevonden inventaristest op de bestaande expliciete mountlijst
aangesloten en daadwerkelijke requesthandler-bytevergelijking/404-tests toegevoegd,
zonder listener of netwerk. De nieuwe selectie met dezelfde vijf testbestanden
slaagde voor **118/118**, inclusief de nieuwe test. De oorspronkelijke 116/117
en rode uitvoer hierboven blijven historisch bewaard. Zie
`PARALLEL_MASTERPLAN_WORK_20261208.md`; geen runtimecode gewijzigd.
