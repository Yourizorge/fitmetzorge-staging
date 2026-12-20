"""Echte leden: provision_member en de losgelaten testgrenzen (lokale PG)."""
import json,threading,unittest,uuid
import psycopg
from psycopg.rows import dict_row
import durable_local as L
from store import SCHEMA,digest

TEST_DB='fmz_staging_lokaal_test_real'
STATE=json.dumps({'kind':'initial'},separators=(',',':'))


class RealMembers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env=L.read_env()
        L.bootstrap(cls.env,TEST_DB,recreate=True)
        cls.dsn=L.dsn_for(cls.env,TEST_DB)

    def connect(self):
        return psycopg.connect(self.dsn,autocommit=True,row_factory=dict_row)

    def new_user(self):
        user=str(uuid.uuid4())
        with self.connect() as db:
            db.execute('insert into auth.users(id,email,encrypted_password) values(%s,%s,%s)',[user,user[:8]+'@example.invalid','x'])
        return user

    def provision(self,db,claims_user,p_user):
        session=str(uuid.uuid4())
        with db.transaction():
            db.execute("select set_config('fmz6e.verified_session',%s,true),set_config('request.jwt.claims',%s,true),"
                       "set_config('fmz6e.request_id',%s,true)",[session,json.dumps({'sub':claims_user,'session_id':session}),str(uuid.uuid4())])
            db.execute('set local role fmz6e_integration_server')
            return str(db.execute('select '+SCHEMA+'.provision_member(%s,%s,%s) w',[p_user,STATE,digest(STATE)]).fetchone()['w'])

    def test_provision_creates_once(self):
        user=self.new_user()
        with self.connect() as db:
            a=self.provision(db,user,user);b=self.provision(db,user,user)
            self.assertEqual(a,b)
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.workspaces where member_id=%s',[user]).fetchone()['n'],1)
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.revisions where workspace_id=%s',[a]).fetchone()['n'],1)
            s=db.execute('select synthetic,enabled,expires_at=%s::timestamptz inf from '+SCHEMA+'.subjects where user_id=%s',
                         ['9999-12-31 00:00:00+00',user]).fetchone()
            self.assertEqual((s['synthetic'],s['enabled'],s['inf']),(False,True,True))

    def test_provision_denied_for_other_user(self):
        a,b=self.new_user(),self.new_user()
        with self.connect() as db:
            with self.assertRaisesRegex(psycopg.errors.RaiseException,'provision_denied'):self.provision(db,a,b)

    def test_provision_concurrent(self):
        user=self.new_user();out=[];errors=[]
        def run():
            try:
                with self.connect() as db:out.append(self.provision(db,user,user))
            except Exception as e:errors.append(e)
        threads=[threading.Thread(target=run) for _ in range(4)]
        for t in threads:t.start()
        for t in threads:t.join()
        self.assertEqual(errors,[]);self.assertEqual(len(set(out)),1)
        with self.connect() as db:
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.workspaces where member_id=%s',[user]).fetchone()['n'],1)

    def test_version_beyond_250(self):
        user=self.new_user()
        with self.connect() as db:
            w=self.provision(db,user,user)
            with db.transaction():
                L._bind_admin(db,user)
                db.execute('update '+SCHEMA+'.workspaces set version=251 where id=%s',[w])
            self.assertEqual(db.execute('select version from '+SCHEMA+'.workspaces where id=%s',[w]).fetchone()['version'],251)

    def test_fixture_accounts_still_synthetic(self):
        with self.connect() as db:
            for ids in L.ACCOUNTS.values():
                self.assertTrue(db.execute('select synthetic from '+SCHEMA+'.subjects where user_id=%s',[ids['user']]).fetchone()['synthetic'])


if __name__=='__main__':unittest.main()
