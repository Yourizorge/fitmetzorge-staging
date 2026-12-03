"""Offline runner/real-adapter control tests; no PG/Auth/container or CI execution.

HTTP/admin/gate witnesses below are explicit fakes. The domain schedule uses the
existing deterministic Node worker, not a second implementation of product rules.
"""
import copy
import datetime
import json
import pathlib
import os
import subprocess
import tempfile
import types
import unittest
import uuid
from dataclasses import asdict
from unittest.mock import Mock, patch

# Reuse the existing import-only psycopg placeholder. Its connect raises, and no
# assertion below may treat it as a database or authenticated-session witness.
import test_product_cohesion_contract as imports_only
from store import Denied, domain
from protocol import secondary_failures
from release_selection import require_action, SelectionDenied
import selected_integration_runner as R
import selected_integration_backend as B


SOURCES={'fixture.py':'a'*64}
RUN='77000000-0000-4000-8000-000000000001'


def budget():
    values={s.id:100 for s in R.steps()}
    phases={p:max(1,sum(values[s.id] for s in R.steps() if s.phase==p)) for p in R.PHASES}
    return {'total':sum(values.values())+400,'seconds':300,'cleanup_seconds':120,
            'cleanup_reserve':400,'steps':values,'phases':phases}


def admission():
    return {'kind':'LOCAL_SELECTED_DISPOSABLE','full_day21':False,'source_commit':'b'*40,
        'source_sha256':R.sha(SOURCES),'register_sha256':R.sha([asdict(s) for s in R.steps()]),
        'run_id':RUN,'budget':budget()}


class MemoryJournal:
    def __init__(self):self.values={};self.hashes={};self.fail=None
    def save(self,name,value):
        if self.fail==name:raise OSError('private-secret-never-export')
        if name in self.values:raise AssertionError('overwritten')
        self.values[name]=copy.deepcopy(value);self.hashes[name]=R.sha(value)
        return self.hashes[name]


class FakeBackend:
    simulated=True
    def __init__(self):
        self.calls=[];self.fail_action=None;self.fail_measure=None;self.fail_abort=None;self.fail_attach=None
        self.bad_pair=None;self.before={'control_sha':R.sha('control'),'scope_sha':R.sha('scope')}
    def attach(self,meter,admission,journal):
        self.meter=meter
        if self.fail_attach:raise self.fail_attach
    def prepare(self,s):
        self.calls.append(('prepare',s.id));self.meter.charge()
        return dict(self.before),{'writes':[],'after_scope_sha':self.before['scope_sha']}
    def perform(self,s,intent):
        self.calls.append(('perform',s.id));self.meter.charge()
        if self.fail_action:raise self.fail_action
        return {'ok':True}
    def measure(self,s,b,i):
        self.calls.append(('measure',s.id));self.meter.charge()
        if self.fail_measure:raise self.fail_measure
        result={**self.before,'own_temp_writes':0,'io_complete':True,'terminal_confirmed':True}
        if self.bad_pair:result.update(self.bad_pair)
        return result,[]
    def validate_outcome(self,*args):pass
    def pair_saved(self,*args):pass
    def finish(self):return {**{k:True for k in R.CLOSURE_FLAGS},'simulated':True,'source_sha256':R.sha(SOURCES),
        'own_temp_writes':0,'writes_outside_allowlist':0,'unknown_dispatches':0}
    def abort(self,*,allow_fixture_delete):
        self.calls.append(('abort',allow_fixture_delete));self.meter.charge()
        if self.fail_abort:raise self.fail_abort


