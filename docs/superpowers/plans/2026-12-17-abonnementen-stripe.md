# Abonnementen, proefperiode en Stripe (lokaal): implementatieplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gratis / Pro / Youri AI / Personal Coaching-toegang duurzaam maken in de lokale staging-app, met proefperiode, betalen via een nagebootste Stripe Checkout, opzeggen in de app, kortingscodes, gratis toegang, PT-aanvragen, een owner-beheerscherm en een "zet op beginscherm"-hulp.

**Architecture:** Nieuwe map `_offline/phase6e_server_v1/billing_v1/`. Pure regels (`rules.cjs`) bepalen per lid de grants. Een opslagcontract (`store.cjs`, met een memory- en een remote-driver) wordt gespiegeld in `store.py`, dat PostgreSQL schrijft via dezelfde private stdin-pipe als de Youri-meldingen. Een Stripe-adapter (`stripe.cjs`) heeft nu één driver, `sim`. Daarnaast verwerkt `webhooks.cjs` de Stripe-events, regelt `service.cjs` de operaties en tekenen `ui.js`, `owner_ui.js` en `install_ui.js` de schermen. `entitlementFor` in de durable front leest voortaan uit billing in plaats van uit `youri_ai_v1/fixtures.cjs`. De bestaande `access_policy.cjs` en `parallel_access_v1/*` blijven ongewijzigd.

**Tech Stack:**
- Node (CommonJS, `node --test`).
- Python 3.13 met psycopg (`py -3.13 -m unittest`).
- PostgreSQL 17 lokaal (127.0.0.1:5433).
- Vanilla JS in de browser.

**Spec:** `docs/superpowers/specs/2026-12-17-abonnementen-stripe-design.md`

## Global Constraints

- Alles lokaal. Geen netwerkcalls naar Stripe, geen echte e-mail, geen echte AI, geen push of deploy, niets naar productie (`Yourizorge/fitmetzorge`, `hgoygcviutmynaihcvpd`).
- Geen geheimen in git. Een webhook-secret voor de sim wordt per proces willekeurig gemaakt.
- Prijzen in eurocent, inclusief 21% btw. Pro: 999 per maand en 9990 per jaar. Youri AI: 1999 per maand en 19990 per jaar. Het btw-percentage is configureerbaar (`VAT_PERCENT=21`).
- Proef: tier `ai`, precies 30 dagen (`30*86400000` ms), maximaal één per account ooit, geen betaalgegevens, geen verlenging.
- Respijt bij een mislukte betaling volgt de Stripe-status `past_due`. De sim zet een abonnement 7 dagen na de eerste mislukte betaling op `canceled`. Daarna geldt Gratis, opnieuw abonneren mag, maar een nieuwe proef niet.
- Knopteksten (NL), letterlijk:
  - "Word gecoacht door Youri AI"
  - "Word Pro"
  - "Probeer 30 dagen gratis"
  - "Abonnement opzeggen"
  - "Toch niet opzeggen"
  - "Herroepen"
  - "Betalen en starten"
  - "Zet op beginscherm"
  - "Installeren"
- Alle UI-teksten in NL, EN en DE, op dezelfde manier als `youri_ai_v1/notify_ui.js` (arrays `[nl,en,de]`).
- Toegang beslist alleen de server. Een terugkeer van de betaalpagina geeft nooit zelf toegang.
- Owner-acties (gratis toegang, kortingscodes, PT-beheer, overzicht) mag alleen het actor-id `OWNER_ACTOR` doen. Dat is de nieuwe synthetische owner `youri@example.invalid`.
- Bestanden die je **niet** wijzigt:
  - `access_policy.cjs`
  - `parallel_access_v1/*`
  - `youri_ai_v1/entitlement.cjs`
  - de bestaande migraties onder `supabase/migrations/`

  Lukt iets niet zonder wijziging, stop dan en meld het.
- Huisstijl: fjordpalet `#30566A` / `#23414F` / `#C9DAE1` / `#F7F8F6`, koppen in Zilla Slab (lokaal als die er al staat, anders een serif-fallback).

## Review Focus

