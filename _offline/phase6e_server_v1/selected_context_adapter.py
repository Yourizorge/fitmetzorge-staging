"""Strict offline assembly for an already admitted selected disposable context.

No bootstrap, network, token verification request, executor or generated PASS.
JWT parsing below checks consistency only, NOT signature or session liveness.
OriginalReplay checks bytes; separately supplied original semantic verifiers
must prove the named gates. None is supplied or inferred by this module.
"""
import base64
import copy
import datetime
import hashlib
import inspect
import json
import math
from pathlib import Path
import re
import time
import sys
import types
import uuid
from dataclasses import asdict

import selected_integration_runner as R
from selected_integration_backend import GATE_METHODS, LocalBackend
from protocol import Session

ROLES = frozenset(('a', 'b', 'trainer', 'outsider'))
CAP = 2349
METHODS = frozenset(GATE_METHODS) - {'verify_original'}
CLEANUP = frozenset(('abort', 'closeout', 'stop_producers', 'finalize_owned_auth'))
OBSERVER_NAMES = frozenset(('native_sql_observer', 'native_lifecycle_observer'))
AFTER = frozenset(('io_before', 'io_after', 'auth_after', 'protocol_terminal'))
# Actual positional/keyword call forms in LocalBackend, checked without calls.
CALLS = {'attach_budget': (2, {}), 'auth_before': (1, {}), 'auth_after': (2, {}),
         'identity': (2, {}), 'io_before': (0, {}), 'io_after': (1, {}),
         'security': (3, {}), 'browser_preflight': (2, {}), 'browser_receipt': (1, {}),
         'stop_producers': (0, {}), 'finalize_owned_auth': (2, {}),
         'closeout': (3, {}), 'abort': (3, {'allow_fixture_delete': False}),
         'database_now': (0, {}), 'protocol_terminal': (1, {})}


class AssemblyBlocked(R.Stop):
    """Fixed codes only. No credential, provider exception text or context repr."""


def need(condition, code):
    if not condition: raise AssemblyBlocked(code)


def uid(value):
    try: return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError): return False


def _object(pairs):
    value = {}
    for k, v in pairs:
        need(k not in value, 'context_token_duplicate_key')
        value[k] = v
    return value


def _token(token):
    need(type(token) is str and 0 < len(token) <= 16384, 'context_token_shape')
    parts = token.split('.')
    need(len(parts) == 3 and all(re.fullmatch('[A-Za-z0-9_-]+', p) for p in parts), 'context_token_shape')
    try:
        decode = lambda p: json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)),
                                      object_pairs_hook=_object)
        header, payload = decode(parts[0]), decode(parts[1])
    except AssemblyBlocked: raise
    except (ValueError, TypeError, UnicodeError): raise AssemblyBlocked('context_token_encoding') from None
    need(type(header) is dict and header.get('alg') in ('HS256', 'RS256', 'ES256') and
         type(payload) is dict, 'context_token_shape')
    return payload


