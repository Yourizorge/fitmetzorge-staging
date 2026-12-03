# Herinneringen: bewuste keuzes, bekijken en gelezen-registratie

Status: **code-ready; 202/202 gerichte pure tests PASS, nul skips** (95 controller/render + 107 onafhankelijke projectiecontrole). Main heeft daarna de gezamenlijke kandidaat gecontroleerd: 378 reminder-browserchecks PASS op de definitieve bron. Het geïntegreerde eindbewijs staat in `PRODUCT_RESTORE_REMINDERS_20261203.md` en het gelijknamige manifest; overlappende testaantallen worden niet opgeteld. Dit is de bestaande synthetische appkandidaat; geen echte push, achtergrondtaak, PG/Auth-integratie of bewezen duurzame opslag.

## Gebruikersroute

1. Open Herstel/instellingen in een toegestane ledenwerkruimte.
2. Training, Voeding en Check-in staan standaard uit. De tijdzone is niet gekozen.
3. Kies categorieën en vul expliciet een IANA-zone in, bijvoorbeeld `Europe/Amsterdam`. Geen apparaatdetectie of automatische tijdzonekeuze.
4. Kies **Wijzigingen controleren**: opgeslagen en nieuwe keuzes staan in leesvolgorde. Terug bewaart de velden en herstelt focus.
5. Kies bewust **Herinneringskeuzes opslaan**. Andere onbewaarde velden of een andere onzekere aanvraag blokkeren deze aanvraag.
6. Een succesbericht volgt uitsluitend na passende bevestigde readback. Onzeker resultaat bewaart invoer; herhalen gebeurt bewust met hetzelfde oorspronkelijke requestobject en ID.
7. Vandaag toont ontvangen uitkomsten: uitgeschakeld, ontbrekende datum, al getoond, daglimiet en expliciet vereiste DST-keuze.
8. **Herinnering bekijken** schrijft niets. Pas **Bekeken registreren** verzendt `reminder_seen`.
9. De laatste lokale proefdag toont het exacte ontvangen vaste eindtijdstip in UTC en de lokale datum/zone. Zonder tijdzone is de reden zichtbaar; niets wordt verschoven, verlengd of automatisch verstuurd.

De UI voert geen planning, tijdzonewijziging of backendautorisatie uit. De afzonderlijke read-only projectieverifier controleert ontvangen bronreferenties en eventkeys met native WebCrypto SHA-256. Een bestaand UTC-afspraaktijdstip wordt niet als een nieuw lokaal tijdstip geïnterpreteerd. Een maaltijdmoment zonder expliciete datum levert geen verzonnen voedingsherinnering op.

## Bestanden en eigendom

Nieuwe eigen bestanden:

- `_offline/phase6e_server_v1/reminder_ui.js`
- `_offline/phase6e_server_v1/reminder_ui.test.cjs`
- `_offline/phase6e_server_v1/reminder_projection.js`
- `_offline/phase6e_server_v1/reminder_projection.test.cjs`
- dit document.

Main bezit gedeelde host/static/inventarissen, hostactie/transactie en `reminder_review.js`. Kierkegaard bezit Node-policy/adapter. Restore-bestanden blijven ongewijzigd.

## Exact hostcontract

Browserglobal `FMZReminderUI`:

- `render(view, language)` en `settings(view, language)` zijn dezelfde instellingenrenderer.
- `today(view, language)` rendert ontvangen kandidaten/uitkomsten en proefdag.
- `read(form)` retourneert exact `{zone, enabled:{training,nutrition,checkin}}` of `null`.
- `create(host)` retourneert `bind(form)`, `open(form, original=null)`, `openSeen(trigger, original=null)` en `bindingFor(payload)`.

Taalindex: 0 Nederlands, 1 Engels, 2 Duits. De host bepaalt het bestaande thema.

De projectie is **`view.reminders` naast `view.state`**. Outer `view.actor/workspace/role/version` bindt de sessie; de synthetische domeinalias is geen Auth-identiteit.

Host:

`{document, language, view, epoch, busy, pending, dirtyFields, hasOtherInput, message, submit, confirmed}`

Dynamische waarden zijn functies. `dirtyFields()` retourneert een array met echte gewijzigde formcontrols. De voorkeurenreview sluit alleen eigen formcontrols uit van de bescherming; seen blokkeert alle overige invoer. `hasOtherInput()` dekt bestaande niet-formconcepten.

`submit(payload, binding)` gebruikt het bestaande pad met Auth-preflight, oorspronkelijke requestregistratie, brongebonden readback en toegangverlies vóór adoptie. Geen alternatieve transportlaag.

`binding` is een diep bevroren `{view, epoch, data, action}`-snapshot. De controller registreert deze vóór `submit` in een private WeakMap. De host kan binnen `submitRequest` direct `bindingFor(payload)` gebruiken. Onzekere retries na verlies van de oorspronkelijke binding worden geblokkeerd; geen nieuwe binding wordt verzonnen.

`confirmed(binding, readbackView, data, action='reminder_preferences')` wordt **afgewacht** en moet daarna exact `true` opleveren. Rejection, uitzondering of andere waarde geldt niet als bevestiging. Na de await controleert de controller opnieuw epoch, actuele actor/werkruimte/consent, de view-reference en afwezigheid van een onzekere aanvraag. Deze browserhook controleert structureel namespace, versie, identiteit en behoud van overige toestand. De server voert de Node-policy uit; de browserhook verleent geen autoriteit. Main voert dezelfde controle uit **vóór** het aannemen/renderen van de response.

