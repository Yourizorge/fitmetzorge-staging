# Werkruimtetoestemming intrekken met gevolgencontrole

Productbasis: `d13f5db664f78f88745998866411bf0f344e700a`, branch
`product-parallel-next`. Nieuwe commit/push uitsluitend door Main.
Masterplan: `MASTER_BUILD_PLAN.md:1158`, Account & Privacy. De selectie vóór
implementatie staat in `PHASE6E_SERVER_INTEGRATION_REGISTER.md`.

Een lid kan nu vanuit Account de toestemming voor de gekozen werkruimte
intrekken na het lezen van de gevolgen. Alle bestaande intrekknoppen gebruiken
dezelfde dialoog. Openen, annuleren en Escape versturen niets en behouden invoer;
annuleren herstelt de focus. Alleen expliciete bevestiging verzendt de bestaande
`revoke`-actie. Er is geen nieuwe autorisatie of backendroute toegevoegd.

De controle bindt actor, werkruimte, sessie-epoch en oorspronkelijke bronversie.
Een bevestigde eindstatus vereist een passende nieuwe herlezing met versie +1
en ingetrokken toestemming. Een verloren antwoord of mislukte herlezing blijft
onzeker; er volgt geen automatische nieuwe aanvraag. Een bestaande onzekere
andere actie wordt niet vervangen. De bestaande expliciete retry behoudt dezelfde
aanvraag. Lopende verzending voorkomt dubbel bevestigen; 401 wist de account-UI.

Historie en lokale concepten blijven behouden. Een ingetrokken concept kan niet
worden verzonden. Intrekken is geen accountverwijdering, uitloggen, heractivering
of wijziging van afzonderlijke Health-/AI-/foto-/trainertoestemmingen. Trainerrollen
krijgen geen intrekknop voor leden. De bestaande domein-/serverregels zijn intact.

## Bewijs en grenzen

- **132 pure tests PASS, 0 fouten, 0 skips**, Node-duur 7,510s. Selectie:
  `consent_review.test.cjs`, `meal_moment.test.cjs`, `account_center.test.cjs`,
  `offline_queue_ui.test.cjs`. Browser-JavaScript syntaxcheck exit 0.
- **250 echte Edge-browserchecks PASS**, inclusief 10 regressiechecks langs de
  eerdere vijf verbeteringen en 35 geometriechecks. Zes NL/EN/DE licht/donker,
  mobiel/desktop-combinaties plus desktop CSS-layoutzoom 200%; zeven screenshots.
  Main bevestigde visueel de mobiele eenkolomslayout, koppen en bereikbare knoppen,
  inclusief zoom. Browser exit 0, bron vóór/na identiek.
- Geen optelling met de eerdere 131/215. De oorspronkelijke 215-checkrun blijft
  bewaard als **functioneel PASS / visueel FAIL**: de UUID drukte de labels tot
  letterkolommen. Alleen de consentmodal-CSS en gerichte layoutasserties zijn
  daarna gecorrigeerd. Beide gridkolommen zijn begrensd, mobiel gebruikt één kolom,
  UUID's breken binnen de beschikbare breedte en de dialoog is begrensd/scrollbaar.

Originele lokale bewijsbestanden staan uitsluitend in genegeerd `supabase/.temp/`:

- Pure receipt: `supabase/.temp/agent-product-consent-20261202/tests-layout-r1.json`,
  met `tests-layout-r1.stdout.txt` en `tests-layout-r1.stderr.txt`.
- Actuele browser: `supabase/.temp/health-followup-20261202/main/browser-20261202T171435Z/receipt.json`
  en `stdout.txt`. Screenshots in dezelfde map, onder andere
  `consent-0-light-375-review.png` en `consent-1-light-1440-zoom200.png`.
- Historische visuele afkeur: dezelfde Main-map onder `browser-20261202T171109Z/`;
  receipt en screenshots ongewijzigd behouden.
- Actuele hash-/bestandenlijst: `supabase/.temp/agent-product-consent-20261202/MANIFEST-final-r3.json`.

