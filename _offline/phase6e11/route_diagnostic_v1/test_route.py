"""Pure tests of actual route dispatch, closed parsers and failure prefixes."""
import copy
import json
import os
import pathlib
import unittest
from unittest.mock import patch
import admission
import measure
import plan
import route_observation as route
import test_candidate as candidate
from test_health_request import Transport, SECRET

class RouteTests(unittest.TestCase):
    def setUp(self):candidate.CandidateTests.setUp(self)
    def exported(self):return candidate.CandidateTests.exported(self)

    def test_two_requests_and_complete_extra_register(self):
        value=self.m.run();self.assertEqual(value['status'],'OBSERVATIONS_ONLY')
        self.assertEqual(value['docker_work_calls'],37)
        self.assertEqual(self.fake.internal_calls,1)
        self.assertEqual(len(self.transport.requests),1)
        self.assertEqual(value['http_auth_attempts'],2)
        self.assertEqual([x['stage'] for x in value['route']['snapshots']],list(route.STAGES))
        self.assertTrue(value['route']['comparison_complete']);self.assertFalse(value['READY'])
        self.assertEqual(plan.command_register()['docker_work_route_extra_max'],11)
        self.assertEqual(sum(plan.command_register()['route_extra'].values()),11)
        self.assertEqual(plan.LIMITS['docker_work_calls'],35+11)
        self.assertEqual(plan.command_register()['docker_cli_total_max'],46+24)
        self.assertIsNone(plan.command_register()['internal_sql_total']);self.exported()

    def test_missing_effective_publication_skips_runner_but_internal_is_measured(self):
        self.fake.published=None
        value=self.m.run()
        self.assertEqual(self.transport.requests,[])
        self.assertEqual(self.fake.internal_calls,1)
        self.assertEqual(value['http_auth_attempts'],1)
        self.assertEqual(value['health']['category'],'not_started')
        self.assertEqual(value['errors'][0]['guard_code'],'route_mapping_unavailable')
        self.assertEqual(value['route']['internal']['category'],'health_ok')
        self.assertEqual(value['route']['snapshots'][0]['container']['published'],[])
        self.assertFalse(value['route']['comparison_complete']);self.exported()

    def test_mismatch_and_ipv6_host_publication_not_redirected(self):
        self.fake.published=[{'HostIp':'::1','HostPort':'59999'}]
        value=self.m.run()
        self.assertFalse(self.transport.requests);self.assertEqual(self.fake.internal_calls,1)
        self.assertFalse(value['route']['snapshots'][0]['container']['mapping_matches'])
        self.exported()

    def test_refused_runner_still_compares_internal_once(self):
        self.transport=Transport(failure=ConnectionRefusedError(SECRET))
        value=self.m.run()
        self.assertEqual(value['health']['category'],'connection_refused')
        self.assertEqual(value['route']['internal']['category'],'health_ok')
        self.assertEqual(self.fake.internal_calls,1);self.assertEqual(len(self.transport.requests),1)
        self.assertEqual(value['route']['cause'],'UNDETERMINED');self.exported()

    def test_internal_redirect_is_single_response_not_followed(self):
        self.fake.internal=b'HTTP/1.0 302 Found\r\nLocation: https://unapproved.invalid\r\nContent-Length: 0\r\n\r\n'
        value=self.m.run()
        self.assertEqual(value['route']['internal']['status'],302)
        self.assertEqual(value['route']['internal']['category'],'http_status_error')
        self.assertEqual(self.fake.internal_calls,1);self.exported()
        self.assertNotIn('wget',route.INTERNAL);self.assertNotIn('curl',route.INTERNAL)
        self.assertEqual(route.REQUEST.count(b'GET '),1)

    def test_internal_status_survives_truncated_body_in_actual_run(self):
        self.fake.internal=b'HTTP/1.0 200 OK\r\nContent-Length: 99\r\n\r\n{}'
        value=self.m.run();item=value['route']['internal']
        self.assertEqual(item['status'],200);self.assertEqual(item['body_bytes'],2)
        self.assertEqual(item['category'],'invalid_response');self.exported()

    def test_internal_status_store_failure_blocks_post_observer_but_cleans(self):
        original=os.replace
        def replace(src,dst):
            item=self.m.route['internal']
            if not self.m.closing and item and item['status']==200:raise OSError(SECRET)
            return original(src,dst)
        with patch('os.replace',side_effect=replace):value=self.m.run()
        self.assertTrue(self.m.evidence_failed);self.assertEqual(value['route']['internal']['status'],200)
        self.assertEqual(len(value['route']['snapshots']),3)
        self.assertTrue(value['containers_absent']);self.exported()

    def test_internal_body_never_exported(self):
        body=json.dumps({'version':'2.197.0','secret':SECRET}).encode()
        self.fake.internal=b'HTTP/1.0 200 OK\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body
        self.m.run();self.exported()

    def test_capability_missing_never_substitutes_or_sends_health(self):
        self.fake.capability=b'not an installed capability'
        value=self.m.run()
        self.assertEqual(self.transport.requests,[]);self.assertEqual(self.fake.internal_calls,0)
        self.assertEqual(value['http_auth_attempts'],0)
        self.assertEqual(value['status'],'INCOMPLETE')
        self.assertFalse(self.fake.containers);self.exported()

    def test_proc_without_listener_is_preserved_not_readiness_proof(self):
        self.fake.proc=b'P 1 1\nT 4 1\nT 6 1\n'
        value=self.m.run()
        self.assertEqual(value['route']['snapshots'][0]['proc']['listeners'],[])
        self.assertTrue(value['route']['non_atomic']);self.exported()

    def test_pid1_not_auth_does_not_invent_socket_ownership(self):
        self.fake.proc=b'P 1 0\nT 4 1\nS 4 00000000:270F\nT 6 1\n'
        value=self.m.run();p=value['route']['snapshots'][0]['proc']
        self.assertFalse(p['pid1_auth']);self.assertEqual(len(p['listeners']),1);self.exported()

    def test_stopped_container_empty_ip_preserves_state_and_no_internal_health(self):
        original=self.fake.command
        def command(args,**kw):
            if args[0]=='docker' and args[3]=='version':
                for obj in self.fake.containers.values():
                    if obj['Name'].startswith('/fmz-auth-'):obj['State']={'Running':False,'Pid':0}
            return original(args,**kw)
        self.fake.command=command;value=self.m.run()
        snap=value['route']['snapshots'][0]
        self.assertFalse(snap['container']['running']);self.assertIsNone(snap['container']['container_ipv4'])
        self.assertIsNone(snap['proc']);self.assertFalse(self.transport.requests)
        self.assertEqual(self.fake.internal_calls,0);self.exported()

    def test_checkpoint_failure_latches_and_blocks_all_next_work_not_cleanup(self):
        original=os.replace;fail_at=[]
        def replace(src,dst):
            snaps=self.m.route['snapshots']
            if not self.m.closing and snaps and snaps[-1]['container'] is not None:
                fail_at.append(len(self.fake.calls));raise OSError(SECRET)
            return original(src,dst)
        with patch('os.replace',side_effect=replace):value=self.m.run()
        self.assertTrue(self.m.evidence_failed);self.assertTrue(value['containers_absent'])
        self.assertEqual(self.fake.internal_calls,0);self.assertEqual(self.transport.requests,[])
        events=value['events'];first=next(i for i,e in enumerate(events) if e['phase']=='route_inspect')
        self.assertTrue(all(e.get('closing') for e in events[first+1:]))
        self.exported()

    def test_encoding_or_checkpoint_guard_failure_does_not_prevent_cleanup(self):
        original=self.m._checkpoint
        def checkpoint():
            if self.m.route['snapshots']:raise measure.GuardError('receipt_size')
            return original()
        self.m._checkpoint=checkpoint
        value=self.m.run()
        self.assertTrue(self.m.evidence_failed);self.assertTrue(value['containers_absent'])
        self.assertFalse(self.fake.containers);self.assertFalse(self.fake.networks)
        self.assertEqual(value['http_auth_attempts'],0)
        self.assertTrue(any(x['phase']=='cleanup_checkpoint' for x in value['errors']))
        self.exported()

    def test_primary_refusal_survives_last_snapshot_and_terminal_store_failure(self):
        primary=ConnectionRefusedError(SECRET);self.transport=Transport(failure=primary)
        original=os.replace
        def replace(src,dst):
            if not self.m.closing and len(self.m.route['snapshots'])==4:raise OSError(SECRET)
            return original(src,dst)
        saved=self.m.save
        def save(name,value):
            if name=='result.json':raise ValueError(SECRET)
            return saved(name,value)
        self.m.save=save
        with patch('os.replace',side_effect=replace):
            with self.assertRaises(ConnectionRefusedError) as caught:self.m.run()
        self.assertIs(caught.exception,primary)
        self.assertTrue(self.m.evidence_failed);self.assertFalse(self.fake.containers)
        self.assertIn('route_final_checkpoint',[x['phase'] for x in self.m.errors])

    def test_uncertain_internal_exec_stays_charged_and_never_retried(self):
        original=self.fake.command
        def command(args,**kw):
            if args[-1]==route.INTERNAL:raise measure.GuardError('command_unconfirmed')
            return original(args,**kw)
        self.fake.command=command;value=self.m.run()
        self.assertEqual(value['http_auth_attempts'],2)
        rows=[e for e in value['events'] if e['phase']=='route_internal']
        self.assertEqual(len(rows),1);self.assertTrue(rows[0]['outcome_unknown'])
        self.assertEqual(value['route']['internal']['category'],'unconfirmed');self.exported()

    def test_raw_inspect_and_proc_fields_cannot_escape_export(self):
        value=self.m.run();value['route']['snapshots'][0]['container']['environment']=SECRET
        with self.assertRaises(RuntimeError):admission.validate_metadata('result.json',value)

    def test_network_resources_and_readiness_stay_same(self):
        self.m.run()
        calls=[c['args'] for c in self.fake.calls]
        create=[c for c in calls if c[0]=='docker' and c[3]=='create']
        self.assertEqual(len(create),3)
        self.assertTrue(all('--cap-drop=ALL' in c and '--read-only' in c for c in create))
        self.assertTrue(all('--restart=no' in c and '--log-driver=none' in c for c in create))
        self.assertTrue(any(c[3:5]==['network','create'] and '--internal' in c for c in calls if c[0]=='docker'))
        self.assertEqual(plan.LIMITS['pg_ready_polls'],10);self.assertEqual(plan.LIMITS['auth_passive_polls'],40)
        self.assertEqual(plan.LIMITS['normal_seconds'],300);self.assertEqual(plan.LIMITS['cleanup_seconds'],120)

