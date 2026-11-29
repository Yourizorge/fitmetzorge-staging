"""Migration-41-only preservation contract using the unchanged streaming reducer."""
import hashlib
import json
import pathlib
import sys
import time
import jit
from fingerprint import Reducer, SETTINGS, configure, identifier, ROW_HASH, ALGORITHM
from guard import digest, save, Ledger, Stop

VERSION = "20260924155822"
M41 = VERSION + "_phase6e11_rpc_bridge.sql"
M41_SHA = "4d474becdc5c3a7343562602115f9333b5cffc6bed0c323fca3abc560843af7d"
BRIDGE = "fmz6e11_workflow_audit"
SIGNATURE = "/* fmz6e11_m41_preservation_stream_v1 */"
INVENTORY = """select n.nspname,c.relname,pg_table_size(c.oid)::text
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in ('r','p') and n.nspname not in ('pg_catalog','information_schema')
and n.nspname !~ '^pg_' order by n.nspname collate "C",c.relname collate "C"
"""
CATALOG = """/* fmz6e11_m41_catalog_v1 */
select kind,name,encode(sha256(convert_to(definition,'UTF8')),'hex') from (
 select 'function' kind,p.oid::regprocedure::text name,pg_get_functiondef(p.oid) definition
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname not in ('pg_catalog','information_schema','fmz6e11_workflow_audit')
 and n.nspname !~ '^pg_' and p.prokind='f'
 union all
 select 'relation',c.oid::regclass::text,jsonb_build_object('acl',c.relacl,'rls',c.relrowsecurity,
 'forced',c.relforcerowsecurity,'owner',c.relowner,'options',c.reloptions,
 'columns',(select jsonb_agg(to_jsonb(a) order by a.attnum) from pg_attribute a
 where a.attrelid=c.oid and a.attnum>0),'constraints',(select jsonb_agg(pg_get_constraintdef(k.oid)
 order by k.conname) from pg_constraint k where k.conrelid=c.oid))::text
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname not in ('pg_catalog','information_schema','fmz6e11_workflow_audit')
 and n.nspname !~ '^pg_' and c.relkind in ('r','p')
 union all
 select 'trigger',t.tgrelid::regclass::text||'.'||t.tgname,pg_get_triggerdef(t.oid)||t.tgenabled::text
 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
 where n.nspname not in ('pg_catalog','information_schema','fmz6e11_workflow_audit') and n.nspname !~ '^pg_'
 union all
 select 'policy',p.polrelid::regclass::text||'.'||p.polname,to_jsonb(p)::text from pg_policy p
 join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace
 where n.nspname <> 'fmz6e11_workflow_audit'
 union all
 select 'event_trigger',e.evtname,to_jsonb(e)::text||pg_get_functiondef(e.evtfoid) from pg_event_trigger e
 union all
 select 'schema',nspname,coalesce(nspacl::text,'')||nspowner::text from pg_namespace
 where nspname not in ('pg_catalog','information_schema','fmz6e11_workflow_audit') and nspname !~ '^pg_'
) q order by kind,name"""
# Retained for diagnosis only. This SQL-text observer caused temp IO; the runner
# is closed. Reuse targeted/query_load.py's text-free counters before readmission.
LOAD = """/* fmz6e11_m41_load_v1 */ select jsonb_build_object(
 'at',clock_timestamp(),'io_waiters',(select count(*) from pg_stat_activity where pid<>pg_backend_pid() and wait_event_type='IO'),
 'active_clients',(select count(*) from pg_stat_activity where pid<>pg_backend_pid() and backend_type='client backend' and state='active'),
 'database_temp_bytes',(select temp_bytes from pg_stat_database where datname=current_database()),
 'own_queries',(select coalesce(jsonb_agg(jsonb_build_object('queryid',queryid::text,'calls',calls,
 'stream',query like '/* fmz6e11_m41_preservation_stream_v1 */%',
 'temp_read',temp_blks_read,'temp_write',temp_blks_written,'exec_ms',total_exec_time,
 'shared_read',shared_blks_read,'shared_hit',shared_blks_hit)),'[]'::jsonb)
 from extensions.pg_stat_statements where query like '/* fmz6e11_m41_%'))::text"""


def plans(inventory, before_names=None):
    names = [s + "." + t for s,t,_ in inventory]
    if len(names) != len(set(names)):
        raise Stop("duplicate_inventory")
    if before_names is None:
        if len(names) != 151 or any(n.startswith(BRIDGE + ".") for n in names):
            raise Stop("before_inventory_mismatch")
        before_names = names
    elif set(names) != set(before_names) | {BRIDGE+".control",BRIDGE+".intents"}:
        raise Stop("after_inventory_mismatch")
    if sum(int(b) for _,_,b in inventory) > 128*1024*1024:
        raise Stop("scan_size_admission")
    return [{"name":name,"cohorts":{"protected":"true"}} for name in before_names]


