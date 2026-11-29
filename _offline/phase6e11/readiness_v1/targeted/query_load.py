"""Lossless query identity and isolated counters; no historical source edits."""
import hashlib
import re
from transport import Stop
TAG='fmz6e11:qv1'
TEMP=['temp_blks_read','temp_blks_written']
COUNTERS=['calls','total_exec_time','shared_blks_read','shared_blks_hit','shared_blks_dirtied',
          'shared_blks_written','local_blks_read','local_blks_written',*TEMP,'wal_bytes']
LEGACY='5460595621698287739'
EXPORTER='5197431765113000632'

def signature(name,sql,queryid):
    if not re.fullmatch('[a-z_]+',name) or not re.fullmatch('-?[0-9]+',queryid):raise Stop('signature')
    if not sql.startswith('/* '+TAG+':'+name+' */'):raise Stop('signature_comment')
    return {'name':name,'sql_sha256':hashlib.sha256(sql.encode()).hexdigest(),'sql':sql,
            'queryid':queryid,'queryid_is_lossless':True,'comments_are_not_pg_identity':True}

def query_identifier(plan):
    values=[m[1] for row in plan for m in [re.search(r'^Query Identifier: (-?[0-9]+)$',row.get('QUERY PLAN',''))] if m]
    if len(values)!=1:raise Stop('query_id_unavailable')
    return values[0]

def stats_sql(target,observer='0'):
    if any(not re.fullmatch('-?[0-9]+',x) for x in (target,observer)):raise Stop('query_id')
    return f"""/* {TAG}:query_counters */
with cfg as materialized(select set_config('work_mem','8MB',true) setting),
 s as(select userid::text role_oid,dbid::text,queryid::text,toplevel,calls,total_exec_time,
 shared_blks_read,shared_blks_hit,shared_blks_dirtied,shared_blks_written,
 local_blks_read,local_blks_written,temp_blks_read,temp_blks_written,wal_bytes::text,stats_since
 from extensions.pg_stat_statements((select length(setting)<0 from cfg))
 where dbid=(select oid from pg_database where datname=current_database())
 and queryid in ('{target}'::bigint,'{observer}'::bigint,'{LEGACY}'::bigint,'{EXPORTER}'::bigint))
select clock_timestamp() at,current_setting('server_version_num') version,
 (select oid::text from pg_roles where rolname=current_user) role_oid,
 (select oid::text from pg_database where datname=current_database()) dbid,
 current_setting('track_io_timing') io_timing,
 (select coalesce(json_agg(s),'[]') from s) statements,
 (select row_to_json(i) from extensions.pg_stat_statements_info i) stats_info,
 (select jsonb_build_object('reset',stats_reset,'temp_bytes',temp_bytes,'temp_files',temp_files)
 from pg_stat_database where datname=current_database()) background,
 (select jsonb_build_object('other_active',count(*) filter(where state='active' and pid<>pg_backend_pid()),
 'long_active',count(*) filter(where state='active' and pid<>pg_backend_pid() and query_start<now()-interval '30 seconds'),
 'io_waiting',count(*) filter(where state='active' and wait_event_type='IO'))
 from pg_stat_activity where datname=current_database()) health"""

def one(sample,qid):
    if sample['version']!='170006':raise Stop('postgres_contract')
    values=[r for r in sample['statements'] if r['queryid']==qid and r['role_oid']==sample['role_oid']
            and r['dbid']==sample['dbid'] and r['toplevel']]
    if len(values)>1:raise Stop('duplicate_stat_identity')
    return values[0] if values else None

def profile(before,after,qid,expected_calls=1):
    if not isinstance(qid,str):raise Stop('lossy_query_id')
    if (before['stats_info']!=after['stats_info'] or
        (before['role_oid'],before['dbid'])!=(after['role_oid'],after['dbid'])):
        raise Stop('statistics_reset_or_identity')
    old,new=one(before,qid),one(after,qid)
    if new is None:raise Stop('statement_not_observed')
    if old and old['stats_since']!=new['stats_since']:raise Stop('statement_reset')
    delta={k:float(new[k])-float(old[k] if old else 0) for k in COUNTERS}
    if min(delta.values())<0:raise Stop('counter_decrease')
    if delta['calls']!=expected_calls:raise Stop('query_call_attribution')
    return {'queryid':qid,'role_oid':after['role_oid'],'dbid':after['dbid'],'delta':delta,
        'io_time_ms':None if after['io_timing']=='off' else 'not_collected',
        'acceptable':all(delta[k]==0 for k in TEMP+['shared_blks_written']) and delta['total_exec_time']<=1000,
        'background_temp_bytes':after['background']['temp_bytes']-before['background']['temp_bytes'],
        'background_is_collector_failure':False,
        'background_exact_attribution':False,'concurrent_long_queries':after['health']['long_active']}
