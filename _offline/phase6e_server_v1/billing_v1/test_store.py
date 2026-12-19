"""billing_v1 persistence against the REAL loopback PostgreSQL 17.

Own disposable database fmz_staging_lokaal_test_billing (dropped/recreated).
Synthetic actors only. Run from _offline/phase6e_server_v1:
    py -3.13 -m unittest billing_v1.test_store -v
"""
import json,pathlib,sys,unittest,uuid
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import billing_store as B

DB='fmz_staging_lokaal_test_billing'


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def dsn():return L.dsn_for(L.read_env(),DB)


def put(store,actor,revision,doc,events=(),customers=()):
    return json.loads(store.handle_line(json.dumps({'billing':1,'id':1,'op':'put','actor':actor,'revision':revision,'doc':doc,'events':list(events),'customers':list(customers)})))


class BillingStore(unittest.TestCase):
    def test_migration_own_schema_once(self):
        s=B.BillingStore(dsn())
        self.assertFalse(s.ensure())
        with s.connect(autocommit=True) as db:
            tables={r['table_name'] for r in db.execute("select table_name from information_schema.tables where table_schema='fmz_billing_local'")}
        self.assertEqual(tables,{'migrations','members','events','customers'})

    def test_revision_conflict(self):
        s=B.BillingStore(dsn());a='probe-'+uuid.uuid4().hex[:8]
        self.assertEqual(put(s,a,0,{'revision':1,'trial':None}),{'billing':1,'id':1,'ok':True,'revision':1})
        self.assertEqual(put(s,a,0,{'revision':1})['code'],'store_conflict')
        loaded=json.loads(s.handle_line(json.dumps({'billing':1,'id':2,'op':'load','actor':a})))
        self.assertEqual(loaded['state']['revision'],1)

    def test_put_is_one_transaction(self):
        s=B.BillingStore(dsn());a='probe-'+uuid.uuid4().hex[:8];e='evt_'+uuid.uuid4().hex
        self.assertTrue(put(s,a,0,{'revision':1},events=[e])['ok'])
        b='probe-'+uuid.uuid4().hex[:8]
        # Duplicate event id: nothing of b's put is written.
        self.assertEqual(put(s,b,0,{'revision':1,'x':1},events=[e])['code'],'store_conflict')
        loaded=json.loads(s.handle_line(json.dumps({'billing':1,'id':3,'op':'load','actor':b})))
        self.assertIsNone(loaded['state'])

    def test_customer_index_and_list(self):
        s=B.BillingStore(dsn());a='probe-'+uuid.uuid4().hex[:8];c='cus_'+uuid.uuid4().hex[:8]
        self.assertTrue(put(s,a,0,{'revision':1},customers=[c])['ok'])
        r=json.loads(s.handle_line(json.dumps({'billing':1,'id':4,'op':'actor_for_customer','customer':c})))
        self.assertEqual(r['actor'],a)
        listed=json.loads(s.handle_line(json.dumps({'billing':1,'id':5,'op':'list'})))
        self.assertIn(a,[x['actor'] for x in listed['members']])

    def test_customer_replaced_in_sandbox(self):
        # Stripe sandbox: a simulator customer id is replaced by a real one (customer_replace).
        s=B.BillingStore(dsn());a='probe-'+uuid.uuid4().hex[:8];old='cus_'+uuid.uuid4().hex[:8];new='cus_'+uuid.uuid4().hex[:8]
        self.assertTrue(put(s,a,0,{'revision':1,'customer':old},customers=[old])['ok'])
        self.assertTrue(put(s,a,1,{'revision':2,'customer':new},customers=[new])['ok'])
        r=json.loads(s.handle_line(json.dumps({'billing':1,'id':6,'op':'actor_for_customer','customer':new})))
        self.assertEqual(r['actor'],a)
        loaded=json.loads(s.handle_line(json.dumps({'billing':1,'id':7,'op':'load','actor':a})))
        self.assertEqual(loaded['state']['customer'],new)
        # Never another member's customer, never without the document saying so.
        o='probe-'+uuid.uuid4().hex[:8];theirs='cus_'+uuid.uuid4().hex[:8]
        self.assertTrue(put(s,o,0,{'revision':1,'customer':theirs},customers=[theirs])['ok'])
        self.assertEqual(put(s,a,2,{'revision':3,'customer':theirs},customers=[theirs])['code'],'store_conflict')
        self.assertEqual(put(s,a,2,{'revision':3,'customer':new},customers=['cus_other1'])['code'],'store_conflict')

    def test_ignores_other_lines(self):
        s=B.BillingStore(dsn())
        self.assertIsNone(s.handle_line('{"youri":1,"id":1,"op":"load"}'))
        self.assertIsNone(s.handle_line('not json'))


if __name__=='__main__':unittest.main()
