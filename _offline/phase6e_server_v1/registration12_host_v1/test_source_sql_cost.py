"""Count original store/protocol dispatches against a FAKE DB; not PG evidence."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import ast
import copy
import datetime
import hashlib
import json
import pathlib
import sys
import unittest
import uuid

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent
sys.path[:0] = [str(HERE), str(APP)]
import protocol

SCHEMA = 'fmz6e_integration_private'
def digest(text): return hashlib.sha256(text.encode()).hexdigest()
class Denied(Exception): pass


def original_bind():
    tree = ast.parse((APP / 'store.py').read_text(encoding='utf-8'))
    store = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Store')
    bind = next(n for n in store.body if isinstance(n, ast.FunctionDef) and n.name == 'bind')
    scope = {'json': json, 'Denied': Denied}
    exec(compile(ast.Module(body=[bind], type_ignores=[]), str(APP / 'store.py'), 'exec'), scope)
    return scope['bind']


class Tests(unittest.TestCase):
    def setUp(self):
        self.actor, self.workspace, self.request, self.session = [str(uuid.uuid4()) for _ in range(4)]
        self.events = []; self.connections = []; self.prior = False
        self.state = {'slice': 'registration12', 'revision': 0, 'consent': True}
        test = self
        class FakeBase:
            bind = original_bind()
            def __init__(self, dsn, auth, **options):
                self.auth = auth; self.observer = test.events.append; self.lifecycle_observer = None
            def connect(self):
                db = DB(); test.connections.append(db); return db
        class Auth:
            def verify(self, token): return {'sub': test.actor, 'session_id': test.session}
        class Row:
            def __init__(self, data): self.data = data
            def fetchone(self): return copy.deepcopy(self.data)
            def fetchall(self): return copy.deepcopy(self.data)
        class DB:
            def __init__(self): self.calls = []; self.closed = False
            def execute(self, query, parameters=None):
                self.calls.append(query)
                if query.startswith('select exists'): return Row({'live': True})
                if query.startswith('select *,'):
                    text = json.dumps(test.state, separators=(',', ':'))
                    return Row({'member_id': test.actor, 'expires_at': datetime.datetime(2099, 1, 1),
                        'server_now': datetime.datetime(2026, 12, 10), 'state_text': text,
                        'state_sha': digest(text), 'version': 0, 'consent': True})
                if query.startswith('select actor_id'):
                    raw = json.dumps({'expected': 0, 'request': {'action': 'register12', 'data': {}}}, sort_keys=True, separators=(',', ':'))
                    return Row({'actor_id': test.actor, 'payload_sha': digest(raw), 'version': 1} if test.prior else None)
                if query.startswith('update '): return Row({'version': 1})
                if query.startswith('select table_name'):
                    return Row([{'table_name': SCHEMA+'.'+name, 'operation': operation,
                        'key_sha': digest(json.dumps(key)), 'xid': '123', 'actor_sha': digest(test.actor)}
                        for name, operation, key in [('workspaces', 'UPDATE', [test.workspace]),
                            ('revisions', 'INSERT', [test.workspace, 1]),
                            ('requests', 'INSERT', [test.workspace, test.request])]])
                return Row(None)
            def close(self): self.closed = True
        def domain(operation, **kw):
            return {**kw['state'], 'revision': kw['state']['revision'] + (1 if operation.endswith('transition') else 0)}
        scope = {'json': json, 'uuid': uuid, 'Store': FakeBase, 'Denied': Denied,
                 'domain': domain, 'digest': digest, 'identifier': lambda x: x, 'SCHEMA': SCHEMA,
                 'transaction': protocol.transaction}
        tree = ast.parse((APP / 'registration_store.py').read_text(encoding='utf-8'))
        tree.body = [n for n in tree.body if isinstance(n, ast.ClassDef)]
        exec(compile(tree, str(APP / 'registration_store.py'), 'exec'), scope)
        self.store = scope['RegistrationStore']('synthetic-no-dsn', Auth(), {self.workspace: self.actor}, enabled=True)

    def count(self):
        self.assertTrue(all(c.closed for c in self.connections))
        return len([e for e in self.events if e['phase'] == 'started'])

    def write(self, **kw):
        return self.store.execute(self.workspace, 'synthetic', self.request, 0,
                                  {'action': 'register12', 'data': {}}, **kw)

    def test_read_8_includes_protocol_and_role_binding(self):
        self.store.read(self.workspace, 'synthetic')
        self.assertEqual(self.count(), 8)
        self.assertEqual(self.connections[0].calls[0], 'BEGIN')
        self.assertEqual(self.connections[0].calls[-1], 'COMMIT')

    def test_first_write_12_includes_three_writes_audit_check_commit(self):
        self.assertFalse(self.write()['idempotent'])
        self.assertEqual(self.count(), 12)

    def test_replay_8_does_not_dispatch_three_writes(self):
        self.prior = True
        self.assertTrue(self.write()['idempotent'])
        self.assertEqual(self.count(), 8)
        self.assertFalse(any(q.startswith(('update ', 'insert ')) for q in self.connections[0].calls))

    def test_receipt_fault_11_includes_rollback_no_commit(self):
        with self.assertRaisesRegex(Denied, 'injected_failure'): self.write(fault='after_receipt')
        self.assertEqual(self.count(), 11)
        self.assertEqual(self.connections[0].calls[-1], 'ROLLBACK')
        self.assertNotIn('COMMIT', self.connections[0].calls)

    def test_wrong_actor_rejected_before_connection(self):
        self.store.bindings[self.workspace] = str(uuid.uuid4())
        with self.assertRaisesRegex(Denied, 'workspace_denied'): self.store.read(self.workspace, 'synthetic')
        self.assertEqual(self.count(), 0)
        self.assertEqual(self.connections, [])


if __name__ == '__main__': unittest.main()
