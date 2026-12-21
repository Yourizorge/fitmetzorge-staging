"""Actual Store/Session/outbox and selected adapter code with SQL/Auth doubles.

No DB, HTTP, Auth server or stack. These tests are not integration evidence.
"""
import copy
import datetime
import json
import types
import unittest
import uuid
from unittest.mock import Mock, patch

import test_product_cohesion_contract  # import-only driver guard
from store import Store, Denied, digest
from release_selection import require_action, SelectionDenied
import selected_integration_backend as B
import selected_integration_runner as R
from selected_notice_contract import register, store_dispatches

RUN='77000000-0000-4000-8000-000000000001'
WS='77000000-0000-4000-8000-000000000002'
ACTOR='77000000-0000-4000-8000-000000000003'
TRAINER='77000000-0000-4000-8000-000000000004'
EVENT='a'*64
NOW=datetime.datetime(2026,12,3,tzinfo=datetime.timezone.utc)


def fixture():
    state={'revision':4,'consent':True,'sourceHash':'b'*64,'review':None,
           'notices':[{'id':EVENT,'status':'current'}]}
    text=json.dumps(state,separators=(',',':'))
    row={'id':WS,'fixture_run':RUN,'member_id':ACTOR,'trainer_id':TRAINER,
         'owner_id':ACTOR,'route':'A','version':4,'consent':True,'state_text':text,
         'state_sha':digest(text),'server_now':NOW,'expires_at':NOW+datetime.timedelta(minutes=10)}
    event={'workspace_id':WS,'event_key':EVENT,'source_sha':'b'*64,'kind':'records_changed',
           'status':'pending','history':[],'expires_at':row['expires_at']}
    return row,event


class SQLDouble:
    """Explicit in-memory transactional results, not a PostgreSQL emulator claim."""
    def __init__(self):
        self.row,self.event=fixture();self.requests={};self.audit=[];self.calls=[]
        self.actor=ACTOR;self.live=True;self.visible=True;self.rows=[];self.saved=None
    def close(self):pass
    def execute(self,q,p=None):
        self.calls.append(q);self.rows=[]
        if q=='BEGIN':self.saved=copy.deepcopy((self.event,self.requests,self.audit))
        elif q=='ROLLBACK':self.event,self.requests,self.audit=copy.deepcopy(self.saved)
        elif q=='COMMIT':pass
        elif 'select fmz6e_integration_private.session_live(' in q:self.rows=[{'live':self.live}]
        elif 'request.jwt.claims' in q:
            self.actor=json.loads(p[0])['sub'];self.audit=[]
        elif 'select *,clock_timestamp()' in q:self.rows=[copy.deepcopy(self.row)] if self.visible else []
        elif q.startswith('select actor_id'):
            self.rows=[self.requests[p[1]]] if p[1] in self.requests else []
        elif q.startswith('insert into '+B.SCHEMA+'.requests'):
            self.requests[p[1]]={'actor_id':p[2],'payload_sha':p[3],'version':p[4]}
            self.add('requests','INSERT',[WS,p[1]])
        elif q.startswith('select * from '+B.SCHEMA+'.outbox'):self.rows=[copy.deepcopy(self.event)]
        elif q.startswith('update '+B.SCHEMA+'.outbox'):
            self.event.update(status=p[0],history=json.loads(p[1]));self.add('outbox','UPDATE',[WS,p[3]])
        elif q.startswith('select table_name'):self.rows=copy.deepcopy(self.audit)
        elif q.startswith('select set_config') or q.startswith('set local role'):pass
        else:raise AssertionError('unexpected SQL template')
        return self
    def add(self,table,op,key):
        self.audit.append({'table_name':B.SCHEMA+'.'+table,'operation':op,'key_sha':digest(json.dumps(key)),
                           'xid':7,'actor_sha':digest(self.actor)})
    def fetchone(self):return self.rows[0] if self.rows else None
    def fetchall(self):return self.rows


