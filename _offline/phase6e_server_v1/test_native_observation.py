"""Pure driver doubles and local evidence files. No PG/Auth execution."""
import copy
import json
import pathlib
import tempfile
import threading
import types
import unittest
import uuid
from unittest.mock import patch

from native_observation import NativeObservation,ObservationError,replay,sha,read_original
from protocol import transaction
from selected_integration_runner import Journal
from store import Store,Denied
from registration_store import RegistrationStore
from registration_transport import Candidate


ID=lambda n:str(uuid.UUID(int=n))


class DB:
    def __init__(self,fail=None):self.calls=[];self.closed=0;self.fail=fail or {}
    def execute(self,q,p=None):
        self.calls.append(q)
        if q in self.fail:raise self.fail[q]
        return types.SimpleNamespace(fetchone=lambda:None)
    def close(self):self.closed+=1


class MemoryJournal:
    def __init__(self):self.rows={};self.fail_at=None
    def save(self,name,row):
        if len(self.rows)==self.fail_at:raise OSError('synthetic private value')
        if name in self.rows:raise FileExistsError()
        self.rows[name]=copy.deepcopy(row);return sha(row)


class Tests(unittest.TestCase):
    def recorder(self,journal=None,**kw):
        return NativeObservation(journal or MemoryJournal(),run_id=ID(1),action_id=ID(2),source_sha256='a'*64,**kw)
    def run_record(self,obs,db=None):
        db=db or DB()
        with transaction(lambda:db,obs.sql,'read',lifecycle_observer=obs.lifecycle) as s:
            s.execute('select synthetic_bound_value', ['do-not-export'])
        return db
    def sessions(self,o):return list(dict.fromkeys(r['event']['session_id'] for r in o.records if r['channel']=='lifecycle'))

    def test_exact_bytes_stored_privately_by_existing_immutable_journal(self):
        with tempfile.TemporaryDirectory() as d:
            j=Journal(d,ID(1));o=self.recorder(j);self.run_record(o)
            result=o.finish(expected_sessions=self.sessions(o))
            self.assertEqual(len(result['references']),10)
            for ref in result['references']:
                raw=(j.path/(ref['name']+'.json')).read_bytes()
                self.assertEqual(sha(json.loads(raw)),ref['sha256'])
            text=''.join(p.read_text() for p in j.path.glob('*.json'))
            self.assertNotIn('do-not-export',text);self.assertNotIn('select synthetic_bound_value',text)
            v=result['observation'];self.assertFalse(v['READY']);self.assertFalse(v['full_terminal_verified'])
            self.assertIsNone(v['internal_sql_commands']);self.assertIsNone(v['server_commit_confirmed'])
            self.assertTrue(v['recorded_cross_channel_order_verified'])
            read=read_original(j.path,'native-'+ID(2)+'-summary',expected_binding=o.binding,
                               expected_sha256=sha(result),expected_sessions=self.sessions(o))
            self.assertTrue(read['original_bytes_verified']);self.assertFalse(read['producer_verified'])

    def test_original_missing_changed_or_wrong_source_is_not_reconstructed(self):
        with tempfile.TemporaryDirectory() as d:
            j=Journal(d,ID(1));o=self.recorder(j);self.run_record(o);result=o.finish(expected_sessions=self.sessions(o))
            def read(binding=None):return read_original(j.path,'native-'+ID(2)+'-summary',expected_binding=binding or o.binding,expected_sha256=sha(result),expected_sessions=self.sessions(o))
            with self.assertRaises(ObservationError):read({**o.binding,'source_sha256':'b'*64})
            path=j.path/(result['references'][0]['name']+'.json');original=path.read_bytes()
            path.write_bytes(original+b' ')
            with self.assertRaises(ObservationError):read()
            path.unlink()  # This is this test's own disposable tempfile only.
            with self.assertRaises(FileNotFoundError):read()

    def test_primary_sql_failure_survives_evidence_failure(self):
        j=MemoryJournal();j.fail_at=5;o=self.recorder(j);error=RuntimeError('primary-synthetic')
        db=DB({'select synthetic_bound_value':error})
        with self.assertRaises(RuntimeError) as caught:self.run_record(o,db)
        self.assertIs(caught.exception,error);self.assertEqual(db.closed,1);self.assertTrue(o.tainted)
        with self.assertRaises(ObservationError):o.finish(expected_sessions=self.sessions(o))

    def test_reader_refuses_relative_or_linked_roots(self):
        o=self.recorder();self.run_record(o);result=o.finish(expected_sessions=self.sessions(o))
        args=dict(expected_binding=o.binding,expected_sha256=sha(result),expected_sessions=self.sessions(o))
        with self.assertRaisesRegex(ObservationError,'evidence_root'):read_original('.', 'native-'+ID(2)+'-summary',**args)
        with tempfile.TemporaryDirectory() as d,patch('pathlib.Path.is_symlink',return_value=True):
            with self.assertRaisesRegex(ObservationError,'evidence_root'):read_original(d,'native-'+ID(2)+'-summary',**args)

    def test_reader_refuses_oversized_original_even_with_matching_hash(self):
        import hashlib
        with tempfile.TemporaryDirectory() as d:
            j=Journal(d,ID(1));o=self.recorder(j);self.run_record(o);result=o.finish(expected_sessions=self.sessions(o))
            ref=result['references'][0];path=j.path/(ref['name']+'.json')
            large=b' '+path.read_bytes()+b' '*4096;path.write_bytes(large);ref['sha256']=hashlib.sha256(large).hexdigest()
            summary=j.path/('native-'+ID(2)+'-summary.json');summary.write_bytes(json.dumps(result,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode())
            with self.assertRaisesRegex(ObservationError,'original_file_hash'):
                read_original(j.path,summary.stem,expected_binding=o.binding,expected_sha256=sha(result),expected_sessions=self.sessions(o))

    def test_missing_independent_session_is_rejected(self):
        o=self.recorder();self.run_record(o)
        with self.assertRaises(ValueError):o.finish(expected_sessions=[*self.sessions(o),ID(99)])
        self.assertTrue(o.tainted)

    def test_replay_requires_bounded_list_and_valid_source_anchor(self):
        o=self.recorder();self.run_record(o)
        for records in (iter(o.records),[],o.records*1000):
            with self.assertRaisesRegex(ObservationError,'record_capacity'):replay(records,o.binding,self.sessions(o))
        with self.assertRaisesRegex(ObservationError,'binding'):replay(o.records,{**o.binding,'extra':'value'},self.sessions(o))

    def test_hash_chain_tamper_missing_duplicate_and_order(self):
        o=self.recorder();self.run_record(o)
        for variant in (o.records[:-1],o.records+[o.records[-1]],o.records[::-1]):
            with self.subTest(n=len(variant)),self.assertRaises(ValueError):replay(variant,o.binding,self.sessions(o))
        variant=copy.deepcopy(o.records);variant[3]['event']['confirmed']=False
        with self.assertRaises(ValueError):replay(variant,o.binding,self.sessions(o))

    def test_cross_channel_order_rejected_even_with_recomputed_hash_chain(self):
        o=self.recorder();self.run_record(o);variant=copy.deepcopy(o.records)
        variant[1],variant[2]=variant[2],variant[1]
        for i,row in enumerate(variant):row['ordinal']=i+1;row['previous_sha256']=sha(variant[i-1]) if i else None
        with self.assertRaisesRegex(ObservationError,'sql_outside_connection'):replay(variant,o.binding,self.sessions(o))

    def test_connect_failure_is_preserved_without_sql_or_account_calls(self):
        o=self.recorder();error=TimeoutError('secret-not-recorded')
        def fail():raise error
        with self.assertRaises(TimeoutError) as caught:
            with transaction(fail,o.sql,'read',lifecycle_observer=o.lifecycle):self.fail('body entered')
        self.assertIs(caught.exception,error)
        v=o.finish(expected_sessions=self.sessions(o))['observation']
        self.assertEqual(v['recorded_sql_dispatches'],0);self.assertEqual(v['sessions'][0]['connect'],'raised')
        self.assertNotIn('secret-not-recorded',json.dumps(o.journal.rows))

    def test_commit_unknown_is_not_cleared_by_rollback(self):
        o=self.recorder();db=DB({'COMMIT':TimeoutError()})
        with self.assertRaises(TimeoutError):self.run_record(o,db)
        v=o.finish(expected_sessions=self.sessions(o))['observation']['sessions'][0]
        self.assertEqual(v['commit'],'unknown');self.assertEqual(v['rollback'],'driver_returned');self.assertEqual(db.closed,1)

    def test_storage_failure_is_terminal_but_connection_is_closed(self):
        j=MemoryJournal();j.fail_at=4;o=self.recorder(j);db=DB()
        with self.assertRaises(OSError):self.run_record(o,db)
        self.assertEqual(db.closed,1);self.assertTrue(o.tainted)
        with self.assertRaisesRegex(ObservationError,'observation_incomplete'):o.finish(expected_sessions=self.sessions(o))

    def test_budget_does_not_skip_close_or_recredit_failed_record(self):
        o=self.recorder(max_events=4);db=DB()
        with self.assertRaisesRegex(ObservationError,'event_capacity'):self.run_record(o,db)
        self.assertEqual(o.ordinal,4);self.assertEqual(db.closed,1);self.assertTrue(o.tainted)

    def test_unexpected_content_and_operation_never_reach_journal(self):
        for event in ({'parameters':'not allowed'},{'query':'not allowed'}):
            o=self.recorder()
            with self.assertRaises(ObservationError):o.sql(event)
            self.assertEqual(o.journal.rows,{})
        o=self.recorder();self.run_record(o);event=copy.deepcopy(o.records[2]['event']);event['operation']='unregistered'
        before=len(o.journal.rows)
        with self.assertRaisesRegex(ObservationError,'sql_operation'):o.sql(event)
        self.assertEqual(len(o.journal.rows),before)

    def test_summary_is_once_and_subsequent_dispatches_fail(self):
        o=self.recorder();self.run_record(o);o.finish(expected_sessions=self.sessions(o));count=len(o.journal.rows)
        with self.assertRaises(ObservationError):o.finish(expected_sessions=self.sessions(o))
        with self.assertRaises(ObservationError):o.sql(o.records[2]['event'])
        self.assertEqual(len(o.journal.rows),count)

    def test_interleaved_sessions_keep_distinct_identity_and_original_order(self):
        o=self.recorder();barrier=threading.Barrier(2);errors=[];connections=[]
        def worker():
            db=DB();connections.append(db)
            try:
                with transaction(lambda:db,o.sql,'read',lifecycle_observer=o.lifecycle) as s:
                    barrier.wait(timeout=2);s.execute('select synthetic_bound_value')
            except BaseException as e:errors.append(type(e).__name__)
        with patch('protocol.uuid.uuid4',side_effect=[uuid.UUID(ID(10)),uuid.UUID(ID(11))]):
            threads=[threading.Thread(target=worker) for _ in range(2)]
            for t in threads:t.start()
            for t in threads:t.join(timeout=3)
        self.assertFalse(errors);self.assertTrue(all(not t.is_alive() for t in threads))
        result=o.finish(expected_sessions=[ID(10),ID(11)])['observation']
        self.assertEqual(result['recorded_sql_dispatches'],6);self.assertEqual(result['recorded_event_count'],20)
        self.assertTrue(all(db.closed==1 for db in connections))

    def test_source_run_action_bindings_are_required(self):
        for key,bad in [('run_id','no'),('action_id',None),('source_sha256','not-hash'),('max_events',True)]:
            args=dict(run_id=ID(1),action_id=ID(2),source_sha256='a'*64,max_events=10);args[key]=bad
            with self.assertRaises(ObservationError):NativeObservation(MemoryJournal(),**args)

    def test_actual_store_and_registration_entrypoints_propagate_lifecycle(self):
        for cls in (Store,RegistrationStore,Candidate):
            for operation in ('read','execute'):
                with self.subTest(cls=cls.__name__,operation=operation):
                    o=self.recorder();db=DB();s=object.__new__(cls)
                    s.observer=o.sql;s.lifecycle_observer=o.lifecycle;s.connect=lambda:db
                    s.auth=types.SimpleNamespace(verify=lambda token:{'sub':ID(3),'session_id':ID(4)})
                    s.bindings={ID(5):ID(3)};s.full_day21=False
                    error=Denied('synthetic_stop_before_data')
                    def bind(*args):raise error
                    s.bind=bind
                    with self.assertRaises(Denied) as caught:
                        if operation=='read':
                            # Candidate.read adds environment metadata only after success.
                            s.read(ID(5),'fixture-only')
                        else:s.execute(ID(5),'fixture-only',ID(6),0,{'action':'preferences','data':{}})
                    self.assertIs(caught.exception,error);self.assertEqual(db.closed,1)
                    v=o.finish(expected_sessions=self.sessions(o))['observation']['sessions'][0]
                    self.assertEqual(v['rollback'],'driver_returned')

    def test_absent_opt_in_keeps_old_transport_factories_usable(self):
        s=object.__new__(RegistrationStore);db=DB();events=[]
        s.observer=events.append;s.connect=lambda:db;s.bindings={ID(5):ID(3)}
        s.auth=types.SimpleNamespace(verify=lambda token:{'sub':ID(3),'session_id':ID(4)})
        s.bind=lambda *args:(_ for _ in ()).throw(Denied('synthetic_stop'))
        with self.assertRaises(Denied):s.read(ID(5),'fixture-only')
        self.assertEqual(db.closed,1);self.assertTrue(all(e['phase'] in ('started','completed') for e in events))

    def test_scoped_measurement_forwards_the_same_optional_recorder(self):
        from registration_proof import MeasuredRegistration
        o=self.recorder();db=DB();s=types.SimpleNamespace(runtime=types.SimpleNamespace(connect=lambda:db),observer=o.sql,lifecycle_observer=o.lifecycle)
        measured=MeasuredRegistration(s,lambda *args:self.fail('sample must not invent pair'))
        self.assertIsNone(measured.sample(ID(5),ID(6)))
        self.assertEqual(db.closed,1);self.assertIn('set transaction read only',db.calls)
        result=o.finish(expected_sessions=self.sessions(o))['observation']
        self.assertEqual(result['recorded_sql_dispatches'],4);self.assertFalse(result['READY'])

    def test_constructor_rejects_noncallable_observer_without_opening_connection(self):
        with tempfile.NamedTemporaryFile() as ca,patch('store.psycopg.connect') as connect:
            with self.assertRaisesRegex(Denied,'lifecycle_observer'):
                Store("host=localhost sslmode=verify-full sslrootcert='"+ca.name.replace('\\','/')+"'",None,enabled=True,lifecycle_observer=1)
            connect.assert_not_called()


if __name__=='__main__':unittest.main()
