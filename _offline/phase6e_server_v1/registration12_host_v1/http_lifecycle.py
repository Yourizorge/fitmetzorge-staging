"""One owned loopback producer; stop evidence is NOT database-cleanup authority.

No listener on import, no credentials, no database/Auth calls. Existing app
handlers are reused. The caller must persist events and independently verify
native connections, workspace dependencies and Auth cleanup before deletion.
"""
import copy
import math
import socket
import threading
import time
import uuid


class HTTPBlocked(RuntimeError):
    pass


class OwnedHTTP:
    def __init__(self, *, run_id, register, record, timeout=2.0, factory=None):
        if (type(run_id) is not str or str(uuid.UUID(run_id)) != run_id or
                not callable(register) or not callable(record) or
                type(timeout) not in (int, float) or not math.isfinite(timeout) or
                not 0 < timeout <= 5):
            raise HTTPBlocked('http_configuration')
        self.run_id = run_id
        self.owner_id = str(uuid.uuid4())
        self.register = register
        self.record = record
        self.timeout = timeout
        self.factory = factory
        self.server = self.thread = self.stop_thread = None
        self.lock = threading.Condition()
        self.close_guard = threading.Lock()
        self.pending = set()
        self.used = self.stopping = False
        self.opening = False
        self.record_thread = None
        self.closed = None
        self.failures = []
        self.request_errors = 0

    def __repr__(self):
        return '<OwnedHTTP loopback-only no-cleanup-authority>'

    def _emit(self, phase):
        with self.lock:
            event = {'schema': 'registration12-http-v1', 'run_id': self.run_id,
                     'owner_id': self.owner_id, 'phase': phase,
                     'pending_requests': len(self.pending)}
        try:
            self.record(event)
        except BaseException:
            with self.lock:
                self.failures.append('record_' + phase)
            raise HTTPBlocked('http_record_failed') from None

    def open(self, app):
        with self.lock:
            if self.used or self.stopping:
                raise HTTPBlocked('http_single_use')
            self.used = True
            self.opening = True
        try:
            return self._open(app)
        finally:
            with self.lock:
                self.opening = False
                self.lock.notify_all()

    def _open(self, app):
        # Ownership is registered before factory construction/bind/start.
        if self.register({'run_id': self.run_id, 'owner_id': self.owner_id,
                          'kind': 'loopback_http'}) is not True:
            raise HTTPBlocked('http_owner_unregistered')
        self._emit('before_bind')
        with self.lock:
            if self.stopping:
                raise HTTPBlocked('http_open_cancelled')
        factory = self.factory
        if factory is None:
            from server import serve
            factory = serve
        try:
            self.server = factory(app, 0)
        except BaseException:
            self.failures.append('factory_failed')
            raise
        with self.lock:
            if self.stopping:
                self.server.server_close()
                raise HTTPBlocked('http_open_cancelled')
        if (self.server.server_address[0] != '127.0.0.1' or
                not 0 < self.server.server_address[1] <= 65535):
            self.failures.append('endpoint')
            self.server.server_close()
            raise HTTPBlocked('http_loopback_required')
        self.server.daemon_threads = True
        self.server.block_on_close = False
        start_request = self.server.process_request
        finish_request = self.server.process_request_thread

        def finish(request, address):
            try:
                finish_request(request, address)
            finally:
                with self.lock:
                    self.pending.discard(request)
                    self.lock.notify_all()

        def start(request, address):
            with self.lock:
                if self.stopping:
                    self.server.shutdown_request(request)
                    return
                # Bound incomplete header/body reads before starting a handler.
                # Windows shutdown alone need not interrupt a concurrent makefile.
                request.settimeout(min(.25, self.timeout))
                self.pending.add(request)
            try:
                start_request(request, address)
            except BaseException:
                with self.lock:
                    self.pending.discard(request)
                    self.failures.append('request_thread_start')
                    self.lock.notify_all()
                self.server.shutdown_request(request)
                raise

        self.server.process_request = start
        self.server.process_request_thread = finish

        def request_error(request, address):
            # Base server prints a full traceback by default. Keep only a count;
            # request outcome must be established by the independent write pair.
            with self.lock:
                self.request_errors += 1
        self.server.handle_error = request_error

        def serve():
            try:
                self.server.serve_forever(poll_interval=0.025)
            except BaseException:
                with self.lock:
                    self.failures.append('serve_loop')
            finally:
                with self.lock:
                    self.lock.notify_all()

        self._emit('bound')
        with self.lock:
            if self.stopping:
                self.server.server_close()
                raise HTTPBlocked('http_open_cancelled')
            self.thread = threading.Thread(target=serve, name='fmz-owned-http', daemon=True)
            try:
                self.thread.start()
            except BaseException:
                self.failures.append('serve_thread_start')
                raise
        self._emit('started')
        with self.lock:
            if self.stopping:
                raise HTTPBlocked('http_open_cancelled')
        return 'http://127.0.0.1:' + str(self.server.server_address[1])

    def close(self, primary=None):
        if not self.close_guard.acquire(timeout=self.timeout):
            return {'status': 'INCOMPLETE', 'failure_phases': ['concurrent_close_pending'],
                    'auth_cleanup_allowed': False, 'database_cleanup_allowed': False}
        try:
            return self._close(primary)
        finally:
            self.close_guard.release()

    def _close(self, primary):
        """Bounded close, also after a partial open. Never authorizes row deletion.

        Failed persistence/timeout remains INCOMPLETE even if a later call finds
        no active request. No implicit retry, join without timeout, or false PASS.
        """
        with self.lock:
            if self.closed is not None:
                return copy.deepcopy(self.closed)
            self.stopping = True
        deadline = time.monotonic() + self.timeout
        # Evidence callbacks cannot run in front of safety shutdown. They are
        # persisted sequentially by one bounded worker after resource closure.
        stop_start = {'schema': 'registration12-http-v1', 'run_id': self.run_id,
                      'owner_id': self.owner_id, 'phase': 'stop_started',
                      'pending_requests': len(self.pending)}
        if self.server is not None:
            if self.thread is not None and self.thread.is_alive():
                def stop():
                    try:
                        self.server.shutdown()
                    except BaseException:
                        with self.lock:
                            self.failures.append('shutdown')
                self.stop_thread = threading.Thread(target=stop, name='fmz-http-stop', daemon=True)
                try:
                    self.stop_thread.start()
                except BaseException:
                    self.failures.append('shutdown_thread_start')
            # Only sockets accepted by this owned listener are interrupted.
            with self.lock:
                requests = tuple(self.pending)
            for request in requests:
                try:
                    request.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
        for thread in (self.thread, self.stop_thread):
            if thread is not None and thread.ident is not None:
                try:
                    thread.join(max(0, deadline - time.monotonic()))
                except BaseException:
                    self.failures.append('join')
        # Closing a live selector first races the serving loop on Windows.
        # Stop it first, but still close the listener if bounded shutdown fails.
        if self.server is not None:
            try:
                self.server.server_close()
            except BaseException:
                self.failures.append('listener_close')
        with self.lock:
            while self.pending and time.monotonic() < deadline:
                self.lock.wait(max(0, deadline - time.monotonic()))
        with self.lock:
            stopped = (not self.opening and not self.pending and
                       all(t is None or not t.is_alive() for t in (self.thread, self.stop_thread)) and
                       (self.server is None or self.server.socket.fileno() == -1))
            observed = {'schema': 'registration12-http-stop-v1',
                           'run_id': self.run_id, 'owner_id': self.owner_id,
                           'status': 'STOPPED' if stopped and not self.failures else 'INCOMPLETE',
                           'listener_closed': self.server is None or self.server.socket.fileno() == -1,
                           'pending_requests': len(self.pending),
                           'request_errors': self.request_errors,
                           'opening_finished': not self.opening,
                           'serve_thread_stopped': self.thread is None or not self.thread.is_alive(),
                           'shutdown_thread_stopped': self.stop_thread is None or not self.stop_thread.is_alive(),
                           'failure_phases': list(dict.fromkeys(self.failures)),
                           'auth_cleanup_allowed': False, 'database_cleanup_allowed': False}
        errors = []
        # A late recorder can persist only observations, never a final STOPPED
        # decision. The owner must use this call's returned/cached outcome.
        entries = [stop_start, {**stop_start, 'phase': 'stop_observed',
                               'pending_requests': observed['pending_requests']},
                   {**observed, 'status': 'OBSERVATION_ONLY', 'final_outcome_required': True}]
        def persist():
            for entry in entries:
                if time.monotonic() >= deadline:
                    errors.append('record_deadline')
                    return
                try:
                    self.record(copy.deepcopy(entry))
                except BaseException:
                    errors.append('record_' + entry.get('phase', 'terminal'))
        self.record_thread = threading.Thread(target=persist, name='fmz-http-stop-record', daemon=True)
        try:
            self.record_thread.start()
            self.record_thread.join(max(0, deadline - time.monotonic()))
        except BaseException:
            errors.append('record_worker')
        if self.record_thread.is_alive():
            errors.append('record_pending')
        observed['recording_finished'] = not self.record_thread.is_alive()
        if errors:
            observed['status'] = 'INCOMPLETE'
            observed['failure_phases'].extend(list(dict.fromkeys(errors)))
        with self.lock:
            self.closed = copy.deepcopy(observed)
            result = copy.deepcopy(self.closed)
        if primary is not None and result['status'] != 'STOPPED':
            # Keep original exception object/message untouched; attach closed metadata only.
            BaseException.__getattribute__(primary, '__dict__')['_http_stop_status'] = 'INCOMPLETE'
        return result
