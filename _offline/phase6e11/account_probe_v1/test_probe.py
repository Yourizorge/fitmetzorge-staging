"""SYNTHETIC_OFFLINE_ONLY. Real command/HTTP serialization; no process/network.

Retained test doubles are imported as test code, never runtime artifacts.
All fake receipts go exclusively to the required ignored task directory.
"""
import ast
import contextlib
import copy
import datetime
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import runpy
import socket
import unittest
import uuid
import zipfile
from unittest.mock import patch
import account_transport as transport
import admission
import closed_readback as closed
import measure
import owned_route
import plan
import seal

ROOT=Path(__file__).resolve().parents[3]
origin=ROOT/'_offline/phase6e11/measurement_v1/test_measurement.py'
spec=importlib.util.spec_from_file_location('retained_account_doubles',origin)
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)
BINDING=prior.BINDING
SECRET='SYNTHETIC_PRIVATE_SENTINEL'

class Fake(prior.FakeExecutor):
    def __init__(self):
        super().__init__();self.reads=0;self.mutate=None;self.ready_failures=0
    def command(self,args,*,timeout,env=None,data=None):
        cmd=args[3:] if args[0]=='docker' else []
        if 'pg_isready' in cmd and self.ready_failures:
            self.ready_failures-=1;self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            raise RuntimeError(SECRET)
        if not (cmd and '--format' in cmd and ('"member_ids"' in cmd[cmd.index('--format')+1]
            or '"network_count"' in cmd[cmd.index('--format')+1])):
            return super().command(args,timeout=timeout,env=env,data=data)
        self.calls.append(dict(args=args,timeout=timeout,env=env,data=data));self.reads+=1
        network=next(iter(self.networks.values()))
        auth=next(c for c in self.containers.values() if c['Name'].startswith('/fmz-auth-'))
        endpoint=plan.sha((auth['Id']+network['Id']).encode())
        if cmd[0]=='network':
            value={'id':network['Id'],'name':network['Name'],'internal':network['Internal'],'driver':'bridge','scope':'local',
                'labels':copy.deepcopy(network['Labels']),'subnets':[{'Subnet':'172.22.0.0/16','Gateway':'172.22.0.1'}],
                'member_ids':list(self.containers),'member':{'name':auth['Name'][1:],'endpoint':endpoint,'ipv4':'172.22.0.4/16'}}
        else:
            value={'id':auth['Id'],'name':auth['Name'],'image':auth['Image'],'labels':copy.deepcopy(auth['Config']['Labels']),
                'mode':network['Name'],'running':auth['State']['Running'],'paused':False,'restarting':False,
                'pid':auth['State']['Pid'],'restarts':0,'started':'2026-12-03T12:00:00Z','network_count':1,
                'endpoint':{'network':network['Id'],'endpoint':endpoint,'ipv4':'172.22.0.4','prefix':16,'gateway':''}}
        if self.mutate:self.mutate(value,self.reads)
        return plan.encode(value)

class Wire:
    def __init__(self,body,status=200):
        self.response=b'HTTP/1.1 '+str(status).encode()+b' Test\r\nContent-Length: '+str(len(body)).encode()+b'\r\nConnection: close\r\n\r\n'+body
        self.peer=('172.22.0.4',9999);self.sent=[];self.connects=[];self.closes=0
        self.failure=self.close_failure=None
    def settimeout(self,value):assert 0<value<=5
    def connect(self,target):
        self.connects.append(target)
        if self.failure:raise self.failure
    def getpeername(self):return self.peer
    def sendall(self,data):self.sent.append(data)
    def makefile(self,mode,buffering=0):return io.BytesIO(self.response)
    def close(self):
        self.closes+=1
        if self.close_failure:raise self.close_failure

