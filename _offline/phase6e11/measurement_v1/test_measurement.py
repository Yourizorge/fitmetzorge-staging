"""Pure tests of ACTUAL proposed dispatch/ownership/export code. No processes/network."""
import copy
import io
import json
import os
import pathlib
import tempfile
import uuid
import unittest
import zipfile
from unittest.mock import patch
import admission
import measure
import plan
import seal

ROOT=pathlib.Path(__file__).resolve().parents[3]
BINDING={'source_commit':'a'*40,'private_commit':'b'*40,'run_id':'123',
         'workflow_sha256':'c'*64,'manifest_sha256':'d'*64,'repository_id':plan.REPOSITORY_ID,'actor':'Yourizorge'}

class FakeExecutor:
    def __init__(self):self.calls=[];self.containers={};self.networks={};self.fail=None;self.failed=False;self.clock=0
    def command(self,args,*,timeout,env=None,data=None):
        self.calls.append({'args':args,'timeout':timeout,'env':env,'data':data})
        if args[0]=='openssl':
            pathlib.Path(args[args.index('-keyout')+1]).write_text('PRIVATE_KEY_TEST_ONLY')
            pathlib.Path(args[args.index('-out')+1]).write_text('LOCAL_CERT_TEST_ONLY')
            return b''
        assert args[:3]==['docker','--context','default']
        cmd=args[3:];op=cmd[0]
        if self.fail and not self.failed and self.fail(cmd,'before'):
            self.failed=True;raise RuntimeError('PRIVATE_ERROR_SENTINEL')
        out=b''
        if op=='context':out=b'unix:///var/run/docker.sock\n'
        elif op=='pull':out=cmd[-1].encode()
        elif op=='image':out=plan.encode({'RepoDigests':[cmd[-1]],'Id':plan.PG_ID if cmd[-1]==plan.PG else 'sha256:'+'1'*64,'Size':100})
        elif op=='ps':
            name=cmd[cmd.index('--filter')+1][7:-1]
            out='\n'.join(c['Id'] for c in self.containers.values() if c['Name']=='/'+name).encode()
        elif op=='network':
            sub=cmd[1]
            if sub=='ls':out='\n'.join(self.networks).encode()
            elif sub=='create':
                labels={cmd[i+1].split('=',1)[0]:cmd[i+1].split('=',1)[1] for i,v in enumerate(cmd) if v=='--label'}
                ident='2'*64;self.networks[ident]={'Id':ident,'Name':cmd[-1],'Internal':True,'Labels':labels,'Containers':{},
                    'IPAM':{'Config':[{'Subnet':'172.22.0.0/16'}]}};out=ident.encode()
            elif sub=='inspect':
                value=copy.deepcopy(next(v for v in self.networks.values() if v['Name']==cmd[-1] or v['Id']==cmd[-1]))
                value['Containers']={k:{} for k in self.containers};out=plan.encode([value])
            elif sub=='rm':self.networks.pop(cmd[-1]);out=cmd[-1].encode()
        elif op=='create':
            name=cmd[cmd.index('--name')+1];ident=plan.sha(name.encode())
            labels={cmd[i+1].split('=',1)[0]:cmd[i+1].split('=',1)[1] for i,v in enumerate(cmd) if v=='--label'}
            self.containers[ident]={'Id':ident,'Name':'/'+name,'Image':plan.PG_ID if name.startswith('fmz-pg-') else 'sha256:'+'1'*64,
                'Config':{'Labels':labels},'HostConfig':{'RestartPolicy':{'Name':'no'}},'Mounts':[],
                'State':{'Running':False,'Pid':0}}
            out=ident.encode()
        elif op=='inspect':out=plan.encode(next(v for v in self.containers.values() if v['Id']==cmd[-1] or v['Name']=='/'+cmd[-1]))
        elif op=='start':self.containers[cmd[-1]]['State']={'Running':True,'Pid':42};out=cmd[-1].encode()
        elif op=='wait':self.containers[cmd[-1]]['State']={'Running':False,'Pid':0};out=b'0\n'
        elif op=='stop':self.containers[cmd[-1]]['State']={'Running':False,'Pid':0};out=cmd[-1].encode()
        elif op=='rm':self.containers.pop(cmd[-1]);out=cmd[-1].encode()
        elif op=='exec':
            if 'pg_isready' in cmd:out=b''
            elif 'psql' in cmd:
                if b'CREATE EXTENSION' in data:out=b''
                elif b"'users'" in data:out=plan.encode({'users':0,'sessions':0})
                else:
                    active=any(c['Name'].startswith('/fmz-auth-') and c['State']['Running'] for c in self.containers.values())
                    out=plan.encode({'version':170006,'calls':len(self.calls),'auth_calls':10,'dealloc':0,
                        'temp_blks_read':0,'temp_blks_written':0,'stats_reset':'2026-12-02 12:00:00+00',
                        'lsn':'0/1234','wal_bytes':'100','auth_backends':int(active),'tls_backends':int(active)})
            else:out=plan.encode({'status':'ready','polls':1})
        else:raise AssertionError(op)
        if self.fail and not self.failed and self.fail(cmd,'after'):
            self.failed=True;raise RuntimeError('PRIVATE_LOST_REPLY')
        return out

