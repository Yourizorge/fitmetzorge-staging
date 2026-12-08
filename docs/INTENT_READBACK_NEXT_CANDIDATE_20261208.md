# Volgende kandidaat: uitsluitend private intent-return-read

8 december 2026; voorbereid op productbranch `product-parallel-next`, basis
`eea5e06`. **OFFLINE PREPARED / NOT APPROVED / NOT INSTALLED / READY=false.**
Geen externe aanvraag, credentials, stack, container, PG/Auth of CI uitgevoerd.
De verbruikte vierrollenpoging `47179389002` blijft INCOMPLETE; oorspronkelijke
oorzaak UNKNOWN. Deze kandidaat verklaart die oude run niet alsnog geslaagd.

## Kleinste daadwerkelijk uitvoerbare scope

Nieuwe map: `_offline/phase6e11/intent_probe_candidate_v1`.
De kandidaat doet uitsluitend:

1. Private runneridentiteit, owneractor, handmatige eerste run en specifieke GO;
   zes exact gepinde lokale/publieke bronbestanden en workflowbytes controleren.
2. Beperkte bestaande artifactlijst controleren; bij eerdere nieuwe-attemptnaam
   of onvolledige lijst stoppen. Originele intent create-only opslaan.
3. Eén native private intentupload met gevraagde 90-dagenretentie.
4. Eén teruglezing met de **bestaande** vier GETs: metadata, redirect, tokenloze
   ZIP-download, anonieme metadata-afwijzing exact 404. Native digest, huidige
   run/private SHA, exacte originele intentbytes en werkelijke 90-dagenexpiry
   moeten passen. Geen 503- of retryfallback.
5. Gesloten resultaat controleren en met één native upload privé bewaren,
   ook als de readback faalde. Geen ongerichte glob of rawlog-upload.

Geen four-role-bootstrap, account-, SQL-, Docker-, imagepull-, certificaat-,
authenticator-, OIDC- of hosted-module geïmporteerd. De kostbare oude meetworkflow
is niet gekopieerd. Alleen de twee kleine bewaarde readerbronnen worden exact
hergebruikt; oude kandidaatbytes blijven ongewijzigd.

## Bronclosure en installatievoorbereiding

`sources.json` bevat exact zes bronpaden: vier nieuwe (`probe.py`, `test_probe.py`,
`seal.py`, `workflow.candidate.yml`) en twee behouden dependencies:

| Behouden bron | SHA256 |
|---|---|
| `intent_readback_v1/intent_readback.py` | `934ca4cc2a5bdb6e96e72f0330217f4f425407d4aafa952ec96b9c3dd476c94e` |
| `four_role_probe_v1/closed_readback.py` | `65d33a9ea4237ecb69fbbfc51086190fa17e6105c117e7675b5d678219b9a549` |

De prefix van deze tabel is `_offline/phase6e11/`. De dependencyloader compileert
uitsluitend deze lokaal geïnstalleerde, vooraf gehashte bytes, zonder stale module-
of pyc-cache. Er wordt nooit code uit een artifact geladen. De nieuwe runnercode
zelf moet Main vóór installatie exact tegen zijn beoordeelde Git-commit binden.

Voor installatie zijn **acht** exacte private paden nodig: zes manifestbronnen,
het manifest zelf, plus de identieke workflowcopy op
`.github/workflows/phase6e-intent-readback.yml`. `validation.json` en dit rapport
zijn voorbereidingsevidence en geen uitvoerbare bronclosure. Geen ruwe receipts
of logs in Git. Main vult na commit de werkelijke publieke source_commit in;
er is hier geen verzonnen toekomstig commithash.

