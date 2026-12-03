"""One proposed disposable measurement, NOT admission or an SQL upper bound."""
import ast
import hashlib
import json
import pathlib

BASELINE = 'a0a61c1d00767012642992daa4975219156407c4'
REPOSITORY = 'Yourizorge/fitmetzorge-staging-evidence'
REPOSITORY_ID = 1479036277
SOURCE_REPOSITORY = 'Yourizorge/fitmetzorge-staging'
ATTEMPT = 'phase6e11-account-probe-20261203'
GO = 'APPROVE_ONE_PRIVATE_ACCOUNT_PROBE_UNKNOWN_INTERNAL_COSTS'
PG = 'supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb'
PG_ID = 'sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f'
AUTH = 'supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
E = '_offline/phase6e11/endchain_v1/'
ORIGINS = [E+'case_stack_v1/bootstrap.py', E+'quota_candidate_v1/runtime_registered_startup.py',
           E+'pg_auth_component/lifecycle.py']
# Includes startup, uncertainty and physical closure. Units are NOT SQL equivalents.
LIMITS = dict(normal_seconds=300, cleanup_seconds=120, job_minutes=15,
              docker_work_calls=50, docker_cleanup_calls=24, openssl_calls=1,
              pg_ready_polls=10, auth_passive_polls=40, auth_http=4,
              explicit_psql_dispatches=6, explicit_sql_text_commands=20,
              containers_created=3, simultaneous_containers=2,
              network_creations=1, volumes_created=0, automatic_restarts=0,
              execution_retries=0, account_creations=1, log_bytes=0,
              producer_files=8, producer_file_bytes=131072, export_bytes=1048576,
              command_stdout_bytes=65536, image_unpacked_bytes=4294967296,
              minimum_free_disk_bytes=8589934592, hosted_admission_cap=2349)
LIMITS.update(pg_cpus=1, auth_cpus_each=0.5, pg_memory_mib=1536,
              auth_memory_mib_each=512, pg_pids=128, auth_pids_each=64,
              pg_data_tmpfs_mib=512, container_tmpfs_mib_each=32)
# This is exactly the existing serve-only configuration, extracted as DATA from
# verified source. No import of frozen lifecycle/CI guards, no bypass_origin.
def origin_values(root):
    root = pathlib.Path(root)
    boot = ast.parse((root/ORIGINS[0]).read_bytes())
    constants = {n.targets[0].id: ast.literal_eval(n.value) for n in boot.body
                 if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name)
                 and n.targets[0].id in ('DIGEST', 'IMAGE_ID')}
    if constants != {'IMAGE_ID': PG_ID, 'DIGEST': PG}: raise ValueError('pg_origin_changed')
    raw = (root/ORIGINS[1]).read_bytes()
    tree = ast.parse(raw)
    image = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
                 and isinstance(n.targets[0], ast.Name) and n.targets[0].id == 'IMAGE')
    if image != AUTH: raise ValueError('auth_origin_changed')
    function = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'configuration')
    node = next(n.value for n in function.body if isinstance(n, ast.Return))
    config = {}
    for key, value in zip(node.keys, node.values):
        key = ast.literal_eval(key)
        if key in ('GOTRUE_SITE_URL','API_EXTERNAL_URL','GOTRUE_JWT_ISSUER'):
            config[key] = 'http://127.0.0.1:59999'
        else: config[key] = ast.literal_eval(value)
    script = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
                  and isinstance(n.targets[0], ast.Name) and n.targets[0].id == 'READINESS_SCRIPT')
    return config, script

def sha(raw): return hashlib.sha256(raw).hexdigest()
def encode(value): return (json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n').encode()

def command_register():
    # Original cap42 contained one spare call; actual normal base is41 with
    # ten pg_ready calls. Eight request-bound inspections make49, hard cap50.
    return {'docker_base_max':41,'request_ownership_inspects_max':8,'normal_docker_max':49,
        'normal_unused_work_slots':1,
        'ordered_docker_groups':[
            ['context',1],['image_pull_inspect',4],['network_absent_create_identity',3],
            ['pg_name_create_identity_start',4],['pg_ready',10],['setup',1],['before_migrate',1],
            ['migrate_name_create_identity_start',4],['migrate_wait',1],['after_migrate',1],
            ['auth_name_create_identity_start',4],['passive_readiness',1],
            ['health_owned_pair',2],['create_owned_pair',2],['login_owned_pair',2],['delete_owned_pair',2],
            ['account_absence',1],['after_actions',1],['auth_identity_stop_identity',3],['after_auth_stop',1]],
        'docker_work_max':50,'docker_cleanup_reserved':24,'docker_total_max':74,
        'openssl_max':1,'psql_in_docker_work':6,'sql_text_reserved':20,
        'setup_text_slots':15,'numeric_observers':4,'absence_query':1,
        'pg_ready_attempts':10,'passive_polls_in_one_exec':40,
        'pg_ready_programs_in_docker_exec':10,'passive_sleep_programs_in_one_exec':39,
        'pg_boot_external_programs':6,'auth_container_programs':2,
        'auth_http_max':4,'accounts_max':1,'http_retries':0,
        'workflow_python_entries':5,'workflow_timeout_wrapper':1,
        'source_files':13,'preflight_explicit_gets':15,
        'intent_readback_gets':4,'export_readback_gets':4,'explicit_get_total':23,
        'per_http_instance_guard':24,'image_registry_http':None,'native_action_http':None,
        'internal_sql_total':None,'hosted_total':None,'hosted_cap':2349,
        'work_seconds':300,'cleanup_seconds':120,'READY':False}

def register():
    return {'format':'single-measurement-plan-v1','attempt':ATTEMPT,'limits':LIMITS,
        'command_register':command_register(),'full_internal_sql_bound':None,
        'complete_WAL':False,'READY':False,'source_only_tests_are_measurement':False,
        'historical_47_posts_reclassified':False}
