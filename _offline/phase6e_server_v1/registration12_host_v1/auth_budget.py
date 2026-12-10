"""Explicit consumer Auth cost model. Not a complete execution/SQL/WAL budget.

Source review: server login issues a token, verifies it and reads one workspace;
the consumer additionally verifies a successful member login. Denied trainer/
outsider login is followed by a separate direct authorize_action check.
"""
import copy
import hashlib
import pathlib

PHASES = (
    ('fixture', ()), ('http_start', ()),
    ('login_b', ('token', 'user', 'user', 'user')),
    ('read_original', ('user',)), ('register', ('user', 'user')),
    ('read_registered', ('user',)), ('logout_b', ('logout',)),
    ('logged_out_denial', ()),
    ('relogin_b', ('token', 'user', 'user', 'user')),
    ('read_relogin', ('user',)), ('same_id_replay', ('user', 'user')),
    ('read_replay', ('user',)),
    ('trainer_denial', ('token', 'user', 'user', 'user')),
    ('outsider_denial', ('token', 'user', 'user', 'user')),
    ('rollback_after_receipt', ('user', 'user')),
    ('read_rollback', ('user',)), ('logout_final', ('logout',)),
)
UNKNOWN = ('bootstrap', 'endpoint_verification', 'admission_witnesses',
           'auth_after_witnesses', 'workspace_cleanup', 'parent_auth_cleanup',
           'internal_auth_sql', 'native_startup_shutdown', 'complete_wal')
SOURCES = ('store.py', 'server.py', 'registration_store.py',
           'protocol.py', 'registration_proof.py',
           'registration12_consumer_v1/consumer.py', 'release_matrix.py',
           'registration12_host_v1/auth_budget.py',
           'registration12_host_v1/auth_transport.py',
           'registration12_host_v1/http_lifecycle.py',
           'registration12_host_v1/scoped_sample.py',
           'registration12_host_v1/loopback_binding.py')


def build(root):
    root = pathlib.Path(root).resolve()
    sources = {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in SOURCES}
    phases = [{'phase': phase, 'operations': list(ops), 'explicit_requests': len(ops)}
              for phase, ops in PHASES]
    # Every stopped prefix keeps dispatched/unconfirmed requests charged.
    prefixes = []
    charged = 0
    for phase, ops in PHASES:
        for ordinal, operation in enumerate(ops, 1):
            charged += 1
            prefixes.append({'phase': phase, 'operation': operation, 'ordinal_in_phase': ordinal,
                             'charged_consumer_requests': charged,
                             'cleanup_reserve': None, 'full_bound': None,
                             'admitted': False})
    return {'schema': 'registration12-consumer-auth-budget-v1',
            'classification': 'SOURCE_DERIVED_PARTIAL_COST', 'sources': sources,
            'phases': phases, 'normal_explicit_consumer_requests': charged,
            'failure_prefixes': prefixes, 'unbounded': {name: None for name in UNKNOWN},
            'source_path_SQL_only': {'registration_reads': {'count': 10, 'commands_each': 8},
                'first_write': 12, 'exact_replay': 8, 'injected_after_receipt_rollback': 11,
                'independent_samples': {'count': 11, 'commands_each': 4},
                'explicit_partial_total': 155,
                'basis': 'existing source executed against fake connection; no internal SQL or cleanup bound'},
            'full_bound': None, 'READY': False, 'execution_authorized': False,
            'previous_probe_21_requests_not_reused': True}


def limits():
    return copy.deepcopy(dict(PHASES))