class FakeHTTP:
    calls=[]; failure=None
    def __init__(self,host,port,timeout):assert (host,port,timeout)==('127.0.0.1',59999,5)
    def request(self,method,route,body=None,headers=None):
        self.route=route;self.method=method;self.calls.append((method,route))
        if self.failure==route:raise OSError('PRIVATE_AUTH_FAILURE')
    def getresponse(self):return self
    status=200
    def read(self,limit):
        actor='11111111-1111-4111-8111-111111111111'
        value={'version':'v2.197.0'} if self.route=='/health' else {'id':actor} if self.route=='/admin/users' else {
            'access_token':'PRIVATE_TOKEN_TEST_ONLY','user':{'id':actor}} if self.route.startswith('/token') else {}
        return plan.encode(value)
    def close(self):pass

class MeasurementTests(unittest.TestCase):
    def setUp(self):
        # Preserve fake artifacts in the explicitly supplied task output root.
        # Windows sandbox ACL creation for POSIX 0700 is not a Linux mode test.
        output=pathlib.Path(os.environ['MEASUREMENT_TEST_ROOT']).resolve(strict=True)
        if os.name=='nt':
            mkdir=os.mkdir
            modes=patch('os.mkdir',side_effect=lambda path,mode=0o777,**kw:mkdir(path,0o777,**kw))
            modes.start();self.addCleanup(modes.stop)
        directory=output/('case-'+uuid.uuid4().hex);directory.mkdir()
        self.temp=type('Temp',(),{'name':str(directory)})()
        self.fake=FakeExecutor();FakeHTTP.calls=[];FakeHTTP.failure=None
        self.patch=patch('measure.http.client.HTTPConnection',FakeHTTP);self.patch.start();self.addCleanup(self.patch.stop)
        self.space=patch('shutil.disk_usage',return_value=type('Space',(),{'free':20*1024**3})());self.space.start();self.addCleanup(self.space.stop)
        self.m=measure.Measurement(self.fake,pathlib.Path(self.temp.name)/'work',ROOT,BINDING,
                                   clock=lambda:self.fake.clock,sleep=lambda n:None)
    def test_normal_actual_plan_is_observations_only(self):
        result=self.m.run()
        self.assertEqual(result['status'],'OBSERVATIONS_ONLY')
        self.assertFalse(result['READY']);self.assertIsNone(result['total_internal_sql'])
        self.assertEqual(result['http_auth_attempts'],4);self.assertEqual(result['explicit_psql_dispatches'],6)
        self.assertEqual(result['explicit_sql_reserved'],20)
        self.assertEqual(measure.SETUP.count(';'),15)
        self.assertTrue(result['account_users_sessions_absent']);self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        exported=admission.export_files(self.m.export)
        self.assertLessEqual(len(exported),8)
        self.assertNotIn(b'PRIVATE_',b''.join(exported.values()))
        self.assertNotIn(self.m.password.encode(),b''.join(exported.values()))
        self.assertNotIn(self.m.secret.encode(),b''.join(exported.values()))
        self.assertEqual(result['docker_work_calls'],len([e for e in result['events'] if e['domain']=='docker_cli' and not e['closing']]))
        self.assertLessEqual(result['docker_work_calls'],42);self.assertLessEqual(result['docker_cleanup_calls'],24)
        self.assertEqual(len([c for c in self.fake.calls if c['args'][0]=='openssl']),1)
    def test_generated_commands_resources_no_restarts_no_raw_logs(self):
        self.m.run();creates=[x['args'][3:] for x in self.fake.calls if x['args'][0]=='docker' and x['args'][3]=='create']
        self.assertEqual(len(creates),3)
        for args in creates:
            for flag in ('--restart=no','--no-healthcheck','--log-driver=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges'):
                self.assertIn(flag,args)
            self.assertFalse(any('type=volume' in a for a in args))
        self.assertIn('--memory=1536m',creates[0]);self.assertIn('--memory=512m',creates[1]);self.assertIn('--pids-limit=64',creates[2])
        self.assertIn(plan.PG,creates[0]);self.assertNotIn(plan.PG_ID,creates[0])
        self.assertEqual(creates[1][-2:],['auth','migrate']);self.assertEqual(creates[2][-2:],['auth','serve'])
    def test_lost_create_reply_still_closes_exact_owned_container(self):
        self.fake.fail=lambda c,when:c[0]=='create' and when=='after'
        result=self.m.run();self.assertEqual(result['status'],'INCOMPLETE');self.assertFalse(self.fake.containers)
        event=next(e for e in result['events'] if e['phase']=='create_pg')
        self.assertTrue(event['outcome_unknown']);self.assertFalse(event['confirmed'])
        self.assertEqual(sum(e['phase']=='create_pg' for e in result['events']),1)
    def test_foreign_relabel_cannot_be_removed(self):
        def mutate(c,when):
            if c[0]=='start' and when=='after':
                self.fake.containers[c[-1]]['Config']['Labels']['fmz.nonce']='foreign'
                return True
            return False
        self.fake.fail=mutate;result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE');self.assertTrue(self.fake.containers);self.assertTrue(self.fake.networks)
        self.assertFalse(any(e['phase']=='remove_pg' for e in result['events']))
    def test_exact_network_ownership_required(self):
        def mutate(c,when):
            if c[:2]==['network','create'] and when=='after':
                next(iter(self.fake.networks.values()))['Labels']['fmz.source']='foreign';return True
            return False
        self.fake.fail=mutate;result=self.m.run();self.assertTrue(self.fake.networks)
        self.assertFalse(any(e['phase']=='remove_network' for e in result['events']))
    def test_normal_deadline_preserves_independent_cleanup_time(self):
        def expire(c,when):
            if c[0]=='start' and when=='after':self.fake.clock=301;return True
            return False
        self.fake.fail=expire;result=self.m.run();self.assertEqual(result['status'],'INCOMPLETE')
        self.assertFalse(self.fake.containers);self.assertGreater(self.m.cleanup_end,self.fake.clock)
    def test_cleanup_continues_when_progress_write_fails(self):
        original=os.replace
        def replace(*args):
            if self.m.closing:raise OSError('PRIVATE_DISK_FAILURE')
            return original(*args)
        with patch('measure.os.replace',side_effect=replace):result=self.m.run()
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual(result['status'],'INCOMPLETE');self.assertTrue(any(e['phase']=='cleanup_checkpoint' for e in result['errors']))
    def test_no_account_retry_after_lost_create_response(self):
        FakeHTTP.failure='/admin/users';result=self.m.run()
        self.assertEqual(FakeHTTP.calls,[('GET','/health'),('POST','/admin/users')])
        self.assertEqual(result['status'],'INCOMPLETE');self.assertFalse(result['account_users_sessions_absent']);self.assertFalse(self.fake.containers)
    def test_cleanup_stop_error_is_sticky_and_not_retried(self):
        self.fake.fail=lambda c,w:c[0]=='stop' and w=='after'
        result=self.m.run();self.assertEqual(result['status'],'INCOMPLETE');self.assertFalse(self.fake.containers)
        self.assertEqual(sum(c['args'][3]=='stop' for c in self.fake.calls if c['args'][0]=='docker'),2)
    def test_unknown_error_has_safe_phase_and_no_message(self):
        self.fake.fail=lambda c,w:c[0]=='pull' and w=='before'
        result=self.m.run();self.assertEqual(result['errors'][0]['last_dispatch_phase'],'pull_pg')
        self.assertEqual(result['errors'][0]['guard_code'],'external_failure')
        self.assertNotIn('PRIVATE_',json.dumps(result))
    def test_known_guard_keeps_closed_code(self):
        with patch('shutil.disk_usage',return_value=type('Space',(),{'free':1})()):result=self.m.run()
        self.assertEqual(result['errors'][0]['guard_code'],'disk_headroom')
    def test_progress_precedes_each_dispatch_and_keeps_unknown(self):
        original=self.fake.command
        def command(args,**kw):
            if args[0]=='docker':
                prefix=json.loads((self.m.export/'progress.json').read_bytes())
                self.assertTrue(prefix['events'][-1]['outcome_unknown'])
            return original(args,**kw)
        self.fake.command=command;self.m.run()
    def test_export_rejects_unknown_file_message_and_secret(self):
        self.m.run();path=self.m.export/'bad.json';path.write_text('{}')
        with self.assertRaises(RuntimeError):admission.export_files(self.m.export)
        path.unlink();path=self.m.export/'result.json';value=json.loads(path.read_bytes());value['message']='PRIVATE_SECRET'
        path.write_bytes(plan.encode(value))
        with self.assertRaises(RuntimeError):admission.export_files(self.m.export)
    def test_statistics_reset_and_temp_counts_are_original_not_total(self):
        result=self.m.run();self.assertEqual(len(result['observations']),4)
        for row in result['observations']:
            self.assertIn('temp_blks_written',row);self.assertIn('temp_blks_read',row)
            self.assertFalse(row['complete_sql']);self.assertFalse(row['complete_WAL'])
    def test_tenth_pg_readiness_success_fits_work_and_sql_reserves(self):
        original=self.fake.command;polls=0
        def delayed(args,**kw):
            nonlocal polls
            if 'pg_isready' in args:
                polls+=1
                if polls<10:raise RuntimeError('not_ready_yet')
            return original(args,**kw)
        self.fake.command=delayed;result=self.m.run()
        self.assertEqual(polls,10);self.assertEqual(result['status'],'OBSERVATIONS_ONLY')
        self.assertEqual(result['docker_work_calls'],41);self.assertEqual(result['explicit_sql_reserved'],20)
        self.assertEqual(sum(e['outcome_unknown'] for e in result['events']),9)
    def test_hba_allows_only_owned_subnet_auth_role_tls_scram(self):
        result=self.m.run();self.assertEqual(result['network_subnet'],'172.22.0.0/16')
        create=next(c['args'] for c in self.fake.calls if '--name' in c['args'] and self.m.pg_name in c['args'])
        self.assertIn('FMZ_AUTH_SUBNET=172.22.0.0/16',create)
        self.assertIn('hostssl postgres supabase_auth_admin %s scram-sha-256',measure.PG_BOOT)
        self.assertNotIn('host all all',measure.PG_BOOT);self.assertNotIn('0.0.0.0/0',measure.PG_BOOT)

