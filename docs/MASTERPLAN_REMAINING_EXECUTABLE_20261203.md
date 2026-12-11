<!-- current-product-auth-20261208 -->
> Actuele stand: [vierrollenproef](FOUR_ROLE_READBACK_EXECUTION_20261208.md) OBSERVATIONS_ONLY, poging verbruikt en workflow disabled; oudere mislukte runs hieronder blijven historisch. [Voedingsvoorkeuren](PRODUCT_NUTRITION_STATUS_FOLLOWUP_20261208.md) werken in de synthetische app. De nieuwe [registration12-B-consumer](REGISTRATION12_CONSUMER_WIRING_20261208.md) is afzonderlijke lokale voorbereiding met doubles, geen uitgevoerde backendintegratie. READY=false.

<!-- reward-owner-acceptance-20261208 -->
> Nieuwste ownerbesluit: [elf badges, dagelijkse openingsstreak en trofeeënkast](PRODUCT_REWARDS_INTEGRATION_20261208.md) zijn nu synthetisch uitgewerkt in dezelfde kandidaat. Eerdere badges-vraagstatus hieronder is historisch. Procesgeheugen en gesimuleerde login; echte serverintegratie blijft open.

<!-- parallel-ui-integration-20261208 -->
> Actuele lokale aansluiting: [dezelfde appkandidaat met voedingskeuze, trainerdetails, accountmetadata en bevestigde pop-ups](PRODUCT_PARALLEL_UI_INTEGRATION_20261208.md). Opt-in synthetische HTTP/Auth/geheugenflow; geen nieuwe echte PG/Auth-toelating, main-merge of Pages-release. Geen blijvende badges of volledige export/deletion afgeleid.

<!-- parallel-followup-20261208 -->
> Nieuwe parallelle voorbereiding: [vier afgebakende lokale modules](PARALLEL_MASTERPLAN_WORK_20261208.md) voor access, gegevensbeheer, voeding en trainerdetails. Getest, nog niet in de app/server gemount. Beloningsvoorbeelden zijn voorstellen; geen extra PG/Auth-poging, main-merge of Pages-release.

<!-- four-role-execution-20261203 -->
> Actuele uitvoeringsgrens: [vierrollenproef 47179389002](SELECTED_FOUR_ROLE_PROBE_RESULT_20261203.md) is INCOMPLETE bij intent-readback, vóór PG/Auth. Eén poging verbruikt, workflow uitgeschakeld; originele intent privé teruggelezen. Nieuwe offline foutfase-adapter: 9 tests PASS, nog niet geïnstalleerd. READY=false; geen nieuwe app-/servervrijgave.

<!-- product-core-finishing-20261203 -->
> Nieuwste afwerking van de productbranch: [kernapp en integratievoorbereiding](PRODUCT_CORE_FINISHING_20261203.md). Afzonderlijk toepassen, exacte teruglezing en behoudtests; huidige echte PG/Auth-integratie en telefoonvrijgave blijven open. Historische statuses hieronder gelden alleen voor hun oorspronkelijke bronnen. Geen main-/Pages-release.

# Resterend uitvoerbaar masterplanwerk — productkandidaat

Bronbasis: `e094cc2210f0387ca035f8faba674e5d319b4a7d`, bestaande productwerkboom,
3 december 2026. Dit document is een bronreview, geen nieuwe testuitvoering,
toelating, owneracceptatie of serverpublicatie. Alleen dit document is eigendom
van Agent4. Main integreert en bepaalt de volgende bestandsverdeling.

## Leesvolgorde en bewijsstatus

- `MASTER_BUILD_PLAN.md:864–1245` bevat productfuncties; `:1698–1715` noemt
  inhoudelijke besluiten. De vele oude uitvoeringscheckpoints bovenaan zijn
  geen actuele statusverklaring.
- De freeze receipts van 6E-13 t/m 6E-20 gaan vóór de oorspronkelijke
  READY-FOR-REVIEW-koppen in hun ongewijzigde contracten. Hun acceptatie blijft
  offline/synthetisch; inhoudelijke deskundige validatie volgt er niet uit.
- `PHASE6E19_STATUS_AND_CONTRACT.md` en `PHASE6E20_STATUS_AND_CONTRACT.md`
  begrenzen check-in, vergelijkbare registraties, catalogi en aparte toepassing.
- `_offline/phase6e_server_v1/work_register.json::current_candidate` en
  `PRODUCT_CHECKIN_AND_INTEGRATION_CHECKPOINT_20261203.md` zijn actueler dan de
  historische `real_local_ci_pass`-velden per functie. Zij zeggen expliciet:
  actuele samenstelling niet uitgevoerd op PG17/GoTrue, 6E-21 uit.
- De nieuwste checkpoint rapporteert actuele pure/double- en synthetische
  HTTP/browsercontroles voor herstel, voeding en check-in. Deze review herhaalt
  die controles niet en telt overlappende suites niet op. Oude echte CI geldt
  alleen voor de genoemde oude bron; geen huidige duurzaamheid bewezen.

Legenda in de tabellen: **B** = code aanwezig; **L** = passend lokaal/synthetisch
  bewijs gerapporteerd in het huidige checkpoint of genoemde productrapport;
  **H** = echte integratie uitsluitend historisch; **P** = voorbereid/nog niet
  op actuele samenstelling uitgevoerd; **O** = concrete lokale lacune;
  **G** = echte owner-, inhouds-, leverancier- of uitvoeringsgrens.
Een rij kan B/L én H/P zijn. Geen van deze labels verleent hosted toestemming.
Paden zonder prefix hieronder zijn relatief aan `_offline/phase6e_server_v1/`.

## Actuele aanvulling — 3 december 2026, na Main-codefreeze

