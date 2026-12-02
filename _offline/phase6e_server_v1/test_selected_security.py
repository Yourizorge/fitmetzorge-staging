"""Offline controls of real security methods with explicit doubles. No stack."""
import copy
import datetime
import hashlib
import json
import threading
import types
import unittest
import uuid
from unittest.mock import Mock, patch

import test_product_cohesion_contract as import_only
from store import Denied
from protocol import Session, transaction, secondary_failures
import selected_security as S


def ident(n):return '88000000-0000-4000-8000-'+str(n).zfill(12)


def scope():
    value={'run_id':ident(1),'source_sha256':'a'*64,'workspace':ident(2),'actor':ident(3),
        'foreign_actor':ident(4),'active_session':ident(5),'expired_session':ident(6),'revoked_session':ident(7),
        'fixture_receipt_sha256':'b'*64,'limits':{'commands':1300,'seconds':100,'safety_commands':100,'safety_seconds':20,
            'cases':{c:100 for c in S.CASES}}}
    value['authorization_sha256']=S.sha(value);return value


def context(s):
    return {'claims':{'b':{'sub':s['actor'],'session_id':s['active_session']},
                      'a':{'sub':s['foreign_actor'],'session_id':ident(8)}},
        'security_claims':{name:{'sub':s['actor'],'session_id':s[name+'_session']} for name in ('expired','revoked')},
        'security_tokens':{'expired':'synthetic-expired','revoked':'synthetic-revoked'},
        'tokens':{'a':'synthetic-a','b':'synthetic-b'},'auth':Mock(),'admin':Session(Mock(),None,'fake')}


def baseline(s):
    now=datetime.datetime(2026,12,2,tzinfo=datetime.timezone.utc)
    return {'head':{'id':s['workspace'],'fixture_run':s['run_id'],'member_id':s['actor'],
            'version':0,'consent':True,'state_sha':'c'*64},
        'revisions':[{'version':0,'state_sha':'c'*64,'request_id':None}], 'receipts':[],
        'sessions':[{'id':s[k+'_session'],'user_id':s['actor'],'not_after':None} for k in ('active','expired','revoked')],
        'cursor':0,'database_now':now}


class Journal:
    def __init__(self):self.values={};self.fail=None
    def save(self,name,value):
        if self.fail==name:raise OSError('secret-storage-message')
        if name in self.values:raise AssertionError('overwrite')
        self.values[name]=copy.deepcopy(value);return S.sha(value)


class Gate:
    """Explicit fake ORIGINAL receipts; cannot run a real Matrix admission."""
    def __init__(self,s):self.s=s;self.events=[];self.bad=None;self.fail_close=None
    def verify_security_admission(self,s,ctx):return s==self.s
    def before_security(self,case,expected,before):
        self.events.append(('before',case))
        return {'run_id':self.s['run_id'],'source_sha256':self.s['source_sha256'],'case':case,
            'before_sha256':before,'writeset_sha256':S.sha(expected),'reference_sha256':'d'*64,'complete':True}
    def after_security(self,case,external,before,expected):
        result={'run_id':self.s['run_id'],'source_sha256':self.s['source_sha256'],'case':case,
            'before_sha256':before,'reference_sha256':'e'*64,'writeset_sha256':S.sha(expected),
            'before_reference_sha256':external['reference_sha256'],
            'complete':True,'control_preserved':True,'auth_coverage_complete':True,
            'terminal_complete':True,'io_complete':True,'own_temp_writes':0,'extra_writes':0,'missing_writes':0}
        return self.bad if self.bad is not None else result
    def verify_original(self,r):return True
    def auth_logout_cost(self,*args):return 1
    def cancel_security_connections(self,connections,*,deadline):self.events.append(('cancel',len(connections)))
    def security_closeout(self,*args,**kwargs):
        if self.fail_close:raise self.fail_close
        return {'producers_stopped':True,'source_unchanged':True,'originals_retained':True,'reference_sha256':'f'*64}


class FakeMatrix(S.Matrix):
    simulated=True
    def __init__(self):
        s=scope();ctx=context(s);store=types.SimpleNamespace(observer=None,connect=lambda:None)
        super().__init__(ctx,store,s,Gate(s),Journal())
        self.failure=None;self.measure_failure=None;self.validation_failure=None;self.sample_count=0;self.executed=[]
    def sample(self):
        self.sample_count+=1
        if self.measure_failure and self.sample_count%2==0:raise self.measure_failure
        return baseline(self.scope)
    def expected(self,*args):return {'app_writes':0,'auth_writes':0}
    def action(self,case,before):
        self.executed.append(case)
        if self.failure:raise self.failure
        return {'simulated':True}
    def audit_since(self,*args):return []
    def validate(self,*args):
        if self.validation_failure:raise self.validation_failure


