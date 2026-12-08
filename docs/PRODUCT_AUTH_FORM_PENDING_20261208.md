# Loginformulier tijdens auth-afhandeling — 8 december 2026

Lokale kandidaat op `product-parallel-next`, beoordeelde basis `eea5e06`.
Alleen `ui.js`, de nieuwe `auth_form_pending.test.cjs` en dit document gewijzigd.

## Bevestigd probleem

`queue_ui.js:lockQueueSession()` toont en reset het loginformulier synchroon
bij logout, terwijl het oorspronkelijke logoutverzoek nog loopt. De bestaande
`authInFlight`-guard voorkomt een tweede verzoek, maar de velden bleven actief.
Een gebruiker kon nieuwe gegevens typen en indienen zonder resultaat; de reset
na succesvolle logout wiste vervolgens die gegevens. Dit is invoerverlies en
misleidende interactie, geen aangetoonde uitbreiding van accountrechten.

De nieuwe test voert de echte UI- en queuescripts uit met uitgestelde fetch-doubles.
Zonder de nieuwe paint-aanroepen reproduceert hij het typen, het genegeerde
submit en het wissen. Voor de fix slaagde deze reproductie en faalden alle
16 toen aanwezige nieuwe pending-state-controles.

## Minimale correctie

De bestaande loginvelden en submitknop zijn disabled gedurende login/logout,
inclusief de bestaande geverifieerde readback na login. `#login` draagt
`aria-busy="true"` tijdens afhandeling en `"false"` na afhandeling. Een apart
`role="status"`/`aria-live="polite"`-element toont `Even wachten…`, `Please wait…`
of `Bitte warten…`; het wordt daarna verborgen en leeggemaakt.

Login neemt FormData af voordat de controles worden uitgeschakeld. De queue-lock
reset dezelfde controles: een native form-reset verandert hun disabled-status
niet. Er is geen wijziging aan de queue-lock, HTTP-contracten, sessie-epochs,
foutmapping of monitoring. Het bestaande finally-pad heft de formulierblokkade
op bij succes, fout en stale completion; de bestaande epoch-guard blijft bepalen
of de algemene busy-status mag worden vrijgegeven. De nieuwe status vervangt
geen foutmelding in `#message`. Geen timers, polling, opslag of extra requests.

## Lokale controles

Uitgevoerd zonder netwerk, browser, PG, Auth-provider of CI:

```text
node --test _offline/phase6e_server_v1/auth_form_pending.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs _offline/phase6e_server_v1/presentation_session.test.cjs
node --check _offline/phase6e_server_v1/ui.js
git diff --check
```

Resultaat: **59/59 tests geslaagd** (20 nieuwe, 26 bestaande sessietests,
13 bestaande presentatietests); syntax en whitespacecontrole geslaagd.

De nieuwe controles dekken uitgestelde login/logout, drie talen, alle drie
controles disabled, aria-busy, behoud van captured FormData, duplicate submit,
queue-lock en repaint tijdens pending, uitgestelde loginreadback, normale logout
met laatste reset vóór nieuwe invoer, netwerkfout, HTTP 401/403, expliciete retry,
oude success/error-responses na een nieuwe sessie en BFCache-invalidatie.
Bij een gooiende monitor-cleanup blijft het oorspronkelijke netwerkfoutobject
identiek en blijft de oorspronkelijke HTTP-foutcode behouden.

## Integratie en grenzen

Main beheert `auth_form_pending_browser.cjs` en de 12 browsercombinaties met
onderschepte vertraging. Die browser is hier niet uitgevoerd of gewijzigd.
Native toetsenbordnavigatie, autofill, echte DOM-rendering en zichtbare status
blijven daardoor onderdeel van Mains browsercontrole; de lokale doubles bewijzen
geen echte login of backendtoelating. Bij een verzoek dat niet afloopt blijft
de bestaande auth-lifecycle pending; er is geen nieuwe timeout- of retrypolicy.

Geen shared extensions, runtime-assets, frozen bronnen of overige bestanden
gewijzigd; geen commit of push. Ohms body-progressbron was bij deze controle nog
niet beschikbaar in de werkboom en valt buiten deze auth-correctie.

Main-vervolg: de browserharness is onafhankelijk gereviewd en gecorrigeerd voor
begrensd wachten, primaire-foutbehoud en controle van de effectieve taal/thema.
Definitief 192 browserchecks in twaalf combinaties PASS; de 59 tests hierboven
zijn opgenomen in Mains 942-testselectie en niet nogmaals opgeteld.
Zie `PRODUCT_BODY_AUTH_INTEGRATION_20261208.md` voor bronbinding en de beperking
van de eerdere 144-checkrun. De uitgestelde browserrequests en de 401 blijven
geïnjecteerde clientfixtures, geen server-Auth-bewijs.
