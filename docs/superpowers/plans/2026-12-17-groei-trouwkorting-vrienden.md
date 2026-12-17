# Groei (loyaliteitskorting + vrienden uitnodigen) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automatic loyalty rewards for members who really train (3 of 4 weeks) and a server-checked "invite a friend" reward, in the LOCAL durable app.

**Architecture:** New module `growth_v1` built like `geld_v1`: a pure rules file, a store contract with pure `apply()` (process memory or PostgreSQL over the private pipe, tag `{"growth":1}`), a service with ops + `tick()`, a front wiring file, and member/owner UI. Rewards reach the member through `billing_v1`: bonus Youri AI days as a grant, money off as a customer **credit** on the next invoice, extra days for yearly members as a **period extension**. The front records trainings into a server-timestamped log after successful completions.

**Tech Stack:** Node 22 (CommonJS, `node:test`), Python 3.13 + psycopg 3, PostgreSQL 17 (local, port 5433), vanilla JS UI.

**Spec:** `docs/superpowers/specs/2026-12-17-groei-loyaliteitskorting-vrienden-design.md`

All paths below are relative to `_offline/phase6e_server_v1/` unless they start with `docs/`.

## Global Constraints

- Local only: never touch APPFMZ production / Supabase; no real Stripe (simulator `billing_v1/stripe.cjs` only); no real e-mail; no real AI; synthetic data only.
- Every number is computed on the server; the UI only displays.
- Times are server time (`now()`), never a date from the browser. Calendar days and weeks in `Europe/Amsterdam`.
- Training counts: max 1 per calendar day; needs ≥ 3 completed sets.
- Training month = 28-day block counted from the member's very first paid day (`first_paid_at` of their earliest subscription), continuing through cancel/return; a block counts only if it lies wholly inside paid time and has a training in ≥ 3 of its 4 weeks (week = 7-day part of the block).
- Loyalty steps (counted training months): 2 → 25%, 6 → 50%, 12 → 100% (one free month); after that every 6 more (18, 24, 30, …) → 25%. Each step at most once per member, never again after revoke.
- Monthly payers: credit = percent × monthly price of their current plan (`PRICES[plan].month`: pro 999, ai 1999 cents), rounded to whole cents. Yearly payers: days added to their period instead: 25% → 7, 50% → 14, 100% → 28 days.
- Free / trial members: no loyalty reward (training months need paid time anyway).
- Referral reward 14 days Youri AI each: free/trial → grant `kind:'referral'`, tier `ai`, starting at the end of the latest live AI trial/bonus grant (or now); Pro payer → same grant starting now; monthly AI payer → credit 50% of 1999 = 1000 cents; yearly AI payer → period extension 14 days.
- Referral is valid when within 30 days after entering the code: new account (no subscription, no trial, no earlier code), intake done (onboarding phase ≥ `intake_saved`), first training in the growth log. Max 2 rewarded referrals per calendar month per inviter; beyond that only the friend is rewarded.
- Invite code: 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`; one per member; a member can enter one code once, never their own, never after the account has a subscription/trial.
- Revoke (owner): only rewards not yet used (`status:'earned'`); the step stays used; logged as an added record, nothing erased.
- Copy in Dutch, Youri's tone; fjord colours (#30566A / #23414F / #C9DAE1 / #F7F8F6).
- PowerShell: refresh `$env:Path` in every call; write files with the Edit/Write tools, not `Set-Content`.

## Review Focus

1. A block that is half before the first payment or overlaps a cancelled gap → must not count (test in Task 1).
2. Two trainings on the same day, or one late at 23:30 and one at 00:30 Amsterdam time → day boundary in Amsterdam, not UTC (test in Task 1).
3. `tick()` running twice, or crashing between "reward earned" and "billing credited" → no double credit/grant (idempotent reward id; test in Task 3).
4. Member enters a code, then starts a trial before qualifying → referral becomes invalid (test in Task 3).
5. Owner 'Testen' time-shift (`sim_shift`) moves billing times back → growth times must move with it, or loyalty never triggers in a test (test in Task 4).

---

### Task 1: Pure rules (`growth_v1/rules.cjs`)

**Files:**
- Create: `growth_v1/rules.cjs`
- Test: `growth_v1/rules.test.cjs`

**Interfaces:**
- Produces:
  - `amsDay(ms) -> 'YYYY-MM-DD'`
  - `paidSpans(subscriptions) -> [{start,end}]` (merged spans from billing subscription records with `first_paid_at!==null`: from `first_paid_at`/`period_start` to `cancel_at || (status granting ? now-capped period_end : period_end)`; the caller passes `now`)
  - `trainingMonths(logDays: string[], spans, firstPaid: number|null, now) -> {counted:number, current:{block:number, weeksTrained:number, daysLeft:number}|null}`
  - `steps(counted) -> [{step:number, percent:25|50|100}]` (all steps reached so far: 2→25, 6→50, 12→100, 18→25, 24→25, …)
  - `rewardFor({percent, plan, interval}) -> {kind:'credit', cents} | {kind:'extend', days}`
  - `CODE_ALPHABET`, `newCode(randomBytes) -> string`

- [ ] **Step 1: Write the failing tests** (`rules.test.cjs`)

```js
test('steps: 2,6,12 then every 6',()=>{
 assert.deepEqual(R.steps(1),[]);
 assert.deepEqual(R.steps(2),[{step:2,percent:25}]);
 assert.deepEqual(R.steps(12).map(s=>s.percent),[25,50,100]);
 assert.deepEqual(R.steps(30).map(s=>s.step),[2,6,12,18,24,30]);
 assert.deepEqual(R.steps(30).slice(3).map(s=>s.percent),[25,25,25]);
});
test('rewardFor: monthly credit, yearly days',()=>{
 assert.deepEqual(R.rewardFor({percent:25,plan:'ai',interval:'month'}),{kind:'credit',cents:500});
 assert.deepEqual(R.rewardFor({percent:50,plan:'pro',interval:'month'}),{kind:'credit',cents:500});
 assert.deepEqual(R.rewardFor({percent:100,plan:'ai',interval:'month'}),{kind:'credit',cents:1999});
 assert.deepEqual(R.rewardFor({percent:25,plan:'ai',interval:'year'}),{kind:'extend',days:7});
 assert.deepEqual(R.rewardFor({percent:100,plan:'pro',interval:'year'}),{kind:'extend',days:28});
});
test('a block counts with training in 3 of its 4 weeks',()=>{
 // first paid 2026-01-05 (Monday) 10:00 Amsterdam; trainings in weeks 1,2,4 of block 1
 const first=Date.parse('2026-01-05T09:00:00Z'),spans=[{start:first,end:first+200*DAY}];
 const r=R.trainingMonths(['2026-01-06','2026-01-13','2026-01-27'],spans,first,first+29*DAY);
 assert.equal(r.counted,1);
 const r2=R.trainingMonths(['2026-01-06','2026-01-07','2026-01-27'],spans,first,first+29*DAY);
 assert.equal(r2.counted,0); // only 2 weeks
});
test('a block not wholly inside paid time does not count',()=>{
 const first=Date.parse('2026-01-05T09:00:00Z');
 const spans=[{start:first,end:first+20*DAY},{start:first+40*DAY,end:first+200*DAY}];
 const days=['2026-01-06','2026-01-13','2026-01-20','2026-01-27','2026-02-03','2026-02-10','2026-02-17','2026-02-24'];
 assert.equal(R.trainingMonths(days,spans,first,first+60*DAY).counted,0); // block 1 cut by gap, block 2 starts in gap
});
test('amsDay uses Amsterdam midnight',()=>{
 assert.equal(R.amsDay(Date.parse('2026-01-06T23:30:00Z')),'2026-01-07');
});
test('current block progress is shown',()=>{
 const first=Date.parse('2026-01-05T09:00:00Z');
 const r=R.trainingMonths(['2026-01-06','2026-01-13'],[{start:first,end:first+100*DAY}],first,first+15*DAY);
 assert.deepEqual(r.current,{block:1,weeksTrained:2,daysLeft:13});
});
test('newCode uses the safe alphabet, 6 chars',()=>{
 const c=R.newCode(Buffer.from([0,1,2,3,4,255]));
 assert.match(c,/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
});
```

- [ ] **Step 2: Run, expect FAIL** — `node --test growth_v1/rules.test.cjs` → `Cannot find module './rules.cjs'`.
- [ ] **Step 3: Implement** the functions above. Block k (1-based) = `[first+(k-1)*28d, first+k*28d)`; only blocks with end ≤ now are "done" (counted); the block containing `now` is `current`. Week w of a block = `[blockStart+(w-1)*7d, +7d)`; a week is trained when any log day's Amsterdam noon (`Date.parse(day+'T12:00:00+01:00')`) falls in it — simple and DST-safe enough for counting. `rewardFor` credit = `Math.round(PRICES[plan].month*percent/100)` (import `PRICES` from `../billing_v1/rules.cjs`).
- [ ] **Step 4: Run, expect PASS** (7 tests).
- [ ] **Step 5: Commit** `git add growth_v1/rules.cjs growth_v1/rules.test.cjs; git commit -m "growth: pure loyalty rules"`

---

### Task 2: Store contract + PostgreSQL driver

**Files:**
- Create: `growth_v1/store.cjs`, `growth_v1/store.test.cjs`, `growth_v1/growth_store.py`, `growth_v1/test_growth_store.py`, `growth_v1/migrations/20261217_growth.sql`
- Modify: `durable_local.py` (load `growth_store.GrowthStore`, add to the pipe chain like `geld`), `durable_local_front.cjs` (pipe tag `growth`, pass `growthStore` to `createServer`)

**Interfaces:**
- Produces (`store.cjs`):
  - one document per actor plus `OWNER_DOC='__owner__'` index doc `{revision, codes:{CODE:actor}}`.
  - member doc `empty() = {revision:0, code:null, days:[], invited_by:null, invited_at:null, referral:null, rewards:[]}`
    - `days`: sorted unique Amsterdam days with a counted training (cap 2000)
    - `referral`: `null | {status:'pending'|'valid'|'invalid', at}`
    - `rewards`: `{id, kind:'loyalty'|'referral_inviter'|'referral_friend', step:number|null, percent:number|null, form:'credit'|'extend'|'grant', cents:number|null, days:number|null, status:'earned'|'used'|'revoked', at, used_at:number|null, friend:string|null}` (cap 200)
  - ops: `code_put {code}`, `day_add {day}` (no-op if present), `invite_put {by, at}`, `referral_status {status, at}`, `reward_put {record}` (id unique → `store_conflict`), `reward_used {id, at}` (only from `earned`), `reward_revoke {id, at}` (only from `earned`), `sim_shift {ms}` (moves `invited_at`, `referral.at`, reward `at`/`used_at` back; `days` move back by whole days: `Math.floor(ms/DAY)`); owner doc op `code_index {code, actor}` (conflict if code taken).
  - `memory()` and `remote(call)` exactly like `geld_v1/store.cjs` (`load(key)`, `apply(key, revision, mutations)`, `list()`).
- Python driver: like `geld_v1/geld_store.py`, schema `fmz_growth_local`, table `docs(key text primary key, revision int, doc jsonb, updated_at)`, key regex `^(__owner__|[0-9a-f-]{36})$`, requests `load`, `put`, `list`; tag `"growth":1`.

- [ ] **Step 1: Failing tests** in `store.test.cjs`: `day_add` twice keeps one day; `reward_put` duplicate id → throws `store_conflict`; `reward_used` on revoked → `store_conflict`; `code_index` with taken code → `store_conflict`; `sim_shift` of 3 days moves `'2026-01-10'` to `'2026-01-07'`; unknown op → `mutation_invalid`. In `test_growth_store.py`: put/load round trip, revision conflict, bad key → `request_invalid`, reply keeps the pipe `id`.
- [ ] **Step 2: Run, expect FAIL** — `node --test growth_v1/store.test.cjs`; `py -3.13 -m unittest growth_v1.test_growth_store`.
- [ ] **Step 3: Implement** store.cjs, growth_store.py, migration, and the pipe wiring (`{growth:1}` tag in `startBackend`, `growthStore=pipe('growth')`).
- [ ] **Step 4: Run, expect PASS**, plus `test_durable_local` still green.
- [ ] **Step 5: Commit** `growth: store (memory + local PostgreSQL)`.

---

### Task 3: Billing hooks (credit, extension, referral grant)

**Files:**
- Modify: `billing_v1/stripe.cjs`, `billing_v1/store.cjs`, `billing_v1/rules.cjs`, `billing_v1/webhooks.cjs`, `billing_v1/service.cjs`, `billing_v1/front.cjs`
- Test: `billing_v1/growth_hooks.test.cjs`

**Interfaces:**
- Produces (on the billing front object): `billing.reward(actor, {id, form, cents, days}) -> {ok:true} | {ok:false, code}` — idempotent per `id`:
  - `form:'credit'`: `stripe.addCredit(customer, cents, idempotencyKey=id)` (sim: per-customer balance; `invoice()` uses `min(balance, amountAfterDiscount)` and records it as `credit_used` on the invoice; real Stripe later: customer balance transaction).
  - `form:'extend'`: `stripe.extendPeriod(subscriptionId, days*DAY, idempotencyKey=id)` (sim: `period_end += ms`, emits `customer.subscription.updated`; real Stripe later: `trial_end` push).
  - `form:'grant'`: billing `grant_put` with new kind `'referral'` (allowed kinds now `complimentary|personal_coaching|referral`; reason `'vriend uitgenodigd'`), id = reward id.
- `billing.payingFor(actor, now) -> {plan, interval}|null` (current granting subscription with `first_paid_at`), `billing.spansFor(actor, now)` → uses `growth_v1/rules.paidSpans`, `billing.isNewAccount(actor) -> boolean` (no subscription ever, no trial, no grants).
- Billing doc gains `credits:[{id, cents, at}]` and `credit_used:number` (ops `credit_put`, `credit_used_add {cents}`); sim `restore` sets balance = Σcredits − credit_used; webhook `invoice.paid` with `credit_used>0` → `credit_used_add`. Idempotency for `extend`: billing doc `extensions:[id]` (op `extension_put {id}`); a second call with the same id does nothing.
- `rules.summary` priority map gains `referral` after `complimentary`.

- [ ] **Step 1: Failing tests** (`growth_hooks.test.cjs`, using `billing_v1/front.cjs` with memory store + sim like `service.test.cjs`):
  - monthly AI member, `reward(credit 500)` then `advance` to renewal → invoice `amount_paid === 1499`, geld `onMoney` gets 1499.
  - same reward id twice → balance used once (next renewal after that is 1999).
  - credit larger than one invoice (1999 + 500) → first invoice 0, next 1499.
  - restart (new front over the same store) keeps the unused balance.
  - yearly member `reward(extend 7)` → `summary().subscription.periodEnd` +7 days; same id again → unchanged.
  - free member `reward(grant 14)` → tier `ai` for 14 days, source `referral`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the hooks listed above.
- [ ] **Step 4: Run, expect PASS**, and all `billing_v1/*.test.cjs` + `geld_v1/*.test.cjs` green.
- [ ] **Step 5: Commit** `billing: credit, period extension and referral grant for growth rewards`.

---

### Task 4: Growth service (log, loyalty, referral, ops, tick)

**Files:**
- Create: `growth_v1/service.cjs`, `growth_v1/service.test.cjs`, `growth_v1/front.cjs`

**Interfaces:**
- Consumes: Task 1 rules, Task 2 store, Task 3 `billing.reward / payingFor / spansFor / isNewAccount`, `billing.store.load(actor)` for `first_paid_at`.
- Produces `growth_v1/front.cjs` `create({growthStore, billing, phaseFor:(actor)=>string|null, ownerActor, now, randomBytes}) -> {OPS, handle(actor, body), record(actor, {sets}), tick(), simShift(ms)}`:
  - `record(actor,{sets})`: if `sets>=3` → `day_add amsDay(now())`; then `checkReferral(actor)`.
  - Member ops: `growth_read` → `{code, loyalty:{counted, next:{step, percent}|null, current}, referral:{status, canEnter}, rewards:[...] }` (creates the code on first read: `code_put` + owner `code_index`, retry on collision); `growth_code_enter {code}` → codes: `code_unknown`, `code_own`, `code_not_new` (not `isNewAccount` or already invited), else `invite_put` + `referral_status pending`.
  - Owner ops: `growth_owner_overview` → all rewards with member name, form, amount, status; `growth_owner_revoke {actor, id}` → only `earned` (else `reward_used`).
  - `tick()`: for every member doc: (a) loyalty: for each `steps(counted)` step without a reward → `reward_put` (id `loy-<step>`, form from `rewardFor` with `payingFor`; if not paying → skip, try again next tick); (b) referral pending older than 30 days → `invalid`; (c) for every `earned` reward → `billing.reward(...)`, then `reward_used`. Crash between (c)'s two calls is safe because billing is idempotent per id.
  - `checkReferral(friend)`: pending + still `isNewAccount`-except-referral-grants? → rule: friend must have no subscription and no trial at the moment of qualifying; `phaseFor(friend)` ∈ {`intake_saved`,`proposal_saved`,`confirmed`,`active`}; ≥1 log day → `valid`, friend reward `ref-f-<friend>` (form by `payingFor(friend)` or `grant`), inviter reward `ref-i-<friend>` unless inviter already has 2 `referral_inviter` rewards with `at` in the same Amsterdam calendar month.
  - `simShift(ms)` applies `sim_shift` to every growth doc; billing's owner 'Testen' shift calls it (wire in Task 5).
- [ ] **Step 1: Failing tests** (`service.test.cjs`, memory stores, fake clock):
  - member trains weekly from first payment; after 2 blocks `tick` → one reward `loy-2` credit 500 (AI monthly) used, renewal invoice 1499.
  - `tick` twice → still one reward, one credit.
  - yearly AI member reaching step 6 → extend 14 days.
  - free member who trains → no loyalty reward.
  - two trainings same day → one day.
  - referral happy path: friend enters inviter code, intake phase `intake_saved`, `record(friend,{sets:3})` → both get rewards (friend grant 14d AI, inviter credit 1000 as monthly AI payer).
  - third valid friend in the same month → friend rewarded, inviter not.
  - own code → `code_own`; code on account with trial → `code_not_new`; friend starts trial before first training → referral stays pending and then `invalid` after 30 days.
  - owner revoke of an `earned` reward works; of a `used` one → `reward_used`; revoked step is not created again by `tick`.
  - non-owner calling `growth_owner_overview` → `owner_only`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `growth: service (training log, loyalty, invite a friend)`.

---

### Task 5: Wiring in the durable front

**Files:**
- Modify: `durable_local_front.cjs`, `billing_v1/front.cjs` (sim shift also calls `growth.simShift`)
- Test: `durable_local_front.test.cjs` (new tests), `growth_v1/front.test.cjs`

**Interfaces:**
- Consumes: Task 4 `growth.record / handle / OPS / tick / simShift`.
- Wiring:
  - create `growth` after `billing`; `phaseFor = actor => onboarding.phase(model.cache view of actor)` using `require('./youri_ai_v1/onboarding.cjs').phase`.
  - `/api/action` with `request.action` in `finish_workout` or `finish12`, status 200 → `growth.record(actor,{sets})` where `sets` = completed set count from the after-view (finish12 closure `completed`; finish_workout: rows with `load` and `reps` in the closed session). Errors never break the action reply.
  - Youri day registration success (`youriExecute` saved) → `growth.record(actor,{sets})` with the number of sets having `completed:true` in the registered entry.
  - `/api/extensions` ops in `growth.OPS` → `growth.handle`.
  - growth `tick` every hour and 5 s after start (like geld).
- [ ] **Step 1: Failing tests:** fake backend returns a finish12 ack and an after-view with `completed:4` → growth log has today's day; a failing action (status 409) → no day; `growth_read` over HTTP returns a 6-char code.
- [ ] **Step 2–4:** run FAIL, implement, run PASS; full node suite green.
- [ ] **Step 5: Commit** `growth: wire training log and ops into the durable front`.

---

### Task 6: Member and owner screens

**Files:**
- Create: `growth_v1/ui.js`, `growth_v1/ui.css`, `growth_v1/ui.test.cjs`
- Modify: `durable_local_front.cjs` (`BILLING_ASSETS` gets the two files), `billing_v1/ui.js` (mount host for the loyalty card + invite block under Abonnement), `billing_v1/owner_ui.js` (Beloningen list host), the intake screen in `youri_ai_v1/onboarding_ui.js` (optional field "Heb je een code van een vriend?" that calls `growth_code_enter`; prefilled from `?code=` in the URL)

**Interfaces:**
- `FMZGrowth.member({document, host, request})`, `FMZGrowth.owner({document, host, request})`, `FMZGrowth.codeField({document, host, request, initial})`.
- Copy (exact):
  - card title `Loyaliteitskorting`; progress `{counted} van {next} trainingsmaanden · nog {left} tot {percent}% korting` (100 → `een gratis maand`); month line `Deze maand: {weeks} van 4 weken getraind`; rule line `Een maand telt als je in minstens 3 van de 4 weken traint.`; free member line `Loyaliteitskorting krijg je zodra je een abonnement hebt.`; news line on the card for a reward used in the last 14 days: credit `Gefeliciteerd! Je hebt {percent}% korting verdiend op je volgende maand.` (100 → `een gratis maand verdiend`), extend `Gefeliciteerd! Je abonnement loopt {days} dagen langer, gratis.`, grant `Je hebt 14 dagen Youri AI gekregen.`
  - invite block title `Nodig een vriend uit`; text `Jullie krijgen allebei 14 dagen Youri AI als je vriend de intake afrondt en de eerste training doet.`; buttons `Code kopiëren`, `Delen`.
  - intake field label `Heb je een code van een vriend?`; errors `code_unknown: Deze code bestaat niet.`, `code_own: Je eigen code kun je niet gebruiken.`, `code_not_new: Een code kun je alleen bij een nieuw account gebruiken.`
  - owner list title `Beloningen`; columns Lid · Soort · Waarde · Status; button `Intrekken` (only `earned`).
- [ ] **Step 1: Failing tests** with a fake DOM like `geld_v1` tests: card renders progress text from a stub `growth_read`; intake field shows `Deze code bestaat niet.` on `code_unknown`; owner `Intrekken` hidden for `used`.
- [ ] **Step 2–4:** FAIL → implement (fjord styles, mobile first) → PASS.
- [ ] **Step 5: Browser check** on 127.0.0.1:18780 (restart `start-lokaal.ps1`): log in as owner, open Instellingen → card + code visible; Beheer → Beloningen; as member4 enter owner's code in intake.
- [ ] **Step 6: Commit** `growth: member card, invite block, intake code field, owner rewards list`.

---

### Task 7: Docs and masterplan note

**Files:**
- Create: `docs/GROEI_LOCAL_20261217.md` (short Dutch guide: how loyalty and invite work, how to test with 'Testen' time shift)
- Modify: `docs/MASTER_BUILD_PLAN.md` (under "Qualified Goal Rewards": one line that Youri replaced it on 17-12-2026 by loyalty discount, see the spec)
- [ ] **Step 1:** write both; run the full node suite and the Python tests.
- [ ] **Step 2: Commit** `docs: growth guide + masterplan note`.

## Rulings in this plan (for Youri's check)

- Money off is a **credit on the next invoice** (Stripe customer balance) instead of a one-time coupon: same amount (25% of a month = € 5 on AI, € 2,50 on Pro), no clash with other discount codes, and an unused credit just waits. Unlike the spec's "does not stack", a credit and a discount code can now apply to the same invoice.
- A week counts with ≥ 1 counted training (spec: "minstens één afgeronde training in die week").
