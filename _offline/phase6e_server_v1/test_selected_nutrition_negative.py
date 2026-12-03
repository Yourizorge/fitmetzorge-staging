"""Pure frozen-domain contract tests. FAKE_CONTRACT_PASS only, no PG/Auth/IO.

The B prefix below evaluates successful domain transitions only: historical
receipt/rollback behavior is NOT reclassified as executed by these tests.
"""
import copy
import json
import os
import pathlib
import subprocess
import types
import unittest
from unittest.mock import patch, Mock

import test_product_cohesion_contract  # existing import-only connection guard
from store import domain, Denied
from release_selection import require_action
import selected_integration_runner as R
import selected_integration_backend as B
import selected_nutrition_contract as Positive
import selected_nutrition_negative_contract as C


class NegativeNutritionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        C.verify_sources()
        state=domain('initial',route='B');baseline=None
        for step in R.steps():
            if C.relevant(step):break
            if step.mount!='B' or step.kind!='action' or step.outcome!='success' or step.action=='notice_seen':continue
            if step.id=='B_nutrition_item':baseline=Positive.capture(state)
            request={'action':step.action,'data':B.data_for(step.data,{'state':state},baseline)}
            require_action(step.slice,request,role='member',route='B',workspace_kind='primary')
            after=domain('transition',state=state,request=request,role='member')
            if Positive.relevant(step):Positive.check(step,state,after,baseline,request)
            state=after
        cls.baseline=C.capture(state)

    def transition(self,state,request):
        return domain('transition',state=state,request=request,role='member')

    def deny(self,name,state,request):
        before=copy.deepcopy(state)
        with self.assertRaises(Denied) as caught:self.transition(state,request)
        self.assertEqual(str(caught.exception),C.DENIALS[name])
        # A pure Node rejection provides no DB after-receipt. This is only an
        # unchanged Python input + explicit synthetic state-check exercise.
        result=C.check_denial(name,before,state,str(caught.exception))
        self.assertFalse(result['READY']);self.assertIn('REQUIRES_WRITE_PAIR',result['status'])

    def test_exact_slot_and_thirteen_prepared_entries(self):
        self.assertEqual(self.baseline['active']['version'],6)
        plan=C.proposal(self.baseline);self.assertEqual(len(plan['entries']),13)
        self.assertEqual(len({x['id'] for x in plan['entries']}),13)
        import selected_checkin_contract as checkin
        self.assertEqual(len([s for s in R.steps() if not checkin.relevant(s)]),186)
        self.assertEqual(plan['additional_steps'],13)
        self.assertFalse(plan['READY']);self.assertFalse(plan['execution_allowed'])
        self.assertIsNone(plan['total_bound']);self.assertTrue(all(x['total_bound'] is None for x in plan['entries']))
        ids=[s.id for s in R.steps()]
        self.assertEqual(ids.index(plan['after'])+14,ids.index(plan['before']))
        register=C.register(R.steps());self.assertEqual(len(register['entries']),13)
        self.assertEqual(register['status'],'PREPARED_NOT_EXECUTED');self.assertIsNone(register['total_bound'])
        for entry in plan['entries']:
            require_action(entry['slice'],entry['request'],role='member',route='B',workspace_kind='primary')

    def test_six_sequential_intakes_specific_denials_then_reset_real_domain(self):
        state=copy.deepcopy(self.baseline)
        for name in C.DENIALS:
            with self.subTest(case=name):
                setup,probe=C.request_pair(name,self.baseline);after=self.transition(state,setup)
                C.check_intake(state,after,setup);self.deny(name,after,probe);state=after
        reset=C.reset_request(self.baseline);after=self.transition(state,reset)
        C.check_intake(state,after,reset)
        self.assertEqual(after['active'],self.baseline['active'])
        self.assertEqual(after['history'],self.baseline['history'])
        self.assertEqual(after['sourceGeneration'],self.baseline['sourceGeneration']+7)
        for key in ('training','nutrition'):
            self.assertEqual(after['pair'][key]['fixture']['intake'],self.baseline['pair'][key]['fixture']['intake'])
        # Reset is a real intake transition, never a rewind of history/generation.
        with self.assertRaisesRegex(Denied,'restore_source'):
            self.transition(after,{'action':'restore','data':{'version':self.baseline['history'][-2]['version']}})

    def test_changed_intake_clears_actual_confirmed_proposal(self):
        state=self.transition(self.baseline,{'action':'edit','data':{'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':225}}})
        state=self.transition(state,{'action':'confirm','data':{}})
        self.assertTrue(state['review']['member'])
        setup,_=C.request_pair('allergy_soy',self.baseline);after=self.transition(state,setup)
        C.check_intake(state,after,setup);self.assertIsNone(after['review'])
        with self.assertRaisesRegex(Denied,'version_conflict'):self.transition(after,{'action':'apply','data':{}})

    def test_actual_prefix_expiry_is_masked_no_source_rewrite(self):
        before=copy.deepcopy(self.baseline)
        with self.assertRaisesRegex(C.ContractError,'masked_by_other_source'):C.expiry_fixture(self.baseline)
        self.assertEqual(before,self.baseline)
        expired=copy.deepcopy(self.baseline);expired['clock']=expired['active']['nutrition']['target']['expires']
        request={'action':'edit','data':{'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':225}}}
        with self.assertRaisesRegex(Denied,'expired_source'):self.transition(expired,request)
        plan=C.proposal(self.baseline)
        self.assertEqual(plan['expiry']['status'],'PURE_CLOCK_CONTRACT_ONLY')
        self.assertTrue(plan['expiry']['runtime_blocker'])

    def test_frozen_target_validator_before_and_at_expiry_only(self):
        # Direct, fixed-source pure function test; does not bypass the runtime
        # expired_source guard or pretend the full app reaches expired_target.
        fixture=self.baseline['pair']['nutrition']['fixture'];plan=self.baseline['active']['nutrition']
        script="""const N=require('./nutrition-rules-demo/model.js');let b='';process.stdin.on('data',x=>b+=x);process.stdin.on('end',()=>{const p=JSON.parse(b),out=[];for(const clock of [p.plan.target.expires-1,p.plan.target.expires]){try{N.calculate(N.raw(p.plan),p.intake,p.catalog,clock);out.push('valid');}catch(e){if(e.message!=='expired_target')throw e;out.push('expired_target');}}process.stdout.write(JSON.stringify(out));});"""
        process=subprocess.run([os.environ.get('FMZ_NODE','node'),'-e',script],
            input=json.dumps({'plan':plan,**fixture}),text=True,capture_output=True,timeout=10,
            cwd=pathlib.Path(__file__).resolve().parents[2])
        self.assertEqual(process.returncode,0);self.assertEqual(json.loads(process.stdout),['valid','expired_target'])

    def test_expiry_masked_by_other_source_stops_instead_of_extending_it(self):
        baseline=copy.deepcopy(self.baseline)
        baseline['pair']['link']['expires']=baseline['active']['nutrition']['target']['expires']
        before=copy.deepcopy(baseline)
        with self.assertRaisesRegex(C.ContractError,'masked_by_other_source'):C.expiry_fixture(baseline)
        self.assertEqual(baseline,before)

    def test_capture_is_detached_and_does_not_invent_missing_food(self):
        baseline=copy.deepcopy(self.baseline);captured=C.capture(baseline)
        baseline['active']['version']=999;self.assertNotEqual(captured['active']['version'],999)
        for name in ('excluded_product','allergy_soy'):
            broken=copy.deepcopy(captured)
            for item in broken['active']['nutrition']['meals'][0]['items']:item['alternatives']=[]
            with self.assertRaisesRegex(C.ContractError,'option_missing'):C.request_pair(name,broken)

    def test_proposed_bad_version_is_actually_absent(self):
        setup,_=C.request_pair('target_version',self.baseline)
        ref=setup['data']['nutrition']['target']['value']
        self.assertFalse(any(t['id']==ref['id'] and t['version']==ref['version'] for t in self.baseline['pair']['nutrition']['fixture']['catalog']['targets']))
        broken=copy.deepcopy(self.baseline);target=copy.deepcopy(broken['active']['nutrition']['target']);target['version']=ref['version']
        broken['pair']['nutrition']['fixture']['catalog']['targets'].append(target)
        with self.assertRaisesRegex(C.ContractError,'version_exists'):C.request_pair('target_version',broken)

    def test_intake_after_mutation_wrong_source_or_preserved_approval_rejected(self):
        setup,_=C.request_pair('missing_target',self.baseline);actual=self.transition(self.baseline,setup)
        for mutate,code in (
            (lambda s:s['active'].update(version=999),'preservation'),
            (lambda s:s['pair']['nutrition']['fixture']['intake'].update(target={'status':'known','value':None}),'binding'),
            (lambda s:s.update(sourceGeneration=self.baseline['sourceGeneration']),'revision'),
            (lambda s:s.update(member=True),'invalidation')):
            corrupted=copy.deepcopy(actual);mutate(corrupted)
            with self.assertRaisesRegex(C.ContractError,code):C.check_intake(self.baseline,corrupted,setup)

    def test_wrong_denial_or_changed_after_never_becomes_pass(self):
        for name in C.DENIALS:
            with self.assertRaisesRegex(C.ContractError,'wrong_denial'):C.check_denial(name,self.baseline,self.baseline,'domain_error')
            changed=copy.deepcopy(self.baseline);changed['revision']+=1
            with self.assertRaisesRegex(C.ContractError,'denial_mutation'):C.check_denial(name,self.baseline,changed,C.DENIALS[name])

    def test_source_pins_fail_closed_without_install_or_repin(self):
        self.assertEqual(C.verify_sources(),C.PINS)
        with patch.object(C.pathlib.Path,'read_bytes',return_value=b'synthetic_changed_source'):
            with self.assertRaisesRegex(C.ContractError,'source_changed'):C.verify_sources()

    def test_positive_and_negative_membership_are_disjoint_and_closed(self):
        steps=R.steps()
        self.assertEqual(sum(Positive.relevant(s) for s in steps),19)
        self.assertEqual(sum(C.relevant(s) for s in steps),13)
        self.assertFalse(any(Positive.relevant(s) and C.relevant(s) for s in steps))
        for name in ('B_nutrition_negative_unregistered','B_nutrition_unregistered'):
            self.assertFalse(Positive.relevant(R.Step(name,'I5','action')))
            self.assertFalse(C.relevant(R.Step(name,'I5','action')))

    def test_missing_old_or_unknown_step_budget_is_denied(self):
        from test_selected_integration_runner import budget
        old=budget();old['steps']={k:v for k,v in old['steps'].items() if not k.startswith(C.PREFIX)}
        with self.assertRaisesRegex(R.Stop,'complete_step_budget'):R.Budget(old)
        unknown=budget();unknown['steps'][C.RESET]=None
        with self.assertRaisesRegex(R.Stop,'unknown_cost'):R.Budget(unknown)

    def backend(self,state):
        from test_selected_notices import fixture, WS, ACTOR, RUN, NOW
        from test_selected_nutrition import row
        parent,_=fixture();parent.update(row(state));parent.update(route='B',trainer_id=None)
        raw={k:[] for k in B.TABLE_COLUMNS};raw['workspaces']=[parent]
        before={'scope_sha':B.scope_sha(raw),'control_sha':'c'*64,'audit_cursor':0,'protection_reference':'synthetic'}
        backend=B.LocalBackend({},Mock());backend.run_id=RUN;backend.ids={'B':WS}
        backend.claims={'b':{'sub':ACTOR}};backend.events=[]
        backend.snapshot=Mock(return_value=(copy.deepcopy(raw),copy.deepcopy(before)))
        backend.gate.database_now.return_value=NOW
        backend.admin=Mock();backend.admin.execute.return_value.fetchall.return_value=[]
        backend.gate.io_after.return_value={'own_temp_writes':0,'complete':True}
        backend.gate.auth_after.return_value={'complete':True,'unexpected_writes':0,'reference':'synthetic'}
        backend.gate.protocol_terminal.return_value=True
        return backend,raw,before

    def test_actual_prepare_captures_baseline_binds_selectors_no_extra_sql(self):
        from dataclasses import replace
        first=C.steps(R.Step)[0];b,raw,before=self.backend(self.baseline)
        original=copy.deepcopy(self.baseline);_,intent=b.prepare(first)
        self.assertEqual(b.nutrition_negative_baseline,original)
        self.assertEqual(intent['nutrition_negative_baseline']['state_sha256'],R.sha(original))
        self.assertEqual(b.snapshot.call_count,1);b.admin.execute.assert_not_called()
        self.assertEqual(b.prepared[first.id]['request'],C.request_for(first,original))
        raw['workspaces'][0]['version']=999
        self.assertEqual(b.nutrition_negative_baseline,original)
        with self.assertRaisesRegex(R.Stop,'negative_baseline_rebound'):b.prepare(first)
        for changes in ({'role':'a'},{'mount':'A'},{'data':'arbitrary'},{'slice':'review18'}):
            with self.assertRaisesRegex(C.ContractError,'negative_step_binding'):
                C.request_for(replace(first,**changes),original)

    def test_negative_measure_preserved_before_mismatch_stops_next_step(self):
        from test_selected_nutrition import row
        from test_selected_integration_runner import FakeBackend,MemoryJournal,admission,SOURCES
        first,next_step=C.steps(R.Step)[:2];b,raw,before=self.backend(self.baseline)
        _,intent=b.prepare(first);request=b.prepared[first.id]['request']
        actual=self.transition(self.baseline,request);actual['active']['version']+=1
        raw['workspaces'][0].update(row(actual));after={**before,'scope_sha':B.scope_sha(raw)}
        b.snapshot.return_value=(raw,after)
        fake=FakeBackend();fake.measure=lambda *args:b.measure(first,before,intent)
        fake.validate_outcome=lambda *args:b.validate_outcome(first,{'version':actual['revision']})
        journal=MemoryJournal()
        with patch.object(R,'steps',return_value=(first,next_step)),self.assertRaisesRegex(R.Stop,'negative_intake_preservation'):
            R.execute(admission(),fake,journal,actual_sources=SOURCES)
        saved=journal.values[first.id+'-after']
        self.assertEqual(saved['nutrition_contract']['code'],'negative_intake_preservation')
        self.assertNotIn(first.id+'-validated',journal.values)
        self.assertEqual([x for x in fake.calls if x[0]=='perform'],[('perform',first.id)])
        self.assertIn(('abort',False),fake.calls)

    def test_actual_denial_code_and_write_pair_remain_required(self):
        first,probe=C.steps(R.Step)[:2]
        setup,_=C.request_pair('excluded_product',self.baseline);state=self.transition(self.baseline,setup)
        b,raw,before=self.backend(state);b.nutrition_negative_baseline=copy.deepcopy(self.baseline)
        _,intent=b.prepare(probe);self.assertEqual(intent['writes'],[])
        after,audit=b.measure(probe,before,intent)
        self.assertEqual(after['nutrition_contract']['status'],'SNAPSHOT_CHECKED')
        b.validate_outcome(probe,{'denied':True,'code':'excluded'})
        with self.assertRaisesRegex(R.Stop,'wrong_denial'):b.validate_outcome(probe,{'denied':True,'code':'domain_error'})
        R.validate_pair(before,after,intent,audit)
        after['terminal_confirmed']=False
        with self.assertRaises(R.Stop):R.validate_pair(before,after,intent,audit)
        after['terminal_confirmed']=True
        with self.assertRaises(R.Stop):R.validate_pair(before,after,intent,[{'unexpected':True}])


if __name__=='__main__':unittest.main(verbosity=2)
