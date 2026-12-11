"""Fake DB/provider tests. No PG/Auth/Docker/network or admission evidence."""
import ast
import copy
import hashlib
import json
import pathlib
import sys
import unittest
import uuid

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path[:0] = [str(HERE), str(ROOT)]
import dependency_cleanup as D
import protocol


def ident():
    return str(uuid.uuid4())


class Row:
    def __init__(self, value=None): self.value = value
    def fetchall(self): return copy.deepcopy(self.value)


class Fake:
    def __init__(self):
        self.actors = {r: ident() for r in D.ROLES}
        self.workspace, self.request = ident(), ident()
        self.binding = {'run_id': ident(), 'source_commit': 'a'*40,
                        'source_sha256': 'b'*64, 'register_sha256': 'c'*64}
        self.ctx = {'claims': {r: {'sub': a, 'session_id': ident()} for r, a in self.actors.items()}}
        self.rows = {'workspaces': [[self.workspace]], 'requests': [[self.workspace, ident()]],
                     'revisions': [[self.workspace, 0], [self.workspace, 1]],
                     'subjects': [[a] for a in sorted(self.actors.values())]}
        self.audit = []
        self.subject_writes = []
        self.saved, self.originals, self.before = {}, {}, {}
        self.calls, self.events, self.life, self.connections = [], [], [], []
        self.dispatches = []
        self.change = lambda kind, phase, point, value: None
        self.fail_measure = self.fail_terminal = self.fail_save = None
        self.fail_at = self.fail_after = None
        self.driver_error = OSError('synthetic primary')
        self.fail_close = self.fail_rollback = False
        self.bad_audit = False
        self.source_ok = True

    def proof(self, kind, value, phase=None, point=None):
        self.change(kind, phase, point, value)
        value['reference'] = D.sha(value)
        self.originals[value['reference']] = copy.deepcopy(value)
        return value

    def admission(self, scope, cost):
        self.calls.append('admit')
        value = {'scope_sha256': D.sha(scope), 'complete': True}
        value.update({name: True for name in ('execution_authorized', 'complete_budget', 'same_bootstrap_lifetime',
            'producers_stopped', 'before_after_complete', 'exact_m45_schema', 'owned_seed_verified',
            'subject_write_observer_ready', 'exclusive_dependency_scope')})
        return self.proof('admission', value)

    def measure(self, scope, phase, point, before_reference):
        self.calls.append((phase, point))
        if self.fail_measure == (phase, point): raise TimeoutError('synthetic measure')
        head = {'id': self.workspace, 'fixture_run': self.binding['run_id'], 'member_id': self.actors['b'],
                'owner_id': self.actors['b'], 'trainer_id': None, 'route': 'B'} if self.rows['workspaces'] else None
        value = {'scope_sha256': D.sha(scope), 'complete': True, 'phase': phase, 'point': point,
                 'before_reference': before_reference, 'independent_connection': True,
                 'server_terminal': True, 'transaction_read_only': True, 'reader_id': ident(),
                 'foreign_dependencies': [], 'schema_verified': True, 'producers_stopped': True,
                 'owned_seed_verified': True, 'rows': copy.deepcopy(self.rows), 'head': head,
                 'audit_cursor': len(self.audit), 'audit_history_sha256': D.sha(self.audit)}
        if point == 'before':
            self.before[phase] = copy.deepcopy(value)
        else:
            before = self.before[phase]
            value.update(retained_before_audit_sha256=D.sha(self.audit[:before['audit_cursor']]),
                         writes=copy.deepcopy(self.audit[before['audit_cursor']:] if phase == 'workspace' else self.subject_writes),
                         subject_writes_origin='independent_original_observer')
        return self.proof('measurement', value, phase, point)

    def terminal(self, scope, phase, events, lifecycle):
        self.calls.append((phase, 'terminal'))
        if self.fail_terminal == phase: raise RuntimeError('synthetic terminal')
        return self.proof('terminal', {'scope_sha256': D.sha(scope), 'complete': True, 'phase': phase,
            'events_sha256': D.sha({'sql': events, 'lifecycle': lifecycle}),
            'server_terminal': True, 'unknown_dispatches': 0}, phase)

    def save(self, name, raw):
        self.calls.append(('save', name))
        if self.fail_save and self.fail_save in name: raise OSError('synthetic evidence')
        if name in self.saved: raise AssertionError('immutable evidence overwritten')
        self.saved[name] = raw
        return hashlib.sha256(raw).hexdigest()

    def connect(self):
        self.calls.append('connect')
        owner = self
        class DB:
            def __init__(self): self.closed = False; self.tx = None; self.ordinal = len(owner.connections)+1
            def execute(self, query, parameters=None):
                owner.dispatches.append((query, copy.deepcopy(parameters)))
                ordinal = len(owner.dispatches)
                if ordinal == owner.fail_at: raise owner.driver_error
                if query == 'ROLLBACK' and owner.fail_rollback: raise ValueError('synthetic rollback')
                result = self.perform(query, parameters)
                if ordinal == owner.fail_after: raise owner.driver_error
                return result
            def perform(self, query, params):
                if query == 'BEGIN':
                    self.tx = copy.deepcopy((owner.rows, owner.audit, owner.subject_writes))
                elif query == 'COMMIT':
                    owner.rows, owner.audit, owner.subject_writes = self.tx
                    self.tx = None
                elif query == 'ROLLBACK': self.tx = None
                elif query == D.LOCK:
                    return Row([{'id': uuid.UUID(owner.workspace), 'fixture_run': uuid.UUID(owner.binding['run_id']),
                                 'member_id': uuid.UUID(owner.actors['b']), 'owner_id': uuid.UUID(owner.actors['b'])}])
                elif query == D.BIND:
                    if params != [owner.ctx['claims']['b']['session_id'],
                                   json.dumps(owner.ctx['claims']['b']), owner.request]:
                        raise AssertionError('wrong audit actor/session/request')
                elif query in D.DELETE.values() or query == D.SUBJECT_DELETE:
                    table = next((t for t, q in D.DELETE.items() if q == query), 'subjects')
                    if table == 'subjects':
                        if params != [sorted(owner.actors.values())]: raise AssertionError('broad subject delete')
                    elif params != [owner.workspace, owner.workspace, owner.binding['run_id'], owner.actors['b']]:
                        raise AssertionError('broad workspace delete')
                    keys = self.tx[0][table]
                    writes = self.tx[2] if table == 'subjects' else self.tx[1]
                    for key in keys:
                        writes.append({'workspace_id': owner.workspace, 'request_id': owner.request,
                            'table_name': D.SCHEMA+'.'+table, 'operation': 'DELETE', 'key_sha': D.key_sha(key),
                            'actor_sha': hashlib.sha256(owner.actors['b'].encode()).hexdigest(), 'xid': str(100+self.ordinal)})
                    self.tx[0][table] = []
                    return Row([{'id' if table == 'workspaces' else 'workspace_id': uuid.UUID(owner.workspace)} for _ in keys])
                elif query == D.AUDIT:
                    result = copy.deepcopy(self.tx[1][params[0]:])
                    if owner.bad_audit: result[0]['key_sha'] = '0'*64
                    # psycopg returns UUID instances; adapter must serialize metadata.
                    for row in result:
                        row['workspace_id'] = uuid.UUID(row['workspace_id'])
                        row['request_id'] = uuid.UUID(row['request_id'])
                    return Row(result)
                else: raise AssertionError('unknown query')
                return Row()
            def close(self):
                self.closed = True
                if owner.fail_close: raise ValueError('synthetic close')
        result = DB()
        self.connections.append(result)
        return result

    def providers(self):
        def verify_sources(scope, pins):
            self.calls.append('sources')
            return self.source_ok and pins == D.PINNED
        return {'verify_sources': verify_sources, 'admit': self.admission, 'measure': self.measure,
                'terminal': self.terminal,
                'verify_original': lambda kind, value: self.originals.get(value['reference']) == value,
                'observer': self.events.append, 'lifecycle_observer': self.life.append,
                'save_new': self.save, 'read_back': lambda name: self.saved[name]}

    def make(self, providers=None, connect=None):
        return D.DependencyCleanup(binding=self.binding, workspace=self.workspace, actors=self.actors,
            cleanup_request=self.request, protocol=protocol, connect=connect or self.connect,
            providers=providers or self.providers())

    def run(self, adapter=None):
        adapter = adapter or self.make()
        return adapter(self.ctx, self.workspace, allow_fixture_delete=True)


