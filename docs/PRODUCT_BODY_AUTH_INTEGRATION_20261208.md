# Vervolg: lichaamsmetingen lezen en loginbediening

8 december 2026. Productbasis `eea5e06afbdc0b1eeb4c5e3dcd4f88d0fd02c6b1`,
branch `product-parallel-next`. Vier bestaande workers; Main integreert.
Dit checkpoint vervangt geen historische uitslag of owneracceptatie.

## Nieuwe gebruikershandelingen

- Voortgang toont twee expliciete fictieve gewichtsregistraties en twee
  lichaamsmetingen, gekoppeld aan de huidige synthetische account/werkruimte.
  Ontbrekende velden heten Niet vastgelegd; geen nul invullen.
- Wisselen tussen kg/cm en lb/in is alleen een weergavekeuze. De oorspronkelijke
  kg/cm-waarden, bronversie en wijzigingstijd zijn uitklapbaar. Canonical waarden
  veranderen niet; conversiefactoren komen uit de geaccepteerde Phase 5-bron.
  Deze nieuwe weergave rondt maximaal twee decimalen voor presentatie af.
- Een fout wist de oude getoonde feiten, behoudt de gekozen eenheid en biedt
  Opnieuw lezen. Sessie-, account-, werkruimte- en bronwisselingen blokkeren oude
  antwoorden. Een trainer krijgt geen nieuwe lichaamsgegevensweergave.
- Tijdens aanmelden of uitloggen zijn loginvelden tijdelijk niet bewerkbaar,
  met een toegankelijke wachtmelding. Daardoor kan nieuwe invoer niet worden
  gewist door een nog lopende logout. De bestaande sessie-afhandeling blijft.

Het meetoverzicht is een aanvullende, uitdrukkelijk synthetische bron; het vult
geen ontbrekende echte gegevens in. Het is alleen lezen, geen invoer-/correctie-
workflow en geen volledige revisiehistorie. Geen BMI, gezondheidsbeoordeling,
streefwaarde, nieuwe grafiektrend of fysiek advies. Alleen actieve dashboardrijen.

## Aansluiting en behoud

`body_progress_v1` valideert de bestaande Phase 5-dashboardvelden, vensters,
eenheden, nullwaarden en bronbinding. `product_extensions.cjs` leidt de bron af
uit de geregistreerde fixtureview; een caller kan geen eigen bron/actor insturen.
`body_progress_ui.js/css` zijn via de bestaande opt-in assetlijst aangesloten.
`product_extensions_ui.js` mount het paneel in Voortgang, uitsluitend bij een
lid zonder registration12-werkruimte. De bestaande voortgangsvergelijking blijft.

Dit verandert uitsluitend de offline productkandidaat. De gepubliceerde
applicatieruntime, frozen pakketten, migrations en bewijsketen blijven behouden.
De adapterdocumentatie gebruikt SOURCE FROZEN voor een stabiele code-overdracht,
**niet** voor owneracceptatie/freezen van nieuwe functionaliteit.

## Tests en eerlijke begrenzing

Zie `PRODUCT_BODY_AUTH_TEST_RECEIPT_20261208.json` voor de definitieve bronlijst,
oorspronkelijke lokale resultaatbestanden en hashes. De afzonderlijke browser-
matrices controleren NL/EN/DE, licht/donker, 390/1440 px, keyboard, fout/herstel,
accounts en waarden. Zij bewijzen synthetische HTTP- en login-doubles.

Definitieve bronstabiele uitkomsten: **942/942** gerichte regressietests,
**228** body-browserchecks, **192** auth-formulierchecks en **504** bestaande
compositiechecks. Iedere browsermatrix bevat twaalf combinaties; niet optellen
als unieke tests of accounts. De 276 kandidaatbronbestanden bleven tijdens de
finale run gelijk. Body-r2 is tegen dezelfde bijbehorende bronhashes hergebruikt.
De 152 runtime-assets per werkboom, oorspronkelijke vijf wijzigingen, veertig
historische receipts en oude kandidaatmanifesten zijn gelijk gebleven.
Mobiele controles zijn desktopbrowseremulatie; geen fysieke ownertelefoontest.
De staged whitespacecheck meldt twee CRLF-eindregels en twee extra lege EOF-
regels in nieuwe scripts/tests. De reeds geteste bytes zijn hiervoor niet
achteraf genormaliseerd; het betreft geen syntax- of functionele testfout.

Historische uitkomsten worden niet bij de finale telling opgeteld:

- Body-UI: eerst 67/76 PASS, negen failures. Oorzaak: ontbrekende contextcontrole,
  afgeschermde historie en tegengestelde bronversie. Alle negen zijn gecorrigeerd.
- Body-browser r1: gestopt bij check 164; Duitse verwachting gebruikte kleine
  letter waar de zin Erneut bevat. R2 is een nieuwe, volledige bronstabiele run.
- Auth-browser r1: 144 checks, maar de reviewer vond onbegrenste requestwacht,
  foutmaskering door diagnostics/cleanup en niet geverifieerde effectieve
  taal/thema na login. Die run geldt niet als volledige 12-combinatiesclaim.
  De gecorrigeerde harness bewaart de eerste fout en controleert de effectieve
  instellingen. Onderschepte requests wachten vóór serverdispatch; de 401 is
  geïnjecteerd. Geen server-Auth-PASS uit deze proef.

Geen actuele PG/Auth-, RLS- of serverintegratierun; geen duurzame opslag of echte
sessie-intrekking bewezen. De preview bewaart staat uitsluitend zolang het
lokale fixtureproces bestaat. Package21 blijft uit; 6E-11 READY=false.

## Bewijsspoor en volgende grens

De verbruikte vierrollenrun `47179389002` blijft INCOMPLETE vóór PG/Auth-meting.
De oude oorzaak blijft UNKNOWN. Een nieuwe, uitsluitend offline voorbereide
intent-upload/terugleeskandidaat staat in
`INTENT_READBACK_NEXT_CANDIDATE_20261208.md`. Nieuwe expliciete toestemming blijft
nodig vóór installatie/dispatch. Deze kandidaat bevat geen accounts, containers,
database of hosted Supabase. Ook succes sluit volledige SQL/WAL/toelating niet.

Vervolg na de bovenstaande voorbereiding: owner gaf één nieuwe begrensde
metadata-proef toestemming op exacte kandidaatcommit
`34035671db8050901222c6cb836c67c16614df77`. Die uitvoering krijgt een eigen
operatorledger en resultaat; dit producttestbewijs claimt haar uitkomst niet.

## Lokale demonstratieroute

Op dezelfde computer: `http://127.0.0.1:18779/` → de zichtbaar fictieve login
`member@example.invalid` / `fixture-only` → Voortgang → Gewicht en lichaamsmetingen.
Bekijk kg/cm, wissel naar lb/in en open Oorspronkelijke eenheden en bron.
Ontbrekende lichaamsmetingen blijven herkenbaar. Vandaag/Account behouden de
trofeeënkast en dagelijkse openingsreeks. Dit is geen gepubliceerde telefoonlink.

Geen Pages-release, main-merge, private dispatch of hosted handeling.
External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