class OrchestrationTests(unittest.TestCase):
    def test_all_fake_cases_are_labelled_fake_not_integration(self):
        m=FakeMatrix();result=m.run()
        self.assertEqual(result['status'],'FAKE_SECURITY_CONTROL_PASS');self.assertFalse(result['READY'])
        self.assertEqual(result['cases'],list(S.CASES));self.assertFalse(result['auth_accounts_deleted'])
        self.assertEqual(len([k for k in m.journal.values if k.endswith('-validated')]),len(S.CASES))
    def test_empty_external_receipt_is_not_a_pass(self):
        for bad in ({},{'complete':True}):
            m=FakeMatrix();m.gate.bad=bad
            with self.subTest(bad=bad),self.assertRaisesRegex(S.SecurityStop,'witness_shape'):m.run()
            self.assertEqual(m.executed,['scope_read']);self.assertTrue(m.journal.values['security-stop']['pair_incomplete'])
    def test_before_original_required_before_any_action(self):
        m=FakeMatrix();m.gate.before_security=lambda *args:{'complete':True}
        with self.assertRaisesRegex(S.SecurityStop,'before_witness_shape'):m.run()
        self.assertEqual(m.executed,[])
    def test_primary_action_survives_measurement_and_stop_failure(self):
        m=FakeMatrix();primary=ValueError('secret-action');m.failure=primary;m.measure_failure=OSError('secret-after')
        m.gate.cancel_security_connections=Mock(side_effect=RuntimeError('secret-close'))
        with self.assertRaises(ValueError) as caught:m.run()
        self.assertIs(caught.exception,primary)
        self.assertEqual({x['phase'] for x in secondary_failures(primary)},{'security_after_measurement','security_producer_stop'})
        self.assertNotIn('secret',json.dumps(m.journal.values,default=str))
    def test_interrupt_stops_without_fixture_cleanup(self):
        m=FakeMatrix();m.failure=KeyboardInterrupt()
        with self.assertRaises(KeyboardInterrupt):m.run()
        self.assertFalse(m.journal.values['security-stop']['fixture_cleanup_attempted'])
    def test_unknown_commit_remains_primary_if_reconciliation_fails(self):
        m=FakeMatrix();original=S.CommitOutcomeUnknown('injected')
        def action(*args):m.commit_error=original;return {'caller_outcome':'UNKNOWN'}
        m.action=action;m.validation_failure=S.SecurityStop('missing_receipt')
        with self.assertRaises(S.CommitOutcomeUnknown) as caught:m.run()
        self.assertIs(caught.exception,original)
        self.assertEqual(secondary_failures(original)[0]['phase'],'security_reconciliation')
    def test_unknown_commit_remains_primary_if_after_measurement_fails(self):
        m=FakeMatrix();original=S.CommitOutcomeUnknown('injected')
        def action(*args):m.commit_error=original;return {'caller_outcome':'UNKNOWN'}
        m.action=action;m.measure_failure=OSError()
        with self.assertRaises(S.CommitOutcomeUnknown) as caught:m.run()
        self.assertIs(caught.exception,original)
    def test_storage_failure_prevents_action(self):
        m=FakeMatrix();m.journal.fail='security-scope_read-before'
        with self.assertRaises(OSError):m.run()
        self.assertEqual(m.executed,[])
    def test_partial_admission_restores_observers_without_opening_resource(self):
        m=FakeMatrix();original=OSError('private-connect-getter');observer=Mock()
        class Partial:
            @property
            def connect(self):raise original
        store=Partial();store.observer=observer;m.store=store;admin_observer=Mock();m.ctx['admin'].observer=admin_observer
        with self.assertRaises(OSError) as caught:m.run()
        self.assertIs(caught.exception,original);self.assertIs(store.observer,observer)
        self.assertIs(m.ctx['admin'].observer,admin_observer);self.assertEqual(m.executed,[])
        self.assertEqual(m.gate.events,[])
    def test_restoration_fault_retains_primary_and_restores_remaining_targets(self):
        m=FakeMatrix();original=KeyboardInterrupt();m.failure=original
        class Partial:
            def __init__(self):self.current=None;self.assignments=0
            @property
            def observer(self):return self.current
            @observer.setter
            def observer(self,value):
                self.assignments+=1
                if self.assignments==2:raise OSError('private-restore')
                self.current=value
            def connect(self):raise AssertionError('must not connect')
        m.store=Partial();admin_observer=Mock();m.ctx['admin'].observer=admin_observer
        with self.assertRaises(KeyboardInterrupt) as caught:m.run()
        self.assertIs(caught.exception,original);self.assertIs(m.ctx['admin'].observer,admin_observer)
        self.assertIn('security_restore_observer',{x['phase'] for x in secondary_failures(original)})
    def test_wrong_original_and_false_closeout_stop(self):
        m=FakeMatrix();m.gate.verify_original=lambda r:False
        with self.assertRaisesRegex(S.SecurityStop,'original_unverified'):m.run()
        m=FakeMatrix();m.gate.security_closeout=lambda *a,**k:{}
        with self.assertRaisesRegex(S.SecurityStop,'closeout_unverified'):m.run()
    def test_binding_drift_and_missing_fields(self):
        s=scope();ctx=context(s)
        for key in ('actor','workspace','source_sha256','authorization_sha256'):
            other=copy.deepcopy(s);other[key]=ident(50) if key in ('actor','workspace') else '0'*64
            with self.subTest(key=key),self.assertRaises(S.SecurityStop):S.validate_scope(other,ctx,s['source_sha256'])
    def test_false_nonempty_witness_and_missing_zero_cannot_pass(self):
        s=scope();g=Gate(s);base=g.after_security('x',{'reference_sha256':'d'*64},'c'*64,{})
        for key,value in [('extra_writes',1),('missing_writes',None),('io_complete',False),('case','wrong'),('source_sha256','x'),('before_sha256','x')]:
            receipt={**base,key:value}
            with self.subTest(key=key),self.assertRaises(S.SecurityStop):S.witness(receipt,s,'x','c'*64,{},'d'*64)
    def test_boolean_counts_and_truthy_flags_are_rejected(self):
        s=scope();g=Gate(s);base=g.after_security('x',{'reference_sha256':'d'*64},'c'*64,{})
        for key,value in [('extra_writes',False),('missing_writes',True),('own_temp_writes',False),
                           ('io_complete',1),('terminal_complete','true'),('complete',1),('before_reference_sha256','e'*64)]:
            with self.subTest(key=key),self.assertRaises(S.SecurityStop):S.witness({**base,key:value},s,'x','c'*64,{},'d'*64)
    def test_hash_values_need_exact_hex_even_when_both_sides_agree(self):
        s=scope();g=Gate(s)
        for value in ('c',None,False,'z'*64):
            with self.subTest(value=value),self.assertRaises(S.SecurityStop):
                S.before_witness(g.before_security('x',{},value),s,'x',value,{})
            with self.subTest(value=value),self.assertRaises(S.SecurityStop):
                S.witness(g.after_security('x',{'reference_sha256':'d'*64},value,{}),s,'x',value,{},'d'*64)


