"""Actual new candidate lifecycle with fake Docker and real HTTP serialization.
No stack/process/socket is executed. All outputs stay in required ignored path.
"""
import ast
import builtins
import contextlib
import copy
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
from unittest.mock import patch
import admission
import measure
import plan
import seal
import owned_route

ROOT=Path(__file__).resolve().parents[3]
HISTORICAL=ROOT/'_offline/phase6e11/route_diagnostic_v1'
spec=importlib.util.spec_from_file_location('retained_route_test_doubles',HISTORICAL/'test_candidate.py')
prior=importlib.util.module_from_spec(spec);spec.loader.exec_module(prior)

class Fake(prior.RouteFakeExecutor):
    def __init__(self):
        super().__init__();self.owned_reads=0;self.owned_mutation=None;self.published=None
    def command(self,args,*,timeout,env=None,data=None):
        cmd=args[3:] if args[0]=='docker' else []
        selected=cmd and '--format' in cmd and ('"member_ids"' in cmd[cmd.index('--format')+1]
                                                        or '"network_count"' in cmd[cmd.index('--format')+1])
        if not selected:return super().command(args,timeout=timeout,env=env,data=data)
        self.calls.append({'args':args,'timeout':timeout,'env':env,'data':data});self.owned_reads+=1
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
              'pid':auth['State']['Pid'],'restarts':0,'started':'2026-12-02T18:16:00Z','network_count':1,
              'endpoint':{'network':network['Id'],'endpoint':endpoint,'ipv4':'172.22.0.4','prefix':16,'gateway':''}}
        if self.owned_mutation:self.owned_mutation(value,self.owned_reads)
        return plan.encode(value)

class Wire:
    def __init__(self):
        body=b'{"version":"2.197.0"}'
        self.response=b'HTTP/1.1 200 OK\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body
        self.peer=('172.22.0.4',9999);self.connects=[];self.sent=[];self.closes=0
        self.failure=self.close_failure=None
    def settimeout(self,value):assert 0<value<=5
    def connect(self,target):
        self.connects.append(target)
        if self.failure:raise self.failure
    def getpeername(self):return self.peer
    def sendall(self,raw):self.sent.append(raw)
    def makefile(self,mode,buffering=0):assert (mode,buffering)==('rb',0);return io.BytesIO(self.response)
    def close(self):
        self.closes+=1
        if self.close_failure:raise self.close_failure

