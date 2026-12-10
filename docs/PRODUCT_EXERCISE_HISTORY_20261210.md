# Exercise-specific saved-set history — 2026-12-10

Status: implemented and locally verified; product/test source stable for Main integration.
Worktree: existing `closure-20261129/product`, branch `product-parallel-next`, starting/current HEAD `0572152`. No commit made by this worker.

## Accepted scope and behavior

Selected the read-only existing historical-performance coupling from row 158 of `MASTERPLAN_REMAINING_EXECUTABLE_20261203.md`. This completes exercise selection within the already available session registration history; it does not complete the entire templates/notes/PR/history backlog row.

Each exercise in workout entry now has one **View saved sets** shortcut, localized in NL/EN/DE. It opens the existing native history dialog at that exercise and the greatest saved registration revision. The dialog offers an exercise selector, including all exercises, alongside the existing revision selector. Changing revision retains the selected exercise. Opening the existing whole-registration shortcut still starts with all exercises.

The original entire revision is validated before any filtering. A corrupt unselected set cannot be hidden to make a source appear valid. Displayed counts cover the selected original planned sets; zero, null, absent sets, disputed values and source kg/lb remain distinct. Nothing is copied into current inputs. Invalid sources show the existing unavailable explanation while preserving selection and draft input; explicit selection of a valid revision recovers.

The existing actor/workspace/session/source binding remains authoritative. Stale contexts close and clear the dialog. Escape and Close retain inputs and restore the originating shortcut's focus. Read-only shortcuts remain usable after consent revocation; Save remains disabled. No new recording, completion, PR, correction, grant, or reward rule was introduced.

## Files changed

All code/test paths below are under `_offline/phase6e_server_v1/`:

| File | Change |
| --- | --- |
| `panels.js` | Localized exercise choices/shortcut; optional validated exercise filter in existing history renderer/dialog; shared exercise caption helper. |
| `ui.js` | One shortcut per exercise; existing dialog handles exercise/revision selections without rerendering workout input. |
| `ui.css` | Responsive two-filter layout and wrapping shortcut labels using existing theme variables. |
| `exercise_history.test.cjs` | New pure/source-host tests including original-source integrity and stale context rejection. |
| `exercise_history_browser.cjs` | New 12-combination browser proof using the existing immutable history preview; runs existing history regression afterward; records before/after source hashes. |
| `registration_history_browser.cjs` | One selector correction: target the actual Save button rather than every button in the registration form. Its disabled-state assertion is retained. |
| `docs/PRODUCT_EXERCISE_HISTORY_20261210.md` (product root) | This report. |

No changes to frozen models, runtime assets, server routes, cleanup/consumer/probe/operator code, masterplan/work register, CI, or manifests. Main owns integration inventories and any later commit.

## Final local evidence

Final browser run: `supabase/.temp/exercise-history-20261210/r3/receipt.json`, completed `2026-12-10T15:42:34.161Z`.
Receipt SHA-256: `7e7b995ee90f7874b52fbbf478012b4cc6dd4f9475ea096e8d7c35235a75ee13`.

- **103/103 unit checks PASS**: 21 new exercise-history, 39 existing registration-history, 43 existing workout-finish checks. Zero failed/skipped/cancelled. Output: `r3/unit.tap`; duration 4775.3537 ms.
- **529 browser checks PASS**: all 12 combinations of NL/EN/DE, light/dark, 390/1440 px viewport widths. Includes effective language/theme after login, keyboard opening/selection/Tab/Escape, focus restoration, exact draft/source preservation, valid recovery after source errors, cross-account original units, empty history, consent revocation, and a 200% zoom check.
- **218 existing history browser checks PASS**, across its six established combinations (375/1440 px). The sole test change is the specific Save selector described above.
- Zero action requests in all browser cases. The new harness also recorded zero external requests and page exceptions in every combination. Browser network was restricted to the existing loopback fixture origin.
- 26 screenshots retained across both browser suites. Representative mobile light/dark and desktop dark captures inspected; no horizontal overflow in automated layout checks.
- `source_stable: true`: all source hashes recorded by the browser runner matched before and after the full run. `git diff --check` passed for the changed tracked sources.

Commands, from the product root:

```powershell
node --test _offline/phase6e_server_v1/exercise_history.test.cjs _offline/phase6e_server_v1/registration_history.test.cjs _offline/phase6e_server_v1/workout_finish.test.cjs
node _offline/phase6e_server_v1/exercise_history_browser.cjs '<existing pinned Playwright module path>' 'supabase/.temp/exercise-history-20261210/<new unused run directory>'
```

The exact preinstalled Playwright path is recorded in the receipt. No dependencies were installed. The runner starts and closes the existing `registration_history_preview.cjs` on an ephemeral `127.0.0.1` port; it does not create another demo or use real Auth.

Earlier receipts remain intact: r1 stopped at a new-test selector that required an explicit submit attribute on the existing default-submit button; r2 completed the new 12 combinations, then stopped because the older regression selected all four form buttons. These are failed attempts, not alternate final PASS evidence. r3 includes both corrected assertions and the final source hashes.

## Changed source SHA-256

| File | SHA-256 |
| --- | --- |
| `ui.js` | `cbbb9d1d107103dfa8b1e07678264826a66f9e93030164c3bac05d70e4d4c45d` |
| `panels.js` | `0af020c20643db628ed225e1eba8d7508cbf9b14a37a8ad8acf6a73f7b10d72f` |
| `ui.css` | `2e46a9538b70d465eeb7d7d93c38ec7d2a431d3198145154fee594083a35fc07` |
| `exercise_history.test.cjs` | `edc3be1c22e53510893105f7bbff32c41987d7fa161e98cc5c689460e3612349` |
| `exercise_history_browser.cjs` | `493661644ebc147042af4af1d7ad855b4fbe8df447a84919f0e6f4056f34cecf` |
| `registration_history_browser.cjs` | `af6c727b7014f8990949f3f75fbf392265aab6c5231a2e90e51c27b6876c86f5` |

## Limits and handoff

Main additionally ran all 70 current top-level Node test files: 2,391 checks,
2,390 passed and one failed because the Windows Store `python` alias was selected.
No product code changed for this failure. With the existing pinned Python selected
through `FMZ_PYTHON`, all 41 tests in that affected notification/outbox file passed.
The original broad failure is retained, not relabeled as a green full-suite run;
the unaffected tests were not repeated. These overlapping totals must not be added.
See `PRODUCT_EXERCISE_HISTORY_RECEIPT_20261210.json` for original output hashes.

Read-only demonstration on this machine: `http://127.0.0.1:18781/`.
Use the visibly provided synthetic member login, then Training → **Opgeslagen
sets bekijken** under Squat. Switch exercise or registration version, then close
the dialog: current entered values stay intact. The same app UI is used by this
existing immutable fixture preview. This is not a new integrated backend or a
phone-accessible hosted release.

Evidence is local Edge/Playwright plus pure/mock tests against the actual app UI and frozen synthetic registration transitions. Simulated HTTP/Auth is not authenticated backend, PG/RLS, persistence, real-data, hosted, or admission proof. No external API, container, PG/Auth operation, commit, push or new bounded probe was performed. No full app suite rerun is claimed.

History is limited to the currently available original session snapshot and its saved revisions. Cross-session history, templates, notes and PR calculation remain outside this change. Manifests/CI and broader integration checks remain with Main; no prior full-app browser result is relabeled as covering these sources. Main's guard/candidate review is separate from this UI delivery.
