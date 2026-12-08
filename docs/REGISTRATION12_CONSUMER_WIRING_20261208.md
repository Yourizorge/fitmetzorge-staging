# Registration12-B consumer: offline wiring, 8 December 2026

**OFFLINE, UNMOUNTED PREPARATION ONLY. Host mounting and fixture provisioning are
BLOCKED until an unconditional parent cleanup guard exists, is source-bound and
has verified failure-path tests covering pre-export failures. No live host
orchestration is delivered or claimed. The frozen bootstrap remains unchanged.**

This delivery adds only `registration12_consumer_v1/consumer.py`, its offline
`test_consumer.py`, and this document. It changes no existing Auth, store, server,
security witness, frozen domain, runtime asset or application source. No network,
Auth, PG, container, browser, remote execution, credential discovery or commit was
performed by the module worker. Main owns the separate documentation/integration commit and any future separately authorized execution.

The host clock gap reported by Main supplies no test or execution evidence. The
results below were actually observed after resuming; no PASS is inferred for the
gap. The earlier four-role probe `48056416150` remains the separately reported
`OBSERVATIONS_ONLY` result, not an app run or consumer admission.

## Delivered behavior

The prepared `Consumer(...).run(bootstrap, base)` defines a fixed named profile,
not a prefix of the 205-step runner. Only its synthetic DI path has been exercised.
The future input contract takes an already-live, caller-owned bootstrap; no safe
host orchestration is currently available. The consumer never starts/closes that
bootstrap or creates/seeds a workspace.

1. Validate source/profile/fixture binding and all ten original admission gates;
   call the existing `Bootstrap.context(base, verify_route=...)` in its live lifetime.
2. Construct existing `RegistrationStore(dsn, auth, {workspace: b_uuid}, enabled=True,
   journey=False, observer=..., lifecycle_observer=...)` and existing
   `server.Application(store, [workspace], enabled=True, release_slice='registration12')`.
3. Check the existing `registration_initial/no_trainer` fixture against the original
   state and independent pristine workspace metadata. No seed operation exists here.
4. Start the caller-provided loopback HTTP adapter; use existing
   `release_matrix.Client.call('login'/'today'/'action'/'logout', ...)`.
5. Login B, independently verify its newly issued session, read the original,
   prepare existing `data_for('draft', view)`, and send `register12`.
   Existing `domain('registration_transition', ...)` supplies expected state;
   independent readback must exactly match `domain('registration_view', ...)`,
   actor, workspace, version, capabilities and original snapshot/history.
6. Logout, require the logged-out read to return `login_required`, login with a distinct B session,
   and read back again. Replay the exact original request ID, payload and version
   zero; require idempotent version one and unchanged independent metadata.
7. Trainer and outsider must fail HTTP login with `workspace_denied`; their original
   live bootstrap tokens must also fail `Application.authorize_action` for this
   workspace. These are authorization checks, **not an independent RLS proof**.
8. Use existing `data_for('corrected_draft', view)` and privately call
   `Application.authorize_action` then `RegistrationStore.execute(...,
   fault='after_receipt')`. Only `Denied('injected_failure')` is expected; independent
   metadata and readback must remain unchanged. No fault is exposed over HTTP.
9. Logout, stop owned app producers, verify quiescence, then delete only the
   explicitly owned workspace through the injected cleanup provider, retaining audit.
   Parent Auth cleanup remains blocked unless separately authorized original cleanup
   evidence also proves exact-owned subjects and all Auth FK dependencies absent.

The profile has 17 normal named steps and two cleanup suffix steps. A failed
prefix stops immediately; it does not skip a failed measurement and continue.
Every HTTP write still passes the existing Application authorization read and
the existing Store transaction. No `start12`, `finish12`, plan/outbox action,
ComposedStore or full_day21 path is introduced.

Existing `release_matrix.Client` clears its cookie when processing logout, so the
logged-out read above does **not** replay a captured old cookie. Explicit stale-cookie
replay remains future coverage; Client and the frozen server are unchanged.

## Integration API and ownership

The module imports **only stdlib**. No app/runtime/provider import, main entry,
default transport, credential lookup, listener, SQL dispatcher or auto-bootstrap
is installed. The host supplies these exact existing objects explicitly:

| `runtime` key | Existing source/object |
| --- | --- |
| `LocalAuth` | `store.LocalAuth` (the live object is supplied by `base`) |
| `RegistrationStore` | `registration_store.RegistrationStore` |
| `Application` | `server.Application` |
| `Denied` | `store.Denied` |
| `validate_context` | `selected_context_adapter.validate_context` |
| `domain` | `store.domain` |
| `data_for` | `selected_integration_backend.data_for` |
| `Client` | `release_matrix.Client` |

