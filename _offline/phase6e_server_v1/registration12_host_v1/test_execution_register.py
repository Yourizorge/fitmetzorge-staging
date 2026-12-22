"""Local source/DI tests only. No sockets, drivers, Auth, Docker or providers."""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import importlib.util
import pathlib
import socket
import subprocess
import sys
import threading
import unittest
import urllib.request
import uuid
from unittest import mock

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import execution_register as R
import test_source_sql_cost as source_sql


class RegisterTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.register = R.build(ROOT)

    def ledger(self):
        return R.CommandLedger(self.register, run_id=str(uuid.uuid4()))

    def row(self, slot):
        return next(r for r in self.register['rows'] if r['slot'] == slot)

    def charge(self, ledger, row, count=1):
        return ledger.before(row['slot'], scope=row['scope'], unit=row['unit'], count=count)

    def test_import_and_build_never_import_or_call_providers(self):
        forbidden = ('selected_auth_bootstrap', 'selected_auth_metadata', 'store', 'server',
                     'psycopg', 'composition')
        before = {name: sys.modules.get(name) for name in forbidden}
        with mock.patch.object(socket, 'create_connection', side_effect=AssertionError('network')), \
             mock.patch.object(socket, 'getaddrinfo', side_effect=AssertionError('dns')), \
             mock.patch.object(urllib.request, 'urlopen', side_effect=AssertionError('http')), \
             mock.patch.object(subprocess, 'Popen', side_effect=AssertionError('process')):
            spec = importlib.util.spec_from_file_location('isolated_register', HERE / 'execution_register.py')
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self.assertEqual(module.build(ROOT), self.register)
        self.assertEqual({name: sys.modules.get(name) for name in forbidden}, before)

    def test_original_registers_reused_with_separate_units_and_scopes(self):
        self.assertEqual(self.register['bootstrap_register']['normal'],
                         {'auth_http': 12, 'explicit_sql_success': 40, 'explicit_sql_reserve': 48})
        self.assertEqual(self.register['bootstrap_register']['cleanup'],
                         {'auth_http': 8, 'explicit_sql_success': 60, 'explicit_sql_reserve': 72})
        self.assertEqual(self.register['totals_by_scope_unit'], {
            'bootstrap:auth_http': {'normal': 20, 'explicit_capacity': 20},
            'bootstrap:explicit_sql': {'normal': 100, 'explicit_capacity': 120},
            'consumer:auth_http': {'normal': 29, 'explicit_capacity': 29},
            'application:explicit_sql': {'normal': 111, 'explicit_capacity': 123},
            'sample:explicit_sql': {'normal': 44, 'explicit_capacity': 44}})
        self.assertEqual(sum(r['normal'] for r in self.register['rows']
                             if r['unit'] == 'explicit_sql'), 255)
        self.assertEqual(len([r for r in self.register['rows'] if r['scope'] == 'sample']), 11)
        self.assertEqual(self.register['consumer_auth_register']['source_path_SQL_only']['explicit_partial_total'], 155)
        self.assertFalse(self.register['prior_probe_limits_reused'])

    def test_all_known_and_unknown_phases_keep_full_reserve_unknown(self):
        for row in self.register['rows'] + self.register['unbounded']:
            for field in ('full_bound', 'stop_reserve', 'cleanup_reserve'):
                self.assertIsNone(row[field])
        self.assertTrue(all(gap['normal'] is None for gap in self.register['unbounded']))
        self.assertTrue({'fixture_seed', 'workspace_subject_cleanup', 'guard_witness',
                         'stop_producers', 'internal_sql', 'wal', 'safety_deadline'} <=
                        {g['scope'] for g in self.register['unbounded']})
        with self.assertRaisesRegex(R.RegisterBlocked, 'execution_register_incomplete'):
            R.require_admission(self.register)

    def test_rehashed_capacity_scope_unit_cleanup_and_gate_forgery_rejected(self):
        mutations = (
            lambda r: r['rows'][0].update(explicit_capacity=999),
            lambda r: r['rows'][0].update(safety=True),
            lambda r: r['rows'][0].update(scope='consumer'),
            lambda r: r['rows'][0].update(unit='auth_http'),
            lambda r: r['rows'].pop(),
            lambda r: r.update(unbounded=[]),
            lambda r: r.update(cleanup_reserve=0),
            lambda r: r.update(full_bound=2349, complete_budget=True, READY=True),
        )
        for mutate in mutations:
            with self.subTest(mutation=mutate):
                forged = copy.deepcopy(self.register)
                mutate(forged)
                forged['register_sha256'] = R._sha({k: v for k, v in forged.items() if k != 'register_sha256'})
                with self.assertRaises(R.RegisterBlocked):
                    R.CommandLedger(forged, run_id=str(uuid.uuid4()))
                with self.assertRaises(R.RegisterBlocked):
                    R.require_admission(forged)

    def test_source_drift_fails_before_costs_can_be_used(self):
        original = pathlib.Path.read_bytes
        def changed(path):
            raw = original(path)
            return raw + b'\n# synthetic drift' if path.name == 'composition.py' else raw
        with mock.patch.object(pathlib.Path, 'read_bytes', changed):
            with self.assertRaisesRegex(R.RegisterBlocked, 'register_source_changed'):
                R.build(ROOT)
            with self.assertRaisesRegex(R.RegisterBlocked, 'register_source_changed'):
                self.ledger()

    def test_normal_projection_charges_all_scopes_without_claiming_cleanup_or_admission(self):
        ledger = self.ledger()
        for row in self.register['rows']:
            number = self.charge(ledger, row, row['normal'])
            ledger.finish(number, outcome='RETURNED', actual=row['normal'])
        result = ledger.snapshot()
        self.assertEqual(result['charged_by_scope_unit'], {
            key: value['normal'] for key, value in self.register['totals_by_scope_unit'].items()})
        self.assertFalse(result['stopped'] or result['execution_authorized'] or
                         result['cleanup_proven'] or result['durable'])
        self.assertIsNone(result['full_cleanup_reserve'])

    def test_every_explicit_failure_prefix_retains_charge_and_independent_cleanup(self):
        # 336 possible charged ordinals across known component envelopes. No
        # invented global HTTP/SQL order or success credit for omitted suffixes.
        self.assertEqual(len(self.register['failure_prefixes']), 336)
        for prefix in self.register['failure_prefixes']:
            with self.subTest(slot=prefix['slot'], count=prefix['charged_in_slot']):
                ledger = self.ledger()
                row = self.row(prefix['slot'])
                number = self.charge(ledger, row, prefix['charged_in_slot'])
                ledger.finish(number, outcome='UNKNOWN')
                result = ledger.snapshot()
                self.assertTrue(result['stopped'])
                self.assertEqual(result['events'][0]['charged'], prefix['charged_in_slot'])
                self.assertIsNone(result['full_cleanup_reserve'])
                expected = {'auth_http': 8, 'explicit_sql': 72}
                if row['safety']:
                    expected[row['unit']] -= prefix['charged_in_slot']
                self.assertEqual(result['remaining_explicit_cleanup'], expected)
                with self.assertRaises(R.RegisterBlocked):
                    self.charge(ledger, self.row('consumer.login_b.auth.1.token'))

    def test_partial_batch_and_not_dispatched_are_never_refunded(self):
        for outcome, actual in (('PARTIAL', 2), ('NOT_DISPATCHED', 0), ('UNKNOWN', None)):
            ledger = self.ledger()
            row = self.row('bootstrap.a.before_create')
            number = self.charge(ledger, row, 6)
            ledger.finish(number, outcome=outcome, actual=actual)
            self.assertEqual(ledger.snapshot()['charged_by_scope_unit']['bootstrap:explicit_sql'], 6)
            ledger.stop()
            self.assertEqual(ledger.snapshot()['events'][0]['charged'], 6)

    def test_seventeen_phase_stops_preserve_all_prior_work_and_cleanup_capacity(self):
        phases = list(R.SQL_PATHS)
        for target in phases:
            with self.subTest(phase=target):
                ledger = self.ledger()
                expected = {key: 0 for key in self.register['totals_by_scope_unit']}
                for row in self.register['rows']:
                    if row['safety'] or (row['phase'] in phases and
                                          phases.index(row['phase']) >= phases.index(target)):
                        break
                    number = self.charge(ledger, row, row['normal'])
                    ledger.finish(number, outcome='RETURNED')
                    expected[row['scope'] + ':' + row['unit']] += row['normal']
                target_rows = [r for r in self.register['rows'] if r['phase'] == target]
                if target_rows:
                    row = target_rows[0]
                    number = self.charge(ledger, row)
                    ledger.finish(number, outcome='UNKNOWN')
                    expected[row['scope'] + ':' + row['unit']] += 1
                else:
                    ledger.stop()  # Callback failure, whose provider cost is unknown.
                snapshot = ledger.snapshot()
                self.assertEqual(snapshot['charged_by_scope_unit'], expected)
                self.assertEqual(snapshot['remaining_explicit_cleanup'], {'auth_http': 8, 'explicit_sql': 72})
                self.assertIsNone(snapshot['full_cleanup_reserve'])
                self.assertTrue(snapshot['stopped'])

    def test_pending_stop_then_cleanup_charged_without_releasing_work(self):
        ledger = self.ledger()
        row = self.row('consumer.register.sql.3.first_write')
        original = self.charge(ledger, row, 13)
        ledger.stop()
        cleanup = self.row('bootstrap.a.before_cleanup')
        token = self.charge(ledger, cleanup, 6)
        ledger.finish(token, outcome='PARTIAL', actual=1)
        result = ledger.snapshot()
        self.assertEqual(result['events'][0]['outcome'], 'UNKNOWN')
        self.assertEqual(result['charged_by_scope_unit']['application:explicit_sql'], 13)
        self.assertEqual(result['charged_by_scope_unit']['bootstrap:explicit_sql'], 6)
        self.assertEqual(result['remaining_explicit_cleanup']['explicit_sql'], 66)
        with self.assertRaises(R.RegisterBlocked):
            ledger.finish(original, outcome='RETURNED')
        with self.assertRaises(R.RegisterBlocked):
            self.charge(ledger, cleanup)  # fully reserved batch cannot be retried

    def test_scope_and_unit_mismatch_cannot_borrow_capacity(self):
        for scope, unit, count in (('bootstrap', 'auth_http', 1), ('consumer', 'explicit_sql', 1),
                                   ('application', 'explicit_sql', True), ('application', 'explicit_sql', 0),
                                   ('application', 'explicit_sql', -1), ('application', 'explicit_sql', 14)):
            ledger = self.ledger()
            with self.assertRaises(R.RegisterBlocked):
                ledger.before('consumer.register.sql.3.first_write', scope=scope, unit=unit, count=count)
            self.assertTrue(all(v == 0 for v in ledger.snapshot()['charged_by_scope_unit'].values()))

    def test_overrun_preserves_actual_larger_charge_and_stops(self):
        ledger = self.ledger()
        number = self.charge(ledger, self.row('consumer.login_b.auth.1.token'))
        with self.assertRaisesRegex(R.RegisterBlocked, 'ledger_unreserved_dispatch'):
            ledger.finish(number, outcome='PARTIAL', actual=3)
        result = ledger.snapshot()
        self.assertEqual(result['charged_by_scope_unit']['consumer:auth_http'], 3)
        self.assertEqual(result['events'][0]['outcome'], 'OVERRUN')
        self.assertTrue(result['stopped'])

    def test_one_pending_event_blocks_parallel_charges_and_duplicate_completion(self):
        ledger = self.ledger()
        barrier = threading.Barrier(2)
        accepted, rejected = [], []
        row = self.row('bootstrap.a.before_create')
        def charge():
            barrier.wait(timeout=2)
            try: accepted.append(self.charge(ledger, row))
            except R.RegisterBlocked: rejected.append(True)
        threads = [threading.Thread(target=charge) for _ in range(2)]
        for thread in threads: thread.start()
        for thread in threads: thread.join(timeout=3)
        self.assertFalse(any(t.is_alive() for t in threads))
        self.assertEqual((len(accepted), len(rejected)), (1, 1))
        ledger.finish(accepted[0], outcome='RETURNED')
        with self.assertRaises(R.RegisterBlocked): ledger.finish(accepted[0], outcome='RETURNED')
        self.assertEqual(ledger.snapshot()['charged_by_scope_unit']['bootstrap:explicit_sql'], 1)

    def test_caller_cannot_mutate_live_ledger_through_snapshots(self):
        ledger = self.ledger()
        number = self.charge(ledger, self.row('consumer.login_b.auth.1.token'))
        result = ledger.snapshot()
        result['events'][0]['charged'] = 0
        result['binding']['run_id'] = 'changed'
        self.assertEqual(ledger.snapshot()['events'][0]['charged'], 1)
        ledger.finish(number, outcome='RETURNED')


