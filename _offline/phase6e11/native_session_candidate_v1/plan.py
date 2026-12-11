"""One proposed disposable measurement, NOT admission or an SQL upper bound."""
import ast
import hashlib
import json
import pathlib

BASELINE = '48264a9c7621220630d8b0d525c2c06cb4b5b7c5'
REPOSITORY = 'Yourizorge/fitmetzorge-staging-evidence'
REPOSITORY_ID = 1479036277
SOURCE_REPOSITORY = 'Yourizorge/fitmetzorge-staging'
ATTEMPT = 'phase6e11-native-session-20261211'
GO = 'APPROVE_ONE_PRIVATE_NATIVE_SESSION_UNKNOWN_INTERNAL_COSTS'
PG = 'supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb'
PG_ID = 'sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f'
AUTH = 'supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
E = '_offline/phase6e11/endchain_v1/'
ORIGINS = [E+'case_stack_v1/bootstrap.py', E+'quota_candidate_v1/runtime_registered_startup.py',
           E+'pg_auth_component/lifecycle.py']
# Includes startup, uncertainty and physical closure. Units are NOT SQL equivalents.
LIMITS = dict(normal_seconds=300, cleanup_seconds=120, job_minutes=15,
              docker_work_calls=128, docker_cleanup_calls=24, openssl_calls=1,
              pg_ready_polls=10, auth_passive_polls=40, auth_http=21,
              explicit_psql_dispatches=35, explicit_sql_text_commands=171,
              containers_created=3, simultaneous_containers=2,
              network_creations=1, volumes_created=0, automatic_restarts=0,
              execution_retries=0, account_creations=4, native_child_calls=1, native_child_seconds=15,native_memory_mib=512,native_cpu_seconds=10,native_fds=64,
              driver_install_seconds=60, driver_wheel_downloads=3, native_sql_capacity=6, log_bytes=0,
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
    return {'docker_base_max':41, 'request_ownership_inspects_max':42,
        'metadata_psql_dispatches':20, 'normal_docker_max':113,
        'docker_work_max':128, 'docker_cleanup_reserved':24,
        'docker_total_hard_cap':152, 'openssl_max':1,
        'explicit_psql_dispatches':35,'sql_text_reserved':171,'driver_install_seconds':60,'driver_wheel_downloads':3,'native_child_seconds':15,'native_child_calls':1,'sql_normal':170,'native_sql_normal':5,'native_sql_capacity':6,'native_terminal_sql':5,'guard_fixture_sql_reserved':40,
        'sql_setup_slots':15,'sql_metadata_slots':100,'sql_numeric_observers':4,'sql_final_absence':1,
        'auth_http_max':21,'accounts_max':4,'health_max':1,
        'http_retries':0,'work_seconds':300,'cleanup_seconds':120,
        'new_mutation_cutoff_seconds':220,'auth_closing_seconds_reserved':80,
        'physical_cleanup_seconds_reserved':120,
        'internal_sql_total':None,'hosted_total':None,'hosted_cap':2349,
        'full_wal':False,'READY':False}

def register():
    return {'format':'single-measurement-plan-v1','attempt':ATTEMPT,'limits':LIMITS,
        'command_register':command_register(),'full_internal_sql_bound':None,
        'complete_WAL':False,'READY':False,'source_only_tests_are_measurement':False,
        'historical_47_posts_reclassified':False}

# Offline operator proposal only. No transport, counters, rights or execution.
def operator_proposal_register():
    sources=28;retired_workflows=10;installation_files=sources+2
    phases={'preflight':retired_workflows+10,'install':installation_files+8,
        'dispatch_guard':retired_workflows+7,'dispatch':1,'poll':20,
        'close':retired_workflows+7,'readback':10}
    return {'format':'four-role-operator-proposal-v2','phase_caps':phases,
        'total':sum(phases.values()),'get_max':sum(phases.values())-5,
        'mutations_max':5,'source_files':sources,'installation_files':installation_files,
        'retired_workflows':retired_workflows,'poll_spacing_seconds':40,
        'poll_window_seconds':900,'disable_put_max':1,'disable_verify_get_max':3,
        'close_plus_readback_reserved':phases['close']+phases['readback'],
        'runner_explicit_gets':sources+2+4+4,'native_internal_http':None,
        'artifact_count_max':2,'artifact_zip_bytes_max':2*LIMITS['export_bytes'],
        'measurement_members_max':LIMITS['producer_files'],
        'measurement_member_bytes_max':LIMITS['producer_file_bytes'],
        'measurement_export_bytes_max':LIMITS['export_bytes'],
        'operator_implementation_verified':False,'execution_authorized':False}
