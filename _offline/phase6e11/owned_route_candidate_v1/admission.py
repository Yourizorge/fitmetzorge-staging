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
    def __init__(self):self.calls=[]
    def get(self,url,*,token=None,limit=1048576,redirect=False):
        parsed=urllib.parse.urlsplit(url)
        need(parsed.scheme=='https' and not parsed.username and not parsed.password,'https')
        need(not token or parsed.hostname=='api.github.com','token_origin')
        headers={'Accept':'application/vnd.github+json','User-Agent':'fmz-one-measurement'}
        if token:headers['Authorization']='Bearer '+token
        self.calls.append({'ordinal':len(self.calls)+1,'host':parsed.hostname,'authenticated':bool(token)})
        need(len(self.calls)<=24,'explicit_http_cap')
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
    need(len(manifest['files'])==16 and set(ORIGINS)<=set(manifest['files']),'source_inventory')
    for name,digest in manifest['files'].items():
        need(re.fullmatch(r'[A-Za-z0-9_./-]+',name) and '..' not in name.split('/') and not name.startswith('/'),'source_path')
        path=root/name;need(not path.is_symlink() and sha(path.read_bytes())==digest,'source_changed')
        if http:
            actual=http.get('https://raw.githubusercontent.com/'+SOURCE_REPOSITORY+'/'+env['SOURCE_COMMIT']+'/'+name)
            need(actual is not None and sha(actual)==digest,'public_exact_source')
    workflow=root/'.github/workflows/phase6e-owned-route.yml'
    need(sha(workflow.read_bytes())==env['WORKFLOW_SHA256'] and
         workflow.read_bytes()==(HERE/'workflow.candidate.yml').read_bytes(),'workflow_bytes')
    return manifest

def intent_name():return ATTEMPT+'-intent'
def intent_path():return pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-owned-route-intent'/'intent.json'
def permission_check(http,token):
    repo=http.api('',token)
    need(repo.get('private') is True and repo.get('id')==REPOSITORY_ID
         and repo.get('owner',{}).get('login')=='Yourizorge','private_repo')
    # Existing policy smoke is retained. The artifact's actual expiry is checked
    # below; do not request repository administration for another settings GET.

def preflight(root):
    env=os.environ;binding=identity(env);http=HTTP();token=env['GH_TOKEN']
    permission_check(http,token);sources(root,env,http)
    inventory=http.api('/actions/artifacts?per_page=100',token)
    need(inventory.get('total_count',101)<100,'prior_intent_inventory_truncated')
    need(not any(a.get('name')==intent_name() for a in inventory['artifacts']),'attempt_already_consumed')
    # Native artifact may expire after 90 days: Main must permanently retire
    # this single-use workflow after the accepted run. No automatic reactivation.
    path=intent_path();path.parent.mkdir(mode=0o700,parents=True,exist_ok=False)
    value={'format':'single-measurement-intent-v1','attempt':ATTEMPT,'binding':binding,
        'accepted_dispatch_consumes_new_diagnostic_attempt':True,'extra_attempt':True,
        'measurement_internal_cost_exception':True,'READY':False,'preflight_http':http.calls}
    with path.open('xb') as f:f.write(encode(value));f.flush();os.fsync(f.fileno())

def artifact_readback(http,token,artifact_id,expected_name,expected):
    need(re.fullmatch('[1-9][0-9]*',artifact_id),'artifact_id')
    meta=http.api('/actions/artifacts/'+artifact_id,token)
    need(meta['name']==expected_name and meta['expired'] is False
         and str(meta['workflow_run']['id'])==os.environ['GITHUB_RUN_ID'],'artifact_binding')
    parse=lambda value:datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    days=(parse(meta['expires_at'])-parse(meta['created_at'])).total_seconds()/86400
    need(89.99<=days<=90.01,'artifact_expiry')
    url=http.get('https://api.github.com/repos/'+REPOSITORY+'/actions/artifacts/'+artifact_id+'/zip',token=token,redirect=True)
    need(isinstance(url,str),'artifact_redirect')
    parsed=urllib.parse.urlsplit(url)
    need(parsed.scheme=='https' and parsed.hostname and
         (parsed.hostname.endswith('.blob.core.windows.net') or parsed.hostname.endswith('.actions.githubusercontent.com')),
         'signed_storage_origin')
    raw=http.get(url,limit=2*LIMITS['export_bytes'])  # NEVER forward GitHub token
    need(raw is not None,'artifact_bytes')
    digest=meta.get('digest');need(digest=='sha256:'+sha(raw),'native_archive_digest')
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        need(len(archive.infolist())==len(expected) and set(archive.namelist())==set(expected),'archive_members')
        for info in archive.infolist():
            need(not info.is_dir() and info.file_size<=LIMITS['producer_file_bytes'],'member_size')
            need(archive.read(info)==expected[info.filename],'original_byte_identity')
    need(http.get('https://api.github.com/repos/'+REPOSITORY+'/actions/artifacts/'+artifact_id) is None,'anonymous_access')
    return {'artifact_id':int(artifact_id),'archive_sha256':sha(raw),'expires_at':meta['expires_at'],
            'native_hash_verified':True,'anonymous_status':404,'http':http.calls,'READY':False}

