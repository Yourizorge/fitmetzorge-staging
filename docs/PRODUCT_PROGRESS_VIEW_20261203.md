# Leesbare brongebonden voortgang — P4

3 december 2026. Productbasis `e094cc2210f0387ca035f8faba674e5d319b4a7d`.
Alleen nieuwe renderer/test; `windows.cjs`, `domain.cjs`, `presentation.cjs`,
frozen modellen en bestaande runtime zijn door deze taak niet gewijzigd.
Main beheert de integratie met `ui.html`/`panels.js`, inventarissen en browser.

## Gebruikershandeling

Een lid kan op Voortgang een bestaande bronvergelijking lezen zonder technische
JSON: eerste drie dagen, laatste drie dagen en verschil. Slaap, herstelgevoel
en voeding volgen het bestaande daggemiddelde; training volgt het bestaande
totaal van voltooide sets. Bijvoorbeeld slaap 450 naar 420 minuten, verschil
-30; training 18 naar 12 sets, verschil -6. Dit zijn bestaande synthetische
bronwaarden, geen nieuw trainings-/voedingsadvies of gezondheidsclassificatie.

NL/EN/DE labels, semantische headings/dl/details, normale toetsenbordbediening
van native details en overloopafbreking voor bronhashes. Geen kleuren als enige
betekenisdrager; licht/donker worden van de bestaande kandidaat geërfd. Geen
nieuwe CSS, invoer, opslag, Auth, fetch of previewserver.

Null/ontbrekend is nooit nul. Een echte nulwaarde wordt wel getoond. Alleen
niet-gehele uitkomsten krijgen een expliciete afgeronde weergave (≈, maximaal
twee decimalen). De oorspronkelijke som, deler, verschilnumerator en zes
rij-ID/versiereferenties per metric blijven in de details exact zichtbaar.

Versieaantallen blijven afzonderlijk met de waarschuwing dat zij geen fysieke
voortgangsscore vormen. Vergelijkingsversie, basis- en bundelhash zijn zichtbaar.
De bestaande vergelijkingsuitkomst bewaart geen kalenderdatums; de renderer
verzint die niet vanuit het huidige gegenereerde `comparisonExample`.

## Bestaand contract en afwijzingsgrenzen

- `windows.cjs::compare` levert de vier facts, divisors, referenties, revision,
  bundleHash en basis. Frozen13 definieert de aggregaties. Geen nieuw meettype.
- De huidige `domain.view` levert `facts`, `comparisonHistory`,
  `progress.comparison` en `comparisonExample.source/planVersion`. De renderer
  eist overeenkomstige projecties en actuele basis/planbinding. Hij gebruikt
  geen gegenereerde voorbeeldrijen als registraties of als onafhankelijke
  serverautoriteit.
- Ontbrekend vergelijkingsobject toont de bestaande missing-window-redenen.
  Onbekende redenen worden niet als ongefilterde servertekst weergegeven.
- Verkeerde units/divisors, nullberekening, foutieve delta, ontbrekende/duplicaat-
  metrics of bronverwijzingen, ongeldige versies/hashes, niet-overeenkomende
  historie/basis/plan of gewijzigde veiligheidsflags blokkeren alle cijfers.
- Alleen de bestaande memberview met toestemming, `full_day21:false` en geen
  historische registration12-workspace wordt gerenderd. Trainer/geen toegang
  toont geen bron-ID's, cijfers of versieaantallen. Dit is een presentatiefilter;
  echte serverautorisatie blijft vereist.
- Huidige klachten verhinderen de eerder toegestane feitenpresentatie niet;
  de component toont expliciet geen medische vrijgave of aanbeveling.
- Alle dynamische uitvoer wordt escaped of via gesloten veldvalidatie beperkt.
  De inputstaat wordt niet gewijzigd.

## Aansluiting door Main

1. Voeg `_offline/phase6e_server_v1/progress_view.js` toe aan de kandidaat-
   scriptvolgorde vóór gebruik door het panel; geen nieuwe dependency vereist.
2. Gebruik voor het bestaande member-voortgangspaneel:
   `FMZProgressView.render(current, language)` met language `0/1/2`.
   De huidige historielink kan Main buiten deze component behouden.
3. Neem `progress_view.js` en `progress_view.test.cjs` op in eigen bron-/test-
   inventaris. Agent4 heeft `ci.py`/`release_train.py` niet gewijzigd.
4. Browsercheck NL/EN/DE, licht/donker en mobiel/desktop na integratie; controleer
   ontbrekende vergelijking, expliciet bestaande vergelijking, broncorrectie,
   consentverlies en toetsenbord-details. Hier is geen browser uitgevoerd.

Node-export: `require('./progress_view.js').render(view, language)`.
Browser-export: `globalThis.FMZProgressView`, frozen API met alleen `render`.

## Gerichte verificatie

`node --test _offline/phase6e_server_v1/progress_view.test.cjs`:
**52/52 PASS**, 0 fail/skip, laatste duur 2019.6572 ms.
Tests gebruiken echte bestaande pure A/B-domeintransities en windowsvalidatie;
geen echte PG/Auth, containers of netwerk. Onder meer zes route/taalcombinaties,
null/0, breukweergave, source retirement met historiebehoud, klachten,
privacyscope, ongeldige projecties/refs/units/delta's en browser-UMD zonder DOM.

Eerste run: 51 PASS / 1 FAIL door een onjuiste testaanname dat de initiële
herstelhistorie nul versies bevat. Testinput voor nulweergave daarna expliciet
op nul gezet; product-/domeincode hiervoor niet aangepast. Eerste groene run
52 PASS; daarna één statische overflow-wrap-toevoeging, opnieuw 52 PASS.
Deze overlappende runs worden niet bij elkaar opgeteld.

Genegeerde uitvoer:
`supabase/.temp/progress-view-agent4-20261203/run.txt` en `run-r2.txt`.
De eerste rode uitvoer bleef in de tooluitvoer; er is geen gereconstrueerd rood
logbestand. `git diff --check` gaf geen whitespacefout; bestaande CRLF-waarschuwingen
zijn geen door deze taak uitgevoerde normalisatie.

SHA256 van de overgedragen bron:

- `progress_view.js`: `0ce5d9945e9e35d360f780eb2cc3b176a92e3cfb384769773587eb4a7924fcde`
- `progress_view.test.cjs`: `33ca3798daf3c7e5cfe30178952045330c4585c3c5615ee032106256a7393a3e`

## Status

PURE RENDERER/CONTRACT PASS; integratie en fysieke/browserreview niet geclaimd.
Dezelfde-bron PG17/Auth blijft INTEGRATION-PENDING. Geen owneracceptatie/freeze,
hosted uitvoering, commit, push of Pages-publicatie door Agent4.

De parallelle read-only native-observatiereview vond geen nieuwe materiële bug
binnen haar metadata-only/OBSERVATIONS_ONLY-scope: originele bytes en keten worden
gecontroleerd; ontbrekende bestanden worden niet gereconstrueerd; taint blokkeert
finish; close wordt door het bestaande protocol geprobeerd. Die review is geen
uitgevoerde native test en geen authenticatie van een echte serverproducer.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO.
Production touched: NO.
