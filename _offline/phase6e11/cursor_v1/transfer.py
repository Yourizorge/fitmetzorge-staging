"""Bounded digest cursor in one repeatable-read snapshot; no raw rows on disk."""
import hashlib
import json
import math
import os
import pathlib
import re
import sys
import time
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[2]
sys.path.insert(0,str(HERE.parent/'m41_tx_v2'))
import measure as old
from guard import Stop,save,digest
from fingerprint import Reducer,SETTINGS,ALGORITHM
from local_cluster import process_counters

TAG='/* fmz6e11:qv1:cursor */ '
BEGIN='BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
SNAPSHOT=TAG+"""select current_setting('transaction_read_only'),
current_setting('transaction_isolation'),pg_current_snapshot()::text,
current_setting('statement_timeout'),current_setting('pg_stat_statements.track_utility')"""
CANONICAL={**old.CANONICAL,'stats_fetch_consistency':'none'}
CONFIG=TAG+'select '+','.join("set_config('"+k+"','"+v+"',true)" for k,v in CANONICAL.items())
MAX_ROWS=131072
MAX_PAGE_BYTES=1024*1024
MAX_MEMORY=128*1024*1024
MAX_FLAGS=16
MAX_TABLES=153
FETCH_CEILING_MS=2500
CLOSE=TAG+'CLOSE fmz6e11_hashes'


def fetch_sql(size):
    if size not in (2048,4096,8192):raise Stop('unvalidated_fetch_size')
    return TAG+f'FETCH FORWARD {size} FROM fmz6e11_hashes'


def declare_sql(sql):
    return TAG+'DECLARE fmz6e11_hashes NO SCROLL CURSOR WITHOUT HOLD FOR '+sql


def budget(size,rows=MAX_ROWS,cycles=2):
    # Includes the final acknowledged zero-row FETCH, even for a partial tail.
    fetches=math.ceil(rows/size)+1
    return {'fetches_per_cycle':fetches,'fixed_commands_per_cycle':25,
        'commands':cycles*(25+2*fetches),'cycles':cycles,'row_ceiling':rows}


def sources():
    value=old.sources()
    for file in sorted(HERE.glob('*.py')):
        value[file.relative_to(ROOT).as_posix()]=hashlib.sha256(file.read_bytes()).hexdigest()
    return value


def frame(rows,terminal,size,table_count):
    if terminal!=len(rows) or len(rows)>size:raise Stop('incomplete_or_oversized_chunk')
    payload=0
    for row in rows:
        if len(row)!=3 or any(not isinstance(x,str) for x in row):raise Stop('digest_frame_shape')
        index,h,flags=row
        if not index.isdigit() or not 0<=int(index)<table_count:raise Stop('digest_frame_table')
        if not re.fullmatch('[0-9a-f]{64}',h) or not re.fullmatch('[01]{1,16}',flags):
            raise Stop('digest_frame_content')
        payload+=sum(len(x.encode('utf8')) for x in row)
    # PostgreSQL DataRow: type+length+column count+three field lengths.
    wire=payload+19*len(rows)
    if wire>MAX_PAGE_BYTES:raise Stop('chunk_byte_budget')
    return {'rows':len(rows),'payload_bytes':payload,'data_row_bytes':wire,
        'row_digest_sequence_sha256':digest(rows),'terminal_count':terminal}


