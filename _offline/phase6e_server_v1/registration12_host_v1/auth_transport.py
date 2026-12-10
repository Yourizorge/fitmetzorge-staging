"""Count the existing LocalAuth transport without changing its safety policy.

Explicit injected base class, no credential discovery or call on import. The
base class is source-bound separately by the operator. This wrapper provides
request accounting only, not authentic-session, SQL or endpoint-route evidence.
"""
import copy
import re
import threading
import time
import uuid


class AuthBlocked(RuntimeError):
    pass


def observed_auth_type(base):
    class ObservedAuth(base):
        def __init__(self, url, *, run_id, source_sha256, phases, record):
            super().__init__(url)  # Keep the existing exact loopback allowlist.
            if (type(run_id) is not str or str(uuid.UUID(run_id)) != run_id or
                    type(source_sha256) is not str or not re.fullmatch('[a-f0-9]{64}', source_sha256) or
                    type(phases) is not dict or not phases or not callable(record)):
                raise AuthBlocked('auth_observer_configuration')
            for name, ops in phases.items():
                if (type(name) is not str or not re.fullmatch('[a-z_]{1,48}', name) or
                        type(ops) not in (tuple, list) or
                        any(op not in ('token', 'user', 'logout') for op in ops)):
                    raise AuthBlocked('auth_phase_configuration')
            if sum(map(len, phases.values())) > 64:
                raise AuthBlocked('auth_budget_configuration')
            self._binding = {'run_id': run_id, 'source_sha256': source_sha256}
            self._phases = copy.deepcopy(phases)
            self._record = record
            self._lock = threading.Lock()
            self._phase = None
            self._visited = set()
            self._used = self._ordinal = 0
            self._inflight = self._failed = False
            self._events = []

        def __repr__(self):
            return '<ObservedLocalAuth credentials=REDACTED no-execution-admission>'

        def enter(self, phase):
            with self._lock:
                if (self._inflight or self._failed or phase not in self._phases or
                        phase in self._visited or
                        (self._phase is not None and self._used != len(self._phases[self._phase]))):
                    raise AuthBlocked('auth_phase_boundary')
                self._phase = phase
                self._visited.add(phase)
                self._used = 0

        def _event(self, event):
            # Persist precharge before dispatch. No payload, token, identity,
            # response body, exception message or URL is included.
            self._record(copy.deepcopy(event))
            self._events.append(copy.deepcopy(event))

        def snapshot(self):
            with self._lock:
                return {'binding': copy.deepcopy(self._binding), 'charged': self._ordinal,
                        'failed': self._failed, 'inflight': self._inflight,
                        'events': copy.deepcopy(self._events)}

        def call(self, path, token=None, data=None, method=None):
            operation = None
            if path == '/token?grant_type=password' and method in (None, 'POST'):
                if type(data) is dict and set(data) == {'email', 'password'} and token is None:
                    operation = 'token'
            elif path == '/user' and method in (None, 'GET') and data is None and type(token) is str and token:
                operation = 'user'
            elif path == '/logout?scope=local' and method == 'POST' and data == {} and type(token) is str and token:
                operation = 'logout'
            with self._lock:
                if (self._failed or self._inflight or operation is None or self._phase is None or
                        self._used >= len(self._phases[self._phase]) or
                        self._phases[self._phase][self._used] != operation):
                    self._failed = True
                    raise AuthBlocked('auth_dispatch_boundary')
                self._used += 1
                self._ordinal += 1
                self._inflight = True
                event = {**self._binding, 'phase': self._phase, 'ordinal': self._ordinal,
                         'operation': operation, 'stage': 'before', 'outcome': 'UNCONFIRMED'}
            start = time.monotonic()
            primary = None
            dispatched = False
            try:
                self._event(event)
                dispatched = True
                return super().call(path, token, data, method)
            except BaseException as error:
                primary = error
                with self._lock:
                    self._failed = True
                raise
            finally:
                terminal = {**event, 'stage': 'after',
                            'outcome': 'RETURNED' if primary is None else
                                       'UNCONFIRMED' if dispatched else 'NOT_DISPATCHED',
                            'duration_ms': round((time.monotonic() - start) * 1000)}
                try:
                    self._event(terminal)
                except BaseException:
                    with self._lock:
                        self._failed = True
                    if primary is None:
                        raise AuthBlocked('auth_after_record_failed') from None
                    BaseException.__getattribute__(primary, '__dict__')['_auth_observer_secondary'] = 'after_record_failed'
                finally:
                    with self._lock:
                        self._inflight = False

    return ObservedAuth
