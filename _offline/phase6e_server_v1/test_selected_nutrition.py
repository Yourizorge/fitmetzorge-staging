"""FAKE_CONTRACT_PASS only: real domain/adapter/protocol, synthetic storage/Auth.

No sockets, PG, Auth service, browser or stack. These tests are not integration
receipts; register costs and runtime gates remain unknown/not admitted.
"""
import copy
import json
import types
import unittest
from functools import lru_cache
from unittest.mock import Mock, patch

import test_product_cohesion_contract  # existing import-only driver guard
from store import domain, Store, Denied, digest
import selected_integration_runner as R
import selected_integration_backend as B
import selected_nutrition_contract as N
from test_selected_integration_runner import FakeBackend, MemoryJournal, admission, SOURCES, RUN
from test_selected_notices import SQLDouble, WS, ACTOR, NOW


def row(state):
    text=json.dumps(state,separators=(',',':'))
    return {'id':WS,'version':state['revision'],'state_text':text,'state_sha':digest(text)}


@lru_cache(maxsize=1)
def nutrition_fixture():
        # Execute only pure Node domain requests. Fake transaction/replay outcomes
        # below are labelled; actual Store rollback is separately exercised below.
        state=domain('initial',route='B');baseline=N.capture(state);records={}
        for step in (s for s in R.steps() if N.relevant(s)):
            before=copy.deepcopy(state)
            request={'action':step.action,'data':B.data_for(step.data,{'state':domain('view',state=state)},baseline)}
            if step.outcome in ('replay','stale') or step.id=='B_nutrition_item_altered':after=state
            elif step.outcome=='denied':
                try:domain('transition',state=state,request=request,role='member')
                except Denied as error:
                    if str(error)!=R.denial_code(step):raise
                else:raise AssertionError('specific denial missing')
                after=state
            else:
                proposed=domain('transition',state=state,request=request,role='member')
                after=state if step.fault else proposed
            records[step.id]=(step,before,copy.deepcopy(after),request)
            state=after
        return baseline,records


class NutritionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.baseline,cls.records=copy.deepcopy(nutrition_fixture())

    def test_exact_prepared_order_and_unknown_costs(self):
        steps=R.steps();ids=[s.id for s in steps]
        import selected_checkin_contract as checkin
        self.assertEqual(len([s for s in steps if not checkin.relevant(s)]),186)
        self.assertEqual(len(steps),len(set(ids)))
        self.assertLess(ids.index('B_nutrition_restore_apply'),ids.index('B_compare'))
        register=N.register(steps)
        self.assertEqual(len(register['entries']),19)
        self.assertEqual(register['status'],'PREPARED_NOT_EXECUTED')
        self.assertFalse(register['READY']);self.assertIsNone(register['total_bound'])
        self.assertTrue(all(x['total_bound'] is None for x in register['entries']))
        self.assertIn('actual negative intake/allergy/target-source execution',register['not_covered'])

    def test_every_registered_nutrition_after_passes_contract_only(self):
        for step,before,after,request in self.records.values():
            with self.subTest(step=step.id):N.check(step,before,after,self.baseline,request)
        self.assertEqual(self.records['B_nutrition_restore_apply'][2]['active']['version'],self.baseline['active']['version']+2)

    def test_baseline_is_captured_copy_and_missing_source_never_filled(self):
        value=copy.deepcopy(self.baseline);captured=N.capture(value)
        value['active']['version']=999
        self.assertNotEqual(captured['active']['version'],999)
        with self.assertRaisesRegex(N.NutritionError,'baseline_missing'):N.data('nutrition_restore',value,None)
        absent=copy.deepcopy(captured);absent['active']['nutrition']['meals'][0]['items'][0]['alternatives']=[]
        with self.assertRaisesRegex(N.NutritionError,'option_missing'):N.data('nutrition_item',absent,absent)

    def check_mutation(self,name,mutate,code):
        step,before,after,request=copy.deepcopy(self.records[name]);mutate(after)
        with self.assertRaisesRegex(N.NutritionError,code):N.check(step,before,after,self.baseline,request)

    def test_edit_confirm_and_portion_preserve_active_and_invalidate_approval(self):
        for name in ('B_nutrition_item','B_nutrition_confirm','B_nutrition'):
            self.check_mutation(name,lambda s:s['active'].update(version=999),'proposal_preservation')
        self.check_mutation('B_nutrition',lambda s:s['review'].update(member=True),'approval_invalidated')

    def test_exact_product_source_and_amount_reject_independent_tampering(self):
        for field,value,code in (('foodVersion',999,'food_version'),('grams',0,'portion')):
            self.check_mutation('B_nutrition_item',lambda s,f=field,v=value:s['review']['target']['nutrition']['meals'][0]['items'][0].update({f:v}),code)
        for field,code in (('catalogVersion','catalog'),('ruleVersion','rule')):
            self.check_mutation('B_nutrition_item',lambda s,f=field:s['review']['target']['nutrition'].update({f:999}),code)
        for field in ('source','intake'):
            self.check_mutation('B_nutrition_item',lambda s,f=field:s['review']['target']['nutrition'].update({f:'{}'}),'source_binding')
        self.check_mutation('B_nutrition_item',lambda s:s['review']['target']['nutrition']['target'].update(version=999),'nutrition_target')
        self.check_mutation('B_nutrition_item',lambda s:s['review']['target']['nutrition']['meals'][0]['items'][0]['nutrients'].update(energy=0),'amount')
        self.check_mutation('B_nutrition_item',lambda s:s['review']['target']['nutrition']['meals'][0]['totals'].update(energy=0),'subtotal')

    def test_removed_meal_or_changed_recipe_moment_cannot_pass(self):
        def deleted(s):
            n=s['review']['target']['nutrition'];n['meals'].pop()
            n['total']={k:sum(m['totals'][k] for m in n['meals']) for k in n['total']}
            n['difference']={k:n['total'][k]-n['target']['totals'][k] for k in n['total']}
        self.check_mutation('B_nutrition_item',deleted,'nutrition_(target_bounds|meal_count)')
        self.check_mutation('B_nutrition_item',lambda s:s['review']['target']['nutrition']['meals'][0].update(moment='23:59'),'meal_binding')
        self.check_mutation('B_nutrition_item',lambda s:s['review']['target']['nutrition']['meals'][0].update(recipeVersion=999),'recipe')

    def test_target_bounds_are_checked_not_only_source_equality(self):
        state=copy.deepcopy(self.baseline);plan=state['active']['nutrition']
        catalog=state['pair']['nutrition']['fixture']['catalog']
        target=next(t for t in catalog['targets'] if t['id']==plan['target']['id'])
        target['bounds']['energy']['max']=plan['total']['energy']-1
        plan['target']=copy.deepcopy(target);plan['source']=json.dumps(catalog,separators=(',',':'),ensure_ascii=False)
        with self.assertRaisesRegex(N.NutritionError,'target_bounds'):N.nutrition(plan,state)

    def test_restore_keeps_history_and_baseline_content(self):
        self.check_mutation('B_nutrition_restore_apply',lambda s:s['history'][0].update(version=999),'history_prefix')
        self.check_mutation('B_nutrition_restore_apply',lambda s:s['history'][-1].update(restores=999),'history_binding')
        self.check_mutation('B_nutrition_restore',lambda s:s['review'].update(restores=999),'restore_baseline')
        self.check_mutation('B_nutrition_apply',lambda s:s['active']['training'].update(unexpected=True),'apply_content')

    def test_replay_denials_and_rollback_cannot_mutate_state(self):
        for name,(step,*_) in self.records.items():
            if step.outcome in ('replay','denied','stale','injected'):
                with self.subTest(step=name):self.check_mutation(name,lambda s:s.update(revision=999),'nonmutation')

    def measured_backend(self,name='B_nutrition_item',change=None,terminal=True):
        step,before,actual,request=copy.deepcopy(self.records[name])
        if change:change(actual)
        backend=B.LocalBackend({},Mock());backend.nutrition_baseline=copy.deepcopy(self.baseline)
        backend.events=[];backend.auth_before={}
        backend.prepared[step.id]={'workspace':WS,'raw':{'workspaces':[row(before)]},
            'request':request,'event_start':0,'expected_rows':{'requests':[]}}
        raw={'workspaces':[row(actual)]}
        after={'scope_sha':'a'*64,'control_sha':'b'*64}
        backend.snapshot=Mock(return_value=(raw,after))
        backend.admin=Mock();backend.admin.execute.return_value.fetchall.return_value=[]
        backend.gate.io_after.return_value={'own_temp_writes':0,'complete':True}
        backend.gate.auth_after.return_value={'complete':True,'unexpected_writes':0,'reference':'synthetic'}
        backend.gate.protocol_terminal.return_value=terminal
        prior={'audit_cursor':0,'protection_reference':'synthetic','scope_sha':'a'*64,'control_sha':'b'*64}
        return backend,step,prior

    def test_real_measure_checks_actual_snapshot_and_defers_mismatch(self):
        b,step,before=self.measured_backend(change=lambda s:s['review']['target']['nutrition']['meals'][0]['totals'].update(energy=0))
        after,audit=b.measure(step,before,{})
        self.assertEqual(after['nutrition_contract']['code'],'nutrition_subtotal')
        self.assertEqual(b.snapshot.call_count,1)  # Existing after read, no new SQL.
        with self.assertRaisesRegex(R.Stop,'nutrition_subtotal'):b.validate_outcome(step,{'version':1})

    def test_missing_after_and_invalid_state_are_closed_metadata(self):
        for mode,code in (('missing','nutrition_after_missing'),('invalid','state_integrity')):
            b,step,before=self.measured_backend()
            raw,after=b.snapshot.return_value
            if mode=='missing':raw['workspaces']=[]
            else:raw['workspaces'][0]['state_sha']='f'*64
            measured,_=b.measure(step,before,{})
            self.assertEqual(measured['nutrition_contract']['code'],code)

    def test_mismatch_receipt_saved_before_stop_and_no_next_step(self):
        real,step,before=self.measured_backend(change=lambda s:s['active'].update(version=999))
        fake=FakeBackend();fake.measure=lambda *args:real.measure(step,before,{})
        fake.validate_outcome=lambda *args:real.validate_outcome(step,{'version':1})
        journal=MemoryJournal()
        with patch.object(R,'steps',return_value=(step,)),self.assertRaisesRegex(R.Stop,'nutrition_proposal_preservation'):
            R.execute(admission(),fake,journal,actual_sources=SOURCES)
        self.assertIn(step.id+'-after',journal.values);self.assertIn(step.id+'-observed',journal.values)
        self.assertNotIn(step.id+'-validated',journal.values)
        self.assertEqual([x for x in fake.calls if x[0]=='perform'],[('perform',step.id)])
        self.assertIn(('abort',False),fake.calls)

    def test_good_content_still_requires_pair_and_terminal(self):
        b,step,before=self.measured_backend(terminal=False)
        after,observed=b.measure(step,before,{})
        self.assertEqual(after['nutrition_contract']['status'],'SNAPSHOT_CHECKED')
        with self.assertRaises(R.Stop):R.validate_pair(before,after,{'writes':[],'after_scope_sha':before['scope_sha']},observed)
        after['terminal_confirmed']=True
        with self.assertRaises(R.Stop):R.validate_pair(before,after,{'writes':[{'unexpected':True}],'after_scope_sha':before['scope_sha']},observed)