class OrchestrationTests(unittest.TestCase):
    def run_fake(self,b=None,j=None,a=None):
        b=b or FakeBackend();j=j or MemoryJournal()
        return R.execute(a or admission(),b,j,actual_sources=SOURCES),b,j
    def test_complete_fake_never_is_real_pass(self):
        result,b,j=self.run_fake()
        self.assertEqual(result['status'],'FAKE_CONTRACT_PASS');self.assertFalse(result['READY'])
        self.assertEqual(result['completed'],[s.id for s in R.steps()])
        for s in R.steps():self.assertIn(s.id+'-validated',j.values)
    def test_action_and_measure_error_preserve_action(self):
        b=FakeBackend();original=ValueError('secret-action');b.fail_action=original;b.fail_measure=OSError('secret-measure')
        j=MemoryJournal()
        with self.assertRaises(ValueError) as caught:self.run_fake(b,j)
        self.assertIs(caught.exception,original)
        self.assertIn({'phase':'after_measurement','class':'OSError'},secondary_failures(original))
        self.assertTrue(j.values['stop']['pair_incomplete']);self.assertIn(('abort',False),b.calls)
        self.assertNotIn('secret',json.dumps(j.values))
    def test_action_measure_and_cleanup_error_keep_primary(self):
        b=FakeBackend();b.fail_action=KeyboardInterrupt();b.fail_measure=OSError();b.fail_abort=RuntimeError()
        j=MemoryJournal()
        with self.assertRaises(KeyboardInterrupt):self.run_fake(b,j)
        self.assertEqual(j.values['stop']['class'],'KeyboardInterrupt')
        self.assertEqual({s['phase'] for s in j.values['stop']['secondary']},{'abort','after_measurement'})
    def test_measure_without_action_error_stops_no_next_mutation(self):
        b=FakeBackend();b.fail_measure=OSError()
        with self.assertRaises(OSError):self.run_fake(b)
        self.assertEqual([x for x in b.calls if x[0]=='perform'],[('perform','identity')])
    def test_write_pair_drift_stops(self):
        for bad in ({'control_sha':'changed'},{'scope_sha':'changed'}, {'own_temp_writes':1},
                    {'io_complete':False},{'terminal_confirmed':False}):
            with self.subTest(bad=bad):
                b=FakeBackend();b.bad_pair=bad
                with self.assertRaises(R.Stop):self.run_fake(b)
                self.assertIn(('abort',False),b.calls)
    def test_attach_partial_failure_is_closed(self):
        b=FakeBackend();b.fail_attach=ValueError('private')
        with self.assertRaises(ValueError):self.run_fake(b)
        self.assertIn(('abort',True),b.calls)
    def test_admission_storage_failure_does_not_attach(self):
        b=FakeBackend();b.meter=Mock();j=MemoryJournal();j.fail='admission'
        with self.assertRaises(OSError):self.run_fake(b,j)
        self.assertNotIn(('prepare','identity'),b.calls)
        self.assertFalse(any(c[0]=='abort' for c in b.calls))
    def test_after_storage_failure_preserves_action(self):
        b=FakeBackend();original=ValueError();b.fail_action=original;j=MemoryJournal();j.fail='identity-after'
        with self.assertRaises(ValueError) as caught:self.run_fake(b,j)
        self.assertIs(caught.exception,original)
    def test_missing_real_gate_stops_before_attach(self):
        b=FakeBackend();b.simulated=False;b.verify_gate=Mock(return_value=True)
        with self.assertRaisesRegex(R.Stop,'gate_execution_authorization'):self.run_fake(b)
        self.assertEqual(b.calls,[])
    def test_partial_final_witness_never_passes(self):
        for missing in R.CLOSURE_FLAGS:
            b=FakeBackend();receipt=b.finish();receipt[missing]=False;b.finish=lambda:receipt
            with self.subTest(missing=missing),self.assertRaisesRegex(R.Stop,'closure_unverified'):self.run_fake(b)
    def test_unknown_final_accounting_never_passes(self):
        b=FakeBackend();receipt=b.finish();receipt['unknown_dispatches']=1;b.finish=lambda:receipt
        with self.assertRaisesRegex(R.Stop,'closure_accounting'):self.run_fake(b)
    def test_false_original_gate_cannot_be_self_declared_pass(self):
        b=FakeBackend();b.simulated=False;b.verify_gate=Mock(return_value=False)
        a=admission();a['gates']={k:{'run_id':RUN,'source_sha256':R.sha(SOURCES),'status':'PASS'} for k in R.REQUIRED_GATES}
        a['gates']['execution_authorization']['authorization_sha256']=R.sha({k:a.get(k) for k in ('kind','run_id','source_commit','source_sha256','register_sha256','budget','full_day21','fixture_expires_at','actors')})
        with self.assertRaisesRegex(R.Stop,'gate_original'):self.run_fake(b,a=a)
    def test_self_enlarged_budget_not_authorized_by_source_only(self):
        b=FakeBackend();b.simulated=False;b.verify_gate=Mock(return_value=True)
        a=admission();a['gates']={k:{'run_id':RUN,'source_sha256':R.sha(SOURCES),'status':'PASS'} for k in R.REQUIRED_GATES}
        with self.assertRaisesRegex(R.Stop,'authorization_budget_binding'):self.run_fake(b,a=a)
    def test_source_register_and_day21_fail_closed(self):
        for key,value in [('source_sha256','0'*64),('register_sha256','0'*64),('full_day21',True)]:
            a=admission();a[key]=value
            with self.subTest(key=key),self.assertRaises(R.Stop):self.run_fake(a=a)
    def test_exact_write_multiplicity_actor_and_transaction(self):
        row={'table':R.SCHEMA+'.workspaces','operation':'DELETE','key_sha':'a'*64,'actor_sha':'b'*64,'workspace':RUN,'request_id':RUN,'xid':'32'}
        expected={k:v for k,v in row.items() if k!='xid'}
        b={'control_sha':R.sha('control'),'scope_sha':R.sha('scope')};a={**b,'scope_sha':R.sha('new'),'io_complete':True,'own_temp_writes':0,'terminal_confirmed':True}
        intent={'writes':[expected],'after_scope_sha':R.sha('new')}
        self.assertTrue(R.validate_pair(b,a,intent,[row]))
        for rows in ([],[row,row],[{**row,'actor_sha':'wrong'}],[{**row,'xid':''}]):
            with self.subTest(rows=rows),self.assertRaises(R.Stop):R.validate_pair(b,a,intent,rows)
    def test_delete_order_does_not_change_frozen_intent(self):
        rows=[{'table':R.SCHEMA+'.workspaces','operation':'DELETE','key_sha':R.sha(key),'actor_sha':'b'*64,'workspace':RUN,'request_id':RUN,'xid':'8'} for key in ('x','y')]
        intent={'writes':[{k:v for k,v in row.items() if k!='xid'} for row in rows],'after_scope_sha':R.sha('new')}
        original=copy.deepcopy(intent)
        R.validate_pair({'control_sha':R.sha('control'),'scope_sha':R.sha('old')}, {'control_sha':R.sha('control'),'scope_sha':R.sha('new'),'io_complete':True,'own_temp_writes':0,'terminal_confirmed':True},intent,list(reversed(rows)))
        self.assertEqual(intent,original)

    def test_incomplete_or_wrongly_typed_measurement_never_admits_next_action(self):
        for field,value in [('control_sha',None),('scope_sha',''),('io_complete','yes'),
                            ('terminal_confirmed',1),('own_temp_writes',False),('own_temp_writes',None)]:
            b=FakeBackend();b.bad_pair={field:value};j=MemoryJournal()
            with self.subTest(field=field,value=value),self.assertRaises(R.Stop):self.run_fake(b,j)
            self.assertNotIn(('perform','fixtures'),b.calls)
            self.assertIn(('abort',False),b.calls)
            self.assertTrue(j.values['stop']['pair_incomplete'])

    def test_matching_but_malformed_write_identity_is_not_evidence(self):
        original={'table':R.SCHEMA+'.workspaces','operation':'DELETE','key_sha':'a'*64,'actor_sha':'b'*64,'workspace':RUN,'request_id':RUN,'xid':'32'}
        before={'control_sha':R.sha('control'),'scope_sha':R.sha('old')}
        after={**before,'scope_sha':R.sha('new'),'io_complete':True,'own_temp_writes':0,'terminal_confirmed':True}
        for key,value in [('table','auth.users'),('operation','UPSERT'),('key_sha',''),('actor_sha',None),('workspace','missing'),('request_id',''),('xid','0')]:
            row={**original,key:value};intent={'writes':[{k:v for k,v in row.items() if k!='xid'}],'after_scope_sha':after['scope_sha']}
            with self.subTest(key=key),self.assertRaises(R.Stop):R.validate_pair(before,after,intent,[row])