class NoticeStoreTests(unittest.TestCase):
    def setUp(self):
        self.db=SQLDouble();self.store=Store.__new__(Store)
        self.store.full_day21=False;self.store.observer=None
        self.store.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':RUN}))
        self.store.connect=lambda:self.db
        self.no_domain=patch('store.domain',side_effect=AssertionError('notice must not change plan'))
        self.no_domain.start();self.addCleanup(self.no_domain.stop)
    def invoke(self,n=1,key=EVENT,version=4,fault=None):
        return self.store.execute(WS,'synthetic-only',str(uuid.uuid5(uuid.UUID(RUN),str(n))),version,
                                  {'action':'notice_seen','data':{'id':key}},fault)
    def test_seen_preserves_plan_version_and_records_exact_writes(self):
        before=copy.deepcopy(self.db.row);r=self.invoke()
        self.assertEqual(self.db.row,before);self.assertEqual(r['version'],4)
        self.assertEqual(r['before_sha'],r['after_sha']);self.assertEqual(self.db.event['status'],'seen')
        self.assertEqual([(w['table_name'],w['operation']) for w in r['writes']],
                         [(B.SCHEMA+'.requests','INSERT'),(B.SCHEMA+'.outbox','UPDATE')])
        self.assertEqual(len(self.db.calls),store_dispatches('success',1))
    def test_replay_does_not_duplicate_receipt_or_history(self):
        self.invoke();before=copy.deepcopy((self.db.event,self.db.requests));self.db.calls=[]
        r=self.invoke();self.assertTrue(r['idempotent'])
        self.assertEqual((self.db.event,self.db.requests),before)
        self.assertEqual(len(self.db.calls),store_dispatches('replay'))
    def test_fresh_seen_request_keeps_same_history_and_plan(self):
        self.invoke();history=copy.deepcopy(self.db.event['history']);self.db.calls=[]
        r=self.invoke(2);self.assertEqual(self.db.event['history'],history)
        self.assertEqual(len(r['writes']),1);self.assertEqual(len(self.db.calls),store_dispatches('success'))
    def test_unavailable_rolls_back_receipt(self):
        for mode in ('missing','applied','expired'):
            with self.subTest(mode=mode):
                self.db=SQLDouble()
                if mode=='applied':self.db.event['status']='applied'
                if mode=='expired':self.db.event['expires_at']=NOW
                with self.assertRaisesRegex(Denied,'notice_unavailable'):
                    self.invoke(key='0'*64 if mode=='missing' else EVENT)
                self.assertEqual(self.db.requests,{})
                self.assertEqual(self.db.calls[-1],'ROLLBACK')
                self.assertEqual(len(self.db.calls),store_dispatches('unavailable'))
    def test_outbox_failure_rolls_back_receipt_and_event(self):
        before=copy.deepcopy(self.db.event)
        with self.assertRaisesRegex(Denied,'injected_failure'):self.invoke(fault='after_outbox')
        self.assertEqual(self.db.event,before);self.assertEqual(self.db.requests,{})
        self.assertEqual(len(self.db.calls),store_dispatches('after_outbox',1))
    def test_receipt_failure_rolls_back(self):
        with self.assertRaisesRegex(Denied,'injected_failure'):self.invoke(fault='after_receipt')
        self.assertEqual(self.db.requests,{});self.assertEqual(self.db.event['status'],'pending')
    def test_conflict_never_changes_event(self):
        with self.assertRaisesRegex(Denied,'version_conflict'):self.invoke(version=3)
        self.assertEqual(self.db.requests,{});self.assertEqual(self.db.event['status'],'pending')
    def test_rebound_key_does_not_replay_other_event(self):
        self.invoke()
        with self.assertRaisesRegex(Denied,'duplicate_conflict'):self.invoke(key='0'*64)
        self.assertEqual(len(self.db.requests),1);self.assertEqual(len(self.db.event['history']),1)
    def test_revocation_and_foreign_workspace_fail_before_write(self):
        for mode,code in (('consent','consent'),('session','session_expired_or_revoked'),('foreign','workspace_denied')):
            with self.subTest(mode=mode):
                self.db=SQLDouble()
                if mode=='consent':self.db.row['consent']=False
                if mode=='session':self.db.live=False
                if mode=='foreign':self.db.visible=False
                with self.assertRaisesRegex(Denied,code):self.invoke()
                self.assertEqual(self.db.requests,{});self.assertEqual(self.db.event['status'],'pending')
    def test_trainer_cannot_mark_member_notice(self):
        self.store.auth.verify.return_value={'sub':TRAINER,'session_id':RUN}
        with self.assertRaisesRegex(Denied,'notice_payload'):self.invoke()
        with self.assertRaises(SelectionDenied):
            require_action('recovery19_today20',{'action':'notice_seen','data':{'id':EVENT}},
                           role='trainer',route='A',workspace_kind='primary')
        self.assertEqual(self.db.requests,{})
    def test_inconsistent_head_state_rejected_before_any_write(self):
        state=json.loads(self.db.row['state_text']);state['revision']=5
        self.db.row['state_text']=json.dumps(state);self.db.row['state_sha']=digest(self.db.row['state_text'])
        with self.assertRaisesRegex(Denied,'state_integrity'):self.invoke()
        self.assertFalse(any(q.startswith(('insert ','update ','delete ')) for q in self.db.calls))
        self.assertEqual(self.db.calls[-1],'ROLLBACK')
        self.assertEqual(len(self.db.calls),store_dispatches('state_integrity'))
    def test_null_request_and_null_data_rejected_without_auth_or_sql(self):
        for request in (None,{'action':'notice_seen','data':None}):
            with self.subTest(request=request):
                with self.assertRaisesRegex(Denied,'payload'):
                    self.store.execute(WS,'synthetic-only',RUN,4,request)
                self.store.auth.verify.assert_not_called();self.assertEqual(self.db.calls,[])
                self.assertEqual(len(self.db.calls),store_dispatches('payload'))
    def test_bad_head_cannot_be_hidden_by_existing_replay_receipt(self):
        self.invoke();self.db.calls=[]
        state=json.loads(self.db.row['state_text']);state['revision']=5
        self.db.row['state_text']=json.dumps(state);self.db.row['state_sha']=digest(self.db.row['state_text'])
        before=copy.deepcopy((self.db.event,self.db.requests))
        with self.assertRaisesRegex(Denied,'state_integrity'):self.invoke()
        self.assertEqual((self.db.event,self.db.requests),before)
        self.assertFalse(any(q.startswith('select actor_id') for q in self.db.calls))
    def test_malformed_or_wrongly_typed_state_cannot_reach_writes(self):
        for value in (None,[],{'revision':True},{'revision':4.0},{'revision':3},{'revision':5},{}):
            with self.subTest(value=value):
                self.db=SQLDouble();self.db.row['state_text']=json.dumps(value)
                self.db.row['state_sha']=digest(self.db.row['state_text'])
                with self.assertRaisesRegex(Denied,'state_integrity'):self.invoke()
                self.assertFalse(any(q.startswith(('insert ','update ','delete ')) for q in self.db.calls))
    def test_hash_corruption_and_invalid_json_remain_denied(self):
        for text,matching in (('{',True),('{}',False)):
            with self.subTest(text=text):
                self.db=SQLDouble();self.db.row['state_text']=text
                if matching:self.db.row['state_sha']=digest(text)
                with self.assertRaisesRegex(Denied,'state_integrity'):self.invoke()
                self.assertEqual(self.db.requests,{})
    def test_other_action_bad_head_fails_before_domain(self):
        state=json.loads(self.db.row['state_text']);state['revision']=5
        self.db.row['state_text']=json.dumps(state);self.db.row['state_sha']=digest(self.db.row['state_text'])
        with self.assertRaisesRegex(Denied,'state_integrity'):
            self.store.execute(WS,'synthetic-only',RUN,4,{'action':'confirm','data':{}})
        self.assertFalse(any(q.startswith(('insert ','update ','delete ')) for q in self.db.calls))