def read_intent(root):
    binding=identity(os.environ);sources(root,os.environ)
    path=intent_path();original=path.read_bytes()
    need(json.loads(original)['binding']==binding,'intent_binding')
    proof=artifact_readback(HTTP(),os.environ['GH_TOKEN'],os.environ['ARTIFACT_ID'],intent_name(),{'intent.json':original})
    proof['binding']=binding;proof['intent_sha256']=sha(original)
    with (path.parent/'readback.json').open('xb') as f:f.write(encode(proof));f.flush();os.fsync(f.fileno())

def execution_binding(root):
    binding=identity(os.environ);sources(root,os.environ)
    proof=json.loads((intent_path().parent/'readback.json').read_bytes())
    need(proof['binding']==binding and proof['native_hash_verified'] is True
         and proof['intent_sha256']==sha(intent_path().read_bytes()),'durable_intent_required')
    return binding

def export_files(folder):
    folder=pathlib.Path(folder);allowed={'intent.json','network-intent.json','pg-intent.json',
        'migrate-intent.json','auth-intent.json','result.json','progress.json'}
    need(folder.is_dir() and not folder.is_symlink(),'export_folder')
    result={}
    for path in folder.iterdir():
        need(path.name in allowed and path.is_file() and not path.is_symlink(),'export_member')
        raw=path.read_bytes();need(len(raw)<=LIMITS['producer_file_bytes'],'export_size')
        # Additional deny scan; producers are the actual closed-schema boundary.
        need(not re.search(rb'-----BEGIN|postgres(?:ql)?://|Bearer |"(?:access_token|refresh_token|password|dsn|private_key)"|eyJ[A-Za-z0-9_-]+\.',raw,re.I),'export_secret')
        value=json.loads(raw);validate_metadata(path.name,value);result[path.name]=raw
    need(0<len(result)<=LIMITS['producer_files'] and sum(map(len,result.values()))<=LIMITS['export_bytes'],'export_total')
    return result

