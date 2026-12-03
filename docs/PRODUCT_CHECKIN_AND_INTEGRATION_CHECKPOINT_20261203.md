# Check-in afronden en integratievoorbereiding

3 december 2026. Productbranch vanaf `03897e383ca9d3f4b9eb0eafbb3bba2776415c9a`.
Geen main-merge, Pages-release, nieuwe componentpoging of hosted Supabase-handeling.

## Nieuwe gebruikershandeling

Een lid kan de laatst opgeslagen herstelregistratie controleren en bewust als
check-in afronden. Het venster toont datum, waarde en exacte registratieversie.
Onbewaarde velden worden niet stil opgeslagen of weggegooid. Annuleren bewaart
invoer; ontbrekende registratie blokkeert. Een gewijzigde opgeslagen versie vraagt
opnieuw afronding. Afzonderlijke voorstellen, goedkeuring en toepassing blijven
ongewijzigd. Dit voltooit geen dag, workout of medisch herstel.

De bestaande cohesion-preview gebruikt gesimuleerde HTTP/Auth en procesgeheugen.
Dat is geen duurzame lokale PostgreSQL-opslag, fysieke telefoontest of nieuwe
backendintegratie. UI, fixture en tests zijn dezelfde productkandidaat; geen
nieuwe losse demoapp.

## Gevonden en herstelde bronbindingsfout

De eerste selectie (778 pure/fixturetests en 458 browserchecks) slaagde op haar
scope. Extra bronreview vond vervolgens een P2: drie samen vervalste maar onderling
consistente sourceHash/review.source/audit.source-waarden konden worden geaccepteerd.
De oorspronkelijke resultaten blijven als eerdere bronversie bewaard.

Afronden verandert de bronrevisie, maar niet noodzakelijk de materiële bronhash.
De nieuwe controle berekent daarom de exacte verwachte hash opnieuw met de
bestaande canonicalisatie en UTF-8/SHA256. Afgeleide record.source wordt eerst
gecontroleerd en daarna uit het ruwe materiaal verwijderd. Beide asynchrone
callers wachten en controleren sessie/current opnieuw vóór adoptie of melding.
Digestfouten, tussentijdse sessiewissels of gecoördineerde hashvervalsing bevestigen
geen afronding. De reviewer heeft de correctie bronmatig gesloten; finale
uitvoering wordt hieronder uitsluitend met echte receipts vastgelegd.

## Integratiecode, geen uitvoeringstoelating

- 186 voorbereide stappen, waaronder 19 eerdere en 13 nieuwe voedingsstappen.
  Zes intake/afwijzingsparen en één nieuwe intake-reset behouden historie. De reset
  is geen terugdraaien van bronrevisies. De daadwerkelijke nameting wordt duurzaam
  bewaard vóór stoppen bij mismatch. Doelverval blijft pure klokdekking: de app kan
  eerder expired_source melden, de voedingsvalidator afzonderlijk expired_target.
- Opt-in native lifecycle-observer en strikte eventvalidator onderscheiden
  connect, SQL, COMMIT/ROLLBACK en close. Standaard SQL-schema/telling blijft
  behouden. Driveruitkomsten zijn geen server-commit- of afwezigheidsbewijs.
- Main: 241 gerichte contract-/security-/protocoltests PASS, 0 skips, 71,781 s;
  63 bron-/beveiligingsinventarischecks PASS, 23,250 s. Bronnen voor/na gelijk.
  De afzonderlijke 42 protocoltests overlappen de 241 en worden niet opgeteld.

De volledige gate-adapter, actuele echte Auth/PG, producer-/cleanupbinding,
interne SQL-kosten en volledige WAL-dekking blijven open. Historische 47
kostenposten worden door deze code niet tot gemeten bovengrenzen gepromoveerd.
Maximaal 2.349 blijft ongewijzigd. De gebruikte healthpoging blijft verbruikt,
OBSERVATIONS_ONLY en geen accountflowbewijs. Geen nieuwe dispatch toegestaan of
uitgevoerd; 6E-11 READY=false.

## Finale verificatie

De finale bron is zonder verdere codewijziging gecontroleerd. De suites zijn
afzonderlijke controles, geen opgetelde maat voor appvoltooiing.

