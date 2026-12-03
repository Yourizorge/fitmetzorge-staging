import unittest
from protocol import transaction,Session,secondary_failures

class Connection:
    def __init__(self,fail=()):self.calls=[];self.fail=fail;self.closed=False
    def execute(self,query,parameters=None):
        self.calls.append(query)
        if query in self.fail:raise RuntimeError('synthetic_failure')
        return object()
    def close(self):self.closed=True

class Tests(unittest.TestCase):
    def test_commit_and_no_parameter_logging(self):
        db=Connection();events=[]
        with transaction(lambda:db,events.append,'execute') as session:
            session.execute('select %s',['private-synthetic-value'])
        self.assertEqual(db.calls,['BEGIN','select %s','COMMIT'])
        self.assertNotIn('private-synthetic-value',str(events))
        self.assertNotIn('select %s',str(events))
        self.assertEqual(len({x['call_id'] for x in events}),1)
        self.assertTrue(db.closed)
    def test_sql_failure_rolls_back_once(self):
        db=Connection(['select broken']);events=[]
        with self.assertRaises(RuntimeError):
            with transaction(lambda:db,events.append,'execute') as session:session.execute('select broken')
        self.assertEqual(db.calls,['BEGIN','select broken','ROLLBACK'])
        self.assertFalse(events[3]['confirmed']);self.assertTrue(db.closed)
    def test_domain_failure_rolls_back(self):
        db=Connection()
        with self.assertRaises(ValueError):
            with transaction(lambda:db,None,'execute'):raise ValueError('synthetic')
        self.assertEqual(db.calls,['BEGIN','ROLLBACK']);self.assertTrue(db.closed)
    def test_failed_commit_or_begin_attempts_rollback(self):
        for fault in ('BEGIN','COMMIT'):
            db=Connection([fault]);events=[]
            with self.assertRaises(RuntimeError):
                with transaction(lambda:db,events.append,'execute'):pass
            self.assertEqual(db.calls[-1],'ROLLBACK');self.assertTrue(db.closed)
    def test_failed_rollback_remains_unconfirmed(self):
        db=Connection(['ROLLBACK']);events=[]
        with self.assertRaisesRegex(ValueError,'original'):
            with transaction(lambda:db,events.append,'execute'):raise ValueError('original')
        self.assertFalse(events[-1]['confirmed']);self.assertTrue(db.closed)

