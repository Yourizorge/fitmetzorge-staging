"""Pure default-off/selection regression. No DB/Auth/network/browser execution.

Actual Store source is loaded under a private test name with driver doubles;
Node runs only the actual pure domain/worker modules. No global store cache edit.
"""
import contextlib
import datetime
import inspect
import json
import os
from pathlib import Path
import subprocess
import sys
import types
import unittest
from unittest.mock import Mock,patch

import release_selection

HERE=Path(__file__).resolve().parent
WS='30000000-0000-4000-8000-000000000001'
ACTOR='30000000-0000-4000-8000-000000000002'
TRAINER='30000000-0000-4000-8000-000000000003'
SESSION='30000000-0000-4000-8000-000000000004'
REQUEST='30000000-0000-4000-8000-000000000005'

def load_store():
    driver=types.ModuleType('psycopg')
    driver.connect=Mock(side_effect=AssertionError('actual_connect_forbidden'))
    rows=types.ModuleType('psycopg.rows');rows.dict_row=object()
    info=types.ModuleType('psycopg.conninfo')
    info.conninfo_to_dict=Mock(return_value={'host':'127.0.0.1','hostaddr':'127.0.0.1',
        'sslmode':'verify-full','sslrootcert':'synthetic-ca'})
    module=types.ModuleType('_reminder_admission_store');module.__file__=str(HERE/'store.py')
    with patch.dict(sys.modules,{'psycopg':driver,'psycopg.rows':rows,'psycopg.conninfo':info}):
        exec(compile((HERE/'store.py').read_bytes(),str(HERE/'store.py'),'exec'),module.__dict__)
    return module,driver,info

