# Herstelregistratie controleren en passend teruglezen

Status: **LOKALE UI EN SYNTHETISCHE BROWSERCONTROLE PASS; echte PG/Auth-integratie INTEGRATION-PENDING.** Basis `da53717`, bestaande productbranch. Main heeft de bron samengevoegd en de bediening gecontroleerd. Geen nieuwe CI, hosted uitvoering, database of Auth-stack. Agentresultaten hieronder blijven historische deelbewijzen; de afsluitende Main-controle staat in `PRODUCT_BUILD_CHECKPOINT_20261203.md`.

## Vooraf gekozen bestaande gebruikershandeling

Keuze vóór de bouw aan Main gemeld: Herstel → datum/waarde corrigeren → gevolgen controleren → expliciet bewaren → teruggelezen registratie en beschikbare feiten bekijken. `MASTER_BUILD_PLAN.md:1115–1129` vraagt nuttig herstelinzicht zonder schijnprecisie en behoud van handmatige invoer. Het bestaande `work_register.json` bevat `recovery` (exacte slaap/herstelregistraties en vergelijkbare bronvensters) en `save_recovery` (expliciet dezelfde aanvraag afhandelen na verloren antwoord).

In de UI op deze basis verstuurde het formulier direct een numerieke waarde. De bronwaarden waren wel beschikbaar, maar een invoercontrole vóór verzending en passende readbackbevestiging voor deze handeling ontbraken. De bestaande backendroute blijft `recovery` met `{id,version,value}`. Geen nieuwe medische regel, planregel, backend of privacytoestemming. 6E21 blijft uit.

## Gedrag en grenzen

- Bestaande herstelrijen krijgen leesbare UTC-datums, eenheid, geldige invoergrenzen en een expliciete controleknop. Leeg blijft `null`; slaap nul blijft nul; een herstelcijfer nul is ongeldig volgens de bestaande domeinregel.
- De dialoog toont de bewaarde en ingevoerde waarde en de gevolgen. Annuleren/Escape behoudt invoer en focus. Bij meerdere gewijzigde velden is verzenden geblokkeerd totdat de gebruiker expliciet instemt met het verwerpen van de overige onbewaarde wijzigingen bij herlezing. Gewijzigde velden na die instemming maken de controle ongeldig.
- Alleen de bestaande actie/conceptenroute schrijft. De oorspronkelijke IndexedDB-concept-, request-ID-, conflict- en expliciete retrypaden zijn niet vervangen. Alleen openen/lezen maakt geen aanvraag. Geen autosave, verborgen retry, automatische bevestiging of toepassing.
- Actor, werkruimte, bronview, rijversie, ingevoerde waarde en sessie-epoch worden vóór verzenden opnieuw vergeleken. Privacy-/sessieverlies blijft de UI onvoorwaardelijk wissen.
- Succes vereist passende readback: één rijwijziging en volgende rij-/werkruimteversie, exact aangevulde herstelhistorie, behouden actief plan en eerdere historie. Gezondheid, completion en overige niet-gewijzigde staat mogen niet veranderen. Oude goedkeuringen/proposals mogen niet blijven bestaan. Een eventueel nieuw check-invoorstel moet aan de nieuwe bron/revisie hangen, met beide goedkeuringen uit, ongewijzigde fysieke plannen en de cadansoptie/eerste toegestane tijd van de bestaande bronregel.
- Ongeldige herstelreadback wordt **vóór** het vervangen van de view en renderen afgewezen. De ingevoerde waarde en overige velden blijven staan; er verschijnt geen succesclaim. Opnieuw lezen blijft expliciet en volgt de bestaande navigatie-/verwerpcontrole. Een HTTP-antwoord of een syntactisch geldige hash is op zichzelf geen bewijs van opslag. Deze UI-controles zijn technische consistentiecontroles op servergegevens, geen nieuwe autorisatie of onafhankelijk cryptografisch bewijs.
- De herstelpagina toont alleen ontvangen vergelijkingen waarvan rij-ID's, versies, datums, eenheden, methoden en sommen passen bij de gelezen bronrijen. Gemiddelden van eerste/laatste drie dagen worden gelokaliseerd en expliciet afgerond weergegeven; exacte sommen en bronreferenties staan onder Brondetails. Ontbrekende, onvergelijkbare, verlopen of fout gevormde gegevens blijven zonder vergelijking. Er wordt geen hersteladvies afgeleid. Alleen een passend bestaand check-invoorstel krijgt een leeslink; bevestigen/toepassen blijven elders afzonderlijk.

## Schrijfset en samenwerking

Eigen bestaande bestanden: `_offline/phase6e_server_v1/panels.js`, `ui.js`, `ui.css`. Nieuwe bestanden: `recovery_review.test.cjs`, `recovery_review_browser.cjs`, dit rapport. Main beheert inventaris, register, backend/protocol en publicatie. Op verzoek van Main staat aan het begin van `render()` eenmaal `FMZAccountCenter.paintLogin?.(document,language)`; de helper en HTML-labels zijn Main-eigendom.

