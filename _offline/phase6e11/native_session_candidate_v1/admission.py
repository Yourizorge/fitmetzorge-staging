"""Private-only execution identity and bounded original metadata transport.

No personal token and no public-repository token accepted. Native artifact
upload is performed by the separately pinned workflow action, never this file.
"""
import datetime
import io
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from plan import ATTEMPT, GO, LIMITS, ORIGINS, REPOSITORY, REPOSITORY_ID, SOURCE_REPOSITORY, encode, sha

HERE=pathlib.Path(__file__).resolve().parent
def need(condition, reason):
    if not condition:raise RuntimeError(reason)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

class HTTP:
    def __init__(self,cap=4):
        need(cap in (4,30),'explicit_http_cap')
        self.calls=[];self.cap=cap
    def get(self,url,*,token=None,limit=1048576,redirect=False):
        parsed=urllib.parse.urlsplit(url)
        need(parsed.scheme=='https' and not parsed.username and not parsed.password,'https')
        need(not token or parsed.hostname=='api.github.com','token_origin')
        headers={'Accept':'application/vnd.github+json','User-Agent':'fmz-one-measurement'}
        if token:headers['Authorization']='Bearer '+token
        need(len(self.calls)<self.cap,'explicit_http_cap')
        self.calls.append({'ordinal':len(self.calls)+1,'host':parsed.hostname,'authenticated':bool(token)})
        opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
        try:response=opener.open(urllib.request.Request(url,headers=headers),timeout=15)
        except urllib.error.HTTPError as error:
            if redirect and error.code==302:
                location=error.headers['Location'];error.close();return location
            if error.code==404:error.close();return None
            error.close();raise RuntimeError('http_status') from None
        with response:
            value=response.read(limit+1);need(len(value)<=limit,'http_bytes');return value
    def api(self,path,token):
        value=self.get('https://api.github.com/repos/'+REPOSITORY+path,token=token)
        need(value is not None,'api_missing');return json.loads(value)

def identity(env):
    need(sys.platform=='linux','linux_only')
    import platform
    need(platform.machine() in ('x86_64','AMD64') and sys.byteorder=='little','route_architecture')
    need(env.get('GITHUB_ACTIONS')=='true' and env.get('GITHUB_REPOSITORY')==REPOSITORY
         and env.get('GITHUB_REPOSITORY_ID')==str(REPOSITORY_ID),'private_identity')
    need(env.get('GITHUB_REF')=='refs/heads/main' and env.get('GITHUB_EVENT_NAME')=='workflow_dispatch'
         and env.get('GITHUB_RUN_ATTEMPT')=='1','one_manual_attempt')
    need(env.get('OWNER_GO')==GO,'specific_owner_go_required')
    need(env.get('GITHUB_ACTOR')=='Yourizorge' and
         env.get('GITHUB_TRIGGERING_ACTOR')=='Yourizorge','owner_actor')
    need(re.fullmatch('[1-9][0-9]*',env.get('GITHUB_RUN_ID','')),'run_id')
    for key in ('SOURCE_COMMIT','GITHUB_SHA','GITHUB_WORKFLOW_SHA'):
        need(re.fullmatch('[a-f0-9]{40}',env.get(key,'')),key)
    need(env['GITHUB_SHA']==env['GITHUB_WORKFLOW_SHA'],'workflow_commit')
    for key in ('SOURCE_MANIFEST_SHA256','WORKFLOW_SHA256'):
        need(re.fullmatch('[a-f0-9]{64}',env.get(key,'')),key)
    return {'source_commit':env['SOURCE_COMMIT'],'private_commit':env['GITHUB_SHA'],
            'run_id':env['GITHUB_RUN_ID'],'workflow_sha256':env['WORKFLOW_SHA256'],
            'manifest_sha256':env['SOURCE_MANIFEST_SHA256'],'repository_id':REPOSITORY_ID,
            'actor':'Yourizorge'}

def sources(root,env,http=None):
    raw=(HERE/'sources.json').read_bytes();need(sha(raw)==env['SOURCE_MANIFEST_SHA256'],'manifest_sha')
    manifest=json.loads(raw);need(manifest['format']=='single-measurement-sources-v1','manifest_format')
    need(len(manifest['files'])==28 and set(ORIGINS)<=set(manifest['files']),'source_inventory')
    for name,digest in manifest['files'].items():
        need(re.fullmatch(r'[A-Za-z0-9_./-]+',name) and '..' not in name.split('/') and not name.startswith('/'),'source_path')
        path=root/name;need(not path.is_symlink() and sha(path.read_bytes())==digest,'source_changed')
        if http:
            actual=http.get('https://raw.githubusercontent.com/'+SOURCE_REPOSITORY+'/'+env['SOURCE_COMMIT']+'/'+name)
            need(actual is not None and sha(actual)==digest,'public_exact_source')
    workflow=root/'.github/workflows/phase6e-native-session.yml'
    need(sha(workflow.read_bytes())==env['WORKFLOW_SHA256'] and
         workflow.read_bytes()==(HERE/'workflow.candidate.yml').read_bytes(),'workflow_bytes')
    return manifest

