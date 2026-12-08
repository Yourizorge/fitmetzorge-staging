# Vierrollenproef met gebonden intent-readback — offline kandidaat

Status: uitsluitend lokale voorbereiding; geen installatie, dispatch, PG/Auth,
containers of netwerk uitgevoerd. Nieuwe uitvoering vereist afzonderlijke
goedkeuring van de uiteindelijke exacte broncommit én gereviewde operatorhelpers.
De eerdere pogingen 47179389002 en 48041641167 blijven verbruikt.

## Exacte kandidaat en behouden betekenis

Map: `_offline/phase6e11/four_role_readback_candidate_v2`.
Nieuwe attempt: `phase6e11-four-role-readback-20261208`.
Actief installatiepad na eventuele GO:
`.github/workflows/phase6e-four-role-readback.yml`.
Goedkeuringsinvoer: `APPROVE_ONE_PRIVATE_FOUR_ROLE_READBACK_UNKNOWN_INTERNAL_COSTS`.
Dit is nu alleen een voorgestelde invoer, geen ontvangen uitvoeringsgoedkeuring.

| Bronbinding | SHA256 |
|---|---|
| sources.json, 20 bronnen | 8b2bbac7cf050bba70038421f6245b9590aba8209d7f63c544b1f12e497d1021 |
| workflow.candidate.yml | ede5be19b7f0a8780b234b91b8133389bc0924b262bfed28528dc2d0faaab5e1 |
| admission.py | 9bba706fb1c22396a7eb5dd8e081ed71010e04f8b1bda7be26f70b4665f86a79 |
| operator_register.json, voorstel | c63d2e7d35332b5fe2fd3c30423c4126d965d4df6768960c1a35c5a821500351 |

Main bindt de nieuwe werkelijke publieke en private commits later; hier staat
geen verzonnen commit. Het historische v1-manifest
77b3d20553541734e4b4e0ba221728c73262efd6e7d8724ac30455fb00d9496f
en alle 19 daarin gebonden bronnen zijn ongewijzigd.

De v2-kopieën van measure.py, four_roles.py, account_transport.py, owned_route.py,
role_schema.py, closed_readback.py, test_probe.py en test_support.py zijn
bytegelijk aan v1. De enige wijzigingen betreffen admission/caller, nieuwe
attempt/workflow-identiteit, seal, gerichte admissiontests en een apart
niet-uitvoerend operatorbegrotingsregister. De bestaande meetlimieten en
command_register() blijven gelijk.

De 20 runtime/inventarisbronnen bestaan uit 13 kandidaatbestanden, drie bestaande
endchain-oorsprongbestanden, selected_auth_bootstrap.py, selected_auth_metadata.py,
protocol.py en de ongewijzigde intent_readback_v1/intent_readback.py. De adapter
blijft gepind op 934ca4cc2a5bdb6e96e72f0330217f4f425407d4aafa952ec96b9c3dd476c94e.
Inclusief sources.json en de actieve workflow zijn er exact 22 installatiepaden.
operator_register.json, dit document en lokale testreceipts worden niet door de
runner uitgevoerd of als extra runtimebron opgehaald. De lokale regressies
vergelijken daarnaast de behouden v1-bestanden.

## Kleinste aansluiting

admission.read_intent laadt uitsluitend de gepinde geïnstalleerde adapterbytes.
De adapter en artifact_readback gebruiken hetzelfde closed_readback-moduleobject:
foutklasse en fase zijn dus niet gesplitst. execution_binding blijft de echte
originele intent, native digest en actuele bron/runbinding vereisen.

Voor preflight, read-intent en read-export wordt vóór de eerste HTTP-aanvraag
een create-only, fsync-bevestigde fasereservering geschreven. Een onzekere fout
geeft geen slots terug; een tweede aanroep van dezelfde fase wordt geweigerd.
De drie HTTP-clients hebben respectievelijk maxima 22, 4 en 4. Geen retries,
redirectvolging of doorgifte van het token naar de blobdownload.

Een producerfout wordt als gesloten fase/code opgeslagen, zonder exceptiontekst,
tokens, URL's of responsebody. Een secundaire opslag-/stdoutfout vervangt de
primaire fout niet. Een native intent-uploadfout of ontbrekende producerreceipt
krijgt uitsluitend een apart workflow-outcome met
original_producer_receipt_available=false; er wordt geen oorspronkelijke
netwerkfase, aantal requests of oorzaak gereconstrueerd.