class Lifecycle(unittest.TestCase):
    def setUp(self):
        self.output=Path(os.environ['ACCOUNT_PROBE_TEST_ROOT']).resolve(strict=True)
        if os.name=='nt':
            mkdir=os.mkdir
            p=patch('os.mkdir',side_effect=lambda path,mode=0o777,**kw:mkdir(path,0o777,**kw));p.start();self.addCleanup(p.stop)
        self.folder=self.output/('case-'+uuid.uuid4().hex)
        self.fake=Fake()
        p=patch('shutil.disk_usage',return_value=type('Space',(),{'free':20*1024**3})());p.start();self.addCleanup(p.stop)
        actor='11111111-1111-4111-8111-111111111111'
        bodies=[{'version':'v2.197.0'},{'id':actor},{'user':{'id':actor},'access_token':SECRET},{}]
        self.wires=[Wire(plan.encode(body)) for body in bodies];self.opened=[]
        def make(*args):
            self.assertEqual(args,(socket.AF_INET,socket.SOCK_STREAM))
            wire=self.wires[len(self.opened)];self.opened.append(wire);return wire
        p=patch('account_transport.socket.socket',side_effect=make);p.start();self.addCleanup(p.stop)
        self.m=measure.Measurement(self.fake,self.folder,ROOT,BINDING,clock=lambda:self.fake.clock,sleep=lambda _:None)
    def export(self):
        values=admission.export_files(self.m.export);raw=b''.join(values.values())
        for secret in (SECRET.encode(),self.m.secret.encode(),self.m.password.encode(),b'Bearer ',b'"access_token"'):
            self.assertNotIn(secret,raw)
        return values
    def test_normal_exact_account_order_counts_and_sanitized_originals(self):
        result=self.m.run();self.assertEqual(result['status'],'OBSERVATIONS_ONLY',result['errors'])
        self.assertEqual(result['http_auth_attempts'],4);self.assertEqual(result['explicit_psql_dispatches'],6)
        self.assertEqual(result['explicit_sql_reserved'],20);self.assertEqual(self.fake.reads,8)
        self.assertEqual(result['docker_work_calls'],40)
        self.assertLessEqual(result['docker_cleanup_calls'],24)
        self.assertTrue(result['account_action_confirmed']);self.assertTrue(result['account_users_sessions_absent'])
        self.assertEqual(result['account_absence_original'],{'users':0,'sessions':0})
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertIsNone(result['total_internal_sql']);self.assertFalse(result['READY']);self.assertFalse(result['WAL_complete'])
        requests=[b''.join(w.sent) for w in self.wires]
        for raw,start in zip(requests,(b'GET /health ',b'POST /admin/users ',b'POST /token?grant_type=password ',b'DELETE /admin/users/')):
            self.assertTrue(raw.startswith(start))
        self.assertNotIn(b'Authorization:',requests[0]);self.assertIn(b'Authorization: Bearer ',requests[1])
        self.assertNotIn(b'Authorization:',requests[2]);self.assertIn(b'Authorization: Bearer ',requests[3])
        self.assertEqual([o['phase'] for o in result['observations']],['before_migrate','after_migrate','after_actions','after_auth_stop'])
        self.assertEqual(len(self.export()),7)
    def test_tenth_pg_readiness_max_is49_under_fifty(self):
        self.fake.ready_failures=9;result=self.m.run()
        self.assertEqual(result['status'],'OBSERVATIONS_ONLY',result['errors'])
        self.assertEqual(result['docker_work_calls'],49);self.assertEqual(result['explicit_sql_reserved'],20)
        self.assertEqual(sum(n for name,n in plan.command_register()['ordered_docker_groups']),49)
    def test_all_ten_pg_fail_no_auth_cleanup(self):
        self.fake.ready_failures=10;result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE');self.assertEqual(result['http_auth_attempts'],0)
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
    def test_confidential_no_send_before_peer_and_ownership(self):
        self.wires[1].peer=('172.22.0.9',9999);result=self.m.run()
        self.assertEqual(result['http_auth_attempts'],2);self.assertEqual(self.wires[1].sent,[])
        self.assertEqual(result['auth_requests'][1]['category'],'target_invalid')
        self.assertFalse(result['account_users_sessions_absent']);self.export()
    def test_each_of_four_requests_rechecks_actual_owner(self):
        self.fake.mutate=lambda v,n:v['labels'].update({'fmz.run':'9'}) if n==7 else None
        result=self.m.run();self.assertEqual(len(self.opened),3);self.assertEqual(self.fake.reads,8)
        self.assertEqual(result['http_auth_attempts'],4);self.assertFalse(result['account_users_sessions_absent'])
        self.assertFalse(self.fake.containers);self.export()
    def test_foreign_participant_rejected(self):
        self.fake.mutate=lambda v,n:v['member_ids'].append('7'*64) if n==1 else None
        result=self.m.run();self.assertEqual(self.opened,[]);self.assertEqual(result['http_auth_attempts'],1)
        self.assertFalse(self.fake.containers);self.export()
    def test_lost_create_reply_never_retries_account(self):
        self.wires[1].response=b'HTTP/1.1 200 OK\r\nContent-Length: 200\r\n\r\n{'
        result=self.m.run();self.assertEqual(result['http_auth_attempts'],2)
        self.assertEqual(len(self.opened),2);self.assertFalse(result['account_users_sessions_absent'])
        self.assertTrue(result['containers_absent']);self.export()
    def test_status_preserved_on_body_failure(self):
        self.wires[0].response=b'HTTP/1.1 200 OK\r\nContent-Length: 200\r\n\r\n{'
        result=self.m.run();record=result['auth_requests'][0]
        self.assertEqual(record['http_status'],200);self.assertTrue(record['headers_received'])
        self.assertEqual(record['category'],'unreadable_response');self.export()
    def test_redirect_is_no_retry_no_body(self):
        self.wires[0]=Wire(b'SECRET',302);result=self.m.run()
        self.assertEqual(result['auth_requests'][0]['http_status'],302)
        self.assertIsNone(result['auth_requests'][0]['body_bytes']);self.assertEqual(len(self.opened),1)
    def test_duplicate_response_json_denied(self):
        self.wires[0]=Wire(b'{"version":"2.197.0","version":"2.197.0"}')
        result=self.m.run();self.assertEqual(result['status'],'INCOMPLETE');self.assertEqual(len(self.opened),1)
    def test_primary_transport_preserved_when_close_and_store_fail(self):
        primary=ConnectionRefusedError(SECRET);self.wires[0].failure=primary;self.wires[0].close_failure=OSError(SECRET)
        original=self.m.checkpoint
        def checkpoint():
            if self.m.auth_requests and self.m.auth_requests[0]['close_attempted'] and not self.m.closing:raise OSError(SECRET)
            return original()
        self.m.checkpoint=checkpoint
        with patch.object(self.m,'failure',wraps=self.m.failure) as failure:
            result=self.m.run()
        self.assertIs(failure.call_args_list[0].args[1],primary)
        record=result['auth_requests'][0];self.assertEqual(record['secondary_close'],'unknown_client_error')
        self.assertEqual(record['secondary_store'],'metadata_store_error');self.assertFalse(self.fake.containers)
    def test_checkpoint_error_stops_work_but_not_cleanup(self):
        original=self.m._checkpoint
        def checkpoint():
            if self.m.auth_requests and self.m.auth_requests[0]['read_calls']==1 and not self.m.closing:raise OSError(SECRET)
            return original()
        self.m._checkpoint=checkpoint;result=self.m.run()
        self.assertEqual(self.fake.reads,0);self.assertEqual(self.opened,[])
        self.assertFalse(self.fake.containers);self.assertTrue(self.m.evidence_failed)
    def test_lost_container_create_reply_cleanup(self):
        self.fake.fail=lambda c,w:c[0]=='create' and w=='after'
        result=self.m.run();self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual(result['http_auth_attempts'],0)
    def test_partial_failure_cleanup_does_not_depend_on_journal(self):
        original=self.m._checkpoint
        self.m._checkpoint=lambda:(_ for _ in ()).throw(OSError(SECRET)) if self.m.closing else original()
        result=self.m.run();self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual(result['status'],'INCOMPLETE')
    def test_deadline_has_independent_physical_cleanup_reserve(self):
        def expire(c,when):
            if c[0]=='start' and when=='after':self.fake.clock=301;return True
            return False
        self.fake.fail=expire;result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE');self.assertFalse(self.fake.containers)
        self.assertGreater(self.m.cleanup_end,self.fake.clock);self.assertEqual(result['http_auth_attempts'],0)
    def test_final_save_failure_reraises_primary_object(self):
        primary=ConnectionRefusedError(SECRET);self.wires[0].failure=primary
        save=self.m.save
        def failing(name,value):
            if name=='result.json':raise OSError('SECONDARY_PRIVATE')
            return save(name,value)
        self.m.save=failing
        with self.assertRaises(ConnectionRefusedError) as caught:self.m.run()
        self.assertIs(caught.exception,primary);self.assertFalse(self.fake.containers)
        self.assertEqual(self.m.errors[-1]['phase'],'final_export')
    def test_auth_fail_each_fixed_stage_has_no_retry_and_no_false_absence(self):
        # Iterate all four actions using the exact same executable main, isolated
        # synthetic clusters and no real socket/process call.
        for index in range(4):
            with self.subTest(action=index):
                self.fake=Fake();self.opened.clear()
                bodies=[{'version':'2.197.0'},{'id':'11111111-1111-4111-8111-111111111111'},
                    {'user':{'id':'11111111-1111-4111-8111-111111111111'},'access_token':SECRET},{}]
                self.wires=[Wire(plan.encode(b)) for b in bodies]
                self.wires[index].failure=ConnectionRefusedError(SECRET)
                self.m=measure.Measurement(self.fake,self.output/('prefix-'+uuid.uuid4().hex),ROOT,BINDING,
                    clock=lambda:self.fake.clock,sleep=lambda _:None)
                result=self.m.run()
                self.assertEqual(result['status'],'INCOMPLETE');self.assertEqual(result['http_auth_attempts'],index+1)
                self.assertFalse(result['account_users_sessions_absent']);self.assertFalse(self.fake.containers)
                self.assertFalse(self.fake.networks);self.assertLessEqual(result['docker_cleanup_calls'],24)
                self.assertEqual(len(self.opened),index+1);self.export()
    def test_native_response_cleanup_failure_preserves_response_primary(self):
        primary=http_error=__import__('http.client',fromlist=['IncompleteRead']).IncompleteRead(b'SYNTHETIC',999)
        class BadResponse:
            status=200
            def read(self,n):raise primary
            def close(self):raise OSError('SECONDARY_PRIVATE')
        with patch('account_transport.http.client.HTTPConnection.getresponse',return_value=BadResponse()),\
             patch.object(self.m,'failure',wraps=self.m.failure) as failure:
            result=self.m.run()
        self.assertIs(failure.call_args_list[0].args[1],primary)
        self.assertEqual(result['auth_requests'][0]['secondary_response_close'],'unknown_client_error')
        self.assertEqual(result['auth_requests'][0]['http_status'],200);self.export()
    def test_no_root_allowlist_or_resource_change(self):
        result=self.m.run();commands=[c['args'] for c in self.fake.calls]
        self.assertEqual(sum('create' in c and 'network' not in c for c in commands),3)
        self.assertEqual(measure.SETUP.count(';'),15)
        self.assertNotIn('SUPERUSER;',measure.SETUP)
        self.assertIn('hostssl postgres supabase_auth_admin',measure.PG_BOOT)
        self.assertIn('--internal',next(c for c in commands if 'network' in c and 'create' in c))
        self.assertEqual(result['docker_work_calls'],len([e for e in result['events'] if e['domain']=='docker_cli' and not e['closing']]))
    def test_source_data_and_guard_ast_preserved(self):
        old=ast.parse((ROOT/'_offline/phase6e11/owned_route_candidate_v1/owned_route.py').read_bytes())
        current=ast.parse((Path(__file__).parent/'owned_route.py').read_bytes())
        for name in ('Expected','inspect_commands','bind','_bind','DeadlineSocket'):
            get=lambda t:next(n for n in t.body if getattr(n,'name',None)==name)
            self.assertEqual(ast.dump(get(old)),ast.dump(get(current)))
        old=ast.parse((ROOT/'_offline/phase6e11/owned_route_candidate_v1/measure.py').read_bytes())
        current=ast.parse((Path(__file__).parent/'measure.py').read_bytes())
        for name in ('PG_BOOT','SETUP','OBSERVE'):
            get=lambda t:next(n for n in t.body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id',None)==name)
            self.assertEqual(ast.dump(get(old)),ast.dump(get(current)))
    def test_main_exit_not_caught_as_failure(self):
        with patch('admission.execution_binding',return_value=BINDING),patch('signal.signal',return_value=None):
            # Execute actual __main__ with only the class run body replaced, not exit logic.
            source=(Path(__file__).parent/'measure.py').read_text()
            tree=ast.parse(source)
            klass=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='Measurement')
            for n in klass.body:
                if isinstance(n,ast.FunctionDef) and n.name=='__init__':n.body=[ast.Pass()]
                if isinstance(n,ast.FunctionDef) and n.name=='run':n.body=ast.parse("return {'status':'OBSERVATIONS_ONLY'}").body
            ast.fix_missing_locations(tree)
            with patch.dict(os.environ,MEASURE_WORK=str(self.folder)),self.assertRaises(SystemExit) as caught:
                exec(compile(tree,str(Path(__file__).parent/'measure.py'),'exec'),{'__name__':'__main__','__file__':str(Path(__file__).parent/'measure.py')})
            self.assertEqual(caught.exception.code,0)

