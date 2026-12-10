# Restore proposal readback recovery — 10 December 2026

Status: **LOCAL SYNTHETIC PASS**. Starting product HEAD `e13ed95`, branch
`product-parallel-next`. No commit or publication performed by this UI lane.

## Existing flow and demonstrated gap

The existing generic history handler already opens `FMZRestoreUI` from
`ui.js`, displays the active plan beside the selected historical version,
and calls the existing `restore` domain action after explicit review.
`restore_review.js` independently verifies the exact returned proposal.
This comparison, validator, domain action and `restore_ui.js` were reused
without changes; this delivery does not introduce a second restore editor.

The accepted contract in `PRODUCT_RESTORE_REMINDERS_20261203.md` remains:
restore creates a **new proposal**, leaves the active plan/history/records
unchanged, clears proposal approvals, and requires separate confirmation and
application. Route A additionally requires trainer approval. Application creates
a new plan version rather than rewriting the selected historical version.

The concrete gap was after the action response was accepted but its following
`today` read failed or did not match. The existing `submitRequest()` restore
branch returned `unverified`; its committed-error branch only displayed
`savedReadFailed`. Neither offered a read-only retry using the original binding.
The comparison dialog remained, but the member had no action to verify that
already accepted proposal without leaving the review flow.

## Added visible behavior

- **Check proposal again** appears in the existing comparison dialog and on the
  history screen after an acknowledged restore lacks exact readback. Cancel or
  Escape keeps the historical selection and returns focus to its restore button.
- The new action only reads `today`. It retains the original actor, workspace,
  session, revision, source and historical-version binding and uses the existing
  exact verifier. It never repeats the accepted POST or manufactures an approval.
- A failed or mismatched read keeps the original view and retry control. Unsaved
  input or a pending request blocks the read before it can rerender that input.
- Only exact readback exposes and focuses **View this restore proposal**. This
  opens the existing proposal tab through its existing input-preserving navigation
  gate. It does not confirm, approve or apply the proposal.
- A restore read captures the current view before awaiting HTTP; a changed view
  cannot be replaced by its late response. Existing session and access-loss gates
  remain authoritative. The handoff also rechecks the verified proposal.

All new copy is supplied in NL/EN/DE. Existing styles provide light/dark themes,
wrapping, modal scrolling, keyboard controls and 44px button targets.

## Changed files

Paths below are relative to the product worktree.

| File | Change |
|---|---|
| `_offline/phase6e_server_v1/ui.js` | Acknowledged-restore read-only recovery, exact proposal handoff and late-view guard. |
| `_offline/phase6e_server_v1/panels.js` | Four localized readback/handoff/input messages. |
| `_offline/phase6e_server_v1/restore_review_recovery.test.cjs` | 22 focused checks using the actual UI functions, existing domain and verifier. |
| `_offline/phase6e_server_v1/restore_review_recovery_browser.cjs` | Existing cohesion preview, 12-combination control checks and established restore regression runner. |
| `docs/PRODUCT_RESTORE_REVIEW_20261210.md` | This delivery report. |

No changes to `ui.css`, domain/backend code, the existing restore modules,
fixtures, runtime assets, source manifests, work register or masterplan.
Main's concurrent `registration12_host_v1` work is outside this delivery.

## Verification

- **419 targeted tests PASS**, including 22 new recovery checks. Existing suites
  cover restore, apply review/host, navigation, exercise history, nutrition
  preferences UI/composition, reward integration and reward feedback.
- **504 new browser checks PASS** across all 12 combinations: NL/EN/DE ×
  light/dark × 390/1440px. Each case observes exactly one restore POST and two
  explicit recovery reads: a deliberately mismatched result followed by the
  exact result. The initial post-action read is separately failed with HTTP 503.
- Browser checks cover effective language/theme after login, keyboard
  open/Enter/Escape, focus restoration, modal/page overflow, button size,
  unverified versus verified controls, preserved active plan/history/records/
  preferences/source, no automatic approval/application, and real proposal-form
  input preservation when cancelling navigation.
- **504 existing restore browser checks PASS** across its six established
  combinations, including Route A trainer approval, Route B member approval,
  separate application/new version, lost-response exact-request replay,
  mismatched readback, and process-memory refresh/relogin behavior.
- New browser cases observed zero external requests and page exceptions.
  Browser routing permits only the local preview origin. The existing regression
  likewise blocks requests outside that origin.
- 30 screenshots retained. Representative mobile dark failed-read and desktop
  light verified-handoff captures were visually inspected.
- Browser receipt reports `source_stable: true` for before/after source hashes.
  JavaScript syntax checks and `git diff --check` passed.

Evidence retained locally:

- `supabase/.temp/restore-review-20261210/unit-r1.txt`
- `supabase/.temp/restore-review-20261210/r1/receipt.json`
- Screenshots alongside that receipt.

The browser runner starts and closes the existing
`meal_moment_preview.createServer('cohesion')` on ephemeral `127.0.0.1` ports.
It reuses the already installed Playwright path recorded in the receipt. No new
fixture app or dependency was added. Reproduction:

```text
node --test _offline/phase6e_server_v1/restore_review_recovery.test.cjs
node _offline/phase6e_server_v1/restore_review_recovery_browser.cjs <existing-playwright-path> <new-unused-output-directory>
```

Final tested SHA-256 values:

| File | SHA-256 |
|---|---|
| `ui.js` | `8567217663479e27c69afc869103a225bc824e3cbac8e1498bbd36fa004c5e60` |
| `panels.js` | `d8883e2d8b0d6a3f95d7625fe9df803f6da97cd5037374b21d99273f763c8b2d` |
| `restore_review_recovery.test.cjs` | `e4eead8f0d6b188fc73703d16323ddb6c0209babab9f562dad715c90da82d33e` |
| `restore_review_recovery_browser.cjs` | `b0f32e6202431950e56f9b429581e72752a105e751811ae76c3cda05cf81538d` |

## Limits and handoff

HTTP, sign-in and persistence in this preview are synthetic and process-memory
only. This evidence does not establish real Auth, PostgreSQL durability, RLS,
full app admission or owner acceptance. No DB/Auth/container/private execution,
external network service, CI, hosted deployment or real member data was used.

Exact recovery intentionally refuses a later, changed proposal rather than
calling it the original accepted restore. The follow-up is held in the current
page; it is not a new persistent request queue. Lost POST responses still use
the existing explicit same-request replay flow. Main owns integration/manifests
and any broader final-source verification. UI/test sources are stable for handoff;
no further edits will be made without a message to Main.
