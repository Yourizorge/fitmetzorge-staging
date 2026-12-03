# Staging — herstelregistratie, meldingen en uitvoeringsgrens

**Lokaal productwerk gecontroleerd. De actuele appcompositie blijft INTEGRATION-PENDING; 6E-11 READY=false.** Geen owneracceptatie, freeze, main-merge, Pages-wijziging of hosted handeling. Dit checkpoint volgt op productbron `da53717fd3ff43fa93815036e60395e9d0a6ec9c` en de apart uitgevoerde, inmiddels verbruikte healthproef.

## Wat een lid nu extra kan

- Een slaap- of herstelregistratie eerst controleren: datum, oude en nieuwe waarde, ontbrekend tegenover nul. Annuleren bewaart de invoer. Bewaren verandert uitsluitend de gekozen rij via de bestaande route.
- Bij meerdere gewijzigde velden bewust kiezen of de overige onbewaarde invoer bij herlezing mag worden verworpen. Geen stil verlies van invoer door bewaren, navigeren of opnieuw verzenden.
- Alleen een passende teruggelezen registratie als bevestigd zien. Een afwijkende rij, versie, historie, plan, bron of check-inregel krijgt geen succesmelding. Verloren antwoorden blijven onzeker en worden uitsluitend met dezelfde aanvraag expliciet opnieuw afgehandeld.
- De herkomst van de bestaande vergelijkbare slaap-/herstelvensters zien: exacte bronrijen, sommen, gelokaliseerde gemiddelden en de bestaande afzonderlijke check-inoptie. Onvolledige gegevens leveren geen ingevulde conclusie of hersteladvies.
- Ook vóór aanmelden NL/EN/DE kiezen zonder dat alleen een taal- of themawijziging getypte velden wist of een login aanvraagt. De bestaande veiligheidsvergrendeling bij een daadwerkelijke aanmeldpoging blijft intact.

De preview gebruikt de bestaande appbestanden en echte browser/IndexedDB, maar simuleert HTTP/Auth en bewaart serverstaat uitsluitend in procesgeheugen. Dit is geen duurzame serverintegratie, fysieke telefoontest of deskundige beoordeling.

## Servervoorbereiding en gevonden fouten

Commit `0e8e96603434c88ad2bade1d6b92e1807f717b31` koppelt de bestaande actie `notice_seen` aan de geselecteerde integratieketen. Veertien gerichte A/B-stappen controleren bekeken/replay, reeds bekeken met nieuwe aanvraag, onbeschikbare melding, trainerweigering en fout na outboxwrite. De voorbereiding telt nu 156 stappen; zij is niet uitgevoerd en krijgt geen nieuw budget door deze wijziging.

Een inconsistente kopversie kon bij `notice_seen` onbedoeld als domeinwijziging gelden. `checked_head_state` controleert nu de bestaande JSON-hash, structuur en exacte gehele revisie tegenover de opgeslagen kopversie vóór receiptverwerking of writes. Meldingen worden expliciet uitgesloten van de kopwijzigingstak. Geen extra query, SQL-migration, RLS- of Auth-wijziging.

Bij de UI-review zijn voortijdige adoptie van onjuiste readback, verlies van andere invoer en ontbrekende voorrang voor ingetrokken toegang hersteld. Die toegangscontrole geldt zowel bij de eerste herlezing als de tweede preflight vóór verzending. De finale HTML-review voegde attribuutescaping toe voor een malformed serverwaarde. Geen bronregel of medisch criterium is aangepast.

## Bewijs en grenzen

Alle onderstaande checks zijn lokaal. Overlappende selecties worden niet opgeteld tot één schijnbaar uniek totaal. Bewaarde rode voorgangers blijven rood; de groene resultaten horen bij hun eigen vastgelegde bronhashes.

| Controle | Resultaat | Bewijsbereik |
|---|---:|---|
| Definitieve pure UI-/domein-/fixtureselectie | 509 PASS, 0 skips | Geen echte database/Auth |
| Herstelregistratie in browser | 337 PASS | Zes taal/thema/viewportcombinaties, 200%-zoom, toetsenbord, IndexedDB, gesimuleerde HTTP/Auth |
| Intake | 345 PASS | Bestaande volledige synthetische intakereis |
| Meldingen en gedeelde Route A | 348 PASS | Bestaande synthetische bediening/regressie |
| Navigatie/invoerbehoud | 354 PASS | Synthetische browserregressie |
| Toestemming intrekken | 277 PASS, inclusief 13 regressiechecks | Geen echte Auth-intrekking |
| Concept opnieuw beoordelen | 93 PASS | Echte IndexedDB, gesimuleerde server |
| Loginlokalisatie | 114 PASS | Geen echte login/provider |
| Geselecteerde runner/backend/protocol | 103 PASS | Expliciete SQL/Auth-doubles; geen PG-uitvoering |
| Agentselectie inclusief kopintegriteit | 130 PASS | Overlapt bovenstaande 103; niet optellen |
| Broninventaris/freeze/releasegrenzen | 63 PASS | Lokale verpakking, hashes en negatieve toelating |
| Offline bewijslezer op bewijsbranch | 31 PASS | Aangeleverde synthetische originelen; geen API/dispatch |

