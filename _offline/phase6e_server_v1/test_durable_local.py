"""Durable local app tests against the REAL loopback PostgreSQL 17 service.

Uses its own disposable database fmz_staging_lokaal_test (dropped/recreated by
this test only). Synthetic accounts only; LOCAL TEST LOGIN, not GoTrue.
Run from this directory:  py -3.13 -m unittest test_durable_local -v
"""
import http.client,json,os,pathlib,socket,subprocess,sys,time,unittest,uuid
import psycopg
from psycopg.rows import dict_row
import durable_local as L
from store import Store,Denied,SCHEMA

HERE=pathlib.Path(__file__).resolve().parent
TEST_DB='fmz_staging_lokaal_test'
M=L.ACCOUNTS['member'];M2=L.ACCOUNTS['member2']


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));return s.getsockname()[1]


class Client:
    def __init__(self,port):self.port=port;self.cookie=None;self.csrf=None
    def request(self,method,path,body=None,headers=None):
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=60)
        h=dict(headers or {})
        if self.cookie:h['Cookie']=self.cookie
        raw=None
        if body is not None:
            raw=json.dumps(body).encode();h.setdefault('Content-Type','application/json')
            h.setdefault('Origin','http://127.0.0.1:'+str(self.port))
        conn.request(method,path,body=raw,headers=h);res=conn.getresponse();data=res.read()
        cookie=res.getheader('Set-Cookie')
        if cookie:
            value=cookie.split(';')[0];self.cookie=None if value.endswith('=') else value
        conn.close()
        return res.status,(json.loads(data) if data else None)
    def login(self,name,password=L.FIXTURE_PASSWORD):
        return self.request('POST','/api/login',{'email':L.EMAIL(name),'password':password})
    def today(self):
        status,body=self.request('GET','/api/today')
        if status==200:self.csrf=body['csrf']
        return status,body
    def post(self,path,body):return self.request('POST',path,body,{'X-CSRF':self.csrf or ''})
    def act(self,workspace,version,action,data=None,request_id=None):
        return self.post('/api/action',{'workspace':workspace,'request_id':request_id or str(uuid.uuid4()),
                                        'version':version,'request':{'action':action,'data':data or {}}})
    def view(self,workspace):
        status,body=self.today()
        if status!=200:raise AssertionError((status,body))
        return next(v for v in body['views'] if v['workspace']==workspace)


