"""Pure replay of synthetic files through actual original readers/delta code."""
import copy
import hashlib
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import selected_security_witness as W


BINDING={'run_id':'98000000-0000-4000-8000-000000000001','source_sha256':'a'*64,'environment':'local_synthetic'}
CASE='concurrent_cas'


def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()


def stats(calls=1,managed=False):
    row={'queryid':'21','calls':calls,'since':'2026-12-02T18:00:00Z','temp_read':0,'temp_written':0,'exec_ms':1.5*calls}
    if managed:row['wal_bytes']=str(calls*10)
    else:row.update(wal='0',wal_records='0',wal_fpi='0')
    value={'reset':'2026-12-02T18:00:00Z','dealloc':0,'statements':[row]}
    if managed:value['track_utility']='on'
    else:value.update(background={'reset':'2026-12-02T18:00:00Z','temp_bytes':0},health={'io_wait':0,'long_active':0})
    return value


class Files:
    def __init__(self,root):self.root=pathlib.Path(root);self.records=[];self.values={}
    def add(self,name,value,kind,phase,case=CASE):
        raw=encoded(value);(self.root/name).write_bytes(raw);self.values[name]=value
        self.records.append({'path':name,'sha256':W.digest(raw),'bytes':len(raw),'kind':kind,'phase':phase,'case':case})
        return self.records[-1]
    def index(self,alter=None):
        index={'format':'selected-local-witness-index-v1',**BINDING,'records':self.records}
        if alter:alter(index)
        raw=encoded(index);(self.root/'index.json').write_bytes(raw)
        return {'path':'index.json','sha256':W.digest(raw),'bytes':len(raw)}
    def reader(self,alter=None,sources=None):return W.OriginalReplay(self.root,self.index(alter),BINDING,sources or W.source_bindings())
    def pair(self,managed=False):
        kind='managed_auth_io' if managed else 'native_io'
        self.add('before.json',stats(1,managed),kind,'before');self.add('after.json',stats(3,managed),kind,'after')
        if not managed:self.add('intent.json',{'expected':{'21':2},'readonly':['21'],'bindings':{'21':'b'*64}},'io_intent','intent')
        return self
    def replace(self,name,value):
        raw=encoded(value);(self.root/name).write_bytes(raw);self.values[name]=value
        for r in self.records:
            if r['path']==name:r.update(sha256=W.digest(raw),bytes=len(raw))


