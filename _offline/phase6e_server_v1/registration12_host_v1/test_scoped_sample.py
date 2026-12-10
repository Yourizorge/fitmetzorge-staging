"""Original query and Session with explicit fake connection; no database run."""
import ast
import copy
import hashlib
import json
import pathlib
import sys
import unittest
import uuid

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
import protocol
from scoped_sample import ScopedSample, SampleBlocked

TREE = ast.parse((HERE.parent / 'registration_proof.py').read_text(encoding='utf-8'))
QUERY = next(ast.literal_eval(n.value) for n in TREE.body if isinstance(n, ast.Assign)
             and isinstance(n.targets[0], ast.Name) and n.targets[0].id == 'PAIR_SQL')


class Cursor:
    def __init__(self, value): self.value = value
    def fetchone(self): return copy.deepcopy(self.value)


class Connection:
    def __init__(self):
        self.calls = []
        self.closed = False
        self.read_only = 'on'
        self.errors = {}
        self.sample = {'state_sha': 'a'*64, 'version': 0, 'revisions': 1, 'requests': 0, 'writes': []}
    def execute(self, query, parameters=None):
        self.calls.append((query, parameters))
        if query in self.errors: raise self.errors[query]
        return Cursor({'transaction_read_only': self.read_only} if query.startswith('SHOW') else self.sample)
    def close(self):
        self.closed = True
        if 'close' in self.errors: raise self.errors['close']


