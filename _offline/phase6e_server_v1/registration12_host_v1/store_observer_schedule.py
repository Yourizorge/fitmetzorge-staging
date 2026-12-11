"""Source-derived observer-factory slots; no authority or full run bound."""
import copy
import hashlib
from pathlib import Path

import backend_endpoint_factory as E
import store_transaction_schedule as S


class ScheduleBlocked(RuntimeError): pass


def build(measurement_slots):
    base=S.build(measurement_slots)
    cost=E.costs()
    expected={'explicit_sql':0,'connect_attempts':1,'close_attempts':1,
        'artifact_writes_max':4,'artifact_bytes_max':16384,'readbacks_max':12,
        'artifact_write_bytes_max':65536,'readback_bytes_max':196608,
        'source_checks_max':5,'admission_verifications_max':3}
    if any(cost.get(k)!=v for k,v in expected.items()):
        raise ScheduleBlocked('observer_schedule_cost_drift')
    reads=S.S.build(measurement_slots)['rows']
    targets=[{'slot':r['slot'],'phase':r['phase']} for r in reads+base['rows']]
    rows=[{'slot':r['slot']+'.'+kind,'target_slot':r['slot'],'phase':r['phase'],
        'kind':kind,'costs':copy.deepcopy(cost),'connect_close_already_in_store_schedule':True,
        'original_deadline_admission_required':True}
        for r in targets for kind in ('observer','terminal')]
    if len(rows)!=26 or len({r['slot'] for r in rows})!=26:
        raise ScheduleBlocked('observer_schedule_target_drift')
    value={'schema':'registration12-store-observer-schedule-v1',
        'transaction_schedule_sha256':base['sha256'],
        'measurement_slots':copy.deepcopy(measurement_slots),
        'source_hashes':copy.deepcopy(base['source_hashes']),'rows':rows,
        'known_projection_with_store_observers':base['known_projection_with_store_observers'],
        'additional_SQL':0,'additional_connect_close_slots':0,
        'provider_operation_caps':{k:len(rows)*cost[k] for k in (
            'artifact_writes_max','artifact_write_bytes_max','readbacks_max','readback_bytes_max',
            'source_checks_max','admission_verifications_max')},
        'provider_internal_SQL':None,'provider_storage_deadlines_proven':False,
        'original_target_handle_factory_pending':True,
        'observer_terminal_proven':False,'full_bound':None,'full_WAL':False,
        'full_cleanup_reserve':None,'READY':False,'execution_authorized':False,
        'classification':'SOURCE_DERIVED_OBSERVER_SUBSET_NOT_EXECUTED'}
    value['source_hashes'].update({'registration12_host_v1/'+name:
        hashlib.sha256((Path(__file__).parent/name).read_bytes()).hexdigest()
        for name in ('backend_endpoint_factory.py','store_observer_schedule.py')})
    value['sha256']=S.S.A.sha(value)
    return value


def validate(value):
    try:expected=build(value['measurement_slots'])
    except (KeyError,TypeError):raise ScheduleBlocked('observer_schedule_shape') from None
    if value!=expected:raise ScheduleBlocked('observer_schedule_changed')
    return True


def require_admission(value):
    validate(value)
    raise ScheduleBlocked('observer_schedule_not_full_admission')
