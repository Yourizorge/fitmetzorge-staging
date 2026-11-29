"""Pure effective-parameter tests: real parser/proof/frozen constructors, NO wire.

psycopg.connect is replaced for the entire test lifetime. No SQL, HTTP, Docker,
CI or actual server result. Synthetic credentials are never serialized.
"""
import ast
import hashlib
import inspect
import json
import os
import pathlib
import tempfile
import types
import unittest
from unittest.mock import Mock, patch

import psycopg
from psycopg.conninfo import make_conninfo, conninfo_to_dict
from quota_candidate_v1 import runtime_native_binding as n


class NativeBindingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.ca = pathlib.Path(self.temp.name) / 'fmz-ci-ca.crt'
        self.ca.write_text('synthetic CA; never used by a real connection')
        self.parameters = dict(host='127.0.0.1', port=54329, dbname='postgres',
            user='postgres', password="synthetic quote' space", sslmode='verify-full',
            sslrootcert=str(self.ca), connect_timeout=5, options=n.OPTIONS)
        self.config = dict(dsn=make_conninfo(**self.parameters),
            auth_url='http://127.0.0.1:59999', admin_token='synthetic-admin', api_key='synthetic-api')
        self.env = patch.dict(os.environ, {}, clear=True)
        self.env.start(); self.addCleanup(self.env.stop)
        self.db = types.SimpleNamespace(info=types.SimpleNamespace(server_version=170006), close=Mock())
        self.calls = []
        def wire(dsn='', **kwargs):
            effective = conninfo_to_dict(dsn)
            effective.update({k:str(v) for k,v in kwargs.items()
                              if k not in ('autocommit','prepare_threshold','row_factory')})
            self.calls.append((effective, dict(kwargs)))
            return self.db
        self.wire_patch = patch.object(psycopg, 'connect', side_effect=wire)
        self.wire = self.wire_patch.start(); self.addCleanup(self.wire_patch.stop)
        self.proven = []
        self.real_proof = n.costs.native_proof
        def proof(parameters):
            self.proven.append(dict(parameters))
            return self.real_proof(parameters)
        self.proof_patch = patch.object(n.costs, 'native_proof', side_effect=proof)
        self.proof = self.proof_patch.start(); self.addCleanup(self.proof_patch.stop)

    def runtime(self):
        return n.DisposableRuntime(self.parameters, 'http://127.0.0.1:59999', environment='disposable_ci')

    def test_real_backend_and_transport_do_not_retain_cleared_snapshot(self):
        backend = n.connect_backend(self.config, self.parameters)
        self.assertIs(backend.db, self.db)
        self.assertEqual(vars(backend.transport), dict(origin=self.config['auth_url'],
            admin_token=self.config['admin_token'], api_key=self.config['api_key']))
        self.assertEqual(set(vars(backend)), {'transport','db'})
        self.assertEqual(self.calls[0][0], self.proven[0])
        self.assertIs(self.calls[0][1]['autocommit'], True)
        self.assertIsNone(self.calls[0][1]['prepare_threshold'])
        backend.close(); self.db.close.assert_called_once()
        self.assertTrue(self.config['dsn'])

    def test_frozen_overrides_are_in_effective_comparison(self):
        self.config['dsn'] = make_conninfo(**{**self.parameters,'connect_timeout':99,'options':'ignored'})
        n.connect_backend(self.config, self.parameters)
        self.assertEqual(self.calls[0][0], self.proven[0])
        self.assertEqual(self.calls[0][0]['connect_timeout'], '5')
        self.assertEqual(self.calls[0][0]['options'], n.OPTIONS)

    def test_semantic_order_and_string_integer_equivalence(self):
        self.config['dsn'] = make_conninfo(**dict(reversed(list(self.parameters.items()))))
        expected = {**self.parameters,'port':'54329','connect_timeout':'5'}
        n.connect_backend(self.config, expected)
        self.assertEqual(self.calls[0][0], self.proven[0])

    def test_mismatch_each_identity_or_security_field_prevents_dispatch(self):
        other_ca = self.ca.with_name('other.crt'); other_ca.write_text('synthetic')
        for field,value in dict(port=54330, user='other', dbname='other', password='other',
                sslrootcert=str(other_ca), sslmode='require', host='other',
                hostaddr='192.0.2.1',target_session_attrs='read-write').items():
            with self.subTest(field=field):
                changed = {**self.parameters,field:value}
                with self.assertRaises(n.BindingError):
                    n.connect_backend({**self.config,'dsn':make_conninfo(**changed)},self.parameters)
        self.wire.assert_not_called()

    def test_missing_or_extra_parameter_and_service_rejected(self):
        for field in ('password','user','port','sslrootcert'):
            changed = dict(self.parameters); del changed[field]
            with self.subTest(field=field),self.assertRaises(n.BindingError):
                n.connect_backend({**self.config,'dsn':make_conninfo(**changed)},self.parameters)
        for extra in ({'service':'unopened'}, {'application_name':'extra'}, {'hostaddr':'192.0.2.1'}):
            with self.subTest(extra=extra),self.assertRaises(n.BindingError):
                n.connect_backend({**self.config,'dsn':make_conninfo(**{**self.parameters,**extra})},self.parameters)
        self.wire.assert_not_called()

    def test_parse_failure_does_not_expose_input(self):
        with self.assertRaises(n.BindingError) as caught:
            n.connect_backend({**self.config,'dsn':'synthetic-secret malformed'},self.parameters)
        self.assertEqual(str(caught.exception),'native_binding_dsn_parse')
        self.assertTrue(caught.exception.__suppress_context__)
        self.wire.assert_not_called()

    def test_expected_and_config_mutation_during_actual_proof_cannot_redirect(self):
        def mutate(parameters):
            self.real_proof(parameters)
            self.parameters.update(host='192.0.2.1', port=1234, password='changed')
            self.config.update(dsn='host=192.0.2.1', admin_token='changed')
        self.proof.side_effect = mutate
        backend = n.connect_backend(self.config,self.parameters)
        actual = self.calls[0][0]
        self.assertEqual((actual['host'],actual['port'],actual['password']),
                         ('127.0.0.1','54329',"synthetic quote' space"))
        self.assertEqual(backend.transport.admin_token,'synthetic-admin')

    def test_service_and_probe_environment_mutation_after_proof_denied(self):
        for key,value in dict(PGHOSTADDR='192.0.2.1',PGSERVICE='unopened',
                PGSERVICEFILE='unopened',PGTARGETSESSIONATTRS='read-write').items():
            with self.subTest(key=key),patch.dict(os.environ,{},clear=True):
                def mutate(parameters):
                    self.real_proof(parameters); os.environ[key]=value
                self.proof.side_effect=mutate
                with self.assertRaisesRegex(n.BindingError,'environment_changed'):
                    n.connect_backend(self.config,self.parameters)
        self.wire.assert_not_called()

    def test_explicit_snapshot_beats_ambient_connection_defaults(self):
        def mutate(parameters):
            self.real_proof(parameters)
            os.environ.update(PGHOST='192.0.2.1',PGPORT='1',PGDATABASE='other',PGUSER='other',
                              PGPASSWORD='other',PGSSLMODE='disable',PGOPTIONS='other')
        self.proof.side_effect=mutate
        n.connect_backend(self.config,self.parameters)
        actual=self.calls[0][0]
        self.assertEqual(actual,n._parameters(self.parameters))

    def test_existing_libpq_guard_rejects_before_dispatch(self):
        with patch.object(psycopg.pq,'version',return_value=170005):
            with self.assertRaisesRegex(ValueError,'libpq_unreviewed'):
                n.connect_backend(self.config,self.parameters)
        self.wire.assert_not_called()

    def test_backend_dispatch_exception_is_original(self):
        error=OSError('synthetic dispatch failure'); self.wire.side_effect=error
        with self.assertRaises(OSError) as caught:n.connect_backend(self.config,self.parameters)
        self.assertIs(caught.exception,error)
        self.assertEqual(self.wire.call_count,1)

    def test_frozen_wrong_server_version_closes_once(self):
        self.db.info.server_version=160009
        with self.assertRaisesRegex(ValueError,'pg17_required'):
            n.connect_backend(self.config,self.parameters)
        self.db.close.assert_called_once()

    def test_disposable_factory_uses_same_constructor_and_guarded_parameters(self):
        results=[types.SimpleNamespace(returncode=0,stdout=self.parameters['password']),
                 types.SimpleNamespace(returncode=0,stdout='127.0.0.1:54329')]
        import native_runtime
        with patch.object(native_runtime.subprocess,'run',side_effect=results) as process:
            runtime=n.DisposableRuntime.disposable(types.SimpleNamespace(container='synthetic',work=self.ca.parent))
        connection=runtime.connect()
        self.assertEqual(process.call_count,2)
        self.assertEqual(self.calls[0][0],self.proven[0])
        runtime.close_owned(connection); runtime.clear()
        self.db.close.assert_called_once()

    def test_runtime_input_mutation_does_not_redirect(self):
        runtime=self.runtime()
        self.parameters.update(host='192.0.2.1',password='changed')
        runtime.connect()
        self.assertEqual(self.calls[0][0],self.proven[0])
        self.assertEqual(self.calls[0][0]['host'],'127.0.0.1')

    def test_runtime_environment_mutation_is_checked_after_proof(self):
        runtime=self.runtime()
        def mutate(parameters):
            self.real_proof(parameters);os.environ['PGSERVICE']='unopened'
        self.proof.side_effect=mutate
        with self.assertRaisesRegex(n.BindingError,'environment_changed'):runtime.connect()
        self.wire.assert_not_called()

    def test_no_staging_or_subclass_capability(self):
        with self.assertRaises(n.BindingError):n.DisposableRuntime.staging(None,None,None,Mock())
        with self.assertRaises(n.BindingError):
            n.DisposableRuntime(self.parameters,'http://127.0.0.1:59999',environment='staging')
        class Derived(n.DisposableRuntime):pass
        with self.assertRaises(n.BindingError):
            Derived(self.parameters,'http://127.0.0.1:59999',environment='disposable_ci')
        self.wire.assert_not_called()

    def test_clear_retains_owned_connection_until_actual_close(self):
        runtime=self.runtime();connection=runtime.connect();runtime.clear()
        self.assertIs(runtime._connections[id(connection)],connection)
        with self.assertRaises(n.BindingError):runtime.connect()
        # Lost parameter proof after clear stays NO_GO, but physical close still runs.
        with self.assertRaises(ValueError):runtime.close_owned(connection)
        self.db.close.assert_called_once();self.assertFalse(runtime._connections)

    def test_foreign_and_repeated_close_denied(self):
        runtime=self.runtime();connection=runtime.connect()
        foreign=types.SimpleNamespace(close=Mock())
        with self.assertRaises(n.BindingError):runtime.close_owned(foreign)
        foreign.close.assert_not_called()
        runtime.close_owned(connection)
        with self.assertRaises(n.BindingError):runtime.close_owned(connection)
        self.db.close.assert_called_once()

    def test_guard_failure_still_closes_and_keeps_primary(self):
        runtime=self.runtime();connection=runtime.connect()
        primary=ValueError('synthetic guard');self.proof.side_effect=primary
        with self.assertRaises(ValueError) as caught:runtime.close_owned(connection)
        self.assertIs(caught.exception,primary);self.db.close.assert_called_once()
        self.assertFalse(runtime._connections)

    def test_failed_close_retains_reference_without_retry_or_primary_loss(self):
        runtime=self.runtime();connection=runtime.connect()
        primary=ValueError('synthetic guard');self.proof.side_effect=primary
        self.db.close.side_effect=OSError('synthetic secondary')
        with self.assertRaises(ValueError) as caught:runtime.close_owned(connection)
        self.assertIs(caught.exception,primary)
        self.assertEqual(primary.__notes__,['native_binding_close_secondary:OSError'])
        runtime.clear();self.assertIs(runtime._connections[id(connection)],connection)
        with self.assertRaises(n.BindingError):runtime.close_owned(connection)
        self.db.close.assert_called_once()

    def test_close_error_without_guard_error_is_primary(self):
        runtime=self.runtime();connection=runtime.connect()
        primary=OSError('synthetic close');self.db.close.side_effect=primary
        with self.assertRaises(OSError) as caught:runtime.close_owned(connection)
        self.assertIs(caught.exception,primary)

    def test_actual_prerequisite_calls_binding_inside_existing_charge(self):
        from quota_candidate_v1 import runtime_registered_cleanup as c
        prerequisite=object.__new__(c.Prerequisite)
        events=[]
        def local_call(name,kind,action):
            self.assertEqual((name,kind),('engine.connect','connection'))
            events.append('precharge')
            return action()
        owner=types.SimpleNamespace(server=types.SimpleNamespace(parameters=self.parameters),_local_call=local_call)
        def proof(parameters):
            self.assertEqual(events,['unchanged','precharge'])
            return self.real_proof(parameters)
        self.proof.side_effect=proof
        with patch.object(c.Prerequisite,'unchanged',side_effect=lambda:events.append('unchanged')),\
             patch.object(c.Prerequisite,'state',return_value=types.SimpleNamespace(owner=owner)):
            backend=prerequisite.connect(self.config)
        self.assertIs(backend.db,self.db)

    def test_actual_prerequisite_charge_failure_never_reaches_helper(self):
        from quota_candidate_v1 import runtime_registered_cleanup as c
        prerequisite=object.__new__(c.Prerequisite)
        primary=ValueError('root denied')
        owner=types.SimpleNamespace(server=types.SimpleNamespace(parameters=self.parameters),
                                    _local_call=Mock(side_effect=primary))
        with patch.object(c.Prerequisite,'unchanged'),\
             patch.object(c.Prerequisite,'state',return_value=types.SimpleNamespace(owner=owner)):
            with self.assertRaises(ValueError) as caught:prerequisite.connect(self.config)
        self.assertIs(caught.exception,primary)
        self.proof.assert_not_called();self.wire.assert_not_called()

    def test_actual_prerequisite_binding_failure_never_charges(self):
        from quota_candidate_v1 import runtime_registered_cleanup as c
        prerequisite=object.__new__(c.Prerequisite)
        with patch.object(c.Prerequisite,'unchanged',side_effect=ValueError('source changed')),\
             patch.object(c.Prerequisite,'state') as state:
            with self.assertRaisesRegex(ValueError,'source changed'):prerequisite.connect(self.config)
        state.assert_not_called();self.wire.assert_not_called()

    def test_actual_local_call_keeps_uncertain_dispatch_charged(self):
        from quota_candidate_v1 import runtime_registered_bootstrap as b
        ledger=Mock();ticket=object();ledger.precharge.return_value=ticket
        owner=types.SimpleNamespace(_validate=Mock(),gate=object(),_extra_modules=[],
            _extra_binding={'test':True},execution_ledger=ledger,_admitted=True,
            _closing=True,_cleanup_selected=True,_calls=[],
            server=types.SimpleNamespace(parameters=self.parameters))
        primary=OSError('synthetic lost reply');self.wire.side_effect=primary
        with patch.object(b.source_binding,'verify',return_value={'test':True}):
            with self.assertRaises(OSError) as caught:
                b.Context._local_call(owner,'engine.connect','connection',
                    lambda:n.connect_backend(self.config,self.parameters))
        self.assertIs(caught.exception,primary)
        ledger.precharge.assert_called_once_with('auth.engine.connect')
        ledger.unknown.assert_called_once_with(ticket,reason='not_terminal')
        ledger.confirm.assert_not_called();ledger.fault.assert_not_called()
        ledger.refund.assert_not_called()
        self.assertFalse(owner._calls[0]['confirmed'])

    def test_helper_is_explicitly_bound_at_all_three_callers(self):
        from quota_candidate_v1 import runtime_registered_cleanup as c
        from quota_candidate_v1 import runtime_bootstrap_closeout as b
        import fixture_producer_scope as s
        for function in (c._State.__init__,b.collect,s.Scope.__init__):
            # Check membership in actual verify/bind list, not an unrelated import.
            tree=ast.parse(inspect.getsource(inspect.getmodule(function)))
            lists=[node for node in ast.walk(tree) if isinstance(node,(ast.List,ast.Tuple,ast.Call))]
            self.assertTrue(any('native_binding' in [ast.unparse(x) for x in
                (node.args if isinstance(node,ast.Call) else node.elts)] and
                'native_binding.costs' in [ast.unparse(x) for x in
                (node.args if isinstance(node,ast.Call) else node.elts)] for node in lists))

    def test_existing_module_verifier_requires_exact_helper_registration(self):
        import admission_module_binding as binding
        source=pathlib.Path(n.__file__).resolve()
        checkout=source.parent.parent
        relative=source.relative_to(checkout).as_posix()
        candidate=pathlib.Path(self.temp.name)/'candidate';candidate.mkdir()
        pinned=candidate/relative;pinned.parent.mkdir();pinned.write_bytes(source.read_bytes())
        gate=types.SimpleNamespace(sources=candidate,out=pathlib.Path(self.temp.name))
        manifest=gate.out/'candidate.json'
        with patch.dict(os.environ,{'GITHUB_WORKSPACE':str(checkout)}):
            manifest.write_text(json.dumps({'sources':{}}))
            with self.assertRaisesRegex(binding.ModuleBindingError,'source_not_registered'):
                binding.verify(gate,[n])
            manifest.write_text(json.dumps({'sources':{relative:hashlib.sha256(source.read_bytes()).hexdigest()}}))
            self.assertEqual(binding.verify(gate,[n])['selected_module_count'],1)
            pinned.write_bytes(pinned.read_bytes()+b'\n')
            with self.assertRaisesRegex(binding.ModuleBindingError,'candidate_hash'):
                binding.verify(gate,[n])


if __name__=='__main__':unittest.main()