class PreservePrimary(unittest.TestCase):
    class DB:
        def __init__(self,fail=None,close_error=None):
            self.fail=fail or {};self.close_error=close_error;self.calls=[];self.closes=0
        def execute(self,query,parameters=None):
            self.calls.append(query)
            if query in self.fail:raise self.fail[query]
            return object()
        def close(self):
            self.closes+=1
            if self.close_error:raise self.close_error

    def test_domain_failure_survives_rollback_and_close_failures(self):
        original=ValueError('private primary text')
        db=self.DB({'ROLLBACK':RuntimeError('private rollback')},OSError('private close'))
        with self.assertRaises(ValueError) as caught:
            with transaction(lambda:db,None,'fixture'):raise original
        self.assertIs(caught.exception,original)
        self.assertEqual(db.calls,['BEGIN','ROLLBACK']);self.assertEqual(db.closes,1)
        self.assertEqual(secondary_failures(original),(
            {'phase':'rollback','class':'RuntimeError'},
            {'phase':'connection_close','class':'OSError'}))
        self.assertNotIn('private',str(secondary_failures(original)))

    def test_sql_failure_survives_completed_observer_failure(self):
        original=ValueError('private SQL failure');events=[]
        db=self.DB({'select fault':original})
        def observer(e):
            events.append(e)
            if e['phase']=='completed':raise RuntimeError('private observer')
        with self.assertRaises(ValueError) as caught:
            Session(db,observer,'fixture').execute('select fault',['private value'])
        self.assertIs(caught.exception,original)
        self.assertEqual(db.calls,['select fault'])
        self.assertEqual(secondary_failures(original),({'phase':'observer_completed','class':'RuntimeError'},))
        self.assertFalse(events[-1]['confirmed']);self.assertNotIn('private',str(events))

    def test_successful_query_failed_observer_is_still_failure_not_silent_success(self):
        failure=RuntimeError('observer');db=self.DB()
        def observer(e):
            if e['phase']=='completed':raise failure
        with self.assertRaises(RuntimeError) as caught:
            Session(db,observer,'fixture').execute('select harmless')
        self.assertIs(caught.exception,failure)
        self.assertEqual(db.calls,['select harmless'])

    def test_started_observer_failure_prevents_query_dispatch(self):
        failure=RuntimeError('observer');db=self.DB()
        def observer(e):raise failure
        with self.assertRaises(RuntimeError) as caught:
            Session(db,observer,'fixture').execute('select forbidden')
        self.assertIs(caught.exception,failure);self.assertEqual(db.calls,[])

    def test_successful_commit_close_failure_is_error_and_never_replayed(self):
        close_error=OSError('unknown close');db=self.DB(close_error=close_error)
        with self.assertRaises(OSError) as caught:
            with transaction(lambda:db,None,'fixture') as session:session.execute('update synthetic')
        self.assertIs(caught.exception,close_error)
        self.assertEqual(db.calls,['BEGIN','update synthetic','COMMIT'])
        self.assertEqual(db.closes,1);self.assertEqual(secondary_failures(close_error),())

    def test_commit_failure_remains_primary_without_assuming_no_commit(self):
        primary=TimeoutError('commit outcome unknown')
        db=self.DB({'COMMIT':primary,'ROLLBACK':OSError('rollback')},RuntimeError('close'))
        with self.assertRaises(TimeoutError) as caught:
            with transaction(lambda:db,None,'fixture'):pass
        self.assertIs(caught.exception,primary)
        self.assertEqual(db.calls,['BEGIN','COMMIT','ROLLBACK']);self.assertEqual(db.closes,1)
        self.assertEqual([x['phase'] for x in secondary_failures(primary)],['rollback','connection_close'])

    def test_session_transaction_preserves_failure_and_does_not_close_borrowed_connection(self):
        primary=ValueError('domain');db=self.DB({'ROLLBACK':OSError('rollback')})
        with self.assertRaises(ValueError) as caught:
            with Session(db,None,'fixture').transaction():raise primary
        self.assertIs(caught.exception,primary);self.assertEqual(db.closes,0)
        self.assertEqual(db.calls,['BEGIN','ROLLBACK'])
        self.assertEqual(secondary_failures(primary),({'phase':'rollback','class':'OSError'},))

    def test_interrupt_rolls_back_and_closes_without_replacing_primary(self):
        for error in (KeyboardInterrupt(),SystemExit(3)):
            db=self.DB({'ROLLBACK':RuntimeError('rollback')},OSError('close'))
            with self.subTest(error=type(error).__name__),self.assertRaises(type(error)) as caught:
                with transaction(lambda:db,None,'fixture'):raise error
            self.assertIs(caught.exception,error)
            self.assertEqual(db.calls,['BEGIN','ROLLBACK']);self.assertEqual(db.closes,1)

    def test_query_interrupt_survives_observer_interrupt(self):
        primary=KeyboardInterrupt();db=self.DB({'select fault':primary})
        def observer(e):
            if e['phase']=='completed':raise SystemExit(4)
        with self.assertRaises(KeyboardInterrupt) as caught:
            Session(db,observer,'fixture').execute('select fault')
        self.assertIs(caught.exception,primary)
        self.assertEqual(secondary_failures(primary),({'phase':'observer_completed','class':'SystemExit'},))

    def test_readonly_exception_metadata_keeps_identity_and_sanitized_secondary(self):
        class ReadonlyError(Exception):
            def __setattr__(self,key,value):
                # Python/contextlib must still maintain the native traceback.
                if key=='__traceback__':return super().__setattr__(key,value)
                raise RuntimeError('readonly')
        primary=ReadonlyError('sensitive');db=self.DB(close_error=OSError('sensitive'))
        with self.assertRaises(ReadonlyError) as caught:
            with transaction(lambda:db,None,'fixture'):raise primary
        self.assertIs(caught.exception,primary)
        self.assertEqual(secondary_failures(primary),({'phase':'connection_close','class':'OSError'},))

    def test_begin_failure_and_session_interrupt_keep_primary(self):
        primary=TimeoutError('begin outcome unknown')
        db=self.DB({'BEGIN':primary},OSError('close'))
        with self.assertRaises(TimeoutError) as caught:
            with transaction(lambda:db,None,'fixture'):self.fail('body entered')
        self.assertIs(caught.exception,primary)
        self.assertEqual(db.calls,['BEGIN','ROLLBACK']);self.assertEqual(db.closes,1)
        interrupt=KeyboardInterrupt();db=self.DB({'ROLLBACK':OSError('rollback')})
        with self.assertRaises(KeyboardInterrupt) as caught:
            with Session(db,None,'fixture').transaction():raise interrupt
        self.assertIs(caught.exception,interrupt);self.assertEqual(db.closes,0)
        self.assertEqual(secondary_failures(interrupt),({'phase':'rollback','class':'OSError'},))

    def test_observer_failure_after_commit_remains_unconfirmed_not_retried(self):
        primary=RuntimeError('receipt failed');db=self.DB()
        def observer(e):
            if e['ordinal']==2 and e['phase']=='completed':raise primary
        with self.assertRaises(RuntimeError) as caught:
            with transaction(lambda:db,observer,'fixture'):pass
        self.assertIs(caught.exception,primary)
        self.assertEqual(db.calls,['BEGIN','COMMIT','ROLLBACK']);self.assertEqual(db.closes,1)

