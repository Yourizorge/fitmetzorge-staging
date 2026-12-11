"""Original PG17 SQL/validators/deltas; explicit fake driver, no real PG/Auth."""
import copy
from pathlib import Path
import sys
import unittest

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import protocol
import measurement_collector as C
from test_selected_security_witness import stats
from test_selected_auth_metadata import REG,LIVE,ABSENT,Cursor


class Tests(unittest.TestCase):
    def make(self,kind='native_io',**kw):
        self.events=[]; self.charges=[]; self.saved={}; self.connections=[]; self.args=[]; self.fail={}
        self.kind=kind; self.value=copy.deepcopy(LIVE) if kind=='auth_metadata' else stats(1,kind=='managed_auth_io')
        self.ro='on'; self.query=C.query_manifest()[kind]['wire']; owner=self
        class Conn:
            def __init__(conn): conn.closed=False; conn.calls=[]
            def execute(conn,query,params=None):
                conn.calls.append(query); owner.args.append(params)
                if query in owner.fail: raise owner.fail[query]
                if query.startswith('SHOW'): return Cursor({'transaction_read_only':owner.ro})
                return Cursor(owner.value if kind=='auth_metadata' else {'value':owner.value})
            def close(conn):
                conn.closed=True
                if 'close' in owner.fail: raise owner.fail['close']
        def connect():
            if 'connect' in owner.fail: raise owner.fail['connect']
            conn=Conn(); owner.connections.append(conn); return conn
        def save(name,data):
            if name in self.saved: raise FileExistsError('exclusive')
            self.saved[name]=data; return C.sha(data)
        self.identities={r:{'sub':'10000000-0000-4000-8000-'+str(i).zfill(12),
                            'session_id':'20000000-0000-4000-8000-'+str(i).zfill(12)}
                         for i,r in enumerate(('a','b','trainer','outsider'),1)}
        slots={side:{'kind':kind,'side':side,'pair':'action','role':'b' if kind=='auth_metadata' else None}
               for side in ('before','after')}
        args=dict(binding={'run_id':'90000000-0000-4000-8000-000000000001','workspace':'90000000-0000-4000-8000-000000000002',
                           'source_commit':'a'*40,'source_sha256':'b'*64},registry=REG,identities=self.identities,
                  slots=slots,query_ids=['21'],native_intents={'action':{'expected_calls':{'21':2},'readonly':['21'],
                     'query_bindings':{'21':'c'*64}}} if kind=='native_io' else {},connect=connect,
                  protocol=protocol,authorize=lambda *a:True,verify_sources=lambda *a:True,expected_sources=C.sources(),
                  charge=lambda unit,n:self.charges.append((unit,n)),record=self.events.append,
                  save_new=save,read_back=self.saved.__getitem__)
        args.update(kw); return C.MeasurementCollector(**args)

    def test_constructor_inert_and_original_queries_kept(self):
        c=self.make(); self.assertEqual(self.connections,[]); self.assertEqual(self.events,[])
        self.assertEqual(c.queries['auth_metadata']['wire'],C.M.QUERY)
        q=c.queries['native_io']; self.assertEqual(q['wire'].replace('%s','$1'),q['source'])
        self.assertNotIn('query,',q['wire']); self.assertIn('pg_stat_statements(false)',q['wire'])

    def test_native_complete_pair_keeps_background_separate_and_wal_partial(self):
        c=self.make(); before=c.collect('before'); self.value=stats(3); self.value['background']['temp_bytes']=500
        after=c.collect('after'); pair=c.pair('action')
        self.assertTrue(pair['measurement_pair_complete']); self.assertFalse(pair['full_wal']); self.assertFalse(pair['READY'])
        self.assertNotIn('complete',pair); self.assertEqual(pair['replayed']['own_temp_written'],0)
        self.assertEqual(pair['replayed']['background_temp_bytes'],500)
        self.assertFalse(pair['replayed']['background_attributed_to_collector'])
        self.assertNotEqual(before['sample_id'],after['sample_id']); self.assertEqual(len(self.connections),2)
        for conn in self.connections:
            self.assertTrue(conn.closed)
            self.assertEqual(conn.calls,['BEGIN TRANSACTION READ ONLY','SHOW transaction_read_only',self.query,'ROLLBACK'])
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),8)
        self.assertEqual(c.costs()['explicit_sql_max'],8)

    def test_managed_auth_deltas_not_full_internal_sql_or_total_wal(self):
        c=self.make('managed_auth_io'); c.collect('before'); self.value=stats(3,True); c.collect('after')
        p=c.pair('action'); self.assertEqual(p['replayed']['commands'],2); self.assertEqual(p['replayed']['wal_bytes'],20)
        self.assertFalse(p['full_wal']); self.assertFalse(p['all_writes_proven'])

    def test_auth_counts_do_not_invent_delete_or_unexpected_write_proof(self):
        c=self.make('auth_metadata'); c.collect('before'); self.value=copy.deepcopy(ABSENT); c.collect('after')
        p=c.pair('action'); self.assertEqual(p['replayed']['after'],ABSENT)
        self.assertFalse(p['replayed']['delete_transaction_proven']); self.assertIsNone(p['replayed']['unexpected_writes'])
        for secret in [*REG.values(),*[v for claim in self.identities.values() for v in claim.values()]]:
            self.assertNotIn(secret,repr(self.saved)+repr(self.events))

    def test_sources_admission_before_transport(self):
        for provider in ('authorize','verify_sources'):
            c=self.make(**{provider:lambda *a:False})
            with self.assertRaises(C.MeasurementBlocked): c.collect('before')
            self.assertEqual(self.connections,[])

    def test_before_required_no_second_dispatch_no_retry(self):
        c=self.make()
        with self.assertRaisesRegex(C.MeasurementBlocked,'before_missing'): c.collect('after')
        self.assertEqual(self.connections,[])
        with self.assertRaises(C.MeasurementBlocked): c.collect('before')
        c=self.make(); c.collect('before')
        with self.assertRaises(C.MeasurementBlocked): c.collect('before')
        self.assertEqual(len(self.connections),1)

    def test_native_expected_calls_preregistered_and_config_cannot_be_rewritten(self):
        c=self.make(); c.collect('before'); c.native_intents['action']['expected_calls']['21']=3
        with self.assertRaisesRegex(C.MeasurementBlocked,'configuration_changed'): c.collect('after')
        self.assertEqual(len(self.connections),1)
        with self.assertRaises(C.MeasurementBlocked): self.make(native_intents={})

    def test_uncertain_connect_begin_query_rollback_close_keep_original(self):
        for at in ('connect','BEGIN TRANSACTION READ ONLY','query','ROLLBACK','close'):
            with self.subTest(at=at):
                c=self.make(); original=TimeoutError('PRIVATE DETAILS'); self.fail[self.query if at=='query' else at]=original
                with self.assertRaises(TimeoutError) as caught: c.collect('before')
                self.assertIs(caught.exception,original); self.assertTrue(all(x.closed for x in self.connections))
                self.assertNotIn('PRIVATE',repr(self.saved)+repr(self.events))
                with self.assertRaises(C.MeasurementBlocked): c.collect('after')

    def test_primary_not_replaced_by_rollback_close_or_failure_save(self):
        c=self.make(); primary=ValueError('PRIVATE'); self.fail[self.query]=primary
        self.fail['ROLLBACK']=OSError('PRIVATE'); self.fail['close']=OSError('PRIVATE')
        old=c.save_new
        def save(name,data):
            if 'failure' in name: raise IOError('PRIVATE')
            return old(name,data)
        c.save_new=save
        with self.assertRaises(ValueError) as caught: c.collect('before')
        self.assertIs(caught.exception,primary); self.assertEqual(len(protocol.secondary_failures(primary)),3)

    def test_missing_readonly_stops_before_contents(self):
        c=self.make(); self.ro='off'
        with self.assertRaisesRegex(C.MeasurementBlocked,'read_only'): c.collect('before')
        self.assertEqual(self.connections[0].calls,['BEGIN TRANSACTION READ ONLY','SHOW transaction_read_only','ROLLBACK'])

    def test_tampered_original_or_missing_pair_is_no_go(self):
        c=self.make(); c.collect('before'); self.saved[c.results['before']['name']]=b'{}'
        with self.assertRaisesRegex(C.MeasurementBlocked,'original_changed'): c.collect('after')
        self.assertEqual(len(self.connections),1)
        c=self.make(); c.collect('before')
        with self.assertRaisesRegex(C.MeasurementBlocked,'pair_incomplete'): c.pair('action')

    def test_duplicate_queryid_null_extra_fields_or_unregistered_query_denied(self):
        changes=[lambda v:v['statements'].append(copy.deepcopy(v['statements'][0])),
                 lambda v:v['statements'][0].update(calls=None),
                 lambda v:v['statements'][0].update(query='PRIVATE'),
                 lambda v:v['statements'][0].update(queryid='22')]
        for change in changes:
            c=self.make(); change(self.value)
            with self.assertRaises((C.MeasurementBlocked,C.W.WitnessBlocked)): c.collect('before')
            self.assertTrue(self.connections[0].closed)

    def test_spill_reset_counter_loss_wrong_count_and_health_block_pair(self):
        changes=[lambda v:v['statements'][0].update(temp_written=1),lambda v:v.update(dealloc=1),
                 lambda v:v['statements'].clear(),lambda v:v['statements'][0].update(calls=4),
                 lambda v:v['health'].update(io_wait=1),lambda v:v['statements'][0].update(wal='2')]
        for change in changes:
            c=self.make(); c.collect('before'); self.value=stats(3); change(self.value); c.collect('after')
            with self.assertRaises((C.MeasurementBlocked,ValueError)): c.pair('action')
            self.assertTrue(c.failed)

    def test_unplanned_registered_family_must_remain_exactly_unchanged(self):
        for field,val in (('calls',2),('temp_written',1),('wal','4'),('wal_records','1'),('exec_ms',2.5)):
            with self.subTest(field=field):
                c=self.make(query_ids=['21','22']); other=copy.deepcopy(self.value['statements'][0]); other['queryid']='22'
                self.value['statements'].append(other); c.collect('before')
                self.value['statements'][0].update(calls=3,exec_ms=4.5); other[field]=val
                c.collect('after')
                with self.assertRaisesRegex(C.MeasurementBlocked,'unplanned_query_activity'): c.pair('action')
        c=self.make(query_ids=['21','22']); c.collect('before'); self.value=stats(3)
        other=copy.deepcopy(self.value['statements'][0]); other['queryid']='22'; self.value['statements'].append(other)
        c.collect('after')
        with self.assertRaisesRegex(C.MeasurementBlocked,'unplanned_query_activity'): c.pair('action')
        c=self.make(query_ids=['21','22']); other=copy.deepcopy(self.value['statements'][0]); other['queryid']='22'
        self.value['statements'].append(other); c.collect('before'); self.value['statements'][0].update(calls=3,exec_ms=4.5)
        c.collect('after'); self.assertEqual(c.pair('action')['status'],'OBSERVATIONS_ONLY')

    def test_invalid_identity_and_pair_plan_fail_before_io(self):
        c=self.make(); identities=copy.deepcopy(self.identities); identities['b']=dict(identities['a'])
        with self.assertRaises(C.MeasurementBlocked): self.make(identities=identities)
        with self.assertRaises(C.MeasurementBlocked): self.make(slots={'before':c.slots['before']})

    def test_close_happens_even_if_cost_recording_fails(self):
        c=self.make()
        def charge(unit,n):
            if unit=='native_close': raise C.MeasurementBlocked('cost_failure')
        c.charge=charge
        with self.assertRaisesRegex(C.MeasurementBlocked,'cost_failure'): c.collect('before')
        self.assertTrue(self.connections[0].closed)

    def test_reused_connection_blocked_and_closed(self):
        c=self.make(); c.collect('before'); c.connect=lambda:self.connections[0]
        with self.assertRaisesRegex(C.MeasurementBlocked,'connection_reused'): c.collect('after')
        self.assertEqual(len(self.connections[0].calls),4)

    def test_parallel_reentry_has_no_io(self):
        c=self.make(); c.lock.acquire()
        try:
            with self.assertRaisesRegex(C.MeasurementBlocked,'parallel'): c.collect('before')
        finally: c.lock.release()
        self.assertEqual(self.connections,[])


if __name__=='__main__': unittest.main()
