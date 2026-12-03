"""Synthetic composition only: FAKE_CONTRACT_PASS, never PG/Auth evidence.

All fixture originals are generated SYNTHETIC_TEST_ONLY in repository ignored
storage. No network, child browser, DB connection or system-temp cleanup.
"""
import base64
import copy
import hashlib
import json
import os
from pathlib import Path
import shlex
import types
import unittest
import uuid
from dataclasses import asdict
from unittest.mock import patch

import test_product_cohesion_contract  # existing import-only forbidden driver
import store
import selected_context_adapter as A
import selected_integration_backend as B
import selected_integration_runner as R
import selected_security_witness as W
from protocol import Session, secondary_failures
from test_selected_integration_backend import ConnectionDouble
from test_selected_integration_runner import FakeBackend, MemoryJournal

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
NOW = 2000000000
RUN = '77000000-0000-4000-8000-000000000001'


def digest(raw): return hashlib.sha256(raw).hexdigest()


def token(claim, **extra):
    payload = {**claim, 'role': 'authenticated', 'exp': NOW + 1000, **extra}
    enc = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
    return enc({'alg': 'HS256'}) + '.' + enc(payload) + '.c3ludGhldGlj'


class Providers:
    """Explicit test doubles; not shipped producer verifiers or admission."""
    def __init__(self): self.calls = []; self.fail = {}; self.truth = True; self.meter = None
    def event(self, name):
        self.calls.append(name)
        if name in self.fail: raise self.fail[name]
    def semantic(self, receipt):
        self.event('semantic')
        return self.truth if receipt.get('synthetic') == 'SYNTHETIC_TEST_ONLY' else False
    def attach_budget(self, meter, ctx): self.event('attach_budget'); self.meter = meter; return True
    def auth_before(self, step): self.event('auth_before'); return {'synthetic': True}
    def auth_after(self, step, before):
        self.event('auth_after'); return {'complete': True, 'unexpected_writes': 0, 'reference': 'synthetic'}
    def identity(self, ctx, admission): self.event('identity'); return {'ok': True}
    def io_before(self):
        self.event('io_before'); return {'complete': True, 'control_sha': R.sha('synthetic'), 'reference': 'synthetic'}
    def io_after(self, before): self.event('io_after'); return {'complete': True, 'own_temp_writes': 0}
    def security(self, ctx, composed, ids): self.event('security'); return {'ok': True}
    def browser_preflight(self, script, ctx): self.event('browser_preflight'); return True
    def browser_receipt(self, receipt): self.event('browser_receipt'); return True
    def stop_producers(self): self.event('stop_producers'); return {'ok': True}
    def finalize_owned_auth(self, ctx, run_id): self.event('finalize_owned_auth'); return {'ok': True}
    def closeout(self, ctx, ids, run_id): self.event('closeout'); return {'synthetic': True}
    def abort(self, ctx, ids, run_id, *, allow_fixture_delete):
        self.event('abort'); return {'synthetic': True}
    def database_now(self): self.event('database_now'); return '2033-05-18T03:33:20Z'
    def protocol_terminal(self, events): self.event('protocol_terminal'); return True
    def observer(self, event): self.event('observer')


