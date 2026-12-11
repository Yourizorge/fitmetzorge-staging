"""Fresh bounded M45 dependency inventory. No default IO/provider or cleanup.

An inventory is NOT a seed/ownership/FK/terminal or subject-write attestation.
Only independently verified original providers can complete the cleanup measure
contract. M45 has no subject audit trigger and no actor-reference indexes.
"""
import copy
import hashlib
import json
import re
import threading
import uuid

SCHEMA = 'fmz6e_integration_private'
ROLES = ('a', 'b', 'trainer', 'outsider')
ORDER = (('workspace', 'before'), ('workspace', 'after'), ('subjects', 'before'), ('subjects', 'after'))
PINNED = {
    'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql': '51953e164c2431299bf8825d08e30fe776434a99c8766a9e1faeb3c956d05b0d',
    'selected_security.py': '2a6671fa412edc836249722a4f971e6f1d2ad2cbc262184eee8e781ebe43b98f',
    'registration_database.py': 'ce48b88dea583596f7b3f088a5b9fab61a84ed5a20511f4e2a494f1db62e1317',
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'registration12_host_v1/dependency_cleanup.py': '4245498173e4efa0746fc7af5f131d78fa53c3c8677060c2bb3729ecc82ed46a',
}
BEGIN = 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'
SHOW = 'SHOW transaction_read_only'
HEAD = 'select id,fixture_run,member_id,owner_id,trainer_id,route from '+SCHEMA+'.workspaces where id=%s limit 2'
REQUESTS = 'select workspace_id,request_id,actor_id,version from '+SCHEMA+'.requests where workspace_id=%s order by request_id limit %s'
REVISIONS = 'select workspace_id,version,request_id from '+SCHEMA+'.revisions where workspace_id=%s order by version limit %s'
SUBJECTS = 'select user_id,synthetic,enabled from '+SCHEMA+'.subjects where user_id=any(%s::uuid[]) order by user_id limit 5'
# CASE emits NULL (which is rejected), never truncated evidence. SQL bounds the
# wire width BEFORE fetch, including corrupt/unexpected unbounded text columns.
AUDIT = ('select id,fixture_run,workspace_id,request_id,'
    "case when octet_length(actor_sha)<=64 and actor_sha ~ '^[a-f0-9]{64}$' then actor_sha end actor_sha,"
    "case when octet_length(xid)<=20 and xid ~ '^[1-9][0-9]{0,19}$' then xid end xid,"
    "case when octet_length(table_name)<=64 and table_name in ('"+SCHEMA+".workspaces','"+SCHEMA+".requests','"+SCHEMA+".revisions') then table_name end table_name,"
    "case when octet_length(operation)<=6 and operation in ('INSERT','UPDATE','DELETE') then operation end operation,"
    "case when octet_length(key_sha)<=64 and key_sha ~ '^[a-f0-9]{64}$' then key_sha end key_sha,"
    'extract(epoch from at)::text at_epoch from '+SCHEMA+'.audit '
    'where workspace_id=%s order by id limit %s')
QUERIES = (HEAD, REQUESTS, REVISIONS, SUBJECTS, AUDIT)


class MeasurementBlocked(RuntimeError):
    pass


ERROR_STAGES = frozenset((
    'scope', 'original_readback', 'source_verify', 'authorize', 'schema_seed',
    'schema_seed_verify_original', 'connect_charge', 'connect', 'session',
    'sql_begin', 'sql_show', 'sql_head', 'sql_requests', 'sql_revisions',
    'sql_subjects', 'sql_audit', 'inventory_validate', 'rollback', 'close_charge',
    'close', 'terminal', 'terminal_verify_original', 'attest',
    'attestation_verify_original', 'attestation_validate', 'source_reverify',
) + tuple(kind+'_'+step for kind in ('intent','inventory','observation','result','failure')
          for step in ('serialize','save','readback')))