De hieronder bewaarde P1–P4-analyse beschrijft de eerdere bronmomentopname op
`e094cc2`; zij is geen verklaring dat die lokale verbeteringen nog ontbreken.
Main meldt nu de volgende uitkomsten. De aantallen horen elk bij hun eigen
brongebonden selectie en worden niet opgeteld of als backendtoelating gebruikt.

| Onderdeel | Nu gebouwd / gecontroleerd | Nog open |
|---|---|---|
| P1 check-inmoment | Review en exacte readback in `panels.js`/`ui.js`; 395 synthetische browserchecks PASS gemeld | Definitieve bronstabiele browserbinding na laatste gedeelde CSS-wijziging; actuele echte backenduitvoering |
| P2 voorkeuren | Account-/brongebonden voorkeurenreadback en invoerbehoud in `panels.js`/`ui.js`; 984 synthetische browserchecks PASS gemeld | Finale bronbinding bij Main; actuele echte opslag, opnieuw inloggen en rechtenbewijs |
| P3 trainingsbewerking | `training_edit_review.js`, `training_edit_ui.js` en hostkoppeling in `ui.js` gebouwd; Agent4 UI-doubles 27/27 PASS en read-only hostreview zonder nieuwe materiële bevinding | Main-browser-/integratiecontrole loopt nog; geen finale P3-PASS afleiden. Generiek restorepad blijft afzonderlijk te beoordelen, niet door deze trainingsreview bewezen |
| P4 voortgang | `progress_view.js` geïntegreerd in de kandidaat; 52 pure rendererchecks en afzonderlijk 210 synthetische browserchecks PASS gemeld | Browserresultaat voorlopig brongebonden aan de gemeten selectie; finale bronbinding bij Main en actuele echte backendintegratie blijven apart |
| Native observatie | Opt-in lifecycle-doorgifte, `native_observation.py` en `read_original` gebouwd; onafhankelijke read-only review afgerond; Main meldt 73 lokale controles PASS | Werkelijke externe producer-/terminal-/Auth-/WAL-bewijzen ontbreken; blijft OBSERVATIONS_ONLY |
| Geselecteerde integratieketen | **205 voorbereide stappen** in de actuele samenstelling | Geen 205 uitgevoerde PG/Auth-stappen. Complete kostenbinding en originele uitvoeringsbewijzen blijven vereist |

De 395/984/210 browserresultaten zijn synthetische previewcontroles, geen echte
database- of Auth-integratie. `PRODUCT_CHECKIN_TIME_REVIEW_20261203.md` bewaart
expliciet dat tijdens de 395-checksronde gedeelde CSS veranderde. Deze aanvulling
promoveert die ronde niet achteraf tot een finale ongewijzigde-bron-PASS.
Geen van deze resultaten geeft owneracceptatie, duurzame backendopslag of
hosted vrijgave. De actuele appcompositie blijft **INTEGRATION-PENDING**.

## Historische prioritering — bronmomentopname e094cc2, 3 december 2026

De lacunebeschrijvingen en regelnummers hieronder blijven bewaard als aanleiding
voor het inmiddels uitgevoerde lokale werk; voor de actuele stand geldt de
aanvulling hierboven en het bijgewerkte functieregister.

### P1 — check-inmoment wijzigen zonder verlies van andere invoer

**Bestaande bron:** masterplan Recovery/Notifications; geaccepteerd 6E-19;
`domain.cjs::transition(edit,time)` gebruikt bestaande toegestane tijden,
vergelijking en catalogusoptie. `ui.js:156` toont het `data-time`-formulier;
`:477` verstuurt het direct via `act('edit',...)`.

**Concrete lacune:** op hetzelfde Herstel-scherm kan een lid een onbewaarde
herstelwaarde hebben en daarna een tijdvoorstel versturen. De generieke
`submitRequest → refresh → render` vervangt de formulieren zonder expliciet
besluit over die andere invoer. Daarnaast bewijst generiek `saved` niet dat het
gelezen voorstel de gekozen tijd, bron en oorspronkelijke planversie bevat.
Dit is een bronmatig reproduceerbaar pad, nog geen hier uitgevoerde browsertest.

**Kleinste implementatie:** hergebruik reviewpatroon van `openRecoveryReview`,
maar alleen voor bestaand `edit/time`. Toon huidige/gekozen tijd en bron,
behoud invoer bij annuleren, blokkeer of vraag expliciete verwerping van andere
onbewaarde velden, en bevestig alleen passende readback. Bevestigen/goedkeuren/
toepassen blijven de bestaande aparte handelingen. Geen nieuwe cadence, tijdzone,
melding of automatische save. Bestanden: `ui.js`, `panels.js`, gerichte nieuwe
pure test en bestaande cohesion-fixture alleen indien haar allowlist dit mist.

**Kleinste controle:** wijzig herstelwaarde zonder opslaan → tijd kiezen →
annuleren behoudt waarde; expliciet voorstel laat actief plan/historie gelijk;
verkeerde tijd/bron/actor of ingetrokken toestemming geeft geen succes;
onbekend antwoord hergebruikt exact request, geen tweede voorstel; Route A heeft
nog trainergoedkeuring nodig, Route B niet. Eerst pure/doubles; Main doet browser.

### P2 — instellingen bewaren met exacte voorkeurenreadback

