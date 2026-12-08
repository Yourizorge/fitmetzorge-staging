"""Synthetic local preparation tests: no socket/API/PG/Auth/container execution."""
import contextlib
import copy
import datetime
import io
import json
import os
import pathlib
import tempfile
import unittest
import zipfile
from unittest.mock import patch

import probe as P
from seal import manifest

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SECRET = 'SYNTHETIC_TOKEN_MUST_NOT_BE_EXPORTED'


class FakeHTTP:
    def __init__(self, case, cap, fault=None):
        self.case, self.cap, self.fault, self.calls = case, cap, fault, []
    def count(self):
        if len(self.calls) >= self.cap:
            raise RuntimeError('cap')
        self.calls.append({'ordinal': len(self.calls) + 1})
    def api(self, path, token):
        self.count()
        if self.fault == 'transport':
            raise self.case.primary
        if path == '':
            return {'id': P.REPOSITORY_ID, 'private': self.fault != 'public', 'owner': {'login': 'Yourizorge'}}
        if path.startswith('/actions/artifacts?'):
            return {'total_count': 1 if self.fault == 'used' else 0,
                'artifacts': [{'name': P.ATTEMPT + '-intent'}] if self.fault == 'used' else []}
        self.raw = self.case.archive(self.fault)
        today = datetime.datetime.now(datetime.timezone.utc)
        meta = {'name': P.ATTEMPT + '-intent', 'expired': False,
            'workflow_run': {'id': 123, 'head_sha': self.case.env['GITHUB_SHA']},
            'created_at': today.isoformat(), 'expires_at': (today + datetime.timedelta(days=90)).isoformat(),
            'digest': 'sha256:' + P.sha(self.raw)}
        if self.fault == 'binding':
            meta['workflow_run']['head_sha'] = 'f' * 40
        if self.fault == 'expiry':
            meta['expires_at'] = (today + datetime.timedelta(days=1)).isoformat()
        if self.fault == 'digest':
            meta['digest'] = 'sha256:' + '0' * 64
        return meta
    def get(self, url, *, token=None, limit=1048576, redirect=False):
        self.count()
        if url.startswith('https://raw.githubusercontent.com/'):
            name = url.split('/' + self.case.env['SOURCE_COMMIT'] + '/', 1)[1]
            raw = (self.case.root / name).read_bytes()
            return b'changed' if self.fault == 'public_source' else raw
        if redirect:
            return 'https://unsafe.example/' if self.fault == 'redirect' else 'https://synthetic.blob.core.windows.net/a?sig=' + SECRET
        if '.blob.core.windows.net/' in url:
            self.case.assertIsNone(token)
            return self.raw
        return b'visible' if self.fault == 'anon' else None


