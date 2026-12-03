# Offline readbackdiagnostiek

Deze afzonderlijke implementatie maakt readbackfouten reproduceerbaar met gesloten
fasecodes. Zij voert geen HTTP/API-call, Dockeractie, Authactie, CI-poging of retry
uit. De uitgevoerde `owned_route_candidate_v1` en bestaande receipts blijven exact.

Run `47046717001` blijft historisch: twee healthresponses 200, bevestigde fysieke
cleanup en `OBSERVATIONS_ONLY`, maar een mislukte producerstap `read-export` met
onbekende oorzaak. Latere onafhankelijke archiefhashverificatie vervangt geen
geslaagde oorspronkelijke producer-readback. Deze nieuwe code is toen niet uitgevoerd.

## Bronnen en interface

Nieuwe code: `_offline/phase6e11/readback_diagnostics_v1/consumer.py` met
`test_consumer.py`. De callable `consume_local(...)` en CLI accepteren uitsluitend
lokale bestandspaden. `consume(...)` biedt dezelfde checks met lokale byte-loaders
voor tests en integratie; een caller mag daarmee geen nieuwe netwerkpoging toevoegen.

De bestaande `admission.validate_metadata` en haar vijf projectafhankelijkheden
worden uit geverifieerde bytes gecompileerd. Vooraf worden alle 16 manifestbronnen
gehasht. Er wordt geen artifactcode uitgevoerd, geen `.pyc` gebruikt en geen
bestaande modulecache gewist. Een reeds geladen gelijknamige projectmodule blokkeert
de controle; gebruik een schone, afzonderlijke Python-interpreter.

Vaste bindingen:

- Public sourcecommit: `a12faac82fdfb8829102d55d3822a40c8bb79bb1`.
- Manifest-SHA256: `d769bf0c4d5dd8b5a3c223964370698818ea70b55665201f34d7388fd749976f`.
- Workflow-SHA256: `3750b6658433778887ca79281d6ee2b7971256d2a9edd286d19d90f1a758bf1f`.
- Private repository-ID: `1479036277`; actor: `Yourizorge`.
- Attempt: `phase6e11-owned-route-20261202`; artifactnaam: dezelfde waarde met `-metadata`.

De caller levert de verwachte private commit en run-ID expliciet aan; die worden
niet uit artifactinhoud afgeleid. Metadata is een gesloten projectie van behouden
API-evidence. De consumer controleert consistentie, niet de externe authenticiteit
van een willekeurig door de caller aangeboden JSON-bestand.

## Invoercontract

`binding_file` bevat exact `source_commit`, `private_commit`, `run_id` (string),
`workflow_sha256`, `manifest_sha256`, `repository_id` (integer) en `actor`.

`metadata_file` bevat exact `id` (positieve integer), `name`, `expired` (false),
`digest` (`sha256:` plus archiefhash), `created_at`, `expires_at` (UTC met `Z`),
`run_id`, `private_commit`, `repository_id`. Bewaar het oorspronkelijke API-receipt
apart; deze gesloten projectie mag geen veronderstelde ontbrekende waarden bevatten.
Het verschil tussen beide timestamps moet 89,99–90,01 dagen zijn, dezelfde tolerantie
als de uitgevoerde validator. Dit is geen actuele controle of opslag nog bereikbaar is.

`archive_file` is het aangeleverde originele ZIP-archief. `originals_dir` bevat
afzonderlijk behouden producer-memberbytes. Kopieer ZIP-members niet terug als hun
eigen verwachte originelen. Zijn die afzonderlijke originelen niet beschikbaar,
dan ontbreekt de vereiste byte-identiteitscontrole; deze tool reconstrueert ze niet.

`anonymous_file` bevat exact `artifact_id`, `run_id`, `repository_id`, `status`
(integer 404), `authenticated` (false), `reference_sha256` (hash van het afzonderlijk
behouden oorspronkelijke bewijs). De consumer controleert deze projectie en binding;
de caller blijft verantwoordelijk voor de herkomst van de referentie. Een hash met
het juiste formaat is op zichzelf geen bewezen anonieme GET. Er wordt geen GET gedaan.

`evidence_kind` is verplicht: `SUPPLIED_ORIGINALS` of `SYNTHETIC_FIXTURE`. De tests
gebruiken uitsluitend de laatste waarde, verzonnen run-/artifact-ID's en expliciete
doubles. Zij maken geen originele receipts voor een bestaande uitvoering na.

## Controles en grenzen

