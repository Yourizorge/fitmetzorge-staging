"""One proposed disposable measurement, NOT admission or an SQL upper bound."""
import ast
import hashlib
import json
import pathlib

BASELINE = '022f29dca91c649098dc7b62f55353acc112eb39'
REPOSITORY = 'Yourizorge/fitmetzorge-staging-evidence'
REPOSITORY_ID = 1479036277
SOURCE_REPOSITORY = 'Yourizorge/fitmetzorge-staging'
ATTEMPT = 'phase6e11-owned-route-20261202'
GO = 'APPROVE_ONE_PRIVATE_OWNED_ROUTE_UNKNOWN_INTERNAL_COSTS'
PG = 'supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb'
PG_ID = 'sha256:66089200353d90686fe9b252a47d17d078364bf47c50190852c33dc850a0191f'
AUTH = 'supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
E = '_offline/phase6e11/endchain_v1/'
ORIGINS = [E+'case_stack_v1/bootstrap.py', E+'quota_candidate_v1/runtime_registered_startup.py',
           E+'pg_auth_component/lifecycle.py']
# Includes startup, uncertainty and physical closure. Units are NOT SQL equivalents.
LIMITS = dict(normal_seconds=300, cleanup_seconds=120, job_minutes=15,
              docker_work_calls=50, docker_cleanup_calls=24, openssl_calls=1,
              pg_ready_polls=10, auth_passive_polls=40, auth_http=2,
              explicit_psql_dispatches=3, explicit_sql_text_commands=17,
              containers_created=3, simultaneous_containers=2,
              network_creations=1, volumes_created=0, automatic_restarts=0,
              execution_retries=0, account_creations=0, log_bytes=0,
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

def register():
    return {'format':'single-measurement-plan-v1', 'attempt':ATTEMPT, 'limits':LIMITS,
            'images':{'pg_registry_digest':PG, 'pg_image_config_id':PG_ID, 'auth_registry_digest':AUTH},
            'order':['private_identity_source_check','prior_intent_absent','intent_upload_readback',
                     'image_pull_inspect','private_internal_network','pg_create_start',
                     'bounded_pg_readiness','auth_schema_role','counters_before_migration',
                     'auth_migrate_once','counters_after_migration','auth_serve_once',
                     'passive_readiness','docker_server_version','internal_client_capability',
                     'before_runner_inspect_proc','owned_network_container_binding',
                     'reserve_health','owned_network_container_recheck','direct_ipv4_health_once','after_runner_inspect_proc',
                     'before_internal_inspect_proc','internal_health_once','after_internal_inspect_proc','stop_auth','stop_pg','remove_exact_containers_network',
                     'private_metadata_upload_readback'],
            'unknown_sql': ['initdb','migrate','serve','runner_health_http','internal_health_http','failed_commands','shutdown'],
            'full_internal_sql_bound':None, 'complete_WAL':False, 'READY':False,
            'command_register': command_register(), 'source_only_tests_are_measurement':False, 'historical_47_posts_reclassified':False}

def sha(raw): return hashlib.sha256(raw).hexdigest()
def encode(value): return (json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n').encode()

# Each value is a dispatch upper bound in its own unit, NOT a SQL bound.
# Uncertain dispatch stays charged. No image-pull/native-upload HTTP=0 claim.
def command_register():
    return {
      'docker_work_base_max':35,'docker_work_route_extra_max':11,
      'route_extra':{'server_version':1,'capability_no_network':1,
                     'four_inspect_snapshots':4,'four_proc_exec_snapshots':4,
                     'internal_single_get_exec':1},
      'docker_work_owned_binding_extra_max':4,'docker_work_max':50,'docker_cleanup_reserved':24,
      'docker_cli_total_max':74,'openssl_cli_max':1,
      'observer_container_shell_invocations_max':6,
      'capability_busybox_invocations_inside_one_exec':8,
      'internal_env_timeout_nc_invocations_inside_one_exec':3,
      'proc_rows_per_table_max':512,'proc_tables_per_snapshot':2,'proc_snapshots_max':4,
      'startup_shell_external_invocations':6,'auth_container_programs':2,
      'pg_isready_programs_inside_exec_max':10,'passive_sleep_programs_max':39,
      'workflow_python_entries':5,'workflow_timeout_wrapper':1,
      'auth_http_max':2,'runner_http_max':1,'internal_http_max':1,
      'psql_exec_included_in_docker_work':3,'explicit_sql_text_commands':17,
      'pg_ready_attempts_included':10,'passive_proc_polls_inside_one_exec':40,
      'candidate_source_files':16,'github_preflight_get_max':18,'intent_readback_get_max':4,'export_readback_get_max':4,
      'github_explicit_get_total_max':26,'github_per_http_instance_guard':24,
      'image_registry_http':None,'native_checkout_upload_http':None,
      'internal_sql_total':None,'hosted_total':None,'hosted_cap_unchanged':2349,'limits_proposed_not_execution_authority':True,
      'owned_inspect_call_timeout_seconds':3,'owned_direct_io_deadline_seconds':5,
      'cleanup_seconds_reserved':120,'work_seconds':300}
