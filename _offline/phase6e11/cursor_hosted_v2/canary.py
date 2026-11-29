"""Exactly one owner-authorized two-snapshot read-only staging canary."""
import datetime
import hashlib
import json
import pathlib
import sys
import uuid
import discovery as d

sys.path.insert(0, str(d.HERE.parent / 'textfree_tx_v2'))
import hosted as jit_access
from connection import Connection, parameters, jit
from migration_run import revoke
from guard import Ledger, Stop, save, digest

ROOT = d.adapter.ROOT
GO = 'phase6e11-cursor-v2-owner-go-20260928'
LOCAL = pathlib.Path('C:/Users/Fitme/AppData/Local/Temp/fmz-fingerprint-offline-jvxkm54b/cursor-v2')
PROBE = pathlib.Path('C:/Users/Fitme/AppData/Local/Temp/fmz-fingerprint-offline-w5k9qy35/utility-discovery/result.json')
CONNECT = ROOT / 'supabase/.temp/phase6e11-jit-83ccb82603ba46bfbea6bb2f1c6f83f5'
CA = ROOT / 'supabase/.temp/phase6e11-access-corrected-6dd1ca2efb674fb3b47af81921fd82c2/prod-ca-2021.crt'


def sha(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()


def sources():
    return {p.relative_to(ROOT).as_posix(): sha(p) for p in sorted(d.HERE.glob('*.py'))}


def admission():
    local = json.loads((LOCAL / 'result.json').read_text())
    if (local['status'] != 'FULL_LOCAL_CURSOR_REFERENCE_PASS' or local['full_cycles'] != 3
        or [r['size'] for r in local['runs']] != [2048,4096,8192]
        or any(not r['golden_hashes_equal'] or r['own_temp_written'] or r['commands'] > 128 for r in local['runs'])):
        raise Stop('full_local_calibration_required')
    if json.loads((LOCAL / 'sources.json').read_text()) != d.adapter.sources():
        raise Stop('local_source_binding_changed')
    probe = json.loads(PROBE.read_text())
    if (probe['status'] != 'LOCAL_UTILITY_DISCOVERY_PASS' or not probe['rollback']['confirmed']
        or probe['source_sha256'] != sha(d.__file__)):
        raise Stop('local_numeric_discovery_required')
    if d.t.budget(8192)['commands'] + 10 > 128:
        raise Stop('hosted_budget_does_not_fit')
    return {'local_result_sha256': sha(LOCAL / 'result.json'), 'probe_result_sha256': sha(PROBE),
            'sources': sources(), 'adapter_sources': d.adapter.sources()}


def capture(connect, token, ledger, folder, bindings=None):
    folder.mkdir()
    db = tx = None
    result = {'status': 'incomplete'}
    try:
        ledger.begin_cycle()
        db = Connection(connect, token, CA)
        tx = d.HostedCursor(db, folder, ledger)
        tx.start_readonly()
        meta = json.loads(tx.command(d.t.TAG + jit.META_SQL, 'project_metadata')[0][0])
        if (meta['instance_sha256'] != 'd165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15'
            or meta['database'] != 'postgres' or meta['role'] != 'postgres'
            or meta['read_only'] != 'on' or meta['pg_version'] != '170006'
            or len(meta['migrations']) != 40 or any(x['version'] == d.t.old.m.VERSION for x in meta['migrations'])):
            raise Stop('staging_identity_or_history_mismatch')
        inventory = tx.command(d.t.TAG + d.t.old.m.INVENTORY, 'bounded_inventory')
        plan = d.t.old.m.plans(inventory)
        sql = d.t.old.m.query(plan)
        if bindings is None:
            bindings = {n: {'queryid': None, 'sql_sha256': hashlib.sha256(q.encode()).hexdigest()}
                        for n,q in [('declare',d.t.declare_sql(sql)),('fetch',d.t.fetch_sql(8192)),('close',d.t.CLOSE)]}
        save(folder / 'manifest.json', {'plan': plan, 'query': sql, 'query_sha256': hashlib.sha256(sql.encode()).hexdigest(),
            'canonical': d.t.CANONICAL, 'algorithm': d.t.ALGORITHM, 'inventory': inventory,
            'metadata': meta, 'sources': sources(), 'adapter_sources': d.adapter.sources(),
            'exclusions': {'cron.job_run_details': 'existing scheduler metadata exclusion',
                           'supabase_migrations.schema_migrations': 'only exact pending migration 41'}})
        catalog = tx.measured(d.t.TAG + d.t.old.m.CATALOG, 'catalog')
        transfer = tx.transfer(sql, plan, 8192, bindings)
        io = tx.close_proof()
        observed = {}
        for key, command in [('declare',d.t.declare_sql(sql)),('fetch',d.t.fetch_sql(8192)),('close',d.t.CLOSE)]:
            matching = [v for v in tx.discovered.values() if v['sql_sha256'] == hashlib.sha256(command.encode()).hexdigest()]
            observed[key] = matching[0] if matching else bindings[key]
            if observed[key]['queryid'] is None:
                raise Stop('missing_utility_binding')
        result.update(status='complete', tables=transfer['tables'], rows=transfer['rows'],
            catalog=catalog, algorithm=d.t.ALGORITHM, canonical=d.t.CANONICAL, metadata=meta,
            query_sha256=hashlib.sha256(sql.encode()).hexdigest(), transfer=transfer,
            transaction=tx.transaction, snapshot=tx.snapshot, io=io,
            discovery_profiles=tx.discovery_profiles, bindings=observed)
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      phase=tx.phase if tx else 'connection', pending_pair=tx.pending if tx else None)
    finally:
        if tx:
            result['rollback'] = tx.rollback()
            if not result['rollback']['confirmed']:
                result['status'] = 'incomplete'
        if db:
            db.close()
        result['connection_closed'] = db is None or not bool(db.conn)
        save(folder / 'identity.json', result)
        if result['status'] == 'complete':
            ledger.event('cycle_complete', identity_sha256=digest(result))
            ledger.active = False
        else:
            ledger.event('halt', reason=result.get('reason','rollback'), cleanup_allowed=False)
    return result


