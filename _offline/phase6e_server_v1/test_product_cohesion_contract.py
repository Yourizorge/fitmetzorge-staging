"""Actual in-process HTTP handlers and adapter boundaries; NO socket/PG/Auth.

Backend results are explicit fakes, not RLS or database evidence. If psycopg is
absent its import-only placeholder raises on any connection attempt. No test
installs a driver, starts a stack, or makes an authentication request.
"""
import base64
import io
import hashlib
import json
import pathlib
import sys
import time
import types
import unittest
from unittest.mock import patch

try:
    import psycopg
except ModuleNotFoundError:
    def forbidden(*args, **kwargs):
        raise AssertionError('No database/DSN operation allowed in contract test')
    driver = types.ModuleType('psycopg')
    driver.connect = forbidden
    rows = types.ModuleType('psycopg.rows')
    rows.dict_row = object()
    conninfo = types.ModuleType('psycopg.conninfo')
    conninfo.conninfo_to_dict = forbidden
    sys.modules.update({'psycopg': driver, 'psycopg.rows': rows,
                        'psycopg.conninfo': conninfo})

import server
from composed_store import ComposedStore
from store import Denied, LocalAuth, Store, identifier
from registration_store import RegistrationStore


def ident(n):
    return '77000000-0000-4000-8000-' + str(n).zfill(12)


class FakeAuth:
    """Explicit fake results; never an authentication assertion."""
    def __init__(self):
        self.calls = []
    def call(self, path, token=None, data=None, method=None):
        self.calls.append(path)
        return {'access_token': 'fixture-token'} if path.startswith('/token') else {}
    def verify(self, token):
        self.calls.append('verify')
        if token != 'fixture-token':
            raise Denied('auth_denied')
        return {'sub': ident(1), 'session_id': ident(2)}


class FakeStore:
    def __init__(self):
        self.auth = FakeAuth()
        self.reads, self.actions = [], []
        self.role, self.route, self.registration = 'member', 'B', False
        self.result = {'version': 2, 'idempotent': False}
        self.denied = None
    def read(self, workspace, token):
        self.reads.append((workspace, token))
        if workspace != ident(10):
            raise Denied('workspace_denied')
        return {'workspace': workspace, 'actor': ident(1), 'role': self.role,
                'version': 1, 'state': {'route': self.route, 'consent': True},
                'capabilities': {'registration12': self.registration}}
    def execute(self, *args):
        self.actions.append(args)
        if self.denied:
            raise Denied(self.denied)
        return dict(self.result)


class CapturedHTTP:
    """Capture the real nested Handler without opening a listening socket."""
    def __init__(self, address, handler):
        self.server_port, self.handler = address[1], handler