Constructor keywords are `binding, sources, fixture, runtime, witnesses,
verify_route, open_http, clock, mode`. `mode='offline_di'` is for doubles; even a
completed result has `READY=False`, `admission=False`, `pg_rls_proven_here=False`.
`mode='live'` is not authorization and supplies no missing provider; it still
returns only `OBSERVATIONS_ONLY`, leaving independent acceptance to Main.

There is deliberately **no host invocation recipe**. The previously illustrated
managed-bootstrap flow was unsafe before context export and is withdrawn.
Existing `Bootstrap.close` checks its callback only when `_exported_context` is
true. A consumer callback cannot protect earlier failures. Host mounting and any
app fixture/subject provisioning must remain blocked until an independently
reviewed, unconditional parent cleanup guard exists and is tested for those paths.
Neither a successful DI run nor an `auth_cleanup` field set by a fake provider
implements that guard. This delivery does not change or wrap the frozen bootstrap.

`base` remains exactly `dsn/admin/auth/playwright`, with the real `protocol.Session`
and `LocalAuth` required by `Bootstrap.context`. `verify_route(binding, auth)` must
independently prove that the exact supported loopback endpoint reaches the same
admitted stack. The completed owned TLS probe **does not prove this bridge**.
`context_route_unproven` must remain closed; no URL alias, transport override,
manufactured context or reused cleaned-up probe credentials can fill it.

`open_http(app)` must register ownership **before** calling existing
`server.serve(app, 0)` or starting its worker, then return the exact
`http://127.0.0.1:port`. Its paired `stop_producers` must stop/drain partial starts,
threads and native handles even after an error. This host provider is deliberately
not supplied, and was not run. Client calls, redirects, process/runtime dependencies
and loopback topology must remain within the separately approved source/budget scope.

`fixture` contains exactly `workspace, fixture_run, member_id, owner_id, trainer_id,
route, state_text, state_sha, version, expires_at`. It must be an original registered
synthetic B fixture: matching run, B member/owner, no trainer, version zero, valid
expiry, and original `no_trainer` state. Domain fixture subject/session identifiers
are historical domain IDs; they are not substituted for Auth subject/session IDs.

The consumer retains no credential copies after its run, clears only its stopped
Application cookie cache, and does not take over parent Auth deletion. Application
logins (including denied trainer/outsider app logins) create additional Auth sessions.
They must be registered by the external Auth witness. Parent bootstrap cleanup
already uses global logout on its own confirmed token and checks actor-session
absence before exact-owned deletion. That Auth cleanup cannot be allowed while
application FK dependencies remain. No unknown create/session is adopted, no
uncertain request is retried, and the parent quiesce callback remains mandatory.

## Required provider contracts: missing is closed

`binding` is exactly `run_id, source_commit, source_sha256, register_sha256`.
`source_sha256 = sha(sources)` and `register_sha256 = sha(profile())`, using this
module's canonical JSON hash. The source map is supplied, not discovered.
`verify_sources(binding, sources, runtime)` must independently bind the **complete**
loaded code/provider/transitive domain/runtime closure and actual injected function
identities. The consumer checks it before admission and each measured step. A
synthetic map, hash alone, fake verifier, historical receipt or test double is not
an admitted closure. Include this new consumer, existing runtime sources above,
bootstrap/metadata/protocol, domain worker and all frozen transitives, plus the
concrete HTTP, witness, cleanup, recorder and cost providers.

All proof envelopes require `binding={...binding, step, workspace}`, `complete=True`,
and `reference` containing an original reference SHA256. `verify_original(name,
receipt)` must verify both original bytes and the named semantics. It must not be
an unconditional true adapter. Failure/interruption remains fail-closed.

