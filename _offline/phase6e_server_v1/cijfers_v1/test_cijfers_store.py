"""cijfers_v1 persistence against the REAL loopback PostgreSQL 17.

Own disposable database fmz_staging_lokaal_test_cijfers (dropped/recreated).
Synthetic data only. Run from _offline/phase6e_server_v1:
    py -3.13 -m unittest cijfers_v1.test_cijfers_store -v
"""
import json,pathlib,sys,unittest
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import cijfers_store as G

DB='fmz_staging_lokaal_test_cijfers'
A='00000000-0000-4000-8000-0000000c1f00'


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def store():return G.CijfersStore(L.dsn_for(L.read_env(),DB))


def call(s,**x):return json.loads(s.handle_line(json.dumps({'cijfers':1,'id':7,**x})))


class CijfersStore(unittest.TestCase):
    def test_migration_own_schema_once(self):
        s=store()
        self.assertFalse(s.ensure())
        with s.connect(autocommit=True) as db:
            tables={r['table_name'] for r in db.execute("select table_name from information_schema.tables where table_schema='fmz_cijfers_local'")}
        self.assertEqual(tables,{'migrations','docs'})

    def test_put_load_list_and_conflict(self):
        s=store()
        self.assertEqual(call(s,op='put',key=A,revision=0,doc={'revision':1,'pauses':[]}),{'cijfers':1,'id':7,'ok':True,'revision':1})
        self.assertEqual(call(s,op='put',key=A,revision=0,doc={'revision':1})['code'],'store_conflict')
        self.assertEqual(call(s,op='load',key=A)['doc']['revision'],1)
        self.assertEqual(call(s,op='load',key='__owner__')['code'],'request_invalid')
        self.assertIn(A,[d['key'] for d in call(s,op='list')['docs']])

    def test_db_size_is_a_positive_byte_count(self):
        r=call(store(),op='db_size')
        self.assertTrue(r['ok'])
        self.assertIsInstance(r['bytes'],int)
        self.assertGreater(r['bytes'],0)

    def test_bad_key_and_other_tags(self):
        s=store()
        self.assertEqual(call(s,op='load',key='../etc')['code'],'request_invalid')
        self.assertIsNone(s.handle_line(json.dumps({'growth':1,'id':1,'op':'load'})))