class Readback(unittest.TestCase):
    def setUp(self):
        self.expected={'result.json':b'{"READY":false}\n'}
        self.makezip()
        now=datetime.datetime.now(datetime.timezone.utc)
        self.meta={'name':plan.ATTEMPT+'-metadata','expired':False,'workflow_run':{'id':123,'head_sha':'b'*40},
            'created_at':now.isoformat(),'expires_at':(now+datetime.timedelta(days=90)).isoformat(),'digest':'sha256:'+plan.sha(self.raw)}
        self.calls=[];self.fail_phase=None;self.anon=None
        p=patch.dict(os.environ,GITHUB_SHA='b'*40);p.start();self.addCleanup(p.stop)
    def makezip(self,entries=None):
        stream=io.BytesIO()
        with zipfile.ZipFile(stream,'w') as archive:
            for k,v in (entries or list(self.expected.items())):archive.writestr(k,v)
        self.raw=stream.getvalue()
    def api(self,path,token):
        self.calls.append('meta')
        if self.fail_phase=='metadata':raise OSError(SECRET)
        return self.meta
    def get(self,url,**kw):
        self.calls.append('get')
        if self.fail_phase==closed._phase:raise OSError(SECRET)
        if kw.get('redirect'):return 'https://test.blob.core.windows.net/signed?never-export'
        if 'limit' in kw:return self.raw
        return self.anon
    def read(self):return closed.read(self,'SYNTHETIC_TOKEN','123',plan.ATTEMPT+'-metadata',self.expected,
        repository=plan.REPOSITORY,run_id='123',limits=plan.LIMITS)
    def captured(self):
        receipts=[];out=io.StringIO()
        with contextlib.redirect_stdout(out),self.assertRaises(BaseException):
            closed.capture(self.read,writer=lambda r:receipts.append(copy.deepcopy(r)))
        self.assertNotIn(SECRET,out.getvalue());self.assertNotIn('https:',out.getvalue());return receipts[0]
    def test_native_digest_exact_member_return_and_four_requests(self):
        value=self.read();self.assertTrue(value['original_members_equal']);self.assertEqual(len(self.calls),4)
        self.assertEqual(value['anonymous_status'],404);self.assertNotIn('signed',json.dumps(value))
    def test_each_transport_stage_closed(self):
        for phase in ('metadata','redirect','transport','anon'):
            self.fail_phase=phase;receipt=self.captured();self.assertEqual(receipt['last_observed_phase'],phase)
    def test_binding_private_commit_mismatch(self):
        self.meta['workflow_run']['head_sha']='c'*40
        self.assertEqual(self.captured()['last_observed_phase'],'binding')
    def test_expiry_not_ninety(self):
        self.meta['expires_at']=self.meta['created_at']
        self.assertEqual(self.captured()['code'],'artifact_expiry')
    def test_digest_mismatch(self):
        self.meta['digest']='sha256:'+'0'*64
        self.assertEqual(self.captured()['code'],'native_digest')
    def test_native_equal_but_original_member_diff(self):
        self.expected['result.json']=b'{}'
        self.assertEqual(self.captured()['code'],'original_bytes')
    def test_duplicate_zip_members_denied(self):
        with __import__('warnings').catch_warnings():
            __import__('warnings').simplefilter('ignore');self.makezip(list(self.expected.items())*2)
        self.meta['digest']='sha256:'+plan.sha(self.raw)
        self.assertEqual(self.captured()['code'],'archive_members')
    def test_duplicate_json_original_denied(self):
        self.expected={'result.json':b'{"READY":false,"READY":false}'};self.makezip();self.meta['digest']='sha256:'+plan.sha(self.raw)
        self.assertEqual(self.captured()['code'],'metadata_invalid')
    def test_anonymous_must_be404_not_success(self):
        self.anon=b'{}';self.assertEqual(self.captured()['code'],'anonymous_denial')
    def test_anonymous503_remains_failure(self):
        self.fail_phase='anon';self.assertEqual(self.captured()['last_observed_phase'],'anon')
    def test_primary_identity_preserved_on_receiptwrite_failure(self):
        error=OSError(SECRET);out=io.StringIO()
        def invoke():closed.phase('nativehash');raise error
        def writer(_):raise RuntimeError('OTHER_SECRET')
        with contextlib.redirect_stdout(out),self.assertRaises(OSError) as caught:closed.capture(invoke,writer=writer)
        self.assertIs(caught.exception,error);value=json.loads(out.getvalue())
        self.assertTrue(value['secondary_receipt_write']);self.assertEqual(value['last_observed_phase'],'nativehash')
        self.assertNotIn('SECRET',out.getvalue())
    def test_identity_source_member_and_receipt_phases_preserve_original(self):
        for phase in ('identity','source','members','receiptwrite'):
            def invoke():closed.phase(phase);raise RuntimeError(SECRET)
            output=io.StringIO();receipts=[]
            with contextlib.redirect_stdout(output),self.assertRaises(RuntimeError):closed.capture(invoke,writer=receipts.append)
            self.assertEqual(receipts[0]['last_observed_phase'],phase);self.assertNotIn(SECRET,output.getvalue())
    def test_actual_read_export_identity_and_source_failure_phase(self):
        for stage in ('identity','source'):
            output=io.StringIO();receipts=[]
            identity=patch('admission.identity',side_effect=OSError(SECRET)) if stage=='identity' else patch('admission.identity',return_value=BINDING)
            with identity,patch('admission.sources',side_effect=OSError(SECRET)),contextlib.redirect_stdout(output),\
                 self.assertRaises(OSError):
                closed.capture(lambda:admission._read_export(ROOT),writer=receipts.append)
            self.assertEqual(receipts[0]['last_observed_phase'],stage);self.assertNotIn(SECRET,output.getvalue())
    def test_invalid_redirect_never_receives_token_or_body_fetch(self):
        get=self.get
        def wrong(url,**kw):return 'https://unowned.invalid/private' if kw.get('redirect') else get(url,**kw)
        with patch.object(self,'get',side_effect=wrong):receipt=self.captured()
        self.assertEqual(receipt['code'],'artifact_redirect');self.assertEqual(self.calls,['meta'])