class Routes(unittest.TestCase):
    def setUp(self):
        self.network = patch('socket.create_connection', side_effect=AssertionError('network forbidden'))
        self.network.start()
        self.addCleanup(self.network.stop)
        self.db = patch.object(Store, 'connect', side_effect=AssertionError('database forbidden'))
        self.db.start()
        self.addCleanup(self.db.stop)
        self.store = FakeStore()
        self.app = server.Application(self.store, [ident(10), ident(11)], enabled=True)
        self.app.sessions['fixture-session'] = {'token': 'fixture-token',
            'csrf': 'fixture-csrf', 'expires': time.time() + 60}
        with patch.object(server.http.server, 'ThreadingHTTPServer', CapturedHTTP):
            self.http = server.serve(self.app, 18782)
        self.body = {'workspace': ident(10), 'request_id': ident(20),
                     'version': 1, 'request': {'action': 'confirm', 'data': {}}}

    def request(self, method='POST', path='/api/action', body=None, headers=None):
        data = self.body if body is None else body
        raw = json.dumps(data).encode()
        h = object.__new__(self.http.handler)
        h.server, h.path, h.rfile = self.http, path, io.BytesIO(raw)
        h.headers = {'Host': '127.0.0.1:18782', 'Origin': 'http://127.0.0.1:18782',
                     'Content-Type': 'application/json', 'Content-Length': str(len(raw)),
                     'Cookie': 'fmz_local=fixture-session', 'X-CSRF': 'fixture-csrf'}
        h.headers.update(headers or {})
        output = []
        h.send = lambda status, value, **kw: output.append((status, value, kw))
        getattr(h, 'do_' + method)()
        self.assertEqual(len(output), 1)
        return output[0]

    def test_feature_disabled_by_default(self):
        with self.assertRaisesRegex(Denied, 'feature_disabled'):
            server.Application(self.store, [ident(10)])

    def test_get_returns_only_authorized_workspaces_and_csrf(self):
        status, value, _ = self.request('GET', '/api/today')
        self.assertEqual(status, 200)
        self.assertEqual([v['workspace'] for v in value['views']], [ident(10)])
        self.assertEqual(value['csrf'], 'fixture-csrf')
        self.assertNotIn('fixture-token', json.dumps(value))
        self.assertEqual(self.store.actions, [])

    def test_wrong_host_or_origin_never_reaches_store(self):
        for header in ({'Host': 'localhost:18782'}, {'Origin': 'https://other.invalid'}):
            with self.subTest(header=header):
                self.assertEqual(self.request(headers=header)[0], 403)
        self.assertEqual(self.store.actions, [])

    def test_missing_session_and_wrong_csrf_never_reach_store(self):
        for header in ({'Cookie': ''}, {'Cookie': 'fmz_local=unknown'}, {'X-CSRF': 'wrong'}):
            self.assertEqual(self.request(headers=header)[0], 403)
        self.assertEqual(self.store.actions, [])

    def test_expired_session_is_removed_without_action(self):
        self.app.sessions['fixture-session']['expires'] = 0
        self.assertEqual(self.request()[1], {'code': 'login_required'})
        self.assertNotIn('fixture-session', self.app.sessions)
        self.assertEqual(self.store.actions, [])

    def test_action_envelope_is_exact_no_browser_role_or_token_authority(self):
        for extra in ('role', 'actor', 'token', 'store', 'consent'):
            with self.subTest(extra=extra):
                self.assertEqual(self.request(body={**self.body, extra: 'trainer'})[0], 403)
        self.assertEqual(self.store.actions, [])

    def test_unmounted_workspace_rejected_before_backend(self):
        self.assertEqual(self.request(body={**self.body, 'workspace': ident(90)})[1],
                         {'code': 'workspace_denied'})
        self.assertEqual(self.store.actions, [])

    def test_exact_dispatch_keeps_request_id_version_and_session_token(self):
        status, result, _ = self.request()
        self.assertEqual((status, result), (200, self.store.result))
        self.assertEqual(self.store.actions, [(ident(10), 'fixture-token', ident(20),
                                               1, self.body['request'])])

    def test_same_retry_reaches_store_with_same_key_not_new_key(self):
        self.request()
        self.store.result = {'version': 2, 'idempotent': True}
        self.assertTrue(self.request()[1]['idempotent'])
        self.assertEqual(self.store.actions[0], self.store.actions[1])

    def test_backend_rejection_codes_preserved_no_automatic_retry(self):
        for reason in ('consent', 'version_conflict', 'duplicate_conflict',
                       'session_expired_or_revoked', 'writeset_mismatch'):
            before = len(self.store.actions)
            self.store.denied = reason
            self.assertEqual(self.request()[:2], (403, {'code': reason}))
            self.assertEqual(len(self.store.actions), before + 1)

    def test_unknown_backend_result_is_not_success_or_hidden_retry(self):
        with patch.object(self.store, 'execute', side_effect=TimeoutError('fixture')) as execute:
            status, value, _ = self.request()
            self.assertEqual((status, value['code'], value['class']),
                             (503, 'server_unavailable', 'TimeoutError'))
            self.assertEqual(execute.call_count, 1)
            self.assertNotIn('fixture-token', json.dumps(value))

    def test_non_json_and_oversize_block_before_action(self):
        for header in ({'Content-Type': 'text/plain'}, {'Content-Length': '131073'},
                       {'Content-Length': '0'}):
            self.assertEqual(self.request(headers=header)[0], 403)
        self.assertEqual(self.store.actions, [])

    def test_login_server_verifies_identity_before_setting_local_session(self):
        status, value, meta = self.request(path='/api/login',
            body={'email': 'fixture@example.invalid', 'password': 'fixture-only'},
            headers={'Cookie': '', 'X-CSRF': ''})
        self.assertEqual((status, value), (200, {'ok': True}))
        self.assertEqual(self.store.auth.calls, ['/token?grant_type=password', 'verify'])
        self.assertIn('HttpOnly; SameSite=Strict', meta['cookie'])
        self.assertNotIn('fixture-token', meta['cookie'])

    def test_failed_auth_verification_cannot_open_local_session(self):
        with patch.object(self.store.auth, 'verify', side_effect=Denied('auth_denied')):
            result = self.request(path='/api/login', body={'email': 'fixture@example.invalid',
                                                           'password': 'fixture-only'})
        self.assertEqual(result[0], 403)
        self.assertEqual(set(self.app.sessions), {'fixture-session'})
        self.assertEqual(self.store.reads, [])

    def test_logout_revokes_remote_before_removing_local_session(self):
        status, _, meta = self.request(path='/api/logout', body={})
        self.assertEqual(status, 200)
        self.assertEqual(self.store.auth.calls, ['/logout?scope=local'])
        self.assertNotIn('fixture-session', self.app.sessions)
        self.assertIn('Max-Age=0', meta['cookie'])
        self.assertEqual(self.request()[1], {'code': 'login_required'})

    def test_failed_logout_is_not_confirmed(self):
        with patch.object(self.store.auth, 'call', side_effect=Denied('auth_denied')):
            self.assertEqual(self.request(path='/api/logout', body={})[0], 403)
        self.assertIn('fixture-session', self.app.sessions)

    def test_selected_slice_uses_backend_role_not_browser_role(self):
        self.app.release_slice = 'review18'
        request = {**self.body, 'request': {'action': 'approve', 'data': {}}}
        self.store.route = 'A'
        self.assertEqual(self.request(body=request)[1], {'code': 'release_slice_denied'})
        self.assertEqual(self.store.actions, [])
        self.store.role = 'trainer'
        self.assertEqual(self.request(body=request)[0], 200)
        self.store.route = 'B'
        self.assertEqual(self.request(body=request)[0], 403)

    def test_minimal_registration_slice_cannot_finish_workout(self):
        self.app.release_slice = 'registration12'
        self.store.registration = True
        self.assertEqual(self.request(body={**self.body,
            'request': {'action': 'finish12', 'data': {}}})[0], 403)
        self.assertEqual(self.store.actions, [])


