"""Original execute and audits; driver/Auth/domain/admission are local doubles.

Reuses the existing transaction driver; no new workflow or real DB/Auth/HTTP.
Modeled rollback/commit here is not evidence of PG atomicity, RLS or durability.
"""
from bron_pins import setUpModule  # noqa: F401  (skip with reason while pinned sources differ)
import copy
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import store_backend_binding as S
import backend_binding as B
import backend_terminal as T
import protocol as P
import native_observation as N
import test_original_store_http as O
from test_consumer import INITIAL,Denied,ident
from test_backend_binding import Fake as BindingFake
from test_backend_terminal import Fake as TerminalFake


class Tests(unittest.TestCase):
    def setUp(self):
        self.workspace=ident(1);self.actor=ident(2);self.key=ident(3)
        self.claim={'sub':self.actor,'session_id':ident(4)};self.auth_calls=[]
        self.env=SimpleNamespace(state=copy.deepcopy(INITIAL),requests={},fixture={'member_id':self.actor},step='register')
        self.driver=O.StoreDriver(self.env);self.original=O.store_type(self.driver)
        patcher=patch.dict(sys.modules,{'registration_store':SimpleNamespace(RegistrationStore=self.original)})
        patcher.start();self.addCleanup(patcher.stop)
        self.req={'action':'register12','data':{'input':{'revision':1,'sets':[
            {'completed':True,'rir':0,'rpe':None,'reps':5}]}}}
        self.factories=[];self.terminals=[];self.receipts={};self.scopes=[];self.charges=[];self.events=[]
        self.source_calls=0;self.verifications=0;self.admit_hook=None;self.factory_hook=None
        self.deny_verify_at=None;self.fail_terminal=False;self.source_after=False;self.corrupt_after=False
        owner=self
        class Auth:
            def verify(_,token):owner.auth_calls.append('verify');return copy.deepcopy(owner.claim)
        self.auth=Auth()
        def observer(e):
            self.events.append(copy.deepcopy(e))
            if e['phase']=='started':self.charges.append(('explicit_sql',1))
        def life(e):
            if e['phase']=='lifecycle_started':self.charges.append(('native_'+e['event'],1))
        self.sql=observer;self.life=life
        def source(cls,methods,hooks):
            self.source_calls+=1
            self.assertIs(cls,self.original);self.assertIs(methods['execute'],self.original.execute)
            for name,digest in hooks['pins'].items():self.assertEqual(hashlib.sha256((HERE.parent/name).read_bytes()).hexdigest(),digest)
            return not self.source_after or self.source_calls<4
        def factory(store,scope,connect,cost):
            f=BindingFake();f.targets=self.driver.connections;p=f.providers()
            p['charge']=lambda unit,n:self.charges.append((unit,n))
            b=f.make(connect_target=connect,operation=cost['operation'],max_target_sql=cost['target_sql_capacity'],providers=p)
            self.factories.append((b,f))
            if self.factory_hook:self.factory_hook(store,scope,cost,b)
            return b
        def read_factory(store,workspace,connect,cost):return factory(store,{'workspace':workspace},connect,cost)
        def admit(scope,cost):
            self.assertEqual(cost,S.write_costs());self.scopes.append(copy.deepcopy(scope))
            value={'scope':copy.deepcopy(scope)};data=B.raw(value);reference=hashlib.sha256(data).hexdigest()
            self.assertNotIn(reference,self.receipts);self.receipts[reference]=data
            receipt={**value,'reference':reference}
            if self.admit_hook:self.admit_hook(receipt)
            return receipt
        def verify(receipt,scope):
            self.verifications+=1
            if self.deny_verify_at==self.verifications:return False
            data=self.receipts.get(receipt['reference'])
            return data==B.raw({'scope':scope}) and receipt['scope']==scope and hashlib.sha256(data).hexdigest()==receipt['reference']
        def complete(binding,scope):
            info=binding.terminal_input();f=TerminalFake()
            f.binding=info['binding'];f.target=info['target'];f.observer=info['observer']
            p=f.providers();prior=p['verify_original']
            p['verify_original']=lambda kind,value:binding.verify_original(kind,value) if kind in ('prebinding','seal') else prior(kind,value)
            p['charge']=lambda unit,n:self.charges.append((unit,n))
            if self.fail_terminal:f.fail_sql=T.SAMPLE
            terminal=T.BackendTerminal(binding=info['binding'],target=info['target'],observer=info['observer'],
                runtime={'protocol':P,'native_observation':N},connect=f.connect,providers=p)
            self.terminals.append((f,scope))
            return terminal.observe(info['evidence'])
        self.writes={'binding_factory':factory,'admit':admit,'verify_original':verify,'complete':complete}
        self.options={'binding_factory':read_factory,'complete_read':complete,'verify_store_sources':source}
        self.store=self.make_store(self.writes)

    def make_store(self,writes):
        cls=S.bound_store_type(self.original,**self.options,writes=writes)
        return cls('synthetic-dsn',self.auth,{self.workspace:self.actor},enabled=True,observer=self.sql,lifecycle_observer=self.life)

    def execute(self,**changes):
        args={'workspace':self.workspace,'token':'PRIVATE-SYNTHETIC-TOKEN','request_id':self.key,
              'expected':0,'request':self.req,'fault':None};args.update(changes)
        return self.store.execute(**args)

    def test_key_order_private_snapshot_and_original_payload_hash_are_distinct_contracts(self):
        snapshot,scope=S._write_request(self.workspace,self.key,0,self.req,None)
        self.assertEqual(json.dumps(snapshot),json.dumps(self.req))
        self.assertEqual(list(snapshot['data']['input']['sets'][0]),['completed','rir','rpe','reps'])
        canonical=json.dumps({'expected':0,'request':self.req},sort_keys=True,separators=(',',':'))
        self.assertEqual(scope['payload_sha256'],hashlib.sha256(canonical.encode()).hexdigest())
        snapshot['data']['input']['sets'][0]['rir']=4;self.assertEqual(self.req['data']['input']['sets'][0]['rir'],0)
        original_order=json.dumps(self.req['data']['input'])
        self.execute();self.assertEqual(json.dumps(self.env.state['records'][0]),original_order)

    def test_first_registration_original_audit_and_exact_twenty_dispatches(self):
        result=self.execute();self.assertFalse(result['idempotent']);self.assertEqual(result['version'],1)
        self.assertEqual(len(result['writes']),3);self.assertEqual(len(self.driver.connections),1)
        self.assertEqual(len(self.driver.connections[0].queries),12)
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),20)
        self.assertEqual(sum(n for u,n in self.charges if u=='native_connect'),3)
        self.assertEqual(sum(n for u,n in self.charges if u=='native_close'),3)
        self.assertEqual(self.verifications,2);self.assertEqual(self.source_calls,4)
        scope=self.scopes[0]
        self.assertEqual(set(scope),{'workspace','request_id','expected','payload_sha256','action','operation','fault','binding'})
        self.assertEqual(scope['operation'],'registration12_write');self.assertEqual(scope['request_id'],self.key)
        info=self.factories[0][0].terminal_input()
        self.assertEqual({e['call_id'] for e in self.events},{info['binding']['call_id']})
        self.assertEqual(self.terminals[0][1]['admission_reference'],next(iter(self.receipts)))
        observation=self.store.backend_observation()
        self.assertFalse(observation['complete'] or observation['observer_backend_terminal_proven'] or observation['full_wal'])
        self.assertIsNone(observation['server_commit_confirmed'])
        evidence=b''.join(self.receipts.values())+b''.join(self.factories[0][1].f.saved.values())
        self.assertNotIn(b'PRIVATE-SYNTHETIC-TOKEN',evidence);self.assertNotIn(b'"completed":true',evidence)

    def test_exact_replay_has_eight_target_no_second_registration(self):
        first=self.execute();before=copy.deepcopy(self.env.state)
        replay=self.execute();self.assertEqual(replay,{'version':first['version'],'idempotent':True})
        self.assertEqual(self.env.state,before);self.assertEqual(len(self.env.requests),1)
        self.assertEqual(len(self.driver.connections[1].queries),8)
        self.assertFalse(any(q.startswith(('update ','insert ')) for q in self.driver.connections[1].queries))
        self.assertEqual(self.scopes[0]['payload_sha256'],self.scopes[1]['payload_sha256'])
        self.assertNotEqual(self.scopes[0]['binding']['action_id'],self.scopes[1]['binding']['action_id'])

    def test_after_receipt_rollback_eleven_original_dispatches_and_primary_error(self):
        before=copy.deepcopy(self.env.state)
        with self.assertRaisesRegex(Denied,'injected_failure'):self.execute(fault='after_receipt')
        self.assertEqual(self.env.state,before);self.assertEqual(self.env.requests,{})
        self.assertEqual(len(self.driver.connections[0].queries),11);self.assertEqual(self.driver.connections[0].queries[-1],'ROLLBACK')
        self.assertEqual(self.scopes[0]['fault'],'after_receipt');self.assertEqual(len(self.terminals),1)
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),19)

    def test_version_conflict_and_changed_replay_keep_original_errors(self):
        with self.assertRaisesRegex(Denied,'version_conflict'):self.execute(expected=1)
        self.assertFalse(self.env.requests);self.assertEqual(len(self.driver.connections[0].queries),8)
        self.execute();self.req['data']['input']['sets'][0]['reps']=6
        with self.assertRaisesRegex(Denied,'duplicate_conflict'):self.execute()
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(len(self.env.requests),1)

    def test_unknown_commit_uses_thirteenth_slot_without_terminal_or_refund(self):
        error=TimeoutError('synthetic unknown commit');self.driver.fail=(lambda phase,q:q=='COMMIT',error)
        with self.assertRaises(TimeoutError) as got:self.execute()
        self.assertIs(got.exception,error);self.assertEqual(len(self.driver.connections[0].queries),13)
        self.assertEqual(self.driver.connections[0].queries[-2:],['COMMIT','ROLLBACK'])
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),17)
        self.assertEqual(self.terminals,[])
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'):self.factories[0][0].terminal_input()

    def test_failed_after_commit_terminal_does_not_claim_rollback_or_retry(self):
        self.fail_terminal=True
        with self.assertRaises(TimeoutError):self.execute()
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(len(self.env.requests),1)
        self.assertEqual(len(self.factories),1);self.assertIsNone(self.store.backend_observation())

    def test_planned_original_failure_remains_primary_when_terminal_fails(self):
        self.fail_terminal=True
        with self.assertRaisesRegex(Denied,'injected_failure') as got:self.execute(fault='after_receipt')
        self.assertTrue(any(v['phase']=='store_binding_after' for v in P.secondary_failures(got.exception)))
        self.assertEqual(self.env.state['revision'],0)

    def test_original_audit_actor_or_key_or_xid_mismatch_prevents_commit(self):
        for field in ('actor_sha','key_sha','xid'):
            with self.subTest(field=field):
                def corrupt(conn,q):
                    if q.startswith('select table_name'):conn.writes[-1][field]='wrong'
                self.driver.read_hook=corrupt
                with self.assertRaisesRegex(Denied,'writeset_mismatch'):self.execute()
                self.assertEqual(self.driver.connections[-1].queries[-1],'ROLLBACK')
                self.assertNotIn('COMMIT',self.driver.connections[-1].queries)
                self.assertEqual(self.env.state['revision'],0);self.assertFalse(self.env.requests)

    def test_missing_optin_or_incomplete_write_providers_cannot_dispatch(self):
        self.store=self.make_store(None)
        with self.assertRaisesRegex(S.StoreBindingBlocked,'read_only_scope'):self.execute()
        for key in self.writes:
            missing=dict(self.writes);missing.pop(key)
            with self.assertRaisesRegex(S.StoreBindingBlocked,'write_providers'):self.make_store(missing)
        self.assertEqual(self.factories,[]);self.assertEqual(self.auth_calls,[])

    def test_unadmitted_original_receipt_blocks_before_auth_and_target(self):
        self.deny_verify_at=1
        with self.assertRaisesRegex(S.StoreBindingBlocked,'write_original'):self.execute()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.driver.connections,[]);self.assertEqual(self.verifications,1)

    def test_wrong_receipt_binding_request_workspace_hash_or_fault_is_rejected(self):
        for key,value in [('workspace',ident(99)),('request_id',ident(98)),('payload_sha256','0'*64),
                          ('expected',1),('fault','after_receipt'),('binding',{})]:
            with self.subTest(key=key):
                self.admit_hook=lambda receipt:receipt['scope'].update({key:value})
                with self.assertRaisesRegex(S.StoreBindingBlocked,'write_admission'):self.execute()
                self.assertEqual(self.auth_calls,[]);self.assertEqual(self.driver.connections,[])

    def test_changed_original_admission_after_commit_blocks_observation(self):
        self.deny_verify_at=2
        with self.assertRaisesRegex(S.StoreBindingBlocked,'write_original_after'):self.execute()
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(self.terminals,[])
        with self.assertRaisesRegex(B.BindingBlocked,'not_sealed'):self.factories[0][0].terminal_input()

    def test_provider_cannot_mutate_original_request_after_scope_snapshot(self):
        expected=json.dumps(self.req)
        self.admit_hook=lambda receipt:self.req['data']['input']['sets'][0].update(rir=9)
        self.execute()
        self.assertEqual(self.env.state['records'][0],json.loads(expected)['data']['input'])
        self.assertEqual(self.req['data']['input']['sets'][0]['rir'],9)

    def test_wrong_operation_capacity_or_self_consistent_budget_inflation_refused(self):
        for mode in ('operation','capacity'):
            with self.subTest(mode=mode):
                def mutate(store,scope,cost,binding):
                    if mode=='operation':binding._operation='registration12_read';cost['operation']='registration12_read'
                    else:binding._cost['target_sql_capacity']=14;cost['target_sql_capacity']=14
                self.factory_hook=mutate
                with self.assertRaisesRegex(S.StoreBindingBlocked,'capacity_or_operation'):self.execute()
                self.assertEqual(self.auth_calls,[]);self.assertEqual(self.driver.connections,[])

    def test_binding_admission_cannot_change_read_or_write_method_before_work(self):
        for writing in (False,True):
            with self.subTest(writing=writing):
                def drift(store,scope,cost,binding):
                    prior=binding._p['admit']
                    def admit(*args):
                        receipt=prior(*args);store.bind=lambda *a:None;return receipt
                    binding._p['admit']=admit
                self.factory_hook=drift
                with self.assertRaisesRegex(S.StoreBindingBlocked,'methods_changed'):
                    self.execute() if writing else self.store.read(self.workspace,'synthetic-token')
                self.assertEqual(self.auth_calls,[]);self.assertEqual(self.driver.connections,[])
                del self.store.bind

    def test_binding_admission_cannot_change_read_or_write_configuration_before_work(self):
        for writing in (False,True):
            with self.subTest(writing=writing):
                def drift(store,scope,cost,binding):
                    prior=binding._p['admit']
                    def admit(*args):
                        receipt=prior(*args);binding._cost['target_sql_capacity']+=1;return receipt
                    binding._p['admit']=admit
                self.factory_hook=drift
                with self.assertRaisesRegex(S.StoreBindingBlocked,'configuration_changed'):
                    self.execute() if writing else self.store.read(self.workspace,'synthetic-token')
                self.assertEqual(self.auth_calls,[]);self.assertEqual(self.driver.connections,[])

    def test_source_change_after_original_write_does_not_offer_terminal(self):
        self.source_after=True
        with self.assertRaisesRegex(S.StoreBindingBlocked,'sources'):self.execute()
        self.assertEqual(self.env.state['revision'],1);self.assertEqual(self.terminals,[])

    def test_outside_write_action_fault_expected_and_journey_are_blocked(self):
        for changes in ({'request':{'action':'revoke','data':{}}},{'fault':'after_head'},{'expected':True},
                        {'request_id':'not-a-uuid'},{'workspace':ident(1).upper().replace('710','XYZ')}):
            with self.assertRaises(S.StoreBindingBlocked):self.execute(**changes)
        self.store.journey=True
        with self.assertRaisesRegex(S.StoreBindingBlocked,'write_journey'):self.execute()
        self.assertEqual(self.auth_calls,[]);self.assertEqual(self.factories,[])


if __name__=='__main__':unittest.main()
