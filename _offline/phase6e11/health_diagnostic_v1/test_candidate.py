"""Run actual candidate orchestration with retained fake Docker and fake HTTP."""
import ast
import builtins
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import socket
import runpy
import unittest
import uuid
from unittest.mock import patch
import admission
import health_request
import measure
import plan
import seal
from test_health_request import Transport, SECRET

ROOT=Path(__file__).resolve().parents[3]
OLD=ROOT/'_offline/phase6e11/measurement_v1'
def load_retained(name,file):
    spec=importlib.util.spec_from_file_location(name,OLD/file)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module
retained=load_retained('retained_measurement_test_doubles','test_measurement.py')

class CandidateTests(unittest.TestCase):
    def setUp(self):
        output=Path(os.environ['HEALTH_TEST_ROOT']).resolve(strict=True)
        self.assertTrue(output.is_relative_to((ROOT/'supabase/.temp').resolve(strict=True)))
        if os.name=='nt':
            mkdir=os.mkdir
            modes=patch('os.mkdir',side_effect=lambda path,mode=0o777,**kw:mkdir(path,0o777,**kw))
            modes.start();self.addCleanup(modes.stop)
        self.folder=output/('case-'+uuid.uuid4().hex)
        self.fake=retained.FakeExecutor();self.transport=Transport()
        for item in (patch('socket.socket',side_effect=AssertionError('real_socket_forbidden')),
                     patch('health_request.http.client.HTTPConnection',side_effect=lambda *a,**kw:self.transport.factory(*a,**kw)),
                     patch('shutil.disk_usage',return_value=type('Space',(),{'free':20*1024**3})())):
            item.start();self.addCleanup(item.stop)
        self.m=measure.Measurement(self.fake,self.folder,ROOT,retained.BINDING,
            clock=lambda:self.fake.clock,sleep=lambda n:None)
    def exported(self):
        exported=admission.export_files(self.m.export)
        raw=b''.join(exported.values())
        for value in (SECRET,self.m.password,self.m.secret,'access_token','PRIVATE_KEY_TEST_ONLY'):
            self.assertNotIn(value.encode(),raw)
        return exported
    def test_full_health_only_main_and_cleanup_no_account_after_success(self):
        result=self.m.run()
        self.assertEqual(result['status'],'OBSERVATIONS_ONLY')
        self.assertEqual(result['health']['category'],'health_ok')
        self.assertEqual(result['http_auth_attempts'],1)
        self.assertEqual(result['explicit_psql_dispatches'],3)
        self.assertEqual(result['explicit_sql_reserved'],17)
        self.assertEqual(result['docker_work_calls'],26)
        self.assertEqual(result['docker_cleanup_calls'],20)
        self.assertFalse(result['account_action_confirmed'])
        self.assertFalse(result['account_users_sessions_absent'])
        self.assertFalse(result['READY']);self.assertIsNone(result['total_internal_sql'])
        self.assertTrue(result['containers_absent']);self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual([(r[0],r[1]) for r in self.transport.requests],[('GET','/health')])
        self.assertEqual(len(result['observations']),2);self.exported()
    def test_request_failure_full_run_closes_without_account_or_retry(self):
        self.transport=Transport(failure=ConnectionRefusedError(SECRET))
        result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE')
        self.assertEqual(result['health']['category'],'connection_refused')
        self.assertEqual(len(self.transport.requests),1)
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertFalse(result['account_action_confirmed']);self.exported()
    def test_response_error_close_failure_and_final_export_failure_keep_actual_primary(self):
        original=__import__('http.client',fromlist=['IncompleteRead']).IncompleteRead(SECRET.encode(),12)
        self.transport=Transport(failure=original,at='body',close_error=OSError(SECRET))
        save=self.m.save
        def fail_final(name,value):
            if name=='result.json':raise RuntimeError(SECRET)
            return save(name,value)
        self.m.save=fail_final
        with self.assertRaises(type(original)) as caught:self.m.run()
        self.assertIs(caught.exception,original)
        self.assertEqual(self.m.health['http_status'],200)
        self.assertEqual(self.m.health['secondary_close'],'unknown_client_error')
        self.assertEqual(self.m.errors[-1]['phase'],'final_export')
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
    def test_checkpoint_error_close_failure_and_final_export_preserve_checkpoint_primary(self):
        original=OSError(SECRET)
        self.transport=Transport(close_error=RuntimeError(SECRET))
        checkpoint=self.m.checkpoint
        def fail_health_checkpoint():
            if not self.m.closing and self.m.health['last_observed_stage']=='construct_entered':raise original
            return checkpoint()
        self.m.checkpoint=fail_health_checkpoint
        save=self.m.save
        def fail_final(name,value):
            if name=='result.json':raise RuntimeError(SECRET)
            return save(name,value)
        self.m.save=fail_final
        with self.assertRaises(OSError) as caught:self.m.run()
        self.assertIs(caught.exception,original)
        self.assertEqual(self.m.health['category'],'metadata_store_error')
        self.assertEqual(self.transport.requests,[])
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
    def test_known_health_code_is_in_terminal_export(self):
        self.transport=Transport(status=503,body=SECRET.encode())
        result=self.m.run()
        self.assertEqual(result['errors'][0]['guard_code'],'http_status_error')
        self.assertEqual(result['errors'][0]['error_class'],'HealthError')
        self.assertEqual(result['health']['http_status'],503);self.exported()
    def test_cleanup_error_secondary_to_health_failure(self):
        self.transport=Transport(failure=TimeoutError(SECRET))
        self.fake.fail=lambda c,when:c[0]=='stop' and when=='before'
        result=self.m.run()
        self.assertEqual(result['errors'][0]['phase'],'measurement')
        self.assertEqual(result['health']['category'],'timeout')
        self.assertTrue(any(e['phase'].startswith('stop_') for e in result['errors']))
        self.assertEqual(result['status'],'INCOMPLETE');self.exported()
    def test_unexpected_cleanup_and_final_export_cannot_mask_primary(self):
        original=ConnectionResetError(SECRET);self.transport=Transport(failure=original)
        def broken_cleanup():raise RuntimeError(SECRET)
        self.m.cleanup=broken_cleanup
        save=self.m.save
        def broken_save(name,value):
            if name=='result.json':raise OSError(SECRET)
            return save(name,value)
        self.m.save=broken_save
        with self.assertRaises(ConnectionResetError) as caught:self.m.run()
        self.assertIs(caught.exception,original)
        self.assertEqual([r['phase'] for r in self.m.errors],['measurement','cleanup_unexpected','final_export'])
    def test_tenth_pg_readiness_fits_35_no_uncertainty_refund(self):
        original=self.fake.command;polls=[]
        def command(args,**kw):
            if 'pg_isready' in args:
                polls.append(True)
                if len(polls)<10:
                    self.fake.calls.append({'args':args,**kw})
                    raise measure.GuardError('command_unconfirmed')
            return original(args,**kw)
        self.fake.command=command;result=self.m.run()
        self.assertEqual(len(polls),10)
        self.assertEqual(result['docker_work_calls'],35)
        self.assertEqual(sum(e['outcome_unknown'] for e in result['events']),9)
        self.assertEqual(result['docker_cleanup_calls'],20)
        self.assertEqual(result['status'],'OBSERVATIONS_ONLY')
    def test_lost_creation_reply_still_closes_partial_owned_resources(self):
        self.fake.fail=lambda c,when:c[0]=='create' and when=='after'
        result=self.m.run()
        self.assertEqual(result['status'],'INCOMPLETE')
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual(self.transport.requests,[])
        self.assertEqual(sum(e['phase']=='create_pg' for e in result['events']),1)
    def test_wrong_owned_labels_never_removed(self):
        def foreign(c,when):
            if c[0]=='start' and when=='after':
                self.fake.containers[c[-1]]['Config']['Labels']['fmz.nonce']='foreign'
                return True
            return False
        self.fake.fail=foreign;result=self.m.run()
        self.assertFalse(result['containers_absent'])
        self.assertTrue(self.fake.networks)
        self.assertFalse(any(e['phase']=='remove_pg' for e in result['events']))
    def test_account_routes_are_rejected_before_transport(self):
        with self.assertRaises(measure.GuardError):self.m.http('POST','/admin/users',{'password':SECRET},SECRET)
        self.assertEqual(self.transport.requests,[])
        self.assertEqual(self.m.http_calls,0)
    def test_retained_http_reproduces_masked_error_and_late_status(self):
        old=load_retained('retained_actual_measurement_source','measure.py')
        m=object.__new__(old.Measurement)
        m.http_calls=0;m.clock=lambda:0;m.normal_end=300;m.events=[];m.checkpoint=lambda:None
        primary=ConnectionResetError(SECRET);secondary=OSError('close_secret')
        self.transport=Transport(failure=primary,at='body',close_error=secondary)
        with self.assertRaises(OSError) as caught:m.http('GET','/health')
        self.assertIs(caught.exception,secondary)  # Actual historical bug, not its proven run cause.
        self.assertNotIn('status',m.events[0])  # Headers existed in this double.
    def test_originals_and_unmodified_methods_preserved(self):
        manifest=json.loads((OLD/'sources.json').read_bytes())
        for name,digest in manifest['files'].items():
            self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest,name)
        def functions(path):
            tree=ast.parse(path.read_bytes());cls=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='Measurement')
            return {n.name:n for n in cls.body if isinstance(n,ast.FunctionDef)}
        before=functions(OLD/'measure.py');after=functions(Path(measure.__file__))
        changed={'__init__','failure','checkpoint','http','main','run'}
        for name in set(before)-changed:self.assertEqual(ast.dump(before[name]),ast.dump(after[name]),name)
        old_body=before['main'].body;new_body=after['main'].body
        self.assertEqual([ast.dump(n) for n in old_body[:len(new_body)-1]],
                         [ast.dump(n) for n in new_body[:-1]])
        self.assertEqual(ast.dump(new_body[-1]),ast.dump(old_body[-1]))
    def test_default_and_old_owner_go_are_denied(self):
        with patch('admission.sys.platform','linux'):
            with self.assertRaises(RuntimeError):admission.identity({})
            env={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':plan.REPOSITORY,
                'GITHUB_REPOSITORY_ID':str(plan.REPOSITORY_ID),'GITHUB_REF':'refs/heads/main',
                'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ATTEMPT':'1',
                'OWNER_GO':'APPROVE_ONE_PRIVATE_MEASUREMENT_UNKNOWN_INTERNAL_COSTS'}
            with self.assertRaises(RuntimeError):admission.identity(env)
        self.assertEqual(plan.LIMITS['auth_http'],1);self.assertEqual(plan.LIMITS['account_creations'],0)
        self.assertEqual(plan.LIMITS['hosted_admission_cap'],2349)
        self.assertFalse((ROOT/'.github/workflows/phase6e-health-diagnostic.yml').exists())
        self.assertEqual(len(seal.manifest(ROOT)['files']),12)

