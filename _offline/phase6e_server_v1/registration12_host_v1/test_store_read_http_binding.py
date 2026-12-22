"""Original HTTP/read transaction attachment; DB/Auth/admission are doubles.

No successful read is promoted into the complete consumer terminal witness.
The read-only adapter deliberately refuses the first write in the full profile.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parent/'registration12_consumer_v1')]
import consumer as C
import store_backend_binding as S
import test_original_store_http as O
import backend_terminal as T
import protocol as P
import native_observation as N
from test_backend_binding import Fake as BindingFake
from test_backend_terminal import Fake as TerminalFake


class Tests(unittest.TestCase):
    def make(self, *, incomplete_terminal=False, capture_failure=False, terminal_failure=False,
             writes=False, real_domain=False, deny_write=False, fail_write_terminal=False):
        self.t = O.Tests(); self.addCleanup(self.t.doCleanups)
        self.bindings = []; self.terminals = []; self.source_checks = []; self.write_admissions = {}
        def adapt(original, driver, env):
            if real_domain:
                import test_original_domain_store_http as D
                import json
                domain=D.domain_runtime()
                original.read.__globals__['domain']=domain
                env.runtime.update(domain=domain,data_for=D.data_runtime())
                env.state=domain('registration_initial',scenario='no_trainer')
                self.initial_domain_state=copy.deepcopy(env.state)
                raw=json.dumps(env.state,separators=(',',':'))
                env.fixture.update(state_text=raw,state_sha=C.text_sha(raw))
            module = SimpleNamespace(RegistrationStore=original)
            self.module_patch = patch.dict(sys.modules, {'registration_store':module})
            self.module_patch.start(); self.addCleanup(self.module_patch.stop)
            def verify(cls, methods, hooks):
                self.source_checks.append(cls)
                return cls is original and methods['read'] is original.read and hooks['sql_observer'] is not None
            def bind(store, workspace, connect, costs, operation):
                f = BindingFake(); f.targets = driver.connections
                f.base.update(run_id=env.binding['run_id'],source_sha256=env.binding['source_sha256'],
                              register_sha256=env.binding['register_sha256'])
                if capture_failure: f.f.fail_sql = T.SAMPLE
                wrapper = f.make(connect_target=connect,operation=operation,
                                 max_target_sql=13 if operation=='registration12_write' else 9)
                self.bindings.append((wrapper,f,env.step))
                return wrapper
            def factory(store,workspace,connect,costs):
                return bind(store,workspace,connect,costs,'registration12_read')
            def complete(binding, scope):
                info = binding.terminal_input(); f = TerminalFake()
                f.binding = info['binding']; f.target = info['target']; f.observer = info['observer']
                p = f.providers(); original_verify = p['verify_original']
                p['verify_original'] = lambda kind,v: binding.verify_original(kind,v) \
                    if kind in ('prebinding','seal') else original_verify(kind,v)
                if terminal_failure or (fail_write_terminal and scope['operation']=='registration12_write'):
                    f.fail_sql = T.SAMPLE
                terminal = T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
                    runtime={'protocol':P,'native_observation':N},connect=f.connect,providers=p)
                self.terminals.append((f,scope))
                result = terminal.observe(info['evidence'])
                if incomplete_terminal: result['complete'] = True
                return result
            write_providers=None
            if writes:
                def admit(scope,cost):
                    if deny_write:return {}
                    value={'scope':copy.deepcopy(scope),'reference':C.sha(scope)}
                    self.write_admissions[value['reference']]=copy.deepcopy(value)
                    return value
                write_providers={
                    'binding_factory':lambda store,scope,connect,costs:bind(store,scope['workspace'],connect,costs,'registration12_write'),
                    'admit':admit,
                    'verify_original':lambda receipt,scope:receipt==self.write_admissions.get(receipt['reference']) and receipt['scope']==scope,
                    'complete':complete}
            return S.bound_store_type(original,binding_factory=factory,complete_read=complete,
                                      verify_store_sources=verify,writes=write_providers)
        self.host = self.t.make(adapt=adapt)
        return self.host

    def test_original_login_today_and_action_read_attach_before_read_only_write_gate(self):
        self.make()
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'): self.t.run_host()
        self.assertEqual(self.host.consumer.completed,['fixture','http_start','login_b','read_original','quiesce'])
        self.assertEqual([phase for _,_,phase in self.bindings],['login_b','read_original','register'])
        self.assertEqual(len(self.t.driver.connections),3)
        self.assertEqual(len(self.terminals),3)
        for binding,f,phase in self.bindings:
            info = binding.terminal_input()
            original_events = [e for e in self.host.consumer._sql if e['call_id']==info['binding']['call_id']]
            self.assertEqual(len(original_events),16)
            self.assertTrue(all(e['operation']=='registration12_read' for e in original_events))
            self.assertEqual(len(f.f.sql),4)
            self.assertEqual(sum(n for unit,n in f.f.charges if unit=='explicit_sql'),4)
        for f,scope in self.terminals:
            self.assertEqual(len(f.sql),4); self.assertEqual(scope['operation'],'registration12_read')
        self.assertTrue(all(c.closed for c in self.t.driver.connections))
        self.assertEqual(sum(len(c.queries) for c in self.t.driver.connections),24)
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for _,q in self.t.driver.calls))
        self.assertEqual(self.host.consumer.store.backend_observation()['status'],'TARGET_BACKEND_ABSENT')
        self.assertFalse(self.host.consumer.store.backend_observation()['complete'])
        self.assertFalse(self.t.t.env.cleaned or self.host.quiesce(self.t.t.env.diagnostics()['binding']))
        self.assertEqual(self.host.diagnostics()['http_observation']['status'],'STOPPED')

    def test_capture_failure_reaches_original_http_failure_without_target_sql(self):
        self.make(capture_failure=True)
        with self.assertRaisesRegex(C.Blocked,'login_unconfirmed'): self.t.run_host()
        self.assertEqual(len(self.t.driver.connections),1)
        self.assertEqual(self.t.driver.connections[0].queries,[])
        self.assertTrue(self.t.driver.connections[0].closed)
        self.assertEqual(self.terminals,[])
        self.assertFalse(self.t.t.env.cleaned)

    def test_terminal_failure_does_not_turn_successful_read_into_http_success(self):
        self.make(terminal_failure=True)
        with self.assertRaisesRegex(C.Blocked,'login_unconfirmed'): self.t.run_host()
        self.assertEqual(len(self.t.driver.connections[0].queries),8)
        self.assertTrue(self.t.driver.connections[0].closed)
        self.assertIsNone(self.host.consumer.store.backend_observation())
        self.assertFalse(self.t.t.env.cleaned)

    def test_attempt_to_promote_partial_terminal_result_is_refused(self):
        self.make(incomplete_terminal=True)
        with self.assertRaisesRegex(C.Blocked,'login_unconfirmed'): self.t.run_host()
        self.assertIsNone(self.host.consumer.store.backend_observation())
        self.assertFalse(self.t.t.env.cleaned or self.host.quiesce(self.t.t.env.diagnostics()['binding']))

    def test_partial_original_terminal_result_cannot_satisfy_consumer_gate(self):
        self.make()
        facade = self.host.consumer.g
        original = facade.protocol_terminal
        def partial(events):
            store = self.host.consumer.store
            observed = store.backend_observation() if store else None
            return observed if observed else original(events)
        facade.protocol_terminal = partial
        with self.assertRaisesRegex(C.Blocked,'protocol_terminal_missing'): self.t.run_host()
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'login_b')
        self.assertEqual(len(self.t.driver.connections),1)
        self.assertFalse(self.t.t.env.cleaned)


if __name__ == '__main__': unittest.main()
