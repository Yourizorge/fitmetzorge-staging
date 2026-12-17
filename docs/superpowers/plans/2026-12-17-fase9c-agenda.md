# Fase 9C Agenda Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Agenda in the owner menu (week/day/list, create/repeat/edit/cancel/attendance), today's appointments on the dashboard, next appointment + agenda tab in the PT dossier, member "Je afspraken" card and reminders.

**Architecture:** Appointments are rows in `fmz_coach_local.appointments` (Python store, pipe ops `appt_*`) with a Node memory twin for tests; rules in `coach_v1/agenda.cjs`; service ops in `coach_v1/service.cjs`; owner UI in `owner_v1/agenda.js`; member card in `coach_v1/ui.js`.

**Tech Stack:** Node (CommonJS, node:test), Python 3.13 + psycopg, PostgreSQL 17 (local), vanilla JS/CSS.

**Spec:** docs/superpowers/specs/2026-12-17-fase9c-agenda-design.md

## Global Constraints
- Local only, synthetic accounts; no push, no network, no real data. Member ops never return `private_note`.
- Date `YYYY-MM-DD`, time `HH:MM` (Europe/Amsterdam); duration int 15–240 step 5; type ≤40; location ≤80; note ≤500; private_note ≤1000.
- Repeat: `''|weekly|biweekly|monthly` → 1 or 12 appointments sharing `series`. Reminder minutes ∈ {0,60,1440}.
- Attendance ∈ {null,'attended','no_show','excused'}; status ∈ {'planned','cancelled'}. List range ≤ 62 days. Max 300 planned future appointments per member.
- Types (fixed): Intake 45, Personal training 60, Check-in 30, Meting 30, Voedingscheck 30, Online coaching 30, Evaluatiegesprek 45.

## Review Focus
1. A member reading `agenda_mine` gets only their own rows and never `private_note`.
2. Editing with a stale revision → `store_conflict`, nothing changed.
3. Reminder sent once per appointment, only when planned and within the window; cancelled ones never remind.
4. Monthly repeat on the 31st lands on the last day of shorter months, not in the next month.
5. Invalid input (25:00, 2026-02-30, duration 7, member not an app member) → `request_invalid`/`not_found`, nothing stored.

---

### Task 1: Rules (`coach_v1/agenda.cjs`)
- Produces: `TYPES`, `validDate(s)`, `validTime(s)`, `apptOk(a)`, `series(date,repeat)→[dates]` (12 for repeat, month-end clamp), `startMs(date,time)` (Amsterdam), `overlaps(a,list)`, `due(a,nowMs)` (reminder window), `memberView(a)` (drops private_note).
- [ ] Tests in `coach_v1/agenda.test.cjs` (RED), implement, GREEN.

### Task 2: Store (memory + remote + Python + migration)
- `migrations/20261219_coach_appointments.sql`; Python `appt_put` (list of rows, all-or-nothing), `appt_list` (trainer, from, to, member?), `appt_get`, `appt_update` (id, revision, fields) ; same in `store.cjs` memory/remote (`apptPut/apptList/apptGet/apptUpdate`).
- [ ] Tests `store.test.cjs` + `test_coach_store.py` (RED), implement, GREEN.

### Task 3: Service ops
- Owner: `agenda_types`, `agenda_list {from,to,member?}`, `agenda_create`, `agenda_update`, `agenda_cancel {id,revision,following}`, `agenda_attendance`. Member: `agenda_mine`.
- Notices to member: new (one per series), moved, cancelled, reminder (`agenda-remind-<id>`). Dashboard `today` = today's rows; task `attendance`. PT list `next`. Dossier `agenda`.
- Tick every 5 minutes for reminders (`durable_local_front.cjs`).
- [ ] Tests `service.test.cjs` (RED), implement, GREEN.

### Task 4: Owner UI + member card
- `owner_v1/agenda.js` (week/day/list, dialog form, detail, overlap warning), menu item, dashboard "Vandaag", PT column, dossier tab; `coach_v1/ui.js` `FMZCoach.agenda` mounted on member Vandaag; CSS; assets registered.
- [ ] Renderer tests in `owner_v1/ui.test.cjs`; browser check 1440/768/390; screenshots.
