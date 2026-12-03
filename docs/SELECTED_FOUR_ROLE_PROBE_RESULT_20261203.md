# Vierrollenproef — INCOMPLETE, vóór de PG/Auth-meting gestopt

De expliciet toegestane poging is eenmaal geaccepteerd en **verbruikt**. Geen
herhaling gestart. De workflow is na afloop aantoonbaar uitgeschakeld.
**READY=false; appintegratie en ownertelefoontest blijven NO-GO.**

## Exacte uitvoering

| Binding | Waarde |
|---|---|
| Publieke goedgekeurde bron | `10b40d0a34ebc5d8283d446c51d4399059435326` |
| Manifest SHA256 | `77b3d20553541734e4b4e0ba221728c73262efd6e7d8724ac30455fb00d9496f` |
| Workflow SHA256 | `1febb0bde24a134e6306baf048880c6a77acba0baa42c9a475ad3a31e29816b7` |
| Afzonderlijke private workflowcommit | `2e81f9c64ebbebb7fd8aa3f61f87b32e25b10604` |
| Private run | [47179389002](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/47179389002) |
| Job / workflow | `144514078886` / `440013805` |
| Dispatch | 3 december 2026 18:56:10 UTC; HTTP 200; run_attempt 1 |
| Uitgeschakeld en teruggelezen | 18:56:49 UTC; `disabled_manually` |

Voor installatie zijn de 19 bronbestanden en manifest/workflow exact tegen de
goedgekeurde Git-commit gecontroleerd; 21 private installatiepaden hebben de
verwachte Git-blobidentiteit. Actions-contextvalidatie met actionlint 1.7.12
slaagde opnieuw. De bestaande brongebonden 29 kandidaatcontroles en onafhankelijke
review zijn hergebruikt; zij worden niet opnieuw opgeteld als uitvoeringsbewijs.
Repository-ID, private zichtbaarheid, owneractor en 90-dagenretentie zijn voor
dispatch gecontroleerd. De vorige een-accountpoging `47133974075` bleef verbruikt
en haar workflow bleef uitgeschakeld.

## Wat werkelijk is gebeurd

1. Runnerjob en checkout: geslaagd.
2. Private identiteit, exacte publieke bronbytes en ongebruikte poging: geslaagd.
3. Oorspronkelijke intentupload vóór containercreatie: geslaagd.
4. **Retrieve and verify exact durable intent:** exitcode 1.
5. Measurement, exportcontrole en measurementupload: **skipped**.

Dit is geen infrastructuurfout met nul jobs en geen mislukte PostgreSQL- of
Auth-login. De database-/Auth-meetstap is niet gestart: **0 proefcontainers,
0 proefnetwerken, 0 accounts, 0 Auth-aanvragen en 0 expliciete SQL-commando's**.
Deze nullen volgen uit de niet-uitgevoerde meetstap en haar bronverdeling; zij
zeggen niets over interne GitHub-runner- of opslagbewerkingen.

Account-/sessiecleanup en containercleanup zijn niet uitgevoerd en krijgen
geen PASS: deze proef heeft die objecten niet gemaakt. Er is geen hosted
Supabase-, JIT-, migration-, app- of ledenhandeling uitgevoerd.

## Fase bewezen, oorspronkelijke oorzaak UNKNOWN

Het oorspronkelijke privatelog bevat alleen de gesloten generieke melding
`NO_GO / private_measurement_gate`, exitcode 1. Er staat geen specifieke
readbackfase of foutcode in. Het log is uitsluitend in geheugen geïnspecteerd;
geen ruwe logregels, credentials of URL's zijn geëxporteerd.

Log-SHA256: `5a60ed1051b342328bc8a644ca94f74ecdb696d81ca29c685048750235c73ae5`
(15.897 bytes).

De onafhankelijke bronreview vindt een aantoonbaar **observatiegat**:
`read_intent` roept de bestaande `closed_readback.capture` niet aan. Een fout in
identiteit, broncontrole, transport, binding, retentie, digest, anonieme afwijzing
of lokale receiptopslag valt daardoor terug op dezelfde generieke melding.
Dit verklaart het verlies van foutdetails, **niet** welke van die controles
oorspronkelijk faalde. De reader is inhoudelijk gelijk aan die van de eerdere
een-accountkandidaat; er is geen bewezen nieuwe deterministische transportfout.

## Private originele bewaring en latere teruglezing

Het enige originele artefact is `phase6e11-four-role-probe-20261203-intent`,
ID `15761608306`, uitsluitend in de bestaande private bewijsrepository.

