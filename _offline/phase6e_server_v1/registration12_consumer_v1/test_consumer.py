"""Offline DI regression only. No app/runtime imports, HTTP, Auth, PG or process.

These doubles exercise consumer decisions, not implementation of RLS or a DB.
Run with python -B -m unittest discover -s <this directory> -v.
"""
import ast
import copy
import json
from pathlib import Path
import socket
import subprocess
import threading
import unittest
from unittest.mock import patch

import consumer as C


def ident(n):
    return '71000000-0000-4000-8000-' + str(n).zfill(12)


class Denied(Exception):
    pass


INITIAL = {'slice': 'registration12', 'synthetic_only': True, 'revision': 0,
           'consent': True, 'source': 'synthetic-source', 'original': {'id': 'snapshot'},
           'records': [], 'events': []}


def domain(op, **kw):
    # Deliberately small DI data, NOT the frozen product domain implementation.
    if op == 'registration_initial':
        assert kw == {'scenario': 'no_trainer'}
        return copy.deepcopy(INITIAL)
    state = copy.deepcopy(kw['state'])
    if op == 'registration_view':
        return {'slice': state['slice'], 'revision': state['revision'], 'consent': state['consent'],
                'source': state['source'], 'snapshot': state['original'], 'registrations': state['records'],
                'draft': {'revision': state['revision'] + 1,
                          'sets': [{'completed': False, 'rir': None, 'rpe': None, 'reps': 5}]}}
    assert op == 'registration_transition'
    assert kw['request']['action'] == 'register12'
    state['revision'] += 1
    state['records'].append(copy.deepcopy(kw['request']['data']['input']))
    state['events'].append({'action': 'register12'})
    return state


def data_for(name, view):
    draft = copy.deepcopy(view['state']['draft'])
    draft['sets'][0].update(completed=True, rir=0, rpe=None)
    if name == 'corrected_draft':
        draft['sets'][0]['reps'] = 3
    else:
        assert name == 'draft'
    return {'input': draft}