class LifecycleTests(unittest.TestCase):
    def test_opt_in_preserves_sql_shape_count_and_binds_session(self):
        db=Connection();sql=[];life=[]
        with transaction(lambda:db,sql.append,'fixture',lifecycle_observer=life.append) as session:
            session.execute('select %s',['do-not-record'])
        self.assertEqual(len(sql),6);self.assertEqual(len(life),4)
        self.assertEqual({r['call_id'] for r in sql},{r['session_id'] for r in life})
        for row in sql:
            self.assertEqual(set(row),{'call_id','operation','ordinal','template_sha256','confirmed','phase'} |
                             ({'duration_ms'} if row['phase']=='completed' else set()))
        self.assertEqual(sum(r['phase']=='started' for r in sql),3)
        self.assertFalse(any(r['phase']=='started' for r in life))
        self.assertNotIn('do-not-record',str(sql+life))

    def test_failed_connect_is_paired_without_sql_or_new_attempt(self):
        life=[];sql=[];calls=[];primary=TimeoutError('secret')
        def connect():calls.append(1);raise primary
        with self.assertRaises(TimeoutError) as caught:
            with transaction(connect,sql.append,'fixture',lifecycle_observer=life.append):pass
        self.assertIs(caught.exception,primary);self.assertEqual(calls,[1]);self.assertEqual(sql,[])
        self.assertEqual(life[-1]['error_category'],'timeout');self.assertNotIn('secret',str(life))

    def test_connect_start_observer_failure_prevents_connect(self):
        calls=[]
        def observer(e):raise ValueError('recorder')
        with self.assertRaises(ValueError):
            with transaction(lambda:calls.append(1),None,'fixture',lifecycle_observer=observer):pass
        self.assertEqual(calls,[])

    def test_connect_complete_observer_failure_still_closes(self):
        db=PreservePrimary.DB();primary=ValueError('recorder');events=[]
        def observer(e):
            events.append(e)
            if e['event']=='connect' and e['phase']=='lifecycle_completed':raise primary
        with self.assertRaises(ValueError) as caught:
            with transaction(lambda:db,None,'fixture',lifecycle_observer=observer):pass
        self.assertIs(caught.exception,primary);self.assertEqual(db.calls,[]);self.assertEqual(db.closes,1)
        self.assertEqual(events[-1]['event'],'close')

    def test_failed_connect_survives_observer_failure(self):
        primary=KeyboardInterrupt()
        def connect():raise primary
        def observer(e):
            if e['phase']=='lifecycle_completed':raise SystemExit(4)
        with self.assertRaises(KeyboardInterrupt) as caught:
            with transaction(connect,None,'fixture',lifecycle_observer=observer):pass
        self.assertIs(caught.exception,primary)
        self.assertEqual(secondary_failures(primary),({'phase':'connect_observer_completed','class':'SystemExit'},))

    def test_close_start_failure_does_not_skip_driver_close(self):
        db=PreservePrimary.DB();events=[];primary=RuntimeError('observer')
        def observer(e):
            events.append(e)
            if e['event']=='close' and e['phase']=='lifecycle_started':raise primary
        with self.assertRaises(RuntimeError) as caught:
            with transaction(lambda:db,None,'fixture',lifecycle_observer=observer):pass
        self.assertIs(caught.exception,primary);self.assertEqual(db.closes,1)
        self.assertEqual(db.calls,['BEGIN','COMMIT']);self.assertEqual(events[-1]['outcome'],'driver_returned')

    def test_close_driver_and_end_observer_failure_remain_distinct(self):
        primary=OSError('private close');db=PreservePrimary.DB(close_error=primary);events=[]
        def observer(e):
            events.append(e)
            if e['event']=='close' and e['phase']=='lifecycle_completed':raise ValueError('private observer')
        with self.assertRaises(OSError) as caught:
            with transaction(lambda:db,None,'fixture',lifecycle_observer=observer):pass
        self.assertIs(caught.exception,primary);self.assertEqual(db.closes,1)
        self.assertEqual(events[-1]['outcome'],'raised');self.assertEqual(events[-1]['error_category'],'io')
        self.assertEqual(secondary_failures(primary),({'phase':'close_observer_completed','class':'ValueError'},))

    def test_body_primary_survives_lifecycle_close_interrupt(self):
        db=PreservePrimary.DB();primary=ValueError('body')
        def observer(e):
            if e['event']=='close':raise KeyboardInterrupt()
        with self.assertRaises(ValueError) as caught:
            with transaction(lambda:db,None,'fixture',lifecycle_observer=observer):raise primary
        self.assertIs(caught.exception,primary);self.assertEqual(db.closes,1)
        self.assertEqual(db.calls,['BEGIN','ROLLBACK'])
        self.assertEqual(secondary_failures(primary)[0],{'phase':'connection_close','class':'KeyboardInterrupt'})


if __name__=='__main__':unittest.main()
