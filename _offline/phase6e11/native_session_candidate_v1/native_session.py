"""One original Store.connect / protocol transaction. Inactive until private GO.

No app writes, no substitute Auth authority, no terminal/WAL admission claim.
Ephemeral connection input travels through a pipe, never argv/artifacts/logs.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time

HERE=Path(__file__).resolve().parent
APP=HERE.parents[1]/'phase6e_server_v1'
QUERY="""select current_setting('server_version_num')::int version,
 pg_backend_pid() pid,
 (select system_identifier::text from pg_control_system()) system_identifier,
 (extract(epoch from pg_postmaster_start_time())*1000000)::bigint::text postmaster_start_us,
 current_database()='postgres' database_matches, session_user='postgres' role_matches,
 (select ssl from pg_stat_ssl where pid=pg_backend_pid()) ssl,
 exists(select 1 from auth.sessions where id=%s and user_id=%s
 and coalesce(not_after,'infinity'::timestamptz)>now()) session_live"""
KEYS={'format','status','phase','error','sql_started','sql_confirmed','rollback_attempted',
      'close_confirmed','identity','template_hashes','call_id','actor_sha256','session_sha256','auth_scope_sha256'}
PHASES=('input','import','configure','connect','readonly','session','commit_close','complete')

def sha(b):return hashlib.sha256(b).hexdigest()
def need(ok):
    if not ok:raise ValueError('native_session_invalid')

def validate(value):
    need(type(value)is dict and set(value)==KEYS)
    need(value['format']=='native-session-observation-v1' and value['status'] in ('OBSERVATIONS_ONLY','INCOMPLETE'))
    need(value['phase'] in PHASES and value['error'] in (None,'timeout','io','invalid','driver_or_protocol'))
    need(all(type(value[k]) is int and 0<=value[k]<=6 for k in ('sql_started','sql_confirmed')))
    need(all(type(value[k])is bool for k in ('rollback_attempted','close_confirmed')))
    need(type(value['template_hashes'])is list and len(value['template_hashes'])<=6)
    for d in [value['actor_sha256'],value['session_sha256'],value['auth_scope_sha256'],*value['template_hashes']]:
        need(d is None or type(d)is str and re.fullmatch('[a-f0-9]{64}',d))
    need(value['call_id'] is None or type(value['call_id'])is str and re.fullmatch('[a-f0-9-]{36}',value['call_id']))
    row=value['identity']
    if row is not None:
        need(type(row)is dict and set(row)=={'version','pid','system_identifier','postmaster_start_us','database_matches','role_matches','ssl','session_live'})
        need(type(row['version'])is int and 170000<=row['version']<180000)
        need(type(row['pid'])is int and 0<row['pid']<=2147483647)
        need(all(type(row[k])is str and re.fullmatch('[1-9][0-9]{0,19}',row[k]) for k in ('system_identifier','postmaster_start_us')))
        need(all(type(row[k])is bool for k in ('database_matches','role_matches','ssl','session_live')))
    if value['status']=='OBSERVATIONS_ONLY':
        need(value['phase']=='complete' and value['error'] is None and value['close_confirmed']
             and value['sql_started']==value['sql_confirmed']==5 and not value['rollback_attempted']
             and all(type(value[k])is str for k in ('actor_sha256','session_sha256','auth_scope_sha256'))
             and row is not None and all(row[k] for k in ('database_matches','role_matches','ssl','session_live')))
        expected=['BEGIN','set transaction read only','SHOW transaction_read_only',QUERY,'COMMIT']
        need(value['template_hashes']==[sha(q.encode()) for q in expected] and value['call_id'] is not None)
    return value

def run(value,*,load=None):
    result=dict(format='native-session-observation-v1',status='INCOMPLETE',phase='input',error=None,
        sql_started=0,sql_confirmed=0,rollback_attempted=False,close_confirmed=False,identity=None,
        template_hashes=[],call_id=None,actor_sha256=None,session_sha256=None,auth_scope_sha256=None)
    def sql(event):
        need(result['call_id'] in (None,event['call_id']));result['call_id']=event['call_id']
        if event['phase']=='started':
            need(result['sql_started']<6)
            result['sql_started']+=1;result['template_hashes'].append(event['template_sha256'])
            if event['template_sha256']==sha(b'ROLLBACK'):result['rollback_attempted']=True
        elif event['confirmed']:result['sql_confirmed']+=1
    def life(event):
        need(result['call_id'] in (None,event['session_id']));result['call_id']=event['session_id']
        if event['event']=='close' and event['phase']=='lifecycle_completed':
            result['close_confirmed']=event['outcome']=='driver_returned'
    try:
        need(type(value)is dict and set(value)=={'password','ca','actor','session','auth_scope_sha256'})
        need(type(value['auth_scope_sha256'])is str and re.fullmatch('[a-f0-9]{64}',value['auth_scope_sha256']))
        result['auth_scope_sha256']=value['auth_scope_sha256']
        need(type(value['password'])is str and re.fullmatch('[a-f0-9]{48}',value['password']))
        for key in ('actor','session'):
            need(type(value[key])is str and str(__import__('uuid').UUID(value[key]))==value[key])
            result[key+'_sha256']=sha(value[key].encode())
        need(type(value['ca'])is str and Path(value['ca']).is_file())
        # Environment overrides must not change the explicit sole local endpoint.
        need(not any(k.startswith('PG') and v for k,v in os.environ.items()))
        result['phase']='import'
        if load is None:
            sys.path.insert(0,str(APP))
            from store import Store,LocalAuth
            from protocol import transaction
            from psycopg.conninfo import make_conninfo
        else:Store,LocalAuth,transaction,make_conninfo=load()
        result['phase']='configure'
        dsn=make_conninfo(host='localhost',hostaddr='127.0.0.1',port=65432,dbname='postgres',
            user='postgres',password=value['password'],sslmode='verify-full',sslrootcert=value['ca'])
        store=Store(dsn,LocalAuth('http://127.0.0.1:59999'),enabled=True)
        result['phase']='connect'
        with transaction(store.connect,sql,'native_session_probe',lifecycle_observer=life) as db:
            result['phase']='readonly';db.execute('set transaction read only')
            need(db.execute('SHOW transaction_read_only').fetchone()=={'transaction_read_only':'on'})
            result['phase']='session';row=db.execute(QUERY,[value['session'],value['actor']]).fetchone()
            result['identity']=row
            validate(result)
            need(all(row[k] for k in ('database_matches','role_matches','ssl','session_live')))
            result['phase']='commit_close'
        need(result['close_confirmed']);result['phase']='complete';result['status']='OBSERVATIONS_ONLY'
    except BaseException as error:
        result['error']='timeout' if isinstance(error,TimeoutError) else 'io' if isinstance(error,OSError) else 'invalid' if type(error)is ValueError else 'driver_or_protocol'
        # Do not export arbitrary driver row/type, exception or connection values.
        try:validate(result)
        except BaseException:result['identity']=None
    return validate(result)

def perform(m,pg,actor,session):
    from plan import encode,LIMITS
    from measure import need as guard
    guard(not m.native_attempted and m.clock()<m.normal_end-120,'native_budget')
    guard(m.work_calls+31<=128 and m.sql_reserved+6+30<=171,'native_budget')
    info=m.identity(pg)
    guard(info.get('NetworkSettings',{}).get('Ports',{}).get('5432/tcp')==[{'HostIp':'127.0.0.1','HostPort':'65432'}],'native_owner')
    m.native_attempted=True;m.sql_reserved+=6
    event={'ordinal':len(m.events)+1,'phase':'native_child','domain':'native_child',
           'confirmed':False,'outcome_unknown':True};m.events.append(event);m.last_phase='native_child';m.checkpoint()
    python=os.environ.get('NATIVE_PYTHON')
    guard(type(python)is str and Path(python).is_file(),'native_budget')
    # One process, one connect. Timeout means UNKNOWN, never safe logical cleanup.
    raw=m.io.command([python,'-I','-B',str(HERE/'native_session.py')],timeout=min(LIMITS['native_child_seconds'],m.normal_end-120-m.clock()),
        data=encode({'password':m.password,'ca':str(m.private/'server.crt'),'actor':actor,'session':session,
                     'auth_scope_sha256':m.role_records['b.live-metadata']['binding_sha256']}))
    value=validate(json.loads(raw));m.role_records['native-session']=value;m.checkpoint()
    guard(value['status']=='OBSERVATIONS_ONLY' and value['actor_sha256']==sha(actor.encode())
          and value['session_sha256']==sha(session.encode())
          and value['auth_scope_sha256']==m.role_records['b.live-metadata']['binding_sha256'],'native_result')
    event.update(confirmed=True,outcome_unknown=False);m.checkpoint()
    row=value['identity'];pid=row['pid']
    script=("BEGIN;SET TRANSACTION READ ONLY;SHOW transaction_read_only\n\\gset\n\\if :transaction_read_only\n\\echo on\n"
        "SELECT json_build_object('remaining',(select count(*) from pg_stat_get_activity("+str(pid)+")),"
        "'system_identifier',(select system_identifier::text from pg_control_system()),"
        "'postmaster_start_us',(extract(epoch from pg_postmaster_start_time())*1000000)::bigint::text);\n"
        "\\else\n\\quit 3\n\\endif\nROLLBACK;")
    lines=m.sql(pg,'native_absence',script).decode().splitlines()
    guard(len(lines)==2 and lines[0]=='on','native_terminal')
    after=json.loads(lines[1]);m.role_records['native-after']=after;m.checkpoint()
    guard(after=={'remaining':0,'system_identifier':row['system_identifier'],'postmaster_start_us':row['postmaster_start_us']},'native_terminal')
    m.native_terminal=True

if __name__=='__main__':
    try:
        need(sys.platform=='linux' and sys.version_info[:2]==(3,12))
        import resource
        resource.setrlimit(resource.RLIMIT_AS,(512*1024*1024,512*1024*1024))
        resource.setrlimit(resource.RLIMIT_CPU,(10,10))
        resource.setrlimit(resource.RLIMIT_NOFILE,(64,64))
        raw=sys.stdin.buffer.read(8193);need(len(raw)<=8192)
        result=run(json.loads(raw))
        print(json.dumps(result,sort_keys=True,separators=(',',':'),allow_nan=False))
    except BaseException:
        # No tracebacks/unknown payload, parent records unknown child outcome.
        sys.exit(1)