class Environment:
    def __init__(self):
        self.state = copy.deepcopy(INITIAL)
        self.requests = {}
        self.calls = []
        self.actions = []
        self.private_faults = []
        self.fail = {}
        self.change = {}
        self.closed = False
        self.route_ok = True
        self.source_ok = True
        self.identity_ok = True
        self.running = False
        self.cleaned = False
        self.parent_permission_during_cleanup = []
        self.revoked = set()
        self.sequence = 200
        self.app = None
        self.consumer = None
        self.tokens = {r: 'synthetic-' + r for r in C.ROLES}
        self.claims = {r: {'sub': ident(i + 1), 'session_id': ident(i + 51)}
                       for i, r in enumerate(C.ROLES)}
        self.token_claims = {self.tokens[r]: self.claims[r] for r in C.ROLES}
        self.accounts = {r: {'email': 'fmz-' + str(i + 1) + '@example.invalid', 'password': 'synthetic'}
                         for i, r in enumerate(C.ROLES)}
        self.sources = {'SYNTHETIC_DI_NOT_ADMISSION': 'a' * 64}
        self.binding = {'run_id': ident(80), 'source_commit': 'b' * 40,
                        'source_sha256': C.sha(self.sources), 'register_sha256': C.sha(C.profile())}
        text = json.dumps(self.state, separators=(',', ':'))
        self.fixture = {'workspace': ident(90), 'fixture_run': ident(80),
                        'member_id': ident(2), 'owner_id': ident(2), 'trainer_id': None, 'route': 'B',
                        'state_text': text, 'state_sha': C.text_sha(text), 'version': 0,
                        'expires_at': '2099-01-01T00:00:00Z'}
        env = self

        class Auth:
            url = 'http://127.0.0.1:59999'

            def verify(self, token):
                env.calls.append(('verify', env.step))
                if token in env.revoked:
                    raise Denied('session_expired_or_revoked')
                return copy.deepcopy(env.token_claims[token])

        class Store:
            def __init__(self, dsn, auth, bindings, **options):
                env.calls.append(('store_construct', bindings, options.copy()))
                self.auth = auth
                self.bindings = bindings
                self.options = options

            def read(self, workspace, token):
                claim = self.auth.verify(token)
                if self.bindings.get(workspace) != claim['sub']:
                    raise Denied('workspace_denied')
                return {'workspace': workspace, 'actor': claim['sub'], 'role': 'member',
                        'version': env.state['revision'], 'state': domain('registration_view', state=env.state),
                        'durable': True, 'hosted': False,
                        'capabilities': {'registration12': True, 'journey12': False, 'full_day21': False}}

            def execute(self, workspace, token, request_id, expected, request, fault=None):
                self.read(workspace, token)
                env.calls.append(('execute', env.step))
                if fault:
                    env.private_faults.append(fault)
                    if env.change.get('fault_commits'):
                        env.state = domain('registration_transition', state=env.state, request=request)
                    raise Denied('injected_failure')
                if request_id in env.requests:
                    old = env.requests[request_id]
                    assert old['request'] == request and old['expected'] == expected
                    return {'version': 1, 'idempotent': True}
                assert expected == env.state['revision']
                env.state = domain('registration_transition', state=env.state, request=request)
                env.requests[request_id] = {'request': copy.deepcopy(request), 'expected': expected}
                return {'version': env.state['revision'], 'idempotent': False}

        class Application:
            def __init__(self, store, workspaces, **options):
                env.calls.append(('app_construct', workspaces, options))
                self.store, self.workspaces = store, workspaces
                self.sessions, self.lock = {}, threading.Lock()
                env.app = self

            def authorize_action(self, workspace, token, request):
                env.calls.append(('authorize_action', env.step))
                self.store.read(workspace, token)
                assert request['action'] == 'register12'

        class Client:
            def __init__(self, url):
                self.url = url
                self.sid = None

            def call(self, path, data=None, csrf=None):
                env.calls.append(('http', env.step, path))
                env.trigger('http_' + path)
                app = env.app
                try:
                    if path == 'login':
                        role = next(r for r in C.ROLES if env.accounts[r] == data)
                        env.sequence += 1
                        token = 'issued-' + str(env.sequence)
                        session_id = ident(env.sequence)
                        if env.change.get('reuse_session') and env.step == 'relogin_b':
                            session_id = ident(201)
                        env.token_claims[token] = {'sub': env.claims[role]['sub'], 'session_id': session_id}
                        app.store.auth.verify(token)
                        app.store.read(env.fixture['workspace'], token)
                        self.sid = 'cookie-' + str(env.sequence)
                        app.sessions[self.sid] = {'token': token, 'csrf': 'csrf-' + self.sid,
                                                  'expires': 999 if env.change.get('expired_cookie') else 2000}
                        return 200, {'ok': True}
                    if self.sid not in app.sessions:
                        return 403, {'code': 'login_required'}
                    session = app.sessions[self.sid]
                    if path == 'today':
                        view = app.store.read(env.fixture['workspace'], session['token'])
                        mutate = env.change.get(('view', env.step))
                        if mutate:
                            mutate(view)
                        return 200, {'views': [view], 'csrf': session['csrf']}
                    assert csrf == session['csrf']
                    if path == 'logout':
                        if not env.change.get('keep_cookie'):
                            app.sessions.pop(self.sid)
                        return 200, {'ok': True}
                    assert path == 'action' and set(data) == {'workspace', 'request_id', 'version', 'request'}
                    env.actions.append(copy.deepcopy(data))
                    app.authorize_action(data['workspace'], session['token'], data['request'])
                    result = app.store.execute(data['workspace'], session['token'], data['request_id'],
                                               data['version'], data['request'])
                    env.trigger('after_commit')
                    return 200, result
                except Denied as error:
                    return 403, {'code': str(error)}

        self.auth = Auth()
        self.base = {'dsn': 'SYNTHETIC_NO_DSN', 'auth': self.auth, 'admin': object(), 'playwright': 'unused'}
        self.runtime = {'LocalAuth': Auth, 'RegistrationStore': Store, 'Application': Application,
                        'Denied': Denied, 'validate_context': self.validate_context,
                        'domain': domain, 'data_for': data_for, 'Client': Client}

    @property
    def step(self):
        return self.consumer._step_id if self.consumer else None

    def trigger(self, name):
        error = self.fail.get((name, self.step))
        if error:
            raise error

    def proof(self, name, **values):
        self.calls.append((name, self.step))
        self.trigger(name)
        result = {'binding': {**self.binding, 'workspace': self.fixture['workspace'], 'step': self.step},
                  'complete': True, 'reference': C.sha([name, self.step, len(self.calls)]), **values}
        mutate = self.change.get((name, self.step))
        if mutate:
            mutate(result)
        return result

    def make(self, **overrides):
        args = dict(binding=self.binding, sources=self.sources, fixture=self.fixture, runtime=self.runtime,
                    witnesses=self, verify_route=self.verify_route, open_http=self.open_http,
                    clock=lambda: 1000, mode='offline_di')
        args.update(overrides)
        self.consumer = C.Consumer(**args)
        return self.consumer

    def run(self):
        return (self.consumer or self.make()).run(self, self.base)

    def diagnostics(self):
        return {'binding': {k: self.binding[k] for k in ('run_id', 'source_commit', 'source_sha256')},
                'bootstrap_complete': True, 'closed': self.closed}

    def context(self, base, *, verify_route):
        self.calls.append(('context', self.step))
        if not verify_route(self.diagnostics()['binding'], base['auth']):
            raise C.Blocked('context_route_unproven')
        return {**base, 'claims': copy.deepcopy(self.claims), 'tokens': dict(self.tokens),
                'accounts': copy.deepcopy(self.accounts)}

    def verify_route(self, binding, auth):
        assert auth is self.auth and binding == self.diagnostics()['binding']
        return self.route_ok

    def validate_context(self, ctx, admission, now):
        assert set(ctx) == {'dsn', 'auth', 'admin', 'playwright', 'claims', 'tokens', 'accounts'}
        if self.change.get('expired_context'):
            raise C.Blocked('context_session_expired')
        assert now == 1000 and admission['fixture_expires_at'] == self.fixture['expires_at']

    def admit(self, *args, **kwargs):
        # A fake receipt, not any real cost bound, implemented parent guard or authorization.
        return {name: self.proof(name, complete_budget=True, **(
            {'unconditional_parent_cleanup_guard': True, 'guard_failure_paths_verified': True}
            if name == 'auth_cleanup' else {})) for name in C.GATES}

    def verify_sources(self, *args):
        return self.source_ok and not self.change.get(('source_changed', self.step))

    def verify_original(self, name, value):
        return not self.change.get(('original_rejected', name))

    def identity(self, ctx, binding):
        return self.identity_ok

    def open_http(self, app):
        self.running = True  # represents a partially created resource if start fails
        self.trigger('open_http')
        return self.change.get('url', 'http://127.0.0.1:12345')

    def auth_before(self, step):
        return self.proof('auth_before')

    def auth_after(self, step, before):
        if step == 'cleanup_workspace':
            self.parent_permission_during_cleanup.append(self.consumer.quiesce(self.diagnostics()['binding']))
        return self.proof('auth_after', unexpected_writes=0)

    def io_before(self):
        return self.proof('io_before', control_sha='c' * 64)

    def io_after(self, reference):
        return self.proof('io_after', control_sha='c' * 64, wal_complete=True,
                          own_temp_writes=0, writes_outside_allowlist=0)

    def protocol_terminal(self, events):
        if self.step == 'cleanup_workspace':
            self.parent_permission_during_cleanup.append(self.consumer.quiesce(self.diagnostics()['binding']))
        return self.proof('protocol_terminal', server_terminal=True, unknown_dispatches=0)

    def native_sql_observer(self, event):
        self.trigger('sql_observer')

    def native_lifecycle_observer(self, event):
        self.trigger('lifecycle_observer')

    def registration_sample(self, workspace, request_id):
        writes = []
        if request_id in self.requests:
            for index, (table, op, key) in enumerate((('workspaces', 'UPDATE', [workspace]),
                    ('revisions', 'INSERT', [workspace, 1]), ('requests', 'INSERT', [workspace, request_id]))):
                writes.append({'id': index + 1, 'table': C.SCHEMA + '.' + table, 'operation': op,
                    'key_sha': C.text_sha(json.dumps(key)), 'xid': 'synthetic-xid',
                    'actor_sha': C.text_sha(self.fixture['member_id'])})
        sample = {'state_sha': C.text_sha(json.dumps(self.state, separators=(',', ':'))),
                  'version': self.state['revision'], 'revisions': 1 + len(self.requests),
                  'requests': len(self.requests), 'writes': writes}
        return self.proof('registration_sample', request_id=request_id, sample=sample)

    def stop_producers(self):
        self.trigger('stop')
        self.running = False
        return self.proof('quiesce', producer_stopped=True, server_terminal=True, unknown_dispatches=0)

    def cleanup_workspace(self, ctx, workspace, *, allow_fixture_delete):
        assert allow_fixture_delete is True and not self.running
        assert workspace == self.fixture['workspace']
        self.parent_permission_during_cleanup.append(self.consumer.quiesce(self.diagnostics()['binding']))
        self.cleaned = True
        scope = {'run_id': self.binding['run_id'], 'workspace': workspace,
                 'actors': {role: ctx['claims'][role]['sub'] for role in C.ROLES}}
        return self.proof('cleanup_workspace', owned_workspaces_absent=True, owned_subjects_absent=True,
                          auth_fk_dependencies_absent=True, dependency_scope_sha256=C.sha(scope),
                          writeset_verified=True, after_verified=True, audit_preserved=True)


