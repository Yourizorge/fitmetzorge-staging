"""Opt-in local endpoint challenge and guarded original context export.

No discovery, credentials, accounts, default authorization or automatic execution.
Uses the existing Store/LocalAuth/Session implementations supplied by a source-
verifying operator. Local doubles test wiring, never establish real admission.
"""
import copy
import hashlib
import json
import math
from pathlib import Path
import re
import threading
import uuid

QUERY = """select current_database() database, current_user db_role,
 current_setting('server_version_num')::int pg_version_num,
 (select system_identifier::text from pg_control_system()) system_identifier,
 (select ssl from pg_stat_ssl where pid=pg_backend_pid()) ssl,
 exists(select 1 from auth.sessions where id=%s::uuid and user_id=%s::uuid
 and coalesce(not_after,'infinity'::timestamptz)>now()) session_live"""


class EndpointBlocked(RuntimeError): pass


def need(condition, code):
    if not condition: raise EndpointBlocked(code)


def raw(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)+'\n').encode()


def sha(value): return hashlib.sha256(value).hexdigest()


def uid(value):
    try: return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError): return False


def sources():
    here = Path(__file__).resolve().parent
    return {str(p.relative_to(here.parent)).replace('\\','/'): sha(p.read_bytes()) for p in
            (Path(__file__), here/'loopback_binding.py', here.parent/'store.py',
             here.parent/'protocol.py', here.parent/'selected_auth_bootstrap.py')}


def costs():
    return {'auth_http': 1, 'explicit_sql_max': 4, 'fresh_connections': 1,
            'driver_closes': 1, 'inspection_commands': 3,
            'context_export_sql': 0, 'internal_auth_sql': None,
            'native_startup_close_sql': None, 'full_wal': False}