class ParserTests(unittest.TestCase):
    def test_status_survives_malformed_header_body_and_duplicate_length(self):
        for raw,status in ((b'HTTP/1.0 500 Error\r\nmalformed\r\n\r\nsecret',500),
             (b'HTTP/1.0 200 OK\r\nContent-Length: 99\r\n\r\n{}',200),
             (b'HTTP/1.0 200 OK\r\nContent-Length: 2\r\nContent-Length: 2\r\n\r\n{}',200)):
            record={};saved=[]
            with self.assertRaises(route.RouteError):route.internal_response(raw,record,lambda:saved.append(record.copy()))
            self.assertEqual(record['status'],status);self.assertEqual(saved[0]['status'],status)
            self.assertNotIn('secret',json.dumps(saved));self.assertNotIn('body',record)
    def test_proc_ipv4_ipv6_word_order(self):
        obj=route.proc(b'P 1 1\nT 4 1\nS 4 0100007F:270F\nT 6 1\nS 6 00000000000000000000000001000000:270F\n')
        self.assertEqual([x['address'] for x in obj['listeners']],['127.0.0.1','::1'])
        self.assertEqual([x['family'] for x in obj['listeners']],[4,6])
    def test_unavailable_proc_not_zero_listeners_proof(self):
        obj=route.proc(b'P 0 0\nT 4 0\nT 6 0\n')
        self.assertFalse(obj['tcp4_readable']);self.assertFalse(obj['tcp6_readable'])
    def test_proc_rejects_unbounded_wrong_port_and_raw_string(self):
        for raw in (b'P 1 1\nT 4 1\nS 4 00000000:1111\nT 6 1\n',SECRET.encode(),
                    b'P 1 1\nT 4 1\n'+b'S 4 00000000:270F\n'*33+b'T 6 1\n'):
            with self.assertRaises((ValueError,RuntimeError)):route.proc(raw)
    def test_internal_truncated_or_chunked_not_success(self):
        for raw in (b'HTTP/1.0 200 OK\r\nContent-Length: 999\r\n\r\n{}',
                    b'HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n',b'x'*65537):
            with self.assertRaises(route.RouteError):route.internal_response(raw)
    def test_stopped_missing_network_and_null_ip(self):
        value={'id':'a'*64,'image':'sha256:'+'b'*64,'running':False,'state':'exited',
               'exit_code':1,'oom':False,'pid':0,'restart_count':0,'configured':None,'published':None,'network':None}
        parsed=route.inspect(plan.encode(value),{'id':'a'*64,'image_id':'sha256:'+'b'*64},'c'*64)
        self.assertIsNone(parsed['container_ipv4']);self.assertIsNone(parsed['owned_network_id'])
        value['running']=True
        with self.assertRaises(route.RouteError):route.inspect(plan.encode(value),{'id':'a'*64,'image_id':'sha256:'+'b'*64},'c'*64)
    def test_selective_inspect_never_reads_env_error_or_command(self):
        text=route.inspect_format('fmz-measure-'+'a'*32)
        for field in ('.Config.Env','.State.Error','.Args','.Config.Cmd'):self.assertNotIn(field,text)
        self.assertIn('.NetworkSettings.Ports',text);self.assertIn('.HostConfig.PortBindings',text)
    def test_fixed_capability_no_network_or_installer(self):
        self.assertNotIn('http://',route.CAPABILITY)
        for word in ('apk add','apt-get','wget','curl','docker run'):self.assertNotIn(word,route.CAPABILITY)
        self.assertIn('env -i',route.INTERNAL)
        self.assertEqual(route.INTERNAL.count(' nc '),1)
        self.assertIn('127.0.0.1 9999',route.INTERNAL)

