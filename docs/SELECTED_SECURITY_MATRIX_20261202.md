# Selected local security matrix — 2026-12-02

Status: executable candidate; real integration **UNVERIFIED**, `READY=false`.
No database, Auth service, container, CI or hosted run was started for this work.

## Scope and implementation

New files: `_offline/phase6e_server_v1/selected_security.py` and
`_offline/phase6e_server_v1/test_selected_security.py`. This extension does not edit
the selected runner/backend/browser, UI, CI inventories or release configuration.
Main owns their composition and source admission. It creates no environment and
has no execution CLI. It consumes an already admitted context and uses the
existing `RegistrationStore`, `Store.bind`, protocol transactions and application
RLS. It never calls the old `ci_auth.environment` bootstrap or widens its URL rules.

The caller supplies a dedicated registration12 workspace, its original fixture
receipt, a live member token, a different synthetic actor, and two separately
pre-issued sessions for the **same registered synthetic member**. Those two
sessions must not be the normal workflow session. The source/run/actor/workspace,
all three session UUIDs, case limits and safety reserve are bound in the admission
scope. `journey=False` and `full_day21=False` are required. No account is created
or deleted by this matrix; it cannot substitute for parent Auth lifecycle proof.

| Case | Executable path and required independent outcome |
| --- | --- |
| Owned/foreign read | Existing `RegistrationStore.read`; exact workspace/actor/version or exact `workspace_denied`. A transport error is not an authorization PASS. |
| Expired session | Exact owned `auth.sessions` row/value CAS sets `not_after` into the past. Existing read must return `session_expired_or_revoked`; original expiry is restored in a separately measured CAS. Missing/already expired sessions fail before mutation. |
| Revoked session | Verify the dedicated token's original user/session binding, then existing Auth client `POST /logout?scope=local` once. Independent metadata must show only that session removed; all other observed sessions remain. |
| Read after revocation | Existing `Store.bind` checks previously verified claims against live session storage in a read-only transaction. This is the database session-binding check, **not a claim that the complete HTTP/JWT layer has been tested after revocation**. |
| Concurrent CAS | Two actual existing `RegistrationStore.execute` calls with the same expected version and different request IDs. Require one non-idempotent success, one exact `version_conflict`, and exactly one new revision/receipt with matching audit. No retry. |
| COMMIT not sent | A narrow connection wrapper raises before forwarding COMMIT; existing protocol rolls back/closes. Independent state, receipts and audit must show no application write. |
| COMMIT return lost | Forward COMMIT once, then inject loss of its return. No replay. Require independent new head/revision/receipt and exact transaction audit; missing reconciliation keeps the unknown outcome as primary. This injects a fault, not a real network outage. |
| Scoped cleanup | Use the admitted local fixture-admin connection with exact synthetic session/request metadata and run/member predicates to delete only this workspace's requests/revisions/head. This is privileged fixture cleanup, not a member-role DELETE/RLS test. Audit rows remain and must prove every deleted key, request, actor and transaction. Absence alone is insufficient. |
| Final scope | Require empty own application scope, original metadata witnesses and producer closure. Auth-account/session lifecycle completion remains the parent composition's responsibility. |

## Measurement and strict gates

Every case writes an immutable before record and intent before calling the
action. `before_security` must supply a complete original receipt bound to
run/source/case/before SHA/writeset SHA, and `verify_original` must independently
validate it **before mutation**. Afterwards the matrix saves its scoped metadata
and unfiltered new application audit records before obtaining and validating the
original independent after receipt. The before audit cursor is acquired **before**
scoped reads, preventing a late cursor from silently skipping intervening writes.

Intent preparation does not call `Store.read` or Auth `/user`: it verifies the
private before-state's exact text hash, registration12/revision/consent binding,
and then calls the existing pure `registration_view`. Raw state text is never
exported. Malformed JSON, duplicate keys, nonfinite values or a mismatched state
hash stop before projection. Partial admission restores already attached observer
wrappers; a restoration fault cannot replace the original failure.

After receipts require exact true booleans for completeness, protected control,
Auth coverage, terminal and IO evidence, and exact integer zero for own temp
writes and extra/missing writes. `False == 0`, truthy strings, partial objects,
placeholder hashes and invalid UUID audit keys are rejected. All audit rows must
have a registered table/operation, valid key/actor SHA256 and a positive transaction
identifier. New revisions and receipts must agree on request, actor, payload,
version and state hash. Existing history and head identity/consent stay unchanged.

The outer gate must independently implement these methods:

- `verify_security_admission(scope, ctx)` — local project/source/auth/fixture admission;
- `before_security(case, expected, before_sha)` and `after_security(...)` — durable original measurements including managed Auth cascade/delete effects and protected controls;
- `verify_original(receipt)` — resolve and verify original files, not simply return a flag;
- `auth_logout_cost(scope, claims)` — known reservation for the entire verify/logout route before either request;
- `cancel_security_connections(connections, deadline=...)` — bounded cancellation/closure of tracked owned connections;
- `security_closeout(scope, deadline=...)` — verified producer stop, unchanged source, original evidence retention.

