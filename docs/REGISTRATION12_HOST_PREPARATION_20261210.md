# Registratie12: lokale hostaansluiting — 10 december 2026

Status: **LOCAL PREPARATION PASS / INTEGRATION-PENDING / READY=false**.
Productwerkboom `product-parallel-next`; begonnen op `e13ed95b3bcdc0806959cf0c8e6facd12ac3ab27`.
De uitgevoerde cleanup-proef 48591742805 blijft `OBSERVATIONS_ONLY`, met verbruikte
poging en uitgeschakelde workflow. Dit vervolg start geen nieuwe private proef.

## Gebouwd

Nieuwe code staat uitsluitend in `_offline/phase6e_server_v1/registration12_host_v1`.
De bestaande consumer, bootstrap, guard, Store, server, protocol, migrations en
uitgevoerde kandidaten zijn ongewijzigd.

| Onderdeel | Werkend lokaal gedrag | Bewijsgrens |
|---|---|---|
| `http_lifecycle.py` | Registreert eigendom vóór het openen; hergebruikt de bestaande loopbackserver; begrensd stoppen, wachten op actieve requests, sluiting bij gedeeltelijke start; bewaart onvolledige uitkomst. | Geen bewijs dat database-/Auth-afhankelijkheden verwijderd mogen worden. |
| `auth_transport.py` | Subklasse rond bestaande LocalAuth; telt en registreert vóór dispatch; exacte fase/actie, geen parallelle aanvraag of impliciete retry; onbekend resultaat blijft belast. | Geen echte Auth uitgevoerd; interne SQL blijft onbekend. |
| `scoped_sample.py` | Onafhankelijke read-only verbinding per sample, exacte oorspronkelijke PAIR_SQL, expliciete BEGIN READ ONLY, controle `on`, rollback en geobserveerde driver-close; unieke intent/sample/failure-bestanden met terugleescontrole. | Verbinding is in tests gesimuleerd; driver-close is geen onafhankelijk backend-terminalbewijs. |
| `loopback_binding.py` | Controleert drie selectieve inspecties van exact eigen netwerk/PG/Auth-containers, digests/labels en alleen `127.0.0.1`-poortbindingen. | Inspectiemetadata alleen: geen geopende poort, TLS-validatie of geverifieerde Auth-route afgeleid. |
| `auth_budget.py` | Uitvoerbaar gedeeltelijk register met oorspronkelijke bronhashes, normaal pad en 29 mogelijke Auth-stopposities. | Geen volledige bovengrens, cleanupreserve of nieuwe uitvoeringsmachtiging. |

De HTTP-adapter begrenst onvolledige header/body-reads tot maximaal 250 ms in
deze lokale proefhost. De bestaande publieke appserver en clienttime-outs worden
niet gewijzigd. Stoppen onderbreekt alleen eigen geaccepteerde sockets. Een nog
lopende handler, opstart of recorder levert `INCOMPLETE`; ook na later afronden
wordt de oorspronkelijke uitkomst niet naar PASS veranderd. Recorder-callbacks
kunnen veiligheidsafsluiting niet tegenhouden. Laat opgeslagen recorderdata
bevatten uitsluitend `OBSERVATION_ONLY`, nooit zelfstandig een finale toelating.

De sampler accepteert maximaal elf samples voor één exact aangewezen workspace
en vooraf geregistreerde request-ID's. Hij weigert hergebruik van een verbinding.
Connect-, SQL- en closemetadata gebruiken dezelfde sample-ID. Alleen hashes,
rijaantallen, versies en technische auditvelden worden teruggegeven; geen
registratie-/chatinhoud of credentials. De externe writer moet nieuwe bestanden
exclusief en duurzaam opslaan; de nieuwe module controleert bytes bij teruglezen.
Er is geen standaardwriter, credential discovery of uitvoeringsentrypoint.

## Werkelijk getest

- **57 nieuwe controles PASS**: 19 HTTP-lifecycle, 13 Auth-teller, één bestaande
  consumer met echte lokale HTTP-handlers, zes adresbindingscontroles, dertien
  scoped-samplercontroles en vijf broncode-SQL-padcontroles.
- Bestaande regressies afzonderlijk: consumer **29**, cleanupguard **14**,
  bootstrap **25**, protocol **25** PASS. Deze aantallen worden niet bij andere
  suites opgeteld om volledige appdekking te suggereren.
- De HTTP-test gebruikt bestaande `Application`, handler- en `Client`-code en
  de bestaande 17-stappenconsumer op echte loopbacksockets. Auth-antwoorden,
  opslag, domein en witnesses zijn expliciete doubles; resultaat `OFFLINE_DI_ONLY`.
- De SQL-padtests voeren oorspronkelijke `Store.bind`, `RegistrationStore` en
  `protocol`-code uit tegen een fake connection. Er is geen PostgreSQL-proces,
  container, GoTrue-account, databaseopbouw of hosted controle gestart.
- De nieuwe sampler gebruikt de exacte SQL-literal uit `registration_proof.py`.
  Een vaste SHA-256-binding weigert ook een andere query met een zelf-consistente
  meegeleverde hash; de caller kan de scoped query niet zo vervangen.
  Tests controleren read-only weigering, onbekende BEGIN, query-/rollback-/close-
  fouten, ontbrekende/corrupte data, opslag/terugleesfouten en primair foutbehoud.
  De eerdere lokale 56-testcheckpoint is afzonderlijk bewaard vóór deze extra
  querybinding; de definitieve uitvoer staat in `supabase/.temp/registration12-host-20261210/r2/host-tests.txt`.

