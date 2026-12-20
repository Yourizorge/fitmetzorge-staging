import os,stat,unittest,uuid
import hosted_config

PEM='-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n'
OWNER=str(uuid.UUID(int=9))

def full(**over):
    env={'FMZ_MODE':'hosted','FMZ_PUBLIC_ORIGIN':'https://app.example.test',
         'FMZ_SUPABASE_URL':'https://abcdefghijklmnopqrst.supabase.co','FMZ_SUPABASE_ANON_KEY':'anon-key',
         'FMZ_PG_HOST':'aws-0-eu-central-1.pooler.supabase.com','FMZ_PG_PORT':'5432',
         'FMZ_PG_USER':'fmz_app.abcdefghijklmnopqrst','FMZ_PG_PASSWORD':'x','FMZ_PG_DATABASE':'postgres',
         'FMZ_PG_CA_PEM':PEM,'FMZ_SESSION_KEY':'ab'*32,'FMZ_OWNER_ACTOR':OWNER}
    env.update(over);return {k:v for k,v in env.items() if v is not None}

REQUIRED=['FMZ_PUBLIC_ORIGIN','FMZ_SUPABASE_URL','FMZ_SUPABASE_ANON_KEY','FMZ_PG_HOST','FMZ_PG_PORT','FMZ_PG_USER',
          'FMZ_PG_PASSWORD','FMZ_PG_DATABASE','FMZ_PG_CA_PEM','FMZ_SESSION_KEY','FMZ_OWNER_ACTOR']

class HostedConfigTests(unittest.TestCase):
    def code(self,env):
        with self.assertRaises(ValueError) as c:hosted_config.load(env)
        return str(c.exception)
    def test_local_when_mode_absent(self):
        self.assertIsNone(hosted_config.load({}))
        self.assertIsNone(hosted_config.load({'FMZ_MODE':'local'}))
    def test_unknown_mode(self):
        self.assertEqual(self.code({'FMZ_MODE':'prod'}),'hosted_mode_invalid')
    def test_full_hosted_env(self):
        c=hosted_config.load(full())
        self.assertEqual(c.public_origin,'https://app.example.test')
        self.assertEqual(c.supabase_url,'https://abcdefghijklmnopqrst.supabase.co')
        self.assertEqual(c.pg_port,5432);self.assertEqual(c.owner_actor,OWNER)
        self.assertEqual(c.session_key,bytes.fromhex('ab'*32));self.assertFalse(c.proef)
        with open(c.pg_ca_file,encoding='ascii') as f:self.assertEqual(f.read(),PEM)
        if os.name=='posix':self.assertEqual(stat.S_IMODE(os.stat(c.pg_ca_file).st_mode),0o600)
        self.assertNotIn('x',repr(c).split('pg_password')[-1][:5])
    def test_each_missing_var_is_named(self):
        for var in REQUIRED:
            with self.subTest(var=var):
                self.assertEqual(self.code(full(**{var:None})),'hosted_'+var[4:].lower()+'_missing')
    def test_http_origin_refused(self):
        self.assertEqual(self.code(full(FMZ_PUBLIC_ORIGIN='http://app.example.test')),'hosted_origin_not_https')
    def test_origin_with_path_refused(self):
        self.assertEqual(self.code(full(FMZ_PUBLIC_ORIGIN='https://app.example.test/x')),'hosted_origin_not_https')
    def test_supabase_url_with_path_refused(self):
        self.assertEqual(self.code(full(FMZ_SUPABASE_URL='https://abc.supabase.co/auth/v1')),'hosted_supabase_url_invalid')
        self.assertEqual(self.code(full(FMZ_SUPABASE_URL='https://evil.example.com')),'hosted_supabase_url_invalid')
    def test_bad_session_key(self):
        self.assertEqual(self.code(full(FMZ_SESSION_KEY='a'*63)),'hosted_session_key_invalid')
    def test_bad_owner(self):
        self.assertEqual(self.code(full(FMZ_OWNER_ACTOR='youri')),'hosted_owner_actor_invalid')
    def test_bad_port(self):
        self.assertEqual(self.code(full(FMZ_PG_PORT='abc')),'hosted_pg_port_invalid')
    def test_local_accounts_refused(self):
        self.assertEqual(self.code(full(FMZ_LOCAL_ACCOUNTS='x.json')),'hosted_local_accounts_refused')
    def test_proef_only_off_render(self):
        env=full(FMZ_HOSTED_PROEF='1',FMZ_PUBLIC_ORIGIN='http://127.0.0.1:18795',FMZ_SUPABASE_URL='http://127.0.0.1:18796',
                 FMZ_PG_HOST='127.0.0.1')
        c=hosted_config.load(env);self.assertTrue(c.proef)
        self.assertEqual(self.code({**env,'RENDER':'true'}),'hosted_proef_on_render')
    def test_proef_still_loopback_only(self):
        env=full(FMZ_HOSTED_PROEF='1',FMZ_PUBLIC_ORIGIN='http://example.test:18795')
        self.assertEqual(self.code(env),'hosted_origin_not_https')

if __name__=='__main__':unittest.main()
