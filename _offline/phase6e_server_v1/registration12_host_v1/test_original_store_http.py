"""Original consumer, HTTP handlers, RegistrationStore and protocol together.

Driver, Auth, domain, admission, independent witnesses and persistence are
explicit test doubles. The driver models transactions to verify dispatch and
caller control flow; it does NOT prove PostgreSQL atomicity, RLS or durability.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import ast
import copy
import datetime
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
import uuid

HERE = Path(__file__).resolve().parent
APP = HERE.parent
sys.path[:0] = [str(HERE), str(APP), str(APP/'registration12_consumer_v1')]
import protocol as P
import consumer as C
import test_composition as H
from test_consumer import Denied, domain
from test_source_sql_cost import original_bind
import store_read_schedule as S


class Cursor:
    def __init__(self, value): self.value = value
    def fetchone(self): return copy.deepcopy(self.value)
    def fetchall(self): return copy.deepcopy(self.value)


class StoreDriver:
    def __init__(self, env):
        self.env = env; self.connections = []; self.calls = []; self.fail = None
        self.session_live = True; self.close_error = None; self.read_hook = None
        self.locked_version_conflict = False; self.corrupt_audit = False
        self.native = {'pid':12345, 'db':b'synthetic_db', 'user':b'synthetic_actor'}

    def connect(self):
        d = self
        class Conn:
            def __init__(self):
                self.closed = False; self.autocommit = True; self.phase = d.env.step
                self.pgconn = SimpleNamespace(backend_pid=d.native['pid'], db=d.native['db'], user=d.native['user'])
                self.queries = []; self.state = self.requests = None; self.writes = []
                self.claims = self.request = None
            def execute(self, q, args=None):
                assert not self.closed
                if d.read_hook: d.read_hook(self, q)
                self.queries.append(q); d.calls.append((self.phase, q))
                if d.fail is not None and d.fail[0](self.phase, q): raise d.fail[1]
                if q == 'BEGIN':
                    self.state = copy.deepcopy(d.env.state); self.requests = copy.deepcopy(d.env.requests)
                elif q == 'COMMIT':
                    d.env.state = copy.deepcopy(self.state); d.env.requests = copy.deepcopy(self.requests)
                elif q == 'ROLLBACK': self.state = self.requests = None
                elif q.startswith('select exists'): return Cursor({'live': d.session_live})
                elif q.startswith("select set_config('request.jwt.claims'"):
                    self.claims = json.loads(args[0]); self.request = args[1]
                elif q.startswith('select *,'):
                    raw = json.dumps(self.state, separators=(',', ':'))
                    return Cursor({'member_id':d.env.fixture['member_id'],
                        'expires_at':datetime.datetime(2099,1,1), 'server_now':datetime.datetime(2026,12,11),
                        'state_text':raw, 'state_sha':C.text_sha(raw),
                        'version':self.state['revision']+(1 if d.locked_version_conflict and q.endswith(' for update') else 0),
                        'consent':self.state['consent']})
                elif q.startswith('select actor_id'):
                    return Cursor(self.requests.get(args[1]))
                elif q.startswith('update '):
                    assert args[5] == self.state['revision']
                    self.state = json.loads(args[2]); self.add('workspaces','UPDATE',[args[4]])
                    return Cursor({'version':self.state['revision']})
                elif q.startswith('insert into '+C.SCHEMA+'.revisions'):
                    self.add('revisions','INSERT',[args[0],args[1]])
                elif q.startswith('insert into '+C.SCHEMA+'.requests'):
                    self.requests[args[1]] = {'actor_id':args[2], 'payload_sha':args[3], 'version':args[4]}
                    self.add('requests','INSERT',[args[0],args[1]])
                elif q.startswith('select table_name'):
                    result=copy.deepcopy(self.writes)
                    if d.corrupt_audit and result:result[-1]['actor_sha']='0'*64
                    return Cursor(result)
                elif q not in ('BEGIN','COMMIT','ROLLBACK','set transaction read only','set local role fmz6e_integration_server') \
                        and not q.startswith("select set_config('fmz6e.verified_session'"):
                    raise AssertionError('unregistered synthetic query')
                return Cursor(None)
            def add(self, table, operation, keys):
                self.writes.append({'table_name':C.SCHEMA+'.'+table, 'operation':operation,
                    'key_sha':C.text_sha(json.dumps(keys)), 'xid':'871', 'actor_sha':C.text_sha(self.claims['sub'])})
            def close(self):
                self.closed = True
                if d.close_error: raise d.close_error
        conn = Conn(); self.connections.append(conn); return conn


def store_type(driver):
    """Only substitute native constructor/driver and domain; original methods."""
    bind = original_bind(); bind.__globals__['Denied'] = Denied
    class Base:
        def __init__(self, dsn, auth, *, observer=None, lifecycle_observer=None, **kw):
            self.auth = auth; self.observer = observer; self.lifecycle_observer = lifecycle_observer
        def connect(self): return driver.connect()
    Base.bind = bind
    namespace = {'__name__':'registration_store', 'Store':Base, 'Denied':Denied, 'json':json, 'uuid':uuid,
        'digest':C.text_sha, 'identifier':lambda v:v, 'SCHEMA':C.SCHEMA,
        'transaction':P.transaction, 'domain':domain}
    path = APP/'registration_store.py'
    tree = ast.parse(path.read_text(encoding='utf-8'))
    tree.body = [n for n in tree.body if isinstance(n, ast.ClassDef)]
    exec(compile(tree, str(path), 'exec'), namespace)
    return namespace['RegistrationStore']


class Tests(unittest.TestCase):
    def make(self, adapt=None):
        self.t = H.Tests(); self.addCleanup(self.t.doCleanups)
        def mutate(env):
            self.driver = StoreDriver(env)
            original = store_type(self.driver)
            env.runtime['RegistrationStore'] = adapt(original,self.driver,env) if adapt else original
        self.host = self.t.make(mutate=mutate)
        return self.host

    def run_host(self): return self.t.run_host()

    def test_full_original_read_write_replay_rollback_consumer_http(self):
        self.make(); r = self.run_host()
        self.assertEqual(r['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(r['status'],'OFFLINE_DI_ONLY'); self.assertFalse(r['READY'])
        self.assertEqual(len(self.driver.connections),13)
        reads = [c.phase for c in self.driver.connections if len(c.queries)==8 and
                 'set transaction read only' in c.queries]
        self.assertEqual(tuple(reads),S.PHASES)
        self.assertEqual(sum(len(c.queries) for c in self.driver.connections),111)
        self.assertEqual(len(self.t.connections)*4,44)
        self.assertTrue(all(c.closed for c in self.driver.connections))
        self.assertEqual(self.host.auth.snapshot()['charged'],29)
        self.assertEqual(len(self.t.env.requests),1); self.assertEqual(self.t.env.state['revision'],1)
        self.assertEqual(self.t.env.state['records'][0]['sets'][0]['rir'],0)
        self.assertIsNone(self.t.env.state['records'][0]['sets'][0]['rpe'])
        final = self.driver.connections[-2]
        self.assertEqual(final.phase,'rollback_after_receipt')
        self.assertEqual(len(final.queries),11); self.assertEqual(final.queries[-1],'ROLLBACK')
        self.assertFalse(self.t.env.closed)  # No actual parent Auth cleanup.

    def test_commit_unknown_keeps_original_unknown_and_prevents_cleanup(self):
        self.make(); error = TimeoutError('synthetic unknown commit')
        self.driver.fail = (lambda phase,q:phase=='register' and q=='COMMIT' and
                            any(c.writes for c in self.driver.connections),error)
        with self.assertRaisesRegex(C.Blocked,'action_unconfirmed'): self.run_host()
        self.assertFalse(self.t.env.cleaned or self.host.quiesce(self.t.env.diagnostics()['binding']))
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'register')
        last = self.driver.connections[-1]
        self.assertEqual(last.queries[-2:],['COMMIT','ROLLBACK']); self.assertTrue(last.closed)
        events = self.host.consumer._sql
        unknown = [e for e in events if e['phase']=='completed' and not e['confirmed']]
        self.assertEqual(len(unknown),1)
        self.assertEqual(unknown[0]['template_sha256'],C.text_sha('COMMIT'))

    def test_database_session_denial_closes_without_row_or_mutation(self):
        self.make(); self.driver.session_live = False
        with self.assertRaisesRegex(C.Blocked,'login_unconfirmed'): self.run_host()
        conn = self.driver.connections[0]
        self.assertEqual(len(conn.queries),4); self.assertEqual(conn.queries[-1],'ROLLBACK')
        self.assertFalse(any(q.startswith('select *,') for q in conn.queries))
        self.assertTrue(conn.closed); self.assertFalse(self.t.env.cleaned)

    def test_independent_after_gap_preserves_original_fixture(self):
        self.make(); self.t.env.change[('original_rejected','io_after')] = True
        with self.assertRaisesRegex(C.Blocked,'io_after_original'): self.run_host()
        self.assertEqual(self.driver.connections,[])
        self.assertFalse(self.t.env.cleaned or self.host.quiesce(self.t.env.diagnostics()['binding']))


if __name__ == '__main__': unittest.main()
