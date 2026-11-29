"""New integration + explicit legacy-fixture adapter, no live processes.

Only the old fixture's dummy cli-db argv is replaced with the source-defined
shape. Inherited test bodies/assertions and historical source bytes stay intact.
Production _bound, _pins, observer and journal run without a permissive adapter.
"""
import json
from contextlib import contextmanager
from pathlib import Path
import unittest
from unittest.mock import patch

import install_platform as p
import platform_startup_dispatch as startup
import test_install_platform as historical

LEGACY_FIXTURE = historical.PlatformTests.fixture

def _adapt_fixture(test, values):
        gate, ledger, tls, events, authority = values
        gate.sources = Path(p.__file__).resolve().parents[3]
        gate.binary = gate.work / 'fixture-binary-not-executed'
        def bind_modules(module):
            test.assertEqual(Path(module.__file__).resolve(),
                             gate.sources / p.PREFIX / 'platform_startup_dispatch.py')
            p._pins(gate.sources, p.STARTUP_PINS)
        gate.bind_modules = bind_modules
        legacy_install = gate.install
        def fixture_install():
            monitored = gate.command
            def exact_shape(label, args, **options):
                if label == 'cli-db':
                    # Source-defined argv, not a production guard exception.
                    args = [str(gate.binary), '--workdir', str(gate.work), 'db', 'start']
                    options['timeout'] = 600
                    if hasattr(gate, 'test_change_args'):
                        args = gate.test_change_args(args)
                return monitored(label, args, **options)
            gate.command = exact_shape
            try:
                return legacy_install()
            finally:
                gate.command = monitored
        gate.install = fixture_install
        return gate, ledger, tls, events, authority


@contextmanager
def legacy_fixture_adapter():
    """Opt-in test-runner context: preserve original test IDs and assertions.

    Only historical.PlatformTests.fixture is adapted; no production function,
    source guard, _context or startup observer is patched by this context.
    """
    original = historical.PlatformTests.fixture
    def adapted(test, **kwargs):
        return _adapt_fixture(test, original(test, **kwargs))
    with patch.object(historical.PlatformTests, 'fixture', adapted):
        yield


class CompatiblePlatformTests(historical.PlatformTests):
    def fixture(self, **kwargs):
        return _adapt_fixture(self, LEGACY_FIXTURE(self, **kwargs))


class StartupIntegrationTests(CompatiblePlatformTests):
    # Do not select this class wholesale: load_tests below chooses only the new
    # integration_* methods, plus the 14 original methods once through adapter.
    def invoke(self, gate, ledger, tls, authority):
        with patch.object(p, '_context', return_value=(self.program, authority, tls, lambda sql: 1)):
            p.install_platform(gate, ledger=ledger)

    def rows(self):
        return [json.loads(line) for line in (self.out / 'case-platform-dispatch.ledger.txt').read_bytes().splitlines()]

    def integration_exact_argv_after_charge_root_monitor_and_observer_intents(self):
        gate, ledger, tls, events, authority = self.fixture()
        original = gate.command
        seen = []
        def actual_command(label, args, **kwargs):
            if label == 'cli-db':
                self.assertEqual(events[0], 'precharge')
                rows = self.rows()
                self.assertEqual(rows[0]['event'], 'root_reserved')
                self.assertEqual(rows[-2]['event'], 'dispatch_intent')
                self.assertEqual(rows[-2]['operation'], 'platform.04')
                self.assertEqual(rows[-1]['event'], 'startup_exact_dispatch')
                self.assertEqual(args, [str(gate.binary), '--workdir', str(gate.work), 'db', 'start'])
                self.assertEqual(kwargs, {'sql': None, 'timeout': 600, 'check': True})
                seen.append(label)
            return original(label, args, **kwargs)
        gate.command = actual_command
        with self.assertRaisesRegex(p.PlatformIncomplete, 'managed_startup_unobserved'):
            self.invoke(gate, ledger, tls, authority)
        self.assertEqual(seen, ['cli-db'])
        ledger.precharge.assert_called_once_with(p.COMMAND_ID)
        ledger.unknown.assert_called_once()
        ledger.confirm.assert_not_called()
        self.assertEqual([r['event'] for r in self.rows() if r.get('operation') == 'platform.04'],
                         ['dispatch_intent', 'startup_exact_dispatch', 'startup_outer_exit', 'process_exit'])
        receipt = json.loads((self.out / 'case-platform-install.json').read_bytes())
        self.assertEqual(receipt['outer_dispatch_attempts'], 36)
        self.assertEqual(receipt['explicit_sql_confirmed'], 13)
        self.assertIsNone(receipt['total_observed_sql_commands'])

    def integration_bad_real_argv_denies_startup_and_consumes_unknown(self):
        gate, ledger, tls, events, authority = self.fixture()
        gate.test_change_args = lambda args: [*args, '--linked']
        with self.assertRaisesRegex(startup.StartupEvidenceError, 'dispatch_shape'):
            self.invoke(gate, ledger, tls, authority)
        self.assertEqual(events, ['precharge', 'dispatch', 'dispatch', 'dispatch'])
        ledger.unknown.assert_called_once()
        ledger.confirm.assert_not_called()
        self.assertEqual(self.rows()[-1]['event'], 'dispatch_intent')

    def integration_observer_fsync_failure_prevents_real_callback(self):
        gate, ledger, tls, events, authority = self.fixture()
        append = p._Journal.append
        def failing_append(journal, data):
            if data['event'] == 'startup_exact_dispatch':
                with patch.object(p.os, 'fsync', side_effect=OSError('disk')):
                    return append(journal, data)
            return append(journal, data)
        with patch.object(p._Journal, 'append', failing_append), self.assertRaises(OSError):
            self.invoke(gate, ledger, tls, authority)
        self.assertEqual(events, ['precharge', 'dispatch', 'dispatch', 'dispatch'])
        ledger.unknown.assert_called_once()
        ledger.confirm.assert_not_called()

    def integration_timeout_keeps_original_and_sanitized_unknown_record(self):
        gate, ledger, tls, events, authority = self.fixture()
        original = gate.command
        error = TimeoutError('PRIVATE_REVIEW_SENTINEL')
        def command(label, args, **kwargs):
            if label == 'cli-db':
                raise error
            return original(label, args, **kwargs)
        gate.command = command
        with self.assertRaises(TimeoutError) as caught:
            self.invoke(gate, ledger, tls, authority)
        self.assertIs(caught.exception, error)
        self.assertEqual(self.rows()[-1]['event'], 'startup_result_unknown')
        self.assertNotIn('PRIVATE_REVIEW_SENTINEL', json.dumps(self.rows()))
        ledger.unknown.assert_called_once()
        ledger.confirm.assert_not_called()

    def integration_binding_failure_cannot_dispatch_cli_db(self):
        gate, ledger, tls, events, authority = self.fixture()
        def deny(module):
            raise p.PlatformIncomplete('candidate_binding_rejected')
        gate.bind_modules = deny
        with self.assertRaisesRegex(p.PlatformIncomplete, 'candidate_binding_rejected'):
            self.invoke(gate, ledger, tls, authority)
        self.assertEqual(events, ['precharge', 'dispatch', 'dispatch', 'dispatch'])
        ledger.unknown.assert_called_once()


def load_tests(loader, tests, pattern):
    suite = loader.loadTestsFromTestCase(CompatiblePlatformTests)
    for name in sorted(n for n in vars(StartupIntegrationTests) if n.startswith('integration_')):
        suite.addTest(StartupIntegrationTests(name))
    return suite


if __name__ == '__main__':
    unittest.main()
