"""Original protocol and Store.connect against explicit driver doubles only."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import sys
from types import ModuleType,SimpleNamespace
import unittest
from unittest.mock import patch
import native_session as N

class NativeTests(unittest.TestCase):
    def setUp(self):
        self.row=dict(version=170006,pid=12345,system_identifier='123',postmaster_start_us='456',
            database_matches=True,role_matches=True,ssl=True,session_live=True)
        self.calls=[];self.fail=None;self.close_fail=False;self.closed=False;self.args=None
        self.value=dict(auth_scope_sha256='f'*64,password='a'*48,ca=str(Path(__file__)),actor='71000000-0000-4000-8000-000000000001',session='71000000-0000-4000-8000-000000000002')
        owner=self
        class Conn:
            def execute(_,q,params=None):
                owner.calls.append((q,params))
                if owner.fail==q:raise TimeoutError('PRIVATE_SECRET_SENTINEL')
                return SimpleNamespace(fetchone=lambda: {'transaction_read_only':'on'} if q=='SHOW transaction_read_only' else copy.deepcopy(owner.row))
            def close(_):
                owner.closed=True
                if owner.close_fail:raise OSError('PRIVATE_SECRET_SENTINEL')
        def connect(*args,**kw):self.args=kw;return Conn()
        pg=ModuleType('psycopg');pg.connect=connect
        rows=ModuleType('psycopg.rows');rows.dict_row=object()
        info=ModuleType('psycopg.conninfo');info.conninfo_to_dict=lambda s:json.loads(s);info.make_conninfo=lambda **k:json.dumps(k)
        self.modules={'psycopg':pg,'psycopg.rows':rows,'psycopg.conninfo':info}
        self.patches=[patch.dict(sys.modules,self.modules),patch.dict(os.environ,{},clear=True)]
        for p in self.patches:p.start();self.addCleanup(p.stop)
        sys.path.insert(0,str(N.APP));self.addCleanup(lambda:sys.path.remove(str(N.APP)))
        spec=importlib.util.spec_from_file_location('original_probe_store',N.APP/'store.py')
        self.store=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.store)
        import protocol
        self.load=lambda:(self.store.Store,self.store.LocalAuth,protocol.transaction,info.make_conninfo)
    def runprobe(self):return N.run(self.value,load=self.load)
    def test_exact_original_connect_protocol_and_session_query(self):
        r=self.runprobe();self.assertEqual(r['status'],'OBSERVATIONS_ONLY',r)
        self.assertEqual(self.args['connect_timeout'],5);self.assertIsNone(self.args['prepare_threshold'])
        self.assertEqual(self.args['options'],'-c statement_timeout=5000 -c lock_timeout=1000')
        self.assertEqual(self.calls[3],(N.QUERY,[self.value['session'],self.value['actor']]))
        self.assertTrue(self.closed);self.assertEqual(len(self.calls),5)
    def test_each_sql_fault_preserves_phase_and_attempts_rollback_close(self):
        for q in ['BEGIN','set transaction read only','SHOW transaction_read_only',N.QUERY,'COMMIT']:
            with self.subTest(q=q):
                self.fail=q;self.calls=[];self.closed=False;r=self.runprobe()
                self.assertEqual(r['status'],'INCOMPLETE');self.assertEqual(r['error'],'timeout')
                self.assertTrue(r['rollback_attempted']);self.assertTrue(self.closed)
                self.assertNotIn('PRIVATE_SECRET_SENTINEL',json.dumps(r))
    def test_failed_close_does_not_replace_primary_timeout(self):
        self.fail=N.QUERY;self.close_fail=True;r=self.runprobe()
        self.assertEqual(r['error'],'timeout');self.assertFalse(r['close_confirmed'])
    def test_false_session_ssl_role_or_database_rolls_back(self):
        for key in ('session_live','ssl','role_matches','database_matches'):
            with self.subTest(key=key):
                self.row[key]=False;r=self.runprobe();self.row[key]=True
                self.assertEqual(r['status'],'INCOMPLETE');self.assertTrue(r['rollback_attempted'])
    def test_bad_version_and_unknown_identity_field_not_exported(self):
        for key,value in [('version',160000),('secret','PRIVATE_SECRET_SENTINEL')]:
            old=copy.deepcopy(self.row);self.row[key]=value;r=self.runprobe();self.row=old
            self.assertEqual(r['status'],'INCOMPLETE');self.assertIsNone(r['identity'])
            self.assertNotIn('PRIVATE_SECRET_SENTINEL',json.dumps(r))
    def test_bad_input_and_pg_environment_never_connect(self):
        for key,value in [('actor','not-uuid'),('session','not-uuid'),('password','secret'),('ca','missing')]:
            old=copy.deepcopy(self.value);self.value[key]=value;r=self.runprobe();self.value=old
            self.assertEqual(r['status'],'INCOMPLETE');self.assertIsNone(self.args)
        with patch.dict(os.environ,PGSERVICE='unexpected'):
            self.assertEqual(self.runprobe()['status'],'INCOMPLETE');self.assertIsNone(self.args)
    def test_closed_schema_rejects_promoted_or_extra_evidence(self):
        r=self.runprobe()
        for key,value in [('sql_started',6),('close_confirmed',False),('phase','connect'),('token','secret')]:
            changed=copy.deepcopy(r);changed[key]=value
            with self.assertRaises(ValueError):N.validate(changed)

if __name__=='__main__':unittest.main()