De workflow valideert die beperkte failure-schema's en uploadt alleen het
benoemde bestand. Measurement vereist succesvolle intent-readback en success().
Geen continue-on-error. Failure-upload en measurement-export sluiten elkaar
uit: maximaal twee upload-aanroepen per pad, inclusief de intentupload.
Measurement-export behoudt exact zijn acht toegestane originele bestandsnamen.
Een fout na de measurement-export krijgt geen derde upload; de bestaande
gesloten read-exportmelding staat in het private workflowlog. Runnerverlies,
SIGKILL, diskfalen of mislukte upload kan duurzame bewaring verhinderen; dat is
geen cleanup- of readback-PASS.

## Meetregister: bestaande grenzen, geen volledige SQL-bovengrens

| Eenheid | Maximum / reservering |
|---|---:|
| Synthetische accounts | 4: a, b, trainer, outsider |
| Auth HTTP | 21: één health + viermaal create/login/user/logout/delete |
| Metadatareaders | 20, elk vijf expliciete SQL-commando's |
| psql-dispatches / SQL-tekstslots | 26 / 120 |
| SQL-slots verdeling | setup 15 + metadata 100 + observatie 4 + eindafwezigheid 1 |
| Docker normaal register / werkplafond | 103 / 128 |
| Fysieke cleanup Docker-reserve | 24; totaal hardplafond 152 |
| OpenSSL | 1 |
| Werk / fysieke cleanup | 300 s / 120 s |
| Nieuwe Auth-mutaties stoppen | bij 220 s; laatste 80 s voor Auth-afsluiting |
| Containers gemaakt / tegelijk / intern netwerk | 3 / 2 / 1 |
| Volumes / automatische restarts / retries | 0 / 0 / 0 |
| PG CPU / RAM / pids / data-tmpfs | 1 / 1536 MiB / 128 / 512 MiB |
| Auth per container CPU / RAM / pids | 0,5 / 512 MiB / 64 |
| Overige tmpfs per container | 32 MiB |
| Measurement-export | 8 bestanden, 128 KiB per bestand, totaal 1 MiB |
| Ruwe logs | 0 bytes geëxporteerd |

PG registrydigest blijft
supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb;
de afzonderlijke imageconfig-ID blijft
sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f.
Auth blijft
supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b.
Geen image-, CLI-, APIversie-, TLS-, ownership- of cleanupwijziging.

De directe disposable PG/GoTrue-route is geen Supabase CLI-startupbewijs.
Interne SQL, volledige startup/shutdown-WAL, native action-/registry-HTTP en
totale hosted kosten blijven onbekend. Cap 2349, 47-postclassificatie en
READY=false blijven staan. Vier rollen identificeren bewijst geen app-RLS,
Store-context, 205-stappenintegratie of telefoongereedheid.

## Runner-GETs, tijd en foutpaden

Normaal: repository 1 + bronbytes 20 + ongebruikte-intentinventaris 1 = 22;
intent-readback 4; measurement-export-readback 4: totaal 30 expliciete GETs.
Bij preflightfalen maximaal 22; bij intent-uploadfalen maximaal 22; bij
intent-readbackfalen maximaal 26. Er begint dan geen measurement. Na een
meet-/exportfout kan het pad eindigen op 26 of doorlopen tot maximaal 30.
Een ontbrekende teller na een afgebroken proces blijft onbekend, niet nul.
Native upload/checkout/pull-requests zijn niet in deze expliciete GET-telling.

De 15-minutenjob blijft behouden. Normaal zijn de staplimieten
1 checkout +1 preflight +1 intentupload +1 readback +8 measurement
+1 exportcontrole +1 metadataupload +1 read-export =15 minuten.
De measurement-shell heeft afzonderlijk 300 s TERM +125 s kill-reserve;
de code reserveert daarin 120 s fysieke cleanup. Geen gegarandeerde volledige
afsluiting na runner-/procesverlies. De foutvalidatie en failure-upload worden
op het normale pad overgeslagen. Preflightfalen heeft maximaal vier minuten
aan staplimieten; native intent-uploadfalen vijf; intent-readbackfalen zes.
Het totale jobplafond kan een trage combinatie eerder stoppen; het wordt
niet verhoogd om een geslaagde uitkomst af te dwingen.

