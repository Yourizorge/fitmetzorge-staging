"""One admitted original Store.connect for an explicit target or observer.

No default authority, added SQL, transport retry or deadline invention.
Construction is inert. Authentic providers must bind the Store/driver/runtime,
endpoint, complete reservation and ENFORCED deadline originals. Positive numbers
alone are not deadline evidence. Source verification includes driver provenance:
metadata alone cannot distinguish a direct fresh session from an arbitrary pool.
"""
import copy
import hashlib
import json
import math
import re
import sys
import threading
import uuid
from types import MethodType

import backend_terminal as T

PINNED={**T.PINNED,'store.py':'ae9c3ca9ee0545f2f14bf3642cf6a605088d18002de08417cd683d06184978c7'}
TARGET_PINNED={**PINNED,'registration_store.py':'254c3de235907877ba91b5f32132c4e532183a198e463b2e1562a991d156021e'}
DEADLINES=('connect_timeout_ms','statement_timeout_ms','close_timeout_ms','io_timeout_ms')
MAX_BYTES=16384


class EndpointFactoryBlocked(RuntimeError): pass


def need(condition,code):
    if not condition: raise EndpointFactoryBlocked(code)


def raw(value): return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()
def sha(value): return hashlib.sha256(raw(value)).hexdigest()
def text_sha(value):
    need(type(value) in (str,bytes),'endpoint_metadata_type')
    return hashlib.sha256(value.encode() if type(value) is str else value).hexdigest()


def _target_capacity(scope):
    need(type(scope) is dict and T.uid(scope.get('workspace')),'endpoint_target_scope')
    if scope.get('operation')=='registration12_read':
        need(set(scope)=={'workspace','operation'},'endpoint_target_scope')
        return 9
    need(set(scope)=={'workspace','request_id','expected','payload_sha256','action','operation','fault'}
         and scope['operation']=='registration12_write' and scope['action']=='register12'
         and T.uid(scope['request_id']) and type(scope['expected']) is int and 0<=scope['expected']<=250
         and T.digest(scope['payload_sha256']) and scope['fault'] in (None,'after_receipt'),
         'endpoint_target_scope')
    return 13


def costs():
    # All kinds consume the EXISTING connection/close slots; configuration
    # checks are pure and add no provider operation. Target SQL remains charged
    # and capped by the original Store observers/Binding (read 9, write 13).
    return {'explicit_sql':0,'connect_attempts':1,'close_attempts':1,
        'native_connect_charged_by':'original_binding_or_terminal',
        'native_close_charged_by':'factory_only_before_handoff_otherwise_original_owner',
        'artifact_writes_max':4,'artifact_bytes_max':MAX_BYTES,'readbacks_max':12,
        'artifact_write_bytes_max':4*MAX_BYTES,'readback_bytes_max':12*MAX_BYTES,
        'source_checks_max':5,'admission_verifications_max':3,
        'provider_costs':None,'internal_sql':None,'wallclock_bound':None,
        'server_terminal_proven':False,'complete_budget':False}


class _Handle:
    """Private owned facade. SQL is forbidden until this factory verifies it.

    Native PGconn is exposed only for existing source-verified metadata readers;
    admission must forbid unmanaged raw PGconn dispatch/reset, as in Binding.
    """
    def __init__(self,owner): self._owner=owner
    @property
    def closed(self): return self._owner._native.closed
    @property
    def autocommit(self): return self._owner._native.autocommit
    @property
    def pgconn(self): return self._owner._native.pgconn
    @property
    def info(self): return self._owner._native.info
    def execute(self,*args,**kwargs):
        owner=self._owner
        need(threading.get_ident()==owner._thread,'endpoint_thread')
        # Only the original literal safety rollback bypasses expiry/taint. It
        # remains single-attempt, owned, same-PGconn, and previously verified.
        rollback=(len(args) in (1,2) and type(args[0]) is str and args[0]=='ROLLBACK'
                  and (len(args)==1 or args[1] is None) and not kwargs)
        if rollback:
            need(owner._ever_verified and not owner._rollback_attempted and not owner._close_attempted
                 and not self.closed and owner._native.pgconn is owner._pgconn,'endpoint_rollback_scope')
            owner._rollback_attempted=True
        else:
            try:
                owner._stage='sql_dispatch'
                need(owner._verified and not owner._failed and not owner._rollback_attempted
                     and not owner._close_attempted and not self.closed,'endpoint_sql_unverified')
                owner._class_current();owner._fresh()
                need(owner._metadata_now()==owner._metadata,'endpoint_metadata_changed')
                owner._fresh()
            except BaseException as error:owner._failure(error);raise
        owner._sql_count+=1
        try:return owner._native.execute(*args,**kwargs)
        except BaseException as error:
            owner._stage='rollback' if rollback else 'sql_driver'
            owner._failure(error);raise
    def close(self): return self._owner._close()


