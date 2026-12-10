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
  R2 additionally checks input after the GET/async projection check and before
  adoption. This closes the late-input gap found in Main's review of r1;
  access-loss/session checks and the original binding retain priority.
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
| `_offline/phase6e_server_v1/restore_review_recovery.test.cjs` | 27 focused checks using the actual UI functions, existing domain and verifier, including held-GET late input. |
| `_offline/phase6e_server_v1/restore_review_recovery_browser.cjs` | Existing cohesion preview, 12-combination control checks and established restore regression runner. |
| `docs/PRODUCT_RESTORE_REVIEW_20261210.md` | This delivery report. |

No changes to `ui.css`, domain/backend code, the existing restore modules,
fixtures, runtime assets, source manifests, work register or masterplan.
Main's concurrent `registration12_host_v1` work is outside this delivery.

## Verification

Final verification below is r2. R1 remains intact: its 419 unit tests and
504/504 browser checks applied to its original source and did not cover input
entered during a pending restore recovery GET. The added pre-fix run recorded
24 passing and three failing checks; r2 closes those late-input failures.

- **455 combined targeted tests PASS**, including 27 restore recovery checks
  and 31 Apply recovery checks. Existing suites
  cover restore, apply review/host, navigation, exercise history, nutrition
  preferences UI/composition, reward integration and reward feedback.
- **672 recovery browser checks PASS** across all 12 combinations: NL/EN/DE ×
  light/dark × 390/1440px. The existing history-button scenario observes one
  restore POST and two recovery reads: a mismatched result followed by the exact
  result. Each combination adds a separate synthetic account scenario using the
  existing generic `act('restore')` handler on the existing editable proposal
  screen. A held recovery GET preserves newly typed input and the original view;
  after reverting that input, the next explicit GET confirms the exact proposal.
  No new fixture UI is introduced. Each scenario's initial post-action read is
  separately failed with HTTP 503; neither recovery sends another POST.
- Browser checks cover effective language/theme after login, keyboard
  open/Enter/Escape, focus restoration, modal/page overflow, button size,
  unverified versus verified controls, preserved active plan/history/records/
  preferences/source, no automatic approval/application, and real proposal-form
  input preservation when cancelling navigation and during the held GET.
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

- `supabase/.temp/restore-review-20261210/unit-r2.txt` (shared final 455-test run)
- `supabase/.temp/restore-review-20261210/r2/receipt.json`
- `supabase/.temp/restore-review-20261210/unit-r2-before-fix.txt` (three reproduced failures)
- Screenshots alongside that receipt.
- Original `unit-r1.txt` and `r1/receipt.json` retained without modification.

The browser runner starts and closes the existing
`meal_moment_preview.createServer('cohesion')` on ephemeral `127.0.0.1` ports.
It reuses the already installed Playwright path recorded in the receipt. No new
fixture app or dependency was added. Reproduction:

```text
node --test _offline/phase6e_server_v1/restore_review_recovery.test.cjs
node _offline/phase6e_server_v1/restore_review_recovery_browser.cjs <existing-playwright-path> <new-unused-output-directory>
```

Final r2 SHA-256 values (shared UI includes the accepted Apply recovery work):

| File | SHA-256 |
|---|---|
| `ui.js` | `253963938511cc524e822d97bf75d8e09e36e68038d8136778ec9c4cb3611266` |
| `panels.js` | `082d9edc200961d5130d619f8d1b69754c71fa481bb53f26fb8b3bc047d93aa1` |
| `restore_review_recovery.test.cjs` | `da837dd903dcf947f875538a2903c1798c59fbd157826f46ac699319a2572fe7` |
| `restore_review_recovery_browser.cjs` | `9b2ee6ca67d227c8fa7f54bf31387630ca25243bc3fb435a0a59c5917da0dc61` |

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