## Afzonderlijke toekomstige operatorbegroting

Machineleesbaar: operator_register.json. Dit is niet de al verbruikte
metadata-toestemming van 92 calls. Het is een nieuw voorstel van 109 calls:
104 GETs, twee POSTs voor Git-tree/commit, één PATCH voor de ref, één dispatch-POST
en één disable-PUT.

| Fase | Calls | Afleiding |
|---|---:|---|
| Preflight | 18 GET | identiteit/retentie/ref/commit/tree, acht oude workflows, nieuwe workflow+runinventaris, globale runs+artifacts |
| Installatie | 30 | 22 blobchecks + vijf vaste GETs + tree/commit/ref-mutaties |
| Dispatchguard | 15 GET | zeven bestaande gates + acht disabled workflows |
| Dispatch | 1 POST | eenmaal ref main, exacte gebonden invoer |
| Poll | 20 GET | minimaal 40 s tussen starts, maximaal 900 s venster |
| Sluiten | 15 | één PUT; metadata + drie verify-GETs + acht oude workflows + retentie/repository |
| Onafhankelijke readback | 10 GET | jobs+artifactinventaris, daarna vier GETs per maximaal twee artifacts |

Na iedere preterminale callprefix blijven 15 slots voor sluiten en 10 voor
readback gereserveerd. Ook een onbekende PUT wordt verbruikt: geen tweede PUT,
alleen maximaal drie totale verificatie-GETs. Disable stopt geen lopende job.
Een queued/langlopende run kan buiten het begrensde pollvenster vallen:
geen automatische extra polls, retry of nieuwe dispatch en geen terminalclaim.

Voor installatie MOET Main de bestaande helper exact aanpassen en lokaal plus
onafhankelijk laten toetsen: 22 allowlistpaden, acht oude disabled workflows,
109 duurzame slots, de acht originele measurementmembers, maximaal 128 KiB/member,
1 MiB ongecomprimeerd en maximaal 2 MiB ZIP. De intent-only limiet van 32 KiB ZIP
en intent/result-only validators zijn hier ongeschikt. Failure-artifact maximaal
één gesloten bestand van 4096 bytes; niet als measurementbewijs behandelen.
Alle overige private blobs blijven exact gelijk. Alleen code in private Git,
geen originele bewijsartefacts in Git. Bestaande ownercredentialroute en
repo-scoped workflowtoken; private repository-ID 1479036277, 90-dagenretentie,
geen nieuwe credentials/rechten. Native interne requestaantallen blijven onbekend.

Er is nog geen aangepaste operator geïmplementeerd of uitgevoerd.
operator_implementation_verified=false en execution_authorized=false.
Pas na complete kandidaat-/operatorreview volgt één gebundelde ownerbeslissing
over de exacte nieuwe publieke/private bronbinding en deze grenzen.

## Lokale verificatie en overdracht

Exacte commando's, bronsommen, uitvoer en resultaten staan in validation.json
en de genegeerde local-tests/receipts. De originele rode R1/R2-fixtureresultaten
blijven behouden. Tests gebruiken echte kandidaatfuncties met uitsluitend
transport-/commandodoubles; zij zijn geen PG/Auth- of GitHub-uitvoering.

Finale kandidaatselectie: **47/47 PASS**, 50,860 s. De ongewijzigde reader:
**9/9 PASS**, 0,585 s. Command vanuit de kandidaatmap, met FOUR_ROLE_TEST_ROOT
op een bestaande map local-tests (Windows gebruikt het lange-padprefix):
`python -B -m unittest -v test_probe test_admission`.

Actionlint 1.7.12 controleert de volledige kandidaatworkflow en Actions-contexts.
Externe ShellCheck/Pyflakes zijn expliciet uitgeschakeld, dus daarvoor geen PASS.
Historische readers zijn niet gewijzigd. De afzonderlijke readerregressie
gebruikt alleen synthetische fixtures. Geen wijziging buiten de nieuwe map en
dit document, geen commit/push/installatie/dispatch.
