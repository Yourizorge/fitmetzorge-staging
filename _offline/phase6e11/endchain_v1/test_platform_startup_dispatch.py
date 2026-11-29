"""Offline doubles and real journal IO, never actual startup evidence."""
import json
import os
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import Mock, patch

import install_platform as p
import platform_startup_dispatch as s


class StartupTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(os.environ['FMZ_PLATFORM_SOURCE_ROOT'])
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.out = Path(self.temp.name)
        self.journal = p._Journal(self.out)
        self.addCleanup(self.journal.close)
        self.gate = types.SimpleNamespace(binary=self.out / 'binary', work=self.out / 'work')
        self.args = [str(self.gate.binary), '--workdir', str(self.gate.work), 'db', 'start']
        self.observer = s.StartupObserver(self.root, self.journal)

    def rows(self):
        return [json.loads(n) for n in self.journal.path.read_bytes().splitlines()]

    def test_actual_source_exact_call_and_unknown_cost(self):
        c = self.observer.contract
        self.assertEqual(c['outer_invocations'], 1)
        self.assertEqual(c['timeout_seconds'], 600)
        self.assertIsNone(c['inner_sql_commands'])
        self.assertIsNone(c['inner_dispatches'])
        self.assertFalse(c['bound_complete'])
        self.assertFalse(c['full_chain_admission'])

    def test_durable_intent_precedes_callback_zero_exit_remains_unknown(self):
        def call():
            self.assertEqual(self.rows()[-1]['event'], 'startup_exact_dispatch')
            return types.SimpleNamespace(returncode=0)
        result = self.observer.dispatch(self.gate, self.args, call)
        self.assertEqual(result.returncode, 0)
        self.assertEqual(self.rows()[-1]['outcome'], 'unknown_consumed')
        self.assertIsNone(self.rows()[-1]['inner_sql_commands'])

    def test_nonzero_exit_preserved_not_retried(self):
        call = Mock(return_value=types.SimpleNamespace(returncode=9))
        self.assertEqual(self.observer.dispatch(self.gate, self.args, call).returncode, 9)
        with self.assertRaisesRegex(s.StartupEvidenceError, 'already_attempted'):
            self.observer.dispatch(self.gate, self.args, call)
        call.assert_called_once()

    def test_lost_result_preserves_original_and_no_sensitive_export(self):
        original = OSError('PRIVATE_REVIEW_SENTINEL')
        with self.assertRaises(OSError) as caught:
            self.observer.dispatch(self.gate, self.args, Mock(side_effect=original))
        self.assertIs(caught.exception, original)
        self.assertEqual(self.rows()[-1]['event'], 'startup_result_unknown')
        self.assertNotIn(b'PRIVATE_REVIEW_SENTINEL', self.journal.path.read_bytes())

    def test_missing_or_bool_exit_never_zero(self):
        for result in (None, types.SimpleNamespace(returncode=True)):
            with self.subTest(result=result):
                observer = s.StartupObserver(self.root, Mock())
                with self.assertRaisesRegex(s.StartupEvidenceError, 'exit_missing'):
                    observer.dispatch(self.gate, self.args, lambda: result)

    def test_original_failure_survives_failure_recording_error(self):
        original = TimeoutError('PRIVATE_REVIEW_SENTINEL')
        journal = Mock()
        journal.append.side_effect = [None, OSError('secondary')]
        observer = s.StartupObserver(self.root, journal)
        with self.assertRaises(TimeoutError) as caught:
            observer.dispatch(self.gate, self.args, Mock(side_effect=original))
        self.assertIs(caught.exception, original)
        self.assertEqual(original.__notes__, ['startup_secondary_journal_failure'])

    def test_intent_fsync_failure_denies_callback_and_reuse(self):
        call = Mock()
        with patch.object(p.os, 'fsync', side_effect=OSError('disk')):
            with self.assertRaises(OSError):
                self.observer.dispatch(self.gate, self.args, call)
        with self.assertRaisesRegex(s.StartupEvidenceError, 'already_attempted'):
            self.observer.dispatch(self.gate, self.args, call)
        call.assert_not_called()

    def test_exit_fsync_failure_never_returns_success(self):
        call = Mock(return_value=types.SimpleNamespace(returncode=0))
        with patch.object(p.os, 'fsync', side_effect=[None, OSError('disk')]):
            with self.assertRaises(OSError):
                self.observer.dispatch(self.gate, self.args, call)
        call.assert_called_once()
        self.assertTrue(self.observer.attempted)

    def test_changed_timeout_remote_or_extra_args_sql_check_denied(self):
        for args, kwargs in [([*self.args, '--db-url=PRIVATE_REVIEW_SENTINEL'], {}),
                ([*self.args[:-1], 'reset'], {}), (self.args, {'timeout': 601}),
                (self.args, {'timeout': 600.0}), (self.args, {'check': False}),
                (self.args, {'sql': 'PRIVATE_REVIEW_SENTINEL'})]:
            with self.subTest(args=args, kwargs=kwargs):
                call = Mock()
                with self.assertRaisesRegex(s.StartupEvidenceError, 'dispatch_shape'):
                    self.observer.dispatch(self.gate, args, call, **kwargs)
                call.assert_not_called()
        self.assertEqual(self.rows(), [])

    def test_source_mutation_denied(self):
        target = self.out / s.RUNNER
        target.parent.mkdir(parents=True)
        target.write_bytes((self.root / s.RUNNER).read_bytes() + b'\n# changed\n')
        with self.assertRaisesRegex(s.StartupEvidenceError, 'source_changed'):
            s.StartupObserver(self.out, Mock())


if __name__ == '__main__':
    unittest.main()
