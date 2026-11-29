"""Single migration-aware staging installation, paired evidence, no workflow bypass."""
import datetime
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request
import uuid
import jit
import cli_check
import migration_snapshot as m
from guard import Ledger, Stop, save, digest

HOSTED_ADMISSION = False
STOP_RECEIPT = "phase6e11-m41-hosted-657f1d4918ff4044817fe393ed1ea22f/result.json"


def lease(token, folder):
    root="/v1/projects/"+jit.PROJECT
    owner=jit.owner_id(token)
    if jit.api(token,root+"/jit-access").get("state")!="disabled" or jit.api(token,root+"/database/jit/list").get("items")!=[]:
        raise Stop("existing_jit_lease_not_owned")
    expires=int(datetime.datetime.now(datetime.timezone.utc).timestamp()*1000)+900000
    save(folder/"lease-request.json",{"owner_sha256":jit.OWNER_HASH,"role":"postgres","expires_at":expires,"cidr":None})
    jit.api(token,root+"/jit-access","PUT",{"state":"enabled"})
    jit.api(token,root+"/database/jit","PUT",{"user_id":owner,"roles":[{"role":"postgres","expires_at":expires}]})
    mapping=jit.api(token,root+"/database/jit")
    if mapping.get("user_id")!=owner or len(mapping.get("user_roles",[]))!=1 or mapping["user_roles"][0].get("expires_at")!=expires:
        raise Stop("lease_confirmation")
    save(folder/"lease-confirmed.json",{"owner_sha256":jit.OWNER_HASH,"role":"postgres","expires_at":expires})


def revoke(token,folder):
    owner=jit.owner_id(token);root="/v1/projects/"+jit.PROJECT
    req=urllib.request.Request(jit.API+root+"/database/jit/"+owner,method="DELETE",
        headers={"Authorization":"Bearer "+token,"Accept":"application/json"})
    with urllib.request.build_opener(jit.NoRedirect()).open(req,timeout=25) as response:
        if response.status!=200:raise Stop("revoke_status")
    state=jit.api(token,root+"/jit-access","PUT",{"state":"disabled"})
    items=jit.api(token,root+"/database/jit/list").get("items")
    ssl=jit.api(token,root+"/ssl-enforcement")
    save(folder/"lease-revoked.json",{"at":datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "jit_state":state.get("state"),"remaining_mappings":len(items) if isinstance(items,list) else None,"ssl":ssl})
    if state.get("state")!="disabled" or items!=[]:raise Stop("revoke_confirmation")


def cli_run(cli,connect,ca,token,dry):
    url=cli_check.connection_url(connect,ca)
    if not dry:url=url.replace("+-c+default_transaction_read_only%3Don","")
    if (not dry and "read_only" in url) or "jit%3Dtrue" not in url:raise Stop("cli_options")
    args=[str(cli),"db","push","--db-url",url,"--skip-vault","--yes","--output-format","json"]
    if dry:args.append("--dry-run")
    env={k:v for k,v in os.environ.items() if not k.startswith("PG")}
    env.update(PGPASSWORD=token,DO_NOT_TRACK="1")
    try:
        proc=subprocess.run(args,cwd=jit.ROOT,env=env,stdin=subprocess.DEVNULL,capture_output=True,timeout=45)
        raw=(proc.stdout+proc.stderr).decode("utf-8","replace")
        if token in raw or re.search(r"sbp_[A-Za-z0-9_-]+",raw):raise Stop("cli_secret_not_saved")
        return {"exit_code":proc.returncode,"dry_run":dry,"output_sha256":hashlib.sha256(raw.encode()).hexdigest(),
            "migration_files":sorted(set(re.findall(r"\b[0-9]{14}_[a-z0-9_]+\.sql\b",raw))),
            "up_to_date":"up to date" in raw.lower(),
            "sqlstates":sorted(set(re.findall(r"SQLSTATE[ :=]+([0-9A-Z]{5})",raw)))}
    finally:env.pop("PGPASSWORD",None)