Intake/meldingen/navigatie/toestemming/concept/login zijn gecontroleerd vóór de finale uitsluitend escaping-gerelateerde wijziging aan het herstelwaarde-attribuut. Daarna zijn de 509 gerichte tests en de 337 herstelbrowserchecks opnieuw geslaagd. Er is geen nieuwe algemene suite gedraaid zonder relevante wijziging.

De consentharness kende de bestaande navigatiewaarschuwing voor onopgeslagen invoer niet: de eerste twee regressieruns stopten vóór de volgende bediening. De correctie voert de zichtbare keuze om door te gaan uit; zij omzeilt geen dialoog. De eerdere herstelharness kon na een IndexedDB-await een tussentijdse idle-status als afsluiting tellen. Hij controleert nu opnieuw busy/actor en het exacte POST-/versieresultaat. Time-outs zijn niet verhoogd. De accountlock wist bij een echte aanmeldpoging bewust velden; een eerste lokalisatietest verwachtte daar ten onrechte behoud en is op het bestaande contract gecorrigeerd.

Lokale originele outputs/screenshots/receipts staan uitsluitend genegeerd onder `supabase/.temp/build-main-20261203/`. De afsluitende bron-/receiptindex hieronder bevat alleen hashes en technische uitslagen. Er zijn geen secrets, ruwe Auth- of WAL-bewijzen in dit rapport opgenomen.

## Werkelijk uitgevoerde private healthproef

De afzonderlijke toestemming is verbruikt door private run `47046717001` op kandidaat `a12faac82fdfb8829102d55d3822a40c8bb79bb1`. Twee healthaanvragen geven HTTP 200 en de verwachte GoTrueversie 2.197.0. Accounts: nul. Werkcommando's: 42/50; cleanup: 20/24. De drie eigen containers en het netwerk zijn verwijderd, en de workflow is uitgeschakeld. Originele private bewaring blijft 90 dagen.

Resultaat **OBSERVATIONS_ONLY**, GitHubconclusie **failure**: de oorspronkelijke `read-export` faalde zonder sluitende oorzaakcategorie. Een latere onafhankelijke archiefcontrole was geldig, maar promoveert die oorspronkelijke stap niet naar PASS. Volledige interne SQL/WAL-dekking en account-/workflowintegratie zijn niet bewezen. De offline reader op commit `a0a61c1d00767012642992daa4975219156407c4` verbetert toekomstige lokale foutclassificatie zonder de uitgevoerde kandidaat of oude bewijzen te wijzigen.

