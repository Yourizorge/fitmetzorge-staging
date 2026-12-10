"""Pure, incomplete registration12-B command register; never execution authority.

No provider imports, discovery, credentials, subprocesses or default transports.
build() reads pinned local sources and reuses their original pure cost functions.
CommandLedger is an in-memory DI/accounting primitive, NOT a durable meter or an
admission receipt. Missing provider bounds cannot be supplied by boolean flags.
"""
import ast
import copy
import hashlib
import json
import pathlib
import threading
import types
import uuid


class RegisterBlocked(RuntimeError):
    """Fixed metadata-only error codes."""


# These pins protect the source-derived path counts, not a future execution.
PINNED = {
    'selected_auth_bootstrap.py': 'f0e240b8e10bb3cadbc48431fc9cece01cc8aed4d60184ec0369a6c66c4a298e',
    'selected_auth_metadata.py': 'bd3ae8d804e944a69cb02cf5281524776c46cedd5e58cc2b8a589e9ef2677ec1',
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'registration_store.py': '254c3de235907877ba91b5f32132c4e532183a198e463b2e1562a991d156021e',
    'store.py': 'ae9c3ca9ee0545f2f14bf3642cf6a605088d18002de08417cd683d06184978c7',
    'server.py': '322573f0b0ab24a07bceb7a3a21b2f702f9adb8054ffd1e4c866388dd7ff954f',
    'registration_proof.py': '24b4fde0f40a4c6884d163efad32ceb613e5cd22d794bffc10f0810a75d9f702',
    'release_matrix.py': 'b36619bb91cc75ab4e8d45c130b9d046e7838b79ab38dbe95ee0ca934c43c11e',
    'registration12_consumer_v1/consumer.py': '7a987acb2e87736f48fd414bb7468ae38d7a6886ca863142193e1d6aaa7604b5',
    'registration12_cleanup_v1/guard.py': 'cd16291558a72e6b4808a90a594451b607e3243bd4109ee26a6467989a9f5cec',
    'registration12_host_v1/auth_budget.py': 'f43b069fbaaaa8da16a79d96b83de5c139938e6513c58df7e7ccd50ed02c9285',
    'registration12_host_v1/auth_transport.py': 'e3ecffd2d4d10fa3ff50f09e444227664d01a728d349bccc0ae64b1f159952c7',
    'registration12_host_v1/http_lifecycle.py': '2eb248fc0829e286cd29ba8371dfe5a9c1aafab635b1fec9a27fe8f8a7642a30',
    'registration12_host_v1/scoped_sample.py': '69db9def79e18598e6a86724c9d986805ec776fa00a5a47049c7eda968fc3807',
    'registration12_host_v1/loopback_binding.py': 'd42ecc09fa11b9ed1f80a7760f51ebd75ccf50a71c8015a35f13181afc5f46ed',
    'registration12_host_v1/composition.py': '8c8d4e26e9bcd0a8be33b61504644c8630ad776562108f1966d86c0d3b740c87',
}

# Component transactions in phase order. Auth and SQL are separate projections;
# this is deliberately not a fabricated merged order of HTTP and SQL events.
SQL_PATHS = {
    'fixture': ('sample',), 'http_start': (),
    'login_b': ('read',), 'read_original': ('read',),
    'register': ('sample', 'read', 'first_write', 'sample'),
    'read_registered': ('read',), 'logout_b': (), 'logged_out_denial': (),
    'relogin_b': ('read',), 'read_relogin': ('read',),
    'same_id_replay': ('sample', 'read', 'replay', 'sample'),
    'read_replay': ('read',), 'trainer_denial': ('sample', 'sample'),
    'outsider_denial': ('sample', 'sample'),
    'rollback_after_receipt': ('sample', 'read', 'rollback', 'sample'),
    'read_rollback': ('read',), 'logout_final': (),
}
# (normal path, conservative explicit dispatch capacity for this block only).
# transaction() attempts one ROLLBACK even after an uncertain BEGIN/COMMIT.
# The planned after_receipt rollback and sampler already include that ROLLBACK.
SQL_COSTS = {'read': (8, 9), 'first_write': (12, 13), 'replay': (8, 9),
             'rollback': (11, 11), 'sample': (4, 4)}

