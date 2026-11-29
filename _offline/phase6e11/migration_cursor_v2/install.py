"""Migration 41 with per-cycle 128-command bounds and direct scoped SQL load proof."""
import hashlib
import importlib.util
import json
import os
import pathlib
import subprocess
import sys
import uuid

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'cursor_hosted_v2'))
import discovery as d
spec = importlib.util.spec_from_file_location('retained_cursor_canary', HERE.parent / 'cursor_hosted_v2/canary.py')
canary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(canary)
sys.path.insert(0, str(HERE.parent / 'm41_tx_v2'))
spec2 = importlib.util.spec_from_file_location('retained_m41_install', HERE.parent / 'm41_tx_v2/install.py')
prior = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(prior)
from guard import Ledger, Stop, save, digest

ROOT = d.adapter.ROOT
p = d.t.old
CANARY = ROOT / 'supabase/.temp/phase6e11-cur2-hosted-15c8475c49f849f6a1ac97942cf22baf'
CLI = pathlib.Path('C:/Users/Fitme/AppData/Local/pnpm/store/v11/links/@supabase/cli-windows-x64/2.117.0/d41b5b692bdfe81df2afe2dc9243fbfc0ce5abbb9d526464135c714a600c135f/node_modules/@supabase/cli-windows-x64/bin/supabase.exe')


def history_contract(meta):
    local = [f.stem.split('_',1) for f in sorted((ROOT/'supabase/migrations').glob('*.sql'))]
    actual = [[m['version'],m['name']] for m in meta['migrations']]
    if len(local) != 41 or local[-1][0] != p.m.VERSION or actual not in (local[:-1], local):
        raise Stop('unexpected_migration_history')
    return len(actual), local


def capture(connect, token, folder, global_ledger, bindings, before_names=None):
    folder.mkdir()
    # The global lock covers the entire mutation; each measurement owns its 128-command ledger.
    ledger = Ledger(folder/'ledger', lock_scope=folder/'cycle-lock')
    db = tx = None
    result = {'status':'incomplete'}
    try:
        ledger.begin_cycle()
        db = canary.Connection(connect, token, canary.CA)
        tx = d.HostedCursor(db, folder, ledger)
        tx.start_readonly()
        meta = json.loads(tx.command(d.t.TAG+p.jit.META_SQL,'project_metadata')[0][0])
        if (meta['instance_sha256']!='d165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15'
            or meta['database']!='postgres' or meta['role']!='postgres' or meta['read_only']!='on'
            or meta['pg_version']!='170006'):
            raise Stop('staging_identity')
        count, local = history_contract(meta)
        # After the action, collect numeric CLI deltas before the next hash scan.
        if before_names is not None:
            numeric = d.base.decode(tx.measured(d.discovery_sql(),'cli_numeric_after'),
                d.base.STAT_COLUMNS,['statements','stats_info','background','health'])
        inventory = tx.command(d.t.TAG+p.m.INVENTORY,'bounded_inventory')
        plans = p.m.plans(inventory, before_names if count==41 else None)
        sql = p.m.query(plans)
        catalog = tx.measured(d.t.TAG+p.m.CATALOG,'catalog')
        transfer = tx.transfer(sql, plans, 8192, bindings)
        if count==41:
            history = json.loads(tx.measured(p.HISTORY,'migration_history')[0][0])
            acl = json.loads(tx.measured(p.ACL,'bridge_acl')[0][0])
            p.safe_acl(acl)
            save(folder/'history-raw.json',history)
            save(folder/'bridge-acl.json',acl)
            p.m.exact_statement_partition((ROOT/'supabase/migrations'/p.m.M41).read_text(),history[-1]['statements'])
        if before_names is None:
            numeric = d.base.decode(tx.measured(d.discovery_sql(),'cli_numeric_before'),
                d.base.STAT_COLUMNS,['statements','stats_info','background','health'])
        io = tx.close_proof()
        result.update(status='complete',tables=transfer['tables'],rows=transfer['rows'],catalog=catalog,
            canonical=d.t.CANONICAL,algorithm=d.t.ALGORITHM,metadata=meta,history_count=count,
            query_sha256=hashlib.sha256(sql.encode()).hexdigest(),cli_numeric=numeric,io=io,
            transaction=tx.transaction,snapshot=tx.snapshot)
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      phase=tx.phase if tx else 'connect',pending_pair=tx.pending if tx else None)
    finally:
        if tx:
            result['rollback']=tx.rollback()
            if not result['rollback']['confirmed']:result['status']='incomplete'
        if db:db.close()
        result['connection_closed']=db is None or not bool(db.conn)
        result['query_commands']=ledger.queries
        save(folder/'identity.json',result)
        if result['status']=='complete':
            ledger.event('cycle_complete',identity_sha256=digest(result));ledger.active=False
        else:ledger.event('halt',reason=result.get('reason','rollback'),cleanup_allowed=False)
        ledger.close()
    return result


