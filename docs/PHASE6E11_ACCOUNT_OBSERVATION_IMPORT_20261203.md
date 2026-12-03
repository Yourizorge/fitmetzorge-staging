# 6E-11 — uitvoerbare import van de bewaarde accountwaarneming

**OBSERVATIONS_ONLY; READY=false. Geen nieuwe componentpoging.**

Agent4 werkte uitsluitend offline in proofworktree `c3c270b`. Deze levering
importeert de gesaneerde oorspronkelijke readback van run **47133974075** naar
het bestaande 47-postenregister. Zij voert geen PG/Auth, CLI-stack, CI-installatie,
GitHub-verzoek, hosted Supabase of JIT uit. De gebruikte poging blijft verbruikt.

## Wat nu uitvoerbaar is

Nieuwe map `_offline/phase6e11/account_observation_v1/`:

- `import_observation.py`: alleen lokale bestandslezing, exacte bytecontrole,
  herberekening en create-only uitvoer. Geen imports van uitvoerende probecode.
- `bindings.json`: exacte publieke/private bronbinding, zes bestaande inputhashes,
  originele archive- en memberhashes. Dit is een gereviewde vaste runbinding,
  geen caller-supplied toestemming voor willekeurige bewijzen.
- `test_import_observation.py`: pure tests met de behouden gesaneerde inputs.
  Ontbrekende originele inputs falen; tests maken geen vervangende receipts.
- `retained-run-47133974075.json`: werkelijk gegenereerde import, inclusief alle
  47 post-ID's, waarnemingsverwijzingen, onveranderde open status en volgende
  bronacties uit het bestaande register.

De importer controleert de 13 manifestbronnen als bytes, de workflowhash, de
publieke broncommit `e246deb82ae1234d7d35cd750980afa6cd97dec6`, private commit
`0dda67a684a3c47a736a96bf848966381fee890c` en run/attempt 47133974075/1.
Hij herberekent de producer-canonieke result-memberhash en vergelijkt die met de
behouden oorspronkelijke memberhash. Archive-download/retentiecontrole worden
**niet opnieuw uitgevoerd**. De oorspronkelijke private hashes blijven
verwijzingen naar Mains eerdere readback, geen nieuwe private opslagclaim.

| Binding | SHA256 |
|---|---|
| Gesaneerde readback | `8b74f6c31e936d0cba7a1291cba7da32e9a7e7303e2896a26cea65529245ab9c` |
| Oorspronkelijke result.json-member | `53e3eeeb8e09b8638574df0297f79220cad842ce3c36c3d7dfca8df96aede18a` |
| Bestaand 47-postenregister | `9e37b9d0ef27392b3172ab99302956e0d725f92023724e8c48697e2d943e7d7c` |
| Nieuwe bindings.json | `4d01c84f2837ed2086200e6db3b45abe164a472a2aecbc14b541b366d709366c` |
| Importerbron | `e4c4c13f97e3c391cd3d601746be31873e25aa40ca194e0ba18641bcaba13675` |
| Nieuwe importuitvoer | `35b8d5e0757aeaaecf86feff3ff0d93352ffe580e373e975e14c26db522a6875` |

## Waargenomen eenheden, geen nieuwe maxima

| Klasse | Waargenomen | Betekenis |
|---|---:|---|
| Dockerwerk | 41 | Inclusief onzekere dispatch 14; niet teruggeboekt |
| Dockercleanup | 19 | Bevestigde oorspronkelijke cleanup-events 47–65 |
| Auth HTTP | 4 | Health/create/login/delete; ieder oorspronkelijke status 200 |
| OpenSSL | 1 | Afzonderlijke externe programmadispatch |
| psql-dispatches | 6 | Subset van Dockerwerk, **niet nogmaals optellen** |
| SQL-tekstslots | 20 | Bronreservering: setup15 + vier numerieke readers + één afwezigheidsquery |

De 65 outer-dispatchevents zijn geen 65 SQL-commando's. De 20 tekstslots zijn geen
gemeten totaal aan interne SQL. De importer kent aan geen van deze waarnemingen
een nieuwe bovengrens of hosted-equivalent toe. De eerdere afzonderlijke
uitvoeringslimieten blijven historische bronvoorwaarden, geen nieuw runbudget.

| Behouden venster | Getrackte calls | Getrackte Auth-calls | pg_stat_wal-delta | LSN-delta |
|---|---:|---:|---:|---:|
| before_migrate → after_migrate | 615 | 614 | 1309053 | 1326304 |
| after_migrate → after_actions | 58 | 56 | 64 | 8960 |
| after_actions → after_auth_stop | 1 | 0 | 8703 | 0 |

Resetepoch bleef gelijk, deallocaties waren nul en de vier getrackte snapshots
hadden nul tijdelijke blokken. Dat bewijst geen nul IO buiten deze statistiek-
dekking. WAL en LSN rapporteren verschillende vensters; ze worden niet bij elkaar
opgeteld of gebruikt als volledige WAL-toerekening. De eindquery bevestigde
users=0/sessions=0; cleanup blijft brongebonden producerbewijs, geen nieuwe
inspectie van de inmiddels verwijderde runner.

## Concrete aansluiting op 47 posten