def validate_context(ctx, admission, now):
    """Pure checks; accepts no owner/fifth identity and never silently projects."""
    from store import LocalAuth, Store
    required = {'dsn', 'auth', 'admin', 'claims', 'tokens', 'accounts', 'playwright'}
    optional = {'image', 'digests', 'auth_request_registry', 'suspend_admin'}
    need(type(ctx) is dict and required <= set(ctx) <= required | optional, 'context_shape')
    need(type(ctx['dsn']) is str and 0 < len(ctx['dsn']) <= 16384, 'context_dsn')
    need(type(ctx['admin']) is Session and isinstance(ctx['auth'], LocalAuth), 'context_handles')
    need(ctx['auth'].url in ('http://127.0.0.1:59999', 'http://127.0.0.1:54321/auth/v1'), 'context_auth_route')
    # Existing constructor only parses settings/checks CA; never calls connect.
    # Reuse its exact localhost/hostaddr/verify-full rules, including environment.
    try: Store(ctx['dsn'], ctx['auth'], enabled=True)
    except Exception: raise AssemblyBlocked('context_dsn_boundary') from None
    need('suspend_admin' not in ctx or callable(ctx['suspend_admin']), 'context_suspend')
    need(type(now) in (float, int) and math.isfinite(now), 'context_clock')
    for name in ('claims', 'tokens', 'accounts'):
        need(type(ctx[name]) is dict and set(ctx[name]) == ROLES, 'context_identity_set')
    actors = {}; sessions = []; emails = []; tokens = []
    for role in sorted(ROLES):
        claim = ctx['claims'][role]; account = ctx['accounts'][role]
        need(type(claim) is dict and set(claim) == {'sub', 'session_id'} and
             uid(claim['sub']) and uid(claim['session_id']), 'context_claims')
        need(type(account) is dict and set(account) == {'email', 'password'} and
             type(account['email']) is str and re.fullmatch('fmz-[a-f0-9]+@example.invalid', account['email']) and
             type(account['password']) is str and 0 < len(account['password']) <= 4096, 'context_account')
        payload = _token(ctx['tokens'][role])
        need(payload.get('sub') == claim['sub'] and payload.get('session_id') == claim['session_id'] and
             payload.get('role') == 'authenticated', 'context_token_binding')
        need(type(payload.get('exp')) is int and payload['exp'] > now, 'context_session_expired')
        need('nbf' not in payload or type(payload['nbf']) is int and payload['nbf'] <= now, 'context_token_not_yet_valid')
        actors[role] = claim['sub']; sessions.append(claim['session_id'])
        emails.append(account['email']); tokens.append(ctx['tokens'][role])
    need(all(len(set(values)) == 4 for values in (actors.values(), sessions, emails, tokens)), 'context_identity_duplicate')
    need(admission.get('actors') == actors, 'context_actor_binding')
    try:
        expiry = datetime.datetime.fromisoformat(admission['fixture_expires_at'].replace('Z', '+00:00'))
        valid = expiry.tzinfo is not None and expiry.timestamp() > now
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError): valid = False
    need(valid, 'context_fixture_expired')


def validate_dependency(ctx, admission):
    """Explicit approved require() entry, not package-name/ambient resolution.

    The browser_preflight provider must still verify transitive package/runtime
    bytes and costs. This checks only the exact existing local entry file.
    """
    deps = admission.get('local_dependencies')
    need(type(deps) is dict and set(deps) == {'playwright'}, 'context_dependencies')
    entry = deps['playwright']
    need(type(entry) is dict and set(entry) == {'path', 'sha256'} and
         type(entry['path']) is str and ctx['playwright'] == entry['path'] and
         type(entry['sha256']) is str and re.fullmatch('[a-f0-9]{64}', entry['sha256']),
         'context_dependency_binding')
    path = Path(entry['path'])
    need(path.is_absolute() and path.is_file() and path.suffix in ('.js', '.cjs') and
         all(not p.is_symlink() and not getattr(p, 'is_junction', lambda: False)()
             for p in (path, *path.parents)), 'context_dependency_path')
    need(hashlib.sha256(path.read_bytes()).hexdigest() == entry['sha256'], 'context_dependency_changed')
    need(admission['gates']['execution_authorization'].get('local_dependencies_sha256') == R.sha(deps),
         'context_dependency_authorization')


def authorization_hash(admission):
    return R.sha({k: admission.get(k) for k in ('kind', 'run_id', 'source_commit', 'source_sha256',
        'register_sha256', 'budget', 'full_day21', 'fixture_expires_at', 'actors')})


