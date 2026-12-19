# Stripe sandbox connection (billing_v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, Youri's choice). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Let the local app use Youri's real Stripe sandbox (test mode) in place of the built-in simulator. Members are sent to Stripe's real payment page, and subscriptions, cancellations, refunds and rewards go through Stripe.

**Architecture:**
- **New driver.** A new file `billing_v1/stripe_test.cjs` offers the same methods as the `sim` driver. It talks to the Stripe API through `fetch` and pins the API version.
- **Events by polling.** It reads events from `GET /v1/events` every 5 seconds, plus once right away when someone returns from paying. A webhook is not possible on localhost and the Stripe CLI is not wanted. Each event goes to the existing `webhooks.handleEvent`, which is already idempotent through `event_seen`.
- **Switching the driver.** `front.cjs` picks the driver from `FMZ_STRIPE_KEY_FILE`. Without that file, everything stays exactly as it was (the simulator).

**Tech Stack:** Node 22 (`fetch`, `node:test`), no new packages.

**Spec:** this conversation (2026-12-19). Youri has a sandbox called "FitmetZorge sandbox" (NL, EUR). The key is in `_lokaal/stripe-test.env`. Prices exist as lookup_keys `fmz_{plan}_{interval}`, `tax_behavior` inclusive, with product metadata `fmz_plan`.

## Global Constraints
- Use only `sk_test_` keys. An `sk_live_` key, or any other key, is refused with `stripe_live_key_refused`.
- Never print, log, commit or put the key in an error message.
- Send `Stripe-Version: 2024-06-20` on every request. In that version `current_period_*` sits on the subscription and `invoice.charge` still exists.
- Stripe returns times in seconds; billing_v1 works in milliseconds. Convert at the edge of the driver.
- Without a key file, behaviour stays identical. All existing billing_v1 tests must stay green.
- The simulator pages (`/billing/checkout/*`, `/billing/sim/complete`, `/billing/portal/*`) and the owner sim ops work only with the `sim` driver. With `test` the sim ops answer `{ok:false,code:'sim_only'}`.

## Review Focus
- An event arrives for a customer that billing_v1 does not know (another test in the sandbox) → `handleEvent` ignores it and nothing crashes. Test lives in Task 2.
- A Stripe error (4xx/5xx, network down) during polling → the poller keeps running at the next interval and the server does not crash. Test lives in Task 2.
- The success/cancel URL must be absolute, because Stripe refuses `''`. The origin comes from the server's port. Test lives in Task 3.
- Restart of the server → events from the last 3 days are processed again without double effects (event_seen). Test lives in Task 2.
- A subscription without any paid invoice yet (iDEAL still pending) → `first_paid_at` is `''` and `amount_paid` is `''`, exactly as in sim. Test lives in Task 1.

---

### Task 1: Test driver — requests and normalisation

**Files:**
- Create: `billing_v1/stripe_test.cjs`
- Test: `billing_v1/stripe_test.test.cjs`

**Interfaces:**
- Produces:
  - `readKeyFile(path) -> string`. Throws `stripe_key_missing` or `stripe_live_key_refused`.
  - `createStripeTest({secretKey, fetch=globalThis.fetch, now=()=>Date.now()})` returns an object with:
    - `driver:'test'` and `now()`;
    - every method of the `sim` API: `createCustomer`, `createCheckoutSession`, `getCheckoutSession`, `getSubscription`, `cancelAtPeriodEnd`, `setCancelAt`, `cancelNow`, `refundLatest`, `createPortalSession(customer, returnUrl)`, `createCoupon`, `createPromotionCode`, `setPromotionCodeActive`, `addCredit`, `extendPeriod`;
    - `pollEvents(handler)` (Task 2).
- Normalisation rules:
  - The subscription becomes the sim form `subView`:
    - times ×1000;
    - `items.data[0].price.metadata.plan` comes from `price.metadata.fmz_plan`, or else from `lookup_key`;
    - `metadata.first_paid_at` is the earliest `status_transitions.paid_at`×1000 of its paid invoices, or `''`;
    - `metadata.amount_paid` is the newest `amount_paid`, or `''`;
    - `metadata.promo` is `discount.promotion_code.code`, or `''`.
  - The checkout session becomes `{id,url,status,payment_status,customer,subscription,amount_total,amount_subtotal,promotion_code,plan,interval}`.

- [ ] Step 1: Write the tests with a fake `fetch` that records requests and returns fixed JSON.
  - `readKeyFile` refuses `sk_live_x`, a missing file and an empty value.
  - `createCheckoutSession` does three things:
    - looks up the price with `GET /v1/prices?lookup_keys[]=fmz_ai_month`;
    - sends a `POST /v1/checkout/sessions` containing `mode=subscription`, `line_items[0][price]=price_x`, `line_items[0][quantity]=1`, `customer`, `success_url`, `cancel_url` and `Idempotency-Key`;
    - sends a promo as `discounts[0][promotion_code]` after looking up the code.
  - Every request has `Authorization: Basic …`, `Stripe-Version: 2024-06-20`, and no key in the URL.
  - `getSubscription` gives `webhooks.record()` values in milliseconds, with `plan:'ai'` and `first_paid_at` in milliseconds. Without paid invoices, `first_paid_at` is `null`.
  - `refundLatest(id,{share:0.5})` sends `POST /v1/refunds` with `charge` from the newest paid invoice and `amount` equal to half of it.
  - `setCancelAt(id, msValue)` sends `cancel_at` in seconds.
  - `addCredit` sends `POST /v1/customers/{id}/balance_transactions` with `amount=-cents`, `currency=eur` and `Idempotency-Key`.
  - A Stripe error (`status 400`) becomes an `Error('stripe_request_failed')`, and the message does not contain the key.