| Provider | Required behavior/result |
| --- | --- |
| `admit(binding, profile, sources, mode=...)` | Exact map of `execution_authorization`, `clean47`, `empty_local_dry_run`, `private_evidence`, `bootstrap_auth_route`, `internal_sql_budget`, `io_wal`, `scoped_auth_witness`, `auth_cleanup`, `protected_control`; envelopes bound to step `admission`. Budget additionally requires `complete_budget=True`. Verify genuinely preceding authorization/capability evidence, not future outcomes. |
| `identity(ctx, binding)` | Exact same-stack/run/actor/session identity; no provisioning. Preserve its own observed/budgeted external operations. |
| `auth_before(step)` / `auth_after(step, before)` | Original per-step Auth request/session/writeset pair, including newly issued and denied-login sessions; after requires integer `unexpected_writes=0`. |
| `io_before()` / `io_after(reference)` | Original protected control hash, complete independent IO/WAL before/after; after requires same `control_sha`, `wal_complete=True`, integer `own_temp_writes=0` and `writes_outside_allowlist=0`. These zeros are checked outcomes, never cost defaults. |
| `protocol_terminal(sql_events)` | Stronger original envelope with `server_terminal=True`, integer `unknown_dispatches=0`, independently bound lifecycle inventory and terminality. Driver-pair validator output/boolean alone is rejected. |
| `native_sql_observer(event)` / `native_lifecycle_observer(event)` | Existing protocol observer signatures; immutable persistence and native cost precharge. Preserve source/step/session binding without logging parameters. External/admin/Auth observations require their own recording; app observer events do not cover them automatically. |
| `registration_sample(workspace, request_id)` | Independent read-only original `registration_proof.PAIR_SQL`-shaped sample: exactly `state_sha, version, revisions, requests, writes`, plus envelope with exact `request_id`. Writes retain original `id/table/operation/key_sha/xid/actor_sha`. No inferred/fabricated writes. |
| `stop_producers()` | Actual owned app stop/drain; original envelope at `quiesce` with `producer_stopped=True`, `server_terminal=True`, integer `unknown_dispatches=0`. It must perform bounded release even when ordinary action gates/source/expiry fail. Its proof must include its own cost/protection/terminal coverage. |
| `cleanup_workspace(ctx, workspace, allow_fixture_delete=True)` | Exact prior ownership and measured deletion of only this fixture; keep audit originals. Parent permission additionally requires original-verified `owned_workspaces_absent=True`, `owned_subjects_absent=True`, `auth_fk_dependencies_absent=True`, `writeset_verified=True`, `after_verified=True`, `audit_preserved=True`, and `dependency_scope_sha256=sha({run_id, workspace, actors})`, where `actors` is the exact four-role map from the live context. The full Auth/IO/WAL/terminal suffix must finish before permission is set. This stronger evidence requirement grants no additional subject/account deletion authority. |

The `auth_cleanup` admission envelope additionally requires exact booleans
`unconditional_parent_cleanup_guard=True` and `guard_failure_paths_verified=True`.
These are mandatory **verified claims**, not a guard implementation or defaults.
The same source/run/profile/workspace-bound original semantic verifier must prove
the actual parent guard is unconditional, applies before fixture provisioning,
and has tested early admission/context/route failure paths as well as retained
FK dependencies, unknown outcomes and stop failures. The consumer validates this
receipt before accessing bootstrap diagnostics/context or constructing the store.
No such live proof is provided. Missing/false/malformed claims, rejected original
evidence or rebound proof block immediately; the DI fixture values have no live
authority. The future host must enforce this admission before provisioning, not
wait until calling a consumer that receives an already provisioned fixture.

Existing gate method names are retained where compatible; the stronger proof
envelopes and registration sample/owned workspace hooks require explicit host
adapters. This is not a drop-in `selected_context_adapter.Assembly`: that class
still binds its full runner and separate register. `MeasuredRegistration` is also
not silently installed around the loopback store: its sampler expects
`store.runtime.connect`, absent from ordinary `RegistrationStore`. Reuse its
original sample SQL with a separately admitted independent connection/observer.

The independent sample checks exact state hash and revision, the three expected
app audit writes in one xid with exact actor/key hashes, and +1 revision/request
counts. Replay, denial and injected rollback require byte-equivalent structured
samples. Full history/protected state and the request actor/payload binding remain
part of the source-bound semantic witness; three app rows do not establish global
RLS, Auth writes, terminality or protected data absence.

## Error, uncertainty and cleanup

The original external exception object is retained across after-sampling,
Auth/IO/terminal checks and producer stop. Secondary metadata contains phase and
exception class only. All independent after checks are attempted when their before
sample exists. An unknown commit/transport result receives no new-ID retry, no
replay, and no inferred rollback; read-only after-sampling is still attempted.

Any failed prefix prohibits fixture deletion by this consumer. It still attempts
bounded owned producer stop. **Producer stop does not permit parent Auth deletion.**
The source migration
`_offline/phase6e_server_v1/supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql`
defines `subjects.user_id -> auth.users.id` and workspace member/trainer/owner FKs
to subjects, without delete cascades. Workspace absence alone is insufficient;
subject rows or other referencing fixtures may still block Auth deletion.

Two distinct states are maintained:

- `consumer.producers_stopped(binding)` reports the independently verified app
  producer-stop marker. It can remain true on a failed prefix or failed cleanup.
  It MUST NOT be wired to the parent's destructive-cleanup callback.
- `consumer.quiesce(binding)` is the parent's destructive Auth-cleanup gate. It
  remains false until the exact owned dependency scope, original cleanup writeset,
  independent after-state and the complete Auth/IO/WAL/terminal suffix are verified.
  Retained or unproven workspace/subject/FK dependencies, wrong/missing actors,
  rejected originals, unknown terminality, and failed prefixes all keep it false.