class StoreAdmission(unittest.TestCase):
    def setUp(self):
        self.module,self.driver,self.info=load_store()
        self.auth=types.SimpleNamespace(verify=Mock(return_value={'sub':ACTOR,'session_id':SESSION}))
        self.env=patch.dict(os.environ,{'PGHOSTADDR':'127.0.0.1'});self.env.start();self.addCleanup(self.env.stop)
        self.ca=patch.object(Path,'is_file',return_value=True);self.ca.start();self.addCleanup(self.ca.stop)
    def construct(self,**kw):return self.module.Store('synthetic-only',self.auth,enabled=True,**kw)
    def test_keyword_only_strict_default_false(self):
        option=inspect.signature(self.module.Store).parameters['reminders_enabled']
        self.assertIs(option.default,False);self.assertEqual(option.kind,inspect.Parameter.KEYWORD_ONLY)
        self.assertIs(self.construct().reminders_enabled,False)
        self.assertIs(self.construct(reminders_enabled=False).reminders_enabled,False)
        self.assertIs(self.construct(reminders_enabled=True).reminders_enabled,True)
        self.driver.connect.assert_not_called();self.auth.verify.assert_not_called()
    def test_nonboolean_configuration_denied_before_dsn_auth_db(self):
        for value in (None,0,1,'true','false',[],{},object()):
            self.info.conninfo_to_dict.reset_mock()
            with self.subTest(value=type(value).__name__),self.assertRaisesRegex(self.module.Denied,'^reminder_configuration$'):
                self.construct(reminders_enabled=value)
            self.info.conninfo_to_dict.assert_not_called()
            self.auth.verify.assert_not_called();self.driver.connect.assert_not_called()
    def test_global_enabled_guard_still_precedes_all_configuration(self):
        with self.assertRaisesRegex(self.module.Denied,'^feature_disabled$'):
            self.module.Store('synthetic-only',self.auth,reminders_enabled=True)
        self.info.conninfo_to_dict.assert_not_called();self.auth.verify.assert_not_called();self.driver.connect.assert_not_called()
    def test_default_off_both_actions_before_auth_identifier_db_domain(self):
        store=self.construct()
        with patch.object(self.module,'transaction',side_effect=AssertionError('transaction_forbidden')) as tx,\
             patch.object(self.module,'domain',side_effect=AssertionError('domain_forbidden')) as domain:
            for action in ('reminder_preferences','reminder_seen'):
                with self.subTest(action=action),self.assertRaisesRegex(self.module.Denied,'^reminders_disabled$'):
                    store.execute('invalid-before-identifier','synthetic-token','invalid',-1,{'action':action,'data':{}})
            tx.assert_not_called();domain.assert_not_called()
        self.auth.verify.assert_not_called();self.driver.connect.assert_not_called()
    def test_explicit_opt_in_does_not_bypass_auth_or_db_guards(self):
        store=self.construct(reminders_enabled=True);primary=self.module.Denied('synthetic_auth_denial')
        self.auth.verify.side_effect=primary
        for action in ('reminder_preferences','reminder_seen'):
            with self.subTest(action=action),self.assertRaises(self.module.Denied) as caught:
                store.execute(WS,'synthetic-token',REQUEST,0,{'action':action,'data':{}})
            self.assertIs(caught.exception,primary)
        self.assertEqual(self.auth.verify.call_count,2);self.driver.connect.assert_not_called()
    def test_full_day21_remains_disabled_even_with_reminders_enabled(self):
        store=self.construct(reminders_enabled=True)
        for action in ('record','finish_workout','finish_day'):
            with self.assertRaisesRegex(self.module.Denied,'^full_day21_disabled$'):
                store.execute(WS,'synthetic-token',REQUEST,0,{'action':action,'data':{}})
        self.auth.verify.assert_not_called();self.driver.connect.assert_not_called()
    def read_fake(self,enabled,role='member'):
        module=self.module;store=self.construct(**({} if enabled is None else {'reminders_enabled':enabled}))
        state={'revision':0,'route':'B','active':{'version':1,'training':{}},'review':None,'status':'active','accessSource':None}
        text=json.dumps(state)
        row={'state_text':text,'state_sha':module.digest(text),'member_id':ACTOR,'trainer_id':TRAINER,
             'version':0,'route':'B','server_now':datetime.datetime(2026,12,3,tzinfo=datetime.timezone.utc)}
        self.auth.verify.return_value={'sub':ACTOR if role=='member' else TRAINER,'session_id':SESSION}
        statements=[]
        class Cursor:
            def __init__(self,value):self.value=value
            def fetchone(self):return self.value
            def fetchall(self):return []
        class Database:
            def execute(self,sql,parameters=None):
                statements.append(sql)
                if 'select fmz6e_integration_private.session_live(' in sql:return Cursor({'live':True})
                if '.workspaces where' in sql:return Cursor(row)
                return Cursor(None)
        @contextlib.contextmanager
        def transaction(connect,observer,operation,**kw):
            self.assertEqual(operation,'read');yield Database()
        def value(op,**kw):return {'synthetic_op':op}
        with patch.object(module,'transaction',transaction),patch.object(module,'domain',side_effect=value) as domain,\
             patch.object(module.planning,'from_state',return_value={'synthetic':True}):
            result=store.read(WS,'synthetic-token')
        self.driver.connect.assert_not_called()
        return result,[call.args[0] for call in domain.call_args_list],statements
    def test_default_off_read_has_no_reminder_worker_and_no_state_write(self):
        result,operations,statements=self.read_fake(None)
        self.assertIsNone(result['reminders']);self.assertEqual(operations,['view','access'])
        self.assertFalse(any(q.lower().startswith(('insert','update','delete')) for q in statements))
    def test_explicit_false_matches_default_and_true_adds_only_projection(self):
        default,default_ops,default_sql=self.read_fake(None)
        disabled,disabled_ops,disabled_sql=self.read_fake(False)
        enabled,enabled_ops,enabled_sql=self.read_fake(True)
        self.assertEqual(default,disabled);self.assertEqual(default_ops,disabled_ops)
        self.assertEqual(default_sql,disabled_sql);self.assertEqual(default_sql,enabled_sql)
        self.assertEqual(enabled_ops,['view','access','reminders'])
        self.assertEqual(enabled['reminders'],{'synthetic_op':'reminders'})
    def test_trainer_read_never_projects_reminders_even_opt_in(self):
        result,operations,statements=self.read_fake(True,'trainer')
        self.assertIsNone(result['reminders']);self.assertEqual(operations,[])
    def test_selected_policies_still_deny_both_new_actions(self):
        for spec in release_selection.SLICES:
            for action in ('reminder_preferences','reminder_seen'):
                kind='registration12' if spec['id'] in ('registration12','workout12') else 'primary'
                for role in spec['actions']:
                    with self.subTest(slice=spec['id'],action=action,role=role),self.assertRaises(release_selection.SelectionDenied):
                        release_selection.require_action(spec['id'],{'action':action,'data':{}},role=role,
                            route='A' if role=='trainer' else 'B',workspace_kind=kind)

