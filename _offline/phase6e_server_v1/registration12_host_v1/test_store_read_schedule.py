"""Pinned original source costs; no DB/Auth/connection or budget admission."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
import store_read_schedule as S
from test_adapter_register import schedule


class Tests(unittest.TestCase):
    def test_ten_original_reads_include_login_and_action_authorization(self):
        r = S.build(schedule())
        self.assertEqual(tuple(x['phase'] for x in r['rows']), S.PHASES)
        self.assertEqual([x['origin'] for x in r['rows']].count('today_readback'), 5)
        self.assertEqual([x['origin'] for x in r['rows']].count('login_workspace_check'), 2)
        self.assertEqual(len(r['denied_calls']), 4)
        self.assertTrue(all(x['expected_target_connections'] == 0 for x in r['denied_calls']))
        self.assertEqual(r['normal_read_targets'], 10)

    def test_existing_targets_not_double_counted_and_unknown_is_not_zero(self):
        r = S.build(schedule())
        self.assertEqual(r['original_read_sql_already_counted'], 80)
        self.assertEqual(r['original_read_sql_capacity_already_counted'], 90)
        self.assertEqual(r['additional_observer_sql_capacity'], 80)
        self.assertEqual(r['known_projection_with_read_observers'],
            {'explicit_sql_normal': 431, 'explicit_sql_capacity': 465, 'auth_http': 50})
        self.assertEqual(r['additional_observer_connections'], 20)
        self.assertEqual(r['additional_observer_closes'], 20)
        self.assertIsNone(r['full_bound']); self.assertIsNone(r['full_cleanup_reserve'])
        self.assertTrue(all(x['provider_costs'] is None for x in r['rows']))

    def test_caller_cannot_promote_schedule_or_rehash_an_invented_bound(self):
        r = S.build(schedule())
        self.assertTrue(S.validate(r))
        with self.assertRaisesRegex(S.ScheduleBlocked, 'not_full_admission'): S.require_admission(r)
        for change in (lambda x: x.update(READY=True), lambda x: x.update(full_bound=2349),
                       lambda x: x['rows'].pop(),
                       lambda x: x['denied_calls'][0].update(expected_target_connections=1),
                       lambda x: x['known_projection_with_read_observers'].update(explicit_sql_normal=0)):
            bad = copy.deepcopy(r); change(bad)
            bad['sha256'] = S.A.sha({k:v for k,v in bad.items() if k != 'sha256'})
            with self.assertRaises(S.ScheduleBlocked): S.validate(bad)

    def test_source_path_drift_is_not_silently_new_work(self):
        with patch.dict(S.R.SQL_PATHS, {'login_b': ()}):
            with self.assertRaisesRegex(S.ScheduleBlocked, 'source_drift'): S.build(schedule())

    def test_no_execution_or_external_authority_and_input_copy(self):
        slots = schedule()
        with patch('subprocess.run', side_effect=AssertionError('no process')), \
             patch('socket.create_connection', side_effect=AssertionError('no network')):
            r = S.build(slots)
        slots.clear()
        self.assertTrue(S.validate(r))
        self.assertFalse(r['execution_authorized'] or r['READY'] or r['complete_budget'] or r['full_wal'])


if __name__ == '__main__': unittest.main()
