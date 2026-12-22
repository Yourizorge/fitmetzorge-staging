"""hosted_migrate.py: tabellen + beperkte app-gebruiker, lokaal getest met --local-test (alleen loopback)."""
import io,json,os,pathlib,secrets,subprocess,sys,tempfile,unittest,uuid
from contextlib import redirect_stdout
import psycopg
from psycopg.rows import dict_row
import durable_local as L
import hosted_backend as H
import hosted_migrate as M
from hosted_sessions import SessionStore
from test_hosted_backend import FakeAuth,KEY

TEST_DB='fmz_staging_lokaal_test_migrate'
HERE=pathlib.Path(__file__).resolve().parent


def supabase_like(env):
    """A fresh database as Supabase hands it over: auth tables and API roles already exist."""
    L.ensure_database(env,TEST_DB,recreate=True)
    with L.admin_connect(L.dsn_for(env,TEST_DB)) as db:
        for role in ('anon','authenticated','service_role'):
            if not db.execute('select 1 from pg_roles where rolname=%s',[role]).fetchone():db.execute('create role '+role+' nologin')
        db.execute('create schema auth')
        db.execute('create table auth.users(id uuid primary key,email text unique not null,encrypted_password text not null,created_at timestamptz not null default now())')
        db.execute('create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz,created_at timestamptz not null default now())')