`panels.js:573`, `presentation.cjs::preferences` en `domain.cjs::preferences`
hebben al NL/EN/DE, licht/donker en metrisch/imperiaal. Niet opnieuw bouwen.
`ui.js:477` gebruikt echter de generieke save-route; een HTTP-200 plus afwijkende
teruggelezen voorkeuren kan de algemene opgeslagenmelding bereiken. Maak alleen
de bevestiging bron-/accountgebonden: gevraagde drie velden exact herlezen,
originele fysieke waarden/plannen/goedkeuringen behouden, verlies van antwoord
niet als geslaagd behandelen. Kleinste tests: foutieve voorkeurenreadback,
sessiewissel tijdens GET, no-op, onbekend antwoord, bron onveranderd.
Bestanden: `ui.js`, bestaande voorkeurenhelpers in `presentation.cjs`/`panels.js`
alleen voor presentatiebinding, nieuwe gerichte test. Geen nieuwe instellingen.

### P3 — overige bestaande planbewerkingen dezelfde veilige review geven

Voedingsproduct/portie heeft inmiddels eigen review en exact readback; niet
herhalen. Trainingsdag/oefening/setvelden en het generieke herstelvoorstel
hebben nog directe handlers (`ui.js` `data-session`, `data-exercise`,
`data-action=restore`). `panels.js::panel(training)` en `domain.cjs::edit` leveren
de echte beschikbare cataloguskeuzes. Breid per handeling de bestaande kandidaat
uit, geen nieuw planmodel: andere invoer behouden, oorspronkelijke bron tonen,
geen succes bij verkeerd teruggelezen doel, oude goedkeuringen ongeldig.
Kleinste test per handler: andere vuile invoer + annuleren, geldige wijziging,
bronconflict, onbekend antwoord, actief plan onveranderd vóór aparte toepassing.
Restore is al functioneel gebouwd/getest; alleen resterend invoer-/readbackpad
verbeteren indien de concrete handlercontrole dat bevestigt.

### P4 — leesbare voortgang uit reeds aanwezige vergelijkingen

`presentation.cjs::progress`, `windows.cjs` en `panels.js:572` bestaan. Het
voortgangsscherm toont vooral versieaantallen en `JSON.stringify(f.delta)`.
Maak de bestaande exacte vergelijkingsuitkomst leesbaar met periode, bron,
eenheid, ontbrekend/vergelijkbaar en zonder nieuwe trendformule. Hergebruik
herstel-feitenpresentatie waar passend. Kleinste tests: volledige vergelijking,
ontbrekend venster, null versus nul, taal/eenheid, geen mutatie. Geen nieuw
gewicht-/BMI-model of prestatieclaim uit versieaantallen.

## Functieregister: wat is er en wat ontbreekt werkelijk?

