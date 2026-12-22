"""Original full HTTP/consumer/store transactions; synthetic driver/Auth/gates.

One test uses original frozen12 domain Node worker as well. This is not a real
PostgreSQL/Auth probe, no independent WAL/control proof or cleanup admission.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import json
from pathlib import Path
import sys
import unittest

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import consumer as C
import test_store_read_http_binding as R
import store_read_schedule as RS


class Tests(unittest.TestCase):
    def make(self,**kw):
        self.t=R.Tests();self.addCleanup(self.t.doCleanups)
        self.host=self.t.make(writes=True,**kw)
        self.driver=self.t.t.driver;self.env=self.t.t.t.env
        return self.host

    def run_host(self):return self.t.t.run_host()

    def check_normal(self,result):
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY');self.assertFalse(result['READY'])
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(len(self.driver.connections),13)
        self.assertEqual(len(self.t.terminals),13)
        self.assertEqual(len(self.t.bindings),17) # Four authorization denials have no native target.
        self.assertEqual(len(self.t.write_admissions),3)
        read_phases=[];write_phases=[]
        for binding,f,phase in self.t.bindings:
            config=binding.configuration()
            if not f.f.sql:continue
            info=binding.terminal_input();sid=info['binding']['call_id']
            sql=[e for e in self.host.consumer._sql if e['call_id']==sid]
            self.assertTrue(all(e['operation']==config['operation'] for e in sql))
            self.assertEqual(sum(n for u,n in f.f.charges if u=='explicit_sql'),4)
            (read_phases if config['operation']=='registration12_read' else write_phases).append(phase)
        self.assertEqual(tuple(read_phases),RS.PHASES)
        self.assertEqual(write_phases,['register','same_id_replay','rollback_after_receipt'])
        self.assertEqual(sum(len(c.queries) for c in self.driver.connections),111)
        self.assertEqual(sum(len(f.f.sql) for _,f,_ in self.t.bindings),52)
        self.assertEqual(sum(len(f.sql) for f,_ in self.t.terminals),52)
        self.assertEqual(len(self.t.t.t.connections)*4,44)
        self.assertEqual(self.host.auth.snapshot()['charged'],29)
        self.assertTrue(all(c.closed for c in self.driver.connections))
        self.assertTrue(all(c.closed for _,f,_ in self.t.bindings for c in f.f.connections))
        self.assertTrue(all(c.closed for f,_ in self.t.terminals for c in f.connections))
        self.assertEqual(len(self.env.requests),1);self.assertEqual(self.env.state['revision'],1)
        self.assertFalse(self.env.closed) # No parent Auth delete.
        self.assertEqual(self.host.diagnostics()['http_observation']['status'],'STOPPED')
        for _,scope in self.t.terminals:
            if scope['operation']=='registration12_write':
                self.assertIn('admission_reference',scope)
                self.assertNotIn('request',scope);self.assertNotIn('data',scope);self.assertNotIn('token',scope)
                self.assertIn(scope['admission_reference'],self.t.write_admissions)

    def test_complete_source_consumer_and_all_thirteen_original_transactions_attach(self):
        self.make();self.check_normal(self.run_host())

    def test_same_wiring_with_original_frozen_registration_domain(self):
        self.make(real_domain=True);self.check_normal(self.run_host())
        state=self.env.state;initial=self.t.initial_domain_state
        self.assertEqual(state['source'],initial['source']);self.assertEqual(state['original'],initial['original'])
        row=state['records'][0]['input']['sets'][0]
        self.assertEqual(row['rir'],0);self.assertIsNone(row['rpe'])
        self.assertEqual(len(state['records']),1)

    def test_missing_original_write_admission_blocks_before_mutation(self):
        self.make(deny_write=True)
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        self.assertEqual(len(self.driver.connections),3)
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for _,q in self.driver.calls))
        self.assertFalse(self.env.requests or self.env.cleaned)
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'register')

    def test_unknown_commit_is_not_sealed_or_reclassified_as_rollback(self):
        self.make();error=TimeoutError('synthetic unknown commit')
        self.driver.fail=(lambda phase,q:phase=='register' and q=='COMMIT' and
                          any(c.writes for c in self.driver.connections),error)
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        self.assertEqual(self.driver.connections[-1].queries[-2:],['COMMIT','ROLLBACK'])
        self.assertEqual(len(self.t.terminals),3) # No writer terminal from an unknown dispatch.
        writer=self.t.bindings[-1][0]
        with self.assertRaises(Exception):writer.terminal_input()
        self.assertTrue(all(c.closed for c in self.driver.connections))
        self.assertFalse(self.env.cleaned or self.host.quiesce(self.env.diagnostics()['binding']))
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'register')

    def test_after_commit_terminal_gap_keeps_new_state_but_never_allows_cleanup(self):
        self.make(fail_write_terminal=True)
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        # The modeled driver committed before the independent observer failed.
        # Failure must not be interpreted as no write or as permission to delete.
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(len(self.env.requests),1)
        self.assertFalse(self.env.cleaned or self.host.quiesce(self.env.diagnostics()['binding']))
        self.assertEqual(len(self.t.terminals),4)
        self.assertIsNone(self.host.consumer.store.backend_observation())
        self.assertTrue(all(c.closed for c in self.driver.connections))

    def test_partial_terminal_still_cannot_replace_required_complete_witness(self):
        self.make();facade=self.host.consumer.g;original=facade.protocol_terminal
        def partial(events):
            observed=self.host.consumer.store.backend_observation() if self.host.consumer.store else None
            return observed or original(events)
        facade.protocol_terminal=partial
        with self.assertRaisesRegex(C.Blocked,'protocol_terminal_missing'):self.run_host()
        self.assertEqual(len(self.driver.connections),1)
        self.assertFalse(self.env.requests or self.env.cleaned)

    def test_locked_version_conflict_keeps_previous_model_and_original_rollback(self):
        self.make();self.driver.locked_version_conflict=True
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        conn=self.driver.connections[-1]
        self.assertEqual(conn.queries[-1],'ROLLBACK')
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for q in conn.queries))
        self.assertEqual(self.env.state['revision'],0);self.assertEqual(self.env.requests,{})
        self.assertFalse(self.env.cleaned)
        self.assertEqual(len(self.t.terminals),4) # Known semantic failure still has separate terminal evidence.

    def test_original_audit_mismatch_blocks_commit_and_cleanup(self):
        self.make();self.driver.corrupt_audit=True
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        conn=self.driver.connections[-1]
        self.assertEqual(conn.queries[-1],'ROLLBACK');self.assertNotIn('COMMIT',conn.queries)
        self.assertEqual(len(conn.writes),3)
        self.assertEqual(self.env.state['revision'],0);self.assertEqual(self.env.requests,{})
        self.assertFalse(self.env.cleaned or self.host.quiesce(self.env.diagnostics()['binding']))
        self.assertEqual(len(self.t.terminals),4)


if __name__=='__main__':unittest.main()
