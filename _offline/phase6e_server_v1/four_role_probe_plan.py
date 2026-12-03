"""Offline dispatch preparation, never execution/admission or an internal-SQL bound.

Main owns the separate candidate producer. This module imports no runtime, opens
no connection and writes no receipts. Printed registers describe required future
dispatches, NOT original evidence. Existing 205-step gates remain unchanged.
"""
import argparse
import hashlib
import json
from pathlib import Path

BASELINE = '48264a9c7621220630d8b0d525c2c06cb4b5b7c5'
# Historical review pin retained; only the separately reviewed manifest function
# changed. All other AST (including gates) and the205-step register are identical.
PRIOR_RUNNER_PIN = '476464cc77a267b4e8cfc652ae16ae0170f46ed7901604accf4d3975fd71342e'
ROLES = ('a', 'b', 'trainer', 'outsider')
PREFIX = '_offline/phase6e_server_v1/'
PINS = {
    'store.py': 'ae9c3ca9ee0545f2f14bf3642cf6a605088d18002de08417cd683d06184978c7',
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'outbox.py': 'c79ad43791d3fa852c51887275dada259be242baa0eb1b2851a53cdd4f92163d',
    'domain.cjs': '903f718fb4e381382021e4339d498867763e3ba1c12f811c2b3c42c3f68b7a0a',
    'selected_integration_runner.py': 'c25cba325ccdf0116a59eecc2fe984b1bf8bae4bc7f72fcbcd60c87596f97ca6',
    'selected_integration_backend.py': 'd616620cbd301615574e7f85dcc7ee35d3fceb3fb584ea7488821fa5d2b836b1',
    'ci_auth.py': '11fe223404f4a0e1da8388b29ee2cbd71e719f23cacc4bf91ae262173f75588f',
    'selected_auth_metadata.py': 'bd3ae8d804e944a69cb02cf5281524776c46cedd5e58cc2b8a589e9ef2677ec1',
    'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql': '51953e164c2431299bf8825d08e30fe776434a99c8766a9e1faeb3c956d05b0d',
    'supabase/migrations/20261014160019_phase6e_local_outbox.sql': 'fc0edf31bff828256d3719713bc269646c908673f121ccbce0b26099d7c8b650',
}
PROOF_PINS = {
    '_offline/phase6e11/account_probe_v1/plan.py': '5bd430c037d5615116b17ef66cc2bf238073d78404031c6d36c9346a451b29e1',
    '_offline/phase6e11/account_probe_v1/measure.py': '9fce95b56194565d6486bece078979edac1bb9ab0380beb43f23b12d51c84456',
    '_offline/phase6e11/account_probe_v1/account_transport.py': '4ec2dfbb602636eb53aa9d0f31ba944815ba97fa051af6008c124a21f8fb37ee',
    '_offline/phase6e11/account_observation_v1/retained-run-47133974075.json': '35b8d5e0757aeaaecf86feff3ff0d93352ffe580e373e975e14c26db522a6875',
    '_offline/phase6e11/endchain_v1/offline-workpackage-20261129/cost-followup-current.json': '9e37b9d0ef27392b3172ab99302956e0d725f92023724e8c48697e2d943e7d7c',
}
FAULT_PATHS = ('pre_migration', 'post_migration', 'mid_auth', 'controller',
               'route_a', 'route_b', 'restore', 'lost_response', 'duplicate',
               'timeout', 'partial_fixture_cleanup', 'cleanup_failure',
               'final_check_failure', 'closure_failure')

# Each operation uses the REAL Store; it therefore adds a REAL /user request.
# Normal explicit Session.execute commands only, including BEGIN and terminal.
# Initial+preferences must have no desired outbox event and no existing rows.
CORE = (
    ('A_read', 'read', 'A', 'a', 9, None),
    ('B_read', 'read', 'B', 'b', 9, None),
    ('A_trainer_read', 'read', 'A', 'trainer', 8, None),
    ('B_trainer_denied', 'read', 'B', 'trainer', 8, 'workspace_denied'),
    ('A_outsider_denied', 'read', 'A', 'outsider', 8, 'workspace_denied'),
    ('B_outsider_denied', 'read', 'B', 'outsider', 8, 'workspace_denied'),
    ('A_preferences', 'execute', 'A', 'a', 13, None),
    ('B_preferences', 'execute', 'B', 'b', 13, None),
    ('A_same_request', 'replay', 'A', 'a', 8, None),
    ('B_same_request', 'replay', 'B', 'b', 8, None),
    ('A_fresh_connection', 'read', 'A', 'a', 9, None),
    ('B_fresh_connection', 'read', 'B', 'b', 9, None),
)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def verify_sources(root, proof_root):
    """Fixed local source review, not a complete execution dependency manifest."""
    records = []
    for label, base, pins, prefix in (
        ('product', Path(root), PINS, PREFIX),
        ('proof', Path(proof_root), PROOF_PINS, ''),
    ):
        base = base.resolve(strict=True)
        for name, expected in pins.items():
            path = base / (prefix + name)
            if path.is_symlink() or not path.resolve(strict=True).is_relative_to(base):
                raise ValueError('source_path')
            raw = path.read_bytes()
            if sha(raw) != expected:
                raise ValueError('source_changed:' + label + ':' + name)
            records.append(dict(root=label, path=prefix + name, sha256=expected, bytes=len(raw)))
    return records