def cli_load(before, after):
    if before['stats_info']!=after['stats_info'] or (before['role_oid'],before['dbid'])!=(after['role_oid'],after['dbid']):
        raise Stop('cli_statistics_identity_or_reset')
    deltas=[]
    for row in after['statements']:
        old=d.base.one(before,row['queryid'])
        calls=row['calls']-(old['calls'] if old else 0)
        if not calls:continue
        profile=d.base.profile(before,after,row['queryid'],expected_calls=calls)
        delta=profile['delta']
        # Total per query identity bounds every individual statement, conservatively.
        if delta['temp_blks_written'] or delta['temp_blks_read'] or delta['total_exec_time']>5000:
            raise Stop('cli_own_spill_or_statement_time')
        deltas.append(profile)
    if not deltas:raise Stop('cli_statistics_missing')
    return {'query_profiles':deltas,'each_statement_bounded_by_total_ms':True,
            'maximum_query_identity_total_ms':max(x['delta']['total_exec_time'] for x in deltas),
            'own_temp_written':sum(x['delta']['temp_blks_written'] for x in deltas),
            'includes_bounded_surrounding_readers':True,'query_text_read':False}


def admission():
    c=json.loads((CANARY/'result.json').read_text())
    if c['status']!='HOSTED_CURSOR_READONLY_PASS' or not c['jit_revoked']:
        raise Stop('canary_required')
    canary.admission()
    prereg=json.loads((CANARY/'preregistration.json').read_text())
    if prereg['sources']!=canary.sources() or prereg['adapter_sources']!=d.adapter.sources():
        raise Stop('canary_sources_changed')
    ci=ROOT/'supabase/.temp/phase6e11-ci41-aa9b084310374d52bd403cf4036273e8/run-36034533557'
    receipt=json.loads((ci/'result.json').read_text())
    if receipt['clean_rebuild']!='41/41_PASS' or receipt['dry_run']!='EMPTY':
        raise Stop('clean41_ci_required')
    approved=json.loads((ci/'candidate.json').read_text())['sources']
    for name,sha in approved.items():
        if canary.sha(ROOT/name)!=sha:raise Stop('ci_source_changed')
    if canary.sha(ROOT/'supabase/migrations'/p.m.M41)!=p.m.M41_SHA:raise Stop('migration_source_changed')
    env={**os.environ,'DO_NOT_TRACK':'1'}
    version=subprocess.run([str(CLI),'--version'],env=env,capture_output=True,timeout=10)
    if version.returncode or version.stdout.decode().strip()!='2.117.0':raise Stop('pinned_cli_version')
    return {'ci_sources':len(approved),'ci_result_sha256':canary.sha(ci/'result.json'),
            'canary_result_sha256':canary.sha(CANARY/'result.json'),'migration_sha256':p.m.M41_SHA}