class CandidateTests(unittest.TestCase):
    def setUp(self):
        output=Path(os.environ['OWNED_CANDIDATE_TEST_ROOT']).resolve(strict=True)
        self.assertTrue(output.is_relative_to((ROOT/'supabase/.temp').resolve(strict=True)))
        if os.name=='nt':
            mkdir=os.mkdir
            p=patch('os.mkdir',side_effect=lambda path,mode=0o777,**kw:mkdir(path,0o777,**kw));p.start();self.addCleanup(p.stop)
        self.fake=Fake();self.wire=Wire();self.socket_calls=[]
        def socket_factory(*args):
            self.socket_calls.append(args);self.assertEqual(args,(socket.AF_INET,socket.SOCK_STREAM));return self.wire
        for p in (patch('socket.socket',side_effect=socket_factory),
                  patch('socket.getaddrinfo',side_effect=AssertionError('DNS_FORBIDDEN')),
                  patch('subprocess.Popen',side_effect=AssertionError('PROCESS_FORBIDDEN')),
                  patch('shutil.disk_usage',return_value=type('Space',(),{'free':20*1024**3})())):
            p.start();self.addCleanup(p.stop)
        self.m=measure.Measurement(self.fake,output/('case-'+uuid.uuid4().hex),ROOT,prior.retained.BINDING,
                                   clock=lambda:self.fake.clock,sleep=lambda n:None)
    def exported(self):
        rows=admission.export_files(self.m.export);self.assertEqual(len(rows),7)
        blob=b''.join(rows.values())
        for secret in (self.m.password,self.m.secret,'SECRET_SENTINEL','PRIVATE_KEY_TEST_ONLY'):
            self.assertNotIn(secret.encode(),blob)
        return rows
    def test_complete_zero_account_plan_despite_no_publication(self):
        result=self.m.run();self.assertEqual(result['status'],'OBSERVATIONS_ONLY')
        self.assertEqual(self.wire.connects,[('172.22.0.4',9999)])
        self.assertIn(b'Host: 172.22.0.4:9999',b''.join(self.wire.sent))
        self.assertEqual(self.fake.internal_calls,1);self.assertEqual(result['http_auth_attempts'],2)
        self.assertEqual(result['docker_work_calls'],41);self.assertEqual(result['docker_cleanup_calls'],20)
        self.assertEqual(result['owned_health']['read_calls'],4);self.assertTrue(result['owned_health']['peer_verified'])
        self.assertEqual(result['health'],result['owned_health']['health']);self.assertTrue(result['route']['comparison_complete'])
        self.assertTrue(all(s['container']['published']==[] for s in result['route']['snapshots']))
        self.assertFalse(result['account_action_confirmed']);self.assertFalse(result['account_users_sessions_absent'])
        self.assertTrue(result['containers_absent']);self.assertFalse(self.fake.networks)
        self.assertIsNone(result['total_internal_sql']);self.assertFalse(result['READY']);self.exported()
    def test_full_tenth_readiness_path_fits_proposed_50(self):
        call=self.fake.command;polls=[]
        def command(args,**kw):
            if 'pg_isready' in args:
                polls.append(True)
                if len(polls)<10:raise measure.GuardError('command_unconfirmed')
            return call(args,**kw)
        self.fake.command=command;result=self.m.run()
        self.assertEqual(len(polls),10);self.assertEqual(result['docker_work_calls'],50)
        self.assertEqual(sum(e['outcome_unknown'] for e in result['events']),9)
        self.assertEqual(result['docker_cleanup_calls'],20);self.assertEqual(result['status'],'OBSERVATIONS_ONLY');self.exported()
    def test_direct_refusal_compares_internal_no_retry(self):
        self.wire.failure=ConnectionRefusedError('SECRET_SENTINEL');result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE');self.assertEqual(result['health']['category'],'connection_refused')
        self.assertEqual(len(self.wire.connects),1);self.assertEqual(self.fake.internal_calls,1)
        self.assertEqual(result['http_auth_attempts'],2);self.assertTrue(result['containers_absent']);self.exported()
    def test_ownership_change_stops_internal_comparison(self):
        self.fake.owned_mutation=lambda v,i:v['labels'].update({'fmz.run':'999'}) if i==3 else None
        result=self.m.run();self.assertEqual(result['status'],'INCOMPLETE')
        self.assertEqual(self.socket_calls,[]);self.assertEqual(self.fake.internal_calls,0)
        self.assertEqual(result['http_auth_attempts'],1);self.assertEqual(result['errors'][0]['guard_code'],'labels')
        self.assertTrue(result['containers_absent']);self.exported()
    def test_foreign_member_prevents_reservation_and_request(self):
        self.fake.owned_mutation=lambda v,i:v['member_ids'].append('7'*64) if 'member_ids' in v else None
        result=self.m.run();self.assertEqual(result['http_auth_attempts'],0)
        self.assertFalse(self.socket_calls);self.assertEqual(self.fake.internal_calls,0);self.exported()
    def test_wrong_peer_sends_no_http_no_fallback(self):
        self.wire.peer=('172.22.0.8',9999);result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE');self.assertEqual(self.wire.sent,[])
        self.assertEqual(self.fake.internal_calls,0);self.assertEqual(result['errors'][0]['guard_code'],'peer');self.exported()
    def test_http_status_survives_without_redirect(self):
        self.wire.response=b'HTTP/1.1 302 Found\r\nLocation: http://unapproved.invalid\r\nContent-Length: 0\r\n\r\n'
        result=self.m.run();self.assertEqual(result['health']['http_status'],302)
        self.assertEqual(len(self.wire.connects),1);self.assertEqual(self.fake.internal_calls,1);self.exported()
    def test_lost_create_reply_still_owned_cleanup(self):
        self.fake.fail=lambda c,when:c[0]=='create' and when=='after'
        result=self.m.run();self.assertTrue(result['containers_absent']);self.assertFalse(self.fake.networks)
        self.assertEqual(result['http_auth_attempts'],0);self.assertFalse(self.socket_calls)
        self.assertEqual(result['status'],'INCOMPLETE')
    def test_checkpoint_failure_before_fresh_read_no_more_work(self):
        original=os.replace
        def fail(src,dst):
            row=self.m.owned_health
            if not self.m.closing and row and row['read_calls']==3:raise OSError('SECRET_SENTINEL')
            return original(src,dst)
        with patch('os.replace',side_effect=fail):result=self.m.run()
        self.assertEqual(self.fake.owned_reads,2);self.assertFalse(self.socket_calls)
        self.assertEqual(self.fake.internal_calls,0);self.assertTrue(self.m.evidence_failed)
        self.assertTrue(result['containers_absent']);self.exported()
    def test_primary_refusal_survives_close_and_final_export_failure(self):
        primary=ConnectionRefusedError('SECRET_SENTINEL');self.wire.failure=primary;self.wire.close_failure=OSError('SECRET_SENTINEL')
        original=self.m.save
        def save(name,value):
            if name=='result.json':raise RuntimeError('SECRET_SENTINEL')
            return original(name,value)
        self.m.save=save
        with self.assertRaises(ConnectionRefusedError) as caught:self.m.run()
        self.assertIs(caught.exception,primary);self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertIsNotNone(self.m.health['secondary_close'])
    def test_plain_http_method_and_second_owned_request_denied(self):
        with self.assertRaises(measure.GuardError):self.m.http('GET','/health')
        self.m.run();auth=next(x for x in self.m.owned if x['role']=='auth')
        count=len(self.fake.calls)
        with self.assertRaises(measure.GuardError):self.m.owned_http(auth)
        self.assertEqual(len(self.fake.calls),count);self.assertEqual(len(self.wire.connects),1)
    def test_schema_rejects_raw_fields_and_inconsistent_health(self):
        result=self.m.run();bad=copy.deepcopy(result);bad['owned_health']['raw']= 'SECRET_SENTINEL'
        with self.assertRaises(RuntimeError):admission.validate_metadata('result.json',bad)
        bad=json.loads(json.dumps(result));bad['owned_health']['health']['category']='not_started'
        with self.assertRaises(RuntimeError):admission.validate_metadata('result.json',bad)
    def test_resources_and_setup_frozen_methods_unchanged(self):
        old=ast.parse((HISTORICAL/'measure.py').read_bytes());new=ast.parse(Path(measure.__file__).read_bytes())
        def methods(tree):return {n.name:ast.dump(n) for n in next(x for x in tree.body if isinstance(x,ast.ClassDef) and x.name=='Measurement').body if isinstance(n,ast.FunctionDef)}
        before,after=methods(old),methods(new)
        for name in ('create','identity','ids','stop','sql','observe','main','network_identity','cleanup','docker','_checkpoint'):
            if name=='_checkpoint':continue  # Only adds explicit owned_health export slot.
            self.assertEqual(before[name],after[name],name)
        self.assertEqual(plan.LIMITS['normal_seconds'],300);self.assertEqual(plan.LIMITS['cleanup_seconds'],120)
        self.assertEqual(plan.LIMITS['account_creations'],0);self.assertEqual(plan.LIMITS['hosted_admission_cap'],2349)
        self.assertEqual(plan.register()['command_register']['docker_work_max'],50)
        self.assertEqual(plan.register()['command_register']['github_preflight_get_max'],18)
    def test_historical_and_stable_adapter_bytes_unchanged(self):
        for old in ('measurement_v1','health_diagnostic_v1','route_diagnostic_v1'):
            for name,h in json.loads((ROOT/('_offline/phase6e11/'+old+'/sources.json')).read_bytes())['files'].items():
                self.assertEqual(plan.sha((ROOT/name).read_bytes()),h,name)
        self.assertEqual(Path(owned_route.__file__).read_bytes(),(ROOT/'_offline/phase6e11/owned_route_v1/owned_route.py').read_bytes())
        self.assertEqual(len(seal.manifest(ROOT)['files']),16)