def failure_metadata(error, stage):
    # Never call str(error), or export arbitrary provider class names/arguments.
    code = error.args[0] if type(error) is MeasurementBlocked and len(error.args) == 1 else None
    safe = type(code) is str and len(code) <= 96 and re.fullmatch(r'measurement_[a-z_]+', code) is not None
    classes = {cls: cls.__name__ for cls in (MeasurementBlocked, TimeoutError, OSError,
        ValueError, TypeError, KeyError, RuntimeError, AssertionError, FileExistsError,
        KeyboardInterrupt, SystemExit)}
    return {'stage':stage if stage in ERROR_STAGES else 'unknown',
            'error_type':code if safe else 'provider_failure',
            'error_class':classes.get(type(error), 'BaseException')}


def need(condition, code):
    if not condition: raise MeasurementBlocked(code)


def uid(value):
    try: return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError): return False


def raw(value):
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False)+'\n').encode()


def sha(value):
    # Match the existing consumer/cleanup scope and history digest convention.
    return hashlib.sha256(raw(value)[:-1]).hexdigest()


def is_hash(value):
    return type(value) is str and re.fullmatch('[a-f0-9]{64}', value) is not None


def pk_hash(key):
    return hashlib.sha256(json.dumps(key).encode()).hexdigest()


def costs(row_limit=256, audit_limit=256, byte_limit=524288):
    need(type(row_limit) is int and 1 <= row_limit <= 256 and
         type(audit_limit) is int and 1 <= audit_limit <= 256, 'measurement_row_limit')
    # Conservative metadata envelope from fixed typed/projection widths. Includes
    # overflow sentinel rows and 16 KiB for bindings, protocol and reference data.
    envelope = 16384 + 2*512 + 2*(row_limit+1)*256 + 5*256 + (audit_limit+1)*768
    need(type(byte_limit) is int and envelope <= byte_limit <= 524288, 'measurement_byte_reservation')
    return {'normal_explicit_sql_per_sample': 8, 'explicit_sql_capacity_per_sample': 8,
        'sample_slots': 4, 'explicit_sql_capacity_all_slots': 32,
        'connect_attempts_per_sample': 1, 'driver_close_attempts_per_sample': 1,
        'head_rows': 1, 'child_rows_per_table': row_limit, 'subject_rows': 4,
        'audit_rows': audit_limit, 'overflow_row_per_query': 1,
        'reserved_metadata_bytes_per_sample': envelope, 'artifact_byte_limit': byte_limit,
        'artifact_writes_per_sample_max': 5, 'artifact_write_bytes_per_sample_max': 5*byte_limit,
        'readbacks_per_sample_max': 7, 'readback_bytes_per_sample_max': 7*byte_limit,
        'protocol_record_calls_per_sample_max': 20,
        'query_hashes': [hashlib.sha256(q.encode()).hexdigest() for q in (BEGIN, SHOW, *QUERIES, 'ROLLBACK')],
        'provider_sql': None, 'native_connect_close_cost': None, 'internal_sql': None,
        'full_wal': None, 'full_bound': None, 'complete_budget': False}