The scope hash binds the original run, the one consumer workspace and all four
live actors. The semantic original verifier must prove ownership and absence for
the exact subject inventory and all FK references to those actors; a broad scan,
workspace-only absence, boolean assertion or another run's evidence does not
qualify. This change adds no cleanup operation, account adoption, parent action
or automatic subject deletion. A provider authorized only for workspace deletion
must leave the gate closed if exact-owned subjects remain. Retained dependencies
require a separately authorized parent reconciliation, not a promise of successful
Auth cleanup. Failed cleanup terminality cannot authorize parent deletion even if
the earlier app stop was proved. The stop marker itself is not erased.

Integration blocker confirmed by Main's relayed Herschel review: existing
`Bootstrap.close` calls its quiesce callback only after context export. An
unconditional, tested parent cleanup guard does not exist in this delivery.
Therefore host mounting and fixture/subject provisioning are **BLOCKED**, including
the earlier failure paths where this consumer has not run or exported a context.
No parent deletion permission is inferred from this module's admission checks.
This consumer does not patch the bootstrap, supply a lifecycle wrapper or add any
parent cleanup action. No failure receipt is overwritten or promoted to success.

## Still required before any actual attempt

- Source-bound original proof of an unconditional parent cleanup guard, with
  verified pre-export/early-failure coverage, enforced before mounting or fixture
  provisioning. No live host orchestration may start without it.
- Independent exact LocalAuth loopback bridge proof; currently unproven.
- Original, complete new authorization and cost/register for this exact profile,
  source closure, fixture, four roles and all newly issued sessions. The probe's
  consumed cap **21 is not reusable** and is not a consumer budget.
- Auth, protected-control, independent server-terminal, IO/WAL and immutable
  original providers with bounded error/cleanup suffixes. Existing observation-only
  readers do not produce these missing live witnesses.
- Explicit host HTTP/start/stop and owned-workspace sample/cleanup adapters,
  exact-owned subject/FK dependency cleanup originals, fixture provisioning and
  separately authorized execution. No new Auth privilege is
  required or granted by this consumer; absent provider authority stays absent.

The profile keeps unknown cost categories unknown (`None`): there is no numeric
execution allowance here. New accounting must include nested Auth calls: ordinary
one-workspace login has token grant + two `/user` checks; this consumer additionally
verifies its new login session. Each Today read adds a `/user`; authorized action
has authorization-read plus execute verification. Denials, private rollback,
logout, route verification, source/domain subprocesses, metadata observers,
connection/startup/close, internal Auth SQL, IO/WAL, stop and cleanup all need
separate original accounting. Python/HTTP counts are not total SQL costs.

## Local verification

From the product worktree:

```powershell
& 'C:/Users/Fitme/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe' -B -m unittest discover -s _offline/phase6e_server_v1/registration12_consumer_v1 -p test_consumer.py -v
```

The test module imports only this consumer and stdlib. Socket construction,
connection creation and subprocess launch are explicitly blocked throughout the
suite. No existing app/Auth/store modules are imported or executed. DI runtime,
HTTP, domain and witness doubles are marked synthetic and never claim PG/RLS or
admission evidence. Tests cover exact composition/order/replay/null-vs-zero,
source/fixture/session/actor boundaries, revoked session, readback tampering,
missing/rebound Auth/protected/terminal/WAL/original proofs, exact audit delta,
partial rollback, unknown commit, partial start, cleanup lifetime and original
exception preservation. After Main/Herschel's FK dependency finding, the old tests
allowing prefix failure to return parent quiesce true were corrected. Additional
cases reject retained/missing subject/dependency evidence, wrong four-role/run/
workspace scopes, workspace-only cleanup and rejected cleanup originals; they
also assert the parent gate stays false throughout cleanup and its after-checks.
The unknown-terminal test now separately asserts that app stop remains recorded.

Observed prior revised result: **26 tests, OK, exit 0** (unittest reported 0.509 seconds).
The earlier 22-test result (0.725 seconds) and preceding 21-test result were local
DI runs before this correction, not proof of safe parent cleanup. The revised
profile hash includes the dependency gate requirements, so old profile/source
bindings cannot authorize this version. No browser, backend, independent reviewer
approval or application regression PASS is claimed by this local test result.

Final observed local result after the logged-out-read wording/error-code correction:
**29 tests, OK, exit 0** (1.262 seconds; preceding 29-test run 0.634 seconds). This adds
admission regressions for a missing/false/malformed
unconditional guard, absent verified failure-path coverage, rejected originals and
rebound source/run/profile/workspace proofs. It tests only refusal semantics with
DI doubles; it does not fabricate or implement a real parent cleanup guard.
