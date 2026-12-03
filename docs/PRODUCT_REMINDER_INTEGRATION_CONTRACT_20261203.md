# Reminder-integratie: uitsluitend offline contract

Basis: product `6bad893e7bba8cf021aebb4b96629dd7f2bbd9b8`. Nieuwe bronbestanden:
`_offline/phase6e_server_v1/reminder_integration_contract.py` en
`test_reminder_integration_contract.py`. Bestaande 205 stappen, release-selectie,
Store-defaults, frozen bronnen en eerdere uitvoeringsbewijzen zijn niet gewijzigd.
De bestaande microproef is verbruikt; dit contract geeft geen uitvoeringsrecht.

## Uitvoerbare voorbereiding

`steps(selected_integration_runner.Step)` levert **31 afzonderlijk voorgestelde
stappen**, met de bewust niet toegelaten slice `reminders_UNSELECTED`.
`register(Step)` geeft selectors, rollen, workspace, verwachte foutcodes,
replaybinding, foutpunten en onbekende kosten als machineleesbare waarden terug.
Er wordt niets aan `selected_integration_runner.steps()` toegevoegd.

| Voorgestelde groep | Aantal | Concrete controle |
|---|---:|---|
| Default-off | 2 | Beide reminderacties geweigerd vóór Auth/DB |
| Nieuwe synthetische fixture + member read | 2 | Apart owned B; bestaande `reminder_fixture.seed(D.initial('B'), 'reminderdue1')`; alias is geen Auth-identiteit |
| Preferences, refresh, relogin, readback | 4 | Zelfde namespace, fysieke plannen/historie/registraties intact |
| Trainer en vreemde workspace | 4 | A-trainerprojectie zonder reminders; writes/foreign reads exact geweigerd |
| No-op, exacte replay, gewijzigd duplicaat, stale CAS | 4 | Originele request-id/expected/payload; nieuwe no-op behoudt eigen receipt |
| Vier rollbackpunten | 4 | `after_head`, `after_revision`, `after_receipt`, `after_outbox` |
| Seen, replay, nieuw duplicaat, refresh | 4 | Eén ledgeraanvulling; nieuwe consume geweigerd |
| Verlopen sessie/read/replay en herlogin | 3 | Sessieliveness blijft vóór replaylookup |
| Consent intrekken, oude replay, read | 3 | `consent` heeft voorrang; historisch ledger niet herschrijven |
| Cleanup | 1 | Exact id→member/owner + fixture_run, beschermd control en onafhankelijke afwezigheid |

`check_state` controleert de verkregen nameting zelfstandig tegen de voormeting en
de vooraf vastgelegde kandidaat; geen domeinverwachting wordt als werkelijke
nameting aangevoerd. `assess` houdt mismatchmetadata gesloten, zodat een toekomstige
caller de after-pair kan opslaan vóór stoppen. `check_writes` en `check_outbox`
controleren ook werkelijke outboxuitkomsten en auditvolgorde/key/actor/transactie.
Een reminder-no-op kan een bestaand event laten verlopen; een ontbrekende actuele
notice kan via bestaande `outbox.changes` een INSERT veroorzaken. Dus geen
onvoorwaardelijke claim nul outboxwrites. Normalisatie van outboxkolommen vereist
eerst onafhankelijke runtime-workspacebinding; gegenereerde timestamps worden niet
uit dit contract afgeleid.

## Lokaal bewijs en grenzen

Historische eerste bron: **20/20 PASS, 0 skips**, 7.996 s unittest / 8.203 s wrapper:
`supabase/.temp/reminder-contract-agent2-20261203/r2/receipt.json` en `stdout.txt`.
De 12 vastgepinde bronankers en twee nieuwe bestanden bleven gelijk tijdens de run.
Dit is **FAKE_CONTRACT_PASS**, geen server-, RLS-, concurrency-, Auth- of cleanupbewijs.
Tests gebruiken daadwerkelijke pure domeinregels en Store/protocolcode met
SQL/Auth-doubles. Relogin is alleen een gesimuleerde andere sessieclaim. De vier
rollbackprefixen en onzekere COMMIT + sluitfout worden via die echte codepaden
getest; een onzekere dispatch blijft belast en behoudt de primaire fout.
R1 blijft bewaard: één negatieve test zette `review=None` opnieuw op `None`;
de testinput is gecorrigeerd, niet de productlogica.