De vaste fasevolgorde is `identity`, `source`, `artifact_metadata`, `transport`,
`digest`, `members`, `schema`, `binding`, `member_bytes`, `anonymous_denial`,
`receipt_write`. `transport` betekent hier uitsluitend de lokale archive-reader.
Elke fout stopt volgende controles. De loader wordt hoogstens eenmaal aangeroepen;
de diagnosereceipt wordt hoogstens eenmaal geschreven.

- ZIP maximaal 2 MiB; maximaal zeven unieke, expliciet toegestane JSON-members.
- Geen extractie, directories, symlinkmembers, encrypted ZIP of onbekende codec.
- Per gedecomprimeerd member maximaal 128 KiB; totaal maximaal 1 MiB.
- Dubbele JSON-keys, inclusief geneste, en NaN/Infinity worden afgewezen.
- De bestaande gesloten schema's, plus de bestaande secretpatronen, worden toegepast.
- Bindingen, nonce/labels, oorspronkelijke bytes en SHA256 moeten overeenkomen.
- Een onvolledige prefix mag gevalideerd worden, maar wordt geen volledig resultaat.

Uitvoer bevat alleen vaste velden, enumeraties, booleans en hashes: geen
exceptiontekst, willekeurige exceptionklassenaam, token, URL, bestandsinhoud,
HTTP-body, SQL of raw inspect. `OFFLINE_ORIGINALS_MATCH` betekent alleen dat de
aangeleverde gegevens de offline controles doorstaan. `READY`, `full_admission` en
`historical_run_reclassified` blijven false.

De nieuwe receipt moet onder de bestaande gitignored `supabase/.temp` van deze
worktree worden opgeslagen. Exclusieve creatie (`xb`), flush/fsync en readback
voorkomen overschrijven. Een fout kan een gedeeltelijke of onzeker duurzame receipt
achterlaten; die blijft behouden en blokkeert hergebruik van dezelfde naam. De
receipt meldt haar eigen publicatie alleen als `requested`; een bevestigde readbackhash
wordt pas aan de caller geretourneerd nadat de writer is geslaagd. Er is geen
directory-fsync-/crashbestendigheidsclaim.

Bij een primaire controle-/transportfout en een secundaire schrijffout blijft
dezelfde primaire exception behouden. Gesloten secundaire metadata is in geheugen
beschikbaar via `diagnostic(error)`; er volgt geen tweede schrijf- of transportpoging.
Een geslaagde validatie met mislukte receiptwrite blijft een fout, geen stille PASS.

## Offline gebruik

Vanuit de nieuwe bronmap, met uitsluitend al aanwezige lokale bestanden:

```text
python -B consumer.py --binding-file <binding.json> --metadata-file <metadata.json> --archive-file <original.zip> --originals-dir <separate-producer-originals> --anonymous-file <anonymous-proof.json> --receipt-path <proof/supabase/.temp/new-receipt.json> --evidence-kind SUPPLIED_ORIGINALS
```

Er wordt niets geïnstalleerd of gedownload. Dit commando is geen toestemming om
ontbrekende originelen via een nieuwe API-call op te halen.

Testcommando vanuit dezelfde bronmap:

```text
python -B -m unittest -v test_consumer
```

Zet `READBACK_TEST_ROOT` vooraf op een bestaande map onder de gitignored
`proof/supabase/.temp`. De testfixtures blijven daar bewaard, zonder historische
bestanden te wijzigen. Tests bestrijken identiteit/bronbinding, metadata/retentie,
transport, digest, ZIP/JSON-ambiguïteit, schema, cross-runbindings, exacte memberbytes,
anonieme weigering, exclusieve receiptwrite, fsyncfout, primaire/secundaire fouten en
de werkelijke CLI-entry. Testuitslagen en bronhashes worden afzonderlijk geleverd.

Geen wijziging van cap 2349, oude kostenregisters, workflow of kandidaat. Volledige
SQL/WAL-dekking en werkelijke producer-readback blijven buiten dit offline bewijs.

## Onafhankelijke controle door Main

31/31 synthetische tests PASS (2,057 s), dezelfde consumer- en testbytes voor en na.
Receipt: `supabase/.temp/readback-diagnostics-20261203/main-r1/receipt.json`.
De eerste lokale aanroep miste `READBACK_TEST_ROOT`: 31 setupfouten, geen uitgevoerde
consumercontroles. Na het instellen van de gedocumenteerde tijdelijke map is de
gerichte suite uitgevoerd; geen kandidaatcode of bewijs is hiervoor aangepast.
De vier uitgevoerde kandidaatmanifesten, 40 historische receiptbestanden, vijf
oorspronkelijke werkboomwijzigingen en 152 runtime-assets per werkboom zijn behouden.
Geen nieuwe API-call, installatie, dispatch, PG/Auth- of hosted uitvoering.
