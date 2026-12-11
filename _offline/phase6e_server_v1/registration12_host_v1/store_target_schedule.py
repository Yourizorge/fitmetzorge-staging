"""Known factory operations for target + observers, not full run admission."""
import copy
import hashlib
from pathlib import Path
import store_observer_schedule as O


class ScheduleBlocked(RuntimeError): pass


def build(measurement_slots):
    base=O.build(measurement_slots)
    target_slots={}
    for row in base['rows']:
        target_slots[row['target_slot']]=row['phase']
    if len(target_slots)!=13:raise ScheduleBlocked('target_schedule_path_drift')
    cost=O.E.costs()
    targets=[{'slot':slot+'.target','target_slot':slot,'phase':phase,'kind':'target',
        'costs':copy.deepcopy(cost),'connect_close_already_in_store_schedule':True,
        'exact_technical_scope_required':True,'original_call_id_not_replaced':True}
        for slot,phase in target_slots.items()]
    rows=copy.deepcopy(base['rows'])+targets
    value={'schema':'registration12-store-target-schedule-v1',
        'observer_schedule_sha256':base['sha256'],'measurement_slots':copy.deepcopy(measurement_slots),
        'source_hashes':{**base['source_hashes'],'registration12_host_v1/store_target_schedule.py':
            hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},
        'rows':rows,'target_factories':13,'observer_factories':26,
        'known_projection_with_store_observers':base['known_projection_with_store_observers'],
        'additional_SQL':0,'additional_connect_close_slots':0,
        'provider_operation_caps':{k:len(rows)*cost[k] for k in (
            'artifact_writes_max','artifact_write_bytes_max','readbacks_max','readback_bytes_max',
            'source_checks_max','admission_verifications_max')},
        'target_factory_code_wired':True,'authentic_provider_admission_pending':True,
        'original_driver_compatibility_pending':True,'provider_internal_SQL':None,
        'provider_storage_deadlines_proven':False,'observer_terminal_proven':False,
        'full_bound':None,'full_WAL':False,'full_cleanup_reserve':None,
        'READY':False,'execution_authorized':False,
        'classification':'SOURCE_DERIVED_FACTORY_SUBSET_NOT_EXECUTED'}
    value['sha256']=O.S.S.A.sha(value)
    return value


def validate(value):
    try:expected=build(value['measurement_slots'])
    except (KeyError,TypeError):raise ScheduleBlocked('target_schedule_shape') from None
    if value!=expected:raise ScheduleBlocked('target_schedule_changed')
    return True


def require_admission(value):
    validate(value)
    raise ScheduleBlocked('target_schedule_not_full_admission')