def intent_name():return ATTEMPT+'-intent'
def intent_path():return pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-four-role-readback-intent'/'intent.json'
def permission_check(http,token):
    repo=http.api('',token)
    need(repo.get('private') is True and repo.get('id')==REPOSITORY_ID
         and repo.get('owner',{}).get('login')=='Yourizorge','private_repo')
    # Existing policy smoke is retained. The artifact's actual expiry is checked
    # below; do not request repository administration for another settings GET.

def preflight(root):
    import closed_readback as closed
    env=os.environ;closed.phase('identity');binding=identity(env)
    closed.phase('receiptwrite');reserve_phase('preflight',binding)
    http=HTTP(cap=30);token=env['GH_TOKEN']
    closed.phase('identity');permission_check(http,token)
    closed.phase('source');sources(root,env,http)
    closed.phase('metadata')
    inventory=http.api('/actions/artifacts?per_page=100',token)
    need(inventory.get('total_count',101)<100,'prior_intent_inventory_truncated')
    need(not any(a.get('name')==intent_name() for a in inventory['artifacts']),'attempt_already_consumed')
    # Native artifact may expire after 90 days: Main must permanently retire
    # this single-use workflow after the accepted run. No automatic reactivation.
    closed.phase('receiptwrite')
    path=intent_path();path.parent.mkdir(mode=0o700,parents=True,exist_ok=False)
    value={'format':'single-measurement-intent-v1','attempt':ATTEMPT,'binding':binding,
        'accepted_dispatch_consumes_new_diagnostic_attempt':True,'extra_attempt':True,
        'measurement_internal_cost_exception':True,'READY':False,'preflight_http':http.calls}
    with path.open('xb') as f:f.write(encode(value));f.flush();os.fsync(f.fileno())

def artifact_readback(http,token,artifact_id,expected_name,expected):
    import closed_readback
    return closed_readback.read(http,token,artifact_id,expected_name,expected,
        repository=REPOSITORY,run_id=os.environ['GITHUB_RUN_ID'],
        limits=LIMITS)

ADAPTER = '_offline/phase6e11/intent_readback_v1/intent_readback.py'
ADAPTER_SHA = '934ca4cc2a5bdb6e96e72f0330217f4f425407d4aafa952ec96b9c3dd476c94e'

def reserve_phase(name,binding):
    need(name in ('preflight','read-intent','read-export'),'phase_name')
    path=pathlib.Path(os.environ['RUNNER_TEMP'])/('fmz-four-role-readback-'+name+'-reserved.json')
    raw=encode({'phase':name,'binding':binding,'uncertain_calls_not_refunded':True})
    with path.open('xb') as f:f.write(raw);f.flush();os.fsync(f.fileno())
    need(path.read_bytes()==raw,'phase_reservation')

def failure_path():
    return pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-four-role-readback-failure.json'

def failure_receipt(value):
    import closed_readback as closed
    if type(value) is dict and value.get('format')=='four-role-native-step-failure-v2':
        need(set(value)=={'format','stage','outcome','original_producer_receipt_available','READY'}
             and value['stage'] in ('preflight','intent_upload','read_intent')
             and value['outcome'] in ('failure','cancelled')
             and value['original_producer_receipt_available'] is False
             and value['READY'] is False,'failure_schema')
        return value
    need(type(value) is dict and set(value)=={
        'format','status','last_observed_phase','code','secondary_receipt_write','READY'},
        'failure_schema')
    need(value['format']=='account-probe-closed-readback-v1' and value['status']=='NO_GO'
         and value['last_observed_phase'] in closed.PHASES
         and value['code'] in closed.CODES
         and type(value['secondary_receipt_write']) is bool
         and value['READY'] is False,'failure_schema')
    return value

def store_failure(value):
    import closed_readback as closed
    raw=closed.encode(failure_receipt(value))
    need(len(raw)<=4096,'failure_size')
    path=failure_path()
    with path.open('xb') as f:f.write(raw);f.flush();os.fsync(f.fileno())
    closed.need(path.read_bytes()==raw,'receipt_write')

