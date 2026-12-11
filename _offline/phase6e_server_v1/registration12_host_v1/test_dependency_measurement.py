"""Original protocol and schema, fake connections only; no provider execution."""
import copy
import hashlib
import json
import pathlib
import sys
import unittest
import uuid

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(HERE),str(ROOT)]
import protocol
import dependency_measurement as M
import dependency_cleanup as C
from test_dependency_cleanup import Fake as CleanupFake


def ident(): return str(uuid.uuid4())


class Cursor:
    def __init__(self,value): self.value=value
    def fetchall(self): return copy.deepcopy(self.value)
    def fetchone(self): return copy.deepcopy(self.value)


class Fake:
    def __init__(self):
        actors = {role:ident() for role in M.ROLES}
        self.scope = {'binding':{'run_id':ident(),'source_commit':'a'*40,'source_sha256':'b'*64,'register_sha256':'c'*64},
                      'workspace':ident(),'actors':actors,'cleanup_request':ident()}
        w = self.scope['workspace']; self.request = ident()
        self.head = [{'id':w,'fixture_run':self.scope['binding']['run_id'],'member_id':actors['b'],
                      'owner_id':actors['b'],'trainer_id':None,'route':'B'}]
        self.requests = [{'workspace_id':w,'request_id':self.request,'actor_id':actors['b'],'version':1}]
        self.revisions = [{'workspace_id':w,'version':0,'request_id':None},
                          {'workspace_id':w,'version':1,'request_id':self.request}]
        self.subjects = [{'user_id':a,'synthetic':True,'enabled':True} for a in sorted(actors.values())]
        self.audit = []
        for table,key in (('workspaces',[w]),('revisions',[w,0]),('revisions',[w,1]),('requests',[w,self.request])):
            self.audit.append(self.audit_row(table,key,'INSERT',self.request))
        self.calls = []; self.sql = []; self.saved = {}; self.originals = {}; self.connections = []; self.charges = []
        self.fail_at = self.fail_connect = self.fail_close = self.fail_rollback = self.fail_terminal = False
        self.fail_save = None; self.readonly = 'on'; self.defer = False; self.sources_ok = True
        self.error = TimeoutError('synthetic original')
        self.modify_proof = lambda kind,value: None

    def audit_row(self, table, key, op, request):
        return {'id':len(self.audit)+1,'fixture_run':self.scope['binding']['run_id'],
                'workspace_id':self.scope['workspace'],'request_id':request,
                'actor_sha':hashlib.sha256(self.scope['actors']['b'].encode()).hexdigest(),
                'xid':'123','table_name':M.SCHEMA+'.'+table,'operation':op,'key_sha':M.pk_hash(key),'at_epoch':'1700000000.000000'}

    def workspace_removed(self):
        # Change only the fake driver's in-memory state, never execute a DELETE.
        w = self.scope['workspace']
        for table,key in (('requests',[w,self.request]),('revisions',[w,0]),('revisions',[w,1]),('workspaces',[w])):
            self.audit.append(self.audit_row(table,key,'DELETE',self.scope['cleanup_request']))
        self.head=[]; self.requests=[]; self.revisions=[]

    def proof(self,kind,value):
        self.modify_proof(kind,value)
        value['reference']=M.sha(value)
        self.originals[value['reference']]=copy.deepcopy(value)
        return value

    def seed(self,binding):
        self.calls.append('schema_seed')
        return self.proof('schema_seed', {'binding':binding,'complete':True,'schema_verified':True,
            'owned_seed_verified':True,'producers_stopped':True,'dependency_scope_verified':True,'foreign_dependencies':[]})

    def terminal(self,binding,events,lifecycle):
        self.calls.append('terminal')
        if self.fail_terminal: raise ValueError('synthetic terminal failure')
        return self.proof('terminal', {'binding':binding,'complete':True,'server_terminal':True,'independent_connection':True,
            'unknown_dispatches':0,'events_sha256':M.sha({'sql':events,'lifecycle':lifecycle})})

    def attest(self,binding,observation,seed,terminal):
        self.calls.append('attest')
        if self.defer: return None
        value={'binding':binding,'complete':True,'observation_sha256':M.sha(observation)}
        if (binding['phase'],binding['point'])==('subjects','after'):
            value['subject_writes_origin']='independent_original_observer'
            value['subject_writes']=[{'workspace_id':self.scope['workspace'],'request_id':self.scope['cleanup_request'],
                'table_name':M.SCHEMA+'.subjects','operation':'DELETE','key_sha':M.pk_hash([actor]),'xid':'456',
                'actor_sha':hashlib.sha256(self.scope['actors']['b'].encode()).hexdigest()} for actor in self.scope['actors'].values()]
        return self.proof('attestation',value)

    def connect(self):
        self.calls.append('connect')
        if self.fail_connect: raise self.error
        owner=self
        class DB:
            def __init__(self): self.closed=False
            def execute(self,query,args=None):
                owner.sql.append((query,copy.deepcopy(args)))
                if len(owner.sql)==owner.fail_at: raise owner.error
                if query=='ROLLBACK' and owner.fail_rollback: raise OSError('synthetic rollback')
                if query in (M.BEGIN,'ROLLBACK'): return Cursor(None)
                if query==M.SHOW: return Cursor({'transaction_read_only':owner.readonly})
                if query==M.HEAD:
                    assert args==[owner.scope['workspace']]; data=owner.head
                elif query==M.SUBJECTS:
                    assert args==[sorted(owner.scope['actors'].values())]; data=owner.subjects
                elif query in (M.REQUESTS,M.REVISIONS,M.AUDIT):
                    assert args[0]==owner.scope['workspace'] and type(args[1]) is int and 2<=args[1]<=257
                    data=owner.requests if query==M.REQUESTS else owner.revisions if query==M.REVISIONS else owner.audit
                else: raise AssertionError('unregistered or mutating query')
                # Exercise native UUID -> canonical metadata conversion.
                result=copy.deepcopy(data)
                for row in result:
                    for key in ('id','fixture_run','workspace_id','request_id','user_id','member_id','owner_id','actor_id'):
                        if key in row and M.uid(row[key]): row[key]=uuid.UUID(row[key])
                return Cursor(result)
            def close(self):
                self.closed=True
                if owner.fail_close: raise OSError('synthetic close')
        db=DB(); self.connections.append(db); return db

    def save(self,name,data):
        if self.fail_save and self.fail_save in name: raise OSError('synthetic persistence')
        if name in self.saved: raise FileExistsError('immutable')
        self.saved[name]=data
        return hashlib.sha256(data).hexdigest()

    def providers(self):
        def authorize(binding,cost):
            self.calls.append('authorize')
            assert cost['normal_explicit_sql_per_sample']==8 and cost['full_bound'] is None
            return True
        def charge(unit,count):
            assert 'authorize' in self.calls
            self.charges.append((unit,count))
        return {'verify_sources':lambda *a:self.sources_ok,'authorize':authorize,'schema_seed':self.seed,
                'terminal':self.terminal,'attest':self.attest,
                'verify_original':lambda kind,v:self.originals.get(v['reference'])==v,
                'charge':charge,'record':lambda event:self.calls.append(('record',copy.deepcopy(event))),
                'save_new':self.save,'read_back':lambda name:self.saved[name]}

    def make(self,**kwargs):
        args={'scope':self.scope,'protocol':protocol,'connect':self.connect,'providers':self.providers()}
        args.update(kwargs)
        return M.DependencyMeasurement(**args)

    def before(self,collector): return collector(self.scope,'workspace','before',None)


