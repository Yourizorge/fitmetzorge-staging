"""Pure proof-branch scope regressions; no platform/SQL/network dispatch."""
import ast
import hashlib
import os
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

from . import branch_scope as scope, entry, inventory

ROOT=Path(__file__).resolve().parents[4]
ENV={'GITHUB_ACTIONS':'true','GITHUB_REPOSITORY':scope.REPOSITORY,
     'GITHUB_REF':scope.PROOF_REF,'GITHUB_EVENT_NAME':'workflow_dispatch','GITHUB_JOB':'component',
     'GITHUB_RUN_ATTEMPT':'1','GITHUB_WORKFLOW_REF':scope.WORKFLOW_REF,
     'GITHUB_SHA':'a'*40,'GITHUB_WORKFLOW_SHA':'a'*40,'GITHUB_RUN_ID':'123',
     'CANDIDATE_BLOB':'b'*40,'CANDIDATE_SHA256':'c'*64,'GITHUB_WORKSPACE':str(ROOT),
     'RUNNER_TEMP':'unused','PATH':os.environ.get('PATH',''),'HOME':'unused'}


class BranchScopeTests(unittest.TestCase):
    def test_current_harness_exact_source_binding(self):
        import ci_source_binding as binding
        names=binding.HARNESS
        sources={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in names}
        result=binding.verify_all(ROOT,ROOT,sources)
        self.assertEqual(result['status'],'ALL_PYTHON_SOURCE_BINDING_PASS')

    def test_modified_checkout_harness_is_rejected_even_with_matching_candidate(self):
        import ci_source_binding as binding
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);sources={}
            for name in binding.HARNESS:
                raw=(ROOT/name).read_bytes()
                if name.endswith('ci41/runner.py'):raw+=b'\n# unauthorized edit\n'
                path=root/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
                sources[name]=hashlib.sha256(raw).hexdigest()
            with self.assertRaisesRegex(ValueError,'ci_harness_changed'):
                binding.verify_all(root,root,sources)

    def test_exact_proof_tuple(self):self.assertIs(scope.proof_allowed(ENV),True)

    def test_every_identity_field_required(self):
        for key in ('GITHUB_ACTIONS','GITHUB_REPOSITORY','GITHUB_REF','GITHUB_EVENT_NAME',
                    'GITHUB_JOB','GITHUB_RUN_ATTEMPT','GITHUB_WORKFLOW_REF','GITHUB_SHA','GITHUB_WORKFLOW_SHA'):
            with self.subTest(key=key):
                value=dict(ENV);del value[key]
                self.assertFalse(scope.proof_allowed(value))

    def test_other_branch_tag_pr_fork_job_workflow_or_retry_denied(self):
        changes=[('GITHUB_REF','refs/heads/product-parallel-next'),('GITHUB_REF','refs/heads/main'),
            ('GITHUB_REF','refs/heads/phase6e11-proof-extra'),('GITHUB_REF','refs/pull/1/merge'),
            ('GITHUB_REF','refs/tags/phase6e11-proof'),('GITHUB_EVENT_NAME','pull_request'),
            ('GITHUB_EVENT_NAME','push'),('GITHUB_JOB','combined'),('GITHUB_RUN_ATTEMPT','2'),
            ('GITHUB_REPOSITORY','other/fitmetzorge-staging'),
            ('GITHUB_WORKFLOW_REF',scope.WORKFLOW_REF.replace('pg-auth-component','admission-local-ci')),
            ('GITHUB_WORKFLOW_REF',scope.WORKFLOW_REF.replace(scope.PROOF_REF,'refs/heads/main')),
            ('GITHUB_WORKFLOW_SHA','b'*40),('GITHUB_SHA','a'*39)]
        for key,value in changes:
            with self.subTest(key=key,value=value):self.assertFalse(scope.proof_allowed({**ENV,key:value}))

    def test_entry_accepts_only_existing_main_or_exact_proof(self):
        with patch.object(entry.sys,'platform','linux'),patch.object(entry.sys,'version_info',(3,12)):
            entry.environment(ENV)
            entry.environment({**ENV,'GITHUB_REF':'refs/heads/main'})
            with self.assertRaisesRegex(ValueError,'scope'):
                entry.environment({**ENV,'GITHUB_JOB':'other'})

    def test_resume_preserves_original_identity_not_spoofed_main(self):
        value=entry.resumed_environment({**ENV,'GH_READ_TOKEN':'private','PGPASSWORD':'private'})
        self.assertTrue(scope.proof_allowed(value))
        for key in ('GITHUB_SHA','GITHUB_REF','GITHUB_WORKFLOW_REF','GITHUB_WORKFLOW_SHA'):
            self.assertEqual(value[key],ENV[key])
        self.assertNotIn('private',str(value))

    def test_actual_gate_constructor_uses_proof_metadata_without_dispatch(self):
        import admission_ci
        base=admission_ci.app.base
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{**ENV,'RUNNER_TEMP':folder},clear=True):
            gate=base.Gate()
            self.assertEqual(gate.result['commit'],ENV['GITHUB_SHA'])
            self.assertEqual(gate.result['run_id'],ENV['GITHUB_RUN_ID'])
            self.assertEqual(gate.serial,0)
            self.assertTrue(gate.out.is_dir() and gate.work.is_dir() and gate.sources.is_dir())

    def test_actual_gate_rejects_foreign_workflow_before_directory_creation(self):
        import admission_ci
        base=admission_ci.app.base
        with tempfile.TemporaryDirectory() as folder,patch.dict(os.environ,{**ENV,'RUNNER_TEMP':folder,'GITHUB_JOB':'other'},clear=True):
            with self.assertRaisesRegex(RuntimeError,'branch_boundary'):base.Gate()
            self.assertEqual(list(Path(folder).iterdir()),[])

    def test_all_shared_branch_guards_use_same_predicate_and_preserve_main(self):
        # Execute only the exact branch-expression AST from trusted local source;
        # no mocked importer, whole source function or external callback runs.
        targets=[('_offline/phase6e11/ci41/runner.py','__init__','branch_ok'),
            ('_offline/phase6e11/endchain_v1/admission_ci.py','fetch','branch_ok'),
            ('_offline/phase6e11/endchain_v1/admission_tools.py','install','branch_ok'),
            ('_offline/phase6e11/endchain_v1/case_stack_v1/bootstrap.py','_source','branch_ok'),
            ('_offline/phase6e11/endchain_v1/cli_predispatch/prefix.py','plan','branch_ok'),
            ('_offline/phase6e11/endchain_v1/cli_predispatch/pending.py','run_canonical','branch_ok'),
            ('_offline/phase6e_server_v1/ci.py',None,'proof_branch')]
        for relative,function,variable in targets:
            tree=ast.parse((ROOT/relative).read_bytes())
            body=tree.body if function is None else next(n.body for n in ast.walk(tree)
                if isinstance(n,ast.FunctionDef) and n.name==function)
            start=next(i for i,n in enumerate(body) if isinstance(n,ast.Assign)
                and any(isinstance(t,ast.Name) and t.id==variable for t in n.targets))
            snippet=ast.Module(body=body[start:start+2],type_ignores=[])
            for environment,expected in ((ENV,True),({**ENV,'GITHUB_JOB':'other'},False),
                    ({**ENV,'GITHUB_REF':'refs/heads/product-parallel-next'},False),
                    ({**ENV,'GITHUB_REF':'refs/heads/main'},variable=='branch_ok')):
                with self.subTest(path=relative,ref=environment['GITHUB_REF'],job=environment['GITHUB_JOB']):
                    namespace={'os':types.SimpleNamespace(environ=environment),'env':environment}
                    exec(compile(snippet,relative,'exec'),namespace)
                    self.assertIs(namespace[variable],expected)

    def test_workflow_only_proof_and_helper_is_explicit_candidate_source(self):
        raw=(ROOT/inventory.WORKFLOW).read_text()
        self.assertIn("github.ref == 'refs/heads/phase6e11-proof'",raw)
        self.assertIn("github.event_name == 'workflow_dispatch'",raw)
        self.assertNotIn("github.ref == 'refs/heads/main'",raw)
        self.assertIn(inventory.PREFIX+'pg_auth_component/branch_scope.py',inventory.OWN)
        self.assertIn('admission_ci, branch_scope)',Path(entry.__file__).read_text())

    def test_general_case_entry_remains_main_only(self):
        raw=(ROOT/'_offline/phase6e11/endchain_v1/case_stack_v1/ci.py').read_text()
        self.assertIn("env.get('GITHUB_REF') == 'refs/heads/main'",raw)
        self.assertNotIn('proof_allowed',raw)


if __name__=='__main__':unittest.main()
