"""Four-role Auth producer for an externally admitted disposable stack.

Stdlib + existing metadata/protocol only. No driver, HTTP client, stack launcher,
credentials discovery, default transport or execution entry. Never self-admits.
"""
import base64
import contextlib
import copy
import hashlib
import json
from pathlib import Path
import re
import secrets
import time
import uuid

import selected_auth_metadata as M
from protocol import _secondary

ROLES = ('a', 'b', 'trainer', 'outsider')
START = ('before_create', 'create', 'login', 'verify', 'live')
CLOSE = ('before_cleanup', 'revoke', 'after_revoke', 'delete', 'after_delete')
SQL = frozenset(('before_create', 'live', 'before_cleanup', 'after_revoke', 'after_delete'))
UNKNOWN = {'internal_auth_sql': None, 'native_connect_close': None, 'route_commands': None,
           'stack_start_stop': None, 'application_auth': None, 'full_wal': None}


class BootstrapBlocked(RuntimeError):
    """Fixed codes only."""


def need(condition, code):
    if not condition: raise BootstrapBlocked(code)


def category(error):
    if isinstance(error, BootstrapBlocked): return 'guard'
    if isinstance(error, (KeyboardInterrupt, SystemExit)): return 'interrupted'
    if isinstance(error, TimeoutError): return 'timeout'
    if isinstance(error, OSError): return 'io'
    return 'external_error'


def sha(value): return M.sha(value)


def register():
    rows = []
    for phase, stages in (('bootstrap', START), ('cleanup', CLOSE)):
        for role in ROLES:
            for stage in stages:
                rows.append({'slot': role + '.' + stage, 'phase': phase, 'role': role,
                    'stage': stage, 'domain': 'sql' if stage in SQL else 'auth_http',
                    # The actual Main reader has BEGIN/SET/SHOW/SELECT/COMMIT and
                    # at most one ROLLBACK after an uncertain COMMIT.
                    'commands_reserved': 6 if stage in SQL else 1,
                    'success_commands': 5 if stage in SQL else 1})
    faults = []
    normal = [r for r in rows if r['phase'] == 'bootstrap']
    cleanup = [r for r in rows if r['phase'] == 'cleanup']
    for index, row in enumerate(normal):
        created = ROLES[:ROLES.index(row['role']) + (row['stage'] != 'before_create')]
        permitted = normal[:index + 1] + [r for r in cleanup if r['role'] in created]
        faults.append({'stop': row['slot'], 'permitted_slots': [r['slot'] for r in permitted],
            'auth_http_reserve': sum(r['commands_reserved'] for r in permitted if r['domain'] == 'auth_http'),
            'explicit_sql_reserve': sum(r['commands_reserved'] for r in permitted if r['domain'] == 'sql')})
    for row in cleanup:
        # Other exact-owned roles still close. An uncertain request is never
        # replayed; actual omitted slots remain visible rather than refunded.
        faults.append({'stop': row['slot'], 'permitted_slots': [r['slot'] for r in rows],
                       'auth_http_reserve': 20, 'explicit_sql_reserve': 120})
    return {'schema': 'selected-four-role-bootstrap-v1', 'rows': rows, 'failure_prefixes': faults,
        'failure_bounds': 'conservative permitted-slot envelopes, not minimal costs or observations',
        'normal': {'auth_http': 12, 'explicit_sql_success': 40, 'explicit_sql_reserve': 48},
        'cleanup': {'auth_http': 8, 'explicit_sql_success': 60, 'explicit_sql_reserve': 72},
        'unknown': dict(UNKNOWN), 'hosted_cap': 2349, 'complete_budget': False,
        'source_hashes': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in
            (Path(__file__), Path(M.__file__), Path(__file__).with_name('protocol.py'))}}


def _unique(pairs):
    obj = {}
    for k, v in pairs:
        need(k not in obj, 'token_duplicate_key'); obj[k] = v
    return obj


def claims(token, now):
    need(type(token) is str and 0 < len(token) <= 16384, 'token_shape')
    parts = token.split('.')
    need(len(parts) == 3 and all(re.fullmatch('[A-Za-z0-9_-]+', p) for p in parts), 'token_shape')
    try:
        payload = json.loads(base64.urlsafe_b64decode(parts[1] + '=' * (-len(parts[1]) % 4)),
                             object_pairs_hook=_unique)
    except BootstrapBlocked: raise
    except (ValueError, TypeError, UnicodeError): raise BootstrapBlocked('token_decode') from None
    need(type(payload) is dict and M.uid(payload.get('sub')) and M.uid(payload.get('session_id')) and
         payload.get('role') == 'authenticated', 'token_claims')
    need(type(payload.get('exp')) is int and payload['exp'] > now, 'token_expired')
    return {'sub': payload['sub'], 'session_id': payload['session_id']}


