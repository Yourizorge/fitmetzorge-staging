"""Offline failure injection, no GitHub/PG/Auth calls. Historical cause UNKNOWN."""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('frozen_closed',HERE.parent/'four_role_probe_v1/closed_readback.py')
closed=importlib.util.module_from_spec(spec);spec.loader.exec_module(closed)
from intent_readback import read_intent
SECRET='DO_NOT_EXPOSE_SYNTHETIC_SECRET'


class Intent(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name);self.path=self.root/'intent.json'
        self.binding={'run_id':'123','source_commit':'a'*40}
        self.path.write_bytes(closed.encode({'binding':self.binding}))
        self.calls=[]
        self.admission=types.SimpleNamespace(identity=lambda env:self.binding,
            sources=lambda root,env:None,intent_path=lambda:self.path,
            HTTP=lambda:object(),intent_name=lambda:'exact-intent',
            sha=lambda raw:hashlib.sha256(raw).hexdigest(),encode=closed.encode,
            artifact_readback=self.return_read)
        env=patch.dict(os.environ,{'RUNNER_TEMP':str(self.root),'GH_TOKEN':SECRET,'ARTIFACT_ID':'123'})
        env.start();self.addCleanup(env.stop)

    def return_read(self,http,token,artifact,name,expected):
        self.calls.append((artifact,name))
        self.assertEqual(expected,{'intent.json':self.path.read_bytes()})
        return {'native_hash_verified':True,'READY':False}

    def fails(self,phase,error,*,writer=None):
        receipts=[];out=io.StringIO()
        with contextlib.redirect_stdout(out),self.assertRaises(BaseException) as raised:
            read_intent(self.root,self.admission,closed,failure_writer=writer or (lambda value:receipts.append(copy.deepcopy(value))))
        self.assertIs(raised.exception,error)
        receipt=json.loads(out.getvalue())
        self.assertEqual(receipt['last_observed_phase'],phase)
        self.assertFalse(receipt['READY']);self.assertNotIn(SECRET,out.getvalue())
        self.assertNotIn('https:',out.getvalue());self.assertNotIn('Bearer',out.getvalue())
        return receipt

    def test_exact_return_read_stored_once_and_not_overwritten(self):
        result=read_intent(self.root,self.admission,closed)
        self.assertTrue(result['native_hash_verified'])
        raw=(self.root/'readback.json').read_bytes()
        self.assertEqual(json.loads(raw),result);self.assertEqual(len(self.calls),1)
        with contextlib.redirect_stdout(io.StringIO()),self.assertRaises(FileExistsError):
            read_intent(self.root,self.admission,closed)
        self.assertEqual((self.root/'readback.json').read_bytes(),raw)

    def test_identity_failure_before_any_transport(self):
        error=RuntimeError(SECRET)
        def fail(_):raise error
        self.admission.identity=fail
        self.fails('identity',error);self.assertEqual(self.calls,[])

    def test_source_failure_before_any_transport(self):
        error=OSError(SECRET)
        def fail(*_):raise error
        self.admission.sources=fail
        self.fails('source',error);self.assertEqual(self.calls,[])

    def test_missing_original_record_stays_members(self):
        error=OSError(SECRET)
        with patch.object(Path,'read_bytes',side_effect=error):self.fails('members',error)
        self.assertEqual(self.calls,[])

    def test_each_remote_failure_preserves_phase_and_exception_without_retry(self):
        for phase in ('metadata','binding','expiry','redirect','transport','nativehash','membercompare','anon'):
            with self.subTest(phase=phase):
                error=RuntimeError(SECRET)
                calls=[]
                def fail(*args):calls.append(phase);closed.phase(phase);raise error
                self.admission.artifact_readback=fail
                self.fails(phase,error);self.assertEqual(calls,[phase])
                self.assertFalse((self.root/'readback.json').exists())

    def test_success_receipt_failure_is_precise(self):
        error=OSError(SECRET)
        with patch.object(Path,'open',side_effect=error):self.fails('members',error)
        original_open=Path.open
        def opens(path,*a,**kw):
            if path.name=='readback.json':raise error
            return original_open(path,*a,**kw)
        with patch.object(Path,'open',opens):self.fails('receiptwrite',error)

    def test_secondary_failure_keeps_primary_and_stdout_closed(self):
        primary=OSError(SECRET)
        def fail(*_):closed.phase('transport');raise primary
        def writer(_):raise RuntimeError('OTHER_SECRET')
        self.admission.artifact_readback=fail
        self.assertTrue(self.fails('transport',primary,writer=writer)['secondary_receipt_write'])

    def test_default_failure_file_is_create_only_and_contains_no_secret(self):
        def fail(*_):closed.phase('anon');raise RuntimeError(SECRET)
        self.admission.artifact_readback=fail
        out=io.StringIO()
        with contextlib.redirect_stdout(out),self.assertRaises(RuntimeError):read_intent(self.root,self.admission,closed)
        path=self.root/'fmz-intent-readback-failure.json';raw=path.read_bytes()
        self.assertEqual(json.loads(raw)['last_observed_phase'],'anon');self.assertNotIn(SECRET,raw.decode())
        out=io.StringIO()
        with contextlib.redirect_stdout(out),self.assertRaises(RuntimeError):read_intent(self.root,self.admission,closed)
        self.assertEqual(path.read_bytes(),raw)
        self.assertTrue(json.loads(out.getvalue())['secondary_receipt_write'])

    def test_wrong_binding_and_duplicate_fields_never_reach_transport(self):
        for raw in (b'{"binding":{}}',b'{"binding":{},"binding":{}}'):
            self.path.write_bytes(raw);out=io.StringIO()
            with contextlib.redirect_stdout(out),self.assertRaises(closed.ReadbackError):
                read_intent(self.root,self.admission,closed,failure_writer=lambda _:None)
            self.assertEqual(json.loads(out.getvalue())['last_observed_phase'],'members')
        self.assertEqual(self.calls,[])


if __name__=='__main__':unittest.main()
