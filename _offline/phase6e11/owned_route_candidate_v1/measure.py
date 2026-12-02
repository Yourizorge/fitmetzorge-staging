"""Disabled-by-default single PG/Auth measurement. No work on import.

No logs, SQL text, DSN, passwords, private keys or HTTP bodies are exported.
Only this program's own original closed-schema metadata is evidence.
"""
import base64
import hashlib
import hmac
import http.client
import ipaddress
import json
import os
import pathlib
import re
import secrets
import signal
import subprocess
import sys
import threading
import time
import uuid
import route_observation as route
import owned_route
from health_request import HealthError, fresh_record, request_health
from plan import AUTH, PG, PG_ID, ATTEMPT, LIMITS, encode, origin_values, register, sha

GUARD_CODES=frozenset(('command_output_limit command_failed command_unconfirmed receipt_size receipt_rewrite receipt_readback deadline '
    'cleanup_calls work_calls container_owner container_id restart_changed unexpected_volume name_exists '
    'create_confirmation stop_unknown psql_bound counter_fields pg17 counter_numeric wal_numeric reset_numeric '
    'auth_http_bound auth_response docker_endpoint docker_override disk_headroom image_identity image_size '
    'pg_config_id network_preexists pg_not_ready migrate_exit auth_not_ready auth_version account_id '
    'login_identity auth_backend_remaining network_owner network_id ambiguous_owner container_remains evidence_failed '
    'network_in_use network_remains account_absence_fields account_remains auth_tls network_subnet image_volumes').split())
class GuardError(RuntimeError):
    def __init__(self,code):
        self.code=code if code in GUARD_CODES else 'unclassified_guard'
        super().__init__(self.code)
def need(condition, reason):
    if not condition: raise GuardError(reason)

PG_BOOT = r'''set -eu
umask 077
command -v initdb >/dev/null
command -v postgres >/dev/null
command -v psql >/dev/null
mkdir -p "$PGDATA"
initdb -D "$PGDATA" --username=postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile=/input/password >/dev/null 2>&1
printf 'hostssl postgres supabase_auth_admin %s scram-sha-256\n' "$FMZ_AUTH_SUBNET" >> "$PGDATA/pg_hba.conf"
cp /input/server.key "$PGDATA/server.key"
cp /input/server.crt "$PGDATA/server.crt"
chmod 600 "$PGDATA/server.key"
exec postgres -D "$PGDATA" -c listen_addresses='*' -c unix_socket_directories=/tmp -c ssl=on -c ssl_cert_file="$PGDATA/server.crt" -c ssl_key_file="$PGDATA/server.key" -c shared_preload_libraries=pg_stat_statements -c pg_stat_statements.track=all -c pg_stat_statements.track_utility=on -c pg_stat_statements.max=5000 -c max_connections=12 -c max_worker_processes=2 -c max_parallel_workers=0 -c autovacuum=off -c shared_buffers=64MB -c max_wal_size=128MB -c min_wal_size=32MB -c logging_collector=off -c log_statement=none -c log_min_messages=panic -c log_min_error_statement=panic -c log_connections=off -c log_disconnections=off
'''
SETUP = r"""\getenv auth_password FMZ_AUTH_PASSWORD
CREATE EXTENSION pg_stat_statements;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions;
CREATE ROLE anon NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE service_role NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE supabase_auth_admin LOGIN PASSWORD :'auth_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
GRANT CONNECT ON DATABASE postgres TO supabase_auth_admin;
GRANT USAGE ON SCHEMA public, extensions TO supabase_auth_admin;
ALTER ROLE supabase_auth_admin SET search_path TO auth, public, extensions;
ALTER ROLE supabase_auth_admin SET statement_timeout TO '15s';
ALTER ROLE supabase_auth_admin SET lock_timeout TO '3s';
ALTER ROLE supabase_auth_admin SET idle_in_transaction_session_timeout TO '15s';
"""
OBSERVE = """SELECT json_build_object(
'version',current_setting('server_version_num')::int,
'calls',coalesce((SELECT sum(calls)::bigint FROM pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database())),0),
'auth_calls',coalesce((SELECT sum(calls)::bigint FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='supabase_auth_admin')),0),
'temp_blks_read',coalesce((SELECT sum(temp_blks_read)::bigint FROM pg_stat_statements),0),
'temp_blks_written',coalesce((SELECT sum(temp_blks_written)::bigint FROM pg_stat_statements),0),
'dealloc',(SELECT dealloc FROM pg_stat_statements_info),
'stats_reset',(SELECT stats_reset::text FROM pg_stat_statements_info),
'lsn',pg_current_wal_insert_lsn()::text,
'wal_bytes',(SELECT wal_bytes::text FROM pg_stat_wal),
'auth_backends',(SELECT count(*) FROM pg_stat_activity WHERE usename='supabase_auth_admin'),
'tls_backends',(SELECT count(*) FROM pg_stat_activity a JOIN pg_stat_ssl s USING(pid) WHERE a.usename='supabase_auth_admin' AND s.ssl));"""