class MountsAndAdapterPreconditions(unittest.TestCase):
    def test_composed_mount_requires_same_auth_and_disjoint_workspaces(self):
        primary = FakeStore()
        registration = types.SimpleNamespace(auth=primary.auth, bindings={ident(12): ident(1)})
        composed = ComposedStore(primary, [ident(10)], registration)
        self.assertIs(composed.mounted(ident(10)), primary)
        self.assertIs(composed.mounted(ident(12)), registration)
        with self.assertRaisesRegex(Denied, 'workspace_denied'):
            composed.mounted(ident(99))
        registration.bindings[ident(10)] = ident(1)
        with self.assertRaisesRegex(Denied, 'workspace_collision'):
            ComposedStore(primary, [ident(10)], registration)
        registration.auth = FakeAuth()
        with self.assertRaisesRegex(Denied, 'auth_composition'):
            ComposedStore(primary, [ident(10)], registration)

    def test_foreign_registration_actor_denied_before_any_database_call(self):
        adapter = object.__new__(RegistrationStore)
        adapter.auth, adapter.bindings = FakeAuth(), {ident(10): ident(3)}
        adapter.connect = lambda: self.fail('database must not be opened')
        with self.assertRaisesRegex(Denied, 'workspace_denied'):
            adapter.execute(ident(10), 'fixture-token', ident(20), 0,
                            {'action': 'register12', 'data': {}})

    def test_full_day21_rejected_before_auth_or_database(self):
        adapter = object.__new__(Store)
        adapter.full_day21 = False
        adapter.auth = FakeAuth()
        adapter.connect = lambda: self.fail('database must not be opened')
        for action in ('record', 'finish_workout', 'finish_day'):
            with self.assertRaisesRegex(Denied, 'full_day21_disabled'):
                adapter.execute(ident(10), 'fixture-token', ident(20), 0,
                                {'action': action, 'data': {}})
        self.assertEqual(adapter.auth.calls, [])

    def test_bad_version_and_request_key_do_not_open_database(self):
        adapter = object.__new__(RegistrationStore)
        adapter.auth, adapter.bindings = FakeAuth(), {ident(10): ident(1)}
        adapter.connect = lambda: self.fail('database must not be opened')
        for expected in (True, -1, 251, '1', None):
            with self.assertRaisesRegex(Denied, 'expected_version'):
                adapter.execute(ident(10), 'fixture-token', ident(20), expected, {})
        with self.assertRaisesRegex(Denied, 'identifier'):
            adapter.execute(ident(10), 'fixture-token', 'not-an-id', 0, {})

    def test_local_auth_identity_uses_verified_user_not_editable_metadata(self):
        auth = LocalAuth('http://127.0.0.1:59999')
        claims = {'sub': ident(1), 'session_id': ident(2), 'role': 'authenticated',
                  'exp': time.time() + 60, 'user_metadata': {'role': 'trainer'}}
        def encoded(change=None):
            value = {**claims, **(change or {})}
            return 'synthetic.' + base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=') + '.synthetic'
        with patch.object(auth, 'call', return_value={'id': ident(1)}) as call:
            self.assertEqual(auth.verify(encoded()), {'sub': ident(1), 'session_id': ident(2)})
            self.assertEqual(call.call_args.args[0], '/user')
            for change in ({'sub': ident(3)}, {'exp': 0}, {'role': 'service_role'}, {'session_id': None}):
                with self.assertRaisesRegex(Denied, 'identifier' if change.get('session_id', 'present') is None else 'auth_binding'):
                    auth.verify(encoded(change))


