"""One migration-aware installation, no automatic retry or synthetic workflow."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import uuid
import measure as p
from guard import Ledger,Stop,save,digest
from hosted import lease
from migration_run import revoke
import cli_check


def cli_run(cli,connect,ca,token,dry):
    url=cli_check.connection_url(connect,ca).replace('+-c+default_transaction_read_only%3Don','')
    if 'read_only' in url or 'jit%3Dtrue' not in url or 'verify-full' not in url:
        raise Stop('cli_connection_options')
    args=[str(cli),'db','push','--db-url',url,'--skip-vault','--yes','--output-format','json']
    if dry:args.append('--dry-run')
    env={k:v for k,v in os.environ.items() if not k.startswith('PG')}
    env.update(PGPASSWORD=token,DO_NOT_TRACK='1')
    try:
        process=subprocess.run(args,cwd=p.ROOT,env=env,stdin=subprocess.DEVNULL,
            capture_output=True,timeout=45)
        raw=(process.stdout+process.stderr).decode('utf-8','replace')
        if token in raw or re.search(r'sbp_[A-Za-z0-9_-]+',raw):raise Stop('cli_secret_not_saved')
        return {'exit_code':process.returncode,'dry_run':dry,
            'output_sha256':hashlib.sha256(raw.encode()).hexdigest(),
            'migration_files':sorted(set(re.findall(r'\b[0-9]{14}_[a-z0-9_]+\.sql\b',raw))),
            'up_to_date':'up to date' in raw.lower(),
            'sqlstates':sorted(set(re.findall(r'SQLSTATE[ :=]+([0-9A-Z]{5})',raw)))}
    except Exception as error:
        return {'exit_code':None,'dry_run':dry,'failure_type':type(error).__name__,
            'reason':str(error) if isinstance(error,Stop) else 'sanitized',
            'after_measurement_still_required':True}
    finally:env.pop('PGPASSWORD',None)


def verify_sources(canary,admission,cli):
    value=json.loads((canary/'result.json').read_text())
    if value['status']!='HOSTED_EXPLICIT_READONLY_PASS' or not value['jit_revoked']:
        raise Stop('canary_not_pass')
    if json.loads((canary/'adapter-sources.json').read_text())!=p.s.sources():
        raise Stop('canary_sources_changed')
    local=json.loads(admission.read_text())
    if not local['passed'] or local['sources']!=p.sources():raise Stop('local_admission')
    ci=p.ROOT/'supabase/.temp/phase6e11-ci41-aa9b084310374d52bd403cf4036273e8/run-36034533557'
    approved=json.loads((ci/'candidate.json').read_text())['sources']
    for name,h in approved.items():
        if hashlib.sha256((p.ROOT/name).read_bytes()).hexdigest()!=h:raise Stop('ci_source_changed')
    if hashlib.sha256((p.ROOT/'supabase/migrations'/p.m.M41).read_bytes()).hexdigest()!=p.m.M41_SHA:
        raise Stop('migration_hash')
    version=subprocess.run([str(cli),'--version'],capture_output=True,timeout=10)
    if version.returncode or version.stdout.decode().strip()!='2.117.0':raise Stop('cli_version')
    return len(approved)


def main(canary,admission,connect_folder,ca,cli):
    checked=verify_sources(canary,admission,cli)
    folder=p.ROOT/'supabase/.temp'/('phase6e11-m41-tx-'+uuid.uuid4().hex);folder.mkdir()
    save(p.ROOT/'supabase/.temp/phase6e11-m41-explicit-tx-install-consumed.json',{'folder':folder.name})
    save(folder/'contract.json',{'sources':p.sources(),'canary':canary.name,'ci_sources_verified':checked,
        'migration':p.m.M41,'sha256':p.m.M41_SHA,'max_cycles':2,'max_commands':128,
        'cli_apply_command_reservation':32,'cli_dry_command_reservation':8,
        'collectors':1,'retries':0,'protected_writes':0,'expected_new_tables':2,
        'expected_control_rows':1,'expected_intents':0,'cleanup':False})
    connect=json.loads((connect_folder/'connect.json').read_text())
    token=p.jit.sb.credential();p.jit.parameters(connect,token,ca)
    ledger=None
    result={'status':'NO_GO','phase':'admission','folder':str(folder),'migration_applied':False,
        'workflow_calls':0,'owner_window_opened':False}
    try:
        ledger=Ledger(folder/'ledger')
        lease(token,folder)
        result['phase']='before'
        before=p.capture(p.Connection(connect,token,ca),ledger,folder/'before')
        local=[x.stem.split('_',1) for x in sorted((p.ROOT/'supabase/migrations').glob('*.sql'))]
        actual=[[x['version'],x['name']] for x in before['metadata']['migrations']]
        if len(local)!=41 or actual!=local[:-1] or local[-1][0]!=p.m.VERSION:
            raise Stop('before_history_not_40_only_41_pending')
        names=[x['name'] for x in before['tables']]
        result['phase']='before_saved';ledger.event('before_saved',sha256=digest(before))
        for _ in range(32):ledger.reserve_query()
        result['phase']='action_started';ledger.event('action_started',migration_sha256=p.m.M41_SHA)
        applied=cli_run(cli,connect,ca,token,False)
        save(folder/'cli-apply.json',applied)
        result['migration_applied']=applied['exit_code']==0
        result['phase']='action_confirmed';ledger.event('action_confirmed',receipt_sha256=digest(applied))
        after=p.capture(p.Connection(connect,token,ca),ledger,folder/'after',names)
        result['phase']='after_saved';ledger.event('after_saved',sha256=digest(after))
        pair=p.m.compare(before,after);save(folder/'pair.json',pair)
        result['preservation']=pair
        result['phase']='pair_validated';ledger.event('pair_validated',sha256=digest(pair))
        if applied['exit_code']!=0 or applied.get('migration_files')!=[p.m.M41]:
            raise Stop('cli_apply_result')
        history=json.loads((folder/'after/history-raw.json').read_text())
        if [[h['version'],h['name']] for h in history]!=local:raise Stop('after_history_not_41')
        statements=history[-1]['statements']
        p.m.exact_statement_partition((p.ROOT/'supabase/migrations'/p.m.M41).read_text(),statements)
        result['history']={'local':41,'hosted':41,'statements':len(statements),
            'exact_statement_partition':True,'local_sha256':p.m.M41_SHA,
            'registered_sql_sha256':hashlib.sha256('\n'.join(statements).encode()).hexdigest()}
        save(folder/'history.json',result['history'])
        for _ in range(8):ledger.reserve_query()
        dry=cli_run(cli,connect,ca,token,True);save(folder/'cli-dryrun.json',dry)
        if dry['exit_code']!=0 or dry.get('migration_files') or not dry.get('up_to_date'):
            raise Stop('dryrun_not_empty')
        result.update(status='MIGRATION41_PAIRED_PASS_WORKFLOW_PENDING',phase='next_step_allowed',
            dry_run_empty=True,bridge_disabled=True)
        ledger.event('next_step_allowed')
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__)
        if ledger:ledger.event('halt',reason=result['reason'],phase_observed=result['phase'],cleanup_allowed=False)
    finally:
        if ledger:
            result.update(query_budget_used=ledger.queries,full_cycles=ledger.full,
                cli_command_count_is_conservative_reservation=True)
            ledger.close()
        if (folder/'lease-request.json').exists():
            try:revoke(token,folder);result['jit_revoked']=True
            except Exception:
                time.sleep(20)
                try:
                    root='/v1/projects/'+p.jit.PROJECT
                    state=p.jit.api(token,root+'/jit-access').get('state')
                    items=p.jit.api(token,root+'/database/jit/list').get('items')
                    result['jit_revoked']=state=='disabled' and items==[]
                    save(folder/'revocation-confirmation.json',{'jit_state':state,'remaining_mappings':len(items) if isinstance(items,list) else None})
                except Exception:result['jit_revoked']=False
            if not result.get('jit_revoked'):result['status']='NO_GO'
        del token
        save(folder/'result.json',result)
    print(json.dumps(result))
    return result['status']=='MIGRATION41_PAIRED_PASS_WORKFLOW_PENDING'


if __name__=='__main__':
    try:sys.exit(0 if main(*[pathlib.Path(x) for x in sys.argv[1:]]) else 2)
    except Exception as error:
        print(json.dumps({'status':'NO_GO','reason':str(error) if isinstance(error,Stop) else type(error).__name__}));sys.exit(2)