class BackendEndpointFactory:
    """Single-use original connection factory with bounded immutable provenance.

    providers:
      verify_sources(scope,pins,original_store_class,original_connect) -> True
      admit(scope,costs) -> {scope,reference,deadline_reference,deadlines,expires_at}
      verify_admission(receipt,scope) -> True (original admission + actual
          enforced-deadline readback, not self-consistent caller metadata)
      charge(unit,n), save_new(name,bytes)->sha256, read_back(name)->bytes

    clock and expires_at use the same monotonic scale. Caller owns precharge of
    the existing native connect slot. This factory charges an existing close slot
    only when it must close a newly owned handle BEFORE returning it. Once handed
    off, Binding/Terminal retain their original unconditional close path.

    Target-only target_scope is EXACT original technical metadata: read has
    workspace/operation; write additionally request_id/expected/payload_sha256/
    action/fault. No token or registration data is accepted. Before connect,
    verify_configuration(Binding.configuration(), technical_scope) must pass.
    It is a reusable PURE identity/capacity check, never admission. The original
    admission provider receives target_scope too and must authenticate it.
    Binding alone supplies the original protocol call-ID/prebinding/seal; this
    factory's artifact UUID is not a transaction ID or a consumer witness.
    """
    def __init__(self,*,binding,kind,endpoint,original_store_class,original_connect,protocol,providers,clock,target_scope=None):
        keys={'run_id','action_id','source_sha256','register_sha256'}|({'call_id'} if kind=='terminal' else set())
        need(kind in ('observer','terminal','target') and type(binding) is dict and set(binding)==keys
             and all(T.uid(binding[k]) for k in keys if k.endswith('_id'))
             and T.digest(binding['source_sha256']) and T.digest(binding['register_sha256']),'endpoint_binding')
        need(type(endpoint) is dict and set(endpoint)=={'reference','host','hostaddr','port','database_sha256',
             'role_sha256','certificate_path_sha256'} and endpoint['host'] in ('localhost','127.0.0.1')
             and endpoint['hostaddr']=='127.0.0.1' and type(endpoint['port']) is int and 0<endpoint['port']<65536
             and all(T.digest(endpoint[k]) for k in ('reference','database_sha256','role_sha256','certificate_path_sha256')),
             'endpoint_expected')
        need(isinstance(original_store_class,type) and original_store_class.__name__=='Store'
             and original_store_class.__module__=='store' and isinstance(original_connect,MethodType)
             and original_connect.__func__ is original_store_class.connect
             and isinstance(original_connect.__self__,original_store_class),'endpoint_original_connect')
        required={'verify_sources','admit','verify_admission','charge','save_new','read_back'}
        need(type(providers) is dict and set(providers)==required and all(callable(v) for v in providers.values())
             and callable(clock) and callable(getattr(protocol,'_secondary',None)),'endpoint_providers')
        self._scope={'binding':copy.deepcopy(binding),'kind':kind,'endpoint':copy.deepcopy(endpoint)}
        self._target_config=None;self._configuration_verified=False
        if kind=='target':
            capacity=_target_capacity(target_scope)
            self._scope['target_scope']=copy.deepcopy(target_scope)
            self._target_config={'binding':copy.deepcopy(binding),'operation':target_scope['operation'],
                                 'max_target_sql':capacity}
        else:need(target_scope is None,'endpoint_target_scope')
        self._class=original_store_class;self._connect=original_connect;self._code=original_connect.__func__.__code__
        self._dsn=original_connect.__self__.dsn  # Private comparison only; never evidence.
        self._p=dict(providers);self._protocol=protocol;self._clock=clock;self._last_time=None
        self._id=str(uuid.uuid4());self._lock=threading.Lock();self._used=False;self._thread=None
        self._native=None;self._handle=None;self._pgconn=None;self._owned=False;self._transferred=False
        self._close_attempted=False;self._verified=False;self._verify_attempted=False;self._proof_attempted=False
        self._ever_verified=False;self._rollback_attempted=False
        self._failed=False;self._failure_saved=False;self._receipt=None;self._metadata=None;self._proof=None
        self._sql_count=0;self._originals={};self._stage='configuration'

    def __repr__(self): return '<BackendEndpointFactory original-provenance no-credentials>'

    def configuration(self):
        """Inert immutable-by-copy scope. No provider/clock/handle observation."""
        return copy.deepcopy(self._scope)

    def uses_original_connect(self,connect):
        """Identity check, not source verification or admission."""
        return (isinstance(connect,MethodType) and connect.__self__ is self._connect.__self__
                and connect.__func__ is self._connect.__func__)

    def verify_configuration(self,config,technical_scope):
        """Reusable before IO and after close; never verifies server outcome."""
        need(self._scope['kind']=='target','endpoint_target_only')
        try:
            capacity=_target_capacity(technical_scope)
            need(type(config) is dict and set(config)=={'binding','operation','max_target_sql'}
                 and type(config['max_target_sql']) is int and config['max_target_sql']==capacity
                 and config==self._target_config and technical_scope==self._scope['target_scope'],
                 'endpoint_target_configuration')
        except BaseException:
            self._configuration_verified=False
            raise
        self._configuration_verified=True
        return True

    def _time(self):
        now=self._clock()
        need(type(now) in (int,float) and math.isfinite(now) and now>=0
             and (self._last_time is None or now>=self._last_time),'endpoint_clock')
        self._last_time=now
        return now

    def _fresh(self):
        need(self._receipt is not None and self._time()<self._receipt['expires_at'],'endpoint_expired')

    def _class_current(self):
        need(self._scope['kind']!='target' or self._configuration_verified,'endpoint_target_configuration_required')
        need(sys.modules.get('store') is not None and sys.modules['store'].Store is self._class
             and self._class.connect is self._connect.__func__ and self._class.connect.__code__ is self._code
             and self._connect.__self__.dsn==self._dsn,
             'endpoint_source_changed')

    def _sources(self):
        self._class_current()
        pins=TARGET_PINNED if self._scope['kind']=='target' else PINNED
        need(self._p['verify_sources'](copy.deepcopy(self._scope),dict(pins),self._class,self._connect) is True,
             'endpoint_sources')
        self._class_current()

    def _save(self,kind,value):
        data=raw(value);need(len(data)<=MAX_BYTES,'endpoint_artifact_bound')
        name='endpoint-'+self._id+'-'+kind+'.json';need(name not in self._originals,'endpoint_artifact_reuse')
        digest=hashlib.sha256(data).hexdigest()
        need(self._p['save_new'](name,data)==digest,'endpoint_save_digest')
        need(self._p['read_back'](name)==data,'endpoint_readback')
        self._originals[name]=data
        return digest

    def _read_originals(self):
        for name,data in tuple(self._originals.items()):
            need(self._p['read_back'](name)==data,'endpoint_original_changed')

    def _admission(self):
        need(self._p['verify_admission'](copy.deepcopy(self._receipt),copy.deepcopy(self._scope)) is True,
             'endpoint_original_admission')
        self._fresh()

    def _metadata_now(self):
        conn=self._native;e=self._scope['endpoint']
        need(conn.closed is False and conn.autocommit is True,'endpoint_handle_state')
        pg=conn.pgconn
        need(self._pgconn is None or pg is self._pgconn,'endpoint_handle_reset')
        need(pg.ssl_in_use is True and T.number(pg.backend_pid,2147483647),'endpoint_native_tls')
        # Existing endpoint_context uses the same safe libpq parameters. Never
        # persist the dictionary, connection string, username or exception text.
        params=conn.info.get_parameters()
        need(params.get('sslmode')=='verify-full' and params.get('host')==e['host']
             and params.get('hostaddr')==e['hostaddr'] and str(params.get('port'))==str(e['port'])
             and type(params.get('sslrootcert')) is str and bool(params['sslrootcert'])
             and text_sha(params['sslrootcert'])==e['certificate_path_sha256'],'endpoint_tls_endpoint')
        need(text_sha(pg.db)==e['database_sha256'] and text_sha(pg.user)==e['role_sha256'],
             'endpoint_database_role')
        self._pgconn=pg
        return {'pid':pg.backend_pid,'tls':True,'endpoint_reference':e['reference'],
                'database_sha256':e['database_sha256'],'role_sha256':e['role_sha256'],
                'certificate_path_sha256':e['certificate_path_sha256']}

    def _close(self):
        need(self._owned and not self._close_attempted,'endpoint_close_scope')
        self._close_attempted=True
        return self._native.close()

    def _failure(self,error):
        self._failed=True;self._verified=False
        if self._receipt is None or self._failure_saved:return
        self._failure_saved=True
        code=error.args[0] if type(error) is EndpointFactoryBlocked and len(error.args)==1 else None
        if type(code) is not str or not re.fullmatch('endpoint_[a-z_]{1,64}',code):code='provider_failure'
        try:self._save('failure',{'scope':self._scope,'stage':self._stage,'error_type':code,
            'handed_off':self._transferred,'owned_handle':self._owned,'close_attempted':self._close_attempted,
            'server_terminal_proven':False,'complete':False})
        except BaseException as extra:self._protocol._secondary(error,'endpoint_failure_record',extra)

    def connect(self):
        need(self._lock.acquire(blocking=False),'endpoint_parallel')
        if self._used:self._lock.release();raise EndpointFactoryBlocked('endpoint_single_use')
        self._used=True;self._thread=threading.get_ident()
        try:
            need(self._scope['kind']!='target' or self._configuration_verified,'endpoint_target_configuration_required')
            self._stage='sources';self._sources()
            self._stage='admission';receipt=self._p['admit'](copy.deepcopy(self._scope),costs())
            need(type(receipt) is dict and set(receipt)=={'scope','reference','deadline_reference','deadlines','expires_at'}
                 and receipt['scope']==self._scope and T.digest(receipt['reference']) and T.digest(receipt['deadline_reference'])
                 and type(receipt['deadlines']) is dict and set(receipt['deadlines'])==set(DEADLINES)
                 and all(T.number(receipt['deadlines'][k],2147483647) for k in DEADLINES)
                 and type(receipt['expires_at']) in (int,float) and math.isfinite(receipt['expires_at']),
                 'endpoint_admission_shape')
            self._receipt=copy.deepcopy(receipt);self._admission()
            self._stage='intent';self._save('intent',{'scope':self._scope,'admission':self._receipt,'costs':costs()})
            self._stage='source_before_connect';self._sources();self._fresh()
            self._stage='connect';self._native=self._connect()
            # One marker on the owned handle, not a global/unbounded handle list.
            need(not hasattr(self._native,'_fmz_endpoint_factory_owner'),'endpoint_reused_handle')
            self._owned=True;self._native._fmz_endpoint_factory_owner=self._id
            self._handle=_Handle(self)
            self._stage='metadata';self._metadata=self._metadata_now()
            self._stage='source_after';self._sources();self._fresh()
            self._stage='creation_readback';self._save('created',{'scope':self._scope,'metadata':self._metadata,
                'admission_reference':self._receipt['reference'],'explicit_sql_dispatched':0,'complete':False})
            self._class_current();self._fresh();self._transferred=True
            return self._handle
        except BaseException as error:
            if self._owned and not self._close_attempted:
                try:self._p['charge']('native_close',1)
                except BaseException as extra:self._protocol._secondary(error,'endpoint_close_charge',extra)
                try:self._close()
                except BaseException as extra:self._protocol._secondary(error,'endpoint_close',extra)
            self._failure(error);raise
        finally:self._lock.release()

    def _check(self,handle):
        need(self._transferred and not self._failed and handle is self._handle and self._sql_count==0,
             'endpoint_handle_provenance')
        need(threading.get_ident()==self._thread,'endpoint_thread')
        self._sources();self._admission();self._read_originals()
        need(self._metadata_now()==self._metadata,'endpoint_metadata_changed')
        self._class_current();self._fresh()

    def verify_handle(self,kind,handle,admission):
        need(not self._verify_attempted,'endpoint_verification_single_use');self._verify_attempted=True
        try:
            self._stage='binding_handle'
            expected_kind=self._scope['kind']
            need(expected_kind in ('observer','target') and kind==expected_kind,
                 'endpoint_target_only' if expected_kind=='target' else 'endpoint_observer_only')
            if expected_kind=='target':
                need(self._configuration_verified,'endpoint_target_configuration_required')
                need(type(admission) is dict and set(admission)=={'binding','endpoint_reference','reference',
                     'direct_endpoint','exclusive_target','complete_reservation',*DEADLINES}
                     and all(admission[k] is True for k in ('direct_endpoint','exclusive_target','complete_reservation'))
                     and T.digest(admission['reference']),'endpoint_binding_admission')
            self._check(handle)
            need(type(admission) is dict and admission.get('binding')==self._scope['binding']
                 and admission.get('endpoint_reference')==self._scope['endpoint']['reference']
                 and all(admission.get(k)==self._receipt['deadlines'][k] for k in DEADLINES),
                 'endpoint_binding_admission')
            self._save('verified',{'scope':self._scope,'metadata':self._metadata,'kind':expected_kind,'complete':False})
            self._class_current();self._fresh();self._verified=True;self._ever_verified=True
            return True
        except BaseException as error:self._failure(error);raise

    def verify_connection(self,handle,request):
        need(not self._verify_attempted,'endpoint_verification_single_use');self._verify_attempted=True
        try:
            self._stage='terminal_handle'
            need(self._scope['kind']=='terminal','endpoint_terminal_only');self._check(handle)
            need(type(request) is dict and set(request)=={'binding','target','observer','sample_id'}
                 and request['binding']==self._scope['binding'] and T.uid(request['sample_id'])
                 and type(request['target']) is dict and type(request['observer']) is dict
                 and text_sha(request['target'].get('database'))==self._scope['endpoint']['database_sha256']
                 and text_sha(request['observer'].get('role'))==self._scope['endpoint']['role_sha256'],
                 'endpoint_terminal_request')
            proof={'request_sha256':T.sha(request),'fresh':True,'direct_session':True,
                   'same_server_endpoint':True,'prior_sql_dispatches':0}
            reference=self._save('verified',{'scope':self._scope,'metadata':self._metadata,'proof':proof,'complete':False})
            self._fresh();self._proof={**proof,'reference':reference}
            return copy.deepcopy(self._proof)
        except BaseException as error:self._failure(error);raise

    def verify_original(self,kind,proof):
        need(not self._proof_attempted,'endpoint_proof_single_use');self._proof_attempted=True
        try:
            self._stage='terminal_original'
            need(kind=='observer_connection' and self._scope['kind']=='terminal' and self._proof is not None
                 and type(proof) is dict and proof==self._proof,'endpoint_original_scope')
            self._check(self._handle);self._verified=True;self._ever_verified=True
            return True
        except BaseException as error:self._failure(error);raise
