"""Opt-in exact registration12-B dependency cleanup; no execution on import/init.

Original M45 workspace DELETE/audit and subject DELETE templates only. M45 does
NOT audit subjects: a separately admitted original subject write observer is
mandatory before any mutation. This module cannot supply that missing provider,
create admission, delete Auth accounts or turn driver.close into terminal proof.
"""
import collections
import copy
import hashlib
import json
import re
import threading
import uuid

SCHEMA = 'fmz6e_integration_private'
ROLES = ('a', 'b', 'trainer', 'outsider')
PINNED = {
    'selected_security.py': '2a6671fa412edc836249722a4f971e6f1d2ad2cbc262184eee8e781ebe43b98f',
    'selected_integration_backend.py': 'd616620cbd301615574e7f85dcc7ee35d3fceb3fb584ea7488821fa5d2b836b1',
    'registration_database.py': 'ce48b88dea583596f7b3f088a5b9fab61a84ed5a20511f4e2a494f1db62e1317',
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'registration12_consumer_v1/consumer.py': '7a987acb2e87736f48fd414bb7468ae38d7a6886ca863142193e1d6aaa7604b5',
    'registration12_cleanup_v1/guard.py': 'cd16291558a72e6b4808a90a594451b607e3243bd4109ee26a6467989a9f5cec',
    'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql': '51953e164c2431299bf8825d08e30fe776434a99c8766a9e1faeb3c956d05b0d',
}
# Exact templates reused from selected_integration_backend / selected_security.
LOCK = 'select id,fixture_run,member_id,owner_id from '+SCHEMA+'.workspaces where id=any(%s::uuid[]) order by id for update'
BIND = "select set_config('fmz6e.verified_session',%s,true),set_config('request.jwt.claims',%s,true),set_config('fmz6e.request_id',%s,true)"
DELETE = {table: 'delete from '+SCHEMA+'.'+table+' where '+column+'=%s and exists(select 1 from '+SCHEMA+'.workspaces w where w.id=%s and w.fixture_run=%s and w.member_id=%s) returning '+column
          for table, column in (('requests', 'workspace_id'), ('revisions', 'workspace_id'), ('workspaces', 'id'))}
AUDIT = 'select workspace_id,request_id,table_name,operation,key_sha,actor_sha,xid from '+SCHEMA+'.audit where id>%s order by id limit 257'
# Original registration_database cleanup; no pretend RETURNING/audit trigger.
SUBJECT_DELETE = 'delete from '+SCHEMA+'.subjects where user_id=any(%s::uuid[])'


class CleanupBlocked(RuntimeError):
    pass


def need(condition, code):
    if not condition:
        raise CleanupBlocked(code)


def uid(value):
    try:
        return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError):
        return False


def sha(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     allow_nan=False).encode()).hexdigest()


def key_sha(key):
    # M45 observe(): jsonb_build_array(...)::text uses comma-space separators.
    return hashlib.sha256(json.dumps(key).encode()).hexdigest()


def costs():
    return {'schema': 'registration12-dependency-cleanup-cost-v1',
        'workspace': {'normal_explicit_sql': 8, 'capacity_with_uncertain_commit_rollback': 9},
        'subjects': {'normal_explicit_sql': 4, 'capacity_with_uncertain_commit_rollback': 5},
        'normal_explicit_sql': 12, 'component_reservation': 14,
        'largest_explicit_failure_path': 13,
        'normal_connect_attempts': 2, 'normal_driver_close_attempts': 2,
        'independent_measure_calls': 4, 'independent_terminal_calls': 2,
        'auth_http_dispatched_here': 0,
        'provider_sql': None, 'native_connect_close_cost': None,
        'subject_observer_setup_and_teardown': None, 'internal_sql': None,
        'wal': None, 'full_bound': None, 'complete_budget': False}


