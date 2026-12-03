# Selected notice integration — offline control evidence

Status: PREPARED / INTEGRATION-PENDING. READY=false. No stack, Auth, CI,
hosted execution, commit or publication was performed by this workstream.

## Concrete missing connection repaired

The product already exposes opening a notification separately from marking it
seen. `Store.execute()` already implements `notice_seen` as an idempotency
receipt plus existing outbox updates, without changing the plan or revision.
The selected integration schedule had no such action, and its expected-state
adapter would incorrectly send it through the ordinary domain transition.

The selected runner now includes seven existing notice cases on each route:
rollback after outbox handling, mark seen, exact request replay, a new request
for an already-seen event, trainer rejection, unknown event rejection, and
rejection after the proposal has been applied. This extends 142 steps to 156.
It does not add a product action or change authorization.

The adapter selects an actual key only from the scoped before-state. It cannot
choose another workspace's event, invent a current event, or dispatch a malformed
key. The missing-event test uses a known absent key and checks for collision.
For successful notice writes it preserves the head and all revisions, predicts
the request INSERT and the exact existing outbox UPDATE set using `outbox.changes`.
Exact A trainer denial is release_slice_denied; B trainer denial is workspace_denied.
The negative request cannot pass merely because some unrelated 403 occurred.

No frontend, Store, release policy, SQL, migration, frozen source, observer,
CAS or cleanup implementation was changed. The recovery selector and accepted
recovery transition remain unchanged. The ordinary domain schedule control now
also carries explicit simulated outbox state; this is not database evidence.

## Budget and source binding

`selected_notice_contract.py` registers all fourteen actions, possible/prohibited
writes and required cost categories. The total bound stays null / UNBOUNDED_NOT_ADMITTED.
Native Store.execute branch costs, checked against actual Session dispatches with
SQL doubles, are 11+N on success, 8 on exact replay, 10 on unavailable-event rollback,
and 10+N on injected after_outbox rollback; N is the number of updated outbox rows.
These are only visible commands in that one store call, not full-step bounds.

Auth/internal SQL, startup/close, HTTP Today reads, slice-authorization reads,
before/after collectors, audit/IO/terminal and cleanup reserves remain mandatory.
No unknown cost is zero. The old 142-step grant fails the exact step-inventory
check; zero, null and boolean notice bounds are rejected. No prior execution
grant or numerical cap was enlarged. Existing grants/source hashes require
fresh complete admission before this extended schedule could run.

The selected source manifest includes the new contract and test. Pure --plan
output has 156 steps / 14 notice entries, READY=false and source SHA256
`abae9ba4ffaab4d1ab97738975ebfe7757af831bdb9e46161612a3db2e7d6083`.
This is the plan-generation snapshot, not an assertion that parallel frontend
work has stopped or the final combined candidate is admitted.

## Local checks and originals

Final selection: **78/78 PASS**, 37.851 seconds, no skips:
`test_selected_notices`, `test_selected_integration_runner`,
`test_selected_integration_backend`. SQL/Auth results are explicit doubles;
existing Store, Session, outbox, policy and deterministic domain code execute.
No local PostgreSQL, GoTrue, listening HTTP server or external service is started.

The seventeen new tests cover unchanged plan/version/hash, exact writes,
replay, repeat marking without duplicate history, unavailable/applied/expired
events, receipt/outbox rollback, version conflict, rebound request ID,
revoked session/consent, foreign workspace, trainer denial, actual adapter
intent construction, scoped event selection and fail-closed budgets.

Ignored receipts and original output:
`supabase/.temp/selected-notices-agent4-20261203/run-r2/receipt.json`,
`tests.txt`, `before.json` and `plan.json`.
The six scoped Python source hashes match before and after the tests.
The earlier 75-test run remains in run-r1; counts are not added together.

Final changed Python hashes:

| Source | SHA256 |
|---|---|
| selected_integration_runner.py | 566f6073e4193f241b9f49b7a2c1880c061bf8d23abaeba08733d815b091bee5 |
| selected_integration_backend.py | 9d5311721732de6867826f2dc2544421c7ea7c05491eb09ada1b8ab4237c666b |
| test_selected_integration_runner.py | 31d130eb2e45a82686a590e5d117fd8f366f4207ba57a2d2f47c7873d3bbdae1 |
| selected_notice_contract.py | a79c2d809fc494140aaacad62415b131e28acf22a67f6fdf5f9715d6de329047 |
| test_selected_notices.py | 14f2b902d54b13a931c0dc463e41f269c4b3220d11ba13e4159d70a1e2f51fe8 |

