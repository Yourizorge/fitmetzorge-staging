"""Eindreview 2026-12-20: online the pools must stay under the Supabase pooler limit and survive dropped idle connections."""
import threading,time,unittest
from psycopg.pq import TransactionStatus
import durable_speed as S
from store import Denied


class FakeConn:
    def __init__(self,log):self.closed=False;self.broken=False;self.dead=False;self.log=log;self.info=type('I',(),{'transaction_status':TransactionStatus.IDLE})()
    def execute(self,sql,*a):
        if self.dead:raise OSError('server closed the connection')
        self.log.append(sql);return self
    def close(self):self.closed=True


class PoolLimits(unittest.TestCase):
    def test_max_open_caps_concurrent_connections(self):
        made=[];pool=S.ConnectionPool(lambda:made.append(FakeConn([])) or made[-1],size=2,max_open=2,wait=0.2)
        a=pool.connect();b=pool.connect()
        t=time.monotonic()
        with self.assertRaisesRegex(Denied,'db_busy'):pool.connect()
        self.assertGreaterEqual(time.monotonic()-t,0.15);self.assertEqual(len(made),2)
        a.close()
        c=pool.connect();self.assertEqual(len(made),2)   # reused, no third connection
        c.close();b.close()

    def test_waiting_request_gets_the_released_connection(self):
        pool=S.ConnectionPool(lambda:FakeConn([]),size=1,max_open=1,wait=2)
        a=pool.connect();got=[]
        th=threading.Thread(target=lambda:got.append(pool.connect()));th.start()
        time.sleep(0.1);a.close();th.join(3)
        self.assertEqual(len(got),1)

    def test_idle_connection_dropped_by_the_server_is_replaced(self):
        made=[];now=[1000.0]
        pool=S.ConnectionPool(lambda:made.append(FakeConn([])) or made[-1],size=2,clock=lambda:now[0])
        pool.connect().close()
        made[0].dead=True;now[0]+=120   # pooler closed it while idle
        pool.connect().close()
        self.assertEqual(len(made),2);self.assertTrue(made[0].closed)

    def test_store_sessions_honour_the_cap_too(self):
        pool=S.StoreConnections(lambda:FakeConn([]),size=1,max_open=1,wait=0.1)
        with pool.connect(autocommit=True):
            with self.assertRaisesRegex(Denied,'db_busy'):
                with pool.connect(autocommit=True):pass


    def test_online_pools_stay_under_the_supabase_pooler_limit(self):
        import hosted_backend as H
        self.assertLessEqual(sum(m for _,m in H.HOSTED_POOLS.values()),12)   # session pooler: 15 per user on small compute

    def test_old_and_new_instance_fit_together_during_a_deploy(self):
        # Render starts the new version while the old one still runs (zero-downtime deploy). Both share the
        # pooler's 15 connections; with 11 each the new one got none and the deploy failed (2026-12-23).
        import hosted_backend as H
        self.assertLessEqual(2*sum(m for _,m in H.HOSTED_POOLS.values()),15)
        for size,max_open in H.HOSTED_POOLS.values():self.assertLessEqual(size,max_open)

if __name__=='__main__':unittest.main()
