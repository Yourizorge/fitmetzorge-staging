# Fase 10 Youri AI-inbox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native, zoals fase 7–9). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Een privé inbox in het Eigenaar-menu waarin Youri AI (vaste regels) per PT-klant meldingen met cijfers en een bewerkbaar voorstel geeft dat Youri goedkeurt.

**Architecture:** Pure regels in `coach_v1/inbox.cjs`; service-ops `coach_inbox` en `coach_inbox_act` in `coach_v1/service.cjs`; status in het trainerdocument (`inbox_done`, store-op `inbox_done`); UI-module `owner_v1/inbox.js` (global `FMZOwnerInbox`) gerenderd door `owner_v1/ui.js`.

**Tech Stack:** Node (CommonJS, node:test), vanilla JS/CSS, bestaande Python coach-store (slaat hele documenten op).

**Spec:** `docs/superpowers/specs/2026-12-18-fase10-youri-ai-inbox-design.md`

## Global Constraints
- Geen netwerk, geen taalmodel, geen live appfmz. Alleen synthetische testgegevens.
- Alleen eigenaar; alleen relaties met `active && consent`.
- Bericht 1–400 tekens; concept via `R.planOk`; notitie via `R.noteOk`.
- Tekst in de UI alleen via `textContent`.

## Review Focus
- Klant zonder toestemming → geen enkele melding, ook niet via `coach_inbox_act` (test).
- Lid roept `coach_inbox` aan → `owner_only` (test).
- Goedkeuren van een melding die intussen weg is → `not_found`, er wordt niets verstuurd (test).
- Schema-voorstel op een schema zonder dagen of met 1 set → geldig concept (sets nooit < 1) (test).
- Twee keer goedkeuren → tweede keer `not_found`, geen dubbel bericht (test).

---

### Task 1: Regels `coach_v1/inbox.cjs`
**Files:** Create `coach_v1/inbox.cjs`, `coach_v1/inbox.test.cjs`.
**Produces:** `signals(c) -> Item[]`, `deload(plan) -> plan`, `fewerDays(plan,n) -> plan`, `nextBlock(plan) -> plan`, `PRIORITY`.
Input `c`: `{member,first,today,lastDay,streak:{current,best},health,endsDay,sleep:[{day,minutes}],scores:[{day,score}],nutrition:{target,days},weeks:[{week,trainings}],published:{version,at,plan}|null,draftAt,lastNoteDay,sinceDay,noShows,photosNew,planDay}`.
Item: `{key,member,kind,priority,title,why:[string],proposal:{type:'message'|'plan'|'note'|'agenda'|'open',label,text?,plan?,agenda?,tab?}}`.
- [ ] Tests per signaal (drempel net wel / net niet), sleutelvorm, sortering, deload/fewerDays/nextBlock geldig via `planOk`.
- [ ] Rood → implementeren → groen.

### Task 2: Store-op `inbox_done`
**Files:** Modify `coach_v1/store.cjs`, `coach_v1/store.test.cjs`.
- [ ] Test: `{op:'inbox_done',key,at}` zet `doc.inbox_done[key]=at`; >120 dagen oud vervalt; max 500 → `store_capacity`; `sim_shift` schuift mee; ongeldige key → `mutation_invalid`.
- [ ] Implementeren, groen.

### Task 3: Service-ops
**Files:** Modify `coach_v1/service.cjs`, `coach_v1/service.test.cjs`.
- `coach_inbox` → `{ok,items,clients:[{member,name}]}` (zonder done/snoozed).
- `coach_inbox_act {key, action:'approve'|'later'|'dismiss', text?, plan?}`:
  message → `achieve.notice(member,{key:'coach-msg-'+key,title:'Bericht van Youri',body:text,category:'afspraak'})`;
  plan → plan_draft; note → note_put; agenda/open → alleen afgehandeld. Daarna `inbox_done`. later → snooze.
- Dashboard krijgt taak `{kind:'inbox',text:'Youri AI heeft N meldingen',target:{page:'inbox'}}`.
- [ ] Tests (Review Focus) eerst, dan implementeren, groen.

### Task 4: UI
**Files:** Create `owner_v1/inbox.js`; modify `owner_v1/ui.js` (MENU `inbox`, route, render), `owner_v1/ui.css`, `durable_local_front.cjs` (bestandslijst), `owner_v1/ui.test.cjs`.
- [ ] Route-test `#eigenaar/inbox`. Kaarten, filter, bewerkbaar voorstel, knoppen, meldingstekst.
- [ ] Agenda-voorstel: zet `agendaState.prefill` en ga naar `#eigenaar/agenda` (formulier ingevuld).

### Task 5: Controle en vastleggen
- [ ] Volledige Node-suite + Python-tests groen.
- [ ] Browser (Playwright, lokaal) 1440/768/390, foto's naar `docs/screens/inbox-*.jpg`, naar Youri.
- [ ] Frisse review op de branch-diff, Critical/Important fixen met RED→GREEN.
- [ ] Docs-sectie "Fase 10" in `docs/EIGENAAR_LOCAL_20261217.md`; commit (geen push).
