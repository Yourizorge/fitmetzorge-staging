"""Pure backend failure-path regressions. Protocol doubles, no DB/Auth/network.

These tests execute the real Session transaction and backend control flow; fake
SQL results do not establish PostgreSQL locking or runtime integration evidence.
"""
import copy
import sys
import types
import unittest
import uuid
from unittest.mock import Mock, patch

import selected_integration_backend as B
import selected_integration_runner as R
from protocol import Session, secondary_failures


RUN='77000000-0000-4000-8000-000000000001'


class LocalAuthDouble:
    pass


class DeniedDouble(Exception):
    pass


def import_doubles(store=None):
    """Only the imports used by attach/perform; no driver import or connection."""
    constructor=store or Mock(return_value=object())
    return patch.dict(sys.modules, {
        'store':types.SimpleNamespace(Store=constructor, LocalAuth=LocalAuthDouble,
                                      Denied=DeniedDouble),
        'registration_store':types.SimpleNamespace(RegistrationStore=Mock(return_value=object())),
        'composed_store':types.SimpleNamespace(ComposedStore=Mock(return_value=object())),
    })


class ConnectionDouble:
    def __init__(self):
        self.calls=[]; self.rows=[]; self.errors={}; self.cursor=7
        self.snapshot_rows={name:[] for name in B.TABLE_COLUMNS}
        self.write_between_reads=False

    def execute(self, query, parameters=None):
        self.calls.append((query,copy.deepcopy(parameters)))
        if query in self.errors:
            raise self.errors[query]
        if 'for update' in query.lower():
            return types.SimpleNamespace(fetchall=lambda:copy.deepcopy(self.rows))
        if 'max(id)' in query:
            return types.SimpleNamespace(fetchone=lambda:{'cursor':self.cursor})
        if query.startswith('select * from '):
            table=query.split(B.SCHEMA+'.',1)[1].split()[0]
            if self.write_between_reads:self.cursor=8
            return types.SimpleNamespace(fetchall=lambda:copy.deepcopy(self.snapshot_rows[table]))
        return types.SimpleNamespace(fetchall=lambda:[])


