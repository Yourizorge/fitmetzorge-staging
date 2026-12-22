"""Offline arithmetic/source tests only; no PG/Auth or synthetic PASS receipts."""
import ast
import copy
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('four_role_plan', HERE/'four_role_probe_plan.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)


PROOF = HERE.parents[2]/'proof'
NO_PROOF = ("vereist de aparte 'proof'-checkout naast de repo (" + str(PROOF) +
            "); die staat niet op deze computer")
# store.py was deliberately changed after this 2026-12-03 review (3e573b2 eindreview online,
# be48529 session_live); the other product pins still hold.
CHANGED_SINCE_REVIEW = ('store.py',)


class PlanTests(unittest.TestCase):
    def test_exact_four_roles_no_owner(self):
        self.assertEqual(p.ROLES, ('a', 'b', 'trainer', 'outsider'))

    def test_account_path_21_no_hidden_relogin(self):
        r = p.register()
        self.assertEqual(r['auth_http_max'], 21)
        self.assertEqual(r['relogins'], 0)
        self.assertEqual([x['action'] for x in r['auth']].count('health'), 1)

    def test_core_33_every_store_operation_verifies_user(self):
        r = p.register(core=True)
        self.assertEqual(len(r['core']), 12)
        self.assertEqual(r['auth_http_max'], 33)
        self.assertEqual(sum(x['action'] == 'user' for x in r['auth']), 16)

    def test_closing_cannot_be_normal_spare(self):
        for core in (False, True):
            r = p.register(core=core)
            closing = [x for x in r['auth'] if x['closing']]
            self.assertEqual(len(closing), 8)
            self.assertEqual([x['action'] for x in closing], ['logout','delete']*4)
            self.assertEqual(r['auth_closing_inspects_reserved'], 16)
            self.assertEqual(r['physical_cleanup_docker_reserved'], 24)

    def test_no_fake_old_50_slot_fit(self):
        self.assertEqual(p.register()['docker_subtotal_before_new_app_dispatches'], 103)
        r = p.register(core=True)
        self.assertEqual(r['docker_subtotal_before_new_app_dispatches'], 127)
        self.assertEqual(r['docker_subtotal_with_physical_cleanup'], 151)
        self.assertIsNone(r['docker_complete_bound'])

    def test_psql_nested_not_double_counted(self):
        r = p.register()
        self.assertEqual(r['base_plus_metadata_explicit_sql_normal'], 120)
        self.assertEqual(r['base_plus_metadata_explicit_sql_reserved'], 120)
        self.assertEqual(r['metadata_psql_dispatches'], 20)
        self.assertEqual(r['explicit_psql_dispatches'], 26)
        self.assertEqual(r['docker_subtotal_before_new_app_dispatches'], 41+42+20)

    def test_native_driver_is_separate_not_free(self):
        r = p.register(metadata_driver='native')
        self.assertEqual(r['metadata_psql_dispatches'], 0)
        self.assertEqual(r['docker_subtotal_with_physical_cleanup'], 107)
        self.assertEqual(r['base_plus_metadata_explicit_sql_reserved'], 140)
        self.assertIsNone(r['native_driver_implicit_sql'])
        with self.assertRaises(ValueError):
            p.register(metadata_driver='unchecked')

    def test_complete_closing_reserve_includes_poststop_observers(self):
        r = p.register()
        self.assertEqual(r['docker_normal_reserved_subtotal'], 69)
        self.assertEqual(r['docker_closing_reserved_subtotal'], 58)
        self.assertEqual(69+58, r['docker_subtotal_with_physical_cleanup'])
        self.assertEqual(r['normal_explicit_sql_reserved_subtotal'], 57)
        self.assertEqual(r['closing_explicit_sql_reserved_subtotal'], 63)

    def test_twenty_metadata_transactions_five_each(self):
        rows = p.metadata_register()
        self.assertEqual(len(rows), 20)
        self.assertEqual(sum(x['closing'] for x in rows), 12)
        self.assertEqual(sum(x['explicit_sql_normal'] for x in rows), 100)
        self.assertEqual(sum(x['explicit_sql_reserved'] for x in rows), 100)
        self.assertEqual(sum(x['explicit_sql_reserved'] for x in p.metadata_register('native')), 120)
        tree = ast.parse((HERE/'selected_auth_metadata.py').read_bytes())
        read = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'read')
        calls = [n for n in ast.walk(read) if isinstance(n, ast.Call)
                 and isinstance(n.func, ast.Attribute) and n.func.attr == 'execute']
        self.assertEqual(len(calls), 3)  # plus actual protocol BEGIN/COMMIT

    def test_schedule_has_every_exact_entry_once(self):
        schedule = p.account_schedule()
        self.assertEqual(len(schedule), 41)
        for kind, registry in [('auth', p.auth_register()), ('metadata', p.metadata_register())]:
            actual = [x['id'] for x in schedule if x['kind'] == kind]
            self.assertEqual(len(actual), len(set(actual)))
            self.assertEqual(set(actual), {x['id'] for x in registry})
        ids = [x['id'] for x in schedule]
        for role in p.ROLES:
            self.assertLess(ids.index(role+'_before_create'), ids.index(role+'_create'))
            self.assertLess(ids.index(role+'_user'), ids.index(role+'_live'))
            self.assertLess(ids.index(role+'_before_cleanup'), ids.index(role+'_logout'))
            self.assertLess(ids.index(role+'_logout'), ids.index(role+'_after_revoke'))
            self.assertLess(ids.index(role+'_delete'), ids.index(role+'_after_delete'))

    def test_core_sql_branch_counts(self):
        r = p.register(core=True)
        self.assertEqual(r['core_explicit_sql_normal'], 110)
        self.assertEqual(r['core_sql_extra_rollback_on_first_failure_reserved'], 1)
        self.assertTrue(r['core_abort_on_first_unexpected_error'])
        self.assertEqual([x['explicit_sql_normal'] for x in r['core']],
                         [9,9,8,8,8,8,13,13,8,8,9,9])

    def test_core_is_not_full_selected_register(self):
        r = p.register(core=True)
        self.assertFalse(r['full_chain_admission'])
        self.assertEqual(sum(x['expected_denial'] == 'workspace_denied' for x in r['core']), 3)
        self.assertEqual(sum(x['operation'] == 'replay' for x in r['core']), 2)

    def test_all_unknowns_stay_null(self):
        for core in (False, True):
            r = p.register(core=core)
            for key in ('new_app_schema_fixture_witness_cleanup_sql', 'native_driver_implicit_sql',
                        'managed_auth_sql', 'initdb_migration_background_shutdown_sql',
                        'total_sql_upper_bound'):
                self.assertIsNone(r[key], key)
            self.assertFalse(r['READY'])
            self.assertFalse(r['execution_authorized'])
            self.assertFalse(r['WAL_complete'])

    def test_original_limits_not_raised(self):
        r = p.register(core=True)
        self.assertEqual((r['normal_seconds'], r['cleanup_seconds'], r['job_minutes']), (300,120,15))
        self.assertEqual(r['later_normal_target']+r['later_cleanup_reserve'], 2349)
        self.assertEqual(r['later_full_gate_cap'], 2349)
        self.assertFalse(r['time_caps_guarantee_completion'])

    def test_fourteen_fault_paths_not_promoted(self):
        rows = p.register(core=True)['fourteen_full_fault_paths']
        self.assertEqual(len(rows), 14)
        self.assertEqual(len({x['id'] for x in rows}), 14)
        self.assertTrue(all(x['full_upper_bound'] is None and x['exercised'] is False for x in rows))

    def test_bool_only_and_independent_result(self):
        for bad in (None, 1, 'true', [], {}):
            with self.assertRaises(ValueError):
                p.register(core=bad)
        first = p.register(core=True)
        first['auth'].clear()
        self.assertEqual(len(p.register(core=True)['auth']), 33)

    @unittest.skipUnless(PROOF.is_dir(), NO_PROOF)
    def test_fixed_source_pins(self):
        root = HERE.parents[1]
        pins = {k: v for k, v in p.PINS.items() if k not in CHANGED_SINCE_REVIEW}
        with patch.object(p, 'PINS', pins):
            rows = p.verify_sources(root, root.parent/'proof')
        self.assertEqual(len(rows), 15 - len(CHANGED_SINCE_REVIEW))
        self.assertTrue(all(len(x['sha256']) == 64 and x['bytes'] > 0 for x in rows))

    def test_source_change_denied_without_import(self):
        root = HERE.parents[1]
        real_read = Path.read_bytes
        def altered(path):
            value = real_read(path)
            return value+b'\n' if path.name == 'domain.cjs' else value
        pins = {k: v for k, v in p.PINS.items() if k not in CHANGED_SINCE_REVIEW}
        with patch.object(p, 'PINS', pins), patch.object(Path, 'read_bytes', altered):
            with self.assertRaisesRegex(ValueError, 'source_changed:product:domain.cjs'):
                p.verify_sources(root, root.parent/'proof')

    def test_store_source_explicit_protocol_invariants(self):
        tree = ast.parse((HERE/'store.py').read_bytes())
        cls = next(x for x in tree.body if isinstance(x, ast.ClassDef) and x.name == 'Store')
        methods = {x.name:x for x in cls.body if isinstance(x, ast.FunctionDef)}
        for name in ('read', 'execute'):
            text = ast.unparse(methods[name])
            self.assertEqual(text.count('self.auth.verify(token)'), 1)
            self.assertEqual(text.count('self.bind(db, claims,'), 1)
        bind_calls = [n for n in ast.walk(methods['bind']) if isinstance(n, ast.Call)
                      and isinstance(n.func, ast.Attribute) and n.func.attr == 'execute']
        self.assertEqual(len(bind_calls), 4)

    @unittest.skipUnless(PROOF.is_dir(), NO_PROOF)
    def test_counter_observation_does_not_close_47(self):
        root = HERE.parents[1]
        path = root.parent/'proof'/'_offline/phase6e11/account_observation_v1/retained-run-47133974075.json'
        observed = json.loads(path.read_bytes())
        self.assertEqual(observed['post_count'], 47)
        self.assertEqual(observed['closed_full_cost_posts'], 0)
        self.assertTrue(all(x['accepted_full_upper_bound'] is None for x in observed['cost_posts']))
        self.assertFalse(observed['WAL_complete'])


if __name__ == '__main__':
    unittest.main()
