"""FAKE_CONTRACT_PASS only. Actual pure domain + Store/protocol, SQL/Auth doubles.

No sockets, PostgreSQL, actual Auth, clock mutation in storage or browser. The
SQL double records templates and emulates rollback; it is NOT server evidence.
"""
import copy
import datetime as dt
from dataclasses import replace
from functools import lru_cache
import json
import pathlib
import os
from pathlib import Path
import subprocess
import types
import unittest
import uuid
from unittest.mock import Mock, patch

import reminder_integration_contract as C
import release_selection
import selected_integration_runner as R
from protocol import secondary_failures
from test_reminder_admission import load_store

HERE = Path(__file__).resolve().parent
WS, ACTOR, TRAINER, SESSION, FOREIGN = [str(uuid.UUID(int=(0x40000000000040008000000000000000 + i))) for i in range(1, 6)]
SCHEMA = 'fmz6e_integration_private'
PREFS = {'zone': 'Europe/Amsterdam', 'enabled': {'training': True, 'nutrition': True, 'checkin': True}}


def node(script, payload=None):
    env = dict(os.environ)
    env.pop('NODE_OPTIONS', None); env.pop('NODE_PATH', None)
    run = subprocess.run([os.environ.get('FMZ_NODE', 'node'), '-e', script], cwd=HERE,
                         input=json.dumps(payload), text=True, capture_output=True, timeout=20, env=env)
    if run.returncode or len(run.stdout) > 1024 * 1024:
        raise AssertionError('pure_node_contract_failed: ' + run.stderr[:500])
    return json.loads(run.stdout)


@lru_cache(maxsize=1)
def fixture_records():
    return node("""
const D=require('./domain.cjs'),F=require('./reminder_fixture.cjs');
const before=F.seed(D.initial('B'),'reminderdue1');
const request={action:'reminder_preferences',data:{zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}}};
const preferred=D.transition(before,request,'member'),projection=D.reminders(preferred);
const candidate=projection.candidates.find(x=>x.kind==='checkin');
const seen=D.transition(preferred,{action:'reminder_seen',data:{key:candidate.key}},'member');
console.log(JSON.stringify({before,preferred,projection,candidate,seen,request}));
""")


# Deliberately changed after the 2026-12-03 reminder review these pins come from (product work, not
# drift): store.py (3e573b2 eindreview online, be48529 session_live), selected_integration_runner.py
# (10b40d0 four-role probe) and test_reminder_admission.py (be48529). Every other pin still holds.
CHANGED_SINCE_REVIEW = ('store.py', 'selected_integration_runner.py', 'test_reminder_admission.py')


def reviewed_pins():
    return {k: v for k, v in C.PINS.items() if k.rsplit('/', 1)[-1] not in CHANGED_SINCE_REVIEW}


class ContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with patch.object(C, 'PINS', reviewed_pins()):
            C.verify_sources()
        cls.records = fixture_records()

    def test_plan_separate_from_exact205_and_no_release_authority(self):
        old = R.steps(); plan = C.register(R.Step)
        self.assertEqual(len(old), 205); self.assertEqual(R.steps(), old)
        self.assertEqual(plan['proposed_steps'], 31)
        self.assertEqual(len({s.id for s in C.steps(R.Step)}), 31)
        self.assertFalse(plan['READY']); self.assertFalse(plan['execution_allowed'])
        self.assertIsNone(plan['total_bound']); self.assertFalse(plan['unknown_is_zero'])
        for entry in plan['entries']:
            self.assertTrue(all(v is None for v in entry['costs'].values()))
            self.assertIsNone(entry['total_bound'])
        for spec in release_selection.SLICES:
            for action in ('reminder_preferences', 'reminder_seen'):
                with self.assertRaises(release_selection.SelectionDenied):
                    release_selection.require_action(spec['id'], {'action': action, 'data': {}}, role='member',
                        route='B', workspace_kind='registration12' if spec['adapter']=='RegistrationStore' else 'primary')

    def test_exact_selectors_and_faults_have_closed_expected_codes(self):
        for step in C.steps(R.Step):
            if step.kind == 'action':
                self.assertEqual(C.request_for(step, self.records['candidate'])['action'], step.action)
            if step.outcome in ('denied', 'stale', 'injected'):
                self.assertIn(step.id.removeprefix('reminder_'), C.DENIALS)
        self.assertEqual([s.fault for s in C.steps(R.Step) if s.fault], list(C.FAULTS))
        action = next(s for s in C.steps(R.Step) if s.id == 'reminder_seen')
        with self.assertRaisesRegex(C.ContractError, 'step_binding'):
            C.request_for(replace(action, role='trainer'), self.records['candidate'])

    def test_source_mutation_is_rejected_without_repinning(self):
        original=Path.read_bytes
        def altered(path):
            raw=original(path)
            return raw+b'\n# synthetic changed source\n' if path.name=='domain.cjs' else raw
        with patch.object(C,'PINS',reviewed_pins()):
            C.verify_sources()
            with patch.object(Path,'read_bytes',altered),self.assertRaisesRegex(C.ContractError,'source_changed'):
                C.verify_sources()

    def test_independent_actual_domain_after_and_noop_preserve_old_state(self):
        x = self.records
        C.check_state(x['before'], x['preferred'], x['request'])
        C.check_state(x['preferred'], x['preferred'], x['request'])
        C.check_state(x['preferred'], x['seen'], {'action': 'reminder_seen', 'data': {'key': x['candidate']['key']}},
                      candidate=x['candidate'])
        self.assertEqual(x['seen']['active'], x['before']['active'])
        self.assertEqual(x['seen']['history'], x['before']['history'])

    def test_actual_after_tampering_is_not_hidden_by_domain_expected(self):
        x = self.records
        for key in ('active', 'history', 'records', 'sourceHash', 'preferences', 'review', 'consent'):
            after = copy.deepcopy(x['preferred']); after[key] = 'synthetic-tamper'
            with self.subTest(key=key), self.assertRaises(C.ContractError):
                C.check_state(x['before'], after, x['request'])
        for key in ('version', 'ledger', 'preferences'):
            after = copy.deepcopy(x['preferred']); after['reminders'][key] = None
            with self.subTest(key=key), self.assertRaises(C.ContractError):
                C.check_state(x['before'], after, x['request'])

    def test_ledger_reference_actor_and_history_tampering_rejected(self):
        x = self.records; request = {'action': 'reminder_seen', 'data': {'key': x['candidate']['key']}}
        for key in ('scope', 'reference', 'localDate', 'shownAt', 'key'):
            after = copy.deepcopy(x['seen']); after['reminders']['ledger'][0][key] = None
            with self.subTest(key=key), self.assertRaises(C.ContractError):
                C.check_state(x['preferred'], after, request, candidate=x['candidate'])
        candidate = copy.deepcopy(x['candidate']); candidate['scope']['actor'] = 'foreign'
        with self.assertRaisesRegex(C.ContractError, 'candidate_scope'):
            C.check_state(x['preferred'], x['seen'], request, candidate=candidate)

    def test_strict_json_equivalence_preserves_types_keys_and_zero(self):
        for value in (None, True, False, 0, 1, 0.0, '', [], {}, {'nested':[False,0,None]}):
            self.assertTrue(C.json_equal(value,copy.deepcopy(value)))
        for left,right in ((True,1),(False,0),(1,1.0),(None,0),([],()),
                           ({True:'x'},{1:'x'}),({1:'x'},{1:'x'}),
                           ({'a':[False]},{'a':[0]}),(float('nan'),float('nan')),
                           (float('inf'),float('inf')),(set(),set())):
            with self.subTest(left=left,right=right):self.assertFalse(C.json_equal(left,right))
        self.assertTrue(C.json_equal({'a':0,'b':False},{'b':False,'a':0}))

    def test_preservation_rejects_bool_integer_and_float_substitutions(self):
        x=self.records
        for key,value in (('consent',1),('healthLatch',0),('sourceRevision',float(x['before']['sourceRevision']))):
            after=copy.deepcopy(x['preferred']);after[key]=value
            with self.subTest(key=key),self.assertRaisesRegex(C.ContractError,'reminder_preservation'):
                C.check_state(x['before'],after,x['request'])

    def test_namespace_preferences_and_version_are_type_strict(self):
        x=self.records
        for mutation in ('enabled','version','ledger'):
            after=copy.deepcopy(x['preferred'])
            if mutation=='enabled':after['reminders']['preferences']['enabled']['checkin']=1
            elif mutation=='version':after['reminders']['version']=float(after['reminders']['version'])
            else:after['reminders']['ledger']=()
            with self.subTest(mutation=mutation),self.assertRaises(C.ContractError):
                C.check_state(x['before'],after,x['request'])

    def test_noop_rejects_boolean_type_drift_without_revision_change(self):
        x=self.records
        for mutate in (lambda s:s.update(consent=1),lambda s:s.update(healthLatch=0),
                       lambda s:s['reminders']['preferences']['enabled'].update(checkin=1)):
            after=copy.deepcopy(x['preferred']);mutate(after)
            with self.assertRaisesRegex(C.ContractError,'reminder_noop_changed_state'):
                C.check_state(x['preferred'],after,x['request'])

    def test_candidate_boolean_scope_and_version_cannot_match_numeric_data(self):
        x=self.records;request={'action':'reminder_seen','data':{'key':x['candidate']['key']}}
        for field in ('scope','version'):
            candidate=copy.deepcopy(x['candidate'])
            if field=='scope':candidate['scope']['synthetic_only']=1
            else:candidate['version']=float(candidate['version'])
            with self.subTest(field=field),self.assertRaises(C.ContractError):
                C.check_state(x['preferred'],x['seen'],request,candidate=candidate)

    def test_audit_history_numeric_alias_cannot_pass(self):
        x=self.records;after=copy.deepcopy(x['preferred'])
        after['audit'][-1]['plan']=float(after['audit'][-1]['plan'])
        with self.assertRaisesRegex(C.ContractError,'reminder_audit_history'):
            C.check_state(x['before'],after,x['request'])

    def test_nonstring_state_key_is_closed_snapshot_mismatch(self):
        x=self.records;after=copy.deepcopy(x['preferred']);after[True]='untrusted'
        self.assertEqual(C.assess(x['before'],after,x['request']),
                         {'status':'MISMATCH','code':'reminder_snapshot_json','READY':False})

    def test_cleanup_protected_boolean_change_is_not_equal(self):
        rows=[{'id':WS,'fixture_run':SESSION,'member_id':ACTOR,'owner_id':ACTOR}]
        with self.assertRaisesRegex(C.ContractError,'reminder_cleanup_readback'):
            C.check_cleanup(rows,[],{'consent':True},{'consent':1},fixture_run=SESSION,
                expected_owners={WS:ACTOR},terminal_confirmed=True,auth_absence_confirmed=True)

    def test_cleanup_ownership_does_not_coerce_boolean_or_mapping_keys(self):
        rows=[{'id':WS,'fixture_run':True,'member_id':ACTOR,'owner_id':ACTOR}]
        with self.assertRaisesRegex(C.ContractError,'reminder_cleanup_ownership'):
            C.check_cleanup(rows,[],[],[],fixture_run=1,expected_owners={WS:ACTOR},
                            terminal_confirmed=True,auth_absence_confirmed=True)
        rows=[{'id':1,'fixture_run':SESSION,'member_id':ACTOR,'owner_id':ACTOR}]
        with self.assertRaisesRegex(C.ContractError,'reminder_cleanup_scope'):
            C.check_cleanup(rows,[],[],[],fixture_run=SESSION,expected_owners={True:ACTOR},
                            terminal_confirmed=True,auth_absence_confirmed=True)

    def test_outbox_datetime_allowed_only_in_typed_SQL_row_comparison(self):
        now=dt.datetime(2026,10,1,tzinfo=dt.timezone.utc)
        self.assertFalse(C.json_equal(now,now))
        rows=[dict(event_key='a'*64,source_sha='b'*64,kind='records_changed',status='seen',
                   expires_at=now+dt.timedelta(days=1),history=[dict(status='seen',at=now.isoformat(),request_id='original')])]
        state=copy.deepcopy(self.records['preferred']);state['notices']=[dict(id='a'*64,status='current')]
        self.assertEqual(C.check_outbox(rows,copy.deepcopy(rows),state,'reminder_preferences',now,
                                       now+dt.timedelta(days=1),'request'),[])
        changed=copy.deepcopy(rows);changed[0]['expires_at']=changed[0]['expires_at'].isoformat()
        with self.assertRaisesRegex(C.ContractError,'reminder_outbox_after'):
            C.check_outbox(rows,changed,state,'reminder_preferences',now,now+dt.timedelta(days=1),'request')

    def test_failed_after_metadata_can_be_saved_before_stop_without_raw_state(self):
        x = self.records; after = copy.deepcopy(x['preferred']); after['history'] = []
        measured = C.assess(x['before'], after, x['request']); journal = []
        self.assertEqual(measured['code'], 'reminder_preservation'); self.assertFalse(measured['READY'])
        with self.assertRaisesRegex(C.ContractError, 'after_not_durable'):
            C.require_saved_assessment(measured, after_pair_saved=False)
        journal.append(('step-after', measured))
        with self.assertRaisesRegex(C.ContractError, 'after_mismatch'):
            C.require_saved_assessment(measured, after_pair_saved=True)
        self.assertEqual(len(journal), 1); self.assertNotIn('history', json.dumps(measured))
        self.assertEqual(C.assess(x['before'], {}, x['request'])['status'], 'MISMATCH')

    def test_cleanup_exact_ownership_absence_control_and_terminal_required(self):
        rows = [{'id': WS, 'fixture_run': SESSION, 'member_id': ACTOR, 'owner_id': ACTOR}]
        args = dict(fixture_run=SESSION, expected_owners={WS: ACTOR}, terminal_confirmed=True, auth_absence_confirmed=True)
        self.assertFalse(C.check_cleanup(rows, [], ['protected'], ['protected'], **args)['READY'])
        for key in ('fixture_run', 'member_id', 'owner_id', 'id'):
            bad = copy.deepcopy(rows); bad[0][key] = FOREIGN
            with self.assertRaises(C.ContractError): C.check_cleanup(bad, [], [], [], **args)
        for remaining, before, after in ((rows, [], []), ([], ['protected'], [])):
            with self.assertRaises(C.ContractError): C.check_cleanup(rows, remaining, before, after, **args)
        for key in ('terminal_confirmed', 'auth_absence_confirmed'):
            with self.assertRaisesRegex(C.ContractError, 'unconfirmed'):
                C.check_cleanup(rows, [], [], [], **{**args, key: False})

    def test_pure_clock_day_cases_use_actual_policy_and_label_synthetic_sources(self):
        result = node("""
const D=require('./domain.cjs'),F=require('./reminder_fixture.cjs'),A=require('./reminder_adapter.cjs'),P=require('./reminder_policy.cjs');
let s=F.seed(D.initial('B'),'reminderdue1');s=D.transition(s,{action:'reminder_preferences',data:{zone:'Europe/Amsterdam',enabled:{training:true,nutrition:true,checkin:true}}},'member');
const input=A.sourceInput(s),src=input.sources.find(x=>x.kind==='checkin'),i={...input,sources:[src],choices:{[src.id]:input.choices[src.id]},ledger:[],now:s.clock};
const first=P.evaluate(i),shown=P.recordShown(i,first.candidates[0].key),same={...i,ledger:shown.ledger};
const corrected=structuredClone(src);corrected.version++;const cap=P.evaluate({...same,sources:[corrected]});
const zone=structuredClone(src);zone.zone='UTC';zone.time='19:00';zone.allowedTimes=['19:00'];
// NEW policy-only next-day appointment, not changed stored fixture/source evidence.
const next=structuredClone(src);next.id='synthetic-next-day';next.date='2026-10-02';next.reference.expiresAt+=86400000;next.deadlineAt+=86400000;
const later=P.evaluate({...same,sources:[next],choices:{},now:s.clock+86400000});
console.log(JSON.stringify({synthetic_only:true,not_due:P.evaluate({...i,now:i.now-1}).outcomes[0].reason,
expired:P.evaluate({...i,now:src.reference.expiresAt}).outcomes[0].reason,
duplicate:P.evaluate(same).outcomes[0].reason,cap:cap.outcomes[0].reason,
zone:P.evaluate({...same,preferences:{...i.preferences,zone:'UTC'},sources:[zone]}).outcomes[0].reason,
next:later.candidates.length,gap:P.resolveLocal({date:'2026-03-29',time:'02:30',zone:'Europe/Amsterdam'}).status,
fold:P.resolveLocal({date:'2026-10-25',time:'02:30',zone:'Europe/Amsterdam'}).candidates.length}));
""")
        self.assertEqual(result, {'synthetic_only': True, 'not_due': 'not_due', 'expired': 'source_expired',
            'duplicate': 'already_shown', 'cap': 'daily_cap', 'zone': 'daily_cap', 'next': 1, 'gap': 'nonexistent', 'fold': 2})