def core_register():
    return [dict(id=name, operation=op, workspace=workspace, role=role,
                 explicit_sql_normal=sql, expected_denial=denial,
                 auth_user_calls=1, native_connects=1, native_closes=1)
            for name, op, workspace, role, sql, denial in CORE]


def auth_register(*, core=False):
    if type(core) is not bool:
        raise ValueError('core_boolean')
    rows = [dict(id='health', action='health', role=None, closing=False)]
    for role in ROLES:
        rows.extend(dict(id=role + '_' + action, action=action, role=role, closing=False)
                    for action in ('create', 'login', 'user'))
    if core:
        rows.extend(dict(id='core_' + step[0], action='user', role=step[3], closing=False)
                    for step in CORE)
    # Store/producers stopped and exact fixture cleanup precede Auth destruction.
    rows.extend(dict(id=role+'_'+action, action=action, role=role, closing=True)
                for role in ROLES for action in ('logout', 'delete'))
    return rows


def metadata_register(metadata_driver='psql'):
    if metadata_driver not in ('psql', 'native'):
        raise ValueError('metadata_driver')
    return [dict(id=role+'_'+state, role=role, state=state,
                 closing=state in ('before_cleanup', 'after_revoke', 'after_delete'),
                 explicit_sql_normal=5, explicit_sql_reserved=5 if metadata_driver=='psql' else 6,
                 terminal='ROLLBACK' if metadata_driver=='psql' else 'COMMIT',
                 backend_connections=1, backend_closes=1)
            for state in ('before_create', 'live', 'before_cleanup', 'after_revoke', 'after_delete')
            for role in ROLES]


def account_schedule():
    """Finite account-only producer interface. Entries are intents, NOT receipts.

    Normal work aborts on first unexpected failure. The closing suffix is only
    an allowance: Main's exact-owned cleanup decides which confirmed identities
    permit logout/delete. Unknown mint/dispatch never earns absence or revocation.
    """
    rows = [dict(kind='auth', id='health')]
    for role in ROLES:
        rows.extend(dict(kind=kind, id=role+'_'+name) for kind, name in (
            ('metadata', 'before_create'), ('auth', 'create'),
            ('auth', 'login'), ('auth', 'user'), ('metadata', 'live')))
    for role in ROLES:
        rows.extend((dict(kind='metadata', id=role+'_before_cleanup'),
                     dict(kind='auth', id=role+'_logout'),
                     dict(kind='metadata', id=role+'_after_revoke'),
                     dict(kind='auth', id=role+'_delete'),
                     dict(kind='metadata', id=role+'_after_delete')))
    return rows