Een onafhankelijke bronreview vond vier punten die vóór vastlegging zijn hersteld:
openen na een gelijktijdige sluiting, een blokkerende stoprecorder, losstaande
sample-/Session-ID's en een te sterke `connection_closed`-claim. Gerichte
regressies dekken de interleavings. De reviewer bevestigde de correcties; zijn
eigen teststart faalde op de Windows Store-pythonalias en is **geen** extra PASS.
Main voerde de tests uit met de bestaande gepinde Python-runtime.

Tijdens ontwikkeling bleek ook dat socket-shutdown op Windows een half ontvangen
request niet altijd afbreekt. De gerichte correctie is getest. Eerdere lokale rode
uitkomsten zijn geen succesvolle oude meetparen; historische private bewijsstukken
worden niet gewijzigd.

## Gedeeltelijke kosten, geen verborgen nulwaarden

| Normaal consumeronderdeel | Expliciete kosten |
|---|---:|
| Twee succesvolle memberlogins, met verificaties | 8 Auth-aanvragen |
| Twee geweigerde andere rollen, inclusief aparte autorisatiecontrole | 8 Auth-aanvragen |
| Vijf teruglezingen | 5 Auth-aanvragen |
| Eerste write, replay, geplande rollback | 6 Auth-aanvragen |
| Twee logouts | 2 Auth-aanvragen |
| **Consumer Auth-subtotaal** | **29** |
| Tien broncode-readpaden, inclusief BEGIN/rolbinding/COMMIT | 80 expliciete SQL-dispatches |
| Eerste write / replay / rollbackpad | 12 / 8 / 11 expliciete SQL-dispatches |
| Elf onafhankelijke samples × vier commando's | 44 expliciete SQL-dispatches |
| **Bronafgeleid SQL-subtotaal** | **155** |

Auth-aanvragen en SQL-dispatches zijn verschillende eenheden en worden niet
opgeteld tot één schijnbudget. De 155 is een gedeeltelijk bronafgeleid normaal pad,
geen gemeten PostgreSQL-belasting of bovengrens. Bootstrap, adres-/TLS-controle,
admission/witnesses, native startup/shutdown, workspace-/subjectcleanup,
Auth-cleanup en interne SQL/WAL blijven buiten dit subtotaal. Ze blijven expliciet
onbekend in het register, inclusief cleanupreserve op ieder foutpunt. De bestaande
21-aanvragengrens van de gebruikte cleanup-proef kan deze uitbreiding niet dragen.
De latere hosted grens 2.349 blijft ongewijzigd en verleent nu geen uitvoering.

## Nog noodzakelijk vóór een echte nieuwe uitvoering

1. De geselecteerde loopback Auth-route moet dezelfde eigen bootstrap bereiken;
   inspectie alleen is geen health-/identiteitsbewijs. Geen fallback naar een
   willekeurige lokale service of bredere LocalAuth-allowlist.
2. De native Store moet een eigen loopback PG-endpoint met passend certificaat,
   expliciet vertrouwde lokale test-CA en `verify-full` gebruiken. De oude interne
   containernaamcertificaten bewijzen die loopbackbinding niet.
3. Echte originele Auth-, beschermde-state-, terminal- en IO/WAL-witnesses en
   volledige workspace/subject-dependencycleanup aansluiten. De nieuwe HTTP-stop
   en sampler geven daarvoor geen vervangende toelating.
4. Compleet brongebonden uitvoeringsregister, concrete stack-/providercompositie,
   fout- en cleanupreserves en één apart goedgekeurde kandidaat. Geen automatische
   herhaling van de gebruikte private poging; geen productintegratierun uit de
   lokale doubles afleiden.

De lokale bronhashes en gedeeltelijke begroting staan in
`REGISTRATION12_HOST_RECEIPT_20261210.json` en `REGISTRATION12_HOST_BUDGET_20261210.json`.

## Officiële documentatie voor de volgende endpointkandidaat

Op 10 december zijn de officiële [Docker-poortbindingsdocumentatie](https://docs.docker.com/engine/network/port-publishing/)
en [Supabase-signoutdocumentatie](https://supabase.com/docs/guides/auth/signout)
geraadpleegd. Docker meldt dat releases vóór 28.0.0 een beperking hebben bij
afscherming van gepubliceerde localhostpoorten. Daarom moet de volgende echte
endpointkandidaat ook de runner-/Engine-versie en netwerkafscherming vooraf
aantoonbaar vastleggen; deze inspectievalidator alleen bewijst dat niet. Er is
nu geen poort gepubliceerd en geen Engine-upgrade uitgevoerd.

Supabase onderscheidt expliciete lokale logout van globale logout. De bestaande
app gebruikt `scope=local`; de bootstrap-cleanup heeft een afzonderlijk contract.
De nieuwe teller verandert die scopes niet en claimt geen globale intrekking of
volledige Auth-tabellencleanup op basis van een geslaagde lokale logout.

Geen main-merge, Pages-runtimewijziging, hosted Supabase/JIT/migration/Auth/cleanup,
echte ledengegevens, externe AI, owneracceptatie of freeze. Package21 blijft uit.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.