class NutritionSQLDouble(SQLDouble):
    """Existing notice SQL double extended only for changed-head fault prefixes."""
    def __init__(self,state):
        super().__init__();self.row.update(row(state));self.row['route']='B';self.row['trainer_id']=None
        self.revisions=[];self.extra_saved=None
    def execute(self,q,p=None):
        if q=='BEGIN':self.extra_saved=copy.deepcopy((self.row,self.revisions))
        if q=='ROLLBACK':self.row,self.revisions=copy.deepcopy(self.extra_saved)
        if q.startswith('update '+B.SCHEMA+'.workspaces'):
            self.calls.append(q);self.row.update(version=p[0],consent=p[1],state_text=p[2],state_sha=p[3]);self.rows=[{'version':p[0]}]
            self.add('workspaces','UPDATE',[WS]);return self
        if q.startswith('insert into '+B.SCHEMA+'.revisions'):
            self.calls.append(q);self.revisions.append(copy.deepcopy(p));self.add('revisions','INSERT',[WS,p[1]]);self.rows=[];return self
        return super().execute(q,p)


class StoreNutritionProtocolTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.baseline,cls.records=copy.deepcopy(nutrition_fixture())

    def store(self,state):
        db=NutritionSQLDouble(state);store=Store.__new__(Store)
        store.full_day21=False;store.observer=None;store.connect=lambda:db
        store.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':RUN}))
        return store,db

    def test_exact_replay_altered_and_stale_use_real_store_receipts(self):
        _,before,after,request=self.records['B_nutrition_item']
        store,db=self.store(before)
        with patch('store.domain',return_value=copy.deepcopy(after)),patch('outbox.changes',return_value=[]):
            store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        saved=copy.deepcopy((db.row,db.event,db.requests,db.revisions));db.calls=[]
        with patch('store.domain',side_effect=AssertionError('replay must not transition')):
            result=store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        self.assertTrue(result['idempotent']);self.assertEqual((db.row,db.event,db.requests,db.revisions),saved)
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for q in db.calls))
        altered=copy.deepcopy(request);altered['data']['value']['grams']=225
        for request_id,payload,code in ((RUN,altered,'duplicate_conflict'),(WS,request,'version_conflict')):
            db.calls=[]
            with patch('store.domain',side_effect=AssertionError('denial must precede transition')),self.assertRaisesRegex(Denied,code):
                store.execute(WS,'synthetic-only',request_id,before['revision'],payload)
            self.assertEqual((db.row,db.event,db.requests,db.revisions),saved)
            self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for q in db.calls))

    def test_unknown_commit_is_charged_and_never_reported_confirmed(self):
        _,before,after,request=self.records['B_nutrition_item']
        store,db=self.store(before);events=[];meter=R.Budget(admission()['budget'])
        meter.begin(next(s for s in R.steps() if s.id=='B_nutrition_item'))
        def observer(event):
            if event['phase']=='started':meter.charge()
            events.append(event)
        store.observer=observer;original=db.execute;primary=OSError('synthetic_commit_unknown')
        def dispatch(q,p=None):
            if q=='COMMIT':db.calls.append(q);raise primary
            return original(q,p)
        db.execute=dispatch
        with patch('store.domain',return_value=copy.deepcopy(after)),patch('outbox.changes',return_value=[]),self.assertRaises(OSError) as caught:
            store.execute(WS,'synthetic-only',RUN,before['revision'],request)
        self.assertIs(caught.exception,primary)
        self.assertEqual(meter.used,len(db.calls));self.assertIn('COMMIT',db.calls);self.assertEqual(db.calls[-1],'ROLLBACK')
        self.assertTrue(any(e.get('confirmed') is False for e in events))

    def test_four_real_store_fault_prefixes_rollback_synthetic_storage(self):
        # Frozen domain produced this state; only SQL/Auth transport is doubled.
        before=self.records['B_nutrition_apply'][1]
        after=self.records['B_nutrition_apply'][2]
        for fault in ('after_head','after_revision','after_receipt','after_outbox'):
            with self.subTest(fault=fault):
                db=NutritionSQLDouble(before);initial=copy.deepcopy((db.row,db.event,db.requests,db.revisions))
                events=[];store=Store.__new__(Store);store.full_day21=False;store.observer=events.append
                store.connect=lambda:db;store.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':RUN}))
                with patch('store.domain',return_value=copy.deepcopy(after)),patch('outbox.changes',return_value=[]),self.assertRaisesRegex(Denied,'injected_failure'):
                    store.execute(WS,'synthetic-only',RUN,before['revision'],{'action':'apply','data':{}},fault)
                self.assertEqual((db.row,db.event,db.requests,db.revisions),initial)
                self.assertEqual(db.calls[-1],'ROLLBACK');self.assertNotIn('COMMIT',db.calls)
                self.assertTrue(events[-1]['confirmed'])


if __name__=='__main__':unittest.main(verbosity=2)