| Masterplanfunctie / gebruiker | Aanwezige bron en huidige status | Resterend concreet werk / kleinste volgende handeling | Grens |
|---|---|---|---|
| Inloggen, eigen werkruimte, trainerrelatie | B/H: `server.py`, `store.py`, `composed_store.py`; L: account-/sessie-UI | Actuele echte login, relogin, expiry, revoked, andere actor en toegewezen werkruimte bewijzen; geen tweede login-UI bouwen | P/G: toegelaten echte stack en originele Auth-bewijzen |
| Route B intake en voorkeuren | B/L: `domain.cjs`, intakehelpers in `panels.js`, `PRODUCT_INTAKE_JOURNEY_20261202.md` | Duurzame versie-/allergie-/catalogusbinding op actuele backend; inhoudelijke nieuwe goal-coaching niet invoeren | P; nieuwe normen G |
| B trainingplan bekijken/bewerken | B/L: catalogus16, `presentation.options`, `panels.panel`, `plan_effort_*`; P3 review/helper/host gebouwd, browsercontrole loopt; H backend | Finale P3-browserbinding, daarna actuele echte writeset-/rollbackproef | P; regels ongewijzigd |
| Route A voorstel/goedkeuren/toepassen | B/L: `domain.cjs`, `cohesion_route_a.test.cjs`, gedeelde trainerpreview | Actuele echte relatie, serverrol, privacyprojectie en aparte stappen uitvoeren; bestaande route niet herontwerpen | P/G echte Auth/PG |
| Workout expliciet starten, sets opslaan, finish | B/L: `workout12.cjs`, `registration_store.py`, `openWorkoutFinish`; historische snapshot apart | Actuele echte start/register12/finish12, refresh en nieuwe login op dezelfde snapshot | P; geen omweg naar algemene 21-acties |
| KG/REPS/RIR/RPE en bronbehoud | B/L: `planSummary`, `registration12.cjs`, `workout12.cjs`, efforttests | Bestaande null/0 en eenheden behouden in echte opslag; geen herbouw van velden | P |
| Resttimer, focus, pauze, eerdere prestatie, canonieke oefeningen | B buiten kandidaat: `assets/phase3-training-engine.js`, `training-workout-model.js`, `training-workout-ui.js` | Adapterplan van geaccepteerde bestaande Training naar toegelaten synthetische sessie; timer niet opnieuw ontwerpen, huidige assets niet wijzigen in deze ronde | Integratie P; huidige runtime beschermd |
| Templates, notities, PR/oefeningshistorie | B deels in bestaande Training; kandidaat historische registratieview/closures | Eerst exact bestaande snapshotvelden koppelen; notities/templates niet stil in nieuw contract schrijven. Read-only bestaande historische prestaties openen is kleinste veilige koppeling | P; ontbrekende opslagvelden apart specificeren |
| Progressievoorstellen | Geaccepteerde 6E-5/6-regels; kandidaat catalogus16/18 gebruikt expliciete keuzes | Actuele trainerregel-versie en gekoppelde prestatiebron in echte serverroute; geen AI-stapgrootte of optimum verzinnen | P/G bronautoriteit, deskundige inhoud |
| Voedingsplan product/portie/moment | B/L: `nutritionPlan*`, `mealMoment`, `nutrition_plan_fixture.test.cjs`; frozen17/18 | Geen nieuwe productwisseldemo. Huidige geselecteerde positieve/negatieve SQL-keten werkelijk uitvoeren na toelating | P/G |
| Exacte geplande voedingstotalen | B/L: frozen17 calculator, `presentation.nutrition`, nutritionreview | Bron-/targetregels, allergieën, verkeerde versies, stale/replay/restore op actuele backend bewijzen | P; synthetische waarden niet deskundig gevalideerd |
| Alle gegeten/niet-gegeten/dagregistraties | Code aanwezig als `record`, `finish_day` / volledige21; standaard uit | Geen activering in afbouwpakket. Ownerreview21 en aparte selectie vóór bredere dagregistratie | G owner21, daarnaast P server |
| Productzoeken/barcode/recent/favoriet/eigen product | B in bestaande Phase4 assets, o.a. slice2/3 en custom-food RPC; niet in nieuwe kandidaat | Bestaande Phase4 adapter en rechten contracteren vóór UI-koppeling; synthetische resultaatsbron kan lokaal geïsoleerd worden aangesloten zonder echte provider | P; cataloguslicentie/provider/providerkosten G bij echte inzet |
| Recepten/bewaarde maaltijd/kopiëren dag of maaltijd | Masterplan Nutrition; niet als kandidaattransitie in `domain.cjs` | Eerst bestaande Phase4-bronnen en laatste slicecontract exact hergebruiken. Geen dagvervanging schrijven zolang undo-/recoverybeleid niet vastgesteld is | G waar beleidskeuze nog ontbreekt; geen fictieve complete functie |
| Slaap/herstel registreren | B/L: recoveryreview, versiegeschiedenis, `recoveryFacts`; `PRODUCT_RECOVERY_REVIEW_20261203.md` | Actuele eigen workspace-opslag/relogin; niet opnieuw formulieren bouwen | P |
| Check-in opgeslagen rij afronden | B/L: `checkinBinding/Confirmed`, expliciete dialoog en hashcontrole | Actuele backend-/retry-/bronuitkomst bewijzen; afgerond betekent niet complete dag of medische vrijgave | P |
| Check-inmoment/agenda | B/L: `edit/time`, `planning.py`, P1 review/readback gebouwd; 395 browserchecks voorlopig brongebonden | Finale bronstabiele controle en echte backendbinding; eventuele verdere agendaweergave alleen bestaande bronnen. UTC-bron behouden | P |
| Tijdzones en DST | B: `planning.occurrence` weigert gaten/ambiguïteit; `from_state` gebruikt expliciet UTC | Lokaal bestaande uitkomsten/reden tonen; geen verborgen browserzone. Bewaarbare zone/fold en serverrecurrence hebben nog bron-/opslagcontract nodig | G voor nieuwe zone-/bezorgbeslissing; geen medische cadence |
| Steps/welzijn/Health-data | Masterplan Recovery; kandidaat bevat alleen slaap/herstelbron | Hergebruik bestaande handmatige tracker wanneer contract gebonden is; geen nieuwe risicoscore of herstelcriterium | P; provider/categorie-/consentcontract G |
| Vandaag en proactieve bronmeldingen | B/L: `domain.assess`, `windows.cjs`, `outbox.py`, notice-review | Actuele exacte source invalidation, dedupe, superseded/withdrawn/expired op echte server; geen AI-chat of achtergrondservice claimen | P |
| Meldingen openen/apart bekeken zetten | B/L: notices, `notice_seen`, private roleprojection; selected-noticecontract | Niet herbouwen. Huidige original-write/readback-uitvoering en outboxreplay nog nodig | P |
| Meldingsvoorkeuren/frequency caps/push/e-mail | `account_center.js` meldt expliciet dat veranderactie ontbreekt; geen domainactie | Benodigde categorie-, cap-, intrekkings- en leveringsbron eerst vastleggen. Alleen huidige in-app-status tonen is al gebouwd | G voor nieuwe productregel, P voor latere worker; geen kosten activeren |
| Taal/thema/metrisch-imperiaal | B/L: `presentation.preferences`, `display.js`, P2 exacte readback gebouwd; 984 browserchecks gemeld | Finale bronbinding en echte opslag/relogin; conversie alleen presentatie, geen brongewicht of voorschrift herschrijven | P |
| Land/regio en account/security | B accountstatus/werkruimtes; geen nieuwe profiel/passwordactie in kandidaat | Hergebruik bestaande accountcontracten; volgende lokale veilige UI kan ontbrekende bronstatus tonen, maar dat is al deels aanwezig. Geen nieuwe Auth-route verzinnen | G credentials/Auth-uitvoering; P schema voor niet-bestaande velden |
| Toestemming intrekken | B/L: accountreview, `revoke`, sessie/consent-prioriteit | Actuele duurzame intrekking/opnieuw login/scopedread; bestaande workspaceconsent niet als Health-/foto-/trainerconsent presenteren | P |
| Data-export/accountverwijdering | Masterplan Account/AVG; geen kandidaatactie | Scope, retentie, wettelijke uitzonderingen, herstel en accountgebonden export vastleggen vóór implementatie. Geen deleteknop zonder echte veilige keten | G privacy/retentie + onomkeerbare actie |
| Free/Pro/AI/trial tonen | B read-only `access_policy.cjs`, `account_center.cjs/js`; 30 dagen en fallbackbron | Bestaande statusweergave behouden. Ontbrekende bron is onbekend, niet Free. Geen trial-/entitlementwrites aanwezig | P/G authoritative issuance en abusebeleid |
| Trialreminders/fallback/rewards | B pure zeven-dagen/één-dag/verlopen events; finale-dagregel expliciet unresolved | Gecontroleerde kloktests voor bestaand beleid hergebruiken. Geen final-day-zone, bonusstacking of gratis grant bedenken | G regel/levering; geen betalingsactivering |
| Abonnement/betaling/referrals/goals-reward | Masterplan7, geen productkandidaatbackend | Provider/prijzen/stacking/abusebron en releasebesluit. UI mag geen echte checkout simuleren als actief | G extern/beleid/kosten |
| Offline invoer en herstel | B/L: `draft_queue.js`, `queue_ui.js`, `sync_contract.cjs`, expliciete review; echte IndexedDB | Actuele serverreceipt/relogin/conflict herstellen voor bestaande register12/recovery. Niet uitbreiden naar offline apply/approve/login | P; offline-shell blijft accountvrij |
| Voortgang leesbaar vergelijken | B/L: `windows.cjs`, `presentation.progress`, geïntegreerde `progress_view.js`; 52 pure en afzonderlijk 210 voorlopige browserchecks | Finale bronbinding en echte backendbron; geen nieuw metriekmodel, versieaantallen zijn geen gewichts-/prestatievoortgang | P |
| Gewicht/BMI/weektrend/doel/lichaamsmaten | B bestaande `assets/phase5-progress.js`, eigen RPC's; niet nieuw kandidaatmodel | Read-only adapter voor bestaande bron/eenheden/gebruiker vóór koppeling. Oude module niet opnieuw maken | P; echte persoonlijke data verboden |
| Badges/streaks/mijlpalen/vakantie | `work_register.later_interfaces` NOT_IMPLEMENTED; masterplan noemt richting | Geen zelfgekozen streak/correctie/vakantiedagregels. Eerst precieze award-/rest-/timezonebron. Bestaande PR tonen kan afzonderlijk zonder nieuwe reward | G productregels; geen fictieve puntenmotor |
| Wearables/Apple Health/Health Connect/hardlopen | Geen kandidaatadapter; `later_interfaces` alleen register | Minimaal toekomstig datacontract: provider/id/versie/eenheid/tijdvak/herkomst/toestemmingsscope/conflict. Geen aansluiting of reset zonder echte contractkeuze | G provider/OS/consent; alleen contractvoorbereiding na concrete scope |
| Foto/video/Youri-animaties | B bestaande progress `photosEnabled:false`; masterplan private media/eigen latere scope | Geen fotoanalyse of uploadintegratie uit dit pakket. Exact consent/private opslag/kwaliteits-/retentie-/licentiegrens nodig; bestaande media-ID niet wijzigen | G privacy/deskundige/assets/provider; geen UI-mock als analyse |
| Trainerdossier/Copilot/inbox | B/L gekoppelde workspacefilter en A-planreview; geen privé-Copilotchat | Echte trainerprojectie en clientisolation eerst bewijzen; later dossier-/conceptcontract zonder privéchat automatisch te delen | P/G nieuwe Copilotscope/provider |
| Traineragenda/notities/admin/financiën | Bestaande runtime behouden, buiten geselecteerde kandidaat | Geen herbouw of financiële dataverwerking voor deze opdracht. Eerst specifieke legacy-adapter/scope indien aangewezen | Buiten huidige productincrement |
| Owneranalytics/retentie/A-B-experimenten | Masterplan latere fases; geen kandidaatimplementatie | Alleen na eigen eventdoel/minimisatie/definitiecontract. Geen KPI uit ontbrekende gegevens of causale AI-claim | G product/privacy; niet noodzakelijk om huidige lidreis lokaal af te maken |
| PWA/native/publicatie | B generieke offline-shell; bestaande stagingruntime beschermd | Actuele dezelfde-bron app/Auth/DB-admission en geselecteerde slices; native framework is later besluit | P/G; geen Pages/main/live-claim |