def check_failure(root):
    import closed_readback as closed
    path=failure_path()
    if not path.exists():
        # Native step failure or killed producer is an observed workflow outcome,
        # never a reconstructed producer error or inferred HTTP/PG count.
        outcomes=tuple(os.environ.get(k) for k in
            ('PREFLIGHT_OUTCOME','INTENT_UPLOAD_OUTCOME','READ_INTENT_OUTCOME'))
        need(all(x in ('success','failure','cancelled','skipped') for x in outcomes),'step_outcomes')
        stage=None
        for i,name in enumerate(('preflight','intent_upload','read_intent')):
            if outcomes[i] in ('failure','cancelled') and all(x=='success' for x in outcomes[:i]) and all(x=='skipped' for x in outcomes[i+1:]):
                stage=name;outcome=outcomes[i];break
        need(stage is not None,'failure_outcome_unproven')
        store_failure({'format':'four-role-native-step-failure-v2','stage':stage,
            'outcome':outcome,'original_producer_receipt_available':False,'READY':False})
    need(path.is_file() and not path.is_symlink() and path.stat().st_size<=4096,'failure_file')
    raw=path.read_bytes()
    failure_receipt(closed.strict_json(raw))

def captured_preflight(root):
    import closed_readback as closed
    return closed.capture(lambda:preflight(root),writer=store_failure)

def read_intent(root):
    import closed_readback as closed
    import types
    try:
        closed.phase('identity');binding=identity(os.environ)
        closed.phase('receiptwrite');reserve_phase('read-intent',binding)
        closed.phase('source')
        raw=(root/ADAPTER).read_bytes()
        closed.need(sha(raw)==ADAPTER_SHA,'original_bytes')
        adapter=types.ModuleType('bound_intent_readback')
        adapter.__file__=str(root/ADAPTER)
        exec(compile(raw,adapter.__file__,'exec'),adapter.__dict__)
    except BaseException as error:
        last_phase=closed._phase
        def fail():
            closed.phase(last_phase)
            raise error
        return closed.capture(fail,writer=store_failure)
    # artifact_readback imports this same closed_readback object; no duplicate
    # class or _phase state. The adapter verifies identity and all source bytes.
    return adapter.read_intent(root,sys.modules[__name__],closed,failure_writer=store_failure)


def execution_binding(root):
    binding=identity(os.environ);sources(root,os.environ)
    proof=json.loads((intent_path().parent/'readback.json').read_bytes())
    need(proof['binding']==binding and proof['native_hash_verified'] is True
         and proof['intent_sha256']==sha(intent_path().read_bytes()),'durable_intent_required')
    return binding

def export_files(folder):
    folder=pathlib.Path(folder);allowed={'intent.json','network-intent.json','pg-intent.json',
        'migrate-intent.json','auth-intent.json','result.json','progress.json','role-evidence.json'}
    need(folder.is_dir() and not folder.is_symlink(),'export_folder')
    result={}
    for path in folder.iterdir():
        need(path.name in allowed and path.is_file() and not path.is_symlink(),'export_member')
        raw=path.read_bytes();need(len(raw)<=LIMITS['producer_file_bytes'],'export_size')
        # Additional deny scan; producers are the actual closed-schema boundary.
        need(not re.search(rb'-----BEGIN|postgres(?:ql)?://|Bearer |"(?:access_token|refresh_token|password|dsn|private_key)"|eyJ[A-Za-z0-9_-]+\.',raw,re.I),'export_secret')
        from closed_readback import strict_json
        value=strict_json(raw);validate_metadata(path.name,value);result[path.name]=raw
    need(0<len(result)<=LIMITS['producer_files'] and sum(map(len,result.values()))<=LIMITS['export_bytes'],'export_total')
    # Compare independently stored originals; no role receipt may silently
    # refer to a different source/run even if its field formats are valid.
    original={name:json.loads(raw) for name,raw in result.items()}
    need('intent.json' in original,'export_intent')
    outer=original['intent.json']['binding']
    import role_schema
    for name in ('progress.json','result.json'):
        if name in original:need(original[name]['binding']==outer,'export_binding')
    if 'progress.json' in original:
        role_schema.verify_binding({'records':original['progress.json']['role_records'],'result':None},outer)
    if 'role-evidence.json' in original:
        role_schema.verify_binding(original['role-evidence.json'],outer)
    terminal=original.get('result.json')
    if terminal and terminal['status']=='OBSERVATIONS_ONLY':
        need('role-evidence.json' in original,'role_terminal_missing')
        role=original['role-evidence.json']['result']
        role_schema.verify_guard_completion(original['role-evidence.json'])
    return result