- Native ZIP-SHA256: `72cd09437783d165fe5478c601ecf42ecf6b54140439f00deb7899620ac9440a`.
- `intent.json` SHA256: `74c2558c8ecba8b2f99e715cb8416560228cc11381fe1491beb5ec8aa076df95`.
- Verloop: **3 maart 2027 18:56:11 UTC** (90 dagen).
- Later teruggelezen archivehash, origineel bestand, bron/privatecommit/runbinding
  en retentie: bevestigd. Anonieme metadata-aanvraag: **HTTP 404**.
- Geen measurement-/role-evidenceartefact aanwezig; niets gereconstrueerd.

De latere geslaagde readback gebruikt de bestaande ownercredentialroute en is
geen replay van de mislukte runnerstap met haar tijdelijke workflowtoken. Zij
bewijst de latere opslagtoestand, niet de oorzaak of een historische PASS.

## Veilige lokale voortzetting

De uitgevoerde map `four_role_probe_v1` en haar manifest blijven bytegelijk.
Een **afzonderlijke offline adapter** in
`_offline/phase6e11/intent_readback_v1` omhult dezelfde bestaande checks/reader
met gesloten fasebewaring. De adapter voegt geen HTTP-aanvraag of retry toe.
Succes- en foutreceipts zijn create-only; een opslagfout vervangt de primaire
fout niet. Identiteit/source/members/remote-readback/receiptopslag blijven apart.

**9 gerichte lokale tests PASS**, met onder andere acht verschillende
readback-foutinspuitingen als subcases, primaire/secondaire fout, verkeerde
binding, dubbele JSON-velden, bestaande receipt en geheimvrije uitvoer. Geen
PG/Auth of GitHub aangeroepen door die tests. Subcases worden niet als extra
unieke tests opgeteld. Onafhankelijke read-only review: geen materiële blocker.

| Nieuwe lokale bron | SHA256 |
|---|---|
| `intent_readback.py` | `934ca4cc2a5bdb6e96e72f0330217f4f425407d4aafa952ec96b9c3dd476c94e` |
| `test_intent_readback.py` | `036121b1e1e031b380d1cd8db0083c17efaf403d6d1b430724fa34c9ad6ad97e` |

Dit is geen geïnstalleerde workflowcorrectie of nieuwe uitvoeringstoelating.
Een toekomstige kandidaat moet deze adapter daadwerkelijk in zijn bronclosure
en eenmalige workflowcaller opnemen, rauwe traceback onderdrukken en de
gesanitiseerde foutreceipt duurzaam bewaren, ook als measurement wordt
overgeslagen. De helper verleent geen uitvoeringsrechten en voorkomt op zichzelf
geen tweede handmatige aanroep.

## Behoud, publicatie en concrete volgende grens

De 152 publieke runtime-assets per werkboom, vijf oorspronkelijke canonical
werkboomwijzigingen en 40 eerder geregistreerde historische receipthashes zijn
opnieuw gelijk bevonden. Vier historische kandidaatmanifesten zijn gelijk; ook
alle 19 bestanden van de zojuist uitgevoerde kandidaat en haar manifest zijn
tegen `10b40d0` behouden. Geen bestaande baselines overschreven.

Alleen dit gesaneerde rapport en de lokale adapter/tests gaan naar de bestaande
productbranch. Geen merge naar main, Pages- of apppublicatie. De publieke main
blijft `bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`; de bewijsbranch blijft
`7a13d7a18d852a62e2ae01ebcdecba10809baeb8`.

De eerstvolgende externe stap is **niet** nogmaals ongewijzigd vier accounts
proberen. Eerst een brongebonden kandidaat met de fasebewaring en een minimale
private intent-readbackcontrole voorbereiden. Daarvoor is een nieuwe expliciete
eenmalige uitvoeringsgrens nodig; de huidige poging is verbruikt. Een toekomstige
succesvolle readback bewijst nog geen vierrollen-Auth. De vierrollenflow en daarna
de expliciete registration12-B-slice blijven afzonderlijk te bewijzen.

Geen van de 47 totale kostenposten gesloten door deze poging. Interne Auth-SQL,
volledige WAL, echte huidige app/RLS/relogin, 205-stappenintegratie en hosted
6E-11 blijven onbewezen. Grens 2.349 blijft ongewijzigd. Package21 blijft uit.
Geen owneracceptatie, freeze, telefoontestvenster of nieuwe integratie-PASS.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