| Binding | Kandidaatwaarde |
|---|---|
| ATTEMPT | `phase6e11-intent-readback-20261208` |
| GO literal | `APPROVE_ONE_PRIVATE_INTENT_READBACK_ONLY` |
| private repository | `Yourizorge/fitmetzorge-staging-evidence` |
| repository ID | `1479036277` |
| private branch/event | `refs/heads/main` / `workflow_dispatch` |
| actor + triggering_actor | beide exact `Yourizorge` |
| run_attempt | exact `1` |
| manifest SHA256 | `bbb8722c6f8031942c9b449b286efb3366b9913b75790d14368b346356691fb3` |
| workflow SHA256 | `a2526a666353140a22dd42972836142b19f1a1724585d3c3ae4f94805b0205be` |

Dispatchinputs na review/goedkeuring: owner_go, exact source_commit,
source_manifest_sha256 en workflow_sha256. De private checkout-SHA en
GITHUB_WORKFLOW_SHA moeten gelijk zijn; de geïnstalleerde workflow moet exact
de kandidaatbytes hebben. Geen GITHUB_SHA-overschrijving of branchspoof.

## Uitvoerbaar register en grenzen

| Stap | Expliciete kosten / harde grens |
|---|---|
| Checkout | één gepinde checkoutactie, 60s; interne HTTP onbekend |
| `probe.py preflight` | maximaal 8 GETs: 1 private repo + 6 publieke raw bronbytes + 1 private artifactlijst; geen pagination/retry |
| Intentupload | één gepinde uploadactie, 60s, exact `intent.json`; interne HTTP onbekend |
| `probe.py read-intent` | maximaal 4 GETs, één archiefdownload, geen retry |
| `probe.py check-result` | lokale identiteit/bron/schema-/bestandcontrole, 0 GETs |
| Resultaatupload | één gepinde uploadactie, 60s, exact `result.json`; interne HTTP onbekend |
| Totale expliciete HTTP | maximaal **12 GETs** in kandidaat-Python; geen POST/PUT/DELETE |
| Python-/shelluitvoering | 3 Pythoninvocaties, elk eenmaal via bestaande `timeout`; 2 `umask` shellbuiltins |
| PG/Auth/SQL/Docker/accountcalls | geen codepad/commando; 0 in deze specifieke kandidaat |

Geen totaal van onbekende action-/checkout-internals als nul opvoeren. Een
native upload is uiteraard een externe opslagbewerking, ondanks 0 Python-POSTs.
Main's installatie/dispatch/poll/download/disable-API-calls vallen buiten dit
runnerregister en zijn hieronder afzonderlijk vooraf begrensd. Geen verhoging
van de bestaande 2.349-grens of sluiting van de 47 kostenposten.

Job: bestaande `ubuntu-24.04`, maximaal **8 minuten**, globale attemptconcurrency,
geen annuleren van een lopende poging door een nieuw request. Preflightproces
90s + 5s killreserve; reader 75s + 5s; lokale resultaatcontrole 15s + 5s. SIGTERM
wordt een gesloten exception; SIGKILL/runnerverlies kan originele fasebewaring
nog steeds onderbreken. Native uploadsteps elk 60s; geen nieuw runtime-installatie-
of resourceprovider. Dit zijn operationele maxima, geen gratis-minutenbewijs.

HTTP-timeout is 15s per blocking transportoperatie, geen claim van een totale
requestdeadline; de buitenste procesdeadline begrenst die. Raw bronantwoord
maximaal 131.072 bytes per bron; overige API-body maximaal 1 MiB. Intent-/result-
producer maximaal 16.384 bytes. Native ZIP-download maximaal 32.768 bytes;
exact één niet-versleuteld intentmember, totaal maximaal 16.384 bytes. Duplicaten
in ZIP en JSON zijn verboden. Geen zipextract naar disk; lokale origins blijven
create-only. Geen ruwe HTTP-responses, tokens, signed URLs of exceptiontekst in
de resultaatreceipt.

## Fasebewaring en onbekenden

`intent_readback.read_intent` omhult identity/source/members en de bestaande
metadata/binding/expiry/redirect/transport/nativehash/membercompare/anon-controles.
De originele readbackreceipt blijft create-only op de runner. Het gesloten
resultaat bevat bij succes dezelfde oorspronkelijke proofwaarden: binding,
native ZIP-hash, intenthash, expiry, membergelijkheid, anonymous404 en GET-aantal.
Status is hoogstens **READBACK_VERIFIED**, READY blijft false, geen PG/Auth-claim.