class Tests(unittest.TestCase):
    def test_constructor_inert_and_limits_reserved_before_read(self):
        f=Fake(); c=f.make(); self.assertEqual(f.calls,[])
        for kwargs in ({'row_limit':True},{'audit_limit':257},{'byte_limit':4096}):
            with self.assertRaises(M.MeasurementBlocked): f.make(**kwargs)
        self.assertFalse(f.connections)
        f.before(c)
        self.assertLess(f.calls.index('authorize'),f.calls.index('connect'))
        self.assertLess(f.calls.index('schema_seed'),f.calls.index('connect'))

    def test_sources_schema_indexes_and_bounded_sql_projections(self):
        for name,digest in M.PINNED.items():
            self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest)
        schema=(ROOT/'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql').read_text()
        for fragment in ('primary key(workspace_id,version)','primary key(workspace_id,request_id)',
                         'user_id uuid primary key','id uuid primary key','integration_audit_workspace'):
            self.assertIn(fragment,schema)
        for query in M.QUERIES:
            self.assertIn('where ',query); self.assertIn(' limit ',query)
            self.assertNotIn('state_text',query); self.assertNotIn('select *',query)
            self.assertNotIn('auth.users',query); self.assertNotIn('auth.sessions',query)
        for column,limit in (('actor_sha',64),('xid',20),('table_name',64),('operation',6),('key_sha',64)):
            self.assertIn('octet_length('+column+')<='+str(limit),M.AUDIT)
        self.assertIn("actor_sha ~ '^[a-f0-9]{64}$'",M.AUDIT)
        self.assertIn("key_sha ~ '^[a-f0-9]{64}$'",M.AUDIT)
        self.assertIn("operation in ('INSERT','UPDATE','DELETE')",M.AUDIT)
        self.assertNotIn('where member_id',M.HEAD)

    def test_normal_four_slot_read_only_costs_and_originals(self):
        f=Fake(); c=f.make(); first=f.before(c)
        f.workspace_removed(); after=c(f.scope,'workspace','after',first['reference'])
        third=c(f.scope,'subjects','before',None)
        f.subjects=[]; last=c(f.scope,'subjects','after',third['reference'])
        self.assertTrue(all(v['complete'] for v in (first,after,third,last)))
        self.assertFalse(last['READY'] or last['full_wal'])
        self.assertEqual(len(last['writes']),4)
        self.assertEqual(last['subject_writes_origin'],'independent_original_observer')
        self.assertEqual(len(after['writes']),4)
        self.assertEqual(after['retained_before_audit_sha256'],first['audit_history_sha256'])
        self.assertEqual(len(f.connections),4); self.assertTrue(all(db.closed for db in f.connections))
        self.assertEqual(sum(n for u,n in f.charges if u=='explicit_sql'),32)
        self.assertEqual(sum(n for u,n in f.charges if u=='native_close'),4)
        for index in range(0,32,8):
            self.assertEqual([q for q,a in f.sql[index:index+8]],[M.BEGIN,M.SHOW,*M.QUERIES,'ROLLBACK'])
        for result in (first,after,third,last):
            data=f.saved[result['reader_id']+'-result.json']
            self.assertEqual(hashlib.sha256(data).hexdigest(),result['reference'])
            self.assertLessEqual(len(data),M.costs()['artifact_byte_limit'])
        self.assertEqual(len(f.saved),16)
        self.assertLessEqual(sum(map(len,f.saved.values())),4*M.costs()['artifact_write_bytes_per_sample_max'])

    def test_existing_cleanup_measure_accepts_only_verified_contract(self):
        f=Fake(); inventory=f.make()
        providers={name:(lambda *a:None) for name in ('verify_sources','admit','measure','terminal','verify_original',
                                                     'observer','lifecycle_observer','save_new','read_back')}
        providers.update(measure=inventory,save_new=f.save,read_back=lambda n:f.saved[n],verify_original=lambda kind,v:
            hashlib.sha256(f.saved[v['reader_id']+'-result.json']).hexdigest()==v['reference'])
        cleanup=C.DependencyCleanup(binding=f.scope['binding'],workspace=f.scope['workspace'],actors=f.scope['actors'],
            cleanup_request=f.scope['cleanup_request'],protocol=protocol,connect=lambda:None,providers=providers)
        value=cleanup._measure('workspace','before')
        self.assertTrue(value['complete']); self.assertEqual(len(value['rows']['subjects']),4)
        self.assertEqual(len(f.connections),1)  # Only inventory; no DELETE dispatched.

    def test_full_original_cleanup_with_callable_inventory_and_original_protocol_doubles(self):
        writer=CleanupFake(); reader=Fake()
        reader.scope={'binding':writer.binding,'workspace':writer.workspace,'actors':writer.actors,'cleanup_request':writer.request}
        reader.request=writer.rows['requests'][0][1]
        reader.audit=[]
        for table in ('workspaces','revisions','requests'):
            for key in writer.rows[table]:
                reader.audit.append(reader.audit_row(table,key,'INSERT',reader.request))
        # Existing writer double retains the original seven-column DELETE query
        # projection. The reader obtains the full independent history projection.
        writer.audit=[{k:v for k,v in row.items() if k not in ('id','fixture_run','at_epoch')} for row in reader.audit]
        def read_connect():
            w=writer.workspace
            reader.head=[{'id':w,'fixture_run':writer.binding['run_id'],'member_id':writer.actors['b'],
                          'owner_id':writer.actors['b'],'trainer_id':None,'route':'B'}] if writer.rows['workspaces'] else []
            reader.requests=[{'workspace_id':w,'request_id':key[1],'actor_id':writer.actors['b'],'version':1}
                             for key in writer.rows['requests']]
            reader.revisions=[{'workspace_id':w,'version':key[1],'request_id':None if key[1]==0 else reader.request}
                              for key in writer.rows['revisions']]
            reader.subjects=[{'user_id':key[0],'synthetic':True,'enabled':True} for key in writer.rows['subjects']]
            reader.audit=[{**row,'id':i,'fixture_run':writer.binding['run_id'],'at_epoch':'1700000000.000000'}
                          for i,row in enumerate(writer.audit,1)]
            return reader.connect()
        read_providers=reader.providers()
        def attest(binding,observation,seed,terminal):
            value={'binding':binding,'complete':True,'observation_sha256':M.sha(observation)}
            if (binding['phase'],binding['point'])==('subjects','after'):
                # Actual independent fake observer writes, NOT synthesized from
                # empty rows, known IDs or the reader's M45 audit.
                value.update(subject_writes_origin='independent_original_observer',
                             subject_writes=copy.deepcopy(writer.subject_writes))
            return reader.proof('attestation',value)
        read_providers['attest']=attest
        inventory=reader.make(connect=read_connect,providers=read_providers)
        providers=writer.providers(); verify=providers['verify_original']
        def verify_cleanup(kind,value):
            if kind=='measurement':
                data=reader.saved[value['reader_id']+'-result.json']
                return (hashlib.sha256(data).hexdigest()==value['reference'] and
                        json.loads(data)=={k:v for k,v in value.items() if k!='reference'})
            return verify(kind,value)
        providers.update(measure=inventory,verify_original=verify_cleanup)
        cleanup=writer.make(providers)
        result=writer.run(cleanup)
        self.assertTrue(result['complete'] and result['audit_preserved'])
        self.assertFalse(result['READY'] or result['auth_cleanup_allowed'])
        self.assertEqual(writer.rows,{table:[] for table in writer.rows})
        self.assertEqual(len(writer.subject_writes),4)
        self.assertEqual(len(writer.dispatches),12)
        self.assertEqual(len(reader.sql),32)
        self.assertTrue(all(c.closed for c in reader.connections+writer.connections))
        self.assertEqual(len(reader.connections),4)
        self.assertEqual(len(writer.connections),2)

    def test_missing_provider_or_unverified_schema_seed_fails_before_connect(self):
        f=Fake(); p=f.providers(); p.pop('terminal')
        with self.assertRaises(M.MeasurementBlocked): f.make(providers=p)
        for field in ('schema_verified','owned_seed_verified','dependency_scope_verified','producers_stopped','complete'):
            f=Fake(); f.modify_proof=lambda kind,v:v.update({field:False}) if kind=='schema_seed' else None
            with self.assertRaises(M.MeasurementBlocked): f.before(f.make())
            self.assertFalse(f.connections)
        f=Fake(); f.modify_proof=lambda kind,v:v.update(foreign_dependencies=['foreign-fk']) if kind=='schema_seed' else None
        with self.assertRaisesRegex(M.MeasurementBlocked,'foreign_dependencies'): f.before(f.make())
        self.assertFalse(f.connections)

    def test_foreign_workspace_actor_subject_or_changed_call_scope(self):
        changes=(lambda f:f.head[0].update(owner_id=ident()),lambda f:f.requests[0].update(actor_id=f.scope['actors']['a']),
                 lambda f:f.subjects[0].update(user_id=ident()),lambda f:f.audit[0].update(fixture_run=ident()))
        for change in changes:
            f=Fake(); change(f)
            with self.assertRaises(M.MeasurementBlocked): f.before(f.make())
            self.assertTrue(all(db.closed for db in f.connections))
        f=Fake(); c=f.make(); scope=copy.deepcopy(f.scope); scope['workspace']=ident()
        with self.assertRaisesRegex(M.MeasurementBlocked,'scope_changed'): c(scope,'workspace','before',None)
        self.assertFalse(f.connections)

    def test_truncation_sentinel_is_retained_and_never_accepted(self):
        for field in ('head','requests','revisions','subjects','audit'):
            f=Fake()
            if field=='head': f.head*=2
            elif field=='subjects': f.subjects.append(copy.deepcopy(f.subjects[0]))
            elif field=='requests': f.requests*=2
            elif field=='revisions': f.revisions.append(copy.deepcopy(f.revisions[0]))
            else: f.audit.append(copy.deepcopy(f.audit[0]))
            c=f.make(row_limit=1 if field=='requests' else 2,audit_limit=4)
            with self.assertRaisesRegex(M.MeasurementBlocked,'truncated'): f.before(c)
            captured=[json.loads(raw) for name,raw in f.saved.items() if name.endswith('-inventory.json')]
            self.assertEqual(len(captured),1); self.assertGreater(captured[0]['queries_returned'],0)
            self.assertTrue(f.connections[0].closed)

    def test_duplicate_keys_missing_audit_and_oversized_columns_fail(self):
        changes=(lambda f:f.requests.append(copy.deepcopy(f.requests[0])),
                 lambda f:f.revisions.append(copy.deepcopy(f.revisions[0])),
                 lambda f:f.audit.clear(),lambda f:f.audit[0].update(key_sha=None),
                 lambda f:f.audit[0].update(xid='7'*21))
        for change in changes:
            f=Fake(); change(f)
            with self.assertRaises(M.MeasurementBlocked): f.before(f.make())
            self.assertTrue(f.connections[0].closed)
            self.assertFalse(any(name.endswith('-result.json') for name in f.saved))

    def test_original_history_removal_and_mutation_fail_after(self):
        for mutation in ('remove','change'):
            f=Fake(); c=f.make(); before=f.before(c)
            f.workspace_removed()
            if mutation=='remove': f.audit.pop(0)
            else: f.audit[0]['at_epoch']='1700000001.000000'
            with self.assertRaisesRegex(M.MeasurementBlocked,'audit_history_lost'):
                c(f.scope,'workspace','after',before['reference'])

    def test_before_reference_and_byte_original_are_bound(self):
        f=Fake(); c=f.make(); before=f.before(c)
        with self.assertRaisesRegex(M.MeasurementBlocked,'before_reference'): c(f.scope,'workspace','after','0'*64)
        f=Fake(); c=f.make(); before=f.before(c); f.saved[before['reader_id']+'-result.json']=b'{}'
        with self.assertRaisesRegex(M.MeasurementBlocked,'original_changed'): c(f.scope,'workspace','after',before['reference'])
        self.assertEqual(len(f.connections),1)

    def test_all_eight_unknown_dispatch_positions_preserve_error_and_close(self):
        for ordinal in range(1,9):
            f=Fake(); f.fail_at=ordinal; c=f.make()
            with self.assertRaises(TimeoutError) as got: f.before(c)
            self.assertIs(got.exception,f.error)
            self.assertTrue(f.connections[0].closed)
            self.assertLessEqual(len(f.sql),8)
            self.assertIn('terminal',f.calls)
            with self.assertRaises(M.MeasurementBlocked): f.before(c)
            self.assertEqual(len(f.connections),1)

    def test_primary_survives_rollback_close_terminal_and_persistence_failures(self):
        f=Fake(); f.fail_at=3; f.fail_rollback=f.fail_close=f.fail_terminal=True; f.fail_save='failure'
        with self.assertRaises(TimeoutError) as got: f.before(f.make())
        self.assertIs(got.exception,f.error); self.assertTrue(f.connections[0].closed)
        phases={r['phase'] for r in protocol.secondary_failures(got.exception)}
        self.assertTrue({'measurement_rollback','measurement_close','measurement_terminal','measurement_failure_record'}<=phases)

    def test_connect_failure_and_close_charge_failure_still_attempt_terminal(self):
        f=Fake(); f.fail_connect=True
        with self.assertRaises(TimeoutError): f.before(f.make())
        self.assertIn('terminal',f.calls); self.assertFalse(f.connections)
        f=Fake(); p=f.providers(); charge=p['charge']
        def broken(unit,count):
            if unit=='native_close': raise OSError('synthetic close meter')
            charge(unit,count)
        p['charge']=broken
        with self.assertRaises(OSError): f.before(f.make(providers=p))
        self.assertTrue(f.connections[0].closed); self.assertIn('terminal',f.calls)

    def test_readonly_exact_on_and_no_read_after_unknown_begin(self):
        f=Fake(); f.readonly='off'
        with self.assertRaisesRegex(M.MeasurementBlocked,'not_readonly'): f.before(f.make())
        self.assertEqual([q for q,a in f.sql],[M.BEGIN,M.SHOW,'ROLLBACK'])
        f=Fake(); f.fail_at=1
        with self.assertRaises(TimeoutError): f.before(f.make())
        self.assertEqual([q for q,a in f.sql],[M.BEGIN,'ROLLBACK'])

    def test_missing_terminal_or_attestation_cannot_complete_from_counts(self):
        f=Fake(); f.modify_proof=lambda kind,v:v.update(server_terminal=False) if kind=='terminal' else None
        with self.assertRaisesRegex(M.MeasurementBlocked,'terminal_unverified'): f.before(f.make())
        self.assertTrue(any(name.endswith('-inventory.json') for name in f.saved))
        f=Fake(); f.defer=True; c=f.make(); observed=f.before(c)
        self.assertFalse(observed['complete'] or observed['server_terminal'] or observed['schema_verified'])
        self.assertEqual(observed['status'],'OBSERVATIONS_ONLY')
        with self.assertRaises(M.MeasurementBlocked): c(f.scope,'workspace','after',observed['reference'])

    def test_subject_after_requires_exact_independent_original_writes(self):
        for mutation in ('missing','foreign','duplicate'):
            f=Fake(); c=f.make(); before=f.before(c); f.workspace_removed(); c(f.scope,'workspace','after',before['reference'])
            before=c(f.scope,'subjects','before',None); f.subjects=[]
            def change(kind,v):
                if kind!='attestation' or 'subject_writes' not in v: return
                if mutation=='missing': v.pop('subject_writes_origin')
                elif mutation=='foreign': v['subject_writes'][0]['workspace_id']=ident()
                else: v['subject_writes'][0]=copy.deepcopy(v['subject_writes'][1])
            f.modify_proof=change
            with self.assertRaisesRegex(M.MeasurementBlocked,'subject_'): c(f.scope,'subjects','after',before['reference'])

    def test_reused_connection_closed_and_parallel_call_no_extra_io(self):
        f=Fake(); c=f.make(); before=f.before(c); c._connect=lambda:f.connections[0]
        with self.assertRaisesRegex(M.MeasurementBlocked,'connection_reused'): c(f.scope,'workspace','after',before['reference'])
        self.assertTrue(f.connections[0].closed)
        f=Fake(); c=f.make(); c._lock.acquire()
        try:
            with self.assertRaisesRegex(M.MeasurementBlocked,'parallel'): f.before(c)
        finally: c._lock.release()
        self.assertFalse(f.calls)

    def test_external_scope_mutation_cannot_change_dispatched_query_keys(self):
        f=Fake(); provided=copy.deepcopy(f.scope); p=f.providers(); seed=p['schema_seed']
        def mutate(binding):
            provided['workspace']=ident(); provided['actors']['b']=ident()
            return seed(binding)
        p['schema_seed']=mutate; c=f.make(providers=p)
        result=c(provided,'workspace','before',None)
        self.assertEqual(result['scope_sha256'],M.sha(f.scope))
        self.assertEqual([args[0] for q,args in f.sql if q in (M.HEAD,M.REQUESTS,M.REVISIONS,M.AUDIT)],
                         [f.scope['workspace']]*4)

    def test_original_rejection_and_final_readback_corruption_never_complete(self):
        f=Fake(); p=f.providers(); p['verify_original']=lambda *a:False
        with self.assertRaisesRegex(M.MeasurementBlocked,'schema_seed_original'): f.before(f.make(providers=p))
        self.assertFalse(f.connections)
        f=Fake(); p=f.providers()
        p['read_back']=lambda name:b'corrupt' if name.endswith('-result.json') else f.saved[name]
        with self.assertRaisesRegex(M.MeasurementBlocked,'measurement_readback'): f.before(f.make(providers=p))
        self.assertTrue(f.connections[0].closed)
        self.assertTrue(any(name.endswith('-failure.json') for name in f.saved))

    def failure(self, fake):
        failures=[json.loads(data) for name,data in fake.saved.items() if name.endswith('-failure.json')]
        self.assertEqual(len(failures),1)
        self.assertFalse(failures[0]['complete'])
        return failures[0]

    def test_seed_source_provider_failures_have_distinct_safe_stage_before_sql(self):
        for provider,stage in (('schema_seed','schema_seed'),('verify_sources','source_verify'),
                               ('verify_original','schema_seed_verify_original')):
            with self.subTest(provider=provider):
                f=Fake(); p=f.providers(); error=ValueError('SECRET provider connection details')
                def fail(*args): raise error
                p[provider]=fail
                with self.assertRaises(ValueError) as got: f.before(f.make(providers=p))
                self.assertIs(got.exception,error)
                receipt=self.failure(f)
                self.assertEqual(receipt['primary_error'],{'stage':stage,'error_type':'provider_failure','error_class':'ValueError'})
                self.assertEqual(receipt['secondary_errors'],[])
                self.assertEqual(f.sql,[])
                self.assertNotIn('SECRET',json.dumps(receipt))

    def test_safe_blocked_code_and_arbitrary_exception_name_never_leak_message(self):
        custom=type('SECRET_provider_name',(RuntimeError,),{})
        errors=(M.MeasurementBlocked('measurement_seed_missing'),
                M.MeasurementBlocked('measurement_SECRET_credentials'),
                M.MeasurementBlocked('measurement_'+'a'*200),
                M.MeasurementBlocked('measurement_seed_missing\n'),
                custom('SECRET driver text'))
        for index,error in enumerate(errors):
            with self.subTest(index=index):
                f=Fake(); p=f.providers()
                def fail(*args): raise error
                p['schema_seed']=fail
                with self.assertRaises(type(error)) as got: f.before(f.make(providers=p))
                self.assertIs(got.exception,error)
                receipt=self.failure(f); metadata=receipt['primary_error']
                self.assertEqual(metadata['error_type'],'measurement_seed_missing' if index==0 else 'provider_failure')
                self.assertEqual(metadata['error_class'],'BaseException' if index==4 else 'MeasurementBlocked')
                self.assertNotIn('SECRET',json.dumps(receipt))
                self.assertLess(len(json.dumps(metadata)),220)

    def test_sql_primary_and_cleanup_secondary_stages_are_retained_separately(self):
        f=Fake(); f.fail_at=3; f.fail_rollback=f.fail_close=f.fail_terminal=True
        with self.assertRaises(TimeoutError) as got: f.before(f.make())
        self.assertIs(got.exception,f.error)
        receipt=self.failure(f)
        self.assertEqual(receipt['primary_error'],{'stage':'sql_head','error_type':'provider_failure','error_class':'TimeoutError'})
        self.assertEqual([x['stage'] for x in receipt['secondary_errors']],['rollback','close','terminal'])
        self.assertEqual([x['error_class'] for x in receipt['secondary_errors']],['OSError','OSError','ValueError'])
        self.assertNotIn('synthetic',json.dumps(receipt))
        self.assertTrue(f.connections[0].closed)
        f=Fake(); f.fail_rollback=True
        with self.assertRaises(OSError): f.before(f.make())
        receipt=self.failure(f)
        self.assertEqual(receipt['primary_error']['stage'],'rollback')
        self.assertEqual(receipt['secondary_errors'],[])

    def test_persistence_readback_and_corruption_have_distinct_stable_metadata(self):
        for mode,stage in (('save','inventory_save'),('readback','result_readback'),('corrupt','result_readback')):
            with self.subTest(mode=mode):
                f=Fake(); p=f.providers(); error=OSError('SECRET artifact path')
                if mode=='save':
                    save=p['save_new']
                    def broken(name,data):
                        if name.endswith('-inventory.json'): raise error
                        return save(name,data)
                    p['save_new']=broken
                else:
                    def read(name):
                        if name.endswith('-result.json'):
                            if mode=='readback': raise error
                            return b'corrupt'
                        return f.saved[name]
                    p['read_back']=read
                with self.assertRaises(M.MeasurementBlocked if mode=='corrupt' else OSError) as got:
                    f.before(f.make(providers=p))
                if mode!='corrupt': self.assertIs(got.exception,error)
                receipt=self.failure(f)
                self.assertEqual(receipt['primary_error']['stage'],stage)
                self.assertEqual(receipt['primary_error']['error_type'],'measurement_readback' if mode=='corrupt' else 'provider_failure')
                self.assertEqual(receipt['secondary_errors'],[])
                self.assertNotIn('SECRET',json.dumps(receipt))

    def test_old_original_readback_failure_has_new_attempt_receipt_no_new_sql(self):
        f=Fake(); p=f.providers(); broken=False; error=OSError('SECRET original path')
        def read(name):
            if broken and name.endswith('-result.json'): raise error
            return f.saved[name]
        p['read_back']=read; collector=f.make(providers=p); before=f.before(collector)
        broken=True
        with self.assertRaises(OSError) as got:
            collector(f.scope,'workspace','after',before['reference'])
        self.assertIs(got.exception,error)
        receipt=self.failure(f)
        self.assertEqual(receipt['primary_error']['stage'],'original_readback')
        self.assertEqual(receipt['binding']['before_reference'],before['reference'])
        self.assertNotEqual(receipt['binding']['reader_id'],before['reader_id'])
        self.assertEqual(len(f.sql),8)
        self.assertEqual(len(f.connections),1)
        self.assertNotIn('SECRET',json.dumps(receipt))


if __name__=='__main__': unittest.main()