class Candidate(unittest.TestCase):
    def setUp(self):
        # All temporary writes stay in this owned candidate directory.
        parent = str(HERE)
        if os.name == 'nt' and not parent.startswith('\\\\?\\'):
            parent = '\\\\?\\' + parent
        self.temp = tempfile.TemporaryDirectory(prefix='.pure-', dir=parent)
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        for name in P.FILES:
            target = self.root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes((ROOT / name).read_bytes())
        target = self.root / P.WORKFLOW
        target.parent.mkdir(parents=True)
        target.write_bytes((ROOT / P.PREFIX / 'workflow.candidate.yml').read_bytes())
        raw = P.encode(manifest(self.root))
        (self.root / P.PREFIX / 'sources.json').write_bytes(raw)
        runner = self.root / 'runner'; runner.mkdir()
        self.env = {'GITHUB_ACTIONS': 'true', 'GITHUB_REPOSITORY': P.REPOSITORY,
            'GITHUB_REPOSITORY_ID': str(P.REPOSITORY_ID), 'GITHUB_REF': 'refs/heads/main',
            'GITHUB_EVENT_NAME': 'workflow_dispatch', 'GITHUB_RUN_ATTEMPT': '1', 'OWNER_GO': P.GO,
            'GITHUB_ACTOR': 'Yourizorge', 'GITHUB_TRIGGERING_ACTOR': 'Yourizorge', 'GITHUB_RUN_ID': '123',
            'SOURCE_COMMIT': 'a' * 40, 'GITHUB_SHA': 'b' * 40, 'GITHUB_WORKFLOW_SHA': 'b' * 40,
            'SOURCE_MANIFEST_SHA256': P.sha(raw), 'WORKFLOW_SHA256': P.sha(target.read_bytes()),
            'RUNNER_TEMP': str(runner), 'GH_TOKEN': SECRET, 'ARTIFACT_ID': '456'}
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, self.env, clear=True).start()
        patch.object(P.sys, 'platform', 'linux').start()
        patch.object(P.platform, 'machine', return_value='x86_64').start()
        self.adapter, self.closed = P.dependencies(ROOT)
        self.primary = OSError(SECRET)
        # A real network accidentally reached by any tested path is a hard failure.
        patch('urllib.request.OpenerDirector.open', side_effect=AssertionError('network_forbidden')).start()

    def prepare(self):
        http = FakeHTTP(self, 8)
        P.preflight(self.root, self.env, http, self.closed)
        self.assertEqual(len(http.calls), 8)
        return P.intent_path().read_bytes()

    def archive(self, fault=None):
        raw = P.intent_path().read_bytes()
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_STORED) as z:
            z.writestr('intent.json', b'{}' if fault == 'members' else raw)
            if fault == 'duplicate_zip':
                import warnings
                with warnings.catch_warnings():
                    warnings.simplefilter('ignore'); z.writestr('intent.json', raw)
        return buf.getvalue()

    def execute(self, fault=None):
        http = FakeHTTP(self, 4, fault)
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            try:
                result = P.execute('read-intent', self.root, self.env, http, self.adapter, self.closed)
                error = None
            except BaseException as caught:
                result, error = None, caught
        self.assertNotIn(SECRET, output.getvalue())
        self.assertNotIn('https:', output.getvalue())
        return result, error, http

    def test_exact_prep_and_real_retained_reader_with_synthetic_native_archive(self):
        original = self.prepare()
        result, error, http = self.execute()
        self.assertEqual(result, 0); self.assertIsNone(error); self.assertEqual(len(http.calls), 4)
        value = P.strict_json(P.result_path().read_bytes()); P.validate_result(value, self.closed)
        self.assertEqual(value['status'], 'READBACK_VERIFIED'); self.assertFalse(value['READY'])
        self.assertFalse(value['PG_Auth_started']); self.assertIsNone(value['native_upload_http'])
        self.assertEqual(value['readback']['intent_sha256'], P.sha(original))
        self.assertEqual(P.intent_path().read_bytes(), original)
        self.assertEqual(P.strict_json((P.intent_path().parent / 'readback.json').read_bytes()), value['readback'])

    def test_context_denials_before_any_preflight_transport(self):
        for field in ('OWNER_GO', 'GITHUB_ACTOR', 'GITHUB_TRIGGERING_ACTOR', 'GITHUB_REPOSITORY',
            'GITHUB_REPOSITORY_ID', 'GITHUB_REF', 'GITHUB_EVENT_NAME', 'GITHUB_RUN_ATTEMPT', 'GITHUB_WORKFLOW_SHA'):
            with self.subTest(field=field):
                env = dict(self.env); env[field] = 'wrong'; http = FakeHTTP(self, 8)
                with self.assertRaises(RuntimeError): P.preflight(self.root, env, http, self.closed)
                self.assertEqual(http.calls, [])

    def test_public_repo_and_prior_intent_deny_no_original_created(self):
        for fault in ('public', 'used', 'public_source'):
            with self.subTest(fault=fault):
                with self.assertRaises(RuntimeError):
                    P.preflight(self.root, self.env, FakeHTTP(self, 8, fault), self.closed)
                self.assertFalse(P.intent_path().exists())

    def test_exact_inventory_rejects_source_drift_and_extra_manifest_member(self):
        P.sources(self.root, self.env)
        target = self.root / P.PREFIX / 'probe.py'; original = target.read_bytes()
        target.write_bytes(original + b'\n# drift\n')
        with self.assertRaisesRegex(RuntimeError, 'source_hash'): P.sources(self.root, self.env)
        target.write_bytes(original)
        raw = manifest(self.root); raw['files']['unreviewed.py'] = '0' * 64
        data = P.encode(raw); (self.root / P.PREFIX / 'sources.json').write_bytes(data)
        env = dict(self.env, SOURCE_MANIFEST_SHA256=P.sha(data))
        with self.assertRaisesRegex(RuntimeError, 'manifest_inventory'): P.sources(self.root, env)

    def test_retained_adapter_and_reader_are_exact_pinned_installed_sources(self):
        for name, digest in P.PINS.items(): self.assertEqual(P.sha((ROOT / name).read_bytes()), digest)
        name = next(iter(P.PINS)); target = self.root / name; target.write_bytes(b'raise RuntimeError("never execute")')
        with self.assertRaisesRegex(RuntimeError, 'dependency_hash'): P.dependencies(self.root)

    def test_binding_failure_preserves_closed_phase(self):
        self.prepare(); _, error, http = self.execute('binding')
        self.assertIsNotNone(error); self.assertEqual(len(http.calls), 1)
        result = P.strict_json(P.result_path().read_bytes())
        self.assertEqual((result['last_observed_phase'], result['code']), ('binding', 'artifact_binding'))
        self.assertEqual(result['status'], 'INCOMPLETE'); self.assertIsNone(result['readback'])

    def test_expiry_failure(self):
        self.prepare(); self.execute('expiry'); value = P.strict_json(P.result_path().read_bytes())
        self.assertEqual((value['last_observed_phase'], value['code']), ('expiry', 'artifact_expiry'))

    def test_redirect_failure_before_download(self):
        self.prepare(); _, _, http = self.execute('redirect'); self.assertEqual(len(http.calls), 2)
        self.assertEqual(P.strict_json(P.result_path().read_bytes())['last_observed_phase'], 'redirect')

    def test_digest_failure(self):
        self.prepare(); self.execute('digest'); value = P.strict_json(P.result_path().read_bytes())
        self.assertEqual((value['last_observed_phase'], value['code']), ('nativehash', 'native_digest'))

    def test_original_member_mismatch(self):
        self.prepare(); self.execute('members'); value = P.strict_json(P.result_path().read_bytes())
        self.assertEqual((value['last_observed_phase'], value['code']), ('membercompare', 'original_bytes'))

    def test_duplicate_zip_members_denied(self):
        self.prepare(); self.execute('duplicate_zip'); value = P.strict_json(P.result_path().read_bytes())
        self.assertEqual(value['code'], 'archive_members')

    def test_anonymous_must_be404_not_success_or503(self):
        self.prepare(); self.execute('anon'); value = P.strict_json(P.result_path().read_bytes())
        self.assertEqual((value['last_observed_phase'], value['code']), ('anon', 'anonymous_denial'))

    def test_primary_transport_preserved_when_failure_receipt_write_fails(self):
        self.prepare(); real = P.write_once
        def writer(path, raw):
            if path.name == 'fmz-intent-readback-failure.json': raise PermissionError(SECRET)
            return real(path, raw)
        with patch.object(P, 'write_once', side_effect=writer): _, error, _ = self.execute('transport')
        self.assertIs(error, self.primary)
        value = P.strict_json(P.result_path().read_bytes()); self.assertTrue(value['secondary_receipt_write'])
        self.assertEqual(value['last_observed_phase'], 'metadata'); self.assertEqual(value['code'], 'unexpected')

    def test_primary_survives_terminal_result_write_failure(self):
        self.prepare()
        with patch.object(P, 'write_once', side_effect=PermissionError(SECRET)):
            _, error, _ = self.execute('transport')
        self.assertIs(error, self.primary); self.assertFalse(P.result_path().exists())

    def test_primary_survives_capture_and_execute_stdout_failures(self):
        self.prepare()
        with patch('builtins.print', side_effect=BrokenPipeError(SECRET)):
            _, error, _ = self.execute('transport')
        self.assertIs(error, self.primary)
        self.assertEqual(P.strict_json(P.result_path().read_bytes())['last_observed_phase'], 'metadata')

    def test_primary_survives_both_stdout_and_all_receipt_write_failures(self):
        self.prepare()
        with patch('builtins.print', side_effect=OSError(SECRET)), patch.object(P, 'write_once', side_effect=PermissionError(SECRET)):
            _, error, _ = self.execute('transport')
        self.assertIs(error, self.primary); self.assertFalse(P.result_path().exists())

    def test_native_upload_failure_is_closed_without_reconstructing_readback(self):
        original = self.prepare()
        env = dict(self.env, PREFLIGHT_OUTCOME='success', INTENT_OUTCOME='failure', READBACK_OUTCOME='skipped')
        value = P.finalize(self.root, env, self.closed)
        self.assertEqual(value['status'], 'INCOMPLETE'); self.assertEqual(value['stage'], 'intent-upload')
        self.assertEqual(value['code'], 'workflow_step_failed'); self.assertIsNone(value['readback'])
        self.assertIsNone(value['native_upload_http']); self.assertEqual(value['explicit_gets'], 0)
        self.assertEqual(P.intent_path().read_bytes(), original)
        self.assertEqual(P.finalize(self.root, env, self.closed), value)

    def test_interrupted_reader_get_count_remains_unknown(self):
        self.prepare()
        value = P.finalize(self.root, dict(self.env, PREFLIGHT_OUTCOME='success', INTENT_OUTCOME='success', READBACK_OUTCOME='failure'), self.closed)
        self.assertEqual(value['stage'], 'read-intent'); self.assertEqual(value['status'], 'INCOMPLETE')
        self.assertIsNone(value['explicit_gets']); self.assertIsNone(value['readback'])

    def test_absent_original_is_not_promoted_from_all_success_outcomes(self):
        self.prepare()
        for last in ('success', 'skipped', SECRET):
            with self.subTest(outcome=last), self.assertRaises(RuntimeError):
                P.finalize(self.root, dict(self.env, PREFLIGHT_OUTCOME='success', INTENT_OUTCOME='success', READBACK_OUTCOME=last), self.closed)
        self.assertFalse(P.result_path().exists())

    def test_result_schema_denies_fabricated_ready_success_and_free_text(self):
        self.prepare(); self.execute(); value = P.strict_json(P.result_path().read_bytes())
        for key, changed in [('READY', True), ('PG_Auth_started', True), ('native_upload_http', 0),
            ('code', SECRET), ('explicit_gets', 0), ('binding', None)]:
            bad = copy.deepcopy(value); bad[key] = changed
            with self.subTest(key=key), self.assertRaises(RuntimeError): P.validate_result(bad, self.closed)
        with self.assertRaises(RuntimeError): P.validate_result(dict(value, raw_error=SECRET), self.closed)

    def test_duplicate_json_and_original_binding_denied_before_remote(self):
        self.prepare(); original = P.intent_path().read_bytes()
        P.intent_path().write_bytes(b'{"binding":{},"binding":{}}')
        _, error, http = self.execute(); self.assertIsNotNone(error); self.assertEqual(http.calls, [])
        self.assertEqual(P.strict_json(P.result_path().read_bytes())['last_observed_phase'], 'members')
        self.assertNotEqual(P.intent_path().read_bytes(), original)  # Synthetic corrupted fixture, not repaired.

    def test_http_counter_and_token_origin_stop_before_transport(self):
        h = P.HTTP(1); h.calls.append({'ordinal': 1})
        with self.assertRaisesRegex(RuntimeError, 'http_cap'): h.get('https://api.github.com/repos/' + P.REPOSITORY)
        with self.assertRaisesRegex(RuntimeError, 'token_origin'): P.HTTP(1).get('https://synthetic.blob.core.windows.net/a', token=SECRET)

    def test_workflow_no_measurement_permissions_install_or_unbounded_retry(self):
        text = (ROOT / P.PREFIX / 'workflow.candidate.yml').read_text(encoding='utf-8')
        for required in ('actions: read', 'contents: read', 'github.run_attempt == 1', 'github.triggering_actor',
            'retention-days: 90', '90s python3', '75s python3', '15s python3', 'timeout-minutes: 8',
            "steps.validate.outcome == 'success'", 'fmz-intent-only-result/result.json'):
            self.assertIn(required, text)
        for forbidden in ('id-token:', 'actions: write', 'docker ', 'pip install', 'sudo ', 'measure.py', 'continue-on-error', '/*.json'):
            self.assertNotIn(forbidden, text)
        self.assertEqual(text.count('uses: actions/upload-artifact@'), 2)
        self.assertEqual(len(P.FILES), 6)
        self.assertNotIn('runner.temp', text.split('    env:', 1)[1].split('    defaults:', 1)[0])


if __name__ == '__main__':
    unittest.main()
