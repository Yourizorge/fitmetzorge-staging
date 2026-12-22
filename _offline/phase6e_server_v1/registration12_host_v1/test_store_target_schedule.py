"""Only source-bound known costs, never a new execution budget."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import store_target_schedule as S
from test_adapter_register import schedule


class Tests(unittest.TestCase):
    def test_exact_factories_do_not_charge_original_connections_twice(self):
        r=S.build(schedule())
        self.assertEqual(len(r['rows']),39)
        self.assertEqual(r['target_factories'],13);self.assertEqual(r['observer_factories'],26)
        self.assertEqual(r['additional_SQL'],0);self.assertEqual(r['additional_connect_close_slots'],0)
        self.assertEqual(r['known_projection_with_store_observers'],
            {'explicit_sql_normal':455,'explicit_sql_capacity':495,'auth_http':50})
        self.assertEqual(r['provider_operation_caps'],{'artifact_writes_max':156,
            'artifact_write_bytes_max':2555904,'readbacks_max':468,'readback_bytes_max':7667712,
            'source_checks_max':195,'admission_verifications_max':117})

    def test_code_wiring_is_not_a_complete_budget_or_actual_provider_approval(self):
        r=S.build(schedule());self.assertTrue(S.validate(r))
        self.assertTrue(r['target_factory_code_wired'] and r['authentic_provider_admission_pending'])
        self.assertIsNone(r['full_bound']);self.assertIsNone(r['provider_internal_SQL'])
        with self.assertRaisesRegex(S.ScheduleBlocked,'not_full_admission'):S.require_admission(r)
        for field,value in (('READY',True),('full_bound',2349),('provider_internal_SQL',0)):
            changed=copy.deepcopy(r);changed[field]=value
            changed['sha256']=S.O.S.S.A.sha({k:v for k,v in changed.items() if k!='sha256'})
            with self.assertRaises(S.ScheduleBlocked):S.validate(changed)

    def test_source_cost_drift_is_blocked_before_any_execution(self):
        costs=S.O.E.costs();costs['artifact_writes_max']=0
        with patch.object(S.O.E,'costs',return_value=costs):
            with self.assertRaises(S.O.ScheduleBlocked):S.build(schedule())


if __name__=='__main__':unittest.main()
