"""Import one retained sanitized observation, never execute a probe or admit a run.

No requests, subprocesses, candidate imports, archive downloads or raw Auth data.
Exact byte pins make this a replay importer for run 47133974075, not a generic
receipt issuer. Original archive verification is inherited evidence, not repeated.
"""
import argparse
import collections
import hashlib
import json
import math
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUN = 47133974075
BINDING = {
    'actor': 'Yourizorge', 'repository_id': 1479036277, 'run_id': str(RUN),
    'source_commit': 'e246deb82ae1234d7d35cd750980afa6cd97dec6',
    'private_commit': '0dda67a684a3c47a736a96bf848966381fee890c',
    'manifest_sha256': '7b1f280b5ee6c4317dbaf366fe75ab81e1846639783756355d14177c0ff50bb8',
    'workflow_sha256': 'c315fefcabfa5e25c43b236cb5f7e8a73e15b5eaf75a0d0005259699c7229066',
}
SQL_PHASES = ('schema_role', 'before_migrate', 'after_migrate',
              'account_absence', 'after_actions', 'after_auth_stop')
SAMPLE_PHASES = ('before_migrate', 'after_migrate', 'after_actions', 'after_auth_stop')
LIMITATIONS = [
    'sanitized_retained_readback_not_new_archive_download',
    'artifact_hashes_and_cleanup_are_retained_producer_evidence',
    'no_fresh_runner_inspection_or_retention_API_check',
    'single_observation_is_not_a_worst_case_or_hosted_equivalent_bound',
    'initdb_and_pre_extension_SQL_not_captured',
    'failed_or_untracked_utility_SQL_not_complete',
    'health_create_login_delete_share_one_counter_window',
    'counter_window_includes_observer_and_background_work',
    'async_pg_stat_wal_and_LSN_do_not_define_equal_accounting_windows',
    'PG_shutdown_and_driver_implicit_SQL_not_fully_observed',
    'no_app_route_A_B_or_fourteen_fault_path_execution',
]


def need(condition, code):
    if not condition:
        raise ValueError(code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False) + '\n').encode()


def unique(pairs):
    result = {}
    for key, value in pairs:
        need(key not in result, 'duplicate_json')
        result[key] = value
    return result


def nonfinite(_):
    raise ValueError('nonfinite_json')


def decode(raw):
    try:
        return json.loads(raw, object_pairs_hook=unique, parse_constant=nonfinite)
    except (UnicodeError, json.JSONDecodeError):
        raise ValueError('invalid_json') from None


def integer(value, low=0):
    return type(value) is int and value >= low


def bounded_read(path, maximum):
    with path.open('rb') as handle:
        raw = handle.read(maximum + 1)
    need(len(raw) <= maximum, 'input_size')
    return raw


def inside(root, relative):
    need(type(relative) is str and '\\' not in relative, 'input_path')
    p = Path(relative)
    need(not p.is_absolute() and '..' not in p.parts, 'input_path')
    target = (root / p).resolve()
    need(target.is_relative_to(root), 'input_path')
    return target


def lsn(value):
    need(type(value) is str, 'lsn_type')
    parts = value.split('/')
    need(len(parts) == 2 and all(1 <= len(p) <= 8 and
         all(c in '0123456789abcdefABCDEF' for c in p) for p in parts), 'lsn_format')
    return (int(parts[0], 16) << 32) + int(parts[1], 16)


