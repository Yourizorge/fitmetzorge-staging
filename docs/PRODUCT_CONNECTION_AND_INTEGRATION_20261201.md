# Product: verbindingsstatus en voorbereiding echte herstelintegratie

Basis: `product-parallel-next`, `5dd8aeaeb1f0a20662190ddd61211f70168d3e4a`.
Status echte herstelintegratie: **INTEGRATION-PENDING**. Geen PG/Auth-, CI- of
hosted uitvoering door Agent2; geen commit of push door Agent2.

## Eén aanvullend productpakket

**Verbindingsstatus met expliciete hercontrole in de bestaande app.** Het
masterplan noemt netwerkverlies/herstel (regel 1345) en offlinegedrag,
toegankelijkheid en navigatie (regel 1601). De bestaande `offline_shell.js`
beschreef browser-offline of het gereed zijn van de algemene cache. Een mislukte
appserveraanvraag bij `navigator.onLine=true` had geen eigen verbindingsstatus.

Het lid ziet nu ongecontroleerd, controleren, serverantwoord, onbruikbaar
antwoord of offline. De knop **Verbinding controleren** gebruikt uitsluitend
de bestaande `refresh()`/`GET /api/today` en de normale sessiecontrole. Geen
polling, automatische retry, nieuwe opslag, POST of conceptverzending. Tijdens
een lopende actie of Auth-overgang wordt geen extra aanvraag gestuurd.

Een serverantwoord betekent expliciet niet dat een concept is opgeslagen of
dat toegang is verleend. Oude responses kunnen een nieuwere request of een
offline/reconnect-overgang niet overschrijven. Fouten in statusobservatie mogen
het oorspronkelijke HTTP-resultaat of de oorspronkelijke fout nooit vervangen.

`connection_status.js` is een afzonderlijke niet-gecachete appmodule. De
bestaande algemene offline-shell en serviceworker zijn inhoudelijk ongewijzigd;
de cold shell blijft zonder account-/concepttoegang. Dit voorkomt dat de oude
cacheversie van `offline_shell.js` de nieuwe appstatus blokkeert of overschrijft.

De toevoeging staat in HTML, de serverallowlist, de bestaande previewservers en
de productinventarissen. Geen wijzigingen aan de 152 publieke runtime-assets,
canonieke migrations, frozen modellen of pakket 21.

## Gerichte verificatie

- 163 Node-tests PASS, 0 failures/cancelled/skips: bestaande concept-/sessie- en
  offline-shelltests plus nieuwe verbindingstest en pure integratievoorbereiding.
- 3 Python-tests PASS: bronselectie, bestaande literal-importclosure en geen
  DB/Auth/start-/schrijfacties in de pure voorbereider.
- De selectie is één gecombineerd resultaat; eerdere deelruns niet optellen.
- De 29 gerichte integratievoorbereiding-/cleanupregressies zijn in die 163
  inbegrepen. De oudere 148-testuitkomst blijft bewaard als eerdere bronmeting.
  De kruisreview vond een overschreven fout bij afsluiten; de correctie bewaart
  de oorspronkelijke afwijzing, inclusief `null`, `undefined` en frozen Errors.
  Bijkomende sluitfouten bevatten alleen gesaneerde fase/klasse. De daadwerkelijke
  runneraansluitingen zijn met pure VM-tests gecontroleerd; geen DB gestart.
- Main voerde de echte Edge-browsercontrole onafhankelijk uit: **55 controles
  PASS** voor verbindingsfeedback, zes taal/thema/formaatcombinaties en 200%
  desktoplayout. De bestaande conceptherstelbrowserregressie gaf **75 controles
  PASS** in zes combinaties. Deze controles zijn geen extra unit-testtotalen.
- De Nederlandse mobiele lichte en desktop donkere screenshots zijn visueel
  gecontroleerd: leesbare status/knop, geen horizontale overloop. Geen fysieke
  telefoontest geclaimd. HTTP/Auth zijn gesimuleerd; IndexedDB is echt. Dit is
  geen PG/Auth-bewijs. Geen browserrun door Agent2.

Reproductie vanuit de productworktree:

```sh
node --test _offline/phase6e_server_v1/draft_review.test.cjs _offline/phase6e_server_v1/draft_review_ui.test.cjs _offline/phase6e_server_v1/draft_queue.test.cjs _offline/phase6e_server_v1/offline_queue_ui.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs _offline/phase6e_server_v1/offline_shell.test.cjs _offline/phase6e_server_v1/connection_status.test.cjs _offline/phase6e_server_v1/draft_review_real.test.cjs
python -B _offline/phase6e_server_v1/test_draft_review_real.py
```

## Preview en onafhankelijke browsercontrole

Main start de bestaande synthetische loopbackpreview, of herstart uitsluitend
zijn eigen previewproces als de oude modulelijst nog in geheugen staat:

```sh
node _offline/phase6e_server_v1/draft_review_browser.cjs --preview --port=18772
node _offline/phase6e_server_v1/connection_status_browser.cjs http://127.0.0.1:18772 <installed-playwright-module> <private-screenshot-directory>
```