def validate_admission(admission, sources):
    need(type(admission) is dict and admission.get('kind') == 'LOCAL_SELECTED_DISPOSABLE' and
         admission.get('full_day21') is False, 'assembly_scope')
    need(uid(admission.get('run_id')) and type(admission.get('source_commit')) is str and
         re.fullmatch('[0-9a-f]{40}', admission['source_commit']), 'assembly_identity')
    need(type(sources) is dict and bool(sources) and admission.get('source_sha256') == R.sha(sources), 'assembly_source_binding')
    need(admission.get('register_sha256') == R.sha([asdict(s) for s in R.steps()]), 'assembly_register_binding')
    need(type(admission.get('budget')) is dict, 'assembly_budget_missing')
    try: R.Budget(admission['budget'])
    except (R.Stop, KeyError, TypeError, ValueError): raise AssemblyBlocked('assembly_budget_unbounded') from None
    need(admission['budget']['total'] <= CAP, 'assembly_cap')
    need(type(admission.get('gates')) is dict and set(admission['gates']) == set(R.REQUIRED_GATES), 'assembly_gate_set')
    for name, receipt in admission['gates'].items():
        need(type(receipt) is dict and receipt.get('run_id') == admission['run_id'] and
             receipt.get('source_sha256') == admission['source_sha256'] and receipt.get('status') == 'PASS', 'assembly_gate_binding')
        need(type(receipt.get('reference_sha256')) is str and re.fullmatch('[0-9a-f]{64}', receipt['reference_sha256']), 'assembly_original_reference')
        if name == 'execution_authorization':
            need(receipt.get('authorization_sha256') == authorization_hash(admission), 'assembly_authorization_binding')