class AdapterOrdering(unittest.TestCase):
    """Run actual Store methods; fake rows test ordering, never SQL/RLS efficacy."""
    def adapter(self, cls, *, consent=True, live=True, payload=None):
        class FakeDB:
            closed = False
            def __init__(self):
                self.commands = []
            def execute(self, query, parameters=None):
                self.commands.append(query)
                if query.startswith('select fmz6e_integration_private.session_live('):
                    result = {'live': live}
                elif 'for update' in query:
                    state_text = json.dumps({'revision': 7, 'consent': consent})
                    result = {'consent': consent, 'member_id': ident(1),
                              'trainer_id': None, 'version': 7,
                              'state_text': state_text,
                              'state_sha': hashlib.sha256(state_text.encode()).hexdigest()}
                elif 'select actor_id,payload_sha,version' in query:
                    result = {'actor_id': ident(1), 'payload_sha': payload, 'version': 8}
                else:
                    result = None
                return types.SimpleNamespace(fetchone=lambda: result)
            def close(self):
                self.closed = True
        db = FakeDB()
        adapter = object.__new__(cls)
        adapter.auth, adapter.observer, adapter.full_day21 = FakeAuth(), None, False
        adapter.bindings = {ident(10): ident(1)}
        adapter.connect = lambda: db
        # Registration row/source validation is independently pending real PG.
        if cls is RegistrationStore:
            adapter.row = lambda connection, workspace, claims, lock=False: (
                {'consent': consent, 'version': 7}, {})
        return adapter, db

    def test_consent_denied_before_receipt_lookup_in_both_real_adapters(self):
        for cls in (Store, RegistrationStore):
            with self.subTest(adapter=cls.__name__):
                adapter, db = self.adapter(cls, consent=False)
                with self.assertRaisesRegex(Denied, 'consent'):
                    adapter.execute(ident(10), 'fixture-token', ident(20), 7,
                                    {'action': 'confirm', 'data': {}})
                self.assertFalse(any('select actor_id,payload_sha,version' in q for q in db.commands))
                self.assertEqual(db.commands[-1], 'ROLLBACK')
                self.assertTrue(db.closed)

    def test_matching_receipt_does_not_reexecute_domain_or_write(self):
        request = {'action': 'confirm', 'data': {}}
        sha = hashlib.sha256(json.dumps({'expected': 7, 'request': request},
            sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        for cls in (Store, RegistrationStore):
            with self.subTest(adapter=cls.__name__):
                adapter, db = self.adapter(cls, payload=sha)
                result = adapter.execute(ident(10), 'fixture-token', ident(20), 7, request)
                self.assertEqual(result, {'version': 8, 'idempotent': True})
                self.assertFalse(any(q.lower().startswith(('insert ', 'update ', 'delete ')) for q in db.commands))
                self.assertEqual(db.commands[-1], 'COMMIT')
                self.assertTrue(db.closed)

    def test_changed_receipt_payload_rolls_back_without_write(self):
        for cls in (Store, RegistrationStore):
            with self.subTest(adapter=cls.__name__):
                adapter, db = self.adapter(cls, payload='0' * 64)
                with self.assertRaisesRegex(Denied, 'duplicate_conflict'):
                    adapter.execute(ident(10), 'fixture-token', ident(20), 7,
                                    {'action': 'confirm', 'data': {}})
                self.assertEqual(db.commands[-1], 'ROLLBACK')
                self.assertFalse(any(q.lower().startswith(('insert ', 'update ', 'delete ')) for q in db.commands))
                self.assertTrue(db.closed)

    def test_revoked_database_session_stops_before_workspace_or_receipt_read(self):
        for cls in (Store, RegistrationStore):
            with self.subTest(adapter=cls.__name__):
                adapter, db = self.adapter(cls, live=False)
                with self.assertRaisesRegex(Denied, 'session_expired_or_revoked'):
                    adapter.execute(ident(10), 'fixture-token', ident(20), 7,
                                    {'action': 'confirm', 'data': {}})
                self.assertEqual(len(db.commands), 3)  # BEGIN / live-session query / ROLLBACK
                self.assertEqual(db.commands[-1], 'ROLLBACK')
                self.assertTrue(db.closed)


def integration_plan():
    """One read-only source-bound preparation, not a stack runner/admission."""
    from workday_release import closure
    here = pathlib.Path(__file__).resolve().parent
    root = here.parents[1]
    prefix = '_offline/phase6e_server_v1/'
    entries = [prefix + name for name in (
        'server.py', 'worker.cjs', 'composed_store.py', 'registration_store.py',
        'store.py', 'ci_auth.py', 'ci_profile.py', 'protocol.py',
        'domain.cjs', 'workout12.cjs', 'registration12.cjs', 'ui.html',
        'ui.js', 'panels.js', 'account_center.js', 'draft_queue.js',
        'draft_review.js', 'queue_ui.js', 'connection_status.js',
        'test_product_cohesion_contract.py', 'product_cohesion_contract.test.cjs',
        'composed_browser.cjs', 'draft_review_real.cjs',
        'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql',
        'supabase/migrations/20261014160019_phase6e_local_outbox.sql')]
    entries += ['assets/training-workout-model.js', 'assets/fit-met-zorge-logo-cropped.png']
    sources = closure(root, entries)
    if len(sources) > 512:
        raise ValueError('source_inventory_bound')
    payload = json.dumps(sources, sort_keys=True, separators=(',', ':')).encode()
    return {'status': 'INTEGRATION-PENDING', 'executed': False, 'READY': False,
        'scope': 'one future disposable synthetic app composition; not health diagnosis',
        'sources': sources, 'source_sha256': hashlib.sha256(payload).hexdigest(),
        'literal_import_closure_only': True,
        'package21': False, 'hosted': False, 'execution_authorized_by_this_plan': False,
        'mounts': {'primary': 'Store(full_day21=False)',
                   'historical': 'RegistrationStore(journey=True)',
                   'composition': 'ComposedStore: same verified Auth object; disjoint workspace IDs'},
        'steps': ['bind source/stack/private receipts and approve finite component budget',
                  'clean canonical+two candidate app schemas; exact identities and local dry-run',
                  'real local Auth plus isolated A member/trainer, B member and denied control',
                  'start default-off loopback server with explicit synthetic mounts',
                  'member seven-feature path, refresh/relogin, trainer projection and isolation',
                  'lost response/same key, concurrent version, consent/session expiry, rollback faults',
                  'stop producers; exact owned fixture/session cleanup; independent absence/readback'],
        'hard_gates': ['new source-bound real PG17/Auth execution authorization and budget',
                       'actual current-source RLS and transaction outcomes',
                       'dedicated current-source runner; database_tests.run enables full_day21=True',
                       'cleanup and terminal outcome evidence; no unknown-as-zero accounting',
                       'actual terminal/close/observer outcomes still need independent real-run evidence'],
        'diagnosis_attempt_reuse_allowed': False}


if __name__ == '__main__':
    if sys.argv[1:] == ['--plan']:
        print(json.dumps(integration_plan(), sort_keys=True, separators=(',', ':')))
    else:
        unittest.main(verbosity=2)
