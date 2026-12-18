# Overzetten appfmz + concept aanpassen — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Youri can edit a concept invoice (with discounts), and four chosen appfmz clients can be migrated locally, and rolled back, through the app's own owner operations.

**Architecture:**
- Pure plan builder, plus a runner that talks HTTP to the local app as the owner.
- Local accounts come from a JSON file outside git, read by `durable_local.py` and `durable_local_front.cjs`.
- One new guarded owner op, `coach_consent_import`.

**Tech Stack:** Node (node:test), Python 3.13 (unittest), local PG17.

**Spec:** `docs/superpowers/specs/2026-12-18-overzetten-appfmz-design.md`

## Global Constraints
- No real client data in git: names, emails and ids appear only in `Documents/FitMetZorge/_lokaal/`. Tests use `*.invalid` data.
- Never migrate passwords. Local accounts get an unusable random password hash.
- Do not modify store.py, worker.cjs or protocol.py.
- PT package: text "Personal training Progressie", price 38000 cents, cycle `month`.
- Free AI: `owner_grant` tier `ai`, end `null`, reason "Gratis van Youri".

## Review Focus
- An extract containing `password` or `registered` must be refused, not silently dropped.
- Running `run.cjs --apply` twice must not create duplicate grants, clients or notes. It is idempotent via the receipt.
- `coach_consent_import` on a member who once turned consent off must fail with `consent_chosen`.
- Saving an edited concept must keep its id and must not create a second concept.
- A discount bigger than the total must be refused with a message, never producing a negative invoice.

---

### Task 1: Concept aanpassen + korting (geld_v1)
**Files:** Modify `geld_v1/model.js`, `geld_v1/ui.js`, `geld_v1/ui.css`. Test: `geld_v1/model.test.cjs`, `geld_v1/service.test.cjs`.
- [ ] Test `discountLine` in model.test:
  - `discountLine([{qty:8,price:4750}],{kind:'pct',value:10})` → `{text:'Korting 10%',qty:1,price:-3800}`.
  - `{kind:'eur',cents:2000}` → `{text:'Korting',qty:1,price:-2000}`.
  - A discount ≥ the gross total → `null`.
- [ ] Test in service.test: re-saving a draft with the same id replaces its lines and leaves exactly one draft.
- [ ] Implement `discountLine(lines,{kind,value|cents})` in model.js.
- [ ] In ui.js:
  - `invoiceForm(draft=null)`: when a draft is given, the client is fixed and the lines are prefilled (negative lines show as discount rows).
  - "Korting toevoegen" adds a discount row: a choice between € and %, and a value.
  - Concept rows get an "Aanpassen" button (`data-fg-edit-draft`).
- [ ] Run `node --test geld_v1/`. Expected: all pass.

### Task 2: Local accounts from a file outside git
**Files:** Modify `durable_local.py`, `durable_local_front.cjs`, `billing_v1/front.cjs`, `geld_v1/front.cjs`. Test: `test_durable_local.py`.
- [ ] Test `local_accounts(path)`:
  - A missing file gives `{}`.
  - Valid entries `{user,primary,email,name}` are returned.
  - A bad uuid, a duplicate user, or a fixture uuid raises `ValueError`.
- [ ] Implement `local_accounts()`. The path comes from `FMZ_LOCAL_ACCOUNTS` (default `_lokaal/migratie/lokale-accounts.json`).
  - `seed`: primary only, unusable password.
  - `primary_workspaces` and `build_app` include them.
  - CLI `accounts-remove` deletes sessions, users, subjects, revisions and workspaces for the file's accounts.
- [ ] Front: read the same file.
  - `nameFor` returns the name for a local account.
  - New `emailFor` returns the email; billing `actorForEmail` and geld `ptMembers` use it.
  - `knownActors` includes local accounts.
- [ ] Run `py -3.13 -m unittest test_durable_local`. Expected: OK.

### Task 3: `coach_consent_import` (coach_v1)
**Files:** `coach_v1/service.cjs`. Test: `coach_v1/service.test.cjs`.
- [ ] Tests:
  - An active PT relation that never chose → consent true, with event `consent_on`.
  - No relation → `no_relation`.
  - Consent previously on or off (any consent event) → `consent_chosen`.
  - A member cannot call the op.
- [ ] Implement it as an owner op.
- [ ] Run `node --test coach_v1/`. Expected: pass.

### Task 4: Plan builder (`migratie_v1/plan.cjs`)
**Test:** `migratie_v1/plan.test.cjs`.
- [ ] Tests:
  - `buildPlan(extract,decisions,{newId})` returns `{accounts:[{user,primary,email,name}],steps:[...]}`.
  - `ai_free` produces step `{kind:'grant_ai',actor}`.
  - `pt` produces steps `pt_add`, `geld_client` (package price from `billing.amount_cents`, cycle `month`, next = first of next month), `consent`, and `note` (only when the goal is non-empty).
  - A client without a decision is skipped.
  - A `password` or `registered` key anywhere throws `password_field`.
  - An unknown decision throws.
- [ ] Implement.

### Task 5: Runner (`migratie_v1/run.cjs`)
**Test:** `migratie_v1/run.test.cjs` with a fake `call(op,body)`.
- [ ] Tests:
  - `apply(plan,call,receipt)` performs each step once and records ids. A second apply with the same receipt makes no calls.
  - `undo(receipt,call)` makes these calls:
    - `owner_revoke` for each grant;
    - `geld_client_save` with package null;
    - `geld_invoice_delete` for that client's drafts;
    - `coach_note_delete`.
- [ ] Implement the CLI:
  - `node migratie_v1/run.cjs prepare <extract> <decisions>` writes the plan and `lokale-accounts.json`.
  - `apply` logs in as the local owner over HTTP.
  - `undo` reverses the steps.
  - Receipts are written to `_lokaal/migratie/`.

### Task 6: Practice run
- [ ] Start the app on database `fmz_staging_lokaal_oefen` (synthetic) and `fmz_staging_lokaal_overzet` (real).
- [ ] Synthetic run: prepare, bootstrap, apply, check the screens, undo, `accounts-remove`. The result must be clean.
- [ ] Real run: the four clients. Take screenshots: PT list, Abonnementen, Geld clients, a concept edited with a discount.
- [ ] Run the full suites: `node --test` and the Python tests.
