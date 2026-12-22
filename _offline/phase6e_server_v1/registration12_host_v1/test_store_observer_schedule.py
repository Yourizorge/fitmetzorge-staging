"""Observer-only provenance cost composition; no database or Auth."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import store_observer_schedule as S
from test_adapter_register import schedule


class Tests(unittest.TestCase):
    def test_exact_capture_and_terminal_for_every_original_store_transaction(self):
        r=S.build(schedule())
        self.assertEqual(len(r['rows']),26)
        self.assertEqual(sum(row['kind']=='observer' for row in r['rows']),13)
        self.assertTrue(all(row['connect_close_already_in_store_schedule'] for row in r['rows']))
        self.assertEqual(r['additional_SQL'],0)
        self.assertEqual(r['additional_connect_close_slots'],0)
        self.assertEqual(r['known_projection_with_store_observers'],
            {'explicit_sql_normal':455,'explicit_sql_capacity':495,'auth_http':50})

    def test_artifact_operations_and_bytes_are_explicit_not_hidden_SQL(self):
        r=S.build(schedule())
        self.assertEqual(r['provider_operation_caps'],{
            'artifact_writes_max':104,'artifact_write_bytes_max':1703936,
            'readbacks_max':312,'readback_bytes_max':5111808,
            'source_checks_max':130,'admission_verifications_max':78})
        self.assertIsNone(r['provider_internal_SQL'])
        self.assertFalse(r['provider_storage_deadlines_proven'])
        self.assertTrue(r['original_target_handle_factory_pending'])
        self.assertIsNone(r['full_bound'])

    def test_changed_cost_is_not_silently_admitted(self):
        costs=S.E.costs();costs['readbacks_max']+=1
        with patch.object(S.E,'costs',return_value=costs):
            with self.assertRaisesRegex(S.ScheduleBlocked,'cost_drift'):S.build(schedule())

    def test_rehashing_cannot_promote_partial_schedule(self):
        r=S.build(schedule());self.assertTrue(S.validate(r))
        with self.assertRaisesRegex(S.ScheduleBlocked,'not_full_admission'):S.require_admission(r)
        for field,value in (('READY',True),('full_bound',2349),
                            ('original_target_handle_factory_pending',False),
                            ('provider_internal_SQL',0)):
            changed=copy.deepcopy(r);changed[field]=value
            changed['sha256']=S.S.S.A.sha({k:v for k,v in changed.items() if k!='sha256'})
            with self.assertRaises(S.ScheduleBlocked):S.validate(changed)

    def test_construction_is_offline_and_caller_cannot_mutate_original_inputs(self):
        slots=schedule()
        with patch('subprocess.run',side_effect=AssertionError('no process')),\
             patch('socket.create_connection',side_effect=AssertionError('no network')):
            r=S.build(slots)
        slots.clear();self.assertTrue(S.validate(r))
        self.assertFalse(r['READY'] or r['execution_authorized'] or r['full_WAL'])


if __name__=='__main__':unittest.main()
