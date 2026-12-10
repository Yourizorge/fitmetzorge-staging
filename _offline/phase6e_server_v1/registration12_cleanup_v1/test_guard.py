"""Actual Bootstrap code with strictly synthetic transport/PG doubles."""
import copy
import hashlib
from pathlib import Path
import socket
import subprocess
import sys
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
sys.path.insert(0,str(Path(__file__).resolve().parent))
import guard as G
from test_selected_auth_bootstrap import World,BINDING,NOW
import selected_auth_bootstrap as B

class Tests(unittest.TestCase):
    def setUp(self):
        self.socket=patch.object(socket,'socket',side_effect=AssertionError('network_forbidden'))
        self.process=patch.object(subprocess,'Popen',side_effect=AssertionError('process_forbidden'))
        self.socket.start();self.process.start()
        self.addCleanup(self.socket.stop);self.addCleanup(self.process.stop)
        self.w=World();self.checks=[];self.originals={};self.change=lambda s,v:None
        self.dependencies=False;self.original_valid=True
        self.before=hashlib.sha256(Path(B.__file__).read_bytes()).hexdigest()
    def provide(self,scope):
        self.checks.append(copy.deepcopy(scope))
        value={'scope_sha256':B.sha(scope),'reference':'d'*64,'producers_stopped':True,
               'dependencies_absent':not self.dependencies,'before_after_complete':True,
               'writeset_verified':True,'expires_at':NOW+100}
        self.change(scope,value)
        self.originals[B.sha(scope)]=copy.deepcopy(value)
        return value
    def verify(self,scope,value):
        return self.original_valid and value==self.originals[B.sha(scope)]
    def make(self):
        return G.GuardedBootstrap(BINDING,cleanup_guard=self.provide,verify_guard=self.verify,
            guard_sources=G.source_hashes(),transport=self.w.transport,evidence=self.w.evidence,
            meter=self.w,save=self.w.save,authorize=self.w.authorize,
            service_token='SYNTHETIC',accounts=self.w.accounts,clock=lambda:NOW)
    def tearDown(self):
        self.assertEqual(self.before,hashlib.sha256(Path(B.__file__).read_bytes()).hexdigest())
    def test_normal_unexported_checks_before_each_exact_role(self):
        p=self.make()
        with p.managed(): self.assertFalse(p._exported_context)
        self.assertEqual([(x['phase'],x['role']) for x in self.checks],
                         [('close',None)]+[('role',r) for r in B.ROLES])
        self.assertFalse(self.w.users or self.w.sessions)
        self.assertTrue(all(x['confirmed'] for x in p.guard_diagnostics()['checks']))
        self.assertIsNone(p._service)
        self.assertTrue(all(o['account']['password'] is None for o in p._owners.values()))
    def test_pre_context_consumer_error_retains_dependencies_no_auth_cleanup(self):
        p=self.make();error=RuntimeError('synthetic primary')
        with self.assertRaises(RuntimeError) as caught:
            with p.managed():
                self.dependencies=True
                raise error
        self.assertIs(caught.exception,error)
        self.assertFalse(p._exported_context)
        self.assertEqual(len(self.w.calls),12)
        self.assertEqual(len(self.w.users),4)
        self.assertTrue(p.guard_diagnostics()['guard_blocked'])
        self.assertIsNone(p._service)
    def test_pre_start_error_close_is_guarded(self):
        error=TimeoutError('synthetic');self.w.fail['b.login']=error;self.dependencies=True
        p=self.make()
        with self.assertRaises(TimeoutError) as caught:p.start()
        self.assertIs(caught.exception,error)
        self.assertTrue(p.diagnostics()['closed'])
        self.assertEqual(len(self.checks),1)
        self.assertFalse(any(x[0].endswith(('.delete','.revoke')) for x in self.w.calls))
    def test_each_start_failure_preserves_original_and_does_not_skip_guard(self):
        for role in B.ROLES:
            for stage in B.START:
                with self.subTest(role=role,stage=stage):
                    self.w=World();self.checks=[];self.originals={};self.dependencies=True
                    error=RuntimeError('synthetic');self.w.fail[role+'.'+stage]=error
                    p=self.make()
                    with self.assertRaises(RuntimeError) as caught:p.start()
                    self.assertIs(caught.exception,error)
                    self.assertEqual(len(self.checks),1)
                    self.assertFalse(any(x[0].endswith(('.delete','.revoke')) for x in self.w.calls))
    def test_guard_after_proved_dependency_cleanup_allows_primary_preserved(self):
        error=RuntimeError('synthetic consumer');p=self.make()
        with self.assertRaises(RuntimeError) as caught:
            with p.managed():raise error
        self.assertIs(caught.exception,error)
        self.assertFalse(self.w.users or self.w.sessions)
        self.assertEqual(len(self.checks),5)
    def test_all_required_conditions_fail_closed(self):
        for field in ('producers_stopped','dependencies_absent','before_after_complete','writeset_verified'):
            for value in (False,None,1):
                with self.subTest(field=field,value=value):
                    self.w=World();self.checks=[];self.originals={}
                    self.change=lambda s,v,f=field,z=value:v.update({f:z})
                    p=self.make().start()
                    with self.assertRaises(B.BootstrapBlocked):p.close()
                    self.assertEqual(len(self.w.calls),12)
    def test_wrong_binding_expiry_original_and_shape_are_rejected(self):
        changes=[lambda s,v:v.update(scope_sha256='0'*64),
                 lambda s,v:v.update(expires_at=NOW),
                 lambda s,v:v.update(expires_at=True),
                 lambda s,v:v.update(reference='x'),
                 lambda s,v:v.update(extra='not allowed')]
        for change in changes:
            self.w=World();self.checks=[];self.originals={};self.change=change
            p=self.make().start()
            with self.assertRaises(B.BootstrapBlocked):p.close()
            self.assertEqual(len(self.w.calls),12)
    def test_original_verifier_false_blocks(self):
        self.original_valid=False;p=self.make().start()
        with self.assertRaisesRegex(B.BootstrapBlocked,'original'):p.close()
        self.assertEqual(len(self.w.calls),12)
    def test_later_role_revocation_stops_remaining_roles(self):
        self.change=lambda s,v:v.update(dependencies_absent=False) if s['role']=='b' else None
        p=self.make().start()
        with self.assertRaises(B.BootstrapBlocked):p.close()
        deleted=[x[0] for x in self.w.calls if x[0].endswith('.delete')]
        self.assertEqual(deleted,['a.delete'])
        self.assertEqual(len(self.w.users),3)
    def test_exported_context_also_requires_original_quiesce(self):
        p=self.make().start();p._exported_context=True
        with self.assertRaisesRegex(B.BootstrapBlocked,'application_not_quiescent'):
            p.close(quiesce=lambda binding:False)
        self.assertEqual(len(self.w.calls),12)
    def test_provider_error_and_secondary_error_do_not_replace_primary(self):
        p=self.make().start();primary=RuntimeError('primary')
        def bad(scope):raise OSError('synthetic secondary')
        p._guard_provider=bad
        p.close(primary=primary)
        self.assertIs(p._primary,primary)
        self.assertEqual(len(self.w.calls),12)
        self.assertIsNone(p._service)
    def test_close_reentry_does_not_repeat_guard_or_auth(self):
        p=self.make().start();p.close();before=(len(self.checks),len(self.w.calls))
        p.close()
        self.assertEqual(before,(len(self.checks),len(self.w.calls)))
    def test_source_drift_blocks_before_provider(self):
        p=self.make().start()
        with patch.object(G,'source_hashes',return_value={}):
            with self.assertRaisesRegex(B.BootstrapBlocked,'sources'):p.close()
        self.assertEqual(self.checks,[])
        self.assertEqual(len(self.w.calls),12)
    def test_scope_and_diagnostics_do_not_export_credentials(self):
        p=self.make().start();p.close()
        raw=str(self.checks)+str(p.guard_diagnostics())
        for role in B.ROLES:
            self.assertNotIn(self.w.accounts[role]['password'],raw)
            self.assertNotIn(self.w.accounts[role]['email'],raw)
        self.assertNotIn('SYNTHETIC_SERVICE',raw)

if __name__=='__main__':unittest.main()

