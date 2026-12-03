# Afzonderlijk toepassen van een bevestigd plan

Status: code en gerichte pure tests gereed; onafhankelijke Main-browsercontrole nog te doen. Echte Browser/Auth/PG-integratie blijft afzonderlijk onbewezen. Deze uitbreiding verandert geen domeinregels of bevoegdheden; 6E21 blijft uit.

## Bestaand contract en ontbrekende handeling

De bestaande Route-A/Route-B-volgorde vereist bevestigen, bij Route A tevens trainergoedkeuring, en daarna afzonderlijk toepassen. Zie docs/PHASE6E20_STATUS_AND_CONTRACT.md (Route A/B en aparte toepassing), docs/MASTER_BUILD_PLAN.md (beoordelen/goedkeuren/uitvoeren), domain.cjs:apply en complete-recording-demo/model.js:slots.

De generieke apply-knop stuurde voorheen rechtstreeks de aanvraag en nam algemene readback over. De nieuwe dialoog toont het huidige plan en het reeds bevestigde doel, het volgende versienummer en het gevolg voor registraties voordat één apply wordt verstuurd. Openen, lezen, annuleren en Escape schrijven niets. Andere onbewaarde invoer blokkeert toepassen; annuleren bewaart de exacte invoer en focus.

Bij fysieke wijziging beginnen de huidige registratievelden leeg voor het nieuwe plan. Oorspronkelijke registraties blijven bij hun historische plan. Alleen een cadanswijziging bewaart huidige registraties en afrondingen exact. Dit zijn bestaande domeinregels; de browser voegt geen medische berekening of eigen actiebeleid toe.

## Eigen bestanden

- _offline/phase6e_server_v1/plan_apply_review.js
- _offline/phase6e_server_v1/plan_apply_ui.js
- _offline/phase6e_server_v1/plan_apply_review.test.cjs
- Dit document.

Gedeelde ui.js, statische serverlijsten, inventarissen en browserharnas zijn van Main. De helper importeert geen extra bevroren domeinmodel in de browser. Hij gebruikt WebCrypto voor de bestaande registratie-/vergelijkingshashes en de reeds geïnstalleerde reminder_projection-verifier.

## Vast hostcontract

FMZPlanApplyReview:
- binding(current, epoch) geeft een privé-gebonden token of null. actor, workspace, version, epoch, source, sourceRevision, sourceGeneration, active, target, nextVersion, route en physicalChanged zijn publiek leesbaar en bevroren.
- current(binding, current, epoch) controleert de oorspronkelijke volledige view.
- request(binding, payload) moet vóór api('action', payload) true opleveren. Exacte lege apply-data, workspace, versie en oorspronkelijke request_id worden vastgelegd. De UI roept dit aan; ook de programmatische host-fallback moet dit doen.
- await confirmed(binding, returnedView, epoch) geeft uitsluitend boolean. Geen waarheidscontrole op een niet-afgewachte Promise.

FMZPlanApplyUI.create(host):
- open(trigger, originalRequest = null)
- bindingFor(payload)
- words.saved/unverified bevat NL/EN/DE.

host levert document, view(), epoch(), language(), busy(), pending(), dirtyFields(), hasOtherInput(), planSummary(plan), message(), submit(payload, binding) en confirmed(binding, view). De controller controleert na beide awaits opnieuw de sessie, actor, werkruimte, toestemming, viewreferentie en pendingrequest.

De host valideert vóór adoptie, met toegangverlies als eerste prioriteit. Na de asynccontrole moet hij epoch/current opnieuw controleren. De helper muteert geen hostview en verstuurt geen verzoeken. Een verloren antwoord houdt het oorspronkelijke verzoek onzeker: alleen een bewuste herhaling met hetzelfde bekende object en dezelfde envelope wordt aangeboden, nooit automatisch een nieuw apply-verzoek. Na herladen ontbrekende oorspronkelijke binding blijft onbevestigd.

## Selectors en bediening

- #plan-apply-review-dialog
- [data-plan-apply-send]
- [data-plan-apply-cancel]
- [data-plan-apply-feedback]
- [data-plan-apply-active]
- [data-plan-apply-target]
- [data-plan-apply-record-effect]

