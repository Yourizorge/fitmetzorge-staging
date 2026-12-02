# Concrete local witness adapter — 2026-12-02

Status: **offline replay component**, not an admitted security gate. No SQL,
HTTP/Auth, native connection, container, CI or hosted execution. `READY=false`.

## Built increment

`selected_security_witness.py` supplies `OriginalReplay`: a working disk-backed
original-reference verifier plus numeric native/managed-Auth IO replay. It loads
the existing pure repository readers and delta implementations from hash-bound
fixed paths. It never imports or executes code from evidence files, starts a
bootstrap, modifies original evidence or constructs missing receipts.

`test_selected_security_witness.py` writes bounded **new synthetic test files**
into ignored temporary storage and exercises those actual readers and pure delta
functions. These generated test files are not original execution evidence and are
never labelled integration PASS. Tests also deny process/network creation while
replay runs.

The before/after producer, protected-data control, managed-Auth row/cascade audit
and actual producer termination remain closed. Calling `before_security`,
`after_security` or `security_closeout` on this component raises an explicit
`WitnessBlocked`. It must not be passed off as the complete `Matrix` gate.

## Reusable current functions and exact limits

All paths below are under `_offline/`.

| Need | Existing implementation | Concrete disposition |
| --- | --- | --- |
| Safe original disk bytes | `phase6e11/endchain_v1/admission_budget_bootstrap_prefix.py:_raw`, `Originals.read/finish` | Reuse `_raw` for bounded path-contained reads with symlink/junction checks. Add the selected run/source/index binding without altering the existing file. |
| Exact reference inventory and JSON | `phase6e11/endchain_v1/quota_candidate_v1/runtime_exported_terminal.py:Originals`, `decode`, `canonical` | **Used now** for raw SHA256/size, exact inventory, duplicate path aliases, duplicate JSON keys/nonfinite rejection and type-sensitive value matching. This verifies bytes, not authority of their producer. |
| Numeric native query attribution | `phase6e11/endchain_v1/integral_io.py:QueryIO`, `delta`, `check_plan` | **`delta` used now** on retained `SNAPSHOT`-shape originals and a separately bound intent. No `QueryIO.start/bind/sample/checkpoint/close` call and no EXPLAIN. Actual registration of SQL-template hashes to query IDs remains an admitted-producer dependency. |
| Managed Auth numeric activity | `phase6e11/endchain_v1/auth_protocol.py:difference`; `quota_candidate_v1/runtime_auth_failure_witness.py:statistics`, `managed_difference`, `Witnesses.record` | **`difference` used now** after strict typed input validation. Top-level GoTrue-role counts are separate from native commands. This does not establish row writes, nested SQL, full WAL or global cost bounds. |
| Scoped before/after application audit | `phase6e_server_v1/registration_proof.py:MeasuredRegistration`; `selected_integration_backend.py:LocalBackend.snapshot/prepare/measure`; `selected_security.py:Matrix.sample/audit_since/validate` | Existing actual paths available; the new matrix uses own workspace rows and application audit. Its external managed-Auth/protected-data witnesses are not fabricated from those same application samples. |
| Protected data | `phase6e11/endchain_v1/integral_stream.py:run/frame`; `fixture_control_ownership.py:validate_ownership/row_multiset`; local `database_tests.py` control-state comparison | Historical stream predicates, run bindings, table inventory and negative-control schema differ from the selected local app. Do not copy the full fingerprint loop or treat one unchanged control as all protected data. The selected scoped control adapter and admitted inventory remain missing. |
| Auth cascade/delete | `phase6e11/auth_metadata_v1/auth_contract.py:Contract.validate`; `endchain_v1/safety_auth_native.py:validate_deletes/validate_snapshot`; `auth_metadata_v1/audit.py:events/validate` | Existing strict audit validators can be reused only with their original declared lifecycle/keys. The old contract expects issue→verify→refresh→logout and two refresh-token deletes; the new matrix uses pre-issued dedicated sessions and local-scope logout. Do not reset the old validator's step or invent missing issuance receipts. Exact selected observer/keys, logout effects and original intent are still required. |
| Native producer stop | `phase6e11/endchain_v1/fixture_db_terminality.py:TrackedRuntime.clear/terminal/physical_zero` | `clear` alone is not DB terminality. This factory is single-threaded, old-environment-bound and only covers handles it issued; it cannot prove the two concurrent CAS producers. Its counters/independent absence checks are a source for the separately admitted concurrent factory adapter, not an already satisfied gate. |
| Original final closeout | `quota_candidate_v1/runtime_exported_terminal.py:verify_exported_terminal`; `fixture_parent_closure.py:Evidence/reference`; `admission_journal.py:verify` | Original-ref replay exists for its older run/case contract. The selected run still needs current worker exit, stop barrier, connection/HTTP absence, exact cleanup and source-bound same-run original receipts. `OriginalReplay.finish` only rechecks disk/source bytes; it does not assert any process stopped. |
| Connection/Auth bootstrap | `native_runtime.py:NativeRuntime.disposable`; `registration_transport.py:VerifiedAuth.disposable/Candidate.disposable`; `ci_auth.environment` | Existing loopback/public-repository/old polling assumptions do not establish Main's admitted internal-network route. None is called or widened by this change. |