class Tests(unittest.TestCase):
    def test_import_constructor_and_costs_have_no_provider_io(self):
        f = Fake(); f.make(); D.costs()
        self.assertEqual(f.calls, [])
        tree = ast.parse((HERE/'dependency_cleanup.py').read_text(encoding='utf-8'))
        imports = [n for n in tree.body if isinstance(n, (ast.Import, ast.ImportFrom))]
        self.assertTrue(all(isinstance(n, ast.Import) and all(a.name in
            {'collections','copy','hashlib','json','re','threading','uuid'} for a in n.names) for n in imports))

    def test_pins_and_exact_original_query_expressions(self):
        for path, digest in D.PINNED.items():
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(), digest)
        originals = set()
        for file in ('selected_security.py', 'selected_integration_backend.py', 'registration_database.py'):
            tree = ast.parse((ROOT/file).read_text(encoding='utf-8'))
            for node in ast.walk(tree):
                if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == 'execute':
                    for table, column in (('requests','workspace_id'),('revisions','workspace_id'),('workspaces','id')):
                        try:
                            expression = ast.Expression(node.args[0])
                            value = eval(compile(expression, file, 'eval'), {'__builtins__': {}},
                                         {'SCHEMA': D.SCHEMA, 'table': table, 'column': column})
                            if type(value) is str: originals.add(value)
                        except (NameError, TypeError, IndexError, AttributeError): pass
        self.assertTrue({D.LOCK, D.BIND, D.AUDIT, D.SUBJECT_DELETE, *D.DELETE.values()} <= originals)
        self.assertNotIn('delete from '+D.SCHEMA+'.audit', '\n'.join(D.DELETE.values())+D.SUBJECT_DELETE)
        schema = (ROOT/'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql').read_text()
        self.assertNotIn('delete on fmz6e_integration_private.subjects', schema)

    def test_success_preserves_delete_evidence_and_never_grants_auth_cleanup(self):
        f = Fake(); adapter = f.make(); result = f.run(adapter)
        self.assertTrue(result['complete'] and result['audit_preserved'])
        self.assertFalse(result['READY'] or result['auth_cleanup_allowed'])
        self.assertEqual(f.rows, {t: [] for t in f.rows})
        self.assertEqual(len(f.audit), 4)
        self.assertEqual(len(f.subject_writes), 4)
        workspace = json.loads(f.saved[f.request+'-workspace-delete-audit.json'])
        subjects = json.loads(f.saved[f.request+'-subjects-verified.json'])
        self.assertEqual(workspace['rows'], f.audit)
        self.assertEqual(subjects['delete_writes'], f.subject_writes)
        self.assertEqual(hashlib.sha256(f.saved[f.request+'-result.json']).hexdigest(), result['reference'])
        self.assertEqual(result['dependency_scope_sha256'], D.sha({'run_id': f.binding['run_id'],
                          'workspace': f.workspace, 'actors': f.actors}))
        self.assertTrue(all(c.closed for c in f.connections))
        self.assertEqual(len(f.dispatches), 12)
        self.assertEqual(len(f.connections), 2)
        self.assertEqual(sum(e['phase'] == 'started' for e in f.events), 12)
        self.assertEqual([q for q, _ in f.dispatches].count('COMMIT'), 2)
        self.assertIsNone(D.costs()['full_bound'])
        self.assertEqual(D.costs()['component_reservation'], 14)

    def test_missing_any_admission_requirement_stops_before_connection(self):
        fields = ('execution_authorized', 'complete_budget', 'same_bootstrap_lifetime', 'producers_stopped',
                  'before_after_complete', 'exact_m45_schema', 'owned_seed_verified',
                  'subject_write_observer_ready', 'exclusive_dependency_scope')
        for field in fields:
            with self.subTest(field=field):
                f = Fake()
                f.change = lambda kind, phase, point, v: v.update({field: False}) if kind == 'admission' else None
                with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_admission_'+field): f.run()
                self.assertEqual(f.connections, [])

    def test_source_or_original_proof_rejection_prevents_mutation(self):
        f = Fake(); f.source_ok = False
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_sources'): f.run()
        self.assertFalse(f.connections)
        f = Fake(); p = f.providers(); p['verify_original'] = lambda *a: False
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_admission_original'): f.run(f.make(p))
        self.assertFalse(f.connections)

    def test_wrong_workspace_actor_scope_or_delete_flag_never_connects(self):
        for mode in ('workspace', 'actor', 'flag'):
            f = Fake(); adapter = f.make()
            if mode == 'actor': f.ctx['claims']['trainer']['sub'] = ident()
            with self.assertRaises(D.CleanupBlocked):
                adapter(f.ctx, ident() if mode == 'workspace' else f.workspace, allow_fixture_delete=mode != 'flag')
            self.assertFalse(f.connections)

    def test_before_inventory_never_adopts_foreign_or_duplicate_keys(self):
        def change_subject(v): v['rows']['subjects'][0][0] = ident()
        def change_workspace(v): v['head']['fixture_run'] = ident()
        def change_owner(v): v['head']['owner_id'] = ident()
        def duplicate(v): v['rows']['requests'] *= 2
        def foreign_dependency(v): v['foreign_dependencies'] = [ident()]
        def missing_seed(v): v['owned_seed_verified'] = False
        for mutate in (change_subject, change_workspace, change_owner, duplicate, foreign_dependency, missing_seed):
            f = Fake()
            f.change = lambda k, p, q, v: mutate(v) if (k,p,q) == ('measurement','workspace','before') else None
            with self.assertRaises(D.CleanupBlocked): f.run()
            self.assertFalse(f.connections)

    def test_same_count_wrong_pk_audit_rolls_back_and_keeps_original_delete_record(self):
        f = Fake(); f.bad_audit = True; original = copy.deepcopy(f.rows)
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_audit_writeset'): f.run()
        self.assertEqual(f.rows, original)
        self.assertIn(f.request+'-workspace-delete-audit.json', f.saved)
        self.assertIn(('workspace','after'), f.calls)
        self.assertIn(('workspace','terminal'), f.calls)
        self.assertFalse(any(q == D.SUBJECT_DELETE for q, _ in f.dispatches))

    def test_each_of_twelve_dispatch_failures_closes_and_preserves_primary(self):
        for fail_at in range(1, 13):
            with self.subTest(fail_at=fail_at):
                f = Fake(); f.fail_at = fail_at
                with self.assertRaises(OSError) as got: f.run()
                self.assertIs(got.exception, f.driver_error)
                self.assertTrue(all(c.closed for c in f.connections))
                self.assertLessEqual(len(f.dispatches), 13)
                self.assertIn(('workspace' if fail_at <= 8 else 'subjects', 'after'), f.calls)
                self.assertIn(('workspace' if fail_at <= 8 else 'subjects', 'terminal'), f.calls)
                self.assertNotIn(f.request+'-result.json', f.saved)

    def test_commit_ack_lost_never_retries_or_promotes_even_when_rows_absent(self):
        for position in (8, 12):
            f = Fake(); f.fail_after = position; adapter = f.make()
            with self.assertRaises(OSError) as got: f.run(adapter)
            self.assertIs(got.exception, f.driver_error)
            self.assertEqual(adapter.diagnostics()['status'], 'INCOMPLETE')
            prior_calls = copy.deepcopy(f.calls)
            with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_single_use'): f.run(adapter)
            self.assertEqual(f.calls, prior_calls)
            self.assertEqual([q for q, _ in f.dispatches].count('COMMIT'), 1 if position == 8 else 2)

    def test_secondary_rollback_close_after_and_terminal_failures_do_not_replace_primary(self):
        f = Fake(); f.fail_at = 4; f.fail_rollback = f.fail_close = True
        f.fail_measure = ('workspace','after'); f.fail_terminal = 'workspace'; f.fail_save = 'failure'
        with self.assertRaises(OSError) as got: f.run()
        self.assertIs(got.exception, f.driver_error)
        self.assertTrue(f.connections[0].closed)
        phases = {x['phase'] for x in protocol.secondary_failures(got.exception)}
        self.assertTrue({'rollback','connection_close','cleanup_after','cleanup_terminal','cleanup_failure_record'} <= phases)

    def test_missing_after_or_terminal_never_starts_subject_cleanup(self):
        for missing in ('after','terminal'):
            f = Fake()
            if missing == 'after': f.fail_measure = ('workspace','after')
            else: f.fail_terminal = 'workspace'
            with self.assertRaises((TimeoutError, RuntimeError)): f.run()
            self.assertIn(('workspace','after'), f.calls)
            self.assertIn(('workspace','terminal'), f.calls)
            self.assertFalse(any(q == D.SUBJECT_DELETE for q, _ in f.dispatches))
            self.assertEqual(len(f.rows['subjects']), 4)

    def test_lost_subject_delete_evidence_does_not_claim_cleanup_success(self):
        for mutate in (lambda v: v.update(writes=[]), lambda v: v.pop('subject_writes_origin'),
                       lambda v: v.update(retained_before_audit_sha256='0'*64)):
            f = Fake(); adapter = f.make()
            f.change = lambda k,p,q,v: mutate(v) if (k,p,q) == ('measurement','subjects','after') else None
            with self.assertRaises(D.CleanupBlocked): f.run(adapter)
            self.assertEqual(adapter.diagnostics()['status'], 'INCOMPLETE')
            self.assertFalse(adapter.diagnostics()['auth_cleanup_allowed'])
            self.assertIn(f.request+'-subjects-after-reference.json', f.saved)
            self.assertNotIn(f.request+'-result.json', f.saved)

    def test_evidence_save_failure_before_commit_rolls_back_and_still_measures(self):
        f = Fake(); original = copy.deepcopy(f.rows); f.fail_save = 'workspace-delete-audit'
        with self.assertRaises(OSError): f.run()
        self.assertEqual(f.rows, original)
        self.assertIn(('workspace','after'), f.calls)
        self.assertIn(('workspace','terminal'), f.calls)
        self.assertIn('ROLLBACK', [q for q, _ in f.dispatches])

    def test_independent_read_and_terminal_binding_cannot_be_substituted(self):
        for field, value in (('independent_connection', False), ('server_terminal', False),
                             ('before_reference', '0'*64), ('scope_sha256', '0'*64)):
            f = Fake()
            f.change = lambda k,p,q,v: v.update({field:value}) if (k,p,q) == ('measurement','workspace','after') else None
            with self.assertRaises(D.CleanupBlocked): f.run()
            self.assertFalse(any(q == D.SUBJECT_DELETE for q, _ in f.dispatches))
        f = Fake()
        f.change = lambda k,p,q,v: v.update(events_sha256='0'*64) if k == 'terminal' else None
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_terminal_unproven'): f.run()

    def test_reader_reuse_and_between_phase_drift_fail_closed(self):
        fixed = ident()
        for mode in ('reader', 'drift'):
            f = Fake()
            def change(kind, phase, point, value):
                if kind == 'measurement' and mode == 'reader': value['reader_id'] = fixed
                if (kind,phase,point) == ('measurement','subjects','before') and mode == 'drift':
                    value['audit_history_sha256'] = '0'*64
            f.change = change
            with self.assertRaises(D.CleanupBlocked): f.run()
            self.assertFalse(any(q == D.SUBJECT_DELETE for q, _ in f.dispatches))

    def test_single_use_success_replay_has_no_provider_calls_and_keeps_receipt(self):
        f = Fake(); adapter = f.make(); f.run(adapter); before = copy.deepcopy(f.calls)
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_single_use'): f.run(adapter)
        self.assertEqual(f.calls, before)
        self.assertEqual(adapter.diagnostics()['status'], 'VERIFIED_DEPENDENCY_CLEANUP')

    def test_connect_and_close_failures_still_measure_and_never_promote(self):
        for mode in ('connect', 'close'):
            f = Fake()
            def no_connection(): raise f.driver_error
            adapter = f.make(connect=no_connection) if mode == 'connect' else f.make()
            f.fail_close = mode == 'close'
            with self.assertRaises((OSError, ValueError)) as got: f.run(adapter)
            if mode == 'connect': self.assertIs(got.exception, f.driver_error)
            else: self.assertTrue(f.connections[0].closed)
            self.assertIn(('workspace','after'), f.calls)
            self.assertIn(('workspace','terminal'), f.calls)
            self.assertFalse(any(q == D.SUBJECT_DELETE for q, _ in f.dispatches))
            self.assertEqual(adapter.diagnostics()['status'], 'INCOMPLETE')

    def test_recorder_before_dispatch_failure_keeps_attempt_and_primary(self):
        f = Fake(); providers = f.providers(); first = RuntimeError('synthetic recorder')
        def observer(event):
            f.events.append(event)
            if event['phase'] == 'started' and event['ordinal'] == 4: raise first
        providers['observer'] = observer
        with self.assertRaises(RuntimeError) as got: f.run(f.make(providers))
        self.assertIs(got.exception, first)
        self.assertTrue(all(c.closed for c in f.connections))
        failure = json.loads(f.saved[f.request+'-failure.json'])
        self.assertTrue(any(e['phase'] == 'started' and e['ordinal'] == 4 for e in failure['sql_events']))
        self.assertFalse(any(q in D.DELETE.values() for q, _ in f.dispatches))

    def test_durable_delete_audit_readback_mismatch_rolls_back(self):
        f = Fake(); providers = f.providers(); original = copy.deepcopy(f.rows)
        providers['read_back'] = lambda name: b'corrupt' if name.endswith('workspace-delete-audit.json') else f.saved[name]
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_evidence_readback'): f.run(f.make(providers))
        self.assertEqual(f.rows, original)
        self.assertIn(('workspace','after'), f.calls)
        self.assertIn(('workspace','terminal'), f.calls)

    def test_parallel_reentry_cannot_trigger_second_cleanup(self):
        f = Fake(); providers = f.providers(); attempted = []
        def measure(scope, phase, point, before):
            if not attempted:
                attempted.append(True)
                with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_parallel'): f.run(adapter)
            return f.measure(scope, phase, point, before)
        providers['measure'] = measure
        adapter = f.make(providers)
        f.run(adapter)
        self.assertEqual(len(f.connections), 2)
        self.assertEqual(len(f.dispatches), 12)

    def test_writer_connection_reuse_and_locked_owner_change_are_rejected(self):
        f = Fake(); original_connect = f.connect
        def reuse(): return original_connect() if not f.connections else f.connections[0]
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_connection_reused'): f.run(f.make(connect=reuse))
        self.assertEqual(len(f.rows['subjects']), 4)
        self.assertTrue(f.connections[0].closed)
        f = Fake(); original_connect = f.connect
        def wrong_owner():
            db = original_connect(); execute = db.execute
            def changed(query, params=None):
                value = execute(query, params)
                if query == D.LOCK: value.value[0]['owner_id'] = ident()
                return value
            db.execute = changed
            return db
        with self.assertRaisesRegex(D.CleanupBlocked, 'cleanup_locked_ownership'): f.run(f.make(connect=wrong_owner))
        self.assertFalse(any(q in D.DELETE.values() for q, _ in f.dispatches))


if __name__ == '__main__': unittest.main()