def validate_metadata(name,value):
    # Positive field schema, in addition to the deny scan. No arbitrary payload,
    # argv, HTTP body, exception message, SQL text or generic metadata slot.
    if name=='role-evidence.json':
        import role_schema
        role_schema.export(value);return
    common={'binding','READY'}
    schema={
      'intent.json':common|{'attempt','nonce','labels','limits','consumes_new_diagnostic_attempt'},
      'network-intent.json':{'name','labels','internal'},
      'pg-intent.json':{'name','image','image_id','labels'},
      'migrate-intent.json':{'name','image','image_id','labels'},
      'auth-intent.json':{'name','image','image_id','labels'},
      'progress.json':common|{'format','events','observations','errors','last_dispatch_phase','network_subnet','auth_requests','role_records'},
      'result.json':common|{'format','status','events','observations','errors','account_action_confirmed',
          'account_users_sessions_absent','containers_absent','docker_work_calls','docker_cleanup_calls',
          'account_absence_original','explicit_sql_reserved',
          'http_auth_attempts','explicit_psql_dispatches','openssl_attempts','psql_dispatch_is_not_statement_count',
          'total_internal_sql','startup_capture_complete','shutdown_capture_complete','WAL_complete',
          'hosted_attempt_used','seconds','network_subnet','auth_requests'}}
    need(type(value) is dict and set(value)==schema[name],'metadata_fields')
    patterns={'source_commit':r'[a-f0-9]{40}','private_commit':r'[a-f0-9]{40}',
        'workflow_sha256':r'[a-f0-9]{64}','manifest_sha256':r'[a-f0-9]{64}','run_id':r'[1-9][0-9]*',
        'fmz.source':r'[a-f0-9]{40}','fmz.run':r'[1-9][0-9]*','fmz.nonce':r'[a-f0-9]{32}',
        'nonce':r'[a-f0-9]{32}','name':r'fmz-(?:pg|auth|migrate|measure)-[a-f0-9]{32}',
        'image_id':r'sha256:[a-f0-9]{64}','lsn':r'[0-9A-F]+/[0-9A-F]+',
        'wal_bytes':r'[0-9]+','stats_reset':r'[0-9T: .+\-]+','network_subnet':r'[0-9.]+/[0-9]+'}
    phases={'initialization','certificate','context','pull_pg','pull_auth','image_pg','image_auth','network_absent',
        'network_create','network_identity','name_inventory','identity','pg_ready','schema_role','before_migrate',
        'migrate_wait','after_migrate','auth_passive','account_absence','role_metadata','after_actions','after_auth_stop',
        'remove_network','network_absence','measurement','cleanup_network','cleanup_checkpoint','failed_dispatch_checkpoint',
        'termination_during_cleanup','cleanup_unexpected','signal_restore','final_export','route_server','route_capability','route_inspect','route_proc',
        'route_internal','route_request','route_snapshot','route_final_checkpoint','owned_network','owned_container'}
    phases|={prefix+role for prefix in ('create_','start_','stop_','remove_','cleanup_') for role in ('pg','migrate','auth')}
    phases|={'guard_setup','guard_seed','guard_verify','guard_delete','native_absence','native_child'}
    phases|={'auth_'+str(i) for i in range(1,22)}
    from measure import GUARD_CODES
    from account_transport import CODES
    import owned_route
    literals={'format':{'single-measurement-prefix-v1','single-measurement-original-v1'},
        'phase':phases,'last_dispatch_phase':phases,'attempt':{ATTEMPT},'fmz.measurement':{ATTEMPT},
        'status':{'OBSERVATIONS_ONLY','INCOMPLETE'},'domain':{'docker_cli','auth_http','openssl_cli','native_child'},
        'error_class':{'GuardError','RequestError','RouteError','RuntimeError','ValueError','OSError','TimeoutError','AssertionError','Error'},
        'guard_code':set(GUARD_CODES)|set(CODES)|set(owned_route.CODES)|{'external_failure','unclassified_guard'},'actor':{'Yourizorge'},
        'image':{__import__('plan').PG,__import__('plan').AUTH}}
    dict_keys={'binding':{'source_commit','private_commit','run_id','workflow_sha256','manifest_sha256','repository_id','actor'},
        'labels':{'fmz.measurement','fmz.nonce','fmz.source','fmz.run'},'limits':set(LIMITS),
        'account_absence_original':{'users','sessions'}}
    list_keys={'events':{'ordinal','phase','domain','closing','confirmed','outcome_unknown','status','entered_seconds','returned_seconds'},
        'observations':{'phase','version','calls','auth_calls','temp_blks_read','temp_blks_written','dealloc',
            'stats_reset','lsn','wal_bytes','auth_backends','tls_backends','complete_sql','complete_WAL'},
        'errors':{'phase','last_dispatch_phase','guard_code','error_class'}}
    def leaf(key,item):
        if type(item) is str:
            need((key in patterns and re.fullmatch(patterns[key],item)) or
                 (key in literals and item in literals[key]),'metadata_string')
        else:need(item is None or type(item) in (bool,int,float),'metadata_scalar')
    for key,item in value.items():
        if key=='role_records':
            import role_schema
            role_schema.records(item);continue
        if key=='auth_requests':
            from account_transport import validate
            need(type(item) is list and len(item)<=21,'request_metadata')
            for index,row in enumerate(item):
                validate(row)
                need(row['action'] in ('health','create','login','user','logout','delete'),'request_order')
            continue
        if key in dict_keys:
            if key=='account_absence_original' and item is None:continue
            need(type(item) is dict and set(item)==dict_keys[key],'metadata_nested_fields')
            for sub,entry in item.items():leaf(sub,entry)
        elif key in list_keys:
            need(type(item) is list and len(item)<=192,'metadata_list')
            for row in item:
                need(type(row) is dict and set(row)<=list_keys[key],'metadata_row_fields')
                for sub,entry in row.items():leaf(sub,entry)
        else:leaf(key,item)
    need(value.get('READY',False) is False,'no_admission')
    if name=='result.json':
        need(value['WAL_complete'] is False and value['total_internal_sql'] is None
             and value['startup_capture_complete'] is False and value['shutdown_capture_complete'] is False
             and value['hosted_attempt_used'] is False and value['psql_dispatch_is_not_statement_count'] is True,
             'no_false_coverage')
        if value['status']=='OBSERVATIONS_ONLY':
            need(value['errors']==[] and value['account_action_confirmed'] is True
                 and value['account_users_sessions_absent'] is True and value['containers_absent'] is True,
                 'terminal_incomplete')
            need(value['http_auth_attempts']==21 and value['explicit_psql_dispatches']==35
                 and value['explicit_sql_reserved']==171,'terminal_counts')
            expected=['health']+['create','login','user']*4+['logout','delete']*4
            need([x['action'] for x in value['auth_requests']]==expected and
                 all(x['category']=='response_ok' and x['close_confirmed'] is True for x in value['auth_requests']),
                 'terminal_requests')