## Concrete integratiecode versus werkelijk extern bewijs

De geselecteerde keten is geen leeg plan: `selected_integration_runner.py` en
`selected_integration_backend.py` bereiden nu **205 stappen** voor, met registratie12,
workout12, A/B, notices, positieve/negatieve voeding en check-in. De **186 stappen**
uit `PRODUCT_CHECKIN_AND_INTEGRATION_CHECKPOINT_20261203.md` blijven het eerdere
checkpoint van 3 december 2026; zij zijn niet het actuele totaal. `selected_security.py`
heeft expiry/revocation/CAS/unknown-commit/scopedcleanupcode. Dat zijn geen
authentieke oorspronkelijke PG/Auth-gebeurtenissen wanneer met doubles getest.

1. **Lokaal aangesloten en gereviewd:** `native_observation.py` bewaart en leest
   immutable bron/run/action-bestanden; `store.py`, `registration_store.py` en
   `registration_proof.py` geven de opt-in lifecycle-observer door. De
   onafhankelijke reader-/foutpadreview is afgerond; Main meldt 73 lokale
   controles PASS. Dit zijn doubles/metadata-controles, geen echte verbindingen
   of zelfstandige servercommitbevestiging. Niet opnieuw bouwen. De aansluiting
   vervangt niet de ontbrekende externe `protocol_terminal`-producerketen.
2. **Nog ontbrekende authentieke producerketen:** `selected_security_witness.py`
   leest originele metadata, maar `before_security`, `after_security` en
   `security_closeout` sluiten zonder vereiste Auth/protected/terminaloriginals.
   Een lokale validator kan ontbrekende gebeurtenissen niet produceren.
3. **Kosten:** `selected_accounting.py` en de oude 47-postenbegroting leveren
   geen bewezen volledige bovengrens voor de huidige 205 voorbereide stappen. Startup,
   interne Auth/SQL, reconnect/close, herstel, export en cleanup blijven waar
   onbekend expliciet onbekend. Geen nul invullen; 2.349 blijft geen toelating
   voor een register waarvan de totale kosten niet gebonden zijn.