def query(plan):
    parts=[]
    for i,p in enumerate(plan):
        table=".".join(identifier(x) for x in p["name"].split("."))
        where = "false" if p["name"]=="cron.job_run_details" else (
            "version <> '"+VERSION+"'" if p["name"]=="supabase_migrations.schema_migrations" else "true")
        parts.append(f"select {i}::text,{ROW_HASH},'1'::text from {table} t where {where}")
    return SIGNATURE+"\n"+" union all ".join(parts)


def capture(db, ledger, folder, before_names=None):
    ledger.begin_cycle()
    folder.mkdir()
    start=time.monotonic()
    ledger.phase="snapshot_configure"
    configure(db)
    ledger.phase="snapshot_metadata"
    meta=json.loads(db.query(jit.META_SQL)[0][0])
    if meta["instance_sha256"]!="d165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15" or meta["pg_version"]!="170006" or meta["read_only"]!="on":
        raise Stop("snapshot_instance")
    ledger.phase="snapshot_inventory"
    ledger.event("query_bound",query_sha256=hashlib.sha256(INVENTORY.encode()).hexdigest())
    inventory=db.query(INVENTORY)
    plan=plans(inventory,before_names)
    sql=query(plan)
    sources={str(p.relative_to(jit.ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in
        [pathlib.Path(__file__),jit.ROOT/"_offline/phase6e11/fingerprint_v1/fingerprint.py",
         jit.ROOT/"_offline/phase6e11/fingerprint_v1/pq.py",jit.ROOT/"supabase/migrations"/M41]}
    save(folder/"manifest.json",{"algorithm":ALGORITHM,"canonical":SETTINGS,"sources":sources,
        "query":sql,"query_sha256":hashlib.sha256(sql.encode()).hexdigest(),"plan":plan,
        "exclusions":{"cron.job_run_details":"existing background scheduler log, not member data",
        "supabase_migrations.schema_migrations":"only exact migration 41 excluded from old-row comparison"},
        "inventory":inventory,"metadata":meta})
    ledger.phase="snapshot_catalog"
    ledger.event("query_bound",query_sha256=hashlib.sha256(CATALOG.encode()).hexdigest())
    catalog=db.query(CATALOG)
    reducer=Reducer(plan,folder/"chunks")
    ledger.phase="snapshot_stream"
    ledger.event("query_bound",query_sha256=hashlib.sha256(sql.encode()).hexdigest())
    for row in db.rows(sql,timeout=30):reducer.add(row)
    ledger.phase="snapshot_terminal_and_local_sort"
    tables=reducer.finish(db.terminal_count)
    ledger.phase="snapshot_commit_readonly"
    db.query("commit")
    result={"status":"complete","tables":tables,"catalog":catalog,"algorithm":ALGORITHM,
        "canonical":SETTINGS,"elapsed_seconds":round(time.monotonic()-start,3),
        "rows":reducer.rows,"query_sha256":hashlib.sha256(sql.encode()).hexdigest(),"sources":sources}
    save(folder/"identity.json",result)
    ledger.event("cycle_complete",identity_sha256=digest(result),table_count=len(tables))
    ledger.active=False
    ledger.phase="snapshot_saved"
    return result


def compare(before,after):
    for key in ("algorithm","canonical","query_sha256","sources","catalog"):
        if before[key]!=after[key]:raise Stop("preservation_"+key)
    if before["tables"]!=after["tables"]:raise Stop("protected_data_drift")
    return {"protected_data_unchanged":True,"preexisting_objects_unchanged":True,
        "table_count":len(before["tables"]),"rows":before["rows"],"cron_log_excluded":True}


def check_load(before,after):
    if after["io_waiters"] or after["active_clients"]>2:raise Stop("load_gate")
    previous={x["queryid"]:x for x in before["own_queries"]}
    result=[]
    for row in after["own_queries"]:
        old=previous.get(row["queryid"],{})
        delta={k:row[k]-old.get(k,0) for k in ("calls","temp_read","temp_write","exec_ms","shared_read","shared_hit")}
        if delta["temp_write"] or delta["temp_read"]:raise Stop("own_query_temp_io")
        result.append({"queryid":row["queryid"],**delta})
    return {"query_deltas":result,"global_temp_delta":after["database_temp_bytes"]-before["database_temp_bytes"]}


def exact_statement_partition(source, statements):
    # Only the known migration's checkout line endings and SQL separators differ.
    source=source.replace("\r\n","\n")
    position=0
    for statement in statements:
        statement=statement.replace("\r\n","\n").strip()
        if not statement:raise Stop("empty_history_statement")
        at=source.find(statement,position)
        if at<position or source[position:at].strip("; \t\r\n"):
            raise Stop("history_source_partition")
        position=at+len(statement)
    if source[position:].strip("; \t\r\n"):
        raise Stop("history_source_tail")
    return True
