"""Exact reviewed source refresh; pure checks, never platform installation."""
import ast
import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import install_platform as p

ROOT = Path(os.environ.get('FMZ_PLATFORM_SOURCE_ROOT', str(Path(__file__).resolve().parents[3])))
ADMISSION = p.PREFIX+'admission_ci.py'
HOOK = p.PREFIX+'cli_predispatch/hook.cjs'
EXPECTED = {
    ADMISSION:'0b197307e2cb9e02b92e7d2a7c4320e87fef56eaaca0ee022d72c1fc5e6e1476',
    HOOK:'d8813529e17d4e471c1f4aeb34c8c572932d781d427574f51d610e67120a078a',
}
METHOD_AST = {
    'install':'c81e253febafac7a60418864b47f697c56351bf7de33e29e23a8e68f2e1baed1',
    'bind_modules':'f66d9645254d26435d4fc7bbda4a4f4e060d765664c49f4807b167814cdbf481',
}


class RefreshedPinsTests(unittest.TestCase):
    def test_explicit_current_hashes_and_all_seven_source_pins(self):
        self.assertEqual({n:p.PINS[n] for n in EXPECTED},EXPECTED)
        self.assertEqual(len(p.PINS),7)
        found=p._pins(ROOT,p.PINS)
        for name,digest in EXPECTED.items():
            self.assertEqual(found[name]['lf_sha256'],digest)
            self.assertEqual(found[name]['raw_sha256'],p.sha((ROOT/name).read_bytes()))

    def test_install_and_binding_methods_equal_reviewed_historical_ast(self):
        tree=ast.parse((ROOT/ADMISSION).read_bytes())
        gate=next(n for n in tree.body if isinstance(n,ast.ClassDef) and n.name=='Gate')
        for name,expected in METHOD_AST.items():
            node=next(n for n in gate.body if isinstance(n,ast.FunctionDef) and n.name==name)
            self.assertEqual(hashlib.sha256(ast.dump(node,include_attributes=False).encode()).hexdigest(),expected)

    def test_only_existing_crlf_mapping_allowed_and_actual_raw_reported(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);file=root/'source.py'
            raw=(ROOT/ADMISSION).read_bytes().replace(b'\r\n',b'\n')
            file.write_bytes(raw.replace(b'\n',b'\r\n'))
            result=p._pins(root,{'source.py':EXPECTED[ADMISSION]})['source.py']
            self.assertEqual(result['raw_sha256'],p.sha(file.read_bytes()))
            self.assertNotEqual(result['raw_sha256'],result['lf_sha256'])
            file.write_bytes(raw+b'\n# unreviewed\n')
            with self.assertRaisesRegex(p.PlatformIncomplete,'platform_source_changed'):
                p._pins(root,{'source.py':EXPECTED[ADMISSION]})

    def test_previous_hook_pin_cannot_accept_current_hook(self):
        with self.assertRaisesRegex(p.PlatformIncomplete,'platform_source_changed'):
            p._pins(ROOT,{HOOK:'55d6d14c392f760cff0f7abfd3af9aa1794865823195829efcddcf7323524be9'})

    def test_inventory_retains_exact_outer_counts_and_unknown_total(self):
        with patch('subprocess.run',side_effect=AssertionError('no process')):
            report=p.source_program(ROOT)
        self.assertEqual(report['outer_process_invocations_success_path'],36)
        self.assertEqual(report['explicit_outer_sql_statements_success_path'],13)
        self.assertEqual(len(report['unknown_atoms']),8)
        for key in ('units','reserve_after','observed_sql_commands'):self.assertIsNone(report[key])
        for key in ('bound_complete','source_inventory_complete','full_chain_admission','hosted_admitted'):
            self.assertIs(report[key],False)

    def test_rejected_source_cannot_charge_or_install(self):
        gate=Mock();ledger=Mock()
        with patch.object(p,'_context',side_effect=p.PlatformIncomplete('platform_source_changed')):
            with self.assertRaises(p.PlatformIncomplete):p.install_platform(gate,ledger=ledger)
        gate.install.assert_not_called();gate.command.assert_not_called();ledger.precharge.assert_not_called()

if __name__=='__main__':unittest.main()