Mislukt de reader: resultaat INCOMPLETE met laatst waargenomen fase en gesloten
code. Geen raw exceptionclass/message. Primaire exceptions blijven dezelfde,
ook als failure-/result-receiptopslag of stdout faalt. Onbekende externe fout
wordt `unexpected`, niet een verzonnen transportoorzaak. Opslag als secundaire
fout blijft afzonderlijk gemarkeerd; geen succesvolle bewaring claimen bij fout.

Als native intentupload faalt, kan geen readerreceipt bestaan. De lokale
afsluitstap bewaart dan een **nieuwe workflow-observatie**: stage `intent-upload`,
code `workflow_step_failed`, proof null, native HTTP onbekend. Geen uploadsucces
gereconstrueerd. Bij onderbroken Pythonreader zonder resultaat blijft zijn
uitgevoerde GET-aantal null. All-success workflowwaarden zonder origineel resultaat
worden geweigerd. Bestaande corrupte/partiële resultaatbytes worden niet overschreven.

Identiteits-/bronfalen kan veilige result-upload zelf blokkeren; totale runner-
uitval kan de always-stappen verhinderen. Gesloten stdout blijft dan eventueel
het enige beschikbare signaal, of de bewaring blijft onbekend. De private
resultaatupload vraagt 90 dagen; zijn werkelijke native hash/expiry moet Main
later afzonderlijk teruglezen. Er is geen oneindige receipt-van-receipt-keten.

## Rechten en één nieuwe beslisgrens