class BackendTests(unittest.TestCase):
    def backend(self):
        connection=ConnectionDouble()
        prior=Mock()
        admin=Session(connection,prior,'pure-test')
        claims={role:{'sub':str(uuid.uuid5(uuid.UUID(RUN),role)),
                      'session_id':str(uuid.uuid5(uuid.UUID(RUN),'session-'+role))}
                for role in ('a','b','trainer','outsider')}
        ctx={'admin':admin,'auth':LocalAuthDouble(),'claims':claims,
             'accounts':{role:{'email':'fmz-0@example.invalid','password':'synthetic-only'} for role in claims},
             'tokens':{role:'synthetic-only' for role in claims},'dsn':'NOT_A_DSN'}
        gate=types.SimpleNamespace(attach_budget=Mock(return_value=True),abort=Mock(),closeout=Mock(),
            io_before=Mock(return_value={'complete':True,'control_sha':'a'*64,'reference':'fake'}))
        backend=B.LocalBackend(ctx,gate)
        backend.verify_sources=Mock()
        admission={'run_id':RUN,'actors':{k:v['sub'] for k,v in claims.items()}}
        return backend,connection,prior,admission

    def attach(self, backend, admission, store=None):
        with import_doubles(store):backend.attach(Mock(),admission,Mock())

    def cleanup_backend(self):
        backend,connection,prior,admission=self.backend()
        self.attach(backend,admission)
        backend.fixtures_confirmed=True
        step=R.Step('cleanup','I6','cleanup')
        backend.prepared[step.id]={'request_id':str(uuid.uuid5(uuid.UUID(RUN),'cleanup'))}
        connection.rows=[{'id':value,'fixture_run':RUN,
                          'member_id':backend.claims[name[-1].lower()]['sub'],
                          'owner_id':backend.claims[name[-1].lower()]['sub']}
                         for name,value in backend.ids.items()]
        return backend,connection,step

    def perform_cleanup(self,backend,step):
        with import_doubles():return backend.perform(step,{})

    def test_partial_attach_rejection_preserves_existing_observer(self):
        backend,connection,prior,admission=self.backend()
        backend.gate.attach_budget.return_value=False
        with self.assertRaisesRegex(R.Stop,'external_accounting_missing'):
            self.attach(backend,admission)
        backend.abort(allow_fixture_delete=False)
        self.assertIs(backend.ctx['admin'].observer,prior)
        self.assertEqual(connection.calls,[])

    def test_optional_lifecycle_callback_same_identity_in_all_three_stores(self):
        for supplied in (False,True):
            backend,connection,_,admission=self.backend()
            observer=Mock() if supplied else None
            if supplied:backend.gate.native_lifecycle_observer=observer
            with import_doubles():
                primary=sys.modules['store'].Store
                historical=sys.modules['registration_store'].RegistrationStore
                backend.attach(Mock(),admission,Mock())
                self.assertIs(primary.call_args.kwargs['lifecycle_observer'],observer)
                self.assertEqual(historical.call_count,2)
                for call in historical.call_args_list:
                    self.assertIs(call.kwargs['lifecycle_observer'],observer)
            self.assertEqual(connection.calls,[])
            self.assertNotIn('native_lifecycle_observer',B.GATE_METHODS)

    def test_present_invalid_lifecycle_callback_rejected_before_attach_or_app(self):
        for value in (None,False,{},'not-callable'):
            backend,connection,prior,admission=self.backend()
            backend.gate.native_lifecycle_observer=value
            with import_doubles():
                with self.assertRaisesRegex(R.Stop,'native_lifecycle_observer_invalid'):
                    backend.attach(Mock(),admission,Mock())
                sys.modules['store'].Store.assert_not_called()
                sys.modules['registration_store'].RegistrationStore.assert_not_called()
            backend.gate.attach_budget.assert_not_called()
            self.assertFalse(backend.started);self.assertEqual(connection.calls,[])
            self.assertIs(backend.ctx['admin'].observer,prior)

    def test_selected_rls_optional_callback_only_passed_when_supplied(self):
        from contextlib import contextmanager
        for supplied in (False,True):
            backend,_,_,admission=self.backend()
            callback=Mock() if supplied else None
            if supplied:backend.gate.native_lifecycle_observer=callback
            self.attach(backend,admission)
            backend.primary=types.SimpleNamespace(connect=Mock())
            seen=[];primary=RuntimeError('synthetic-only')
            @contextmanager
            def transaction(*args,**kwargs):
                seen.append(kwargs)
                raise primary
                yield
            with patch('protocol.transaction',transaction):
                with self.assertRaises(RuntimeError) as caught:backend.rls_checks()
            self.assertIs(caught.exception,primary)
            self.assertEqual(seen,[{'lifecycle_observer':callback}] if supplied else [{}])

    def test_partial_attach_exception_preserves_existing_observer(self):
        backend,_,prior,admission=self.backend()
        error=OSError('synthetic-only')
        backend.gate.attach_budget.side_effect=error
        with self.assertRaises(OSError) as caught:self.attach(backend,admission)
        self.assertIs(caught.exception,error)
        backend.abort(allow_fixture_delete=False)
        self.assertIs(backend.ctx['admin'].observer,prior)

    def test_native_sql_observer_all_three_constructors_exact_event_after_charge(self):
        for supplied in (False,True):
            backend,connection,_,admission=self.backend();order=[];seen=[];meter=Mock()
            meter.charge.side_effect=lambda:order.append('charge')
            def callback(event):
                order.append('recorder');seen.append(event)
                self.assertEqual(backend.events[-1],event)
                self.assertIsNot(backend.events[-1],event)
            if supplied:backend.gate.native_sql_observer=callback
            with import_doubles():
                backend.attach(meter,admission,Mock())
                observers=([sys.modules['store'].Store.call_args.kwargs['observer']]+
                    [c.kwargs['observer'] for c in sys.modules['registration_store'].RegistrationStore.call_args_list])
            self.assertEqual(len(observers),3)
            for index,observer in enumerate(observers):
                self.assertEqual(observer,backend.observe_native)
                start={'phase':'started','operation':'synthetic-app','ordinal':index+1}
                end={**start,'phase':'completed','confirmed':True}
                observer(start);observer(end)
                if supplied:self.assertIs(seen[-2],start);self.assertIs(seen[-1],end)
            self.assertEqual(meter.charge.call_count,3);self.assertEqual(len(backend.events),6)
            self.assertEqual(order,['charge','recorder','recorder']*3 if supplied else ['charge']*3)
            self.assertEqual(connection.calls,[])
            self.assertNotIn('native_sql_observer',B.GATE_METHODS)

    def test_present_invalid_native_sql_observer_rejected_before_attach_sideeffects(self):
        for value in (None,False,{},'not-callable'):
            backend,connection,prior,admission=self.backend()
            backend.gate.native_sql_observer=value
            with import_doubles():
                with self.assertRaisesRegex(R.Stop,'native_sql_observer_invalid'):
                    backend.attach(Mock(),admission,Mock())
                sys.modules['store'].Store.assert_not_called()
                sys.modules['registration_store'].RegistrationStore.assert_not_called()
            backend.verify_sources.assert_not_called();backend.gate.attach_budget.assert_not_called()
            self.assertFalse(backend.started);self.assertFalse(backend.admin_observer_installed)
            self.assertIs(backend.ctx['admin'].observer,prior);self.assertEqual(connection.calls,[])

    def test_native_sql_started_recorder_error_keeps_precharge_no_dispatch_no_refund(self):
        from test_selected_integration_runner import admission as fake_admission
        backend,_,_,admission=self.backend();meter=R.Budget(fake_admission()['budget']);meter.begin(R.steps()[0])
        primary=OSError('synthetic-only');callback=Mock(side_effect=primary)
        backend.gate.native_sql_observer=callback
        with import_doubles():backend.attach(meter,admission,Mock())
        connection=ConnectionDouble();session=Session(connection,backend.observe_native,'synthetic-app')
        with self.assertRaises(OSError) as caught:session.execute('select synthetic_only')
        self.assertIs(caught.exception,primary);self.assertEqual(meter.used,1)
        self.assertEqual(connection.calls,[]);self.assertEqual(len(backend.events),1)
        self.assertEqual(backend.events[0]['phase'],'started')
        self.assertEqual(callback.call_count,1)

    def test_native_sql_completed_failure_preserves_protocol_primary_and_charge(self):
        from test_selected_integration_runner import admission as fake_admission
        for driver_fails in (False,True):
            backend,_,_,admission=self.backend();meter=R.Budget(fake_admission()['budget']);meter.begin(R.steps()[0])
            primary=ConnectionError('synthetic-driver');recorder_error=OSError('synthetic-recorder');seen=[]
            def callback(event):
                seen.append(event)
                if event['phase']=='completed':raise recorder_error
            backend.gate.native_sql_observer=callback
            with import_doubles():backend.attach(meter,admission,Mock())
            connection=ConnectionDouble()
            if driver_fails:connection.errors['select synthetic_only']=primary
            with self.assertRaises((ConnectionError,OSError)) as caught:
                Session(connection,backend.observe_native,'synthetic-app').execute('select synthetic_only')
            self.assertIs(caught.exception,primary if driver_fails else recorder_error)
            self.assertEqual(meter.used,1);self.assertEqual(len(connection.calls),1)
            self.assertEqual([e['phase'] for e in backend.events],['started','completed'])
            self.assertEqual(backend.events[-1]['confirmed'],not driver_fails)
            self.assertEqual(seen,backend.events)
            if driver_fails:self.assertEqual(secondary_failures(primary),({'phase':'observer_completed','class':'OSError'},))

    def test_meter_failure_stops_native_recorder_and_dispatch(self):
        backend,_,_,admission=self.backend();backend.gate.native_sql_observer=Mock()
        self.attach(backend,admission);primary=R.Stop('command_budget');backend.meter.charge.side_effect=primary
        connection=ConnectionDouble()
        with self.assertRaises(R.Stop) as caught:
            Session(connection,backend.observe_native,'synthetic-app').execute('select synthetic_only')
        self.assertIs(caught.exception,primary);backend.gate.native_sql_observer.assert_not_called()
        self.assertEqual(backend.events,[]);self.assertEqual(connection.calls,[])

    def test_admin_events_keep_existing_wrapper_never_enter_native_recorder(self):
        backend,connection,prior,admission=self.backend()
        backend.gate.native_sql_observer=Mock();backend.gate.native_lifecycle_observer=Mock()
        self.attach(backend,admission)
        backend.admin.execute('select synthetic_admin')
        self.assertEqual(len(connection.calls),1);self.assertEqual(backend.meter.charge.call_count,1)
        self.assertEqual([e['phase'] for e in backend.events],['started','completed'])
        self.assertEqual([c.args[0] for c in prior.call_args_list],backend.events)
        backend.gate.native_sql_observer.assert_not_called();backend.gate.native_lifecycle_observer.assert_not_called()

    def test_selected_rls_routes_sql_observer_and_optional_lifecycle_separately(self):
        from contextlib import contextmanager
        for supplied in (False,True):
            backend,connection,_,admission=self.backend();callback=Mock();lifecycle=Mock()
            if supplied:
                backend.gate.native_sql_observer=callback;backend.gate.native_lifecycle_observer=lifecycle
            self.attach(backend,admission);backend.primary=types.SimpleNamespace(connect=Mock())
            primary=RuntimeError('synthetic-stop');event={'phase':'started','operation':'selected_rls_read'}
            @contextmanager
            def transaction(connect,observer,operation,**kwargs):
                self.assertEqual(operation,'selected_rls_read');self.assertEqual(observer,backend.observe_native)
                self.assertEqual(kwargs,{'lifecycle_observer':lifecycle} if supplied else {})
                observer(event)
                raise primary
                yield
            with patch('protocol.transaction',transaction):
                with self.assertRaises(RuntimeError) as caught:backend.rls_checks()
            self.assertIs(caught.exception,primary);self.assertEqual(backend.meter.charge.call_count,1)
            self.assertEqual(backend.events,[event]);self.assertEqual(connection.calls,[])
            if supplied:callback.assert_called_once_with(event)
            else:callback.assert_not_called()
            lifecycle.assert_not_called()

    def test_abort_does_not_replace_observer_installed_by_outer_gate(self):
        backend,_,_,admission=self.backend();outer=Mock()
        def partial(*args):
            backend.ctx['admin'].observer=outer
            raise OSError('synthetic-only')
        backend.gate.attach_budget.side_effect=partial
        with self.assertRaises(OSError):self.attach(backend,admission)
        backend.abort(allow_fixture_delete=False)
        self.assertIs(backend.ctx['admin'].observer,outer)

    def test_failure_after_install_restores_original_once(self):
        backend,_,prior,admission=self.backend()
        with self.assertRaises(OSError):
            self.attach(backend,admission,Mock(side_effect=OSError('synthetic-only')))
        self.assertIsNot(backend.admin.observer,prior)
        backend.abort(allow_fixture_delete=False)
        self.assertIs(backend.admin.observer,prior)
        replacement=Mock();backend.admin.observer=replacement
        backend.abort(allow_fixture_delete=False)
        self.assertIs(backend.admin.observer,replacement)

    def test_finish_restores_installed_observer(self):
        backend,_,prior,admission=self.backend();self.attach(backend,admission)
        result={'fake':True};backend.gate.closeout.return_value=result
        self.assertIs(backend.finish(),result)
        self.assertIs(backend.admin.observer,prior)

    def test_cleanup_locks_exact_owned_rows_before_delete_in_same_transaction(self):
        backend,connection,step=self.cleanup_backend()
        self.assertEqual(self.perform_cleanup(backend,step),{'ok':True})
        queries=[q for q,_ in connection.calls]
        self.assertEqual(queries[0],'BEGIN');self.assertEqual(queries[-1],'COMMIT')
        locks=[(i,q,p) for i,(q,p) in enumerate(connection.calls) if 'for update' in q.lower()]
        self.assertEqual(len(locks),1)
        i,q,p=locks[0]
        self.assertIn('order by id for update',q.lower())
        self.assertEqual(p,[sorted(backend.ids.values())])
        deletes=[(j,q,p) for j,(q,p) in enumerate(connection.calls) if q.startswith('delete ')]
        self.assertEqual(len(deletes),4)
        for j,q,p in deletes:
            self.assertGreater(j,i)
            self.assertIn('fixture_run',q);self.assertIn('member_id',q);self.assertIn('owner_id',q)
            self.assertIn(RUN,p)
        self.assertFalse(any('delete from '+B.SCHEMA+'.audit' in q for q in queries))

    def test_cleanup_foreign_run_member_or_owner_rolls_back_before_delete(self):
        for field in ('fixture_run','member_id','owner_id'):
            with self.subTest(field=field):
                backend,connection,step=self.cleanup_backend()
                connection.rows[0][field]=str(uuid.uuid5(uuid.UUID(RUN),'foreign'))
                with self.assertRaisesRegex(R.Stop,'cleanup_ownership'):self.perform_cleanup(backend,step)
                self.assertFalse(any(q.startswith('delete ') for q,_ in connection.calls))
                self.assertEqual(connection.calls[-1][0],'ROLLBACK')

    def test_cleanup_missing_or_duplicate_locked_row_denied(self):
        for mode in ('missing','duplicate'):
            with self.subTest(mode=mode):
                backend,connection,step=self.cleanup_backend()
                if mode=='missing':connection.rows.pop()
                else:connection.rows[-1]=copy.deepcopy(connection.rows[0])
                with self.assertRaisesRegex(R.Stop,'cleanup_ownership'):self.perform_cleanup(backend,step)
                self.assertFalse(any(q.startswith('delete ') for q,_ in connection.calls))

    def test_cleanup_lock_failure_no_delete(self):
        backend,connection,step=self.cleanup_backend()
        execute=connection.execute;original=ConnectionError('synthetic-only')
        def failed(query,parameters=None):
            if 'for update' in query.lower():raise original
            return execute(query,parameters)
        connection.execute=failed
        with self.assertRaises(ConnectionError) as caught:self.perform_cleanup(backend,step)
        self.assertIs(caught.exception,original)
        self.assertEqual([q for q,_ in connection.calls],['BEGIN','ROLLBACK'])

    def test_cleanup_unknown_commit_not_retried_and_primary_preserved(self):
        backend,connection,step=self.cleanup_backend()
        original=ConnectionError('synthetic-commit-unknown')
        connection.errors={'COMMIT':original,'ROLLBACK':OSError('synthetic-rollback')}
        with self.assertRaises(ConnectionError) as caught:self.perform_cleanup(backend,step)
        self.assertIs(caught.exception,original)
        self.assertEqual([q for q,_ in connection.calls].count('COMMIT'),1)
        self.assertEqual(len([q for q,_ in connection.calls if q.startswith('delete ')]),4)
        self.assertEqual(secondary_failures(original),({'phase':'rollback','class':'OSError'},))

    def test_partial_delete_error_stops_later_deletes_preserves_primary(self):
        backend,connection,step=self.cleanup_backend()
        original=OSError('synthetic-delete');execute=connection.execute;deletes=[]
        def failed(query,parameters=None):
            if query.startswith('delete '):
                deletes.append(query)
                if len(deletes)==2:raise original
            return execute(query,parameters)
        connection.execute=failed
        with self.assertRaises(OSError) as caught:self.perform_cleanup(backend,step)
        self.assertIs(caught.exception,original);self.assertEqual(len(deletes),2)
        self.assertEqual(connection.calls[-1][0],'ROLLBACK')
        self.assertFalse(any(q=='COMMIT' for q,_ in connection.calls))

    def test_snapshot_cursor_precedes_every_scoped_read(self):
        backend,connection,_,admission=self.backend();self.attach(backend,admission)
        connection.write_between_reads=True
        rows,before=backend.snapshot()
        self.assertEqual(before['audit_cursor'],7)
        self.assertEqual(connection.cursor,8)
        self.assertIn('max(id)',connection.calls[0][0])
        self.assertEqual(len(connection.calls),5)
        self.assertEqual(rows,{name:[] for name in B.TABLE_COLUMNS})

    def test_failed_cursor_stops_before_scoped_reads_and_io_witness(self):
        backend,connection,_,admission=self.backend();self.attach(backend,admission)
        original=OSError('synthetic-cursor');execute=connection.execute
        def failed(query,parameters=None):
            if 'max(id)' in query:raise original
            return execute(query,parameters)
        connection.execute=failed
        with self.assertRaises(OSError) as caught:backend.snapshot()
        self.assertIs(caught.exception,original)
        self.assertEqual(connection.calls,[])
        backend.gate.io_before.assert_not_called()


if __name__=='__main__':unittest.main()