De previewbanner benoemt gesimuleerde HTTP/Auth en vluchtige serverwaarden;
alleen de conceptopslag is echte IndexedDB. Ctrl+C stopt het door Main gestarte
previewproces. Deze instructie claimt niet dat Agent2 een preview heeft gestart.

De nieuwe browsersuite gebruikt NL/light/375, NL/dark/1440, EN/light/1440,
EN/dark/375, DE/light/375, DE/dark/1440 en één desktoplayout op 200% zoom.
Ze simuleert een onbereikbare GET, controleert toetsenbordbediening, offline,
reconnect zonder automatische aanvraag, één expliciete GET, busy-blokkade en
afwezigheid van actie-POSTs. Main inspecteert de afbeeldingen. Dit blijft UI-bewijs.

## Integratiemapping: bestaand echt versus nog niet uitgevoerd

| Stap | Bestaande implementatie | Nieuwe voorbereiding |
|---|---|---|
| Browser | `ui.js`, `draft_queue.js`, `queue_ui.js`, `draft_review.js` | Twee geïsoleerde browsersessies van hetzelfde synthetische lid |
| Account/sessie | `server.py` login, HttpOnly cookie, CSRF, `LocalAuth.verify()` | Echte login via bestaande app; PG-sessies rechtstreeks tellen; outsider weigeren |
| Server | `POST /api/action` → `Store.execute()` | Geen alternatieve server of memory store in de echte test |
| PostgreSQL | TLS `verify-full`, beperkte rol, sessie-/consent-/versiecontrole, requests/revisions/audit | Rechtstreekse read-only SQL-snapshots en assertions |
| Antwoord/concept | Exact request-ID, pas verwijderen na bevestiging | Echte commitresponse éénmaal onderscheppen, origineel privé bewaren, onleesbaar maken; exacte retry |
| Cleanup | Bestaande parent met eigen fixture-/Auth-ownership | Producer eerst sluiten; owner ruimt op; aparte directe absence-controle |

`draft_review_real.cjs` voert geen fixture/Auth-aanmaak, migration, installatie,
serverstart, algemene cleanup of rerun uit. Het vervangt de bestaande fixturetests
niet. Het gebruikt een al toegelaten echte app met een verse, exclusief aan deze
proef toegewezen workspace (versie 0, nog geen requests), twee bestaande
synthetische Auth-accounts en echte PG17.

De suite controleert daadwerkelijke opslag, conflict door tweede sessie,
vergelijking, annuleren, nieuwe lokale aanvraag zonder DB-write, afzonderlijke
verzending, reload/relogin, historie, outsiderweigering, verloren commitantwoord,
exact-id replay, opnieuw gewijzigde bron en ingetrokken toestemming. De laatste
controle doet ook een rechtstreekse HTTP-aanvraag en verwacht servercode `consent`.

## Exacte uitvoerings-API — nu NIET toegelaten

Pure voorbereiding, zonder verbinding:

```sh
python -B _offline/phase6e_server_v1/draft_review_real.py > <private-directory>/product-source-preparation.json
```

Dit gebruikt de bestaande `workday_release.closure()`, hashes van de echte
app/server/Auth/fixturebronnen en de twee ongewijzigde appmigrations. Het meldt
de actuele Git-HEAD en of de bron nog dirty is. Voor echte uitvoering moet Main
eerst de definitieve productcommit maken en dezelfde schone bron binden; deze
voorbereiding op basis van `5dd8aea` is geen bewijs voor een latere commit.

De toekomstige, beoordeelde parent roept in een vers proces aan:

```js
const suite = require('./_offline/phase6e_server_v1/draft_review_real.cjs');
const functional = await suite.run(config, { retain: privateOriginalSink });
// Functional result is FUNCTIONAL_PASS_CLEANUP_PENDING, never overall PASS.
// Parent stops/drains the actual app producer, closes its registered Auth scope,
// and removes only its exact registered fixture/accounts, using existing owners.
const absence = await suite.verifyCleanup(config, functional);
// Parent must still attest its own process/container/volume closure and retention.
```

`privateOriginalSink(label, Buffer)` moet het origineel daadwerkelijk duurzaam
privé bewaren en bij een opslagfout rejecten. Geen publieke `gate.save()` of raw
upload als vervanging. Het callbackcontract zelf bewijst geen opslagautoriteit,
retentie, upload of terugleesbaarheid; die horen bij de toegelaten parent.

`config` bevat:

- `execute_authorized: true` uitsluitend na afzonderlijke Main-toelating;
- `root`, `source_commit`, `sources` uit de definitieve schone productbron;
- `url`: bestaande `http://127.0.0.1:<port>` appserver;
- `workspace`, `fixture_run`, `member`, `outsider`: unieke bestaande owned UUIDs;
- `pg_system_identifier`: uit de originele eigen stackreceipt;
- `database`: uitsluitend `host` (127.0.0.1), `port`, `database`, `user`,
  `password`, `ca_path`, `ca_sha256`; TLS/hostnameverificatie blijft verplicht;