4. **WAL/IO:** het bestaande beperkte health-meetvenster bewijst geen volledige
   workload-WAL of Auth-accountflow. Observerreturn bewijst geen servercommit;
   geen originele terminaliteit reconstrueren uit verwachte uitkomst.
5. **Werkelijke uitvoering:** één nieuwe expliciet toegelaten, brongebonden
   integratierun moet echte Auth, SQL, RLS, writesets, before/after, onzeker
   commitgedrag, delete/cleanup, beschermde data en private originalreadback
   leveren. Deze opdracht autoriseert die uitvoering niet.
6. **Daarna release:** eerst volledige11 en vereiste fysieke review; dan minimale
   registratie12, vervolgens de afzonderlijke `release_selection.py`-slices.
   Geen bulkactivering12–20; 21 blijft uit. Historische rode/incomplete receipts
   blijven rood/incompleet. READY=false zolang een harde gate ontbreekt.

## Afbakening van vervolgwerk

P1–P4 zijn concrete onafhankelijke lokale verbeteringen aan bestaande acties en
bronnen, niet nieuwe productfuncties of beleid. Hun oorspronkelijke prioritering
staat hierboven als historische aanleiding. P1/P2/P4 zijn lokaal gebouwd met de
genoemde voorlopige brongebonden browserresultaten; P3 is gebouwd en wordt nog
getest. De lifecycle-adapterreview is afgerond. Werk de open bronbindings- en
integratiepoorten af; presenteer deze gebouwde onderdelen niet opnieuw als een
ontbrekende renderer of een nog te bouwen reviewformulier.

Nieuwe upload-, trialgrant-, bezorg-, reward-, wearable- of medische workflows
zijn geen onbeperkte lokale afbouwtaak: de genoemde broncontracten ontbreken.
De bestaande timer, voeding, voortgang, trainerfilters, conceptherstel,
voedingsreview en check-incompletion opnieuw bouwen levert geen nieuwe waarde.
Een backendblokkade rechtvaardigt ook geen alternatieve browserautoriteit.

Verificatie in de oorspronkelijke documentronde: repository/HEAD, register, actuele code en genoemde
contract-/rapportbronnen gelezen. Geen tests, database, Auth, netwerk, browser,
CI, commit, push of publicatie uitgevoerd. Geen code/frozen/runtime gewijzigd.
External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.

## Vervolg binnen dezelfde productwerkboom

Historisch vervolgcheckpoint, 3 december 2026: na deze inventarisatie heeft Main
P4 expliciet toegewezen. De pure renderer en 52 gerichte tests waren gebouwd;
zie `PRODUCT_PROGRESS_VIEW_20261203.md`. Op dat checkpoint waren script-/panel-
integratie en browsercontrole nog pending. Inmiddels zijn die lokaal uitgevoerd
met de hierboven gemelde 210 voorlopige browserchecks; echte backendintegratie
blijft pending. De historische testaantallen blijven bij hun oorspronkelijke
bronset en worden niet als finale gecombineerde suite geclaimd.

Deze laatste actualisering is uitsluitend documentatie na de codefreeze:
geen bron-/testwijzigingen, tests, browser, PG/Auth, CI of hosted uitvoering.

## Definitieve lokale sluiting P1–P4

Main heeft de vier gebruikershandelingen geïntegreerd en gecontroleerd. De definitieve, bronstabiele browseruitkomsten zijn P1 395, P2 984, P3 745 en P4 210; niet optellen. De bronbewaker is met 63 controles groen; de actuele contractselectie met 293 en UI-selectie met 1.103. Zie het gezamenlijke [uitvoeringsrapport](PRODUCT_MASTERPLAN_EXECUTION_20261203.md) voor oorspronkelijke receipts, correcties en de externe uitvoeringsgrens. P1–P4 zijn nu lokale afbouwresultaten, niet meer open renderer-/UI-taken; actuele echte backendintegratie blijft pending.

## Rewardbesluit en aansluiting — 8 december 2026

De owner heeft daarna de eerste elf badges, correctiehistorie, dagelijkse
openingsreeks en trofeeënkast geaccepteerd voor synthetische bouw. De concrete
regels zijn dus geen ontbrekend besluit meer. Zie
[de geïntegreerde rewarduitwerking](PRODUCT_REWARDS_INTEGRATION_20261208.md).
Workoutafronding en nieuwe check-inregistratie gebruiken de bestaande kandidaat;
maaltijd- en schema-aanmaakbronnen zijn nog niet aangesloten. Package21 blijft uit.
De kast en popup maken geen authentieke of duurzame backend van de fixture.
De bestaande PG/Auth-/servergrens en overige inhoudelijke besluiten blijven open.

## Lichaamsmetingen en login — vervolg 8 december 2026

De read-only koppeling van de bestaande Phase 5-meetvelden naar de lokale
productkandidaat is nu gebouwd: expliciete synthetische gewichts-/meetrijen,
metrische/imperiale weergave, originele bronwaarden en fout/herstelbediening.
Daarnaast voorkomt een loginformulierblokkade invoerverlies tijdens logout.
Zie `PRODUCT_BODY_AUTH_INTEGRATION_20261208.md` en de bijbehorende testreceipt.
Geen nieuwe invoer-/correctieroute, volledige meetrevisiehistorie of echte
servertoegang wordt hiermee geclaimd. Deze concrete leeshandeling hoeft niet
opnieuw gebouwd; bronopslag en serverautorisatie blijven INTEGRATION-PENDING.

## Oefeningshistorie en cleanupgrens — 10 december 2026

