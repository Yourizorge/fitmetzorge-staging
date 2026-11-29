"""Narrow proof-overlay regression tests; outside the historical 452 selection."""
import ast
import hashlib
import os
from pathlib import Path
import tempfile
import unittest

import admission_budget_bootstrap_prefix as prefix
import admission_budget_prefix_originals as audit

ROOT=Path(__file__).resolve().parents[4]
BASELINE_ENV='PHASE6E11_PROOF_BASELINE_ROOT'
BASELINE_COMMIT='bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050'
BASELINE_PINS={
    prefix.HARNESS:'18f8efaa9dfc91be59926a40c805499cacce73f5717975b0756a52720839dc45',
    prefix.BOOTSTRAP:'348307cd169c4cad52306f7a26c6a9a353dc0b4cf255f0c47732a5c38614f3f7',
    prefix.PREFIX_PRODUCER:'a4d20abb8a583dab4f9c683d3d515efc86e32c8e23a5298194e72048f4706546',
    prefix.PREFIX+'cli_predispatch/pending.py':'29de9b8d0697161a459e436d5c2dc7b08174d36862558efc95470f36527a11ad',
    prefix.PREFIX+'admission_budget_bootstrap_prefix.py':'a541d9de7969bcc0067df263faae01f914ffea59471bc4edb3711527a06ceecb',
    prefix.PREFIX+'admission_budget_prefix_originals.py':'42db80a03981f93709e943887d5f5f3a70e5a810ca250ed5bf0fb355a8f7e129',
    prefix.REVIEWED_BYTE_PAIRS:'ca1684d1139f600c94b871cc2376602738ef103c5ea6f3d35666ea09abd345f2',
}


def baseline_sources():
    setting=os.environ.get(BASELINE_ENV)
    if not setting or not Path(setting).is_absolute():
        raise ValueError('proof_test_explicit_baseline_root_required')
    root=Path(setting).resolve(strict=True)
    result={}
    for name,expected in BASELINE_PINS.items():
        path=Path(setting)/name
        if any(p.is_symlink() or (hasattr(p,'is_junction') and p.is_junction())
               for p in (path,*path.parents)) or not path.resolve(strict=True).is_relative_to(root):
            raise ValueError('proof_test_baseline_path')
        with path.open('rb') as stream:raw=stream.read(1400001)
        if len(raw)>1400000 or hashlib.sha256(raw).hexdigest()!=expected:
            raise ValueError('proof_test_baseline_raw_hash')
        result[name]=raw
    return result
TARGETS=((prefix.BOOTSTRAP,'_source','env'),(prefix.PREFIX_PRODUCER,'plan','os.environ'),
         (prefix.PREFIX+'cli_predispatch/pending.py','run_canonical','os.environ'),
         (prefix.HARNESS,'__init__','os.environ'))


def ast_dump(value):return ast.dump(value,include_attributes=False)


def reverse_exact_branch_guard(raw, method_name, env):
    tree=ast.parse(raw)
    methods=[n for n in ast.walk(tree) if isinstance(n,ast.FunctionDef) and n.name==method_name]
    assert len(methods)==1
    method=methods[0]
    expected=ast.parse("branch_ok = "+env+".get('GITHUB_REF') == 'refs/heads/main'\n"
        "if "+env+".get('GITHUB_REF') == 'refs/heads/phase6e11-proof':\n"
        "    from pg_auth_component.branch_scope import proof_allowed\n"
        "    branch_ok = proof_allowed("+env+")\n").body
    starts=[i for i,n in enumerate(method.body) if ast_dump(n)==ast_dump(expected[0])]
    assert len(starts)==1
    i=starts[0]
    assert ast_dump(method.body[i+1])==ast_dump(expected[1])
    del method.body[i:i+2]
    class Restore(ast.NodeTransformer):
        def visit_UnaryOp(self,node):
            if isinstance(node.op,ast.Not) and isinstance(node.operand,ast.Name) and node.operand.id=='branch_ok':
                return ast.parse(env+".get('GITHUB_REF') != 'refs/heads/main'",mode='eval').body
            return self.generic_visit(node)
        def visit_Name(self,node):
            if node.id=='branch_ok':
                return ast.parse(env+".get('GITHUB_REF') == 'refs/heads/main'",mode='eval').body
            return node
    Restore().visit(method)
    return tree


class CurrentProofSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.baseline_raw=baseline_sources()

    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='proof-pins-')
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.names=set(audit.CURRENT_PINS)|set(prefix.PINS)|set(prefix.PROOF_BRANCH_PINS)|{prefix.REVIEWED_BYTE_PAIRS}
        for name in self.names:
            path=self.root/name;path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes((ROOT/name).read_bytes())

    def candidate(self):
        return {'sources':{n:prefix.sha((self.root/n).read_bytes()) for n in self.names if (self.root/n).is_file()}}

    def test_four_sources_only_exact_branch_guard_AST_changed(self):
        for name,method,env in TARGETS:
            with self.subTest(source=name):
                self.assertEqual(ast_dump(reverse_exact_branch_guard((ROOT/name).read_bytes(),method,env)),
                                 ast_dump(ast.parse(self.baseline_raw[name])))

    def test_current_source_contract_and_complete_dependency_binding(self):
        raw,hashes,_,_=audit._source_contract(self.root,self.candidate())
        self.assertEqual(set(hashes),set(audit.CURRENT_PINS))
        for name,digest in prefix.PROOF_BRANCH_PINS.items():self.assertEqual(prefix.sha(raw[name]),digest)
        program=prefix.source_program(self.root)
        self.assertFalse(program['full_chain_admission'])
        for case in program['cases'].values():self.assertIsNone(case['complete_upper_bound'])
        self.assertTrue(set(prefix.PROOF_BRANCH_PINS)<=program['source_hashes'].keys())

    def test_partial_overlay_missing_helper_denied(self):
        helper=prefix.PREFIX+'pg_auth_component/branch_scope.py'
        (self.root/helper).unlink()
        with self.assertRaises(FileNotFoundError):audit._source_contract(self.root,self.candidate())

    def test_mixed_historical_and_current_composition_denied(self):
        for name in (prefix.PREFIX_PRODUCER,prefix.PREFIX+'cli_predispatch/pending.py',prefix.HARNESS):
            path=self.root/name;current=path.read_bytes()
            with self.subTest(source=name):
                path.write_bytes(self.baseline_raw[name])
                with self.assertRaisesRegex(prefix.PrefixBlocked,'proof_branch_source_changed'):
                    audit._source_contract(self.root,self.candidate())
                path.write_bytes(current)

    def test_mutated_guard_denied_despite_matching_candidate_hash(self):
        path=self.root/prefix.PREFIX_PRODUCER
        raw=path.read_bytes().replace(b"branch_ok = proof_allowed(os.environ)",b"branch_ok = True")
        self.assertNotEqual(raw,path.read_bytes());path.write_bytes(raw)
        with self.assertRaisesRegex(prefix.PrefixBlocked,'proof_branch_source_changed'):
            audit._source_contract(self.root,self.candidate())
        with self.assertRaises(AssertionError):reverse_exact_branch_guard(raw,'plan','os.environ')

    def test_missing_or_wrong_candidate_helper_and_harness_binding_denied(self):
        for name in (prefix.PREFIX+'pg_auth_component/branch_scope.py',prefix.HARNESS):
            for replacement in (None,'0'*64):
                candidate=self.candidate()
                if replacement is None:del candidate['sources'][name]
                else:candidate['sources'][name]=replacement
                with self.subTest(source=name,value=replacement),self.assertRaisesRegex(
                        prefix.PrefixBlocked,'candidate_proof_branch_binding'):
                    audit._source_contract(self.root,candidate)

    def test_old_pins_and_bytepair_function_stay_exact_and_new_bytes_not_relabelled(self):
        for filename,names in (('admission_budget_bootstrap_prefix.py',
                ('PINS','PREFIX_INVENTORY_PINS','REVIEWED_BYTE_PAIRS_SHA')),
                ('admission_budget_prefix_originals.py',('CURRENT_PINS',))):
            old=ast.parse(self.baseline_raw[prefix.PREFIX+filename])
            new=ast.parse((ROOT/prefix.PREFIX/filename).read_bytes())
            values={t.id:ast_dump(n.value) for n in old.body if isinstance(n,ast.Assign)
                    for t in n.targets if isinstance(t,ast.Name) and t.id in names}
            actual={t.id:ast_dump(n.value) for n in new.body if isinstance(n,ast.Assign)
                    for t in n.targets if isinstance(t,ast.Name) and t.id in names}
            self.assertEqual(actual,values)
        old=ast.parse(self.baseline_raw[prefix.PREFIX+'admission_budget_bootstrap_prefix.py'])
        new=ast.parse((ROOT/prefix.PREFIX/'admission_budget_bootstrap_prefix.py').read_bytes())
        method=lambda tree:next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='reviewed_raw_matches')
        self.assertEqual(ast_dump(method(old)),ast_dump(method(new)))
        for name in (prefix.BOOTSTRAP,prefix.PREFIX_PRODUCER):
            self.assertFalse(prefix.reviewed_raw_matches(ROOT,name,(ROOT/name).read_bytes(),audit.CURRENT_PINS[name]))
        self.assertEqual(self.baseline_raw[prefix.REVIEWED_BYTE_PAIRS],(ROOT/prefix.REVIEWED_BYTE_PAIRS).read_bytes())
        # Ephemeral negative-test fixture only; no baseline files are shipped.
        for name,_,_ in TARGETS:(self.root/name).write_bytes(self.baseline_raw[name])
        self.assertEqual(audit.producer_pins(self.root),audit.CURRENT_PINS)
        _,hashes,_,_=audit._source_contract(self.root,self.candidate())
        self.assertEqual(set(hashes),set(audit.CURRENT_PINS))


if __name__=='__main__':unittest.main()