- `accounts.member` en `accounts.outsider`: bestaande tijdelijke
  `@example.invalid` email/password, uitsluitend in private procesinput;
- `playwright`, `pg_module`, optioneel `channel`: bestaande gepinde dependencies.
  `pg` 8.23.0 volgt de bestaande CLI-hookpackagepin; geen installatie uitgevoerd.

Het script verifieert Git-HEAD/schone bron/raw hashes vóór DB-connect, PG17,
TLS, read-only sessie, database en system identifier. Werkelijk opgehaalde
HTML/scripts/styles worden tegen dezelfde raw bronhashes gecontroleerd. De
Pythonserver moet door de toegelaten parent uit diezelfde bron zijn gestart;
dit script vervangt diens originele producer-/Auth-registratiereceipts niet.

De bestaande lokale serverconfiguratie blijft ongewijzigd: `server.py` leest
`FMZ_LOCAL_INTEGRATION_CONFIG` met uitsluitend `dsn`, `auth_url`, `workspaces`;
`FMZ_LOCAL_INTEGRATION_ENABLED=1`, registratie12 uit en
`FMZ_LOCAL_FULL_DAY21_ENABLED` uit. DSN is loopback met `sslmode=verify-full`
en de bestaande lokale CA; `LocalAuth` laat alleen zijn bestaande lokale URLs
toe. Geen externe endpoint, cert-bypass of nieuwe service. De toekomstige parent
kan dezelfde `Application(Store(..., full_day21=False), [workspace])` en
`server.serve(app, 0)` gebruiken, maar moet eerst de registratie, kosten,
request-drain en producerstop van die echte server opnemen. De standalone
serverstart is nu niet toegelaten en wordt hier niet uitgevoerd of automatisch
aan de bestaande CI gehangen. Credentials horen niet in CLI-argumenten of logs.

Geen DSN, wachtwoord, token, raw browsererror of gebruikersinhoud in publieke
stdout. Originele synthetische snapshots en het onderschepte echte commitantwoord
gaan uitsluitend via `retain`; de samenvatting bevat hashes/tellingen. Bij een
fout sluiten browser/DB in `finally`; een sluitfout voorkomt een succesresultaat.
Een harde proceskill blijft parent-owned en is geen bewezen cleanup.

Er is een harde cap van 24 directe observer-SELECTs per obserververbinding;
de geplande functionele route gebruikt 16, de latere absence-check 2. Dit zijn
**geen totale componentkosten**. Browser-GET/POST, echte Auth, apptransacties,
startup, registratie, cleanup, connect/close en private transport moeten in het
gedeelde kostenplan worden opgenomen. De 2338+11/2349-grens is niet gewijzigd.

`verifyCleanup()` leest de exacte workspace-, revision-, request-, outbox-,
Auth-user- en sessieafwezigheid nadat de parent heeft opgeruimd. Het verwijdert
niets en levert alleen `OWN_ROWS_ABSENT`; auditbehoud, overige owned objecten,
Auth-tokenafsluiting, server/containers/volumes en oorspronkelijke bewaring blijven
expliciete parentcontroles. Geen volledige cleanup of LOCAL-INTEGRATION-PASS
afleiden uit deze ene query.

## Eén gedeelde uitvoeringsgrens

De kleine lokale PG17/Auth-component is nog niet toegelaten: de interne kosten
van koude `db start`/init/migrate/restarts en volledige afsluiting zijn niet
begrensd. De private opslag-smoke is inmiddels PASS, maar het transport van de
publieke componentrunner naar die private bewaarroute is nog niet geïmplementeerd.
Daarom: **INTEGRATION-PENDING**, geen echte run en geen componentpoging door Agent2.

De preview blijft afzonderlijk synthetisch. Geen extra productpakket toegevoegd,
geen 6E-21-vrijgave, owneracceptatie, freeze, hosted actie of publieke runtimewijziging.

## Behoud en publicatiegrens

Main controleerde de 152 runtimebestanden in beide afzonderlijke worktrees tegen
de behouden publicatie-inventory. Alle bytes zijn gelijk. De vijf oorspronkelijke
wijzigingen en de volledige oorspronkelijke werkboomstatus zijn eveneens gelijk.
Er is geen merge naar `main`, Pages-release of nieuwe live-assetdownload uitgevoerd.
Alleen gecontroleerde code en gesaneerde rapporten gaan naar de productbranch;
originele uitvoeringsbewijzen en screenshots blijven buiten Git/Pages.

Vier gerichte GET-controles op de bestaande Pages-site gaven werkelijk 404,
zonder redirect: de nieuwe echte integratiesuite, de verbindingstest, de private
PG/Auth-parent en het componentworkflowpad. Dit bewijs geldt voor die vier paden,
niet voor alle denkbare URL's. Een 503 is niet als afscherming gebruikt.
