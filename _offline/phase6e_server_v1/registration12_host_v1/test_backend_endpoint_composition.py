"""Original Store.connect + Binding/Terminal; driver/admission doubles only."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import backend_binding as B
import backend_terminal as T
import backend_endpoint_factory as E
import native_observation as N
import protocol as P
from test_backend_binding import Fake as BindingFake
from test_backend_terminal import Fake as TerminalFake
import test_store_backend_binding as StoreTests


class Tests(unittest.TestCase):
    def setUp(self):
        self.store_tests=StoreTests.Tests();self.addCleanup(self.store_tests.doCleanups)
        self.store_tests.make()  # Original modules; no connect/SQL at construction.
        self.module=self.store_tests.original_base
        self.drivers={};self.options=[];self.artifacts={};self.receipts={}
        self.charges=[];self.now=1.0;self.factories=[]
        def driver(dsn,**options):
            self.options.append(options)
            self.assertEqual(options,{'hostaddr':'127.0.0.1','autocommit':True,
                'row_factory':self.module.dict_row,'prepare_threshold':None,
                'connect_timeout':5,'options':'-c statement_timeout=5000 -c lock_timeout=1000'})
            conn=self.drivers[dsn]()
            conn.pgconn=SimpleNamespace(backend_pid=22222,db=b'synthetic_db',
                user=b'synthetic_observer',ssl_in_use=True)
            conn.info=SimpleNamespace(get_parameters=lambda:{
                'host':'localhost','hostaddr':'127.0.0.1','port':'65432',
                'sslmode':'verify-full','sslrootcert':'synthetic-ca',
                'password':'NEVER_EXPORT_SYNTHETIC_SECRET'})
            if getattr(self,'bad_tls',False):conn.pgconn.ssl_in_use=False
            return conn
        self.patch=patch.object(self.module.psycopg,'connect',driver)
        self.patch.start();self.addCleanup(self.patch.stop)

    def factory(self,kind,binding,connect):
        name='synthetic-'+kind
        self.drivers[name]=connect
        with patch.object(Path,'is_file',return_value=True):
            store=self.module.Store(name,self.store_tests.auth,enabled=True)
        endpoint={'reference':'c'*64,'host':'localhost','hostaddr':'127.0.0.1','port':65432,
            'database_sha256':E.text_sha('synthetic_db'),'role_sha256':E.text_sha('synthetic_observer'),
            'certificate_path_sha256':E.text_sha('synthetic-ca')}
        def save(name,data):
            self.assertNotIn(name,self.artifacts)
            self.artifacts[name]=data
            return hashlib.sha256(data).hexdigest()
        def admit(scope,costs):
            value={'scope':copy.deepcopy(scope),'reference':'d'*64,'deadline_reference':'e'*64,
                'deadlines':{k:5000 for k in E.DEADLINES},'expires_at':10.0}
            self.receipts[kind]=copy.deepcopy(value)
            return value
        def sources(scope,pins,cls,connect):
            self.assertIs(cls,self.module.Store)
            self.assertIs(connect.__func__,self.module.Store.connect)
            self.assertTrue(all(hashlib.sha256((HERE.parent/p).read_bytes()).hexdigest()==h
                                for p,h in pins.items()))
            return True  # Explicit original-authority double, not real admission.
        factory=E.BackendEndpointFactory(binding=binding,kind=kind,endpoint=endpoint,
            original_store_class=self.module.Store,original_connect=store.connect,protocol=P,
            providers={'verify_sources':sources,'admit':admit,
                'verify_admission':lambda receipt,scope:receipt==self.receipts.get(kind) and receipt['scope']==scope,
                'charge':lambda u,n:self.charges.append((u,n)),'save_new':save,
                'read_back':lambda n:self.artifacts[n]},clock=lambda:self.now)
        self.factories.append(factory)
        return factory

    def binding(self):
        f=BindingFake()
        factory=self.factory('observer',f.base,f.observer_connect)
        providers=f.providers();prior=providers['verify_handle']
        providers['verify_handle']=lambda kind,handle,receipt:(
            factory.verify_handle(kind,handle,receipt) if kind=='observer'
            else prior(kind,handle,receipt))
        wrapper=f.make(connect_observer=factory.connect,providers=providers)
        return f,factory,wrapper

    def terminal(self,wrapper,*,bad_request=False):
        info=wrapper.terminal_input();f=TerminalFake()
        f.binding=info['binding'];f.target=info['target'];f.observer=info['observer']
        factory=self.factory('terminal',info['binding'],f.connect)
        providers=f.providers()
        providers['verify_connection']=factory.verify_connection
        providers['verify_original']=lambda kind,value:(
            factory.verify_original(kind,value) if kind=='observer_connection'
            else wrapper.verify_original(kind,value))
        if bad_request:
            verify=providers['verify_connection']
            def wrong(handle,request):
                request=copy.deepcopy(request);request['binding']['register_sha256']='f'*64
                return verify(handle,request)
            providers['verify_connection']=wrong
        terminal=T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
            runtime={'protocol':P,'native_observation':N},connect=factory.connect,providers=providers)
        return f,factory,terminal,info

    def test_original_store_factory_composes_capture_and_post_close_terminal(self):
        f,factory,wrapper=self.binding()
        self.assertEqual(self.options,[])
        self.assertEqual(wrapper.run(f.work),{'synthetic':True})
        end,terminal_factory,terminal,info=self.terminal(wrapper)
        result=terminal.observe(info['evidence'])
        self.assertEqual(result['status'],'TARGET_BACKEND_ABSENT')
        self.assertFalse(result['complete'] or result['full_wal'] or result['READY'])
        self.assertEqual(len(f.target_sql)+len(f.f.sql)+len(end.sql),11)
        self.assertEqual(len(self.options),2)
        self.assertTrue(all(c.closed for c in f.targets+f.f.connections+end.connections))
        self.assertEqual(self.charges,[])  # Original callers own normal closes.
        exported=b'\n'.join(self.artifacts.values())
        self.assertNotIn(b'NEVER_EXPORT_SYNTHETIC_SECRET',exported)
        self.assertNotIn(b'synthetic_observer',exported)
        self.assertEqual(len([n for n in self.artifacts if n.endswith('-verified.json')]),2)

    def test_capture_tls_rejection_closes_owned_observer_and_target_without_sql(self):
        self.bad_tls=True;f,factory,wrapper=self.binding()
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'native_tls'):wrapper.run(f.work)
        self.assertEqual(f.target_sql,[]);self.assertEqual(f.f.sql,[])
        self.assertTrue(f.targets[0].closed and f.f.connections[0].closed)
        self.assertEqual(self.charges,[('native_close',1)])
        with self.assertRaises(B.BindingBlocked):wrapper.terminal_input()

    def test_terminal_request_mismatch_stops_before_observer_sql_and_closes(self):
        f,factory,wrapper=self.binding();wrapper.run(f.work)
        end,terminal_factory,terminal,info=self.terminal(wrapper,bad_request=True)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'terminal_request'):
            terminal.observe(info['evidence'])
        self.assertEqual(end.sql,[]);self.assertTrue(end.connections[0].closed)
        self.assertEqual(self.charges,[])
        self.assertTrue(any(n.endswith('-failure.json') for n in end.saved))

    def test_expired_factory_blocks_original_connect_not_previous_target_history(self):
        f,factory,wrapper=self.binding();wrapper.run(f.work)
        end,terminal_factory,terminal,info=self.terminal(wrapper)
        self.now=11.0
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):
            terminal.observe(info['evidence'])
        self.assertEqual(len(self.options),1)
        self.assertEqual(end.connections,[]);self.assertEqual(end.sql,[])
        self.assertTrue(f.targets[0].closed)

    def test_original_failure_survives_owned_observer_close_failure(self):
        self.bad_tls=True;f,factory,wrapper=self.binding();f.f.fail_close=True
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'native_tls') as seen:
            wrapper.run(f.work)
        self.assertTrue(f.targets[0].closed and f.f.connections[0].closed)
        self.assertEqual(self.charges,[('native_close',1)])
        self.assertEqual(f.target_sql,[])
        self.assertTrue(seen.exception.__dict__)

    def test_expiry_after_begin_blocks_next_query_but_preserves_safety_rollback(self):
        f,factory,wrapper=self.binding();wrapper.run(f.work)
        end,terminal_factory,terminal,info=self.terminal(wrapper)
        original=self.drivers['synthetic-terminal']
        def expires_during_read():
            conn=original();execute=conn.execute
            def query(q,args=None):
                result=execute(q,args)
                if q==T.SHOW:self.now=11.0
                return result
            conn.execute=query
            return conn
        self.drivers['synthetic-terminal']=expires_during_read
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):
            terminal.observe(info['evidence'])
        self.assertEqual([q for q,args in end.sql],[T.BEGIN,T.SHOW,'ROLLBACK'])
        self.assertTrue(end.connections[0].closed)
        self.assertTrue(any(n.endswith('-failure.json') for n in end.saved))

    def test_metadata_change_after_begin_is_not_a_valid_terminal_sample(self):
        f,factory,wrapper=self.binding();wrapper.run(f.work)
        end,terminal_factory,terminal,info=self.terminal(wrapper)
        original=self.drivers['synthetic-terminal']
        def changes_during_read():
            conn=original();execute=conn.execute
            def query(q,args=None):
                result=execute(q,args)
                if q==T.SHOW:conn.pgconn.backend_pid+=1
                return result
            conn.execute=query
            return conn
        self.drivers['synthetic-terminal']=changes_during_read
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'metadata_changed'):
            terminal.observe(info['evidence'])
        self.assertNotIn(T.SAMPLE,[q for q,args in end.sql])
        self.assertTrue(end.connections[0].closed)


if __name__=='__main__':unittest.main()
