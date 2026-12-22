"""Original frozen12 domain worker + Store + consumer + loopback HTTP.

Only the existing local Node worker executes. PG driver, Auth, persistence and
admission/after witnesses remain doubles. No private PG/Auth integration run.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import ast
import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

HERE=Path(__file__).resolve().parent
APP=HERE.parent
sys.path[:0]=[str(HERE),str(APP),str(APP/'registration12_consumer_v1')]
import consumer as C
from test_consumer import Denied
import test_original_store_http as O


def load_original(path,name,namespace):
    tree=ast.parse(path.read_text(encoding='utf-8'))
    nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name==name]
    assert len(nodes)==1
    exec(compile(ast.Module(body=nodes,type_ignores=[]),str(path),'exec'),namespace)
    return namespace[name]


def domain_runtime():
    return load_original(APP/'store.py','domain',
        {'subprocess':subprocess,'os':os,'json':json,'HERE':APP,'Denied':Denied})


def data_runtime():
    return load_original(APP/'selected_integration_backend.py','data_for',{'copy':copy,'Stop':RuntimeError})


class Tests(unittest.TestCase):
    def test_existing_frozen_registration_rules_through_original_http_store_and_consumer(self):
        domain=domain_runtime(); data_for=data_runtime()
        t=O.Tests();self.addCleanup(t.doCleanups)
        def adapt(original,driver,env):
            original.read.__globals__['domain']=domain
            env.runtime.update(domain=domain,data_for=data_for)
            env.state=domain('registration_initial',scenario='no_trainer')
            self.initial=copy.deepcopy(env.state)
            raw=json.dumps(env.state,separators=(',',':'))
            env.fixture.update(state_text=raw,state_sha=C.text_sha(raw))
            return original
        host=t.make(adapt=adapt);result=t.run_host()
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY');self.assertFalse(result['READY'])
        state=t.t.env.state
        self.assertEqual(state['source'],self.initial['source'])
        self.assertEqual(state['original'],self.initial['original'])
        self.assertEqual(state['fixture'],self.initial['fixture'])
        self.assertEqual(state['revision'],1);self.assertEqual(len(state['records']),1)
        row=state['records'][0]['input']['sets'][0]
        self.assertEqual(row['rir'],0);self.assertIsNone(row['rpe']);self.assertTrue(row['completed'])
        view=domain('registration_view',state=state)
        self.assertEqual(view['reflection']['snapshot'],self.initial['original'])
        self.assertIsNotNone(view['reflection']['registered'])
        self.assertFalse(view['automatic_actions_allowed'] or view['full_day21'])
        self.assertFalse(view['reflection']['physical_advice_authorized'])
        self.assertEqual(host.auth.snapshot()['charged'],29)
        self.assertEqual(sum(len(c.queries) for c in t.driver.connections),111)
        self.assertEqual(len(t.t.connections)*4,44)
        self.assertTrue(all(c.closed for c in t.driver.connections))
        self.assertEqual(host.diagnostics()['http_observation']['status'],'STOPPED')
        self.assertFalse(t.t.env.closed)  # No actual account cleanup.


if __name__=='__main__':unittest.main()
