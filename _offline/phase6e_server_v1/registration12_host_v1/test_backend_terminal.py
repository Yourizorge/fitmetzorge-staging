"""Original protocol/native validators, local provider/driver doubles only."""
import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest
import uuid

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import backend_terminal as B
import native_observation as N
import protocol as P


def ident(): return str(uuid.uuid4())


class Journal:
    def __init__(self): self.values={}
    def save(self,name,value):
        if name in self.values: raise FileExistsError()
        self.values[name]=copy.deepcopy(value); return N.sha(value)


class TargetDB:
    def __init__(self): self.closed=False
    def execute(self,q,args=None): return None
    def close(self): self.closed=True


class Cursor:
    def __init__(self,value): self.value=value
    def fetchone(self): return copy.deepcopy(self.value)
    def fetchmany(self,size):
        assert size==2
        return copy.deepcopy(self.value)


class Fake:
    def __init__(self):
        self.binding={'run_id':ident(),'action_id':ident(),'call_id':ident(),'source_sha256':'a'*64,'register_sha256':'b'*64}
        self.target={'system_identifier':'7000000000000000001','postmaster_start_us':'1700000000000000',
            'database':'synthetic_db','database_oid':123,'role':'synthetic_actor','role_oid':456,
            'pid':12345,'backend_start_us':'1700000001000000'}
        self.observer={'role':'synthetic_observer','role_oid':789}
        self.events=[]; self.charges=[]; self.calls=[]; self.saved={}; self.proofs={}; self.connections=[]
        self.error=TimeoutError('SECRET driver connection details')
        self.fail_sql=None; self.fail_connect=False; self.fail_rollback=False; self.fail_close=False
        self.leave_open=False; self.fail_record=False; self.readonly='on'; self.fail_save=None; self.read_corrupt=None
        self.connection_override={}; self.sources_ok=True; self.reject_kind=None
        self.row={'pg_version_num':170006,'system_identifier':self.target['system_identifier'],
            'postmaster_start_us':self.target['postmaster_start_us'],'database':self.target['database'],'database_oid':123,
            'session_role':self.observer['role'],'effective_role':self.observer['role'],'observer_role_oid':789,
            'observer_pid':22222,'observer_start_us':'1700000002000000','observer_client_backend':True,
            'target_role':self.target['role'],'tracking':True,'full_visibility':True,'in_recovery':False,
            'target_pid':None,'target_database_oid':None,'target_role_oid':None,'target_start_us':None,
            'target_state':None,'target_client_backend':None}
        self.rows=None; self.sql=[]
        native=N.NativeObservation(Journal(),run_id=self.binding['run_id'],action_id=self.binding['action_id'],source_sha256='a'*64)
        with P.transaction(TargetDB,native.sql,'read',lifecycle_observer=native.lifecycle) as session:
            session.execute('select synthetic_bound_metadata')
            self.binding['call_id']=session.call_id
        native.finish(expected_sessions=[self.binding['call_id']])
        self.evidence={'prebinding':self.proof('prebinding',{'binding':copy.deepcopy(self.binding),'target':copy.deepcopy(self.target),
            'observer':copy.deepcopy(self.observer),'phase':'BEFORE_TARGET_DISPATCH','direct_session':True}),
            'records':copy.deepcopy(native.records)}
        self.seal()

    def proof(self,kind,value):
        value['reference']=B.sha(value)
        self.proofs[(kind,value['reference'])]=copy.deepcopy(value)
        return value

    def seal(self):
        self.evidence['seal']=self.proof('seal',{'binding':copy.deepcopy(self.binding),
            'prebinding_reference':self.evidence['prebinding']['reference'],'records_sha256':B.sha(self.evidence['records']),
            'producer_quiescent':True,'connection_reusable':False})

    def rechain(self):
        records=self.evidence['records']
        for i,row in enumerate(records):
            row['ordinal']=i+1; row['previous_sha256']=N.sha(records[i-1]) if i else None
        self.seal()

    def present(self):
        self.row.update(target_pid=self.target['pid'],target_database_oid=self.target['database_oid'],
            target_role_oid=self.target['role_oid'],target_start_us=self.target['backend_start_us'],
            target_state='idle',target_client_backend=True)

    def save(self,name,data):
        if self.fail_save and name.endswith('-'+self.fail_save+'.json'): raise OSError('SECRET artifact path')
        if name in self.saved: raise FileExistsError()
        self.saved[name]=data; return hashlib.sha256(data).hexdigest()

    def connect(self):
        self.calls.append('connect')
        if self.fail_connect: raise self.error
        owner=self
        class DB:
            def __init__(self): self.closed=False; self.autocommit=True
            def execute(self,q,args=None):
                assert not self.closed
                owner.sql.append((q,copy.deepcopy(args)))
                if q==owner.fail_sql: raise owner.error
                if q=='ROLLBACK' and owner.fail_rollback: raise OSError('SECRET rollback')
                if q in (B.BEGIN,'ROLLBACK'): return Cursor(None)
                if q==B.SHOW: return Cursor({'transaction_read_only':owner.readonly})
                assert q==B.SAMPLE
                assert args==[owner.target['role_oid'],owner.target['pid']]
                return Cursor(owner.rows if owner.rows is not None else [owner.row])
            def close(self):
                if not owner.leave_open: self.closed=True
                if owner.fail_close: raise OSError('SECRET close')
        db=DB(); self.connections.append(db); return db

    def providers(self):
        def verify_connection(conn,request):
            self.calls.append('verify_connection')
            assert conn in self.connections
            return self.proof('observer_connection',{'request_sha256':B.sha(request),'fresh':True,'direct_session':True,
                'same_server_endpoint':True,'prior_sql_dispatches':0,**self.connection_override})
        def charge(unit,count): self.charges.append((unit,count))
        def record(event):
            self.events.append(copy.deepcopy(event))
            if self.fail_record: raise OSError('SECRET recorder')
        return {'verify_sources':lambda *args:self.sources_ok,'authorize':lambda *args:True,
            'verify_original':lambda kind,v:kind!=self.reject_kind and self.proofs.get((kind,v.get('reference')))==v,
            'verify_connection':verify_connection,'charge':charge,'record':record,'save_new':self.save,
            'read_back':lambda n:b'corrupt' if self.read_corrupt and n.endswith('-'+self.read_corrupt+'.json') else self.saved[n]}

    def make(self,**kw):
        args={'binding':self.binding,'target':self.target,'observer':self.observer,
              'runtime':{'protocol':P,'native_observation':N},'connect':self.connect,'providers':self.providers()}
        args.update(kw); return B.BackendTerminal(**args)

    def run(self,**kw): return self.make(**kw).observe(self.evidence)
    def failure(self):
        return next(json.loads(v) for n,v in self.saved.items() if n.endswith('-failure.json'))