class NoticeAdapterTests(unittest.TestCase):
    def backend(self):
        row,event=fixture();b=B.LocalBackend({},Mock());b.run_id=RUN;b.ids={'A':WS}
        b.claims={'a':{'sub':ACTOR}};b.events=[]
        rows={'workspaces':[row],'revisions':[],'requests':[],'outbox':[event]}
        b.snapshot=Mock(return_value=(rows,{'scope_sha':B.scope_sha(rows),'control_sha':'c'*64}))
        b.gate.database_now.return_value=NOW
        return b,rows
    def test_prepare_uses_scoped_outbox_and_only_receipt_event_writes(self):
        b,rows=self.backend();step=next(s for s in R.steps() if s.id=='A_notice_seen')
        with patch('store.domain',return_value={}) as domain:
            before,intent=b.prepare(step)
        self.assertEqual([x.args[0] for x in domain.call_args_list],['view'])
        self.assertEqual(b.prepared[step.id]['request']['data'],{'id':EVENT})
        self.assertEqual([(w['table'],w['operation']) for w in intent['writes']],
                         [(B.SCHEMA+'.requests','INSERT'),(B.SCHEMA+'.outbox','UPDATE')])
        expected=b.prepared[step.id]['expected_rows']
        self.assertEqual(expected['workspaces'],rows['workspaces']);self.assertEqual(expected['revisions'],[])
        self.assertEqual(expected['outbox'][0]['status'],'seen');self.assertEqual(rows['outbox'][0]['status'],'pending')
    def test_prepare_rejects_mismatched_state_revision_before_domain_or_intent(self):
        b,rows=self.backend();row=rows['workspaces'][0]
        state=json.loads(row['state_text']);state['revision']=5
        row['state_text']=json.dumps(state);row['state_sha']=digest(row['state_text'])
        step=next(s for s in R.steps() if s.id=='A_notice_seen')
        with patch('store.domain',return_value={}) as domain:
            with self.assertRaisesRegex(R.Stop,'state_integrity'):b.prepare(step)
        domain.assert_not_called();self.assertNotIn(step.id,b.prepared)
    def test_prepare_rejects_hash_corruption_before_domain(self):
        b,rows=self.backend();rows['workspaces'][0]['state_sha']='0'*64
        step=next(s for s in R.steps() if s.id=='A_notice_seen')
        with patch('store.domain',return_value={}) as domain:
            with self.assertRaisesRegex(R.Stop,'state_integrity'):b.prepare(step)
        domain.assert_not_called();self.assertNotIn(step.id,b.prepared)
    def test_selection_rejects_foreign_or_missing_event(self):
        _,event=fixture();event['workspace_id']=RUN
        with self.assertRaisesRegex(R.Stop,'notice_fixture_missing'):B.notice_data('notice_current',[event],WS)
    def test_applied_selector_and_invalid_key(self):
        _,event=fixture();event['status']='applied'
        self.assertEqual(B.notice_data('notice_closed',[event],WS),{'id':EVENT})
        event['event_key']='bad'
        with self.assertRaisesRegex(R.Stop,'notice_key_invalid'):B.notice_data('notice_closed',[event],WS)
    def test_all_new_steps_registered_and_unknown_costs_not_zero(self):
        r=register(R.steps());self.assertEqual(len(r['entries']),14)
        self.assertIsNone(r['total_bound']);self.assertFalse(r['execution_allowed'])
        self.assertTrue(all(x['total_bound'] is None for x in r['entries']))
        for s in R.steps():
            if s.action=='notice_seen' and s.outcome in ('denied','injected'):self.assertTrue(R.denial_code(s))
    def test_old_step_budget_cannot_admit_extended_schedule(self):
        steps={s.id:1 for s in R.steps() if s.action!='notice_seen'}
        grant={'total':1000,'seconds':300,'cleanup_seconds':120,'cleanup_reserve':100,
               'steps':steps,'phases':{p:1000 for p in R.PHASES}}
        with self.assertRaisesRegex(R.Stop,'complete_step_budget'):R.Budget(grant)
    def test_unknown_notice_bound_cannot_be_zero_or_none(self):
        for value in (0,None,False):
            steps={s.id:1 for s in R.steps()};steps['A_notice_seen']=value
            grant={'total':1000,'seconds':300,'cleanup_seconds':120,'cleanup_reserve':100,
                   'steps':steps,'phases':{p:1000 for p in R.PHASES}}
            with self.assertRaisesRegex(R.Stop,'unknown_cost'):R.Budget(grant)
    def test_mixed_invalid_key_fails_closed_before_sort(self):
        _,event=fixture();bad=copy.deepcopy(event);bad['event_key']=1
        with self.assertRaisesRegex(R.Stop,'notice_key_invalid'):
            B.notice_data('notice_current',[event,bad],WS)


if __name__=='__main__':unittest.main()
