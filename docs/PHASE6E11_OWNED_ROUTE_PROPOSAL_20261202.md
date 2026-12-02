# Voorstel: clientroute naar exact eigen Auth-container

**Alleen offline voorbereiding. Geen nieuwe poging uitgevoerd of toegelaten.** Basiscommit `022f29dca91c649098dc7b62f55353acc112eb39`; de uitgevoerde `route_diagnostic_v1`, manifesten en receipts blijven ongewijzigd. De gebruikte poging 46937560674 blijft verbruikt. Hosted cap2349 en `READY=false` blijven staan.

## Onderbouwing en keuze

De vorige diagnose observeerde Docker28.0.4, vier snapshots met ingestelde hostbinding maar lege effectieve publicatie, en één succesvolle containerinterne IPv4-health. De runneraanvraag werd overgeslagen. In precies Moby v28.0.4 slaat `buildPortsRelatedCreateEndpointOptions` mapping over bij `n.Internal()`. Dit onderbouwt de ontbrekende publicatie in de waargenomen configuratie; het maakt oudere rode runs niet achteraf PASS. [Gepinde Moby-bron, regels860–865](https://raw.githubusercontent.com/moby/moby/v28.0.4/daemon/network.go).

Docker documenteert dat processen op de host het normale interne bridge-netwerk kunnen bereiken; gatewaymodus `isolated` is een afzonderlijke uitzondering. Rechtstreekse host→container-IP is daarom een onderbouwde volgende route om te toetsen, nog geen gemeten bereikbaarheid. [Docker interne bridge en isolated-modus](https://docs.docker.com/engine/network/port-publishing/), [bridge-toegang](https://docs.docker.com/engine/network/drivers/bridge/).

| Optie | Beoordeling |
|---|---|
| Runner→127.0.0.1:59999 blijven gebruiken | Vereist effectieve publicatie die in deze configuratie ontbrak |
| Runner→exact eigen containerIPv4:9999 | Gekozen; clienttarget verandert, intern netwerk en privileges blijven gelijk |
| Niet-intern netwerk, host networking, extra proxycontainer | Niet nodig voor dit voorstel; verandert isolatie of containergrens |
| Alleen containerinterne health | Al waargenomen; bewijst geen runner-/productroute |

Geen stack-/image-/CLI-upgrade voorgesteld. De actuele Supabase-changelog geeft geen relevante reden om deze vaste Dockerroute met een SDK/configwijziging te behandelen. [Changelog](https://supabase.com/changelog.md).

## Geleverde adapter en volledige offline kandidaat

Stabiele adaptermap `_offline/phase6e11/owned_route_v1` (afzonderlijk door Main gereviewd):

- `owned_route.py`: `Expected`, `bind`, `inspect_commands`, `health_once`, `validate_record`.
- `test_owned_route.py`: echte HTTP-serialisatie en doelbinding met socket-/Dockerdoubles; echte sockets/processen verboden.
- `proposal.py`: callable register en eindige GitHub-sourcecountcontrole; geen uitvoeringsentrypoint.
- `sources.json`: hashes van deze drie bestanden plus de exact hergebruikte healthbron.

`Expected` moet uitsluitend uit het bestaande create-time ownershipregister komen: Auth-container-ID, door de bestaande digestcontrole gebonden image-config-ID, netwerk-ID, nonce, sourcecommit, run-ID, poging-ID en de maximaal drie zelf aangemaakte participant-ID's. Niet achteraf de verwachte identiteit invullen uit een inspect of artifact.

De adapter leest twee keer selectief netwerk en container: eenmaal bij voorbereiding, opnieuw direct vóór socketconnect. Hij vereist hetzelfde interne lokale bridge-netwerk, dezelfde vier runlabels, de exacte deelnemerssubset, Auth-container/image/naam, één netwerkaansluiting, running/niet paused/niet restarting, nul restarts, overeenkomende endpoint-ID's en IPv4/subnetgegevens. PID/starttijd/endpointbinding moeten tussen beide leesparen gelijk blijven. Leeg endpoint-gatewayveld is toegestaan bij een intern netwerk; netwerk-IPAM blijft de eigen subnet-/gatewaycontrole leveren.

Het numerieke IPv4-doel komt alleen uit die gebonden endpointcombinatie. RFC1918 is een extra uitsluiting, **geen** algemene private-hostallowlist. Netwerkadres, broadcast, gateway, loopback, link-local, publiek adres, hostname, verkeerde endpoint of extra onbekend netwerklid worden geweigerd.

Het transport opent één AF_INET-socket, zonder DNS/proxy, en controleert de kernelpeer vóór HTTP. Het verstuurt uitsluitend GET /health naar poort9999, zonder credentials, redirects, automatische retry, accountactie of fallback. De oorspronkelijke healthreader wordt uit exact SHA256-gecontroleerde bytes geladen; geen oude bronwijziging, pyc-cache of artifactcode. Primaire exceptions blijven behouden bij close/checkpointfouten. Malformed inspect-JSON/IP wordt een gesloten RouteError-code. Alleen `validate_record`-metadata mag in de nieuwe export terechtkomen; geen raw inspect, responsebody, environment of argv.

De twee inspecties en connect zijn **niet atomair**. Een nieuwe verandering na de laatste inspect blijft theoretisch mogelijk. De controles beperken dit met exclusief eigen resources, vaste ID's, hercontrole en peercheck; ze bewijzen geen cryptografische procesidentiteit. Geen TLS-claim voor deze lokale plaintext-health.

## Volledig aangesloten kandidaat

De nieuwe map `_offline/phase6e11/owned_route_candidate_v1` bevat nu de volledige nul-account-keten, admission, gesloten export, inactive workflow, tests en bronmanifest. `measure.Measurement.owned_http` vervangt uitsluitend in deze kopie het oude runnerblok met de host-publicatiegate. De aansluiting gebruikt:

```python
expected = Expected(
    container_id=auth['id'], image_id=images['auth'], network_id=network_id,
    nonce=nonce, source_commit=binding['source_commit'], run_id=binding['run_id'],
    attempt=new_attempt, participant_ids=tuple(owned_created_ids))
record = health_once(expected, charged_docker, reserve_one_health,
                     durable_closed_record, deadline=normal_end)
```

`charged_docker(phase, args, timeout=...)` is de bestaande begrensde dispatcher, niet een nieuwe subprocessroute. `reserve_one_health()` belast vóór mogelijke connect één HTTP-slot en weigert een tweede directe aanvraag; onzekerheid wordt niet terugbetaald. `durable_closed_record(record)` is aangesloten op de bestaande durable checkpoint: het expliciete `owned_health`-veld staat in progress/result, wordt met `owned_route.validate_record` gevalideerd en moet dezelfde healthmetadata bevatten als het bestaande `health`-veld. Een callbackfout stopt verdere werkdispatch; de bestaande onafhankelijke cleanup blijft eigenaar van afsluiting. De wrapper bezit geen nieuwe stack/start-, admission- of pogingbevoegdheid.

**Gereed voor onafhankelijke bronreview, niet voor stilzwijgende uitvoering.** De private identity/source/durable-intent/owneractor/run_attempt1-gates zijn aangesloten. Ownership-/peer-/bronbindingsfouten stoppen ook de interne vergelijking; gewone directe HTTP-falen mag maximaal één interne vergelijking opleveren. Metadatafalen stopt alle volgende werkdispatches; exact-owned cleanup blijft beschikbaar. Er staat geen nieuwe actieve workflow in de publieke .github-map.

Vaste kandidaatidentiteiten:

- ATTEMPT: `phase6e11-owned-route-20261202`.
- GO: `APPROVE_ONE_PRIVATE_OWNED_ROUTE_UNKNOWN_INTERNAL_COSTS`.
- Template: `_offline/phase6e11/owned_route_candidate_v1/workflow.candidate.yml`.
- Latere private bestemming: `.github/workflows/phase6e-owned-route.yml`.
- Runtimeentry: `python3 -B _offline/phase6e11/owned_route_candidate_v1/measure.py`, uitsluitend na geslaagde private preflight en duurzame intentreadback.
- Manifest: `_offline/phase6e11/owned_route_candidate_v1/sources.json`, exact16 bronnen; installatie18 bestanden inclusief manifest en actieve workflowkopie.

De adapterkopie is bytegelijk aan Mains definitieve stabiele adapter-SHA `ab7232efc031975be689a91c88e1d1db3c406acf4ca8e3a3ae17c20b7dda3af9`. Het oorspronkelijke `owned_route_v1` is door deze samenstelling niet aangepast. De nieuwe private/public uitvoeringscommits bestaan nog niet in deze levering: Main bindt ze na review, zonder GITHUB_SHA-manipulatie.

Productkoppeling blijft apart: `Store.LocalAuth` accepteert nu alleen de bestaande exacte loopbackroutes; die allowlist wordt hier niet verruimd. Geen container-IP in browserconfiguratie of willekeurige URL-input. `ci_auth.environment` bindt een andere repository-identiteit en heeft een oude retrylus van tien; die wordt niet hergebruikt of stil omzeild. De geselecteerde productrunner consumeert later een reeds toegelaten servercontext en bootstrap't niets zelf. Een toekomstige server-side context moet deze proof-bound transportkeuze expliciet dragen, met aparte autorisatie voor account-/productacties. Deze healthadapter geeft die autorisatie niet.

## Voorstelgrenzen, zonder uitvoering

Het volledige kandidaatregister is `owned_route_candidate_v1/plan.command_register()`; het eerdere adaptervoorstel blijft als apart checkpoint behouden:

| Eenheid | Voorgestelde grens |
|---|---:|
| Dockerwerk | 46 behouden routecalls +4 exacte ownership-inspecties =50 |
| Cleanup | Bestaande24 gereserveerd; maximaal74 Docker-CLI-calls totaal |
| Health | Maximaal2: één directe runneraanvraag en maximaal één bestaande interne vergelijking |
| Accounts/login/delete | 0 |
| psql / expliciete SQL | Bestaande3 dispatches /17 tekstslots; geen totale interne SQL-claim |
| Containers/netwerken | 3 creates /2 gelijktijdig /1 intern netwerk; geen vierde container |
| Werk/cleanup/job | 300s +120s /15min |
| Ownershipinspecties | Maximaal3s per call; geen herhaling |
| Directe netwerk-I/O | Eén gedeelde deadline maximaal5s, begrensd door resterende werkdeadline |
| Extra installatie/shell/containerprogramma's | 0 |
| Export | Bestaande8 bestanden /128KiB per bestand /1MiB totaal |
| GitHub expliciete GET | Exact16 bronreads +private-repocheck +intentinventory =18 preflight;4 intentreadback +4 exportreadback =26 totaal. Per HTTP-instance blijft guard24 |

De HTTP-I/O-wrapper controleert vóór/na iedere socket-/streamoperatie de resterende deadline, ook bij headers/body. Dit vervangt **niet** de bestaande outer300s SIGTERM plus120s cleanupbewaking voor callbacks, scheduling en runner/kernelverlies. CPU/RAM/PID/tmpfs/restarts/readiness blijven ongewijzigd. Registry-, native upload- en interne SQL/WAL-kosten blijven onbekend, niet nul. De actuele uitvoeringsinventaris is exact16; de grotere bovengrens uit het eerdere adaptervoorstel wordt niet als extra bestedingsruimte gebruikt. Dit betreft alleen metadata-GETs, geen verhoging van2349.

## Review en verificatie

Main heeft de adapter onafhankelijk beoordeeld en de 30 lokale tests opnieuw uitgevoerd: PASS, nul skips, alle vier bronhashes vóór/na gelijk. Receipt: `supabase/.temp/completion-20261202/main/owned-route-review/receipt.json`. Dit is uitsluitend doubles-/transportlogica; geen nieuwe Docker-, Auth- of hosted uitvoering. De volledige nieuwe kandidaat wordt afzonderlijk voorbereid en heeft nog geen uitvoeringsvrijgave.

De daaropvolgende diffcontrole vond alleen extra lege eindregels in de nieuwe bestanden. Die zijn verwijderd en de nieuwe manifesthashes zijn opnieuw gebonden; geen logica of historische bron wijzigde. De finale 30/30-PASS met actuele hashes staat in `supabase/.temp/completion-20261202/main/owned-route-final/receipt.json`. De eerste receipt blijft historisch behouden.

Adapter: Mains30 gerichte tests blijven afzonderlijk bewijs. Volledige kandidaat: vanuit `owned_route_candidate_v1`, met `OWNED_CANDIDATE_TEST_ROOT`, TEMP en TMP naar een ignored taakmap:

```text
python -B -m unittest -v test_health_request test_candidate
```

De kandidaatketen is getest met echte HTTP-serialisatie en Docker/socketdoubles: normaal41 Dockerwerkcalls, het tiende-readinesspad precies50; cleanup20 in de succesvolle fake lifecycle binnen reserve24. Weigering, gewijzigde ownership/peer, metadata-/close-/exportfalen, gedeeltelijke creatie, manifest/actor/repo/bronmismatch, gebruikte intent en __main__-exitcodes zijn meegenomen. De export blijft bij zeven toegestane leden binnen de bestaande achtbestandenlimiet.

Receipts staan alleen onder `supabase/.temp/owned-route-candidate-20261202/agent2`. Actionlint1.7.12 valideert de volledige workflowcontext; externe ShellCheck/Pyflakes zijn uitgeschakeld. Tests zijn geen echte bereikbaarheid of nieuwe fysieke cleanup. De finale delivery bevat exacte hashes, teststdout en validatorreceipt.

Veiligheidsgrenzen: exacte deelnemersset, geen generieke RFC1918-toelating, geen secret- of credentialoverdracht, geen remote URL/proxy/redirect, geen blind hergebruik van oude publieke/private context, geen oude poging opnieuw gebruiken. Main verzorgt onafhankelijke review en eventuele latere integratie. Geen commit/push/dispatch/stack door Agent2.

**Voorwaardelijke beslisvraag voor later:** na onafhankelijke review en commitbinding van deze samengestelde kandidaatbytes: toestaan van één nieuwe private, nul-account directe-route-healthproef binnen bovenstaande grenzen, met nieuwe pogingidentiteit en90dagen private bewijsbewaring? Dit document voert die proef niet uit en behandelt de brede ontwikkelopdracht niet als vervanging van die expliciete uitvoeringsbeslissing. `READY=false`.

## Exact resterende grenzen

Main heeft de complete finale kandidaat onafhankelijk opnieuw gecontroleerd:
32/32 tests PASS, nul skips, 21,921 seconden, alle 16 hashes vóór/na gelijk.
Receipt `supabase/.temp/ocm1/receipt.json`; manifest-SHA256
`d769bf0c4d5dd8b5a3c223964370698818ea70b55665201f34d7388fd749976f`.
Actionlint 1.7.12: exit 0 voor de volledige Actions-context, zonder externe
ShellCheck/Pyflakes; originele uitvoer en receipt onder `supabase/.temp/oclint1`.
Workflow-SHA256 `3750b6658433778887ca79281d6ee2b7971256d2a9edd286d19d90f1a758bf1f`.
De inhoudelijke diff beperkt de nieuwe runnerroute tot de exact eigen container,
voegt vier gebudgetteerde ownership-inspecties en gesloten exportvelden toe en
houdt setup, images, maximale accountacties nul en cleanup behouden. De lokale
tests voeren geen echte stack uit. De bestaande expliciet eenmalige toestemming
is verbruikt; een nieuwe dispatch vereist een afzonderlijke uitvoeringsbeslissing.

Geen ontbrekende callback, exportveld of broninventaris meer in deze kandidaatlevering. Wel nog vereist: Mainreview van de definitieve bronset, expliciete uitvoeringsbeslissing voor deze nieuwe poging, commit/sourcebinding, gecontroleerde private installatie en preflight ongebruikte poging. De voorgestelde50+24-grens wordt niet als bestaande autorisatie gelezen. De echte directe route kan nog steeds falen door daemon/netwerkgedrag; de adapter geeft dan geen fallback of retry. TOCTOU, niet-atomische snapshots, onvolledige startup/shutdown/SQL/WAL en ontbrekende productintegratie blijven expliciete beperkingen. Geen wijzigingen aan LocalAuth of oude admissioncontracten.
