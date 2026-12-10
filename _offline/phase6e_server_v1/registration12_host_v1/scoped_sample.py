"""Independent, explicitly read-only registration12 sampler, initially unmounted.

Reuses exact PAIR_SQL supplied from registration_proof and protocol.Session.
Only an admitted operator supplies connection, evidence and source providers.
No connection string, credentials, query rows or exception text in diagnostics.
"""
import copy
import hashlib
import json
import re
import threading
import uuid

PAIR_QUERY_SHA256 = '2176b3895c8d9afb1ad1f7454368bee39470431c1fc243078ab92b12d0fdf433'


class SampleBlocked(RuntimeError):
    pass


def encoded(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False) + '\n').encode()


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


class ScopedSample:
    def __init__(self, *, binding, workspace, request_ids, pair_sql, pair_sql_sha256,
                 connect, protocol, observer, lifecycle_observer, verify_sources,
                 save_new, read_back):
        if (type(binding) is not dict or set(binding) != {'run_id', 'source_commit', 'source_sha256', 'register_sha256'}
                or not all(callable(v) for v in (connect, observer, lifecycle_observer, verify_sources, save_new, read_back))):
            raise SampleBlocked('sample_configuration')
        for value in (binding['run_id'], workspace, *request_ids):
            if type(value) is not str or str(uuid.UUID(value)) != value:
                raise SampleBlocked('sample_identity')
        if (not re.fullmatch('[a-f0-9]{40}', binding['source_commit']) or
                not all(re.fullmatch('[a-f0-9]{64}', binding[k]) for k in ('source_sha256', 'register_sha256')) or
                type(pair_sql) is not str or sha(pair_sql.encode()) != pair_sql_sha256 or
                pair_sql_sha256 != PAIR_QUERY_SHA256 or
                not 1 <= len(set(request_ids)) <= 8 or len(set(request_ids)) != len(request_ids)):
            raise SampleBlocked('sample_binding')
        self.binding = copy.deepcopy(binding)
        self.workspace = workspace
        self.requests = frozenset(request_ids)
        self.query = pair_sql
        self.query_sha = pair_sql_sha256
        self.connect, self.protocol = connect, protocol
        self.observer, self.lifecycle = observer, lifecycle_observer
        self.verify_sources, self.save_new, self.read_back = verify_sources, save_new, read_back
        self.lock = threading.Lock()
        self.used = 0
        self.failed = False
        self.connections = []

    def __repr__(self):
        return '<ScopedSample exact-workspace read-only independent-connection>'

    def _save(self, name, value):
        raw = encoded(value)
        if len(raw) > 32768:
            raise SampleBlocked('sample_export_limit')
        reference = sha(raw)
        if self.save_new(name, raw) != reference or self.read_back(name) != raw:
            raise SampleBlocked('sample_evidence_readback')
        return reference

    def __call__(self, workspace, request_id, *, step):
        if not self.lock.acquire(blocking=False):
            raise SampleBlocked('sample_parallel')
        connection = session = None
        primary = None
        begun = False
        envelope = None
        phase = 'scope'
        try:
            if (self.failed or workspace != self.workspace or request_id not in self.requests or
                    type(step) is not str or not re.fullmatch('[a-z_]{1,48}', step) or self.used >= 11):
                raise SampleBlocked('sample_scope_or_budget')
            phase = 'sources'
            if self.verify_sources(self.binding, self.query_sha) is not True:
                raise SampleBlocked('sample_sources')
            self.used += 1
            sample_id = str(uuid.uuid4())
            envelope = {'binding': {**self.binding, 'workspace': workspace, 'step': step},
                        'request_id': request_id, 'sample_id': sample_id, 'ordinal': self.used,
                        'query_sha256': self.query_sha}
            phase = 'intent'
            self._save(sample_id + '-intent.json', {**envelope, 'status': 'INTENT_ONLY'})
            phase = 'connect'
            self.lifecycle({'sample_id': sample_id, 'phase': 'connect_started'})
            connection = self.connect()
            if any(previous is connection for previous in self.connections):
                raise SampleBlocked('sample_connection_reused')
            self.connections.append(connection)
            self.lifecycle({'sample_id': sample_id, 'phase': 'connect_returned'})
            session = self.protocol.Session(connection, self.observer, 'registration12_independent_sample',
                                            _call_id=sample_id)
            begun = True  # Unknown BEGIN outcome still needs a rollback attempt.
            phase = 'begin'
            session.execute('BEGIN TRANSACTION READ ONLY')
            phase = 'read_only'
            read_only = session.execute('SHOW transaction_read_only').fetchone()
            if read_only != {'transaction_read_only': 'on'}:
                raise SampleBlocked('sample_read_only_unconfirmed')
            phase = 'scoped_query'
            sample = session.execute(self.query, [workspace]*5 + [request_id]).fetchone()
            phase = 'sample_validation'
            if (type(sample) is not dict or set(sample) != {'state_sha', 'version', 'revisions', 'requests', 'writes'} or
                    not isinstance(sample.get('state_sha'), str) or not re.fullmatch('[a-f0-9]{64}', sample['state_sha']) or
                    any(type(sample[k]) is not int or sample[k] < 0 for k in ('version', 'revisions', 'requests')) or
                    type(sample['writes']) is not list or len(sample['writes']) > 3):
                raise SampleBlocked('sample_shape')
            for row in sample['writes']:
                if (type(row) is not dict or set(row) != {'id', 'table', 'operation', 'key_sha', 'xid', 'actor_sha'} or
                        type(row['id']) is not int or row['id'] < 1 or
                        row['table'] not in {'fmz6e_integration_private.'+v for v in ('workspaces', 'revisions', 'requests')} or
                        row['operation'] not in ('INSERT', 'UPDATE', 'DELETE') or
                        not all(type(row[k]) is str and re.fullmatch('[a-f0-9]{64}', row[k]) for k in ('key_sha', 'actor_sha')) or
                        type(row['xid']) not in (str, int) or not re.fullmatch('[0-9]{1,20}', str(row['xid']))):
                    raise SampleBlocked('sample_audit_shape')
            sample = copy.deepcopy(sample)
        except BaseException as error:
            primary = error
            self.failed = True
        finally:
            if begun and session is not None:
                try:
                    session.execute('ROLLBACK')
                except BaseException as error:
                    self.failed = True
                    if primary is None: primary = error; phase = 'rollback'
                    else: self.protocol._secondary(primary, 'sample_rollback', error)
            if connection is not None:
                try:
                    # Preserve existing close lifecycle metadata and primary error behavior.
                    self.protocol._close_observed(connection, self.lifecycle,
                        session.call_id if session else sample_id, session.ordinal if session else 0)
                except BaseException as error:
                    self.failed = True
                    if primary is None: primary = error; phase = 'close'
                    else: self.protocol._secondary(primary, 'sample_close', error)
            try:
                if primary is not None:
                    if envelope is not None:
                        try:
                            self._save(sample_id + '-failure.json', {**envelope,
                                'complete': False, 'phase': phase, 'status': 'INCOMPLETE'})
                        except BaseException as error:
                            self.protocol._secondary(primary, 'sample_failure_record', error)
                    raise primary
                result = {**envelope, 'complete': True, 'transaction_read_only': True,
                          'rolled_back': True, 'driver_close_returned': True,
                          'independent_backend_terminal_proven': False, 'sample': sample}
                result['reference'] = self._save(sample_id + '-sample.json', result)
                return result
            except BaseException:
                self.failed = True
                raise
            finally:
                self.lock.release()