def derive(data):
    """Recalculate only finite observable classes; called after exact byte pinning."""
    m = data['measurement']
    need(data['READY'] is False and m['READY'] is False and
         m['WAL_complete'] is False and m['total_internal_sql'] is None,
         'admission_or_total_claim')
    need(m['startup_capture_complete'] is False and m['shutdown_capture_complete'] is False,
         'coverage_claim')
    need(m['binding'] == BINDING and data['run']['id'] == RUN and
         data['run']['head_sha'] == BINDING['private_commit'] and
         type(data['run']['run_attempt']) is int and data['run']['run_attempt'] == 1,
         'source_run_binding')
    need(data['run']['conclusion'] == 'success' and data['status'] == m['status'] == 'OBSERVATIONS_ONLY',
         'result_status')
    need(m['hosted_attempt_used'] is False and m['errors'] == [], 'execution_scope')
    events = m['events']
    need(type(events) is list and len(events) == 65, 'event_count')
    for index, event in enumerate(events, 1):
        need(type(event['ordinal']) is int and event['ordinal'] == index, 'event_sequence')
        need(type(event['confirmed']) is bool and type(event['outcome_unknown']) is bool,
             'event_boolean')
        need(event['confirmed'] is (index != 14) and event['outcome_unknown'] is (index == 14),
             'uncertain_event_changed')
        need(event['domain'] in ('docker_cli', 'auth_http', 'openssl_cli'), 'event_domain')
        if event['domain'] == 'docker_cli':
            need(type(event['closing']) is bool, 'closing_type')
    need(events[13]['phase'] == 'pg_ready' and events[13]['returned_seconds'] is None,
         'uncertain_dispatch_refund')
    groups = collections.defaultdict(list)
    for e in events:
        name = 'docker_cleanup' if e.get('closing') is True else (
            'docker_work' if e['domain'] == 'docker_cli' else e['domain'])
        groups[name].append(e['ordinal'])
    need({k:len(v) for k,v in groups.items()} ==
         {'docker_work':41, 'docker_cleanup':19, 'auth_http':4, 'openssl_cli':1}, 'command_reconciliation')
    for field, expected in [('docker_work_calls',41), ('docker_cleanup_calls',19),
                            ('http_auth_attempts',4), ('openssl_attempts',1),
                            ('explicit_psql_dispatches',6), ('explicit_sql_reserved',20)]:
        need(type(m[field]) is int and m[field] == expected, 'count_type_or_value')
    need(groups['docker_cleanup'] == list(range(47,66)), 'cleanup_suffix')
    sql = [e for e in events if e['phase'] in SQL_PHASES]
    need(tuple(e['phase'] for e in sql) == SQL_PHASES and
         all(e['domain'] == 'docker_cli' and e['confirmed'] is True for e in sql), 'sql_dispatches')
    auth = m['auth_requests']
    need([r['action'] for r in auth] == ['health','create','login','delete'], 'auth_sequence')
    for r in auth:
        need(type(r['http_status']) is int and r['http_status'] == 200 and
             r['category'] == 'response_ok' and r['last_observed_stage'] == 'decoded', 'auth_result')
        need(all(r[k] is True for k in ('peer_verified','headers_received','request_entered',
                                      'request_returned','close_attempted','close_confirmed')), 'auth_confirmation')
    need(m['account_absence_original'] == {'users':0,'sessions':0} and
         all(type(x) is int for x in m['account_absence_original'].values()) and
         m['account_users_sessions_absent'] is True and m['containers_absent'] is True,
         'absence_evidence')
    observations = m['observations']
    need(tuple(o['phase'] for o in observations) == SAMPLE_PHASES, 'sample_sequence')
    need(len({o['stats_reset'] for o in observations}) == 1, 'counter_reset')
    for o in observations:
        need(o['complete_sql'] is False and o['complete_WAL'] is False, 'sample_coverage_claim')
        for key in ('calls','auth_calls','auth_backends','tls_backends','temp_blks_read',
                    'temp_blks_written','dealloc','version'):
            need(integer(o[key]), 'sample_integer')
        need(o['version'] == 170006 and o['dealloc'] == 0, 'sample_epoch_or_version')
        need(type(o['wal_bytes']) is str and o['wal_bytes'].isascii() and o['wal_bytes'].isdigit(),
             'wal_counter')
    windows = []
    for before, after in zip(observations, observations[1:]):
        row = {'from':before['phase'], 'to':after['phase'],
               'tracked_calls_delta':after['calls']-before['calls'],
               'tracked_auth_calls_delta':after['auth_calls']-before['auth_calls'],
               'pg_stat_wal_bytes_delta':int(after['wal_bytes'])-int(before['wal_bytes']),
               'lsn_insert_bytes_delta':lsn(after['lsn'])-lsn(before['lsn'])}
        need(all(v >= 0 for k,v in row.items() if k.endswith('_delta')), 'negative_counter_delta')
        windows.append(row)
    need(type(m['seconds']) in (int,float) and math.isfinite(m['seconds']) and
         0 <= m['seconds'] <= 420, 'elapsed_time')
    classes = [{'class':name, 'unit':'outer_dispatch', 'observed_count':len(ids),
                'event_ordinals':ids, 'sql_equivalent':None, 'upper_bound':None}
               for name,ids in sorted(groups.items())]
    return {'classes':classes, 'event_count':len(events), 'elapsed_seconds':m['seconds'],
            'psql_dispatches':{'count':len(sql), 'subset_of':'docker_work',
                              'event_ordinals':[e['ordinal'] for e in sql], 'do_not_add_again':True},
            'sql_text_slots':{'reserved':20, 'source_declared_setup':15,
                              'numeric_observers':4, 'absence_query':1,
                              'not_actual_internal_command_total':True},
            'uncertain_dispatches':[{'ordinal':14,'phase':'pg_ready','charged':True,'refunded':False}],
            'auth':[{'action':r['action'],'http_status':r['http_status'],
                     'stage':r['last_observed_stage'], 'internal_sql':None} for r in auth],
            'users_sessions_absent':True, 'cleanup_producer_confirmed':True,
            'windows':windows,
            'observed_temp_blocks_zero':all(o['temp_blks_read'] == o['temp_blks_written'] == 0 for o in observations)}


