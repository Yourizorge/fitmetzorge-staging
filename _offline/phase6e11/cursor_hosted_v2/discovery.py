"""Bounded numeric discovery for utility query IDs; no query text or OID assumptions."""
import hashlib
import json
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'cursor_v2'))
import adapter
from guard import Stop, save, digest

t = adapter.prior
base = adapter.base

# This is a new, separately tested numeric observer, not an edit of the sealed reader.
def discovery_sql():
    sql = base.stats_sql('0', '0')
    original = "and queryid in ('0'::bigint,'0'::bigint,'5460595621698287739'::bigint,'5197431765113000632'::bigint)"
    if sql.count(original) != 1:
        raise Stop('sealed_reader_shape_changed')
    sql = sql.replace(original, "and userid=(select oid from pg_roles where rolname=current_user) and toplevel")
    return sql.replace('/* fmz6e11:qv1:query_counters */', '/* fmz6e11:qv1:utility_numeric_discovery */')


def unique_change(before, after, observer):
    candidates = []
    for row in after['statements']:
        qid = row['queryid']
        if qid == observer:
            continue
        old = base.one(before, qid)
        if row['calls'] != (old['calls'] if old else 0):
            candidates.append(qid)
    if len(candidates) != 1:
        raise Stop('utility_numeric_identity_ambiguous')
    return candidates[0]


class HostedCursor(adapter.Cursor):
    def __init__(self, *args):
        super().__init__(*args)
        self.discovered = {}
        self.discovery_profiles = []

    def sample_discovery(self):
        rows = self.command(discovery_sql(), 'utility_numeric_discovery')
        value = base.decode(rows, base.STAT_COLUMNS, ['statements', 'stats_info', 'background', 'health'])
        if (value['version'] != '170006' or len(value['statements']) > 5000 or
            len(json.dumps(value).encode()) > 4*1024*1024 or
            value['health']['long_active'] or value['health']['io_waiting']):
            raise Stop('discovery_shape_or_health')
        return value

    def utility(self, sql, qid, name, before=None, page_size=None):
        if qid is None:
            same_sql = [b for b in self.discovered.values() if b['sql_sha256'] == hashlib.sha256(sql.encode()).hexdigest()]
            if same_sql:
                qid = same_sql[0]['queryid']
        if qid is not None:
            return super().utility(sql, qid, name, before, page_size)
        if before is not None or self.pending is not None:
            raise Stop('discovery_order')
        if self.last_reduce:
            frame, start, old_name = self.last_reduce
            frame['local_reduce_interval_seconds'] = time.monotonic() - start
            save(self.path / (old_name + '-reduction.json'), {
                'seconds': frame['local_reduce_interval_seconds'], 'frame_sha256': digest(frame)})
            self.last_reduce = None
        observer = self.bind(discovery_sql(), 'utility_numeric_observer')
        before = self.sample_discovery()
        self.pending = name
        self.ledger.event('before_saved', pair=name, sha256=digest(before))
        self.ledger.event('action_started', pair=name)
        started = time.monotonic()
        rows = self.command(sql, name, False)
        frame = t.frame(rows, self.db.terminal_count, page_size, len(self.plan)) if page_size else {
            'rows': len(rows), 'terminal_count': self.db.terminal_count}
        frame.update(transport_seconds=time.monotonic()-started,
                     sql_sha256=hashlib.sha256(sql.encode()).hexdigest())
        save(self.path / (name + '-frame.json'), frame)
        self.ledger.event('action_confirmed', pair=name, sha256=digest(frame))
        after = self.sample_discovery()
        self.ledger.event('after_saved', pair=name, sha256=digest(after))
        actual_qid = unique_change(before, after, observer)
        utility_profile = adapter.classify(base.profile(before, after, actual_qid), 2500)
        observer_profile = adapter.classify(base.profile(before, after, observer), 1000)
        save(self.path / (name + '-profile.json'), utility_profile)
        save(self.path / (name + '-discovery-reader-profile.json'), observer_profile)
        if not utility_profile['acceptable'] or not observer_profile['acceptable']:
            raise Stop('discovery_own_load')
        closing = base.closing_sql(after, observer)
        closing_qid = self.bind(closing, 'discovery_closing_witness')
        witness_rows = self.command('explain (analyze, buffers, verbose, costs false, format json) ' + closing,
                                    'discovery_closing_execution', False)
        witness = base.check_plan(json.loads(witness_rows[0][0]))
        if witness['queryid'] != closing_qid:
            raise Stop('discovery_closing_binding')
        save(self.path / (name + '-discovery-closing.json'), witness)
        binding = {'queryid': actual_qid, 'sql_sha256': hashlib.sha256(sql.encode()).hexdigest(),
                   'discovery_before_sha256': digest(before), 'discovery_after_sha256': digest(after)}
        save(self.path / (name + '-observed-binding.json'), binding)
        self.discovered[name] = binding
        self.discovery_profiles.append(observer_profile)
        self.profiles.append(utility_profile)
        self.ledger.event('pair_validated', pair=name, sha256=digest(utility_profile))
        self.pending = None
        self.ledger.event('next_step_allowed', pair=name)
        frame.update(server_ms=utility_profile['delta']['total_exec_time'], queryid=actual_qid,
                     process_peak_bytes=t.process_counters(__import__('os').getpid())['peak_working_set_bytes'])
        if frame['process_peak_bytes'] > t.MAX_MEMORY:
            raise Stop('memory_budget')
        if page_size:
            self.last_reduce = (frame, time.monotonic(), name)
        # The next utility must use its own tightly scoped observer sample.
        return rows, None, frame