class LazyModules(unittest.TestCase):
    def node(self,script):
        env=dict(os.environ);env.pop('NODE_OPTIONS',None);env.pop('NODE_PATH',None)
        result=subprocess.run([os.environ.get('FMZ_NODE','node'),'-e',script],cwd=HERE,
            input='',text=True,capture_output=True,timeout=15,env=env)
        self.assertEqual(result.returncode,0,result.stderr[:2000]);return json.loads(result.stdout)
    def test_real_domain_existing_actions_do_not_load_reminder_modules(self):
        result=self.node(r"""
const Module=require('node:module'),assert=require('node:assert/strict');
const old=Module._load,loads=[];Module._load=function(name,...args){if(/reminder_(adapter|policy)\.cjs$/.test(name))loads.push(name);return old.call(this,name,...args)};
const D=require('./domain.cjs');for(const route of ['A','B']){const s=D.initial(route);D.view(s);const next=D.transition(s,{action:'preferences',data:s.preferences},'member');assert.deepEqual(next,s)}
assert.equal(loads.length,0);const s=D.initial('B'),before=structuredClone(s),view=D.reminders(s);
assert.deepEqual(s,before);assert.equal(view.preferences.zone,null);assert.deepEqual(view.preferences.enabled,{training:false,nutrition:false,checkin:false});
assert.equal(loads.filter(x=>x.endsWith('reminder_adapter.cjs')).length,1);assert.equal(loads.filter(x=>x.endsWith('reminder_policy.cjs')).length,1);
Module._load=old;console.log(JSON.stringify({existing_lazy:true,explicit_projection_loaded:true,mutation:false}));
""")
        self.assertEqual(result,{'existing_lazy':True,'explicit_projection_loaded':True,'mutation':False})
    def test_actual_worker_initial_path_no_reminder_load(self):
        result=self.node(r"""
const Module=require('node:module'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const old=Module._load,loads=[];Module._load=function(name,...args){if(/reminder_(adapter|policy)\.cjs$/.test(name))loads.push(name);return old.call(this,name,...args)};
const listeners={},outputs=[];const fakeProcess={stdin:{setEncoding(){},on(n,f){listeners[n]=f}},stdout:{write(s){outputs.push(s)}},exit(){throw Error('unexpected_exit')}};
vm.runInNewContext(fs.readFileSync('worker.cjs','utf8'),{require,process:fakeProcess,Buffer,JSON,console},{filename:'worker.cjs'});
listeners.data(JSON.stringify({op:'initial',route:'B'}));listeners.end();assert.equal(JSON.parse(outputs.join('')).ok,true);assert.equal(loads.length,0);
Module._load=old;console.log(JSON.stringify({worker_initial_lazy:true}));
""")
        self.assertEqual(result,{'worker_initial_lazy':True})

if __name__=='__main__':unittest.main()
