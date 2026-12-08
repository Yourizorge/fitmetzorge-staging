"""Retained admission/private-readback regressions against the new candidate.
Pure HTTP/archive doubles, not private artifact or execution evidence.
"""
import ast,contextlib,copy,datetime,hashlib,io,json,os
from pathlib import Path
import unittest,zipfile
from unittest.mock import patch
import admission,closed_readback as closed,plan,seal
ROOT=Path(__file__).resolve().parents[3]
BINDING={'source_commit':'a'*40,'private_commit':'b'*40,'run_id':'123',
         'workflow_sha256':'c'*64,'manifest_sha256':'d'*64,'repository_id':plan.REPOSITORY_ID,'actor':'Yourizorge'}
SECRET='SYNTHETIC_PRIVATE_SENTINEL'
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
            with identity,patch('admission.reserve_phase'),patch('admission.sources',side_effect=OSError(SECRET)),contextlib.redirect_stdout(output),\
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
        manifest=seal.manifest(ROOT);self.assertEqual(len(manifest['files']),20)
        here=Path(admission.__file__).parent
        env=self.environment();env['SOURCE_MANIFEST_SHA256']=plan.sha(plan.encode(manifest))
        workflow=(here/'workflow.candidate.yml').read_bytes();env['WORKFLOW_SHA256']=plan.sha(workflow)
        read=Path.read_bytes
        def reads(p):
            if p==here/'sources.json':return plan.encode(manifest)
            if p==ROOT/'.github/workflows/phase6e-four-role-readback.yml':return workflow
            return read(p)
        with patch.object(Path,'read_bytes',reads):
            self.assertEqual(admission.sources(ROOT,env),manifest)
            env['SOURCE_MANIFEST_SHA256']='0'*64
            with self.assertRaises(RuntimeError):admission.sources(ROOT,env)
    def test_used_intent_blocks_before_any_write(self):
        class Http:
            calls=[]
            def __init__(self,cap):pass
            def api(self,path,token):
                return {'private':True,'id':plan.REPOSITORY_ID,'owner':{'login':'Yourizorge'}} if not path else {
                    'total_count':1,'artifacts':[{'name':admission.intent_name()}]}
        with patch.dict(os.environ,{**self.environment(),'GH_TOKEN':'SYNTHETIC'}),patch('admission.sys.platform','linux'),patch('platform.machine',return_value='x86_64'),\
            patch('admission.sources'),patch('admission.reserve_phase'),patch('admission.HTTP',Http),patch.object(Path,'open',side_effect=AssertionError('no_write')) as op:
            with self.assertRaisesRegex(RuntimeError,'attempt_already_consumed'):admission.preflight(ROOT)
            op.assert_not_called()
    def test_workflow_explicit_private_single_attempt_and_limits(self):
        raw=(Path(__file__).parent/'workflow.candidate.yml').read_text()
        for token in ('contents: read\n  actions: read','github.run_attempt == 1',
                'github.actor == \'Yourizorge\'','github.triggering_actor == \'Yourizorge\'',
                'timeout --signal=TERM --kill-after=125s 300s',plan.GO):self.assertIn(token,raw)
        self.assertNotIn('push:',raw);self.assertNotIn('workflow_call:',raw)
        self.assertEqual(raw.count('retention-days: 90'),3)
        self.assertEqual(plan.LIMITS['auth_http'],21);self.assertEqual(plan.LIMITS['docker_work_calls'],128)
        self.assertEqual(plan.LIMITS['hosted_admission_cap'],2349)
        self.assertIsNone(plan.register()['full_internal_sql_bound'])