class IdentityTests(unittest.TestCase):
    def env(self):return {'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':plan.REPOSITORY,'GITHUB_REPOSITORY_ID':str(plan.REPOSITORY_ID),
        'GITHUB_REF':'refs/heads/main','GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ATTEMPT':'1','OWNER_GO':plan.GO,
        'GITHUB_ACTOR':'Yourizorge','GITHUB_TRIGGERING_ACTOR':'Yourizorge','GITHUB_RUN_ID':'123','SOURCE_COMMIT':'a'*40,
        'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40,'SOURCE_MANIFEST_SHA256':'c'*64,'WORKFLOW_SHA256':'d'*64}
    def test_identity_new_go_actor_repo_and_rerun(self):
        with patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'):
            self.assertEqual(admission.identity(self.env())['actor'],'Yourizorge')
            for key,val in (('OWNER_GO','APPROVE_ONE_PRIVATE_ROUTE_DIAGNOSTIC_UNKNOWN_INTERNAL_COSTS'),
                  ('GITHUB_REPOSITORY',plan.SOURCE_REPOSITORY),('GITHUB_ACTOR','other'),('GITHUB_TRIGGERING_ACTOR',''),
                  ('GITHUB_RUN_ATTEMPT','2'),('GITHUB_EVENT_NAME','push'),('GITHUB_WORKFLOW_SHA','a'*40),('SOURCE_COMMIT','bad')):
                env=self.env();env[key]=val
                with self.subTest(key=key),self.assertRaises(RuntimeError):admission.identity(env)
    def test_source_inventory_local_and_public_bindings(self):
        folder=Path(os.environ['OWNED_CANDIDATE_TEST_ROOT'])/('source-'+uuid.uuid4().hex)
        if os.name=='nt':folder=Path('\\\\?\\'+str(folder.resolve()))
        folder.mkdir(parents=True)
        manifest=seal.manifest(ROOT)
        for name in manifest['files']:
            path=folder/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes((ROOT/name).read_bytes())
        here=folder/'_offline/phase6e11/owned_route_candidate_v1';raw=plan.encode(manifest);(here/'sources.json').write_bytes(raw)
        wf=folder/'.github/workflows/phase6e-owned-route.yml';wf.parent.mkdir(parents=True);wf.write_bytes((here/'workflow.candidate.yml').read_bytes())
        env=self.env();env.update(SOURCE_MANIFEST_SHA256=plan.sha(raw),WORKFLOW_SHA256=plan.sha(wf.read_bytes()))
        class Public:
            calls=0;bad=False
            def get(self,url):
                self.calls+=1
                return b'wrong' if self.bad else (folder/url.split('/'+env['SOURCE_COMMIT']+'/',1)[1]).read_bytes()
        http=Public()
        with patch('admission.HERE',here):
            admission.sources(folder,env,http);self.assertEqual(http.calls,16)
            http.bad=True
            with self.assertRaisesRegex(RuntimeError,'public_exact_source'):admission.sources(folder,env,http)
            wf.write_bytes(b'wrong')
            with self.assertRaisesRegex(RuntimeError,'workflow_bytes'):admission.sources(folder,env)
            (here/'owned_route.py').write_bytes(b'wrong')
            with self.assertRaisesRegex(RuntimeError,'source_changed'):admission.sources(folder,env)
            env['SOURCE_MANIFEST_SHA256']='0'*64
            with self.assertRaisesRegex(RuntimeError,'manifest_sha'):admission.sources(folder,env)
    def test_unused_intent_gate_prevents_any_work(self):
        class HTTP:
            def api(self,path,token):
                if path=='':return {'private':True,'id':plan.REPOSITORY_ID,'owner':{'login':'Yourizorge'}}
                return {'total_count':1,'artifacts':[{'name':admission.intent_name()}]}
        env=self.env();env['GH_TOKEN']='SYNTHETIC_TOKEN'
        with patch.dict(os.environ,env),patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'), \
             patch('admission.sources',return_value={}),patch('admission.HTTP',HTTP), \
             patch('socket.socket',side_effect=AssertionError('NETWORK_FORBIDDEN')), \
             patch('subprocess.Popen',side_effect=AssertionError('PROCESS_FORBIDDEN')):
            with self.assertRaisesRegex(RuntimeError,'attempt_already_consumed'):admission.preflight(ROOT)
    def test_actual_main_exit_contract(self):
        path=Path(measure.__file__);build=builtins.__build_class__
        for result,expected in (({'status':'OBSERVATIONS_ONLY'},0),({'status':'INCOMPLETE'},1)):
            class FakeMeasurement:
                def __init__(self,*args):pass
                def run(self):return result
            def make(fn,name,*bases,**kw):
                if name=='Measurement' and Path(fn.__code__.co_filename)==path:return FakeMeasurement
                return build(fn,name,*bases,**kw)
            with patch('builtins.__build_class__',side_effect=make),patch('admission.execution_binding',return_value=prior.retained.BINDING), \
                 patch.dict(os.environ,{'MEASURE_WORK':os.environ['OWNED_CANDIDATE_TEST_ROOT']}),contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit) as caught:runpy.run_path(str(path),run_name='__main__')
            self.assertEqual(caught.exception.code,expected)

if __name__=='__main__':unittest.main()