class Cursor(old.Preservation):
    def command(self,sql,name,keep=True):
        if sql!=BEGIN:return super().command(sql,name,keep)
        if self.began or self.status()!=0:raise Stop('fresh_connection_required')
        self.began=True
        value=old.s.base.Monitor.command(self,sql,name,keep)
        if self.status()!=2:raise Stop('begin_protocol')
        self.commands_bound+=1
        self.ledger.event('protocol_transaction_bound',command=self.ledger.queries,
            sql_sha256=hashlib.sha256(sql.encode()).hexdigest(),before=0,after=2,
            connection_pid=self.connection_pid,transaction_sha256=None)
        return value

    def start_readonly(self):
        self.command(BEGIN,'repeatable_read_readonly_begin')
        self.transaction=old.s.identity(self.command(old.s.CHECK,'immediate_readonly_check'))
        save(self.path/'transaction-confirmed.json',self.transaction)
        self.readonly_started=True
        self.command(CONFIG,'transaction_local_canonicalization')
        self.snapshot=self.command(SNAPSHOT,'snapshot_identity')
        if (len(self.snapshot)!=1 or self.snapshot[0][0:2]!=['on','repeatable read'] or
            not self.snapshot[0][2] or self.snapshot[0][3:]!=['5s','on']):
            raise Stop('snapshot_or_timeout_binding')
        save(self.path/'snapshot.json',self.snapshot)

    def utility(self,sql,qid,name,before=None,page_size=None):
        if self.pending is not None:raise Stop('previous_pair_incomplete')
        if self.sid is None:
            self.sid=self.bind(old.s.base.stats_sql(qid),'reader')
            if self.bind(old.s.base.stats_sql(qid,self.sid),'reader_bound')!=self.sid:
                raise Stop('reader_identity')
        if before is None:before=self.counters(qid)
        self.pending=name
        self.ledger.event('before_saved',pair=name,sha256=digest(before))
        self.ledger.event('action_started',pair=name)
        start=time.monotonic()
        rows=self.command(sql,name,False)
        transport_seconds=time.monotonic()-start
        f=frame(rows,self.db.terminal_count,page_size,len(self.plan)) if page_size else {
            'rows':len(rows),'terminal_count':self.db.terminal_count}
        memory=process_counters(os.getpid())
        if not memory['available'] or memory['peak_working_set_bytes']>MAX_MEMORY:
            raise Stop('memory_budget')
        f.update(transport_seconds=transport_seconds,process_peak_bytes=memory['peak_working_set_bytes'],
            sql_sha256=hashlib.sha256(sql.encode()).hexdigest(),queryid=qid)
        save(self.path/(name+'-frame.json'),f)
        self.ledger.event('action_confirmed',pair=name,sha256=digest(f))
        after=self.counters(qid)
        self.ledger.event('after_saved',pair=name,sha256=digest(after))
        profile=old.s.base.profile(before,after,qid)
        d=profile['delta']
        profile['acceptable']=all(d[k]==0 for k in ('temp_blks_read','temp_blks_written','shared_blks_written',
            'local_blks_written','wal_bytes')) and d['total_exec_time']<=FETCH_CEILING_MS
        profile['statement_ceiling_ms']=5000
        profile['admission_ceiling_ms']=FETCH_CEILING_MS
        save(self.path/(name+'-profile.json'),profile)
        if not profile['acceptable']:raise Stop('utility_load')
        self.profiles.append(profile)
        self.ledger.event('pair_validated',pair=name,sha256=digest(profile))
        self.pending=None;self.ledger.event('next_step_allowed',pair=name)
        return rows,after,f

    def transfer(self,sql,plan,size,bindings,inject=None):
        if len(plan)>MAX_TABLES or any(len(p['cohorts'])>MAX_FLAGS for p in plan):
            raise Stop('plan_shape_budget')
        self.plan=plan
        declaration=declare_sql(sql)
        for name,command in [('declare',declaration),('fetch',fetch_sql(size)),('close',CLOSE)]:
            if bindings[name]['sql_sha256']!=hashlib.sha256(command.encode()).hexdigest():
                raise Stop('utility_source_binding')
        self.utility(declaration,bindings['declare']['queryid'],'cursor_declare')
        reducer=Reducer(plan,self.path/'chunks')
        frames=[];before=None
        for page in range(math.ceil(MAX_ROWS/size)+1):
            name=f'fetch_{page:03d}'
            rows,before,f=self.utility(fetch_sql(size),bindings['fetch']['queryid'],name,before,size)
            if inject=='after_chunk':raise Stop('injected_after_chunk_before_reducer')
            frames.append(f)
            if not rows:break
            for row in rows:reducer.add(row)
            if reducer.rows>MAX_ROWS:raise Stop('total_row_budget')
        else:raise Stop('missing_terminal_empty_fetch')
        self.utility(CLOSE,bindings['close']['queryid'],'cursor_close')
        if self.command(SNAPSHOT,'final_snapshot_identity')!=self.snapshot:
            raise Stop('snapshot_changed')
        final=old.s.identity(self.command(old.s.CHECK,'final_transaction_identity'))
        if not old.same_transaction(final,self.transaction):raise Stop('transaction_changed')
        save(self.path/'transaction-final.json',final)
        started=time.monotonic();tables=reducer.finish(reducer.rows)
        report={'tables':tables,'rows':reducer.rows,'frames':frames,'final_local_merge_seconds':time.monotonic()-started,
            'sort_chunk_rows':16384,'sort_files':len(reducer.chunks),'digest_disk_bytes':reducer.written,
            'bounded_disk_bytes':MAX_ROWS*(4+1+64+1+MAX_FLAGS+1),
            'algorithm':ALGORITHM,'canonical':CANONICAL}
        save(self.path/'transfer-complete.json',report)
        return report
