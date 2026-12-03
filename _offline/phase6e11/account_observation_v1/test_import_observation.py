"""Pure importer tests on retained sanitized metadata; no component execution.

Original readback is intentionally NOT copied into this test or into Git. Tests
require the specifically authorized local retained files; missing evidence fails.
"""
import copy
import contextlib
import io
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import import_observation as I

ROOT = pathlib.Path(__file__).resolve().parents[3]


class ObservationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pins = I.decode((I.HERE/'bindings.json').read_bytes())
        cls.readback_path = ROOT/cls.pins['inputs']['readback']['path']
        cls.original = I.decode(cls.readback_path.read_bytes())

    def changed(self, edit, code):
        data = copy.deepcopy(self.original)
        edit(data)
        with self.assertRaisesRegex(ValueError, '^'+code+'$'):
            I.derive(data)

    def test_retained_run_imports_without_admission(self):
        result = I.import_observation(ROOT)
        self.assertEqual(result['binding'], I.BINDING)
        self.assertEqual(result['candidate_source_files_verified'], 13)
        self.assertEqual(result['status'], 'OBSERVATIONS_ONLY')
        self.assertIs(result['READY'], False)
        self.assertIs(result['WAL_complete'], False)
        self.assertIsNone(result['total_internal_sql'])
        self.assertIsNone(result['total_hosted_equivalent_upper_bound'])
        self.assertEqual(result['additional_full_posts_closed'], 0)
        self.assertEqual(result['post_count'], 47)
        self.assertEqual(sum(bool(p['observation_refs']) for p in result['cost_posts']), 14)
        for post in result['cost_posts']:
            self.assertIs(post['full_cost_post_closed'], False)
            self.assertIsNone(post['accepted_full_upper_bound'])

    def test_observed_dispatch_units_are_not_added_as_SQL(self):
        result = I.derive(self.original)
        self.assertEqual({r['class']:r['observed_count'] for r in result['classes']},
                         {'docker_work':41,'docker_cleanup':19,'auth_http':4,'openssl_cli':1})
        self.assertEqual(result['psql_dispatches'], {'count':6,'subset_of':'docker_work',
            'event_ordinals':[16,17,23,41,42,46],'do_not_add_again':True})
        self.assertEqual(result['sql_text_slots']['reserved'],20)
        for row in result['classes']:
            self.assertIsNone(row['sql_equivalent'])
            self.assertIsNone(row['upper_bound'])

    def test_event14_is_retained_and_charged(self):
        result = I.derive(self.original)
        self.assertEqual(result['uncertain_dispatches'],
                         [{'ordinal':14,'phase':'pg_ready','charged':True,'refunded':False}])
        self.assertIn(14,next(r['event_ordinals'] for r in result['classes'] if r['class']=='docker_work'))

    def test_counter_windows_remain_distinct_and_not_WAL_completion(self):
        windows = I.derive(self.original)['windows']
        self.assertEqual([(w['tracked_calls_delta'],w['tracked_auth_calls_delta'],
                           w['pg_stat_wal_bytes_delta'],w['lsn_insert_bytes_delta']) for w in windows],
                         [(615,614,1309053,1326304),(58,56,64,8960),(1,0,8703,0)])
        self.assertIn('counter_window_includes_observer_and_background_work',I.LIMITATIONS)

    def test_original_result_member_hash_reproduced_not_archive_download(self):
        result=I.import_observation(ROOT)
        self.assertEqual(result['original_result_sha256'],
                         '53e3eeeb8e09b8638574df0297f79220cad842ce3c36c3d7dfca8df96aede18a')
        self.assertIs(result['originals_retrieved_again'], False)
        self.assertEqual(result['new_network_calls'],0)
        self.assertEqual(result['new_stack_runs'],0)

    def test_unknown_posts_and_role_cascades_are_not_invented(self):
        self.assertEqual(I.post_links('auth.engine.a:delete:128_delete_reservation_not_managed_upper_bound')[1],
                         'one_account_not_role_specific_cascade_bound')
        self.assertEqual(I.post_links('actual_join:exception:8695'),([], 'not_exercised_as_this_cost_post'))
        self.assertEqual(I.post_links('root:auth_create')[1],'one_account_not_three_role_bounds')

    def test_output_excludes_network_and_auth_response_payloads(self):
        result=I.import_observation(ROOT)
        encoded=I.encode(result)
        for name in (b'network_subnet',b'body_bytes',b'access_token',b'password',b'api_calls',b'argv'):
            self.assertNotIn(b'"'+name+b'":',encoded)
        self.assertEqual([x['internal_sql'] for x in result['observed']['auth']],[None]*4)

    def test_wrong_run_rejected(self):
        self.changed(lambda d:d['run'].update(id=47046717001),'source_run_binding')

    def test_second_attempt_rejected(self):
        self.changed(lambda d:d['run'].update(run_attempt=2),'source_run_binding')

    def test_private_source_confusion_rejected(self):
        self.changed(lambda d:d['measurement']['binding'].update(private_commit=I.BINDING['source_commit']),
                     'source_run_binding')

    def test_READY_promotion_rejected(self):
        self.changed(lambda d:d.update(READY=True),'admission_or_total_claim')

    def test_zero_internal_SQL_rejected(self):
        self.changed(lambda d:d['measurement'].update(total_internal_sql=0),'admission_or_total_claim')

    def test_WAL_promotion_rejected(self):
        self.changed(lambda d:d['measurement'].update(WAL_complete=True),'admission_or_total_claim')

    def test_startup_promotion_rejected(self):
        self.changed(lambda d:d['measurement'].update(startup_capture_complete=True),'coverage_claim')

    def test_missing_event_rejected(self):
        self.changed(lambda d:d['measurement']['events'].pop(),'event_count')

    def test_duplicate_event_rejected(self):
        self.changed(lambda d:d['measurement']['events'].__setitem__(1,copy.deepcopy(d['measurement']['events'][0])),
                     'event_sequence')

    def test_event14_false_success_rejected(self):
        self.changed(lambda d:d['measurement']['events'][13].update(confirmed=True,outcome_unknown=False),
                     'uncertain_event_changed')

    def test_truthy_confirmation_rejected(self):
        self.changed(lambda d:d['measurement']['events'][0].update(confirmed=1),'event_boolean')

    def test_truthy_closing_rejected(self):
        self.changed(lambda d:d['measurement']['events'][0].update(closing=0),'closing_type')

    def test_wrong_cleanup_identity_sequence_rejected(self):
        self.changed(lambda d:d['measurement']['events'][46].update(closing=False),'command_reconciliation')

    def test_Auth_missing_action_rejected(self):
        self.changed(lambda d:d['measurement']['auth_requests'].pop(),'auth_sequence')

    def test_Auth_header_only_is_not_complete_success(self):
        self.changed(lambda d:d['measurement']['auth_requests'][0].update(last_observed_stage='headers'),
                     'auth_result')

    def test_Auth_uncertain_close_rejected(self):
        self.changed(lambda d:d['measurement']['auth_requests'][0].update(close_confirmed=False),
                     'auth_confirmation')

    def test_account_absence_false_zero_rejected(self):
        self.changed(lambda d:d['measurement']['account_absence_original'].update(users=False),'absence_evidence')

    def test_missing_sample_rejected(self):
        self.changed(lambda d:d['measurement']['observations'].pop(),'sample_sequence')

    def test_stats_reset_rejected(self):
        self.changed(lambda d:d['measurement']['observations'][1].update(stats_reset='other'),'counter_reset')

    def test_negative_counter_delta_rejected(self):
        self.changed(lambda d:d['measurement']['observations'][1].update(calls=0),'negative_counter_delta')

    def test_boolean_stat_rejected(self):
        self.changed(lambda d:d['measurement']['observations'][0].update(temp_blks_written=False),'sample_integer')

    def test_changed_temp_writes_are_not_silently_zeroed(self):
        data=copy.deepcopy(self.original)
        data['measurement']['observations'][-1]['temp_blks_written']=1
        self.assertIs(I.derive(data)['observed_temp_blocks_zero'],False)
        # Such a changed retained file would additionally fail its original byte hash.

    def test_hash_change_in_each_retained_input_rejected_without_writing_it(self):
        original_read=I.bounded_read
        for role,ref in self.pins['inputs'].items():
            target=(ROOT/ref['path']).resolve()
            def altered(path,maximum):
                raw=original_read(path,maximum)
                return (b'X'+raw[1:]) if path.resolve()==target else raw
            with self.subTest(role=role),patch.object(I,'bounded_read',side_effect=altered):
                with self.assertRaisesRegex(ValueError,'^input_hash:'+role+'$'):
                    I.import_observation(ROOT)

    def test_missing_retained_input_does_not_create_receipt(self):
        original_read=I.bounded_read
        def absent(path,maximum):
            if path.resolve()==self.readback_path.resolve():raise FileNotFoundError()
            return original_read(path,maximum)
        with patch.object(I,'bounded_read',side_effect=absent),self.assertRaises(FileNotFoundError):
            I.import_observation(ROOT)

    def test_candidate_source_drift_rejected(self):
        target=ROOT/'_offline/phase6e11/account_probe_v1/measure.py'
        original_read=I.bounded_read
        def drift(path,maximum):
            raw=original_read(path,maximum)
            return raw+b'\n' if path.resolve()==target.resolve() else raw
        with patch.object(I,'bounded_read',side_effect=drift),self.assertRaisesRegex(ValueError,'^candidate_source_hash$'):
            I.import_observation(ROOT)

    def test_changed_input_during_import_rejected(self):
        original_read=I.bounded_read
        calls=0
        def drift(path,maximum):
            nonlocal calls
            raw=original_read(path,maximum)
            if path.resolve()==self.readback_path.resolve():
                calls+=1
                if calls==2:return b'X'+raw[1:]
            return raw
        with patch.object(I,'bounded_read',side_effect=drift),self.assertRaisesRegex(ValueError,'^input_changed$'):
            I.import_observation(ROOT)

    def test_duplicate_JSON_and_nonfinite_rejected(self):
        for raw in (b'{"READY":false,"READY":true}',b'{"n":NaN}',b'{"n":Infinity}'):
            with self.subTest(raw=raw),self.assertRaises(ValueError):I.decode(raw)

    def test_path_escape_rejected(self):
        for path in ('../outside.json','C:/outside.json','\\\\host\\secret','/outside.json'):
            with self.subTest(path=path),self.assertRaises(ValueError):I.inside(ROOT,path)

    def test_create_only_cli_and_readback_never_replace_previous_export(self):
        scratch=ROOT/'supabase/.temp/account-observation-agent4-20261203'
        scratch.mkdir(parents=True,exist_ok=True)
        # tempfile cleanup is restricted to this resolved, repository-local test dir.
        self.assertTrue(scratch.resolve().is_relative_to(ROOT.resolve()))
        with tempfile.TemporaryDirectory(prefix='cli-',dir=scratch) as folder:
            output=pathlib.Path(folder)/'observation.json'
            args=['import_observation.py','--root',str(ROOT),'--output',str(output)]
            with patch('sys.argv',args),contextlib.redirect_stdout(io.StringIO()) as first:
                I.main()
            original=output.read_bytes()
            self.assertEqual(json.loads(first.getvalue())['output_sha256'],I.sha(original))
            self.assertEqual(I.decode(original)['status'],'OBSERVATIONS_ONLY')
            with patch('sys.argv',args),contextlib.redirect_stdout(io.StringIO()) as second:
                with self.assertRaises(SystemExit) as caught:I.main()
            self.assertEqual(caught.exception.code,1)
            self.assertEqual(json.loads(second.getvalue()),{'status':'IMPORT_REJECTED','READY':False})
            self.assertEqual(output.read_bytes(),original)


if __name__=='__main__':
    unittest.main()
