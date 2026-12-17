"""geld_v1 persistence against the REAL loopback PostgreSQL 17.

Own disposable database fmz_staging_lokaal_test_geld (dropped/recreated).
Synthetic data only. Run from _offline/phase6e_server_v1:
    py -3.13 -m unittest geld_v1.test_geld_store -v
"""
import base64,json,pathlib,sys,unittest
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import geld_store as G

DB='fmz_staging_lokaal_test_geld'


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def store():return G.GeldStore(L.dsn_for(L.read_env(),DB))


def call(s,**x):return json.loads(s.handle_line(json.dumps({'geld':1,'id':1,**x})))


class GeldStore(unittest.TestCase):
    def test_migration_own_schema_once(self):
        s=store()
        self.assertFalse(s.ensure())
        with s.connect(autocommit=True) as db:
            tables={r['table_name'] for r in db.execute("select table_name from information_schema.tables where table_schema='fmz_geld_local'")}
        self.assertEqual(tables,{'migrations','docs','files'})

    def test_put_load_and_conflict(self):
        s=store()
        self.assertEqual(call(s,op='put',key='y2031',revision=0,doc={'revision':1,'entries':[]}),{'geld':1,'id':1,'ok':True,'revision':1})
        self.assertEqual(call(s,op='put',key='y2031',revision=0,doc={'revision':1})['code'],'store_conflict')
        self.assertEqual(call(s,op='load',key='y2031')['doc']['revision'],1)
        self.assertIsNone(call(s,op='load',key='y2032')['doc'])
        self.assertIn(2031,call(s,op='years')['years'])
        self.assertEqual(call(s,op='load',key='other')['code'],'request_invalid')

    def test_files(self):
        s=store();data=base64.b64encode(b'%PDF-1.4 test').decode()
        r=call(s,op='file_put',name='bon.pdf',mime='application/pdf',data=data)
        self.assertTrue(r['ok'])
        self.assertEqual(r['id'],1)  # the pipe matches replies on the request id: the file id may not overwrite it
        got=call(s,op='file_get',file=r['file'])
        self.assertEqual((got['name'],got['mime'],got['data']),('bon.pdf','application/pdf',data))
        big=base64.b64encode(b'x'*(6*1024*1024)).decode()
        self.assertEqual(call(s,op='file_put',name='big.jpg',mime='image/jpeg',data=big)['code'],'file_invalid')
        self.assertEqual(call(s,op='file_put',name='x.exe',mime='application/x-msdownload',data='AA==')['code'],'file_invalid')
        self.assertEqual(call(s,op='file_get',file='nope')['code'],'not_found')

    def test_ignores_other_lines(self):
        s=store()
        self.assertIsNone(s.handle_line('{"billing":1,"id":1,"op":"load"}'))
        self.assertIsNone(s.handle_line('not json'))


if __name__=='__main__':unittest.main()