def _read_export(root):
    import closed_readback as closed
    closed.phase('identity');binding=identity(os.environ)
    closed.phase('receiptwrite');reserve_phase('read-export',binding)
    closed.phase('source');sources(root,os.environ)
    closed.phase('members');expected=export_files(pathlib.Path(os.environ['MEASURE_WORK'])/'export')
    for name in ('intent.json','result.json','progress.json'):
        if name in expected:need(json.loads(expected[name])['binding']==binding,'original_binding')
    need('result.json' in expected and 'intent.json' in expected,'terminal_original_required')
    result=artifact_readback(HTTP(),os.environ['GH_TOKEN'],os.environ['ARTIFACT_ID'],ATTEMPT+'-metadata',expected)
    result['binding']=binding
    path=pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-private-export-readback.json'
    closed.phase('receiptwrite')
    with path.open('xb') as f:f.write(encode(result));f.flush();os.fsync(f.fileno())
    need(path.read_bytes()==encode(result),'receipt_readback')
    # Metadata only; workflow log stays private with native 90-day retention.
    print(encode(result).decode(),end='')

def read_export(root):
    import closed_readback
    return closed_readback.capture(lambda:_read_export(root))

if __name__=='__main__':
    try:
        root=HERE.parents[2]
        {'preflight':captured_preflight,'read-intent':read_intent,'read-export':read_export,
         'check-failure':check_failure,
         'check-export':lambda r:export_files(pathlib.Path(os.environ['MEASURE_WORK'])/'export')}[sys.argv[1]](root)
    except BaseException:
        # read-export already emits a closed precise phase; no exception text.
        try:print('{"status":"NO_GO","stage":"private_measurement_gate","raw_error_omitted":true}')
        except BaseException:pass  # Never emit a chained traceback on broken stdout.
        sys.exit(1)
