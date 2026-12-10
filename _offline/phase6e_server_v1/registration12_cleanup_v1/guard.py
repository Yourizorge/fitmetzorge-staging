"""Opt-in cleanup subclass; the executed bootstrap stays byte-identical.
No network, credential discovery or default witness. A supplied witness must stop
owned producers and prove exact-owned FK dependencies absent before any Auth cleanup.
"""
import copy
import hashlib
from pathlib import Path
import re
import selected_auth_bootstrap as B

def source_hashes():
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
            for p in (Path(__file__), Path(B.__file__))}

class GuardedBootstrap(B.Bootstrap):
    def __init__(self, binding, *, cleanup_guard, verify_guard, guard_sources, **kwargs):
        B.need(callable(cleanup_guard) and callable(verify_guard), 'cleanup_guard_providers')
        B.need(guard_sources == source_hashes(), 'cleanup_guard_sources')
        self._guard_provider = cleanup_guard
        self._guard_verifier = verify_guard
        self._guard_sources = copy.deepcopy(guard_sources)
        self._guard_block = None
        self._guard_checks = []
        super().__init__(binding, **kwargs)

    def guard_diagnostics(self):
        return {'schema': 'unconditional-cleanup-guard-v1', 'READY': False,
                'checks': copy.deepcopy(self._guard_checks),
                'guard_blocked': self._guard_block is not None,
                'dependency_absence_is_provider_evidence': True}

    def _guard(self, phase, role=None):
        # No account addresses/passwords/tokens enter the proof envelope.
        scope = {'binding': dict(self._binding), 'phase': phase, 'role': role,
                 'actors': {r: hashlib.sha256(o['actor'].encode()).hexdigest()
                            if o['actor'] else None for r, o in self._owners.items()},
                 'sources': copy.deepcopy(self._guard_sources)}
        event = {'phase': phase, 'role': role, 'scope_sha256': B.sha(scope),
                 'confirmed': False, 'reference': None}
        self._guard_checks.append(event)
        B.need(source_hashes() == self._guard_sources, 'cleanup_guard_sources')
        value = self._guard_provider(copy.deepcopy(scope))
        B.need(type(value) is dict and set(value) == {'scope_sha256', 'reference',
            'producers_stopped', 'dependencies_absent', 'before_after_complete',
            'writeset_verified', 'expires_at'}, 'cleanup_guard_shape')
        B.need(value['scope_sha256'] == event['scope_sha256'] and
               type(value['reference']) is str and
               re.fullmatch('[a-f0-9]{64}', value['reference']), 'cleanup_guard_binding')
        B.need(type(value['expires_at']) is int and value['expires_at'] > self._clock(),
               'cleanup_guard_expired')
        for field in ('producers_stopped', 'dependencies_absent',
                      'before_after_complete', 'writeset_verified'):
            B.need(value[field] is True, 'cleanup_guard_' + field)
        B.need(self._guard_verifier(copy.deepcopy(scope), copy.deepcopy(value)) is True,
               'cleanup_guard_original')
        event.update(confirmed=True, reference=value['reference'])

    def _cleanup_role(self, role):
        if self._guard_block is not None:
            raise self._guard_block
        # Called by the ORIGINAL close, including its pre-context start failure.
        # Check again for each role; a changed/missing proof blocks that role.
        if self._owners[role]['create_attempted']:
            try:
                self._guard('role', role)
            except BaseException as error:
                self._guard_block = error  # never proceed with a later identity
                raise
        return super()._cleanup_role(role)

    def close(self, *, primary=None, quiesce=None):
        if self._closed:
            return self.diagnostics()
        first = primary
        if primary is not None and self._primary is None:
            self._primary = primary  # original close records the consumer phase
        try:
            self._guard('close')  # unconditional, even before context/export/start
        except BaseException as error:
            self._guard_block = error
            self._error('cleanup', error)
            if first is None:
                first = error
        # Original finally clears credentials even if the guard blocks deletion.
        # Original quiesce remains additionally required after context export.
        result = super().close(primary=first, quiesce=quiesce)
        if primary is None and first is not None:
            raise first
        return result

