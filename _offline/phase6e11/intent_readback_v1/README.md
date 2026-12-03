# Offline intent-readback follow-up

This is an uninstalled adapter, not a workflow or execution permission.
The consumed four-role candidate remains unchanged. The original cause of
run 47179389002 is UNKNOWN; only the missing failure-phase capture is proven.

`intent_readback.read_intent(root, admission, closed)` wraps the existing exact
identity/source/archive checks and adds closed, create-only failure recording.
A future caller must bind the exact modules, enforce one execution, suppress raw
tracebacks and persist the failure receipt even when measurement is skipped.
There is no top-level runner, credential lookup, automatic retry or admission
override. The unit tests use explicit local doubles, not network or PG/Auth.

Run locally: `python -B -m unittest -v test_intent_readback` from this directory.
See `docs/SELECTED_FOUR_ROLE_PROBE_RESULT_20261203.md` for limits and actual evidence.
