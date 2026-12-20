import json,os,pathlib,sys,unittest,uuid
HERE=pathlib.Path(__file__).resolve().parent
sys.path.insert(0,str(HERE));sys.path.insert(0,str(HERE.parent))
import durable_local as L
from directory_store import DirectoryStore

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

    def test_other_tags_ignored(self):
        self.assertIsNone(self.store.handle_line(json.dumps({'cijfers':1,'id':1,'op':'member_list'})))
        self.assertIsNone(self.store.handle_line('geen json'))

    def test_hosted_checks_only(self):
        os.environ['FMZ_MODE']='hosted'
        try:DirectoryStore(self.dsn)  # applied -> accepted
        finally:os.environ.pop('FMZ_MODE',None)

if __name__=='__main__':unittest.main()