class LimitTests(unittest.TestCase):
    def test_unknown_cost_or_absent_case_does_not_become_zero(self):
        for change in ('absent','unknown','negative'):
            c=scope()['limits']
            if change=='absent':c['cases'].pop('cleanup_scope')
            else:c['cases']['cleanup_scope']=None if change=='unknown' else -1
            with self.assertRaises(S.SecurityStop):S.Limits(c)
    def test_safety_reserve_and_nonrenewable_deadline(self):
        config=scope()['limits'];config['commands']-=1
        with self.assertRaisesRegex(S.SecurityStop,'safety_reserve'):S.Limits(config)
        now=[0.0];m=S.Limits(scope()['limits'],lambda:now[0]);m.begin('scope_read');m.charge()
        now[0]=100
        with self.assertRaisesRegex(S.SecurityStop,'deadline'):m.charge()
        m.safety();m.charge();now[0]=120;m.safety()
        with self.assertRaisesRegex(S.SecurityStop,'deadline'):m.charge()
    def test_atomic_nested_meter_in_two_workers(self):
        m=S.Limits(scope()['limits']);m.begin('concurrent_cas')
        threads=[threading.Thread(target=lambda:[m.charge() for _ in range(50)]) for _ in range(2)]
        for t in threads:t.start()
        for t in threads:t.join()
        self.assertEqual(m.used,100)
        with self.assertRaisesRegex(S.SecurityStop,'case_budget'):m.charge()
        self.assertEqual(m.used,100)


class CommitConnection:
    def __init__(self):self.commands=[];self.closed=False;self.close_error=None;self.commits=0
    def execute(self,q,p=None):
        self.commands.append(q)
        if q=='COMMIT':self.commits+=1
        return types.SimpleNamespace(fetchone=lambda:None)
    def close(self):
        if self.close_error:raise self.close_error
        self.closed=True


class TransactionStore:
    def __init__(self,connection):self.connection=connection;self.observer=None;self.calls=0
    def connect(self):return self.connection
    def execute(self,*args):
        self.calls+=1
        with transaction(self.connect,self.observer,'fake_sql') as db:db.execute('UPDATE synthetic_only')
        return {'version':1,'idempotent':False}


