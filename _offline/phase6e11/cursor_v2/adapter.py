"""Owner-approved load classification; sealed cursor/reference sources stay intact."""
import hashlib
import json
import os
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / 'cursor_v1'))
import transfer as prior
from guard import Stop, save, digest

base = prior.old.s.base
POLICY = 'logical-preservation-and-zero-query-spill-v2'


def classify(result, ceiling_ms=2500):
    delta = result['delta']
    required = ('temp_blks_read', 'temp_blks_written', 'shared_blks_dirtied',
                'shared_blks_written', 'local_blks_written', 'wal_bytes', 'total_exec_time')
    if any(k not in delta or delta[k] < 0 for k in required):
        raise Stop('incomplete_or_invalid_numeric_profile')
    return {**result, 'policy': POLICY,
            'acceptable': delta['temp_blks_read'] == delta['temp_blks_written'] == 0
                          and delta['total_exec_time'] <= ceiling_ms,
            'statement_ceiling_ms': 5000, 'admission_ceiling_ms': ceiling_ms,
            'logical_preservation_proven_by_profile': False,
            'physical_activity_not_logical_drift': {k: delta[k] for k in
                ('shared_blks_dirtied', 'shared_blks_written', 'local_blks_written', 'wal_bytes')}}


def sources():
    result = prior.sources()
    for file in sorted(HERE.glob('*.py')):
        result[file.relative_to(ROOT).as_posix()] = hashlib.sha256(file.read_bytes()).hexdigest()
    return result


class Cursor(prior.Cursor):
    def __init__(self, *args):
        super().__init__(*args)
        self.v2_sources = sources()
        save(self.path / 'v2-sources.json', self.v2_sources)
        self.last_reduce = None

    def validated(self, before, after, qid, name, ceiling=2500):
        result = classify(base.profile(before, after, qid), ceiling)
        save(self.path / (name + '-profile.json'), result)
        if not result['acceptable']:
            raise Stop('own_query_spill' if result['delta']['temp_blks_written'] or
                       result['delta']['temp_blks_read'] else 'own_query_latency')
        self.profiles.append(result)
        self.ledger.event('pair_validated', pair=name, sha256=digest(result))
        self.pending = None
        self.ledger.event('next_step_allowed', pair=name)
        return result

    def utility(self, sql, qid, name, before=None, page_size=None):
        if self.last_reduce:
            frame, start, previous_name = self.last_reduce
            frame['local_reduce_interval_seconds'] = time.monotonic() - start
            save(self.path / (previous_name + '-reduction.json'), {
                'seconds': frame['local_reduce_interval_seconds'], 'frame_sha256': digest(frame)})
            self.last_reduce = None
        if self.pending is not None:
            raise Stop('previous_pair_incomplete')
        if self.sid is None:
            self.sid = self.bind(base.stats_sql(qid), 'reader')
            if self.bind(base.stats_sql(qid, self.sid), 'reader_bound') != self.sid:
                raise Stop('reader_identity')
        if before is None:
            before = self.counters(qid)
        self.pending = name
        self.ledger.event('before_saved', pair=name, sha256=digest(before))
        self.ledger.event('action_started', pair=name)
        started = time.monotonic()
        rows = self.command(sql, name, False)
        seconds = time.monotonic() - started
        frame = prior.frame(rows, self.db.terminal_count, page_size, len(self.plan)) if page_size else {
            'rows': len(rows), 'terminal_count': self.db.terminal_count}
        memory = prior.process_counters(os.getpid())
        if not memory['available'] or memory['peak_working_set_bytes'] > prior.MAX_MEMORY:
            raise Stop('memory_budget')
        frame.update(transport_seconds=seconds, process_peak_bytes=memory['peak_working_set_bytes'],
                     sql_sha256=hashlib.sha256(sql.encode()).hexdigest(), queryid=qid)
        save(self.path / (name + '-frame.json'), frame)
        self.ledger.event('action_confirmed', pair=name, sha256=digest(frame))
        after = self.counters(qid)
        self.ledger.event('after_saved', pair=name, sha256=digest(after))
        result = self.validated(before, after, qid, name)
        frame.update(server_ms=result['delta']['total_exec_time'], commands_so_far=self.ledger.queries)
        if page_size:
            self.last_reduce = (frame, time.monotonic(), name)
        return rows, after, frame

    def measured(self, sql, name):
        if self.pending is not None or not self.readonly_started:
            raise Stop('previous_pair_or_readonly')
        qid = self.bind(sql, name)
        if self.sid is None:
            self.sid = self.bind(base.stats_sql(qid), 'reader')
        if self.bind(base.stats_sql(qid, self.sid), 'reader_bound') != self.sid:
            raise Stop('reader_parameter_identity')
        before = self.counters(qid)
        self.pending = name
        self.ledger.event('before_saved', pair=name, sha256=digest(before))
        self.ledger.event('action_started', pair=name)
        rows = self.command(sql, name)
        self.ledger.event('action_confirmed', pair=name, sha256=digest(rows))
        after = self.counters(qid)
        self.ledger.event('after_saved', pair=name, sha256=digest(after))
        self.validated(before, after, qid, name, 1000)
        return rows

    def close_proof(self):
        if self.pending is not None or len(self.readings) < 2:
            raise Stop('missing_measurement_pair')
        observer = classify(base.profile(self.readings[0], self.readings[-1], self.sid,
                            expected_calls=len(self.readings)-1), 1000)
        save(self.path / 'reader-profile.json', observer)
        if not observer['acceptable']:
            raise Stop('reader_query_load')
        sql = base.closing_sql(self.readings[-1], self.sid)
        qid = self.bind(sql, 'closing_witness')
        rows = self.command('explain (analyze, buffers, verbose, costs false, format json) ' + sql,
                            'closing_witness_execution', False)
        witness = base.check_plan(json.loads(rows[0][0]))
        if witness['queryid'] != qid:
            raise Stop('closing_query_binding')
        save(self.path / 'closing-witness.json', witness)
        if sources() != self.v2_sources or base.sources() != self.before_sources:
            raise Stop('source_changed_during_run')
        return {'reader': observer, 'closing': witness, 'profiles': self.profiles,
                'regular_reader_calls': len(self.readings), 'all_reader_calls_covered': True,
                'query_commands': self.ledger.queries, 'automatic_retries': 0,
                'ambient_temp_bytes': self.readings[-1]['background']['temp_bytes'] -
                                      self.readings[0]['background']['temp_bytes'],
                'ambient_exact_attribution': False, 'policy': POLICY}
