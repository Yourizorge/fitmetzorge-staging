"""fotocheck_v1 persistence against the REAL loopback PostgreSQL 17.

Own disposable database fmz_staging_lokaal_test_fotocheck (dropped/recreated). Synthetic data only.
    py -3.13 -m unittest fotocheck_v1.test_fotocheck_store -v
"""
import base64,json,pathlib,sys,unittest
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import fotocheck_store as F

DB='fmz_staging_lokaal_test_fotocheck'
A='11111111-1111-4111-8111-111111111111'
B='22222222-2222-4222-8222-222222222222'
DAY=86400000
BLOB=base64.b64encode(b'F1'+b'x'*60).decode()
PH=[{'pose':p,'mime':'image/webp','blob':BLOB} for p in ('front','side','back')]


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def store():return F.FotocheckStore(L.dsn_for(L.read_env(),DB))


def call(s,**x):return json.loads(s.handle_line(json.dumps({'fotocheck':1,'id':3,**x})))


class FotocheckStore(unittest.TestCase):
    def setUp(self):
        s=store()
        for m in (A,B):call(s,op='consent_set',member=m,version=None)

    def test_needs_consent_and_three_poses(self):
        s=store()
        self.assertEqual(call(s,op='set_put',member=A,set='fs-aaaaaa1',at=1,photos=PH)['code'],'no_consent')
        call(s,op='consent_set',member=A,version='fotocheck-1',at=1)
        self.assertEqual(call(s,op='set_put',member=A,set='fs-aaaaaa1',at=1,photos=PH[:2])['code'],'photo_invalid')
        self.assertEqual(call(s,op='set_put',member=A,set='fs-aaaaaa1',at=1,photos=[PH[0]]*3)['code'],'photo_invalid')
        plain=[dict(p,blob=base64.b64encode(b'\xff\xd8'+b'x'*60).decode()) for p in PH]
        self.assertEqual(call(s,op='set_put',member=A,set='fs-aaaaaa1',at=1,photos=plain)['code'],'photo_invalid')
        self.assertTrue(call(s,op='set_put',member=A,set='fs-aaaaaa1',at=1,photos=PH)['ok'])

    def test_other_member_sees_nothing(self):
        s=store()
        for m in (A,B):call(s,op='consent_set',member=m,version='fotocheck-1',at=1)
        call(s,op='set_put',member=A,set='fs-aaaaaa2',at=1,photos=PH)
        self.assertEqual(call(s,op='photo_get',member=B,set='fs-aaaaaa2',pose='front')['code'],'not_found')
        self.assertEqual(call(s,op='set_list',member=B)['sets'],[])
        self.assertEqual(call(s,op='review_put',member=B,set='fs-aaaaaa2',prev=None,at=1,review={'a':1})['code'],'not_found')
        self.assertEqual(call(s,op='photo_get',member=A,set='fs-aaaaaa2',pose='front')['blob'],BLOB)

    def test_withdraw_deletes_everything(self):
        s=store()
        call(s,op='consent_set',member=A,version='fotocheck-1',at=1)
        call(s,op='set_put',member=A,set='fs-aaaaaa3',at=1,photos=PH)
        call(s,op='review_put',member=A,set='fs-aaaaaa3',prev=None,at=1,review={'note':'x'})
        call(s,op='consent_set',member=A,version=None)
        self.assertIsNone(call(s,op='consent_get',member=A)['consent'])
        with s.connect(autocommit=True) as db:
            for t in ('sets','photos','reviews'):
                self.assertEqual(db.execute(f'select count(*) n from fmz_fotocheck_local.{t}').fetchone()['n'],0,t)

    def test_twelve_sets_and_cadence(self):
        s=store()
        call(s,op='consent_set',member=A,version='fotocheck-1',at=1)
        for i in range(13):call(s,op='set_put',member=A,set=f'fs-set{i:04d}',at=i+1,photos=PH)
        ids=[x['id'] for x in call(s,op='set_list',member=A)['sets']]
        self.assertEqual(len(ids),12);self.assertNotIn('fs-set0000',ids)
        self.assertTrue(call(s,op='review_put',member=A,set='fs-set0011',prev=None,at=10*DAY,review={'n':1})['ok'])
        r=call(s,op='review_put',member=A,set='fs-set0012',prev='fs-set0011',at=23*DAY,review={'n':2})
        self.assertEqual((r['code'],r['next']),('too_soon',24*DAY))
        self.assertTrue(call(s,op='review_put',member=A,set='fs-set0012',prev='fs-set0011',at=24*DAY,review={'n':2})['ok'])
        self.assertEqual([x['set'] for x in call(s,op='review_list',member=A)['reviews']],['fs-set0012','fs-set0011'])
        call(s,op='wipe',member=A)
        self.assertEqual(call(s,op='mark_get',member=A)['at'],24*DAY) # wipe keeps the mark
        call(s,op='sweep',members=[A])
        self.assertIsNone(call(s,op='mark_get',member=A)['at'])
        self.assertEqual(call(s,op='set_list',member=A)['sets'],[])
