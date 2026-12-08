# Account tools UI — 8 December 2026

Status: **LOCAL SYNTHETIC COMPONENT TESTED — 64/64 PASS**.
Real backend admission remains pending. No new trial or grant is authorized or
created. No reward, streak, correction, threshold or retention policy is added.

## Owned delivery

Only these four files were written by this worker on `product-parallel-next`:

- `_offline/phase6e_server_v1/account_tools_ui.js`
- `_offline/phase6e_server_v1/account_tools_ui.css`
- `_offline/phase6e_server_v1/account_tools_ui.test.cjs`
- `docs/PRODUCT_ACCOUNT_TOOLS_UI_20261208.md`

`AGENTS.md` was read. The user's narrower task boundaries govern this work.
Other workers' changes were left intact. No commit, push, main/Pages operation,
hosted call, PG/Auth execution, CI run, migration, runtime asset or frozen-source
edit was performed. No dependencies, separate demo or agents were added.

## Final interface for Main

UMD export: CommonJS/AMD, or browser global `FMZAccountToolsUI`. Main owns asset
loading, the existing account tab, fixture callbacks and the server route.

```js
const component = FMZAccountToolsUI.create({
  document,
  host, // attached DOM element beneath the existing account tab
  context: () => ({ actor, workspace, session, version }),
  language: () => 0, // 0 NL, 1 EN, 2 DE
  readAccess: async () => accessResult,
  previewExport: async selection => exportPlanResult
});
// Before logout, account/workspace/session/version or language replacement,
// and before leaving/removing the account tab:
component.destroy();
```

`readAccess()` returns the exact `parallel_access_v1/adapter.cjs::project` result.
Creation immediately calls it once. `previewExport(selection)` receives a fresh
array of explicitly selected category names and returns the exact
`parallel_data_v1/request_plan.cjs::planExport` result. Preview is user-triggered;
initial selection is empty. Neither callback is a write/download/delete action.
The only returned method is idempotent `destroy()`.

Context requires nonempty actor/workspace strings, a nonempty string or
nonnegative safe integer session generation, and a nonnegative safe integer
version. Session is an opaque generation identifier, not a credential. Context
is copied before dispatch, compared again on settlement and on user events, and
never rendered. Callbacks remain responsible for their captured request/session
binding and current server-selected source inventory.

Main must destroy/remount immediately on identity/session/source-version changes:
the component does not poll context changes. This also covers a change away and
back while a request is pending. Late success and rejection are suppressed after
destroy, detachment, context change or export selection change. A detected actor,
workspace or session change clears selection; a detected version-only change
retains category choices but clears both results. Same-context recoverable errors
retain choices and allow retry. No persistent browser storage is used.

Internal buttons use `data-account-tools-action`, **not** legacy `data-action`.
Main's existing `mountHost` click/submit propagation barrier can stay in place.
The component has no form, navigation link, download or delete control.

## Display behavior

- Missing/unusable access stays literal `UNKNOWN`; it never defaults to Free.
  Expired source validity is UNKNOWN too. Only a supplied valid projection
  displays Free or current Pro/AI. Trial active/expired/revoked/scheduled is
  displayed separately, so expired trial with current Pro is not mislabeled.
  No browser-clock entitlement calculation, grant creation or authorization.
- Selection covers training, nutrition, recovery, plans and preferences. The UI
  explicitly says these five categories are **not a full account export**.
- A preview displays only source ID, category, revision, row count and hash.
  Missing categories are named; zero rows remain zero. No raw payload, personal
  content, session identifier or exception text is rendered. Malformed results,
  unknown resource content fields, foreign subjects, mismatched selection and
  execution/download flags are withheld.
- Account deletion remains visibly blocked, with the existing unresolved
  retention-by-purpose, exceptions, reauthentication, session revocation,
  database/storage scope and repeatable deletion/verification requirements.
  No timing, retention period or deletion policy is invented.
- NL/EN/DE labels, native checkbox labels/fieldset, native buttons, stable focus
  targets, polite live status regions, scoped mobile layout, wrapping hashes and
  existing light/dark theme variables are implemented. No animation is added.

## Read-only Main fixture review

Inspected `product_extensions.cjs`, its UI composition, and relevant model reads;
none of those files was edited. Pure in-process `createModel('cohesion')` /
`read(...)` probes were used; no HTTP server or simulated Auth session was started.

Found and resolved at this component's boundary: Main's context actor is a raw
UUID while the planner requires `synthetic-<UUID>` subjects. The component now
accepts only that exact deterministic mapping for UUID actors, or exact identity
for already-synthetic actor IDs. It does not derive identity from the response.
A regression checks both the valid mapping and rejection of another subject.

At review time the member primary workspace yielded plan-history count 1,
preferences count 1 and recovery-records count 12; training was explicitly
missing. Its workout workspace yielded registration-history count 1; plans,
preferences and recovery were explicitly missing. The callback reads actual
selected model arrays and hashes those arrays. These are row counts, not a claim
that each row is complete or that the category covers all historical data.
The reviewed account/workspace/version selection precedes export projection and
the export branch requires member role. Access still returns UNKNOWN with no
new grant source. This limited review is not an authenticated ownership audit.

## Verification and limits

Final code test command, executed from this product worktree:

```text
node --test _offline/phase6e_server_v1/account_tools_ui.test.cjs
```

Result: **64 tests, 64 pass, 0 fail, 0 skipped**, duration 273.6501 ms.
Tests use pure existing adapters and mock callbacks/DOM; they cover UMD forms,
access/trial distinctions, exact fixture subject mapping, metadata-only output,
missing versus zero, malformed/cross-owner responses, sync/async failure and
retry, duplicate requests, actor/workspace/session/version/selection races,
destroy/detachment, locale copy and stable native control nodes. CSS checks are
source assertions, not a browser rendering test.

No visual/mobile browser, real keyboard/screen-reader, hosted transport, PG,
Auth, full export/deletion or backend-admission result is claimed by this worker.
Main owns the final integrated browser rerun on these completed sources.
This delivery supplies no execution approval and starts no new trial.

**Source freeze:** this worker's JS/CSS/test sources are final for Main's rerun.
No further source changes will be made without an explicit message first.