| Selectie | PASS | Bewijssoort | Duur (s) |
|---|---:|---|---:|
| ui-r2 | 790 | pure UI/domein/fixture | 17.266 |
| contracts-r1 | 241 | Python-contract/security/protocol doubles | 71.781 |
| inventory-r1 | 63 | bron- en beveiligingsinventaris | 23.250 |
| checkin-r2 | 494 | check-in, synthetische HTTP/Auth-browser | 37.985 |
| nutrition-r2 | 509 | voeding, synthetische HTTP/Auth-browser | 34.047 |
| recovery-r2 | 337 | herstel, synthetische HTTP/Auth-browser | 33.406 |

Alle tests: nul failures/skips. Browser: NL/EN/DE, licht/donker, 375/1440 px, toetsenbord en foutpaden; herstel ook 200% zoom. Telefoonformaten zijn geemuleerd; geen fysieke owneracceptatie geclaimd. De scripts stoppen uitsluitend hun eigen tijdelijke preview. Bronnen voor/na gelijk. Screenshots van de definitieve check-in zijn visueel gecontroleerd.

Originele lokale receipts: `supabase/.temp/product-continuation-20261203/<selectie>/receipt.json`; bronhashes en oorspronkelijke uitvoer blijven daar intact. Geen ruwe native/Auth/WAL-artefacten worden gepubliceerd. Receipt-SHA256:

- `ui-r2`: `5caae8b75bab7efeae10c62cfd19bd93e7881ffea7fe30e3d12e5d950860a2e3`
- `contracts-r1`: `dcd1acee89e2bf6be8f7d2992811e53ada0c22a21fc728df1bb8f3dd4167e8ee`
- `inventory-r1`: `1afcb260ddcb8a73dade3a6e3e6f044f3cd99b8d7e02e3b7b910a3f0a1a45800`
- `checkin-r2`: `d9d3b0d128a1e48705dc02cdebd7235cc10b14b61ba728611b7d3990c017a541`
- `nutrition-r2`: `a5e3e04677a31abc532826cf2f5d55737e3ad983fafac540ab9a0869cf26fe92`
- `recovery-r2`: `d81b22266f02d0b0bc6ce425efe7366aa829c0841f7ea7305e5071dd8d39cbd6`

Behoudcontrole `preservation-after-tests.json`: 152 publieke assets in beide werkbomen byte-identiek, vijf oorspronkelijke canonical wijzigingen behouden, vier uitgevoerde meetkandidaten ongewijzigd en 40 gecontroleerde historische receipts intact. Frozen domein-/store-/migrationbronnen zijn niet gewijzigd. Geen algemene opschoning.

Belangrijkste definitieve codehashes (SHA256):

- `panels.js`: `58472f1a35b914dec3263ff760af5a7874dfdf3c613185a464c843e1a5f51d45`
- `ui.js`: `a2691b72a09018e231cd627563cb711f0c54d91d062a1144fd5e29cec3307994`
- `meal_moment_preview.cjs`: `60e90dfd5f37933b6609e4a56f85679dfc0b331be60aade898a636b8dbb49c59`
- `protocol.py`: `5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d`
- `selected_protocol_terminal.py`: `1d0128899595d4f457a44042f1465496c8e44050274620837846071f7c10194e`
- `selected_nutrition_negative_contract.py`: `e760f55a8ff03412a37695f13f311aab9f334e6123594aee6594637738393411`
- `selected_integration_backend.py`: `463e3e3767e9690c5bec7ce14613c257f9d9da92e2a7e8605e32775876275ce2`
- `selected_integration_runner.py`: `94f351a72a6133f1812e731d8ab21eec58af257bf2f0ff500c1d05b7ebcb7ef2`

## Volgende uitvoering en grenzen

De nieuwe check-in werkt in dezelfde lokale productpreview: Herstel -> opgeslagen waarde controleren -> deze registratie afronden. Een nieuwe rijversie vraagt een nieuwe afronding. Voeding en herstel behouden hun bestaande bewaar-/voorstelroutes.

De volgende integratiestap is de resterende gate-methoden met originele Auth-, serverterminal-, kosten-, WAL- en cleanupbewijzen verbinden en vervolgens een concrete brongebonden uitvoeringskandidaat toelaten. De standalone lifecyclelezer sluit die gate niet. Geen nieuwe poging wordt automatisch gestart. Productcode en gecontroleerde voorbereiding worden alleen naar `product-parallel-next` gepusht; main, Pages en hosted blijven ongewijzigd.


External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