De sessiecontrole blijft exact `auth.sessions.id AND user_id AND not_after > now()`
op iedere read/execute/replay; accountverwijdering alleen bewijst geen tokenintrekking.
Er is geen Auth-configuratie of schemawijziging. Klok/dagtests gebruiken bestaande
policy met expliciet synthetische input: niet verschuldigd, verlopen bron,
dezelfde dag/categorie, zonewijziging zonder reset, volgende lokale dag, DST-gap/fold.
Er is geen toegelaten runtime-klokhook en geen geschreven klokwijziging. Een gedateerde
voedingsherinnering wordt niet gefabriceerd wanneer de bron ontbreekt.

Open vóór echte integratie: reminderselectie/opt-in, owned fixture + originele
sessieproducenten, echte refresh/relogin, onafhankelijke rows/audit/terminalparen,
klokbron indien gewenst, exacte cleanup en volledige reserveberekening. Alle echte
Auth/SQL/native/read/audit/outbox/WAL/IO/cleanup/tijdkosten blijven **None**.
Cap 2349 wordt niet veranderd; `READY=false`, `execution_allowed=false`.
Main verzorgt eventuele toekomstige inventorybinding; de huidige bronankers zijn
geen volledige release-closure of uitvoeringstoelating.

## Reproductie en bronfreeze

Vanuit de productroot, met `FMZ_NODE` naar de bestaande Node-runtime en
`PYTHONDONTWRITEBYTECODE=1`:

```powershell
python -B -m unittest discover -s _offline/phase6e_server_v1 -p test_reminder_integration_contract.py -v
```

Werkelijk gebruikte wrapper: `supabase/.temp/reminder-contract-agent2-20261203/r2/run.py`.
Deze schrijft create-only receipts; niet hergebruiken om historische output te overschrijven.

| Bron | SHA256 |
|---|---|
| reminder_integration_contract.py — gecorrigeerd | `ad069ac3fbf624d6e6e12ea6af835222afe6f0787bde2b6ba33fe502fbd467f3` |
| test_reminder_integration_contract.py — gecorrigeerd | `9ccbc941fd5225dec344dcaa3829d949a8eb7dbeefd479fe41c7d698a059e107` |
| Historisch Agent2 r2/receipt.json | `a3ab84767e87031540a6c79efcc9cde67f373cda9deb30e0c86f0a0fc86cb0ca` |
| Agent4 r2/receipt.json — gecorrigeerde bron | `b7312c2b965d14139ab17ce674eda31d51b6f024611e35bae1129e48d7e2cf7a` |

## Twee onafhankelijke reviewbevindingen hersteld

Agent4 heeft uitsluitend dit contract en zijn testbestand gecorrigeerd:

1. Recursieve type-strikte JSON-vergelijking voorkomt dat `True`/`False` als
   `1`/`0` gelden, ook in geneste data, namespaces, auditgeschiedenis, no-op,
   kandidaatscope, beschermde cleanupdata en objectkeys. Niet-JSON-keys,
   tuples, NaN en Infinity worden afgewezen. Alleen de bestaande genormaliseerde
   SQL-outboxvergelijking accepteert daarnaast echte `datetime`-waarden; deze
   worden zonder stringconversie of timezoneverschuiving exact vergeleken.
2. Audit-`xid` moet een positieve decimale **string** zijn vóór de controle dat
   alle writes dezelfde transactie hebben. Dit volgt uit het bestaande
   `audit.xid text not null` en `pg_current_xact_id()::text` in
   `20261014105919_phase6e_synthetic_server_candidate.sql:57,88` en de outboxtrigger
   `20261014160019_phase6e_local_outbox.sql:58`; de selected runner gebruikt hetzelfde
   stringformaat. De SQL-double gebruikt nu `'7'` in plaats van integer `7`.
   Ontbrekend, None, booleans, integers, floats, nul, whitespace, voorloopnul,
   tekens en gemengde transacties worden afgewezen. Geen schema is gewijzigd.

Definitieve gerichte run: **33/33 PASS, 0 skips**, 7.674 s unittest / 7.829 s wrapper.
Originele output en receipt:
`supabase/.temp/reminder-contract-agent4-20261203/r2/{stdout.txt,receipt.json}`.
De 12 oorspronkelijke bronankers plus beide gewijzigde bestanden waren vóór/na
identiek. Agent4 r1 (32 tests vóór de extra cleanup-typecasus) blijft eveneens
behouden; de aantallen worden niet opgeteld.

Dit blijft **FAKE_CONTRACT_PASS** met echte lokale domein/Store/protocolcode en
SQL/Auth-doubles, zonder netwerk, stack of serverbewijs. De 205 geselecteerde
stappen, 31 niet-geselecteerde reminderstappen, bestaande bronpins, onbekende
kosten (`None`), `READY=false` en `execution_allowed=false` blijven ongewijzigd.

Code is stabiel voor Main-review. Geen stack, netwerk, browser, PG/Auth, CI,
commit of push uitgevoerd voor deze voorbereiding.
