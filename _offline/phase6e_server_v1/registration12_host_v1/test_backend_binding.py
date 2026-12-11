"""Original protocol -> binding capture -> original terminal, doubles only."""
import copy
import hashlib
import json
from pathlib import Path
import sys
import threading
from types import SimpleNamespace
import unittest

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import backend_binding as B
import backend_terminal as T
import native_observation as N
import protocol as P
from test_backend_terminal import Fake as TerminalFake


class Fake:
    def __init__(self):
        self.f=TerminalFake(); self.f.present()
        self.base={k:v for k,v in self.f.binding.items() if k!='call_id'}
        self.expected={k:v for k,v in self.f.target.items() if k not in ('pid','backend_start_us')}
        self.observer=self.f.observer
        self.target_sql=[]; self.targets=[]; self.handle_checks=[]; self.admissions={}
        self.target_failure=None; self.target_close_failure=False; self.reset_pid=False
        self.captured_session=None; self.closed_error=OSError('SECRET close')

    def target_connect(self):
        owner=self
        class Conn:
            closed=False; autocommit=True
            def __init__(self):
                self.pgconn=SimpleNamespace(backend_pid=owner.f.target['pid'],db=b'synthetic_db',user=b'synthetic_actor')
            def execute(self,q,args=None):
                assert not self.closed
                assert any(n.endswith('-prebinding.json') for n in owner.f.saved), 'SQL before original prebinding'
                owner.target_sql.append(q)
                if q==owner.target_failure: raise owner.f.error
                return SimpleNamespace(fetchone=lambda:{'synthetic':True})
            def close(self):
                self.closed=True
                if owner.target_close_failure: raise owner.closed_error
        c=Conn(); self.targets.append(c); return c

    def observer_connect(self):
        c=self.f.connect()
        c.pgconn=SimpleNamespace(backend_pid=22222,db=b'synthetic_db',user=b'synthetic_observer')
        return c

    def providers(self):
        p=self.f.providers()
        def admit(binding,expected,observer,cost):
            assert expected==self.expected and observer==self.observer
            value={'binding':binding,'endpoint_reference':'c'*64,'direct_endpoint':True,'exclusive_target':True,
                'complete_reservation':True,'connect_timeout_ms':5000,'statement_timeout_ms':5000,
                'close_timeout_ms':5000,'io_timeout_ms':5000}
            value['reference']=B.sha(value); self.admissions[value['reference']]=copy.deepcopy(value)
            return value
        def verify_handle(kind,handle,receipt):
            self.handle_checks.append(kind)
            return receipt==self.admissions.get(receipt['reference']) and (
                handle in self.targets if kind=='target' else handle in self.f.connections)
        return {'verify_sources':lambda *a:True,'admit':admit,
            'verify_admission':lambda v:self.admissions.get(v['reference'])==v,'verify_handle':verify_handle,
            'charge':p['charge'],'record':p['record'],'save_new':p['save_new'],'read_back':p['read_back']}

    def make(self,**kwargs):
        args={'binding':self.base,'expected':self.expected,'observer':self.observer,
              'runtime':{'protocol':P,'native_observation':N},'connect_target':self.target_connect,
              'connect_observer':self.observer_connect,'providers':self.providers()}
        args.update(kwargs); return B.BackendBinding(**args)

    def work(self,session):
        self.captured_session=session
        return session.execute('select synthetic_bound_metadata').fetchone()