def register(*, core=False, metadata_driver='psql'):
    auth = auth_register(core=core)
    if metadata_driver not in ('psql', 'native'):
        raise ValueError('metadata_driver')
    # Current candidate retains one aggregate after the20 scoped snapshots.
    # Base41 =35 startup + aggregate1 + after_actions1 + stop3 + after_stop1.
    # A psql snapshot is ONE Docker dispatch but FIVE successful SQL commands.
    # Native metadata has no Docker dispatch; native driver costs remain unknown.
    metadata_docker = 20 if metadata_driver == 'psql' else 0
    metadata_closing_docker = 12 if metadata_driver == 'psql' else 0
    metadata_sql_per_snapshot = 5 if metadata_driver == 'psql' else 6
    subtotal = 41 + 2 * len(auth) + metadata_docker
    return {
        'format': 'four-role-offline-dispatch-plan-v1', 'baseline': BASELINE,
        'status': 'PREPARED_NOT_EXECUTED', 'READY': False,
        'execution_authorized': False, 'full_chain_admission': False,
        'hosted_admission': False, 'full_day21': False,
        'roles': list(ROLES), 'auth': auth,
        'metadata': metadata_register(metadata_driver), 'metadata_driver': metadata_driver,
        'account_schedule': account_schedule(),
        'core': core_register() if core else [],
        'auth_http_max': len(auth), 'auth_closing_reserved': 8,
        'auth_http_retry_max': 0, 'relogins': 0,
        'ownership_inspects_per_auth_connect': 2,
        'base_docker_max_excluding_auth_inspects_and_metadata': 41,
        'metadata_psql_dispatches': metadata_docker,
        'explicit_psql_dispatches': 6 + metadata_docker,
        'docker_subtotal_before_new_app_dispatches': subtotal,
        'physical_cleanup_docker_reserved': 24,
        'auth_closing_inspects_reserved': 16,
        'docker_subtotal_with_physical_cleanup': subtotal + 24,
        'docker_normal_reserved_subtotal': 35 + 2*(len(auth)-8) + metadata_docker-metadata_closing_docker,
        'docker_closing_reserved_subtotal': 6 + 16 + metadata_closing_docker + 24,
        'docker_complete_bound': None,
        'metadata_snapshots': 20, 'metadata_normal_snapshots': 8,
        'metadata_closing_snapshots': 12,
        'metadata_explicit_sql_normal': 100,
        'metadata_explicit_sql_reserved': 20*metadata_sql_per_snapshot,
        'metadata_terminal': 'ROLLBACK' if metadata_driver == 'psql' else 'COMMIT',
        'base_plus_metadata_explicit_sql_normal': 120,
        'base_plus_metadata_explicit_sql_reserved': 20 + 20*metadata_sql_per_snapshot,
        'normal_explicit_sql_reserved_subtotal': 15 + 2 + 8*metadata_sql_per_snapshot,
        'closing_explicit_sql_reserved_subtotal': 3 + 12*metadata_sql_per_snapshot,
        'core_explicit_sql_normal': sum(s[4] for s in CORE) if core else 0,
        'core_sql_extra_rollback_on_first_failure_reserved': 1 if core else 0,
        'core_abort_on_first_unexpected_error': True,
        'core_cost_preconditions': [
            'exact pinned Store/protocol/outbox/domain source',
            'initial A/B revision0; owner_id equals respective member_id',
            'empty existing outbox; outbox.desired(initial/preferences)=={}',
            'preferences de/dark/imperial; no extra actions or worker retry',
            'stop at first unexpected error; never retry an uncertain commit',
            'same-request replay only after confirmed initial commit',
        ] if core else [],
        'new_app_schema_fixture_witness_cleanup_sql': None,
        'native_driver_implicit_sql': None, 'managed_auth_sql': None,
        'initdb_migration_background_shutdown_sql': None,
        'total_sql_upper_bound': None, 'WAL_complete': False,
        'later_full_gate_cap': 2349, 'later_normal_target': 2338,
        'later_cleanup_reserve': 11,
        'normal_seconds': 300, 'cleanup_seconds': 120,
        'job_minutes': 15, 'http_absolute_seconds': 5,
        'each_ownership_inspect_seconds': 3,
        'time_caps_guarantee_completion': False,
        'containers_created': 3, 'simultaneous_containers': 2,
        'networks_created': 1, 'volumes_created': 0, 'restarts': 0,
        'fourteen_full_fault_paths': [dict(id=p, full_upper_bound=None, exercised=False)
                                     for p in FAULT_PATHS],
        'unjoined': [
            'new candidate exact four-role account/user/logout transport and preregistration',
            'strict deadlines/precharge on normal and independent closing paths',
            'new private attempt/manifest/intent and bounded export readback',
        ] + ([
            'Store loopback PG verify-full/CA/HBA route preserving frozen guards',
            'two exact app migrations dependency analysis and explicit statement register',
            'exact-owned two-workspace setup/delete and protected control original witnesses',
            'worker exit/result/export, native IO/SQL and transitive source manifest',
        ] if core else []),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, required=True)
    parser.add_argument('--proof-root', type=Path, required=True)
    parser.add_argument('--core', action='store_true')
    parser.add_argument('--metadata-driver', choices=('psql', 'native'), default='psql')
    args = parser.parse_args(argv)
    result = register(core=args.core, metadata_driver=args.metadata_driver)
    result['reviewed_sources'] = verify_sources(args.root, args.proof_root)
    result['source_set_is_execution_manifest'] = False
    print(json.dumps(result, sort_keys=True, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