## Exact consumption contract

The caller supplies an externally checked reference `{path, sha256, bytes}` to
an **original** index, expected source hashes and the selected run/source binding.
The index has format `selected-local-witness-index-v1`, `run_id`,
`source_sha256`, `environment=local_synthetic`, and `records`. Every record names
its original path/SHA256/byte size, kind, case and phase. A wrapper/index cannot
repair absent producer evidence; its provenance remains part of outer admission.

The reader bounds the inventory to 128 records, each at most 1,400,000 bytes and
at most 16,000,000 bytes in total. It rejects traversal, path aliases, links,
unknown types and changed originals. Every successful replay re-reads the index,
all records and source hashes. It writes nothing.

- `verify_original(receipt)` resolves the registered original by its exact
  `reference_sha256` and compares its JSON to the receipt excluding that added
  reference field. `false` and `0` cannot compare equal. This is original-content
  equality only; even an authentic `{complete:true}` file is not proof of a gate.
- `native_io(case, before, after, intent)` consumes original `native_io` samples
  in the existing **`integral_io.SNAPSHOT`** format. The original intent has
  `expected`, `readonly`, and SQL-hash `bindings` keyed by query ID. It uses
  existing `delta` and additionally rejects missing/regressed counters outside
  the registered IDs. Statistics resets, spill, read-query WAL, unexpected counts
  and elevated recorded health fail closed. Background temp bytes stay separate.
  `ALL_STATS` has additional fields and is not silently projected into this
  contract; an unsupported shape stays blocked.
- `managed_auth_io(case, before, after)` consumes original `auth_protocol.STATS`
  records, enforces typed zero/numeric counters and runs existing `difference`.
  It reports observed top-level counts/WAL only, not a row/cascade validation.
- Both replay methods return `OBSERVATIONS_ONLY`, `READY=false`, zero additional
  SQL and explicit false full-coverage/producer-authority fields. Unknown work is
  not replaced by zero. No numeric replay expands the authorized SQL budget.

## Next smallest composition step

Main can use this reader inside the independently admitted gate to verify actual
immutable before/after receipts and their numeric originals. Add the two new files
and four explicitly listed pure dependencies to the final source manifest. Bind
the original index reference in the same run's producer manifest. This is the
concrete completed readback connection; no database run is needed to exercise it.

Before a real selected security phase, separately implement/prove the current
native factory and Auth producer route, scoped Auth observer (including cascade
deletes), protected-control coverage and concurrent producer closeout. Preserve
every old UNKNOWN/incomplete claim. Do not promote the standalone replay or the
securitymatrix's testdoubles into complete local/hosted admission.

Recorded local verification: 19/19 adapter controls PASS; the combined final run
passes 85/85 (49 securitymatrix, these 19 replay controls, 17 protocol controls).
The immutable log/receipt and exact final source hashes are in the ignored
`supabase/.temp/selected-security-agent4-20261202/` directory. This is offline
test execution, not a component/PG17/Auth attempt or an integration PASS.