# Required provider scopes with no admitted implementation/bound in these files.
# Unit names prevent Docker, callbacks, HTTP, SQL, bytes and seconds being added.
GAPS = (
    ('setup', 'stack_start', 'docker_command', 'Owned stack launcher, engine/network isolation and start failure paths'),
    ('setup', 'clean47_dry_run', 'explicit_sql', 'Exact clean47 and empty local dry-run command manifest'),
    ('setup', 'fixture_seed', 'explicit_sql', 'Exact owned subjects/workspace/revision seed and original audit pairs'),
    ('setup', 'observer_install', 'explicit_sql', 'Bound original Auth/protected-state/IO observers and removal scope'),
    ('setup', 'endpoint_verification', 'auth_http', 'Actual LocalAuth loopback identity/health; metadata inspection is insufficient'),
    ('setup', 'native_tls_route', 'native_operation', 'Owned PG loopback certificate/CA verify-full and route witness'),
    ('admission', 'original_evidence', 'explicit_sql', 'Original gate receipts, identity and source verification providers'),
    ('each_measured_phase', 'auth_witness', 'explicit_sql', 'Consumer auth_before/auth_after, including workspace cleanup'),
    ('each_measured_phase', 'protected_io_witness', 'explicit_sql', 'Consumer io_before/io_after with controls and complete WAL'),
    ('each_measured_phase', 'terminal_witness', 'native_operation', 'Independent server-terminal witness, not driver.close return'),
    ('stop', 'stop_producers', 'native_operation', 'Owned HTTP AND native producers stopped, including pre-context failure'),
    ('cleanup', 'workspace_subject_cleanup', 'explicit_sql', 'Exact owned FK dependencies, original pairs and preserved audit'),
    ('cleanup', 'guard_witness', 'explicit_sql', 'Guard close and each attempted role: fresh dependency absence and verifier'),
    ('cleanup', 'observer_remove', 'explicit_sql', 'Exact owned observer/control removal or restoration and after proof'),
    ('cleanup', 'stack_stop', 'docker_command', 'Native stack shutdown and verified absence, not optimistic removal'),
    ('all', 'native_connect_close', 'native_operation', 'Connection setup/terminal costs including failures'),
    ('all', 'durable_evidence', 'evidence_io', 'Immutable original writer/readback and failure persistence'),
    ('all', 'shared_command_meter', 'evidence_io', 'One durable run ledger and observer adapters; no nested batch/dispatch double counting or per-object reset'),
    ('all', 'internal_sql', 'server_internal_sql', 'Auth internals, triggers/audit and all other implicit server statements'),
    ('all', 'wal', 'wal_bytes', 'Complete independently scoped WAL/IO, not a partial sample or zero'),
    ('all', 'work_deadline', 'seconds', 'Complete ordinary execution deadline'),
    ('stop_cleanup', 'safety_deadline', 'seconds', 'Independent stop/cleanup deadline and reservation'),
)


def _sha(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     allow_nan=False).encode()).hexdigest()


def _original(path, function, constants, **namespace):
    """Compile ONLY a pinned pure register function and literal constants.

    Avoid importing the bootstrap/provider namespace or touching sys.modules.
    No bootstrap constructor, module import statement or provider can execute.
    """
    tree = ast.parse(path.read_text(encoding='utf-8'), filename=str(path))
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name = node.targets[0].id
            if name in constants:
                value = node.value
                if name == 'SQL':
                    value = value.args[0]  # pinned frozenset of literal stage names
                namespace[name] = ast.literal_eval(value)
    nodes = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == function]
    if len(nodes) != 1 or not set(constants) <= namespace.keys():
        raise RegisterBlocked('register_source_shape')
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(path), 'exec'), namespace)
    return namespace[function]


def _row(slot, phase, scope, unit, normal, capacity, *, safety=False):
    return {'slot': slot, 'phase': phase, 'scope': scope, 'unit': unit,
            'normal': normal, 'explicit_capacity': capacity, 'safety': safety,
            'full_bound': None, 'stop_reserve': None, 'cleanup_reserve': None}