These are dependencies, **not fulfilled adapters supplied by this change**.
An object returning self-declared `complete=True` is insufficient; fake witnesses
in the unit suite are explicitly fake and only produce `FAKE_SECURITY_CONTROL_PASS`.

## Failure, budget and recovery

Protocol commands use a thread-safe nested meter which preserves the parent's
observer. Registered per-case limits and a separate, non-renewable safety deadline
and command reserve are mandatory. Unknown costs are not zero. Startup, close,
implicit Auth `/user` calls and internal Auth SQL/WAL still need the outer admitted
meter and original evidence; this change does not close those cost/WAL gates or
raise the overall authorized budget. Unit fixture limits are not execution approval.

CAS uses bounded joins and tracked connections. Cancellation failures retain the
original unresolved-CAS error with closed secondary phase/class metadata. If a
producer cannot be stopped, retain the metering wrappers and report it unresolved;
do not claim a clean endpoint. An external bounded supervisor and proven driver
cancellation remain required for a real run: Python cannot forcibly terminate an
arbitrary blocked driver call.

Unexpected CAS worker errors, including unknown COMMIT outcomes and existing
rollback/close metadata, remain the primary exception instead of being replaced
by a generic outcome-count error. Expiry recovery uncertainty is marked before
the exact-row write is dispatched, including a potentially lost COMMIT return;
it is cleared only after the restore pair and validated receipt have been saved.

Cleanup locks the exact workspace/run/member row with `SELECT ... FOR UPDATE`
inside the same transaction, before setting audit context or deleting children.
Missing or rebound ownership rolls back before any DELETE. The existing per-delete
ownership predicates remain as defense in depth. The lock persists through the
requests/revisions/head deletes until COMMIT, closing the ownership-rebind gap
between those statements. This adds one counted SQL command to cleanup: the
normal cleanup transaction is seven commands including BEGIN/COMMIT; rejection at
the ownership lock is three including BEGIN/ROLLBACK. The original source meter
observes this extra command; no execution budget is silently enlarged.

Action errors remain primary when nameting/reconciliation/close also fail, including
`BaseException` interruption. A missing pair stops subsequent actions and fixture
cleanup. The before record retains hashed session identifiers plus original expiry
metadata for exact later recovery; no token or Auth response is exported. A failed
expiry restoration remains `expiry_needs_recovery`, never silently cleaned up or
replayed. Only sanitized exception classes/phases enter stop receipts.

## Local validation and outstanding composition

The accompanying tests exercise real matrix methods and existing protocol using
explicit connection/Auth/store doubles. They cover scoped SQL predicates,
read-only ordering, exact denial layers, CAS concurrency, commit/close faults,
expiry and revocation isolation, primary-error preservation, metering reserves,
immutable before evidence, and row-level insert/update/delete reconciliation.
These tests do **not** prove PostgreSQL locking, GoTrue behavior, RLS execution,
native cancellation, IO/WAL or actual server persistence.

Main must add this module/test to the final admitted source inventory, bind the
new dedicated workspace and two sessions in fixture/write/budget registers, and
provide the proven internal-network bootstrap/Auth client route and original
witness adapter. Then the parent can call `Matrix(ctx, registration_store, scope,
gate, journal).run()` as a selected security phase. Do not call it from an old broad
runner, enable package21, or start a fresh stack under this offline assignment.

The local source/test receipt is retained under the ignored
`supabase/.temp/selected-security-agent4-20261202/` directory. Its exact source
hashes and totals describe this candidate only. Main's parallel runner and UI
changes require a new combined source manifest before any future real admission.

Historical validation: 58/58 controls PASS (41 security + 17 existing protocol),
0.149 seconds, receipt `20261202T195519Z/receipt.json`. The subsequent pre-witness
read correction and partial-admission tests pass 63/63 controls (46 security +
17 protocol), including the actual existing pure Node registration projection.
This remains local control evidence without a PG/Auth stack.

Final review corrections add three controls for CAS primary-fault preservation
and uncertain expiry/restore. The combined final suite passes 85/85: 49 security,
19 new original-readback/IO replay and 17 protocol tests. Counts are from one run,
not a sum of overlapping historical runs. See the separate witness adapter report
for the completed readback connection and still unsupported live gates.

Ownership-lock follow-up: 88/88 controls PASS (52 security, 19 readback/IO replay,
17 protocol). Three added controls cover exact lock/DELETE order in one protocol
transaction, missing/rebound ownership, and an inconsistent returned owner row.
They use connection doubles; real PG17 lock/concurrency behavior remains part of
the deferred integration proof. The earlier 85-test receipt remains historical.