class Executor:
    """One bounded child per call; never outputs raw child stderr or arguments."""
    def __init__(self): self.started = 0
    def command(self, args, *, timeout, env=None, data=None):
        clean = {'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','LC_ALL':'C.UTF-8'}
        clean.update(env or {})
        self.started += 1
        process = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, env=clean, start_new_session=True)
        chunks, exceeded = [], threading.Event()
        def drain():
            while True:
                raw = process.stdout.read(4096)
                if not raw: break
                if sum(map(len,chunks))+len(raw) > LIMITS['command_stdout_bytes']:
                    exceeded.set()
                    try: os.killpg(process.pid, signal.SIGKILL)
                    except ProcessLookupError: pass
                    break
                chunks.append(raw)
        reader = threading.Thread(target=drain, daemon=True); reader.start()
        try:
            if data: process.stdin.write(data)
            process.stdin.close()
            process.wait(timeout=timeout)
        except BaseException:
            try: os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError: pass
            process.wait(timeout=5)
            raise GuardError('command_unconfirmed') from None
        finally:
            reader.join(timeout=5)
            process.stdout.close()
        need(not reader.is_alive() and not exceeded.is_set(), 'command_output_limit')
        need(process.returncode == 0, 'command_failed')
        return b''.join(chunks)

class Measurement:
    def __init__(self, executor, folder, root, binding, *, clock=time.monotonic, sleep=time.sleep):
        self.io,self.folder,self.root,self.binding = executor,pathlib.Path(folder),pathlib.Path(root),binding
        self.clock,self.sleep = clock,sleep
        self.start = clock(); self.normal_end=self.start+LIMITS['normal_seconds']
        self.closing=False; self.cleanup_end=None; self.events=[]; self.observations=[]; self.errors=[]
        self.evidence_failed=False
        self.work_calls=self.close_calls=self.http_calls=self.sql_calls=self.openssl_calls=0
        self.owned=[]; self.network_attempted=False; self.network_id=None;self.subnet=None
        self.nonce=uuid.uuid4().hex; self.network='fmz-measure-'+self.nonce
        self.pg_name='fmz-pg-'+self.nonce
        self.labels={'fmz.measurement':ATTEMPT,'fmz.nonce':self.nonce,
                     'fmz.source':binding['source_commit'],'fmz.run':binding['run_id']}
        self.config,self.passive_script=origin_values(root)
        self.account_id=None; self.account_action=False; self.account_absent=False; self.ready=False
        self.absence_original=None;self.sql_reserved=0
        self.last_phase='initialization'; self.health=fresh_record(); self.route=route.fresh_route(); self.owned_health=None; self.owned_http_used=False
        self.secret=secrets.token_hex(32); self.password=secrets.token_hex(24)
        self.folder.mkdir(mode=0o700,parents=True,exist_ok=False)
        self.private=self.folder/'input'; self.private.mkdir(mode=0o700)
        self.export=self.folder/'export'; self.export.mkdir(mode=0o700)
        self.save('intent.json',{'binding':binding,'attempt':ATTEMPT,'nonce':self.nonce,'labels':self.labels,
            'limits':LIMITS,'consumes_new_diagnostic_attempt':True,'READY':False})

    def save(self,name,value):
        raw=encode(value); need(len(raw)<=LIMITS['producer_file_bytes'],'receipt_size')
        target=self.export/name
        need(not target.exists(),'receipt_rewrite')
        with target.open('xb') as f: f.write(raw); f.flush(); os.fsync(f.fileno())
        need(target.read_bytes()==raw,'receipt_readback')

    def failure(self, phase, error):
        self.errors.append({'phase':phase,'last_dispatch_phase':self.last_phase,
            'guard_code':error.code if type(error) in (GuardError,HealthError,route.RouteError,owned_route.RouteError) else 'external_failure',
            'error_class':type(error).__name__ if type(error).__name__ in
            ('GuardError','HealthError','RouteError','RuntimeError','ValueError','OSError','TimeoutError','AssertionError') else 'Error'})

    def checkpoint(self):
        try:return self._checkpoint()
        except BaseException as error:
            self.evidence_failed=True
            if self.closing:
                self.failure('cleanup_checkpoint',error)
                return
            raise

    def _checkpoint(self):
        value={'format':'single-measurement-prefix-v1','binding':self.binding,
               'events':self.events,'observations':self.observations,'errors':self.errors,
               'last_dispatch_phase':self.last_phase,'network_subnet':self.subnet,'health':self.health,'route':self.route,'owned_health':self.owned_health,'READY':False}
        raw=encode(value);need(len(raw)<=LIMITS['producer_file_bytes'],'receipt_size')
        temporary=self.folder/'progress.tmp'
        try:
            with temporary.open('wb') as f:f.write(raw);f.flush();os.fsync(f.fileno())
            os.replace(temporary,self.export/'progress.json')
            if sys.platform=='linux':
                fd=os.open(self.export,os.O_DIRECTORY)
                try:os.fsync(fd)
                finally:os.close(fd)
        except BaseException as error:
            self.evidence_failed=True
            if not self.closing:raise
            self.failure('cleanup_checkpoint',error)

    def docker(self, phase, args, *, timeout=10, env=None, data=None):
        need(self.closing or not self.evidence_failed,'evidence_failed')
        end=self.cleanup_end if self.closing else self.normal_end
        need(self.clock()<end,'deadline')
        if self.closing:
            need(self.close_calls<LIMITS['docker_cleanup_calls'],'cleanup_calls'); self.close_calls+=1
        else:
            need(self.work_calls<LIMITS['docker_work_calls'],'work_calls'); self.work_calls+=1
        event={'ordinal':len(self.events)+1,'phase':phase,'domain':'docker_cli','closing':self.closing,
               'confirmed':False,'outcome_unknown':True}
        event['entered_seconds']=round(self.clock()-self.start,6)
        event['returned_seconds']=None
        self.events.append(event)  # charge BEFORE dispatch; no refund on error
        self.last_phase=phase;self.checkpoint()
        try:value=self.io.command(['docker','--context','default',*args],timeout=min(timeout,max(.1,end-self.clock())),env=env,data=data)
        except BaseException:
            try:self.checkpoint()
            except BaseException as secondary:self.failure('failed_dispatch_checkpoint',secondary)
            raise
        event.update(confirmed=True,outcome_unknown=False,returned_seconds=round(self.clock()-self.start,6))
        self.checkpoint()
        return value

    def identity(self, item):
        raw=self.docker('identity',['inspect','--format','{{json .}}',item['name']])
        value=json.loads(raw)[0] if raw.lstrip().startswith(b'[') else json.loads(raw)
        need(value['Name']=='/'+item['name'] and value['Image']==item['image_id']
             and all(value['Config']['Labels'].get(k)==v for k,v in self.labels.items()),'container_owner')
        need(re.fullmatch('[a-f0-9]{64}',value['Id']) and
             (item.get('id') is None or value['Id']==item['id']),'container_id')
        need(value['HostConfig']['RestartPolicy']['Name']=='no','restart_changed')
        need(not any(m.get('Type')=='volume' for m in value.get('Mounts',[])),'unexpected_volume')
        item['id']=value['Id']; item['running']=value['State']['Running']
        return value

    def ids(self,name):
        return self.docker('name_inventory',['ps','--all','--no-trunc','--filter','name=^/'+name+'$','--format','{{.ID}}']).decode().splitlines()

    def create(self, role, image, image_id, *, args, env=None):
        name=self.pg_name if role=='pg' else 'fmz-'+role+'-'+self.nonce
        need(not self.ids(name),'name_exists')
        item={'role':role,'name':name,'image_id':image_id,'id':None,'running':False,'removed':False}
        # Memory ownership intent precedes possible creation; mirrored before
        # dispatch. Later journal failure never gates physical cleanup.
        self.save(role+'-intent.json',{'name':name,'image':image,'image_id':image_id,'labels':self.labels})
        self.owned.append(item)
        common=['create','--name',name,'--network',self.network,'--restart=no','--no-healthcheck',
                '--log-driver=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges',
                '--cpus='+('1' if role=='pg' else '0.5'),'--memory='+('1536m' if role=='pg' else '512m'),
                '--memory-swap='+('1536m' if role=='pg' else '512m'),'--pids-limit='+('128' if role=='pg' else '64'),
                '--tmpfs','/tmp:rw,noexec,nosuid,size=32m,mode=1777']
        for key,value in self.labels.items(): common+=['--label',key+'='+value]
        result=self.docker('create_'+role,common+args+[image]+(
            ['/bin/sh','-c',PG_BOOT] if role=='pg' else ['auth','migrate' if role=='migrate' else 'serve']),env=env,timeout=20)
        value=self.identity(item)
        need(result.decode().strip()==value['Id'] and not value['State']['Running'],'create_confirmation')
        self.docker('start_'+role,['start',item['id']],timeout=20)
        return item

    def stop(self,item):
        value=self.identity(item)
        if value['State']['Running']:
            try:self.docker('stop_'+item['role'],['stop','--time','10',item['id']],timeout=15)
            except BaseException as e:self.failure('stop_'+item['role'],e)
        after=self.identity(item)
        need(after['State']['Running'] is False and after['State']['Pid']==0,'stop_unknown')
        item['running']=False

    def sql(self, pg, phase, sql, *, env=None):
        need(self.sql_calls<LIMITS['explicit_psql_dispatches'],'psql_bound'); self.sql_calls+=1
        self.sql_reserved+=15 if sql==SETUP else 1
        need(self.sql_reserved<=LIMITS['explicit_sql_text_commands'],'psql_bound')
        args=['exec','--user','postgres','-i']
        for name in (env or {}): args+=['-e',name]
        args += [pg['id'],'psql','-X','-qAt','--set=ON_ERROR_STOP=1','-h','/tmp','-U','postgres','-d','postgres']
        return self.docker(phase,args,timeout=10,env=env,data=sql.encode())

    def observe(self,pg,phase):
        value=json.loads(self.sql(pg,phase,OBSERVE))
        need(set(value)=={'version','calls','auth_calls','temp_blks_read','temp_blks_written','dealloc','stats_reset','lsn','wal_bytes','auth_backends','tls_backends'},'counter_fields')
        need(170000<=value['version']<180000,'pg17')
        for key in ('calls','auth_calls','temp_blks_read','temp_blks_written','dealloc','auth_backends','tls_backends'):
            need(type(value[key]) is int and value[key]>=0,'counter_numeric')
        need(re.fullmatch('[0-9A-F]+/[0-9A-F]+',value['lsn']) and re.fullmatch('[0-9]+',value['wal_bytes']),'wal_numeric')
        need(type(value['stats_reset']) is str and re.fullmatch(r'[0-9T: .+\-]+',value['stats_reset']),'reset_numeric')
        self.observations.append({'phase':phase,**value,'complete_sql':False,'complete_WAL':False})
        self.checkpoint()

    def http(self, method, route, payload=None, token=None):
        # The former arbitrary callsite is deliberately unavailable in this
        # candidate: all runner HTTP must have create-time ownership context.
        raise GuardError('auth_http_bound')

    def owned_http(self,auth):
        need(not self.owned_http_used and not self.evidence_failed,'auth_http_bound')
        need(any(item is auth for item in self.owned) and auth['role']=='auth'
             and auth['image_id']==self.images['auth'],'container_owner')
        self.owned_http_used=True
        expected=owned_route.Expected(auth['id'],auth['image_id'],self.network_id,self.nonce,
            self.binding['source_commit'],self.binding['run_id'],ATTEMPT,
            tuple(item['id'] for item in self.owned))
        event=None
        def reserve():
            nonlocal event
            need(not self.evidence_failed and self.clock()<self.normal_end and
                 self.http_calls<LIMITS['auth_http'],'auth_http_bound')
            self.http_calls+=1
            event={'ordinal':len(self.events)+1,'phase':'auth_1','domain':'auth_http',
                   'confirmed':False,'outcome_unknown':True,
                   'entered_seconds':round(self.clock()-self.start,6),'returned_seconds':None}
            self.events.append(event);self.last_phase='auth_1';self.checkpoint()
        def publish(record):
            owned_route.validate_record(record)
            self.owned_health=record;self.health=record['health']
            if event is not None and self.health['http_status'] is not None:
                event['status']=self.health['http_status']
            self.checkpoint()
        try:
            result=owned_route.health_once(expected,self.docker,reserve,publish,
                                           deadline=self.normal_end,clock=self.clock)
        except BaseException:
            try:self.checkpoint()
            except BaseException as secondary:self.failure('failed_dispatch_checkpoint',secondary)
            raise
        event.update(confirmed=True,outcome_unknown=False,status=result['health']['http_status'],
                     returned_seconds=round(self.clock()-self.start,6))
        try:self.checkpoint()
        except BaseException:
            self.health['category']='metadata_store_error'
            raise
        return result

    def main(self):
        need(self.docker('context',['context','inspect','default','--format','{{.Endpoints.docker.Host}}']).strip()==b'unix:///var/run/docker.sock','docker_endpoint')
        need(not any(k.startswith('DOCKER_') and v for k,v in os.environ.items()),'docker_override')
        need(__import__('shutil').disk_usage(self.folder).free>=LIMITS['minimum_free_disk_bytes'],'disk_headroom')
        images={}
        for role,image in [('pg',PG),('auth',AUTH)]:
            self.docker('pull_'+role,['pull','--quiet',image],timeout=90)
            value=json.loads(self.docker('image_'+role,['image','inspect','--format','{{json .}}',image]))
            need(image in value['RepoDigests'] and re.fullmatch('sha256:[a-f0-9]{64}',value['Id']),'image_identity')
            need(value['Size']<=LIMITS['image_unpacked_bytes'],'image_size')
            need(set(value.get('Config',{}).get('Volumes') or {}) <=
                 ({'/var/lib/postgresql/data'} if role=='pg' else set()),'image_volumes')
            if role=='pg':need(value['Id']==PG_ID,'pg_config_id')
            images[role]=value['Id']
        self.images=images
        # Self-signed, local-only leaf/CA with exact DNS SAN; never exported.
        need(self.clock()<self.normal_end,'deadline')
        self.openssl_calls+=1;self.last_phase='certificate'
        certificate_event={'ordinal':len(self.events)+1,'phase':'certificate','domain':'openssl_cli',
            'confirmed':False,'outcome_unknown':True};self.events.append(certificate_event);self.checkpoint()
        self.io.command(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-days','1',
            '-subj','/CN='+self.pg_name,'-addext','subjectAltName=DNS:'+self.pg_name,
            '-keyout',str(self.private/'server.key'),'-out',str(self.private/'server.crt')],timeout=10)
        certificate_event.update(confirmed=True,outcome_unknown=False);self.checkpoint()
        (self.private/'password').write_text(self.password,encoding='ascii')
        # Readable to container postgres; parent directory is owner-only on runner.
        self.private.chmod(0o755)
        for p in self.private.iterdir():p.chmod(0o444)
        need(not self.docker('network_absent',['network','ls','--filter','name=^'+self.network+'$','--format','{{.ID}}']).strip(),'network_preexists')
        self.save('network-intent.json',{'name':self.network,'labels':self.labels,'internal':True})
        self.network_attempted=True
        args=['network','create','--internal']
        for k,v in self.labels.items():args+=['--label',k+'='+v]
        self.network_id=self.docker('network_create',args+[self.network]).decode().strip()
        self.network_identity()
        pg=self.create('pg',PG,images['pg'],args=['--user','postgres','--entrypoint','',
            '--tmpfs','/var/lib/postgresql/data:rw,nosuid,size=512m,mode=1777',
            '--mount','type=bind,src='+str(self.private)+',dst=/input,readonly',
            '-e','PGDATA=/var/lib/postgresql/data/measure','-e','FMZ_AUTH_SUBNET='+self.subnet])
        ready=False
        for index in range(LIMITS['pg_ready_polls']):
            try:self.docker('pg_ready',['exec','--user','postgres',pg['id'],'pg_isready','-h','/tmp','-t','1'],timeout=3);ready=True;break
            except RuntimeError:
                if index+1<LIMITS['pg_ready_polls']:self.sleep(2)
        need(ready,'pg_not_ready')
        self.sql(pg,'schema_role',SETUP,env={'FMZ_AUTH_PASSWORD':self.password})
        self.observe(pg,'before_migrate')
        env={'GOTRUE_DB_DATABASE_URL':'postgres://supabase_auth_admin:'+self.password+'@'+self.pg_name+':5432/postgres?sslmode=verify-full&sslrootcert=/input/server.crt',
             'GOTRUE_JWT_SECRET':self.secret,**self.config}
        args=['--mount','type=bind,src='+str(self.private/'server.crt')+',dst=/input/server.crt,readonly']
        for key in env:args+=['-e',key]
        migrate=self.create('migrate',AUTH,images['auth'],args=args,env=env)
        need(self.docker('migrate_wait',['wait',migrate['id']],timeout=45).strip()==b'0','migrate_exit')
        self.observe(pg,'after_migrate')
        auth=self.create('auth',AUTH,images['auth'],args=args+['-p','127.0.0.1:59999:9999'],env=env)
        ready=json.loads(self.docker('auth_passive',['exec',auth['id'],'sh','-c',self.passive_script],timeout=12))
        self.diagnose(auth)
        need(ready.get('status')=='ready' and 1<=ready.get('polls',0)<=40,'auth_not_ready')
        self.ready=True


    def snapshot(self,auth,stage):
        row={'stage':stage,'entered_seconds':round(self.clock()-self.start,6),
             'returned_seconds':None,'container':None,'proc':None,'confirmed':False}
        self.route['snapshots'].append(row);self.checkpoint()
        raw=self.docker('route_inspect',['inspect','--format',route.inspect_format(self.network),auth['id']])
        row['container']=route.inspect(raw,auth,self.network_id);self.checkpoint()
        if row['container']['running']:
            raw=self.docker('route_proc',['exec',auth['id'],'/bin/sh','-c',route.PROC],timeout=5)
            row['proc']=route.proc(raw)
        row.update(confirmed=True,returned_seconds=round(self.clock()-self.start,6));self.checkpoint()
        return row

    def internal_http(self,auth):
        need(not self.evidence_failed,'evidence_failed')
        need(self.http_calls<LIMITS['auth_http'] and self.clock()<self.normal_end,'auth_http_bound')
        route.need(self.route['capability'] is not None,'route_capability_unavailable')
        self.http_calls+=1  # Includes uncertain docker exec: never refund/retry.
        record={'attempted':True,'returned':False,'status':None,'body_bytes':None,
                'version_matches':False,'category':'in_progress'}
        self.route['internal']=record
        event={'ordinal':len(self.events)+1,'phase':'auth_2','domain':'auth_http',
               'confirmed':False,'outcome_unknown':True,
               'entered_seconds':round(self.clock()-self.start,6),'returned_seconds':None}
        self.events.append(event);self.last_phase='auth_2';self.checkpoint()
        try:
            raw=self.docker('route_internal',['exec','-i',auth['id'],'/bin/sh','-c',route.INTERNAL],
                            timeout=7,data=route.REQUEST)
            record['returned']=True
            route.internal_response(raw,record,self.checkpoint)
            event.update(confirmed=True,outcome_unknown=False,status=record['status'],
                         returned_seconds=round(self.clock()-self.start,6))
            self.checkpoint()
            route.need(record['category']=='health_ok','route_http_status' if
                       record['category']=='http_status_error' else 'route_version_mismatch')
        except BaseException:
            if not record['returned']:record['category']='unconfirmed'
            elif record['category']=='in_progress':record['category']='invalid_response'
            try:self.checkpoint()
            except BaseException as secondary:self.failure('failed_dispatch_checkpoint',secondary)
            raise

    def diagnose(self,auth):
        # Added work only; frozen setup, roles, routes, resources and network
        # stay identical. Version is an observation, not an engine assumption.
        raw=self.docker('route_server',['version','--format','{{.Server.Version}}'])
        version=raw.decode('ascii').strip()
        route.need(re.fullmatch(r'[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}(?:[-+][A-Za-z0-9.]{1,32})?',version))
        self.route['docker_server_version']=version;self.checkpoint()
        primary=traceback=None
        def retain(error,phase):
            nonlocal primary,traceback
            if primary is None:primary,traceback=error,error.__traceback__
            else:self.failure(phase,error)
        for before,after,method in (('before_runner','after_runner','runner'),
                                    ('before_internal','after_internal','internal')):
            try:
                snap=self.snapshot(auth,before)
            except BaseException as error:
                retain(error,'route_snapshot')
                break
            capability_failed=False
            try:
                route.need(snap['container']['running'],'route_container_stopped')
                if method=='runner':
                    try:
                        raw=self.docker('route_capability',['exec',auth['id'],'/bin/sh','-c',route.CAPABILITY],timeout=5)
                        self.route['capability']=route.capability(raw);self.checkpoint()
                    except BaseException:
                        capability_failed=True
                        self.failure('route_capability',route.RouteError('route_capability_unavailable'))
                        raise
                    # Only the NEW candidate uses the exact-owned endpoint.
                    # Never fall back to the unpublished runner loopback port.
                    self.owned_http(auth)
                else:self.internal_http(auth)
            except BaseException as error:
                retain(error,'route_request')
                # A failed durable checkpoint must not authorize more dispatch.
                if self.evidence_failed or self.health['category']=='metadata_store_error' or isinstance(error,owned_route.RouteError):break
            try:self.snapshot(auth,after)
            except BaseException as error:
                retain(error,'route_snapshot')
                break  # Unknown snapshot/ownership is not a license to continue.
            if capability_failed:break  # No fallback or health with unproven client.
        self.route['comparison_complete']=(self.owned_health is not None and
            self.owned_health['peer_verified'] is True and self.health['category']=='health_ok' and
            self.route['internal'] is not None and self.route['internal']['category']=='health_ok' and
            len(self.route['snapshots'])==4 and all(s['confirmed'] for s in self.route['snapshots']))
        try:self.checkpoint()
        except BaseException as error:
            if primary is None:raise
            self.failure('route_final_checkpoint',error)
        if primary is not None:raise primary.with_traceback(traceback)

    def network_identity(self):
        value=json.loads(self.docker('network_identity',['network','inspect',self.network]))[0]
        need(value['Name']==self.network and value['Internal'] is True and
             all(value['Labels'].get(k)==v for k,v in self.labels.items()),'network_owner')
        need(re.fullmatch('[a-f0-9]{64}',value['Id']) and
             (self.network_id is None or value['Id']==self.network_id),'network_id')
        subnets=value.get('IPAM',{}).get('Config',[])
        need(len(subnets)==1,'network_subnet')
        subnet=ipaddress.ip_network(subnets[0]['Subnet'],strict=True)
        need(subnet.version==4 and subnet.is_private and not subnet.is_loopback and subnet.prefixlen>=16
             and (self.subnet is None or self.subnet==str(subnet)),'network_subnet')
        self.subnet=str(subnet);self.network_id=value['Id'];return value

    def cleanup(self):
        self.closing=True;self.cleanup_end=self.clock()+LIMITS['cleanup_seconds']
        for item in reversed(self.owned):
            try:
                ids=self.ids(item['name'])
                if not ids: item['removed']=True;continue
                need(len(ids)==1,'ambiguous_owner');self.stop(item)
                self.docker('remove_'+item['role'],['rm',item['id']])
                need(not self.ids(item['name']),'container_remains');item['removed']=True
            except BaseException as error:self.failure('cleanup_'+item['role'],error)
        if self.network_attempted:
            try:
                value=self.network_identity()
                need(not value.get('Containers'),'network_in_use')
                self.docker('remove_network',['network','rm',self.network_id])
                need(not self.docker('network_absence',['network','ls','--filter','name=^'+self.network+'$','--format','{{.ID}}']).strip(),'network_remains')
            except BaseException as error:self.failure('cleanup_network',error)

    def run(self):
        primary=primary_traceback=None
        def terminate(signum, frame):
            if self.closing:
                self.failure('termination_during_cleanup',RuntimeError())
                return
            raise TimeoutError('termination')
        previous=signal.signal(signal.SIGTERM,terminate)
        try:
            try:self.main()
            except BaseException as error:
                primary,primary_traceback=error,error.__traceback__
                self.failure('measurement',error)
            finally:
                try:self.cleanup()
                except BaseException as error:
                    if primary is None:primary,primary_traceback=error,error.__traceback__
                    self.failure('cleanup_unexpected',error)
        finally:
            try:signal.signal(signal.SIGTERM,previous)
            except BaseException as error:
                if primary is None:primary,primary_traceback=error,error.__traceback__
                self.failure('signal_restore',error)
        result={'format':'single-measurement-original-v1','binding':self.binding,
            'status':'OBSERVATIONS_ONLY' if self.ready and not self.errors else 'INCOMPLETE',
            'health':self.health,'route':self.route,'owned_health':self.owned_health,
            'events':self.events,'observations':self.observations,'errors':self.errors,
            'account_action_confirmed':self.account_action,'account_users_sessions_absent':self.account_absent,
            'account_absence_original':self.absence_original,'explicit_sql_reserved':self.sql_reserved,
            'containers_absent':all(x['removed'] for x in self.owned),
            'docker_work_calls':self.work_calls,'docker_cleanup_calls':self.close_calls,
            'http_auth_attempts':self.http_calls,'explicit_psql_dispatches':self.sql_calls,
            'openssl_attempts':self.openssl_calls,
            'psql_dispatch_is_not_statement_count':True,'total_internal_sql':None,
            'startup_capture_complete':False,'shutdown_capture_complete':False,
            'WAL_complete':False,'READY':False,'hosted_attempt_used':False,
            'seconds':round(self.clock()-self.start,3),'network_subnet':self.subnet}
        try:self.save('result.json',result)
        except BaseException as error:
            self.failure('final_export',error)
            if primary is not None:raise primary.with_traceback(primary_traceback)
            raise
        return result

if __name__=='__main__':
    # Private admission.py alone creates this after exact source, identity,
    # owner-GO, prior-intent check AND native artifact readback.
    from admission import execution_binding
    try:
        root=pathlib.Path(__file__).resolve().parents[3]
        binding=execution_binding(root)
        result=Measurement(Executor(),os.environ['MEASURE_WORK'],root,binding).run()
        exit_code=0 if result['status']=='OBSERVATIONS_ONLY' else 1
    except BaseException:
        print('{"status":"INCOMPLETE","READY":false,"raw_error_omitted":true}')
        exit_code=1
    sys.exit(exit_code)