- [ ] Step 2: `node --test billing_v1/stripe_test.test.cjs` should FAIL, because the module does not exist yet.
- [ ] Step 3: Implement. Use form-encoding (`URLSearchParams`, nested keys as `a[b]`), 1 retry on 429/5xx, and a 20-second timeout through `AbortSignal.timeout`.
- [ ] Step 4: The same command should PASS.
- [ ] Step 5: Commit.

### Task 2: Reading events (polling)

**Files:** Modify `billing_v1/stripe_test.cjs`. Test in `billing_v1/stripe_test.test.cjs`.

**Interfaces:**
- `pollEvents(handler) -> {handled:number}` works like this:
  - The first call fetches events with `created[gte]` set to now minus 3 days. After that it fetches only events newer than the last one seen (`ending_before`).
  - It passes them to `handler(event)` from oldest to newest.
  - Only these types count: `checkout.session.*`, `customer.subscription.*`, `invoice.paid` and `invoice.payment_failed`.
  - For an invoice event, `credit_used` is added as `max(0, ending_balance - starting_balance)`.
  - An error inside the handler skips only that event. A Stripe error throws `stripe_request_failed`, and the next call retries from the same cursor.

- [ ] Step 1: Write these tests.
  - Two polls with fake pages: the first handles e1 and e2 in oldest-first order, the second handles only e3.
  - An unknown event type is skipped.
  - A handler error on e1 still lets e2 be handled.
  - A 500 error from fetch throws, and after it the cursor is unchanged.
  - Together with `webhooks.handleEvent` and `store.memory()`, an event for an unknown customer gives `{applied:false}` and does not throw.
  - Processing the same event twice gives one `subscription_put` and leaves `event_seen` the same.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit.

### Task 3: Choosing the driver in front.cjs and the start script

**Files:**
- Modify:
  - `billing_v1/front.cjs`
  - `durable_local_front.cjs` (pass `publicOrigin`)
  - `start-lokaal.ps1` (set `FMZ_STRIPE_KEY_FILE` when `_lokaal/stripe-test.env` exists, and show "Betalen: Stripe-sandbox (testmodus)")
- Test: `billing_v1/front_stripe_test.test.cjs`

**Interfaces:**
- `front.create({..., stripe:given=null, stripeKeyFile=process.env.FMZ_STRIPE_KEY_FILE||null, origin=''})`:
  - A given `stripe` object (from tests) or a key file selects the test driver.
  - `clock()` is `stripe.sim ? stripe.sim.now() : now()`, and it replaces every `stripe.sim.now()`.
  - `svc` gets `origin`.
  - The poller runs every 5 s (`unref`). `GET /billing/return` polls once before it redirects.
- `createServer({..., publicOrigin})`: `main` passes `'http://127.0.0.1:'+port`.

- [ ] Step 1: Write these tests, using a fake test driver with the same methods and a `pollEvents` spy.
  - `billing_checkout_start` returns the Stripe `url` (`https://checkout.stripe.com/…`), and `successUrl` starts with `http://127.0.0.1:18781/billing/return`.
  - `owner_sim_advance` returns `sim_only`.
  - `GET /billing/checkout/cs_x` returns 404.
  - `GET /billing/return` has called `pollEvents` once.
  - Without a key file, `create()` still uses `sim`.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS, plus run all billing_v1 tests (`node --test billing_v1/`), which must stay green.
- [ ] Step 5: Commit.

### Task 4: Live check against the sandbox

**Files:** Create `billing_v1/tools/sandbox_smoke.cjs`. It does not run in the normal test suite, because it needs a network and a key.

- [ ] Step 1: The script does these things:
  - reads the key with `readKeyFile`;
  - starts `front.create` with `store.memory()` and the real test driver;
  - runs `billing_checkout_start` for a synthetic actor and checks that the URL starts with `https://checkout.stripe.com/`;
  - creates a subscription for the same Stripe customer through the API (`payment_method=pm_card_visa`, price `fmz_ai_month`). This replaces the hosted page, which a script cannot fill in;
  - runs `pollEvents` until the member's billing summary shows `tier:'ai'` (at most 30 s);
  - runs `billing_cancel` and checks `cancel_at_period_end`;
  - cleans up with `cancelNow`.
  - It prints only status lines, never the key.
- [ ] Step 2: Run `node billing_v1/tools/sandbox_smoke.cjs`. Expected: `smoke ok`.
- [ ] Step 3: Commit.