1. Open in de bestaande cohesion-preview een lid met geldig voorstel.
2. Bevestig het voorstel; laat bij Route A de bestaande aparte trainergoedkeuring uitvoeren.
3. Klik de bestaande toepassenknop; de nieuwe dialoog opent zonder POST.
4. Vergelijk actief/doel en het registratiegevolg.
5. Annuleren bewaart invoer. Onbewaarde andere formulieren moeten eerst bewust worden opgeslagen of hersteld.
6. Kies expliciet Dit plan nu toepassen.
7. Alleen exacte teruggelezen nieuwe versie/historie levert het succesbericht.
8. Bij onzeker antwoord: sluit de dialoog en gebruik uitsluitend de oorspronkelijke retry.

Bestaande preview/hoststart en browseruitvoering blijven bij Main; geen extra server of los demonstratiemodel is toegevoegd. HTTP/Auth in deze preview zijn expliciete doubles.

## Readback en grenzen

De verifier vergelijkt de volledige verwachte staat en behoudt onbekende/overige velden exact. Hij controleert onder meer active/history/recordHistory, oude bron/hash/generatie, audit, goedkeuringen, registratiebronnen, derived editor/progress/nutrition/reflection/comparison-velden, capabilities, reminderprojectie en outbox-delta. Een afwijking geeft false; geen vervangende, gereconstrueerde succesview wordt aangenomen.

Outbox-eventtijd is ontvangen serverdata: formaat, onderlinge consistentie, vervalrelatie en het oorspronkelijke request-ID worden gecontroleerd. De browser claimt geen onafhankelijk bewezen serverklok of duurzame databasecommit. Huidige server/source snapshots blijven het uitgangspunt; deze checker is geen nieuwe autorisatie- of serverpolicy.

## Gerichte verificatie

Historische eerste selectie: 112 pure tests: bestaande echte lokale domain.transition-resultaten voor Route A, Route B, alleen tijd en restore→confirm→apply; raw- en HTTP-JSON-vorm; bestaande cohesion-outbox; negatieve wijzigingen aan historie, registratie, bron, derived velden, capabilities en reminders; NL/EN/DE-controller; annuleren/input/focus; duplicate/lostreply/oorspronkelijk verzoek; sessie-/toestemmingsverlies en asyncdigest-races.

Uitvoering vanaf productroot:
    node --test _offline/phase6e_server_v1/plan_apply_review.test.cjs

Brongebonden receipts en hashes: supabase/.temp/plan-apply-20261203/agent3/.
Het eerdere rode controller-realm-log blijft behouden: een VM-object en zijn structuredClone hadden verschillende prototypes bij deepStrictEqual. De gecorrigeerde test behoudt de strikte oorspronkelijke objectidentiteitsassertie en vergelijkt daarnaast de gekloonde envelopewaarden.

Geen browser, PG/Auth, hosted systeem, CI, commit of push door deze agent uitgevoerd. Main moet nog toetsen: zes taal/thema/mobiel-desktopcombinaties, 200%-zoom, echte toetsenbordfocus, minimaal 44px-bediening, overflow, ongewijzigde andere invoer, verloren antwoord en gemanipuleerde readback.

## Afgeronde Main-controle

De definitieve helper-/UI-/hostselectie is **154/154 PASS** (137 helper/UI en 17 host), geen som met de eerdere 112/129-selecties. De brongebonden eindbrowsercontrole is **408 PASS** in zes combinaties NL/EN/DE, licht/donker, 375/1440 px, toetsenbord en 200% zoom. De compacte vergelijking toont gewijzigde velden bovenaan; volledige plannen blijven uitklapbaar. Twee screenshots zijn visueel gecontroleerd, geen fysieke ownertest.

Definitieve browserreceipt: `supabase/.temp/product-continuation-20261203/apply-browser-final-lf/receipt.json`. De afzonderlijke trainings-, voedings-, intake- en check-inharnassen bedienen nu dezelfde expliciete toepassing. Hun uitkomsten en historische fouten staan in [de gezamenlijke afwerking](PRODUCT_CORE_FINISHING_20261203.md). De eerste hosttest ontdekte een ontbrekende requestbinding vóór POST; die is gecorrigeerd en negatief getest.

Dit is synthetische HTTP/Auth en procesgeheugen. Er is geen nieuwe echte PG/Auth-integratie, duurzame opslag, hosted publicatie of owneracceptatie bewezen.
