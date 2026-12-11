"""Read + original register/replay/rollback slots; not complete run admission.

Each general write attachment reserves thirteen target SQL. The original source
already counts 13/9/11 for the three paths, so the extra six reserved commands
are explicitly included rather than hidden behind the normal replay outcome.
"""
import copy
import hashlib
from pathlib import Path

import store_read_schedule as S

PHASES = ('register', 'same_id_replay', 'rollback_after_receipt')
KINDS = ('first_write', 'replay', 'rollback')


class ScheduleBlocked(RuntimeError): pass


def build(measurement_slots):
    read = S.build(measurement_slots)
    original = S.R.build(Path(__file__).resolve().parent.parent)
    cost = S.W.write_costs()
    if any(cost.get(k) != v for k,v in {'target_sql_normal':12,'target_sql_capacity':13,
            'target_sql_replay':8,'target_sql_after_receipt':11,
            'capture_sql_capacity':4,'terminal_sql_capacity':4}.items()):
        raise ScheduleBlocked('transaction_schedule_adapter_cost_drift')
    writes = [r for r in original['rows'] if any(r['slot'].endswith('.'+k) for k in KINDS)]
    if (tuple(r['phase'] for r in writes) != PHASES or
            [(r['normal'],r['explicit_capacity']) for r in writes] != [(12,13),(8,9),(11,11)]):
        raise ScheduleBlocked('transaction_schedule_source_drift')
    rows = []
    for r in writes:
        rows.append({'slot':r['slot'], 'phase':r['phase'],
            'target_operation':'registration12_write', 'original_target_in_base':True,
            'original_target_sql_normal':r['normal'], 'original_target_sql_capacity':r['explicit_capacity'],
            'attachment_target_sql_capacity':13,
            'extra_target_capacity':13-r['explicit_capacity'],
            'prebinding_sql_capacity':4, 'terminal_sample_sql_capacity':4,
            'additional_explicit_sql_normal':8,
            'additional_explicit_sql_capacity':8+13-r['explicit_capacity'],
            'additional_observer_connect_attempts':2, 'additional_observer_close_attempts':2,
            'expected_original_outcome':{'register':'new_version', 'same_id_replay':'same_version',
                'rollback_after_receipt':'injected_failure_with_known_rollback'}[r['phase']],
            'unknown_outcome_refunded':False, 'provider_costs':None, 'complete_witness':False})
    total = copy.deepcopy(read['known_projection_with_read_observers'])
    for key in ('explicit_sql_normal','explicit_sql_capacity'):
        total[key] += sum(r['additional_'+key] for r in rows)
    value = {'schema':'registration12-store-transaction-schedule-v1',
        'read_schedule_sha256':read['sha256'], 'measurement_slots':copy.deepcopy(measurement_slots),
        'source_hashes':{**read['source_hashes'],
            'registration12_host_v1/store_transaction_schedule.py':
                hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},
        'read_targets':read['normal_read_targets'], 'write_targets':len(rows),
        'rows':rows, 'read_observer_extra_sql':80, 'write_observer_extra_sql':24,
        'write_target_extra_capacity':6, 'additional_observer_connections':26,
        'additional_observer_closes':26, 'known_projection_with_store_observers':total,
        'remaining':read['remaining']+[
            'original read/write execution must match current adapter bytes',
            'independent before/after state and audit must match registered writesets',
            'a missing seal/unknown commit is not inferred rollback or safe cleanup',
            'scoped sample, workspace/subject cleanup and observer targets are not fully scheduled'],
        'full_bound':None,'full_cleanup_reserve':None,'complete_budget':False,'full_wal':False,
        'READY':False,'execution_authorized':False,
        'classification':'SOURCE_DERIVED_STORE_SUBSET_NOT_EXECUTED'}
    value['sha256']=S.A.sha(value)
    return value


def validate(value):
    try: expected=build(value['measurement_slots'])
    except (KeyError,TypeError): raise ScheduleBlocked('transaction_schedule_shape') from None
    if value != expected: raise ScheduleBlocked('transaction_schedule_changed')
    return True


def require_admission(value):
    validate(value)
    raise ScheduleBlocked('transaction_schedule_not_full_admission')
