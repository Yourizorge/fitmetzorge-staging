"""Bounded adapter for the unchanged text-free reader and synthetic transport."""
import hashlib
import json
import pathlib
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
TARGET = ROOT / '_offline/phase6e11/readiness_v1/targeted'
sys.path.insert(0, str(TARGET))
from query_load import stats_sql, query_identifier, profile, one
from transport import DATASET_SQL, Sink, page_sql
from guard import Stop, save, digest
from fingerprint import Reducer, ROW_HASH, ALGORITHM

READER_SHA = '2f7028628b338a9e067a6854bec763dc181c8a4e0ead1d8d25db22bb94a8176a'
PLANS = [{'name': 'synthetic.rows', 'cohorts': {'protected': 'keep'}}]
STREAM = ('/* fmz6e11:qv1:synthetic_rowhash */\nwith dataset as (' + DATASET_SQL +
    ") select '0'::text," + ROW_HASH + ",case when d.keep then '1' else '0' end "
    "from dataset d cross join lateral (select (d.payload::jsonb)->'note' note,"
    "(d.payload::jsonb)->'weight' weight) t")
META = """/* fmz6e11:qv1:textfree_metadata */
select jsonb_build_object('version',current_setting('server_version_num'),
'database',current_database(),'role',current_user,'readonly',current_setting('transaction_read_only'),
'instance_sha256',encode(sha256(system_identifier::text::bytea),'hex'),
'history_count',(select count(*) from supabase_migrations.schema_migrations))::text
from pg_control_system()"""
STAT_COLUMNS = ['at','version','role_oid','dbid','io_timing','statements','stats_info','background','health']
PAGE_COLUMNS = ['version','encoding','protocol','dataset','cursor','frames','page_count',
                'next_cursor','total_count','terminal_sha256']


