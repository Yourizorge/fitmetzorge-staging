"""Offline callable cost proposal; not an execution/admission entrypoint."""
BASELINE='022f29dca91c649098dc7b62f55353acc112eb39'
MAX_CANDIDATE_SOURCES=20

def source_http_counts(count):
    if type(count) is not int or not 1<=count<=MAX_CANDIDATE_SOURCES:
        raise ValueError('final_source_inventory_required')
    return {'preflight_gets':count+2,'readback_gets':8,'total_explicit_gets':count+10}

def register():
    return {
      'format':'owned-ipv4-health-proposal-v1',
      'actual_execution_authorized_by_this_file':False,
      'existing_consumed_route_attempt':'46937560674',
      'reuse_attempt':False,
      'route':'exact_owned_container_ipv4_port_9999',
      'order':['existing_private_identity_source_and_durable_intent_gate',
               'existing_bounded_pg_auth_creation_migration_readiness',
               'existing_route_before_snapshot',
               'owned_network_inspect_by_full_id','owned_container_inspect_by_full_id',
               'reserve_one_http_and_checkpoint',
               'fresh_owned_network_inspect','fresh_owned_container_inspect',
               'compare_endpoint_pid_started_and_peer','single_direct_health_get',
               'existing_route_after_snapshot','at_most_one_existing_internal_comparison',
               'existing_exact_owned_cleanup','closed_private_export'],
      'docker_work_original_route_cap':46,
      'docker_work_added_owned_inspects':4,
      'docker_work_proposed_cap':50,
      'docker_cleanup_reserved':24,
      'docker_cli_total_proposed_cap':74,
      'additional_shell_or_container_programs':0,
      'health_http_total_max':2,
      'direct_runner_health_max':1,'internal_health_max':1,
      'account_actions':0,'psql_dispatches':3,'explicit_sql_reserved':17,
      'work_seconds':300,'cleanup_seconds':120,'job_minutes':15,
      'owned_inspect_timeout_seconds':3,'direct_network_io_deadline_seconds':5,
      'outer_sigterm_cleanup_guard_required':True,
      'containers_created_max':3,'simultaneous_containers_max':2,'networks_max':1,
      'network_internal':True,'extra_container':False,'installations':0,
      'restarts':0,'health_retries':0,'fallback_route':False,
      'producer_files_max':8,'producer_file_bytes_max':131072,'export_bytes_max':1048576,
      'cpu_memory_pid_tmpfs_changes':False,
      'github_preflight_formula':'N_final_candidate_sources + 2',
      'github_readback_gets':8,
      'candidate_sources_proposed_max':MAX_CANDIDATE_SOURCES,
      'github_preflight_proposed_max':22,
      'github_total_explicit_get_proposed_max':30,
      'github_combined_explicit_get_formula':'N_final_candidate_sources + 10',
      'private_candidate_source_count':None,
      'registry_and_native_upload_internal_http':None,
      'total_internal_sql':None,'full_WAL':False,'hosted_cap':2349,
      'product_LocalAuth_allowlist_changed':False,
      'private_run_assembly_complete':False,
      'READY':False}

