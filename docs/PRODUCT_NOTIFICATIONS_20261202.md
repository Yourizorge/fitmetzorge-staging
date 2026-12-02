# Brongebonden meldingen bekijken

## Vooraf gekozen scope

Basis `6c93f20`, één gebruikershandeling: open een bestaande in-appmelding, bekijk de bijbehorende feiten of het exacte actuele voorstel, en markeer afzonderlijk als bekeken. Het masterplan beschrijft de in-appinbox als huidige meldingenroute (`MASTER_BUILD_PLAN.md`, regels 710–724); de huidige kandidaat had alleen een directe `notice_seen`-knop op Vandaag. De bestaande instellingenroute verwijst al naar Vandaag.

`outbox.py:desired/changes/visible` en `store.py:execute` blijven autoriteit: bekeken wijzigt outbox/receipt, niet de plan- of werkruimteversie. UI-broncontrole is geen autorisatie. Geen nieuwe voorkeuren, retentie, push, automatische bevestiging of toepassing.

Schrijfgebied: `panels.js`, `ui.js`, `ui.css`, bestaande `meal_moment_preview.cjs`, gerichte nieuwe pure tests/browserrunner en dit rapport. Geen backend/protocol/CI/release/registerwijzigingen. Main beheert broninventaris en echte browsercontrole.

## Uitgevoerd

- Meldingskaart opent een leesdialoog. Begrijpelijke titel/status/feiten staan voorop; technische workspace-ID, bronhash, versie en serververvaldatum zijn ingeklapt onder Brondetails. Labels zijn NL/EN/DE.
- `records_changed` toont alleen feiten bij dezelfde bronhash én een huidige interne melding met dezelfde ID. Een ontbrekende vergelijkingswaarde wordt niet aangevuld. `proposal_pending` koppelt alleen bij de exacte eventhash van `{source,kind,target,base}` zoals `outbox.key`, inclusief Python ASCII-escaping. Niet-ondersteunde getalencodering geeft geen koppeling.
- Pending/seen kunnen naar passende bronnen verwijzen. Expired/superseded/withdrawn/declined/applied blijven alleen leesbaar. Openen, sluiten en navigeren markeren niets; een voorstel openen bevestigt/toepast niets. De bestaande navigatieguard blijft actief.
- Alleen de afzonderlijke markeerknop gebruikt `notice_seen`. Succes vereist teruggelezen `seen`, dezelfde actor/werkruimte/event/bron/vervalwaarde, onveranderde state en dezelfde werkruimteversie. HTTP200 alleen is onvoldoende. De algemene expliciete retryroute gebruikt deze controle ook. Een onzekere aanvraag behoudt exact zijn bestaande request; er komt geen automatische herhaling of tweede markering.
- Dialogen zijn gebonden aan de gelezen view en sessie-epoch. Async broncontrole controleert dit opnieuw; sessieverlies verwijdert de oude privé-UI. Een bestaande lokale IndexedDB-draft of andere pending aanvraag wordt niet verwijderd.

## Gedeelde Route A-preview

Op aanvullend verzoek van Main delen `routea`/`trainer` en `trainee1..6`/`coach1..6` binnen **alleen** profiel `cohesion` dezelfde werkruimte, met verschillende synthetische actor-ID's. De trainer krijgt de beperkte projectie uit `store.read`, zonder ledenfeiten/intake/outbox. Overige previewprofielen blijven gescheiden en ongewijzigd in bevoegdheden.

De fixture vult de bestaande ontbrekende synthetische herstelregel via `D.transition(recovery)`. Dit levert het bestaande check-invoorstel. De gebruiker doorloopt lidbevestiging → trainergoedkeuring → afzonderlijke toepassing. Daarna kan een toegestaan check-inmoment wijzigen en, na dezelfde goedkeuring, worden toegepast. Herstellen van de eerste geldige cadence vraagt opnieuw beide goedkeuringen en maakt een nieuwe versie; originele historie en fysiek trainings-/voedingsplan blijven intact. Het ongeldige oorspronkelijke plan wordt niet als herstelbare bron gepresenteerd of geforceerd.

De preview-outbox is een **expliciete procesgeheugen-double** van bestaande `outbox.py`-regels. Tests voeren onafhankelijk de originele pure Python-functies uit voor eventhashes, echte domeinreview, Unicode en lifecycle-uitkomsten. Dit is geen PostgreSQL-, echte Auth-, RLS- of duurzaamheidsbewijs.

## Tests en bronfreeze

Finale selectie: **351 pure tests PASS, 0 failures, 0 skips**, circa 14,34 seconden. Nieuwe meldingen- en Route A-tests plus gerichte bestaande navigatie/workout/consent/maaltijd/historie/sessie/queue/trainer/verbindingregressies. Geen optelling met eerdere runs.