def sources():
    paths = [TARGET/'query_load.py', TARGET/'transport.py',
             ROOT/'_offline/phase6e11/fingerprint_v1/fingerprint.py',
             ROOT/'_offline/phase6e11/fingerprint_v1/pq.py',
             ROOT/'_offline/phase6e11/fingerprint_v1/guard.py', *sorted(HERE.glob('*.py'))]
    result = {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
    if result[(TARGET/'query_load.py').relative_to(ROOT).as_posix()] != READER_SHA:
        raise Stop('historical_reader_changed')
    historical = json.loads((ROOT/'docs/PHASE6E11_QUERY_LEVEL_EVIDENCE.json').read_text())
    if historical['source_hashes'][(TARGET/'query_load.py').relative_to(ROOT).as_posix()] != READER_SHA:
        raise Stop('historical_binding')
    return result


def decode(rows, columns, json_columns=(), int_columns=()):
    if len(rows) != 1 or len(rows[0]) != len(columns):
        raise Stop('response_shape')
    value = dict(zip(columns, rows[0]))
    for name in json_columns:
        value[name] = json.loads(value[name])
    for name in int_columns:
        value[name] = int(value[name])
    return value


def closing_sql(last, sid):
    """An instrumented scalar predicate witnesses the final observer's counters.

    EXPLAIN ANALYZE supplies this last command's own buffer counts directly,
    avoiding an infinite chain of unmeasured counter-reader calls.
    """
    row = one(last, sid)
    if row is None:
        raise Stop('observer_missing')
    expectation = {k: row[k] for k in ('role_oid','dbid','queryid','stats_since',
        'temp_blks_read','temp_blks_written')}
    expectation.update(toplevel=True, calls=row['calls']+1)
    expected = json.dumps([expectation], separators=(',', ':')).replace("'", "''")
    reset = json.dumps(last['stats_info'], separators=(',', ':')).replace("'", "''")
    return ('/* fmz6e11:qv1:closing_witness */ select 1 from (' + stats_sql(sid, sid) +
        ") v where v.statements::jsonb @> '" + expected + "'::jsonb "
        "and v.stats_info::jsonb='" + reset + "'::jsonb "
        "and (v.health->>'long_active')::int=0 and (v.health->>'io_waiting')::int=0")


def check_plan(value, expected_rows=1):
    if not isinstance(value, list) or len(value) != 1:
        raise Stop('explain_shape')
    top = value[0]
    root = top['Plan']
    if type(top.get('Query Identifier')) is not int:
        raise Stop('explain_queryid')
    def walk(node):
        if any(node.get(k, 0) != 0 for k in ('Temp Read Blocks','Temp Written Blocks')):
            raise Stop('own_query_temp_io')
        for child in node.get('Plans', []):
            walk(child)
    walk(root)
    if root.get('Actual Rows') != expected_rows or root.get('Actual Loops') != 1:
        raise Stop('closing_counter_witness_failed')
    if top['Execution Time'] > 1000:
        raise Stop('closing_latency')
    return {'queryid': str(top['Query Identifier']), 'actual_rows': root['Actual Rows'],
            'temp_blks_written': root.get('Temp Written Blocks', 0),
            'temp_blks_read': root.get('Temp Read Blocks', 0),
            'execution_ms': top['Execution Time'], 'direct_buffer_witness': True}


class Monitor:
    def __init__(self, db, directory, ledger):
        self.db, self.path, self.ledger = db, directory, ledger
        self.phase = 'admission'
        self.pending = None
        self.readings = []
        self.profiles = []
        self.sid = None
        self.bindings = []
        self.readonly_started = False
        self.before_sources = sources()
        save(self.path/'sources.json', self.before_sources)

    def start_readonly(self):
        if self.readonly_started:raise Stop('duplicate_readonly_transaction')
        self.command('begin read only', 'explicit_readonly_begin')
        self.command("set local stats_fetch_consistency='none'", 'uncached_numeric_metadata')
        self.readonly_started = True

    def finish_readonly(self):
        if self.pending is not None:raise Stop('missing_measurement_pair')
        self.command('rollback', 'readonly_end')
        self.readonly_started = False

    def command(self, sql, name, keep=True):
        self.ledger.phase = self.phase = name
        self.ledger.reserve_query()
        n = self.ledger.queries
        save(self.path/f'{n:03d}-intent.json', {'kind':name, 'sql_sha256':hashlib.sha256(sql.encode()).hexdigest()})
        start = time.monotonic()
        rows = self.db.query(sql, timeout=8)
        if self.db.terminal_count != len(rows):
            raise Stop('terminal_count')
        elapsed = time.monotonic()-start
        save(self.path/f'{n:03d}-result.json', {'rows': rows if keep else None,
            'row_count':len(rows), 'elapsed_seconds':elapsed})
        if elapsed > 5:
            raise Stop('query_wall_limit')
        return rows

    def bind(self, sql, name):
        rows = self.command('explain (verbose, costs false) '+sql, name+'_plan', False)
        qid = query_identifier([{'QUERY PLAN': r[0]} for r in rows])
        binding = {'name':name, 'sql_sha256':hashlib.sha256(sql.encode()).hexdigest(), 'queryid':qid}
        self.bindings.append(binding)
        save(self.path/f'binding-{len(self.bindings):02d}.json', binding)
        return qid

    def counters(self, target):
        rows = self.command(stats_sql(target, self.sid), 'textfree_counters')
        value = decode(rows, STAT_COLUMNS, ['statements','stats_info','background','health'])
        if value['version'] != '170006' or value['health']['long_active'] or value['health']['io_waiting']:
            raise Stop('project_health_or_version')
        self.readings.append(value)
        return value

    def measured(self, sql, name):
        if self.pending is not None:
            raise Stop('previous_pair_incomplete')
        if not self.readonly_started:raise Stop('explicit_readonly_required')
        qid = self.bind(sql, name)
        if self.sid is None:
            self.sid = self.bind(stats_sql(qid), 'reader')
        if self.bind(stats_sql(qid, self.sid), 'reader_bound') != self.sid:
            raise Stop('reader_parameter_identity')
        before = self.counters(qid)
        self.pending = name
        self.ledger.event('before_saved', pair=name, sha256=digest(before))
        self.ledger.event('action_started', pair=name)
        rows = self.command(sql, name)
        self.ledger.event('action_confirmed', pair=name, sha256=digest(rows))
        after = self.counters(qid)
        self.ledger.event('after_saved', pair=name, sha256=digest(after))
        result = profile(before, after, qid)
        save(self.path/(name+'-profile.json'), result)
        if not result['acceptable']:
            raise Stop('own_query_load')
        self.profiles.append(result)
        self.ledger.event('pair_validated', pair=name, sha256=digest(result))
        self.pending = None
        self.ledger.event('next_step_allowed', pair=name)
        return rows

    def close_proof(self):
        if self.pending is not None or len(self.readings) < 2:
            raise Stop('missing_measurement_pair')
        observer = profile(self.readings[0], self.readings[-1], self.sid,
                           expected_calls=len(self.readings)-1)
        save(self.path/'reader-profile.json', observer)
        if not observer['acceptable']:
            raise Stop('reader_query_load')
        sql = closing_sql(self.readings[-1], self.sid)
        qid = self.bind(sql, 'closing_witness')
        rows = self.command('explain (analyze, buffers, verbose, costs false, format json) '+sql,
                            'closing_witness_execution', False)
        witness = check_plan(json.loads(rows[0][0]))
        if witness['queryid'] != qid:
            raise Stop('closing_query_binding')
        save(self.path/'closing-witness.json', witness)
        if sources() != self.before_sources:
            raise Stop('source_changed_during_run')
        return {'reader':observer, 'closing':witness, 'profiles':self.profiles,
            'regular_reader_calls':len(self.readings), 'all_reader_calls_covered':True,
            'query_commands':self.ledger.queries, 'full_database_cycles':0,
            'ambient_temp_bytes': self.readings[-1]['background']['temp_bytes']-
                                  self.readings[0]['background']['temp_bytes'],
            'ambient_exact_attribution':False, 'automatic_retries':0}

    def synthetic(self):
        rows = self.measured(STREAM, 'rowhash_stream')
        reducer = Reducer(PLANS, self.path/'hashes', chunk_rows=8)
        for row in rows:
            reducer.add(row)
        fingerprints = reducer.finish(len(rows))
        sink = Sink(self.path/'pages')
        for i in range(4):
            result = self.measured(page_sql(sink.cursor), 'page_'+str(i))
            value = decode(result, PAGE_COLUMNS, ['frames'], ['cursor','next_cursor'])
            sink.accept([value])
        transport = sink.finish()
        expected = [{'name':'synthetic.rows','cohorts':{}}]
        for name, frames in [('raw',sink.frames),('protected',[r for r in sink.frames if r['keep']])]:
            expected[0]['cohorts'][name] = {'rows':len(frames), 'sha256':
                hashlib.sha256(','.join(sorted(r['h'] for r in frames)).encode()).hexdigest()}
        if fingerprints != expected:
            raise Stop('fingerprint_equivalence')
        save(self.path/'synthetic-fingerprints.json', {'algorithm':ALGORITHM, 'tables':fingerprints,
             'transport':transport, 'equivalent_to_paged_canonical_hashes':True})
        return fingerprints
