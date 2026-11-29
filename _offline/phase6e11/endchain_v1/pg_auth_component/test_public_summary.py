"""Public export boundary: no raw input fields become public report content."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from . import public_summary as m, inventory

ENV={'GITHUB_SHA':'a'*40,'GITHUB_RUN_ID':'123','CANDIDATE_SHA256':'c'*64,'GITHUB_RUN_ATTEMPT':'1'}
RESULT={'commit':'a'*40,'run_id':'123','candidate_sha256':'c'*64,'status':'NO_GO',
        'full_chain_admission':False,'hosted_admitted':False}


class ExportTests(unittest.TestCase):
    def export(self, value):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            (root/'result.json').write_bytes(value if isinstance(value,bytes) else json.dumps(value).encode())
            (root/'private-auth.txt').write_text('PRIVATE_REVIEW_SENTINEL')
            return m.report(root,ENV)

    def test_closed_schema_drops_all_extra_raw_fields(self):
        value=self.export({**RESULT,'error_class':'PRIVATE_REVIEW_SENTINEL',
            'frames':['PRIVATE_REVIEW_SENTINEL'],'auth':{'token':'PRIVATE_REVIEW_SENTINEL'}})
        self.assertEqual(value['observed_result'],'NO_GO')
        self.assertNotIn('PRIVATE_REVIEW_SENTINEL',json.dumps(value))
        self.assertEqual(set(value),{'format','source_commit','ci_run','candidate_sha256','attempt',
            'observed_result','status','READY','full_chain_admission','hosted_admitted',
            'numeric_command_total','command_bound_complete','raw_artifacts_exported',
            'original_evidence_publicly_available','raw_retention','exporter_sha256'})

    def test_component_recorded_does_not_promote_admission_or_numeric(self):
        value=self.export({**RESULT,'status':'LOCAL_PG_AUTH_COMPONENT_RECORDED',
                          'ci_run':'123','run_id':'11a909f4-7113-424a-aa4b-ce9964720a3e'})
        self.assertEqual(value['observed_result'],'LOCAL_PG_AUTH_COMPONENT_RECORDED')
        self.assertEqual(value['status'],'UNVERIFIED');self.assertIs(value['READY'],False)
        self.assertIsNone(value['numeric_command_total'])

    def test_wrong_binding_truthy_or_arbitrary_status_rejected(self):
        for key,value in [('commit','b'*40),('run_id','999'),('ci_run','999'),('candidate_sha256','d'*64),
            ('full_chain_admission',0),('hosted_admitted','false'),('status',True),
            ('status','PRIVATE_REVIEW_SENTINEL')]:
            with self.subTest(key=key):
                result=self.export({**RESULT,key:value})
                self.assertEqual(result['observed_result'],'INVALID')
                self.assertNotIn('PRIVATE_REVIEW_SENTINEL',json.dumps(result))

    def test_malformed_duplicate_oversized_raw_never_copied(self):
        for raw in (b'{"status":1,"status":2}',b'PRIVATE_REVIEW_SENTINEL',b'x'*(m.LIMIT+1),b'[]'):
            self.assertEqual(self.export(raw)['observed_result'],'INVALID')

    def test_missing_original_stays_absent(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(m.report(Path(folder)/'absent',ENV)['observed_result'],'ABSENT')

    def test_invalid_public_identity_rejected(self):
        for key in ENV:
            with self.subTest(key=key),self.assertRaisesRegex(ValueError,'identity'):
                m.report('.', {**ENV,key:'PRIVATE_REVIEW_SENTINEL'})

    def test_only_one_new_file_created_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{**ENV,'RUNNER_TEMP':folder}):
            m.main();out=Path(folder)/'fmz-pg-auth-public'
            self.assertEqual([p.name for p in out.iterdir()],[m.NAME])
            self.assertLess((out/m.NAME).stat().st_size,4096)
            with self.assertRaises(FileExistsError):m.main()

    def test_workflow_never_uploads_raw_globs_and_redirects_execution(self):
        root=Path(__file__).resolve().parents[4];raw=(root/inventory.WORKFLOW).read_text()
        self.assertIn('fmz-pg-auth-public/public-component-summary.json',raw)
        for value in ('fmz-db41-evidence/*.','*.png','*.txt','*.json'):
            self.assertNotIn(value,raw)
        self.assertIn('> "$RUNNER_TEMP/fmz-pg-auth-private/execution.log" 2>&1',raw)


if __name__=='__main__':unittest.main()
