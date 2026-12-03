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
        manifest=seal.manifest(ROOT);self.assertEqual(len(manifest['files']),19)
        here=Path(admission.__file__).parent
        env=self.environment();env['SOURCE_MANIFEST_SHA256']=plan.sha(plan.encode(manifest))
        workflow=(here/'workflow.candidate.yml').read_bytes();env['WORKFLOW_SHA256']=plan.sha(workflow)
        read=Path.read_bytes
        def reads(p):
            if p==here/'sources.json':return plan.encode(manifest)
            if p==ROOT/'.github/workflows/phase6e-four-role-probe.yml':return workflow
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
        self.assertEqual(plan.LIMITS['auth_http'],21);self.assertEqual(plan.LIMITS['docker_work_calls'],128)
        self.assertEqual(plan.LIMITS['hosted_admission_cap'],2349)
        self.assertIsNone(plan.register()['full_internal_sql_bound'])

if __name__=='__main__':unittest.main()