class V2Intent(unittest.TestCase):
    def setUp(self):
        import uuid
        self.original_http=admission.HTTP;self.original_sources=admission.sources
        self.temp=Path(os.environ['FOUR_ROLE_TEST_ROOT'])/('intent-'+uuid.uuid4().hex)
        self.temp.mkdir(parents=True)
        self.intent=self.temp/'intent'/'intent.json'
        self.intent.parent.mkdir()
        self.intent.write_bytes(plan.encode({'binding':BINDING}))
        self.env=patch.dict(os.environ,{'RUNNER_TEMP':str(self.temp),
            'GITHUB_SHA':'b'*40,'GITHUB_RUN_ID':'123','GH_TOKEN':'SYNTHETIC_TOKEN','ARTIFACT_ID':'123'})
        self.env.start();self.addCleanup(self.env.stop)
        self.identity=patch('admission.identity',return_value=BINDING)
        self.identity.start();self.addCleanup(self.identity.stop)
        self.sources=patch('admission.sources',return_value={})
        self.sources.start();self.addCleanup(self.sources.stop)
        p=patch('admission.intent_path',return_value=self.intent)
        p.start();self.addCleanup(p.stop)
        self.wire=Readback()
        self.wire.expected={'intent.json':self.intent.read_bytes()}
        self.wire.makezip()
        now=datetime.datetime.now(datetime.timezone.utc)
        self.wire.meta={'name':admission.intent_name(),'expired':False,
            'workflow_run':{'id':123,'head_sha':'b'*40},
            'created_at':now.isoformat(),'expires_at':(now+datetime.timedelta(days=90)).isoformat(),
            'digest':'sha256:'+plan.sha(self.wire.raw)}
        self.wire.calls=[];self.wire.fail_phase=None;self.wire.anon=None
        p=patch('admission.HTTP',return_value=self.wire)
        p.start();self.addCleanup(p.stop)

    def test_real_adapter_real_closed_reader_original_once_four_gets(self):
        result=admission.read_intent(ROOT)
        self.assertEqual(len(self.wire.calls),4)
        self.assertEqual(result['binding'],BINDING)
        self.assertEqual(result['intent_sha256'],plan.sha(self.intent.read_bytes()))
        self.assertTrue(result['native_hash_verified'])
        self.assertEqual(admission.execution_binding(ROOT),BINDING)
        original=(self.intent.parent/'readback.json').read_bytes()
        with contextlib.redirect_stdout(io.StringIO()),self.assertRaises(FileExistsError):
            admission.read_intent(ROOT)
        self.assertEqual(len(self.wire.calls),4)
        self.assertEqual((self.intent.parent/'readback.json').read_bytes(),original)

    def test_actual_nested_reader_phase_and_class_are_shared(self):
        self.wire.meta['digest']='sha256:'+'0'*64
        output=io.StringIO()
        with contextlib.redirect_stdout(output),self.assertRaises(closed.ReadbackError) as raised:
            admission.read_intent(ROOT)
        self.assertEqual(raised.exception.code,'native_digest')
        receipt=json.loads(admission.failure_path().read_bytes())
        self.assertEqual(receipt['last_observed_phase'],'nativehash')
        self.assertEqual(receipt['code'],'native_digest')
        self.assertFalse((self.intent.parent/'readback.json').exists())
        self.assertEqual(len(self.wire.calls),3)
        admission.check_failure(ROOT)
        self.assertNotIn('SYNTHETIC_TOKEN',output.getvalue())

    def test_no_proof_no_measurement_admission(self):
        with self.assertRaises(FileNotFoundError):admission.execution_binding(ROOT)

    def test_identity_source_and_receipt_failures_original_retained(self):
        error=OSError(SECRET)
        for stage in ('identity','source'):
            with self.subTest(stage=stage):
                target='admission.'+('identity' if stage=='identity' else 'sources')
                output=io.StringIO()
                with patch(target,side_effect=error),patch('admission.store_failure',side_effect=OSError('WRITE_SECRET')),contextlib.redirect_stdout(output),self.assertRaises(OSError) as caught:
                    admission.read_intent(ROOT)
                self.assertIs(caught.exception,error)
                receipt=json.loads(output.getvalue())
                self.assertEqual(receipt['last_observed_phase'],stage)
                self.assertTrue(receipt['secondary_receipt_write'])
                self.assertNotIn(SECRET,output.getvalue())
                self.assertNotIn('WRITE_SECRET',output.getvalue())
        self.assertEqual(self.wire.calls,[])

    def test_adapter_pin_denial_before_dependency_execution(self):
        read=Path.read_bytes
        def reads(p):
            if p==ROOT/admission.ADAPTER:return b"raise AssertionError('MUST_NOT_EXECUTE')"
            return read(p)
        with patch.object(Path,'read_bytes',reads),contextlib.redirect_stdout(io.StringIO()),self.assertRaises(closed.ReadbackError):
            admission.read_intent(ROOT)
        receipt=json.loads(admission.failure_path().read_bytes())
        self.assertEqual(receipt['last_observed_phase'],'source')
        self.assertEqual(self.wire.calls,[])

    def test_failure_file_create_only_schema_and_no_extra_payload(self):
        receipt={'format':'account-probe-closed-readback-v1','status':'NO_GO',
            'last_observed_phase':'identity','code':'unexpected',
            'secondary_receipt_write':False,'READY':False}
        admission.store_failure(receipt)
        raw=admission.failure_path().read_bytes()
        with self.assertRaises(FileExistsError):admission.store_failure(receipt)
        self.assertEqual(admission.failure_path().read_bytes(),raw)
        for key,value in [('extra',SECRET),('READY',True),('code',SECRET)]:
            bad={**receipt,key:value}
            with self.assertRaises(RuntimeError):admission.failure_receipt(bad)

    def test_preflight_actual_closed_phase_and_no_measurement(self):
        # Actual caller, denied identity: no HTTP class constructed or proof.
        error=RuntimeError(SECRET)
        with patch('admission.identity',side_effect=error),patch('admission.HTTP',side_effect=AssertionError('NO_HTTP')),contextlib.redirect_stdout(io.StringIO()),self.assertRaises(RuntimeError) as caught:
            admission.captured_preflight(ROOT)
        self.assertIs(caught.exception,error)
        receipt=json.loads(admission.failure_path().read_bytes())
        self.assertEqual(receipt['last_observed_phase'],'identity')
        self.assertFalse((self.intent.parent/'readback.json').exists())

    def test_source_inventory_and_semantics_preserved(self):
        old=ROOT/'_offline/phase6e11/four_role_probe_v1'
        here=Path(admission.__file__).parent
        for name in ('measure.py','four_roles.py','account_transport.py','owned_route.py',
                     'role_schema.py','closed_readback.py','test_probe.py','test_support.py'):
            self.assertEqual((here/name).read_bytes(),(old/name).read_bytes(),name)
        before=(old/'plan.py').read_text()
        after=(here/'plan.py').read_text()
        self.assertEqual(before.replace('phase6e11-four-role-probe-20261203',plan.ATTEMPT)
            .replace('APPROVE_ONE_PRIVATE_FOUR_ROLE_PROBE_UNKNOWN_INTERNAL_COSTS',plan.GO).rstrip(),
            after.split('# Offline operator proposal')[0].rstrip())
        inventory=seal.manifest(ROOT)['files']
        self.assertEqual(len(inventory),20)
        self.assertEqual(inventory[admission.ADAPTER],admission.ADAPTER_SHA)
        # One repo +20 raw source +one unused-inventory; two four-GET readers.
        self.assertEqual(1+len(inventory)+1+4+4,30)

    def test_workflow_failure_and_measurement_exports_exclusive(self):
        workflow=(Path(admission.__file__).parent/'workflow.candidate.yml').read_text()
        self.assertIn("steps.preflight.outcome == 'failure' || steps.intent.outcome == 'failure' || steps.read_intent.outcome == 'failure'",workflow)
        self.assertIn("if: success() && steps.read_intent.outcome == 'success'",workflow)
        self.assertIn("steps.admission_failure.outcome == 'success'",workflow)
        self.assertIn("steps.export.outcome == 'success'",workflow)
        self.assertNotIn('continue-on-error',workflow)
        self.assertEqual(workflow.count('uses: actions/upload-artifact@'),3)
        self.assertIn('timeout-minutes: 15',workflow)
        # Enumerate reachable paths; measurement requires all initial steps succeeded.
        import itertools
        for pre,intent,read in itertools.product((True,False),repeat=3):
            reachable_read=pre and intent
            failed_admission=not pre or (pre and not intent) or (reachable_read and not read)
            measurement=pre and intent and read
            self.assertFalse(failed_admission and measurement)
            self.assertLessEqual(int(pre)+int(failed_admission)+int(measurement),2)


    def test_native_upload_failure_is_observed_not_reconstructed(self):
        with patch.dict(os.environ,PREFLIGHT_OUTCOME='success',
                        INTENT_UPLOAD_OUTCOME='failure',READ_INTENT_OUTCOME='skipped'):
            admission.check_failure(ROOT)
        value=json.loads(admission.failure_path().read_bytes())
        self.assertEqual(value,{'format':'four-role-native-step-failure-v2',
            'stage':'intent_upload','outcome':'failure',
            'original_producer_receipt_available':False,'READY':False})
        self.assertEqual(self.wire.calls,[])
        self.assertFalse((self.intent.parent/'readback.json').exists())

    def test_missing_original_not_reconstructed_as_success(self):
        with patch.dict(os.environ,PREFLIGHT_OUTCOME='success',
                        INTENT_UPLOAD_OUTCOME='success',READ_INTENT_OUTCOME='success'):
            with self.assertRaises(RuntimeError):admission.check_failure(ROOT)
        self.assertFalse(admission.failure_path().exists())

    def test_unknown_transport_consumes_invocation_and_keeps_primary(self):
        error=OSError(SECRET)
        with patch.object(self.wire,'api',side_effect=error) as api,contextlib.redirect_stdout(io.StringIO()):
            with self.assertRaises(OSError) as caught:admission.read_intent(ROOT)
            self.assertIs(caught.exception,error)
            with self.assertRaises(FileExistsError):admission.read_intent(ROOT)
        self.assertEqual(api.call_count,1)
        self.assertFalse((self.intent.parent/'readback.json').exists())

    def test_cli_broken_stdout_no_chained_raw_exception(self):
        import runpy,sys
        with patch.object(sys,'argv',[admission.__file__,'preflight']),\
             patch.dict(os.environ,{'GITHUB_ACTIONS':'false'}),\
             patch('builtins.print',side_effect=OSError('PRIVATE_STDOUT_FAILURE')),\
             patch('urllib.request.build_opener',side_effect=AssertionError('NO_NETWORK')),\
             self.assertRaises(SystemExit) as caught:
            runpy.run_path(admission.__file__,run_name='__main__')
        self.assertEqual(caught.exception.code,1)
        value=json.loads(admission.failure_path().read_bytes())
        self.assertEqual(value['last_observed_phase'],'identity')

    def test_actual_http_instances_and_reservations_bound_three_phases(self):
        # The real HTTP class counts before calling a transport double.
        real=self.original_http
        class Reply:
            status=200
            def __enter__(self):return self
            def __exit__(self,*args):return False
            def read(self,limit):return b'{}'
        calls=[]
        class Opener:
            def open(self,request,timeout):calls.append((request.full_url,timeout));return Reply()
        with patch('urllib.request.build_opener',return_value=Opener()):
            for phase,cap in (('preflight',22),('read-intent',4),('read-export',4)):
                admission.reserve_phase(phase,BINDING)
                http=real(cap=cap)
                for _ in range(cap):http.get('https://api.github.com/synthetic')
                with self.assertRaises(RuntimeError):http.get('https://api.github.com/synthetic')
                with self.assertRaises(FileExistsError):admission.reserve_phase(phase,BINDING)
        self.assertEqual(len(calls),30)
        self.assertTrue(all(timeout==15 for _,timeout in calls))

    def test_preflight_actual_twenty_sources_twenty_two_gets(self):
        manifest=seal.manifest(ROOT)
        here=Path(admission.__file__).parent
        workflow=(here/'workflow.candidate.yml').read_bytes()
        read=Path.read_bytes
        def reads(p):
            if p==here/'sources.json':return plan.encode(manifest)
            if p==ROOT/'.github/workflows/phase6e-four-role-readback.yml':return workflow
            return read(p)
        calls=[]
        class Reply:
            status=200
            def __init__(self,raw):self.raw=raw
            def __enter__(self):return self
            def __exit__(self,*args):return False
            def read(self,limit):return self.raw
        class Opener:
            def open(self,request,timeout):
                url=request.full_url;calls.append(url)
                if url.endswith('/'+plan.REPOSITORY):
                    return Reply(plan.encode({'private':True,'id':plan.REPOSITORY_ID,'owner':{'login':'Yourizorge'}}))
                if url.endswith('/actions/artifacts?per_page=100'):
                    return Reply(plan.encode({'total_count':0,'artifacts':[]}))
                prefix='https://raw.githubusercontent.com/'+plan.SOURCE_REPOSITORY+'/'+'a'*40+'/'
                require_url=url.startswith(prefix)
                if not require_url:raise AssertionError('UNEXPECTED_TEST_URL')
                name=url[len(prefix):]
                if name not in manifest['files']:raise AssertionError('UNBOUND_TEST_SOURCE')
                return Reply(read(ROOT/name))
        # Use the actual source verifier and HTTP; only OS/network boundaries are doubled.
        with patch.dict(os.environ,SOURCE_COMMIT='a'*40,
                SOURCE_MANIFEST_SHA256=plan.sha(plan.encode(manifest)),
                WORKFLOW_SHA256=plan.sha(workflow)),\
             patch('admission.sources',self.original_sources),\
             patch('admission.HTTP',self.original_http),\
             patch.object(Path,'read_bytes',reads),\
             patch('urllib.request.build_opener',return_value=Opener()):
            # setUp's intent file is solely a readback fixture; preflight uses a fresh directory.
            with patch('admission.intent_path',return_value=self.temp/'fresh'/'intent.json'):
                admission.captured_preflight(ROOT)
                with contextlib.redirect_stdout(io.StringIO()),self.assertRaises(FileExistsError):
                    admission.captured_preflight(ROOT)
        self.assertEqual(len(calls),22)
        self.assertEqual(sum('raw.githubusercontent.com/' in u for u in calls),20)

    def test_operator_formula_reserves_closeout_at_every_preterminal_prefix(self):
        value=plan.operator_proposal_register();caps=value['phase_caps']
        self.assertEqual(value['source_files'],len(seal.manifest(ROOT)['files']))
        self.assertEqual(value['installation_files'],22)
        self.assertEqual(caps,{'preflight':18,'install':30,'dispatch_guard':15,
                              'dispatch':1,'poll':20,'close':15,'readback':10})
        self.assertEqual(value['total'],109);self.assertEqual(value['get_max'],104)
        self.assertEqual(value['runner_explicit_gets'],30)
        self.assertEqual(value['artifact_zip_bytes_max'],2097152)
        self.assertEqual(value['measurement_export_bytes_max'],1048576)
        self.assertEqual(value['measurement_members_max'],8)
        self.assertFalse(value['operator_implementation_verified'])
        self.assertFalse(value['execution_authorized'])
        spent=0
        for phase in ('preflight','install','dispatch_guard','dispatch','poll'):
            for uncertain_consumed in range(caps[phase]+1):
                # Unknown calls remain charged; all close/readback slots still fit.
                self.assertGreaterEqual(value['total']-spent-uncertain_consumed,25)
            spent+=caps[phase]
        self.assertEqual(value['total']-spent,25)
        self.assertEqual(value['disable_put_max'],1)
        self.assertEqual(value['disable_verify_get_max'],3)

    def test_export_readback_reserved_before_http_and_never_repeated(self):
        expected={'intent.json':self.intent.read_bytes(),
                  'result.json':plan.encode({'binding':BINDING})}
        self.wire.expected=expected;self.wire.makezip()
        self.wire.meta['name']=plan.ATTEMPT+'-metadata'
        self.wire.meta['digest']='sha256:'+plan.sha(self.wire.raw)
        with patch.dict(os.environ,MEASURE_WORK=str(self.temp)),\
             patch('admission.export_files',return_value=expected),contextlib.redirect_stdout(io.StringIO()):
            admission._read_export(ROOT)
            with self.assertRaises(FileExistsError):admission._read_export(ROOT)
        self.assertEqual(len(self.wire.calls),4)
        value=json.loads((self.temp/'fmz-private-export-readback.json').read_bytes())
        self.assertTrue(value['original_members_equal'])
        self.assertEqual(value['binding'],BINDING)

    def test_machine_register_exact_paths_methods_and_original_export_limits(self):
        value=closed.strict_json((Path(admission.__file__).parent/'operator_register.json').read_bytes())
        for key,expected in plan.operator_proposal_register().items():
            self.assertEqual(value[key],expected,key)
        expected=set(seal.manifest(ROOT)['files'])|{
            '_offline/phase6e11/four_role_readback_candidate_v2/sources.json',
            '.github/workflows/phase6e-four-role-readback.yml'}
        self.assertEqual(set(value['installation_paths']),expected)
        self.assertEqual(len(value['installation_paths']),22)
        for phase,methods in value['phase_methods'].items():
            self.assertEqual(sum(methods.values()),value['phase_caps'][phase])
        self.assertEqual(sum(x.get('GET',0) for x in value['phase_methods'].values()),104)
        self.assertEqual(value['phase_methods']['close'],{'GET':14,'PUT':1})
        self.assertEqual(value['phase_methods']['readback'],{'GET':10})
        self.assertEqual(value['measurement_member_bytes_max'],131072)
        self.assertEqual(value['measurement_export_bytes_max'],1048576)
        self.assertEqual(value['artifact_zip_bytes_max'],2097152)
        self.assertFalse(value['operator_implementation_verified'])

if __name__=='__main__':unittest.main()