De bestaande registratiehistorie kan nu per oefening worden geopend en gefilterd,
met behoud van de oorspronkelijke sessiesnapshot, registratieversie en huidige
invoer. Zie `PRODUCT_EXERCISE_HISTORY_20261210.md`. Dit sluit die concrete
leeshandeling; cross-session historie, templates, notities en PR-berekening zijn
niet hiermee opgeleverd. HTTP/Auth in de preview blijven gesimuleerd.

De onvoorwaardelijke parent-cleanupguard is afzonderlijk gebouwd en lokaal getest,
zonder de eerder uitgevoerde bootstrap te wijzigen. Het exacte nieuwe voorstel
en de uitvoeringsgrens staan in `GUARDED_CLEANUP_OPERATOR_REVIEW_20261210.md`.
De geplande proef observeert één eigen dependencyrij en pre-context failure-
cleanup; zij bewijst geen volledige appintegratie, SQL-begroting of WAL-dekking.
De registratie12-consumer blijft ongemount tot de echte guard-/LocalAuth-binding
en originele serverproviders afzonderlijk bewezen zijn. READY blijft false.

## Echte beperkte cleanupwaarneming — vervolg 10 december 2026

Na exact owner-GO is de nieuwe private run48591742805 eenmaal uitgevoerd:
`OBSERVATIONS_ONLY`, met één eigen dependency-insert/delete, vijf bevestigde
guard-/nulcontroles, vier Auth-cleanuppaden en verwijderde eigen infrastructuur.
De oorspronkelijke geplande consumerfout blijft zichtbaar; de workflow is disabled
en de poging verbruikt. Zie `GUARDED_CLEANUP_EXECUTION_20261210.md`.
Dit bewijst niet de appworkspace-/LocalAuth-binding of volledige SQL/WAL-dekking.
De eerstvolgende onafhankelijke voorbereiding is de loopback host/context-provider
voor de bestaande registratie12-B-consumer, met oorspronkelijke meetproviders,
foutpaden en een volledig nieuw uitvoeringsregister. Geen nieuwe dispatch volgt
automatisch; READY blijft false.

## Registratiehost en herstel van teruglezing — 10 december 2026

De onafhankelijke voorbereiding is nu concreet gebouwd: een begrensde eigen
HTTP-lifecycle, Auth-aanvragenteller, exacte loopback-inspectie, afzonderlijke
read-only scoped sampler en controle van de oorspronkelijke SQL-paden.
Zie `REGISTRATION12_HOST_PREPARATION_20261210.md`: 57 gerichte nieuwe lokale
tests slagen. De bestaande consumer en handlers draaien in de sockettest;
Auth, database en toelatingsproviders zijn daar expliciete doubles. Echte
endpoint-/TLS-/identiteitsbinding, originele witnesses, cleanupcompositie en
volledige kosten-/WAL-toelating blijven open. Dit is geen nieuwe private proef.

Het consumer-subtotaal is 29 Auth-aanvragen en afzonderlijk 155 expliciete SQL-
dispatches. Dit is geen complete bovengrens: onbekende inrichting, afsluiting,
interne Auth-SQL en WAL zijn geen nul en er is nog geen uitvoeringsvoorstel dat
op basis hiervan mag starten. De gebruikte 21-aanvragenproef wordt niet heropend.

Ook herstel na een bevestigde planwijziging met mislukte teruglezing is gebouwd:
de gebruiker kan uitsluitend het exacte resultaat opnieuw ophalen, zonder een
nieuwe wijziging, goedkeuring of toepassing. De concrete terugzet- en toepas-
routes staan in `PRODUCT_RESTORE_REVIEW_20261210.md` en
`PRODUCT_APPLY_RECOVERY_20261210.md`. Dit sluit lokale foutbediening; het sluit
geen echte opslag-, Auth- of hosted gate. Het gezamenlijke huidige checkpoint
is `PRODUCT_PARALLEL_CHECKPOINT_20261210.md`.

## Samengestelde registratiehost en uitvoeringsregister — vervolg 10 december

`REGISTRATION12_HOST_COMPOSITION_20261210.md` sluit de lokale wiring tussen de
oorspronkelijke registratie12-consumer, HTTP-lifecycle, Auth-teller en scoped
sampler. De volledige hostselectie heeft 90 PASS op gelijke begin-/eindbron.
HTTP is lokaal echt; Auth, PG, domain en witnesses zijn expliciete doubles.
De actuele appbackend, RLS en duurzame opslag zijn hiermee niet toegelaten.

`REGISTRATION12_EXECUTION_REGISTER_20261210.md` bindt 93 commandoblokken aan de
oorspronkelijke bronnen. Onderbouwde deelkosten zijn 49 Auth-aanvragen en
255 expliciete SQL-dispatches normaal, met 287 SQL-componentcapaciteit.
22 providerscopes en de volledige stop-/cleanupreserve blijven onbekend;
admission faalt hard. De volgende aansluiting is de echte eigen endpoint-/
contextprovider, gevolgd door oorspronkelijke witnesses en dependencycleanup.
Geen heropening van de gebruikte private poging, nieuwe dispatch of hosted GO.

## Endpoint-, meet- en cleanupadapters — 11 december 2026

`REGISTRATION12_ENDPOINT_MEASUREMENT_20261211.md` en de bijbehorende receipt
leggen de volgende lokale aansluiting vast. De endpointfacade bindt de bestaande
Auth-handle en oorspronkelijke context-export aan een expliciete Auth-/PG-
identiteitscontrole met korte bewijslevensduur. De meetcollector voert de
oorspronkelijke tekstvrije queries uit, bewaart afzonderlijke immutable meetparen
en houdt numerieke waarneming gescheiden van volledige write-/WAL-toelating.
De dependencycleanup is aangesloten op de originele consumer-callback.

