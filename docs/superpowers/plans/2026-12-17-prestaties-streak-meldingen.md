# Prestaties, weekstreak en meldingen (fase 8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A durable week streak with pause (own + automatic on health issue), lasting achievements and one notification inbox for all members, sharing the 3-per-day cap with Youri AI notifications, in the local durable app.

**Architecture:** New module `achieve_v1` built like `growth_v1`: pure rules, a per-actor document store (memory + remote over the private pipe, tag `achieve`, own PG schema), a service with an hourly tick and member/owner operations, a browser UI. Sources: the growth_v1 training log and loyalty (via a new `growth.summary`), billing (trial end, planned cancel) and the member view's `healthLatch`. Clock = billing simulation clock, so owner "Testen" moves everything.

**Tech Stack:** Node (CommonJS, node:test), Python 3.13 + psycopg (PG17 local), vanilla browser JS (UMD) + CSS.

**Spec:** `docs/superpowers/specs/2026-12-17-prestaties-streak-meldingen-design.md`

## Global Constraints

- Local durable app only (127.0.0.1:18780, PG17 `fmz_staging_lokaal`). No production, no real push provider, no e-mail, no real AI.
- All new rules in Europe/Amsterdam; week = Monday–Sunday by Amsterdam calendar day strings (`YYYY-MM-DD`).
- A training day = a day in the growth_v1 log (≥3 sets, server time). A week counts with ≥1 training day.
- Pause: whole weeks, only current or future week, max 4 per year (year of the week's Monday); cancel only for a week not yet begun.
- Health pause: a week in which `healthLatch===true` was seen by the server at any tick/action is a health week: never breaks the streak, does not use the 4, no streak warning.
- Achievements (fixed ids): `train-1` "Eerste training", `train-10`/`25`/`50`/`100` "{n} trainingen", `streak-4`/`12`/`26`/`52` "{n} weken op rij", `month-1` "Eerste trainingsmaand". Earned once, never taken back.
- Notification categories: `prestatie`, `streak`, `beloning`, `abonnement`. In-app default on, push default off. Max one per category per Amsterdam day; quiet 22:00–07:00 (something earned at night shows at 07:00); together with Youri AI ≤3 per Amsterdam day, first placed fills the day, never displaces; within one tick `abonnement` > `streak` > `beloning` > `prestatie`; no catch-up.
- Streak warning: Sunday from 18:00 until 22:00 Amsterdam, only if current streak ≥2, no training this week, no pause/health week.
- Abonnement: 3 days before trial end; 3 days before a planned cancellation; each once.
- First computation per member is silent (no notifications for what was already earned).
- Members only (Route A and B); not owner/trainer accounts.
- Copy is exact as written in this plan (Dutch).

## Review Focus

1. Week boundary around midnight Sunday→Monday and the DST weekend: a training on Sunday 23:30 Amsterdam belongs to that week (rules test `sunday late counts for that week`).
2. Year boundary: a pause in the week of Mon 28-12 counts for that year's 4; a 5th pause is refused (rules test `pause limit per year of monday`).
3. Owner time travel of 8+ days: streak, pause weeks and notification days move together (service test `sim shift moves weeks`).
4. Tick twice / restart: no duplicate notification or achievement (service test `tick twice is a no-op`).
5. Shared cap: 2 Youri AI notifications today + 2 new achieve ones → only 1 placed (service test `shared cap with youri`).

---

### Task 1: Pure rules `achieve_v1/rules.cjs`

**Files:** Create `_offline/phase6e_server_v1/achieve_v1/rules.cjs`, test `achieve_v1/rules.test.cjs`.

**Interfaces — Produces:**
- `amsDay(ms) -> 'YYYY-MM-DD'`; `amsParts(ms) -> {day, hhmm:'HH:MM', weekday:1..7}` (Mon=1).
- `weekOf(day) -> 'YYYY-MM-DD'` (the Monday); `addWeeks(week, n) -> week`.
- `streak({days, pauses, health, today}) -> {current, best, trainedThisWeek, pausedThisWeek}` — `pauses`/`health` are arrays of week strings. Walk back from the current week: current week counts if trained, is skipped if not trained; earlier weeks: trained → +1, pause/health → skip, else stop. `best` = longest run over all history with the same skip rule.
- `earned({trainings, best, monthsCounted}) -> string[]` (ids from Global Constraints).
- `showAt(ms) -> ms` (inside 22:00–07:00 → next 07:00 Amsterdam, else ms).
- `canPause({pauses, week, today}) -> 'ok'|'pause_past'|'pause_limit'|'pause_exists'`.
- `TITLES` map id → title.

- [ ] **Step 1: Write the failing tests** — `streak basic` (3 consecutive trained weeks, today in 4th untrained week → current 3), `pause and health weeks skip, gap breaks`, `sunday late counts for that week` (training 2026-12-20, today 2026-12-21 → week of 2026-12-14 trained), `best keeps longest`, `earned thresholds` (`earned({trainings:10,best:4,monthsCounted:1})` deep-equals `['train-1','train-10','streak-4','month-1']`), `showAt quiet` (23:15 Amsterdam → next day 07:00; 12:00 unchanged), `pause limit per year of monday` (4 pauses in 2026 incl. week 2026-12-28 → 5th in 2026 refused, week 2027-01-04 ok), `pause past refused`.
- [ ] **Step 2: Run** `node --test achieve_v1/rules.test.cjs` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** with `Intl.DateTimeFormat` Europe/Amsterdam (as growth_v1 `amsDay`); weeks by `Date.UTC` arithmetic on day strings (no ms blocks).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `achieve: pure rules (week streak, pause, achievements, quiet hours)`.

### Task 2: Store + Python + pipe

**Files:** Create `achieve_v1/store.cjs`, `achieve_v1/store.test.cjs`, `achieve_v1/achieve_store.py`, `achieve_v1/test_achieve_store.py`, `achieve_v1/__init__.py`, `migrations/20261217_achieve.sql`. Modify `durable_local.py` (`or achieve.handle_line(line)`), `durable_local_front.cjs` (pipe tag `achieve`, `achieveStore` to createServer).

**Interfaces — Produces:** doc per actor `{revision, started:false, achievements:[{id,at,silent}], pauses:[week], health:[week], settings:{prestatie:true,streak:true,beloning:true,abonnement:true,push:false}, notifications:[{key,category,day,show_at,title,body,status:'new'|'seen',push}], done:[string]}` (`done` = one-shot trigger keys like `trial-<end>`, `cancel-<at>`, `loy-<id>`). Ops: `start`, `achievement_put {record}`, `pause_add {week}`, `pause_remove {week}`, `health_add {week}`, `settings {settings}`, `notification_put {record}`, `notification_seen {key}`, `done_add {key}`, `sim_shift {ms}` (moves `at`, `show_at`, and week/day strings by whole days `Math.round(ms/DAY)`). Limits: notifications 500 (oldest seen dropped), achievements 50, pauses/health 400. `memory()` / `remote(call)` with `load / apply(key, revision, muts) / list()` exactly like growth_v1. Python: schema `fmz_achieve_local`, ops load / put / list, tag `achieve`.

- [ ] Steps: failing JS store tests (`apply rejects unknown op`, `duplicate achievement conflicts`, `sim_shift moves weeks by days`, `revision conflict`) → FAIL → implement → PASS; Python test (3 cases as growth) → FAIL → implement → `py -3.13 -m unittest achieve_v1.test_achieve_store` OK; commit `achieve: durable store, PG schema, pipe tag`.

### Task 3: Hooks in growth, billing and Youri AI notifications

**Files:** Modify `growth_v1/service.cjs` + `growth_v1/front.cjs` (export `summary`), `billing_v1/front.cjs` (export `endingFor`), `youri_ai_v1/notify_planner.cjs` (`plan({..., extra=0})`), `youri_ai_v1/notify_service.cjs` (`create({..., extraCount=async()=>0})`, export `countFor(actor, day)`). Tests in the existing test files.

**Interfaces — Produces:**
- `growth.summary(actor) -> {days:string[], monthsCounted:number, rewardsUsed:[{id,form,percent,cents,days,used_at}]}` (no code creation).
- `billing.endingFor(actor) -> {trialEnd:ms|null, cancelAt:ms|null}` — trialEnd = `trial.start+TRIAL_MS` if still in the future; cancelAt = `cancel_at` or (`cancel_at_period_end` ? `period_end`) of the current granting subscription, else null.
- Youri planner: `counted` starts at ledger count **plus `extra`**; service passes `await extraCount(actor, date)`.
- `youriNotify.countFor(actor, day) -> number` of its notifications with `local_date===day` and status planned/delivered/seen.

- [ ] Steps: failing tests `summary has days and counted months`, `endingFor trial and planned cancel`, `youri planner respects extra count` (extra 3 → everything `skipped` `daily_cap`), `countFor counts today` → FAIL → implement → PASS → full suite green → commit `hooks for achieve: growth summary, billing ending, shared youri cap`.

### Task 4: Service `achieve_v1/service.cjs`

**Files:** Create `achieve_v1/service.cjs`, `achieve_v1/service.test.cjs`, `achieve_v1/front.cjs` (like growth front: `create({achieveStore|store, growth, billing, healthFor, isMember, youriCount, ownerActor, nameFor, now})`, clock default `billing.stripe.sim.now()`).

**Interfaces — Produces:** `OPS = ['achieve_read','achieve_settings','achieve_pause','achieve_pause_cancel','achieve_seen','achieve_owner_overview']`; `handle(actor, body)`; `tick()`; `touch(actor)` (run one member now, used after a training); `simShift(ms)`; `countFor(actor, day)` (for Youri's `extraCount`).

Rules per member in `touch`: skip non-members; record health week if `healthFor(actor)===true`; compute streak + earned; if `!started` → put all earned silently + `start`, no notifications; else new achievement → `prestatie`; loyalty rewards newly used (not in `done`) → `beloning`; trial end within 3 days / cancel within 3 days (key not in `done`) → `abonnement`; Sunday 18:00–22:00 warning → `streak`. Candidates sorted by priority, each placed only if its category is on, not already today, and `own today + youriCount(actor, day) < 3`; `show_at = showAt(now)`; `push = settings.push`. Read returns `{ok, streak:{current,best,trainedThisWeek,paused,health}, pausesLeft, pauses, achievements:[{id,title,at}], next:[{id,title}] (not yet earned), settings, notifications (show_at<=now, newest first, max 20), unseen}`.

Exact copy:
- prestatie: title `Nieuwe prestatie: {title}`, body `Mooi werk. Dit heb je zelf neergezet.`
- streak: title `Je streak loopt gevaar`, body `Je traint al {n} weken op rij. Eén training deze week houdt hem in stand. Geen tijd of geblesseerd? Zet Pauze aan bij Instellingen.`
- beloning: title `Je hebt loyaliteitskorting verdiend`, body = growth news text (`Gefeliciteerd! Je hebt {percent}% korting verdiend op je volgende maand.` / `… een gratis maand verdiend.` / `Gefeliciteerd! Je abonnement loopt {days} dagen langer, gratis.` / `Je hebt 14 dagen Youri AI gekregen.`)
- abonnement trial: title `Je proefperiode loopt over 3 dagen af`, body `Wil je Youri AI houden? Kies een abonnement bij Instellingen.`; cancel: title `Je abonnement stopt over 3 dagen`, body `Toch doorgaan? Bij Instellingen zet je je opzegging terug.`
- errors: `pause_past` `Een pauze kan alleen voor deze of een volgende week.`, `pause_limit` `Je hebt dit jaar al 4 pauzeweken gebruikt.`, `pause_exists` `Die week staat al op pauze.`, `pause_started` `Een week die al begonnen is kun je niet meer intrekken.`

- [ ] Steps: failing tests — `first run is silent`, `new achievement notifies once` and `tick twice is a no-op`, `night training shows at 07:00`, `streak warning only sunday evening with streak>=2`, `health week keeps streak and no warning`, `pause rules via op`, `trial ending notifies 3 days before, once`, `shared cap with youri` (youriCount 2 → only 1 of 2 candidates placed, abonnement wins), `category off → nothing`, `owner overview owner only`, `sim shift moves weeks`, `non-member skipped` → FAIL → implement → PASS → commit `achieve: service (streak, achievements, notifications, pause, owner overview)`.

### Task 5: Wiring in the durable front

**Files:** Modify `durable_local_front.cjs`, `durable_local_front.test.cjs`.

- Create achieve after growth: `healthFor(actor)` = member view `state.healthLatch===true` from `model.cache` (same lookup as `phaseFor`); `isMember` = a cached view with role `member`; `youriCount=(a,d)=>youriNotify?youriNotify.countFor(a,d):0`; pass `extraCount=(a,d)=>achieve.countFor(a,d)` to the Youri notify service.
- `billing.afterAge` also runs `achieve.simShift(ms)` then `achieve.tick()`; hourly timer + 8 s startup tick; after `growth.record` call `achieve.touch(actor)`; on every `/api/today` for a member call `achieve.touch(actor)` (records the health week) without blocking the response on failure.
- Dispatch `achieve.OPS`; `server.fmz = {growth, achieve}`.

- [ ] Steps: failing tests `achieve op dispatched`, `finished workout touches achieve` → FAIL → implement → full suite → commit `achieve: wired into durable front`.

### Task 6: Screens

**Files:** Create `achieve_v1/ui.js`, `ui.css`, `ui.test.cjs`; modify `product_extensions_ui.js` (mount), `durable_local_front.cjs` (assets `achieve_v1/ui.css`, `achieve_v1/ui.js`).

API `FMZAchieve.today / settings / owner({document, host, request})`:
- **Vandaag** (`achieve-today-host`, top of the today tab): line `{n} weken op rij getraind` (n=1: `1 week op rij getraind`; 0: `Train deze week om je streak te starten.`), `Langste: {best} weken`, if paused `Pauze deze week: je streak staat stil.`; then up to 3 unseen notifications (title + body, button `Gelezen` → `achieve_seen`).
- **Instellingen** (`achieve-host`, after growth): `Mijn prestaties` (earned with date, then `Nog te behalen` list), `Pauze (vakantie of blessure)` with `Nog {left} van 4 pauzeweken dit jaar`, buttons `Pauze deze week`, `Pauze volgende week`, list of planned pauses with `Intrekken`; `Meldingen` with checkboxes `Prestaties`, `Streak`, `Beloningen`, `Abonnement`, `Ook als pushbericht op je telefoon`, note `Nooit tussen 22:00 en 07:00, en hooguit 3 per dag.`
- **Beheer** (`achieve-owner-host`): `Streaks en prestaties`, columns `Lid · Streak · Langste · Laatste training · Prestaties`, sorted with the lowest current streak first.
- Pure tested helpers: `streakLine`, `pausesLeftLine`, `errorText`.

- [ ] Steps: failing ui tests → implement → mount → restart app (`start-lokaal.ps1`) → browser check member + owner, phone width screenshot → commit `achieve: screens (today, settings, owner)`.

### Task 7: Docs and final checks

- Create `docs/PRESTATIES_LOCAL_20261217.md` (Dutch guide: how streak/pause/meldingen work, testing with Testen). Add an owner-decision note under masterplan "Phase 8 - Gamification + Notifications" (goal milestones deferred to Progressie).
- Run the full node suite and `py -3.13 -m unittest achieve_v1.test_achieve_store growth_v1.test_growth_store test_durable_local` — Expected: all pass.
- Commit `docs: achievements and notifications guide + masterplan note`.

## Rulings to tell Youri

- Push: the setting is stored and shown; real delivery to the phone comes with the PWA push work (phase 12). In the local app push stays a marker, not a message.
- The old process-memory trophy cabinet stays only in the old preview; the durable app shows the new "Mijn prestaties".