class AdmissionTests(unittest.TestCase):
    def test_exact_source_drift_and_remote_bytes_are_denied(self):
        output=pathlib.Path(os.environ['MEASUREMENT_TEST_ROOT']).resolve(strict=True)
        root=output/('source-'+uuid.uuid4().hex);root.mkdir()
        source=seal.manifest(ROOT)
        for name in source['files']:
            path=root/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes((ROOT/name).read_bytes())
        here=root/'_offline/phase6e11/measurement_v1';raw=plan.encode(source);(here/'sources.json').write_bytes(raw)
        workflow=root/'.github/workflows/phase6e-measure-once.yml';workflow.parent.mkdir(parents=True)
        workflow.write_bytes((here/'workflow.candidate.yml').read_bytes())
        env=self.environment();env['SOURCE_MANIFEST_SHA256']=plan.sha(raw);env['WORKFLOW_SHA256']=plan.sha(workflow.read_bytes())
        with patch('admission.HERE',here):
            self.assertEqual(admission.sources(root,env),source)
            class Wrong:
                def get(self,*args,**kwargs):return b'changed_public_source'
            with self.assertRaises(RuntimeError):admission.sources(root,env,Wrong())
            file=root/plan.ORIGINS[0];file.write_bytes(file.read_bytes()+b'\n# changed\n')
            with self.assertRaises(RuntimeError):admission.sources(root,env)
    def test_existing_or_truncated_intent_inventory_blocks_before_write(self):
        env=self.environment();env['GH_TOKEN']='test-only';env['RUNNER_TEMP']=os.environ['MEASUREMENT_TEST_ROOT']
        class Fake:
            calls=[];truncated=False
            def api(self,path,token):
                if path=='':return {'id':plan.REPOSITORY_ID,'private':True,'owner':{'login':'Yourizorge'}}
                return {'total_count':100 if self.truncated else 1,'artifacts':[{'name':admission.intent_name()}]}
        with patch.dict(os.environ,env),patch('admission.sys.platform','linux'),patch('admission.sources'),patch('admission.HTTP',Fake):
            for truncated in (False,True):
                Fake.truncated=truncated
                with self.subTest(truncated=truncated),self.assertRaises(RuntimeError):admission.preflight(ROOT)
        self.assertFalse((pathlib.Path(env['RUNNER_TEMP'])/'fmz-measure-intent').exists())
    def test_auth_role_is_not_silently_elevated(self):
        role=next(line for line in measure.SETUP.splitlines() if line.startswith('CREATE ROLE supabase_auth_admin'))
        self.assertIn('NOSUPERUSER',role);self.assertIn('NOCREATEROLE',role);self.assertIn('NOBYPASSRLS',role)
        self.assertIn('CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin',measure.SETUP)
        self.assertIn('log_statement=none',measure.PG_BOOT);self.assertNotIn('log_statement=all',measure.PG_BOOT)
    def environment(self):return {'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':plan.REPOSITORY,
        'GITHUB_REPOSITORY_ID':str(plan.REPOSITORY_ID),'GITHUB_REF':'refs/heads/main',
        'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ATTEMPT':'1','GITHUB_RUN_ID':'123',
        'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40,'SOURCE_COMMIT':'a'*40,
        'SOURCE_MANIFEST_SHA256':'d'*64,'WORKFLOW_SHA256':'c'*64,'OWNER_GO':plan.GO,
        'GITHUB_ACTOR':'Yourizorge','GITHUB_TRIGGERING_ACTOR':'Yourizorge'}
    def test_identity_default_denied_and_exact_new_identity(self):
        with patch('admission.sys.platform','linux'):
            with self.assertRaises(RuntimeError):admission.identity({})
            self.assertEqual(admission.identity(self.environment()),BINDING)
            for key,value in [('GITHUB_REPOSITORY',plan.SOURCE_REPOSITORY),('GITHUB_RUN_ATTEMPT','2'),
                              ('GITHUB_REF','refs/heads/phase6e11-proof'),('OWNER_GO','yes'),('GITHUB_WORKFLOW_SHA','a'*40),
                              ('GITHUB_ACTOR','other'),('GITHUB_TRIGGERING_ACTOR','other')]:
                env=self.environment();env[key]=value
                with self.subTest(key=key),self.assertRaises(RuntimeError):admission.identity(env)
            env=self.environment();del env['GITHUB_TRIGGERING_ACTOR']
            with self.assertRaises(RuntimeError):admission.identity(env)
    def test_existing_pins_and_configuration_extracted_without_frozen_imports(self):
        cfg,script=plan.origin_values(ROOT)
        self.assertEqual(cfg['GOTRUE_DB_CLEANUP_ENABLED'],'false')
        self.assertEqual(cfg['GOTRUE_PASSWORD_HIBP_ENABLED'],'false')
        self.assertIn('40',script);self.assertNotIn('supabase.co',str(cfg))
        self.assertEqual(len(seal.manifest(ROOT)['files']),9)
    def test_storage_manifest_invalid_scope_denied(self):
        with patch('admission.sys.platform','linux'):
            env=self.environment();env['GITHUB_REPOSITORY_ID']='1'
            with self.assertRaises(RuntimeError):admission.identity(env)
    def test_workflow_inactive_minimal_permissions_and_no_public_upload(self):
        raw=(pathlib.Path(__file__).parent/'workflow.candidate.yml').read_text()
        self.assertIn('contents: read\n  actions: read',raw)
        self.assertNotIn('workflow_call:',raw);self.assertNotIn('push:',raw)
        self.assertEqual(raw.count('retention-days: 90'),2)
        self.assertIn('steps.export.outcome ==',raw);self.assertIn('steps.measure.outcome !=',raw)
        self.assertIn('timeout --signal=TERM --kill-after=125s 300s',raw)
        self.assertFalse((ROOT/'.github/workflows/phase6e-measure-once.yml').exists())
    def test_readback_exact_bytes_expiry_and_anonymous_denial(self):
        data=b'{"synthetic":true}\n';archive=io.BytesIO()
        with zipfile.ZipFile(archive,'w') as z:z.writestr('intent.json',data)
        raw=archive.getvalue()
        class Fake:
            calls=[]
            def api(self,path,token):return {'name':plan.ATTEMPT+'-intent','expired':False,'workflow_run':{'id':123},
                'created_at':'2026-12-02T00:00:00Z','expires_at':'2027-03-02T00:00:00Z','digest':'sha256:'+plan.sha(raw)}
            def get(self,url,**kw):
                if kw.get('redirect'):return 'https://unit.blob.core.windows.net/signed'
                if 'blob.core.windows.net' in url:
                    assert not kw.get('token');return raw
                return None
        with patch.dict(os.environ,{'GITHUB_RUN_ID':'123'}):
            proof=admission.artifact_readback(Fake(),'private-token','123',plan.ATTEMPT+'-intent',{'intent.json':data})
            self.assertTrue(proof['native_hash_verified'])
            with self.assertRaises(RuntimeError):admission.artifact_readback(Fake(),'private-token','123',plan.ATTEMPT+'-intent',{'intent.json':b'changed'})

if __name__=='__main__':unittest.main()
