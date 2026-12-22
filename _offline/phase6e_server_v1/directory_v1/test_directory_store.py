import json,os,pathlib,sys,unittest,uuid
HERE=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(HERE));sys.path.insert(0,str(HERE.parent))
import durable_local as L
from directory_store import DirectoryStore,Invalid,normalize_username

TEST_DB='fmz_staging_lokaal_test_directory'


class DirectoryStoreTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        env=L.read_env();L.bootstrap(env,TEST_DB,recreate=True);cls.dsn=L.dsn_for(env,TEST_DB)
        cls.store=DirectoryStore(cls.dsn)
    def call(self,**request):
        return json.loads(self.store.handle_line(json.dumps({'directory':1,'id':7,**request})))

    def test_put_list_roundtrip(self):
        user=str(uuid.uuid4())
        self.assertEqual(self.call(op='member_put',user_id=user,email='Anna@Example.invalid',name='Anna'),{'directory':1,'id':7,'ok':True})
        rows=[m for m in self.call(op='member_list')['members'] if m['user_id']==user]
        self.assertEqual(rows,[{'user_id':user,'email':'anna@example.invalid','name':'Anna'}])

    def test_put_is_idempotent_and_updates_name(self):
        user=str(uuid.uuid4())
        self.call(op='member_put',user_id=user,email='b@example.invalid',name='Bert')
        self.call(op='member_put',user_id=user,email='b@example.invalid',name='Bert de Vries')
        rows=[m for m in self.call(op='member_list')['members'] if m['user_id']==user]
        self.assertEqual([r['name'] for r in rows],['Bert de Vries'])

    def test_bad_input(self):
        user=str(uuid.uuid4())
        for name in ('','   ','x'*81,None):
            with self.subTest(name=name):
                self.assertEqual(self.call(op='member_put',user_id=user,email='c@example.invalid',name=name)['code'],'name')
        self.assertEqual(self.call(op='member_put',user_id='geen-uuid',email='c@example.invalid',name='C')['code'],'request_invalid')
        self.assertEqual(self.call(op='member_put',user_id=user,email='geen-mail',name='C')['code'],'email')
        self.assertEqual(self.call(op='nope')['code'],'request_invalid')

    # Gebruikersnaam (2026-12-22): uniek, kleine letters, inloggen met naam of e-mail.
    def test_normalize_username(self):
        self.assertEqual(normalize_username('  Yannick '),'yannick')
        self.assertEqual(normalize_username('Sam.v_99'),'sam.v_99')
        for bad in ('ab','a@b.nl','x'*21,'met spatie','é-lid','',None):
            with self.subTest(bad=bad),self.assertRaisesRegex(Invalid,'^username_invalid$'):normalize_username(bad)

    def test_claim_and_lookup(self):
        name='lid'+uuid.uuid4().hex[:8];email=name+'@example.invalid'
        self.assertTrue(self.store.claim_username(name.upper(),email.upper()))
        self.assertEqual(self.store.email_for(name),email)
        self.assertEqual(self.store.email_for(' '+name.upper()+' '),email)
        self.assertIsNone(self.store.email_for('niemand'+uuid.uuid4().hex[:6]))
        self.assertIsNone(self.store.email_for('a@b'))

    def test_taken_username(self):
        name='bezet'+uuid.uuid4().hex[:8]
        self.store.claim_username(name,name+'@example.invalid')
        with self.assertRaisesRegex(Invalid,'^username_taken$'):self.store.claim_username(name.upper(),'ander@example.invalid')

    def test_second_name_for_same_email_keeps_the_first(self):
        first='een'+uuid.uuid4().hex[:8];second='twee'+uuid.uuid4().hex[:8];email=first+'@example.invalid'
        self.assertTrue(self.store.claim_username(first,email))
        self.assertFalse(self.store.claim_username(second,email))
        self.assertEqual((self.store.email_for(first),self.store.email_for(second)),(email,None))

    def test_release_frees_the_name(self):
        name='vrij'+uuid.uuid4().hex[:8];email=name+'@example.invalid'
        self.store.claim_username(name,email);self.store.release_username(name,email)
        self.assertIsNone(self.store.email_for(name))
        self.store.release_username(name,'iemand@example.invalid')  # nothing to release: no error

    def test_set_username_command_prints_no_secret(self):
        import directory_store as D,io,contextlib
        name='cmd'+uuid.uuid4().hex[:8];out=io.StringIO()
        with contextlib.redirect_stdout(out):D.main(['set-username',name,name+'@Example.invalid'],dsn=self.dsn)
        self.assertEqual(self.store.email_for(name),name+'@example.invalid')
        self.assertEqual(out.getvalue().strip(),'gebruikersnaam '+name+' gekoppeld')
        with contextlib.redirect_stdout(io.StringIO()),self.assertRaisesRegex(SystemExit,'username_taken'):
            D.main(['set-username',name,'ander@example.invalid'],dsn=self.dsn)

    def test_other_tags_ignored(self):
        self.assertIsNone(self.store.handle_line(json.dumps({'cijfers':1,'id':1,'op':'member_list'})))
        self.assertIsNone(self.store.handle_line('geen json'))

    def test_hosted_checks_only(self):
        os.environ['FMZ_MODE']='hosted'
        try:DirectoryStore(self.dsn)  # applied -> accepted
        finally:os.environ.pop('FMZ_MODE',None)

if __name__=='__main__':unittest.main()
