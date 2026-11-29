"""Bounded migration preservation using the proven explicit transaction adapter."""
import datetime
import hashlib
import json
import pathlib
import sys
import time

HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[2]
sys.path.insert(0,str(HERE.parent/'textfree_tx_v2'))
import session as s
from connection import Connection,jit
import migration_snapshot as m
from fingerprint import SETTINGS,Reducer,ALGORITHM
from guard import Stop,save,digest

TAG='/* fmz6e11:qv1:m41_followup */\n'
# Canonical representation is unchanged. Only operational timeouts are tighter.
CANONICAL={**SETTINGS,'statement_timeout':'5000','lock_timeout':'1000'}
CONFIG=TAG+'select '+','.join(
    "set_config('"+k+"','"+v.replace("'","''")+"',true)" for k,v in CANONICAL.items())
HISTORY=TAG+"""select jsonb_agg(jsonb_build_object('version',version,'name',name,
'statements',statements) order by version)::text from supabase_migrations.schema_migrations"""
ACL=TAG+"""select jsonb_build_object(
'schemas',(select jsonb_agg(jsonb_build_object('role',r,'usage',has_schema_privilege(r,'fmz6e11_workflow_audit','USAGE'),
'create',has_schema_privilege(r,'fmz6e11_workflow_audit','CREATE'))) from unnest(array['anon','authenticated','service_role']) r),
'functions',(select jsonb_agg(jsonb_build_object('name',p.oid::regprocedure::text,'definer',p.prosecdef,
'config',p.proconfig,'owner',pg_get_userbyid(p.proowner),'public',exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE'),
'clients',exists(select 1 from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r,p.oid,'EXECUTE'))))
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='fmz6e11_workflow_audit'),
'tables',(select jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity,'owner',pg_get_userbyid(c.relowner),
'policies',(select count(*) from pg_policy p where p.polrelid=c.oid),
'public',exists(select 1 from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee=0),
'clients',exists(select 1 from unnest(array['anon','authenticated','service_role']) r
where has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))))
from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='fmz6e11_workflow_audit' and c.relkind='r'),
'control',(select jsonb_build_object('rows',count(*),'enabled',bool_or(enabled),
'original_body_sha',min(original_body_sha)) from fmz6e11_workflow_audit.control),
'intents',(select count(*) from fmz6e11_workflow_audit.intents))::text"""


def sources():
    result=s.sources()
    for p in [*sorted(HERE.glob('*.py')),ROOT/'_offline/phase6e11/access_v1/migration_snapshot.py',
              ROOT/'supabase/migrations'/m.M41]:
        result[p.relative_to(ROOT).as_posix()]=hashlib.sha256(p.read_bytes()).hexdigest()
    return result


def same_transaction(a,b):
    for key in ('read_only','backend_pid','assigned_xid','virtual_transaction'):
        if a[key]!=b[key]:return False
    left=datetime.datetime.fromisoformat(a['transaction_started_at'])
    right=datetime.datetime.fromisoformat(b['transaction_started_at'])
    return left.tzinfo is not None and right.tzinfo is not None and left==right


def safe_acl(v):
    if len(v['schemas'])!=3 or any(x['usage'] or x['create'] for x in v['schemas']):
        raise Stop('bridge_schema_privileges')
    if len(v['functions'])!=2 or any(x['definer'] or x['public'] or x['clients'] or
        x['owner']!='postgres' or x['config']!=['search_path=pg_catalog, pg_temp'] for x in v['functions']):
        raise Stop('bridge_function_privileges')
    if sorted(x['name'] for x in v['tables'])!=['control','intents'] or any(not x['rls'] or
        x['public'] or x['clients'] or x['policies'] or x['owner']!='postgres' for x in v['tables']):
        raise Stop('bridge_table_privileges')
    if v['intents']!=0 or v['control']!={'rows':1,'enabled':False,
        'original_body_sha':'4cb3383993916475f1da1562c0fbb557c850d95505869361a9336220bf7aed92'}:
        raise Stop('bridge_initial_state')
    return True


