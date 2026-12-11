"""One opt-in PG17 target-backend absence sample; no default connection/authority.

Original pre-dispatch binding, sealed native evidence and a fresh direct observer
are mandatory. This does not prove commit, WAL, Auth or its own server termination.
"""
import copy
import hashlib
import json
import re
import threading
import time
import uuid

PINNED = {
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'native_observation.py': '6c0fe5c05e02366517b15723121434f7cb21f656fbcc5cef609ef8e56047b147',
    'selected_protocol_terminal.py': '1d0128899595d4f457a44042f1465496c8e44050274620837846071f7c10194e',
    'registration12_host_v1/endpoint_context.py': 'e0c75e19615ed6fb8e56b17c4c6040369f26989e8e1b236cc8eac90e4a7abf31',
    'registration12_host_v1/dependency_measurement.py': '15c7bee33678e15b98972c3f0f780a49363e4e2ae7cc2bdb08c7d1c12f19c5c2',
}
BEGIN = 'BEGIN TRANSACTION READ ONLY'
SHOW = 'SHOW transaction_read_only'
# First and only activity access in a fresh transaction. Never NULL-PID/all-
# activity collection. Explicit metadata projection excludes query/client/TLS text.
SAMPLE = """select
 pg_catalog.current_setting('server_version_num')::int pg_version_num,
 (select system_identifier::text from pg_catalog.pg_control_system()) system_identifier,
 (extract(epoch from pg_catalog.pg_postmaster_start_time())*1000000)::bigint::text postmaster_start_us,
 pg_catalog.current_database() database, own.datid::bigint database_oid,
 session_user session_role, current_user effective_role, own.usesysid::bigint observer_role_oid,
 own.pid observer_pid,
 (extract(epoch from own.backend_start)*1000000)::bigint::text observer_start_us,
 (own.backend_type='client backend') observer_client_backend,
 pg_catalog.pg_get_userbyid(%s::oid) target_role,
 pg_catalog.current_setting('track_activities')='on' tracking,
 pg_catalog.pg_has_role(current_user,'pg_read_all_stats','USAGE') full_visibility,
 pg_catalog.pg_is_in_recovery() in_recovery,
 target.pid target_pid, target.datid::bigint target_database_oid,
 target.usesysid::bigint target_role_oid,
 (extract(epoch from target.backend_start)*1000000)::bigint::text target_start_us,
 case target.state when 'active' then 'active' when 'idle' then 'idle'
 when 'idle in transaction' then 'idle_transaction'
 when 'idle in transaction (aborted)' then 'idle_aborted'
 when 'fastpath function call' then 'fastpath' when 'disabled' then 'disabled'
 else case when target.pid is null then null else 'unknown' end end target_state,
 case when target.pid is null then null else target.backend_type='client backend' end target_client_backend
 from pg_catalog.pg_stat_get_activity(pg_catalog.pg_backend_pid()) own
 left join pg_catalog.pg_stat_get_activity(%s::int) target on true
 limit 2"""
MAX_BYTES = 262144
MAX_RECORDS = 260  # 128 paired target dispatches + four lifecycle records.
STAGES = frozenset(('preflight','sources','authorize','target_records','prebinding','seal',
    'connect_charge','connect','connection_binding','begin','show','sample','sample_validate',
    'rollback','close_charge','close','closed_handle','source_recheck') +
    tuple(k+'_'+s for k in ('intent','observation','result','failure') for s in ('save','readback')))


class TerminalBlocked(RuntimeError): pass


def need(condition, code):
    if not condition: raise TerminalBlocked(code)


def raw(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)+'\n').encode()


def sha(value): return hashlib.sha256(raw(value)[:-1]).hexdigest()


def uid(value):
    try: return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError): return False


def digest(value): return type(value) is str and re.fullmatch('[a-f0-9]{64}', value) is not None
def name(value): return type(value) is str and re.fullmatch('[a-zA-Z0-9_]{1,63}', value) is not None
def number(value, maximum=4294967295): return type(value) is int and 0 < value <= maximum
def micros(value): return type(value) is str and re.fullmatch('[1-9][0-9]{0,19}', value) is not None