**14 posten krijgen relevante waarnemingsverwijzingen; 0/47 posten worden hiermee
volledig gesloten.** De overige 33 krijgen expliciet `not_exercised_as_this_cost_post`.
Een verwijzing is geen extra kostenboeking; overlappende vensters worden nergens
opgeteld per post.

- Drie `auth.create.*`-posten + root auth_create: één accountaanmaak is relevant,
  maar bewijst niet de drie verschillende rol-/volgorde-/foutbovengrenzen.
- Drie `auth.engine.*:delete`-posten: één accountdelete plus numerieke afwezigheid
  is geen bewijs voor iedere oorspronkelijke rolgebonden cascade en lost-replytak.
- `auth.health`: HTTP-resultaat bekend; interne SQL blijft onbekend binnen het
  samengestelde after_migrate→after_actions-venster.
- auth_start/stop en bijbehorende roots: brongebonden migratie/actie/stopvensters,
  geen volledige initdb-, driver-, achtergrond- of PG-shutdownkosten.
- platform_install en root: outer Dockerwerk/cleanup bekend voor deze microstack,
  niet voor de andere platform/reset/CLI/47-migrationpaden.

Alle `accepted_full_upper_bound`-waarden blijven `null`; de oorspronkelijke
normale en veertien foutpadtotalen blijven onbewezen. Bestaande lokale verbeteringen
uit het register blijven staan; hun register wordt niet opnieuw gecompileerd of
overschreven. Ook `actual_meter_requires_2352` blijft zijn bestaande open post:
deze accountwaarneming wijzigt de eerdere onvolledige kernbegroting niet.
De huidige limiet **2349** blijft onveranderd.

## Kleinste resterende meetvraag en beslisgrens

De concrete niet uit deze bestanden terug te halen observatie is de uitsplitsing
van **serve-start + health + create + login + delete + afwezigheidsquery** binnen
één gecombineerd venster. Zie bestaande `account_probe_v1/measure.py:345–374`:
na after_migrate start Auth; pas na alle vier requests en de afwezigheidsquery
volgt after_actions. De readback kan dus geen per-request SQL/WAL leveren.

Een eventueel nieuw, afzonderlijk te beoordelen meetvoorstel zou uitsluitend
die tijdvakobservatie kunnen verbeteren met vijf aaneensluitende numerieke
grenzen: vóór health en direct na health/create/login/delete, vóór de losse
afwezigheidsquery. Hergebruik het bestaande tekstvrije `observe`/`sql`-pad
(`measure.py:252–271`) en dezelfde geïsoleerde één-accountketen. Dat zijn
**vijf extra expliciete observerdispatches/SQL-tekstslots** als alle bestaande
veiligheidsmeetpunten behouden blijven, geen goedgekeurd nieuw maximum.
Een complete nieuwe registerafleiding moet dit, observerbijdrage, cleanupreserve,
looptijd en bronbinding vooraf meenemen; niet simpelweg capaciteit erbij gokken.

Ook deze beperkte meetvariant zou slechts tijdvakken observeren: achtergrond-
werk en asynchrone rapportage verhinderen volledige oorzakelijke SQL/WAL-
toerekening. Initdb/vóór extension, mislukte/ongetrackte utility, shutdown,
driverkosten en de volledige app-/foutketen blijven aparte bron-/meetgaten.
Zonder gerichte bronafleiding van de gepinde handler/startup/shutdown kan een
nieuwe identieke snapshotproef die poorten niet sluiten. **Geen nieuwe uitvoering
is hier voorbereid als runnable workflow of aangevraagd/gestart.**

## Lokale verificatie en reproduceerbaarheid

36/36 pure tests PASS, nul skips, 0,203 s in `tests-r2.txt`; de eerdere 35-testuitvoer
blijft behouden, niet opgeteld. Tests toetsen onder meer run/source/attemptbinding,
hashwijzigingen van alle zes inputs, gewijzigde kandidaatbytes, ontbrekende input,
wijziging tijdens lezen, ontbrekende/dubbele events, behoud van event14,
boolean-vs-getal, Auth-close-onzekerheid, ontbrekende meetpunten, reset/negatieve
delta, null-vs-nul, geen kostenpromotie, geen payloadexport en create-only readback.

Uit proofroot, met bestaande Python (geen installatie):

```text
python -B -m unittest discover -s _offline/phase6e11/account_observation_v1 -p test_import_observation.py -v
python -B _offline/phase6e11/account_observation_v1/import_observation.py --root . --output supabase/.temp/account-observation-agent4-20261203/new-local-import.json
```

Output moet nieuw zijn; een bestaande output wordt geweigerd. De zes genoemde
originele inputs en de dertien manifestbronnen moeten aanwezig zijn met exacte
hashes. Ontbrekende private-retentieherkomst wordt niet gereconstrueerd. De
gesaneerde testuitvoer staat onder `supabase/.temp/account-observation-agent4-20261203/`.

Alleen nieuwe bestanden in deze map en dit rapport toegevoegd. Geen bestaande
attemptmarkers, bronbestanden, migrations, frozen bronnen of runtime gewijzigd.
Main verzorgt eventuele review/commit/push. Productwerk loopt onafhankelijk door.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
