"""Speed-ups for the durable LOCAL app: persistent domain workers and a connection pool.

No database needed: the pool is tested with a fake connection.
Run from this directory:  py -3.13 -m unittest test_durable_speed -v
"""
import json,os,pathlib,subprocess,unittest
from psycopg.pq import TransactionStatus
import durable_speed as S
from store import Denied

HERE=pathlib.Path(__file__).resolve().parent
NODE=os.environ.get('FMZ_NODE','node')


def one_shot(payload):
    """Reference: the original one-process-per-call worker.cjs."""
    r=subprocess.run([NODE,str(HERE/'worker.cjs')],input=payload,capture_output=True,text=True,timeout=10)
    return json.loads(r.stdout)


class DomainWorkersTest(unittest.TestCase):
    def setUp(self):self.w=S.DomainWorkers(NODE,HERE/'domain_worker.cjs',size=2)
    def tearDown(self):self.w.close()

    def test_same_replies_as_worker_cjs(self):
        for payload in [{'op':'initial','route':'A'},{'op':'initial','route':'B'},{'op':'registration_initial','scenario':'nope'},{'op':'magic'}]:
            raw=json.dumps(payload)
            self.assertEqual(json.loads(self.w.call(raw)),one_shot(raw),payload)
        state=one_shot(json.dumps({'op':'initial','route':'A'}))['value']
        raw=json.dumps({'op':'view','state':state})
        self.assertEqual(json.loads(self.w.call(raw)),one_shot(raw))

    def test_domain_contract_values_and_errors(self):
        dom=S.domain_with(self.w)
        self.assertEqual(dom('initial',route='A'),one_shot(json.dumps({'op':'initial','route':'A'}))['value'])
        with self.assertRaises(Denied) as e:dom('magic')
        self.assertEqual(str(e.exception),'operation')

    def test_recovers_after_a_worker_dies(self):
        raw=json.dumps({'op':'initial','route':'A'});first=self.w.call(raw)
        for proc in self.w.processes():proc.kill()
        self.assertEqual(self.w.call(raw),first)

    # Traag inloggen (r3): de eerste /api/today na een (her)start wachtte op het opstarten van Node
    # (~0,5-2 s per worker). warm() start ze vooraf en laat ze hun code laden.
    def test_warm_starts_every_worker_once_and_calls_reuse_them(self):
        self.w.warm()
        self.assertEqual(self.w.started,2)
        self.assertTrue(all(p.poll() is None for p in self.w.processes()))
        raw=json.dumps({'op':'initial','route':'A'})
        self.assertEqual(json.loads(self.w.call(raw)),one_shot(raw))
        self.w.warm();self.assertEqual(self.w.started,2)

    def test_many_calls_reuse_the_workers(self):
        raw=json.dumps({'op':'initial','route':'A'})
        for _ in range(20):self.w.call(raw)
        self.assertLessEqual(self.w.started,2)


class FakeInfo:
    def __init__(self):self.transaction_status=TransactionStatus.IDLE
class FakeConn:
    def __init__(self):self.info=FakeInfo();self.closed=False;self.broken=False;self.sql=[];self.prepare_threshold=5
    def execute(self,q,p=None):
        if self.closed:raise RuntimeError('closed')
        self.sql.append(q);return self
    def close(self):self.closed=True