class Tests(unittest.TestCase):
    def test_inert_construct_and_actual_original_session_capture_before_begin(self):
        f=Fake(); wrapper=f.make(); self.assertEqual(f.f.saved,{})
        value=wrapper.run(f.work); self.assertEqual(value,{'synthetic':True})
        info=wrapper.terminal_input()
        self.assertEqual(info['binding']['call_id'],f.captured_session.call_id)
        self.assertIs(f.captured_session.connection,f.targets[0])
        self.assertEqual(info['target'],f.f.target)
        self.assertEqual(info['evidence']['seal']['records_sha256'],N.sha(info['evidence']['records']))
        self.assertEqual(f.target_sql,['BEGIN','select synthetic_bound_metadata','COMMIT'])
        self.assertEqual([q for q,a in f.f.sql],[T.BEGIN,T.SHOW,T.SAMPLE,'ROLLBACK'])
        self.assertEqual(sum(n for u,n in f.f.charges if u=='explicit_sql'),7)
        self.assertEqual(sum(n for u,n in f.f.charges if u=='native_connect'),2)
        self.assertEqual(sum(n for u,n in f.f.charges if u=='native_close'),2)
        self.assertTrue(all(c.closed for c in f.targets+f.f.connections))
        self.assertEqual(f.handle_checks,['target','observer'])
        self.assertTrue(wrapper.verify_original('prebinding',info['evidence']['prebinding']))
        self.assertTrue(wrapper.verify_original('seal',info['evidence']['seal']))
        self.assertFalse(any('SECRET' in v.decode() for v in f.f.saved.values()))

    def test_real_binding_provider_composes_with_unchanged_backend_terminal(self):
        f=Fake(); wrapper=f.make(); wrapper.run(f.work); info=wrapper.terminal_input()
        observer=TerminalFake(); observer.binding=info['binding']; observer.target=info['target']; observer.observer=info['observer']
        # A distinct post-close observer supplies the same admitted original identity.
        p=observer.providers(); old=p['verify_original']
        p['verify_original']=lambda kind,value:wrapper.verify_original(kind,value) if kind in ('prebinding','seal') else old(kind,value)
        terminal=T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
            runtime={'protocol':P,'native_observation':N},connect=observer.connect,providers=p)
        result=terminal.observe(info['evidence'])
        self.assertTrue(result['target_backend_absent_at_sample'])
        self.assertFalse(result['complete'] or result['full_wal'] or result['observer_backend_terminal_proven'])
        self.assertEqual(len(f.f.sql)+len(f.target_sql)+len(observer.sql),11)

    def test_pinned_sources_match_and_provider_missing_never_connects(self):
        for path,digest in B.PINNED.items():
            self.assertEqual(hashlib.sha256((HERE.parent/path).read_bytes()).hexdigest(),digest)
        f=Fake(); p=f.providers(); p.pop('verify_handle')
        with self.assertRaisesRegex(B.BindingBlocked,'providers'): f.make(providers=p)
        self.assertEqual(f.targets,[])

    def test_source_denial_and_changed_source_after_close_block_seal(self):
        for after in (False,True):
            f=Fake(); p=f.providers(); calls=[]
            def check(*args): calls.append(1); return after and len(calls)==1
            p['verify_sources']=check; wrapper=f.make(providers=p)
            with self.assertRaisesRegex(B.BindingBlocked,'sources'): wrapper.run(f.work)
            if after: self.assertTrue(f.targets[0].closed)
            else: self.assertEqual(f.targets,[])
            with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_missing_deadlines_or_original_admission_blocks_before_connect(self):
        for key in ('connect_timeout_ms','statement_timeout_ms','close_timeout_ms','io_timeout_ms','exclusive_target','direct_endpoint'):
            f=Fake(); p=f.providers(); admit=p['admit']
            def missing(*args):
                value=admit(*args); value[key]=None; return value
            p['admit']=missing
            with self.assertRaisesRegex(B.BindingBlocked,'admission_bounds'): f.make(providers=p).run(f.work)
            self.assertEqual(f.targets,[])
        f=Fake(); p=f.providers(); p['verify_admission']=lambda *args:False
        with self.assertRaisesRegex(B.BindingBlocked,'original_admission'): f.make(providers=p).run(f.work)
        self.assertEqual(f.targets,[])

    def test_foreign_target_handle_or_missing_native_pid_fails_before_target_sql(self):
        for field,value in (('backend_pid',0),('backend_pid',None),('db',b'other'),('user',b'other')):
            f=Fake(); connect=f.target_connect
            def bad():
                h=connect(); setattr(h.pgconn,field,value); return h
            with self.assertRaisesRegex(B.BindingBlocked,'native_identity'):
                f.make(connect_target=bad).run(f.work)
            self.assertEqual(f.target_sql,[]); self.assertTrue(f.targets[0].closed)
        f=Fake(); p=f.providers(); p['verify_handle']=lambda *args:False
        with self.assertRaisesRegex(B.BindingBlocked,'target_endpoint'): f.make(providers=p).run(f.work)
        self.assertEqual(f.f.connections,[]); self.assertTrue(f.targets[0].closed)

    def test_absence_partial_visibility_wrong_server_role_and_busy_target_refuse_prebinding(self):
        changes={'target_pid':None,'target_start_us':None,'system_identifier':'123','postmaster_start_us':'123',
            'database':'other','target_role_oid':999,'target_state':'active','full_visibility':False,
            'observer_pid':12345,'observer_start_us':'1700000000000000'}
        for key,value in changes.items():
            with self.subTest(key=key):
                f=Fake(); f.f.row[key]=value
                with self.assertRaises((B.BindingBlocked,T.TerminalBlocked)): f.make().run(f.work)
                self.assertEqual(f.target_sql,[]); self.assertTrue(f.targets[0].closed)
                self.assertTrue(f.f.connections[0].closed)
                self.assertFalse(any(n.endswith('-prebinding.json') for n in f.f.saved))

    def test_capture_all_four_sql_faults_preserve_error_and_close_both_handles(self):
        for query in (T.BEGIN,T.SHOW,T.SAMPLE,'ROLLBACK'):
            f=Fake(); f.f.fail_sql=query; wrapper=f.make()
            with self.assertRaises(TimeoutError) as got: wrapper.run(f.work)
            self.assertIs(got.exception,f.f.error)
            self.assertEqual(f.target_sql,[])
            self.assertTrue(all(c.closed for c in f.targets+f.f.connections))
            with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_capture_failure_primary_survives_both_close_failures(self):
        f=Fake(); f.f.fail_sql=T.SAMPLE; f.f.fail_rollback=f.f.fail_close=True; f.target_close_failure=True
        with self.assertRaises(TimeoutError) as got: f.make().run(f.work)
        self.assertIs(got.exception,f.f.error)
        phases={v['phase'] for v in P.secondary_failures(got.exception)}
        self.assertTrue({'binding_rollback','binding_close','connection_close'}<=phases)

    def test_unknown_target_query_cannot_be_sealed_after_successful_rollback(self):
        f=Fake(); f.target_failure='select synthetic_bound_metadata'; wrapper=f.make()
        with self.assertRaises(TimeoutError) as got: wrapper.run(f.work)
        self.assertIs(got.exception,f.f.error); self.assertEqual(f.target_sql[-1],'ROLLBACK')
        self.assertTrue(f.targets[0].closed)
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_planned_python_error_retained_with_known_rollback_evidence(self):
        f=Fake(); wrapper=f.make(); error=ValueError('synthetic planned error')
        def work(session): raise error
        with self.assertRaises(ValueError) as got: wrapper.run(work)
        self.assertIs(got.exception,error)
        evidence=wrapper.terminal_input()['evidence']
        self.assertEqual(f.target_sql,['BEGIN','ROLLBACK'])
        self.assertTrue(wrapper.verify_original('seal',evidence['seal']))

    def test_changed_original_bytes_no_retry_or_reconstructed_receipt(self):
        f=Fake(); wrapper=f.make(); wrapper.run(f.work); info=wrapper.terminal_input()
        filename=next(n for n in f.f.saved if n.endswith('-capture.json')); f.f.saved[filename]=b'{}'
        with self.assertRaisesRegex(B.BindingBlocked,'original_changed'):
            wrapper.verify_original('prebinding',info['evidence']['prebinding'])
        with self.assertRaisesRegex(B.BindingBlocked,'verification_scope'):
            wrapper.verify_original('prebinding',info['evidence']['prebinding'])

    def test_changed_call_or_source_proof_refused_and_wrong_kind_not_authenticated(self):
        for mode in ('call','source','kind'):
            f=Fake(); wrapper=f.make(); wrapper.run(f.work); proof=wrapper.terminal_input()['evidence']['prebinding']
            if mode=='call': proof['binding']['call_id']=f.base['run_id']
            if mode=='source': proof['binding']['source_sha256']='0'*64
            with self.assertRaises(B.BindingBlocked): wrapper.verify_original('observer_connection' if mode=='kind' else 'prebinding',proof)

    def test_prebinding_readback_failure_dispatches_no_target_sql(self):
        f=Fake(); f.f.read_corrupt='prebinding'
        with self.assertRaisesRegex(B.BindingBlocked,'readback'): f.make().run(f.work)
        self.assertEqual(f.target_sql,[]); self.assertTrue(f.targets[0].closed)

    def test_target_budget_reserves_rollback_and_cannot_reset_by_reuse(self):
        f=Fake(); wrapper=f.make(max_target_sql=3)
        with self.assertRaisesRegex(B.BindingBlocked,'target_sql_capacity'): wrapper.run(f.work)
        self.assertEqual(f.target_sql,['BEGIN','select synthetic_bound_metadata','ROLLBACK'])
        self.assertEqual(sum(n for u,n in f.f.charges if u=='explicit_sql'),7)
        with self.assertRaisesRegex(B.BindingBlocked,'single_use'): wrapper.run(f.work)

    def test_postclose_attempt_invalidates_provider_without_dispatch(self):
        f=Fake(); wrapper=f.make(); wrapper.run(f.work); before=len(f.target_sql)
        with self.assertRaisesRegex(B.BindingBlocked,'sql_before_capture'):
            f.captured_session.execute('select must_not_run')
        self.assertEqual(len(f.target_sql),before)
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_no_credential_access_and_cost_units_do_not_claim_total(self):
        f=Fake(); connect=f.target_connect
        class Handle:
            backend_pid=12345; db=b'synthetic_db'; user=b'synthetic_actor'
            @property
            def password(self): raise AssertionError('credential access forbidden')
            @property
            def conninfo(self): raise AssertionError('connection string access forbidden')
        def safe():
            h=connect(); h.pgconn=Handle(); return h
        wrapper=f.make(connect_target=safe); wrapper.run(f.work)
        cost=B.costs(); self.assertEqual(cost['prebinding_explicit_sql_normal'],4)
        self.assertIsNone(cost['target_sql_normal']); self.assertIsNone(cost['wallclock_bound'])
        self.assertFalse(cost['complete_budget'])
        self.assertLessEqual(len(f.f.saved),cost['artifact_writes_max'])

    def test_existing_native_operation_is_preserved_and_unknown_operation_refused(self):
        f=Fake(); wrapper=f.make(operation='registration12_read'); wrapper.run(f.work)
        events=[r['event'] for r in wrapper.terminal_input()['evidence']['records'] if r['channel']=='sql']
        self.assertTrue(all(e['operation']=='registration12_read' for e in events))
        with self.assertRaisesRegex(B.BindingBlocked,'operation'): f.make(operation='invented_operation')

    def test_postclose_cross_thread_attempt_taints_seal_without_driver_dispatch(self):
        f=Fake(); wrapper=f.make(); wrapper.run(f.work); errors=[]; count=len(f.target_sql)
        def late():
            try: f.captured_session.execute('select must_not_run')
            except BaseException as e: errors.append(e)
        thread=threading.Thread(target=late); thread.start(); thread.join(timeout=2)
        self.assertFalse(thread.is_alive()); self.assertIsInstance(errors[0],B.BindingBlocked)
        self.assertEqual(len(f.target_sql),count)
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_pid_reset_after_capture_prevents_next_sql_and_seal(self):
        f=Fake(); wrapper=f.make()
        def work(session):
            f.targets[0].pgconn.backend_pid=99999
            session.execute('select must_not_run')
        with self.assertRaisesRegex(B.BindingBlocked,'target_reset'): wrapper.run(work)
        self.assertEqual(f.target_sql,['BEGIN']); self.assertTrue(f.targets[0].closed)
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'): wrapper.terminal_input()

    def test_readback_count_with_two_terminal_verifications_stays_inside_reservation(self):
        f=Fake(); p=f.providers(); read=p['read_back']; reads=[]
        def count(name): reads.append(name); return read(name)
        p['read_back']=count; wrapper=f.make(providers=p); wrapper.run(f.work)
        info=wrapper.terminal_input()
        for kind in ('prebinding','seal'): wrapper.verify_original(kind,info['evidence'][kind])
        self.assertLessEqual(len(reads),B.costs()['readback_calls_max'])
        self.assertLessEqual(sum(len(f.f.saved[n]) for n in reads),B.costs()['readback_bytes_max'])
        with self.assertRaisesRegex(B.BindingBlocked,'verification_scope'):
            wrapper.verify_original('seal',info['evidence']['seal'])


if __name__=='__main__': unittest.main()