class OriginalProtocolFailureTests(unittest.TestCase):
    def test_actual_store_every_dispatch_failure_keeps_primary_and_fits_explicit_envelope(self):
        # Reuse the existing AST-extracted original Store/RegistrationStore and
        # protocol, with ONLY a fake driver. Fail every dispatch including COMMIT
        # and ROLLBACK; this is not a test of a duplicated SQL implementation.
        cases = (('read', 8, 9), ('first_write', 12, 13), ('replay', 8, 9), ('rollback', 11, 11))
        for path, normal, capacity in cases:
            for fail_at in range(1, normal + 1):
                with self.subTest(path=path, fail_at=fail_at):
                    fixture = source_sql.Tests()
                    fixture.setUp()
                    fixture.prior = path == 'replay'
                    connect = fixture.store.connect
                    primary = OSError('synthetic driver failure')
                    def failing_connect():
                        db = connect()
                        execute = db.execute
                        ordinal = 0
                        def execute_failed(query, parameters=None):
                            nonlocal ordinal
                            ordinal += 1
                            if ordinal == fail_at:
                                raise primary
                            return execute(query, parameters)
                        db.execute = execute_failed
                        return db
                    fixture.store.connect = failing_connect
                    try:
                        if path == 'read': fixture.store.read(fixture.workspace, 'synthetic')
                        else: fixture.write(**({'fault': 'after_receipt'} if path == 'rollback' else {}))
                    except BaseException as error:
                        if path == 'rollback' and fail_at == normal:
                            self.assertIsInstance(error, source_sql.Denied)  # original planned failure survives rollback error
                        else:
                            self.assertIs(error, primary)
                    else:
                        self.fail('expected original failure')
                    self.assertLessEqual(fixture.count(), capacity)
                    self.assertTrue(all(db.closed for db in fixture.connections))
                    self.assertTrue(any(e['phase'] == 'completed' and not e['confirmed'] for e in fixture.events))


if __name__ == '__main__':
    unittest.main()
