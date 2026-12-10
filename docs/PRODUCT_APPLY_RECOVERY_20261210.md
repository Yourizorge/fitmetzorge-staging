# Accepted Apply readback recovery — 10 December 2026

Status: **LOCAL SYNTHETIC PASS**. Starting product HEAD `c599d88`, branch
`product-parallel-next`. No commit or publication performed by this UI lane.

## Existing behavior and completed gap

The existing Apply dialog already compares the approved proposal with the active
plan, explains registration effects, and sends Apply only after explicit review.
`FMZPlanApplyReview` binds that approved proposal and asynchronously verifies the
exact new plan version, historical approvals, records, sources and projections.
Route A still requires member and trainer approval; Route B requires member
confirmation. This delivery reuses those modules without changing them.

Previously, an acknowledged Apply followed by failed or mismatched `today`
readback left only an unverified message. The member could not explicitly reread
that accepted application using its original binding.

The existing dialog and proposal screen now offer **Check applied version again**
after that failure. This action only reads `today`: no second Apply POST, new
request ID, confirmation or approval is generated. A failed/mismatched read keeps
the original view. Only the original asynchronous verifier can confirm the exact
result and expose **View saved plan version N**, opening the existing history tab.

The original approved binding is retained, including the original request binding
used to verify notice history. Unknown POST outcomes do not enter this recovery
path: they retain the existing explicit same-request idempotent replay flow.

Input is checked both before a recovery read and after asynchronous verification,
before adopting the returned view. This includes input entered while the response
is pending. Actor/workspace/view changes during fetch and session/view changes
during hashing suppress stale adoption. Access loss retains its existing priority.
The history handoff rechecks the exact result and uses the existing navigation
gate so unsaved input is not silently discarded.

## Changed files

Paths are relative to the product worktree.

| File | Change |
|---|---|
| `_offline/phase6e_server_v1/ui.js` | Accepted-Apply read-only recovery, async verification, input/stale-view checks and verified history handoff. |
| `_offline/phase6e_server_v1/panels.js` | Four NL/EN/DE messages for recovery and the saved-version handoff. |
| `_offline/phase6e_server_v1/plan_apply_recovery.test.cjs` | 31 focused tests using actual UI functions, fixture transitions and the original async verifier. |
| `_offline/phase6e_server_v1/plan_apply_recovery_browser.cjs` | 12-combination real app control checks and the existing Apply browser regression, using the existing cohesion preview. |
| `docs/PRODUCT_APPLY_RECOVERY_20261210.md` | This report. |

No changes to the existing Apply modules, domain/backend code, fixtures, styles,
runtime assets, manifests, CI, work register or masterplan. Main's concurrent
`registration12_host_v1` and provider work is excluded from this delivery.

## Verification

Final verification below is r2 on the shared restore-input correction. The
original r1 receipt and unit log remain unchanged beside it; their 450-test
result belongs to that earlier source. No Apply behavior was changed for r2.

- **455 combined targeted tests PASS**, including 31 Apply recovery checks
  and five added restore held-GET regressions. Existing suites
  cover Apply verifier/host, restore/recovery, navigation, exercise history,
  nutrition preferences UI/composition, reward integration and reward feedback.
- The new unit cases cover Route A and B, physical-plan and cadence-only changes,
  all three languages, wrong active/history/record/source/approval/capability
  readbacks, transport failure, duplicate activation, missing access, unchanged
  historical approvals, and stale actor/workspace/session or new input during
  fetch and asynchronous verification.
- **540 new browser checks PASS** across all 12 combinations:
  NL/EN/DE × light/dark × 390/1440px. Each case sends exactly one Apply POST,
  fails its initial readback with HTTP 503, blocks a recovery read while an
  existing proposal input is dirty, rejects a mismatched approval-history read,
  preserves input entered during a held read, then accepts the exact result.
  Those three recovery requests are GETs; no second mutation occurs.
- Browser checks also cover effective language/theme after login, keyboard
  Enter/Escape, focus restoration, modal/page overflow, 44px touch targets,
  exact approved target/new version, unchanged prior history/source/preferences,
  and explicit history navigation without another state change.
- **408 existing Apply browser checks PASS** across its six established
  combinations, including comparison, 200% font sizing, conflict, preservation
  of prior registration generations, separate restore application, unknown-POST
  original-request replay, forged-history rejection, and Route A approval gates.
- New browser cases observed zero external requests and page exceptions.
  Both browser suites restrict requests to the local preview origin.
- 30 screenshots retained. Representative mobile dark failed-read and desktop
  light verified-version captures were visually inspected.
- The browser receipt reports `source_stable: true`. Current UI/test hashes
  match that receipt. JavaScript syntax checks and scoped `git diff --check` pass.

Evidence retained locally:

- `supabase/.temp/restore-review-20261210/unit-r2.txt` (shared final 455-test run)
- `supabase/.temp/apply-recovery-20261210/r2/receipt.json`
- Screenshots alongside the browser receipt.
- Original `unit-r1.txt` and `r1/receipt.json` retained without modification.

Reproduction with existing installed dependencies:

```text
node --test _offline/phase6e_server_v1/plan_apply_recovery.test.cjs
node _offline/phase6e_server_v1/plan_apply_recovery_browser.cjs <existing-playwright-path> <new-unused-output-directory>
```

The browser runner records the preinstalled Playwright path and starts/closes
`meal_moment_preview.createServer('cohesion')` on ephemeral `127.0.0.1` ports.
No new fixture app, package installation or external service is involved.

Final r2 SHA-256 values. Apply-specific behavior and both Apply test sources
are unchanged from r1; shared `ui.js` additionally guards restore late input.

| File | SHA-256 |
|---|---|
| `ui.js` | `253963938511cc524e822d97bf75d8e09e36e68038d8136778ec9c4cb3611266` |
| `panels.js` | `082d9edc200961d5130d619f8d1b69754c71fa481bb53f26fb8b3bc047d93aa1` |
| `plan_apply_recovery.test.cjs` | `11d7459a6cd76061478590658fe80419e698323b0ab94f6f4507bf62401a4dbc` |
| `plan_apply_recovery_browser.cjs` | `316fafc4827516e010df6fc80a4f9358efe6de9e710e688437adaa77cd299fc0` |

## Limits and handoff

These are synthetic HTTP/Auth/process-memory checks. They do not prove real
Auth, PostgreSQL durability, RLS, native terminal/WAL/witness gates, full app
admission or owner acceptance. No DB/Auth/container/private execution, external
network service, CI, deployment, commit/push or real member data was used.

Recovery deliberately rejects a later or otherwise different result instead of
calling it the original Apply. Its binding is held in the current page; this is
not a persistent recovery queue. Unknown POSTs retain their original replay
contract. Main owns integration/manifests and broader source-bound verification.
UI/test sources are stable for handoff; further changes require notice to Main.
