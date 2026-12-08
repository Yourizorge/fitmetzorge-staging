"""Explicit registration12-B consumer. Imports stdlib only; no default providers.

Loading this file does not load the app, discover credentials, start a bootstrap,
open a listener or call a provider. The caller retains bootstrap/stack ownership.
Fake DI execution is a wiring test, never admission or PG/RLS evidence. Host
mounting/fixture provisioning is BLOCKED pending a tested unconditional parent
cleanup guard; the frozen bootstrap's post-export callback is insufficient.
"""
import copy
import hashlib
import json
import re
import uuid


ROLES = ('a', 'b', 'trainer', 'outsider')
NORMAL = ('fixture', 'http_start', 'login_b', 'read_original', 'register',
          'read_registered', 'logout_b', 'logged_out_denial', 'relogin_b',
          'read_relogin', 'same_id_replay', 'read_replay', 'trainer_denial',
          'outsider_denial', 'rollback_after_receipt', 'read_rollback', 'logout_final')
SUFFIX = ('quiesce', 'cleanup_workspace')
GATES = ('execution_authorization', 'clean47', 'empty_local_dry_run', 'private_evidence',
         'bootstrap_auth_route', 'internal_sql_budget', 'io_wal', 'scoped_auth_witness',
         'auth_cleanup', 'protected_control')
METHODS = ('admit', 'verify_sources', 'verify_original', 'identity', 'auth_before',
           'auth_after', 'io_before', 'io_after', 'protocol_terminal',
           'registration_sample', 'stop_producers', 'cleanup_workspace',
           'native_sql_observer', 'native_lifecycle_observer')
RUNTIME = ('LocalAuth', 'RegistrationStore', 'Application', 'Denied',
           'validate_context', 'domain', 'data_for', 'Client')
SCHEMA = 'fmz6e_integration_private'


class Blocked(RuntimeError):
    """Fixed codes only. External exceptions remain the original objects."""


def need(condition, code):
    if not condition:
        raise Blocked(code)


def sha(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     ensure_ascii=True).encode()).hexdigest()


def text_sha(value):
    return hashlib.sha256(value.encode()).hexdigest()


def uid(value):
    try:
        return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError):
        return False


def secondary(primary, phase, error):
    # No exception messages, tokens, SQL, response bodies or credentials in notes.
    try:
        data = BaseException.__getattribute__(primary, '__dict__')
        data['_registration12_secondary'] = (*data.get('_registration12_secondary', ()),
                                             {'phase': phase, 'class': type(error).__name__})[:16]
    except BaseException:
        pass


def profile():
    return {'id': 'registration12-B-v1', 'normal': list(NORMAL), 'finally': list(SUFFIX),
            'release_slice': 'registration12', 'journey': False, 'full_day21': False,
            'action': 'register12', 'private_fault': 'after_receipt',
            'bootstrap_owned_by_parent': True, 'required_gates': list(GATES),
            'parent_cleanup_requires': ['producers_stopped', 'owned_workspaces_absent',
                'owned_subjects_absent', 'auth_fk_dependencies_absent',
                'exact_dependency_scope', 'original_writeset', 'independent_after', 'terminal'],
            'auth_cleanup_admission_requires': ['unconditional_parent_cleanup_guard',
                                               'guard_failure_paths_verified'],
            'complete_budget': False, 'internal_auth_sql': None, 'full_io_wal': None}


