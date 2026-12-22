from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import adapter_register as A


def schedule():
    slots={}
    for kind,role in [('auth_metadata',r) for r in ('a','b','trainer','outsider')]+[('native_io',None),('managed_auth_io',None)]:
        pair=kind+('_'+role if role else '')
        for side in ('before','after'):
            slots[pair+'_'+side]={'kind':kind,'role':role,'side':side,'pair':pair}
    return slots


class Tests(unittest.TestCase):
    def test_exact_costs_original_base_unchanged(self):
        r=A.build(schedule())
        self.assertEqual(len(r['measurement_schedule']),12)
        self.assertEqual(r['known_projection'],{'explicit_sql_normal':351,'explicit_sql_capacity':385,'auth_http':50})
        self.assertTrue(A.validate(r)); self.assertIsNone(r['full_bound']); self.assertIsNone(r['full_cleanup_reserve'])
        self.assertFalse(r['READY']); self.assertFalse(r['execution_authorized'])
        self.assertEqual(r['components'][1]['explicit_sql_normal'],48)
        self.assertEqual(r['components'][2]['explicit_sql_capacity'],14)
        self.assertEqual(r['components'][3]['explicit_sql_capacity'],32)
        self.assertEqual(r['components'][3]['native_connect_attempts'],4)
        self.assertIsNone(r['components'][3]['provider_sql'])

    def test_partial_schedule_cannot_self_admit_or_steal_old_authorization(self):
        r=A.build(schedule())
        with self.assertRaisesRegex(A.AdapterRegisterBlocked,'missing'): A.require_admission(r)
        for mutate in (lambda r:r.update(READY=True),lambda r:r.update(full_bound=2349),
                       lambda r:r['known_projection'].update(explicit_sql_normal=0),
                       lambda r:r['components'][2].update(explicit_sql_capacity=0)):
            bad=copy.deepcopy(r); mutate(bad); bad['sha256']=A.sha({k:v for k,v in bad.items() if k!='sha256'})
            with self.assertRaisesRegex(A.AdapterRegisterBlocked,'changed'): A.validate(bad)

    def test_no_query_process_or_auth_execution(self):
        with patch('subprocess.run',side_effect=AssertionError('no process')),patch('socket.create_connection',side_effect=AssertionError('no network')):
            A.build(schedule())

    def test_missing_pair_or_role_and_oversize_fail(self):
        for mutate in (lambda s:s.pop(next(iter(s))),lambda s:s[next(iter(s))].update(role='owner'),
                       lambda s:s[next(iter(s))].update(side='retry')):
            s=schedule(); mutate(s)
            with self.assertRaises(A.AdapterRegisterBlocked): A.build(s)

    def test_input_mutation_not_retroactive(self):
        s=schedule(); r=A.build(s); s.clear()
        self.assertEqual(len(r['measurement_schedule']),12)
        self.assertTrue(A.validate(r))

    def test_terminal_costs_are_explicit_but_unscheduled_not_free_or_admitted(self):
        r=A.build(schedule()); terminal=r['unscheduled_components'][0]
        self.assertIsNone(terminal['target_count'])
        self.assertFalse(terminal['included_in_known_projection'])
        self.assertEqual(terminal['per_target_costs']['explicit_sql_capacity'],4)
        self.assertEqual(terminal['per_target_costs']['native_connect_attempts'],1)
        self.assertIsNone(terminal['per_target_costs']['provider_costs'])
        self.assertIsNone(terminal['per_target_costs']['full_wal'])
        self.assertTrue(terminal['observer_terminal_still_unproven'])
        self.assertTrue(terminal['deadline_provider_admission_required'])
        self.assertIn('registration12_host_v1/backend_terminal.py',r['source_hashes'])
        for field,value in [('target_count',0),('included_in_known_projection',True)]:
            bad=copy.deepcopy(r);bad['unscheduled_components'][0][field]=value
            with self.assertRaises(A.AdapterRegisterBlocked): A.validate(bad)

    def test_prebinding_is_added_cost_not_a_free_or_double_counted_target(self):
        r=A.build(schedule()); binding=r['unscheduled_components'][1]
        self.assertEqual(binding['component'],'backend_prebinding')
        self.assertEqual(binding['additional_sql_per_target_capture'],4)
        self.assertIsNone(binding['target_count'])
        self.assertFalse(binding['included_in_known_projection'])
        self.assertTrue(binding['target_work_counted_by_original_action_not_twice'])
        self.assertTrue(binding['terminal_sample_is_separate'])
        self.assertTrue(binding['original_providers_and_deadlines_still_required'])
        self.assertIsNone(binding['per_target_costs']['provider_costs'])
        self.assertIn('registration12_host_v1/backend_binding.py',r['source_hashes'])
        bad=copy.deepcopy(r);bad['unscheduled_components'][1]['target_count']=0
        with self.assertRaises(A.AdapterRegisterBlocked): A.validate(bad)


if __name__=='__main__': unittest.main()
