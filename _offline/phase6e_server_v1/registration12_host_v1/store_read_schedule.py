"""Source-derived original-store read slots, not a run admission or IO meter.

Login and action authorization also call RegistrationStore.read. The five
visible readbacks alone are not the complete target schedule. No transport,
credential discovery, Auth, SQL, durable receipt or default provider here.
"""
import copy
import hashlib
from pathlib import Path

import adapter_register as A
import execution_register as R
import store_backend_binding as W


PHASES = ('login_b', 'read_original', 'register', 'read_registered', 'relogin_b',
          'read_relogin', 'same_id_replay', 'read_replay', 'rollback_after_receipt',
          'read_rollback')
PATHS = {'login_b': 'login_workspace_check', 'relogin_b': 'login_workspace_check',
         'register': 'action_authorization', 'same_id_replay': 'action_authorization',
         'rollback_after_receipt': 'private_fault_authorization'}


class ScheduleBlocked(RuntimeError): pass


def build(measurement_slots):
    base = A.build(measurement_slots)
    original = R.build(Path(__file__).resolve().parent.parent)
    cost = W.costs()
    if any(cost.get(k) != v for k,v in {'target_sql_normal':8,'target_sql_capacity':9,
            'capture_sql_capacity':4,'terminal_sql_capacity':4}.items()):
        raise ScheduleBlocked('read_schedule_adapter_cost_drift')
    reads = [r for r in original['rows'] if r['slot'].endswith('.read')]
    if (tuple(r['phase'] for r in reads) != PHASES or
            any((r['normal'], r['explicit_capacity'], r['scope'], r['unit']) !=
                (8, 9, 'application', 'explicit_sql') for r in reads)):
        raise ScheduleBlocked('read_schedule_source_drift')
    rows = []
    for r in reads:
        rows.append({'slot': r['slot'], 'phase': r['phase'],
            'origin': PATHS.get(r['phase'], 'today_readback'),
            'original_target_sql_normal': 8, 'original_target_sql_capacity': 9,
            'original_target_in_base': True, 'target_operation': 'registration12_read',
            'prebinding_sql_capacity': 4, 'terminal_sample_sql_capacity': 4,
            'additional_explicit_sql_normal': 8, 'additional_explicit_sql_capacity': 8,
            'additional_native_connect_attempts': 2, 'additional_native_close_attempts': 2,
            'observer_terminal_required': True, 'provider_costs': None,
            'failure_no_refund': True, 'complete_witness': False})
    # These are actual original method calls with Auth verification but no
    # admitted native connection. A negative result is not a no-write proof.
    denied = [{'phase': phase, 'origin': origin, 'expected_target_connections': 0,
               'auth_already_in_base': True, 'requires_original_denial_evidence': True}
              for phase in ('trainer_denial', 'outsider_denial')
              for origin in ('login_workspace_check', 'action_authorization')]
    totals = copy.deepcopy(base['known_projection'])
    for k in ('explicit_sql_normal', 'explicit_sql_capacity'):
        totals[k] += sum(r['additional_'+k] for r in rows)
    result = {'schema': 'registration12-store-read-schedule-v1',
        'base_adapter_sha256': base['sha256'],
        'source_hashes': {**base['source_hashes'],
            'registration12_host_v1/store_backend_binding.py':
                hashlib.sha256(Path(W.__file__).read_bytes()).hexdigest(),
            'registration12_host_v1/store_read_schedule.py':
                hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},
        'measurement_slots': copy.deepcopy(measurement_slots), 'rows': rows,
        'denied_calls': denied, 'normal_read_targets': len(rows),
        'original_read_sql_already_counted': 80, 'original_read_sql_capacity_already_counted': 90,
        'additional_observer_sql_normal': 80, 'additional_observer_sql_capacity': 80,
        'additional_observer_connections': 20, 'additional_observer_closes': 20,
        'known_projection_with_read_observers': totals,
        'remaining': base['remaining'] + [
            'read target endpoints, deadlines and authentic immutable providers',
            'reader observers need their own termination evidence',
            'write, replay, rollback, scoped sample and cleanup target schedules remain separate',
            'four denied method calls need original no-connection and Auth evidence'],
        'full_bound': None, 'full_cleanup_reserve': None, 'full_wal': False,
        'complete_budget': False, 'READY': False, 'execution_authorized': False,
        'classification': 'SOURCE_DERIVED_READ_SUBSET_NOT_EXECUTED'}
    result['sha256'] = A.sha(result)
    return result


def validate(value):
    try: expected = build(value['measurement_slots'])
    except (KeyError, TypeError): raise ScheduleBlocked('read_schedule_shape') from None
    if value != expected: raise ScheduleBlocked('read_schedule_changed')
    return True


def require_admission(value):
    validate(value)
    raise ScheduleBlocked('read_schedule_not_full_admission')
