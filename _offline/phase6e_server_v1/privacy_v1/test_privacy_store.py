"""privacy_v1/privacy_store.py (R7 wissen, AVG): export and wipe of ONE synthetic member in a local test database."""
import json,pathlib,sys,unittest
HERE=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(HERE));sys.path.insert(0,str(HERE.parent));sys.path.insert(0,str(HERE.parent/'directory_v1'))
import durable_local as L
from privacy_store import PrivacyStore
from directory_store import DirectoryStore

TEST_DB='fmz_staging_lokaal_test_privacy'
GONE=L.ONBOARDING_ACCOUNTS['member3']['user']
STAYS=L.ONBOARDING_ACCOUNTS['member4']['user']


class PrivacyStoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        env=L.read_env();L.bootstrap(env,TEST_DB,recreate=True);cls.dsn=L.dsn_for(env,TEST_DB)
        L.sidecar_stores(cls.dsn,L.primary_workspaces())   # creates every store schema
        cls.store=PrivacyStore(cls.dsn)
        d=DirectoryStore(cls.dsn)
        d.put(GONE,'member3@example.invalid','Drie Test');d.put(STAYS,'member4@example.invalid','Vier Test')
    def call(self,**r):return json.loads(self.store.handle_line(json.dumps({'privacy':1,'id':3,**r})))
    def count(self,sql,args):
        with L.admin_connect(self.dsn) as db:return db.execute(sql,args).fetchone()['n']

    def test_1_export_is_own_data_only(self):
        r=self.call(op='export',actor=GONE)
        self.assertTrue(r['ok']);self.assertEqual(r['profile']['email'],'member3@example.invalid')
        self.assertGreaterEqual(len(r['workspaces']),1);self.assertIsInstance(r['workspaces'][0]['state'],dict)
        self.assertNotIn('member4@example.invalid',json.dumps(r))

    def test_2_wipe_removes_workspace_login_and_member_list(self):
        r=self.call(op='wipe',actor=GONE)
        self.assertEqual(r,{'privacy':1,'id':3,'ok':True,'login':True})
        self.assertEqual(self.count('select count(*) n from fmz6e_integration_private.workspaces where member_id=%s',[GONE]),0)
        self.assertEqual(self.count('select count(*) n from fmz6e_integration_private.subjects where user_id=%s',[GONE]),0)
        self.assertEqual(self.count('select count(*) n from auth.users where id=%s',[GONE]),0)
        self.assertEqual(self.count('select count(*) n from fmz_directory_local.members where user_id=%s',[GONE]),0)
        self.assertEqual(self.count('select count(*) n from auth.users where id=%s',[STAYS]),1,'the other member stays')
        self.assertEqual(self.count('select count(*) n from fmz_directory_local.members where user_id=%s',[STAYS]),1)
        self.assertEqual(self.call(op='wipe',actor=GONE)['login'],True,'repeatable')

    def test_3_bad_input(self):
        self.assertEqual(self.call(op='wipe',actor='geen-uuid')['code'],'request_invalid')
        self.assertEqual(self.call(op='nope')['code'],'request_invalid')
        self.assertIsNone(self.store.handle_line(json.dumps({'member':1,'id':1})))


if __name__=='__main__':unittest.main()