class Tests(unittest.TestCase):
    def test_constructor_inert_and_missing_provider_refused(self):
        f=Fake(); f.make(); self.assertEqual(f.calls,[]); self.assertEqual(f.saved,{})
        p=f.providers(); p.pop('verify_original')
        with self.assertRaisesRegex(B.TerminalBlocked,'providers'): f.make(providers=p)
        self.assertEqual(f.calls,[])

    def test_original_sources_and_query_are_metadata_only_exact_pid(self):
        for name,digest in B.PINNED.items():
            self.assertEqual(hashlib.sha256((HERE.parent/name).read_bytes()).hexdigest(),digest)
        self.assertIn('pg_stat_get_activity(%s::int)',B.SAMPLE)
        self.assertIn('pg_stat_get_activity(pg_catalog.pg_backend_pid())',B.SAMPLE)
        self.assertIn('limit 2',B.SAMPLE)
        for forbidden in ('pg_stat_get_activity(null)','pg_stat_activity','target.query','own.query','client_addr',
                          'terminate','cancel_backend','auth.','pg_stat_clear_snapshot','select *'):
            self.assertNotIn(forbidden,B.SAMPLE.lower())

    def test_absence_after_original_binding_four_sql_no_recursive_claim(self):
        f=Fake(); result=f.run()
        self.assertTrue(result['target_backend_terminal_verified'])
        self.assertEqual(result['status'],'TARGET_BACKEND_ABSENT')
        for flag in ('complete','READY','full_terminal_verified','observer_backend_terminal_proven','full_wal','auth_complete'):
            self.assertIs(result[flag],False)
        self.assertIsNone(result['server_commit_confirmed']); self.assertIsNone(result['server_rollback_confirmed'])
        self.assertEqual([q for q,a in f.sql],[B.BEGIN,B.SHOW,B.SAMPLE,'ROLLBACK'])
        self.assertEqual(sum(n for u,n in f.charges if u=='explicit_sql'),4)
        self.assertEqual(sum(n for u,n in f.charges if u=='native_close'),1)
        self.assertEqual(len(f.connections),1); self.assertTrue(f.connections[0].closed)
        self.assertEqual(len(f.events),12)
        result_raw=next(v for n,v in f.saved.items() if n.endswith('-result.json'))
        self.assertEqual(result['reference'],hashlib.sha256(result_raw).hexdigest())
        for data in f.saved.values():
            self.assertLessEqual(len(data),B.MAX_BYTES)
            self.assertNotIn('select synthetic_bound_metadata',data.decode())
            self.assertNotIn('SECRET',data.decode())
        self.assertFalse(B.costs()['complete_budget']); self.assertIsNone(B.costs()['physical_scan_bound'])

    def test_no_original_prebinding_cannot_be_minted_from_absence(self):
        for mode in ('missing','unverified','late','wrong_run','wrong_pid','pooled'):
            with self.subTest(mode=mode):
                f=Fake()
                if mode=='missing': f.evidence['prebinding']=None
                if mode=='unverified': f.reject_kind='prebinding'
                if mode=='late': f.evidence['prebinding']['phase']='AFTER_CLOSE'
                if mode=='wrong_run': f.evidence['prebinding']['binding']['run_id']=ident()
                if mode=='wrong_pid': f.evidence['prebinding']['target']['pid']+=1
                if mode=='pooled': f.evidence['prebinding']['direct_session']=False
                with self.assertRaises(B.TerminalBlocked): f.run()
                self.assertEqual(f.connections,[]); self.assertEqual(f.sql,[])
                self.assertEqual(f.failure()['primary_error']['stage'],'prebinding')

    def test_seal_original_quiesce_and_nonreuse_are_mandatory(self):
        for mode in ('quiesce','reuse','hash','unverified','binding'):
            with self.subTest(mode=mode):
                f=Fake()
                if mode=='quiesce': f.evidence['seal']['producer_quiescent']=False
                if mode=='reuse': f.evidence['seal']['connection_reusable']=True
                if mode=='hash': f.evidence['seal']['records_sha256']='0'*64
                if mode=='unverified': f.reject_kind='seal'
                if mode=='binding': f.evidence['seal']['binding']['call_id']=ident()
                with self.assertRaises(B.TerminalBlocked): f.run()
                self.assertFalse(f.connections)

    def test_active_idle_transaction_disabled_unknown_are_not_terminal(self):
        for state in ('active','idle','idle_transaction','idle_aborted','disabled','unknown',None):
            with self.subTest(state=state):
                f=Fake(); f.present(); f.row['target_state']=state
                with self.assertRaisesRegex(B.TerminalBlocked,'backend_present'): f.run()
                self.assertTrue(f.connections[0].closed)
                self.assertEqual(len(f.sql),4)
                observation=next(json.loads(v) for n,v in f.saved.items() if n.endswith('-observation.json'))
                self.assertEqual(observation['sample']['target_state'],state)

    def test_reused_pid_wrong_start_role_database_and_partial_visibility_refused(self):
        for key,value in (('target_pid',33333),('target_start_us','1700000003000000'),('target_start_us',None),
                           ('target_database_oid',999),('target_role_oid',999),('target_client_backend',False)):
            with self.subTest(key=key,value=value):
                f=Fake(); f.present(); f.row[key]=value
                with self.assertRaisesRegex(B.TerminalBlocked,'pid_identity_conflict'): f.run()
                self.assertTrue(f.connections[0].closed)

    def test_wrong_cluster_database_role_version_observer_or_permissions(self):
        changes={'system_identifier':'123','postmaster_start_us':'1700000005000000','database':'other_db','database_oid':999,
            'target_role':'other_role','session_role':'other_role','effective_role':'other_role','observer_role_oid':999,
            'pg_version_num':180000,'in_recovery':True,'tracking':False,'full_visibility':False,
            'observer_client_backend':False,'observer_pid':12345,'observer_start_us':'1700000000000000'}
        for key,value in changes.items():
            with self.subTest(key=key):
                f=Fake(); f.row[key]=value
                with self.assertRaises(B.TerminalBlocked): f.run()
                self.assertEqual(len(f.connections),1)
                self.assertTrue(f.connections[0].closed)

    def test_absence_partial_null_and_overflow_rows_never_success(self):
        for mode in ('partial','zero','duplicate','extra','oversize','boolpid'):
            with self.subTest(mode=mode):
                f=Fake()
                if mode=='partial': f.row['target_role_oid']=456
                if mode=='zero': f.rows=[]
                if mode=='duplicate': f.rows=[f.row,copy.deepcopy(f.row)]
                if mode=='extra': f.row['secret']='not-allowed'
                if mode=='oversize': f.row['database']='SECRET'*1000
                if mode=='boolpid': f.row['observer_pid']=True
                with self.assertRaises(B.TerminalBlocked): f.run()
                self.assertTrue(f.connections[0].closed)
                self.assertFalse(any(n.endswith('-result.json') for n in f.saved))
                self.assertNotIn('SECRET',json.dumps(f.failure()))

    def test_target_unknown_dispatch_pending_pair_and_postclose_sql_fail_before_connect(self):
        for mode in ('unknown','pending','postclose','wrong_call'):
            with self.subTest(mode=mode):
                f=Fake(); records=f.evidence['records']
                if mode=='unknown':
                    # Preserve a well-shaped original driver-unknown COMMIT.
                    row=next(r for r in records if r['channel']=='sql' and r['event']['ordinal']==3 and r['event']['phase']=='completed')
                    row['event']['confirmed']=False
                if mode=='pending':
                    records.pop(next(i for i,r in enumerate(records) if r['channel']=='sql' and r['event']['ordinal']==2 and r['event']['phase']=='completed'))
                if mode=='postclose':
                    records.append(copy.deepcopy(next(r for r in records if r['channel']=='sql')))
                if mode=='wrong_call':
                    next(r for r in records if r['channel']=='sql')['event']['call_id']=ident()
                f.rechain()
                with self.assertRaises((B.TerminalBlocked,N.ObservationError,ValueError)): f.run()
                self.assertEqual(f.connections,[])
                self.assertEqual(f.failure()['primary_error']['stage'],'target_records')

    def test_unconfirmed_query_survives_confirmed_rollback_and_close(self):
        f=Fake(); records=f.evidence['records']
        for row in records:
            if row['channel']!='sql': continue
            if row['event']['ordinal']==2 and row['event']['phase']=='completed': row['event']['confirmed']=False
            if row['event']['ordinal']==3: row['event']['template_sha256']=hashlib.sha256(b'ROLLBACK').hexdigest()
        f.rechain()
        with self.assertRaisesRegex(B.TerminalBlocked,'pending_or_unknown'): f.run()
        self.assertFalse(f.connections)

    def test_reused_or_unverified_observer_connection_closed_before_sql(self):
        for overrides in ({'fresh':False},{'prior_sql_dispatches':1},{'prior_sql_dispatches':False},
                          {'direct_session':False},{'same_server_endpoint':False},{'request_sha256':'0'*64}):
            f=Fake(); f.connection_override=overrides
            with self.assertRaisesRegex(B.TerminalBlocked,'connection_binding'): f.run()
            self.assertTrue(f.connections[0].closed); self.assertEqual(f.sql,[])
        f=Fake(); f.reject_kind='observer_connection'
        with self.assertRaisesRegex(B.TerminalBlocked,'original_connection'): f.run()
        self.assertTrue(f.connections[0].closed)

    def test_all_four_unknown_observer_dispatches_keep_original_error_and_close(self):
        for query in (B.BEGIN,B.SHOW,B.SAMPLE,'ROLLBACK'):
            with self.subTest(query=query[:16]):
                f=Fake(); f.fail_sql=query
                with self.assertRaises(TimeoutError) as got: f.run()
                self.assertIs(got.exception,f.error)
                self.assertTrue(f.connections[0].closed)
                self.assertLessEqual(len(f.sql),4)
                self.assertFalse(any(n.endswith('-result.json') for n in f.saved))
                self.assertEqual(f.failure()['primary_error']['stage'],
                    {B.BEGIN:'begin',B.SHOW:'show',B.SAMPLE:'sample','ROLLBACK':'rollback'}[query])

    def test_sql_primary_preserved_with_secondary_rollback_close_and_failure_record(self):
        f=Fake(); f.fail_sql=B.SAMPLE; f.fail_rollback=f.fail_close=True
        with self.assertRaises(TimeoutError) as got: f.run()
        self.assertIs(got.exception,f.error)
        receipt=f.failure()
        self.assertEqual(receipt['primary_error']['stage'],'sample')
        self.assertEqual([v['stage'] for v in receipt['secondary_errors']],['rollback','close'])
        self.assertNotIn('SECRET',json.dumps(receipt))
        f=Fake(); f.fail_sql=B.SAMPLE; f.fail_save='failure'
        with self.assertRaises(TimeoutError) as got: f.run()
        self.assertIs(got.exception,f.error)
        self.assertIn('terminal_failure_record',{x['phase'] for x in P.secondary_failures(got.exception)})

    def test_driver_close_return_without_closed_handle_is_not_accepted(self):
        f=Fake(); f.leave_open=True
        with self.assertRaisesRegex(B.TerminalBlocked,'driver_still_open'): f.run()
        self.assertEqual(f.failure()['primary_error']['stage'],'closed_handle')
        self.assertFalse(any(n.endswith('-result.json') for n in f.saved))

    def test_connect_failure_close_meter_failure_and_record_failure(self):
        f=Fake(); f.fail_connect=True
        with self.assertRaises(TimeoutError) as got: f.run()
        self.assertIs(got.exception,f.error); self.assertFalse(f.connections)
        self.assertEqual(f.failure()['primary_error']['stage'],'connect')
        f=Fake(); p=f.providers(); charge=p['charge']
        def failing(unit,count):
            if unit=='native_close': raise OSError('SECRET meter')
            charge(unit,count)
        p['charge']=failing
        with self.assertRaises(OSError): f.run(providers=p)
        self.assertTrue(f.connections[0].closed)
        f=Fake(); f.fail_record=True
        with self.assertRaises(OSError): f.run()
        self.assertEqual(f.connections,[])

    def test_exact_readonly_and_single_use_including_failed_attempt(self):
        f=Fake(); f.readonly='off'; observer=f.make()
        with self.assertRaisesRegex(B.TerminalBlocked,'read_only'): observer.observe(f.evidence)
        before=(len(f.sql),len(f.saved),len(f.calls))
        with self.assertRaisesRegex(B.TerminalBlocked,'single_use'): observer.observe(f.evidence)
        self.assertEqual(before,(len(f.sql),len(f.saved),len(f.calls)))
        self.assertEqual([q for q,a in f.sql],[B.BEGIN,B.SHOW,'ROLLBACK'])

    def test_parallel_reentry_and_input_mutation_cannot_change_exact_pid(self):
        f=Fake(); observer=f.make(); observer._lock.acquire()
        try:
            with self.assertRaisesRegex(B.TerminalBlocked,'parallel'): observer.observe(f.evidence)
        finally: observer._lock.release()
        self.assertFalse(f.calls)
        f=Fake(); target=copy.deepcopy(f.target); p=f.providers(); record=p['record']
        def mutate(event): target['pid']=99999; record(event)
        p['record']=mutate
        result=f.make(target=target,providers=p).observe(f.evidence)
        self.assertTrue(result['target_backend_absent_at_sample'])
        self.assertEqual(next(args for q,args in f.sql if q==B.SAMPLE),[456,12345])

    def test_unknown_persistence_readback_never_promoted_to_result(self):
        for kind in ('intent','observation','result'):
            with self.subTest(kind=kind):
                f=Fake(); f.read_corrupt=kind
                with self.assertRaisesRegex(B.TerminalBlocked,'readback'): f.run()
                self.assertEqual(f.failure()['primary_error']['stage'],kind+'_readback')
                if kind=='intent': self.assertFalse(f.connections)
                else: self.assertTrue(f.connections[0].closed)

    def test_authorization_and_source_refusal_do_not_connect(self):
        f=Fake(); p=f.providers(); p['authorize']=lambda *a:False
        with self.assertRaisesRegex(B.TerminalBlocked,'not_authorized'): f.run(providers=p)
        self.assertEqual(f.saved,{})
        f=Fake(); f.sources_ok=False
        with self.assertRaisesRegex(B.TerminalBlocked,'sources'): f.run()
        self.assertEqual(f.saved,{})
        self.assertFalse(f.connections)

    def test_evidence_snapshot_cannot_change_during_original_verification(self):
        f=Fake(); p=f.providers(); verify=p['verify_original']; original=copy.deepcopy(f.evidence)
        def mutate(kind,value):
            if kind=='prebinding': f.evidence['prebinding']['reference']='0'*64
            return verify(kind,value)
        p['verify_original']=mutate
        result=f.run(providers=p)
        self.assertEqual(result['prebinding_reference'],original['prebinding']['reference'])
        intent=next(json.loads(v) for n,v in f.saved.items() if n.endswith('-intent.json'))
        self.assertEqual(intent['evidence'],original)

    def test_final_source_change_and_persistence_error_preserve_phase(self):
        f=Fake(); p=f.providers(); checks=[]
        def sources(*args): checks.append(1); return len(checks)==1
        p['verify_sources']=sources
        with self.assertRaisesRegex(B.TerminalBlocked,'sources'): f.run(providers=p)
        self.assertEqual(f.failure()['primary_error']['stage'],'source_recheck')
        self.assertTrue(f.connections[0].closed)
        f=Fake(); f.fail_save='observation'
        with self.assertRaises(OSError): f.run()
        self.assertEqual(f.failure()['primary_error']['stage'],'observation_save')
        self.assertTrue(f.connections[0].closed)

    def test_exception_messages_and_arbitrary_class_names_not_in_failure_artifact(self):
        f=Fake(); custom=type('SECRET_provider_name',(RuntimeError,),{})
        error=custom('SECRET endpoint path'); p=f.providers()
        def fail(*args): raise error
        p['verify_original']=fail
        with self.assertRaises(custom) as got: f.run(providers=p)
        self.assertIs(got.exception,error)
        metadata=f.failure()['primary_error']
        self.assertEqual(metadata,{'stage':'prebinding','error_type':'provider_failure','error_class':'BaseException'})
        self.assertNotIn('SECRET',json.dumps(f.failure()))

    def test_start_recorder_failure_during_close_still_closes_handle(self):
        f=Fake(); p=f.providers(); record=p['record']
        def close_fault(event):
            record(event)
            if event.get('event')=='close' and event['phase']=='lifecycle_started': raise OSError('SECRET close record')
        p['record']=close_fault
        with self.assertRaises(OSError): f.run(providers=p)
        self.assertTrue(f.connections[0].closed)
        self.assertEqual(f.failure()['primary_error']['stage'],'close')
        self.assertEqual(len(f.connections),1)

    def test_driver_implicit_begin_mode_refused_before_any_sql(self):
        for value in (False,None,1):
            with self.subTest(value=value):
                f=Fake()
                def connect():
                    db=f.connect(); db.autocommit=value; return db
                with self.assertRaisesRegex(B.TerminalBlocked,'explicit_transaction_required'):
                    f.make(connect=connect).observe(f.evidence)
                self.assertEqual(f.sql,[])
                self.assertTrue(f.connections[0].closed)


if __name__=='__main__': unittest.main()