def costs():
    return {'samples':1, 'normal_explicit_sql':4, 'explicit_sql_capacity':4,
        'work_sql_capacity':3, 'rollback_reserved_sql':1, 'native_connect_attempts':1,
        'native_close_attempts':1, 'protocol_record_calls_max':12, 'target_records_max':MAX_RECORDS,
        'sample_rows_max':2, 'sample_bytes_max':4096, 'artifact_bytes_max':MAX_BYTES,
        'artifact_writes_max':4, 'readbacks_max':4, 'artifact_write_bytes_max':4*MAX_BYTES,
        'readback_bytes_max':4*MAX_BYTES, 'verify_sources_calls_max':2,
        'verify_original_calls_max':3, 'verify_connection_calls_max':1,
        'query_hashes':[hashlib.sha256(q.encode()).hexdigest() for q in (BEGIN,SHOW,SAMPLE,'ROLLBACK')],
        'provider_costs':None, 'native_startup_close_sql':None, 'internal_sql':None,
        'physical_scan_bound':None, 'full_wal':None, 'complete_budget':False}


def error_metadata(error, stage):
    code = error.args[0] if type(error) is TerminalBlocked and len(error.args)==1 else None
    safe = type(code) is str and len(code)<=96 and re.fullmatch('terminal_[a-z_]+', code) is not None
    classes = {c:c.__name__ for c in (TerminalBlocked, ValueError, TypeError, KeyError,
        TimeoutError, OSError, RuntimeError, FileExistsError, KeyboardInterrupt, SystemExit)}
    return {'stage':stage if stage in STAGES else 'unknown',
        'error_type':code if safe else 'provider_failure',
        'error_class':classes.get(type(error),'BaseException')}


