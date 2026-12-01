"""Pure source selection checks; no subprocess, database or Auth test execution."""
import ast
import pathlib
import unittest
import draft_review_real as preparation


class PreparationTests(unittest.TestCase):
    def test_explicit_real_routes_and_unchanged_migrations_selected(self):
        names = preparation.ENTRIES
        for name in ('server.py', 'worker.cjs', 'ci_auth.py', 'database_tests.py'):
            self.assertIn(preparation.PREFIX + name, names)
        self.assertEqual(len([n for n in names if n.endswith('.sql')]), 2)

    def test_preparer_has_no_runtime_import_or_write(self):
        tree = ast.parse(pathlib.Path(preparation.__file__).read_text(encoding='utf-8-sig'))
        imports = [n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)]
        self.assertEqual(imports, ['workday_release'])
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                self.assertNotIn(node.func.attr, ('connect', 'listen', 'execute', 'write_text', 'write_bytes'))

    def test_current_literal_closure_contains_actual_app_scripts(self):
        source = preparation.closure(preparation.ROOT, preparation.ENTRIES)
        for name in ('ui.html', 'ui.js', 'draft_queue.js', 'draft_review.js',
                     'connection_status.js', 'offline_shell.js', 'protocol.py', 'outbox.py'):
            self.assertIn(preparation.PREFIX + name, source)
        self.assertIn('recovery-checkin-demo/model.js', source)
        self.assertTrue(all(len(value) == 64 for value in source.values()))


if __name__ == '__main__':
    unittest.main()
