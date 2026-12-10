import json
import pathlib
import sys
import threading
import unittest
import uuid

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from auth_budget import build, limits, PHASES
from auth_transport import observed_auth_type, AuthBlocked


class Base:
    def __init__(self, url):
        if url != 'http://127.0.0.1:59999':
            raise ValueError('local_auth_boundary')
        self.calls = []
        self.operation = lambda: {'synthetic': True}

    def call(self, path, token=None, data=None, method=None):
        self.calls.append((path, method))
        return self.operation()

    def verify(self, token):
        return self.call('/user', token)


class Tests(unittest.TestCase):
    def make(self, phases=None, record=None):
        self.events = []
        return observed_auth_type(Base)('http://127.0.0.1:59999', run_id=str(uuid.uuid4()),
            source_sha256='a'*64, phases=phases or {'read': ('user',)},
            record=record or self.events.append)

    def test_inherited_verify_is_accounted_and_data_never_recorded(self):
        auth = self.make()
        auth.enter('read')
        self.assertEqual(auth.verify('synthetic-secret'), {'synthetic': True})
        self.assertEqual(auth.snapshot()['charged'], 1)
        self.assertEqual([x['stage'] for x in self.events], ['before', 'after'])
        self.assertEqual(self.events[-1]['outcome'], 'RETURNED')
        self.assertNotIn('secret', json.dumps(auth.snapshot()) + repr(auth))

    def test_model_has_29_requests_and_keeps_all_unbounded_costs_unknown(self):
        report = build(pathlib.Path(__file__).resolve().parents[1])
        self.assertEqual(report['normal_explicit_consumer_requests'], 29)
        self.assertEqual(len(report['failure_prefixes']), 29)
        self.assertFalse(report['READY'] or report['execution_authorized'])
        self.assertIsNone(report['full_bound'])
        self.assertTrue(all(v is None for v in report['unbounded'].values()))
        for i, row in enumerate(report['failure_prefixes'], 1):
            self.assertEqual(row['charged_consumer_requests'], i)
            self.assertIsNone(row['cleanup_reserve'])
            self.assertFalse(row['admitted'])

    def test_every_normal_phase_and_operation_charged_once(self):
        auth = self.make(limits())
        for phase, ops in PHASES:
            auth.enter(phase)
            for op in ops:
                if op == 'user': auth.verify('synthetic')
                elif op == 'token': auth.call('/token?grant_type=password', data={'email': 'fixture@example.invalid', 'password': 'synthetic'})
                else: auth.call('/logout?scope=local', 'synthetic', {}, method='POST')
        self.assertEqual(auth.snapshot()['charged'], 29)
        self.assertEqual(len(auth.calls), 29)
        self.assertEqual(len(auth.snapshot()['events']), 58)

    def test_overbudget_does_not_dispatch_or_refund(self):
        auth = self.make()
        auth.enter('read')
        auth.verify('synthetic')
        with self.assertRaises(AuthBlocked): auth.verify('synthetic')
        self.assertEqual(len(auth.calls), 1)
        self.assertEqual(auth.snapshot()['charged'], 1)
        self.assertTrue(auth.snapshot()['failed'])

    def test_no_phase_no_network(self):
        auth = self.make()
        with self.assertRaises(AuthBlocked): auth.verify('synthetic')
        self.assertEqual(auth.calls, [])

    def test_no_admin_refresh_or_nonlocal_logout(self):
        for path, method in (('/admin/users', 'POST'), ('/logout', 'POST'),
                             ('/token?grant_type=refresh_token', 'POST'), ('/user', 'PUT')):
            with self.subTest(path=path):
                auth = self.make()
                auth.enter('read')
                with self.assertRaises(AuthBlocked): auth.call(path, 'synthetic', {}, method)
                self.assertEqual(auth.calls, [])

    def test_failure_after_dispatch_retains_unknown_no_retry(self):
        auth = self.make()
        auth.enter('read')
        error = TimeoutError('must-not-log')
        def fail(): raise error
        auth.operation = fail
        with self.assertRaises(TimeoutError) as caught: auth.verify('synthetic')
        self.assertIs(caught.exception, error)
        self.assertEqual(auth.snapshot()['charged'], 1)
        self.assertEqual(self.events[-1]['outcome'], 'UNCONFIRMED')
        with self.assertRaises(AuthBlocked): auth.verify('synthetic')
        self.assertEqual(len(auth.calls), 1)
        self.assertNotIn('must-not-log', json.dumps(auth.snapshot()))

    def test_before_record_failure_charged_but_not_dispatched(self):
        def record(event):
            if event['stage'] == 'before': raise OSError('synthetic')
            self.events.append(event)
        auth = self.make(record=record)
        auth.enter('read')
        with self.assertRaises(OSError): auth.verify('synthetic')
        self.assertEqual(auth.calls, [])
        self.assertEqual(auth.snapshot()['charged'], 1)
        self.assertEqual(auth.snapshot()['events'][-1]['outcome'], 'NOT_DISPATCHED')

    def test_after_record_failure_cannot_turn_response_into_confirmed_pair(self):
        def record(event):
            if event['stage'] == 'after': raise OSError('synthetic')
        auth = self.make(record=record)
        auth.enter('read')
        with self.assertRaisesRegex(AuthBlocked, 'after_record_failed'): auth.verify('synthetic')
        self.assertEqual(auth.snapshot()['events'][-1]['stage'], 'before')
        self.assertTrue(auth.snapshot()['failed'])

    def test_after_record_failure_preserves_transport_primary(self):
        def record(event):
            if event['stage'] == 'after': raise OSError('secondary')
        auth = self.make(record=record)
        auth.enter('read')
        original = TimeoutError('primary')
        def fail(): raise original
        auth.operation = fail
        with self.assertRaises(TimeoutError) as caught: auth.verify('synthetic')
        self.assertIs(caught.exception, original)
        self.assertEqual(original._auth_observer_secondary, 'after_record_failed')

    def test_parallel_dispatch_is_blocked_without_second_call(self):
        entered, finish = threading.Event(), threading.Event()
        auth = self.make({'read': ('user', 'user')})
        auth.enter('read')
        def wait(): entered.set(); finish.wait(1); return {}
        auth.operation = wait
        worker = threading.Thread(target=lambda: auth.verify('synthetic'))
        worker.start()
        try:
            self.assertTrue(entered.wait(1))
            with self.assertRaises(AuthBlocked): auth.verify('synthetic')
        finally:
            finish.set(); worker.join(1)
        self.assertFalse(worker.is_alive())
        self.assertEqual(len(auth.calls), 1)
        self.assertTrue(auth.snapshot()['failed'])

    def test_incomplete_or_replayed_phase_rejected(self):
        auth = self.make({'first': ('user',), 'second': ('user',)})
        auth.enter('first')
        with self.assertRaises(AuthBlocked): auth.enter('second')
        auth.verify('synthetic')
        with self.assertRaises(AuthBlocked): auth.enter('first')

    def test_original_endpoint_constructor_still_rejects_hosted(self):
        with self.assertRaisesRegex(ValueError, 'local_auth_boundary'):
            observed_auth_type(Base)('https://hosted.invalid', run_id=str(uuid.uuid4()),
                source_sha256='a'*64, phases=limits(), record=lambda x: None)


if __name__ == '__main__': unittest.main()
