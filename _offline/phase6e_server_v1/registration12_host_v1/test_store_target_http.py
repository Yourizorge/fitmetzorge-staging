"""Original imported Store and handlers through loopback; synthetic IO only."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import consumer as C
import test_original_store_http as HTTP
import test_store_target_binding as Target


class Tests(unittest.TestCase):
    def make(self):
        self.target=Target.Tests();self.target.setUp();self.addCleanup(self.target.doCleanups)
        self.http=HTTP.Tests();self.addCleanup(self.http.doCleanups)
        def adapt(original,driver,env):
            # Use the actually imported original Store/RegistrationStore, not
            # the HTTP helper's minimal Base class. Driver/Auth remain doubles.
            self.target.env=env;self.target.driver=HTTP.StoreDriver(env)
            self.target.binding_override={k:env.binding[k] for k in (
                'run_id','source_sha256','register_sha256')}
            denied=self.target.t.original.Denied
            env.runtime['Denied']=denied
            env.runtime['Application'].__init__.__globals__['Denied']=denied
            original_auth=env.runtime['LocalAuth']
            class AlignedAuth(original_auth):
                def call(self,*args,**kwargs):
                    try:return super().call(*args,**kwargs)
                    except HTTP.Denied as error:raise denied(*error.args) from None
            env.runtime['LocalAuth']=AlignedAuth
            return type(self.target.build())
        self.host=self.http.make(adapt=adapt)

    def run_host(self):
        # A synthetic CA parameter test; no TLS transport is performed here.
        with patch.object(Path,'is_file',return_value=True):
            return self.http.run_host()

    def test_complete_original_http_read_write_replay_rollback_with_target_factory(self):
        self.make();result=self.run_host()
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY');self.assertFalse(result['READY'])
        self.assertEqual(len(self.target.driver.connections),13)
        self.assertEqual(sum(len(c.queries) for c in self.target.driver.connections),111)
        self.assertTrue(all(c.closed for c in self.target.driver.connections))
        self.assertEqual(len(self.target.env.requests),1);self.assertEqual(self.target.env.state['revision'],1)
        self.assertEqual(self.host.auth.snapshot()['charged'],29)
        self.assertEqual(self.host.diagnostics()['http_observation']['status'],'STOPPED')
        self.assertFalse(self.target.env.closed)
        sealed=[b.terminal_input() for b in self.target.bindings if b._seal is not None]
        self.assertEqual(len(sealed),13)
        for info in sealed:
            self.assertEqual(info['binding']['run_id'],self.target.env.binding['run_id'])
            self.assertTrue(any(e['call_id']==info['binding']['call_id'] for e in self.host.consumer._sql))

    def test_unknown_commit_blocks_cleanup_after_original_http_failure(self):
        self.make();self.target.driver.fail=(
            lambda phase,q:phase=='register' and q=='COMMIT' and any(c.writes for c in self.target.driver.connections),
            TimeoutError('synthetic unknown commit'))
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'):self.run_host()
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'register')
        self.assertFalse(self.target.env.cleaned or self.host.quiesce(self.target.env.diagnostics()['binding']))
        self.assertEqual(self.target.driver.connections[-1].queries[-2:],['COMMIT','ROLLBACK'])
        self.assertTrue(all(c.closed for c in self.target.driver.connections))


if __name__=='__main__':unittest.main()
