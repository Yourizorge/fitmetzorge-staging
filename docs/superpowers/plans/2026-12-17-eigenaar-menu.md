# Fase 9A Eigenaar-menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop-first Eigenaar-menu in the local durable app with a business dashboard, PT-klanten with a consent-gated dossier, and an App-leden list.

**Architecture:** New module `coach_v1` (rules, store + PG via private pipe tag `coach`, service, front, member consent UI) holds trainer–member relations, consent, private notes, history and task snoozes in one document per trainer. The Python side of the pipe also answers a read-only `member_view` that checks relation + consent in PostgreSQL before it projects a member's own app data. New `owner_v1/ui.js` renders the console and re-mounts the existing owner screens (billing, geld, growth, achieve) inside its menu.

**Tech Stack:** Node (CommonJS, node:test), Python 3.13 + psycopg + PostgreSQL 17, vanilla JS UI.

**Spec:** `docs/superpowers/specs/2026-12-17-eigenaar-menu-design.md`

## Global Constraints

- Local staging only (`_offline/phase6e_server_v1`), synthetic data, no appfmz/production, no real AI, no push.
- Trainer in the app = `BillingFront.OWNER_ACTOR`; data model keyed by trainer so a second trainer is possible. "Trainer B" = synthetic test actor `16000000-0000-4000-8000-0000000000b2`.
- A PT-klant = a member with an active billing grant `kind:'personal_coaching'` (not revoked, end null or in the future).
- No health data for non-PT members or for PT-klanten without consent (Youri: keuze A).
- Notes are never visible to the member. Max 4000 characters per note.
- Time: billing simulated clock, Amsterdam day (`achieve_v1/rules.cjs` `amsDay`).
- Missing data is shown as exactly `Nog niet in de nieuwe app` (never invented).
- Fjord palette #30566A / #23414F / #C9DAE1 / #F7F8F6, attention #9B2C2C always with text; system font; targets ≥44 px; visible focus; reduced motion respected.
- Copy (Dutch, exact): menu items `Dashboard`, `PT-klanten`, `App-leden`, `Geld`, `Abonnementen`, `Groei`, `Instellingen`, `← Naar de app`; dashboard cards `Te doen`, `Aandacht PT-klanten`, `Leden in cijfers`, `Geld deze maand`, `Vandaag`; dossier tabs `Overzicht`, `Training`, `Voeding`, `Voortgang & herstel`, `Notities`, `Historie`; no-consent text `{naam} heeft nog geen toestemming gegeven om gegevens te delen.`; member card `Gegevens delen met je trainer`, buttons `Toestaan` / `Stoppen met delen`; consent notice title `Youri is je trainer`, body `Wil je je gegevens met hem delen? Dat kan bij Instellingen.`; Vandaag placeholder `Geen agenda in deze versie — komt in 9C`.

## Review Focus

1. Consent revoked while Youri has the dossier open: the next read must refuse (`no_consent`), not serve cached data (service test `revoke hides data on next read`).
2. PT ends (grant revoked/expired) but consent stays true: no member data any more (Python test `inactive relation refused`, service test `pt ended hides data`).
3. Trainer B asks for trainer A's member or note ids: refused in Node and in Python (`trainer b cannot read a`).
4. Note text with HTML or 4001 chars: stored as text and rendered with textContent; 4001 refused (`note limits`).
5. Owner time travel: snoozes and history timestamps shift with `billing.afterAge` (`sim shift moves snoozes`).

---

### Task 1: coach_v1 rules + store (Node + PG)

**Files:** Create `coach_v1/rules.cjs`, `coach_v1/store.cjs`, `coach_v1/store.test.cjs`, `coach_v1/coach_store.py`, `coach_v1/migrations/20261217_coach.sql`, `coach_v1/test_coach_store.py`. Modify `durable_local.py` (import CoachStore, `or coach.handle_line(line)`), `durable_local_front.cjs` (pipe tag `coach`, param `coachStore`).

**Interfaces — Produces:**
- `store.cjs`: `KEY` (uuid), `LIMITS={relations:200,notes:200,events:500,snoozes:200}`, `empty()` → `{revision:0,relations:{},snoozed:{}}`; relation = `{active:boolean,since:ms|null,consent:boolean,consent_at:ms|null,notes:[{id,at,edited_at,text}],events:[{at,kind,text}]}`.
  Ops: `relation_sync {member,active,at}` (creates relation if missing; adds event `pt_start`/`pt_end` on change), `consent {member,on,at}` (event `consent_on`/`consent_off`), `note_put {member,note}`, `note_edit {member,id,text,at}`, `note_delete {member,id}`, `event_add {member,event}`, `snooze {key,until}`, `unsnooze {key}`, `sim_shift {ms}` (shifts every ms field). `memory()` / `remote(call)` with `load/apply/list` like achieve_v1.