class DependencyMeasurement:
    """Callable measure(scope, phase, point, before_reference), four fixed slots.

    Explicit providers: verify_sources(scope,pins,query_hashes),
    authorize(sample_binding,costs), schema_seed(sample_binding),
    terminal(sample_binding,sql_events,lifecycle_events),
    attest(sample_binding,observation,schema_seed_proof,terminal_proof),
    verify_original(kind,proof), charge(unit,count), record(event),
    save_new(name,bytes), read_back(name). No provider calls in construction.

    schema_seed supplies fresh original full dependency/seed/schema/producer
    coverage, NOT a broad DB fingerprint. attest may return None: observation is
    retained but complete=False and this collector is stopped. Subject-after
    writes must come from its independent original subject observer.
    """
    def __init__(self, *, scope, protocol, connect, providers,
                 row_limit=256, audit_limit=256, byte_limit=524288):
        need(type(scope) is dict and set(scope) == {'binding', 'workspace', 'actors', 'cleanup_request'}, 'measurement_scope')
        binding = scope['binding']
        need(type(binding) is dict and set(binding) == {'run_id','source_commit','source_sha256','register_sha256'} and
             uid(binding['run_id']) and type(binding['source_commit']) is str and
             re.fullmatch('[a-f0-9]{40}', binding['source_commit']) and
             all(is_hash(binding[k]) for k in ('source_sha256','register_sha256')), 'measurement_binding')
        need(uid(scope['workspace']) and uid(scope['cleanup_request']) and
             type(scope['actors']) is dict and set(scope['actors']) == set(ROLES) and
             all(uid(a) for a in scope['actors'].values()) and len(set(scope['actors'].values())) == 4, 'measurement_actors')
        names = ('verify_sources','authorize','schema_seed','terminal','attest','verify_original',
                 'charge','record','save_new','read_back')
        need(type(providers) is dict and set(providers) == set(names) and all(callable(providers[n]) for n in names)
             and callable(connect) and all(callable(getattr(protocol, n, None)) for n in ('Session','_close_observed','_secondary')),
             'measurement_providers')
        self._scope = copy.deepcopy(scope)
        self._cost = costs(row_limit, audit_limit, byte_limit)
        self._row_limit, self._audit_limit, self._byte_limit = row_limit, audit_limit, byte_limit
        self._protocol, self._connect, self._p = protocol, connect, dict(providers)
        self._lock = threading.Lock()
        self._cursor = 0
        self._failed = False
        self._connections = []
        self._originals = {}

    def __repr__(self): return '<DependencyMeasurement bounded-read-only no-delete no-self-admission>'

    def _save(self, name, value, kind):
        self._stage = kind+'_serialize'
        data = raw(value)
        need(len(data) <= self._byte_limit, 'measurement_artifact_bytes')
        digest = hashlib.sha256(data).hexdigest()
        self._stage = kind+'_save'
        need(self._p['save_new'](name, data) == digest, 'measurement_readback')
        self._stage = kind+'_readback'
        need(self._p['read_back'](name) == data, 'measurement_readback')
        return digest

    def _original(self, slot):
        self._stage = 'original_readback'
        old = self._originals[slot]
        data = self._p['read_back'](old['name'])
        need(data == old['raw'] and hashlib.sha256(data).hexdigest() == old['reference'], 'measurement_original_changed')
        return json.loads(data)

    def _proof(self, kind, value, binding):
        need(type(value) is dict and value.get('binding') == binding and value.get('complete') is True
             and is_hash(value.get('reference')), 'measurement_'+kind+'_binding')
        self._stage = kind+'_verify_original'
        need(len(raw(value)) <= 16384 and self._p['verify_original'](kind, copy.deepcopy(value)) is True,
             'measurement_'+kind+'_original')
        return copy.deepcopy(value)

    def _fetch(self, db, query, args, limit):
        rows = db.execute(query, args).fetchall()
        need(type(rows) is list and len(rows) <= limit+1, 'measurement_wire_row_bound')
        need(all(type(row) is dict for row in rows), 'measurement_row_shape')
        # UUIDs from a native dict-row driver become canonical JSON metadata.
        result = [{k: str(v) if isinstance(v, uuid.UUID) else v for k,v in row.items()} for row in rows]
        need(len(raw(result)) <= self._byte_limit, 'measurement_response_bytes')
        return result

    def _inventory(self, values):
        heads, requests, revisions, subjects, audit = values
        scope = self._scope; w = scope['workspace']; actors = set(scope['actors'].values())
        expected_head = {'id':w,'fixture_run':scope['binding']['run_id'], 'member_id':scope['actors']['b'],
                         'owner_id':scope['actors']['b'],'trainer_id':None,'route':'B'}
        need(not heads or heads == [expected_head], 'measurement_foreign_workspace')
        rows = {'workspaces': [[w]] if heads else [], 'requests': [], 'revisions': [], 'subjects': []}
        for r in requests:
            need(set(r) == {'workspace_id','request_id','actor_id','version'} and r['workspace_id'] == w and
                 uid(r['request_id']) and r['actor_id'] == scope['actors']['b'] and
                 type(r['version']) is int and 0 <= r['version'] <= 250, 'measurement_request_scope')
            rows['requests'].append([w,r['request_id']])
        for r in revisions:
            need(set(r) == {'workspace_id','version','request_id'} and r['workspace_id'] == w and
                 type(r['version']) is int and 0 <= r['version'] <= 250 and
                 (r['request_id'] is None or uid(r['request_id'])), 'measurement_revision_scope')
            rows['revisions'].append([w,r['version']])
        for r in subjects:
            need(set(r) == {'user_id','synthetic','enabled'} and r['user_id'] in actors and
                 r['synthetic'] is True and type(r['enabled']) is bool, 'measurement_subject_scope')
            rows['subjects'].append([r['user_id']])
        for keys in rows.values():
            need(len({sha(k) for k in keys}) == len(keys), 'measurement_duplicate_keys')
            keys.sort()
        need(not (requests or revisions) or bool(heads), 'measurement_orphan_children')
        versions = {r['version'] for r in revisions}
        need(all(r['version'] in versions for r in requests), 'measurement_request_revision_fk')
        actor_hashes = {hashlib.sha256(a.encode()).hexdigest() for a in actors}
        seen = set(); previous = 0
        for r in audit:
            need(set(r) == {'id','fixture_run','workspace_id','request_id','actor_sha','xid','table_name','operation','key_sha','at_epoch'},
                 'measurement_audit_shape')
            need(type(r['id']) is int and r['id'] > previous and r['id'] not in seen and
                 r['fixture_run'] == scope['binding']['run_id'] and r['workspace_id'] == w and uid(r['request_id']) and
                 r['actor_sha'] in actor_hashes and type(r['xid']) is str and re.fullmatch('[1-9][0-9]{0,19}',r['xid']) and
                 r['table_name'] in {SCHEMA+'.'+t for t in ('workspaces','requests','revisions')} and
                 r['operation'] in ('INSERT','UPDATE','DELETE') and is_hash(r['key_sha']) and
                 type(r['at_epoch']) is str and re.fullmatch(r'-?[0-9]{1,20}(\.[0-9]{1,6})?',r['at_epoch']), 'measurement_audit_scope')
            previous = r['id']; seen.add(r['id'])
        inserts = {(r['table_name'],r['key_sha']) for r in audit if r['operation']=='INSERT'}
        need(all((SCHEMA+'.'+t,pk_hash(key)) in inserts for t in ('workspaces','requests','revisions') for key in rows[t]),
             'measurement_missing_seed_audit')
        return {'head':heads[0] if heads else None, 'rows':rows, 'subject_metadata':subjects,
                'audit_cursor':previous, 'audit_history':audit, 'audit_history_sha256':sha(audit)}

    def __call__(self, scope, phase, point, before_reference):
        need(self._lock.acquire(blocking=False), 'measurement_parallel')
        conn = db = None; begun = False; primary = None; observation = None
        events = []; lifecycle = []; values = []; sample = None; authorized = False; seed = terminal = None
        primary_metadata = None; secondary_metadata = []
        self._stage = 'scope'
        def remember(error, stage=None, secondary_phase=None):
            nonlocal primary, primary_metadata
            metadata = failure_metadata(error, stage or self._stage)
            if primary is None:
                primary = error; primary_metadata = metadata
            elif error is not primary or secondary_phase is not None:
                if len(secondary_metadata) < 8: secondary_metadata.append(metadata)
                self._protocol._secondary(primary, secondary_phase or 'measurement_secondary', error)
        try:
            need(not self._failed and self._cursor < 4 and (phase,point) == ORDER[self._cursor], 'measurement_slot')
            need(scope == self._scope, 'measurement_scope_changed')
            scope = copy.deepcopy(self._scope)  # No later read uses caller-mutable IDs.
            need(before_reference is None or is_hash(before_reference), 'measurement_before_reference')
            reader_id = str(uuid.uuid4())
            sample = {'scope_sha256':sha(self._scope), 'phase':phase, 'point':point,
                      'before_reference':before_reference, 'reader_id':reader_id}
            old = self._original((phase,'before')) if point == 'after' else None
            expected_ref = self._originals[(phase,'before')]['reference'] if old else None
            need(before_reference == expected_ref, 'measurement_before_reference')
            if self._cursor:
                latest = self._original(ORDER[self._cursor-1])
            else: latest = None
            self._cursor += 1  # Any attempted slot is consumed, including unknown IO.
            self._stage = 'source_verify'
            need(self._p['verify_sources'](copy.deepcopy(scope),dict(PINNED),list(self._cost['query_hashes'])) is True,
                 'measurement_sources')
            self._stage = 'authorize'
            need(self._p['authorize'](copy.deepcopy(sample),copy.deepcopy(self._cost)) is True, 'measurement_authorization')
            self._stage = 'schema_seed'
            seed = self._proof('schema_seed', self._p['schema_seed'](copy.deepcopy(sample)), sample)
            self._stage = 'schema_seed'
            for flag in ('schema_verified','owned_seed_verified','producers_stopped','dependency_scope_verified'):
                need(seed.get(flag) is True, 'measurement_'+flag)
            need(seed.get('foreign_dependencies') == [], 'measurement_foreign_dependencies')
            self._save(reader_id+'-intent.json', {'binding':sample,'status':'INTENT_ONLY',
                'costs':self._cost,'schema_seed_reference':seed['reference']}, 'intent')
            authorized = True
            def observe(event):
                events.append(copy.deepcopy(event))
                if event['phase'] == 'started': self._p['charge']('explicit_sql',1)
                self._p['record'](copy.deepcopy(event))
            def life(event):
                lifecycle.append(copy.deepcopy(event)); self._p['record'](copy.deepcopy(event))
            self._stage = 'connect_charge'
            self._p['charge']('native_connect',1)
            self._stage = 'connect'
            life({'reader_id':reader_id,'phase':'connect_started'})
            conn = self._connect()
            need(all(c is not conn for c in self._connections), 'measurement_connection_reused')
            self._connections.append(conn)
            life({'reader_id':reader_id,'phase':'connect_returned'})
            self._stage = 'session'
            db = self._protocol.Session(conn,observe,'registration12_dependency_inventory',_call_id=reader_id)
            self._stage = 'sql_begin'
            begun = True; db.execute(BEGIN)
            self._stage = 'sql_show'
            need(db.execute(SHOW).fetchone() == {'transaction_read_only':'on'}, 'measurement_not_readonly')
            for stage, query, args, limit in (
                ('sql_head',HEAD,[scope['workspace']],1),
                ('sql_requests',REQUESTS,[scope['workspace'],self._row_limit+1],self._row_limit),
                ('sql_revisions',REVISIONS,[scope['workspace'],self._row_limit+1],self._row_limit),
                ('sql_subjects',SUBJECTS,[sorted(scope['actors'].values())],4),
                ('sql_audit',AUDIT,[scope['workspace'],self._audit_limit+1],self._audit_limit)):
                self._stage = stage
                values.append(self._fetch(db,query,args,limit))
                need(len(values[-1]) <= limit, 'measurement_truncated')
            self._stage = 'inventory_validate'
            inventory = self._inventory(values)
            if latest:
                old_history = latest['audit_history']
                need(inventory['audit_history'][:len(old_history)] == old_history, 'measurement_audit_history_lost')
            observation = {**sample, **inventory, 'status':'OBSERVATIONS_ONLY','complete':False,
                'READY':False,'transaction_read_only':True,'independent_connection':False,
                'server_terminal':False,'schema_verified':False,'owned_seed_verified':False,
                'producers_stopped':False,'foreign_dependencies':None,'full_wal':False}
            if old:
                old_history = old['audit_history']
                observation['retained_before_audit_sha256'] = sha(old_history)
                added = inventory['audit_history'][len(old_history):]
                observation['writes'] = [{k:r[k] for k in
                    ('workspace_id','request_id','table_name','operation','key_sha','actor_sha','xid')} for r in added]
                need(all(r['request_id'] == scope['cleanup_request'] and r['operation']=='DELETE' for r in added),
                     'measurement_unexpected_audit_write')
                if phase == 'subjects': need(not added, 'measurement_subject_phase_app_write')
        except BaseException as error:
            remember(error); self._failed = True
        finally:
            if begun and db is not None:
                try: db.execute('ROLLBACK')
                except BaseException as error:
                    remember(error, 'rollback', 'measurement_rollback')
            if conn is not None:
                try: self._p['charge']('native_close',1)
                except BaseException as error:
                    remember(error, 'close_charge', 'measurement_close_charge')
                try: self._protocol._close_observed(conn,life,sample['reader_id'],db.ordinal if db else 0)
                except BaseException as error:
                    remember(error, 'close', 'measurement_close')
            try:
                if authorized:
                    try:
                        self._save(sample['reader_id']+'-inventory.json', {'binding':sample,
                            'queries_returned':len(values),'values':values,'status':'OBSERVATIONS_ONLY','complete':False}, 'inventory')
                    except BaseException as error:
                        remember(error, secondary_phase='measurement_inventory_record')
                    try:
                        self._stage = 'terminal'
                        terminal = self._proof('terminal',self._p['terminal'](copy.deepcopy(sample),copy.deepcopy(events),copy.deepcopy(lifecycle)),sample)
                        self._stage = 'terminal'
                        need(terminal.get('events_sha256') == sha({'sql':events,'lifecycle':lifecycle}) and
                             terminal.get('server_terminal') is True and terminal.get('independent_connection') is True and
                             type(terminal.get('unknown_dispatches')) is int and terminal['unknown_dispatches']==0,
                             'measurement_terminal_unverified')
                    except BaseException as error:
                        remember(error, secondary_phase='measurement_terminal')
                if primary is not None: raise primary
                self._save(sample['reader_id']+'-observation.json', observation, 'observation')
                self._stage = 'attest'
                attestation = self._p['attest'](copy.deepcopy(sample),copy.deepcopy(observation),copy.deepcopy(seed),copy.deepcopy(terminal))
                if attestation is None:
                    self._failed = True
                    result = observation
                else:
                    attestation = self._proof('attestation',attestation,sample)
                    self._stage = 'attestation_validate'
                    need(attestation.get('observation_sha256') == sha(observation), 'measurement_attestation_changed')
                    result = {**observation, 'complete':True,'status':'ORIGINAL_ATTESTATIONS_VERIFIED',
                        'schema_verified':True,'owned_seed_verified':True,'producers_stopped':True,
                        'foreign_dependencies':[],'server_terminal':True,'independent_connection':True,
                        'schema_seed_reference':seed['reference'],'terminal_reference':terminal['reference'],
                        'attestation_reference':attestation['reference']}
                    if (phase,point) == ('subjects','after'):
                        # NOT derived from absent subject rows or the M45 audit.
                        need(attestation.get('subject_writes_origin') == 'independent_original_observer' and
                             type(attestation.get('subject_writes')) is list and len(attestation['subject_writes']) == 4,
                             'measurement_subject_audit_missing')
                        writes = attestation['subject_writes']
                        expected = {pk_hash([actor]) for actor in self._scope['actors'].values()}
                        for row in writes:
                            need(type(row) is dict and set(row) ==
                                 {'workspace_id','request_id','table_name','operation','key_sha','actor_sha','xid'} and
                                 row['workspace_id'] == self._scope['workspace'] and
                                 row['request_id'] == self._scope['cleanup_request'] and
                                 row['table_name'] == SCHEMA+'.subjects' and row['operation'] == 'DELETE' and
                                 row['actor_sha'] == hashlib.sha256(self._scope['actors']['b'].encode()).hexdigest() and
                                 type(row['xid']) is str and re.fullmatch('[1-9][0-9]{0,19}',row['xid']),
                                 'measurement_subject_write_binding')
                        need({r['key_sha'] for r in writes} == expected and len({r['xid'] for r in writes}) == 1,
                             'measurement_subject_write_keys')
                        result['writes'] = copy.deepcopy(attestation['subject_writes'])
                        result['subject_writes_origin'] = 'independent_original_observer'
                self._stage = 'source_reverify'
                need(self._p['verify_sources'](copy.deepcopy(self._scope),dict(PINNED),list(self._cost['query_hashes'])) is True,
                     'measurement_sources')
                name = sample['reader_id']+'-result.json'
                reference = self._save(name,result, 'result')
                self._originals[(phase,point)] = {'name':name,'reference':reference,'raw':raw(result)}
                return {**copy.deepcopy(result),'reference':reference}
            except BaseException as error:
                remember(error)
                self._failed = True
                if sample is not None:
                    try: self._save(sample['reader_id']+'-failure.json', {'binding':sample,'status':'INCOMPLETE',
                        'primary_error':primary_metadata,'secondary_errors':secondary_metadata,
                        'sql_events':events,'lifecycle_events':lifecycle,'complete':False}, 'failure')
                    except BaseException as secondary: self._protocol._secondary(error,'measurement_failure_record',secondary)
                raise
            finally: self._lock.release()
