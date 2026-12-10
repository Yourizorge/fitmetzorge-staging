"""Explicit host wiring for the original registration12 consumer, not admission.

No discovery, network, DB imports or default evidence providers. The parent owns
bootstrap and all database/Auth cleanup. Even a stopped HTTP listener cannot
authorize deleting a workspace, subject or account. Original witnesses remain
mandatory and their proofs are neither manufactured nor promoted here.
"""
import copy
import hashlib
import pathlib
import threading

from auth_budget import limits
from auth_transport import observed_auth_type
from http_lifecycle import OwnedHTTP


class CompositionBlocked(RuntimeError):
    pass


def source_hashes():
    here = pathlib.Path(__file__).resolve().parent
    return {'registration12_host_v1/'+name:hashlib.sha256((here/name).read_bytes()).hexdigest()
            for name in ('composition.py','auth_budget.py','auth_transport.py',
                         'http_lifecycle.py','scoped_sample.py','loopback_binding.py')}


def secondary(primary, phase, error):
    try:
        value = BaseException.__getattribute__(primary, '__dict__')
        value['_host_secondary'] = (*value.get('_host_secondary', ()),
            {'phase': phase, 'class': type(error).__name__})[:8]
    except BaseException:
        pass


class HostComposition:
    """One explicit consumer run. Caller supplies original runtime and receipts.

    Construct before bootstrap context export, then put this exact ``auth``
    object in the parent's base context. No account is created here. The original
    consumer independently checks its entire admission, sources and context.
    ``sampler`` is the separately source-bound ScopedSample provider; it receives
    the current phase explicitly. Its evidence is verified by original witnesses.
    """
    def __init__(self, *, consumer_type, binding, sources, fixture, runtime,
                 witnesses, sampler, verify_route, clock, mode, auth_url,
                 register_http, record_http, record_auth, http_factory=None,
                 timeout=2.0):
        required = ('admit', 'verify_sources', 'verify_original', 'identity',
                    'auth_before', 'auth_after', 'io_before', 'io_after',
                    'protocol_terminal', 'stop_producers', 'cleanup_workspace',
                    'native_sql_observer', 'native_lifecycle_observer')
        if (not isinstance(consumer_type, type) or type(runtime) is not dict or
                not all(callable(getattr(witnesses, name, None)) for name in required) or
                not all(callable(v) for v in (sampler, verify_route, clock,
                                               register_http, record_http, record_auth)) or
                mode not in ('offline_di', 'live')):
            raise CompositionBlocked('composition_configuration')
        self._running = False
        self._used = False
        self._lock = threading.Lock()
        self._phase = None
        self._outcome = None
        self._failure = None
        self._stop_failure = None
        self._binding = copy.deepcopy(binding)
        self._sources = copy.deepcopy(sources)
        if any(sources.get(name)!=value for name,value in source_hashes().items()):
            raise CompositionBlocked('composition_source_binding')
        self._sampler = sampler
        self._witnesses = witnesses
        self._normal = limits()
        self._host = OwnedHTTP(run_id=binding['run_id'], register=register_http,
                               record=record_http, factory=http_factory, timeout=timeout)
        owner = self
        observed = observed_auth_type(runtime['LocalAuth'])

        class BoundAuth(observed):
            def call(self, path, token=None, data=None, method=None):
                if not owner._running:
                    raise CompositionBlocked('auth_outside_consumer_lifetime')
                return super().call(path, token, data, method)

        self.auth = BoundAuth(auth_url, run_id=binding['run_id'],
            source_sha256=binding['source_sha256'], phases=self._normal, record=record_auth)

        class Witnesses:
            # Only these explicit wrappers alter wiring; other original methods
            # are assigned below without modifying the caller's witness object.
            def verify_sources(self, *args):
                if any(owner._sources.get(name)!=value for name,value in source_hashes().items()):
                    return False
                return witnesses.verify_sources(*args)

            def auth_before(self, phase):
                owner._phase = phase
                if phase in owner._normal:
                    owner.auth.enter(phase)
                return witnesses.auth_before(phase)

            def registration_sample(self, workspace, request_id):
                if not owner._running or owner._phase not in owner._normal:
                    raise CompositionBlocked('sample_outside_consumer_phase')
                return sampler(workspace, request_id, step=owner._phase)

            def stop_producers(self):
                # Safety close does not depend on successful witness recording.
                first = result = None
                try:
                    stopped = owner._host.close()
                    if stopped.get('status') != 'STOPPED':
                        raise CompositionBlocked('http_stop_unconfirmed')
                    if owner.consumer.completed == list(owner._normal):
                        snapshot=owner.auth.snapshot()
                        expected=[(phase,op) for phase,ops in owner._normal.items() for op in ops]
                        before=[(e['phase'],e['operation']) for e in snapshot['events'] if e['stage']=='before']
                        after=[(e['phase'],e['operation']) for e in snapshot['events']
                               if e['stage']=='after' and e['outcome']=='RETURNED']
                        if snapshot['failed'] or snapshot['inflight'] or before!=expected or after!=expected:
                            raise CompositionBlocked('auth_transcript_incomplete')
                except BaseException as error:
                    first = error
                try:
                    # The original native producer/terminal witness is required
                    # even when local HTTP stop failed, and may not be skipped.
                    result = witnesses.stop_producers()
                except BaseException as error:
                    if first is None: first = error
                    else: secondary(first, 'original_producer_stop', error)
                if first is not None:
                    owner._stop_failure = {'phase':'quiesce','class':type(first).__name__}
                    if owner.consumer.completed == list(owner._normal):
                        owner._remember_failure('quiesce', first)
                    raise first
                return result

        facade = Witnesses()
        for name in required:
            if name not in ('verify_sources', 'auth_before', 'stop_producers'):
                setattr(facade, name, getattr(witnesses, name))
        class BoundConsumer(consumer_type):
            def _step(self, name, operation, *, closing=False):
                try:
                    return super()._step(name, operation, closing=closing)
                except BaseException as error:
                    owner._remember_failure(name, error)
                    raise

        self.consumer = BoundConsumer(binding=binding, sources=sources, fixture=fixture,
            runtime=runtime, witnesses=facade, verify_route=verify_route,
            open_http=self._host.open, clock=clock, mode=mode)

    def __repr__(self):
        return '<Registration12HostComposition explicit-providers no-cleanup-authority>'

    def _remember_failure(self, phase, error):
        if self._failure is None:
            self._failure = {'phase': phase, 'class': type(error).__name__}

    def run(self, bootstrap, base):
        with self._lock:
            if self._used:
                raise CompositionBlocked('composition_single_use')
            self._used = True
            # Reject a different Auth handle before original admission/context.
            if type(base) is not dict or base.get('auth') is not self.auth:
                raise CompositionBlocked('composition_auth_handle')
            self._running = True
        primary = result = None
        try:
            result = self.consumer.run(bootstrap, base)
        except BaseException as error:
            primary = error
            self._remember_failure('pre_step_or_unclassified', error)
        finally:
            self._running = False
            try:
                # Also closes partial starts and pre-export failures. This never
                # invokes Auth cleanup, workspace cleanup or bootstrap.close().
                stopped = self._host.close(primary)
                if stopped.get('status') != 'STOPPED':
                    raise CompositionBlocked('http_stop_unconfirmed')
            except BaseException as error:
                self._remember_failure('unconditional_http_close', error)
                if primary is None: primary = error
                else: secondary(primary, 'unconditional_http_close', error)
            self._outcome = {
                'binding': copy.deepcopy(self._binding),
                'status': 'INCOMPLETE' if primary is not None else 'CONSUMER_RETURNED',
                'first_failure': copy.deepcopy(self._failure),
                'stop_failure': copy.deepcopy(self._stop_failure),
                'auth_observation': self.auth.snapshot(),
                'http_observation': copy.deepcopy(self._host.closed),
                'READY': False, 'bootstrap_cleanup_owned_by_parent': True,
                'database_cleanup_allowed': False, 'auth_cleanup_allowed': False}
        if primary is not None:
            raise primary
        return result

    def diagnostics(self):
        return copy.deepcopy(self._outcome)

    def producers_stopped(self, binding):
        # These remain the consumer's independently verified parent callbacks.
        return self.consumer.producers_stopped(binding)

    def quiesce(self, binding):
        return self.consumer.quiesce(binding)