- `coach_store.py`: `CoachStore(dsn)` schema `fmz_coach_local`, tag `coach`, ops `load/put/list` (copy of achieve_store.py with insert `on conflict do nothing` → Conflict when no row inserted) **plus** `member_view {trainer,member}` (Task 2).

- [ ] Write `store.test.cjs`: `relation sync adds events once`, `consent and notes`, `note limits` (4001 chars → `mutation_invalid`; `<b>` kept as text), `sim shift moves snoozes and events`, `revision conflict`.
- [ ] Run RED: `node --test coach_v1/store.test.cjs` → Cannot find module.
- [ ] Implement rules (`noteOk(text)` 1..4000 chars) and store; Python store + migration; wire pipe.
- [ ] Run GREEN + `py -3.13 -m unittest coach_v1.test_coach_store` (load/put/list, conflict).
- [ ] Commit `coach: store, PG schema, pipe tag`.

### Task 2: Trainer inzage in de backend (Python)

**Files:** Modify `coach_v1/coach_store.py`, `coach_v1/test_coach_store.py`.

**Interfaces — Produces:** pipe request `{"coach":1,"op":"member_view","trainer":T,"member":M}` → `{"ok":true,"view":{health:boolean,recovery:{reported,health},workouts:[{at,sets}],intakes:n,plan_version:n|null,review:string|null}}` or `{"ok":false,"code":"no_relation"|"no_consent"|"not_found"}`.
Algorithm: load trainer document from `fmz_coach_local`; require `relations[M].active===true && consent===true`; then read `state_text` of the member's primary workspace (`fmz6e workspaces where member_id=M and id in primary workspace ids`) and project: `health=state.healthLatch`, `recovery={reported:state.recovery.reportedRecovery,health:state.recovery.health}`, `workouts=[{at:c.at,sets:c.summary.recorded}]` for `workoutClosures` (last 60), `intakes=len(intakeHistory)`, `plan_version=state.active.version`, `review=state.status`. Nothing else leaves.

- [ ] Tests: `member view with consent`, `no relation refused`, `no consent refused`, `inactive relation refused`, `trainer b cannot read a`, `unknown member not_found`.
- [ ] RED → implement → GREEN.
- [ ] Commit `coach: consent-checked member view in the backend`.

### Task 3: coach service (dashboard, PT, app-leden, notes, consent)

**Files:** Create `coach_v1/service.cjs`, `coach_v1/front.cjs`, `coach_v1/service.test.cjs`. Modify `billing_v1/front.cjs` (`ptActors()`), `achieve_v1/service.cjs` + `front.cjs` (`notice(actor,{key,title,body})` placed as category `abonnement` under the same cap/quiet rules), tests for both hooks.

**Interfaces — Consumes:** `billing.handle(OWNER,{operation:'owner_overview'})`, `billing.endingFor`, `growth.summary`, `achieve.store.load` + rules streak, `geld.handle(OWNER,{operation:'geld_read',input:{period,side:'all'}})`, `memberView(trainer,member)` (pipe in the app, fake in tests).
**Produces:** `create({store,billing,growth,achieve,geld,memberView,ownerActor,nameFor,now})` → `{OPS,handle,tick,simShift,store}`.
Owner ops (trainer only = `ownerActor`, else `owner_only`): `coach_dashboard`, `coach_pt_list`, `coach_dossier {member}`, `coach_note_add {member,text}`, `coach_note_edit {member,id,text}`, `coach_note_delete {member,id}`, `coach_snooze {key}` (24 h), `coach_members`. Member ops: `coach_consent_read`, `coach_consent_set {on}`.
- `coach_dashboard` → `{tasks:[{key,kind,text,target}],attention:[{member,name,reason,text}],counts:{total,free,pro,ai,pt,trial,new_month,cancelled_month},money:{month,prev,open,late,vat:{period,deadline}|null},today:{text:'Geen agenda in deze versie — komt in 9C'}}`.
  Tasks (order): `pt_request` "PT-aanvraag beoordelen: {naam}", `past_due` "Betaling mislukt: {naam}", `vat` "Btw {periode} indienen vóór {datum}", `drafts` "{n} concept-facturen versturen", `checkin` "Check-in met {naam}" (PT-klant, no note/event in 14 days), `consent_wait` "Wacht op toestemming: {naam}". Snoozed keys hidden until `until`.
  Attention (consented PT only, in this order, max 5 in dashboard): health → "blessure gemeld", ≥7 days since last training → "{n} dagen niet getraind", streak 0 this week after best≥2 and previous week counted → "streak gebroken", PT ends within 7 days → "PT stopt {datum}".