class ActualMainTests(unittest.TestCase):
    def invoke_main(self, result=None, error=None):
        # Execute the real module/tail. Substitute ONLY its Measurement class at
        # class construction, never the source or __main__ branch being tested.
        path=Path(measure.__file__).resolve()
        original_build=builtins.__build_class__
        calls=[]
        class FakeMeasurement:
            def __init__(self, executor, folder, root, binding):
                calls.append(('construct',binding))
            def run(self):
                calls.append(('run',))
                if error is not None:raise error
                return result
        def build(function,name,*bases,**kwargs):
            if name=='Measurement' and Path(function.__code__.co_filename).resolve()==path:
                return FakeMeasurement
            return original_build(function,name,*bases,**kwargs)
        output=io.StringIO()
        with patch('builtins.__build_class__',side_effect=build), \
             patch('admission.execution_binding',return_value=retained.BINDING) as binding, \
             patch.dict(os.environ,{'MEASURE_WORK':os.environ['HEALTH_TEST_ROOT']}), \
             patch('socket.socket',side_effect=AssertionError('real_socket_forbidden')), \
             patch('subprocess.Popen',side_effect=AssertionError('real_process_forbidden')), \
             contextlib.redirect_stdout(output):
            with self.assertRaises(SystemExit) as caught:runpy.run_path(str(path),run_name='__main__')
        self.assertEqual(binding.call_count,1)
        self.assertEqual(calls,[('construct',retained.BINDING),('run',)])
        return caught.exception.code,output.getvalue()
    def test_actual_main_success_exits_zero(self):
        self.assertEqual(self.invoke_main({'status':'OBSERVATIONS_ONLY'}),(0,''))
    def test_actual_main_incomplete_exits_one(self):
        self.assertEqual(self.invoke_main({'status':'INCOMPLETE'}),(1,''))
    def test_actual_main_exception_is_closed_and_exits_one(self):
        code,output=self.invoke_main(error=RuntimeError(SECRET))
        self.assertEqual(code,1);self.assertNotIn(SECRET,output)
        self.assertEqual(json.loads(output),{'status':'INCOMPLETE','READY':False,'raw_error_omitted':True})

if __name__=='__main__':unittest.main()