class BudgetJournalTests(unittest.TestCase):
    def test_unknown_cost_or_absent_step_not_zero(self):
        for change in ('missing','unknown','negative'):
            b=budget()
            if change=='missing':b['steps'].pop('cleanup')
            else:b['steps']['cleanup']=None if change=='unknown' else -1
            with self.assertRaises(R.Stop):R.Budget(b)
    def test_closure_reserve_required_in_total(self):
        b=budget();b['total']-=1
        with self.assertRaisesRegex(R.Stop,'safety_budget'):R.Budget(b)
    def test_failed_dispatch_is_not_credited(self):
        m=R.Budget(budget());m.begin(R.steps()[0]);m.charge(100)
        with self.assertRaisesRegex(R.Stop,'step_budget'):m.charge()
        self.assertEqual(m.used,100)
    def test_cleanup_has_separate_hard_deadline(self):
        now=[0.0];m=R.Budget(budget(),lambda:now[0]);m.begin(R.steps()[0])
        now[0]=300
        with self.assertRaisesRegex(R.Stop,'time_budget'):m.charge()
        m.safety_mode();m.charge();now[0]=420
        with self.assertRaisesRegex(R.Stop,'cleanup_time_budget'):m.charge()
        m.safety_mode() # cannot extend the window by calling it twice
        with self.assertRaisesRegex(R.Stop,'cleanup_time_budget'):m.charge()
    def test_atomic_receipt_run_collision_and_readback(self):
        with tempfile.TemporaryDirectory() as d:
            journal=R.Journal(d,RUN);digest=journal.save('before',{'hash':'a'*64})
            self.assertEqual(len(digest),64)
            with self.assertRaises(FileExistsError):journal.save('before',{})
            with self.assertRaises(FileExistsError):R.Journal(d,RUN)
            with self.assertRaises(R.Stop):journal.save('../escape',{})
    def test_interrupted_publication_has_no_completed_receipt(self):
        with tempfile.TemporaryDirectory() as d:
            journal=R.Journal(d,RUN)
            with patch.object(R.os,'link',side_effect=OSError()),self.assertRaises(OSError):journal.save('before',{'hash':'x'})
            self.assertFalse((journal.path/'before.json').exists())
            self.assertEqual(len(list(journal.path.glob('*.part'))),1)
            self.assertNotIn('before',journal.hashes)
    def test_no_negative_step_has_generic_denial(self):
        for step in R.steps():
            if step.outcome in ('denied','stale','injected'):self.assertTrue(R.denial_code(step))