- Every read first syncs relations from billing (`relation_sync`) and sends the consent notice once per PT start (`achieve.notice`, key `coach-consent-<since>`).
- `coach_dossier` without consent/active → `{ok:true,member,name,consent:false,notes,events}`; with → adds `overview` (attention, streak, weeks:[{week,trainings}] last 8, last note), `training` (`view.workouts`, growth days), `nutrition:null`, `progress` (`view.health`, `view.recovery`, achievements). Missing values → `null` (UI shows `Nog niet in de nieuwe app`).
- `coach_members` → rows `{member,name,plan,since,trial_end,cancel_at,last_active,streak,achievements,rewards}`; never health fields.

- [ ] Tests: `trainer only`, `dashboard tasks and counts`, `attention rules order`, `revoke hides data on next read`, `pt ended hides data`, `trainer b cannot read a` (service built with ownerActor B sees no A relations), `notes never in member reads`, `consent notice once`, `snooze hides task 24h`, `sim shift moves snoozes`, `members list has no health fields`; hook tests `ptActors lists active personal coaching` (billing) and `notice respects cap` (achieve).
- [ ] RED → implement → full suite → commit `coach: service (dashboard, PT clients, members, notes, consent)`.

### Task 4: Wiring in durable front

**Files:** Modify `durable_local_front.cjs`, `durable_local_front.test.cjs`.
- Create coach after achieve: `CoachFront.create({coachStore,billing,growth,achieve,geld,ownerActor,nameFor,memberView:(t,m)=>coachStore? pipe call op member_view : refusal})`; dispatch `coach.OPS`; `billing.afterAge` → `coach.simShift`; `server.fmz={growth,achieve,coach}`.
- [ ] Tests: `coach op dispatched for owner`, `member cannot call owner coach ops`.
- [ ] RED → implement → GREEN → commit `coach: wired into durable front`.

### Task 5: Screens (owner console + member consent card)

**Files:** Create `owner_v1/ui.js`, `owner_v1/ui.css`, `owner_v1/ui.test.cjs`, `coach_v1/ui.js` (member card `FMZCoach.consent`). Modify `product_extensions_ui.js` (owner: button `Eigenaar` opens console, existing owner screens mount in console menu items instead of under Instellingen; member: consent card in Instellingen after achieve), `durable_local_front.cjs` assets.
- Console: fixed left nav 240 px (≥1024), icon rail 88 px (768–1023), top dropdown (<768); hash routes `#eigenaar/dashboard|pt|pt/<member>/<tab>|leden|geld|abonnementen|groei|instellingen`; Escape / `← Naar de app` closes.
- Pure tested helpers: `route(hash)` → `{page,member,tab}`, `taskHref(task)`, `euro(cents)`, `daysText(n)`.
- [ ] ui tests RED → implement → mount → restart app → seed synthetic PT relation (member3 PT + consent via the UI) → browser check at 1440, 1024, 768, 375 → save screenshots to `docs/screens/eigenaar-*.png` → commit `owner: console screens`.

### Task 6: Docs and final checks

- Create `docs/EIGENAAR_LOCAL_20261217.md` (Dutch guide). Masterplan note under Phase 9 (9A–9D split, choice A).
- Full node suite + `py -3.13 -m unittest coach_v1.test_coach_store achieve_v1.test_achieve_store growth_v1.test_growth_store test_durable_local` → all pass.
- Commit `docs: owner menu guide + masterplan note`.

## Rulings to tell Youri

- Voeding shows `Nog niet in de nieuwe app` in 9A: nutrition preferences are not yet stored durably in the local app.
- Dashboard task "bonnetjes verwerken" is left out: geld_v1 has no unprocessed-receipt state; concept invoices are shown instead.
- "PT-klant toevoegen" in the PT list uses the existing `owner_pt_add` billing op.
- Geld/abonnementen/groei/streak screens move unchanged into the menu; their own improvements come in 9D.