160 tests slagen op dezelfde begin-/eindbron: 70 nieuwe plus de 90 bestaande
hosttests, geen optelling van overlappende eerdere runs. PG/Auth en oorspronkelijke
admission/witnessproviders zijn doubles; de lokale HTTP-handler is echt.
Er is geen nieuwe private componentpoging of hosted uitvoering gestart.

De concrete volgende gates blijven originele actuele stack-/sessiebronnen,
een toegelaten subject-write-observer en onafhankelijke dependency-/terminal-
providers, plus de volledige kosten-/WAL-/controlketen. M45 audit subjectdeletes
niet zelf; de adapter blokkeert zonder dit afzonderlijke bewijs vóór mutatie.
Een illustratieve fasebegroting is geen volledig runbudget. `READY=false` en
geen ownertelefoontest; main, Pages, frozen bronnen en 152 runtime-assets blijven
behouden. Bestaande productbediening wordt in dit onderdeel niet veranderd.


## Vandaag-workoutkoppeling en begrensde dependencyreader — 11 december 2026

Het actuele parallelcheckpoint is `PARALLEL_APP_AND_DEPENDENCY_CHECKPOINT_20261211.md`.
Vandaag opent nu de bestaande historische trainingssessie van hetzelfde lid en
toont de oorspronkelijke planning, opgeslagen registratieversie en expliciete
afrondingsstatus. Terugnavigeren beschermt onopgeslagen invoer. 125 gerichte
tests en twee afzonderlijke browsermatrices van twaalf gevallen zijn PASS;
opslag/Auth blijven procesgeheugensimulatie, geen actuele servertoelating.

`REGISTRATION12_DEPENDENCY_MEASUREMENT_20261211.md` sluit de nieuwe begrensde
read-only inventory op de oorspronkelijke cleanupinterface en consumer/HTTP-
keten aan. 188 hosttests PASS op dezelfde eindbron, met driver-/attestatiedoubles.
De vier reader-slots kosten 32 expliciete SQL-dispatches. De illustratieve
deelbegroting is nu 351 normaal / 385 capaciteit, 50 Auth-aanvragen; provider-
kosten, onafhankelijke subjectobserver/serverterminal, volledige WAL/control
en totale stopreserve blijven open. Geen volledige begroting of admission.
De oude 160-testreceipt en 319/353-deelprojectie blijven historisch intact.

Nieuwe private pogingen: nul. Main, Pages, frozen bronnen en 152 runtime-assets
blijven behouden. Geen hosted Supabase of ownertelefoontest. READY=false.


## Herstelhistorie en terminalobserver — 11 december 2026

Vervolgcheckpoint: `PARALLEL_RECOVERY_AND_TERMINAL_CHECKPOINT_20261211.md`.
Een lid kan opgeslagen slaap-/herstelwaarden en correcties per bronversie lezen,
zonder formulierinvoer te verliezen of een plan te wijzigen. Nul/ontbrekend,
bronconflicten, gewijzigde sessie en trainerprivacy worden afzonderlijk bewaakt.
247 relevante JS-tests en de nieuwe 12-case browsermatrix zijn PASS, plus
bestaande product- en herstelbrowserregressies. HTTP/Auth en opslag blijven
synthetisch/procesgeheugen; geen nieuwe duurzame serverclaim.

De nieuwe `BackendTerminal` observeert één oorspronkelijk gebonden backend.
214 samengestelde hosttests PASS met lokale driver-/provider-doubles. Vier SQL
per target staan expliciet als ongeplande kosten in het register; targets,
prebinding/seal, concrete deadlineproviders, observerterminal en volledige
WAL/begroting blijven open. Geen complete admission uit component-PASS.
Geen nieuwe private poging, hosted Supabase, mainmerge of Pages-wijziging.
De historische checkpoints blijven intact. READY=false.


## Grote kernappcyclus: besluiten, login en oorspronkelijke backendbinding — 11 december 2026

Actueel checkpoint: `CORE_APP_PARALLEL_CHECKPOINT_20261211.md`.
Exacte bevestigings-/goedkeurings-/afwijzingsreadback, begrijpelijke volgende stap
en herstel na onduidelijk antwoord zijn nu geïntegreerd. Een late initiële
toegangscontrole kan logininvoer niet meer wissen; expliciet lokaal onderbreken
en aanmelden blijft mogelijk. Bestaande beide routes, aparte toepassing,
bronbehoud, herstelflow en trainerprivacy blijven gehandhaafd.

784 relevante JS-tests en de onafhankelijke Python-outboxvergelijking slagen.
De complete core-browsermatrix omvat twaalf taal/thema/viewportcombinaties;
42 negatieve besluitcases en 16 vertraagde-loginzaken slagen, evenals de
bestaande product- en workoutbrowserregressies. Dit is synthetische HTTP/Auth
en procesgeheugen, geen duurzame actuele serverintegratie of fysieke test.

De oorspronkelijke backendprebinding vóór SQL is nu een concrete lokale
provider voor de bestaande terminalmodule; 236 hosttests PASS met doubles.
Capture en terminal kosten ieder vier aparte SQL per ongepland target.
De volledige begroting, werkelijke providers/deadlines, observerafsluiting,
Auth-/delete-/WAL- en protected-controlbewijs blijven open. Geen nieuwe poging.
Volgende concrete codeaansluiting: oorspronkelijke RegistrationStore.read via
zijn bestaande hooks, zonder extra doeltransactie of frozen bronwijziging.

`CORE_APP_REMAINING_ROUTE_20261211.md` verbindt de beschikbare kernbediening met
de resterende server-/inhoudelijke grenzen. Geen mainmerge, Pageswijziging,
hosted Supabase, owneracceptatie of Package21. READY=false.