class HostedMigrate(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env=L.read_env();supabase_like(cls.env)
        cls.tmp=tempfile.TemporaryDirectory();cls.app_password=M.local_test_app_password(cls.env['PGPASSWORD']) # same as proef_online: never lock a running proef out
        cls.envfile=pathlib.Path(cls.tmp.name)/'supabase-admin.env'
        cls.envfile.write_text('\n'.join([
            'PG_HOST=127.0.0.1','PG_PORT='+cls.env.get('PGPORT','5432'),'PG_ADMIN_USER='+cls.env['PGUSER'],
            'ADMIN_DSN_PASSWORD='+cls.env['PGPASSWORD'],'PG_DATABASE='+TEST_DB,'PG_CA_FILE=','APP_PASSWORD='+cls.app_password,'']),encoding='utf-8')
    @classmethod
    def tearDownClass(cls):cls.tmp.cleanup()

    def admin(self):return L.admin_connect(L.dsn_for(self.env,TEST_DB))
    def app_dsn(self):
        return psycopg.conninfo.make_conninfo(host='127.0.0.1',port=self.env.get('PGPORT','5432'),user='fmz_app',password=self.app_password,dbname=TEST_DB,sslmode='disable')
    def run_cli(self,*extra):
        out=io.StringIO()
        with redirect_stdout(out):code=M.main(['--env-file',str(self.envfile),'--local-test',*extra])
        return code,out.getvalue()
    def state(self):
        with self.admin() as db:
            schemas=sorted(r['nspname'] for r in db.execute("select nspname from pg_namespace where nspname like 'fmz%%'"))
            migr=db.execute("select count(*) n from information_schema.tables where table_schema='fmz_local' and table_name='migrations'").fetchone()['n']
            done=[r['name'] for r in db.execute('select name from fmz_local.migrations order by 1')] if migr else []
            role=db.execute("select rolcanlogin,rolinherit,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls from pg_roles where rolname='fmz_app'").fetchone()
        return schemas,done,role

    def test_1_dry_run_writes_nothing(self):
        before=self.state()
        code,out=self.run_cli()
        self.assertEqual(code,0)
        plan=json.loads(out)
        self.assertFalse(plan['applied']);self.assertIn('20261220120100_app_sessions.sql',plan['migrations'])
        self.assertIn('fmz_billing_local',plan['schemas']);self.assertTrue(any('fmz_app' in g for g in plan['grants']))
        self.assertEqual(self.state(),before)

    def test_2_apply_is_idempotent(self):
        code,out=self.run_cli('--apply');self.assertEqual(code,0,out)
        first=self.state()
        code,out=self.run_cli('--apply');self.assertEqual(code,0,out)
        self.assertEqual(self.state(),first)
        schemas,done,role=first
        for s in M.APP_SCHEMAS:self.assertIn(s,schemas)
        self.assertEqual(sorted(p.name for p in (HERE/'supabase/migrations').glob('*.sql')),done)
        self.assertEqual(role,{'rolcanlogin':True,'rolinherit':False,'rolsuper':False,'rolcreatedb':False,'rolcreaterole':False,'rolbypassrls':False})
        self.assertEqual(json.loads(self.run_cli()[1])['migrations'],[],'dry run after apply: nothing left')

    def test_3_app_role_cannot_create_tables(self):
        self.run_cli('--apply')
        for sql in ('create table public.x(id int)','create table fmz_billing_local.x(id int)','create schema fmz_evil',
                    'create table fmz6e_integration_private.x(id int)'):
            with psycopg.connect(self.app_dsn(),autocommit=True) as db:
                with self.assertRaises(psycopg.errors.InsufficientPrivilege,msg=sql):db.execute(sql)
        with psycopg.connect(self.app_dsn(),autocommit=True) as db:
            with self.assertRaises(psycopg.errors.InsufficientPrivilege):db.execute('select * from auth.users')
        with psycopg.connect(self.app_dsn(),autocommit=True) as db:
            with self.assertRaises(psycopg.errors.InsufficientPrivilege,msg='workspace contents stay closed'):db.execute('select state_text from fmz6e_integration_private.workspaces')

    def test_4_app_role_can_provision(self):
        self.run_cli('--apply')
        admin=lambda:psycopg.connect(L.dsn_for(self.env,TEST_DB),autocommit=True)
        auth=FakeAuth(admin)
        app_connect=lambda:psycopg.connect(self.app_dsn(),autocommit=True,row_factory=dict_row)
        app=H.build_hosted_app(self.app_dsn(),auth,SessionStore(app_connect,KEY),proef=True)
        email='mig-%s@example.invalid'%uuid.uuid4().hex[:6];user=auth.add_user(email)
        tokens=auth.call('/token?grant_type=password',data={'email':email,'password':'geheim123'})
        rows=app.workspaces_for({'token':tokens['access_token'],'sub':user,'csrf':'x'})
        self.assertEqual(len(rows),1)
        sid,_=app.sessions_db.create(user,tokens['access_token'],tokens['refresh_token'])
        self.assertEqual(app.sessions_db.get(sid)['user_id'],user)
        lookup=H.PrimaryLookup(app_connect)
        self.assertIsNotNone(lookup.get(user))

    def test_5_env_values_never_printed(self):
        for extra in ((),('--apply',)):
            code,out=self.run_cli(*extra)
            self.assertNotIn(self.app_password,out);self.assertNotIn(self.env['PGPASSWORD'],out)

    def test_6_refuses_non_supabase_host(self):
        bad=pathlib.Path(self.tmp.name)/'bad.env'
        bad.write_text(self.envfile.read_text(encoding='utf-8').replace('PG_HOST=127.0.0.1','PG_HOST=db.example.com'),encoding='utf-8')
        out=io.StringIO()
        with redirect_stdout(out):code=M.main(['--env-file',str(bad)])
        self.assertNotEqual(code,0);self.assertEqual(json.loads(out.getvalue())['error'],'host_not_supabase')
        with redirect_stdout(io.StringIO()):code=M.main(['--env-file',str(bad),'--local-test'])
        self.assertNotEqual(code,0)
        ok=pathlib.Path(self.tmp.name)/'nocert.env'
        ok.write_text(self.envfile.read_text(encoding='utf-8').replace('PG_HOST=127.0.0.1','PG_HOST=db.abcdefgh.supabase.co'),encoding='utf-8')
        out=io.StringIO()
        with redirect_stdout(out):code=M.main(['--env-file',str(ok)])
        self.assertEqual(json.loads(out.getvalue())['error'],'ca_file_missing','verify-full needs the CA file')

    def test_7_session_check_without_auth_schema_access(self):
        """Supabase owns schema auth: a grant there is silently skipped. The app must still check its session."""
        self.assertFalse(any('schema auth' in d for d,_ in M.grant_plan(TEST_DB)),'no grant on the Supabase auth schema')
        self.run_cli('--apply')
        with self.admin() as db:db.execute('revoke all on schema auth from fmz_app')
        admin=lambda:psycopg.connect(L.dsn_for(self.env,TEST_DB),autocommit=True)
        auth=FakeAuth(admin)
        app_connect=lambda:psycopg.connect(self.app_dsn(),autocommit=True,row_factory=dict_row)
        app=H.build_hosted_app(self.app_dsn(),auth,SessionStore(app_connect,KEY),proef=True)
        email='mig-%s@example.invalid'%uuid.uuid4().hex[:6];user=auth.add_user(email)
        tokens=auth.call('/token?grant_type=password',data={'email':email,'password':'geheim123'})
        self.assertEqual(len(app.workspaces_for({'token':tokens['access_token'],'sub':user,'csrf':'x'})),1)
        with psycopg.connect(self.app_dsn(),autocommit=True) as db:
            with self.assertRaises(psycopg.errors.InsufficientPrivilege,msg='auth stays closed'):db.execute('select id from auth.sessions')


    def test_8_existing_role_alter_skips_superuser_attribute(self):
        """Supabase refuses ALTER ROLE ... NOSUPERUSER for postgres; check rolsuper instead."""
        class Db:
            def __init__(self,superuser):self.sql=[];self.superuser=superuser
            def execute(self,q,params=None):
                text=q if isinstance(q,str) else q.as_string(None) if hasattr(q,'as_string') else str(q)
                self.sql.append(text)
                class R:
                    def __init__(s,row):s.row=row
                    def fetchone(s):return s.row
                if 'from pg_roles' in text:return R({'rolsuper':self.superuser})
                return R(None)
        db=Db(False);M.ensure_app_role(db,'x'*20)
        alter=[q for q in db.sql if 'alter role' in q.lower()]
        self.assertEqual(len(alter),1);self.assertNotIn('superuser',alter[0].lower())
        for word in ('noinherit','nocreatedb','nocreaterole','nobypassrls','noreplication','login'):self.assertIn(word,alter[0].lower())
        with self.assertRaises(M.Refused):M.ensure_app_role(Db(True),'x'*20)

if __name__=='__main__':unittest.main()
