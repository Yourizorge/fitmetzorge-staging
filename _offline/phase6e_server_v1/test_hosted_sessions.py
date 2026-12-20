import os,unittest,uuid
import psycopg
from psycopg.rows import dict_row
import durable_local as L
from hosted_sessions import SessionStore

TEST_DB='fmz_staging_lokaal_test_sessions'


class SessionStoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        env=L.read_env();L.bootstrap(env,TEST_DB,recreate=True)
        cls.dsn=L.dsn_for(env,TEST_DB)
    def connect(self):return psycopg.connect(self.dsn,autocommit=True,row_factory=dict_row)
    def store(self,key=None,clock=None):
        return SessionStore(self.connect,key or bytes(range(32)),**({'clock':clock} if clock else {}))

    def test_roundtrip(self):
        s=self.store();user=str(uuid.uuid4())
        sid,csrf=s.create(user,'ACCESS-1','REFRESH-1')
        got=s.get(sid)
        self.assertEqual((got['user_id'],got['access'],got['refresh'],got['csrf']),(user,'ACCESS-1','REFRESH-1',csrf))
        s.update_tokens(sid,'ACCESS-2','REFRESH-2')
        self.assertEqual((s.get(sid)['access'],s.get(sid)['refresh']),('ACCESS-2','REFRESH-2'))
        s.delete(sid);self.assertIsNone(s.get(sid))

    def test_unknown_or_bad_sid(self):
        s=self.store()
        for sid in (None,'','x'*500,'onbekend'):
            with self.subTest(sid=sid):self.assertIsNone(s.get(sid))

    def test_sid_not_stored_plain(self):
        s=self.store();sid,_=s.create(str(uuid.uuid4()),'ACCESS-PLAIN','REFRESH-PLAIN')
        with self.connect() as db:
            dump=' '.join(str(r) for r in db.execute('select * from fmz_app_private.sessions').fetchall())
        for secret in (sid,'ACCESS-PLAIN','REFRESH-PLAIN'):self.assertNotIn(secret,dump)

    def test_wrong_key_returns_none(self):
        sid,_=self.store().create(str(uuid.uuid4()),'A','R')
        self.assertIsNone(self.store(key=os.urandom(32)).get(sid))

    def test_expired_is_removed(self):
        now=[1_000_000.0];s=self.store(clock=lambda:now[0])
        sid,_=s.create(str(uuid.uuid4()),'A','R')
        now[0]+=2592000+1
        self.assertIsNone(s.get(sid))
        with self.connect() as db:
            self.assertEqual(db.execute('select count(*) n from fmz_app_private.sessions where expires_at<to_timestamp(%s)',[now[0]]).fetchone()['n'],0)

    def test_purge(self):
        now=[2_000_000.0];s=self.store(clock=lambda:now[0])
        s.create(str(uuid.uuid4()),'A','R');now[0]+=2592001
        self.assertGreaterEqual(s.purge(),1)

    def test_ciphertext_bound_to_row(self):
        s=self.store();a,_=s.create(str(uuid.uuid4()),'A-TOKEN','A-REFRESH');b,_=s.create(str(uuid.uuid4()),'B','B')
        import hashlib
        ha,hb=(hashlib.sha256(x.encode()).hexdigest() for x in (a,b))
        with self.connect() as db:
            db.execute('update fmz_app_private.sessions set access_enc=(select access_enc from fmz_app_private.sessions where id_hash=%s),'
                       'refresh_enc=(select refresh_enc from fmz_app_private.sessions where id_hash=%s) where id_hash=%s',[ha,ha,hb])
        self.assertIsNone(s.get(b))

    def test_key_must_be_32_bytes(self):
        with self.assertRaises(ValueError):SessionStore(self.connect,b'short')

if __name__=='__main__':unittest.main()
