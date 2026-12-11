"""Pure extension of the frozen partial register; no execution/admission.

Each measurement has four counted SQL dispatches on success or an unknown BEGIN.
Schedule supplied explicitly; this does not guess new post-login session IDs or
replace missing original terminal/Auth-write/WAL witnesses with row counts.
"""
import copy
import hashlib
import json
from pathlib import Path
import re

import dependency_cleanup as D
import backend_terminal as T
import backend_binding as B
import dependency_measurement as I
import endpoint_context as E
import execution_register as R
import measurement_collector as M


class AdapterRegisterBlocked(RuntimeError): pass


def sha(value): return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()


def build(slots):
    root=Path(__file__).resolve().parent.parent
    base=R.build(root)
    if type(slots) is not dict or not 1<=len(slots)<=128: raise AdapterRegisterBlocked('adapter_schedule_required')
    for name,row in slots.items():
        if (type(name) is not str or not re.fullmatch('[a-z][a-z0-9_]{0,47}',name)
                or type(row) is not dict or set(row)!={'kind','side','pair','role'}
                or row['kind'] not in ('auth_metadata','native_io','managed_auth_io')
                or row['side'] not in ('before','after') or type(row['pair']) is not str
                or not re.fullmatch('[a-z][a-z0-9_]{0,47}',row['pair'])
                or (row['role'] not in M.M.ROLES if row['kind']=='auth_metadata' else row['role'] is not None)):
            raise AdapterRegisterBlocked('adapter_schedule_shape')
    for pair in {v['pair'] for v in slots.values()}:
        group=[r for r in slots.values() if r['pair']==pair]
        if len(group)!=2 or {r['side'] for r in group}!={'before','after'} or len({(r['kind'],r['role']) for r in group})!=1:
            raise AdapterRegisterBlocked('adapter_incomplete_pair')
    endpoint=E.costs(); cleanup=D.costs(); inventory=I.costs()
    hashes={**E.sources(),**{'repository:'+k:v for k,v in M.sources().items()}}
    for name in ('adapter_register.py','dependency_cleanup.py','dependency_measurement.py','measurement_collector.py','backend_terminal.py','backend_binding.py'):
        path=root/'registration12_host_v1'/name
        hashes['registration12_host_v1/'+name]=hashlib.sha256(path.read_bytes()).hexdigest()
    normal=sum(row['normal'] for row in base['rows'] if row['unit']=='explicit_sql')
    capacity=sum(row['explicit_capacity'] for row in base['rows'] if row['unit']=='explicit_sql')
    auth=sum(row['normal'] for row in base['rows'] if row['unit']=='auth_http')
    costs=[{'component':'endpoint','explicit_sql_normal':endpoint['explicit_sql_max'],
            'explicit_sql_capacity':endpoint['explicit_sql_max'],'auth_http':endpoint['auth_http'],
            'native_connect_attempts':1,'native_close_attempts':1,'docker_inspection_commands':3},
           {'component':'measurement','explicit_sql_normal':4*len(slots),'explicit_sql_capacity':4*len(slots),
            'auth_http':0,'native_connect_attempts':len(slots),'native_close_attempts':len(slots),'docker_inspection_commands':0},
           {'component':'dependency_cleanup','explicit_sql_normal':cleanup['normal_explicit_sql'],
            'explicit_sql_capacity':cleanup['component_reservation'],'auth_http':0,
            'native_connect_attempts':2,'native_close_attempts':2,'docker_inspection_commands':0},
           {'component':'dependency_inventory','explicit_sql_normal':inventory['explicit_sql_capacity_all_slots'],
            'explicit_sql_capacity':inventory['explicit_sql_capacity_all_slots'],'auth_http':0,
            'native_connect_attempts':4,'native_close_attempts':4,'docker_inspection_commands':0,
            'provider_sql':None,'artifact_byte_limit_per_sample':inventory['artifact_byte_limit'],
            'query_hashes':inventory['query_hashes']}]
    result={'schema':'registration12-adapter-register-v1','base_register_sha256':base['register_sha256'],
            'source_hashes':hashes,'measurement_schedule':copy.deepcopy(slots),'components':costs,
            'unscheduled_components':[{'component':'backend_terminal','per_target_costs':T.costs(),
                'target_count':None,'included_in_known_projection':False,
                'original_prebinding_and_seal_required':True,'observer_terminal_still_unproven':True,
                'deadline_provider_admission_required':True},
                {'component':'backend_prebinding','per_target_costs':B.costs(),
                 'target_count':None,'included_in_known_projection':False,
                 'additional_sql_per_target_capture':4,
                 'target_work_counted_by_original_action_not_twice':True,
                 'terminal_sample_is_separate':True,
                 'original_providers_and_deadlines_still_required':True}],
            'known_projection':{'explicit_sql_normal':normal+sum(c['explicit_sql_normal'] for c in costs),
                'explicit_sql_capacity':capacity+sum(c['explicit_sql_capacity'] for c in costs),
                'auth_http':auth+endpoint['auth_http']},
            'component_costs_not_full_schedule':True,'native_connection_operations_are_separate_from_sql':True,
            'failed_or_unknown_dispatch_refund':False,
            'remaining':['admitted original stack identity and fresh inspection',
                'actual source-bound endpoint run and TLS/Auth/session result',
                'latest registered session scopes after login/relogin; no inferred identity',
                'independent writer and reader server terminal witnesses',
                'backend absence observer: original direct prebinding/seal, authorized deadline providers and explicit target schedule',
                'pre-dispatch original-handle binding built locally; concrete authentic factories/deadlines and target schedule not admitted',
                'original subject write observer, independent seed/schema/dependency and terminal attestations',
                'actual source-bound read-only dependency inventory; driver-double tests are not server evidence',
                'original transaction-bound Auth writes including deletes',
                'protected control and full IO/WAL coverage',
                'startup/close/internal SQL/storage bounds and whole-run safety reserve',
                'complete schedule; this supplied subset is not whole-run admission',
                'separate one-shot execution authorization'],
            'full_bound':None,'full_cleanup_reserve':None,'READY':False,'execution_authorized':False}
    result['sha256']=sha(result)
    return result


def validate(value):
    try: rebuilt=build(value['measurement_schedule'])
    except (KeyError,TypeError): raise AdapterRegisterBlocked('adapter_register_shape') from None
    if value!=rebuilt: raise AdapterRegisterBlocked('adapter_register_changed')
    return True


def require_admission(value):
    validate(value)
    raise AdapterRegisterBlocked('adapter_original_gates_and_complete_budget_missing')
