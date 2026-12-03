"""FAKE_CONTRACT_PASS only. Real deterministic domain, SQL/Auth transport doubles.

No PG, HTTP, Auth service, container, browser or execution admission evidence.
"""
import copy
import json
import pathlib
import types
import unittest
from dataclasses import asdict
from functools import lru_cache
from unittest.mock import Mock, patch

import test_product_cohesion_contract  # existing import-only driver guard
from store import domain, Store, Denied
import selected_checkin_contract as C
import selected_integration_runner as R
import selected_integration_backend as B
from test_selected_nutrition import NutritionSQLDouble, row
from test_selected_notices import WS, ACTOR, RUN, NOW
from test_selected_integration_runner import FakeBackend, MemoryJournal, admission, SOURCES


@lru_cache(maxsize=1)
def fixture():
    records={}
    for route in ('A','B'):
        state=domain('initial',route=route)
        sequence=(*C.before_recovery(R.Step,route),
            next(s for s in R.steps() if s.id==route+'_recovery'),*C.after_recovery(R.Step,route))
        for step in sequence:
            before=copy.deepcopy(state)
            request={'action':step.action,'data':B.data_for(step.data,{'state':state})}
            if step.outcome=='replay':after=state  # real Store replay checked separately
            elif step.outcome=='denied':
                try:domain('transition',state=state,request=request,role='member')
                except Denied as error:
                    if str(error)!=R.denial_code(step):raise
                else:raise AssertionError('missing specific denial')
                after=state
            else:after=domain('transition',state=state,request=request,role='member')
            records[step.id]=(step,before,copy.deepcopy(after),request)
            state=after
        if route=='B':
            state=domain('transition',state=state,request={'action':'revoke','data':{}},role='member')
            step=next(s for s in R.steps() if s.id=='B_checkin_revoked')
            request={'action':'complete','data':{}}
            try:domain('transition',state=state,request=request,role='member')
            except Denied as error:
                if str(error)!='consent':raise
            else:raise AssertionError('missing consent denial')
            records[step.id]=(step,state,copy.deepcopy(state),request)
    return records


class CheckinTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.records=copy.deepcopy(fixture())

    def test_exact_prior_186_preserved_and_nineteen_unknown_costs(self):
        C.verify_sources()
        steps=R.steps();old=[asdict(s) for s in steps if not C.relevant(s)]
        # Exact dataclass sequence from e094cc2210f0387ca035f8faba674e5d319b4a7d.
        self.assertEqual(len(old),186)
        self.assertEqual(R.sha(old),'4c0161ff1685c81d84278ed5a3bdffc2a3f488d51d3b0bcb0a2f96b462350304')
        self.assertEqual(len(steps),205);self.assertEqual(len({s.id for s in steps}),205)
        reg=C.register(steps)
        self.assertEqual(len(reg['entries']),19);self.assertIsNone(reg['total_bound'])
        self.assertTrue(all(x['total_bound'] is None for x in reg['entries']))
        self.assertFalse(reg['READY']);self.assertFalse(reg['execution_allowed'])
        self.assertFalse(reg['unknown_is_zero'])

    def test_every_checkin_actual_domain_after_and_closed_membership(self):
        for step,before,after,request in self.records.values():
            if C.relevant(step):
                with self.subTest(step=step.id):C.check(step,before,after,request)
        self.assertFalse(C.relevant(R.Step('B_checkin_unregistered','I3','action')))
        with self.assertRaisesRegex(C.ContractError,'selector'):C.data('checkin_unknown',self.records['B_recovery'][1])

    def test_completion_covers_exact_latest_record_not_full_day(self):
        for route in ('A','B'):
            _,before,after,_=self.records[route+'_checkin_complete']
            self.assertEqual(after['completion'],C.expected_completion(before))
            for key in ('active','history','records','recordHistory','closed','dayClose','dayHistory'):
                self.assertEqual(after[key],before[key])
            self.assertEqual(after['recoveryHistory'],before['recoveryHistory'])

    def test_correction_retains_history_and_old_completion_until_recompleted(self):
        for route in ('A','B'):
            _,before,after,_=self.records[route+'_checkin_correct']
            self.assertEqual(after['completion'],before['completion'])
            self.assertNotEqual(after['completion']['version'],after['recovery']['rows'][-1]['version'])
            self.assertEqual(after['recoveryHistory'][:-1],before['recoveryHistory'])
            final=self.records[route+'_checkin_restored'][2]
            self.assertEqual(final['recovery']['rows'][-1]['value'],6)
            self.assertEqual(final['completion'],C.expected_completion(final))
            self.assertEqual(final['active'],before['active'])
            self.assertEqual(final['history'],before['history'])

    def test_replay_fresh_noop_and_denied_are_exact_state_nonmutation(self):
        for step,before,after,request in self.records.values():
            if step.outcome in ('denied','replay') or step.id.endswith('_checkin_again'):
                self.assertEqual(after,before)
                altered=copy.deepcopy(after);altered['revision']+=1
                with self.assertRaises(C.ContractError):C.check(step,before,altered,request)

    def test_tampered_snapshot_binding_history_or_plan_rejected(self):
        variants=[('B_checkin_complete',lambda s:s['completion'].update(record='wrong'),'completion_binding'),
                  ('B_checkin_complete',lambda s:s['completion'].update(version=999),'completion_binding'),
                  ('B_checkin_complete',lambda s:s['completion'].update(id='wrong'),'completion_binding'),
                  ('B_checkin_complete',lambda s:s['active'].update(version=999),'retained_state'),
                  ('B_checkin_complete',lambda s:s.update(sourceHash='0'*64),'source_hash'),
                  ('B_checkin_complete',lambda s:s['audit'].pop(),'audit'),
                  ('B_checkin_correct',lambda s:s['recoveryHistory'].pop(0),'retained_history'),
                  ('B_checkin_correct',lambda s:s.update(completion=None),'retained_state'),
                  ('B_checkin_correct',lambda s:s['recovery']['rows'][0].update(value=None),'correction_binding')]
        for name,mutate,code in variants:
            with self.subTest(name=name,code=code):
                step,before,after,request=copy.deepcopy(self.records[name]);mutate(after)
                with self.assertRaisesRegex(C.ContractError,code):C.check(step,before,after,request)

    def measured(self,mutate=None,terminal=True):
        step,before,actual,request=copy.deepcopy(self.records['B_checkin_complete'])
        if mutate:mutate(actual)
        b=B.LocalBackend({},Mock());b.events=[];b.auth_before={}
        b.prepared[step.id]={'workspace':WS,'raw':{'workspaces':[row(before)]},
            'request':request,'event_start':0,'expected_rows':{'requests':[]}}
        b.snapshot=Mock(return_value=({'workspaces':[row(actual)]},{'scope_sha':'a'*64,'control_sha':'b'*64}))
        b.admin=Mock();b.admin.execute.return_value.fetchall.return_value=[]
        b.gate.io_after.return_value={'own_temp_writes':0,'complete':True}
        b.gate.auth_after.return_value={'complete':True,'unexpected_writes':0,'reference':'synthetic'}
        b.gate.protocol_terminal.return_value=terminal
        return b,step,{'audit_cursor':0,'protection_reference':'synthetic','scope_sha':'a'*64,'control_sha':'b'*64}

    def test_real_measure_reads_independent_snapshot_not_expected_rows(self):
        b,s,before=self.measured(lambda a:a['completion'].update(version=999))
        after,_=b.measure(s,before,{})
        self.assertEqual(after['checkin_contract']['code'],'checkin_completion_binding')
        self.assertEqual(b.snapshot.call_count,1)
        with self.assertRaisesRegex(R.Stop,'checkin_completion_binding'):b.validate_outcome(s,{'version':1})

    def test_missing_invalid_or_duplicate_actual_rows_saved_as_failed_metadata(self):
        for mode,code in (('missing','checkin_after_missing'),('duplicate','checkin_after_missing'),('invalid','state_integrity')):
            b,s,before=self.measured();raw,_=b.snapshot.return_value
            if mode=='missing':raw['workspaces']=[]
            elif mode=='duplicate':raw['workspaces']*=2
            else:raw['workspaces'][0]['state_sha']='f'*64
            after,_=b.measure(s,before,{})
            self.assertEqual(after['checkin_contract']['code'],code)

    def test_mismatch_after_durably_saved_before_stop_no_next_action(self):
        b,s,before=self.measured(lambda a:a['completion'].update(version=999))
        fake=FakeBackend();fake.measure=lambda *args:b.measure(s,before,{})
        fake.validate_outcome=lambda *args:b.validate_outcome(s,{'version':1})
        journal=MemoryJournal();later=R.Step('never','I3','action')
        with patch.object(R,'steps',return_value=(s,later)),self.assertRaisesRegex(R.Stop,'checkin_completion_binding'):
            R.execute(admission(),fake,journal,actual_sources=SOURCES)
        self.assertIn(s.id+'-after',journal.values);self.assertIn(s.id+'-observed',journal.values)
        self.assertNotIn(s.id+'-validated',journal.values)
        self.assertEqual([x for x in fake.calls if x[0]=='perform'],[('perform',s.id)])
        self.assertIn(('abort',False),fake.calls)

    def test_unchecked_terminal_and_missing_bound_never_become_zero(self):
        b,s,before=self.measured(terminal=False)
        with self.assertRaisesRegex(R.Stop,'checkin_after_unchecked'):b.validate_outcome(s,{'version':1})
        after,audit=b.measure(s,before,{})
        self.assertEqual(after['checkin_contract']['status'],'SNAPSHOT_CHECKED')
        with self.assertRaises(R.Stop):R.validate_pair(before,after,{'writes':[],'after_scope_sha':before['scope_sha']},audit)
        grant=admission()['budget'];grant['steps'][s.id]=None
        with self.assertRaises(R.Stop):R.Budget(grant)

    def test_new_contract_and_optional_native_recorder_are_source_bound(self):
        sources=R.source_manifest(pathlib.Path(__file__).resolve().parents[2])
        for name in ('selected_checkin_contract.py','test_selected_checkin.py','native_observation.py','test_native_observation.py'):
            self.assertIn('_offline/phase6e_server_v1/'+name,sources)

    def test_real_prepare_binds_actual_saved_row_and_pins_without_extra_snapshot(self):
        step,state,_,_=self.records['B_checkin_complete']
        db=NutritionSQLDouble(state)
        raw={'workspaces':[db.row],'revisions':[],'requests':[],'outbox':[]}
        b=B.LocalBackend({},Mock());b.run_id=RUN;b.events=[];b.ids={'B':WS}
        b.claims={'b':{'sub':ACTOR}};b.gate.database_now.return_value=NOW
        b.snapshot=Mock(return_value=(raw,{'synthetic':True}))
        _,intent=b.prepare(step)
        self.assertEqual(intent['checkin_source']['before_state_sha256'],R.sha(state))
        self.assertEqual(intent['checkin_source']['completion'],C.expected_completion(state))
        self.assertEqual(intent['checkin_source']['frozen_source_pins'],C.PINS)
        self.assertEqual(b.prepared[step.id]['request'],{'action':'complete','data':{}})
        self.assertEqual(b.prepared[step.id]['version'],state['revision'])
        self.assertEqual(b.snapshot.call_count,1)
        with patch.object(C,'verify_sources',side_effect=C.ContractError('checkin_source_changed')):
            with self.assertRaisesRegex(R.Stop,'checkin_source_changed'):b.prepare(step)


class CheckinStoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.records=copy.deepcopy(fixture())

    def store(self,state):
        db=NutritionSQLDouble(state);store=Store.__new__(Store)
        store.full_day21=False;store.observer=None;store.connect=lambda:db
        store.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':RUN}))
        return store,db

    def test_real_store_completion_replay_and_new_noop_receipt(self):
        _,before,after,request=self.records['B_checkin_complete']
        store,db=self.store(before)
        # Real domain transition; outbox transport not emulated here. Wholeprefix
        # test exercises actual outbox.changes, and real integration must pair it.
        with patch('outbox.changes',return_value=[]):
            store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        self.assertEqual(json.loads(db.row['state_text']),after)
        saved=copy.deepcopy((db.row,db.requests,db.revisions));db.calls=[]
        with patch('store.domain',side_effect=AssertionError('replay must not transition')):
            result=store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        self.assertTrue(result['idempotent']);self.assertEqual((db.row,db.requests,db.revisions),saved)
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for q in db.calls))
        db.calls=[]
        with patch('outbox.changes',return_value=[]):
            result=store.execute(WS,'synthetic-only',WS,after['revision'],request)
        self.assertEqual(db.row,saved[0]);self.assertEqual(db.revisions,saved[2])
        self.assertEqual(len(db.requests),2)
        self.assertEqual([w['table_name'] for w in result['writes']],[B.SCHEMA+'.requests'])
        self.assertFalse(any(q.startswith('update ') for q in db.calls))

    def test_store_stale_and_rebound_fail_before_domain(self):
        _,before,_,request=self.records['B_checkin_complete'];store,db=self.store(before)
        with patch('outbox.changes',return_value=[]):store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        saved=copy.deepcopy((db.row,db.requests,db.revisions))
        for rid,payload,code in ((WS,request,'version_conflict'),(RUN,{'action':'complete','data':{'wrong':True}},'duplicate_conflict')):
            with patch('store.domain',side_effect=AssertionError('must precede domain')),self.assertRaisesRegex(Denied,code):
                store.execute(WS,'synthetic-only',rid,before['revision'],payload)
            self.assertEqual((db.row,db.requests,db.revisions),saved)

    def test_four_store_fault_prefixes_preserve_history_and_completion(self):
        _,before,_,request=self.records['B_checkin_complete']
        for fault in ('after_head','after_revision','after_receipt','after_outbox'):
            with self.subTest(fault=fault):
                store,db=self.store(before);saved=copy.deepcopy((db.row,db.event,db.requests,db.revisions))
                with patch('outbox.changes',return_value=[]),self.assertRaisesRegex(Denied,'injected_failure'):
                    store.execute(WS,'synthetic-only',RUN,before['revision'],request,fault)
                self.assertEqual((db.row,db.event,db.requests,db.revisions),saved)
                self.assertEqual(db.calls[-1],'ROLLBACK');self.assertNotIn('COMMIT',db.calls)

    def test_unknown_commit_remains_charged_and_unconfirmed(self):
        s,before,_,request=self.records['B_checkin_complete'];store,db=self.store(before)
        meter=R.Budget(admission()['budget']);meter.begin(s);events=[];execute=db.execute
        primary=OSError('synthetic-only')
        def observer(e):
            if e['phase']=='started':meter.charge()
            events.append(e)
        def dispatch(q,p=None):
            if q=='COMMIT':db.calls.append(q);raise primary
            return execute(q,p)
        store.observer=observer;db.execute=dispatch
        with patch('outbox.changes',return_value=[]),self.assertRaises(OSError) as caught:
            store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        self.assertIs(caught.exception,primary);self.assertEqual(meter.used,len(db.calls))
        self.assertEqual(db.calls.count('COMMIT'),1)
        self.assertTrue(any(e.get('confirmed') is False for e in events))


if __name__=='__main__':unittest.main(verbosity=2)