class PoolTest(unittest.TestCase):
    def setUp(self):
        self.made=[];self.pool=S.ConnectionPool(lambda:self.made.append(FakeConn()) or self.made[-1],size=2)

    def test_reuses_a_clean_idle_connection_after_discard_all(self):
        a=self.pool.connect();a.execute('select 1');a.close()
        self.assertEqual(self.made[0].sql[-1],'DISCARD ALL');self.assertFalse(self.made[0].closed)
        b=self.pool.connect();b.execute('select 2')
        self.assertEqual(len(self.made),1)

    def test_pooled_connections_never_prepare_statements(self):
        # DISCARD ALL drops server-side prepared statements while psycopg still thinks
        # they exist ("prepared statement _pg3_0 does not exist"), so a pooled
        # connection must not auto-prepare at all.
        self.made=[];self.pool=S.ConnectionPool(lambda:self.made.append(FakeConn()) or self.made[-1],size=2)
        self.pool.connect().close()
        self.assertIsNone(self.made[0].prepare_threshold)
        s=S.StoreConnections(lambda:self.made.append(FakeConn()) or self.made[-1],size=2)
        with s.connect(autocommit=True) as db:db.execute('select 1')
        self.assertIsNone(self.made[-1].prepare_threshold)

    def test_never_reuses_a_connection_left_in_a_transaction_or_broken(self):
        a=self.pool.connect();self.made[0].info.transaction_status=TransactionStatus.INERROR;a.close()
        self.assertTrue(self.made[0].closed)
        b=self.pool.connect();self.made[1].broken=True;b.close()
        self.assertTrue(self.made[1].closed)
        self.pool.connect();self.assertEqual(len(self.made),3)

    def test_handle_is_dead_after_close_and_pool_is_capped(self):
        a=self.pool.connect();a.close()
        with self.assertRaises(Exception):a.execute('select 1')
        hs=[self.pool.connect() for _ in range(3)]
        for h in hs:h.close()
        self.assertEqual(sum(not c.closed for c in self.made),2)

    def test_warm_opens_idle_connections_within_the_caps(self):
        self.pool.warm()
        self.assertEqual(len(self.made),2)
        self.pool.connect().close();self.assertEqual(len(self.made),2)
        capped=S.ConnectionPool(lambda:self.made.append(FakeConn()) or self.made[-1],size=4,max_open=3)
        capped.warm();self.assertEqual(len(self.made),5)
        held=[capped.connect() for _ in range(3)]
        for h in held:h.close()
        self.assertEqual(len(self.made),5)
        broken=S.ConnectionPool(lambda:(_ for _ in ()).throw(OSError('down')),size=2)
        broken.warm()   # a database that is not there yet must not stop the start

    def test_close_all(self):
        a=self.pool.connect();a.close();self.pool.close_all()
        self.assertTrue(all(c.closed for c in self.made))


class TxConn(FakeConn):
    def __init__(self):super().__init__();self.log=[]
    def transaction(self):
        conn=self
        class Tx:
            def __enter__(s):conn.log.append('begin');conn.info.transaction_status=TransactionStatus.INTRANS
            def __exit__(s,t,e,tb):conn.log.append('rollback' if t else 'commit');conn.info.transaction_status=TransactionStatus.IDLE;return False
        return Tx()


class StoreConnectionsTest(unittest.TestCase):
    def setUp(self):
        self.made=[];self.sc=S.StoreConnections(lambda:self.made.append(TxConn()) or self.made[-1],size=3)

    def test_default_mode_is_one_transaction_like_psycopg(self):
        with self.sc.connect() as db:db.execute('insert 1')
        self.assertEqual(self.made[0].log,['begin','commit']);self.assertEqual(self.made[0].sql[-1],'DISCARD ALL')
        with self.assertRaises(ValueError):
            with self.sc.connect() as db:db.execute('insert 2');raise ValueError('x')
        self.assertEqual(self.made[0].log[-1],'rollback');self.assertEqual(len(self.made),1)

    def test_autocommit_mode_and_inner_transactions(self):
        with self.sc.connect(autocommit=True) as db:
            db.execute('select 1')
            with db.transaction():db.execute('update')
        self.assertEqual(self.made[0].log,['begin','commit'])
        with self.sc.connect(autocommit=True) as db:db.execute('select 2')
        self.assertEqual(len(self.made),1)

    def test_parallel_connections_get_their_own_handle(self):
        a=self.sc.connect();b=self.sc.connect()
        with a as x,b as y:self.assertIsNot(x._conn,y._conn)


class WarmUpTest(unittest.TestCase):
    def test_warm_up_runs_in_the_background_and_survives_failures(self):
        import threading
        done=threading.Event();seen=[]
        class Bad:
            def warm(self):seen.append('bad');raise OSError('down')
        class Good:
            def warm(self):seen.append('good');done.set()
        t=S.warm_up(Bad(),None,Good())
        self.assertTrue(t.daemon);self.assertTrue(done.wait(5));t.join(5)
        self.assertEqual(seen,['bad','good'])


class LinesTest(unittest.TestCase):
    def test_lines_run_side_by_side_and_every_reply_is_written(self):
        import threading,time
        out=[];gate=threading.Barrier(3,timeout=5)
        def slow(line):
            if line.startswith('{"x"'):gate.wait();return line.strip()+'!'
            return None
        S.serve_lines(iter(['{"x":1}\n','{"x":2}\n','{"x":3}\n','junk\n']),[slow],out.append,workers=4)
        self.assertEqual(sorted(out),['{"x":1}!','{"x":2}!','{"x":3}!'])


if __name__=='__main__':unittest.main()