def build(root):
    """root = phase6e_server_v1. Local reads only; drift fails before derivation."""
    root = pathlib.Path(root).resolve()
    sources = {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in PINNED}
    if sources != PINNED:
        raise RegisterBlocked('register_source_changed')
    bootstrap = _original(root / 'selected_auth_bootstrap.py', 'register',
        ('ROLES', 'START', 'CLOSE', 'SQL', 'UNKNOWN'), Path=pathlib.Path, hashlib=hashlib,
        __file__=str(root / 'selected_auth_bootstrap.py'),
        M=types.SimpleNamespace(__file__=str(root / 'selected_auth_metadata.py')))()
    consumer = _original(root / 'registration12_host_v1/auth_budget.py', 'build',
        ('PHASES', 'SOURCES', 'UNKNOWN'), pathlib=pathlib, hashlib=hashlib)(root)
    if tuple(p['phase'] for p in consumer['phases']) != tuple(SQL_PATHS):
        raise RegisterBlocked('register_phase_drift')
    rows = []
    for item in bootstrap['rows']:
        cleanup = item['phase'] == 'cleanup'
        rows.append(_row('bootstrap.' + item['slot'],
            'parent_auth_cleanup' if cleanup else 'bootstrap', 'bootstrap',
            'explicit_sql' if item['domain'] == 'sql' else 'auth_http',
            item['success_commands'], item['commands_reserved'], safety=cleanup))
    # Keep the presentation in lifecycle order; cleanup remains reserved from entry.
    cleanup_rows = [r for r in rows if r['safety']]
    rows = [r for r in rows if not r['safety']]
    for item in consumer['phases']:
        phase = item['phase']
        for index, operation in enumerate(item['operations'], 1):
            rows.append(_row(f'consumer.{phase}.auth.{index}.{operation}', phase,
                             'consumer', 'auth_http', 1, 1))
        for index, block in enumerate(SQL_PATHS[phase], 1):
            normal, capacity = SQL_COSTS[block]
            rows.append(_row(f'consumer.{phase}.sql.{index}.{block}', phase,
                'sample' if block == 'sample' else 'application', 'explicit_sql', normal, capacity))
    rows += cleanup_rows
    totals = {}
    for scope in ('bootstrap', 'consumer', 'application', 'sample'):
        for unit in ('auth_http', 'explicit_sql'):
            matched = [r for r in rows if (r['scope'], r['unit']) == (scope, unit)]
            if matched:
                totals[scope + ':' + unit] = {
                    'normal': sum(r['normal'] for r in matched),
                    'explicit_capacity': sum(r['explicit_capacity'] for r in matched)}
    gaps = [{'phase': phase, 'scope': scope, 'unit': unit, 'missing': missing,
             'normal': None, 'full_bound': None, 'stop_reserve': None, 'cleanup_reserve': None}
            for phase, scope, unit, missing in GAPS]
    # Projection prefixes are capacity envelopes, not a claim of merged dispatch order.
    prefixes = []
    for row in rows:
        for charged in range(1, row['explicit_capacity'] + 1):
            prefixes.append({'slot': row['slot'], 'scope': row['scope'], 'unit': row['unit'],
                'charged_in_slot': charged, 'outcome': 'UNKNOWN',
                'stop_reserve': None, 'cleanup_reserve': None, 'admitted': False})
    report = {'schema': 'registration12-execution-register-v1',
        'classification': 'SOURCE_DERIVED_PARTIAL_COST', 'sources': sources,
        'register_source_sha256': hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(),
        'rows': rows, 'totals_by_scope_unit': totals, 'unbounded': gaps,
        'failure_prefixes': prefixes, 'bootstrap_register': bootstrap,
        'consumer_auth_register': consumer,
        'phase_callbacks': {
            'measured_normal_phases': 17, 'measured_workspace_cleanup_phases': 1,
            'per_measured_phase': ['auth_before', 'io_before', 'auth_after', 'io_after', 'protocol_terminal'],
            'guard_normal_checks': ['close', 'role:a', 'role:b', 'role:trainer', 'role:outsider'],
            'callback_costs': None,
            'failure_rule': 'After providers attempted only for captured before proofs; stop independent; no fabricated pair'},
        'full_bound': None, 'stop_reserve': None, 'cleanup_reserve': None,
        'complete_budget': False, 'READY': False, 'execution_authorized': False,
        'prior_probe_limits_reused': False,
        'semantics': 'Precharge unknown dispatch; never refund; preserve independent cleanup reservation. No execution or durability proof.'}
    report['register_sha256'] = _sha(report)
    return report


def require_admission(register):
    """Fail closed. No supplied flags, old cap or invented bound can admit v1.

    A future complete composition needs reviewed providers and a new source-bound
    register implementation, not editing this returned dictionary to READY=true.
    """
    _validate(register)
    raise RegisterBlocked('execution_register_incomplete')