class Bootstrap:
    """One start and one cleanup. Transport/evidence are actual caller producers.

    transport(method,path,token=...,data=...) performs ONE bounded request.
    evidence(stage,registry=...,role=...,actor=...,session=...) returns the exact
    selected_auth_metadata.read result. meter.before(slot,domain) reserves the
    register's complete row before entry; no refund on uncertain outcomes.
    save(name,closed_metadata) must persist original metadata, never credentials.
    authorize(binding,register) verifies external original permission, not a flag
    manufactured here. Its source/run/stack/route/deadline proof remains required.
    """
    def __init__(self, binding, *, transport, evidence, meter, save, authorize,
                 service_token, accounts=None, clock=time.time):
        need(type(binding) is dict and set(binding) == {'run_id', 'source_commit', 'source_sha256'} and
             M.uid(binding['run_id']) and type(binding['source_commit']) is str and
             re.fullmatch('[a-f0-9]{40}', binding['source_commit']) and
             type(binding['source_sha256']) is str and re.fullmatch('[a-f0-9]{64}', binding['source_sha256']),
             'bootstrap_binding')
        need(all(callable(f) for f in (transport, evidence, save, authorize, clock)) and
             callable(getattr(meter, 'before', None)), 'bootstrap_providers')
        need(type(service_token) is str and 0 < len(service_token) <= 16384, 'bootstrap_private_credential')
        accounts = ({r: {'email': 'fmz-' + uuid.uuid4().hex + '@example.invalid',
                         'password': secrets.token_urlsafe(32)} for r in ROLES}
                    if accounts is None else copy.deepcopy(accounts))
        need(type(accounts) is dict and set(accounts) == set(ROLES), 'bootstrap_roles')
        need(all(type(v) is dict and set(v) == {'email', 'password'} and
                 type(v['password']) is str and 0 < len(v['password']) <= 4096 for v in accounts.values()),
             'bootstrap_accounts')
        self._registry = {r: v['email'] for r, v in accounts.items()}
        for role in ROLES: M.binding(self._registry, role)
        self._binding = dict(binding); self._transport = transport; self._evidence = evidence
        self._meter = meter; self._save = save; self._authorize = authorize; self._clock = clock
        self._service = service_token; self._plan = register()
        self._owners = {r: {'account': accounts[r], 'actor': None, 'token': None, 'claim': None,
                            'create_attempted': False, 'uncertain': False, 'absent': False,
                            'logout_sessions_absent': False} for r in ROLES}
        self._events = {}; self._errors = []; self._primary = None
        self._started = False; self._ready = False; self._closed = False; self._reserved = False
        self._exported_context = False

    def __repr__(self): return '<SelectedAuthBootstrap credentials=REDACTED no_self_admission>'

    def _error(self, phase, error):
        if self._primary is None: self._primary = error
        elif error is not self._primary: _secondary(self._primary, phase.replace('.', '_'), error)
        self._errors.append({'phase': phase, 'category': category(error)})

    def diagnostics(self):
        return {'schema': 'selected-four-role-bootstrap-result-v1', 'binding': dict(self._binding),
            'status': 'INCOMPLETE' if self._errors else 'OBSERVATIONS_ONLY',
            'READY': False, 'bootstrap_complete': self._ready, 'closed': self._closed,
            'roles': {r: {'email_sha256': hashlib.sha256(o['account']['email'].encode()).hexdigest(),
                'actor_sha256': hashlib.sha256(o['actor'].encode()).hexdigest() if o['actor'] else None,
                'create_attempted': o['create_attempted'], 'subject_confirmed': o['actor'] is not None,
                'session_verified': o['claim'] is not None, 'outcome_unknown': o['uncertain'],
                'logout_sessions_absent': o['logout_sessions_absent'], 'after_delete_absent': o['absent']}
                for r, o in self._owners.items()},
            'events': copy.deepcopy(self._events), 'errors': list(self._errors),
            'unknown': dict(UNKNOWN), 'jwt_revocation_proven': False,
            'all_auth_objects_absent': False, 'remaining_stack_cleanup_owned_by_parent': True}

    def _persist(self, name, value, *, cleanup=False):
        try: self._save(name, copy.deepcopy(value))
        except BaseException as error:
            self._error('receipt_write', error)
            if not cleanup: raise

    def _invoke(self, role, stage, operation, *, accept=None, cleanup=False):
        slot = role + '.' + stage; domain = 'sql' if stage in SQL else 'auth_http'
        need(slot not in self._events and (self._reserved or not cleanup), 'operation_replay')
        event = {'domain': domain, 'charged': False, 'dispatch_entered': False,
                 'returned': False, 'outcome': 'not_dispatched'}
        self._events[slot] = event
        try:
            self._meter.before(slot, domain); event['charged'] = True
            self._persist(slot + '-intent', event, cleanup=cleanup)
            event.update(dispatch_entered=True, outcome='unknown')
            value = operation()
            event.update(returned=True, outcome='returned_unvalidated')
            if accept is not None: accept(value)
            if domain == 'sql':
                # Validated closed original reader metadata, never raw rows/SQL
                # parameters. Parent may additionally persist its own original.
                event['evidence'] = copy.deepcopy(value)
            event['outcome'] = 'confirmed'
            return value
        except BaseException as error:
            if domain == 'auth_http' and event['dispatch_entered'] and not event['returned']:
                self._owners[role]['uncertain'] = True
            if stage == 'create' and event['dispatch_entered'] and self._owners[role]['actor'] is None:
                self._owners[role]['uncertain'] = True
            self._error(slot, error)
            raise
        finally:
            # A failed durable return cannot erase already captured ownership.
            primary = __import__('sys').exception()
            try: self._persist(slot + '-result', event, cleanup=cleanup)
            except BaseException as error:
                if primary is None: raise
                _secondary(primary, 'receipt_write', error)

    def _read(self, role, stage, *, cleanup=False):
        o = self._owners[role]; session = o['claim']['session_id'] if o['claim'] else None
        scope = M.binding(self._registry, role, o['actor'], session)
        def check(value):
            need(type(value) is dict and set(value) == {'binding_sha256', 'metadata',
                'sql_template_sha256', 'scope', 'full_internal_sql', 'full_wal', 'all_writes_proven'},
                'metadata_shape')
            need(value['binding_sha256'] == M.sha(scope) and value['scope'] == 'exact_registered_synthetic_identity'
                 and value['sql_template_sha256'] == hashlib.sha256(M.QUERY.encode()).hexdigest()
                 and value['full_internal_sql'] is None and value['full_wal'] is False
                 and value['all_writes_proven'] is False, 'metadata_binding')
            M.validate(value['metadata'])
        return self._invoke(role, stage, lambda: self._evidence(stage, registry=dict(self._registry),
            role=role, actor=o['actor'], session=session), accept=check, cleanup=cleanup)

    def _http(self, role, stage, method, path, *, token=None, data=None, accept=None, cleanup=False):
        def dispatch():
            if stage == 'create': self._owners[role]['create_attempted'] = True
            return self._transport(method, path, token=token, data=data)
        def checked(value):
            need(type(value) is dict, 'http_response')
            if accept is not None: accept(value)
        return self._invoke(role, stage, dispatch, accept=checked, cleanup=cleanup)

    def start(self):
        need(not self._started and not self._closed, 'bootstrap_replay')
        self._started = True
        try:
            need(register()['source_hashes'] == self._plan['source_hashes'], 'bootstrap_source_changed')
            need(self._authorize(dict(self._binding), copy.deepcopy(self._plan)) is True, 'bootstrap_not_authorized')
            self._persist('bootstrap-reservation', {'binding': self._binding, 'register': self._plan,
                'registry_sha256': sha(self._registry), 'cleanup_reserved_before_create': True})
            self._reserved = True
            for role in ROLES:
                o = self._owners[role]
                M.expected(self._read(role, 'before_create'), 'absent')
                def created(value):
                    need(type(value) is dict and M.uid(value.get('id')) and
                         value.get('email') == o['account']['email'], 'create_identity')
                    need(value['id'] not in {x['actor'] for x in self._owners.values()}, 'duplicate_actor')
                    o['actor'] = value['id']  # before result checkpoint/login
                self._http(role, 'create', 'POST', '/admin/users', token=self._service,
                           data={**o['account'], 'email_confirm': True}, accept=created)
                def issued(value):
                    need(type(value) is dict and type(value.get('access_token')) is str, 'login_response')
                    claim = claims(value['access_token'], self._clock())
                    need(claim['sub'] == o['actor'], 'login_subject')
                    o['token'] = value['access_token']
                self._http(role, 'login', 'POST', '/token?grant_type=password', data=o['account'], accept=issued)
                def verified(value):
                    claim = claims(o['token'], self._clock())
                    need(type(value) is dict and value.get('id') == claim['sub'] == o['actor'], 'verified_subject')
                    need(claim['session_id'] not in {x['claim']['session_id'] for x in self._owners.values()
                                                    if x['claim'] is not None}, 'duplicate_session')
                    o['claim'] = claim
                self._http(role, 'verify', 'GET', '/user', token=o['token'], accept=verified)
                M.expected(self._read(role, 'live'), 'session_live')
            self._ready = True
            self._persist('bootstrap-complete', self.diagnostics())
            return self
        except BaseException as primary:
            self._error('bootstrap', primary)
            self.close(primary=primary)
            raise

    def _cleanup_role(self, role):
        o = self._owners[role]
        if not o['create_attempted']: return
        snapshot = self._read(role, 'before_cleanup', cleanup=True)
        if o['actor'] is None or o['uncertain']:
            # Evidence may show a candidate but cannot turn an unknown create
            # into ownership. No retry, adoption or delete-by-email.
            self._read(role, 'after_delete', cleanup=True)
            return
        row = snapshot['metadata']
        need(row['email_users'] == row['actor_users'] == 1 and row['identity_matches'], 'cleanup_owner')
        usable_token = o['token']
        if usable_token is not None:
            try: claims(usable_token, self._clock())
            except BootstrapBlocked: usable_token = None
        if usable_token is not None:
            try:
                self._http(role, 'revoke', 'POST', '/logout?scope=global',
                           token=usable_token, data={}, cleanup=True)
            except BaseException:
                # Lost logout outcome may still be executing on the server.
                self._read(role, 'after_delete', cleanup=True)
                raise
        revoked = self._read(role, 'after_revoke', cleanup=True)
        row = revoked['metadata']
        need(row['email_users'] == row['actor_users'] == 1 and row['identity_matches'], 'cleanup_owner')
        o['logout_sessions_absent'] = usable_token is not None and row['actor_sessions'] == 0
        if usable_token is not None and row['actor_sessions'] != 0:
            # Still remove the already confirmed exact-owned user if possible,
            # but a failed revocation observation can never become normal PASS.
            self._error(role + '.after_revoke', BootstrapBlocked('revoke_sessions_remain'))
        primary = None
        try:
            self._http(role, 'delete', 'DELETE', '/admin/users/' + o['actor'],
                       token=self._service, cleanup=True)
        except BaseException as error: primary = error
        try:
            after = self._read(role, 'after_delete', cleanup=True)
            M.expected(after, 'deleted'); o['absent'] = True
        except BaseException as error:
            if primary is None: primary = error
            else: _secondary(primary, 'after_delete', error)
        if primary is not None: raise primary

    def close(self, *, primary=None, quiesce=None):
        if self._closed: return self.diagnostics()
        self._closed = True
        if primary is not None: self._error('consumer', primary)
        first = primary
        try:
            if self._exported_context:
                need(callable(quiesce) and quiesce(dict(self._binding)) is True, 'application_not_quiescent')
            if self._reserved:
                for role in ROLES:
                    try: self._cleanup_role(role)
                    except BaseException as error:
                        self._error('cleanup_' + role, error)
                        if first is None: first = error
                        elif error is not first: _secondary(first, 'cleanup_' + role, error)
            self._persist('bootstrap-close', self.diagnostics(), cleanup=True)
        except BaseException as error:
            self._error('cleanup', error)
            if first is None: first = error
            elif error is not first: _secondary(first, 'cleanup', error)
        finally:
            self._service = None
            for o in self._owners.values(): o['token'] = None; o['account']['password'] = None
        if primary is None and (first is not None or self._primary is not None):
            raise first if first is not None else self._primary
        return self.diagnostics()

    @contextlib.contextmanager
    def managed(self, *, quiesce=None):
        primary = None
        try:
            self.start(); yield self
        except BaseException as error:
            primary = error; raise
        finally: self.close(primary=primary, quiesce=quiesce)

    def context(self, base, *, verify_route):
        """Explicit private product bridge; no fake loopback alias/admin token.

        base is exact dsn/admin/auth/playwright. verify_route must independently
        prove this LocalAuth endpoint reaches this admitted stack. Direct owned
        transport is not such proof. No provider or positive result is supplied.
        """
        need(self._ready and not self._closed, 'context_unavailable')
        need(type(base) is dict and set(base) == {'dsn', 'admin', 'auth', 'playwright'}, 'context_base')
        from store import Store, LocalAuth
        from protocol import Session
        need(type(base['admin']) is Session and isinstance(base['auth'], LocalAuth) and
             base['auth'].url in ('http://127.0.0.1:59999', 'http://127.0.0.1:54321/auth/v1'), 'context_route')
        Store(base['dsn'], base['auth'], enabled=True)  # parsing only; no connect
        need(callable(verify_route) and verify_route(dict(self._binding), base['auth']) is True,
             'context_route_unproven')
        self._exported_context = True
        return {**base, 'accounts': {r: dict(o['account']) for r, o in self._owners.items()},
            'tokens': {r: o['token'] for r, o in self._owners.items()},
            'claims': {r: dict(o['claim']) for r, o in self._owners.items()}}