Dit bewijst echte UI-interactie en echte IndexedDB voor de bestaande conceptflow.
HTTP en Auth zijn gesimuleerd; de bestaande pure domeintransities en idempotency
van de preview leven alleen in procesgeheugen. Eén expliciete synthetische
bronwijziging maakt het conceptconflict reproduceerbaar. De kleine vijf-flowroute
is onderdeel van de 250, geen afzonderlijk extra totaal.

**Echte actuele integratie blijft INTEGRATION-PENDING.** Nog nodig: de bestaande
serveractie met echte toegestane Auth/PG, duurzame opslag/herlezing en
account-/werkruimte-isolatie op dezelfde actuele bron. Oudere PG/Auth-resultaten
promoveren deze gewijzigde bron niet. Geen PG/Auth-stack, hosted verzoek, CI-run,
publicatie, nieuwe migratie of wijziging van 6E-21/real-member AI uitgevoerd.

## Lokale preview

Vanuit de productwerkboom, met de bestaande Node-runtime:

```text
node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18778 --profile=consent
```

Alleen `http://127.0.0.1:18778` op de uitvoerende machine. Main beheert de lopende
preview; start geen tweede instantie op dezelfde poort. Stop uitsluitend deze
preview met Ctrl+C in zijn eigen terminal. Bestaande previews blijven staan.
Fictieve login voor de huidige ownerreview: `member@example.invalid` /
`fixture-only`. Dit account is nog ongebruikt in het lopende previewproces;
`consent1` t/m `consent6` zijn door de browsercontrole al ingetrokken. Een
previewherstart is niet nodig. Processtaat is niet duurzaam; IndexedDB is
afzonderlijk echt.

Demonstratieroute:

1. Lees de simulatiebanner en meld aan met de fictieve login.
2. Kies taal en thema; vul bij Intake een waarde in zonder te verzenden.
3. Open de bestaande intrekknop en lees de werkruimte/gevolgen.
4. Annuleer of druk Escape: invoer en focus blijven behouden, geen aanvraag.
5. Ga naar Account en open dezelfde gevolgencontrole.
6. Lees de werkruimte, versie en gevolgen; gebruik bij smalle hoogte de dialoogscroll.
7. Bevestig bewust: de huidige werkruimte wordt in de simulatie ingetrokken.
8. Controleer de nieuwe status en lees de behouden historie; er is geen heractivering.

Main-browsercommando (bestaande Playwright-module en eigen genegeerde outputmap):

```text
node _offline/phase6e_server_v1/consent_review_browser.cjs http://127.0.0.1:18778 <playwright-module> <repo-ignored-output> msedge
```

## Bestanden en overdracht

Onder `_offline/phase6e_server_v1/`: `account_center.js`, `ui.js`, `ui.css`,
`composed_browser.cjs`, `meal_moment_preview.cjs`, `consent_review.test.cjs`,
`consent_review_browser.cjs`, `ci.py`, `release_train.py`.
Documentatie: dit rapport en `PHASE6E_SERVER_INTEGRATION_REGISTER.md`.
CI/source-inventory noemt de nieuwe tests expliciet; er is geen CI gestart.
Publieke runtime-assets, frozen bronnen en domeinimplementaties zijn niet gewijzigd.
Volgende productstap: zodra de uitvoeringsgate dit toestaat, de bestaande
`revoke`-route met echte Auth/PG en duurzame herlezing op dezelfde bron integreren
en toetsen. Deze overdracht autoriseert die uitvoering niet.

Afzonderlijke korte proof-kruisreview: de 12 healthdiagnose-manifestbronnen matchten
manifest `b4b2d4b3621e5bf30e8d3c0c4af612472ae8d9b86a874d19d47bc7f7d1d01568`.
Geen P1/P2 gevonden in de gevraagde bevoegdheden/retry-scope: maximaal één health-GET,
nul Auth-gebruikersaccounts, geen healthretry; setup/owned-cleanup onverruimd.
Dit is geen uitvoerings-GO of volledige toelating. De aparte GO en Main's
eenmalige-pogingadministratie blijven nodig; interne kosten/WAL onbekend,
`READY=false`. Proofbron alleen gelezen, niet gewijzigd of uitgevoerd.