class App:
    """Starts the real front (node) which owns the real backend (python) via stdin."""
    def __init__(self):self.port=free_port();self.proc=None
    def start(self):
        env={**os.environ,'FMZ_PG_DATABASE':TEST_DB,'FMZ_PYTHON':sys.executable}
        self.proc=subprocess.Popen(['node',str(HERE/'durable_local_front.cjs'),'--port='+str(self.port)],cwd=HERE,env=env,
                                   stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        line=self.proc.stdout.readline()
        if not line:raise AssertionError('front did not start: '+self.proc.stderr.read()[-2000:])
        info=json.loads(line)
        assert info['durable'] is True and info['database']==TEST_DB and info['hosted'] is False,info
        self.backend_port=self.backend_port_from_front()
        return info
    def backend_port_from_front(self):
        # The backend announces itself only to the front; find it via its listening socket owner.
        out=subprocess.run(['powershell','-NoProfile','-Command',
            '(Get-CimInstance Win32_Process -Filter "ParentProcessId=%d").ProcessId'%self.proc.pid],capture_output=True,text=True).stdout.split()
        pids=[int(x) for x in out if x.isdigit()]
        found=subprocess.run(['powershell','-NoProfile','-Command',
            '(Get-NetTCPConnection -State Listen -LocalAddress 127.0.0.1 -ErrorAction SilentlyContinue | Where-Object { @(%s) -contains $_.OwningProcess }).LocalPort'%','.join(map(str,pids or [0]))],
            capture_output=True,text=True).stdout.split()
        ports=[int(x) for x in found if x.isdigit()]
        assert len(ports)==1,('backend listener',ports);return ports[0]
    def stop(self):
        if self.proc and self.proc.poll() is None:
            self.proc.kill();self.proc.wait(20)
        if self.proc:
            self.proc.stdout.close();self.proc.stderr.close()
            # Owning the backend through stdin: it must exit once the front is gone.
            deadline=time.time()+15
            while True:
                try:socket.create_connection(('127.0.0.1',self.backend_port),timeout=1).close()
                except OSError:break
                if time.time()>deadline:raise AssertionError('backend still listening after front stopped')
                time.sleep(0.2)
        self.proc=None


def admin():
    return psycopg.connect(L.dsn_for(L.read_env(),TEST_DB),autocommit=True,row_factory=dict_row)


def fill(draft):
    """Explicit null vs 0 and untouched RIR/RPE values, as a user would enter them."""
    sets=draft['sets']
    for row in sets:row.update(completed=False,reps=None,rir=None,rpe=None);row['load']['value']=None
    sets[0].update(completed=True,reps=8,rir=0,rpe=None);sets[0]['load']['value']=0
    sets[1].update(completed=True,reps=0,rir=None,rpe=7.5);sets[1]['load']['value']=62.5
    return draft


class UnitBoundaries(unittest.TestCase):
    def test_loopback_store_has_same_fields_as_original_store(self):
        tls=('host=127.0.0.1 port=5433 user=postgres dbname=x sslmode=verify-full sslrootcert='+(HERE/'store.py').as_posix())
        original=Store(tls,object(),enabled=True,reminders_enabled=True)
        plain=L.LoopbackStore('host=127.0.0.1 port=5433 user=postgres dbname=x sslmode=disable',object(),enabled=True,reminders_enabled=True)
        self.assertEqual(set(vars(original)),set(vars(plain)))
        self.assertIs(type(plain).read,Store.read);self.assertIs(type(plain).execute,Store.execute)
        self.assertIs(type(plain).connect,Store.connect)
    def test_registration_store_methods_unchanged(self):
        from registration_store import RegistrationStore
        for name in ('read','execute','row','authorize','bind','connect'):
            self.assertIs(getattr(L.LoopbackRegistrationStore,name),getattr(RegistrationStore,name))
    def test_only_plain_loopback_accepted(self):
        for dsn in ('host=localhost sslmode=disable','host=db.example.invalid sslmode=disable',
                    'host=127.0.0.1 sslmode=require','host=127.0.0.1 hostaddr=10.0.0.1 sslmode=disable'):
            with self.assertRaises(Denied):L.LoopbackStore(dsn,object(),enabled=True)
        with self.assertRaises(Denied):L.LoopbackStore('host=127.0.0.1 sslmode=disable',object())
    def test_database_name_and_recreate_guard(self):
        for name in ('postgres','template1','fmz; drop','other_db'):
            with self.assertRaises(Denied):L.database_name(name)
        with self.assertRaises(Denied):L.ensure_database(L.read_env(),'fmz_staging_lokaal',recreate=True)
    def test_migration_digest_ignores_only_line_endings(self):
        lf=b'create table a(x int);\nselect 1;\n'
        crlf=lf.replace(b'\n',b'\r\n')
        self.assertEqual(L.migration_digest(lf),L.migration_digest(crlf))
        self.assertNotEqual(L.migration_digest(lf),L.migration_digest(lf.replace(b'1',b'2')))
        # Rows recorded before the normalisation hold the raw-bytes hash of either checkout.
        import hashlib
        for raw in (lf,crlf):
            self.assertTrue(L.migration_matches(hashlib.sha256(raw).hexdigest(),crlf))
            self.assertTrue(L.migration_matches(hashlib.sha256(raw).hexdigest(),lf))
        self.assertFalse(L.migration_matches(hashlib.sha256(b'other').hexdigest(),lf))
    def test_password_hash(self):
        stored=L.hash_password('fixture-only')
        self.assertTrue(L.check_password('fixture-only',stored));self.assertFalse(L.check_password('fixture-onlY',stored))
        self.assertNotIn('fixture-only',stored)


class LocalAccounts(unittest.TestCase):
    """Accounts from a file outside git (migration practice). Synthetic values only."""
    U1='26000000-0000-4000-8000-000000000001';P1='26000000-0000-4000-8000-000000000101'
    def write(self,rows):
        import tempfile
        d=tempfile.mkdtemp();p=pathlib.Path(d)/'accounts.json';p.write_text(json.dumps(rows),encoding='utf-8');return p
    def test_no_setting_means_no_accounts(self):
        self.assertEqual(L.local_accounts(None),{})
    def test_missing_file_means_no_accounts(self):
        self.assertEqual(L.local_accounts(pathlib.Path('C:/nope/none.json')),{})
    def test_valid_rows(self):
        p=self.write([{'user':self.U1,'primary':self.P1,'email':'a@example.invalid','name':'Test A'}])
        got=L.local_accounts(p)
        self.assertEqual(got,{self.U1:{'user':self.U1,'primary':self.P1,'email':'a@example.invalid','name':'Test A'}})
    def test_refuses_bad_rows(self):
        bad=[[{'user':'x','primary':self.P1,'email':'a@example.invalid','name':'A'}],
             [{'user':self.U1,'primary':self.P1,'email':'nope','name':'A'}],
             [{'user':self.U1,'primary':self.P1,'email':'a@example.invalid','name':'A','password':'x'}],
             [{'user':L.ACCOUNTS['member']['user'],'primary':self.P1,'email':'a@example.invalid','name':'A'}],
             [{'user':self.U1,'primary':self.P1,'email':'a@example.invalid','name':'A'},{'user':self.U1,'primary':self.U1,'email':'b@example.invalid','name':'B'}]]
        for rows in bad:
            with self.assertRaises(ValueError,msg=rows):L.local_accounts(self.write(rows))


class DurableChain(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env=L.read_env()
        cls.boot=L.bootstrap(cls.env,TEST_DB,recreate=True)
        cls.app=App();cls.app.start()
    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def test_1_bootstrap_is_idempotent_and_applies_existing_migrations(self):
        self.assertEqual(len(self.boot['applied_migrations']),len(list((HERE/'supabase/migrations').glob('*.sql'))))
        again=L.bootstrap(self.env,TEST_DB)
        self.assertEqual((again['applied_migrations'],again['seeded'],again['created_database']),([],[],False))
        with admin() as db:
            names=[r['name'] for r in db.execute('select name from fmz_local.migrations order by name')]
            self.assertEqual(names,sorted(p.name for p in (HERE/'supabase/migrations').glob('*.sql')))

    def test_2_registratie12_chain_survives_relogin_and_restart(self):
        c=Client(self.app.port)
        self.assertEqual(c.today()[1]['code'],'login_required')
        self.assertEqual(c.login('member','wrong')[1]['code'],'auth_denied')
        self.assertEqual(c.login('member')[0],200)
        status,body=c.today();self.assertEqual(status,200)
        self.assertEqual(sorted(v['workspace'] for v in body['views']),sorted([M['primary'],M['workout']]))
        self.assertTrue(all(v['durable'] is True and v['hosted'] is False and v['actor']==M['user'] for v in body['views']))
        work=c.view(M['workout'])
        self.assertTrue(work['capabilities']['journey12']);self.assertFalse(work['capabilities']['full_day21'])
        self.assertEqual(work['state']['session12']['status'],'ready');self.assertEqual(work['state']['registrations'],[])
        # Start workout (+ exact same-request replay is idempotent, not a second write).
        rid=str(uuid.uuid4())
        status,r=c.act(M['workout'],work['version'],'start12',request_id=rid);self.assertEqual((status,r['idempotent']),(200,False))
        status,r2=c.act(M['workout'],work['version'],'start12',request_id=rid);self.assertEqual((status,r2['idempotent'],r2['version']),(200,True,r['version']))
        self.assertEqual(c.act(M['workout'],work['version'],'start12')[1]['code'],'version_conflict')
        work=c.view(M['workout']);self.assertEqual(work['state']['session12']['status'],'started')
        # Save sets with kg/reps/RIR/RPE.
        draft=fill(work['state']['draft'])
        status,r=c.act(M['workout'],work['version'],'register12',{'input':draft});self.assertEqual(status,200,r)
        work=c.view(M['workout'])
        # Finish workout.
        status,r=c.act(M['workout'],work['version'],'finish12');self.assertEqual(status,200,r)
        done=c.view(M['workout'])
        self.assertEqual(done['state']['session12']['status'],'finished')
        self.assertEqual(len(done['state']['session12']['closures']),1)
        self.assertEqual(done['state']['session12']['closures'][0]['completed'],2)
        sets=done['state']['registrations'][-1]['sets']
        self.assertEqual((sets[0]['load'],sets[0]['reps'],sets[0]['rir'],sets[0]['rpe']),({'value':0,'unit':'kg'},8,0,None))
        self.assertEqual((sets[1]['load']['value'],sets[1]['reps'],sets[1]['rir'],sets[1]['rpe']),(62.5,0,None,7.5))
        self.assertTrue(all(s['load']['value'] is None and s['rir'] is None and s['rpe'] is None for s in sets[2:]))
        # Logout -> no access; login again -> identical readback.
        self.assertEqual(c.post('/api/logout',{})[0],200)
        self.assertEqual(c.today()[1]['code'],'login_required')
        c.login('member');self.assertEqual(c.view(M['workout']),done)
        old_cookie=c.cookie
        # Stop and restart the whole app (front + backend processes).
        self.app.stop();self.app.start()
        stale=Client(self.app.port);stale.cookie=old_cookie
        self.assertEqual(stale.today()[1]['code'],'login_required')
        fresh=Client(self.app.port);fresh.login('member')
        self.assertEqual(fresh.view(M['workout']),done)
        # The database itself holds the head, every revision and every receipt.
        with admin() as db:
            row=db.execute('select version,state_text from '+SCHEMA+'.workspaces where id=%s',[M['workout']]).fetchone()
            self.assertEqual(row['version'],done['version'])
            stored=json.loads(row['state_text'])['records'][-1]['input']['sets']
            self.assertEqual((stored[0]['load']['value'],stored[0]['rir'],stored[0]['rpe']),(0,0,None))
            self.assertEqual((stored[1]['rir'],stored[1]['rpe']),(None,7.5))
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.revisions where workspace_id=%s',[M['workout']]).fetchone()['n'],done['version']+1)
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.requests where workspace_id=%s',[M['workout']]).fetchone()['n'],done['version'])

    def test_3_browser_cannot_choose_workspace_role_or_actor(self):
        c=Client(self.app.port);c.login('member2');status,body=c.today()
        self.assertEqual(sorted(v['workspace'] for v in body['views']),sorted([M2['primary'],M2['workout']]))
        self.assertTrue(all(v['actor']==M2['user'] and v['role']=='member' for v in body['views']))
        other=c.act(M['workout'],0,'start12');self.assertEqual(other,(403,{'code':'workspace_denied'}))
        other=c.act(M['primary'],0,'confirm');self.assertEqual(other,(403,{'code':'workspace_denied'}))
        own=c.view(M2['workout'])
        status,r=c.post('/api/action',{'workspace':M2['workout'],'request_id':str(uuid.uuid4()),'version':own['version'],
                                       'request':{'action':'start12','data':{}},'role':'trainer'})
        self.assertEqual((status,r['code']),(403,'route'))
        self.assertEqual(c.request('POST','/api/action',{'workspace':M2['workout']},{'X-CSRF':'forged'})[1]['code'],'csrf')
        self.assertEqual(c.request('POST','/api/login',{'email':'x','password':'y'},{'Origin':'http://evil.invalid'})[1]['code'],'origin')
        # Package 21 / full day registration stays off on the primary workspace.
        primary=c.view(M2['primary'])
        self.assertEqual(c.act(M2['primary'],primary['version'],'record')[1]['code'],'full_day21_disabled')

    def test_5_route_b_intake_recovery_nutrition_today_survive_restart(self):
        c=Client(self.app.port);c.login('member')
        v=c.view(M['primary']);active=v['state']['active']['version']
        self.assertEqual((v['role'],v['state']['route'],v['capabilities']['full_day21']),('member','B',False))
        def act(action,data=None):
            current=c.view(M['primary'])
            status,r=c.act(M['primary'],current['version'],action,data);self.assertEqual(status,200,(action,r))
            self.assertEqual(r['version'],current['version']+1);return c.view(M['primary'])
        # Route B intake -> own plan (build, confirm, separately apply).
        pair=v['state']['pair']
        after=act('intake',{'training':pair['training']['fixture']['intake'],'nutrition':pair['nutrition']['fixture']['intake']})
        self.assertEqual(after['state']['active']['version'],active)
        act('build');confirmed=act('confirm');self.assertEqual(confirmed['state']['active']['version'],active)
        applied=act('apply');self.assertEqual(applied['state']['active']['version'],active+1)
        # Recovery/check-in: an empty (null) row gets an explicit value as a new row version.
        row=next(r for r in applied['state']['recovery']['rows'] if r['value'] is None)
        after=act('recovery',{'id':row['id'],'version':row['version'],'value':7})
        saved=next(r for r in after['state']['recovery']['rows'] if r['id']==row['id'])
        self.assertEqual((saved['value'],saved['version']),(7,row['version']+1))
        # Nutrition: a portion change is only a proposal until separately applied.
        grams=after['state']['active']['nutrition']['meals'][0]['items'][0]['grams']
        proposal=act('edit',{'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':grams+25}})
        self.assertEqual(proposal['state']['review']['target']['nutrition']['meals'][0]['items'][0]['grams'],grams+25)
        self.assertEqual(proposal['state']['active']['nutrition']['meals'][0]['items'][0]['grams'],grams)
        proposal=act('confirm');self.assertTrue(proposal['state']['review']['member'])
        self.assertEqual(proposal['state']['active']['version'],active+1)
        # Vandaag: planning, reminders and the durable outbox notices come from the DB-backed read.
        self.assertIsNotNone(proposal['planning']);self.assertIsNotNone(proposal['reminders'])
        with admin() as db:
            outbox=db.execute('select count(*) n from '+SCHEMA+'.outbox where workspace_id=%s',[M['primary']]).fetchone()['n']
        self.assertEqual(len(proposal['notices']),outbox);self.assertGreater(outbox,0)
        # Restart the whole app; re-login reads the identical durable state.
        self.app.stop();self.app.start()
        fresh=Client(self.app.port);fresh.login('member');again=fresh.view(M['primary'])
        for key in ('version','state','notices','planning','reminders','role','actor'):
            self.assertEqual(again[key],proposal[key],key)
        self.assertIs(fresh.view(M['workout'])['durable'],True)

    def test_4_ui_is_the_candidate_preview_ui(self):
        c=Client(self.app.port);status=None
        conn=http.client.HTTPConnection('127.0.0.1',self.app.port,timeout=30);conn.request('GET','/');res=conn.getresponse();html=res.read().decode();conn.close()
        self.assertEqual(res.status,200)
        for marker in ('lokale PostgreSQL','member@example.invalid / fixture-only','/product_extensions_ui.js','/ui.js'):
            self.assertIn(marker,html)
        self.assertNotIn('geen database, geen opslag',html)
        for path in ('/ui.js','/panels.js','/product_extensions_ui.js','/workout-model.js'):
            conn=http.client.HTTPConnection('127.0.0.1',self.app.port,timeout=30);conn.request('GET',path);res=conn.getresponse();res.read();conn.close()
            self.assertEqual(res.status,200,path)
        # Read-only extension projection is bound to the backend session actor.
        c.login('member');c.today();primary=c.view(M['primary'])
        status,body=c.post('/api/extensions',{'workspace':primary['workspace'],'version':primary['version'],'operation':'access','input':{}})
        self.assertEqual(status,200,body)
        status,body=c.post('/api/extensions',{'workspace':M2['primary'],'version':0,'operation':'access','input':{}})
        self.assertNotEqual(status,200)


if __name__=='__main__':unittest.main()