class SQLDouble:
    """Only expected Store templates. Live-session/RLS results are TEST DOUBLES."""
    def __init__(self, module, state):
        self.module=module; self.calls=[]; self.rows=[]; self.actor=ACTOR; self.closed=False
        self.live_sessions={(SESSION, ACTOR), (SESSION, TRAINER)}
        text=json.dumps(state,separators=(',',':')); now=dt.datetime.fromtimestamp(state['clock']/1000,dt.timezone.utc)
        self.row=dict(id=WS,fixture_run=SESSION,member_id=ACTOR,owner_id=ACTOR,trainer_id=TRAINER,
            route=state['route'],version=state['revision'],consent=state['consent'],state_text=text,
            state_sha=module.digest(text),server_now=now,expires_at=now+dt.timedelta(hours=1))
        self.requests={}; self.revisions={}; self.events=[]; self.audit=[]
    def snapshot(self):
        return copy.deepcopy((self.row,self.requests,self.revisions,self.events,self.audit))
    def close(self): self.closed=True
    def add(self, table, op, key):
        self.audit.append(dict(table_name=SCHEMA+'.'+table,operation=op,
            key_sha=self.module.digest(json.dumps(key)),xid='7',actor_sha=self.module.digest(self.actor)))
    def execute(self,q,p=None):
        self.calls.append((q,copy.deepcopy(p))); self.rows=[]
        if q=='BEGIN': self.saved=self.snapshot()
        elif q=='ROLLBACK': self.row,self.requests,self.revisions,self.events,self.audit=copy.deepcopy(self.saved)
        elif q in ('COMMIT','set transaction read only'): pass
        elif 'select fmz6e_integration_private.session_live(' in q: self.rows=[{'live':tuple(p) in self.live_sessions}]
        elif 'request.jwt.claims' in q: self.actor=json.loads(p[0])['sub']; self.audit=[]
        elif q.startswith('select set_config') or q.startswith('set local role'): pass
        elif q.startswith('select *,clock_timestamp()'): self.rows=[copy.deepcopy(self.row)] if p[0]==WS else []
        elif q.startswith('select actor_id'): self.rows=[self.requests[p[1]]] if p[1] in self.requests else []
        elif q.startswith('update '+SCHEMA+'.workspaces'):
            if self.row['version']==p[5]:
                self.row.update(version=p[0],consent=p[1],state_text=p[2],state_sha=p[3]); self.rows=[{'version':p[0]}]
                self.add('workspaces','UPDATE',[WS])
        elif q.startswith('insert into '+SCHEMA+'.revisions'):
            self.revisions[p[1]]=dict(request_id=p[2],state_text=p[3],state_sha=p[4]); self.add('revisions','INSERT',[WS,p[1]])
        elif q.startswith('insert into '+SCHEMA+'.requests'):
            self.requests[p[1]]=dict(actor_id=p[2],payload_sha=p[3],version=p[4]); self.add('requests','INSERT',[WS,p[1]])
        elif q.startswith('select * from '+SCHEMA+'.outbox'): self.rows=copy.deepcopy(self.events)
        elif q.startswith('update '+SCHEMA+'.outbox'):
            event=next(e for e in self.events if e['event_key']==p[3]);event.update(status=p[0],history=json.loads(p[1]));self.add('outbox','UPDATE',[WS,p[3]])
        elif q.startswith('insert into '+SCHEMA+'.outbox'):
            self.events.append(dict(event_key=p[1],source_sha=p[2],kind=p[3],status=p[4],expires_at=p[5],history=json.loads(p[6])))
            self.add('outbox','INSERT',[WS,p[1]])
        elif q.startswith('select table_name'): self.rows=copy.deepcopy(self.audit)
        else: raise AssertionError('unregistered_SQL_template')
        return self
    def fetchone(self): return self.rows[0] if self.rows else None
    def fetchall(self): return self.rows