class Tests(unittest.TestCase):
    def make(self, **kw):
        self.conn = Connection()
        self.opens = 0
        self.events = []
        self.life = []
        self.saved = {}
        self.workspace = str(uuid.uuid4())
        self.request = str(uuid.uuid4())
        def connect(): self.opens += 1; return self.conn
        def save(name, raw):
            self.assertNotIn(name, self.saved)
            self.saved[name] = raw
            return hashlib.sha256(raw).hexdigest()
        args = dict(binding={'run_id': str(uuid.uuid4()), 'source_commit': 'b'*40,
                             'source_sha256': 'c'*64, 'register_sha256': 'd'*64},
                    workspace=self.workspace, request_ids=[self.request], pair_sql=QUERY,
                    pair_sql_sha256=hashlib.sha256(QUERY.encode()).hexdigest(), connect=connect,
                    protocol=protocol, observer=self.events.append, lifecycle_observer=self.life.append,
                    verify_sources=lambda *a: True, save_new=save, read_back=self.saved.__getitem__)
        args.update(kw)
        return ScopedSample(**args)

    def sample(self, sampler):
        return sampler(self.workspace, self.request, step='register')

    def test_exact_original_query_read_only_check_rollback_close_and_readback(self):
        sampler = self.make()
        result = self.sample(sampler)
        self.assertEqual([q for q, _ in self.conn.calls],
                         ['BEGIN TRANSACTION READ ONLY', 'SHOW transaction_read_only', QUERY, 'ROLLBACK'])
        self.assertEqual(self.conn.calls[2][1], [self.workspace]*5+[self.request])
        self.assertTrue(self.conn.closed)
        self.assertEqual(len([e for e in self.events if e['phase'] == 'started']), 4)
        self.assertEqual(len({e['call_id'] for e in self.events}), 1)
        self.assertEqual({e['call_id'] for e in self.events}, {result['sample_id']})
        self.assertEqual({e.get('sample_id', e.get('session_id')) for e in self.life}, {result['sample_id']})
        self.assertEqual(len(self.saved), 2)
        self.assertTrue(result['complete'] and result['transaction_read_only'] and result['rolled_back'])
        self.assertTrue(result['driver_close_returned'])
        self.assertFalse(result['independent_backend_terminal_proven'])
        self.assertNotIn('connection_closed', result)
        self.assertEqual(result['reference'], hashlib.sha256(self.saved[result['sample_id']+'-sample.json']).hexdigest())

    def test_read_only_off_stops_before_scoped_query_and_records_failure(self):
        sampler = self.make()
        self.conn.read_only = 'off'
        with self.assertRaisesRegex(SampleBlocked, 'read_only_unconfirmed'): self.sample(sampler)
        self.assertNotIn(QUERY, [q for q, _ in self.conn.calls])
        self.assertEqual(self.conn.calls[-1][0], 'ROLLBACK')
        self.assertTrue(self.conn.closed)
        failure = json.loads(next(raw for name, raw in self.saved.items() if name.endswith('-failure.json')))
        self.assertEqual(failure['phase'], 'read_only')
        self.assertFalse(failure['complete'])

    def test_other_workspace_or_request_never_connects(self):
        for field in ('workspace', 'request'):
            sampler = self.make()
            with self.assertRaises(SampleBlocked):
                sampler(str(uuid.uuid4()) if field == 'workspace' else self.workspace,
                        str(uuid.uuid4()) if field == 'request' else self.request, step='register')
            self.assertEqual(self.opens, 0)

    def test_source_failure_never_connects(self):
        sampler = self.make(verify_sources=lambda *a: False)
        with self.assertRaisesRegex(SampleBlocked, 'sample_sources'): self.sample(sampler)
        self.assertEqual(self.opens, 0)

    def test_self_consistent_but_different_query_cannot_replace_scoped_original(self):
        other = 'select synthetic_unscoped_content'
        with self.assertRaisesRegex(SampleBlocked, 'sample_binding'):
            self.make(pair_sql=other, pair_sql_sha256=hashlib.sha256(other.encode()).hexdigest())
        self.assertEqual(self.opens, 0)

    def test_unknown_begin_still_rolls_back_closes_and_blocks_retry(self):
        sampler = self.make()
        error = TimeoutError('private')
        self.conn.errors['BEGIN TRANSACTION READ ONLY'] = error
        with self.assertRaises(TimeoutError) as caught: self.sample(sampler)
        self.assertIs(caught.exception, error)
        self.assertEqual(self.conn.calls[-1][0], 'ROLLBACK')
        self.assertTrue(self.conn.closed)
        with self.assertRaises(SampleBlocked): self.sample(sampler)
        self.assertEqual(self.opens, 1)
        self.assertNotIn('private', str(self.saved))

    def test_query_primary_survives_rollback_and_close_failures(self):
        sampler = self.make()
        original = TimeoutError('primary')
        self.conn.errors = {QUERY: original, 'ROLLBACK': OSError('rollback'), 'close': OSError('close')}
        with self.assertRaises(TimeoutError) as caught: self.sample(sampler)
        self.assertIs(caught.exception, original)
        self.assertEqual([e['phase'] for e in protocol.secondary_failures(original)], ['sample_rollback', 'sample_close'])
        self.assertTrue(self.conn.closed)
        self.assertFalse(any(name.endswith('-sample.json') for name in self.saved))

    def test_missing_corrupt_extra_or_oversized_audit_never_exports_complete(self):
        for change in (lambda s: s.update(version=None), lambda s: s.update(extra='private'),
                       lambda s: s.update(writes=[{}]*4), lambda s: s.update(writes=[{}]),
                       lambda s: s.update(state_sha='not-a-hash')):
            sampler = self.make()
            change(self.conn.sample)
            with self.assertRaises(SampleBlocked): self.sample(sampler)
            self.assertTrue(self.conn.closed)
            self.assertFalse(any(name.endswith('-sample.json') for name in self.saved))

    def test_failed_intent_persistence_prevents_connection(self):
        sampler = self.make(read_back=lambda _: b'wrong')
        with self.assertRaisesRegex(SampleBlocked, 'sample_evidence_readback'): self.sample(sampler)
        self.assertEqual(self.opens, 0)

    def test_failed_terminal_readback_stays_closed_and_blocks_further_samples(self):
        def read(name): return b'wrong' if name.endswith('-sample.json') else self.saved[name]
        sampler = self.make(read_back=read)
        with self.assertRaises(SampleBlocked): self.sample(sampler)
        self.assertTrue(self.conn.closed)
        with self.assertRaises(SampleBlocked): self.sample(sampler)
        self.assertEqual(self.opens, 1)

    def test_cap_11_samples_and_44_explicit_commands_not_total_sql_bound(self):
        sampler = self.make()
        calls = []
        for _ in range(11):
            self.conn = Connection()
            self.sample(sampler)
            calls.extend(self.conn.calls)
        with self.assertRaises(SampleBlocked): self.sample(sampler)
        self.assertEqual(self.opens, 11)
        self.assertEqual(len(calls), 44)
        self.assertEqual(len(self.saved), 22)

    def test_reused_connection_is_not_independent_measurement(self):
        sampler = self.make()
        self.sample(sampler)
        with self.assertRaisesRegex(SampleBlocked, 'connection_reused'): self.sample(sampler)
        self.assertEqual(len(self.conn.calls), 4)

    def test_close_failure_prevents_completed_receipt(self):
        sampler = self.make()
        self.conn.errors['close'] = OSError('private')
        with self.assertRaises(OSError): self.sample(sampler)
        self.assertFalse(any(name.endswith('-sample.json') for name in self.saved))


if __name__ == '__main__': unittest.main()