class DependencyCleanup:
    """Explicit providers, no defaults. Same instance admits at most one call.

    providers: verify_sources(scope,pins), admit(scope,costs),
    measure(scope,phase,point,before_reference), terminal(scope,phase,events,lifecycle),
    verify_original(kind,proof), observer(event), lifecycle_observer(event),
    save_new(name,bytes), read_back(name). None is called during construction.
    All evidence belongs to this run/workspace/four actors/cleanup request.
    Independent measure/terminal providers retain their own original records.
    """
    def __init__(self, *, binding, workspace, actors, cleanup_request, protocol,
                 connect, providers):
        need(type(binding) is dict and set(binding) ==
             {'run_id', 'source_commit', 'source_sha256', 'register_sha256'}, 'cleanup_binding')
        need(uid(binding['run_id']) and uid(workspace) and uid(cleanup_request), 'cleanup_ids')
        need(type(binding['source_commit']) is str and re.fullmatch('[a-f0-9]{40}', binding['source_commit']) and
             all(type(binding[k]) is str and re.fullmatch('[a-f0-9]{64}', binding[k])
                 for k in ('source_sha256', 'register_sha256')), 'cleanup_source_binding')
        need(type(actors) is dict and set(actors) == set(ROLES) and
             all(uid(a) for a in actors.values()) and len(set(actors.values())) == 4, 'cleanup_actors')
        required = ('verify_sources', 'admit', 'measure', 'terminal', 'verify_original',
                    'observer', 'lifecycle_observer', 'save_new', 'read_back')
        need(callable(connect) and all(callable(getattr(protocol, n, None)) for n in ('transaction', '_secondary'))
             and type(providers) is dict and set(providers) == set(required) and
             all(callable(providers[n]) for n in required), 'cleanup_providers')
        self.binding = copy.deepcopy(binding)
        self.scope = {'binding': copy.deepcopy(binding), 'workspace': workspace,
                      'actors': dict(actors), 'cleanup_request': cleanup_request}
        self.protocol, self.connect, self.p = protocol, connect, dict(providers)
        self._lock = threading.Lock()
        self._used = False
        self._connections = []
        self._reader_ids = set()
        self._events, self._lifecycle = [], []
        self._refs = []
        self._last = None

    def __repr__(self):
        return '<DependencyCleanup single-use exact-owned M45 no-Auth-delete>'

    def _proof(self, kind, value):
        need(type(value) is dict and value.get('scope_sha256') == sha(self.scope) and
             value.get('complete') is True and type(value.get('reference')) is str and
             re.fullmatch('[a-f0-9]{64}', value['reference']), 'cleanup_'+kind+'_binding')
        need(self.p['verify_original'](kind, copy.deepcopy(value)) is True, 'cleanup_'+kind+'_original')
        return value

    def _save(self, label, value):
        raw = (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)+'\n').encode()
        need(len(raw) <= 262144, 'cleanup_evidence_size')
        digest = hashlib.sha256(raw).hexdigest()
        name = self.scope['cleanup_request']+'-'+label+'.json'
        need(self.p['save_new'](name, raw) == digest and self.p['read_back'](name) == raw,
             'cleanup_evidence_readback')
        self._refs.append(digest)
        return digest

    def _observe(self, event):
        self._events.append(copy.deepcopy(event))  # Keep the attempt even if recorder fails.
        self.p['observer'](copy.deepcopy(event))

    def _life(self, event):
        self._lifecycle.append(copy.deepcopy(event))
        self.p['lifecycle_observer'](copy.deepcopy(event))

    def _connect(self):
        connection = self.connect()
        # A writer may never be reused across transactions. No retry/fallback.
        if any(connection is prior for prior in self._connections):
            raise CleanupBlocked('cleanup_connection_reused')
        self._connections.append(connection)
        return connection

    def _measure(self, phase, point, before=None):
        value = self.p['measure'](copy.deepcopy(self.scope), phase, point,
                                  before['reference'] if before is not None else None)
        # Preserve provider's original reference before interpreting its contents.
        if type(value) is dict and type(value.get('reference')) is str and re.fullmatch('[a-f0-9]{64}', value['reference']):
            self._save(phase+'-'+point+'-reference', {'scope_sha256': sha(self.scope), 'reference': value['reference']})
        value = self._proof('measurement', value)
        need(value.get('phase') == phase and value.get('point') == point and
             value.get('before_reference') == (before['reference'] if before is not None else None), 'cleanup_measure_pair')
        need(value.get('independent_connection') is True and value.get('server_terminal') is True and
             value.get('transaction_read_only') is True and uid(value.get('reader_id')) and
             value['reader_id'] not in self._reader_ids, 'cleanup_measure_independent')
        self._reader_ids.add(value['reader_id'])
        need(value.get('foreign_dependencies') == [] and value.get('schema_verified') is True and
             value.get('producers_stopped') is True, 'cleanup_dependency_scope')
        rows = value.get('rows')
        need(type(rows) is dict and set(rows) == {'workspaces', 'requests', 'revisions', 'subjects'}, 'cleanup_rows_shape')
        need(all(type(v) is list for v in rows.values()), 'cleanup_rows_shape')
        for table, keys in rows.items():
            need(len(keys) <= 256 and len({json.dumps(k) for k in keys}) == len(keys), 'cleanup_duplicate_keys')
            for key in keys:
                need(type(key) is list, 'cleanup_key_shape')
                if table == 'subjects':
                    need(len(key) == 1 and key[0] in self.scope['actors'].values(), 'cleanup_subject_scope')
                else:
                    need(len(key) == (1 if table == 'workspaces' else 2) and key[0] == self.scope['workspace'], 'cleanup_workspace_scope')
                    if table == 'requests': need(uid(key[1]), 'cleanup_request_key')
                    if table == 'revisions': need(type(key[1]) is int and 0 <= key[1] <= 250, 'cleanup_revision_key')
        need(type(value.get('audit_cursor')) is int and value['audit_cursor'] >= 0 and
             type(value.get('audit_history_sha256')) is str and re.fullmatch('[a-f0-9]{64}', value['audit_history_sha256']),
             'cleanup_audit_baseline')
        return copy.deepcopy(value)

    def _audit(self, rows, expected):
        need(type(rows) is list and len(rows) <= 256, 'cleanup_audit_rows')
        actual = []
        for row in rows:
            need(type(row) is dict and set(row) ==
                 {'workspace_id', 'request_id', 'table_name', 'operation', 'key_sha', 'actor_sha', 'xid'}, 'cleanup_audit_shape')
            need(str(row['workspace_id']) == self.scope['workspace'] and
                 str(row['request_id']) == self.scope['cleanup_request'] and row['operation'] == 'DELETE' and
                 row['actor_sha'] == hashlib.sha256(self.scope['actors']['b'].encode()).hexdigest() and
                 type(row['xid']) is str and re.fullmatch('[1-9][0-9]*', row['xid']), 'cleanup_audit_binding')
            actual.append((row['table_name'], row['key_sha']))
        need(collections.Counter(actual) == collections.Counter(expected) and
             len({r['xid'] for r in rows}) == 1, 'cleanup_audit_writeset')

    def _phase(self, phase, claims, expected_before=None):
        before = self._measure(phase, 'before')
        if expected_before is not None:
            need(before['rows'] == expected_before['rows'] and
                 before['audit_history_sha256'] == expected_before['audit_history_sha256'], 'cleanup_between_phases')
        rows = before['rows']
        subjects = [[a] for a in sorted(self.scope['actors'].values())]
        need(sorted(rows['subjects']) == subjects, 'cleanup_owned_subjects_missing')
        if phase == 'workspace':
            need(rows['workspaces'] == [[self.scope['workspace']]] and
                 len(rows['requests'])+len(rows['revisions'])+1 <= 256, 'cleanup_owned_workspace_missing')
            head = {'id': self.scope['workspace'], 'fixture_run': self.binding['run_id'],
                    'member_id': self.scope['actors']['b'], 'owner_id': self.scope['actors']['b'],
                    'trainer_id': None, 'route': 'B'}
            need(before.get('head') == head, 'cleanup_head_ownership')
        else:
            need(not any(rows[t] for t in ('workspaces', 'requests', 'revisions')), 'cleanup_children_remain')
        # The provider must have independently verified seed PK ownership, not
        # merely that these known actors happen to have rows with the same keys.
        need(before.get('owned_seed_verified') is True, 'cleanup_seed_ownership')
        expected = [(SCHEMA+'.'+table, key_sha(key)) for table in
                    (('requests', 'revisions', 'workspaces') if phase == 'workspace' else ('subjects',))
                    for key in rows[table]]
        event_start, life_start = len(self._events), len(self._lifecycle)
        primary = after = None
        actual_audit = []
        try:
            need(self.p['verify_sources'](copy.deepcopy(self.scope), dict(PINNED)) is True, 'cleanup_sources')
            self._save(phase+'-intent', {'scope_sha256': sha(self.scope), 'before': before['reference'],
                'expected_deletes': expected, 'status': 'INTENT_ONLY'})
            with self.protocol.transaction(self._connect, self._observe, 'registration12_cleanup_'+phase,
                                           lifecycle_observer=self._life) as db:
                if phase == 'workspace':
                    locked = db.execute(LOCK, [[self.scope['workspace']]]).fetchall()
                    target = {k: head[k] for k in ('id', 'fixture_run', 'member_id', 'owner_id')}
                    need(len(locked) == 1 and {k: str(v) for k, v in locked[0].items()} == target, 'cleanup_locked_ownership')
                db.execute(BIND, [claims['session_id'], json.dumps(claims), self.scope['cleanup_request']])
                if phase == 'workspace':
                    for table, query in DELETE.items():
                        column = 'id' if table == 'workspaces' else 'workspace_id'
                        deleted = db.execute(query, [self.scope['workspace'], self.scope['workspace'],
                                                    self.binding['run_id'], self.scope['actors']['b']]).fetchall()
                        need(len(deleted) == len(rows[table]) and all(set(r) == {column} and
                             str(r[column]) == self.scope['workspace'] for r in deleted), 'cleanup_delete_count')
                    audit_rows = db.execute(AUDIT, [before['audit_cursor']]).fetchall()
                    need(type(audit_rows) is list and all(type(r) is dict for r in audit_rows), 'cleanup_audit_shape')
                    actual_audit = [{k: str(v) for k, v in row.items()} for row in audit_rows]
                    # Durable original delete evidence BEFORE evaluating/committing.
                    self._save(phase+'-delete-audit', {'scope_sha256': sha(self.scope), 'rows': actual_audit})
                    self._audit(actual_audit, expected)
                else:
                    db.execute(SUBJECT_DELETE, [sorted(self.scope['actors'].values())])
        except BaseException as error:
            primary = error
        # All after/terminal providers are attempted independently, even on an
        # unknown DELETE/COMMIT or a failed recorder. No replay or inferred success.
        terminal = None
        for kind in ('after', 'terminal'):
            try:
                if kind == 'after':
                    after = self._measure(phase, 'after', before)
                else:
                    terminal = self._proof('terminal', self.p['terminal'](copy.deepcopy(self.scope), phase,
                        copy.deepcopy(self._events[event_start:]), copy.deepcopy(self._lifecycle[life_start:])))
                    need(terminal.get('phase') == phase and terminal.get('events_sha256') ==
                         sha({'sql': self._events[event_start:], 'lifecycle': self._lifecycle[life_start:]}) and
                         terminal.get('server_terminal') is True and type(terminal.get('unknown_dispatches')) is int and
                         terminal['unknown_dispatches'] == 0, 'cleanup_terminal_unproven')
            except BaseException as error:
                if primary is None: primary = error
                else: self.protocol._secondary(primary, 'cleanup_'+kind, error)
        if primary is not None:
            raise primary
        wanted = copy.deepcopy(rows)
        for table in (('workspaces', 'requests', 'revisions') if phase == 'workspace' else ('subjects',)):
            wanted[table] = []
        need(after['rows'] == wanted and after.get('retained_before_audit_sha256') == before['audit_history_sha256'],
             'cleanup_after_or_audit_preservation')
        writes = after.get('writes')
        self._audit(writes, expected)
        if phase == 'workspace':
            need(collections.Counter(json.dumps(r, sort_keys=True) for r in writes) ==
                 collections.Counter(json.dumps(r, sort_keys=True) for r in actual_audit), 'cleanup_independent_audit_mismatch')
        else:
            # M45 has NO subject trigger. These four original rows must come
            # from an explicitly admitted independent write observer, not counts.
            need(after.get('subject_writes_origin') == 'independent_original_observer', 'cleanup_subject_audit_missing')
        self._save(phase+'-verified', {'scope_sha256': sha(self.scope), 'before': before['reference'],
            'after': after['reference'], 'terminal': terminal['reference'], 'delete_writes': writes})
        return after

    def __call__(self, ctx, workspace, *, allow_fixture_delete):
        need(self._lock.acquire(blocking=False), 'cleanup_parallel')
        if self._used:
            self._lock.release()
            raise CleanupBlocked('cleanup_single_use')
        primary = None
        try:
            self._used = True
            need(allow_fixture_delete is True and workspace == self.scope['workspace'], 'cleanup_scope')
            need(type(ctx) is dict and type(ctx.get('claims')) is dict and
                 set(ctx['claims']) == set(ROLES) and all(type(ctx['claims'][r]) is dict and
                 ctx['claims'][r].get('sub') == self.scope['actors'][r] and uid(ctx['claims'][r].get('session_id'))
                 for r in ROLES), 'cleanup_context_binding')
            need(self.p['verify_sources'](copy.deepcopy(self.scope), dict(PINNED)) is True, 'cleanup_sources')
            admission = self._proof('admission', self.p['admit'](copy.deepcopy(self.scope), costs()))
            for field in ('execution_authorized', 'complete_budget', 'same_bootstrap_lifetime',
                          'producers_stopped', 'before_after_complete', 'exact_m45_schema',
                          'owned_seed_verified', 'subject_write_observer_ready', 'exclusive_dependency_scope'):
                need(admission.get(field) is True, 'cleanup_admission_'+field)
            self._save('admission', {'scope_sha256': sha(self.scope), 'reference': admission['reference']})
            claims = {k: ctx['claims']['b'][k] for k in ('sub', 'session_id')}
            first = self._phase('workspace', claims)
            last = self._phase('subjects', claims, first)
            scope = {'run_id': self.binding['run_id'], 'workspace': workspace, 'actors': dict(self.scope['actors'])}
            result = {'binding': {**self.binding, 'step': 'cleanup_workspace', 'workspace': workspace},
                'complete': True, 'owned_workspaces_absent': True, 'owned_subjects_absent': True,
                'auth_fk_dependencies_absent': True, 'dependency_scope_sha256': sha(scope),
                'writeset_verified': True, 'after_verified': True, 'audit_preserved': True,
                'evidence_references': list(self._refs), 'last_after': last['reference'],
                'READY': False, 'auth_cleanup_allowed': False}
            result['reference'] = self._save('result', result)
            self._last = {'status': 'VERIFIED_DEPENDENCY_CLEANUP', 'reference': result['reference'],
                          'READY': False, 'auth_cleanup_allowed': False}
            return result
        except BaseException as error:
            primary = error
            self._last = {'status': 'INCOMPLETE', 'READY': False, 'auth_cleanup_allowed': False}
            try:
                self._save('failure', {'scope_sha256': sha(self.scope), 'status': 'INCOMPLETE',
                    'evidence_references': list(self._refs),
                    'sql_events': copy.deepcopy(self._events), 'lifecycle_events': copy.deepcopy(self._lifecycle)})
            except BaseException as secondary:
                self.protocol._secondary(primary, 'cleanup_failure_record', secondary)
            raise
        finally:
            self._lock.release()

    def diagnostics(self):
        return copy.deepcopy(self._last)