- Originele receipt: `supabase/.temp/product-notifications-20261202/agent3/tests-r4.json`, bijbehorende `tests-r4.stdout.txt` en `tests-r4.stderr.txt`. Python- en Nodepaden, argv en bronhashes staan daarin.
- R1/R2/R3 blijven bewaard: negatieve test wijzigde eerst per ongeluk naar dezelfde waarde; de nieuwe pure Python-testbrug had daarna een syntaxisfout. Beide zijn gecorrigeerd zonder productieguards te verzwakken.
- De pure R4-selectie is volledig groen. De in dezelfde wrapper gecontroleerde nieuwe browserrunner had nog een dubbele lokale variabelenaam. Alleen die browservariabele is daarna hernoemd; afzonderlijke syntax/require-receipt en manifest binden die correctie. Geen UI/previewwijziging na R4.
- Main-browsercontrole: **348 checks PASS**, zes NL/EN/DE × licht/donker × 375/1440-combinaties, 200%-zoom, toetsenbordfocus, bbox-controles, known rejection, lost reply/exact retry, mismatched readback, 401, accountwissel en de gedeelde Route A-gebruikersketen. Echte headless Microsoft Edge; telefoonformaten zijn geëmuleerd, geen fysieke ownertest.
- De eerste Main-run vond een echt hoogteprobleem bij 200% CSS-zoom. De nieuwe dialoog gebruikt nu dezelfde dubbele viewport-/percentagebegrenzing als de bestaande bevestigingsdialogen. De oorspronkelijke foutafbeelding blijft bewaard. Een daaropvolgende lokale wrapperstart had een verkeerd rootpad en kwam niet aan de browser toe; ook die wordt niet als applicatietest geteld.
- Finale Main-receipt: `supabase/.temp/notices-main-20261202/r3/receipt.json`, 49,031 seconden, zeven screenshots, dezelfde UI-bronhashes vóór/na en het eigen testpreviewproces afgesloten. Main heeft de Nederlandse mobiele dialoog en Engelse 200%-zoomafbeelding visueel gecontroleerd. De ingezoomde dialoog blijft scrollbaar en de knoppen bereikbaar.
- Aanvullend **45 broninventaris-/CI-profieltests PASS** na het toevoegen van deze bronnen aan de bestaande inventaris. Dit zijn afzonderlijke controles, geen opgetelde maat voor appvoltooiing. Receipt: `supabase/.temp/notices-main-20261202/inventory-r1/receipt.json`.

Voor de nieuwe pure test stelt de runner `FMZ_PYTHON` expliciet in op de bestaande Python-executable (zonder installatie); anders gebruikt hij `python` op PATH. De Python-subprocess is geïsoleerd (`-I -B -X utf8`), importeert uitsluitend de bestaande pure outboxmodule en start geen server/database.

## Interactieve review (maximaal tien stappen)

1. Vanuit deze productworktree: `node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18786 --profile=cohesion`. Stop alleen dit eigen proces met Ctrl+C; laat oudere previews staan.
2. Open `http://127.0.0.1:18786`. De banner meldt synthetische HTTP/Auth, uitsluitend servergeheugen, geen database/duurzame opslag.
3. Log in als `notice1@example.invalid`, wachtwoord `fixture-only`. Vandaag toont actuele en expliciet historische testmeldingen.
4. Open Registraties bijgewerkt. Bekijk feiten en optionele Brondetails; Escape/sluiten behoudt status. Markeer afzonderlijk en controleer de teruggelezen status zonder planwijziging.
5. Open Voorstel beschikbaar → Exact bijbehorend voorstel openen. Dit verzendt geen bevestiging/toepassing. Oude/terminale meldingen bieden die actie niet.
6. Wissel naar `trainee1@example.invalid` (zelfde fictieve wachtwoord), open Voorstel en bevestig als lid. Toepassen vóór trainergoedkeuring moet mislukken zonder planwijziging.
7. Log uit/in als `coach1@example.invalid`, open dezelfde werkruimte/Voorstel, keur goed. Log opnieuw in als trainee1 en pas afzonderlijk toe.
8. Kies onder Herstel het andere toegestane check-inmoment, doorloop dezelfde lid/trainer/toepassingstappen. Historie → herstelvoorstel voor de eerste geldig toegepaste versie → opnieuw beide goedkeuringen → nieuwe versie.
9. Browsercommando: `node _offline/phase6e_server_v1/notification_review_browser.cjs http://127.0.0.1:18786 <bestaand-playwright-pad> <worktree/supabase/.temp/output> msedge [--first]`. Main voert dit uit; geen browserinstallatie. Browseraccounts worden gebruikt/gewijzigd: gebruik een verse preview voor een herhaling, niet oude teststate als nieuwe baseline.
10. Voor een onaangeroerde handmatige Route A-review na browsercontrole: `routea@example.invalid` en `trainer@example.invalid`; het duo heeft een eigen werkruimte. Alleen gecontroleerde code/docs naar Git, ruwe receipts blijven ignored.

## Integratiegrens

Werkelijke integratie blijft **INTEGRATION-PENDING**. Geen PG/Auth/hosted/componentrun, geen applicatieruntime/protocol/backendwijzigingen, geen activering van 6E21 of nieuw push-/voorkeuren-/retentiebeleid. Main heeft de drie test/browsernamen aan de bestaande broninventaris toegevoegd. Commit/publicatie blijft een afzonderlijke gecontroleerde handeling; dit rapport vervangt niet het integratieregister.