De nieuwe UMD-module exporteert exact `{valid}`: `await FMZReminderProjection.valid(view)` retourneert een boolean. Zij maakt uit een snapshot van `view.state` een onafhankelijke verwachte adapterprojectie en vergelijkt die volledig met `view.reminders`, inclusief ontbrekende/extra velden. Gecontroleerd worden native SHA-256 van agenda/referentie en event, originele UTC, lokale projectie, bronversies/-termijnen, categorieën, namespace en historische ledger, dedupe/daglimiet, alle origins/outcomes/missing, en proefdag/einde volgens de bestaande dertigdagengrens. Geen writes, transport, kloklezing, timers of policyacties. De adapter levert altijd een originele expliciete UTC-keuze: de verifier projecteert die vooruit, zonder een tweede DST-zoeker of een automatische keuze te introduceren. Toegangverlies levert de exacte geblokkeerde projectie; die kan geldig zijn zonder een actie toe te laten. De host blijft verantwoordelijk voor zijn live epoch/view-check na await. Verandering van het aangeleverde object tijdens hashing wordt bovendien afgewezen.

Acties:

- `reminder_preferences`: data exact `{zone,enabled}`.
- `reminder_seen`: data exact `{key}`.

Seen roept `host.confirmed(binding, after, data, 'reminder_seen')` aan. De host valideert de exacte ledgerdelta. HTTP 200 alleen is onvoldoende.

Na bevestigde host-render mag het oude dialoog-DOM al verwijderd zijn: de controller controleert actuele account/sessie en readback vóór het succesbericht. Bij toegangverlies verdwijnt het oude dialoog zonder succesbericht of focus naar de oude account.

Herhaalroute:

- voorkeuren: `editor.open(currentReminderForm, pendingRequest)`
- gezien: `editor.openSeen(null, pendingRequest)`

Geen automatische retry, duplicaatrequest, vervanging van onbekende aanvraag of write bij lezen.

Node kan zonealiassen canonicaliseren. De host moet zijn structurele verwachting daarbij expliciet afstemmen. Een niet-overeenkomende echo blijft onbevestigd; de UI versoepelt de hostvalidator niet.

## Selectors voor Main

Instellingen:

- `[data-reminder-form]`
- `[data-reminder-zone]`, `name="reminder_zone"`
- `[data-reminder-kind="training|nutrition|checkin"]`, unieke `name="reminder_*"`
- `[data-reminder-review]`

Vandaag:

- `[data-reminder-today]`, `[data-reminder-candidate]`
- `[data-reminder-seen][data-reminder-key]` opent uitsluitend de review.
- `[data-reminder-outcome]`, `[data-reminder-disabled]`
- `[data-reminder-trial]`, `[data-reminder-trial-end][data-value]`
- `[data-reminder-trial-unavailable]`

Beide native dialogs:

- `#reminder-review-dialog`
- `[data-reminder-send]`, `[data-reminder-cancel]`
- `[data-reminder-feedback]`

Native dialog, focus op kop, Escape/annuleren zolang er niet verzonden wordt, minimaal 44px-bediening, begrensde hoogte met scroll en hash-afbreking. Geïmplementeerde eigenschappen; de echte browsergeometry/keyboardcontrole moet Main nog uitvoeren.

## Lokale controle en bewijs

Uit repositoryroot:

~~~text
node --test _offline/phase6e_server_v1/reminder_ui.test.cjs _offline/phase6e_server_v1/reminder_projection.test.cjs
~~~

De selectie gebruikt echte lokale Node-policy/adapter/domain-transities voor bronuitkomsten, DST, expliciet seen, voorkeuren en proefdag. De controllertests gebruiken een expliciete synthetische DOM/transportharness en Main's structurele readback-helper. Geen werkelijk browser-, HTTP-, Auth- of databasebewijs.

Gedekt: NL/EN/DE, drie OFF-defaults, lege zone, malformed input, ontbrekende/gekruiste/duplicaatbron, DST dubbel/ontbrekend uur, dedupe, vaste proefeinddatum/no-zone, nul write bij render/open/cancel, andere onbewaarde velden, originele onzekere aanvraag/ID, gewijzigde envelop, dubbele klik, account/werkruimte/sessie/consentverlies vóór en tijdens await, onjuist ledgerreadback, Promise-as-bool geweigerd, bevestiging na host-render.

Definitieve eigen receipt: `supabase/.temp/reminder-ui-20261203/agent3/tests-r5.json` en `tests-r5.txt`: **202 tests, 202 PASS, 0 FAIL, 0 skips**, bron vóór/na gelijk. Receipt bevat raw SHA-256 van de geladen lokale CommonJS-brongraaf en beide testbestanden. De controller gebruikt nu de gedeelde canonieke `reminder_fixture.cjs`-seed (Oct1, reminder-only), niet meer de eigen Dec3-due-seed. De onafhankelijke verifier vergelijkt beide routes, alle 24 canonieke accounts, aliassen en UTC/DST/grensgevallen met werkelijke `D.reminders`-uitvoer. R1 blijft behouden: 52/54 groen, twee account-in-place negatieve tests rood; daarop is de vergelijking naar de bevroren identiteit hersteld. R2/R3/R4 en de vroege browsercontrole zijn historische tussenstanden, geen opgetelde aantallen of bewijs voor deze gewijzigde bron.

Main-browser nog uit te voeren: zes taal/thema/mobile-desktopcombinaties, 200% zoom, keyboard/focus, werkelijke doelgroottes/overflow, expliciete preferences + seen, annuleren/invoerbehoud, lost-response origineel retry, session/consentverlies, geen dubbele write, passende readback en correcte proefdagtekst. Geen browser gestart door deze agent.