1. **Dubbel klikken op "Betalen en starten" in twee tabbladen** mag één open sessie opleveren en nooit twee abonnementen. Test: `checkout_start twice returns the same open session` (Task 5).
2. **Een event komt dubbel of in de verkeerde volgorde binnen** (`subscription.deleted` vóór `checkout.session.completed`). De eindtoestand volgt dan het opgehaalde abonnement. Test: `out-of-order and duplicate events converge` (Task 4).
3. **De proef is verlopen en het lid probeert opnieuw.** Het antwoord is `trial_used`, zonder grant. Test in Task 1.
4. **Youri geeft gratis toegang aan iemand die al betaalt.** Er wordt niets automatisch opgezegd en het overzicht toont `paying_and_free`. Test in Task 5.
5. **De iPhone opent de app via Instagram (in-app browser).** De installatiehulp toont "Open in Safari" en geen stappen. Test in Task 9.

---

### Task 1: Pure toegangsregels

**Files:**
- Create: `_offline/phase6e_server_v1/billing_v1/rules.cjs`
- Test: `_offline/phase6e_server_v1/billing_v1/rules.test.cjs`

**Interfaces:**
- Produces:
  - `PRICES`: `{pro:{month:999,year:9990},ai:{month:1999,year:19990}}`
  - `VAT_PERCENT=21`, `TRIAL_MS`, `FAR_END=Date.UTC(2099,11,31)`
  - `grantsFor(state, now) -> Array<{id,kind,tier,start,end,revoked}>`, met `kind ∈ trial|subscription|complimentary|personal_coaching`. Een open einde wordt `FAR_END`.
  - `startTrial(state, now) -> {ok:true,mutations}|{ok:false,code:'trial_used'|'already_ai'}`
  - `summary(state, now) -> {tier, source, trial:{end,daysLeft}|null, subscription:{plan,interval,status,periodEnd,cancelAtPeriodEnd}|null, flags:string[]}`. De flags omvatten `paying_and_free`, `past_due` en `trial_ended`.
  - `envelopeFor(actor, view, state) -> {envelope,expected,now}|null`. Het formaat is gelijk aan `youri_ai_v1/fixtures.cjs::entitlementFor`, met bron-id `'fmz-billing-local-'+actor`, `version=state.revision+1` en `synthetic_only:true, verified:true`. `now` is `view.state.clock`.

- [ ] **Step 1: Write the failing tests.** Neem deze tests op:
  - `trial grant is exactly 30 days tier ai`
  - `second trial returns trial_used even after expiry`
  - `subscription active|trialing|past_due grants tier; canceled|incomplete|unpaid does not`
  - `complimentary without end uses FAR_END`
  - `highest tier wins (pro sub + ai complimentary => ai)`
  - `paying_and_free flag`
  - `envelopeFor passes parallel_access_v1/adapter.project with status PROJECTED_SYNTHETIC`. Deze test roept de echte adapter aan en houdt daarmee de bestaande poort vast.