def validate_metadata(name,value):
    # Positive field schema, in addition to the deny scan. No arbitrary payload,
    # argv, HTTP body, exception message, SQL text or generic metadata slot.
    common={'binding','READY'}
    schema={
      'intent.json':common|{'attempt','nonce','labels','limits','consumes_new_diagnostic_attempt'},
      'network-intent.json':{'name','labels','internal'},
      'pg-intent.json':{'name','image','image_id','labels'},
      'migrate-intent.json':{'name','image','image_id','labels'},
      'auth-intent.json':{'name','image','image_id','labels'},
      'progress.json':common|{'format','events','observations','errors','last_dispatch_phase','network_subnet','health','route','owned_health'},
      'result.json':common|{'format','status','events','observations','errors','account_action_confirmed',
          'account_users_sessions_absent','containers_absent','docker_work_calls','docker_cleanup_calls',
          'account_absence_original','explicit_sql_reserved',
          'http_auth_attempts','explicit_psql_dispatches','openssl_attempts','psql_dispatch_is_not_statement_count',
          'total_internal_sql','startup_capture_complete','shutdown_capture_complete','WAL_complete',
          'hosted_attempt_used','seconds','network_subnet','health','route','owned_health'}}
    need(type(value) is dict and set(value)==schema[name],'metadata_fields')
    patterns={'source_commit':r'[a-f0-9]{40}','private_commit':r'[a-f0-9]{40}',
        'workflow_sha256':r'[a-f0-9]{64}','manifest_sha256':r'[a-f0-9]{64}','run_id':r'[1-9][0-9]*',
        'fmz.source':r'[a-f0-9]{40}','fmz.run':r'[1-9][0-9]*','fmz.nonce':r'[a-f0-9]{32}',
        'nonce':r'[a-f0-9]{32}','name':r'fmz-(?:pg|auth|migrate|measure)-[a-f0-9]{32}',
        'image_id':r'sha256:[a-f0-9]{64}','lsn':r'[0-9A-F]+/[0-9A-F]+',
        'wal_bytes':r'[0-9]+','stats_reset':r'[0-9T: .+\-]+','network_subnet':r'[0-9.]+/[0-9]+'}
    phases={'initialization','certificate','context','pull_pg','pull_auth','image_pg','image_auth','network_absent',
        'network_create','network_identity','name_inventory','identity','pg_ready','schema_role','before_migrate',
        'migrate_wait','after_migrate','auth_passive','account_absence','after_actions','after_auth_stop',
        'remove_network','network_absence','measurement','cleanup_network','cleanup_checkpoint','failed_dispatch_checkpoint',
        'termination_during_cleanup','cleanup_unexpected','signal_restore','final_export','route_server','route_capability','route_inspect','route_proc',
        'route_internal','route_request','route_snapshot','route_final_checkpoint','owned_network','owned_container'}
    phases|={prefix+role for prefix in ('create_','start_','stop_','remove_','cleanup_') for role in ('pg','migrate','auth')}
    phases|={'auth_'+str(i) for i in range(1,5)}
    from measure import GUARD_CODES
    from health_request import CATEGORIES
    from route_observation import CODES
    import owned_route
    literals={'format':{'single-measurement-prefix-v1','single-measurement-original-v1'},
        'phase':phases,'last_dispatch_phase':phases,'attempt':{ATTEMPT},'fmz.measurement':{ATTEMPT},
        'status':{'OBSERVATIONS_ONLY','INCOMPLETE'},'domain':{'docker_cli','auth_http','openssl_cli'},
        'error_class':{'GuardError','HealthError','RouteError','RuntimeError','ValueError','OSError','TimeoutError','AssertionError','Error'},
        'guard_code':set(GUARD_CODES)|set(CATEGORIES)|set(CODES)|set(owned_route.CODES)|{'external_failure','unclassified_guard'},'actor':{'Yourizorge'},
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
        if key=='owned_health':
            if item is not None:
                owned_route.validate_record(item)
                need(item['health']==value['health'],'owned_health_consistency')
            continue
        if key=='route':
            from route_observation import validate_route
            validate_route(item)
            continue
        if key=='health':
            from health_request import validate_record
            validate_record(item)
            continue
        if key in dict_keys:
            if key=='account_absence_original' and item is None:continue
            need(type(item) is dict and set(item)==dict_keys[key],'metadata_nested_fields')
            for sub,entry in item.items():leaf(sub,entry)
        elif key in list_keys:
            need(type(item) is list and len(item)<=128,'metadata_list')
            for row in item:
                need(type(row) is dict and set(row)<=list_keys[key],'metadata_row_fields')
                for sub,entry in row.items():leaf(sub,entry)
        else:leaf(key,item)
    need(value.get('READY',False) is False,'no_admission')

def read_export(root):
    binding=identity(os.environ);sources(root,os.environ)
    expected=export_files(pathlib.Path(os.environ['MEASURE_WORK'])/'export')
    result=artifact_readback(HTTP(),os.environ['GH_TOKEN'],os.environ['ARTIFACT_ID'],ATTEMPT+'-metadata',expected)
    result['binding']=binding
    path=pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-private-export-readback.json'
    with path.open('xb') as f:f.write(encode(result))
    # Metadata only; workflow log stays private with native 90-day retention.
    print(encode(result).decode(),end='')

if __name__=='__main__':
    try:
        root=HERE.parents[2]
        {'preflight':preflight,'read-intent':read_intent,'read-export':read_export,
         'check-export':lambda r:export_files(pathlib.Path(os.environ['MEASURE_WORK'])/'export')}[sys.argv[1]](root)
    except BaseException:
        print('{"status":"NO_GO","stage":"private_measurement_gate","raw_error_omitted":true}')
        sys.exit(1)
