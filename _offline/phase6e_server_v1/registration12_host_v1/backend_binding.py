"""Opt-in original transaction hook: pre-SQL backend identity and native seal.

No default provider, connection, credential access, admission or server commit
claim. The original protocol chooses the call_id; no frozen producer is changed.
"""
import copy
import hashlib
import json
import threading
import time
import uuid

import backend_terminal as T

PINNED = {**T.PINNED,
    'registration12_host_v1/backend_terminal.py': 'cfc66a636ea3c4a562e447488fbfc7c09f1d51d331b4748ac4cda1726fc08ee7'}
MAX_BYTES = 262144


class BindingBlocked(RuntimeError): pass


def need(condition, code):
    if not condition: raise BindingBlocked(code)


def raw(value): return json.dumps(value,sort_keys=True,separators=(',', ':'),allow_nan=False).encode()
def sha(value): return hashlib.sha256(raw(value)).hexdigest()


def costs(max_target_sql=32):
    need(type(max_target_sql) is int and 3<=max_target_sql<=128, 'binding_sql_reserve')
    events=2*max_target_sql+4
    writes=events+6  # native summary, intent, capture, prebinding, seal, failure
    return {'prebinding_explicit_sql_normal':4,'prebinding_explicit_sql_capacity':4,
        'prebinding_work_sql':3,'prebinding_rollback_reserve':1,
        'target_sql_normal':None,'target_sql_capacity':max_target_sql,'target_rollback_reserve':1,
        'combined_explicit_sql_capacity':4+max_target_sql,
        'target_connect_attempts':1,'target_close_attempts':1,
        'observer_connect_attempts':1,'observer_close_attempts':1,
        'observer_record_calls_max':12,'target_native_records_max':events,
        'artifact_writes_max':writes,'artifact_bytes_max':MAX_BYTES,
        'readback_calls_max':4*writes,'artifact_write_bytes_max':writes*MAX_BYTES,
        'readback_bytes_max':4*writes*MAX_BYTES,'proof_verifications_max':2,
        'source_checks_max':3,'handle_checks_max':2,
        'terminal_absence_sample_sql':0,  # Separate BackendTerminal, not called here.
        'provider_costs':None,'native_internal_sql':None,'physical_scan_bound':None,
        'wallclock_bound':None,'full_wal':None,'complete_budget':False}