class ReadbackTests(unittest.TestCase):
    def setUp(self):self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.f=Files(self.temp.name)
    def test_existing_readers_and_numeric_delta_execute_without_process_or_network(self):
        self.f.pair()
        with patch('subprocess.run',side_effect=AssertionError('no process')),patch('socket.create_connection',side_effect=AssertionError('no network')):
            reader=self.f.reader();out=reader.native_io(CASE,'before.json','after.json','intent.json')
        self.assertEqual(out['replayed']['queries'][0]['calls'],2)
        self.assertEqual(out['status'],'OBSERVATIONS_ONLY');self.assertFalse(out['READY'])
        self.assertEqual(out['additional_SQL_commands'],0);self.assertFalse(out['full_wal_complete'])
        self.assertTrue(reader.io.delta.__code__.co_filename.endswith('integral_io.py'))
        self.assertTrue(reader.evidence.__class__.__module__.startswith('_fmz_selected_witness_originals_'))
    def test_exact_original_receipt_and_typed_value_match(self):
        value={**BINDING,'complete':True,'own_temp_writes':0}
        ref=self.f.add('receipt.json',value,'security_receipt','receipt')
        reader=self.f.reader();receipt={**value,'reference_sha256':ref['sha256']}
        self.assertTrue(reader.verify_original(receipt))
        for key,bad in [('complete',1),('own_temp_writes',False),('source_sha256','f'*64)]:
            with self.subTest(key=key),self.assertRaises(W.WitnessBlocked):reader.verify_original({**receipt,key:bad})
    def test_original_content_match_is_not_gate_admission(self):
        ref=self.f.add('receipt.json',{'complete':True},'security_receipt','receipt');reader=self.f.reader()
        self.assertTrue(reader.verify_original({'complete':True,'reference_sha256':ref['sha256']}))
        for fn in (reader.before_security,reader.after_security,reader.security_closeout):
            with self.assertRaises(W.WitnessBlocked):fn()
        self.assertFalse(reader.finish()['producer_authority_verified'])
    def test_empty_or_unknown_receipt_rejected(self):
        self.f.pair();reader=self.f.reader()
        for receipt in ({},{'complete':True},{'reference_sha256':'a'*64},{'complete':True,'reference_sha256':'f'*64}):
            with self.assertRaises(W.WitnessBlocked):reader.verify_original(receipt)
    def test_mismatched_hash_or_size_rejected(self):
        self.f.pair()
        for key,value in [('sha256','f'*64),('bytes',1),('bytes',True)]:
            with self.subTest(key=key),self.assertRaises((W.WitnessBlocked,ValueError)):
                self.f.reader(lambda index:index['records'][0].update({key:value}))
            self.f.replace('before.json',stats())
    def test_wrong_run_source_environment_or_source_code_rejected(self):
        self.f.pair()
        for key,value in [('run_id','98000000-0000-4000-8000-000000000002'),('source_sha256','f'*64),('environment','staging')]:
            with self.subTest(key=key),self.assertRaisesRegex(W.WitnessBlocked,'index_binding'):
                self.f.reader(lambda i:i.update({key:value}))
        sources=W.source_bindings();sources[W.MODULES['io']]='f'*64
        with self.assertRaisesRegex(W.WitnessBlocked,'source_inventory'):self.f.reader(sources=sources)
    def test_path_escape_and_case_alias_blocked(self):
        self.f.pair()
        with self.assertRaises(ValueError):self.f.reader(lambda i:i['records'][0].update(path='../before.json'))
        self.f.records[0]['path']='before.json'
        duplicate=copy.deepcopy(self.f.records[0]);duplicate['path']='BEFORE.json'
        (self.f.root/'BEFORE.json').write_bytes(encoded(stats()))
        with self.assertRaises(ValueError):self.f.reader(lambda i:i['records'].append(duplicate))
    def test_duplicate_json_and_nonfinite_original_rejected(self):
        self.f.pair()
        for raw in (b'{"a":1,"a":2}',b'{"v":NaN}'):
            (self.f.root/'before.json').write_bytes(raw);self.f.records[0].update(sha256=W.digest(raw),bytes=len(raw))
            with self.assertRaises(ValueError):self.f.reader()
    def test_drift_after_initial_load_is_detected(self):
        self.f.pair();reader=self.f.reader();(self.f.root/'after.json').write_bytes(b'{}')
        with self.assertRaisesRegex(W.WitnessBlocked,'original_changed'):reader.native_io(CASE,'before.json','after.json','intent.json')
    def test_index_drift_is_detected_at_closeout(self):
        self.f.pair();reader=self.f.reader();(self.f.root/'index.json').write_bytes(b'{}')
        with self.assertRaisesRegex(W.WitnessBlocked,'original_changed'):reader.finish()
    def test_phase_case_and_kind_cannot_be_substituted(self):
        self.f.pair();reader=self.f.reader()
        for args in [(CASE,'after.json','before.json','intent.json'),('foreign_read','before.json','after.json','intent.json')]:
            with self.assertRaisesRegex(W.WitnessBlocked,'record_binding'):reader.native_io(*args)
        with self.assertRaisesRegex(W.WitnessBlocked,'record_binding'):reader.managed_auth_io(CASE,'before.json','after.json')
    def test_manifest_and_data_capacity_bounded_before_load(self):
        self.f.pair()
        with self.assertRaisesRegex(W.WitnessBlocked,'index_capacity'):self.f.reader(lambda i:i.update(records=i['records']*44))
        with self.assertRaisesRegex(W.WitnessBlocked,'reference_values'):self.f.reader(lambda i:i['records'][0].update(bytes=1400001))


