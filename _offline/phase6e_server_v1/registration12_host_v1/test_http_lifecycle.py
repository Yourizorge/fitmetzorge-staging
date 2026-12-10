"""Real loopback socket/thread tests. No PG, GoTrue, accounts or containers."""
import http.server
import json
import pathlib
import socket
import sys
import threading
import time
import unittest
import urllib.request
import uuid
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from http_lifecycle import OwnedHTTP, HTTPBlocked


class LifecycleTests(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.hosts = []
        self.registered = False
        self.started = threading.Event()
        self.release = threading.Event()

    def tearDown(self):
        self.release.set()
        for host in self.hosts:
            host.close()
        # A deliberately timed-out request may drain after release; not a new proof.
        for host in self.hosts:
            if host.thread and host.thread.ident is not None:
                host.thread.join(1)

    def make(self, *, mode='normal', timeout=1, record=None, factory=None, register=None):
        owner = self
        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass
            def do_GET(self):
                owner.started.set()
                if mode == 'blocked':
                    owner.release.wait(2)
                raw = b'{"synthetic":true}'
                try:
                    self.send_response(200)
                    self.send_header('Content-Length', str(len(raw)))
                    self.end_headers()
                    self.wfile.write(raw)
                except OSError:
                    pass
        def default_factory(app, port):
            self.assertTrue(self.registered)
            self.assertEqual(port, 0)
            return http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
        def default_register(event):
            self.assertEqual(set(event), {'run_id', 'owner_id', 'kind'})
            self.registered = True
            return True
        host = OwnedHTTP(run_id=str(uuid.uuid4()), register=register or default_register,
                         record=record or self.events.append, timeout=timeout,
                         factory=factory or default_factory)
        self.hosts.append(host)
        return host

    def test_existing_factory_protocol_real_http_close_and_no_delete_authority(self):
        host = self.make()
        url = host.open(object())
        with urllib.request.urlopen(url, timeout=1) as response:
            self.assertEqual(json.load(response), {'synthetic': True})
        result = host.close()
        self.assertEqual(result['status'], 'STOPPED')
        self.assertEqual(result['pending_requests'], 0)
        self.assertTrue(result['listener_closed'])
        self.assertFalse(result['auth_cleanup_allowed'])
        self.assertFalse(result['database_cleanup_allowed'])
        with self.assertRaises(OSError):
            socket.create_connection(('127.0.0.1', int(url.rsplit(':', 1)[1])), timeout=.1)

    def test_close_replay_is_stable_no_second_stop(self):
        host = self.make()
        host.open(object())
        first = host.close()
        count = len(self.events)
        first['status'] = 'edited'
        self.assertEqual(host.close()['status'], 'STOPPED')
        self.assertEqual(len(self.events), count)

    def test_no_reopen_after_close(self):
        host = self.make()
        host.open(object())
        host.close()
        with self.assertRaisesRegex(HTTPBlocked, 'single_use'):
            host.open(object())

    def test_denied_ownership_does_not_bind(self):
        calls = []
        host = self.make(register=lambda _: False, factory=lambda *a: calls.append(a))
        with self.assertRaisesRegex(HTTPBlocked, 'owner_unregistered'):
            host.open(object())
        self.assertEqual(calls, [])
        self.assertEqual(host.close()['status'], 'STOPPED')

    def test_record_failure_before_bind_has_no_listener(self):
        def record(event):
            if event.get('phase') == 'before_bind':
                raise OSError('synthetic-secret-must-not-be-exported')
        host = self.make(record=record)
        with self.assertRaisesRegex(HTTPBlocked, '^http_record_failed$'):
            host.open(object())
        result = host.close()
        self.assertIsNone(host.server)
        self.assertEqual(result['status'], 'INCOMPLETE')
        self.assertNotIn('secret', json.dumps(result))

    def test_failure_after_bind_closes_partial_listener(self):
        def record(event):
            if event.get('phase') == 'bound':
                raise OSError()
        host = self.make(record=record)
        with self.assertRaises(HTTPBlocked):
            host.open(object())
        self.assertIsNone(host.thread)
        result = host.close()
        self.assertTrue(result['listener_closed'])
        self.assertEqual(result['status'], 'INCOMPLETE')

    def test_failure_after_start_closes_owned_thread(self):
        def record(event):
            if event.get('phase') == 'started':
                raise OSError()
        host = self.make(record=record)
        with self.assertRaises(HTTPBlocked):
            host.open(object())
        result = host.close()
        self.assertTrue(result['serve_thread_stopped'])
        self.assertTrue(result['listener_closed'])
        self.assertEqual(result['status'], 'INCOMPLETE')

    def test_pending_handler_blocks_complete_stop_and_does_not_reset_after_drain(self):
        host = self.make(mode='blocked', timeout=.08)
        url = host.open(object())
        sock = socket.create_connection(('127.0.0.1', int(url.rsplit(':', 1)[1])), timeout=1)
        try:
            sock.sendall(b'GET / HTTP/1.0\r\n\r\n')
            self.assertTrue(self.started.wait(1))
            start = time.monotonic()
            result = host.close()
            self.assertLess(time.monotonic()-start, .5)
            self.assertEqual(result['status'], 'INCOMPLETE')
            self.assertEqual(result['pending_requests'], 1)
            self.release.set()
            self.assertEqual(host.close(), result)
        finally:
            sock.close()

    def test_incomplete_request_socket_is_interrupted(self):
        host = self.make()
        url = host.open(object())
        sock = socket.create_connection(('127.0.0.1', int(url.rsplit(':', 1)[1])), timeout=1)
        try:
            sock.sendall(b'GET / HTTP/1.0\r\n')
            deadline = time.monotonic()+1
            with host.lock:
                while not host.pending and time.monotonic() < deadline:
                    host.lock.wait(.01)
            self.assertTrue(host.pending)
            result = host.close()
            self.assertEqual(result['status'], 'STOPPED', result)
        finally:
            sock.close()

    def test_stop_recorder_failure_does_not_skip_closure_or_replace_primary(self):
        primary = RuntimeError('private-original')
        def record(event):
            if event.get('phase', '').startswith('stop'):
                raise ValueError('private-secondary')
        host = self.make(record=record)
        host.open(object())
        result = host.close(primary)
        self.assertEqual(str(primary), 'private-original')
        self.assertEqual(primary._http_stop_status, 'INCOMPLETE')
        self.assertTrue(result['listener_closed'])
        self.assertTrue(result['serve_thread_stopped'])
        self.assertNotIn('private', json.dumps(result))

    def test_foreign_endpoint_rejected_without_start(self):
        def factory(app, port):
            server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), http.server.BaseHTTPRequestHandler)
            server.server_address = ('0.0.0.0', server.server_port)
            return server
        host = self.make(factory=factory)
        with self.assertRaisesRegex(HTTPBlocked, 'loopback_required'):
            host.open(object())
        self.assertIsNone(host.thread)
        self.assertTrue(host.close()['listener_closed'])

    def test_invalid_deadlines(self):
        for value in (0, -1, 6, float('nan'), float('inf'), True):
            with self.subTest(value=value), self.assertRaises(HTTPBlocked):
                self.make(timeout=value)

    def test_thread_start_failure_does_not_prevent_partial_listener_close(self):
        host = self.make()
        with patch.object(threading.Thread, 'start', side_effect=RuntimeError('synthetic')):
            with self.assertRaises(RuntimeError): host.open(object())
        result = host.close()
        self.assertTrue(result['listener_closed'])
        self.assertTrue(result['serve_thread_stopped'])

    def test_shutdown_start_failure_closes_listener_but_cannot_claim_stop(self):
        host = self.make(timeout=.05)
        host.open(object())
        with patch.object(threading.Thread, 'start', side_effect=RuntimeError('synthetic')):
            result = host.close()
        self.assertTrue(result['listener_closed'])
        self.assertEqual(result['status'], 'INCOMPLETE')
        self.assertIn('shutdown_thread_start', result['failure_phases'])
        # Test-only explicit release of our fixture's failed stop. No reclassification.
        host.server.shutdown()
        host.thread.join(1)

    def test_final_receipt_failure_is_incomplete_even_when_stopped(self):
        def record(event):
            if event['schema'] == 'registration12-http-stop-v1': raise OSError('synthetic')
        host = self.make(record=record)
        host.open(object())
        result = host.close()
        self.assertEqual(result['status'], 'INCOMPLETE')
        self.assertIn('record_terminal', result['failure_phases'])
        self.assertTrue(result['listener_closed'])

    def test_factory_failure_never_claims_an_unobserved_resource_absent(self):
        def factory(*args): raise OSError('synthetic')
        host = self.make(factory=factory)
        with self.assertRaises(OSError): host.open(object())
        self.assertEqual(host.close()['status'], 'INCOMPLETE')

    def test_concurrent_close_is_serialized_with_one_terminal_receipt(self):
        host = self.make()
        host.open(object())
        outputs = []
        threads = [threading.Thread(target=lambda: outputs.append(host.close())) for _ in range(2)]
        for thread in threads: thread.start()
        for thread in threads: thread.join(2)
        self.assertEqual(len(outputs), 2)
        self.assertEqual(outputs[0], outputs[1])
        self.assertEqual(len([e for e in self.events if e['schema'] == 'registration12-http-stop-v1']), 1)

    def test_close_during_blocked_factory_never_allows_late_listener(self):
        entered, release = threading.Event(), threading.Event()
        outcomes = []
        def factory(app, port):
            entered.set()
            release.wait(2)
            return http.server.ThreadingHTTPServer(('127.0.0.1', 0), http.server.BaseHTTPRequestHandler)
        host = self.make(factory=factory, timeout=.1)
        def opening():
            try: outcomes.append(host.open(object()))
            except HTTPBlocked as error: outcomes.append(str(error))
        worker = threading.Thread(target=opening)
        worker.start()
        try:
            self.assertTrue(entered.wait(1))
            result = host.close()
            self.assertEqual(result['status'], 'INCOMPLETE')
            self.assertFalse(result['opening_finished'])
        finally:
            release.set(); worker.join(1)
        self.assertEqual(outcomes, ['http_open_cancelled'])
        self.assertEqual(host.server.socket.fileno(), -1)
        self.assertIsNone(host.thread)
        self.assertEqual(host.close(), result)

    def test_stalled_stop_recording_never_blocks_safety_close_or_late_promotes(self):
        for stop_phase in ('stop_started', 'stop_observed', 'terminal'):
            with self.subTest(stop_phase=stop_phase):
                entered, release = threading.Event(), threading.Event()
                saved = []
                def record(event):
                    if event.get('phase', 'terminal') == stop_phase:
                        entered.set(); release.wait(2)
                    saved.append(event)
                host = self.make(record=record, timeout=.12)
                host.open(object())
                primary = RuntimeError('primary')
                started = time.monotonic()
                result = host.close(primary)
                try:
                    self.assertLess(time.monotonic()-started, .6)
                    self.assertTrue(entered.is_set())
                    self.assertTrue(result['listener_closed'])
                    self.assertTrue(result['serve_thread_stopped'])
                    self.assertEqual(result['status'], 'INCOMPLETE')
                    self.assertEqual(primary._http_stop_status, 'INCOMPLETE')
                finally:
                    release.set(); host.record_thread.join(1)
                self.assertEqual(host.close(), result)
                self.assertFalse(any(e.get('status') == 'STOPPED' for e in saved))


if __name__ == '__main__':
    unittest.main()