def main():
    admitted=admission()
    folder=ROOT/'supabase/.temp'/('phase6e11-m41-cur2-'+uuid.uuid4().hex);folder.mkdir()
    save(ROOT/'supabase/.temp/phase6e11-m41-cur2-install-consumed.json',{'folder':folder.name})
    save(folder/'contract.json',{**admitted,'maximum_full_cycles':2,'maximum_queries_per_cycle':128,
        'cli_apply_query_reservation':32,'cli_dryrun_query_reservation':8,
        'automatic_retries':0,'collector':1,'protected_writes':0,
        'expected_new_tables':['fmz6e11_workflow_audit.control','fmz6e11_workflow_audit.intents'],
        'expected_inserts':{'fmz6e11_workflow_audit.control':1,'supabase_migrations.schema_migrations':1},
        'bridge_enabled':False,'retained_ddl_timeout_ms':15000,'observed_statement_ceiling_ms':5000,
        'measurement_timeout_ms':5000,'cleanup_allowed':False})
    connect=json.loads((canary.CONNECT/'connect.json').read_text())
    token=p.jit.sb.credential()
    canary.parameters(connect,token,canary.CA)
    parent=None
    result={'status':'NO_GO','phase':'admission','folder':str(folder),'migration_applied':False,
            'workflow_calls':0,'owner_window_opened':False,'cleanup_writes':0}
    try:
        parent=Ledger(folder/'action-ledger')
        canary.jit_access.lease(token,folder)
        bindings=json.loads((CANARY/'after/identity.json').read_text())['bindings']
        result['phase']='before'
        before=capture(connect,token,folder/'before',parent,bindings)
        if before['status']!='complete':raise Stop('before_'+before.get('reason','incomplete'))
        if before['history_count']!=40:raise Stop('migration_not_pending')
        parent.event('before_saved',identity_sha256=digest(before))
        for _ in range(32):parent.reserve_query()
        parent.event('action_started',migration_sha256=p.m.M41_SHA)
        result['phase']='migration_cli'
        applied=prior.cli_run(CLI,connect,canary.CA,token,False)
        save(folder/'cli-apply.json',applied)
        result['migration_applied']=applied['exit_code']==0
        parent.event('action_confirmed',receipt_sha256=digest(applied))
        result['phase']='after'
        after=capture(connect,token,folder/'after',parent,bindings,[x['name'] for x in before['tables']])
        if after['status']!='complete':raise Stop('after_'+after.get('reason','incomplete'))
        parent.event('after_saved',identity_sha256=digest(after))
        for key in ('tables','catalog','canonical','algorithm','query_sha256'):
            if before[key]!=after[key]:raise Stop('protected_preservation_'+key)
        load=cli_load(before['cli_numeric'],after['cli_numeric'])
        save(folder/'cli-load.json',load)
        if after['history_count']!=41 or applied['exit_code']!=0 or applied.get('migration_files')!=[p.m.M41]:
            raise Stop('migration_cli_or_history')
        history=json.loads((folder/'after/history-raw.json').read_text())
        _,local=history_contract(after['metadata'])
        if [[h['version'],h['name']] for h in history]!=local:raise Stop('registered_history_identity')
        p.m.exact_statement_partition((ROOT/'supabase/migrations'/p.m.M41).read_text(),history[-1]['statements'])
        pair={'protected_data_unchanged':True,'preexisting_objects_unchanged':True,
              'local_migrations':41,'hosted_migrations':41,'registered_sql_matches_local':True,
              'local_raw_sha256':p.m.M41_SHA,
              'registered_statements_sha256':hashlib.sha256('\n'.join(history[-1]['statements']).encode()).hexdigest(),
              'before_sha256':canary.sha(folder/'before/identity.json'),
              'after_sha256':canary.sha(folder/'after/identity.json'),'tables':len(before['tables'])}
        save(folder/'pair.json',pair)
        parent.event('pair_validated',receipt_sha256=digest(pair))
        result['phase']='dryrun'
        for _ in range(8):parent.reserve_query()
        dry=prior.cli_run(CLI,connect,canary.CA,token,True)
        save(folder/'cli-dryrun.json',dry)
        if dry['exit_code'] or dry.get('migration_files') or not dry.get('up_to_date'):
            raise Stop('dryrun_not_empty')
        result.update(status='MIGRATION41_PAIRED_PASS_WORKFLOW_PENDING',phase='next_step_allowed',
            preservation=pair,dry_run_empty=True,bridge_disabled=True,
            measurement_query_commands=[before['query_commands'],after['query_commands']],
            cli_commands_conservative_reservation=40,cli_statement_profile_max_ms=load['maximum_query_identity_total_ms'])
        parent.event('next_step_allowed')
    except Exception as error:
        result['reason']=str(error) if isinstance(error,Stop) else type(error).__name__
        if parent:parent.event('halt',reason=result['reason'],cleanup_allowed=False)
    finally:
        if parent:parent.close()
        if (folder/'lease-request.json').exists():
            try:canary.revoke(token,folder);result['jit_revoked']=True
            except Exception as error:
                result.update(jit_revoked=False,revocation_error_type=type(error).__name__,status='NO_GO')
        token=None
        save(folder/'result.json',result)
    print(json.dumps(result))
    return result['status']=='MIGRATION41_PAIRED_PASS_WORKFLOW_PENDING'


if __name__=='__main__':
    try:sys.exit(0 if main() else 2)
    except Exception as error:
        print(json.dumps({'status':'NO_GO','reason':str(error) if isinstance(error,Stop) else type(error).__name__}))
        sys.exit(2)