class Preservation(s.Transaction):
    def bind(self,sql,name):
        rows=self.command('explain (verbose, costs false, format json) '+sql,name+'_plan',False)
        value=json.loads(rows[0][0])
        if len(value)!=1 or type(value[0].get('Query Identifier')) is not int:
            raise Stop('lossless_plan_identity')
        qid=str(value[0]['Query Identifier'])
        binding={'name':name,'queryid':qid,'sql_sha256':hashlib.sha256(sql.encode()).hexdigest()}
        self.bindings.append(binding)
        save(self.path/f'binding-{len(self.bindings):02d}.json',binding)
        return qid

    def stream(self,sql,plan):
        if self.pending is not None:raise Stop('previous_pair_incomplete')
        qid=self.bind(sql,'preservation_stream')
        if self.sid is None:self.sid=self.bind(s.base.stats_sql(qid),'reader')
        if self.bind(s.base.stats_sql(qid,self.sid),'reader_bound')!=self.sid:
            raise Stop('reader_parameter_identity')
        before=self.counters(qid)
        self.pending='preservation_stream'
        self.ledger.event('before_saved',pair=self.pending,sha256=digest(before))
        self.ledger.event('action_started',pair=self.pending)
        if self.status()!=2 or not self.transaction or self.raw.lib.PQbackendPID(self.raw.conn)!=self.connection_pid:
            raise Stop('stream_outside_verified_transaction')
        self.ledger.phase=self.phase='preservation_stream'
        self.ledger.reserve_query()
        save(self.path/'stream-intent.json',{'sql_sha256':hashlib.sha256(sql.encode()).hexdigest(),
             'server_timeout_ms':5000,'transport_wall_seconds':30,'queryid':qid})
        reducer=Reducer(plan,self.path/'chunks')
        started=time.monotonic()
        for row in self.raw.rows(sql,timeout=30):
            if time.monotonic()-started>30:raise Stop('stream_wall_limit')
            reducer.add(row)
        if self.status()!=2:raise Stop('stream_left_explicit_transaction')
        self.commands_bound+=1
        self.ledger.event('protocol_transaction_bound',command=self.ledger.queries,
            sql_sha256=hashlib.sha256(sql.encode()).hexdigest(),before=2,after=2,
            connection_pid=self.connection_pid,transaction_sha256=digest(self.transaction))
        tables=reducer.finish(self.raw.terminal_count)
        save(self.path/'stream-result.json',{'tables':tables,'rows':reducer.rows,
             'elapsed_seconds':time.monotonic()-started,'terminal_count':self.raw.terminal_count})
        self.ledger.event('action_confirmed',pair=self.pending,sha256=digest(tables))
        after=self.counters(qid)
        self.ledger.event('after_saved',pair=self.pending,sha256=digest(after))
        p=s.base.profile(before,after,qid)
        d=p['delta']
        # Prior hosted stream was 3539ms with zero temp IO; allow up to 5000ms,
        # not the lightweight observer's 1000ms. No temp/disk/WAL write allowance.
        p['server_exec_ceiling_ms']=5000
        p['acceptable']=all(d[k]==0 for k in ('temp_blks_read','temp_blks_written',
            'shared_blks_written','local_blks_written','wal_bytes')) and d['total_exec_time']<=5000
        save(self.path/'preservation_stream-profile.json',p)
        if not p['acceptable']:raise Stop('stream_own_load')
        self.profiles.append(p)
        self.ledger.event('pair_validated',pair=self.pending,sha256=digest(p))
        self.pending=None
        self.ledger.event('next_step_allowed',pair='preservation_stream')
        return tables,reducer.rows


def capture(db,ledger,folder,before_names=None,local_plan=None):
    folder.mkdir();ledger.begin_cycle()
    tx=Preservation(db,folder,ledger)
    result={'status':'incomplete'};initial=sources()
    save(folder/'sources-bound.json',initial)
    try:
        tx.start_readonly()
        tx.command(CONFIG,'transaction_local_canonicalization')
        metadata=json.loads(tx.command(TAG+jit.META_SQL,'project_metadata')[0][0])
        if metadata['read_only']!='on' or metadata['pg_version']!='170006':
            raise Stop('snapshot_readonly_or_version')
        if local_plan is None:
            if metadata['instance_sha256']!='d165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15':
                raise Stop('snapshot_project')
            inventory=tx.command(TAG+m.INVENTORY,'bounded_inventory')
            plan=m.plans(inventory,before_names)
        else:
            inventory=[];plan=local_plan
        sql=TAG+m.query(plan)
        save(folder/'manifest.json',{'algorithm':ALGORITHM,'canonical':CANONICAL,
            'sources':initial,'query_sha256':hashlib.sha256(sql.encode()).hexdigest(),'query':sql,
            'plan':plan,'inventory':inventory,'metadata':metadata,
            'exclusions':{'cron.job_run_details':'existing background scheduler log',
                'supabase_migrations.schema_migrations':'only migration 41 row'}})
        catalog=tx.measured(TAG+m.CATALOG,'catalog')
        tables,rows=tx.stream(sql,plan)
        if before_names is not None:
            history=json.loads(tx.measured(HISTORY,'migration_history')[0][0])
            acl=json.loads(tx.measured(ACL,'bridge_acl')[0][0])
            safe_acl(acl)
            save(folder/'history-raw.json',history)
            save(folder/'bridge-acl.json',acl)
        final=s.identity(tx.command(s.CHECK,'final_transaction_confirmation'))
        if not same_transaction(final,tx.transaction):raise Stop('transaction_identity_changed')
        save(folder/'transaction-final.json',final)
        proof=tx.close_proof()
        if sources()!=initial:raise Stop('source_changed')
        result={'status':'complete','algorithm':ALGORITHM,'canonical':CANONICAL,'tables':tables,
            'rows':rows,'catalog':catalog,'sources':initial,'query_sha256':hashlib.sha256(sql.encode()).hexdigest(),
            'transaction':tx.transaction,'io':proof,'metadata':metadata}
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__,
            phase=tx.phase,pending_pair=tx.pending)
    finally:
        result['rollback']=tx.rollback()
        db.close();result['connection_closed']=not bool(db.conn)
        if not result['rollback']['confirmed']:result['status']='incomplete'
        save(folder/'identity.json',result)
        if result['status']=='complete':
            ledger.event('cycle_complete',identity_sha256=digest(result),table_count=len(result['tables']))
            ledger.active=False
        else:ledger.event('halt',reason=result.get('reason','rollback'),cleanup_allowed=False)
    if result['status']!='complete':raise Stop(result.get('reason','snapshot_incomplete'))
    return result