`meal_moment_preview.cjs`, domeinmodellen, frozen bronnen en 152 publieke assets zijn niet gewijzigd voor dit pakket. Main heeft de bestaande queuebediening gericht aangesloten: vóór expliciete herverzending wordt onopgeslagen invoer beschermd en wordt toegang opnieuw gelezen zonder de editor voortijdig te vervangen. Verlies van toegang krijgt voorrang boven invoerbehoud, ook bij de tweede Auth-preflight. De bestaande cohesion-preview ondersteunt `recovery` al. HTTP/Auth en de servertoestand zijn expliciet gesimuleerd in procesgeheugen. Het browserpad gebruikt de bestaande echte IndexedDB voor lokale concepten; dit is geen database-/Auth-integratiebewijs.

## Gerichte testresultaten

**Eigen finale hersteltests R4: 82 PASS, 0 failures, 0 skips; 2,547 s procesduur.** Originele receipt/stdout/stderr: `supabase/.temp/product-recovery-20261203/agent3/tests-r4.*`. De bronhashes voor en na zijn gelijk. Getest: echte pure domeintransitie, null/nul, grenzen, readbackafwijkingen, oude goedkeuringen, vreemde cadans, behouden overige staat, corrupt/verlopen feiten, datumfouten, twee gewijzigde rijen, expliciete verwerpkeuze, bad-readback vóór renderen, sessie-/accountbinding, late antwoorden, input/focusbehoud en bestaande fixture-isolatie.

Gecombineerde regressieselectie R3: **303 PASS / 1 FAIL / 0 skips**, 5,469 s. De ene fout staat in de bestaande `notification_review.test.cjs`: die verwacht de letterlijke `store.py`-substring `version=after['revision'];changed=version!=expected`, die bij de parallelle bronset niet aanwezig is. Dit is gemeld aan Main; deze backend/test is hier niet aangepast. Daarom geen claim dat de volledige gecombineerde selectie groen is. De selectie omvat herstel, draft-review-UI, offline queue, UI-sessie, navigatie, presentatie, meldingen en intake. Niet optellen met R4.

R1 (54/55, foutieve request-ID in de nieuwe fixturetest) en R2 (298 PASS vóór de twee reviewcorrecties) blijven historisch bewaard. De nieuwe Main-selectie omvat 509 geslaagde controles, zonder skips; overlappende agenttests worden daar niet bij opgeteld. De herstelbrowsercontrole omvat 337 controles in echte Edge-browseremulatie met synthetische HTTP/Auth. NL/EN/DE, licht/donker, mobiel/desktop, toetsenbord en 200%-zoom zijn gecontroleerd. Dit is geen fysieke telefoon- of owneracceptatie.

De laatste code-review heeft ook de attributewaarde van het herstelveld ge-escaped. Een malformed tekstwaarde uit de server kan daardoor geen extra HTML-attribuut toevoegen. Een gerichte regressietest dekt dit; er is geen wijziging aan normale numerieke waarden of domeinregels.

## Reproduceerbare lokale review — negen stappen

1. Vanuit de productwerkboom: `node _offline/phase6e_server_v1/meal_moment_preview.cjs --port=18790 --profile=cohesion`. Laat bestaande previews ongemoeid; stop alleen dit eigen proces met Ctrl+C.
2. Open `http://127.0.0.1:18790`; de banner verklaart synthetische HTTP/Auth en procesgeheugen, zonder echte database.
3. Handmatige ownerreview: `member@example.invalid` / `fixture-only`. Browser gebruikt aparte bestaande fixtureaccounts `next1..6`, `cohesion1..6`, `unreadnotice1..6`, `lostnotice1..6`, `intake1..6`.
4. Open Herstel. Vul een ontbrekende herstelwaarde in, controleer datum/oude/nieuwe waarde, annuleer en controleer behoud/focus.
5. Wijzig twee rijen. Controleer dat de dialoog eerst expliciete toestemming vraagt om de andere wijzigingen bij herlezing te verwerpen. Annuleren bewaart beide velden.
6. Bewaar expliciet. Controleer passende readback, behouden actief plan, gelokaliseerde bronfeiten en afzonderlijke voorstel-link. Geen automatische toepassing.
7. Test lege invoer en slaap nul. Ontbrekend mag geen volledige vergelijking of nulmeting worden. Gebruik een verse preview voor een herhaalde volledige browserrun.
8. Main-browser: `node _offline/phase6e_server_v1/recovery_review_browser.cjs http://127.0.0.1:18790 <bestaand-playwright-pad> <product/supabase/.temp/output> msedge [--first]`. Zes NL/EN/DE × licht/donker × 375/1440, 200%-zoom, toetsenbord/bbox, echte IndexedDB, gesimuleerde 409/verloren reply/onjuiste readback/401. Geen forceclick of sleeps als acceptatie.
9. Pure selectie: `node --test --test-timeout=15000 _offline/phase6e_server_v1/recovery_review.test.cjs`. De uitgebreidere R3-argv en exacte hashes staan in de originele receipt. Alle logs blijven ignored binnen de productwerkboom.

De oude directe-formulierclick in eerdere recovery-browserroutes bereikt nu bewust eerst een controledialoog. Eventuele heruitvoering van die oude harnesses moet die echte gebruikersstap uitvoeren; geen testbypass of extra backendroute.