class Assembly:
    """One fixed provider map. No method is inferred from Mock or __getattr__."""
    __slots__ = ('_ctx', '_admission', '_sources', '_methods', '_semantics', '_originals',
                 '_declared', '_root', '_clock', '_verified', '_failed', '_observers', '_armed',
                 '_secondary', '_remaining', '_backend', '_step')

    def __init__(self, ctx, admission, sources, *, root, binding, methods, semantic_verifiers,
                 originals, declarations, observers=None, clock=time.time):
        # Reject unknown budget and malformed identities before invoking ANY provider.
        validate_admission(admission, sources)
        validate_context(ctx, admission, clock())
        validate_dependency(ctx, admission)
        need(type(methods) is dict and set(methods) == METHODS and all(callable(f) for f in methods.values()), 'assembly_methods')
        need(type(semantic_verifiers) is dict and set(semantic_verifiers) == set(R.REQUIRED_GATES) and
             all(callable(f) for f in semantic_verifiers.values()), 'assembly_semantic_verifiers')
        observers = {} if observers is None else observers
        need(type(observers) is dict and set(observers) <= OBSERVER_NAMES and
             all(callable(f) for f in observers.values()), 'assembly_observers')
        for name, function in methods.items():
            count, keywords = CALLS[name]
            try: inspect.signature(function).bind(*([None] * count), **keywords)
            except (TypeError, ValueError): raise AssemblyBlocked('assembly_method_signature') from None
        for function in (*semantic_verifiers.values(), *observers.values()):
            try: inspect.signature(function).bind(None)
            except (TypeError, ValueError): raise AssemblyBlocked('assembly_method_signature') from None
        expected = {k: admission[k] for k in ('run_id', 'source_commit', 'source_sha256', 'register_sha256')}
        expected['authorization_sha256'] = authorization_hash(admission)
        need(binding == expected, 'assembly_provider_binding')
        from selected_security_witness import OriginalReplay
        need(type(originals) is OriginalReplay and originals.binding == {
            'run_id': admission['run_id'], 'source_sha256': admission['source_sha256'],
            'environment': 'local_synthetic'}, 'assembly_original_reader_binding')
        self._root = Path(root).resolve(strict=True)
        self._admission = copy.deepcopy(admission); self._sources = dict(sources)
        self._methods = dict(methods); self._semantics = dict(semantic_verifiers)
        self._originals = originals; self._declared = copy.deepcopy(declarations)
        self._observers = dict(observers); self._clock = clock; self._verified = set(); self._failed = None
        self._armed = False
        self._secondary = []; self._remaining = None; self._backend = None; self._step = None
        # Keep handles, copy mutable credential maps. Nothing serializes this object.
        self._ctx = {k: copy.deepcopy(v) if k in ('claims', 'tokens', 'accounts') else v for k, v in ctx.items()}
        self._check_sources()

    def __repr__(self): return '<SelectedContextAssembly credentials=REDACTED execution=NOT_GRANTED>'

    def diagnostics(self):
        return {'status': 'ASSEMBLED_NOT_EXECUTED', 'READY': False, 'execution_allowed': False,
                'verified_gate_names': sorted(self._verified), 'failed_method': self._failed,
                'secondary_methods': list(self._secondary),
                'selected_steps': len(R.steps()), 'cap': CAP, 'signature_or_live_session_verified_here': False}

    def _check_sources(self):
        own = Path(__file__).resolve()
        need(own.is_relative_to(self._root), 'assembly_source_root')
        own_key = own.relative_to(self._root).as_posix()
        need(self._sources.get(own_key) == hashlib.sha256(own.read_bytes()).hexdigest(), 'assembly_adapter_source')
        functions = {**{'method.' + n: f for n, f in self._methods.items()},
                     **{'gate.' + n: f for n, f in self._semantics.items()},
                     **{'observer.' + n: f for n, f in self._observers.items()},
                     'original.verify': self._originals.verify_original}
        need(type(self._declared) is dict and set(self._declared) == set(functions), 'assembly_provider_inventory')
        compiled = {}
        for name, function in functions.items():
            path = self._declared[name]
            need(type(path) is str and path in self._sources and '\\' not in path, 'assembly_provider_source')
            file = (self._root / path).resolve()
            need(file.is_relative_to(self._root) and not Path(path).is_absolute(), 'assembly_provider_source')
            code = function.__func__ if inspect.ismethod(function) else function
            need(inspect.isfunction(code) and Path(code.__code__.co_filename).resolve() == file, 'assembly_provider_origin')
            raw = file.read_bytes()
            need(hashlib.sha256(raw).hexdigest() == self._sources[path], 'assembly_provider_changed')
            # Compile reviewed bytes without exec/import; compare the actual
            # loaded function, not merely its forgeable filename/current disk.
            key = (path, code.__code__.co_filename)
            if key not in compiled:
                try:
                    tree = compile(raw, code.__code__.co_filename, 'exec',
                                   dont_inherit=True, optimize=sys.flags.optimize)
                except (SyntaxError, ValueError): raise AssemblyBlocked('assembly_provider_compile') from None
                stack = [tree]; found = []
                while stack:
                    node = stack.pop(); found.append(node)
                    stack.extend(v for v in node.co_consts if isinstance(v, types.CodeType))
                compiled[key] = found
            candidates = [c for c in compiled[key] if c.co_qualname == code.__code__.co_qualname and
                          c.co_firstlineno == code.__code__.co_firstlineno]
            # CodeType equality compares instructions/constants/names/closures;
            # marshal byte strings also encode incidental string interning and
            # can differ for otherwise identical imported/compiled code.
            need(len(candidates) == 1 and candidates[0] == code.__code__,
                 'assembly_provider_loaded_code')

    def backend(self):
        """Construct only. Existing LocalBackend constructor has no side effects."""
        need(self._backend is None, 'assembly_backend_already_created')
        self._backend = LocalBackend(self._ctx, self)
        return self._backend

    def _record_failure(self, name):
        if self._failed is None: self._failed = name
        else: self._secondary.append(name)

    def _validate_next_action(self):
        # LocalBackend replaces a relogin token only AFTER LocalAuth.verify and
        # its independent Store read. Use those actual tokens, not stale copies.
        ctx = dict(self._ctx)
        tokens = getattr(self._backend, 'tokens', ctx['tokens'])
        need(type(tokens) is dict and set(tokens) == ROLES, 'context_identity_set')
        claims = copy.deepcopy(ctx['claims'])
        for role, value in tokens.items():
            if value != ctx['tokens'][role]:
                payload = _token(value)
                need(payload.get('sub') == claims[role]['sub'] and uid(payload.get('session_id')),
                     'context_token_binding')
                claims[role]['session_id'] = payload['session_id']
        ctx['tokens'] = tokens; ctx['claims'] = claims
        validate_context(ctx, self._admission, self._clock())

    def verify_original(self, name, receipt):
        need(self._failed is None, 'assembly_failed')
        need(name in R.REQUIRED_GATES and receipt == self._admission['gates'][name], 'assembly_gate_changed')
        self._check_sources()
        try:
            need(self._originals.verify_original(receipt) is True, 'assembly_original_unverified')
            # Original byte equality is NOT semantic producer authority.
            need(self._semantics[name](copy.deepcopy(receipt)) is True, 'assembly_semantic_unverified')
        except BaseException:
            self._record_failure('verify_original'); self._verified.discard(name); raise
        self._verified.add(name)
        if self._verified == set(R.REQUIRED_GATES): self._armed = True
        return True

    def _call(self, name, *args, **kwargs):
        need(self._armed, 'assembly_not_admitted')
        after = self._remaining is not None and name in AFTER
        if name in AFTER - {'io_before'}:
            need(after, 'assembly_measurement_not_started')
        if after:
            need(name in self._remaining, 'assembly_measurement_already_attempted')
            self._remaining.remove(name)  # attempted, never refunded on failure
            if name == 'auth_after': need(args and args[0] == self._step, 'assembly_measurement_step')
        elif name not in CLEANUP:
            need(self._failed is None and self._verified == set(R.REQUIRED_GATES), 'assembly_not_admitted')
        # Cleanup remains callable after failure/expiry; its provider must enforce
        # exact ownership and the pre-admitted reserve. Never create a new grant.
        try:
            if name not in CLEANUP:
                self._check_sources()
                if not after:
                    validate_dependency(self._ctx, self._admission)
                    if name == 'auth_before':
                        need(self._remaining is None, 'assembly_measurement_pending')
                        need(args and args[0] in {s.id for s in R.steps()}, 'assembly_step')
                        self._validate_next_action()
                        self._step = args[0]
                        self._remaining = set(AFTER)
                    elif name == 'io_before': self._validate_next_action()
            result = self._methods[name](*args, **kwargs)
            if after and not self._remaining: self._remaining = None; self._step = None
            return result
        except BaseException:
            self._record_failure(name)
            raise  # Existing runner/backend preserve primary identity and closed metadata.

    def attach_budget(self, meter, ctx):
        need(ctx is self._ctx and meter.grant == self._admission['budget'], 'assembly_attach_binding')
        validate_context(ctx, self._admission, self._clock())
        return self._call('attach_budget', meter, ctx)

    def auth_before(self, *a, **k): return self._call('auth_before', *a, **k)
    def auth_after(self, *a, **k): return self._call('auth_after', *a, **k)
    def identity(self, *a, **k): return self._call('identity', *a, **k)
    def io_before(self, *a, **k): return self._call('io_before', *a, **k)
    def io_after(self, *a, **k): return self._call('io_after', *a, **k)
    def security(self, *a, **k): return self._call('security', *a, **k)
    def browser_preflight(self, *a, **k): return self._call('browser_preflight', *a, **k)
    def browser_receipt(self, *a, **k): return self._call('browser_receipt', *a, **k)
    def stop_producers(self, *a, **k): return self._call('stop_producers', *a, **k)
    def finalize_owned_auth(self, *a, **k): return self._call('finalize_owned_auth', *a, **k)
    def closeout(self, *a, **k): return self._call('closeout', *a, **k)
    def abort(self, *a, **k): return self._call('abort', *a, **k)
    def database_now(self, *a, **k): return self._call('database_now', *a, **k)
    def protocol_terminal(self, *a, **k): return self._call('protocol_terminal', *a, **k)

    def __getattr__(self, name):
        if name in OBSERVER_NAMES and name in self._observers: return self._observers[name]
        raise AttributeError(name)