class AdapterTests(unittest.TestCase):
    def setUp(self):
        folder = ROOT / 'supabase/.temp/selected-context-adapter' / uuid.uuid4().hex[:12]
        # Windows extended path, still strictly inside this repository.
        self.folder = Path('\\\\?\\' + str(folder)) if os.name == 'nt' else folder
        self.folder.mkdir(parents=True, exist_ok=False)
        self.ca = self.folder / 'synthetic-ca.pem'; self.ca.write_bytes(b'SYNTHETIC_NOT_A_CERTIFICATE')
        self.entry = self.folder / 'synthetic-playwright.cjs'
        self.entry.write_bytes(b"throw Error('SYNTHETIC_DO_NOT_EXECUTE');\n")
        # conninfo is a pure parsing double; Store's real boundary runs unchanged.
        self.parser = patch.object(store, 'conninfo_to_dict', lambda d: dict(x.split('=', 1) for x in shlex.split(d)))
        self.parser.start(); self.addCleanup(self.parser.stop)
        self.connect = patch.object(store.psycopg, 'connect', side_effect=AssertionError('FORBIDDEN_CONNECT'))
        self.connect_mock = self.connect.start(); self.addCleanup(self.connect.stop)
        self.auth_call = patch.object(store.LocalAuth, 'call', side_effect=AssertionError('FORBIDDEN_AUTH'))
        self.auth_mock = self.auth_call.start(); self.addCleanup(self.auth_call.stop)
        self.env = patch.dict(os.environ, {'PGHOSTADDR': '127.0.0.1'})
        self.env.start(); self.addCleanup(self.env.stop)
        claims = {r: {'sub': str(uuid.uuid5(uuid.UUID(RUN), r)),
                      'session_id': str(uuid.uuid5(uuid.UUID(RUN), 'session-' + r))} for r in A.ROLES}
        self.connection = ConnectionDouble()
        self.ctx = {'dsn': "host=localhost sslmode=verify-full sslrootcert='" + str(self.ca) + "'",
            'admin': Session(self.connection, None, 'synthetic'),
            'auth': store.LocalAuth('http://127.0.0.1:59999'), 'claims': claims,
            'tokens': {r: token(c) for r, c in claims.items()},
            'accounts': {r: {'email': 'fmz-' + str(i) + '@example.invalid', 'password': 'SYNTHETIC_SECRET'}
                         for i, r in enumerate(sorted(A.ROLES))}, 'playwright': str(self.entry)}
        self.sources = {p.relative_to(ROOT).as_posix(): digest(p.read_bytes()) for p in
            (Path(__file__).resolve(), Path(A.__file__).resolve(), Path(W.__file__).resolve(),
             Path(R.__file__).resolve(), Path(B.__file__).resolve(), Path(store.__file__).resolve())}
        # Pure full fake schedule costs THREE fake calls/step, not a real bound.
        values = {s.id: 3 for s in R.steps()}
        values['identity'] = 30  # fake admin snapshot trace, no real SQL estimate
        self.admission = {'kind': 'LOCAL_SELECTED_DISPOSABLE', 'full_day21': False,
            'source_commit': 'b' * 40, 'run_id': RUN, 'source_sha256': R.sha(self.sources),
            'register_sha256': R.sha([asdict(s) for s in R.steps()]),
            'fixture_expires_at': '2033-05-18T04:00:00+00:00',
            'actors': {r: c['sub'] for r, c in claims.items()},
            'budget': {'total': sum(values.values()) + 100, 'seconds': 300, 'cleanup_seconds': 120,
                'cleanup_reserve': 100, 'steps': values,
                'phases': {p: max(1, sum(values[s.id] for s in R.steps() if s.phase == p)) for p in R.PHASES}},
            'local_dependencies': {'playwright': {'path': str(self.entry), 'sha256': digest(self.entry.read_bytes())}}}
        self.provider = Providers()
        self.methods = {n: getattr(self.provider, n) for n in A.METHODS}
        self.semantics = {n: self.provider.semantic for n in R.REQUIRED_GATES}
        testpath = Path(__file__).resolve().relative_to(ROOT).as_posix()
        self.declared = {**{'method.' + n: testpath for n in A.METHODS},
                         **{'gate.' + n: testpath for n in R.REQUIRED_GATES},
                         'original.verify': Path(W.__file__).resolve().relative_to(ROOT).as_posix()}
        self.build_originals()

    def tearDown(self):
        self.connect_mock.assert_not_called(); self.auth_mock.assert_not_called()
        # Preserve fixture originals; no deletion or system temp cleanup.

    def build_originals(self):
        self.admission['gates'] = {}
        records = []
        folder = self.folder / uuid.uuid4().hex[:8]; folder.mkdir()
        for name in R.REQUIRED_GATES:
            receipt = {'run_id': RUN, 'source_sha256': self.admission['source_sha256'], 'status': 'PASS',
                       'gate': name, 'synthetic': 'SYNTHETIC_TEST_ONLY'}
            if name == 'execution_authorization':
                receipt.update(authorization_sha256=A.authorization_hash(self.admission),
                    local_dependencies_sha256=R.sha(self.admission['local_dependencies']))
            raw = json.dumps(receipt, sort_keys=True).encode()
            path = name + '.json'; (folder / path).write_bytes(raw)
            records.append({'path': path, 'sha256': digest(raw), 'bytes': len(raw),
                            'kind': 'security_receipt', 'case': name, 'phase': 'receipt'})
            self.admission['gates'][name] = {**receipt, 'reference_sha256': digest(raw)}
        binding = {'run_id': RUN, 'source_sha256': self.admission['source_sha256'], 'environment': 'local_synthetic'}
        raw = json.dumps({'format': 'selected-local-witness-index-v1', **binding, 'records': records}).encode()
        (folder / 'index.json').write_bytes(raw)
        self.originals = W.OriginalReplay(folder, {'path': 'index.json', 'sha256': digest(raw), 'bytes': len(raw)},
                                         binding, W.source_bindings())
        self.binding = {k: self.admission[k] for k in ('run_id', 'source_commit', 'source_sha256', 'register_sha256')}
        self.binding['authorization_sha256'] = A.authorization_hash(self.admission)

    def assembly(self, **kw):
        options = dict(root=ROOT, binding=self.binding, methods=self.methods,
                       semantic_verifiers=self.semantics, originals=self.originals,
                       declarations=self.declared, clock=lambda: NOW)
        options.update(kw)
        return A.Assembly(self.ctx, self.admission, self.sources, **options)

    def arm(self, assembly):
        backend = assembly.backend()
        for name in R.REQUIRED_GATES:
            self.assertIs(backend.verify_gate(name, self.admission['gates'][name]), True)
        return backend

    def attach(self, backend):
        meter = R.Budget(self.admission['budget'])
        # Only the source_manifest boundary is synthetic; real Store constructors
        # and registration/composed constructors execute without any connection.
        with patch.object(R, 'source_manifest', return_value=self.sources):
            backend.attach(meter, self.admission, MemoryJournal())
        return meter

    def test_context_and_all_providers_compose_without_side_effects(self):
        a = self.assembly()
        self.assertEqual(self.provider.calls, []); self.assertEqual(self.connection.calls, [])
        self.assertEqual(len(R.steps()), 205)
        self.assertFalse(a.diagnostics()['execution_allowed'])
        for secret in (*self.ctx['tokens'].values(), 'SYNTHETIC_SECRET', self.ctx['dsn']):
            self.assertNotIn(secret, repr(a) + json.dumps(a.diagnostics()))
        with self.assertRaises(TypeError): json.dumps(a)

    def test_missing_and_extra_identities_rejected_before_provider(self):
        for group in ('claims', 'tokens', 'accounts'):
            old = self.ctx[group]
            for value in ({k: v for k, v in old.items() if k != 'outsider'}, {**old, 'owner': old['a']}):
                self.ctx[group] = value
                with self.assertRaisesRegex(A.AssemblyBlocked, 'context_identity_set'): self.assembly()
            self.ctx[group] = old
        self.assertEqual(self.provider.calls, [])

    def test_duplicate_actor_and_session_rejected(self):
        for field in ('sub', 'session_id'):
            prior = self.ctx['claims']['b'][field]
            self.ctx['claims']['b'][field] = self.ctx['claims']['a'][field]
            self.ctx['tokens']['b'] = token(self.ctx['claims']['b'])
            with self.assertRaisesRegex(A.AssemblyBlocked, 'context_identity_duplicate'): self.assembly()
            self.ctx['claims']['b'][field] = prior
            self.ctx['tokens']['b'] = token(self.ctx['claims']['b'])

    def test_token_claim_mismatch_expired_and_future(self):
        for changes, code in (({'sub': str(uuid.uuid4())}, 'context_token_binding'),
                              ({'exp': NOW}, 'context_session_expired'),
                              ({'nbf': NOW + 1}, 'context_token_not_yet_valid'),
                              ({'role': 'service_role'}, 'context_token_binding')):
            self.ctx['tokens']['a'] = token(self.ctx['claims']['a'], **changes)
            with self.assertRaisesRegex(A.AssemblyBlocked, code): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_unmanaged_top_level_token_is_not_discarded(self):
        self.ctx['admin_token'] = 'SYNTHETIC_SECRET'
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_shape'): self.assembly()

    def test_existing_store_dsn_rules_before_provider(self):
        old = self.ctx['dsn']
        for dsn in (old.replace('localhost', 'example.invalid'),
                    old.replace('verify-full', 'require'), old + ' hostaddr=10.1.1.1',
                    "host=localhost sslmode=verify-full sslrootcert=missing"):
            self.ctx['dsn'] = dsn
            with self.assertRaisesRegex(A.AssemblyBlocked, 'context_dsn_boundary'): self.assembly()
        self.ctx['dsn'] = old
        with patch.dict(os.environ, {'PGHOSTADDR': '10.1.1.1'}):
            with self.assertRaisesRegex(A.AssemblyBlocked, 'context_dsn_boundary'): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_playwright_missing_relative_changed_and_unauthorized(self):
        original = self.ctx.pop('playwright')
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_shape'): self.assembly()
        self.ctx['playwright'] = 'playwright'
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_dependency_binding'): self.assembly()
        self.ctx['playwright'] = original
        self.entry.write_bytes(b'SYNTHETIC_CHANGED')
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_dependency_changed'): self.assembly()

    def test_dependency_must_be_in_original_authorization(self):
        self.admission['gates']['execution_authorization']['local_dependencies_sha256'] = '0' * 64
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_dependency_authorization'): self.assembly()

    def test_missing_method_and_incompatible_signature(self):
        del self.methods['abort']
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_methods'): self.assembly()
        self.methods['abort'] = self.provider.io_before
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_method_signature'): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_expired_fixture_and_missing_semantic_provider(self):
        self.admission['fixture_expires_at'] = '2000-01-01T00:00:00Z'
        self.build_originals()
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_fixture_expired'): self.assembly()
        self.admission['fixture_expires_at'] = '2033-05-18T04:00:00+00:00'
        self.build_originals()
        del self.semantics[R.REQUIRED_GATES[0]]
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_semantic_verifiers'): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_context_maps_are_copied_and_meter_cannot_change_binding(self):
        a = self.assembly(); self.arm(a)
        old = a._ctx['tokens']['a']
        self.ctx['tokens']['a'] = 'changed'
        self.assertEqual(a._ctx['tokens']['a'], old)
        meter = R.Budget(self.admission['budget']); meter.grant['total'] += 1
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_attach_binding'):
            a.attach_budget(meter, a._ctx)
        self.assertNotIn('attach_budget', self.provider.calls)

    def test_native_sql_observer_failure_retains_precharge_and_cleanup(self):
        declared = {**self.declared, 'observer.native_sql_observer':
                    Path(__file__).resolve().relative_to(ROOT).as_posix()}
        a = self.assembly(declarations=declared, observers={'native_sql_observer': self.provider.observer})
        backend = self.arm(a); meter = self.attach(backend); meter.begin(R.steps()[0])
        primary = RuntimeError('SYNTHETIC_SECRET'); self.provider.fail['observer'] = primary
        event = {'phase': 'started', 'template_sha256': 'a' * 64}
        with self.assertRaises(RuntimeError) as caught: backend.observe_native(event)
        self.assertIs(caught.exception, primary); self.assertEqual(meter.used, 1)
        self.assertEqual(backend.events, [event])
        backend.abort(allow_fixture_delete=False)
        self.assertEqual(meter.used, 1); self.assertIn('abort', self.provider.calls)

    def test_unknown_budget_cleanup_reserve_and_cap(self):
        original = copy.deepcopy(self.admission['budget'])
        variants = [dict(original, total=None), dict(original, cleanup_reserve=None),
                    dict(original, total=2350), dict(original, steps={**original['steps'], 'identity': None})]
        for grant in variants:
            self.admission['budget'] = grant
            with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_(budget_unbounded|cap)'): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_bad_provider_binding_or_source(self):
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_provider_binding'):
            self.assembly(binding={**self.binding, 'source_commit': 'c' * 40})
        self.declared['method.identity'] = '_offline/phase6e_server_v1/store.py'
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_provider_origin'): self.assembly()

    def test_no_methods_including_cleanup_before_original_gates(self):
        a = self.assembly()
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_not_admitted'): a.database_now()
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_not_admitted'):
            a.abort({}, {}, RUN, allow_fixture_delete=False)
        self.assertEqual(self.provider.calls, [])

    def test_original_bytes_not_just_claimed_pass(self):
        a = self.assembly()
        record = next(iter(self.originals.records.values()))
        (self.originals.folder / record['path']).write_bytes(b'{}')
        with self.assertRaises(W.WitnessBlocked): self.arm(a)
        self.assertNotIn('semantic', self.provider.calls)

    def test_semantics_false_or_truthy_not_admission_and_failure_sticky(self):
        for truth in (False, 1, {'status': 'PASS'}):
            a = self.assembly(); self.provider.truth = truth
            name = R.REQUIRED_GATES[0]
            with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_semantic_unverified'):
                a.verify_original(name, self.admission['gates'][name])
            self.provider.truth = True
            with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_failed'):
                a.verify_original(name, self.admission['gates'][name])

    def test_provider_error_identity_preserved_no_diagnostic_message(self):
        a = self.assembly(); self.arm(a)
        original = RuntimeError('SYNTHETIC_SECRET')
        self.provider.fail['database_now'] = original
        with self.assertRaises(RuntimeError) as caught: a.database_now()
        self.assertIs(caught.exception, original)
        self.assertNotIn('SYNTHETIC_SECRET', json.dumps(a.diagnostics()))
        self.assertEqual(a.diagnostics()['failed_method'], 'database_now')
        a.abort(a._ctx, {}, RUN, allow_fixture_delete=False)

    def test_real_backend_attach_identity_snapshot_after_and_finish(self):
        a = self.assembly(); backend = self.arm(a); meter = self.attach(backend)
        step = R.steps()[0]; self.assertEqual(step.kind, 'identity')
        # Synthetic admin SELECTs are precharged by the real Session observer.
        meter.begin(step)
        before, intent = backend.prepare(step)
        outcome = backend.perform(step, intent)
        after, observed = backend.measure(step, before, intent)
        backend.validate_outcome(step, outcome); R.validate_pair(before, after, intent, observed)
        self.assertGreater(meter.used, 0)
        self.assertIn('auth_after', self.provider.calls); self.assertIn('protocol_terminal', self.provider.calls)
        with patch.object(R, 'source_manifest', return_value=self.sources):
            self.assertEqual(backend.finish(), {'synthetic': True})
        self.assertIsNone(self.ctx['admin'].observer)

    def test_real_browser_controlflow_consumes_bound_playwright_no_child(self):
        a = self.assembly(); backend = self.arm(a); meter = self.attach(backend)
        meter.begin(next(s for s in R.steps() if s.kind == 'browser'))
        backend.started = True; backend.url = 'http://127.0.0.1:12345'; backend.app = types.SimpleNamespace()
        response = types.SimpleNamespace(returncode=0, stdout=json.dumps(
            {'status': 'PASS', 'app_writes': 0, 'login_logout_requests': 2}))
        with patch('subprocess.run', return_value=response) as run:
            self.assertEqual(backend.browser_checks(), {'ok': True})
        payload = json.loads(run.call_args.kwargs['input'])
        self.assertEqual(payload['playwright'], str(self.entry))
        self.assertEqual(payload['account'], self.ctx['accounts']['b'])
        self.assertEqual(meter.used, 1); self.assertIn('browser_receipt', self.provider.calls)
        backend.abort(allow_fixture_delete=False)

    def test_real_cleanup_preserves_primary_and_secondary_identity(self):
        a = self.assembly(); backend = self.arm(a); self.attach(backend)
        primary = RuntimeError('SYNTHETIC_SECRET')
        secondary = OSError('SYNTHETIC_SECRET')
        backend.stop_http = lambda: (_ for _ in ()).throw(primary)
        self.provider.fail['abort'] = secondary
        with self.assertRaises(RuntimeError) as caught: backend.abort(allow_fixture_delete=True)
        self.assertIs(caught.exception, primary)
        self.assertIn({'phase': 'gate_abort', 'class': 'OSError'}, secondary_failures(primary))
        self.assertIsNone(self.ctx['admin'].observer)

    def test_real_identity_error_still_measures_once_then_blocks_next_step(self):
        a = self.assembly(); backend = self.arm(a); meter = self.attach(backend)
        step = R.steps()[0]; meter.begin(step)
        before, intent = backend.prepare(step)
        primary = RuntimeError('SYNTHETIC_SECRET'); self.provider.fail['identity'] = primary
        with self.assertRaises(RuntimeError) as caught: backend.perform(step, intent)
        self.assertIs(caught.exception, primary)
        a._clock = lambda: NOW + 1001  # after-measurement still allowed after expiry
        after, observed = backend.measure(step, before, intent)
        self.assertTrue(after['terminal_confirmed']); self.assertEqual(observed, [])
        self.assertIn('auth_after', self.provider.calls); self.assertIn('io_after', self.provider.calls)
        with self.assertRaises(A.AssemblyBlocked): a.auth_after(step.id, {})
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_not_admitted'):
            a.auth_before(R.steps()[1].id)
        self.provider.fail['abort'] = OSError('SYNTHETIC_SECONDARY')
        with self.assertRaises(OSError): backend.abort(allow_fixture_delete=False)
        self.assertEqual(a.diagnostics()['failed_method'], 'identity')
        self.assertEqual(a.diagnostics()['secondary_methods'], ['abort'])

    def test_expiry_blocks_new_auth_before_not_after(self):
        a = self.assembly(); backend = self.arm(a); self.attach(backend)
        a.auth_before('identity')
        a._clock = lambda: NOW + 1001
        a.io_before(); a.io_after({}); a.auth_after('identity', {}); a.protocol_terminal([])
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_session_expired'):
            a.auth_before(R.steps()[1].id)
        self.assertEqual(self.provider.calls.count('auth_before'), 1)
        backend.abort(allow_fixture_delete=False)

    def test_renewed_backend_token_used_not_expired_original_copy(self):
        for role in A.ROLES - {'a'}:
            self.ctx['tokens'][role] = token(self.ctx['claims'][role], exp=NOW + 5000)
        a = self.assembly(); backend = self.arm(a); self.attach(backend)
        original = a._ctx['tokens']['a']
        # Represents ONLY the backend's post-verify/post-read assignment; no
        # synthetic claim of signature/session proof. Actual relogin not called.
        backend.tokens['a'] = token(self.ctx['claims']['a'], exp=NOW + 2000,
                                    session_id=str(uuid.uuid4()))
        a._clock = lambda: NOW + 1001
        a.auth_before('identity')
        self.assertEqual(a._ctx['tokens']['a'], original)
        backend.abort(allow_fixture_delete=False)

    def test_stale_loaded_provider_rejected_against_new_manifest(self):
        extended = self.folder / 'synthetic-provider.py'
        normal = Path(str(extended).removeprefix('\\\\?\\'))
        old = b'def provider(ctx, admission):\n    return 1\n'
        new = b'def provider(ctx, admission):\n    return 2\n'
        extended.write_bytes(old)
        namespace = {}
        exec(compile(old, str(normal), 'exec'), namespace)  # fixed synthetic literal only
        self.methods['identity'] = namespace['provider']
        extended.write_bytes(new)
        name = normal.relative_to(ROOT).as_posix()
        self.sources[name] = digest(new)
        self.declared['method.identity'] = name
        self.admission['source_sha256'] = R.sha(self.sources)
        self.build_originals()
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_provider_loaded_code'): self.assembly()
        self.assertEqual(self.provider.calls, [])

    def test_after_witness_wrong_step_or_duplicate_refused(self):
        a = self.assembly(); self.arm(a); a.auth_before('identity')
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_measurement_step'):
            a.auth_after('not-the-active-step', {})
        with self.assertRaisesRegex(A.AssemblyBlocked, 'assembly_measurement_already_attempted'):
            a.auth_after('identity', {})

    def test_expiry_after_assembly_before_attach_denies_but_cleanup_remains(self):
        a = self.assembly(clock=lambda: NOW); backend = self.arm(a)
        a._clock = lambda: NOW + 1001
        with self.assertRaisesRegex(A.AssemblyBlocked, 'context_session_expired'): self.attach(backend)
        backend.abort(allow_fixture_delete=False)
        self.assertIn('abort', self.provider.calls)
        self.assertNotIn('attach_budget', self.provider.calls)

    def test_full_fake_runner_205_unchanged_not_external_proof(self):
        a = self.assembly(); self.arm(a)
        provider = self.provider
        class FakeComposed(FakeBackend):
            def attach(this, meter, admission, journal):
                super().attach(meter, admission, journal)
                a.attach_budget(meter, a._ctx)
            def finish(this):
                result = super().finish(); result['source_sha256'] = R.sha(self.sources)
                a.closeout(a._ctx, {}, RUN)
                return result
            def abort(this, *, allow_fixture_delete):
                a.abort(a._ctx, {}, RUN, allow_fixture_delete=allow_fixture_delete)
        journal = MemoryJournal()
        result = R.execute(self.admission, FakeComposed(), journal, actual_sources=self.sources)
        self.assertEqual(result['status'], 'FAKE_CONTRACT_PASS')
        self.assertEqual(len(result['completed']), 205); self.assertFalse(result['READY'])
        self.assertIn('closeout', provider.calls)
        self.assertNotIn('SYNTHETIC_SECRET', json.dumps(journal.values))


if __name__ == '__main__': unittest.main()
