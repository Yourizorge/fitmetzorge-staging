"""Original Store.connect, immutable-authority and driver doubles; no real IO.

No installed PG driver, credentials, endpoint or runtime admission is used.
Authority doubles authenticate separately held originals, never the factory's
own provenance artifacts. Passing these tests cannot attest a real provider.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import backend_endpoint_factory as E
import backend_terminal as T
import backend_binding as B
import protocol as P
from test_backend_terminal import Fake as TerminalFake
from test_backend_binding import Fake as BindingFake


class Tests(unittest.TestCase):
    def setUp(self):
        self.fake=TerminalFake();self.now=1.0;self.saved={};self.originals={};self.calls=[];self.charges=[]
        self.options=[];self.closes=0;self.counts={'sources':0,'admissions':0,'writes':0,'reads':0}
        self.source_ok=True;self.admission_ok=True;self.on_source=None;self.on_admit=None
        self.on_read=None;self.on_driver=None;self.charge_error=None;self.save_error=None;self.native=None
        self.params={'host':'localhost','hostaddr':'127.0.0.1','port':'65432','sslmode':'verify-full',
            'sslrootcert':'PRIVATE-SYNTHETIC-CA','password':'PRIVATE-SYNTHETIC-PASSWORD'}
        psycopg=ModuleType('psycopg');psycopg.connect=self.driver
        rows=ModuleType('psycopg.rows');rows.dict_row=object()
        info=ModuleType('psycopg.conninfo');info.conninfo_to_dict=lambda _:dict(self.params)
        modules=patch.dict(sys.modules,{'psycopg':psycopg,'psycopg.rows':rows,'psycopg.conninfo':info})
        modules.start();self.addCleanup(modules.stop)
        spec=importlib.util.spec_from_file_location('store',HERE.parent/'store.py')
        self.module=importlib.util.module_from_spec(spec);sys.modules['store']=self.module;spec.loader.exec_module(self.module)
        with patch.object(Path,'is_file',return_value=True):
            self.store=self.module.Store('PRIVATE-SYNTHETIC-DSN',object(),enabled=True)
        self.binding={k:v for k,v in self.fake.binding.items() if k!='call_id'}
        self.endpoint={'reference':'c'*64,'host':'localhost','hostaddr':'127.0.0.1','port':65432,
            'database_sha256':E.text_sha('synthetic_db'),'role_sha256':E.text_sha('synthetic_observer'),
            'certificate_path_sha256':E.text_sha('PRIVATE-SYNTHETIC-CA')}

    def driver(self,dsn,**options):
        self.options.append((dsn,options));conn=self.fake.connect()
        conn.pgconn=SimpleNamespace(backend_pid=22222,db=b'synthetic_db',user=b'synthetic_observer',ssl_in_use=True)
        conn.info=SimpleNamespace(get_parameters=lambda:dict(self.params))
        execute=conn.execute
        def dispatch(q,args=None):
            if q=='BEGIN':self.fake.sql.append((q,args));return None
            return execute(q,args)
        conn.execute=dispatch
        close=conn.close
        def closed():self.closes+=1;return close()
        conn.close=closed;self.native=conn
        if self.on_driver:self.on_driver(conn)
        return conn

    def sources(self,scope,pins,cls,connect):
        self.counts['sources']+=1;self.calls.append('sources')
        self.assertIs(cls,self.module.Store);self.assertIs(connect.__func__,self.module.Store.connect)
        for name,digest in pins.items():
            self.assertEqual(hashlib.sha256((HERE.parent/name).read_bytes()).hexdigest(),digest)
        if self.on_source:self.on_source()
        return self.source_ok

    def admit(self,scope,cost):
        self.calls.append('admit');self.assertEqual(cost,E.costs())
        receipt={'scope':copy.deepcopy(scope),'reference':'d'*64,'deadline_reference':'e'*64,
            'deadlines':{k:5000 for k in E.DEADLINES},'expires_at':10.0}
        self.originals[receipt['reference']]=copy.deepcopy(receipt)
        if self.on_admit:self.on_admit(receipt)
        return receipt

    def authenticate(self,receipt,scope):
        self.counts['admissions']+=1
        return self.admission_ok and self.originals.get(receipt['reference'])==receipt and receipt['scope']==scope

    def save(self,name,data):
        self.counts['writes']+=1
        if self.save_error:raise self.save_error
        self.assertNotIn(name,self.saved);self.saved[name]=data
        return hashlib.sha256(data).hexdigest()

    def read(self,name):
        self.counts['reads']+=1
        if self.on_read:self.on_read(name)
        return self.saved[name]

    def charge(self,unit,count):
        self.charges.append((unit,count))
        if self.charge_error:raise self.charge_error

    def make(self,kind='observer',**override):
        args={'binding':self.fake.binding if kind=='terminal' else self.binding,'kind':kind,
            'endpoint':self.endpoint,'original_store_class':self.module.Store,'original_connect':self.store.connect,
            'protocol':P,'clock':lambda:self.now,'providers':{'verify_sources':self.sources,'admit':self.admit,
                'verify_admission':self.authenticate,'charge':self.charge,'save_new':self.save,'read_back':self.read}}
        args.update(override);return E.BackendEndpointFactory(**args)

    def binding_admission(self):
        return {'binding':copy.deepcopy(self.binding),'endpoint_reference':self.endpoint['reference'],
            **{k:5000 for k in E.DEADLINES}}

    def verified(self):
        factory=self.make();handle=factory.connect()
        self.assertTrue(factory.verify_handle('observer',handle,self.binding_admission()))
        return factory,handle

    def request(self):
        return {'binding':copy.deepcopy(self.fake.binding),'target':copy.deepcopy(self.fake.target),
            'observer':copy.deepcopy(self.fake.observer),'sample_id':self.fake.binding['action_id']}

    def failure(self):
        return next(json.loads(v) for n,v in self.saved.items() if n.endswith('-failure.json'))

    def test_constructor_inert_and_mandatory_authority(self):
        self.make();self.assertEqual(self.calls,[]);self.assertEqual(self.options,[]);self.assertEqual(self.saved,{})
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'providers'):self.make(providers={})
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'target_scope'):self.make(kind='target')
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'original_connect'):
            self.make(original_connect=lambda:self.store.connect())
        self.assertEqual(self.options,[])

    def test_original_connect_options_and_no_extra_sql_or_normal_close_charge(self):
        factory,handle=self.verified()
        self.assertEqual(self.fake.sql,[])
        self.assertEqual(self.options[0][1],{'hostaddr':'127.0.0.1','autocommit':True,
            'row_factory':self.module.dict_row,'prepare_threshold':None,'connect_timeout':5,
            'options':'-c statement_timeout=5000 -c lock_timeout=1000'})
        handle.execute(T.BEGIN);handle.execute('ROLLBACK');handle.close()
        self.assertEqual([q for q,a in self.fake.sql],[T.BEGIN,'ROLLBACK'])
        self.assertEqual(self.closes,1);self.assertEqual(self.charges,[])
        for data in self.saved.values():
            for secret in (b'PRIVATE-',b'synthetic_db',b'synthetic_observer'):self.assertNotIn(secret,data)
        self.assertFalse(E.costs()['complete_budget']);self.assertIsNone(E.costs()['wallclock_bound'])

    def test_no_sql_before_verification_or_target_attestation(self):
        factory=self.make();handle=factory.connect()
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sql_unverified'):handle.execute(T.BEGIN)
        self.assertEqual(self.fake.sql,[]);handle.close()
        other=self.make();handle=other.connect()
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'observer_only'):
            other.verify_handle('target',handle,self.binding_admission())
        self.assertEqual(self.fake.sql,[]);handle.close()

    def test_self_consistent_receipt_is_not_original_authority(self):
        self.on_admit=lambda receipt:receipt.update(deadline_reference='f'*64)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'original_admission'):self.make().connect()
        self.assertEqual(self.options,[]);self.assertEqual(self.fake.sql,[])

    def test_source_gate_denial_before_any_connection(self):
        self.source_ok=False
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sources'):self.make().connect()
        self.assertEqual(self.options,[])

    def test_admit_source_drift_stops_before_connect(self):
        original=self.module.Store.connect
        self.on_admit=lambda receipt:setattr(self.module.Store,'connect',lambda store:None)
        factory=self.make()
        try:
            with self.assertRaisesRegex(E.EndpointFactoryBlocked,'source_changed'):factory.connect()
        finally:self.module.Store.connect=original
        self.assertEqual(self.options,[])

    def test_intent_readback_configuration_drift_stops_before_connect(self):
        self.on_read=lambda name:setattr(self.store,'dsn','OTHER-SYNTHETIC-DSN')
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'source_changed'):self.make().connect()
        self.assertEqual(self.options,[])

    def test_source_callback_cannot_change_method_after_verifying(self):
        original=self.module.Store.connect
        self.on_source=lambda:setattr(self.module.Store,'connect',lambda store:None)
        factory=self.make()
        try:
            with self.assertRaisesRegex(E.EndpointFactoryBlocked,'source_changed'):factory.connect()
        finally:self.module.Store.connect=original
        self.assertEqual(self.options,[])

    def test_tls_endpoint_role_and_closed_handle_rejected_before_handoff(self):
        mutations=[lambda c:setattr(c.pgconn,'ssl_in_use',False),
            lambda c:self.params.update(host='foreign.invalid'),lambda c:self.params.update(hostaddr='192.0.2.1'),
            lambda c:self.params.update(port='9999'),lambda c:self.params.update(sslmode='require'),
            lambda c:self.params.update(sslrootcert='OTHER-CA'),lambda c:setattr(c.pgconn,'db',b'other'),
            lambda c:setattr(c.pgconn,'user',b'other'),lambda c:setattr(c,'closed',True),
            lambda c:setattr(c,'autocommit',False)]
        original=dict(self.params)
        for mutate in mutations:
            with self.subTest(mutation=mutations.index(mutate)):
                self.params=dict(original);self.on_driver=mutate
                before=self.closes
                with self.assertRaises(E.EndpointFactoryBlocked):self.make().connect()
                self.assertEqual(self.closes,before+1);self.assertEqual(self.fake.sql,[])
        self.assertEqual(self.charges,[('native_close',1)]*len(mutations))

    def test_foreign_binding_and_substituted_handle_cannot_verify(self):
        for mode in ('binding','handle','deadline'):
            with self.subTest(mode=mode):
                factory=self.make();handle=factory.connect();admission=self.binding_admission()
                if mode=='binding':admission['binding']['source_sha256']='f'*64
                if mode=='deadline':admission['io_timeout_ms']+=1
                with self.assertRaises(E.EndpointFactoryBlocked):
                    factory.verify_handle('observer',object() if mode=='handle' else handle,admission)
                self.assertEqual(self.fake.sql,[]);handle.close()
        self.assertEqual(self.charges,[])  # Original caller owns handed-off handles.

    def test_expired_before_connect_and_expiring_inside_readback(self):
        self.now=11
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):self.make().connect()
        self.assertEqual(self.options,[])
        self.now=1;self.on_read=lambda name:setattr(self,'now',11)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):self.make().connect()
        self.assertEqual(self.options,[])

    def test_expired_after_connect_closes_new_handle_no_sql(self):
        self.on_driver=lambda c:setattr(self,'now',11)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):self.make().connect()
        self.assertEqual(self.closes,1);self.assertEqual(self.fake.sql,[])
        self.assertEqual(self.charges,[('native_close',1)])

    def test_expired_after_verification_blocks_work_but_allows_one_safety_rollback(self):
        factory,handle=self.verified();handle.execute(T.BEGIN);self.now=11
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):handle.execute(T.SHOW)
        handle.execute('ROLLBACK')
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'rollback_scope'):handle.execute('ROLLBACK')
        handle.close();self.assertEqual([q for q,a in self.fake.sql],[T.BEGIN,'ROLLBACK'])
        self.assertEqual(self.failure()['stage'],'sql_dispatch');self.assertEqual(self.failure()['error_type'],'endpoint_expired')

    def test_changed_pid_after_verification_blocks_work_retains_safety_rollback(self):
        factory,handle=self.verified();handle.execute(T.BEGIN);self.native.pgconn.backend_pid+=1
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'metadata_changed'):handle.execute(T.SHOW)
        handle.execute('ROLLBACK');handle.close()
        self.assertEqual([q for q,a in self.fake.sql],[T.BEGIN,'ROLLBACK'])

    def test_substituted_pgconn_forbids_even_rollback_on_foreign_handle(self):
        factory,handle=self.verified();self.native.pgconn=copy.copy(self.native.pgconn)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'handle_reset'):handle.execute(T.BEGIN)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'rollback_scope'):handle.execute('ROLLBACK')
        handle.close();self.assertEqual(self.fake.sql,[])

    def test_primary_sql_error_survives_failed_rollback_close_and_failure_record(self):
        factory,handle=self.verified();self.fake.fail_sql=T.SHOW;self.fake.fail_rollback=True;self.fake.fail_close=True
        self.save_error=OSError('PRIVATE-RECORD-ERROR')
        with self.assertRaises(TimeoutError) as seen:
            with P.transaction(lambda:handle,None,'synthetic') as session:session.execute(T.SHOW)
        self.assertIs(seen.exception,self.fake.error)
        self.assertEqual([q for q,a in self.fake.sql],['BEGIN',T.SHOW,'ROLLBACK'])
        self.assertEqual(self.closes,1)
        self.assertEqual({e['phase'] for e in P.secondary_failures(seen.exception)},
            {'endpoint_failure_record','rollback','connection_close'})

    def test_connect_error_sanitized_and_not_retried_or_closed_without_handle(self):
        self.fake.fail_connect=True;factory=self.make()
        with self.assertRaises(TimeoutError) as seen:factory.connect()
        self.assertIs(seen.exception,self.fake.error)
        self.assertEqual(self.failure()['stage'],'connect');self.assertEqual(self.failure()['error_type'],'provider_failure')
        self.assertEqual(self.closes,0);self.assertEqual(self.charges,[])
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'single_use'):factory.connect()
        self.assertEqual(len(self.options),1);self.assertNotIn(b'SECRET',b''.join(self.saved.values()))

    def test_verification_failure_primary_survives_charge_close_and_record_failures(self):
        self.on_driver=lambda c:setattr(c.pgconn,'ssl_in_use',False)
        self.fake.fail_close=True;self.charge_error=OSError('PRIVATE-charge')
        save=self.save
        def save_failure(name,data):
            if name.endswith('-failure.json'):raise OSError('PRIVATE-record')
            return save(name,data)
        factory=self.make();factory._p['save_new']=save_failure
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'native_tls') as seen:factory.connect()
        self.assertEqual(self.closes,1)
        self.assertEqual({e['phase'] for e in P.secondary_failures(seen.exception)},
            {'endpoint_close_charge','endpoint_close','endpoint_failure_record'})

    def test_failed_close_remains_unknown_and_cannot_reopen_dispatch(self):
        factory,handle=self.verified();self.fake.leave_open=True;self.fake.fail_close=True
        with self.assertRaises(OSError):handle.close()
        self.assertFalse(handle.closed)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sql_unverified'):handle.execute(T.BEGIN)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'close_scope'):handle.close()
        self.assertEqual(self.fake.sql,[]);self.assertEqual(self.closes,1)

    def test_same_native_handle_second_factory_refused_without_foreign_close(self):
        first=self.make();handle=first.connect();native=self.native
        with patch.object(self.module.psycopg,'connect',return_value=native):
            with self.assertRaisesRegex(E.EndpointFactoryBlocked,'reused_handle'):self.make().connect()
        self.assertEqual(self.closes,0);self.assertEqual(self.charges,[])
        handle.close();self.assertEqual(self.closes,1)

    def test_driver_without_ownership_marker_support_fails_closed(self):
        original_driver=self.driver
        class NoAttributes:
            __slots__=('native',)
            def __init__(self,native):self.native=native
            def close(self):return self.native.close()
        with patch.object(self.module.psycopg,'connect',side_effect=lambda *a,**k:NoAttributes(original_driver(*a,**k))):
            with self.assertRaises(AttributeError):self.make().connect()
        self.assertEqual(self.closes,1);self.assertEqual(self.fake.sql,[])
        self.assertEqual(self.failure()['error_type'],'provider_failure')

    def test_immutable_readback_change_blocks_verification(self):
        factory=self.make();handle=factory.connect()
        name=next(n for n in self.saved if n.endswith('-intent.json'));self.saved[name]=b'changed'
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'original_changed'):
            factory.verify_handle('observer',handle,self.binding_admission())
        handle.close();self.assertEqual(self.fake.sql,[])

    def test_creation_readback_fault_closes_before_handoff(self):
        def corrupt(name):
            if name.endswith('-created.json'):self.saved[name]=b'changed'
        self.on_read=corrupt
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'readback'):self.make().connect()
        self.assertEqual(self.closes,1);self.assertEqual(self.fake.sql,[])
        failure=self.failure()
        self.assertEqual(failure['stage'],'creation_readback');self.assertFalse(failure['handed_off'])
        self.assertFalse(failure['server_terminal_proven'])

    def test_source_denial_after_native_connect_closes_before_handoff(self):
        self.on_driver=lambda c:setattr(self,'source_ok',False)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sources'):self.make().connect()
        self.assertEqual(self.closes,1);self.assertEqual(self.fake.sql,[])
        self.assertEqual(self.failure()['stage'],'source_after')

    def test_expiry_inside_final_verified_readback_never_enables_sql(self):
        factory=self.make();handle=factory.connect()
        def expire(name):
            if name.endswith('-verified.json'):self.now=11
        self.on_read=expire
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):
            factory.verify_handle('observer',handle,self.binding_admission())
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sql_unverified'):handle.execute(T.BEGIN)
        handle.close();self.assertEqual(self.fake.sql,[])

    def test_terminal_proof_requires_original_exact_request_and_one_use(self):
        factory=self.make('terminal');handle=factory.connect();proof=factory.verify_connection(handle,self.request())
        altered=copy.deepcopy(proof);altered['request_sha256']='f'*64
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'original_scope'):factory.verify_original('observer_connection',altered)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sql_unverified'):handle.execute(T.BEGIN)
        handle.close();self.assertEqual(self.fake.sql,[])

    def test_terminal_original_readback_and_admission_rechecked_before_enabling(self):
        factory=self.make('terminal');handle=factory.connect();proof=factory.verify_connection(handle,self.request())
        self.admission_ok=False
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'original_admission'):factory.verify_original('observer_connection',proof)
        handle.close();self.assertEqual(self.fake.sql,[])

    def test_original_terminal_four_sql_partial_result_and_declared_provider_caps(self):
        factory=self.make('terminal');providers=self.fake.providers();prior=providers['verify_original']
        providers['verify_connection']=factory.verify_connection
        providers['verify_original']=lambda kind,value:factory.verify_original(kind,value) if kind=='observer_connection' else prior(kind,value)
        result=self.fake.make(connect=factory.connect,providers=providers).observe(self.fake.evidence)
        self.assertEqual(result['status'],'TARGET_BACKEND_ABSENT')
        for key in ('complete','READY','full_wal','observer_backend_terminal_proven'):self.assertIs(result[key],False)
        self.assertEqual([q for q,a in self.fake.sql],[T.BEGIN,T.SHOW,T.SAMPLE,'ROLLBACK'])
        self.assertEqual(self.counts['sources'],5);self.assertEqual(self.counts['admissions'],3)
        for key,costkey in [('sources','source_checks_max'),('admissions','admission_verifications_max'),
                            ('writes','artifact_writes_max'),('reads','readbacks_max')]:
            self.assertLessEqual(self.counts[key],E.costs()[costkey])
        self.assertTrue(all(len(v)<=E.MAX_BYTES for v in self.saved.values()))
        self.assertEqual(self.closes,1);self.assertEqual(self.charges,[])

    def target_scope(self,writing=False):
        scope={'workspace':'71000000-0000-4000-8000-000000000001',
               'operation':'registration12_write' if writing else 'registration12_read'}
        if writing:scope.update(request_id='71000000-0000-4000-8000-000000000002',expected=0,
            payload_sha256='f'*64,action='register12',fault=None)
        return scope

    def target_config(self,scope):
        return {'binding':copy.deepcopy(self.binding),'operation':scope['operation'],
                'max_target_sql':13 if scope['operation']=='registration12_write' else 9}

    def target_binding(self,writing=False,route_verifier=True):
        f=BindingFake();self.binding=copy.deepcopy(f.base);scope=self.target_scope(writing)
        endpoint=copy.deepcopy(self.endpoint);endpoint['role_sha256']=E.text_sha('synthetic_actor')
        def driver(dsn,**options):
            self.options.append((dsn,options));conn=f.target_connect();self.native=conn
            conn.pgconn.ssl_in_use=True
            conn.info=SimpleNamespace(get_parameters=lambda:dict(self.params))
            close=conn.close
            def closed():self.closes+=1;return close()
            conn.close=closed
            return conn
        driver_patch=patch.object(self.module.psycopg,'connect',driver)
        driver_patch.start();self.addCleanup(driver_patch.stop)
        factory=self.make('target',endpoint=endpoint,target_scope=scope)
        providers=f.providers();prior=providers['verify_handle']
        providers['verify_handle']=lambda kind,handle,receipt:(
            (factory.verify_handle(kind,handle,receipt) if route_verifier else True)
            if kind=='target' else prior(kind,handle,receipt))
        effective_connect=factory.connect
        binding=f.make(connect_target=effective_connect,providers=providers,
            operation=scope['operation'],max_target_sql=13 if writing else 9)
        self.assertTrue(factory.verify_configuration(binding.configuration(),scope))
        return factory,binding,f,scope

    def test_target_configuration_is_inert_copy_and_exact_original_instance(self):
        scope=self.target_scope();factory=self.make('target',target_scope=scope)
        config=self.target_config(scope);view=factory.configuration()
        self.assertEqual(view,{'binding':self.binding,'kind':'target','endpoint':self.endpoint,'target_scope':scope})
        view['binding']['source_sha256']='0'*64;view['target_scope']['workspace']='changed'
        self.assertTrue(factory.verify_configuration(config,scope))
        self.assertTrue(factory.verify_configuration(config,copy.deepcopy(scope)))
        self.assertTrue(factory.uses_original_connect(self.store.connect))
        with patch.object(Path,'is_file',return_value=True):
            other=self.module.Store('PRIVATE-SYNTHETIC-DSN',object(),enabled=True)
        self.assertFalse(factory.uses_original_connect(other.connect))
        self.assertFalse(factory.uses_original_connect(lambda:self.store.connect()))
        self.assertFalse(factory.uses_original_connect(object()))
        self.assertEqual(self.calls,[]);self.assertEqual(self.options,[]);self.assertEqual(self.saved,{})

    def test_target_missing_configuration_blocks_before_provider_or_connect(self):
        factory=self.make('target',target_scope=self.target_scope())
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'configuration_required'):factory.connect()
        self.assertEqual(self.calls,[]);self.assertEqual(self.options,[]);self.assertEqual(self.saved,{})

    def test_target_scope_rejects_data_tokens_bad_ids_actions_versions_and_faults(self):
        mutations=[lambda s:s.update(token='PRIVATE-token'),lambda s:s.update(data={}),
            lambda s:s.update(workspace='bad'),lambda s:s.update(request_id='bad'),
            lambda s:s.update(expected=True),lambda s:s.update(expected=251),
            lambda s:s.update(payload_sha256='bad'),lambda s:s.update(action='delete'),
            lambda s:s.update(operation='other'),lambda s:s.update(fault='after_commit')]
        for mutate in mutations:
            scope=self.target_scope(True);mutate(scope)
            with self.subTest(scope_keys=tuple(scope)):
                with self.assertRaisesRegex(E.EndpointFactoryBlocked,'target_scope'):self.make('target',target_scope=scope)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'target_scope'):
            self.make(target_scope=self.target_scope())
        self.assertEqual(self.calls,[]);self.assertEqual(self.options,[])

    def test_target_read_write_configuration_rejects_cross_scope_and_wrong_capacity(self):
        for writing in (False,True):
            scope=self.target_scope(writing);expected=self.target_config(scope)
            for mode in ('binding','capacity','bool_capacity','operation','extra','workspace','request'):
                if mode=='request' and not writing:continue
                with self.subTest(writing=writing,mode=mode):
                    factory=self.make('target',target_scope=scope);config=copy.deepcopy(expected);given=copy.deepcopy(scope)
                    if mode=='binding':config['binding']['action_id']=self.fake.binding['call_id']
                    if mode=='capacity':config['max_target_sql']+=1
                    if mode=='bool_capacity':config['max_target_sql']=True
                    if mode=='operation':config['operation']='registration12_write' if not writing else 'registration12_read'
                    if mode=='extra':config['authorized']=True
                    if mode=='workspace':given['workspace']='71000000-0000-4000-8000-000000000099'
                    if mode=='request':given['request_id']='71000000-0000-4000-8000-000000000099'
                    with self.assertRaisesRegex(E.EndpointFactoryBlocked,'target_configuration'):
                        factory.verify_configuration(config,given)
                    with self.assertRaisesRegex(E.EndpointFactoryBlocked,'configuration_required'):factory.connect()
        self.assertEqual(self.calls,[]);self.assertEqual(self.options,[])

    def test_target_write_configuration_captures_every_technical_field(self):
        scope=self.target_scope(True);config=self.target_config(scope)
        changes={'expected':1,'payload_sha256':'0'*64,'fault':'after_receipt'}
        for key,value in changes.items():
            with self.subTest(key=key):
                factory=self.make('target',target_scope=scope);changed=copy.deepcopy(scope);changed[key]=value
                with self.assertRaisesRegex(E.EndpointFactoryBlocked,'target_configuration'):
                    factory.verify_configuration(config,changed)
        self.assertEqual(self.options,[])

    def test_target_original_binding_read_and_write_call_id_without_added_transaction(self):
        for writing in (False,True):
            with self.subTest(writing=writing):
                factory,binding,f,scope=self.target_binding(writing)
                self.assertEqual(binding.run(f.work),{'synthetic':True})
                info=binding.terminal_input()
                self.assertEqual(info['binding']['call_id'],f.captured_session.call_id)
                self.assertEqual(f.target_sql,['BEGIN','select synthetic_bound_metadata','COMMIT'])
                self.assertEqual(len(f.targets),1)
                self.assertTrue(f.targets[0].closed)
                self.assertTrue(factory.verify_configuration(binding.configuration(),scope))  # Closed is not a new gate.
                artifacts=[json.loads(v) for v in self.saved.values()]
                original=next(r for r in artifacts if r.get('scope',{}).get('target_scope')==scope and 'admission' in r)
                self.assertEqual(original['admission']['scope']['target_scope'],scope)
                self.assertNotIn('call_id',factory.configuration()['binding'])
                self.assertEqual(self.charges,[])
        self.assertEqual(len(self.options),2)

    def test_target_missing_routed_verifier_blocks_sql_even_if_other_provider_returns_true(self):
        factory,binding,f,scope=self.target_binding(route_verifier=False)
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'sql_unverified'):binding.run(f.work)
        self.assertEqual(f.target_sql,[]);self.assertTrue(f.targets[0].closed)
        with self.assertRaises(B.BindingBlocked):binding.terminal_input()

    def test_target_admission_must_bind_complete_shape_flags_and_deadlines(self):
        for mode in ('scope','endpoint','deadline','exclusive','reference','extra'):
            with self.subTest(mode=mode):
                factory,binding,f,scope=self.target_binding()
                original=factory.verify_handle
                def altered(kind,handle,receipt):
                    value=copy.deepcopy(receipt)
                    if mode=='scope':value['binding']['source_sha256']='0'*64
                    if mode=='endpoint':value['endpoint_reference']='0'*64
                    if mode=='deadline':value['statement_timeout_ms']+=1
                    if mode=='exclusive':value['exclusive_target']=False
                    if mode=='reference':value['reference']='bad'
                    if mode=='extra':value['extra']=True
                    return original(kind,handle,value)
                factory.verify_handle=altered
                with self.assertRaisesRegex(E.EndpointFactoryBlocked,'binding_admission'):binding.run(f.work)
                self.assertEqual(f.target_sql,[]);self.assertTrue(f.targets[0].closed)

    def test_target_provider_original_scope_cannot_be_substituted(self):
        factory,binding,f,scope=self.target_binding(True)
        def change(receipt):receipt['scope']['target_scope']['payload_sha256']='0'*64
        self.on_admit=change
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'admission_shape'):binding.run(f.work)
        self.assertEqual(self.options,[]);self.assertEqual(f.target_sql,[])

    def test_target_unknown_commit_keeps_primary_and_safety_rollback_after_expiry(self):
        factory,binding,f,scope=self.target_binding(True);f.target_failure='COMMIT'
        def work(session):
            f.captured_session=session;handle=session.connection
            original=handle._owner._native.execute
            def dispatch(q,args=None):
                if q=='COMMIT':self.now=11
                return original(q,args)
            handle._owner._native.execute=dispatch
            return session.execute('select synthetic_bound_metadata').fetchone()
        with self.assertRaises(TimeoutError) as seen:binding.run(work)
        self.assertIs(seen.exception,f.f.error)
        self.assertEqual(f.target_sql,['BEGIN','select synthetic_bound_metadata','COMMIT','ROLLBACK'])
        self.assertTrue(f.targets[0].closed)
        with self.assertRaises(B.BindingBlocked):binding.terminal_input()
        failure=self.failure();self.assertEqual(failure['stage'],'sql_driver')
        self.assertEqual(failure['error_type'],'provider_failure');self.assertFalse(failure['complete'])
        self.assertTrue(factory.verify_configuration(binding.configuration(),scope))

    def test_target_expiry_before_commit_blocks_commit_and_preserves_known_rollback(self):
        factory,binding,f,scope=self.target_binding(True)
        def work(session):
            value=f.work(session);self.now=11;return value
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'expired'):binding.run(work)
        self.assertEqual(f.target_sql,['BEGIN','select synthetic_bound_metadata','ROLLBACK'])
        self.assertTrue(f.targets[0].closed)
        # Protocol conservatively recorded the failed COMMIT attempt; do not
        # promote facade-local no-dispatch knowledge into an original seal.
        with self.assertRaises(B.BindingBlocked):binding.terminal_input()

    def test_target_rejected_configuration_inside_admit_stops_before_connect(self):
        scope=self.target_scope();factory=self.make('target',target_scope=scope);config=self.target_config(scope)
        factory.verify_configuration(config,scope)
        def reject(receipt):
            wrong=copy.deepcopy(config);wrong['max_target_sql']=13
            with self.assertRaises(E.EndpointFactoryBlocked):factory.verify_configuration(wrong,scope)
        self.on_admit=reject
        with self.assertRaisesRegex(E.EndpointFactoryBlocked,'configuration_required'):factory.connect()
        self.assertEqual(self.options,[])


if __name__=='__main__':unittest.main()