def post_links(post_id):
    """Explicit relevance, NOT equivalence to the component's single account."""
    if post_id.startswith('auth.create.') or post_id == 'root:auth_create':
        return ['auth:create','window:after_migrate:after_actions'], 'one_account_not_three_role_bounds'
    if post_id.startswith('auth.engine.') and ':delete:' in post_id:
        return ['auth:delete','numeric_account_absence'], 'one_account_not_role_specific_cascade_bound'
    if post_id == 'auth.health:managed_sql_bound':
        return ['auth:health','window:after_migrate:after_actions'], 'combined_window_not_health_SQL_bound'
    if post_id in ('auth.auth_start:managed_sql_bound','root:auth_start'):
        return ['window:before_migrate:after_migrate','window:after_migrate:after_actions'], 'migration_and_serve_not_full_startup_bound'
    if post_id in ('auth.auth_stop:managed_stop_or_driver_close_sql','root:auth_stop'):
        return ['window:after_actions:after_auth_stop'], 'stop_snapshot_not_driver_or_shutdown_bound'
    if post_id in ('case.platform.install:platform_startup_implicit_SQL_and_process_inventory','root:platform_install'):
        return ['docker_work','docker_cleanup'], 'microstack_not_original_platform_or_initdb_bound'
    return [], 'not_exercised_as_this_cost_post'