[Volledig proefrapport](https://github.com/Yourizorge/fitmetzorge-staging/blob/fc1b6983a22a59b55311c44bfe9f4e3d2879e3b4/docs/PHASE6E11_OWNED_ROUTE_RESULT_20261203.md).

## Behoud en eerstvolgende echte grens

De 152 publieke runtime-assets per werkboom, vijf oorspronkelijke canonical wijzigingen, vier uitgevoerde kandidaatmanifesten en 40 gecontroleerde historische receipts zijn bytebehouden. Frozen contracten blijven beschermd; incomplete stap 113 en eerdere fouten worden niet herschreven. Alleen de aparte product- en bewijsbranches worden gepubliceerd. Geen Pages- of main-publicatie.

De actuele 156-stappencompositie moet nog op een toegelaten echte wegwerp-PG17/GoTrue-stack worden bewezen, met oorspronkelijke Auth-, transactie-, writeset-, fout-, cleanup- en afsluitbewijzen. De volledige begroting blijft onbekend waar startup/Auth/WAL niet bewezen zijn; grens 2.349 is niet verhoogd. De verbruikte nul-account-healthproef geeft geen nieuwe accountflow-, component- of integratiepoging. Eerst zijn een concrete toegelaten samenstelling en uitvoeringsgrens nodig. Daarna pas de afzonderlijke hosted 6E-11-keten en de vrij te geven registratie12-slice; geen bulkactivering van 12–20.

6E21 blijft ongeaccepteerd en uit. Echte meldingsbezorging, autoritatieve entitlement-/proefperiodestatus, serverklok/scheduler en latere wearable/media-integraties zijn niet door deze lokale UI-controle afgemeld. Onbesloten product- en deskundige regels blijven open. Geen claim dat de hele app klaar is.

## Korte lokale demonstratieroute

Start vanuit deze productwerkboom de bestaande `meal_moment_preview.cjs --port=18792 --profile=cohesion`. Open uitsluitend `http://127.0.0.1:18792`, met het zichtbare fictieve `member@example.invalid` / `fixture-only`. Dit zijn uitsluitend lokale fixturewaarden, geen echte credentials.

Open **Herstel**, wijzig een waarde, kies **Waarde controleren**, annuleer en controleer behoud. Wijzig daarna twee rijen: bewaren vraagt eerst expliciet wat met de andere onbewaarde wijziging gebeurt. Bewaar één rij en bekijk de teruggelezen versie en bronfeiten. Een eventueel check-invoorstel blijft een aparte beoordeling/toepassing. Stoppen van deze preview wist haar servergeheugen; het is geen duurzame appbackend.

External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.

## Afsluitende bron- en receiptindex

SHA256 van de bestanden op dit checkpoint. Volledige lokale receipts bevatten de afzonderlijke voor-/nabronlijsten.

| Bron | SHA256 |
|---|---|
| `ui.js` | `8c0ef1b58a313959bdd3db91cc3c9076569781774d5808136b49a443a99ba8ea` |
| `panels.js` | `5472dcec4801cdb2aa4ebd695022b0ce01600e51aecd6c59424e96b613bcd32f` |
| `queue_ui.js` | `511a96d17b71d841b0cf6312b76c3dd423231a58f5d1ce21f921a80b7091e773` |
| `account_center.js` | `f3a0b9ab2e0a6e696ae2e597de71d31ed3f2ed06af7d848ff9e86891d1b00888` |
| `ui.html` | `0e2a1a701eb36db41d2163fe8e70a7b4838a6de0b677bad12cfe1bb5786bbe44` |
| `ui.css` | `c9ff292208642644f9e7c61eadeff77749d6886cc4e26e3aada53da2ab1de366` |
| `recovery_review.test.cjs` | `60cf8afdbf94c404770921e3bd3d250db81f3b43990aa99b611f57eab60eeff6` |
| `recovery_review_browser.cjs` | `15b35c01e4c9b4eeb3c842ff1a536e6e31e6a801e474c015ec78aba9a20c02b1` |
| `consent_review_browser.cjs` | `4d31ca83d8c9c64d89a7029c9e8c976457640e6dc2d4c51d7902faf5f61f9d99` |
| `selected_integration_runner.py` | `566f6073e4193f241b9f49b7a2c1880c061bf8d23abaeba08733d815b091bee5` |
| `store.py` | `bed1d1db61433355b84d6ea8ac8b4102822e01abe1251b13545f3fc30ecd37a1` |
| `selected_notice_contract.py` | `ab0219a200f2f1afac2a60c9a62c5b7ed47b867d6a3b1356fa6f20286de45842` |
| `work_register.json` | `c9b94ed149e6b8865488acf8278cd22e2b978aa8f6f438322ec290c98ac86268` |

| Lokale receipt | SHA256 |
|---|---|
| `ui-final-escaped/receipt.json` | `97cde42c007806b8abf74436f2be4d44f12f6cae8c2d65fb28417239562ef8e2` |
| `recovery-final-escaped/receipt.json` | `690a15a6d84130f93befac0b47901ef7345ce29e2f9ffc77656431a738b052e8` |
| `intake-final/receipt.json` | `b24c84934e017bec2e1e3f8e13405c83e1a3993b8aa856eada43912272a68a75` |
| `notices-final/receipt.json` | `e8a2d1092eb9018b27cc75d1d56cd9c97cb8ce5281cd907d531a71d23ac63dc6` |
| `navigation-final/receipt.json` | `5fdf00218145ee7247c05dc8f94fb1c18701a6cca9ce86b55e855155828705b9` |
| `consent-final-r3/receipt.json` | `3390ce6e4022b7db92cfc5f2cdb3365b8570604b18972550295d8a0d46ca1a6f` |
| `draft-final/receipt.json` | `d9478cdf3d7bc170d238efbfbb9f16eb620ee0026bc65ec38ad1b09c20aa22e5` |
| `login-final/receipt.json` | `8561c8b086c80cc1bdc9dc50e544448cf7a7a74ae23b27559ffe8c0154cc8c7b` |
| `runner-r2/receipt.json` | `1e97fe849c34a8da2d453ac963b974d841b9b91b1297d025baba65aa5fbd800c` |
| `inventory-r1/receipt.json` | `9c2740f28094c647d6796ea92ffabb630a6a170780275b0d0d18cbe35b602d1a` |
| `preservation-final.json` | `23d188824bd71021515db9d55e8c5599c203f0b1344650988e06b80bf97eb238` |