class BackendBinding:
    """run(work) uses original protocol.transaction and returns work's value.

    terminal_input() returns {binding,target,observer,evidence} only after an
    original paired/known stream and driver close; verify_original is the actual
    prebinding/seal provider for BackendTerminal (one use per proof).

    Providers: verify_sources(base,pins,runtime,work), admit(base,expected,observer,
    costs), verify_admission(receipt), verify_handle(kind,handle,receipt),
    charge(unit,count), record(event), save_new(name,bytes), read_back(name).
    Admission must bind the supplied concrete factories/handle endpoint, sole
    protocol ownership, no pooling and provider-enforced deadlines. No defaults.
    """
    def __init__(self, *, binding, expected, observer, runtime, connect_target, connect_observer,
                 providers, max_target_sql=32, operation='read'):
        need(type(binding) is dict and set(binding)=={'run_id','action_id','source_sha256','register_sha256'}
             and T.uid(binding['run_id']) and T.uid(binding['action_id'])
             and T.digest(binding['source_sha256']) and T.digest(binding['register_sha256']), 'binding_identity')
        need(type(expected) is dict and set(expected)=={'system_identifier','postmaster_start_us','database','database_oid','role','role_oid'}
             and all(T.micros(expected[k]) for k in ('system_identifier','postmaster_start_us'))
             and all(T.name(expected[k]) for k in ('database','role'))
             and all(T.number(expected[k]) for k in ('database_oid','role_oid')), 'binding_expected')
        need(type(observer) is dict and set(observer)=={'role','role_oid'}
             and T.name(observer['role']) and T.number(observer['role_oid']), 'binding_observer')
        keys={'verify_sources','admit','verify_admission','verify_handle','charge','record','save_new','read_back'}
        need(type(providers) is dict and set(providers)==keys and all(callable(v) for v in providers.values())
             and type(runtime) is dict and set(runtime)=={'protocol','native_observation'}
             and callable(getattr(runtime['protocol'],'transaction',None))
             and callable(getattr(runtime['native_observation'],'NativeObservation',None))
             and callable(connect_target) and callable(connect_observer), 'binding_providers')
        need(type(operation) is str and operation in runtime['native_observation'].OPERATIONS,'binding_operation')
        self._base=copy.deepcopy(binding); self._expected=copy.deepcopy(expected); self._observer=copy.deepcopy(observer)
        self._runtime=dict(runtime); self._p=dict(providers); self._target_connect=connect_target; self._observer_connect=connect_observer
        self._cost=costs(max_target_sql); self._lock=threading.Lock(); self._used=False; self._thread=None
        self._operation=operation; self._cost['target_operation']=operation; self._tainted=False
        self._phase='configuration'; self._binding=None; self._handle=None; self._pgconn=None
        self._native=None; self._admission=None; self._target=None; self._pre=None; self._seal=None
        self._originals={}; self._proofs={}; self._verified=set(); self._count=0
        self._closed=False; self._failed=False; self._failure_saved=False; self._observer_receipt=None
        self._attachment=None; self._attachment_active=False

    def __repr__(self): return '<BackendBinding opt-in original-session no-credentials no-admission>'

    def _save(self, name, value):
        data=raw(value); need(len(data)<=MAX_BYTES,'binding_artifact_bound')
        digest=hashlib.sha256(data).hexdigest()
        need(name not in self._originals, 'binding_duplicate_artifact')
        need(self._p['save_new'](name+'.json',data)==digest,'binding_save_digest')
        need(self._p['read_back'](name+'.json')==data,'binding_readback')
        self._originals[name]=(data,digest)
        return digest

    def _artifact(self, kind, value):
        return self._save('binding-'+self._base['action_id']+'-'+kind,value)

    def _check_originals(self):
        for name,(data,digest) in tuple(self._originals.items()):
            observed=self._p['read_back'](name+'.json')
            need(observed==data and hashlib.sha256(observed).hexdigest()==digest,'binding_original_changed')

    def _sources(self, work):
        need(self._p['verify_sources'](copy.deepcopy(self._base),dict(PINNED),dict(self._runtime),work) is True,
             'binding_sources')

    def _failure(self, error):
        self._failed=True
        self._seal=None; self._proofs.pop('seal',None)
        if self._admission is None or self._failure_saved: return
        self._failure_saved=True
        code=error.args[0] if type(error) is BindingBlocked and len(error.args)==1 else None
        safe=type(code) is str and code.startswith('binding_') and len(code)<=80 and all(c.islower() or c=='_' for c in code)
        try: self._artifact('failure',{'binding':self._binding or self._base,'status':'INCOMPLETE',
            'phase':self._phase,'error_type':code if safe else 'provider_failure',
            'complete':False,'target_sql_charged':self._count})
        except BaseException as extra: self._runtime['protocol']._secondary(error,'binding_failure_record',extra)

    def _target_identity(self):
        h=self._handle
        need(h is not None and h.closed is False and h.autocommit is True,'binding_target_handle')
        pg=h.pgconn
        need(self._pgconn is None or pg is self._pgconn,'binding_target_reset')
        pid=pg.backend_pid
        need(T.number(pid,2147483647) and pg.db==self._expected['database'].encode('ascii')
             and pg.user==self._expected['role'].encode('ascii'),'binding_native_identity')
        return pg,pid

    def _connect(self):
        need(self._binding is not None and self._handle is None,'binding_connect_order')
        self._handle=self._target_connect()
        return self._handle

    def _life(self,event):
        # Original protocol guarantees close even if this observer raises.
        try:
            need(threading.get_ident()==self._thread,'binding_cross_thread')
            phase=(event['event'],event['phase'])
            if phase==('connect','lifecycle_started'):
                need(self._binding is None and T.uid(event['session_id']),'binding_call_id')
                self._binding={**self._base,'call_id':event['session_id']}
                if self._attachment is None: self._p['charge']('native_connect',1)
            need(event['session_id']==self._binding['call_id'],'binding_call_changed')
            if self._attachment is not None: self._attachment[1](copy.deepcopy(event))
            elif phase==('close','lifecycle_started'): self._p['charge']('native_close',1)
            self._native.lifecycle(event)
            if phase==('connect','lifecycle_completed') and event['outcome']=='driver_returned':
                self._capture()
            if phase==('close','lifecycle_completed'):
                self._closed=event['outcome']=='driver_returned' and self._handle is not None and self._handle.closed is True
        except BaseException as error:
            self._tainted=True
            self._failure(error); raise

    def _sql(self,event):
        try:
            self._phase='target_sql'
            need(threading.get_ident()==self._thread,'binding_cross_thread')
            need(self._pre is not None and not self._closed and event['call_id']==self._binding['call_id'],'binding_sql_before_capture')
            need(event['operation']==self._operation,'binding_operation_changed')
            if event['phase']=='started':
                pg,pid=self._target_identity()
                need(pid==self._target['pid'],'binding_target_reset')
                rollback=event['template_sha256']==hashlib.sha256(b'ROLLBACK').hexdigest()
                cap=self._cost['target_sql_capacity'] if rollback else self._cost['target_sql_capacity']-1
                need(self._count<cap,'binding_target_sql_capacity')
                self._count+=1
                if self._attachment is None: self._p['charge']('explicit_sql',1)
            if self._attachment is not None: self._attachment[0](copy.deepcopy(event))
            self._native.sql(event)
        except BaseException as error:
            self._tainted=True
            self._failure(error); raise

    def _capture(self):
        p=self._runtime['protocol']; conn=db=None; begun=False; primary=None; events=[]; life=[]; row=None
        sid=str(uuid.uuid4()); stage='target_handle'; observer_proof=None
        def remember(error,where):
            nonlocal primary,stage
            if primary is None: primary=error; stage=where
            else: p._secondary(primary,'binding_'+where,error)
        def observed(event):
            events.append(copy.deepcopy(event))
            if event['phase']=='started': self._p['charge']('explicit_sql',1)
            self._p['record'](copy.deepcopy(event))
        def lifecycle(event): life.append(copy.deepcopy(event)); self._p['record'](copy.deepcopy(event))
        try:
            self._phase='target_handle'; self._pgconn,pid=self._target_identity()
            need(self._p['verify_handle']('target',self._handle,copy.deepcopy(self._admission)) is True,'binding_target_endpoint')
            stage='observer_connect'; self._p['charge']('native_connect',1)
            start=time.monotonic(); p._lifecycle_event(lifecycle,sid,'connect',start)
            try: conn=self._observer_connect()
            except BaseException as error:
                remember(error,stage)
                try: p._lifecycle_event(lifecycle,sid,'connect',start,completed=True,error=error)
                except BaseException as extra: remember(extra,stage)
                raise
            p._lifecycle_event(lifecycle,sid,'connect',start,completed=True)
            stage='observer_handle'
            need(conn is not self._handle and conn.closed is False and conn.autocommit is True
                 and conn.pgconn is not self._pgconn,'binding_observer_handle')
            need(self._p['verify_handle']('observer',conn,copy.deepcopy(self._admission)) is True,'binding_observer_endpoint')
            db=p.Session(conn,observed,'registration12_backend_prebinding',_call_id=sid)
            stage='begin'; begun=True; db.execute(T.BEGIN)
            stage='show'; need(db.execute(T.SHOW).fetchone()=={'transaction_read_only':'on'},'binding_read_only')
            stage='sample'; rows=db.execute(T.SAMPLE,[self._expected['role_oid'],pid]).fetchmany(2)
            need(type(rows) is list and len(rows)==1 and len(raw(rows))<=4096,'binding_sample_bound')
            # Reuse the pinned terminal's exact metadata shape validator. It does
            # not inspect self or any state, and it performs no provider calls.
            row=T.BackendTerminal._validate_row(self,rows[0])
            stage='identity'
            need(170000<=row['pg_version_num']<180000 and row['in_recovery'] is False
                 and row['tracking'] is True and row['full_visibility'] is True,'binding_visibility')
            need(all(row[k]==self._expected[k] for k in ('system_identifier','postmaster_start_us','database','database_oid')),
                 'binding_server_identity')
            need(row['target_role']==self._expected['role'] and row['target_pid']==pid
                 and row['target_database_oid']==self._expected['database_oid'] and row['target_role_oid']==self._expected['role_oid']
                 and row['target_client_backend'] is True and T.micros(row['target_start_us'])
                 and int(row['target_start_us'])>=int(self._expected['postmaster_start_us'])
                 and row['target_state']=='idle','binding_target_not_original_idle')
            need(row['observer_pid']!=pid and row['observer_pid']==conn.pgconn.backend_pid
                 and row['observer_client_backend'] is True and row['session_role']==row['effective_role']==self._observer['role']
                 and row['observer_role_oid']==self._observer['role_oid']
                 and int(row['observer_start_us'])>int(row['target_start_us']),'binding_independent_observer')
            _,same_pid=self._target_identity(); need(same_pid==pid,'binding_target_reset')
        except BaseException as error: remember(error,stage)
        finally:
            if begun and db is not None:
                try: db.execute('ROLLBACK')
                except BaseException as error: remember(error,'rollback')
            if conn is not None:
                try: self._p['charge']('native_close',1)
                except BaseException as error: remember(error,'close_charge')
                try: p._close_observed(conn,lifecycle,sid,db.ordinal if db else 0)
                except BaseException as error: remember(error,'close')
                try: need(conn.closed is True,'binding_observer_still_open')
                except BaseException as error: remember(error,'closed_handle')
            try:
                observer_proof=self._artifact('capture',{'binding':self._binding,'observer_call_id':sid,'sample':row,
                    'sql_events':events,'lifecycle_events':life,'status':'OBSERVATIONS_ONLY',
                    'observer_backend_terminal_proven':False,'complete':False})
            except BaseException as error: remember(error,'capture_record')
            if primary is not None:
                self._phase=stage; raise primary
        self._phase='prebinding_save'
        _,same_pid=self._target_identity(); need(same_pid==row['target_pid'],'binding_target_reset')
        target={**self._expected,'pid':row['target_pid'],'backend_start_us':row['target_start_us']}
        pre={'binding':copy.deepcopy(self._binding),'target':target,'observer':self._observer,
             'phase':'BEFORE_TARGET_DISPATCH','direct_session':True}
        reference=self._artifact('prebinding',pre)
        self._target=target; self._pre={**copy.deepcopy(pre),'reference':reference}
        self._observer_receipt=observer_proof; self._proofs['prebinding']=copy.deepcopy(self._pre)

    def configuration(self):
        """Non-secret immutable-by-copy identity/capacity, never admission."""
        return {'binding':copy.deepcopy(self._base),'operation':self._operation,
                'max_target_sql':self._cost['target_sql_capacity']}

    def invalidate(self,error):
        """An owning adapter's failed source/after gate revokes usable seals.

        Original events stay intact. Failure diagnostics cannot replace error.
        This grants no retry, refund, cleanup or execution authority.
        """
        need(isinstance(error,BaseException),'binding_invalidation_error')
        self._tainted=True
        self._failure(error)

    def attach(self,work,*,connect_target,sql_observer,lifecycle_observer):
        """Observe an unchanged owner's transaction; do not open a second one.

        work() must use attached_connect/sql/lifecycle. Original observers own
        target precharge (including connect/close), and must be source/admission
        bound. Binding counts the same target dispatches locally WITHOUT charging
        them twice; its own capture still charges its independent provider.
        """
        need(connect_target is self._target_connect,'binding_attachment_factory')
        need(callable(sql_observer) and callable(lifecycle_observer),'binding_attachment_observers')
        return self._run(work,(sql_observer,lifecycle_observer))

    def _attached(self):
        try:
            need(self._attachment_active and self._attachment is not None
                 and threading.get_ident()==self._thread,'binding_attachment_lifetime')
        except BaseException as error:
            self._tainted=True; self._failure(error); raise

    def attached_connect(self):
        self._attached()
        return self._connect()

    def attached_sql(self,event):
        self._attached()
        return self._sql(event)

    def attached_lifecycle(self,event):
        self._attached()
        return self._life(event)

    def run(self,work):
        return self._run(work)

    def _run(self,work,attachment=None):
        need(callable(work),'binding_work')
        need(self._lock.acquire(blocking=False),'binding_parallel')
        if self._used:
            self._lock.release(); raise BindingBlocked('binding_single_use')
        self._used=True; self._thread=threading.get_ident(); primary=None; value=None
        self._attachment=attachment
        if attachment is not None:
            self._cost.update(target_charge_owner='original_observers',original_target_observers_required=True)
        try:
            self._phase='sources'; self._sources(work)
            self._phase='admission'
            receipt=self._p['admit'](copy.deepcopy(self._base),copy.deepcopy(self._expected),copy.deepcopy(self._observer),copy.deepcopy(self._cost))
            need(type(receipt) is dict and set(receipt)=={'binding','endpoint_reference','reference','direct_endpoint',
                'exclusive_target','complete_reservation','connect_timeout_ms','statement_timeout_ms','close_timeout_ms','io_timeout_ms'}
                and receipt['binding']==self._base and T.digest(receipt['endpoint_reference']) and T.digest(receipt['reference'])
                and all(receipt[k] is True for k in ('direct_endpoint','exclusive_target','complete_reservation'))
                and all(T.number(receipt[k],2147483647) for k in ('connect_timeout_ms','statement_timeout_ms','close_timeout_ms','io_timeout_ms')),
                'binding_admission_bounds')
            need(self._p['verify_admission'](copy.deepcopy(receipt)) is True,'binding_original_admission')
            self._admission=copy.deepcopy(receipt)
            self._artifact('intent',{'binding':self._base,'expected':self._expected,'observer':self._observer,
                'admission':self._admission,'costs':self._cost,'query_sha256':hashlib.sha256(T.SAMPLE.encode()).hexdigest()})
            owner=self
            class Journal:
                def save(self,name,value): return owner._save(name,value)
            self._native=self._runtime['native_observation'].NativeObservation(Journal(),run_id=self._base['run_id'],
                action_id=self._base['action_id'],source_sha256=self._base['source_sha256'],max_events=self._cost['target_native_records_max'])
            self._phase='target_transaction'
            if attachment is not None:
                self._attachment_active=True
                value=work()
                need(self._pre is not None,'binding_attached_transaction_missing')
            else:
                with self._runtime['protocol'].transaction(self._connect,self._sql,self._operation,lifecycle_observer=self._life) as session:
                    need(session.call_id==self._binding['call_id'] and session.connection is self._handle,'binding_session_identity')
                    self._phase='target_work'; value=work(session)
        except BaseException as error:
            primary=error; self._failure(error)
        finally:
            self._attachment_active=False
            if self._pre is not None and self._native is not None:
                try:
                    self._phase='seal'
                    need(self._closed and self._handle.closed is True and not self._tainted,'binding_target_not_closed_or_tainted')
                    summary=self._native.finish(expected_sessions=[self._binding['call_id']])
                    session=summary['observation']['sessions'][0]
                    need(session['unconfirmed_dispatches']==0 and session['sql_dispatches']>0
                         and session['close']=='driver_returned','binding_unknown_dispatch')
                    self._check_originals(); self._sources(work)
                    seal={'binding':copy.deepcopy(self._binding),'prebinding_reference':self._pre['reference'],
                          'records_sha256':sha(self._native.records),'producer_quiescent':True,'connection_reusable':False}
                    reference=self._artifact('seal',seal); self._seal={**seal,'reference':reference}
                    self._proofs['seal']=copy.deepcopy(self._seal)
                except BaseException as error:
                    if primary is None: primary=error; self._failure(error)
                    else: self._runtime['protocol']._secondary(primary,'binding_seal',error)
            self._lock.release()
        if primary is not None: raise primary
        return value

    def terminal_input(self):
        need(self._seal is not None and self._closed,'binding_not_sealed')
        result={'binding':self._binding,'target':self._target,'observer':self._observer,
            'evidence':{'prebinding':self._pre,'seal':self._seal,'records':self._native.records}}
        need(len(raw(result['evidence']))<=196608,'binding_terminal_capacity')
        return copy.deepcopy(result)

    def verify_original(self,kind,proof):
        """Own immutable originals only; other kinds require their own provider."""
        need(self._lock.acquire(blocking=False),'binding_parallel')
        try:
            need(self._seal is not None and kind in ('prebinding','seal') and kind not in self._verified,
                 'binding_verification_scope')
            self._verified.add(kind)  # A failed readback cannot be retried.
            need(type(proof) is dict and proof==self._proofs[kind],'binding_proof_changed')
            self._check_originals()
            return True
        finally: self._lock.release()