def _validate(register):
    if type(register) is not dict:
        raise RegisterBlocked('register_shape')
    body = {k: v for k, v in register.items() if k != 'register_sha256'}
    if (register.get('schema') != 'registration12-execution-register-v1' or
            register.get('sources') != PINNED or register.get('register_sha256') != _sha(body) or
            register.get('complete_budget') is not False or register.get('full_bound') is not None):
        raise RegisterBlocked('register_binding')
    # A caller can recalculate a hash. Compare against independently rebuilt,
    # locally pinned costs as well, including cleanup classification and scopes.
    canonical = build(pathlib.Path(__file__).resolve().parents[1])
    if register != canonical:
        raise RegisterBlocked('register_not_canonical')


class CommandLedger:
    """Single shared, in-memory projection ledger for DI; never a provider gate.

    before() precedes a dispatch or batch reservation. finish() may record fewer
    actual dispatches, including zero, but never releases the original charge.
    Unknown/partial failure stops new ordinary work. Cleanup is independently
    charged against its own initial capacity, never credited against work.
    It does not assert phase order, proof/ownership, native terminal or cleanup
    permission; the original consumer and parent guard retain those duties.
    """
    def __init__(self, register, *, run_id):
        _validate(register)
        try:
            valid = type(run_id) is str and str(uuid.UUID(run_id)) == run_id
        except (ValueError, TypeError, AttributeError):
            valid = False
        if not valid:
            raise RegisterBlocked('ledger_run_binding')
        self._rows = {r['slot']: copy.deepcopy(r) for r in register['rows']}
        self._binding = {'run_id': run_id, 'register_sha256': register['register_sha256']}
        self._used = {slot: 0 for slot in self._rows}
        self._events = []
        self._pending = None
        self._stopped = False
        self._lock = threading.Lock()

    def before(self, slot, *, scope, unit, count=1):
        with self._lock:
            row = self._rows.get(slot)
            if (row is None or row['scope'] != scope or row['unit'] != unit or
                    type(count) is not int or count < 1 or self._pending is not None or
                    (self._stopped and not row['safety']) or
                    self._used[slot] + count > row['explicit_capacity']):
                self._stopped = True
                raise RegisterBlocked('ledger_dispatch_boundary')
            self._used[slot] += count
            number = len(self._events) + 1
            self._events.append({'number': number, 'slot': slot, 'scope': scope, 'unit': unit,
                'charged': count, 'actual': None, 'outcome': 'UNKNOWN', 'safety': row['safety']})
            self._pending = number
            return number

    def finish(self, number, *, outcome, actual=None):
        with self._lock:
            if (type(number) is not int or number != self._pending or
                    outcome not in ('RETURNED', 'UNKNOWN', 'NOT_DISPATCHED', 'PARTIAL') or
                    (actual is not None and (type(actual) is not int or actual < 0))):
                self._stopped = True
                raise RegisterBlocked('ledger_result_binding')
            event = self._events[number - 1]
            if actual is not None and actual > event['charged']:
                # Preserve observed overrun rather than silently clipping it.
                self._used[event['slot']] += actual - event['charged']
                event.update(charged=actual, actual=actual, outcome='OVERRUN')
                self._pending = None
                self._stopped = True
                raise RegisterBlocked('ledger_unreserved_dispatch')
            if outcome == 'RETURNED' and actual not in (None, event['charged']):
                self._stopped = True
                raise RegisterBlocked('ledger_result_count')
            if outcome == 'NOT_DISPATCHED' and actual not in (None, 0):
                self._stopped = True
                raise RegisterBlocked('ledger_result_count')
            event.update(outcome=outcome, actual=actual)
            self._pending = None
            if outcome != 'RETURNED':
                self._stopped = True

    def stop(self):
        with self._lock:
            self._stopped = True
            # Unknown in-flight work stays charged; safety may still be observed.
            self._pending = None

    def snapshot(self):
        with self._lock:
            totals = {}
            for slot, used in self._used.items():
                row = self._rows[slot]
                key = row['scope'] + ':' + row['unit']
                totals[key] = totals.get(key, 0) + used
            return {'binding': dict(self._binding), 'charged_by_scope_unit': totals,
                'remaining_explicit_cleanup': {
                    unit: sum(max(0, r['explicit_capacity'] - self._used[s])
                        for s, r in self._rows.items() if r['safety'] and r['unit'] == unit)
                    for unit in ('auth_http', 'explicit_sql')},
                'stopped': self._stopped, 'pending': self._pending,
                'events': copy.deepcopy(self._events), 'full_cleanup_reserve': None,
                'execution_authorized': False, 'durable': False, 'cleanup_proven': False}
