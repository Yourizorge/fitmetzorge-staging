# Herstelconcept opnieuw beoordelen

Product branch: `product-parallel-next`, base `bae5b525`.

## Behavior

The existing recovery form saves its exact request in IndexedDB before posting.
After the server explicitly returns `version_conflict`, the member can compare
the saved draft value with the latest recovery value/date/version. Cancel leaves
the original draft intact. Explicit confirmation replaces only the local draft,
with a new request id and the reviewed current workspace/row versions. A separate
button submits it through the existing server, permissions and idempotency path.

A changed GET alone, unknown response, lost commit, `duplicate_conflict`, invalid
source, other account/role, withdrawn consent, changed version or local storage
failure cannot authorize replacement. A new source read precedes replacement;
another source change keeps the original draft. IndexedDB compares the entire old
envelope in one read/write transaction before replacing it, preventing another
tab's draft from being overwritten. No storage schema upgrade is needed.

Confirmation grants are session-local. After reload/relogin, the original request
must be checked again before the comparison becomes available. A successful old
commit is acknowledged through the existing idempotent path, never rebased.

This is limited to recovery registration, including zero sleep minutes and missing
values. It does not apply plans, approve proposals, enable package 21 or change
server/database rules. Existing database revision/recovery history is unchanged.
The UI explicitly states that confirmation replaces the local draft; it is not a
second database history entry or a backup/archive of the superseded local draft.

## Scoped files

- `draft_queue.js`: atomic compare-and-replace for the exact recovery draft.
- `draft_review.js`: confirmed-conflict binding, comparison and fresh revalidation.
- `queue_ui.js`: NL/EN/DE comparison, cancel and explicit save; session guards.
- `ui.html`, `ui.css`, `server.py`: load/serve/style the existing-app addition.
- `ci.py`, `release_train.py`, `workday_release.py`: explicit module/test inventory.
- `account_center_fixture_browser.cjs`, `offline_shell_local.cjs`: serve the new
  script when running those existing local fixtures.
- `draft_review.test.cjs`, `draft_review_ui.test.cjs`: focused pure regressions.
- `draft_review_browser.cjs`: independent real-browser/IndexedDB preparation and
  an interactive loopback preview; HTTP/Auth and server values are test doubles.

No canonical/proof/migration/public-runtime files are edited. No commit, push,
hosted call, external API or CI dispatch is performed by this implementation agent.

## Pure regression run

From the product checkout root, using the installed Node runtime:

```sh
node --test _offline/phase6e_server_v1/draft_review.test.cjs _offline/phase6e_server_v1/draft_review_ui.test.cjs _offline/phase6e_server_v1/draft_queue.test.cjs _offline/phase6e_server_v1/offline_queue_ui.test.cjs _offline/phase6e_server_v1/ui_session.test.cjs
```

Actual result on 2026-11-29: **109 tests, 109 pass, 0 fail, 0 cancelled, 0 skip**.
This includes 27 new model/transaction tests and 12 new UI/inventory/preview
argument tests; existing draft/session tests are included once. Transaction and
DOM ordering tests use explicit doubles; they do not claim PostgreSQL or Auth.

## Independent browser check (Main)

```sh
node _offline/phase6e_server_v1/draft_review_browser.cjs <installed-playwright-module> msedge <screenshot-output-directory>
```

The script starts an ephemeral loopback-only fixture, runs the real app, and closes
its browser/server in `finally`. It blocks non-fixture network requests. It checks
NL/EN/DE across six light/dark/mobile/desktop combinations and desktop 200% layout
zoom; keyboard cancellation/focus, offline revalidation;
separate local save and server submit; actual IndexedDB reload/relogin; and a lost
reply after a simulated commit followed by an exact-id retry. Screenshots and
visual inspection remain Main's independent work. No agent browser run is claimed.

Successful output is `UI-PASS`, with `database_auth_proof:false`. Server values
are in memory, so this is **not** `LOCAL-INTEGRATION-PASS` for the real PG/GoTrue
backend. The existing production store path is reused but not newly executed here.
Hosted status remains **HOSTED-PENDING**.

## Interactive preview (Main)

```sh
node _offline/phase6e_server_v1/draft_review_browser.cjs --preview --port=18771
```

Open the printed loopback URL. The persistent page banner explicitly distinguishes
simulated HTTP/Auth/server memory from real IndexedDB. Use
`review@example.invalid` / `fixture-only` (synthetic credentials only). Open Herstel,
change a recovery score and save. The first POST deliberately creates a version
conflict. Compare, cancel or save a new local draft, then submit separately.
Server memory resets when the process stops; IndexedDB remains bound to this local
origin. Ctrl+C stops the server. No dependency installation is required.

Main verified 75 browser/fixture assertions with actual Edge and IndexedDB; no
PostgreSQL or real Auth was run. The loopback fixture additionally rejects foreign
origins, anonymous reads, non-POST login and other synthetic login identities.
Screenshots cover both themes and all three languages, 375px and 1440px widths,
desktop 200% CSS layout zoom, visible keyboard focus and wrapping. Changing
language closes an open comparison safely; reopen to review in the new language.
Offline revalidation must preserve the draft and must not send a replacement.
