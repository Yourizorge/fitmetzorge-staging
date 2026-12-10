"""Real loopback existing handlers; fake Auth/PG/domain/witnesses, no admission."""
import copy
import hashlib
import json
import pathlib
import sys
import unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent), str(HERE.parent/'registration12_consumer_v1')]
import consumer as C
import protocol
from test_consumer import Environment, Denied
from test_consumer_http import load_server, load_client
from test_scoped_sample import QUERY, Connection, Cursor
from scoped_sample import ScopedSample
from composition import HostComposition, CompositionBlocked, source_hashes


class Tests(unittest.TestCase):
    def make(self, mutate=None, **options):
        env = self.env = Environment()
        env.sources.update(source_hashes())
        env.binding['source_sha256']=C.sha(env.sources)
        self.saved, self.observations, self.connections = {}, [], []
        self.sample_steps = []
        app = load_server()
        sequence = [300]

        class FakeAuthBase:
            def __init__(self, url): self.url = url
            def call(self, path, token=None, data=None, method=None):
                if path == '/token?grant_type=password':
                    role = next(role for role, account in env.accounts.items() if data == account)
                    sequence[0] += 1
                    issued = 'synthetic-' + str(sequence[0])
                    env.token_claims[issued] = {'sub': env.claims[role]['sub'],
                        'session_id': '71000000-0000-4000-8000-' + str(sequence[0]).zfill(12)}
                    return {'access_token': issued}
                if path == '/user':
                    if token in env.revoked: raise Denied('auth_denied')
                    return copy.deepcopy(env.token_claims[token])
                if path == '/logout?scope=local':
                    env.revoked.add(token)
                    return {}
                raise AssertionError('unregistered fake route')
            def verify(self, token): return self.call('/user', token)

        env.runtime.update(LocalAuth=FakeAuthBase, Application=app['Application'], Client=load_client())
        self.sql = []
        class FakeConnection(Connection):
            def execute(conn, query, parameters=None):
                if query == QUERY:
                    conn.sample = env.registration_sample(parameters[0], parameters[-1])['sample']
                    for row in conn.sample['writes']: row['xid'] = '871'
                return super().execute(query, parameters)
        def connect():
            conn = FakeConnection(); self.connections.append(conn); return conn
        def save(name, raw):
            self.assertNotIn(name, self.saved)
            self.saved[name] = raw
            return hashlib.sha256(raw).hexdigest()
        keys = [str(__import__('uuid').uuid5(__import__('uuid').UUID(env.binding['run_id']),
                'registration12-B:'+name)) for name in ('register','trainer_denial','outsider_denial','rollback')]
        sample = ScopedSample(binding=env.binding, workspace=env.fixture['workspace'],
            request_ids=keys, pair_sql=QUERY, pair_sql_sha256=hashlib.sha256(QUERY.encode()).hexdigest(),
            connect=connect, protocol=protocol, observer=self.sql.append,
            lifecycle_observer=self.observations.append, verify_sources=lambda *a:True,
            save_new=save, read_back=self.saved.__getitem__)
        def sample_call(workspace, request, *, step):
            self.sample_steps.append(step)
            return sample(workspace, request, step=step)
        original_verify = env.verify_original
        def verify(name, value):
            if name == 'registration_sample':
                raw=self.saved.get(value['sample_id']+'-sample.json')
                return (raw is not None and hashlib.sha256(raw).hexdigest()==value['reference']
                    and {k:v for k,v in value.items() if k!='reference'}==json.loads(raw)
                    and original_verify(name,value))
            return original_verify(name,value)
        env.verify_original = verify
        args=dict(consumer_type=C.Consumer, binding=env.binding, sources=env.sources,
            fixture=env.fixture, runtime=env.runtime, witnesses=env, sampler=sample_call,
            verify_route=env.verify_route, clock=lambda:1000, mode='offline_di',
            auth_url='http://127.0.0.1:59999', register_http=lambda _:True,
            record_http=self.observations.append, record_auth=self.observations.append,
            http_factory=app['serve'])
        if mutate: mutate(env)
        args.update(options)
        host=self.host=HostComposition(**args)
        env.auth=host.auth; env.base['auth']=host.auth; env.consumer=host.consumer
        self.addCleanup(lambda:host._host.close())
        return host

    def run_host(self): return self.host.run(self.env,self.env.base)

    def test_existing_consumer_composes_all_parts_without_creating_admission(self):
        host=self.make();result=self.run_host();end=host.diagnostics()
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY')
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertFalse(result['READY'] or result['admission'] or result['pg_rls_proven_here'])
        self.assertEqual(end['auth_observation']['charged'],29)
        self.assertEqual(end['http_observation']['status'],'STOPPED')
        self.assertFalse(end['database_cleanup_allowed'] or end['auth_cleanup_allowed'])
        self.assertEqual(len(self.connections),11)
        self.assertTrue(all(c.closed and [q for q,_ in c.calls]==[
            'BEGIN TRANSACTION READ ONLY','SHOW transaction_read_only',QUERY,'ROLLBACK'] for c in self.connections))
        self.assertEqual(len(self.saved),22)
        self.assertEqual(self.sample_steps,['fixture','register','register','same_id_replay',
            'same_id_replay','trainer_denial','trainer_denial','outsider_denial','outsider_denial',
            'rollback_after_receipt','rollback_after_receipt'])
        self.assertEqual(len(self.env.requests),1);self.assertEqual(self.env.state['revision'],1)
        self.assertTrue(self.env.cleaned)
        self.assertEqual(self.env.parent_permission_during_cleanup,[False,False,False])
        self.assertTrue(host.quiesce(self.env.diagnostics()['binding']))
        self.assertFalse(host.quiesce({}))
        self.assertFalse(self.env.closed) # Parent bootstrap.close was never called.

    def test_no_auth_before_or_after_single_use_lifetime(self):
        host=self.make()
        with self.assertRaisesRegex(CompositionBlocked,'auth_outside'): host.auth.verify('synthetic-b')
        self.run_host()
        with self.assertRaisesRegex(CompositionBlocked,'auth_outside'): host.auth.verify('synthetic-b')
        with self.assertRaisesRegex(CompositionBlocked,'single_use'): self.run_host()
        self.assertEqual(host.auth.snapshot()['charged'],29)

    def test_other_auth_handle_rejected_before_provider_or_listener(self):
        host=self.make();base=dict(self.env.base,auth=object())
        with self.assertRaisesRegex(CompositionBlocked,'auth_handle'):host.run(self.env,base)
        self.assertEqual(self.env.calls,[]);self.assertIsNone(host._host.server)
        with self.assertRaisesRegex(CompositionBlocked,'single_use'):self.run_host()

    def test_missing_original_admission_never_starts_listener_or_auth(self):
        host=self.make(mutate=lambda e:setattr(e,'admit',lambda *a,**kw:{}))
        with self.assertRaisesRegex(C.Blocked,'admission_gates_missing'):self.run_host()
        self.assertIsNone(host._host.server);self.assertFalse(self.env.cleaned)
        self.assertEqual(host.auth.snapshot()['charged'],0)
        self.assertEqual(host.diagnostics()['status'],'INCOMPLETE')
        self.assertEqual(host.diagnostics()['first_failure'],{'phase':'pre_step_or_unclassified','class':'Blocked'})

    def test_route_mismatch_stays_closed_without_self_approval(self):
        host=self.make();self.env.route_ok=False
        with self.assertRaisesRegex(C.Blocked,'route_unproven'):self.run_host()
        self.assertIsNone(host._host.server);self.assertFalse(self.env.cleaned)

    def test_corrupt_independent_sample_receipt_blocks_before_app_start(self):
        host=self.make();self.env.change[('original_rejected','registration_sample')]=True
        with self.assertRaisesRegex(C.Blocked,'registration_sample_original'):self.run_host()
        self.assertEqual(len(self.connections),1);self.assertTrue(self.connections[0].closed)
        self.assertFalse(self.env.cleaned);self.assertIsNone(host._host.server)

    def test_pre_dispatch_recorder_failure_remains_charged_and_blocks_following_calls(self):
        def record(event): raise OSError('synthetic-record-failure')
        host=self.make(record_auth=record)
        with self.assertRaisesRegex(C.Blocked,'login_unconfirmed'):self.run_host()
        self.assertEqual(host.auth.snapshot()['charged'],1)
        self.assertTrue(host.auth.snapshot()['failed']);self.assertFalse(self.env.cleaned)
        self.assertEqual(host._host.closed['status'],'STOPPED')

    def test_http_record_stop_failure_still_attempts_original_native_stop(self):
        def record(event):
            if event.get('phase')=='stop_started': raise OSError('synthetic')
        host=self.make(record_http=record)
        with self.assertRaisesRegex(CompositionBlocked,'http_stop_unconfirmed'):self.run_host()
        self.assertIn(('quiesce','quiesce'),self.env.calls)
        self.assertFalse(self.env.cleaned);self.assertFalse(host.quiesce(self.env.diagnostics()['binding']))
        self.assertEqual(host._host.closed['status'],'INCOMPLETE')

    def test_primary_error_preserved_when_original_stop_also_fails(self):
        host=self.make();first=RuntimeError('synthetic-original');second=RuntimeError('synthetic-stop')
        self.env.fail[('auth_before','read_original')]=first
        self.env.fail[('stop','quiesce')]=second
        with self.assertRaises(RuntimeError) as got:self.run_host()
        self.assertIs(got.exception,first)
        self.assertFalse(self.env.cleaned);self.assertEqual(host._host.closed['status'],'STOPPED')
        self.assertEqual(host.diagnostics()['status'],'INCOMPLETE')
        self.assertEqual(host.diagnostics()['first_failure'],{'phase':'read_original','class':'RuntimeError'})

    def test_partial_http_start_is_closed_without_deleting_fixture(self):
        def record(event):
            if event.get('phase')=='started':raise OSError('synthetic')
        host=self.make(record_http=record)
        with self.assertRaisesRegex(Exception,'http_record_failed'):self.run_host()
        self.assertEqual(host._host.server.socket.fileno(),-1)
        self.assertFalse(host._host.thread.is_alive());self.assertFalse(self.env.cleaned)

    def test_missing_original_after_stops_next_mutation_and_retains_fixture(self):
        host=self.make();self.env.change[('original_rejected','io_after')]=True
        with self.assertRaisesRegex(C.Blocked,'io_after_original'):self.run_host()
        self.assertFalse(self.env.requests or self.env.cleaned)
        self.assertEqual(host.auth.snapshot()['charged'],0)

    def test_no_secret_payload_or_connection_in_diagnostics(self):
        host=self.make();self.run_host();text=json.dumps(host.diagnostics())
        for secret in [self.env.base['dsn'],*self.env.token_claims,*[a['email'] for a in self.env.accounts.values()]]:
            self.assertNotIn(secret,text)
        self.assertNotIn('password',text)

    def test_incomplete_dependency_cleanup_never_allows_parent_delete(self):
        host=self.make();self.env.change[('cleanup_workspace','cleanup_workspace')]=lambda r:r.update(auth_fk_dependencies_absent=False)
        with self.assertRaisesRegex(C.Blocked,'auth_fk_dependencies_absent'):self.run_host()
        self.assertTrue(host.producers_stopped(self.env.diagnostics()['binding']))
        self.assertFalse(host.quiesce(self.env.diagnostics()['binding']))

    def test_missing_composition_source_cannot_mount_or_create_own_listener(self):
        with self.assertRaisesRegex(CompositionBlocked,'composition_source_binding'):
            self.make(mutate=lambda e:e.sources.pop('registration12_host_v1/composition.py'))
        self.assertEqual(self.env.calls,[])

    def test_source_change_after_construction_blocks_all_execution(self):
        from unittest.mock import patch
        host=self.make()
        with patch('composition.source_hashes',return_value={'registration12_host_v1/composition.py':'0'*64}):
            with self.assertRaisesRegex(C.Blocked,'source_changed'):self.run_host()
        self.assertIsNone(host._host.server);self.assertEqual(host.auth.snapshot()['charged'],0)

    def test_missing_final_auth_event_never_allows_workspace_cleanup(self):
        host=self.make();original=host.auth.snapshot
        def altered():
            result=original()
            result['events']=[e for e in result['events'] if not (e['phase']=='logout_final' and e['stage']=='after')]
            return result
        host.auth.snapshot=altered
        with self.assertRaisesRegex(CompositionBlocked,'auth_transcript_incomplete'):self.run_host()
        self.assertIn(('quiesce','quiesce'),self.env.calls)
        self.assertFalse(self.env.cleaned)

    def test_each_normal_phase_failure_closes_owned_http_without_deleting_workspace(self):
        for phase in C.NORMAL:
            with self.subTest(phase=phase):
                host=self.make();primary=RuntimeError('synthetic-'+phase)
                self.env.fail[('auth_before',phase)]=primary
                with self.assertRaises(RuntimeError) as got:self.run_host()
                self.assertIs(got.exception,primary)
                self.assertFalse(self.env.cleaned or self.env.closed)
                self.assertFalse(host.quiesce(self.env.diagnostics()['binding']))
                self.assertEqual(host._host.closed['status'],'STOPPED')
                self.assertTrue(all(c.closed for c in self.connections))
                self.assertEqual(host.diagnostics()['status'],'INCOMPLETE')
                self.assertEqual(host.diagnostics()['first_failure'],{'phase':phase,'class':'RuntimeError'})

    def test_pre_step_failure_is_not_relabelled_as_later_stop_failure(self):
        host=self.make();self.env.identity_ok=False
        self.env.fail[('stop','quiesce')]=RuntimeError('synthetic-secondary-stop')
        with self.assertRaisesRegex(C.Blocked,'context_identity_unproven'):self.run_host()
        self.assertEqual(host.diagnostics()['first_failure'],{'phase':'pre_step_or_unclassified','class':'Blocked'})
        self.assertEqual(host.diagnostics()['stop_failure'],{'phase':'quiesce','class':'RuntimeError'})
        self.assertFalse(self.env.cleaned)


if __name__=='__main__':unittest.main()