Geen nieuw rechtenmodel: alleen bestaand repository-scoped GITHUB_TOKEN met
`contents:read` en `actions:read`, plus native Actions-artifactupload. Token wordt
uitsluitend naar api.github.com gestuurd, nooit naar de redirectdownloadhost;
geen proxy-env route. Geen PAT, credentialuitgifte of id-token/OIDC-permissie.
Deze keuze sluit aan bij de door Main gecontroleerde officiële
[Actions-contextdocumentatie](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)
en [Artifacts REST API](https://docs.github.com/en/rest/actions/artifacts).
`runner.temp` staat alleen op ondersteunde step-inputplaatsen, niet job-env.

De historische opslag-smoke bewijst niet dat dit nieuwe runnerpad nu zal slagen.
De oude poging is verbruikt. Een toekomstige **geaccepteerde dispatch verbruikt
de nieuwe poging ook bij preflightfalen**, zonder retry/rerun. Artifactlookup kan
een poging zonder upload of na expiry niet bewijzen: Main moet zijn bestaande
handmatige create-only operatorledger toepassen en de workflow na afloop disable-
verifiëren. Afwezig artifact geeft nooit zelfstandig een nieuwe toestemming.

## Vooraf begrensd operatorregister — onderdeel van de nieuwe goedkeuringsvraag

Dit is een voorstel voor Main na goedkeuring, **geen reeds verleende toestemming**
en geen uitgevoerde preflight. Eén vaste installatie, één dispatch en afgesloten
readback. Gebruik de bestaande lokale operatorroute uit
`supabase/.temp/four-role-execution-20261203/main/safe_api.py`, `install.py`,
`attempt.py` en `read_result.py` als read-only precedent. Zij gebruiken de reeds
bestaande niet-interactieve Git-credential-helper, proxyvrij transport, expliciete
routeallowlist en reservatie vóór elke mutatie. Credentialwaarden blijven alleen
in geheugen. Geen nieuwe token, login, PAT-scope, account of OIDC-route.
De oude helpers mogen niet ongewijzigd worden uitgevoerd: zij binden de verbruikte
oude kandidaat. Main moet alleen constants/allowlists voor deze kandidaat exact
reviewen; kandidaatcode en manifest blijven verzegeld. Bestaande operator-API-
versie `2026-03-10` en bestaande rechten behouden, geen upgrade. Connectorgebruik
mag geen ongetelde aanvullende requests verbergen; de expliciete API-helper is
de telbare route. Het workflowtoken blijft afzonderlijk private-repo-scoped.

Alle private API-paden hieronder staan onder
`https://api.github.com/repos/Yourizorge/fitmetzorge-staging-evidence`, behalve
de afzonderlijke actorcontrole `GET https://api.github.com/user`.

| Operatorfase | Max. expliciete HTTP | Exacte handelingen |
|---|---:|---|
| Identiteit, retentie, basis en unused-preflight | **17 GET** | `/user`; repo; `/actions/permissions/artifact-and-log-retention`; `/git/ref/heads/main`; `/git/commits/{base}`; `/git/trees/{base_tree}?recursive=1`; zeven oude workflowmetadata; nieuwe workflowmetadata; nieuwe workflowruns `?per_page=100`; globale runs `?per_page=100`; artifacts `?per_page=100` |
| Exacte installatie en readback | **13 GET + 2 POST + 1 PATCH = 16** | 2 basisref-hercontroles (vóór tree en ref); POST één inline-content tree; POST één commit met exacte basisparent; PATCH main-ref `force:false`; GET uiteindelijke ref; GET nieuwe recursive tree; 8 GET blobs via `/git/blobs/{exact_oid}`; GET nieuwe workflowmetadata |
| Laatste dispatchguard | **14 GET** | `/user`, repo, retentie, private ref, nieuwe workflowmetadata, nieuwe workflowruns, artifactlijst, zeven oude workflowmetadata |
| Eén dispatch | **1 POST** | `/actions/workflows/{exact_new_id}/dispatches`, `ref:"main"`, de vier exact beoordeelde inputs; geen SHA als dispatchref |
| Run vinden/volgen | **20 GET** | telkens nieuwe workflowruns `?per_page=100`; uitsluitend unieke manual run met geïnstalleerde private SHA, attempt 1 en passend tijdvenster |
| Twee native artifacts teruglezen | **10 GET** | één joblijst `?per_page=20`; één runartifactlijst `?per_page=20`; per verwacht artifact 1 metadata-GET, 1 authenticated ZIP-redirect-GET, 1 tokenloze download-GET en 1 anonieme metadata-GET |
| Disable en definitieve bewaring-/statuscontrole | **13 GET + 1 PUT = 14** | 1 metadata-GET van exact nieuw workflow-ID; maximaal 1 PUT `/disable`; maximaal 3 readonly verificatie-GETs van dat ID; 7 oude workflowmetadata; 1 retentie-GET; 1 private repo-GET |
| **Totaal operator** | **92** | **87 GET, 3 POST, 1 PATCH, 1 PUT**; geen overige mutaties |

Daarmee zijn operator plus kandidaat maximaal **104 expliciete HTTP-aanvragen**
(92 + 12), naast één checkoutactie en twee native uploadacties met **onbekende
interne HTTP-aantallen**. De twee tokenloze storage-downloads zijn in de 92
inbegrepen. GitHub-serverinterne verwerking wordt niet als clientcalls geteld of
als nul geclaimd. Geen SQL/Auth/containerkosten mengen met HTTP. Geen PG/Auth-
bewijzen of bestaande 2.349-grens aangepast. De publieke proposalcommit/push die
Main vóór de nieuwe vraag maakt is niet een private uitvoeringspoging en valt
buiten dit runregister; dit is geen extra publicatiebevoegdheid.

### Installatie exact acht paden, behoud bestaande tree

De zes bronpaden uit het manifest, `sources.json` en de actieve workflowcopy zijn
de volledige allowlist. Inline UTF-8-content in één POST `/git/trees` met de
vastgelegde `base_tree`; **geen acht losse blob-POSTs**, geen rootreplacement.
Beide reeds bestaande readerdependencies moeten vooraf dezelfde blobidentiteit
hebben als de kandidaat; afwijking betekent STOP, geen overschrijven van historie.
Lokale Git-blob-OID plus SHA256 per pad moeten na installatie overeenkomen met de
nieuwe tree en de acht teruggelezen blobbytes. Dit bindt de publieke sourcecommit,
manifesthash, workflowhash en afzonderlijke private commit. Truncated tree of
onverwachte non-allowlistwijziging blokkeert. Geen force-ref, rebase of herhaalpatch
om een private-headconflict te omzeilen. Geen raw origineel in Git.

De zeven oude workflows die vóór dispatch en bij sluiting disabled moeten blijven:
`storage-smoke.yml`, ID `438528109`, `phase6e-health-diagnostic.yml`,
`phase6e-route-diagnostic.yml`, `phase6e-owned-route.yml`,
`phase6e-account-probe.yml`, `phase6e-four-role-probe.yml`.
De nieuwe workflow hoort vóór installatie afwezig te zijn; de eerste installatie
kan een manual-only workflow direct active maken. Er is **geen enable-PUT** in
dit voorstel. Onverwacht bestaande workflow/attempt/run, afwijkende identiteit of
andere benodigde rechten: stoppen, geen automatische reactivatie of verruiming.
Een aangetroffen push-validationrun is geen manual dispatch, maar blijft een
onverwachte preflightbevinding: niet stilzwijgend als unused classificeren.

De begrensde lijsten moeten volledig zijn: total_count <100 en aantal items gelijk
aan total_count, geen pagination. Een 404 voor de nog afwezige nieuwe workflow/
workflowruns is alleen op die benoemde pre-installpaden toegestaan. Andere 404,
onvolledige inventory of onduidelijke consumed-status is geen toestemming.

### Eenmaligheid, polls en sluiting

Main maakt vóór de POST één create-only operator-dispatchmarker met candidate/
manifest/private SHA, workflow-ID, inputs en tijd, zonder token. Iedere mutatie
krijgt bovendien een aparte gereserveerde éénmalige callreceipt vóór verzending.
Een onbekende transportuitkomst verbruikt de reservering: **nooit POST herhalen**.
Een geaccepteerde run verbruikt de nieuwe attempt ook bij preflightfalen. De
oude `47179389002` en alle eerdere pogingen blijven verbruikt. GitHub run_attempt=1
en concurrency zijn geen globale at-most-oncegarantie; de operatorledger en het
eenmalige workflow-disable sluiten die handmatige grens.

Maximaal 20 pollingrequests; na de eerste telkens **40 seconden tussen starts**,
met een totale zoek-/volgperiode van maximaal **15 minuten na de dispatchcall**.
Stop eerder bij terminal outcome. Geen pagina's of extra pollreserve. Meerdere
passende runs of onvolledige lijst is ambigu; geen willekeurige run kiezen.
Bij cap/deadline zonder terminal resultaat blijft het resultaat UNKNOWN; geen
rerun, cancel, account-/containercleanup of geforceerde artifactactie. Disable
voorkomt nieuwe dispatches, maar wordt niet voorgesteld als cancel van een lopende
job. Een eventueel nog lopende job behoudt zijn eigen achtminutengrens.

Reserveer de volledige disablefase, ook na install-/dispatch-/readbackfalen zodra
het exact nieuw geïnstalleerde workflow-ID bekend is. Eerst metadata-check op dat
ID, maximaal één disable-PUT; reeds disabled vereist geen PUT. Verificatie maximaal
drie GETs: direct en bij stale/unknown hoogstens nog na 5 en 10 seconden. Geen
herhaalde PUT wegens vertraagde readback. Ook bij onbekende PUT-uitkomst zijn alleen
die reserveringsgebonden readonly checks toegestaan. Niet bevestigde disable blijft
UNKNOWN; geen claim closure/PASS en geen nieuwe poging. Disable indien mogelijk
vóór artifactteruglezing, zodat downloadfalen geen actieve workflow achterlaat.

### Exact twee artifactroutes, geen logs of hersteluploads

Verwachte namen: `phase6e11-intent-readback-20261208-intent` en
`phase6e11-intent-readback-20261208-result`. Succespad: exact twee artifactmetadata-
reads en één download per artifact. Faalpaden kunnen nul/één artifact hebben;
dat blijft zichtbaar ontbrekend, zonder fabricate/copy/re-upload of downloadretry.
Runartifactlijst moet volledig zijn, maximaal twee items; unexpected namen stoppen
verwerking. Eén job maximaal, run/SHA/attempt exact. Download alleen gevalideerde
HTTPS blob/actions-hostredirect, nooit Authorization doorsturen. Per ZIP maximaal
32.768 bytes, exact het bijbehorende `intent.json` of `result.json`-member maximaal
16.384 bytes, geen dubbele ZIP-/JSON-namen. Geen extract of rawlogfetch.

Controleer native ZIP-digest, exacte publieke/private/source/runbinding, gesloten
schemas en 90-dagenwerkelijke expiry; anonieme metadata moet **404** zijn, geen
503-fallback. Bij succes bindt de teruggelezen resultproof de native intenthash en
de teruggelezen originele intentbytes. Main bewaart uitsluitend gesloten metadata,
hashes en uitkomst in een nieuwe ignored receiptroute binnen deze stagingwerkboom;
de originele artifacts blijven privé. Sluit af met private=true/repo-ID, 90-dagen-
retentie en disabled-statuscontrole. Geen artifactdelete/retentiewijziging.

Bestaande transportinstelling: 20s timeout per blocking operator-HTTP-operatie,
maximaal 4 MB JSON-antwoord; artifacts hebben de kleinere bovengrens hierboven.
Dit is geen totale-downloaddeadlineclaim. Main moet helperuitvoering kunnen stoppen
bij zijn eigen deadline en een onzekere mutatie als UNKNOWN laten staan. Geen
requests buiten de fasebudgetten; connectors/credentialhelpers mogen niet stil
extra polling/refresh/login uitvoeren. Bij ontbrekende bestaande credential of
betaalde voorziening stoppen; geen nieuwe token of voorziening in dit voorstel.
De harde bestaande $0-paidgrens blijft staan; dit register bewijst geen beschikbare
gratis minuten of gratis interne opslagverwerking. Alleen bestaande toegestane
middelen gebruiken, anders geen dispatch.

Benodigde ownerbeslissing, pas na Main-review en exacte commitbinding: één nieuwe
private intent-only poging inclusief dit 92-call operatorregister en bovenstaande
bytes/maxima/retentie toestaan,
zonder PG/Auth, containers of vervolgpoging. **Dit document vraagt of veronderstelt
nog geen uitvoeringstoestemming.** Geen huidige private repository/read uitgevoerd.

## Lokale verificatie en overdracht

Vanuit de nieuwe kandidaatmap:
`python -B -m unittest -v test_probe` — **23/23 PASS**, 6,680 s.
Exacte bewaarde reader/adapter werden uitgevoerd tegen gelabelde synthetische
in-memory ZIP/API-doubles; netwerk was hard geblokkeerd. Ook source-/context-
denials, gebruikte attempt, expiry/digest/member/anon, stdout+opslagfailure en
native-upload/interrupted-reader-fallback zijn getest. Geen echte proof geproduceerd.

Gehele workflow: **actionlint 1.7.12 PASS**, exit 0, geen diagnostics;
externe ShellCheck/Pyflakes uitgeschakeld. Bestaande lokale executable:
`closure-20261202-corrected/main/actionlint-1.7.12/actionlint.exe`.
Opdracht vanuit productroot:
`actionlint.exe -shellcheck= -pyflakes= -oneline _offline/phase6e11/intent_probe_candidate_v1/workflow.candidate.yml`.

`validation.json` bevat opdrachten, werkelijk waargenomen resultaat en bronhashes;
`sources.json` is create-only gegenereerd met `seal.py --output sources.json`.
Alleen de nieuwe kandidaatmap en dit document geschreven. Main bezit verdere
review, Git, installatie en eventuele éénmalige uitvoering na nieuwe goedkeuring.