def import_observation(root):
    root = Path(root).resolve(strict=True)
    pins_raw = bounded_read(HERE/'bindings.json', 65536)
    pins = decode(pins_raw)
    need(pins['format'] == 'account-observation-pins-v1' and pins['run_id'] == RUN and
         pins['binding'] == BINDING, 'pin_identity')
    need(pins['policy'] == {'READY':False,'admission':False,'additional_full_posts_closed':0,
                           'hosted_cap':2349,'new_dispatch_allowed':False}, 'pin_policy')
    blobs, files = {}, {}
    for role, ref in pins['inputs'].items():
        path = inside(root, ref['path'])
        need(integer(ref['bytes'],1) and ref['bytes'] <= 262144, 'input_bound')
        raw = bounded_read(path, ref['bytes'])
        need(len(raw) == ref['bytes'] and sha(raw) == ref['sha256'], 'input_hash:'+role)
        blobs[role] = raw
        files[path] = raw
    need(set(blobs) == {'readback','independent_receipt','cost_register','probe_manifest',
                       'probe_workflow','published_result'}, 'input_roles')
    need(sha(blobs['probe_manifest']) == BINDING['manifest_sha256'] and
         sha(blobs['probe_workflow']) == BINDING['workflow_sha256'], 'probe_source_binding')
    manifest = decode(blobs['probe_manifest'])
    need(manifest['format'] == 'single-measurement-sources-v1' and len(manifest['files']) == 13,
         'manifest_shape')
    for name,digest in manifest['files'].items():
        path = inside(root,name)
        raw = bounded_read(path, 2_000_000)
        need(sha(raw) == digest, 'candidate_source_hash')
        files[path] = raw  # Read as data only, no candidate module execution.
    data = decode(blobs['readback'])
    original_result_sha = sha(encode(data['measurement']))
    artifacts = [{k:a[k] for k in ('id','archive_digest','member_hashes','expires_at')}
                 for a in data['artifacts']]
    need(artifacts == pins['original_archives'] and
         artifacts[0]['member_hashes']['result.json'] == original_result_sha,
         'original_member_binding')
    witness = decode(blobs['independent_receipt'])
    need(witness['binding'] == BINDING and witness['input_sha256'] == sha(blobs['readback']) and
         witness['status'] == 'LOCAL_READBACK_CONSISTENCY_PASS' and witness['READY'] is False and
         witness['summary']['canonical_result_sha256'] == original_result_sha,
         'independent_receipt_binding')
    observed = derive(data)
    need(observed['windows'] == witness['summary']['observed_windows'], 'window_crosscheck')
    register = decode(blobs['cost_register'])
    need(type(register['post_count']) is int and register['post_count'] == len(register['rows']) == 47 and
         register['closed_full_cost_posts'] == 0 and register['hosted_limit'] == 2349 and
         register['READY'] is False and register['wal_full_coverage'] is False and
         register['total_hosted_equivalent_upper_bound'] is None and
         register['total_local_ci_upper_bound'] is None, 'register_status')
    posts = []
    for row in register['rows']:
        need(row['full_cost_post_closed'] is False and row['accepted_full_upper_bound'] is None,
             'post_promotion')
        refs, reason = post_links(row['id'])
        posts.append({'id':row['id'], 'observation_refs':refs, 'observation_applicability':reason,
                      'full_cost_post_closed':False, 'accepted_full_upper_bound':None,
                      'historical_classification':row['historical_classification'],
                      'next_source_action':row['current_next_action']})
    need(len({r['id'] for r in posts}) == 47, 'duplicate_cost_post')
    need(all(bounded_read(p,len(raw)) == raw for p,raw in files.items()) and
         bounded_read(HERE/'bindings.json',65536) == pins_raw, 'input_changed')
    return {'format':'account-observation-import-v1', 'status':'OBSERVATIONS_ONLY', 'READY':False,
            'binding':BINDING, 'importer_sha256':sha(Path(__file__).read_bytes()),
            'bindings_sha256':sha(pins_raw), 'input_refs':pins['inputs'],
            'original_result_sha256':original_result_sha, 'original_archive_refs':artifacts,
            'originals_retrieved_again':False, 'candidate_source_files_verified':len(manifest['files']),
            'observed':observed, 'cost_posts':posts, 'post_count':47,
            'additional_full_posts_closed':0, 'closed_full_cost_posts':0,
            'total_internal_sql':None, 'WAL_complete':False, 'hosted_cap':2349,
            'total_hosted_equivalent_upper_bound':None, 'normal_and_fourteen_fault_paths_proven':False,
            'limitations':LIMITATIONS, 'new_dispatch_allowed':False,
            'new_network_calls':0, 'new_stack_runs':0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args = parser.parse_args()
    try:
        result = import_observation(args.root)
        root = args.root.resolve(strict=True)
        output = args.output.resolve()
        need(output.is_relative_to((root/'supabase/.temp').resolve()) or
             output.is_relative_to(HERE), 'output_scope')
        raw = encode(result)
        with output.open('xb') as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        need(bounded_read(output,len(raw)) == raw, 'output_readback')
        print(json.dumps({'status':'OBSERVATIONS_ONLY','output_sha256':sha(raw),
                          'post_count':47,'additional_full_posts_closed':0,'READY':False}))
    except (ValueError, KeyError, TypeError, OSError):
        # No raw paths, payloads, exception text or third-party response bodies.
        print(json.dumps({'status':'IMPORT_REJECTED','READY':False}))
        raise SystemExit(1) from None


if __name__ == '__main__':
    main()