- [ ] **Step 2: Run** `node --test billing_v1/rules.test.cjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `rules.cjs`. Bouw het per-lid statebeeld als `{revision, trial:{start}|null, subscriptions:[...], grants:[...], consents:[...], requests:[...]}`. Gebruik hetzelfde vorm als de `empty()` uit Task 2.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** met de message `billing: pure entitlement rules`.

### Task 2: Duurzame opslag (contract, PostgreSQL, pipe)

**Files:**
- Create: `billing_v1/store.cjs`, `billing_v1/store.py`, `billing_v1/migrations/20261217_billing.sql`
- Create: `billing_v1/store.test.cjs`, `billing_v1/test_store.py`
- Modify:
  - `durable_local.py::serve_main`: routeer stdin-regels met `"billing":1` naar `billing_store.handle_line`. `"youri":1` blijft ongewijzigd.
  - `durable_local_front.cjs::startBackend`: een tweede pending-map voor `billing:1`, en een tweede functie `billingStore(request)` die wordt teruggegeven.

**Interfaces:**
- Produces:
  - `store.cjs`:
    - `memory()` en `remote(call)` met `load(actor)` en `apply(actor,revision,mutations)`;
    - `empty()`;
    - `check(m)`;
    - ops `trial_put`, `subscription_put` (upsert op `stripe_id`), `grant_put`, `grant_revoke`, `consent_put`, `event_seen` (idempotentie op `event_id`, globaal uniek), `request_put`, `request_status`, `mail_put`.
  - Een aparte owner-namespace `actor='__owner__'` voor `coupon_put`, `coupon_status` en de PT-inbox-index.
  - Schema `fmz_billing_local` met een eigen tabel `migrations`, net als `fmz_youri_local`.

- [ ] **Step 1: Write the failing tests.**
  - JS-tests: `check rejects unknown op`, `event_seen twice => store_conflict`, `subscription_put upserts by stripe_id`, `apply bumps revision once`.
  - Python-tests op een database met het prefix `fmz_staging_lokaal`, volgens het patroon van `youri_ai_v1/test_notify_store.py`: `revision conflict`, `apply is one transaction (bad 2nd mutation leaves nothing)`, `duplicate event id rejected`.
- [ ] **Step 2: Run** `node --test billing_v1/store.test.cjs` en daarna `py -3.13 -m unittest billing_v1.test_store`. Expected: FAIL.
- [ ] **Step 3: Implement.** Volg `youri_ai_v1/notify_store.cjs` / `.py` en de migratie `youri_ai_v1/migrations/20261216_youri_notifications.sql`. De sha-registratie normaliseert CRLF→LF met `durable_local.migration_digest`.
- [ ] **Step 4: Run** de beide tests en ook `py -3.13 -m unittest test_durable_local`. Expected: PASS.
- [ ] **Step 5: Commit** met de message `billing: durable store over the private pipe`.

### Task 3: Nagebootste Stripe

**Files:**
- Create: `billing_v1/stripe.cjs`, `billing_v1/sim_checkout.html`, `billing_v1/stripe.test.cjs`

**Interfaces:**
- Produces: `createStripe({driver:'sim', now:()=>ms, secret}) -> {`
  - `createCheckoutSession({customer, price, promotionCode, idempotencyKey, successUrl, cancelUrl}) -> {id,url,status:'open'}`
  - `getSubscription(id)`
  - `cancelAtPeriodEnd(id, bool)`
  - `cancelNow(id)`, voor herroepen
  - `refund(invoiceId)`, voor herroepen (naar rato, sim: volledig binnen 14 dagen)
  - `createPortalSession(customer) -> {url}`
  - `createCoupon({percentOff|amountOff, duration:'once'|'repeating'|'forever', durationInMonths})`
  - `createPromotionCode({coupon, code, maxRedemptions, expiresAt, active})`
  - `sim.completeCheckout(sessionId, {method:'ideal'|'card'|'apple_pay', outcome:'paid'|'async_pending'})`
  - `sim.settleAsync(sessionId, 'succeeded'|'failed')`
  - `sim.failRenewal(subId)`
  - `sim.advance(ms)`
  - `sign(payload) -> header`
  - `verify(raw, header) -> event|throw 'signature'`

  `}`. De events krijgen de vorm van echte Stripe-events: `{id, type, created, data:{object}}`. Types:
  - `checkout.session.completed`
  - `checkout.session.async_payment_succeeded` en `checkout.session.async_payment_failed`
  - `customer.subscription.updated` en `customer.subscription.deleted`
  - `invoice.paid` en `invoice.payment_failed`

  Abonnementen hebben `status`, `current_period_end`, `cancel_at_period_end` en `items.data[0].price.id`.

- [ ] **Step 1: Write the failing tests.**
  - `verify rejects tampered body`
  - `idempotencyKey returns same session`
  - `repeating coupon 1 month discounts only first invoice`
  - `failRenewal -> past_due; advance 7d -> canceled`
  - `cancelAtPeriodEnd keeps active until period end`
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Gebruik een HMAC-SHA256-header in Stripe-stijl: `t=...,v1=...`. De sim-betaalpagina toont het fjordlogo, het bedrag inclusief btw en de knoppen iDEAL / Apple Pay / Kaart / "Betaling mislukt (test)". Zet er duidelijk "TESTMODUS – er wordt niets betaald" op.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** met de message `billing: local Stripe simulator`.

### Task 4: Webhookverwerking

**Files:**
- Create: `billing_v1/webhooks.cjs`, `billing_v1/webhooks.test.cjs`

**Interfaces:**
- Consumes: Task 1 (`rules`), Task 2 (`store`) en Task 3 (`stripe.getSubscription`, `verify`).
- Produces: `handleEvent({store, stripe, actorForCustomer}, event) -> Promise<{applied:boolean, actor}>`
  - Eerst `event_seen`. Bij een conflict komt `{applied:false}` terug, zonder fout.
  - Daarna haalt hij altijd `getSubscription` opnieuw op en upsert hij die.
  - Toegang komt er alleen bij `payment_status==='paid'` of bij `async_payment_succeeded`.

- [ ] **Step 1: Write the failing tests.**
  - `out-of-order and duplicate events converge`
  - `async iDEAL→SEPA failure removes access`
  - `checkout completed with payment_status unpaid gives no access`
  - `invoice.payment_failed sets past_due flag (member keeps tier)`
  - `first paid invoice writes mail_put confirmation incl. consent text version and 14-day withdraw info`
  - `yearly subscription: mail_put renewal reminder 14 days before period end`
- [ ] **Step 2: Run, en daarna Step 3: Implement.** Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Commit** met de message `billing: idempotent webhook handling`.

### Task 5: Service-operaties (lid en owner)

**Files:**
- Create: `billing_v1/service.cjs`, `billing_v1/copy.cjs`, `billing_v1/service.test.cjs`

**Interfaces:**
- Produces: `create({store, stripe, now, ownerActor, origin}) -> { OPS, handle(actor, body) }`

  `OPS` voor het lid:
  - `billing_read` geeft `summary`, `prices`, `canWithdraw`, `trialAvailable` en `installHintDue`.
  - `billing_trial_start`
  - `billing_checkout_start{plan:'pro'|'ai', interval:'month'|'year', promo?, consent:{immediateStart:true, textVersion}}`. Zonder `consent.immediateStart===true` volgt `consent_required`. Er wordt een `consent_put` vastgelegd.
  - `billing_cancel`, met `cancelAtPeriodEnd(true)` plus `mail_put` "opzegging bevestigd".
  - `billing_resume`
  - `billing_withdraw`, alleen binnen 14 dagen na de eerste betaling, met `cancelNow` en `refund`.
  - `billing_portal`
  - `billing_pt_request{goal, days, note, contactOk:true}`, met `request_put` en `mail_put` aan de owner en een in-app melding voor de owner. Die melding gaat via de bestaande Youri-meldingen.

  `OPS` voor de owner:
  - `owner_overview`
  - `owner_grant{actor, tier, end|null, reason}`
  - `owner_revoke{grantId}`
  - `owner_pt_decide{requestId, accept:boolean, end|null}`
  - `owner_pt_add{actor, end|null}`
  - `owner_coupon_create{code, percentOff|amountOff, duration, months?, maxRedemptions?, expiresAt?, plans}`
  - `owner_coupon_pause{code}`
  - `owner_mail_outbox`

  Een niet-owner krijgt `owner_only`.

  `copy.cjs`: NL/EN/DE-teksten voor de e-mails in de outbox en de samenvatting vóór betaling (prijs, looptijd, verlenging, opzeggen).

- [ ] **Step 1: Write the failing tests.**
  - `checkout_start twice returns the same open session`
  - `checkout_start with active subscription => already_subscribed`
  - `checkout_start without consent => consent_required`
  - `cancel then resume`
  - `withdraw after 14 days => withdraw_expired`
  - `owner op by member => owner_only`
  - `owner_grant to paying member flags paying_and_free and does not cancel`
  - `pt_request writes mail_put to owner outbox`
  - `pt accept adds personal_coaching grant, route unchanged`
  - `coupon create maps to repeating coupon + promotion code`
  - `yearly after first year: cancel ends at the next monthly boundary` (config `YEARLY_AFTER_FIRST='monthly_cancel'`; sim: `cancel_at` = einde lopende maand)
  - Plan wisselen (Pro ↔ Youri AI, maand ↔ jaar) loopt via `billing_portal` (Stripe rekent naar rato); geen eigen op.
- [ ] **Step 2: Run, en daarna Step 3: Implement.** Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Commit** met de message `billing: member and owner operations`.

### Task 6: Koppelen in de durable app (en vaste testtoegang vervangen)

**Files:**
- Modify: `durable_local_front.cjs`
  - Maak een `billing`-service met de stripe-sim.
  - Routeer `/api/extensions`-operaties uit `billing.OPS`.
  - Nieuwe GET-routes `/billing/checkout/:id` (sim-pagina) en `/billing/return`.
  - Een interne webhook-aanroep: de sim stuurt een ondertekend event en de front controleert het met `verify`. De publieke POST-route `/billing/webhook` bestaat alleen voor de latere testmodus en eist een geldige handtekening.
  - De drie `entitlementFor`-callbacks gebruiken voortaan `rules.envelopeFor(actor, view, await billingState(actor))`.
- Modify: `durable_local.py`
  - Seed de owner `youri` (`_uid(9)`, primary `_uid(109)`).
  - Seed de billing-state, zodat de bestaande scenario's blijven werken:
    - member2: proef gestart 2 dagen geleden;
    - member3: proef vandaag;
    - member4: Gratis;
    - member: geen bron, dus op slot.
- Modify: `start-lokaal.ps1`, zodat de inloglijst ook `youri@example.invalid` noemt.
- Test: `billing_v1/front.test.cjs`

**Interfaces:**
- Consumes: Task 1 tot en met 5.
- Produces: `FMZ_OWNER_ACTOR` en de seed-constante `OWNER='16000000-0000-4000-8000-000000000009'`.

- [ ] **Step 1: Write the failing tests** op een lokale front met de memory-store:
  - `/api/extensions billing_read for member2 shows trial daysLeft 28`
  - `return page alone grants nothing`
  - `signed sim event grants ai`
  - `unsigned POST /billing/webhook => 400`
- [ ] **Step 2: Run, en daarna Step 3: Implement.** Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Run** de volledige suite: `node --test` (alle `*.test.cjs` onder `_offline/phase6e_server_v1`) en de Python-suites `test_durable_local`, `test_youri_day_durable`, `test_durable_onboarding` en `youri_ai_v1.test_notify_store`. Expected: alles groen. Daarnaast komen de bestaande Youri AI-tests (`day_coaching`, `sidecar`, `notify_*`) ongewijzigd door.
- [ ] **Step 5: Commit** met de message `billing: wire durable app; entitlement from billing`.

### Task 7: Ledenschermen

**Files:**
- Create: `billing_v1/ui.js`, `billing_v1/ui.css`, `billing_v1/ui.test.cjs` (jsdom-loos: test pure render-functies zoals `notify_ui` dat doet)
- Modify:
  - `product_extensions.cjs::ASSETS` krijgt de nieuwe bestanden.
  - `product_extensions_ui.js` mount `FMZBilling` op `tab==='account'` en zet een kaart "dag 31" op `today`.
  - `youri_ai_v1/notify_ui.js` maakt de knop "Probeer 30 dagen gratis" werkend: hij roept `billing_trial_start` aan en het label "voorbeeld · nog niet actief" verdwijnt.

**Interfaces:**
- Consumes: de `billing_*`-OPS uit Task 5.
- Produces: `FMZBilling.create({document, host, place:'account'|'today', language, request})`

Schermen:
- **Account → Abonnement:**
  - het huidige niveau met de volgende betaaldatum of einddatum;
  - de knoppen uit de Global Constraints;
  - een keuze voor maand of jaar;
  - een linkje "Heb je een code?", dat een veld uitklapt;
  - een samenvatting van prijs, looptijd, verlenging en opzeggen, met het vinkje voor de herroeping, vóór "Betalen en starten";
  - "Herroepen" alleen tijdens `canWithdraw`;
  - "Betaalmethode wijzigen" en "Facturen", via `billing_portal`.
- **Personal Coaching-aanvraag:** het formulier met de status "Aanvraag verstuurd".
- **Vandaag, dag 31:** de kaart "Je proef is afgelopen" met de knoppen "Word gecoacht door Youri AI" en "Terug naar Gratis".
- **Terugkeer na betalen:** "Betaling wordt verwerkt…". Dit vraagt `billing_read` opnieuw op (elke 2 s, maximaal 30 s), tot het niveau verandert.

- [ ] **Step 1: Write the failing tests.**
  - `cancel shows one confirmation with access-until date`
  - `promo field hidden until link clicked`
  - `checkout button disabled until consent checked`
  - `withdraw button only when canWithdraw`
  - `day-31 card only with trial_ended flag`
  - `NL/EN/DE keys complete`
- [ ] **Step 2: Run, en daarna Step 3: Implement** in de fjordhuisstijl. Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Commit** met de message `billing: member screens`.

### Task 8: Owner-beheerscherm

**Files:**
- Create: `billing_v1/owner_ui.js`, `billing_v1/owner_ui.test.cjs`
- Modify: `product_extensions_ui.js`, zodat het scherm alleen te zien is als `billing_read` `isOwner:true` teruggeeft. Voeg dat veld toe in Task 5's `billing_read`, inclusief test.

**Interfaces:**
- Consumes: de `owner_*`-OPS.

Onderdelen:
- **Ledenoverzicht:** per lid niveau, bron, einddatum, status en een waarschuwing bij `paying_and_free` met de knop "Betaald abonnement stoppen aan einde periode". Daarnaast een kolom "AI-kosten deze maand". Lokaal is die 0, en de bron is de bestaande provider-ledger als die er is. Anders toon je "nog geen gegevens".
- **"Geef gratis toegang"**, met niveau, een optionele einddatum en een reden.
- **PT-aanvragen**, met Accepteren, Afwijzen en "Lid als PT-klant toevoegen".
- **Kortingscodes:** aanmaken met de velden uit Task 5, en pauzeren.
- **Postvak-uit (e-mail, test).**

- [ ] **Step 1: Write the failing tests.**
  - `non-owner render shows nothing`
  - `grant form requires tier`
  - `coupon form validates percent 1–100 and months>=1`
  - `paying_and_free shows warning action`
- [ ] **Step 2: Run, en daarna Step 3: Implement.** Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Commit** met de message `billing: owner screen`.

### Task 9: "Zet op beginscherm"-hulp (PWA)

**Files:**
- Create: `billing_v1/install_ui.js`, `billing_v1/install_ui.test.cjs`, `billing_v1/manifest.webmanifest`, plus icons uit `Documents/FitMetZorge/_huisstijl/fjord-2026-12-16/drukwerk-logo/` (het herstelde app-icoon, 192 en 512 px)
- Modify:
  - `durable_local_front.cjs`: serveer het manifest en de icons (Content-Type `application/manifest+json` en `image/png`).
  - `ui.html`, via `extensions.html`: voeg `<link rel="manifest">` en `apple-touch-icon` toe.

**Interfaces:**
- Produces: `FMZInstall.create({window, document, host, language, snoozeStore:localStorage})` en `platform(ua, standalone) -> 'android'|'ios'|'inapp'|'installed'|'other'`.

Gedrag:
- **Android:** vangt `beforeinstallprompt`. De pop-up heeft de knop "Installeren", die `prompt()` aanroept. Bij `appinstalled` verschijnt "De app staat op je beginscherm".
- **iOS:** een pop-up met 2 geïllustreerde stappen (het deel-icoon, daarna "Zet op beginscherm") en de zin dat meldingen op de iPhone alleen werken vanaf het beginscherm. Bij de eerste start in standalone verschijnt "Gelukt!".
- **inapp** (Instagram, FBAN, FBAV): "Open deze pagina in Safari" of "Open deze pagina in Chrome".
- **Triggers:** de pop-up komt na een geslaagde betaling, na de start van de proef en na de keuze voor Gratis, plus via een knop in Account. "Later" snoozet 3 dagen.

- [ ] **Step 1: Write the failing tests.**
  - `platform detects Instagram in-app on iPhone as inapp`
  - `standalone => installed, no popup`
  - `later snoozes 3 days`
  - `android uses deferred prompt once`
- [ ] **Step 2: Run, en daarna Step 3: Implement.** Expected: eerst FAIL, dan PASS.
- [ ] **Step 4: Commit** met de message `billing: add-to-home-screen helper`.

### Task 10: End-to-end controle in de browser en documentatie

**Files:**
- Create: `docs/BILLING_LOCAL_20261217.md`, in eenvoudig Nederlands, voor Youri: wat werkt, hoe je het test, welke testaccounts er zijn en wat nog ontbreekt voor live, waaronder een Stripe-account, echte e-mail en de juridische check.

- [ ] **Step 1: Start de app.** Draai `start-lokaal.ps1` op poort 18780.
- [ ] **Step 2: Doorloop de scenario's** in de browser-pane, op desktop en op mobiel (375×812):
  1. member4: proef starten, en dan de installatiehulp.
  2. member4: daarna "Word gecoacht door Youri AI" met de jaarkeuze, een code `TEST50` (die de owner eerst aanmaakt) en iDEAL in de sim. Controleer de tussenstand "Betaling wordt verwerkt…" en daarna toegang.
  3. Opzeggen, en daarna "Toch niet opzeggen".
  4. Een mislukte betaling, daarna de sim 7 dagen vooruit, en controleren dat het lid terug is op Gratis.
  5. member: een PT-aanvraag. Daarna youri: de melding en de outbox-mail zien, de aanvraag accepteren, en controleren dat member Youri AI heeft.
  6. youri: gratis toegang geven aan member2, en de waarschuwing `paying_and_free` controleren als member2 betaalt.
  7. Herroepen binnen 14 dagen.
- [ ] **Step 3: Run de volledige suites** uit Task 6 Step 4. Expected: alles groen.
- [ ] **Step 4: Commit** met de message `billing: local E2E notes`.