class BackendTerminal:
    """Single-use observe({prebinding, seal, records}), no IO at construction.

    runtime = {protocol: original module, native_observation: original module}.
    Providers (all mandatory): verify_sources(binding,pins,query_hashes,runtime),
    authorize(binding,target,observer,costs), verify_original(kind,proof),
    verify_connection(connection,request), charge(unit,count), record(event),
    save_new(name,bytes), read_back(name).

    Original verifiers must authenticate producer/order/immutable bytes and bind
    the concrete direct server endpoint, not accept a self-consistent caller hash.
    No original pre-close PID binding can be reconstructed by this observer.
    """
    def __init__(self, *, binding, target, observer, runtime, connect, providers):
        need(type(binding) is dict and set(binding)=={'run_id','action_id','call_id','source_sha256','register_sha256'}
            and all(uid(binding[k]) for k in ('run_id','action_id','call_id'))
            and all(digest(binding[k]) for k in ('source_sha256','register_sha256')), 'terminal_binding')
        need(type(target) is dict and set(target)=={'system_identifier','postmaster_start_us','database',
            'database_oid','role','role_oid','pid','backend_start_us'}
            and all(name(target[k]) for k in ('database','role'))
            and all(number(target[k]) for k in ('database_oid','role_oid'))
            and number(target['pid'],2147483647)
            and all(micros(target[k]) for k in ('system_identifier','postmaster_start_us','backend_start_us'))
            and int(target['backend_start_us'])>=int(target['postmaster_start_us']), 'terminal_target')
        need(type(observer) is dict and set(observer)=={'role','role_oid'} and name(observer['role'])
             and number(observer['role_oid']), 'terminal_observer')
        keys={'verify_sources','authorize','verify_original','verify_connection','charge','record','save_new','read_back'}
        need(type(providers) is dict and set(providers)==keys and all(callable(v) for v in providers.values())
            and callable(connect) and type(runtime) is dict and set(runtime)=={'protocol','native_observation'}
            and all(callable(getattr(runtime['protocol'],k,None)) for k in ('Session','_close_observed','_lifecycle_event','_secondary'))
            and callable(getattr(runtime['native_observation'],'replay',None)), 'terminal_providers')
        self._binding=copy.deepcopy(binding); self._target=copy.deepcopy(target); self._observer=copy.deepcopy(observer)
        self._runtime=dict(runtime); self._p=dict(providers); self._connect=connect
        self._lock=threading.Lock(); self._used=False; self._stage='preflight'

    def __repr__(self): return '<BackendTerminal one-target no-admission no-default-IO>'

    def _sources(self):
        need(self._p['verify_sources'](copy.deepcopy(self._binding),dict(PINNED),costs()['query_hashes'],
             dict(self._runtime)) is True, 'terminal_sources')

    def _save(self, sample_id, kind, value):
        self._stage=kind+'_save'; data=raw(value)
        need(len(data)<=MAX_BYTES, 'terminal_artifact_capacity')
        name=sample_id+'-backend-terminal-'+kind+'.json'; reference=hashlib.sha256(data).hexdigest()
        need(self._p['save_new'](name,data)==reference, 'terminal_save_digest')
        self._stage=kind+'_readback'
        need(self._p['read_back'](name)==data, 'terminal_readback')
        return reference

    def _evidence(self, evidence):
        self._stage='target_records'
        need(type(evidence) is dict and set(evidence)=={'prebinding','seal','records'}, 'terminal_evidence')
        records=evidence['records']
        need(type(records) is list and 0<len(records)<=MAX_RECORDS and len(raw(evidence))<=196608, 'terminal_evidence_bound')
        evidence=copy.deepcopy(evidence); records=evidence['records']
        native_binding={k:self._binding[k] for k in ('run_id','action_id','source_sha256')}
        replay=self._runtime['native_observation'].replay(records,native_binding,[self._binding['call_id']])
        session=replay['sessions'][0]
        need(session['connect']=='driver_returned' and session['close']=='driver_returned'
            and session['sql_dispatches']>0 and session['unconfirmed_dispatches']==0
            and session['commit']!='unknown' and session['rollback']!='unknown'
            and replay['recorded_cross_channel_order_verified'] is True, 'terminal_pending_or_unknown')
        self._stage='prebinding'; pre=evidence['prebinding']
        need(type(pre) is dict and set(pre)=={'binding','target','observer','phase','direct_session','reference'}
            and pre['binding']==self._binding and pre['target']==self._target and pre['observer']==self._observer
            and pre['phase']=='BEFORE_TARGET_DISPATCH' and pre['direct_session'] is True and digest(pre['reference']),
            'terminal_prebinding')
        need(self._p['verify_original']('prebinding',copy.deepcopy(pre)) is True, 'terminal_original_prebinding')
        self._stage='seal'; seal=evidence['seal']
        need(type(seal) is dict and set(seal)=={'binding','prebinding_reference','records_sha256',
            'producer_quiescent','connection_reusable','reference'} and seal['binding']==self._binding
            and seal['prebinding_reference']==pre['reference'] and seal['records_sha256']==sha(records)
            and seal['producer_quiescent'] is True and seal['connection_reusable'] is False
            and digest(seal['reference']), 'terminal_seal')
        need(self._p['verify_original']('seal',copy.deepcopy(seal)) is True, 'terminal_original_seal')
        return copy.deepcopy(evidence)

    def _validate_row(self, row):
        names={'database','session_role','effective_role','target_role'}
        integers={'pg_version_num','database_oid','observer_role_oid','observer_pid'}
        strings={'system_identifier','postmaster_start_us','observer_start_us'}
        flags={'observer_client_backend','tracking','full_visibility','in_recovery'}
        optional={'target_pid','target_database_oid','target_role_oid','target_start_us','target_state','target_client_backend'}
        need(type(row) is dict and set(row)==names|integers|strings|flags|optional, 'terminal_sample_shape')
        need(all(name(row[k]) for k in names) and all(number(row[k]) for k in integers)
            and all(micros(row[k]) for k in strings) and all(type(row[k]) is bool for k in flags)
            and all(row[k] is None or number(row[k]) for k in ('target_pid','target_database_oid','target_role_oid'))
            and (row['target_start_us'] is None or micros(row['target_start_us']))
            and row['target_state'] in (None,'active','idle','idle_transaction','idle_aborted','fastpath','disabled','unknown')
            and (row['target_client_backend'] is None or type(row['target_client_backend']) is bool), 'terminal_sample_values')
        return copy.deepcopy(row)

    def _absent(self, row):
        target=self._target; observer=self._observer
        need(170000<=row['pg_version_num']<180000 and not row['in_recovery'], 'terminal_server_version_or_recovery')
        need(all(row[k]==target[k] for k in ('system_identifier','postmaster_start_us','database','database_oid')),
             'terminal_server_identity')
        need(row['target_role']==target['role'] and row['session_role']==row['effective_role']==observer['role']
             and row['observer_role_oid']==observer['role_oid'], 'terminal_role_identity')
        need(row['observer_client_backend'] and row['observer_pid']!=target['pid']
             and int(row['observer_start_us'])>int(target['backend_start_us']), 'terminal_independent_backend')
        need(row['tracking'] and row['full_visibility'], 'terminal_visibility')
        if row['target_pid'] is not None:
            need(row['target_pid']==target['pid'] and row['target_start_us']==target['backend_start_us']
                and row['target_database_oid']==target['database_oid'] and row['target_role_oid']==target['role_oid']
                and row['target_client_backend'] is True, 'terminal_pid_identity_conflict')
            raise TerminalBlocked('terminal_backend_present')
        need(all(row[k] is None for k in ('target_database_oid','target_role_oid','target_start_us','target_state','target_client_backend')),
             'terminal_partial_absence')

    def observe(self, evidence):
        need(self._lock.acquire(blocking=False), 'terminal_parallel')
        if self._used:
            self._lock.release(); raise TerminalBlocked('terminal_single_use')
        self._used=True
        sample_id=str(uuid.uuid4()); protocol=self._runtime['protocol']; conn=db=None; begun=False
        primary=None; first=None; secondary=[]; sql=[]; life=[]; observed=None; original=None; connection_proof=None
        authorized=False
        def remember(error,stage=None):
            nonlocal primary,first
            metadata=error_metadata(error,stage or self._stage)
            if primary is None: primary=error; first=metadata
            elif error is not primary:
                if len(secondary)<8: secondary.append(metadata)
                protocol._secondary(primary,'terminal_'+metadata['stage'],error)
        def sql_event(event):
            sql.append(copy.deepcopy(event))
            if event['phase']=='started': self._p['charge']('explicit_sql',1)
            self._p['record'](copy.deepcopy(event))
        def life_event(event):
            life.append(copy.deepcopy(event)); self._p['record'](copy.deepcopy(event))
        try:
            self._stage='sources'; self._sources()
            self._stage='authorize'
            need(self._p['authorize'](copy.deepcopy(self._binding),copy.deepcopy(self._target),copy.deepcopy(self._observer),costs()) is True,
                 'terminal_not_authorized')
            authorized=True
            original=self._evidence(evidence)
            self._save(sample_id,'intent',{'binding':self._binding,'target':self._target,'observer':self._observer,
                'sample_id':sample_id,'evidence':original,'costs':costs(),'status':'INTENT_ONLY'})
            self._stage='connect_charge'; self._p['charge']('native_connect',1)
            self._stage='connect'; started=time.monotonic()
            protocol._lifecycle_event(life_event,sample_id,'connect',started)
            try: conn=self._connect()
            except BaseException as error:
                remember(error)
                try: protocol._lifecycle_event(life_event,sample_id,'connect',started,completed=True,error=error)
                except BaseException as extra: remember(extra)
                raise
            protocol._lifecycle_event(life_event,sample_id,'connect',started,completed=True)
            self._stage='connection_binding'
            need(getattr(conn,'closed',None) is False, 'terminal_connection_closed')
            need(getattr(conn,'autocommit',None) is True, 'terminal_explicit_transaction_required')
            request={'binding':self._binding,'target':self._target,'observer':self._observer,'sample_id':sample_id}
            connection_proof=self._p['verify_connection'](conn,copy.deepcopy(request))
            connection_proof=copy.deepcopy(connection_proof)
            need(type(connection_proof) is dict and set(connection_proof)=={'request_sha256','fresh','direct_session',
                'same_server_endpoint','prior_sql_dispatches','reference'}
                and connection_proof['request_sha256']==sha(request) and connection_proof['fresh'] is True
                and connection_proof['direct_session'] is True and connection_proof['same_server_endpoint'] is True
                and type(connection_proof['prior_sql_dispatches']) is int and connection_proof['prior_sql_dispatches']==0
                and digest(connection_proof['reference']), 'terminal_connection_binding')
            need(self._p['verify_original']('observer_connection',copy.deepcopy(connection_proof)) is True,
                 'terminal_original_connection')
            db=protocol.Session(conn,sql_event,'registration12_backend_terminal',_call_id=sample_id)
            self._stage='begin'; begun=True; db.execute(BEGIN)
            self._stage='show'; need(db.execute(SHOW).fetchone()=={'transaction_read_only':'on'}, 'terminal_read_only')
            self._stage='sample'; rows=db.execute(SAMPLE,[self._target['role_oid'],self._target['pid']]).fetchmany(2)
            need(type(rows) is list and len(rows)==1 and len(raw(rows))<=4096, 'terminal_sample_bound')
            self._stage='sample_validate'; observed=self._validate_row(rows[0]); self._absent(observed)
        except BaseException as error: remember(error)
        finally:
            if begun and db is not None:
                try: db.execute('ROLLBACK')
                except BaseException as error: remember(error,'rollback')
            if conn is not None:
                try: self._p['charge']('native_close',1)
                except BaseException as error: remember(error,'close_charge')
                try: protocol._close_observed(conn,life_event,sample_id,db.ordinal if db else 0)
                except BaseException as error: remember(error,'close')
                try: need(getattr(conn,'closed',None) is True, 'terminal_driver_still_open')
                except BaseException as error: remember(error,'closed_handle')
            try:
                if authorized:
                    try: self._save(sample_id,'observation',{'binding':self._binding,'sample_id':sample_id,
                        'sample':observed,'sql_events':sql,'lifecycle_events':life,
                        'status':'OBSERVATIONS_ONLY','complete':False})
                    except BaseException as error: remember(error)
                if primary is not None: raise primary
                self._stage='source_recheck'; self._sources()
                result={'binding':copy.deepcopy(self._binding),'sample_id':sample_id,'target_sha256':sha(self._target),
                    'prebinding_reference':original['prebinding']['reference'],'seal_reference':original['seal']['reference'],
                    'observer_connection_reference':connection_proof['reference'],'target_records_sha256':sha(original['records']),
                    'observation_sha256':sha(observed),'observer_events_sha256':sha({'sql':sql,'lifecycle':life}),
                    'status':'TARGET_BACKEND_ABSENT','target_backend_absent_at_sample':True,
                    'target_backend_terminal_verified':True,'target_driver_close_returned':True,
                    'observer_rollback_driver_returned':True,'observer_driver_close_returned':True,
                    'observer_backend_terminal_proven':False,'server_commit_confirmed':None,'server_rollback_confirmed':None,
                    'complete':False,'full_terminal_verified':False,'READY':False,'auth_complete':False,'full_wal':False}
                reference=self._save(sample_id,'result',result)
                return {**result,'reference':reference}
            except BaseException as error:
                remember(error)
                if authorized:
                    try: self._save(sample_id,'failure',{'binding':self._binding,'sample_id':sample_id,'status':'INCOMPLETE',
                        'primary_error':first,'secondary_errors':secondary,'sql_events':sql,'lifecycle_events':life,'complete':False})
                    except BaseException as extra: protocol._secondary(primary,'terminal_failure_record',extra)
                raise
            finally: self._lock.release()
