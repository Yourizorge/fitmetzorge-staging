"""Synthetic offline failure injection; never original execution evidence."""
import copy
import io
import json
import os
from pathlib import Path
import contextlib
import runpy
import stat
import sys
import types
import unittest
import uuid
import warnings
import zipfile
from unittest.mock import Mock, patch

import consumer as C


def archive(entries):
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for name,raw in entries:z.writestr(name,raw)
    return output.getvalue()


class ConsumerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with C.installed_validators() as (_,limits):
            cls.limits=copy.deepcopy(limits)
            cls.health=sys.modules['health_request'].fresh_record()
            cls.route=sys.modules['route_observation'].fresh_route()

    def setUp(self):
        output=Path(os.environ['READBACK_TEST_ROOT']).resolve(strict=True)
        self.assertTrue(output.is_relative_to((C.ROOT/'supabase/.temp').resolve(strict=True)))
        self.folder=output/uuid.uuid4().hex;self.folder.mkdir()
        self.binding={'source_commit':C.SOURCE_COMMIT,'private_commit':'a'*40,'run_id':'900001',
            'workflow_sha256':C.WORKFLOW_SHA,'manifest_sha256':C.MANIFEST_SHA,
            'repository_id':C.REPO_ID,'actor':'Yourizorge'}
        self.intent={'binding':self.binding,'attempt':C.ATTEMPT,'nonce':'a'*32,
            'labels':{'fmz.measurement':C.ATTEMPT,'fmz.nonce':'a'*32,
                      'fmz.source':C.SOURCE_COMMIT,'fmz.run':'900001'},
            'limits':self.limits,'consumes_new_diagnostic_attempt':True,'READY':False}
        self.progress={'format':'single-measurement-prefix-v1','binding':self.binding,
            'events':[],'observations':[],'errors':[],'last_dispatch_phase':'initialization',
            'network_subnet':None,'health':self.health,'route':self.route,
            'owned_health':None,'READY':False}
        self.originals={'intent.json':C.encode(self.intent),'progress.json':C.encode(self.progress)}
        self.raw=archive(self.originals.items())
        self.meta={'id':900002,'name':C.ATTEMPT+'-metadata','expired':False,
            'digest':'sha256:'+C.digest(self.raw),'created_at':'2026-12-03T00:00:00Z',
            'expires_at':'2027-03-03T00:00:00Z','run_id':'900001',
            'private_commit':'a'*40,'repository_id':C.REPO_ID}
        self.anon={'artifact_id':900002,'run_id':'900001','repository_id':C.REPO_ID,
            'status':404,'authenticated':False,'reference_sha256':'b'*64}
        self.reader=Mock(side_effect=lambda cap:self.raw)

    def call(self,**changes):
        args=dict(binding=self.binding,metadata=self.meta,read_archive=self.reader,
            original_members=self.originals,anonymous_proof=self.anon,
            receipt_path=self.folder/'receipt.json',evidence_kind='SYNTHETIC_FIXTURE')
        args.update(changes);return C.consume(**args)

    def failed(self,phase,**changes):
        with self.assertRaises(BaseException) as caught:self.call(**changes)
        report=C.diagnostic(caught.exception)
        self.assertEqual(report['status'],'INCOMPLETE')
        self.assertFalse(report['READY']);self.assertFalse(report['historical_run_reclassified'])
        self.assertEqual(report['phases'][-1]['phase'],phase)
        self.assertEqual(report['phases'][-1]['outcome'],'failed')
        raw=C.encode(report)
        for forbidden in (b'SECRET_SENTINEL',b'https://',b'Bearer ',b'postgresql://',b'Traceback'):
            self.assertNotIn(forbidden,raw)
        for event in report['phases']:
            self.assertEqual(set(event),{'phase','outcome','code'})
            self.assertIn(event['phase'],C.PHASES)
            self.assertTrue(event['code'] is None or event['code'] in C.CODES)
        return caught.exception,report

    def repack(self):
        self.raw=archive(self.originals.items());self.meta['digest']='sha256:'+C.digest(self.raw)

    def test_synthetic_prefix_checked_without_runtime_or_historical_pass(self):
        result=self.call();report=result['diagnostic']
        self.assertEqual(report['status'],'OFFLINE_ORIGINALS_MATCH')
        self.assertEqual(report['evidence_kind'],'SYNTHETIC_FIXTURE')
        self.assertFalse(report['full_admission']);self.assertFalse(report['READY'])
        self.assertEqual(C.digest((self.folder/'receipt.json').read_bytes()),result['receipt_sha256'])
        self.assertEqual(report['phases'][-1],{'phase':'receipt_write','outcome':'requested','code':None})
        self.reader.assert_called_once_with(C.ARCHIVE_CAP)
        self.assertFalse(any(name in sys.modules for name in C._MODULES))

    def test_identity_rejects_wrong_repository_actor_source_and_boolean_id(self):
        for key,value in (('repository_id',True),('actor','foreign'),('source_commit','0'*40),('run_id',True)):
            with self.subTest(key=key):
                binding={**self.binding,key:value}
                self.failed('identity',binding=binding,writer=lambda *a:'0'*64)
        self.reader.assert_not_called()

    def test_source_mutation_stops_before_transport(self):
        original=Path.read_bytes
        def changed(path):
            raw=original(path)
            return raw+b'\n' if path==C.CANDIDATE/'plan.py' else raw
        with patch.object(Path,'read_bytes',changed):
            _,report=self.failed('source')
        self.assertEqual(report['phases'][-1]['code'],'source_pin')
        self.reader.assert_not_called()

    def test_cached_validator_rejected_without_clearing_it(self):
        sentinel=types.ModuleType('plan')
        with patch.dict(sys.modules,{'plan':sentinel}):
            _,report=self.failed('source')
            self.assertIs(sys.modules['plan'],sentinel)
        self.assertEqual(report['phases'][-1]['code'],'cached_validator')

    def test_metadata_wrong_run_private_commit_expired_or_90_days_rejected(self):
        for key,value in (('run_id','2'),('private_commit','b'*40),('expired',True),
                          ('expires_at','2027-02-01T00:00:00Z'),('id',True)):
            with self.subTest(key=key):
                self.failed('artifact_metadata',metadata={**self.meta,key:value},writer=lambda *a:'0'*64)
        self.reader.assert_not_called()

    def test_transport_exception_is_primary_no_retry_no_secret_export(self):
        original=OSError('SECRET_SENTINEL https://signed.example/')
        self.reader.side_effect=original
        caught,_=self.failed('transport')
        self.assertIs(caught,original);self.reader.assert_called_once()

    def test_transport_oversized_is_rejected_before_zip(self):
        self.reader.side_effect=lambda cap:b'x'*(cap+1)
        self.failed('transport')

    def test_digest_mismatch_stops_before_member_parsing(self):
        self.meta['digest']='sha256:'+'0'*64
        self.failed('digest')

    def test_duplicate_zip_member_rejected_even_identical(self):
        with warnings.catch_warnings():
            warnings.simplefilter('ignore',UserWarning)
            self.raw=archive([*self.originals.items(),('intent.json',self.originals['intent.json'])])
        self.meta['digest']='sha256:'+C.digest(self.raw)
        _,report=self.failed('members')
        self.assertEqual(report['phases'][-1]['code'],'duplicate_zip')

    def test_zip_extra_path_and_symlink_are_rejected(self):
        for symlink in (False,True):
            with self.subTest(symlink=symlink):
                output=io.BytesIO()
                with zipfile.ZipFile(output,'w') as z:
                    for name,raw in self.originals.items():
                        info=zipfile.ZipInfo(name)
                        if symlink:info.external_attr=(stat.S_IFLNK|0o777)<<16
                        z.writestr(info,raw)
                    if not symlink:z.writestr('../outside','SECRET_SENTINEL')
                self.raw=output.getvalue();self.meta['digest']='sha256:'+C.digest(self.raw)
                self.failed('members',writer=lambda *a:'0'*64)

    def test_member_decompression_bound(self):
        self.originals['progress.json']=b' '*(C.MEMBER_CAP+1);self.repack()
        self.failed('members')

    def test_duplicate_json_nested_key_rejected(self):
        self.originals['intent.json']=self.originals['intent.json'].replace(
            b'"repository_id":1479036277',b'"repository_id":1479036277,"repository_id":1479036277')
        self.repack();_,report=self.failed('schema')
        self.assertEqual(report['phases'][-1]['code'],'duplicate_json')

    def test_nonfinite_json_rejected(self):
        self.originals['progress.json']=self.originals['progress.json'].replace(b'"network_subnet":null',b'"network_subnet":NaN')
        self.repack();_,report=self.failed('schema')
        self.assertEqual(report['phases'][-1]['code'],'nonfinite_json')

    def test_actual_retained_validator_rejects_extra_field(self):
        value={**self.progress,'unregistered':'SECRET_SENTINEL'}
        self.originals['progress.json']=C.encode(value);self.repack()
        self.failed('schema')

    def test_secret_deny_scan_precedes_export(self):
        self.originals['progress.json']=C.encode({**self.progress,'password':'SECRET_SENTINEL'})
        self.repack();self.failed('schema')

    def test_cross_run_binding_valid_shape_is_rejected(self):
        value=copy.deepcopy(self.progress);value['binding']['run_id']='900003'
        self.originals['progress.json']=C.encode(value);self.repack()
        self.failed('binding')

    def test_nonce_labels_cross_original_rejected(self):
        value=copy.deepcopy(self.intent);value['labels']['fmz.nonce']='b'*32
        self.originals['intent.json']=C.encode(value);self.repack()
        self.failed('binding')

    def test_member_bytes_must_match_independent_originals_not_only_digest(self):
        # Original has different formatting but equal JSON meaning.
        originals={**self.originals,'intent.json':self.originals['intent.json']+b' '}
        self.failed('member_bytes',original_members=originals)

    def test_missing_original_not_filled_from_archive(self):
        self.failed('member_bytes',original_members={})

    def test_anonymous_denial_requires_bound_unauthenticated_404(self):
        for key,value in (('status',200),('authenticated',True),('artifact_id',900003),('reference_sha256',None)):
            with self.subTest(key=key):
                self.failed('anonymous_denial',anonymous_proof={**self.anon,key:value},writer=lambda *a:'0'*64)

    def test_receipt_write_failure_stays_primary_and_is_not_retried(self):
        original=OSError('SECRET_SENTINEL');writer=Mock(side_effect=original)
        caught,report=self.failed('receipt_write',writer=writer)
        self.assertIs(caught,original);writer.assert_called_once()
        self.assertEqual(report['secondary'],[])

    def test_primary_transport_preserved_when_secondary_receipt_write_fails(self):
        original=ConnectionError('SECRET_SENTINEL');self.reader.side_effect=original
        writer=Mock(side_effect=OSError('SECRET_SENTINEL'))
        caught,report=self.failed('transport',writer=writer)
        self.assertIs(caught,original);writer.assert_called_once();self.reader.assert_called_once()
        self.assertEqual(report['secondary'],[{'phase':'receipt_write','code':'receipt_write_failed'}])

    def test_keyboardinterrupt_identity_preserved_on_secondary_save_error(self):
        original=KeyboardInterrupt();self.reader.side_effect=original
        caught,_=self.failed('transport',writer=Mock(side_effect=OSError('SECRET_SENTINEL')))
        self.assertIs(caught,original)

    def test_existing_receipt_never_overwritten_and_no_retry(self):
        target=self.folder/'receipt.json';target.write_bytes(b'original-unchanged')
        caught,_=self.failed('receipt_write')
        self.assertIsInstance(caught,FileExistsError)
        self.assertEqual(target.read_bytes(),b'original-unchanged')
        self.assertEqual(len(list(self.folder.iterdir())),1)

    def test_fsync_failure_retains_unconfirmed_file_and_original_exception(self):
        original=OSError('SECRET_SENTINEL')
        with patch.object(C.os,'fsync',side_effect=original) as flush:
            caught,report=self.failed('receipt_write')
        self.assertIs(caught,original);flush.assert_called_once()
        target=self.folder/'receipt.json';self.assertTrue(target.is_file())
        raw=target.read_bytes()
        self.assertEqual(json.loads(raw)['phases'][-1]['outcome'],'requested')
        with self.assertRaises(FileExistsError):C.write_receipt(target,report)
        self.assertEqual(target.read_bytes(),raw)

    def local_inputs(self):
        paths={}
        for key,value in (('binding_file',self.binding),('metadata_file',self.meta),('anonymous_file',self.anon)):
            path=self.folder/(key+'.json');path.write_bytes(C.encode(value));paths[key]=path
        path=self.folder/'archive.zip';path.write_bytes(self.raw);paths['archive_file']=path
        folder=self.folder/'originals';folder.mkdir();paths['originals_dir']=folder
        for name,raw in self.originals.items():(folder/name).write_bytes(raw)
        return paths

    def test_file_consumer_preserves_all_original_bytes(self):
        paths=self.local_inputs()
        before={p:C.digest(p.read_bytes()) for p in self.folder.rglob('*') if p.is_file()}
        result=C.consume_local(**paths,receipt_path=self.folder/'receipt.json',evidence_kind='SYNTHETIC_FIXTURE')
        self.assertEqual(result['diagnostic']['status'],'OFFLINE_ORIGINALS_MATCH')
        self.assertEqual(before,{p:C.digest(p.read_bytes()) for p in before})

    def test_local_metadata_duplicate_json_has_closed_phase(self):
        paths=self.local_inputs();paths['metadata_file'].write_bytes(b'{"id":1,"id":1}')
        with self.assertRaises(C.Rejected) as caught:
            C.consume_local(**paths,receipt_path=self.folder/'receipt.json',evidence_kind='SYNTHETIC_FIXTURE')
        report=C.diagnostic(caught.exception)
        self.assertEqual(report['phases'][-1],{'phase':'artifact_metadata','outcome':'failed','code':'duplicate_json'})
        self.assertTrue((self.folder/'receipt.json').is_file())

    def test_missing_local_archive_preserves_file_error_in_transport_phase(self):
        paths=self.local_inputs();paths['archive_file']=self.folder/'missing.zip'
        with self.assertRaises(FileNotFoundError) as caught:
            C.consume_local(**paths,receipt_path=self.folder/'receipt.json',evidence_kind='SYNTHETIC_FIXTURE')
        self.assertEqual(C.diagnostic(caught.exception)['phases'][-1]['phase'],'transport')

    def test_exception_with_hostile_string_and_setattr_is_not_exported(self):
        class PrivateFailure(Exception):
            def __str__(self):raise AssertionError('must not inspect message')
            def __setattr__(self,*args):raise AssertionError('must retain identity')
        original=PrivateFailure();self.reader.side_effect=original
        caught,_=self.failed('transport',writer=Mock(side_effect=OSError('SECRET_SENTINEL')))
        self.assertIs(caught,original)

    def test_actual_cli_success_and_failure_only_emit_closed_metadata(self):
        paths=self.local_inputs()
        for fail in (False,True):
            with self.subTest(fail=fail):
                argv=[str(Path(C.__file__))]
                for key,value in paths.items():argv+=['--'+key.replace('_','-'),str(value)]
                target=self.folder/('cli-failure.json' if fail else 'cli-success.json')
                argv+=['--receipt-path',str(target),'--evidence-kind','SYNTHETIC_FIXTURE']
                if fail:paths['metadata_file'].write_bytes(b'{"SECRET_SENTINEL":true}')
                stdout=io.StringIO()
                with patch.object(sys,'argv',argv),contextlib.redirect_stdout(stdout):
                    if fail:
                        with self.assertRaises(SystemExit) as caught:runpy.run_path(C.__file__,run_name='__main__')
                        self.assertEqual(caught.exception.code,1)
                    else:runpy.run_path(C.__file__,run_name='__main__')
                value=json.loads(stdout.getvalue())
                self.assertEqual(value['status'] if fail else value['diagnostic']['status'],
                                 'INCOMPLETE' if fail else 'OFFLINE_ORIGINALS_MATCH')
                self.assertNotIn('SECRET_SENTINEL',stdout.getvalue())

    def test_cli_invalid_arguments_do_not_echo_arbitrary_values(self):
        stdout=io.StringIO();stderr=io.StringIO()
        with patch.object(sys,'argv',[C.__file__,'--unknown','SECRET_SENTINEL']),\
             contextlib.redirect_stdout(stdout),contextlib.redirect_stderr(stderr):
            with self.assertRaises(SystemExit) as caught:runpy.run_path(C.__file__,run_name='__main__')
        self.assertEqual(caught.exception.code,2)
        self.assertEqual(json.loads(stdout.getvalue())['code'],'identity_failed')
        self.assertEqual(stderr.getvalue(),'')
        self.assertNotIn('SECRET_SENTINEL',stdout.getvalue())


if __name__=='__main__':unittest.main()
