"""Original imported Store and protocol, optional target provenance; doubles only."""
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
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import store_backend_binding as S
import backend_endpoint_factory as E
import backend_terminal as T
import protocol as P
import native_observation as N
import test_store_backend_binding as Original
import test_original_store_http as HTTP
import test_consumer as C
from test_backend_binding import Fake as BindingFake
from test_backend_terminal import Fake as TerminalFake


class Tests(unittest.TestCase):
    def setUp(self):
        self.t=Original.Tests();self.addCleanup(self.t.doCleanups);self.t.make()
        self.workspace=self.t.workspace;self.actor=self.t.actor;self.key=C.ident(3)
        self.env=SimpleNamespace(state=copy.deepcopy(C.INITIAL),requests={},
            fixture={'member_id':self.actor},step='register')
        self.driver=HTTP.StoreDriver(self.env);self.now=1.0;self.targets=[];self.bindings=[]
        self.artifacts={};self.admissions={};self.write_admissions={};self.events=[];self.charges=[]
        self.wrong_binding=False;self.wrong_scope=False;self.omit_verifier=False;self.foreign_store=False
        self.target_hook=None;self.after_source=None;self.bad_tls=False
        self.req={'action':'register12','data':{'input':{'revision':1,
            'sets':[{'completed':True,'rir':0,'rpe':None,'reps':5}]}}}
        self.t.original.domain=C.domain
        def driver(*args,**kwargs):
            self.assertEqual(kwargs['connect_timeout'],5);self.assertIs(kwargs['prepare_threshold'],None)
            conn=self.driver.connect()
            conn.pgconn.ssl_in_use=not self.bad_tls
            conn.info=SimpleNamespace(get_parameters=lambda:{'host':'localhost','hostaddr':'127.0.0.1',
                'port':'65432','sslmode':'verify-full','sslrootcert':'synthetic-ca'})
            return conn
        patcher=patch.object(self.t.original_base.psycopg,'connect',driver)
        patcher.start();self.addCleanup(patcher.stop)

    def build(self):
        def save(name,data):
            self.assertNotIn(name,self.artifacts);self.artifacts[name]=data
            return hashlib.sha256(data).hexdigest()
        def target(store,original_connect,scope,cost):
            f=BindingFake();f.targets=self.driver.connections;self.current=f
            f.base.update(getattr(self,'binding_override',{}))
            context=copy.deepcopy(scope)
            if self.wrong_scope:context['workspace']=C.ident(90)
            if self.foreign_store:original_connect=self.t.store.connect
            endpoint={'reference':'c'*64,'host':'localhost','hostaddr':'127.0.0.1','port':65432,
                'database_sha256':E.text_sha('synthetic_db'),'role_sha256':E.text_sha('synthetic_actor'),
                'certificate_path_sha256':E.text_sha('synthetic-ca')}
            def admit(s,c):
                receipt={'scope':copy.deepcopy(s),'reference':'d'*64,'deadline_reference':'e'*64,
                    'deadlines':{k:5000 for k in E.DEADLINES},'expires_at':10.0}
                self.admissions[f.base['action_id']]=copy.deepcopy(receipt)
                return receipt
            adapter=E.BackendEndpointFactory(binding=f.base,kind='target',endpoint=endpoint,
                target_scope=context,original_store_class=self.t.original_base.Store,
                original_connect=original_connect,protocol=P,clock=lambda:self.now,providers={
                    'verify_sources':lambda s,p,c,connect:c is self.t.original_base.Store,
                    'admit':admit,'verify_admission':lambda r,s:r==self.admissions.get(f.base['action_id']) and r['scope']==s,
                    'charge':lambda u,n:self.charges.append((u,n)),'save_new':save,
                    'read_back':lambda n:self.artifacts[n]})
            self.targets.append(adapter)
            if self.target_hook:self.target_hook(adapter)
            return adapter
        def binding(store,scope,connect,cost,*,target_adapter):
            f=self.current;providers=f.providers();prior=providers['verify_handle']
            providers['verify_handle']=lambda kind,handle,receipt:(
                target_adapter.verify_handle(kind,handle,receipt) if kind=='target' and not self.omit_verifier
                else (True if kind=='target' else prior(kind,handle,receipt)))
            if self.wrong_binding:f.base['action_id']=C.ident(99)
            wrapper=f.make(connect_target=connect,operation=cost['operation'],
                max_target_sql=cost['target_sql_capacity'],providers=providers)
            self.bindings.append(wrapper)
            return wrapper
        def complete(binding,scope):
            info=binding.terminal_input();f=TerminalFake()
            f.binding=info['binding'];f.target=info['target'];f.observer=info['observer']
            providers=f.providers();prior=providers['verify_original']
            providers['verify_original']=lambda k,p:binding.verify_original(k,p) if k in ('prebinding','seal') else prior(k,p)
            return T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
                runtime={'protocol':P,'native_observation':N},connect=f.connect,providers=providers).observe(info['evidence'])
        def admit(scope,cost):
            value={'scope':copy.deepcopy(scope),'reference':T.sha(scope)}
            self.write_admissions[value['reference']]=copy.deepcopy(value)
            return value
        def source(*args):
            if self.after_source:self.after_source()
            return True
        typ=S.bound_store_type(self.t.original.RegistrationStore,binding_factory=binding,
            complete_read=complete,verify_store_sources=source,target_connect_factory=target,writes={
                'binding_factory':binding,'admit':admit,
                'verify_original':lambda r,s:r==self.write_admissions.get(r['reference']) and r['scope']==s,
                'complete':complete})
        with patch.object(Path,'is_file',return_value=True):
            self.store=typ('synthetic-dsn',self.t.auth,{self.workspace:self.actor},enabled=True,
                observer=lambda e:self.events.append(copy.deepcopy(e)),lifecycle_observer=lambda e:None)
        return self.store

    def write(self,key=None,expected=0,fault=None):
        return self.store.execute(self.workspace,'synthetic-token',key or self.key,expected,self.req,fault)

    def test_original_read_write_replay_and_rollback_keep_actual_call_ids_and_values(self):
        self.build()
        self.assertEqual(self.store.read(self.workspace,'synthetic-token')['version'],0)
        self.assertEqual(self.write()['version'],1)
        self.assertTrue(self.write()['idempotent'])
        with self.assertRaises(self.t.original.Denied):self.write(key=C.ident(9),expected=1,fault='after_receipt')
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(len(self.env.requests),1)
        self.assertEqual([len(c.queries) for c in self.driver.connections],[8,12,8,11])
        self.assertTrue(all(c.closed for c in self.driver.connections))
        for binding in self.bindings:
            info=binding.terminal_input()
            self.assertTrue(any(e['call_id']==info['binding']['call_id'] for e in self.events))
            self.assertEqual(info['target']['pid'],12345)
        self.assertFalse(self.store.backend_observation()['complete'])

    def test_wrong_binding_and_workspace_block_before_auth_or_connect(self):
        for field in ('wrong_binding','wrong_scope'):
            with self.subTest(field=field):
                setattr(self,field,True);self.build()
                with self.assertRaises((E.EndpointFactoryBlocked,S.StoreBindingBlocked)):
                    self.store.read(self.workspace,'synthetic-token')
                self.assertEqual(self.driver.connections,[]);self.assertEqual(self.t.auth_calls,[])
                setattr(self,field,False)

    def test_omitted_target_verifier_cannot_dispatch_target_sql(self):
        self.omit_verifier=True;self.build()
        with self.assertRaises(E.EndpointFactoryBlocked):self.store.read(self.workspace,'synthetic-token')
        self.assertEqual(self.driver.connections[0].queries,[])
        self.assertTrue(self.driver.connections[0].closed)

    def test_wrong_tls_closes_target_before_capture_or_target_query(self):
        self.bad_tls=True;self.build()
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'native_tls'):
            self.store.read(self.workspace,'synthetic-token')
        self.assertEqual(self.driver.connections[0].queries,[])
        self.assertTrue(self.driver.connections[0].closed)
        self.assertEqual(self.charges,[('native_close',1)])

    def test_expiry_blocks_native_connect_after_original_auth(self):
        self.now=11.0;self.build()
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):
            self.store.read(self.workspace,'synthetic-token')
        self.assertEqual(self.driver.connections,[])
        self.assertEqual(self.t.auth_calls,['verify'])

    def test_unknown_commit_is_not_rewritten_as_no_mutation_or_success(self):
        self.build();self.driver.fail=(lambda phase,q:q=='COMMIT',TimeoutError('synthetic unknown commit'))
        with self.assertRaises(TimeoutError):self.write()
        self.assertEqual(self.driver.connections[0].queries[-2:],['COMMIT','ROLLBACK'])
        self.assertTrue(self.driver.connections[0].closed)
        self.assertIsNone(self.store.backend_observation())
        with self.assertRaises(Exception):self.bindings[0].terminal_input()

    def test_original_write_error_stays_primary_when_native_close_fails(self):
        self.build();error=RuntimeError('synthetic primary')
        self.driver.fail=(lambda phase,q:q.startswith('update '),error)
        self.driver.close_error=OSError('synthetic close')
        with self.assertRaises(RuntimeError) as seen:self.write()
        self.assertIs(seen.exception,error)
        self.assertTrue(self.driver.connections[0].closed)
        self.assertIsNone(self.store.backend_observation())

    def test_foreign_instance_connect_is_not_the_original_store_connection(self):
        self.foreign_store=True;self.build()
        with self.assertRaises((E.EndpointFactoryBlocked,S.StoreBindingBlocked)):
            self.store.read(self.workspace,'synthetic-token')
        self.assertEqual(self.driver.connections,[]);self.assertEqual(self.t.auth_calls,[])

    def test_original_connect_mutation_after_factory_blocks_before_auth(self):
        self.target_hook=lambda adapter:setattr(self.t.original_base.Store,'connect',lambda _:None)
        self.build()
        with self.assertRaisesRegex(S.StoreBindingBlocked,'source_changed'):
            self.store.read(self.workspace,'synthetic-token')
        self.assertEqual(self.driver.connections,[]);self.assertEqual(self.t.auth_calls,[])


if __name__=='__main__':unittest.main()