def main():
    admitted = admission()
    folder = ROOT / 'supabase/.temp' / ('phase6e11-cur2-hosted-' + uuid.uuid4().hex)
    folder.mkdir()
    save(ROOT / 'supabase/.temp' / (GO + '-consumed.json'), {
        'folder': folder.name, 'at': datetime.datetime.now(datetime.timezone.utc).isoformat()})
    save(folder / 'preregistration.json', {**admitted, 'go': GO, 'canary_attempts': 1,
        'measurement_cycles': 2, 'max_cycles': 3, 'max_queries': 128, 'worst_case_commands': 128,
        'row_ceiling': 131072, 'fetch_rows': 8192, 'concurrent_collectors': 1,
        'automatic_retries': 0, 'application_writes': 0, 'migrations': 0, 'cleanup_writes': 0,
        'buffer_writes_are_not_logical_drift': True})
    result = {'status': 'NO_GO', 'folder': str(folder), 'phase': 'admission',
              'project': jit.PROJECT, 'application_writes': 0, 'migration_applied': False,
              'hosted_cleanup_writes': 0, 'automatic_retries': 0}
    token = ledger = None
    try:
        token = jit.sb.credential()
        connect = json.loads((CONNECT / 'connect.json').read_text())
        parameters(connect, token, CA)
        root = '/v1/projects/' + jit.PROJECT
        project = jit.api(token, root)
        ssl = jit.api(token, root + '/ssl-enforcement')
        if project.get('status') != 'ACTIVE_HEALTHY' or ssl.get('currentConfig',{}).get('database') is not True:
            raise Stop('project_health_or_ssl_enforcement')
        save(folder / 'project-admission.json', {'project': jit.PROJECT, 'status': project['status'],
                                               'ssl_enforced': True, 'ca_sha256': sha(CA)})
        ledger = Ledger(folder / 'ledger')
        jit_access.lease(token, folder)
        result['phase'] = 'before'
        before = capture(connect, token, ledger, folder / 'before')
        if before['status'] != 'complete':
            raise Stop('before_' + before.get('reason','incomplete'))
        result['phase'] = 'after'
        after = capture(connect, token, ledger, folder / 'after', before['bindings'])
        if after['status'] != 'complete':
            raise Stop('after_' + after.get('reason','incomplete'))
        result['phase'] = 'preservation'
        for key in ('tables','catalog','algorithm','canonical','query_sha256','metadata'):
            if before[key] != after[key]:
                save(folder / 'mismatch.json', {'field': key, 'before_sha256': digest(before[key]),
                                               'after_sha256': digest(after[key])})
                raise Stop('protected_preservation_' + key)
        if sources() != admitted['sources'] or d.adapter.sources() != admitted['adapter_sources']:
            raise Stop('sources_changed_during_canary')
        save(folder / 'pair-validated.json', {'before_identity_sha256': sha(folder/'before/identity.json'),
             'after_identity_sha256': sha(folder/'after/identity.json'), 'protected_data_unchanged': True,
             'schema_unchanged': True, 'tables': len(before['tables']), 'rows': before['rows']})
        result.update(status='HOSTED_CURSOR_READONLY_PASS', phase='complete', full_cycles=2,
                      rows=before['rows'], tables=len(before['tables']), protected_data_unchanged=True,
                      tls='verify-full', ca_and_hostname_verified=True, jit_option=True,
                      migration_count=40, query_commands=ledger.queries)
    except Exception as error:
        result['reason'] = str(error) if isinstance(error, Stop) else type(error).__name__
    finally:
        if ledger:
            result['query_commands'] = ledger.queries
            result['cycles_started'] = ledger.full
            ledger.close()
        if token and (folder / 'lease-request.json').exists():
            try:
                revoke(token, folder)
                result['jit_revoked'] = True
            except Exception as error:
                result.update(jit_revoked=False, revocation_error_type=type(error).__name__, status='NO_GO')
        else:
            result['jit_created'] = False
        token = None
        save(folder / 'result.json', result)
    print(json.dumps(result))
    return result['status'] == 'HOSTED_CURSOR_READONLY_PASS'


if __name__ == '__main__':
    try:
        sys.exit(0 if main() else 2)
    except Exception as error:
        print(json.dumps({'status':'NO_GO','reason':str(error) if isinstance(error,Stop) else type(error).__name__}))
        sys.exit(2)