class BackendControlTests(unittest.TestCase):
    def backend(self):
        b=B.LocalBackend({},Mock());b.ids={};b.run_id=RUN;b.admin=types.SimpleNamespace(observer=None)
        b.claims={'b':{'sub':RUN}};b.tokens={'b':'synthetic-token'};return b
    def test_first_action_starts_http_before_accessing_app(self):
        b=self.backend();s=next(x for x in R.steps() if x.id=='B_recovery')
        b.prepared[s.id]={'workspace':RUN,'request_id':RUN,'version':0,'request':{'action':'recovery','data':{}}}
        calls=[]
        class Client:
            def call(self,path,data=None,csrf=None):
                calls.append(path)
                return (200,{'csrf':'fake'}) if path=='today' else (200,{'version':1})
        def start(role):
            b.app=types.SimpleNamespace(release_slice=None);b.started=True;return Client()
        b.client=start
        self.assertEqual(b.perform(s,{})['version'],1);self.assertEqual(calls,['today','action'])
        self.assertEqual(b.app.release_slice,'recovery19_today20')
    def test_abort_runs_gate_even_if_stop_http_fails(self):
        b=self.backend();primary=RuntimeError('private');b.stop_http=Mock(side_effect=primary)
        b.gate.abort=Mock(side_effect=OSError('also-private'))
        with self.assertRaises(RuntimeError) as caught:b.abort(allow_fixture_delete=True)
        self.assertIs(caught.exception,primary);self.assertFalse(b.gate.abort.call_args.kwargs['allow_fixture_delete'])
        self.assertIn({'phase':'gate_abort','class':'OSError'},secondary_failures(primary))
    def test_partial_attach_cannot_authorize_fixture_cleanup(self):
        b=self.backend();b.abort(allow_fixture_delete=True)
        self.assertFalse(b.gate.abort.call_args.kwargs['allow_fixture_delete'])
    def test_existing_collision_never_becomes_owned_cleanup(self):
        b=self.backend();b.attached=True;b.abort(allow_fixture_delete=True)
        self.assertFalse(b.gate.abort.call_args.kwargs['allow_fixture_delete'])
        b.pair_saved(next(s for s in R.steps() if s.kind=='fixtures'),'a'*64)
        b.abort(allow_fixture_delete=True)
        self.assertTrue(b.gate.abort.call_args.kwargs['allow_fixture_delete'])
    def test_failed_thread_start_does_not_deadlock_shutdown(self):
        b=self.backend();http=Mock();thread=Mock();thread.is_alive.return_value=False;thread.ident=None
        b.http=http;b.thread=thread;b.stop_http()
        http.shutdown.assert_not_called();http.server_close.assert_called_once();thread.join.assert_not_called()
    def test_gate_requires_clock_and_terminal_before_connection(self):
        b=B.LocalBackend({},types.SimpleNamespace())
        for name in B.GATE_METHODS:
            if name!='database_now':setattr(b.gate,name,lambda *a:True)
        with self.assertRaisesRegex(R.Stop,'composition_adapter_missing'):b.verify_gate('x',{})
    def test_registered_actor_mismatch_stops_before_connections(self):
        from protocol import Session
        from store import LocalAuth
        ctx={'admin':Session(Mock(),None,'fake'),'auth':LocalAuth('http://127.0.0.1:59999'),
             'claims':{role:{'sub':str(uuid.uuid4()),'session_id':str(uuid.uuid4())} for role in ('a','b','trainer','outsider')}}
        b=B.LocalBackend(ctx,Mock())
        with patch.object(imports_only.Store,'connect') as connect,self.assertRaisesRegex(R.Stop,'registered_actor_mismatch'):
            b.attach(Mock(),{'actors':{},'run_id':RUN},MemoryJournal())
        connect.assert_not_called();b.gate.attach_budget.assert_not_called()
    def test_specific_denial_layer(self):
        b=self.backend()
        for name,expected in [('A_trainer_required','approvals'),('A_wrong_approver','release_slice_denied'),
            ('B_health_apply','safety'),('cross_member','workspace_denied'),('B_rebound','duplicate_conflict')]:
            s=next(x for x in R.steps() if x.id==name)
            b.validate_outcome(s,{'denied':True,'code':expected})
            with self.assertRaisesRegex(R.Stop,'wrong_denial'):b.validate_outcome(s,{'denied':True,'code':'domain_error'})
    def test_measure_keeps_saved_intent_and_queries_unfiltered_audit_tail(self):
        b=self.backend();s=R.steps()[0];b.prepared[s.id]={'event_start':0};b.events=[]
        b.snapshot=lambda:({}, {'control_sha':'c','scope_sha':'s'})
        b.admin.execute=Mock(return_value=types.SimpleNamespace(fetchall=lambda:[]))
        b.gate.io_after.return_value={'own_temp_writes':0,'complete':True}
        b.gate.auth_after.return_value={'complete':True,'unexpected_writes':0,'reference':'auth'}
        b.gate.protocol_terminal.return_value=True;b.auth_before={}
        intent={'writes':[{'key_sha':'z'},{'key_sha':'a'}]};saved=copy.deepcopy(intent)
        b.measure(s,{'audit_cursor':3,'protection_reference':'p'},intent)
        self.assertEqual(intent,saved)
        query=b.admin.execute.call_args.args[0]
        self.assertIn('where id>%s',query);self.assertNotIn('request_id=',query)
    def test_unknown_http_action_never_retried(self):
        b=self.backend();s=next(x for x in R.steps() if x.id=='B_recovery')
        b.prepared[s.id]={'workspace':RUN,'request_id':RUN,'version':0,'request':{}}
        b.app=types.SimpleNamespace(release_slice=None);client=Mock()
        client.call.side_effect=[(200,{'csrf':'x'}),(503,{'code':'server_unavailable'})];b.client=lambda role:client
        with self.assertRaisesRegex(R.Stop,'http_action_unknown'):b.perform(s,{})
        self.assertEqual(client.call.call_count,2)
    def test_fault_path_uses_existing_store_and_exact_injection(self):
        b=self.backend();s=next(x for x in R.steps() if x.id=='B_fault_after_head')
        b.prepared[s.id]={'workspace':RUN,'request_id':RUN,'version':0,'request':{}}
        b.composed=Mock();b.composed.execute.side_effect=Denied('injected_failure')
        self.assertEqual(b.perform(s,{})['code'],'injected_failure')
        b.composed.execute.side_effect=Denied('consent')
        with self.assertRaises(Denied):b.perform(s,{})
    def test_final_empty_or_incomplete_witness_not_pass(self):
        b=self.backend();s=next(x for x in R.steps() if x.kind=='final')
        with self.assertRaisesRegex(R.Stop,'outcome_unverified'):b.validate_outcome(s,{})
    def test_wrong_auth_failure_does_not_count_as_workspace_denial(self):
        b=self.backend();s=next(x for x in R.steps() if x.id=='cross_member')
        b.ids={'A':RUN};b.prepared[s.id]={};b.composed=Mock()
        b.composed.read.side_effect=Denied('auth_denied')
        with self.assertRaisesRegex(Denied,'auth_denied'):b.perform(s,{})
    def test_real_prepare_scoped_fixture_writes_are_bound_without_database(self):
        b=self.backend();b.ids={'A':str(uuid.uuid4()),'B':str(uuid.uuid4())}
        b.claims={'a':{'sub':str(uuid.uuid4())},'b':{'sub':RUN},'trainer':{'sub':str(uuid.uuid4())}}
        empty={k:[] for k in B.TABLE_COLUMNS};b.original_states={}
        b.snapshot=lambda:(copy.deepcopy(empty),{'scope_sha':B.scope_sha(empty),'control_sha':'c'})
        b.gate.auth_before.return_value={'fake':True};b.events=[]
        s=next(x for x in R.steps() if x.id=='fixtures')
        before,intent=b.prepare(s)
        self.assertEqual(len(intent['writes']),4)
        self.assertEqual({w['operation'] for w in intent['writes']},{'INSERT'})
        self.assertEqual({w['request_id'] for w in intent['writes']},{intent['request_id']})
        self.assertNotEqual(before['scope_sha'],intent['after_scope_sha'])
        self.assertNotIn('state_text',json.dumps(intent))
    def test_real_prepare_cleanup_excludes_audit_and_other_ids(self):
        b=self.backend();b.ids={'B':RUN};b.events=[]
        raw={'workspaces':[{'id':RUN,'fixture_run':RUN,'member_id':RUN,'trainer_id':None,'owner_id':RUN,'route':'B','version':0,'consent':True,'state_sha':'a'}],
             'revisions':[{'workspace_id':RUN,'version':0,'request_id':None,'state_sha':'a'}], 'requests':[], 'outbox':[]}
        b.snapshot=lambda:(raw,{'scope_sha':B.scope_sha(raw),'control_sha':'c'});b.gate.auth_before.return_value={}
        s=next(x for x in R.steps() if x.id=='cleanup');_,intent=b.prepare(s)
        self.assertEqual(len(intent['writes']),2)
        self.assertEqual({w['workspace'] for w in intent['writes']},{RUN})
        self.assertEqual({w['operation'] for w in intent['writes']},{'DELETE'})
        self.assertFalse(any(w['table'].endswith('.audit') for w in intent['writes']))
    def test_snapshot_never_uses_unscoped_product_rows(self):
        b=self.backend();b.ids={'B':RUN}
        b.admin.execute=Mock(side_effect=[types.SimpleNamespace(fetchone=lambda:{'cursor':0})]+[types.SimpleNamespace(fetchall=lambda:[]) for _ in range(4)])
        b.gate.io_before.return_value={'complete':True,'control_sha':'c','reference':'p'}
        raw,receipt=b.snapshot()
        self.assertEqual(receipt['scope_sha'],B.scope_sha(raw))
        self.assertIn('max(id)',b.admin.execute.call_args_list[0].args[0])
        for call in b.admin.execute.call_args_list[1:]:
            self.assertIn('=any(%s::uuid[]) limit 1025',call.args[0]);self.assertEqual(call.args[1],[[RUN]])
    def test_native_admin_observer_charges_before_query(self):
        b=self.backend();b.meter=Mock();b.events=[]
        b.meter.charge.side_effect=R.Stop('command_budget')
        with self.assertRaises(R.Stop):b.observe({'phase':'started'})
        self.assertEqual(b.events,[])
    def test_browser_refuses_without_bound_preflight_no_process_start(self):
        b=self.backend();b.gate.browser_preflight.return_value=False
        with patch('subprocess.run') as start,self.assertRaisesRegex(R.Stop,'browser_not_admitted'):b.browser_checks()
        start.assert_not_called()
    def test_browser_receipt_not_replaced_by_raw_process_output(self):
        b=self.backend();b.gate.browser_preflight.return_value=True;b.started=True
        b.app=types.SimpleNamespace(release_slice=None);b.url='http://127.0.0.1:12345'
        b.ctx={'playwright':'private/admitted/path','accounts':{'b':{'email':'synthetic','password':'secret'}}}
        b.meter=R.Budget(budget());b.meter.begin(next(s for s in R.steps() if s.kind=='browser'))
        process=types.SimpleNamespace(returncode=1,stdout='secret-output',stderr='secret-stderr')
        with patch('subprocess.run',return_value=process),self.assertRaisesRegex(R.Stop,'browser_receipt_invalid'):b.browser_checks()
        b.gate.browser_receipt.assert_not_called()
    def test_rls_other_member_read_rejected_in_real_method_with_fake_session(self):
        import protocol,contextlib
        b=self.backend();b.primary=Mock();b.ids={'A':RUN};b.events=[]
        b.claims={'b':{'sub':RUN,'session_id':RUN}}
        db=Mock();db.execute.return_value.fetchall.return_value=[{'id':RUN}]
        @contextlib.contextmanager
        def fake_transaction(*args):yield db
        with patch.object(protocol,'transaction',fake_transaction),self.assertRaisesRegex(R.Stop,'rls_cross_member'):b.rls_checks()
        self.assertIn('set transaction read only',[c.args[0] for c in db.execute.call_args_list])
    def test_browser_config_validator_no_browser_or_network(self):
        script=pathlib.Path(__file__).with_name('selected_integration_browser.cjs')
        source="""const {validate}=require(process.argv[1]);
const good={url:'http://127.0.0.1:18782',playwright:process.cwd(),account:{email:'fmz-abc@example.invalid',password:'synthetic'}};
validate(good);let n=0;for(const c of [{...good,url:'https://remote.invalid'},{...good,url:'http://127.0.0.1:99999'},
 {...good,playwright:'relative'},{...good,account:{email:'real@example.com',password:'x'}},{...good,extra:true}]){try{validate(c);}catch(e){n++;}}
if(n!==5)process.exit(1);process.stdout.write('5 invalid configurations rejected');"""
        result=subprocess.run([os.environ.get('FMZ_NODE','node'),'-e',source,str(script)],capture_output=True,text=True,timeout=10)
        self.assertEqual(result.returncode,0,result.stderr)
    def test_projection_keeps_zero_missing_and_history_order(self):
        row={'workspace_id':RUN,'event_key':'e','source_sha':'s','kind':'k','status':'seen',
             'history':[{'at':'x','status':'pending','request_id':'a'},{'at':'y','status':'seen','request_id':'b'}]}
        p=B.row_projection('outbox',row)
        self.assertEqual([x['request_id'] for x in p['history']],['a','b'])
        self.assertNotIn('at',p['history'][0])
        self.assertNotEqual(R.sha({'rir':0}),R.sha({'rir':None}))


