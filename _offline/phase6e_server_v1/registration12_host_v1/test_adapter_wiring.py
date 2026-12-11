"""Original consumer/HTTP handlers + adapters; fake PG/Auth/gates, not admission."""
import copy
from pathlib import Path
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import test_composition as H
import test_dependency_cleanup as D
import test_measurement_collector as M
import consumer as C
import test_endpoint_context as E
import selected_auth_bootstrap as B
import protocol


class Tests(unittest.TestCase):
    def make(self,cleanup_failure=None,final_check_failure=False):
        self.t=H.Tests(); self.addCleanup(self.t.doCleanups)
        self.delete_calls=[]; self.before_parent=[]; owner=self
        def mutate(env):
            def cleanup(ctx,workspace,*,allow_fixture_delete):
                self.before_parent.append(env.consumer.quiesce(env.diagnostics()['binding']))
                f=owner.fake=D.Fake(); f.binding=copy.deepcopy(env.binding); f.workspace=workspace
                f.actors={role:ctx['claims'][role]['sub'] for role in C.ROLES}; f.ctx=ctx
                f.rows={'workspaces':[[workspace]],'requests':[[workspace,k] for k in env.requests],
                        'revisions':[[workspace,n] for n in range(env.state['revision']+1)],
                        'subjects':[[a] for a in sorted(f.actors.values())]}
                if cleanup_failure: f.fail_measure=cleanup_failure
                p=f.providers()
                def observer(event):
                    f.events.append(copy.deepcopy(event)); env.consumer._observe(event)
                p['observer']=observer
                result=f.make(providers=p)(ctx,workspace,allow_fixture_delete=allow_fixture_delete)
                self.delete_calls.extend(f.dispatches)
                env.cleaned=True
                return result
            env.cleanup_workspace=cleanup
            if final_check_failure:
                original=env.io_after
                def io_after(ref):
                    result=original(ref)
                    if env.step=='cleanup_workspace': result['wal_complete']=False
                    return result
                env.io_after=io_after
        self.host=self.t.make(mutate=mutate)
        return self.host

    def test_dependency_adapter_real_consumer_cleanup_slot_and_parent_gate(self):
        host=self.make(); result=self.t.run_host()
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY'); self.assertFalse(result['READY'])
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(len(self.delete_calls),12)
        self.assertFalse(any(self.fake.rows.values()))
        self.assertEqual(len(self.fake.audit),4); self.assertEqual(len(self.fake.subject_writes),4)
        self.assertEqual(self.before_parent,[False])
        self.assertTrue(host.quiesce(self.t.env.diagnostics()['binding']))
        self.assertFalse(self.t.env.closed)  # No parent Auth cleanup dispatch here.
        self.assertEqual(host.auth.snapshot()['charged'],29)

    def test_cleanup_measurement_loss_retains_fixture_and_blocks_parent(self):
        host=self.make(cleanup_failure=('workspace','before'))
        with self.assertRaises(TimeoutError): self.t.run_host()
        self.assertFalse(host.quiesce(self.t.env.diagnostics()['binding']))
        self.assertTrue(self.fake.rows['workspaces']); self.assertEqual(self.fake.dispatches,[])
        self.assertEqual(host.diagnostics()['first_failure']['phase'],'cleanup_workspace')

    def test_post_cleanup_wal_failure_still_prevents_parent_auth_delete(self):
        host=self.make(final_check_failure=True)
        with self.assertRaisesRegex(C.Blocked,'wal_complete'): self.t.run_host()
        self.assertFalse(any(self.fake.rows.values()))
        self.assertFalse(host.quiesce(self.t.env.diagnostics()['binding']))
        self.assertFalse(self.t.env.closed)

    def test_numeric_measurement_observations_cannot_supply_positive_consumer_gate(self):
        host=self.make(); measurement=M.Tests(); collector=measurement.make()
        collector.collect('before'); measurement.value=M.stats(3); collector.collect('after')
        observed=collector.pair('action')
        self.assertTrue(observed['measurement_pair_complete'])
        host.consumer.g.io_before=lambda:observed
        with self.assertRaisesRegex(C.Blocked,'io_before_missing'): self.t.run_host()
        self.assertEqual(self.t.env.requests,{})
        self.assertFalse(host.quiesce(self.t.env.diagnostics()['binding']))

    def test_endpoint_facade_original_context_and_host_consumer_together(self):
        host=self.make(); env=self.t.env
        fixture=E.Tests(); endpoint=fixture.make()
        # Wire the same fake local driver and original protocol to the host's
        # explicit Auth double; do not generate or claim real admission receipts.
        endpoint.runtime['LocalAuth']=env.runtime['LocalAuth']
        endpoint.binding=env.diagnostics()['binding']
        env.base['admin']=protocol.Session(fixture.conn,None,'existing_admin')
        accounts={role:{'email':'fmz-'+str(i)*32+'@example.invalid','password':'SYNTHETIC'}
                  for i,role in enumerate(B.ROLES,1)}
        boot=B.Bootstrap(endpoint.binding,transport=lambda *a,**k:None,evidence=lambda *a,**k:None,
                         meter=SimpleNamespace(before=lambda *a:None),save=lambda *a:None,
                         authorize=lambda *a:False,service_token='SYNTHETIC',accounts=accounts)
        boot._ready=True
        for role,owner in boot._owners.items():
            owner.update(actor=env.claims[role]['sub'],claim=dict(env.claims[role]),
                         token=env.tokens[role],account=env.accounts[role])
        endpoint.prepare(boot,env.base,token=env.tokens['b'],claim=env.claims['b'])
        host.consumer.verify_route=endpoint.verify_route
        module=SimpleNamespace(Store=endpoint.runtime['Store'],LocalAuth=endpoint.runtime['LocalAuth'])
        with patch.dict(sys.modules,{'store':module}): result=host.run(endpoint,env.base)
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY'); self.assertFalse(result['READY'])
        self.assertTrue(boot._exported_context); self.assertIsNone(endpoint.token)
        self.assertEqual(host.auth.snapshot()['charged'],29)
        self.assertEqual(sum(n for unit,n in fixture.charges if unit=='auth_http'),1)
        self.assertTrue(fixture.closed); self.assertFalse(any(self.fake.rows.values()))


if __name__=='__main__': unittest.main()