class BindingTests(unittest.TestCase):
    def env(self):
        return {'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':plan.REPOSITORY,
          'GITHUB_REPOSITORY_ID':str(plan.REPOSITORY_ID),'GITHUB_REF':'refs/heads/main',
          'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_RUN_ATTEMPT':'1','OWNER_GO':plan.GO,
          'GITHUB_ACTOR':'Yourizorge','GITHUB_TRIGGERING_ACTOR':'Yourizorge','GITHUB_RUN_ID':'123',
          'SOURCE_COMMIT':'a'*40,'GITHUB_SHA':'b'*40,'GITHUB_WORKFLOW_SHA':'b'*40,
          'SOURCE_MANIFEST_SHA256':'c'*64,'WORKFLOW_SHA256':'d'*64}
    def test_exact_identity_and_no_rerun_or_actor_default(self):
        with patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'):
            self.assertEqual(admission.identity(self.env())['actor'],'Yourizorge')
            for key,bad in (('GITHUB_REPOSITORY',plan.SOURCE_REPOSITORY),('GITHUB_REPOSITORY_ID','1'),
               ('GITHUB_ACTOR','other'),('GITHUB_TRIGGERING_ACTOR',''),('GITHUB_RUN_ATTEMPT','2'),
               ('GITHUB_EVENT_NAME','push'),('GITHUB_REF','refs/heads/proof'),('SOURCE_COMMIT','notasha'),
               ('GITHUB_WORKFLOW_SHA','a'*40),('OWNER_GO','APPROVE_ONE_PRIVATE_HEALTH_DIAGNOSTIC_UNKNOWN_INTERNAL_COSTS')):
                env=self.env();env[key]=bad
                with self.subTest(key=key),self.assertRaises(RuntimeError):admission.identity(env)
    def test_wrong_manifest_rejected_before_public_read(self):
        class File:
            def read_bytes(self):return b'{}'
        class Folder:
            def __truediv__(self,key):return File()
        class NoHTTP:
            def get(self,*a,**kw):raise AssertionError('no_transport_expected')
        with patch('admission.HERE',Folder()),self.assertRaisesRegex(RuntimeError,'manifest_sha'):
            admission.sources(candidate.ROOT,self.env(),NoHTTP())
    def test_source_and_workflow_exact_bytes_guard_with_actual_copy(self):
        import seal
        output=pathlib.Path(os.environ['HEALTH_TEST_ROOT'])/('source-'+__import__('uuid').uuid4().hex)
        if os.name=='nt':output=pathlib.Path('\\\\?\\'+str(output.resolve()))
        output.mkdir()
        manifest=seal.manifest(candidate.ROOT)
        for name in manifest['files']:
            target=output/name;target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes((candidate.ROOT/name).read_bytes())
        local=output/'_offline/phase6e11/route_diagnostic_v1'
        raw=plan.encode(manifest);(local/'sources.json').write_bytes(raw)
        workflow=output/'.github/workflows/phase6e-route-diagnostic.yml';workflow.parent.mkdir(parents=True)
        workflow.write_bytes((local/'workflow.candidate.yml').read_bytes())
        env=self.env();env['SOURCE_MANIFEST_SHA256']=plan.sha(raw);env['WORKFLOW_SHA256']=plan.sha(workflow.read_bytes())
        class Public:
            def __init__(self):self.urls=[];self.corrupt=False
            def get(self,url):
                self.urls.append(url)
                name=url.split('/'+env['SOURCE_COMMIT']+'/',1)[1]
                return b'wrong' if self.corrupt else (output/name).read_bytes()
        http=Public()
        with patch('admission.HERE',local):
            self.assertEqual(len(admission.sources(output,env,http)['files']),14)
            self.assertEqual(len(http.urls),14)
            http.corrupt=True
            with self.assertRaisesRegex(RuntimeError,'public_exact_source'):admission.sources(output,env,http)
            workflow.write_bytes(b'changed')
            with self.assertRaisesRegex(RuntimeError,'workflow_bytes'):admission.sources(output,env)
            (local/'plan.py').write_bytes(b'changed')
            with self.assertRaisesRegex(RuntimeError,'source_changed'):admission.sources(output,env)

if __name__=='__main__':unittest.main()