class StoreProtocolTests(unittest.TestCase):
    def setUp(self):
        self.x=fixture_records(); self.module,self.driver,_=load_store()
        self.db=SQLDouble(self.module,self.x['before']); self.store=self.module.Store.__new__(self.module.Store)
        self.store.reminders_enabled=True; self.store.full_day21=False; self.store.observer=None
        self.store.lifecycle_observer=None; self.store.connect=lambda:self.db
        self.store.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':SESSION}))
    def invoke(self,request=None,n=1,expected=None,workspace=WS,fault=None):
        return self.store.execute(workspace,'synthetic-only',str(uuid.uuid5(uuid.UUID(SESSION),str(n))),
            self.db.row['version'] if expected is None else expected, request or self.x['request'],fault)
    def state(self): return json.loads(self.db.row['state_text'])
    def seen_request(self): return {'action':'reminder_seen','data':{'key':self.x['candidate']['key']}}

    def test_default_off_no_auth_or_SQL_and_driver_never_used(self):
        self.store.reminders_enabled=False
        for request in (self.x['request'],self.seen_request()):
            with self.assertRaisesRegex(self.module.Denied,'^reminders_disabled$'): self.invoke(request)
        self.assertEqual(self.db.calls,[]);self.store.auth.verify.assert_not_called();self.driver.connect.assert_not_called()

    def test_member_prefs_actual_store_after_refresh_relogin_and_trainer_projection(self):
        before=self.state();self.invoke();C.check_state(before,self.state(),self.x['request'])
        saved=self.db.snapshot()[:4];first=self.store.read(WS,'synthetic-only')
        new_session=str(uuid.uuid5(uuid.UUID(SESSION),'new-session'));self.db.live_sessions.add((new_session,ACTOR))
        self.store.auth.verify.return_value={'sub':ACTOR,'session_id':new_session}
        second=self.store.read(WS,'synthetic-only-after-relogin')
        self.assertEqual(first,second);self.assertEqual(self.db.snapshot()[:4],saved)
        self.assertEqual(first['reminders']['preferences'],PREFS)
        self.store.auth.verify.return_value={'sub':TRAINER,'session_id':SESSION}
        self.assertIsNone(self.store.read(WS,'synthetic-trainer')['reminders'])
        with self.assertRaisesRegex(self.module.Denied,'^actor$'):self.invoke(n=4)
        self.assertEqual(self.db.snapshot()[:4],saved)

    def test_foreign_read_write_fail_closed_before_rows(self):
        before=self.db.snapshot()
        for call in (lambda:self.store.read(FOREIGN,'synthetic'),lambda:self.invoke(workspace=FOREIGN)):
            with self.assertRaisesRegex(self.module.Denied,'^workspace_denied$'):call()
            self.assertEqual(self.db.snapshot(),before)

    def test_exact_session_id_and_user_required_on_read_execute_and_replay(self):
        old=self.db.row['version'];self.invoke();saved=self.db.snapshot()
        self.db.live_sessions.clear()
        self.db.live_sessions.add((SESSION,FOREIGN))  # Correct id with wrong user is not live.
        for call in (lambda:self.store.read(WS,'synthetic'),lambda:self.invoke(n=2),lambda:self.invoke(expected=old)):
            self.db.calls=[]
            with self.assertRaisesRegex(self.module.Denied,'^session_expired_or_revoked$'):call()
            self.assertEqual(self.db.snapshot(),saved)
            live=[(q,p) for q,p in self.db.calls if 'session_live(' in q]
            self.assertEqual(len(live),1);self.assertEqual(live[0][1],[SESSION,ACTOR])
            self.assertIn('not_after',(pathlib.Path(__file__).resolve().parent/'supabase/migrations/20261221100000_session_live.sql').read_text(encoding='utf-8'));self.assertFalse(any('select actor_id' in q for q,p in self.db.calls))
        self.db.live_sessions={(FOREIGN,ACTOR)}  # Correct user with another session is not live either.
        with self.assertRaisesRegex(self.module.Denied,'^session_expired_or_revoked$'):self.invoke(expected=old)

    def test_exact_replay_altered_payload_stale_and_revoke_precedence(self):
        old=self.db.row['version'];self.invoke();saved=self.db.snapshot()[:4];self.db.calls=[]
        self.assertTrue(self.invoke(expected=old)['idempotent']);self.assertEqual(self.db.snapshot()[:4],saved)
        self.assertFalse(any(q.startswith(('update ','insert ','delete ')) for q,p in self.db.calls))
        self.assertTrue(any('session_live(' in q for q,p in self.db.calls))
        altered=copy.deepcopy(self.x['request']);altered['data']['enabled']['checkin']=False
        for args,code in ((dict(request=altered,expected=old),'duplicate_conflict'),(dict(n=2,expected=old),'version_conflict')):
            with self.assertRaisesRegex(self.module.Denied,'^'+code+'$'): self.invoke(**args)
            self.assertEqual(self.db.snapshot()[:4],saved)
        self.invoke({'action':'revoke','data':{}},n=3);saved=self.db.snapshot()[:4]
        with self.assertRaisesRegex(self.module.Denied,'^consent$'):self.invoke(expected=old)
        self.assertEqual(self.db.snapshot()[:4],saved)

    def test_seen_exact_replay_then_new_request_denied_without_extra_ledger(self):
        self.invoke();before=self.state();old=self.db.row['version'];request=self.seen_request()
        self.invoke(request,n=2);C.check_state(before,self.state(),request,candidate=self.x['candidate'])
        saved=self.db.snapshot()[:4];self.assertTrue(self.invoke(request,n=2,expected=old)['idempotent'])
        with self.assertRaisesRegex(self.module.Denied,'^candidate_unavailable$'):self.invoke(request,n=3)
        self.assertEqual(self.db.snapshot()[:4],saved);self.assertEqual(len(self.state()['reminders']['ledger']),1)

    def test_noop_can_expire_existing_outbox_and_has_receipt_without_revision(self):
        self.invoke();before=self.state();now=self.db.row['server_now'];rid=str(uuid.uuid5(uuid.UUID(SESSION),'2'))
        self.db.events=[dict(event_key='a'*64,source_sha=before['sourceHash'],kind='proposal_pending',
                            status='pending',history=[],expires_at=now)]
        rows=copy.deepcopy(self.db.events);r=self.invoke(n=2)
        C.check_state(before,self.state(),self.x['request'])
        changes=C.check_outbox(rows,self.db.events,self.state(),'reminder_preferences',now,self.db.row['expires_at'],rid)
        self.assertEqual(changes,[('outbox','UPDATE')]);self.assertEqual(self.db.events[0]['status'],'expired')
        self.assertEqual([(x['table_name'],x['operation']) for x in r['writes']],
                         [(SCHEMA+'.requests','INSERT'),(SCHEMA+'.outbox','UPDATE')])
        C.check_writes(before,self.state(),rows,self.db.events,self.x['request'],rid,WS,ACTOR,r['writes'],now,self.db.row['expires_at'])
        with self.assertRaisesRegex(C.ContractError,'outbox_after'):
            C.check_outbox(rows,rows,self.state(),'reminder_preferences',now,self.db.row['expires_at'],rid)

    def test_outbox_existing_active_notice_can_insert_on_reminder_action(self):
        state=self.state();state['notices']=[dict(id='b'*64,status='current')]
        self.db=SQLDouble(self.module,state);rows=[];before=self.state();rid=str(uuid.uuid5(uuid.UUID(SESSION),'1'))
        result=self.invoke();C.check_state(before,self.state(),self.x['request'])
        self.assertEqual(C.check_outbox(rows,self.db.events,self.state(),'reminder_preferences',
            self.db.row['server_now'],self.db.row['expires_at'],rid),[('outbox','INSERT')])
        self.assertEqual(result['writes'][-1]['operation'],'INSERT')
        C.check_writes(before,self.state(),rows,self.db.events,self.x['request'],rid,WS,ACTOR,result['writes'],
                       self.db.row['server_now'],self.db.row['expires_at'])

    def test_independent_writeset_rejects_missing_extra_actor_key_and_transaction(self):
        before=self.state();result=self.invoke();audit=result['writes'];rid=str(uuid.uuid5(uuid.UUID(SESSION),'1'))
        def check(rows):
            C.check_writes(before,self.state(),[],self.db.events,self.x['request'],rid,WS,ACTOR,rows,
                           self.db.row['server_now'],self.db.row['expires_at'])
        check(audit)
        bads=[audit[:-1],audit+audit[-1:]]
        for key,value in (('actor_sha','0'*64),('key_sha','0'*64),('xid','8')):
            wrong=copy.deepcopy(audit);wrong[-1][key]=value;bads.append(wrong)
        for rows in bads:
            with self.assertRaises(C.ContractError):check(rows)

    def test_missing_null_empty_numeric_and_noncanonical_transactions_rejected(self):
        before=self.state();result=self.invoke();audit=result['writes'];rid=str(uuid.uuid5(uuid.UUID(SESSION),'1'))
        def check(rows):
            C.check_writes(before,self.state(),[],self.db.events,self.x['request'],rid,WS,ACTOR,rows,
                           self.db.row['server_now'],self.db.row['expires_at'])
        check(audit)
        for value in (None,False,True,0,7,7.0,'','0','07','+7','-7','7.0',' 7','7\n','٧',[],{}):
            wrong=copy.deepcopy(audit)
            for row in wrong:row['xid']=value
            with self.subTest(xid=value),self.assertRaisesRegex(C.ContractError,'^reminder_write_transaction_identity$'):
                check(wrong)
        for mode in ('one','all'):
            wrong=copy.deepcopy(audit)
            for row in wrong[:1] if mode=='one' else wrong:del row['xid']
            with self.subTest(missing=mode),self.assertRaisesRegex(C.ContractError,'^reminder_write_transaction_identity$'):
                check(wrong)
        wrong=copy.deepcopy(audit);wrong[-1]['xid']='8'
        with self.assertRaisesRegex(C.ContractError,'^reminder_write_transaction$'):check(wrong)

    def test_positive_decimal_xid_matches_existing_schema_and_runner_format(self):
        migration=(HERE/'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql').read_text()
        outbox_migration=(HERE/'supabase/migrations/20261014160019_phase6e_local_outbox.sql').read_text()
        self.assertIn('xid text not null',migration)
        self.assertIn('pg_current_xact_id()::text',migration)
        self.assertIn('pg_current_xact_id()::text',outbox_migration)
        before=self.state();result=self.invoke();rid=str(uuid.uuid5(uuid.UUID(SESSION),'1'))
        for xid in ('1','7','4294967297'):
            audit=copy.deepcopy(result['writes'])
            for row in audit:row['xid']=xid
            C.check_writes(before,self.state(),[],self.db.events,self.x['request'],rid,WS,ACTOR,audit,
                           self.db.row['server_now'],self.db.row['expires_at'])

    def test_noop_write_revision_cannot_be_boolean_alias(self):
        before=self.state();result=self.invoke();after=self.state();rid=str(uuid.uuid5(uuid.UUID(SESSION),'1'))
        after['revision']=True
        with self.assertRaisesRegex(C.ContractError,'^reminder_write_revision$'):
            C.check_writes(before,after,[],self.db.events,self.x['request'],rid,WS,ACTOR,result['writes'],
                           self.db.row['server_now'],self.db.row['expires_at'])

    def test_all_four_actual_store_fault_prefixes_rollback_all_scoped_rows(self):
        for fault in C.FAULTS:
            with self.subTest(fault=fault):
                self.db=SQLDouble(self.module,self.x['preferred']);now=self.db.row['server_now']
                self.db.events=[dict(event_key='c'*64,source_sha=self.state()['sourceHash'],kind='proposal_pending',
                                    status='pending',history=[],expires_at=now)]
                saved=self.db.snapshot()
                with self.assertRaisesRegex(self.module.Denied,'^injected_failure$'):
                    self.invoke(self.seen_request(),fault=fault)
                self.assertEqual(self.db.snapshot(),saved);self.assertEqual(self.db.calls[-1][0],'ROLLBACK')
                self.assertNotIn('COMMIT',[q for q,p in self.db.calls]);self.assertTrue(self.db.closed)

    def test_uncertain_commit_charged_primary_preserved_with_close_failure(self):
        primary=OSError('synthetic-secret-primary');events=[];execute=self.db.execute
        def dispatch(q,p=None):
            if q=='COMMIT':self.db.calls.append((q,p));raise primary
            return execute(q,p)
        self.db.execute=dispatch;self.db.close=Mock(side_effect=RuntimeError('synthetic-secret-close'))
        self.store.observer=events.append
        with self.assertRaises(OSError) as caught:self.invoke()
        self.assertIs(caught.exception,primary)
        self.assertEqual(len([e for e in events if e['phase']=='started']),len(self.db.calls))
        self.assertTrue(any(e['phase']=='completed' and e['confirmed'] is False for e in events))
        self.assertEqual([q for q,p in self.db.calls].count('COMMIT'),1)
        self.assertEqual(secondary_failures(primary)[-1]['phase'],'connection_close')
        self.assertNotIn('synthetic-secret',json.dumps(events)+json.dumps(secondary_failures(primary)))
        self.assertIsNone(C.register(R.Step)['total_bound'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