class ActualMethodTests(unittest.TestCase):
    def matrix(self,store=None):
        s=scope();return S.Matrix(context(s),store or Mock(),s,Gate(s),Journal())
    def intent_before(self,m,state=None):
        before=baseline(m.scope)
        raw=json.dumps(state or {'slice':'registration12','synthetic_only':True,'revision':0,'consent':True})
        before['head'].update(state_text=raw,state_sha=hashlib.sha256(raw.encode()).hexdigest())
        return before
    def test_expected_cas_and_commit_are_local_without_auth_or_store_read(self):
        m=self.matrix();before=self.intent_before(m)
        m.store.read.side_effect=AssertionError('unexpected Store.read')
        m.ctx['auth'].verify.side_effect=AssertionError('unexpected Auth')
        m.ctx['auth'].call.side_effect=AssertionError('unexpected HTTP')
        view={'slice':'registration12','revision':0,'full_day21':False,'draft':{'synthetic':True}}
        with patch('store.domain',return_value=view) as pure:
            for case in ('concurrent_cas','commit_not_sent','commit_ack_lost'):
                result=m.expected(case,before);self.assertEqual(result['expected'],0)
            self.assertTrue(all(c.args==('registration_view',) for c in pure.call_args_list))
        m.store.read.assert_not_called();m.ctx['auth'].verify.assert_not_called();m.ctx['auth'].call.assert_not_called()
        public=m.public_sample(before)
        self.assertNotIn('state_text',json.dumps(public));self.assertNotIn('synthetic_only',json.dumps(public))
    def test_bad_intent_hash_json_binding_fail_before_domain_or_network(self):
        m=self.matrix();base=self.intent_before(m)
        bad=[]
        mismatch=copy.deepcopy(base);mismatch['head']['state_sha']='f'*64;bad.append(mismatch)
        for raw in ('{bad','{"revision":0,"revision":1}','{"x":NaN}'):
            sample=copy.deepcopy(base);sample['head'].update(state_text=raw,state_sha=hashlib.sha256(raw.encode()).hexdigest());bad.append(sample)
        bad.append(self.intent_before(m,{'slice':'registration12','synthetic_only':True,'revision':1,'consent':True}))
        with patch('store.domain') as pure:
            for before in bad:
                with self.assertRaises(S.SecurityStop):m.expected('concurrent_cas',before)
            pure.assert_not_called()
        m.store.read.assert_not_called();m.ctx['auth'].call.assert_not_called()
    def test_actual_pure_registration_view_drives_intent(self):
        from store import domain
        m=self.matrix();state=domain('registration_initial',scenario='normal')
        result=m.expected('concurrent_cas',self.intent_before(m,state))
        self.assertEqual(len(result['requests']),2)
        self.assertEqual(m.requests['cas_left']['payload']['data']['input'],domain('registration_view',state=state)['draft'])
        m.store.read.assert_not_called();m.ctx['auth'].verify.assert_not_called();m.ctx['auth'].call.assert_not_called()
    def test_scoped_sample_readonly_audit_cursor_precedes_rows(self):
        m=self.matrix();b=baseline(m.scope)
        class C(CommitConnection):
            def execute(self,q,p=None):
                self.commands.append((q,p));one=None;many=[]
                if 'max(id)' in q:one={'cursor':b['cursor']}
                elif 'clock_timestamp() now' in q:one={'now':b['database_now']}
                elif '.workspaces where' in q:one=b['head']
                elif '.revisions where' in q:many=b['revisions']
                elif '.requests where' in q:many=b['receipts']
                elif 'auth.sessions where' in q:many=b['sessions']
                return types.SimpleNamespace(fetchone=lambda:one,fetchall=lambda:many)
        c=C();m.ctx['admin']=Session(c,None,'fake');self.assertEqual(m.sample(),b)
        self.assertEqual([x[0] for x in c.commands[:2]],['BEGIN','SET TRANSACTION READ ONLY'])
        self.assertIn('max(id)',c.commands[2][0]);self.assertEqual(c.commands[-1][0],'COMMIT')
        for q,p in c.commands:
            if any(t in q for t in ('.workspaces where','.revisions where','.requests where')):self.assertEqual(p,[m.scope['workspace']])
            if 'auth.sessions where' in q:self.assertEqual(p,[m.scope['actor'],[m.scope[k] for k in ('active_session','expired_session','revoked_session')]])
        b['head']['member_id']=ident(99)
        with self.assertRaisesRegex(S.SecurityStop,'fixture_not_owned'):m.sample()
        self.assertEqual(c.commands[-1][0],'ROLLBACK')
    def test_audit_query_does_not_hide_unexpected_workspace(self):
        m=self.matrix();c=Mock();c.execute.return_value.fetchall.return_value=[]
        m.ctx['admin']=Session(c,None,'fake');self.assertEqual(m.audit_since(17),[])
        q,p=c.execute.call_args_list[2].args
        self.assertIn('where id>%s order by id limit 257',q);self.assertEqual(p,[17])
        self.assertNotIn('workspace_id=',q)
        c.execute.return_value.fetchall.return_value=[{}]*257
        with self.assertRaisesRegex(S.SecurityStop,'audit_rows'):m.audit_since(17)
    def test_commit_not_forwarded_rolls_back_no_retry(self):
        conn=CommitConnection();store=TransactionStore(conn);m=self.matrix(store)
        request={'id':ident(10),'version':0,'payload':{}}
        result=m.unknown_commit(request,'not_sent')
        self.assertEqual(conn.commands,['BEGIN','UPDATE synthetic_only','ROLLBACK'])
        self.assertFalse(result['driver_confirmed']);self.assertTrue(conn.closed)
    def test_commit_ack_lost_uses_existing_transaction_and_one_commit(self):
        conn=CommitConnection();m=self.matrix(TransactionStore(conn))
        result=m.unknown_commit({'id':ident(10),'version':0,'payload':{}},'ack_lost')
        self.assertEqual(conn.commands,['BEGIN','UPDATE synthetic_only','COMMIT','ROLLBACK'])
        self.assertTrue(result['driver_confirmed']);self.assertEqual(result['caller_outcome'],'UNKNOWN')
        self.assertEqual(conn.commits,1);self.assertTrue(conn.closed)
    def test_commit_and_close_fault_retains_unknown_primary(self):
        conn=CommitConnection();conn.close_error=OSError('secret');m=self.matrix(TransactionStore(conn))
        with self.assertRaises(S.CommitOutcomeUnknown) as caught:m.unknown_commit({'id':ident(10),'version':0,'payload':{}},'ack_lost')
        self.assertIn('connection_close',{x['phase'] for x in secondary_failures(caught.exception)})
    def test_wrong_injection_mode_cannot_open_connection(self):
        with self.assertRaises(S.SecurityStop):S.CommitProbe(Mock(),'anything')
    def test_real_cas_method_exactly_two_calls_one_winner(self):
        lock=threading.Lock();state={'version':0,'calls':0}
        class Store:
            def execute(self,workspace,token,request,version,payload):
                with lock:
                    state['calls']+=1
                    if version!=state['version']:raise Denied('version_conflict')
                    state['version']+=1;return {'version':state['version'],'idempotent':False}
        m=self.matrix(Store());m.limit.begin('concurrent_cas')
        req=[{'id':ident(i),'version':0,'payload':{}} for i in (10,11)]
        result=m.concurrent_cas(req)
        self.assertEqual(state,{'version':1,'calls':2});self.assertIn(result['winner'],[r['id'] for r in req])
        self.assertFalse(any(t.is_alive() for t in m.threads))
    def test_cas_wrong_failure_or_double_success_not_pass(self):
        for result in ('auth','double'):
            store=Mock()
            if result=='auth':store.execute.side_effect=[{'version':1,'idempotent':False},Denied('auth_denied')]
            else:store.execute.return_value={'version':1,'idempotent':False}
            m=self.matrix(store);m.limit.begin('concurrent_cas')
            error_type=Denied if result=='auth' else S.SecurityStop
            with self.subTest(result=result),self.assertRaises(error_type):m.concurrent_cas([{'id':ident(i),'version':0,'payload':{}} for i in (10,11)])
    def test_cas_unexpected_worker_keeps_original_commit_and_secondary_metadata(self):
        from protocol import _secondary
        for primary in (S.CommitOutcomeUnknown('private-commit'),KeyboardInterrupt()):
            _secondary(primary,'rollback',OSError('private-rollback'))
            _secondary(primary,'connection_close',OSError('private-close'))
            store=Mock();store.execute.side_effect=[primary,Denied('version_conflict')]
            m=self.matrix(store);m.limit.begin('concurrent_cas')
            with self.assertRaises(type(primary)) as caught:
                m.concurrent_cas([{'id':ident(i),'version':0,'payload':{}} for i in (10,11)])
            self.assertIs(caught.exception,primary)
            self.assertEqual({x['phase'] for x in secondary_failures(primary)},
                             {'rollback','connection_close','security_cas_outcome'})
            self.assertNotIn('private',json.dumps(list(secondary_failures(primary))))
    def test_expiry_dispatch_failure_keeps_recovery_uncertainty(self):
        for case in ('expire_session','restore_session'):
            m=self.matrix();original=S.CommitOutcomeUnknown('ack-lost')
            m.session_change=Mock(side_effect=original)
            with self.assertRaises(S.CommitOutcomeUnknown) as caught:m.action(case,baseline(m.scope))
            self.assertIs(caught.exception,original);self.assertTrue(m.expiry_changed)
    def test_restore_clears_uncertainty_only_after_saved_reconciliation(self):
        for fail_save in (False,True):
            m=FakeMatrix()
            def action(case,before):
                if case in ('expire_session','restore_session'):m.expiry_changed=True
                return {'simulated':True}
            m.action=action
            if fail_save:
                m.journal.fail='security-restore_session-validated'
                with self.assertRaises(OSError):m.run()
                self.assertTrue(m.expiry_changed)
                self.assertTrue(m.journal.values['security-stop']['expiry_needs_recovery'])
            else:
                m.run();self.assertFalse(m.expiry_changed)
    def test_cas_timeout_keeps_primary_even_if_cancellation_fails(self):
        m=self.matrix();m.limit.begin('concurrent_cas')
        threads=[Mock(),Mock()]
        for thread in threads:thread.is_alive.return_value=True
        m.gate.cancel_security_connections=Mock(side_effect=OSError('secret-cancel'))
        with patch.object(S.threading,'Thread',side_effect=threads):
            with self.assertRaisesRegex(S.SecurityStop,'concurrent_outcome_unverified') as caught:
                m.concurrent_cas([{'id':ident(i),'version':0,'payload':{}} for i in (10,11)])
        self.assertEqual(secondary_failures(caught.exception)[0]['phase'],'security_cas_cancel')
        self.assertNotIn('secret',json.dumps(list(secondary_failures(caught.exception))))
        self.assertTrue(m.limit.halted.is_set())
        for thread in threads:self.assertEqual(thread.join.call_count,2)
    def test_session_change_is_exact_cas_and_bound_xid(self):
        m=self.matrix();s=m.scope
        class C(CommitConnection):
            def execute(self,q,p=None):
                self.commands.append((q,p))
                if q.startswith('update auth.sessions'):
                    if p!=[S.EXPIRED,s['expired_session'],s['actor'],None]:raise AssertionError('binding')
                    return types.SimpleNamespace(fetchone=lambda:{'id':s['expired_session'],'user_id':s['actor'],'not_after':S.EXPIRED})
                return types.SimpleNamespace(fetchone=lambda:{'xid':'73'})
        c=C();m.ctx['admin']=Session(c,None,'fake')
        result=m.session_change(s['expired_session'],None,S.EXPIRED)
        self.assertEqual(result['xid'],'73');self.assertEqual(c.commands[0][0],'BEGIN');self.assertEqual(c.commands[-1][0],'COMMIT')
        self.assertIn('not_after is not distinct from %s',c.commands[1][0])
    def test_expiry_cas_conflict_rolls_back(self):
        m=self.matrix();c=Mock();c.execute.return_value.fetchone.return_value=None;m.ctx['admin']=Session(c,None,'fake')
        with self.assertRaisesRegex(S.SecurityStop,'session_cas'):m.session_change(m.scope['expired_session'],None,S.EXPIRED)
        self.assertEqual(c.execute.call_args.args[0],'ROLLBACK')
    def test_logout_uses_local_scope_and_original_identity(self):
        m=self.matrix();s=m.scope;m.limit.begin('revoke_session')
        m.ctx['auth'].verify.return_value=m.ctx['security_claims']['revoked']
        m.action('revoke_session',baseline(s))
        m.ctx['auth'].call.assert_called_once_with('/logout?scope=local','synthetic-revoked',{},method='POST')
        m.ctx['auth'].verify.return_value={'sub':ident(99),'session_id':s['revoked_session']}
        with self.assertRaisesRegex(S.SecurityStop,'revoke_identity'):m.action('revoke_session',baseline(s))
        self.assertEqual(m.ctx['auth'].call.call_count,1)
    def test_unknown_auth_cost_blocks_before_verify_and_logout(self):
        m=self.matrix();m.limit.begin('revoke_session');m.gate.auth_logout_cost=lambda *args:None
        with self.assertRaisesRegex(S.SecurityStop,'unknown_dispatch_cost'):m.action('revoke_session',baseline(m.scope))
        m.ctx['auth'].verify.assert_not_called();m.ctx['auth'].call.assert_not_called()
    def test_expired_read_wrong_auth_error_not_counted_as_session_proof(self):
        m=self.matrix();m.store.read.side_effect=Denied('auth_denied')
        with self.assertRaisesRegex(S.SecurityStop,'wrong_denial_layer'):m.action('expired_read',baseline(m.scope))
    def test_expired_and_foreign_paths_exact_codes(self):
        m=self.matrix()
        for case,code in [('expired_read','session_expired_or_revoked'),('foreign_read','workspace_denied')]:
            m.store.read.side_effect=Denied(code)
            self.assertEqual(m.action(case,baseline(m.scope)),{'denial':code})
    def test_cleanup_sql_never_widens_to_other_fixtures_or_audit(self):
        m=self.matrix();c=Mock();c.execute.return_value.fetchall.return_value=[];m.ctx['admin']=Session(c,None,'fake')
        s=m.scope;c.execute.return_value.fetchone.return_value=baseline(s)['head'];m.cleanup(baseline(s))
        deletes=[call for call in c.execute.call_args_list if call.args[0].startswith('delete')]
        self.assertEqual(len(deletes),3)
        for call in deletes:
            self.assertIn('w.fixture_run=%s and w.member_id=%s',call.args[0]);self.assertEqual(call.args[1],[s['workspace'],s['workspace'],s['run_id'],s['actor']])
            self.assertNotIn('.audit',call.args[0]);self.assertNotIn('auth.',call.args[0])
    def test_cleanup_owner_lock_precedes_all_deletes_in_same_transaction(self):
        m=self.matrix();s=m.scope;events=[];c=Mock()
        c.execute.return_value.fetchone.return_value=baseline(s)['head'];c.execute.return_value.fetchall.return_value=[]
        m.ctx['admin']=Session(c,events.append,'fake_cleanup');m.cleanup(baseline(s))
        commands=[call.args[0] for call in c.execute.call_args_list]
        self.assertEqual(commands[0],'BEGIN');self.assertEqual(commands[-1],'COMMIT')
        self.assertEqual(commands[1],'select id,fixture_run,member_id from '+S.SCHEMA+'.workspaces where id=%s and fixture_run=%s and member_id=%s for update')
        self.assertEqual(c.execute.call_args_list[1].args[1],[s['workspace'],s['run_id'],s['actor']])
        self.assertTrue(commands[2].startswith('select set_config'))
        self.assertEqual([q.split()[2] for q in commands[3:-1]],[S.SCHEMA+'.'+t for t in ('requests','revisions','workspaces')])
        started=[event for event in events if event['phase']=='started']
        self.assertEqual(len(started),7);self.assertEqual(len({event['call_id'] for event in events}),1)
        self.assertTrue(all(event['confirmed'] is True for event in events if event['phase']=='completed'))
    def test_cleanup_missing_or_rebound_live_owner_rolls_back_without_deletes(self):
        for changed in ('missing','fixture_run','member_id','id'):
            m=self.matrix();s=m.scope;before=baseline(s);live=copy.deepcopy(before['head'])
            if changed=='missing':live=None
            else:live[changed]=ident(99)
            c=Mock()
            def execute(q,p=None):
                # Model the predicate after ownership changed since before-save.
                if q.endswith(' for update'):
                    matches=live is not None and [live['id'],live['fixture_run'],live['member_id']]==p
                    return types.SimpleNamespace(fetchone=lambda:live if matches else None)
                return types.SimpleNamespace(fetchone=lambda:None)
            c.execute.side_effect=execute;m.ctx['admin']=Session(c,None,'fake_cleanup')
            with self.subTest(changed=changed),self.assertRaisesRegex(S.SecurityStop,'cleanup_locked_ownership'):m.cleanup(before)
            commands=[call.args[0] for call in c.execute.call_args_list]
            self.assertEqual(commands[-1],'ROLLBACK');self.assertEqual(len(commands),3)
            self.assertFalse(any(q.startswith('delete') or q.startswith('select set_config') for q in commands))
    def test_cleanup_mismatched_returned_owner_also_fails_closed(self):
        m=self.matrix();before=baseline(m.scope);returned=copy.deepcopy(before['head']);returned['member_id']=ident(99)
        c=Mock();c.execute.return_value.fetchone.return_value=returned;m.ctx['admin']=Session(c,None,'fake_cleanup')
        with self.assertRaisesRegex(S.SecurityStop,'cleanup_locked_ownership'):m.cleanup(before)
        self.assertEqual(c.execute.call_args.args[0],'ROLLBACK')
        self.assertFalse(any(call.args[0].startswith('delete') for call in c.execute.call_args_list))
    def test_cleanup_foreign_fixture_stops_before_sql(self):
        m=self.matrix();before=baseline(m.scope);before['head']['fixture_run']=ident(99)
        with self.assertRaisesRegex(S.SecurityStop,'cleanup_ownership'):m.cleanup(before)
        m.ctx['admin'].connection.execute.assert_not_called()