class Consumer:
    """One attempt, exact profile; all external behavior explicitly injected.

    runtime supplies existing classes/functions, not replacements in live use.
    open_http(app) starts existing server.serve(app, 0), registers ownership with
    witnesses BEFORE start, and returns its exact loopback URL. Client is the
    existing release_matrix.Client. Neither provider is supplied here.
    """
    def __init__(self, *, binding, sources, fixture, runtime, witnesses,
                 verify_route, open_http, clock, mode):
        need(mode in ('offline_di', 'live'), 'mode')
        need(type(binding) is dict and set(binding) ==
             {'run_id', 'source_commit', 'source_sha256', 'register_sha256'}, 'binding')
        need(uid(binding['run_id']) and re.fullmatch('[a-f0-9]{40}', binding['source_commit'])
             and re.fullmatch('[a-f0-9]{64}', binding['source_sha256']), 'binding_identity')
        need(type(sources) is dict and bool(sources) and sha(sources) == binding['source_sha256']
             and binding['register_sha256'] == sha(profile()), 'source_profile_binding')
        need(all(type(k) is str and type(v) is str and re.fullmatch('[a-f0-9]{64}', v)
                 for k, v in sources.items()), 'source_hashes')
        need(type(runtime) is dict and set(runtime) == set(RUNTIME)
             and all(callable(v) for v in runtime.values()), 'runtime')
        need(all(callable(getattr(witnesses, name, None)) for name in METHODS)
             and all(callable(v) for v in (verify_route, open_http, clock)), 'providers_missing')
        need(type(fixture) is dict and set(fixture) ==
             {'workspace', 'fixture_run', 'member_id', 'owner_id', 'trainer_id', 'route',
              'state_text', 'state_sha', 'version', 'expires_at'}, 'fixture_shape')
        need(uid(fixture['workspace']) and fixture['fixture_run'] == binding['run_id']
             and uid(fixture['member_id']) and fixture['owner_id'] == fixture['member_id']
             and fixture['trainer_id'] is None and fixture['route'] == 'B'
             and type(fixture['version']) is int and fixture['version'] == 0
             and type(fixture['state_text']) is str
             and text_sha(fixture['state_text']) == fixture['state_sha'], 'fixture_binding')
        self.binding = copy.deepcopy(binding)
        self.sources = copy.deepcopy(sources)
        self.fixture = copy.deepcopy(fixture)
        self.r = dict(runtime)
        self.g = witnesses
        self.verify_route = verify_route
        self.open_http = open_http
        self.clock = clock
        self.mode = mode
        self._used = False
        self._exported = False
        self._producers_stopped = False
        self._parent_cleanup_ready = False
        self._safe_delete = True
        self._ctx = self.app = self.store = self.client = self._token = None
        self._sql = []
        self._step_id = None
        self._cursor = 0
        self.completed = []
        self._sessions = set()

    def __repr__(self):
        return '<Registration12Consumer credentials=REDACTED no_self_admission>'

    def _proof(self, name, value, **required):
        expected = {**self.binding, 'step': self._step_id, 'workspace': self.fixture['workspace']}
        need(type(value) is dict and value.get('binding') == expected
             and value.get('complete') is True
             and type(value.get('reference')) is str
             and re.fullmatch('[a-f0-9]{64}', value['reference']), name + '_missing')
        for key, wanted in required.items():
            need(type(value.get(key)) is type(wanted) and value[key] == wanted, name + '_' + key)
        need(self.g.verify_original(name, copy.deepcopy(value)) is True, name + '_original')
        return value

    def _observe(self, event):
        # Existing protocol events contain hashes/ordinals, not parameters.
        self.g.native_sql_observer(event)  # precharge/persist before dispatch
        self._sql.append(copy.deepcopy(event))

    def _step(self, name, operation, *, closing=False):
        if not closing:
            need(self._cursor < len(NORMAL) and NORMAL[self._cursor] == name, 'profile_order')
            self._cursor += 1
        else:
            need(name in SUFFIX and name not in self.completed, 'close_order')
        self._step_id = name
        start = len(self._sql)
        auth = io = None
        result = primary = None
        try:
            need(self.g.verify_sources(self.binding, self.sources, self.r) is True, 'source_changed')
            auth = self._proof('auth_before', self.g.auth_before(name))
            io = self._proof('io_before', self.g.io_before())
            need(type(io.get('control_sha')) is str and
                 re.fullmatch('[a-f0-9]{64}', io['control_sha']), 'protected_control_missing')
            result = operation()
        except BaseException as error:
            primary = error
        # Each independent after-provider is attempted even if another fails.
        checks = []
        if auth is not None:
            checks.append(('auth_after', lambda: self._proof('auth_after',
                self.g.auth_after(name, auth), unexpected_writes=0)))
        if io is not None:
            checks.append(('io_after', lambda: self._proof('io_after',
                self.g.io_after(io['reference']), wal_complete=True,
                control_sha=io['control_sha'], own_temp_writes=0, writes_outside_allowlist=0)))
        if auth is not None or io is not None:
            checks.append(('protocol_terminal', lambda: self._proof('protocol_terminal',
                self.g.protocol_terminal(self._sql[start:]), server_terminal=True,
                unknown_dispatches=0)))
        for phase, check in checks:
            try:
                check()
            except BaseException as error:
                if primary is None:
                    primary = error
                else:
                    secondary(primary, phase, error)
        if primary is not None:
            self._safe_delete = False
            raise primary
        self.completed.append(name)
        return result

    def _sample(self, request_id):
        result = self._proof('registration_sample',
            self.g.registration_sample(self.fixture['workspace'], request_id), request_id=request_id)
        data = result.get('sample')
        need(type(data) is dict and set(data) ==
             {'state_sha', 'version', 'revisions', 'requests', 'writes'}, 'sample_shape')
        need(all(type(data[k]) is int and data[k] >= 0 for k in ('version', 'revisions', 'requests'))
             and type(data['writes']) is list, 'sample_values')
        return copy.deepcopy(data)

    def _key(self, name):
        return str(uuid.uuid5(uuid.UUID(self.binding['run_id']), 'registration12-B:' + name))

    def _view(self, expected):
        status, body = self.client.call('today')
        need(status == 200 and type(body) is dict and set(body) == {'views', 'csrf'}
             and type(body['views']) is list and len(body['views']) == 1
             and type(body['csrf']) is str and bool(body['csrf']), 'readback_shape')
        view = body['views'][0]
        need(type(view) is dict and view.get('workspace') == self.fixture['workspace']
             and view.get('actor') == self.fixture['member_id'] and view.get('role') == 'member'
             and view.get('durable') is True and view.get('hosted') is False
             and view.get('capabilities') == {'registration12': True, 'journey12': False, 'full_day21': False}
             and type(view.get('version')) is int and view['version'] == expected['revision']
             and view.get('state') == self.r['domain']('registration_view', state=expected),
             'readback_mismatch')
        self._csrf = body['csrf']
        return copy.deepcopy(view)

    def _login(self):
        need(not self.app.sessions, 'local_session_not_empty')
        status, value = self.client.call('login', self._ctx['accounts']['b'])
        need(status == 200 and value == {'ok': True}, 'login_unconfirmed')
        with self.app.lock:
            sessions = list(self.app.sessions.values())
        need(len(sessions) == 1 and sessions[0]['expires'] > self.clock(), 'local_session_lifetime')
        self._token = sessions[0]['token']
        claim = self._ctx['auth'].verify(self._token)
        need(type(claim) is dict and claim.get('sub') == self.fixture['member_id']
             and uid(claim.get('session_id')) and claim['session_id'] not in self._sessions,
             'login_session_binding')
        self._sessions.add(claim['session_id'])

    def _logout(self):
        status, value = self.client.call('logout', {}, self._csrf)
        need(status == 200 and value == {'ok': True} and not self.app.sessions, 'logout_unconfirmed')
        self._token = None

    def _write(self, *, request, expected, after, key, replay=False, fault=None, token=None):
        before = self._sample(key)
        need(before['version'] == expected['revision'] and
             before['state_sha'] == text_sha(json.dumps(expected, separators=(',', ':'))), 'before_state')
        primary = result = None
        try:
            if fault:
                # Private existing injection only. Never sent to an HTTP endpoint.
                self.app.authorize_action(self.fixture['workspace'], self._token, request)
                try:
                    self.store.execute(self.fixture['workspace'], self._token, key,
                                       expected['revision'], request, fault=fault)
                except self.r['Denied'] as error:
                    if str(error) != 'injected_failure':
                        raise
                    result = {'injected': True}
                else:
                    raise Blocked('injection_not_reached')
            elif token is not None:
                try:
                    self.app.authorize_action(self.fixture['workspace'], token, request)
                except self.r['Denied'] as error:
                    if str(error) != 'workspace_denied':
                        raise
                    result = {'denied': True}
                else:
                    raise Blocked('expected_access_denial')
            else:
                # Replay retains the ORIGINAL expected version and exact request.
                version = 0 if replay else expected['revision']
                status, result = self.client.call('action', {'workspace': self.fixture['workspace'],
                    'request_id': key, 'version': version, 'request': copy.deepcopy(request)}, self._csrf)
                need(status == 200 and type(result) is dict and type(result.get('version')) is int
                     and result['version'] == after['revision'] and result.get('idempotent') is replay,
                     'action_unconfirmed')
        except BaseException as error:
            primary = error
        try:
            observed = self._sample(key)  # independent connection/read even after an error
            if primary is None:
                if replay or fault or token is not None:
                    need(observed == before, 'unexpected_registration_write')
                else:
                    need(before['writes'] == [] and observed['version'] == after['revision']
                         and observed['state_sha'] == text_sha(json.dumps(after, separators=(',', ':')))
                         and observed['revisions'] == before['revisions'] + 1
                         and observed['requests'] == before['requests'] + 1, 'registration_delta')
                    writes = observed['writes']
                    wanted = [(SCHEMA + '.workspaces', 'UPDATE'), (SCHEMA + '.revisions', 'INSERT'),
                              (SCHEMA + '.requests', 'INSERT')]
                    keys = [text_sha(json.dumps(v)) for v in
                            ([self.fixture['workspace']], [self.fixture['workspace'], after['revision']],
                             [self.fixture['workspace'], key])]
                    need(len(writes) == 3 and [(w['table'], w['operation']) for w in writes] == wanted
                         and [w['key_sha'] for w in writes] == keys and len({w['xid'] for w in writes}) == 1
                         and all(w['actor_sha'] == text_sha(self.fixture['member_id']) for w in writes),
                         'registration_writeset')
        except BaseException as error:
            if primary is None:
                primary = error
            else:
                secondary(primary, 'registration_after', error)
        if primary is not None:
            raise primary  # never infer rollback or retry from a lost commit response
        return result

    def producers_stopped(self, bootstrap_binding):
        """Stop evidence only; MUST NOT be used as the parent's delete gate."""
        return (bootstrap_binding == {k: self.binding[k] for k in
                ('run_id', 'source_commit', 'source_sha256')} and self._producers_stopped)

    def quiesce(self, bootstrap_binding):
        """Parent's destructive Auth-cleanup gate, not merely a producer seal.

        Workspace/subject foreign keys may still reference auth.users after stop.
        Exact-owned dependency absence and the complete measured cleanup suffix
        must also have been independently verified. No parent actions here.
        """
        return self.producers_stopped(bootstrap_binding) and self._parent_cleanup_ready

    def run(self, bootstrap, base):
        need(not self._used, 'consumer_replay')
        self._used = True
        primary = None
        try:
            need(self.g.verify_sources(self.binding, self.sources, self.r) is True, 'source_changed')
            # A probe receipt, flag, or fake provider cannot supply real admission.
            self._step_id = 'admission'
            admissions = self.g.admit(self.binding, profile(), self.sources, mode=self.mode)
            need(type(admissions) is dict and set(admissions) == set(GATES), 'admission_gates_missing')
            for name in GATES:
                required = {'complete_budget': True} if name == 'internal_sql_budget' else {}
                if name == 'auth_cleanup':
                    required = {'unconditional_parent_cleanup_guard': True,
                                'guard_failure_paths_verified': True}
                self._proof(name, admissions[name], **required)
            diagnostic = bootstrap.diagnostics()
            need(diagnostic['binding'] == {k: self.binding[k] for k in
                 ('run_id', 'source_commit', 'source_sha256')} and diagnostic['bootstrap_complete'] is True
                 and diagnostic['closed'] is False, 'bootstrap_lifetime')
            self._ctx = bootstrap.context(base, verify_route=self.verify_route)
            self._exported = True
            need(isinstance(self._ctx['auth'], self.r['LocalAuth'])
                 and all(self._ctx[k] is base[k] for k in ('auth', 'admin'))
                 and self._ctx['dsn'] == base['dsn'], 'context_handles')
            actors = {r: self._ctx['claims'][r]['sub'] for r in ROLES}
            need(len(set(actors.values())) == 4 and actors['b'] == self.fixture['member_id'], 'actor_binding')
            self.r['validate_context'](self._ctx, {'actors': actors,
                'fixture_expires_at': self.fixture['expires_at']}, self.clock())
            self._sessions = {c['session_id'] for c in self._ctx['claims'].values()}
            need(self.g.identity(self._ctx, self.binding) is True, 'context_identity_unproven')
            self.store = self.r['RegistrationStore'](self._ctx['dsn'], self._ctx['auth'],
                {self.fixture['workspace']: actors['b']}, enabled=True, journey=False,
                observer=self._observe, lifecycle_observer=self.g.native_lifecycle_observer)
            self.app = self.r['Application'](self.store, [self.fixture['workspace']],
                                            enabled=True, release_slice='registration12')

            def fixture_check():
                state = self.r['domain']('registration_initial', scenario='no_trainer')
                need(json.loads(self.fixture['state_text']) == state, 'original_fixture')
                sample = self._sample(self._key('register'))
                need(sample == {'state_sha': self.fixture['state_sha'], 'version': 0,
                     'revisions': 1, 'requests': 0, 'writes': []}, 'fixture_not_pristine')
                return state
            original = self._step('fixture', fixture_check)

            def start():
                url = self.open_http(self.app)
                need(type(url) is str and re.fullmatch(r'http://127\.0\.0\.1:[1-9][0-9]{0,4}', url)
                     and int(url.rsplit(':', 1)[1]) <= 65535, 'application_loopback')
                self.client = self.r['Client'](url)
            self._step('http_start', start)
            self._step('login_b', self._login)
            view = self._step('read_original', lambda: self._view(original))
            # Existing request helper, frozen domain transition, no new product rules.
            def register():
                request = {'action': 'register12', 'data': self.r['data_for']('draft', view)}
                after = self.r['domain']('registration_transition', state=original, request=request)
                self._write(request=request, expected=original, after=after, key=self._key('register'))
                return request, after
            request, registered = self._step('register', register)
            self._step('read_registered', lambda: self._view(registered))
            self._step('logout_b', self._logout)
            def logged_out():
                # Existing Client has cleared its cookie. This is a logged-out
                # read check, NOT a replay of a separately captured old cookie.
                need(self.client.call('today') == (403, {'code': 'login_required'}), 'logged_out_read_allowed')
            self._step('logged_out_denial', logged_out)
            self._step('relogin_b', self._login)
            view = self._step('read_relogin', lambda: self._view(registered))
            self._step('same_id_replay', lambda: self._write(request=request, expected=registered,
                after=registered, key=self._key('register'), replay=True))
            self._step('read_replay', lambda: self._view(registered))
            for role in ('trainer', 'outsider'):
                def deny(role=role):
                    other = self.r['Client'](self.client.url)
                    need(other.call('login', self._ctx['accounts'][role]) ==
                         (403, {'code': 'workspace_denied'}), 'other_login_not_denied')
                    return self._write(request=request, expected=registered, after=registered,
                        key=self._key(role + '_denial'), token=self._ctx['tokens'][role])
                self._step(role + '_denial', deny)
            def rollback():
                correction = {'action': 'register12', 'data': self.r['data_for']('corrected_draft', view)}
                self._write(request=correction, expected=registered, after=registered,
                            key=self._key('rollback'), fault='after_receipt')
            self._step('rollback_after_receipt', rollback)
            self._step('read_rollback', lambda: self._view(registered))
            self._step('logout_final', self._logout)
        except BaseException as error:
            primary = error
            self._safe_delete = False
        finally:
            if self._exported:
                # Stop is deliberately independent of failed/expired action gates.
                # The provider must close partial HTTP starts and all owned native
                # handles, even if it cannot prove the resulting absence.
                self._step_id = 'quiesce'
                try:
                    self._proof('quiesce', self.g.stop_producers(), producer_stopped=True,
                                server_terminal=True, unknown_dispatches=0)
                    self._producers_stopped = True
                    self.completed.append('quiesce')
                except BaseException as error:
                    self._safe_delete = False
                    if primary is None:
                        primary = error
                    else:
                        secondary(primary, 'quiesce', error)
                if self._producers_stopped and self._safe_delete:
                    try:
                        def cleanup():
                            scope = {'run_id': self.binding['run_id'],
                                'workspace': self.fixture['workspace'],
                                'actors': {role: self._ctx['claims'][role]['sub'] for role in ROLES}}
                            return self._proof('cleanup_workspace', self.g.cleanup_workspace(
                                self._ctx, self.fixture['workspace'], allow_fixture_delete=True),
                                owned_workspaces_absent=True, owned_subjects_absent=True,
                                auth_fk_dependencies_absent=True, dependency_scope_sha256=sha(scope),
                                writeset_verified=True, after_verified=True, audit_preserved=True)
                        self._step('cleanup_workspace', cleanup, closing=True)
                        # Only after Auth/IO/WAL/terminal AFTER checks also pass.
                        self._parent_cleanup_ready = True
                    except BaseException as error:
                        # Actual app stop remains recorded independently. Cleanup
                        # may have opened a native handle or retained FK rows, so
                        # its failure must never allow destructive parent cleanup.
                        self._parent_cleanup_ready = False
                        if primary is None:
                            primary = error
                        else:
                            secondary(primary, 'cleanup_workspace', error)
            self._ctx = self._token = self.client = None
            if self.app is not None and self._producers_stopped:
                with self.app.lock:
                    self.app.sessions.clear()  # only this stopped application's cookie cache
        if primary is not None:
            raise primary
        return {'status': 'OFFLINE_DI_ONLY' if self.mode == 'offline_di' else 'OBSERVATIONS_ONLY',
                'READY': False, 'admission': False, 'pg_rls_proven_here': False,
                'profile': profile()['id'], 'completed': list(self.completed),
                'bootstrap_cleanup_owned_by_parent': True}
