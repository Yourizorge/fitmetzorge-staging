"""Actual consumer + source-extracted app HTTP handlers/Client on real loopback.

Auth responses, storage, domain, admission and witnesses remain explicit DI
doubles. No PG/GoTrue process, account, SQL, durable storage or RLS proof.
"""
import ast
import copy
import hashlib
import http.cookiejar
import json
import pathlib
import sys
import unittest
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent
sys.path[:0] = [str(HERE), str(APP), str(APP / 'registration12_consumer_v1')]
from test_consumer import Environment, Denied
from auth_budget import PHASES, limits
from auth_transport import observed_auth_type
from http_lifecycle import OwnedHTTP


def load_server():
    # Keep every existing HTTP handler byte/AST. Only replace the import of the
    # DB-backed store with explicit in-memory test bindings (no psycopg import).
    path = APP / 'server.py'
    tree = ast.parse(path.read_text(encoding='utf-8'))
    tree.body = [node for node in tree.body if not (
        isinstance(node, ast.ImportFrom) and node.module == 'store')]
    namespace = {'__name__': 'synthetic_server_test', '__file__': str(path),
                 'Denied': Denied, 'identifier': lambda x: x}
    exec(compile(tree, str(path), 'exec'), namespace)
    return namespace


def load_client():
    path = APP / 'release_matrix.py'
    tree = ast.parse(path.read_text(encoding='utf-8'))
    tree.body = [node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == 'Client']
    namespace = {'urllib': urllib, 'http': http, 'json': json}
    exec(compile(tree, str(path), 'exec'), namespace)
    return namespace['Client']


class WireTests(unittest.TestCase):
    def test_existing_consumer_real_http_exact_29_calls_and_safe_stop(self):
        env = Environment()
        app = load_server()
        metadata = []
        sequence = [300]

        class FakeAuthBase:
            def __init__(self, url): self.url = url
            def call(self, path, token=None, data=None, method=None):
                if path == '/token?grant_type=password':
                    role = next(role for role, account in env.accounts.items() if data == account)
                    sequence[0] += 1
                    issued = 'synthetic-' + str(sequence[0])
                    claim = {'sub': env.claims[role]['sub'],
                             'session_id': '71000000-0000-4000-8000-' + str(sequence[0]).zfill(12)}
                    env.token_claims[issued] = claim
                    return {'access_token': issued}
                if path == '/user':
                    if token in env.revoked: raise Denied('auth_denied')
                    return copy.deepcopy(env.token_claims[token])
                if path == '/logout?scope=local':
                    env.revoked.add(token)
                    return {}
                raise AssertionError('unregistered fake route')
            def verify(self, token): return self.call('/user', token)

        observed = observed_auth_type(FakeAuthBase)
        env.auth = observed('http://127.0.0.1:59999', run_id=env.binding['run_id'],
                            source_sha256=env.binding['source_sha256'], phases=limits(),
                            record=metadata.append)
        env.base['auth'] = env.auth
        env.runtime.update(LocalAuth=FakeAuthBase, Application=app['Application'], Client=load_client())
        host = OwnedHTTP(run_id=env.binding['run_id'], register=lambda _: True,
                         record=metadata.append, factory=app['serve'])
        before = env.auth_before
        def auth_before(step):
            if step in dict(PHASES): env.auth.enter(step)
            return before(step)
        env.auth_before = auth_before
        env.open_http = host.open
        def stop():
            result = host.close()
            self.assertEqual(result['status'], 'STOPPED', result)
            return env.proof('quiesce', producer_stopped=True, server_terminal=True, unknown_dispatches=0)
        env.stop_producers = stop
        try:
            result = env.run()
        finally:
            host.close()
        self.assertEqual(result['status'], 'OFFLINE_DI_ONLY')
        self.assertFalse(result['READY'] or result['admission'] or result['pg_rls_proven_here'])
        charged = env.auth.snapshot()
        self.assertFalse(charged['failed'])
        self.assertEqual(charged['charged'], 29)
        actual = [(row['phase'], row['operation']) for row in charged['events'] if row['stage'] == 'before']
        self.assertEqual(actual, [(phase, op) for phase, ops in PHASES for op in ops])
        self.assertEqual(len([row for row in charged['events'] if row['stage'] == 'after']), 29)
        self.assertEqual(len(env.requests), 1)
        self.assertEqual(env.state['revision'], 1)
        self.assertTrue(env.cleaned)
        self.assertFalse(host.close()['database_cleanup_allowed'])
        # Metadata must not include any synthetic password, token or account.
        text = json.dumps(metadata)
        for value in [*env.tokens.values(), *(a['email'] for a in env.accounts.values())]:
            self.assertNotIn(value, text)


if __name__ == '__main__': unittest.main()