class Admission(unittest.TestCase):
    def environment(self):
        return {'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':plan.REPOSITORY,
            'GITHUB_REPOSITORY_ID':str(plan.REPOSITORY_ID),'GITHUB_REF':'refs/heads/main',
            'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ATTEMPT':'1','OWNER_GO':plan.GO,
            'GITHUB_ACTOR':'Yourizorge','GITHUB_TRIGGERING_ACTOR':'Yourizorge','GITHUB_RUN_ID':'123',
            'SOURCE_COMMIT':'a'*40,'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40,
            'SOURCE_MANIFEST_SHA256':'d'*64,'WORKFLOW_SHA256':'c'*64}
    def test_private_actor_attempt_and_source_guards(self):
        with patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'):
            self.assertEqual(admission.identity(self.environment()),BINDING)
            for key,value in (('GITHUB_REPOSITORY',plan.SOURCE_REPOSITORY),('GITHUB_RUN_ATTEMPT','2'),
                ('GITHUB_REF','refs/heads/phase6e11-proof'),('OWNER_GO','old'),('GITHUB_ACTOR','other'),
                ('GITHUB_TRIGGERING_ACTOR',''),('GITHUB_WORKFLOW_SHA','a'*40)):
                env=self.environment();env[key]=value
                with self.subTest(key=key),self.assertRaises(RuntimeError):admission.identity(env)
    def test_complete_source_inventory_and_source_drift(self):
        manifest=seal.manifest(ROOT);self.assertEqual(len(manifest['files']),13)
        here=Path(admission.__file__).parent
        env=self.environment();env['SOURCE_MANIFEST_SHA256']=plan.sha(plan.encode(manifest))
        workflow=(here/'workflow.candidate.yml').read_bytes();env['WORKFLOW_SHA256']=plan.sha(workflow)
        read=Path.read_bytes
        def reads(p):
            if p==here/'sources.json':return plan.encode(manifest)
            if p==ROOT/'.github/workflows/phase6e-account-probe.yml':return workflow
            return read(p)
        with patch.object(Path,'read_bytes',reads):
            self.assertEqual(admission.sources(ROOT,env),manifest)
            env['SOURCE_MANIFEST_SHA256']='0'*64
            with self.assertRaises(RuntimeError):admission.sources(ROOT,env)
    def test_used_intent_blocks_before_any_write(self):
        class Http:
            calls=[]
            def api(self,path,token):
                return {'private':True,'id':plan.REPOSITORY_ID,'owner':{'login':'Yourizorge'}} if not path else {
                    'total_count':1,'artifacts':[{'name':admission.intent_name()}]}
        with patch.dict(os.environ,{**self.environment(),'GH_TOKEN':'SYNTHETIC'}),patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'),\
            patch('admission.sources'),patch('admission.HTTP',Http),patch.object(Path,'open',side_effect=AssertionError('no_write')) as op:
            with self.assertRaisesRegex(RuntimeError,'attempt_already_consumed'):admission.preflight(ROOT)
            op.assert_not_called()
    def test_workflow_explicit_private_single_attempt_and_limits(self):
        raw=(Path(__file__).parent/'workflow.candidate.yml').read_text()
        for token in ('contents: read\n  actions: read','github.run_attempt == 1',
                'github.actor == \'Yourizorge\'','github.triggering_actor == \'Yourizorge\'',
                'timeout --signal=TERM --kill-after=125s 300s',plan.GO):self.assertIn(token,raw)
        self.assertNotIn('push:',raw);self.assertNotIn('workflow_call:',raw)
        self.assertEqual(raw.count('retention-days: 90'),2)
        self.assertEqual(plan.LIMITS['auth_http'],4);self.assertEqual(plan.LIMITS['docker_work_calls'],50)
        self.assertEqual(plan.LIMITS['hosted_admission_cap'],2349)
        self.assertIsNone(plan.register()['full_internal_sql_bound'])

if __name__=='__main__':unittest.main()