class NumericTests(unittest.TestCase):
    def setUp(self):self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.f=Files(self.temp.name)
    def replay(self):return self.f.reader().native_io(CASE,'before.json','after.json','intent.json')
    def test_background_increase_not_assigned_to_registered_collector(self):
        self.f.pair();after=stats(3);after['background']['temp_bytes']=50000000;self.f.replace('after.json',after)
        out=self.replay();self.assertEqual(out['replayed']['background_temp_bytes'],50000000)
        self.assertEqual(out['replayed']['own_temp_written'],0);self.assertFalse(out['replayed']['background_attributed_to_collector'])
        self.assertFalse(out['full_io_complete'])
    def test_own_spill_read_wal_wrong_count_reset_and_health_fail(self):
        self.f.pair()
        changes=[lambda x:x['statements'][0].update(temp_written=1),lambda x:x['statements'][0].update(wal='1'),
            lambda x:x['statements'][0].update(calls=4),lambda x:x.update(dealloc=1),lambda x:x['health'].update(io_wait=1),
            lambda x:x['statements'][0].update(since='2026-12-02T19:00:00Z')]
        for change in changes:
            after=stats(3);change(after);self.f.replace('after.json',after)
            with self.assertRaises(W.WitnessBlocked):self.replay()
    def test_truthy_booleans_nonfinite_duplicate_query_and_extra_fields_fail(self):
        self.f.pair()
        changes=[lambda x:x['statements'][0].update(temp_written=False),lambda x:x['statements'][0].update(calls=True),
            lambda x:x.update(dealloc=False),lambda x:x['health'].update(io_wait=False),lambda x:x['statements'].append(copy.deepcopy(x['statements'][0])),
            lambda x:x.update(query_text='forbidden')]
        for change in changes:
            after=stats(3);change(after);self.f.replace('after.json',after)
            with self.assertRaises(W.WitnessBlocked):self.replay()
    def test_empty_or_boolean_dispatch_count_not_zero_or_pass(self):
        self.f.pair()
        for counts in ({},{'21':False},{'21':0},{'21':2350}):
            self.f.replace('intent.json',{'expected':counts,'readonly':['21'],'bindings':{'21':'b'*64}})
            with self.assertRaises(W.WitnessBlocked):self.replay()
    def test_native_counter_disappearance_not_ignored_as_background(self):
        self.f.pair();before=stats();other=copy.deepcopy(before['statements'][0]);other['queryid']='22';before['statements'].append(other)
        self.f.replace('before.json',before)
        with self.assertRaisesRegex(W.WitnessBlocked,'counter_disappeared'):self.replay()
    def test_managed_auth_reuses_actual_difference_without_write_claim(self):
        self.f.pair(True);reader=self.f.reader();out=reader.managed_auth_io(CASE,'before.json','after.json')
        self.assertEqual(out['replayed']['commands'],2);self.assertEqual(out['replayed']['wal_bytes'],20)
        self.assertFalse(out['auth_write_coverage_complete']);self.assertFalse(out['READY'])
        self.assertTrue(reader.auth_io.difference.__code__.co_filename.endswith('auth_protocol.py'))
    def test_managed_auth_deleted_counter_tracking_reset_and_spill_fail(self):
        self.f.pair(True)
        for change in (lambda x:x.update(statements=[]),lambda x:x.update(track_utility='off'),
                       lambda x:x.update(dealloc=1),lambda x:x['statements'][0].update(temp_read=1)):
            after=stats(3,True);change(after);self.f.replace('after.json',after)
            with self.assertRaises(W.WitnessBlocked):self.f.reader().managed_auth_io(CASE,'before.json','after.json')


if __name__=='__main__':unittest.main(verbosity=2)