## Remaining real adapter dependencies

- `selected_integration_backend.py`: GATE_METHODS/attach still require the admitted
  context, Auth accounting, independent protection, IO, terminal and cleanup originals.
- `store.py`: existing native/Auth endpoint restrictions remain. This work does
  not convert a working health route into an admitted authenticated application route.
- `selected_security_witness.py`: before_security, after_security and security_closeout
  still reject missing original producers/protected Auth terminal witnesses.
- Actual durable readback, concurrent access, RLS, real rollback and delete evidence
  remain subject to a separately admitted same-source integration execution.

Main owns shared inventory updates: add selected_notice_contract.py and
test_selected_notices.py to explicit packaging/test inventories where necessary;
no ci.py, release_train.py or shared work register was edited here.
The UI remains separately tested frontend behavior; backend INTEGRATION-PENDING.
6E-21 remains disabled, real-member AI remains off, external AI/cost is zero.

## Subsequent independent finding — head/state consistency correction

This checkpoint supersedes the earlier current-source hashes and no-Store-change
statement above; the earlier 78-test result and Main's 95-test selection remain
historical results for their own sources.

Wegener found that a hash-valid JSON revision 5 beside stored workspace version 4
could enter the notice path and issue a head UPDATE/revision INSERT. The selected
adapter would also predict those prohibited writes. Three new regression methods
failed on the old source: two failures and two null-payload subcase errors.
The original reproduction is retained in `headstate-red/tests.txt` beneath the
same ignored receipt root. The SQL double stopped at the attempted prohibited
UPDATE; no real database or write was used to reproduce the bug.

`Store.execute` now validates request shape before Auth/SQL and uses the pure
`checked_head_state` guard before receipt lookup or domain processing. State text
must match its hash, decode to an object, and contain an exact integer revision
equal to the exact integer stored head version. Thus a prior receipt cannot hide
an inconsistent head. Notice execution and the selected expected-state adapter
both explicitly exclude the changed-head/revision branch. No source rule, RLS,
Auth policy, migration, observer, cleanup implementation or frozen file changed.

Only the existing product-contract SQL double was made structurally complete with
valid state text and hash; none of its assertions was weakened. Regression cases
cover the ahead/behind/bool/float/missing revision, null/malformed state, hash
corruption, replay, other actions, null request and null data. Both primary and
adapter corruption checks occur before writes or predicted write intent.

No additional SQL query was introduced. A malformed request is a proven local
zero-SQL/zero-Auth rejection; head integrity rejection is 7 visible SQL commands
(BEGIN, four existing bind commands, head read, ROLLBACK). Successful/replay
counts are unchanged. These proven local branch counts do not set unknown Auth,
connection, witness or full-integration costs to zero; total_bound remains null.

Final corrected selection: **130/130 PASS**, no skips, 38.358 seconds. Modules:
test_selected_notices (25), selected runner/backend tests, protocol tests and
product cohesion contract tests. All ten recorded Python hashes match before/after.
Original output, hashes and receipt are in `headstate-green/`; the pure plan
still has 156 steps, READY=false, source SHA256
`a6533b5223afdebe7b6de5409491a847f059b691b7ac64e32fb2f36ee966c090`.

Corrected source hashes:

| Source | SHA256 |
|---|---|
| store.py | bed1d1db61433355b84d6ea8ac8b4102822e01abe1251b13545f3fc30ecd37a1 |
| selected_integration_backend.py | d8e224aa61c9520735b115893d4b80408216d91b31af09c2e624e35b8b137bec |
| selected_notice_contract.py | ab0219a200f2f1afac2a60c9a62c5b7ed47b867d6a3b1356fa6f20286de45842 |
| test_selected_notices.py | 005cc7fa18bc9e0bff8ece970f7279503b3f14d4eb563482790fb759e8b21665 |
| test_product_cohesion_contract.py | 6545c011c3f5a5eb6575b31bed6a438d29af53bba61b60cf9c121d8512984a90 |

No PostgreSQL/Auth/CI/hosted execution, commit or push. Actual integration remains
INTEGRATION-PENDING; no fabricated terminal or original producer proof.