def main(connect_folder,ca,cli):
    if not HOSTED_ADMISSION:
        raise Stop("hosted_admission_closed_observer_temp_io")
    ci=jit.ROOT/"supabase/.temp/phase6e11-ci41-aa9b084310374d52bd403cf4036273e8/run-36034533557"
    sources=json.loads((ci/"candidate.json").read_text())["sources"]
    for name,h in sources.items():
        if hashlib.sha256((jit.ROOT/name).read_bytes()).hexdigest()!=h:raise Stop("ci_source_changed")
    if hashlib.sha256((jit.ROOT/"supabase/migrations"/m.M41).read_bytes()).hexdigest()!=m.M41_SHA:raise Stop("migration_hash")
    if json.loads((connect_folder/"jit-attempt-2-result.json").read_text())["status"]!="READ_ONLY_CLI_JIT_PASS_ONLY_41_PENDING":raise Stop("cli_jit_unproven")
    folder=jit.ROOT/"supabase/.temp"/("phase6e11-m41-hosted-"+uuid.uuid4().hex)
    folder.mkdir()
    connect=json.loads((connect_folder/"connect.json").read_text())
    token=jit.sb.credential();jit.parameters(connect,token,ca)
    db=ledger=None
    result={"status":"NO_GO","phase":"admission","project":jit.PROJECT,"ci_sources_verified":len(sources),
        "application_runtime_changed":False,"workflow_calls":0,"automatic_retries":0,"folder":str(folder)}
    save(folder/"contract.json",{"migration":m.M41,"sha256":m.M41_SHA,"expected_existing_data_writes":0,
        "expected_new_rows":{"fmz6e11_workflow_audit.control":1,"fmz6e11_workflow_audit.intents":0,
        "supabase_migrations.schema_migrations":1},"maximum_full_cycles":2,"maximum_query_commands":128,
        "collector":1,"automatic_retries":0,"cleanup_without_pair":False})
    try:
        ledger=Ledger(folder/"ledger")
        lease(token,folder)
        result["phase"]="before_connection"
        db=jit.JitReadOnly(connect,token,ca);db.ledger=ledger
        load0=json.loads(db.query(m.LOAD)[0][0]);save(folder/"load-before.json",load0)
        if load0["io_waiters"] or load0["active_clients"]>2:raise Stop("initial_load")
        before=m.capture(db,ledger,folder/"before")
        names=[t["name"] for t in before["tables"]]
        result["phase"]="before_saved";ledger.event("before_saved",sha256=digest(before))
        load1=json.loads(db.query(m.LOAD)[0][0]);save(folder/"load-after-baseline.json",load1)
        save(folder/"baseline-query-io.json",m.check_load(load0,load1))
        if not any(x.get("stream") and x["calls"] for x in load1["own_queries"]):raise Stop("stream_query_stats_missing")
        # Reserve a conservative command allowance for the proven CLI migration batch.
        for _ in range(32):ledger.reserve_query()
        result["phase"]="action_started";ledger.event("action_started",migration_sha256=m.M41_SHA)
        applied=cli_run(cli,connect,ca,token,False);save(folder/"cli-apply.json",applied)
        result["phase"]="action_confirmed" if applied["exit_code"]==0 else "action_result_failed"
        ledger.event(result["phase"],receipt_sha256=digest(applied))
        after=m.capture(db,ledger,folder/"after",names)
        result["phase"]="after_saved";ledger.event("after_saved",sha256=digest(after))
        pair=m.compare(before,after);save(folder/"pair.json",pair)
        result["preservation"]=pair
        result["phase"]="pair_validated";ledger.event("pair_validated",receipt_sha256=digest(pair))
        if applied["exit_code"] or applied["migration_files"]!=[m.M41]:raise Stop("cli_apply_result")
        history=json.loads(db.query("select jsonb_agg(jsonb_build_object('version',version,'name',name,'statements',statements) order by version)::text from supabase_migrations.schema_migrations")[0][0])
        local=[p.stem.split("_",1) for p in sorted((jit.ROOT/"supabase/migrations").glob("*.sql"))]
        if [[h["version"],h["name"]] for h in history]!=local:raise Stop("migration_history_mismatch")
        statements=[h["statements"] for h in history if h["version"]==m.VERSION][0]
        m.exact_statement_partition((jit.ROOT/"supabase/migrations"/m.M41).read_text(),statements)
        result["history"]={"local":41,"hosted":len(history),"statements":len(statements),
            "local_sha256":m.M41_SHA,"registered_sql_sha256":hashlib.sha256("\n".join(statements).encode()).hexdigest(),
            "exact_statement_partition":True}
        save(folder/"history.json",result["history"])
        for _ in range(8):ledger.reserve_query()
        dry=cli_run(cli,connect,ca,token,True);save(folder/"cli-dryrun.json",dry)
        if dry["exit_code"] or dry["migration_files"]:raise Stop("dryrun_not_empty")
        load2=json.loads(db.query(m.LOAD)[0][0]);save(folder/"load-final.json",load2)
        result["io"]=m.check_load(load0,load2)
        result.update(status="MIGRATION41_PAIRED_PASS_WORKFLOW_NOT_TESTED",phase="next_step_allowed")
        ledger.event("next_step_allowed")
    except Exception as error:
        result.update(error_type=type(error).__name__,reason=str(error) if isinstance(error,Stop) else "sanitized")
        if ledger:
            result["measurement_phase"]=ledger.phase
            ledger.event("halt",phase_observed=result["phase"],cleanup_allowed=False,reason=result["reason"])
    finally:
        if db:db.close()
        if ledger:
            result.update(query_budget_used=ledger.queries,full_cycles=ledger.full)
            ledger.close()
        if (folder/"lease-request.json").exists():
            try:revoke(token,folder);result["jit_revoked"]=True
            except Exception as error:result.update(status="NO_GO",jit_revoked=False,revoke_error=type(error).__name__)
        del token
        save(folder/"result.json",result)
    print(json.dumps(result))
    return result["status"]=="MIGRATION41_PAIRED_PASS_WORKFLOW_NOT_TESTED"


if __name__=="__main__":
    try:sys.exit(0 if main(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3])) else 2)
    except Exception as error:
        print(json.dumps({"status":"NO_GO","error_type":type(error).__name__,"reason":str(error) if isinstance(error,Stop) else "sanitized"}));sys.exit(2)