class DomainScheduleTests(unittest.TestCase):
    def test_selected_requests_against_existing_domain_rules(self):
        """Deterministic product rules, fake storage/receipts. Not DB or HTTP PASS."""
        states={name:domain('initial',route=name) if name in ('A','B') else
                domain('registration_initial',scenario='normal' if name.endswith('A') else 'no_trainer') for name in B.MOUNTS}
        import outbox
        receipts={};old={};backend=B.LocalBackend({},None);nutrition_baseline=None;negative_baseline=None
        import selected_nutrition_negative_contract as negative
        notices={name:[] for name in B.MOUNTS}
        now=datetime.datetime(2026,12,3,tzinfo=datetime.timezone.utc)
        expires=now+datetime.timedelta(minutes=10)
        for s in R.steps():
            if s.kind!='action':continue
            with self.subTest(step=s.id):
                state=states[s.mount];historical=s.mount not in ('A','B')
                if s.id=='B_nutrition_item':
                    from selected_nutrition_contract import capture
                    nutrition_baseline=capture(state)
                if s.id==negative.PREFIX+'excluded_product_intake':negative_baseline=negative.capture(state)
                view={'state':domain('workout12_view' if s.slice=='workout12' else 'registration_view',state=state) if historical else domain('view',state=state)}
                request=negative.request_for(s,negative_baseline) if negative.relevant(s) else {
                    'action':s.action,'data':B.notice_data(s.data,notices[s.mount],s.mount)
                    if s.action=='notice_seen' else B.data_for(s.data,view,nutrition_baseline)}
                version=state['revision'];key=s.id
                if s.repeat:
                    prior=old[s.repeat];version=prior['version']
                    if s.outcome!='stale':key=s.repeat
                    if s.outcome=='replay':request=copy.deepcopy(prior['request'])
                old[s.id]={'version':version,'request':copy.deepcopy(request)}
                try:
                    if s.id=='B_notice_trainer':raise Denied('workspace_denied')
                    require_action(s.slice,request,role='trainer' if s.role=='trainer' else 'member',
                                   route=None if historical else state['route'],workspace_kind='registration12' if historical else 'primary')
                    if not state['consent']:raise Denied('consent')
                    if key in receipts:
                        if receipts[key]['payload']!=R.sha({'expected':version,'request':request}):raise Denied('duplicate_conflict')
                        self.assertEqual(s.outcome,'replay');continue
                    if version!=state['revision']:raise Denied('version_conflict')
                    after=state if s.action=='notice_seen' else domain('workout12_transition' if s.slice=='workout12' else 'registration_transition' if historical else 'transition',
                        state=state,request=request,**({} if historical else {'role':'trainer' if s.role=='trainer' else 'member'}))
                    try:
                        updates=[] if historical else outbox.changes(notices[s.mount],after,s.action,now,expires,key,
                            request['data']['id'] if s.action=='notice_seen' else None)
                    except ValueError as error:raise Denied(str(error)) from None
                    if s.fault:raise Denied('injected_failure')
                    self.assertEqual(s.outcome,'success')
                    states[s.mount]=after;receipts[key]={'payload':R.sha({'expected':version,'request':request})}
                    for update in updates:
                        if update['operation']=='INSERT':
                            notices[s.mount].append({**{k:v for k,v in update.items() if k!='operation'},'workspace_id':s.mount})
                        else:
                            row=next(r for r in notices[s.mount] if r['event_key']==update['event_key'])
                            row.update(status=update['status'],history=update['history'])
                except (Denied,SelectionDenied) as error:
                    code='release_slice_denied' if isinstance(error,SelectionDenied) else str(error)
                    self.assertIn(s.outcome,('denied','stale','injected'))
                    self.assertEqual(code,R.denial_code(s))
                finally:
                    import selected_checkin_contract as checkin
                    if checkin.relevant(s):checkin.check(s,state,states[s.mount],request)
                    from selected_nutrition_contract import relevant, check
                    if relevant(s):check(s,state,states[s.mount],nutrition_baseline,request)
                    if negative.relevant(s):negative.check_after(s,state,states[s.mount],negative_baseline,request)
        self.assertEqual(states['A']['active']['version'],4)
        self.assertEqual(states['B']['active']['version'],nutrition_baseline['active']['version']+2)
        self.assertEqual(states['B']['active']['nutrition'],nutrition_baseline['active']['nutrition'])
        for name in B.MOUNTS:
            if name not in ('A','B'):
                self.assertEqual(len(states[name]['records']),2)
                self.assertFalse(states[name]['consent'])


if __name__=='__main__':unittest.main(verbosity=2)