class EndpointContext:
    """Parent supplies an original stack identity and fresh validated inspection.

    authorize verifies original run/permission/source/stack receipts AND reserves
    costs before entry. inspect_owned returns loopback_binding.validate output;
    identity must come from an independent original stack receipt, not this query.
    A token is only held in memory until the original context has been compared.
    This facade can be passed as bootstrap to HostComposition.run; verify_route
    must be this object's callback. It never bypasses original bootstrap checks.
    """
    def __init__(self, *, binding, identity, runtime, inspect_owned, authorize,
                 verify_sources, expected_sources, charge, record, save_new,
                 read_back, clock, ttl=30):
        need(type(binding) is dict and set(binding)=={'run_id','source_commit','source_sha256'}
             and uid(binding['run_id']) and re.fullmatch('[a-f0-9]{40}',binding['source_commit'])
             and re.fullmatch('[a-f0-9]{64}',binding['source_sha256']), 'endpoint_binding')
        need(type(identity) is dict and set(identity)=={'database','db_role','pg_version_num','system_identifier'}
             and all(type(identity[k]) is str and re.fullmatch('[a-zA-Z0-9_]{1,63}',identity[k])
                     for k in ('database','db_role'))
             and type(identity['pg_version_num']) is int and 170000<=identity['pg_version_num']<180000
             and type(identity['system_identifier']) is str
             and re.fullmatch('[0-9]{1,20}',identity['system_identifier']), 'endpoint_identity')
        need(type(runtime) is dict and set(runtime)=={'Store','LocalAuth','protocol'}
             and all(callable(v) for v in (inspect_owned,authorize,verify_sources,charge,record,save_new,read_back,clock))
             and type(ttl) is int and 0<ttl<=30, 'endpoint_configuration')
        need(expected_sources==sources(), 'endpoint_source_inventory')
        self.binding=copy.deepcopy(binding); self.identity=copy.deepcopy(identity)
        self.runtime=runtime; self.inspect=inspect_owned; self.authorize=authorize
        self.verify_sources=verify_sources; self.expected_sources=copy.deepcopy(expected_sources)
        self.charge=charge; self.record=record; self.save_new=save_new; self.read_back=read_back
        self.clock=clock; self.ttl=ttl; self.lock=threading.Lock()
        self.used=False; self.prepared=False; self.exported=False; self.exporting=False
        self.failure=None; self.proof=None; self.token=None; self.base=None; self.bootstrap=None

    def __repr__(self): return '<EndpointContext private-handles redacted no-admission>'

    def _time(self):
        value=self.clock()
        need(type(value) in (int,float) and math.isfinite(value), 'endpoint_clock')
        return value

    def _sources(self):
        need(self.expected_sources==sources() and self.verify_sources(self.binding,self.expected_sources,self.runtime) is True,
             'endpoint_sources')

    def _save(self, suffix, value):
        name=self.binding['run_id']+'-endpoint-'+suffix+'.json'; data=raw(value)
        need(len(data)<=16384, 'endpoint_export_size')
        need(self.save_new(name,data)==sha(data) and self.read_back(name)==data, 'endpoint_readback')
        return name,sha(data)

    def diagnostics(self):
        need(self.bootstrap is not None, 'endpoint_not_prepared')
        return self.bootstrap.diagnostics()

    def prepare(self, bootstrap, base, *, token, claim):
        need(self.lock.acquire(blocking=False), 'endpoint_parallel')
        connection=session=None; begun=False; primary=None; phase='preflight'
        try:
            need(not self.used, 'endpoint_single_use'); self.used=True
            self._sources()
            need(type(base) is dict and set(base)=={'dsn','auth','admin','playwright'}
                 and isinstance(base['auth'],self.runtime['LocalAuth'])
                 and type(base['admin']) is self.runtime['protocol'].Session, 'endpoint_base')
            need(type(token) is str and 0<len(token)<=16384 and type(claim) is dict
                 and set(claim)=={'sub','session_id'} and all(uid(v) for v in claim.values()), 'endpoint_challenge')
            diag=bootstrap.diagnostics()
            need(diag['binding']==self.binding and diag['bootstrap_complete'] is True and diag['closed'] is False
                 and diag['roles']['b']['actor_sha256']==sha(claim['sub'].encode())
                 and diag['roles']['b']['session_verified'] is True
                 and diag['roles']['b']['outcome_unknown'] is False, 'endpoint_bootstrap')
            # The external original verifier owns admission and full cleanup reserve.
            need(self.authorize(self.binding,self.identity,costs()) is True, 'endpoint_not_authorized')
            self.start=self._time()
            phase='inspection'; self.charge('docker_inspection',3); inspected=self.inspect()
            need(type(inspected) is dict and inspected.get('status')=='INSPECTION_BINDING_ONLY'
                 and inspected.get('auth_url')=='http://127.0.0.1:59999'
                 and inspected.get('pg_hostaddr')=='127.0.0.1'
                 and inspected.get('required_sslmode')=='verify-full'
                 and type(inspected.get('inspection_sha256')) is str
                 and re.fullmatch('[a-f0-9]{64}',inspected['inspection_sha256'])
                 and base['auth'].url==inspected['auth_url'], 'endpoint_inspection')
            self.inspection=copy.deepcopy(inspected)
            self._save('intent',{'binding':self.binding,'query_sha256':sha(QUERY.encode()),
                'source_hashes':self.expected_sources,'inspection_sha256':inspected['inspection_sha256'],
                'identity_sha256':sha(raw(self.identity)), 'costs':costs(),'status':'INTENT_ONLY'})
            phase='auth_request'
            self.charge('auth_http',1)
            self.record({'phase':phase,'state':'started'})
            # Separate original client: consumer's Auth phase budget is untouched.
            verified=self.runtime['LocalAuth'](inspected['auth_url']).verify(token)
            self.record({'phase':phase,'state':'returned'})
            need(verified==claim, 'endpoint_auth_identity')
            phase='native_configuration'
            store=self.runtime['Store'](base['dsn'],base['auth'],enabled=True)
            phase='native_connect'; self.charge('native_connect',1)
            self.record({'phase':phase,'state':'started'})
            connection=store.connect()
            self.record({'phase':phase,'state':'returned'})
            settings=connection.info.get_parameters()
            need(connection.pgconn.ssl_in_use is True and settings.get('sslmode')=='verify-full'
                 and settings.get('sslrootcert') and settings.get('host') in ('localhost','127.0.0.1')
                 and settings.get('hostaddr')=='127.0.0.1'
                 and str(settings.get('port'))==str(inspected['pg_port']), 'endpoint_tls_parameters')
            def observed(event):
                if event['phase']=='started': self.charge('explicit_sql',1)
                self.record(event)
            session=self.runtime['protocol'].Session(connection,observed,'registration12_endpoint')
            phase='begin'; begun=True; session.execute('BEGIN TRANSACTION READ ONLY')
            phase='read_only'
            need(session.execute('SHOW transaction_read_only').fetchone()=={'transaction_read_only':'on'},
                 'endpoint_read_only')
            phase='identity_query'
            value=session.execute(QUERY,[claim['session_id'],claim['sub']]).fetchone()
            need(type(value) is dict and set(value)==set(self.identity)|{'ssl','session_live'}
                 and all(type(value[k]) is type(v) and value[k]==v for k,v in self.identity.items())
                 and value['ssl'] is True and value['session_live'] is True, 'endpoint_database_identity')
            need(self.start<=self._time()<=self.start+self.ttl, 'endpoint_expired')
        except BaseException as error: primary=error
        finally:
            if begun and session is not None:
                try: session.execute('ROLLBACK')
                except BaseException as error:
                    if primary is None: primary=error; phase='rollback'
                    else: self.runtime['protocol']._secondary(primary,'endpoint_rollback',error)
            if connection is not None:
                try:
                    self.charge('native_close',1)
                except BaseException as error:
                    if primary is None: primary=error; phase='close_accounting'
                    else: self.runtime['protocol']._secondary(primary,'endpoint_close_accounting',error)
                try: self.runtime['protocol']._close_observed(connection,self.record,
                    session.call_id if session else self.binding['run_id'],session.ordinal if session else 0)
                except BaseException as error:
                    if primary is None: primary=error; phase='close'
                    else: self.runtime['protocol']._secondary(primary,'endpoint_close',error)
            try:
                if primary is not None:
                    self.failure={'phase':phase,'status':'INCOMPLETE'}
                    try: self._save('failure',{'binding':self.binding,**self.failure})
                    except BaseException as error: self.runtime['protocol']._secondary(primary,'endpoint_failure_save',error)
                    raise primary
                self._sources()
                need(self.start<=self._time()<=self.start+self.ttl, 'endpoint_expired')
                self.proof={'binding':self.binding,'status':'ENDPOINT_OBSERVED','READY':False,
                    'query_sha256':sha(QUERY.encode()),'inspection_sha256':self.inspection['inspection_sha256'],
                    'identity_sha256':sha(raw(self.identity)),'actor_sha256':sha(claim['sub'].encode()),
                    'session_sha256':sha(claim['session_id'].encode()),'read_only':True,'rolled_back':True,
                    'driver_close_returned':True,'backend_terminal_proven':False,
                    'expires_at':self.start+self.ttl,'full_wal':False}
                self.proof_name,self.proof_sha=self._save('result',self.proof)
                self.base=dict(base); self.bootstrap=bootstrap; self.token=token; self.claim=dict(claim)
                self.prepared=True
                return copy.deepcopy(self.proof)
            finally: self.lock.release()

    def verify_route(self, binding, auth):
        need(self.exporting and self.prepared and not self.exported, 'endpoint_export_lifetime')
        self._sources()
        need(binding==self.binding and auth is self.base['auth'] and auth.url==self.inspection['auth_url'],
             'endpoint_context_binding')
        need(self.start<=self._time()<=self.proof['expires_at'], 'endpoint_expired')
        need(self.read_back(self.proof_name)==raw(self.proof), 'endpoint_proof_changed')
        need(self.start<=self._time()<=self.proof['expires_at'], 'endpoint_expired')
        return True

    def context(self, base, *, verify_route):
        need(self.lock.acquire(blocking=False), 'endpoint_parallel')
        try:
            need(self.prepared and not self.exported and verify_route==self.verify_route, 'endpoint_context_callback')
            need(type(base) is dict and set(base)==set(self.base) and base['dsn']==self.base['dsn']
                 and all(base[k] is self.base[k] for k in ('auth','admin','playwright')), 'endpoint_context_handles')
            self.exporting=True
            context=self.bootstrap.context(base,verify_route=self.verify_route)
            need(context['tokens']['b']==self.token and context['claims']['b']==self.claim, 'endpoint_export_challenge')
            need(self.start<=self._time()<=self.proof['expires_at'], 'endpoint_expired')
            return context
        finally:
            self.exported=True; self.exporting=False; self.token=None
            self.lock.release()
