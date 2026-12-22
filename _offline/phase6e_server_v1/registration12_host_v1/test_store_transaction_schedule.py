"""Conservative original-transaction costs; no run admission or execution."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import store_transaction_schedule as S
from test_adapter_register import schedule


class Tests(unittest.TestCase):
    def test_exact_three_writes_and_all_ten_reads(self):
        r=S.build(schedule())
        self.assertEqual(tuple(x['phase'] for x in r['rows']),S.PHASES)
        self.assertEqual((r['read_targets'],r['write_targets']),(10,3))
        self.assertEqual([x['original_target_sql_normal'] for x in r['rows']],[12,8,11])
        self.assertEqual([x['original_target_sql_capacity'] for x in r['rows']],[13,9,11])

    def test_normal_and_reserved_sql_not_confused_or_counted_twice(self):
        r=S.build(schedule())
        self.assertEqual(r['known_projection_with_store_observers'],
            {'explicit_sql_normal':455,'explicit_sql_capacity':495,'auth_http':50})
        self.assertEqual(r['write_target_extra_capacity'],6)
        self.assertEqual([x['extra_target_capacity'] for x in r['rows']],[0,4,2])
        self.assertEqual(r['read_observer_extra_sql']+r['write_observer_extra_sql'],104)
        self.assertEqual(r['additional_observer_connections'],26)
        self.assertEqual(r['additional_observer_closes'],26)
        self.assertTrue(all(x['original_target_in_base'] for x in r['rows']))

    def test_each_target_has_conservative_unknown_commit_rollback_capacity(self):
        r=S.build(schedule())
        for row in r['rows']:
            self.assertEqual(row['attachment_target_sql_capacity'],13)
            self.assertEqual(row['additional_explicit_sql_capacity'],8+row['extra_target_capacity'])
            self.assertFalse(row['unknown_outcome_refunded'])
            self.assertIsNone(row['provider_costs'])
        self.assertFalse(r['complete_budget'] or r['READY'] or r['execution_authorized'] or r['full_wal'])
        self.assertIsNone(r['full_bound']);self.assertIsNone(r['full_cleanup_reserve'])

    def test_cannot_remove_reserve_or_promote_to_run_admission(self):
        r=S.build(schedule());self.assertTrue(S.validate(r))
        with self.assertRaisesRegex(S.ScheduleBlocked,'not_full_admission'):S.require_admission(r)
        for mutate in (lambda x:x.update(full_bound=2349),lambda x:x.update(READY=True),
                       lambda x:x['rows'][1].update(extra_target_capacity=0),
                       lambda x:x['known_projection_with_store_observers'].update(explicit_sql_capacity=489)):
            bad=copy.deepcopy(r);mutate(bad);bad['sha256']=S.S.A.sha({k:v for k,v in bad.items() if k!='sha256'})
            with self.assertRaises(S.ScheduleBlocked):S.validate(bad)

    def test_unknown_new_path_or_changed_cost_fails_before_execution(self):
        with patch.dict(S.S.R.SQL_COSTS,{'replay':(8,8)}):
            with self.assertRaisesRegex(S.ScheduleBlocked,'source_drift'):S.build(schedule())
        with patch('subprocess.run',side_effect=AssertionError('no process')), \
             patch('socket.create_connection',side_effect=AssertionError('no network')):
            S.build(schedule())

    def test_adapter_costs_and_bytes_are_in_register_binding(self):
        r=S.build(schedule())
        self.assertIn('registration12_host_v1/store_backend_binding.py',r['source_hashes'])
        bad=S.S.W.write_costs();bad['target_sql_capacity']=14
        with patch.object(S.S.W,'write_costs',return_value=bad):
            with self.assertRaisesRegex(S.ScheduleBlocked,'adapter_cost_drift'):S.build(schedule())


if __name__=='__main__':unittest.main()