class IndependentEvidenceTests(unittest.TestCase):
    def matrix(self):
        s=scope();return S.Matrix(context(s),Mock(),s,Gate(s),Journal())
    def write_pair(self,m):
        s=m.scope;before=baseline(s);after=copy.deepcopy(before);request=ident(10);payload='d'*64
        after['head']['version']=1;after['head']['state_sha']='e'*64
        after['revisions'].append({'version':1,'state_sha':'e'*64,'request_id':request})
        after['receipts'].append({'request_id':request,'actor_id':s['actor'],'payload_sha':payload,'version':1})
        actor=hashlib.sha256(s['actor'].encode()).hexdigest()
        audit=[]
        for table,operation,keys in [('workspaces','UPDATE',[s['workspace']]),('revisions','INSERT',[s['workspace'],1]),('requests','INSERT',[s['workspace'],request])]:
            audit.append({'workspace_id':s['workspace'],'request_id':request,'table_name':S.SCHEMA+'.'+table,'operation':operation,
                'key_sha':hashlib.sha256(json.dumps(keys).encode()).hexdigest(),'actor_sha':actor,'xid':'73'})
        expected={'requests':[{'id':request,'payload_sha':payload}],'committed_count':1}
        return before,after,expected,{'winner':request,'version':1},audit
    def test_independent_receipt_version_actor_rows_and_xid(self):
        m=self.matrix();args=self.write_pair(m);m.validate('concurrent_cas',*args)
        mutations=[lambda a:a[1]['receipts'][0].update(actor_id=ident(99)),
            lambda a:a[1]['receipts'][0].update(payload_sha='wrong'),
            lambda a:a[4].append(copy.deepcopy(a[4][0])),
            lambda a:a[4][0].update(workspace_id=ident(99)),
            lambda a:a[4][0].update(xid='74'),
            lambda a:a[4][0].update(xid='None'),
            lambda a:a[4][0].update(key_sha='bad'),
            lambda a:a[4][0].update(request_id='bad'),
            lambda a:a[1]['head'].update(member_id=ident(99)),
            lambda a:a[1]['head'].update(fixture_run=ident(99)),
            lambda a:a[1]['revisions'][-1].update(request_id=ident(99)),
            lambda a:a[1]['revisions'][-1].update(version=99),
            lambda a:a[1]['revisions'][0].update(state_sha='changed')]
        for mutate in mutations:
            bad=copy.deepcopy(args);mutate(bad)
            with self.assertRaises(S.SecurityStop):m.validate('concurrent_cas',*bad)
    def test_missing_receipt_not_reconstructed_from_error(self):
        m=self.matrix();before,after,expected,result,audit=self.write_pair(m);after['receipts']=[]
        with self.assertRaisesRegex(S.SecurityStop,'commit_cardinality'):m.validate('commit_ack_lost',before,after,expected,result,audit)
    def test_not_sent_must_leave_actual_state_unchanged(self):
        m=self.matrix();before,after,expected,result,audit=self.write_pair(m)
        with self.assertRaisesRegex(S.SecurityStop,'unexpected_app_write'):m.validate('commit_not_sent',before,after,expected,result,audit)
    def test_delete_keys_preserved_and_absence_alone_insufficient(self):
        m=self.matrix();s=m.scope;before=baseline(s);after=copy.deepcopy(before);after.update(head=None,revisions=[],receipts=[])
        request=ident(11);actor=hashlib.sha256(s['actor'].encode()).hexdigest()
        audit=[{'workspace_id':s['workspace'],'request_id':request,'table_name':S.SCHEMA+'.'+table,'operation':'DELETE',
                'key_sha':hashlib.sha256(json.dumps(keys).encode()).hexdigest(),'actor_sha':actor,'xid':'74'} for table,keys in [('revisions',[s['workspace'],0]),('workspaces',[s['workspace']])]]
        m.validate('cleanup_scope',before,after,{'request_id':request},{},audit)
        with self.assertRaisesRegex(S.SecurityStop,'delete_witness'):m.validate('cleanup_scope',before,after,{'request_id':request},{},[])
    def test_logout_must_delete_only_dedicated_session(self):
        m=self.matrix();s=m.scope;before=baseline(s);after=copy.deepcopy(before)
        after['sessions']=[r for r in after['sessions'] if r['id']!=s['revoked_session']]
        m.validate('revoke_session',before,after,{}, {},[])
        after['sessions']=[]
        with self.assertRaisesRegex(S.SecurityStop,'revocation_postcondition'):m.validate('revoke_session',before,after,{}, {},[])
    def test_expired_session_must_initially_be_live(self):
        m=self.matrix();b=baseline(m.scope)
        b['sessions'][1]['not_after']=datetime.datetime(2000,1,1,tzinfo=datetime.timezone.utc)
        with self.assertRaisesRegex(S.SecurityStop,'session_already_expired'):m.expected('expire_session',b)
    def test_expiry_and_restore_preserve_other_session_and_identity(self):
        m=self.matrix();before=baseline(m.scope);after=copy.deepcopy(before)
        after['sessions'][1]['not_after']=datetime.datetime(2000,1,1,tzinfo=datetime.timezone.utc)
        m.validate('expire_session',before,after,{}, {},[])
        m.validate('restore_session',after,before,{}, {},[])
        for mutate in (lambda x:x['sessions'][0].update(not_after=S.EXPIRED),
                       lambda x:x['sessions'][1].update(user_id=ident(99)),
                       lambda x:x['sessions'][1].update(not_after=None),
                       lambda x:x['sessions'].pop(1)):
            bad=copy.deepcopy(after);mutate(bad)
            with self.assertRaises(S.SecurityStop):m.validate('expire_session',before,bad,{}, {},[])
    def test_private_before_keeps_recovery_metadata_not_tokens(self):
        m=self.matrix();value=m.public_sample(baseline(m.scope))
        self.assertEqual(len(value['session_metadata']),3)
        self.assertTrue(all('key_sha256' in row and 'not_after' in row for row in value['session_metadata']))
        self.assertNotIn('token',json.dumps(value));self.assertNotIn(m.scope['actor'],json.dumps(value))


if __name__=='__main__':unittest.main(verbosity=2)
