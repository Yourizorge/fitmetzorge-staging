"""Local driver/observer doubles only; no PG/Auth/IO/admission evidence."""
import copy
import hashlib
import unittest
import uuid
from protocol import transaction
from selected_protocol_terminal import validate,ProtocolObservationError


class DB:
    def __init__(self,fail=None,close_error=None):self.fail=fail or {};self.close_error=close_error;self.closes=0
    def execute(self,q,p=None):
        if q in self.fail:raise self.fail[q]
        return object()
    def close(self):
        self.closes+=1
        if self.close_error:raise self.close_error


class Tests(unittest.TestCase):
    def record(self,fail=None,body_error=None,close_error=None,connect_error=None):
        db=DB(fail,close_error);sql=[];life=[]
        def connect():
            if connect_error:raise connect_error
            return db
        try:
            with transaction(connect,sql.append,'fixture',lifecycle_observer=life.append) as session:
                session.execute('select synthetic')
                if body_error:raise body_error
        except BaseException:pass
        return sql,life,[life[0]['session_id']]

    def result(self,streams):return validate(streams[0],streams[1],expected_sessions=streams[2])
    def deny(self,streams):
        with self.assertRaises(ProtocolObservationError):self.result(streams)

    def test_returned_commit_is_not_server_commit_or_full_gate(self):
        r=self.result(self.record())
        self.assertEqual(r['status'],'OBSERVATIONS_ONLY');self.assertFalse(r['READY'])
        self.assertEqual(r['sessions'][0]['commit'],'driver_returned')
        self.assertEqual(r['recorded_sql_dispatches'],3)
        for k in ('server_commit_confirmed','server_rollback_confirmed','server_resource_absence_confirmed','internal_sql_commands'):
            self.assertIsNone(r[k])
        for k in ('auth_complete','wal_complete','producer_verified','full_terminal_verified','execution_allowed','cross_channel_order_verified'):
            self.assertIs(r[k],False)

    def test_commit_unknown_stays_unknown_after_returned_rollback(self):
        r=self.result(self.record({'COMMIT':TimeoutError()}));s=r['sessions'][0]
        self.assertEqual(s['commit'],'unknown');self.assertEqual(s['rollback'],'driver_returned')
        self.assertEqual(s['unconfirmed_dispatches'],1)

    def test_rollback_and_close_failures_distinct(self):
        r=self.result(self.record({'ROLLBACK':OSError()},ValueError(),OSError()))['sessions'][0]
        self.assertEqual((r['commit'],r['rollback'],r['close']),('not_dispatched','unknown','raised'))

    def test_body_failure_does_not_claim_rollback_on_server(self):
        r=self.result(self.record(body_error=KeyboardInterrupt()))
        self.assertEqual(r['sessions'][0]['rollback'],'driver_returned');self.assertIsNone(r['server_rollback_confirmed'])

    def test_connect_failure_no_sql_and_resource_absence_unknown(self):
        r=self.result(self.record(connect_error=TimeoutError()))
        self.assertEqual(r['recorded_sql_dispatches'],0);self.assertEqual(r['sessions'][0]['close'],'not_observed')
        self.assertIsNone(r['server_resource_absence_confirmed'])

    def test_begin_failure_requires_rollback(self):
        r=self.result(self.record({'BEGIN':OSError()}))
        self.assertEqual(r['sessions'][0]['rollback'],'driver_returned')

    def test_multiple_session_streams_cannot_hide_missing_session(self):
        a,b=self.record(),self.record();combined=(a[0]+b[0],a[1]+b[1],a[2]+b[2])
        self.assertEqual(self.result(combined)['recorded_sql_dispatches'],6)
        self.deny((a[0],a[1],combined[2]))

    def test_missing_or_duplicate_each_event_rejected(self):
        original=self.record()
        for stream in (0,1):
            for i in range(len(original[stream])):
                for duplicate in (False,True):
                    with self.subTest(stream=stream,index=i,duplicate=duplicate):
                        changed=copy.deepcopy(original)
                        if duplicate:changed[stream].insert(i,copy.deepcopy(changed[stream][i]))
                        else:changed[stream].pop(i)
                        self.deny(changed)

    def test_entire_sql_pair_or_all_sql_omitted_rejected(self):
        for index in (0,2,4):
            s=self.record();del s[0][index:index+2];self.deny(s)
        s=self.record();s[0].clear();self.deny(s)

    def test_close_ordinal_drift_or_boolean_rejected(self):
        for index,value in ((2,True),(2,0),(3,4)):
            s=self.record();s[1][index]['sql_ordinal']=value;self.deny(s)

    def test_connect_returned_but_pre_sql_recorder_failure_is_distinct(self):
        db=DB();sql=[];life=[]
        def observer(e):
            life.append(e)
            if e['event']=='connect' and e['phase']=='lifecycle_completed':raise ValueError('recorder')
        with self.assertRaises(ValueError):
            with transaction(lambda:db,sql.append,'fixture',lifecycle_observer=observer):pass
        r=self.result((sql,life,[life[0]['session_id']]))
        self.assertEqual(r['sessions'][0]['connect'],'driver_returned')
        self.assertEqual(r['sessions'][0]['close'],'driver_returned')
        self.assertEqual(r['recorded_sql_dispatches'],0)
        self.assertFalse(r['full_terminal_verified'])

    def test_wrong_schema_type_identity_and_binding_rejected(self):
        for stream,index,key,value in [
            (0,0,'ordinal',True),(0,1,'confirmed',1),(0,1,'duration_ms',False),
            (0,1,'call_id',str(uuid.uuid4())),(0,1,'template_sha256','a'*64),
            (0,1,'operation','different'),(0,0,'extra','secret'),
            (1,0,'schema','unknown'),(1,1,'duration_ms',True),(1,1,'outcome','server_committed'),
            (1,1,'error_category','secret'),(1,0,'session_id',str(uuid.uuid4())),
            (1,0,'extra','secret')]:
            with self.subTest(stream=stream,key=key):
                changed=copy.deepcopy(self.record());changed[stream][index][key]=value;self.deny(changed)

    def test_empty_or_wrong_inventory_rejected(self):
        self.deny(([],[],[]))
        s=self.record()
        for ids in ([],s[2]*2,['not-uuid'],[None]):self.deny((s[0],s[1],ids))

    def test_sql_after_close_not_inferred_but_sql_after_terminal_rejected(self):
        s=self.record(body_error=ValueError());extra=copy.deepcopy(s[0][2:4])
        for r in extra:r['ordinal']=4
        s[0].extend(extra);self.deny(s)

    def test_nested_begin_and_missing_transaction_terminal(self):
        for kind in ('BEGIN','select other'):
            s=self.record();h=hashlib.sha256(kind.encode()).hexdigest()
            for r in s[0][-2:]:r['template_sha256']=h
            self.deny(s)

    def test_failed_query_cannot_be_followed_by_commit(self):
        s=self.record();s[0][3]['confirmed']=False;self.deny(s)

    def test_observer_failure_after_commit_keeps_both_driver_outcomes(self):
        db=DB();sql=[];life=[]
        def observer(e):
            sql.append(e)
            if e['ordinal']==2 and e['phase']=='completed':raise ValueError('recorder')
        with self.assertRaises(ValueError):
            with transaction(lambda:db,observer,'fixture',lifecycle_observer=life.append):pass
        r=self.result((sql,life,[life[0]['session_id']]))
        self.assertEqual(r['sessions'][0]['commit'],'driver_returned')
        self.assertEqual(r['sessions'][0]['rollback'],'driver_returned')
        self.assertIsNone(r['server_commit_confirmed'])


if __name__=='__main__':unittest.main()
