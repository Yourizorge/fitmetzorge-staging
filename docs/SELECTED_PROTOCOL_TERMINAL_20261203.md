# Native lifecycle observation adapter — 2026-12-03

Status: **OFFLINE OBSERVATION ADAPTER IMPLEMENTED / INTEGRATION-PENDING**.
No PG, Auth, container, CI, hosted connection or external call was executed.
No full terminal, server commit, WAL or integration admission is granted.

## Compatibility and invocation

`protocol.transaction(connect, sql_observer, operation, *, lifecycle_observer=None)`
keeps lifecycle collection explicitly opt-in. Existing SQL event keys, phases,
order, confirmation flags and dispatch charges are unchanged. The existing
`Session.transaction()` still borrows its connection and does not close it.

The caller supplies a distinct lifecycle observer. A new session UUID is shared
between lifecycle `session_id` and SQL `call_id`. Lifecycle phases are
`lifecycle_started` and `lifecycle_completed`, never SQL `started`/`completed`.
Do not silently forward lifecycle rows into existing exact-schema SQL readers.
Neither connect nor close is charged as one SQL command by this change.

Example composition (not an executed integration):

```python
sql_events, lifecycle_events = [], []
with transaction(admitted_connect, sql_events.append, 'selected_action',
                 lifecycle_observer=lifecycle_events.append) as session:
    # Existing admitted SQL only; this adapter authorizes no commands.
    existing_action(session)
observation = validate(sql_events, lifecycle_events,
                       expected_sessions=externally_registered_session_ids)
```

In the real composition the expected session inventory must be independently
retained at connection entry, including failures. Do not derive the expected
inventory only from surviving export rows; that would hide whole missing sessions.

## Closed metadata schema

Each lifecycle row has exactly `schema`, `session_id`, `event`, `phase`,
`outcome`, `error_category`, `duration_ms`, `sql_ordinal`.

- Schema: `native-lifecycle-v1`; event: `connect` or `close`.
- Start: outcome `pending`, error/duration null.
- End: outcome `driver_returned` with null error, or `raised` with one of
  `timeout`, `io`, `interrupt`, `exception`; duration is a nonnegative integer.
- Connect ordinal is zero. Both close records retain the session's last SQL
  ordinal so omission of a complete final SQL pair is detectable.
- No SQL, parameters, DSN, token, credentials, exception text or row contents.

Connect-start observer failure prevents dispatch. Connect-end observer failure
after a handle exists still closes it. Close-start observer failure never skips
the actual close attempt. Existing primary exceptions remain primary if rollback,
close or their observers fail; secondary metadata contains only phase/class.
No connection attempt or SQL operation is retried.

## Executable validator

`selected_protocol_terminal.validate(sql_events, lifecycle_events,
expected_sessions=...)` rejects malformed types/extra fields, missing or duplicate
pairs, unregistered sessions, inconsistent SQL bindings, ordinal gaps, close
inventory mismatches, nested BEGIN and invalid SQL terminal sequences.
Input limits: 128 sessions, 8,192 SQL events and 512 lifecycle events.

The validator distinguishes a recorded failed connect from absent connect
evidence. It separates COMMIT, ROLLBACK and close outcomes. Failed COMMIT remains
`unknown` even after a returned ROLLBACK. A returned COMMIT followed by ROLLBACK
(possible after an observer failure) is preserved as two driver observations,
never interpreted as proof that the original commit was undone.

Output is always `OBSERVATIONS_ONLY`, `READY=false`, `execution_allowed=false`.
`recorded_pairs_complete=true` means only that supplied recorded streams match
their supplied inventory. Producer authenticity and cross-channel causal order
remain unverified. A driver return does not prove server commit, server rollback,
closed backend resource or absence of server-side effects.

`server_commit_confirmed`, `server_rollback_confirmed`,
`server_resource_absence_confirmed`, `internal_sql_commands` remain null.
`auth_complete`, `wal_complete`, `producer_verified`,
`cross_channel_order_verified`, `full_terminal_verified` remain false.

## Remaining composition and accounting gates

Main still owns explicit wiring into the selected backend/gate and source
inventories. This module must not be used as a truthy replacement for the existing
boolean `protocol_terminal` full-gate expectation. A gate must separately verify
original producer/run/source binding, Auth, protected state and server outcomes.

Startup/internal SQL, connection attempts, Auth, server background work,
close/recovery work and WAL are not measured by this adapter. Lifecycle counts
are observational counts, not SQL-cost estimates. The existing 2,349 limit and
unknown cost entries remain unchanged. Admission, current-source PG/Auth evidence,
private original retention and complete independent closeout remain required.

## Targeted local verification

Command: `python -B -m unittest -v test_protocol test_selected_protocol_terminal`.
Only in-memory connection/observer doubles were used.

- Initial implementation: 39/39 PASS, 0.013 s.
- Final ordinal-binding version: **42/42 PASS**, 0.013 s (25 protocol tests and
  17 validator tests). These overlap; do not sum them as 81 unique tests.
- Existing default SQL-shape/count tests and original failure-preservation tests
  remain included. New coverage includes complete omitted pairs, all SQL omitted,
  connect/close observer failures, unknown COMMIT, rollback/close failure,
  interrupts, missing sessions and strict scalar typing.

Local sanitized receipt and four source hashes:
`supabase/.temp/protocol-agent4-20261203/receipt.json`.
Main performs dependent regression/inventory review separately. No backend,
runner, UI, frozen source, migration or public runtime file was changed here.
