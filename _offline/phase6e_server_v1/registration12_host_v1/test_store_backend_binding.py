"""Original Store/RegistrationStore/protocol; only driver/Auth/domain are doubles.

No installed PG driver or real credentials are required. Imports are isolated;
the actual original modules are loaded without editing their source or classes.
Provider originals are immutable in-memory doubles, not live admission proof.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import datetime
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
from types import ModuleType,SimpleNamespace
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
APP=HERE.parent
sys.path[:0]=[str(HERE),str(APP)]
import backend_binding as B
import backend_terminal as T
import store_backend_binding as S
import protocol as P
import native_observation as N
from test_backend_binding import Fake as BindingFake
from test_backend_terminal import Fake as TerminalFake


class Tests(unittest.TestCase):
    def make(self):
        self.fake=BindingFake(); self.reads=[]; self.lives=[]; self.charges=[]; self.binders=[]; self.terminals=[]
        self.sources=[]; self.source_ok=True; self.source_after=False; self.workspaces=[]; self.auth_calls=[]
        self.workspace='71000000-0000-4000-8000-000000000001'
        self.actor='71000000-0000-4000-8000-000000000002'
        self.claim={'sub':self.actor,'session_id':'71000000-0000-4000-8000-000000000003'}
        self.failure=None; self.close_failure=None; self.observe_failure=None; self.life_failure=None
        self.source_mutator=None; self.factory_mutator=None; self.complete_mutator=None
        self.live=True; self.wrong_row=False; self.source_ok=True; self.capacity=9; self.operation='registration12_read'
        owner=self
        class Cursor:
            def __init__(self,value): self.value=value
            def fetchone(self): return copy.deepcopy(self.value)
        def driver_connect(*args,**kwargs):
            self.assertTrue(kwargs['autocommit']); self.assertEqual(kwargs['hostaddr'],'127.0.0.1')
            class Conn:
                def __init__(conn):
                    conn.closed=False;conn.autocommit=True;conn.queries=[]
                    conn.pgconn=SimpleNamespace(backend_pid=12345,db=b'synthetic_db',user=b'synthetic_actor')
                def execute(conn,q,args=None):
                    self.assertFalse(conn.closed)
                    self.assertTrue(any(n.endswith('-prebinding.json') for n in self.fake.f.saved))
                    conn.queries.append(q)
                    if self.failure and self.failure[0](q): raise self.failure[1]
                    if q.startswith('select exists'): return Cursor({'live':self.live})
                    if q.startswith('select *,'):
                        state=json.dumps({'slice':'registration12','revision':0,'consent':True})
                        row={'member_id':self.actor,'state_text':state,'state_sha':hashlib.sha256(state.encode()).hexdigest(),
                             'version':0,'expires_at':datetime.datetime(2099,1,1),'server_now':datetime.datetime(2026,12,11)}
                        return Cursor(None if self.wrong_row else row)
                    return Cursor(None)
                def close(conn):
                    conn.closed=True
                    if self.close_failure: raise self.close_failure
            conn=Conn();self.fake.targets.append(conn);return conn
        psycopg=ModuleType('psycopg');psycopg.connect=driver_connect
        rows=ModuleType('psycopg.rows');rows.dict_row=object()
        conninfo=ModuleType('psycopg.conninfo');conninfo.conninfo_to_dict=lambda _: {'host':'localhost','sslmode':'verify-full','sslrootcert':'synthetic-ca'}
        modules=patch.dict(sys.modules,{'psycopg':psycopg,'psycopg.rows':rows,'psycopg.conninfo':conninfo})
        modules.start();self.addCleanup(modules.stop)
        for name in ('store','registration_store'):
            spec=importlib.util.spec_from_file_location(name,APP/(name+'.py'));module=importlib.util.module_from_spec(spec)
            sys.modules[name]=module;spec.loader.exec_module(module)
            if name=='store': self.original_base=module
            else: self.original=module
        self.original.domain=lambda action,**kw: {'original_projection_call':action,'state':kw['state']}
        class Auth:
            def verify(_,token):
                owner.auth_calls.append('verify')
                return copy.deepcopy(owner.claim)
        self.auth=Auth()
        def sql(event):
            self.reads.append(copy.deepcopy(event))
            if event['phase']=='started': self.charges.append(('explicit_sql',1))
            if self.observe_failure and self.observe_failure[0](event): raise self.observe_failure[1]
        def lifecycle(event):
            self.lives.append(copy.deepcopy(event))
            if event['phase']=='lifecycle_started': self.charges.append(('native_'+event['event'],1))
            if self.life_failure and self.life_failure[0](event): raise self.life_failure[1]
        self.sql=sql;self.lifecycle=lifecycle
        def verify(cls,methods,hooks):
            self.sources.append(cls)
            for name,digest in hooks['pins'].items(): self.assertEqual(hashlib.sha256((APP/name).read_bytes()).hexdigest(),digest)
            self.assertIs(cls,self.original.RegistrationStore)
            self.assertIs(methods['read'],cls.read);self.assertIs(hooks['sql_observer'],sql)
            self.assertEqual(Path(methods['read'].__code__.co_filename).resolve(),(APP/'registration_store.py').resolve())
            with self.assertRaises(TypeError): methods['read']=None
            if self.source_mutator: self.source_mutator()
            return self.source_ok and (not self.source_after or len(self.sources)<4)
        def factory(store,workspace,connect,cost):
            self.workspaces.append(workspace)
            self.assertEqual(cost,S.costs());self.assertIs(connect.__func__,self.original_base.Store.connect)
            providers=self.fake.providers()
            # Capture owns only its extra IO. Target events charge the original
            # consumer callbacks above, exactly once before driver dispatch.
            providers['charge']=lambda unit,n:self.charges.append((unit,n))
            b=self.fake.make(connect_target=connect,operation=self.operation,max_target_sql=self.capacity,providers=providers)
            self.binders.append(b)
            if self.factory_mutator: self.factory_mutator(store,b)
            return b
        def complete(binding,scope):
            self.assertEqual(scope['workspace'],self.workspace)
            self.assertEqual(scope['operation'],'registration12_read')
            info=binding.terminal_input(); f=TerminalFake()
            f.binding=info['binding'];f.target=info['target'];f.observer=info['observer']
            p=f.providers();prior=p['verify_original']
            p['verify_original']=lambda kind,value: binding.verify_original(kind,value) if kind in ('prebinding','seal') else prior(kind,value)
            p['charge']=lambda unit,n:self.charges.append((unit,n))
            terminal=T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
                runtime={'protocol':P,'native_observation':N},connect=f.connect,providers=p)
            self.terminals.append(f)
            if self.complete_mutator: self.complete_mutator(f)
            return terminal.observe(info['evidence'])
        self.factory=factory;self.complete=complete;self.verify=verify
        bound=S.bound_store_type(self.original.RegistrationStore,binding_factory=factory,complete_read=complete,verify_store_sources=verify)
        with patch.object(Path,'is_file',return_value=True):
            self.store=bound('synthetic-dsn',self.auth,{self.workspace:self.actor},enabled=True,observer=sql,lifecycle_observer=lifecycle)
        return self.store

    def read(self): return self.store.read(self.workspace,'synthetic-token')

    def test_original_class_no_constructor_providers_and_one_original_transaction(self):
        store=self.make(); self.assertEqual(self.sources,[]);self.assertEqual(self.auth_calls,[]);self.assertEqual(self.fake.targets,[])
        result=self.read();self.assertEqual(result['actor'],self.actor);self.assertEqual(result['version'],0)
        self.assertEqual(result['state']['original_projection_call'],'registration_view')
        self.assertEqual(len(self.fake.targets),1);queries=self.fake.targets[0].queries
        self.assertEqual(len(queries),8);self.assertEqual(queries[:2],['BEGIN','set transaction read only']);self.assertEqual(queries[-1],'COMMIT')
        self.assertEqual(self.auth_calls,['verify']);self.assertEqual(len(self.sources),4)
        info=self.binders[0].terminal_input();sid=info['binding']['call_id']
        self.assertEqual({e['call_id'] for e in self.reads},{sid});self.assertEqual({e['session_id'] for e in self.lives},{sid})
        self.assertEqual(len(self.reads),16);self.assertEqual(len(self.lives),4)
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),16)
        self.assertEqual(sum(n for u,n in self.charges if u=='native_connect'),3)
        self.assertEqual(sum(n for u,n in self.charges if u=='native_close'),3)
        self.assertEqual(len(self.fake.f.sql),4);self.assertEqual(len(self.terminals[0].sql),4)
        self.assertFalse(any('synthetic-token' in data.decode() or 'synthetic-dsn' in data.decode()
                             for data in self.fake.f.saved.values()))
        observed=store.backend_observation();self.assertFalse(observed['complete'] or observed['observer_backend_terminal_proven'] or observed['full_wal'])
        observed['complete']=True;self.assertFalse(store.backend_observation()['complete'])

    def test_class_substitution_missing_verifier_and_patched_method_block_before_auth(self):
        self.make()
        with self.assertRaisesRegex(S.StoreBindingBlocked,'providers'):
            S.bound_store_type(self.original.RegistrationStore,binding_factory=self.factory,complete_read=self.complete,verify_store_sources=None)
        self.source_ok=False
        with self.assertRaisesRegex(S.StoreBindingBlocked,'sources'):self.read()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.binders,[])
        self.source_ok=True
        with patch.object(self.original.RegistrationStore,'read',lambda *a:None):
            with self.assertRaisesRegex(S.StoreBindingBlocked,'source_changed'):self.read()
        self.assertEqual(self.auth_calls,[])

    def test_wrong_capacity_and_operation_refused_before_auth(self):
        for capacity,operation in ((8,'registration12_read'),(9,'read')):
            with self.subTest(capacity=capacity,operation=operation):
                self.make();self.capacity=capacity;self.operation=operation
                with self.assertRaisesRegex(S.StoreBindingBlocked,'capacity_or_operation'):self.read()
                self.assertEqual(self.auth_calls,[]);self.assertEqual(self.fake.targets,[])

    def test_factory_replacing_original_instance_method_is_refused_before_auth(self):
        self.make();self.factory_mutator=lambda store,b:setattr(store,'bind',lambda *a:None)
        with self.assertRaisesRegex(S.StoreBindingBlocked,'methods_changed'):self.read()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.fake.targets,[])

    def test_denied_actor_has_no_target_or_observer_or_terminal(self):
        self.make();self.claim['sub']='71000000-0000-4000-8000-000000000099'
        with self.assertRaisesRegex(self.original.Denied,'workspace_denied'):self.read()
        self.assertEqual(self.auth_calls,['verify']);self.assertEqual(self.fake.targets,[]);self.assertEqual(self.fake.f.connections,[])
        self.assertEqual(self.terminals,[]);self.assertEqual(self.charges,[])

    def test_capture_failure_closes_original_handle_without_target_sql(self):
        self.make();self.fake.f.fail_sql=T.SAMPLE
        with self.assertRaises(TimeoutError) as got:self.read()
        self.assertIs(got.exception,self.fake.f.error);self.assertEqual(self.fake.targets[0].queries,[])
        self.assertTrue(self.fake.targets[0].closed);self.assertEqual(self.terminals,[])

    def test_original_semantic_denial_keeps_error_with_known_rollback_and_terminal(self):
        self.make();self.live=False
        with self.assertRaisesRegex(self.original.Denied,'session_expired_or_revoked'):self.read()
        self.assertEqual(len(self.fake.targets[0].queries),4);self.assertEqual(self.fake.targets[0].queries[-1],'ROLLBACK')
        self.assertEqual(len(self.terminals),1);self.assertFalse(self.store.backend_observation()['complete'])

    def test_unknown_commit_is_charged_once_and_rollback_uses_ninth_slot(self):
        self.make();error=TimeoutError('synthetic unknown commit');self.failure=(lambda q:q=='COMMIT',error)
        with self.assertRaises(TimeoutError) as got:self.read()
        self.assertIs(got.exception,error);self.assertEqual(len(self.fake.targets[0].queries),9)
        self.assertEqual(self.fake.targets[0].queries[-2:],['COMMIT','ROLLBACK'])
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),13)
        self.assertEqual(self.terminals,[]);self.assertIsNone(self.store.backend_observation())

    def test_unknown_read_primary_survives_rollback_close_and_observer_failure(self):
        self.make();error=TimeoutError('synthetic primary')
        self.failure=(lambda q:q.startswith('select *,') or q=='ROLLBACK',error)
        self.close_failure=OSError('synthetic close')
        # Fail completed-observation only for the row and rollback, not BEGIN.
        self.observe_failure=(lambda e:e['phase']=='completed' and e['ordinal']>=7,ValueError('synthetic record'))
        with self.assertRaises(TimeoutError) as got:self.read()
        self.assertIs(got.exception,error);self.assertTrue(P.secondary_failures(error));self.assertTrue(self.fake.targets[0].closed)
        self.assertEqual(self.terminals,[])

    def test_original_observer_start_failure_prevents_target_dispatch(self):
        self.make();error=ValueError('synthetic precharge denied');self.observe_failure=(lambda e:e['phase']=='started',error)
        with self.assertRaises(ValueError) as got:self.read()
        self.assertIs(got.exception,error);self.assertEqual(self.fake.targets[0].queries,[]);self.assertTrue(self.fake.targets[0].closed)
        self.assertEqual(self.terminals,[])

    def test_terminal_failure_after_committed_read_preserves_failure_not_success(self):
        self.make();self.complete_mutator=lambda f:setattr(f,'fail_sql',T.SAMPLE)
        with self.assertRaises(TimeoutError):self.read()
        self.assertEqual(len(self.fake.targets[0].queries),8);self.assertTrue(self.fake.targets[0].closed)
        self.assertIsNone(self.store.backend_observation())

    def test_original_denial_remains_primary_when_terminal_also_fails(self):
        self.make();self.live=False;self.complete_mutator=lambda f:setattr(f,'fail_sql',T.SAMPLE)
        with self.assertRaisesRegex(self.original.Denied,'session_expired_or_revoked') as got:self.read()
        self.assertTrue(any(e['phase']=='store_binding_after' for e in P.secondary_failures(got.exception)))

    def test_source_change_after_read_blocks_completion(self):
        self.make();self.source_after=True
        with self.assertRaisesRegex(S.StoreBindingBlocked,'sources'):self.read()
        self.assertEqual(len(self.fake.targets[0].queries),8);self.assertEqual(self.terminals,[])
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'):self.binders[0].terminal_input()

    def test_no_write_or_unattached_connect_and_no_forged_complete(self):
        self.make()
        with self.assertRaisesRegex(S.StoreBindingBlocked,'read_only_scope'):self.store.execute('unused')
        with self.assertRaisesRegex(S.StoreBindingBlocked,'outside_read'):self.store.connect()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.fake.targets,[])
        bound=S.bound_store_type(self.original.RegistrationStore,binding_factory=self.factory,
            complete_read=lambda *a:{'complete':True},verify_store_sources=self.verify)
        with patch.object(Path,'is_file',return_value=True):
            self.store=bound('synthetic',self.auth,{self.workspace:self.actor},enabled=True,observer=self.sql,lifecycle_observer=self.lifecycle)
        with self.assertRaisesRegex(S.StoreBindingBlocked,'terminal_scope'):self.read()
        self.assertIsNone(self.store.backend_observation())

    def test_original_handle_mismatch_is_blocked_before_auth(self):
        self.make();self.factory_mutator=lambda store,b:setattr(b,'_target_connect',lambda:None)
        with self.assertRaisesRegex(B.BindingBlocked,'attachment_factory'):self.read()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.fake.targets,[])

    def test_missing_consumer_observers_refused_before_factory(self):
        self.make();self.store._backend_sql=None
        with self.assertRaisesRegex(S.StoreBindingBlocked,'observers'):self.read()
        self.assertEqual(self.binders,[]);self.assertEqual(self.auth_calls,[])

    def test_second_read_requires_fresh_binding_and_keeps_distinct_original_calls(self):
        self.make();self.read();first=self.binders[0].terminal_input()
        self.fake=BindingFake();self.read();second=self.binders[1].terminal_input()
        self.assertNotEqual(first['binding']['call_id'],second['binding']['call_id'])
        self.assertNotEqual(first['binding']['action_id'],second['binding']['action_id'])
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),32)
        self.assertEqual(self.store.backend_observation()['binding'],second['binding'])

    def test_reentrant_read_refused_before_second_factory_and_original_read_can_finish(self):
        self.make()
        def reenter(store,binding):
            with self.assertRaisesRegex(S.StoreBindingBlocked,'parallel'):self.read()
        self.factory_mutator=reenter;self.read()
        self.assertEqual(len(self.binders),1);self.assertEqual(len(self.fake.targets),1)

    def test_wrong_protocol_alias_and_reused_binding_are_not_a_second_transaction(self):
        self.make();globals_=self.original.RegistrationStore.read.__globals__
        with patch.dict(globals_,{'transaction':lambda *a:None}):
            with self.assertRaisesRegex(S.StoreBindingBlocked,'protocol_changed'):self.read()
        self.assertEqual(self.auth_calls,[])
        self.read();binding=self.binders[0]
        with self.assertRaisesRegex(B.BindingBlocked,'single_use'):
            binding.attach(lambda:None,connect_target=binding._target_connect,
                           sql_observer=self.sql,lifecycle_observer=self.lifecycle)
        self.assertEqual(len(self.fake.targets),1)


if __name__=='__main__':unittest.main()