class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.patches = [patch.object(socket, 'socket', side_effect=AssertionError('network_forbidden')),
                       patch.object(socket, 'create_connection', side_effect=AssertionError('network_forbidden')),
                       patch.object(subprocess, 'Popen', side_effect=AssertionError('process_forbidden'))]
        for item in cls.patches:
            item.start()

    @classmethod
    def tearDownClass(cls):
        for item in reversed(cls.patches):
            item.stop()

    def blocked(self, env, code):
        with self.assertRaisesRegex(C.Blocked, '^' + code + '$'):
            env.run()
        self.assertFalse(env.cleaned)

    def test_explicit_profile_composes_minimal_slice_and_completes_only_di(self):
        e = Environment()
        result = e.run()
        self.assertEqual(result['completed'], list(C.NORMAL + C.SUFFIX))
        self.assertEqual(result['status'], 'OFFLINE_DI_ONLY')
        self.assertFalse(result['READY'] or result['admission'] or result['pg_rls_proven_here'])
        constructed = next(c for c in e.calls if c[0] == 'store_construct')
        self.assertEqual(constructed[1], {e.fixture['workspace']: e.fixture['member_id']})
        self.assertEqual({k: constructed[2][k] for k in ('enabled', 'journey')},
                         {'enabled': True, 'journey': False})
        self.assertEqual(next(c for c in e.calls if c[0] == 'app_construct')[2],
                         {'enabled': True, 'release_slice': 'registration12'})
        self.assertTrue(e.cleaned and e.consumer.quiesce(e.diagnostics()['binding']))
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertEqual(e.parent_permission_during_cleanup, [False, False, False])
        self.assertIsNone(e.consumer._ctx)
        self.assertEqual(e.app.sessions, {})

    def test_same_id_payload_version_replay_and_null_zero_remain_exact(self):
        e = Environment()
        e.run()
        self.assertEqual(len(e.actions), 2)
        self.assertEqual(e.actions[0], e.actions[1])
        self.assertEqual(e.actions[0]['version'], 0)
        self.assertEqual(len(e.requests), 1)
        self.assertEqual(e.state['revision'], 1)
        row = e.state['records'][0]['sets'][0]
        self.assertEqual(row['rir'], 0)
        self.assertIsNone(row['rpe'])
        self.assertEqual(e.private_faults, ['after_receipt'])
        self.assertFalse(any('fault' in a for a in e.actions))
        self.assertEqual(e.state['original'], INITIAL['original'])

    def test_action_authorization_precedes_every_existing_store_execute(self):
        e = Environment()
        e.run()
        for step in ('register', 'same_id_replay', 'rollback_after_receipt'):
            names = [c[0] for c in e.calls if len(c) > 1 and c[1] == step]
            self.assertLess(names.index('authorize_action'), names.index('execute'))
        for step in ('trainer_denial', 'outsider_denial'):
            self.assertIn(('authorize_action', step), e.calls)
            self.assertNotIn(('execute', step), e.calls)

    def test_missing_each_required_provider_blocks_before_context(self):
        for name in C.METHODS:
            with self.subTest(name=name):
                e = Environment()
                setattr(e, name, None)
                with self.assertRaisesRegex(C.Blocked, 'providers_missing'):
                    e.make()
                self.assertEqual(e.calls, [])

    def test_missing_admission_and_unknown_budget_never_export_context(self):
        for missing in C.GATES:
            with self.subTest(missing=missing):
                e = Environment()
                original = e.admit
                e.admit = lambda *a, **k: {n: v for n, v in original(*a, **k).items() if n != missing}
                self.blocked(e, 'admission_gates_missing')
                self.assertFalse(any(c[0] == 'context' for c in e.calls))
        e = Environment()
        e.change[('internal_sql_budget', 'admission')] = lambda p: p.update(complete_budget=None)
        self.blocked(e, 'internal_sql_budget_complete_budget')

    def test_auth_cleanup_requires_unconditional_tested_guard_before_any_context_export(self):
        for field in ('unconditional_parent_cleanup_guard', 'guard_failure_paths_verified'):
            for value in ('missing', False, None, 1):
                with self.subTest(field=field, value=value):
                    e = Environment()
                    def mutate(p, f=field, v=value):
                        if v == 'missing':
                            p.pop(f)
                        else:
                            p[f] = v
                    e.change[('auth_cleanup', 'admission')] = mutate
                    self.blocked(e, 'auth_cleanup_' + field)
                    self.assertFalse(any(c[0] in ('context', 'store_construct', 'app_construct') for c in e.calls))
                    self.assertFalse(e.running)
                    self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_auth_cleanup_guard_flags_without_verified_original_are_not_proof(self):
        e = Environment()
        e.change[('original_rejected', 'auth_cleanup')] = True
        self.blocked(e, 'auth_cleanup_original')
        self.assertFalse(any(c[0] == 'context' for c in e.calls))

    def test_auth_cleanup_guard_proof_cannot_be_rebound_from_another_run_or_workspace(self):
        for key in ('run_id', 'workspace', 'step', 'register_sha256'):
            with self.subTest(key=key):
                e = Environment()
                e.change[('auth_cleanup', 'admission')] = lambda p, k=key: p['binding'].update({k: 'wrong-binding'})
                self.blocked(e, 'auth_cleanup_missing')
                self.assertFalse(any(c[0] == 'context' for c in e.calls))

    def test_source_profile_and_fixture_binding_rejected_without_provider_call(self):
        for key, value in (('register_sha256', 'd' * 64), ('source_sha256', 'd' * 64)):
            e = Environment()
            e.binding[key] = value
            with self.assertRaisesRegex(C.Blocked, 'source_profile_binding'):
                e.make()
            self.assertFalse(e.calls)
        for key, value in (('route', 'A'), ('trainer_id', ident(3)), ('fixture_run', ident(99))):
            e = Environment()
            e.fixture[key] = value
            with self.assertRaisesRegex(C.Blocked, 'fixture_binding'):
                e.make()

    def test_loopback_bridge_stays_unproven_and_closed_bootstrap_unusable(self):
        e = Environment()
        e.route_ok = False
        self.blocked(e, 'context_route_unproven')
        self.assertFalse(any(c[0] == 'store_construct' for c in e.calls))
        e = Environment()
        e.closed = True
        self.blocked(e, 'bootstrap_lifetime')
        self.assertFalse(any(c[0] == 'context' for c in e.calls))

    def test_wrong_actor_expired_context_and_identity_fail_before_store(self):
        for variant in ('wrong_actor', 'expired', 'identity'):
            e = Environment()
            if variant == 'wrong_actor':
                e.claims['b']['sub'] = ident(111)
                code = 'actor_binding'
            elif variant == 'expired':
                e.change['expired_context'] = True
                code = 'context_session_expired'
            else:
                e.identity_ok = False
                code = 'context_identity_unproven'
            self.blocked(e, code)
            self.assertFalse(any(c[0] == 'store_construct' for c in e.calls))

    def test_no_reentry_or_wrong_bootstrap_quiesce_binding(self):
        e = Environment()
        e.run()
        with self.assertRaisesRegex(C.Blocked, 'consumer_replay'):
            e.run()
        self.assertFalse(e.consumer.quiesce({**e.diagnostics()['binding'], 'run_id': ident(999)}))
        self.assertFalse(e.consumer.producers_stopped({**e.diagnostics()['binding'], 'run_id': ident(999)}))

    def test_expired_cookie_and_reused_relogin_session_block(self):
        for flag, code in (('expired_cookie', 'local_session_lifetime'),
                           ('reuse_session', 'login_session_binding'), ('keep_cookie', 'logout_unconfirmed')):
            e = Environment()
            e.change[flag] = True
            self.blocked(e, code)
            self.assertLessEqual(len(e.actions), 1)

    def test_readback_actor_source_version_snapshot_and_null_zero_mismatch(self):
        mutations = [lambda v: v.update(actor=ident(999)), lambda v: v.update(version=0),
                     lambda v: v['state'].update(source='other'),
                     lambda v: v['state'].update(snapshot={'id': 'changed'}),
                     lambda v: v['state']['registrations'][0]['sets'][0].update(rir=None),
                     lambda v: v['capabilities'].update(journey12=True)]
        for mutation in mutations:
            e = Environment()
            e.change[('view', 'read_registered')] = mutation
            self.blocked(e, 'readback_mismatch')
            self.assertEqual(len(e.actions), 1)

    def test_revoked_current_session_stops_before_registration_without_relogin(self):
        e = Environment()
        before = e.auth_before
        def revoke(step):
            if step == 'read_original':
                e.revoked.add(e.consumer._token)
            return before(step)
        e.auth_before = revoke
        self.blocked(e, 'readback_shape')
        self.assertEqual(e.actions, [])
        self.assertEqual(sum(c[0] == 'http' and c[2] == 'login' for c in e.calls), 1)

    def test_missing_auth_protected_terminal_wal_or_original_stops_next_step(self):
        cases = [('auth_after', {'complete': False}, 'auth_after_missing'),
                 ('auth_after', {'unexpected_writes': 1}, 'auth_after_unexpected_writes'),
                 ('io_before', {'control_sha': None}, 'protected_control_missing'),
                 ('io_after', {'wal_complete': False}, 'io_after_wal_complete'),
                 ('io_after', {'control_sha': 'f' * 64}, 'io_after_control_sha'),
                 ('protocol_terminal', {'server_terminal': False}, 'protocol_terminal_server_terminal'),
                 ('protocol_terminal', {'unknown_dispatches': 1}, 'protocol_terminal_unknown_dispatches')]
        for method, update, code in cases:
            e = Environment()
            e.change[(method, 'register')] = lambda p, update=update: p.update(update)
            self.blocked(e, code)
            self.assertNotIn(('http', 'read_registered', 'today'), e.calls)
        e = Environment()
        e.change[('original_rejected', 'auth_before')] = True
        self.blocked(e, 'auth_before_original')

    def test_rebound_receipt_and_source_drift_are_not_accepted(self):
        e = Environment()
        e.change[('auth_after', 'register')] = lambda p: p['binding'].update(workspace=ident(901))
        self.blocked(e, 'auth_after_missing')
        e = Environment()
        e.change[('source_changed', 'register')] = True
        self.blocked(e, 'source_changed')
        self.assertEqual(e.actions, [])

    def test_wrong_audit_actor_or_key_and_duplicate_writes_block(self):
        for mutation in (lambda w: w[0].update(actor_sha='e' * 64),
                         lambda w: w[0].update(key_sha='e' * 64), lambda w: w.append(copy.deepcopy(w[0]))):
            e = Environment()
            def mutate(p, mutation=mutation):
                if p['sample']['writes']:
                    mutation(p['sample']['writes'])
            e.change[('registration_sample', 'register')] = mutate
            self.blocked(e, 'registration_writeset')

    def test_partial_rollback_is_detected_and_never_promoted_to_zero_writes(self):
        e = Environment()
        e.change['fault_commits'] = True
        self.blocked(e, 'unexpected_registration_write')
        self.assertEqual(e.private_faults, ['after_receipt'])

    def test_unknown_commit_keeps_exact_primary_no_retry_and_no_fixture_delete(self):
        e = Environment()
        primary = TimeoutError('synthetic lost COMMIT ack')
        e.fail[('after_commit', 'register')] = primary
        with self.assertRaises(TimeoutError) as caught:
            e.run()
        self.assertIs(caught.exception, primary)
        self.assertEqual(len(e.actions), 1)
        self.assertEqual(len(e.requests), 1)  # double committed; return loss never implies rollback
        self.assertFalse(e.cleaned)
        self.assertFalse(e.running)
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))
        self.assertEqual(sum(c == ('registration_sample', 'register') for c in e.calls), 2)

    def test_primary_survives_after_measurement_terminal_and_stop_errors(self):
        e = Environment()
        primary = OSError('synthetic original')
        e.fail[('http_action', 'register')] = primary
        e.fail[('auth_after', 'register')] = ValueError('synthetic after')
        e.fail[('io_after', 'register')] = ValueError('synthetic IO')
        e.fail[('protocol_terminal', 'register')] = ValueError('synthetic terminal')
        e.fail[('stop', 'quiesce')] = ValueError('synthetic stop')
        with self.assertRaises(OSError) as caught:
            e.run()
        self.assertIs(caught.exception, primary)
        self.assertEqual([x['phase'] for x in primary._registration12_secondary],
                         ['auth_after', 'io_after', 'protocol_terminal', 'quiesce'])
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))
        self.assertFalse(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertFalse(e.cleaned)

    def test_after_sample_error_cannot_replace_write_error(self):
        e = Environment()
        primary = TimeoutError('synthetic write')
        sample = e.registration_sample
        def late_sample(workspace, key):
            if len(e.requests):
                raise ValueError('synthetic sample')
            return sample(workspace, key)
        e.registration_sample = late_sample
        e.fail[('after_commit', 'register')] = primary
        with self.assertRaises(TimeoutError) as caught:
            e.run()
        self.assertIs(caught.exception, primary)
        self.assertEqual(primary._registration12_secondary[0]['phase'], 'registration_after')

    def test_partial_http_start_is_stopped_and_not_retried(self):
        e = Environment()
        error = RuntimeError('synthetic start')
        e.fail[('open_http', 'http_start')] = error
        with self.assertRaises(RuntimeError) as caught:
            e.run()
        self.assertIs(caught.exception, error)
        self.assertFalse(e.running or e.cleaned)
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_unknown_cleanup_terminal_blocks_parent_but_preserves_app_stop_proof(self):
        e = Environment()
        e.fail[('protocol_terminal', 'cleanup_workspace')] = TimeoutError('synthetic cleanup terminal')
        with self.assertRaises(TimeoutError):
            e.run()
        self.assertTrue(e.cleaned)
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertEqual(e.parent_permission_during_cleanup, [False, False, False])

    def test_parent_gate_rejects_retained_subjects_dependencies_or_unproven_deletes(self):
        for field in ('owned_workspaces_absent', 'owned_subjects_absent', 'auth_fk_dependencies_absent',
                      'writeset_verified', 'after_verified', 'audit_preserved'):
            for value in (False, None):
                with self.subTest(field=field, value=value):
                    e = Environment()
                    e.change[('cleanup_workspace', 'cleanup_workspace')] = lambda p, f=field, v=value: p.update({f: v})
                    with self.assertRaisesRegex(C.Blocked, '^cleanup_workspace_' + field + '$'):
                        e.run()
                    self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
                    self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_workspace_only_cleanup_receipt_cannot_authorize_parent_auth_delete(self):
        e = Environment()
        def workspace_only(p):
            for field in ('owned_subjects_absent', 'auth_fk_dependencies_absent',
                          'dependency_scope_sha256', 'writeset_verified', 'after_verified'):
                p.pop(field)
        e.change[('cleanup_workspace', 'cleanup_workspace')] = workspace_only
        with self.assertRaisesRegex(C.Blocked, 'cleanup_workspace_owned_subjects_absent'):
            e.run()
        self.assertTrue(e.cleaned)
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_parent_dependency_scope_requires_all_four_exact_actors_run_and_workspace(self):
        for changed in ('missing_role', 'foreign_actor', 'run', 'workspace'):
            with self.subTest(changed=changed):
                e = Environment()
                scope = {'run_id': e.binding['run_id'], 'workspace': e.fixture['workspace'],
                         'actors': {role: e.claims[role]['sub'] for role in C.ROLES}}
                if changed == 'missing_role':
                    scope['actors'].pop('outsider')
                elif changed == 'foreign_actor':
                    scope['actors']['b'] = ident(998)
                else:
                    scope['run_id' if changed == 'run' else 'workspace'] = ident(997)
                e.change[('cleanup_workspace', 'cleanup_workspace')] = lambda p, s=scope: p.update(dependency_scope_sha256=C.sha(s))
                with self.assertRaisesRegex(C.Blocked, 'cleanup_workspace_dependency_scope_sha256'):
                    e.run()
                self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
                self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_cleanup_original_rejection_blocks_parent_permission_after_actual_stop(self):
        e = Environment()
        e.change[('original_rejected', 'cleanup_workspace')] = True
        with self.assertRaisesRegex(C.Blocked, 'cleanup_workspace_original'):
            e.run()
        self.assertTrue(e.consumer.producers_stopped(e.diagnostics()['binding']))
        self.assertFalse(e.consumer.quiesce(e.diagnostics()['binding']))

    def test_no_import_autostart_default_transport_or_parent_cleanup(self):
        source = Path(C.__file__).read_text(encoding='utf-8')
        tree = ast.parse(source)
        imports = [n.names[0].name for n in tree.body if isinstance(n, ast.Import)]
        self.assertEqual(imports, ['copy', 'hashlib', 'json', 're', 'uuid'])
        for forbidden in ('bootstrap.start(', 'bootstrap.close(', 'bootstrap.managed(',
                          'getenv(', 'os.environ', 'urllib', 'psycopg', 'steps()[:'):
            self.assertNotIn(forbidden, source)
        self.assertIsNone(C.profile()['internal_auth_sql'])
        self.assertIsNone(C.profile()['full_io_wal'])
        self.assertFalse(C.profile()['complete_budget'])


if __name__ == '__main__':
    unittest.main()
