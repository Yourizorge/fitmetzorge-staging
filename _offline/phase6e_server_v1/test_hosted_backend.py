"""Online stand van de backend tegen de lokale PG, met een nagebootste Supabase Auth."""
import http.client,json,os,threading,time,unittest,uuid
import psycopg
from psycopg.rows import dict_row
import durable_local as L
import hosted_backend as H
from hosted_sessions import SessionStore
from server import serve
from store import Denied,identifier

TEST_DB='fmz_staging_lokaal_test_hosted'
KEY=bytes(range(32))


class FakeAuth:
    """Same surface as SupabaseAuth. Tokens are 'tok:<n>'; sessions live in the local auth.sessions table."""
    def __init__(self,connect,clock=time.time):
        self.connect=connect;self.clock=clock;self.tokens={};self.refresh={};self.users={};self.links={};self.n=0;self.lock=threading.Lock()
        self.revoked=set();self.calls=[];self.down=False;self.consents={}
    def _issue(self,user,session):
        with self.lock:
            self.n+=1;t='tok:%d'%self.n;r='ref:%d'%self.n
            self.tokens[t]={'sub':user,'session_id':session,'exp':int(self.clock())+3600};self.refresh[r]=(user,session)
        return {'access_token':t,'refresh_token':r}
    def add_user(self,email,password='geheim123'):
        user=str(uuid.uuid4())
        with self.connect() as db:
            db.execute('insert into auth.users(id,email,encrypted_password) values(%s,%s,%s)',[user,email,'x'])
        self.users[email]=(user,password);return user
    def _login(self,user):
        session=str(uuid.uuid4())
        with self.connect() as db:
            db.execute("insert into auth.sessions(id,user_id,not_after) values(%s,%s,now()+interval '30 days')",[session,user])
        return self._issue(user,session)
    def call(self,path,token=None,data=None,method=None):
        self.calls.append(path)
        if self.down:raise Denied('auth_unavailable')
        if path=='/token?grant_type=password':
            u=self.users.get(data['email'])
            if not u or u[1]!=data['password']:raise Denied('auth_denied')
            return self._login(u[0])
        if path=='/token?grant_type=refresh_token':
            r=data['refresh_token']
            if r in self.revoked or r not in self.refresh:raise Denied('auth_denied')
            user,session=self.refresh.pop(r);return self._issue(user,session)
        if path=='/logout?scope=local':
            c=self.verify(token)
            with self.connect() as db:db.execute('update auth.sessions set not_after=now() where id=%s',[c['session_id']])
            return {}
        raise Denied('auth_denied')
    def verify(self,token):
        if self.down:raise Denied('auth_unavailable')
        v=self.tokens.get(token)
        if not v or v['exp']<=self.clock():raise Denied('auth_binding')
        return dict(v)
    def signup(self,email,password,name,consent=None):
        self.consents[email]=consent
        if email not in self.users:
            self.add_user(email,password);self.links['hash-'+email]=('signup',email)
    def recover(self,email):
        if email in self.users:self.links['rec-'+email]=('recovery',email)
    def resend(self,email):
        if email in self.users:self.links['hash-'+email]=('signup',email)
    def verify_link(self,token_hash,kind):
        link=self.links.pop(token_hash,None)
        if not link or link[0]!=kind:raise Denied('link_invalid')
        return self._login(self.users[link[1]][0])
    def user(self,token):
        c=self.verify(token)
        email=next(e for e,(u,_) in self.users.items() if u==c['sub'])
        return {'id':c['sub'],'email':email,'name':email.split('@')[0]}
    def set_password(self,token,password):
        c=self.verify(token)
        for email,(user,_) in list(self.users.items()):
            if user==c['sub']:self.users[email]=(user,password)


class Client:
    def __init__(self,port):self.port=port;self.cookie=None;self.csrf=None
    def req(self,method,path,body=None,csrf=True):
        c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=20)
        h={'Host':'127.0.0.1:%d'%self.port}
        if self.cookie:h['Cookie']=self.cookie
        if body is not None:
            raw=json.dumps(body).encode();h.update({'Content-Type':'application/json','Origin':'http://127.0.0.1:%d'%self.port})
            if csrf and self.csrf:h['X-CSRF']=self.csrf
        else:raw=None
        c.request(method,path,raw,h);r=c.getresponse();data=r.read();set_cookie=r.getheader('Set-Cookie');c.close()
        if set_cookie:
            self.last_set_cookie=set_cookie;self.cookie=set_cookie.split(';')[0]
        return r.status,json.loads(data) if data else {}
    def today(self):
        s,b=self.req('GET','/api/today')
        if s==200:self.csrf=b['csrf']
        return s,b


class HostedBackend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        env=L.read_env();L.bootstrap(env,TEST_DB,recreate=True)
        cls.dsn=L.dsn_for(env,TEST_DB)
        cls.now=[time.time()]
        cls.auth=FakeAuth(cls.connect_admin,clock=lambda:cls.now[0])
        cls.start_server()
    @classmethod
    def connect_admin(cls):return psycopg.connect(cls.dsn,autocommit=True,row_factory=dict_row)
    @classmethod
    def start_server(cls):
        cls.app=H.build_hosted_app(cls.dsn,cls.auth,SessionStore(cls.connect_admin,KEY,clock=lambda:cls.now[0]),proef=True)
        import importlib,sys
        sys.path.insert(0,str(L.HERE/'directory_v1'))
        cls.app.usernames=importlib.import_module('directory_store').DirectoryStore(cls.dsn)
        cls.server=serve(cls.app,0);cls.port=cls.server.server_port
        threading.Thread(target=cls.server.serve_forever,daemon=True).start()
    @classmethod
    def stop_server(cls):cls.server.shutdown();cls.server.server_close()
    @classmethod
    def tearDownClass(cls):cls.stop_server()

    def member(self,email=None):
        email=email or 'lid-%s@example.invalid'%uuid.uuid4().hex[:8]
        self.auth.add_user(email);c=Client(self.port)
        self.assertEqual(c.req('POST','/api/login',{'email':email,'password':'geheim123'})[0],200)
        return c

    def test_first_login_provisions_and_today_shows_only_own(self):
        a,b=self.member(),self.member()
        sa,ba=a.today();sb,bb=b.today()
        self.assertEqual((sa,sb),(200,200))
        self.assertEqual(len(ba['views']),1);self.assertEqual(len(bb['views']),1)
        self.assertNotEqual(ba['views'][0]['workspace'],bb['views'][0]['workspace'])
        self.assertEqual(ba['views'][0]['role'],'member')
        self.assertEqual(a.today()[1]['views'][0]['workspace'],ba['views'][0]['workspace'])  # no second workspace

    def test_action_on_foreign_workspace_denied(self):
        a,b=self.member(),self.member();a.today();wb=b.today()[1]['views'][0]
        s,body=a.req('POST','/api/action',{'workspace':wb['workspace'],'request_id':str(uuid.uuid4()),'version':wb['version'],
                                          'request':{'action':'noop','data':{}}})
        self.assertEqual((s,body['code']),(403,'workspace_denied'))

    def test_cookie_attributes_hosted(self):
        c=self.member()
        for part in ('__Host-fmz=','HttpOnly','Secure','SameSite=Lax','Path=/','Max-Age=2592000'):self.assertIn(part,c.last_set_cookie)
        self.assertNotIn('Domain',c.last_set_cookie)

    def test_login_wrong_password(self):
        email='fout-%s@example.invalid'%uuid.uuid4().hex[:6];self.auth.add_user(email)
        s,b=Client(self.port).req('POST','/api/login',{'email':email,'password':'verkeerd!!'})
        self.assertEqual((s,b['code']),(403,'auth_denied'))

    def test_session_survives_restart(self):
        c=self.member();self.assertEqual(c.today()[0],200)
        type(self).stop_server();type(self).start_server()
        c.port=self.port;self.assertEqual(c.today()[0],200)

    def test_online_connections_use_tcp_keepalive(self):
        with H.connect_dsn(self.dsn) as db:
            p=db.info.get_parameters()
            self.assertEqual((p.get('keepalives'),p.get('keepalives_idle')),('1','30'))

    def test_history_is_pruned_to_the_last_versions(self):
        c=self.member();view=c.today()[1]['views'][0];ws=view['workspace'];version=view['version']
        themes=('dark','light')
        for i in range(H.KEEP_REVISIONS+6):
            rid=str(uuid.uuid4())
            s,b=c.req('POST','/api/action',{'workspace':ws,'request_id':rid,'version':version,
                       'request':{'action':'preferences','data':{'language':'nl','theme':themes[i%2],'units':'metric'}}})
            self.assertEqual(s,200,b);version=b['version'] if 'version' in b else c.today()[1]['views'][0]['version']
        with self.connect_admin() as db:
            revs=db.execute('select count(*) n,min(version) lo,max(version) hi from fmz6e_integration_private.revisions where workspace_id=%s',[ws]).fetchone()
            reqs=db.execute('select count(*) n from fmz6e_integration_private.requests where workspace_id=%s',[ws]).fetchone()
        self.assertEqual(revs['hi'],version)
        self.assertLessEqual(revs['n'],H.KEEP_REVISIONS+1);self.assertLessEqual(reqs['n'],H.KEEP_REVISIONS+1)
        s,b=c.req('POST','/api/action',{'workspace':ws,'request_id':rid,'version':version-1,      # replay of the last one
                   'request':{'action':'preferences','data':{'language':'nl','theme':themes[(H.KEEP_REVISIONS+5)%2],'units':'metric'}}})
        self.assertEqual((s,b.get('idempotent')),(200,True))

    def test_supabase_outage_keeps_the_session(self):
        c=self.member();self.assertEqual(c.today()[0],200)
        try:
            self.auth.down=True
            s,b=c.today();self.assertEqual((s,b['code']),(503,'auth_unavailable'))
            type(self).now[0]+=3600   # token expired during the outage: refresh fails too, row stays
            s,b=c.today();self.assertEqual((s,b['code']),(503,'auth_unavailable'))
            self.auth.down=False
            self.assertEqual(c.today()[0],200)   # same cookie, refreshed afterwards
        finally:self.auth.down=False;type(self).now[0]=time.time()

    def test_refresh_and_revoked_refresh(self):
        c=self.member();c.today()
        type(self).now[0]+=3600-30   # access token within 60 s of expiry -> refreshed
        try:
            self.assertEqual(c.today()[0],200)
            self.assertIn('/token?grant_type=refresh_token',self.auth.calls)
            self.auth.revoked.update(self.auth.refresh.keys())
            type(self).now[0]+=3600
            s,b=c.today();self.assertEqual((s,b['code']),(403,'session_expired'))
            s,b=c.today();self.assertEqual((s,b['code']),(403,'login_required'))  # session row is gone
        finally:type(self).now[0]=time.time()

    def test_logout(self):
        c=self.member();c.today()
        s,_=c.req('POST','/api/logout',{});self.assertEqual(s,200)
        self.assertIn('Max-Age=0',c.last_set_cookie)
        self.assertEqual(c.today()[1]['code'],'login_required')

    def test_signup_verify_once(self):
        email='nieuw-%s@example.invalid'%uuid.uuid4().hex[:6];c=Client(self.port)
        s,b=c.req('POST','/api/signup',{'email':email,'password':'geheim123','name':'Nieuw Lid','username':'n'+uuid.uuid4().hex[:10],'adult':True,'terms':True})
        self.assertEqual((s,b),(200,{'ok':True}))
        s,b=c.req('POST','/api/verify',{'token_hash':'hash-'+email,'type':'signup'})
        self.assertEqual((s,b),(200,{'ok':True,'next':'/'}))
        self.assertEqual(c.today()[0],200)
        other=Client(self.port)
        s,b=other.req('POST','/api/verify',{'token_hash':'hash-'+email,'type':'signup'})
        self.assertEqual((s,b['code']),(403,'link_invalid'))
        with self.connect_admin() as db:
            user=self.auth.users[email][0]
            self.assertEqual(db.execute('select count(*) n from '+L.SCHEMA+'.workspaces where member_id=%s',[user]).fetchone()['n'],1)

    def test_signup_recover_never_reveal(self):
        c=self.member('bestaat-%s@example.invalid'%uuid.uuid4().hex[:6])
        known=next(e for e in self.auth.users if e.startswith('bestaat-'))
        for path,body in (('/api/signup',{'email':known,'password':'geheim123','name':'X','username':'x'+uuid.uuid4().hex[:10],'adult':True,'terms':True}),
                          ('/api/recover',{'email':known}),('/api/recover',{'email':'niemand@example.invalid'}),
                          ('/api/resend',{'email':known}),('/api/resend',{'email':'niemand@example.invalid'})):
            self.assertEqual(Client(self.port).req('POST',path,body),(200,{'ok':True}))

    def test_recovery_then_new_password(self):
        email='herstel-%s@example.invalid'%uuid.uuid4().hex[:6];self.auth.add_user(email,'oudwachtwoord')
        c=Client(self.port);c.req('POST','/api/recover',{'email':email})
        s,b=c.req('POST','/api/verify',{'token_hash':'rec-'+email,'type':'recovery'})
        self.assertEqual((s,b['next']),(200,'/#nieuw-wachtwoord'))
        c.today()
        self.assertEqual(c.req('POST','/api/password',{'password':'nieuwwachtwoord'})[0],200)
        self.assertEqual(Client(self.port).req('POST','/api/login',{'email':email,'password':'nieuwwachtwoord'})[0],200)

    def test_password_needs_csrf(self):
        c=self.member();c.today();c.csrf='fout'
        self.assertEqual(c.req('POST','/api/password',{'password':'nieuwwachtwoord'})[1]['code'],'csrf')

    def test_hosted_sidecar_missing_migration(self):
        import importlib,sys
        with self.connect_admin() as db:db.execute('drop schema if exists fmz_billing_local cascade')
        sys.path.insert(0,str(L.HERE/'billing_v1'))
        billing_store=importlib.import_module('billing_store')
        os.environ['FMZ_MODE']='hosted'
        try:
            with self.assertRaisesRegex(RuntimeError,'hosted_migration_missing:fmz_billing_local'):billing_store.BillingStore(self.dsn)
            with self.connect_admin() as db:
                self.assertIsNone(db.execute("select 1 from pg_namespace where nspname='fmz_billing_local'").fetchone())
        finally:os.environ.pop('FMZ_MODE',None)
        billing_store.BillingStore(self.dsn)  # local mode still creates it
        os.environ['FMZ_MODE']='hosted'
        try:billing_store.BillingStore(self.dsn)  # applied -> accepted online
        finally:os.environ.pop('FMZ_MODE',None)

    def test_primary_lookup_for_coach(self):
        email='coach-%s@example.invalid'%uuid.uuid4().hex[:6];c=self.member(email)
        ws=c.today()[1]['views'][0]['workspace'];user=self.auth.users[email][0]
        lookup=H.PrimaryLookup(self.connect_admin)
        self.assertEqual((lookup.get(user),lookup.get(str(uuid.uuid4())),lookup.get('geen-uuid')),(ws,None,None))

    def test_hosted_refuses_local_commands(self):
        os.environ['FMZ_MODE']='hosted'
        try:
            for cmd in ('bootstrap','accounts-remove'):
                with self.subTest(cmd),self.assertRaisesRegex(Denied,'hosted_serve_only'):L.main([cmd])
        finally:os.environ.pop('FMZ_MODE',None)

    def test_first_use_records_member_in_directory(self):
        import importlib,sys
        sys.path.insert(0,str(L.HERE/'directory_v1'))
        directory=importlib.import_module('directory_store').DirectoryStore(self.dsn)
        hook=H.directory_hook(self.auth,directory)
        app=H.build_hosted_app(self.dsn,self.auth,SessionStore(self.connect_admin,KEY),proef=True,on_provision=hook)
        email='lijst-%s@example.invalid'%uuid.uuid4().hex[:6];self.auth.add_user(email)
        tokens=self.auth.call('/token?grant_type=password',data={'email':email,'password':'geheim123'})
        session={'token':tokens['access_token'],'sub':self.auth.users[email][0],'csrf':'x'}
        app.workspaces_for(session);app.workspaces_for(session)
        rows=[m for m in directory.list() if m['user_id']==session['sub']]
        self.assertEqual(rows,[{'user_id':session['sub'],'email':email,'name':email.split('@')[0]}])

    # Eindreview 2026-12-20: a missed first write, or a changed name/e-mail, is repaired at the next login.
    def test_every_login_updates_the_member_list(self):
        import importlib,sys
        sys.path.insert(0,str(L.HERE/'directory_v1'))
        directory=importlib.import_module('directory_store').DirectoryStore(self.dsn)
        calls=[];hook=H.directory_hook(self.auth,directory)
        def flaky(sub,token):
            calls.append(sub)
            if len(calls)==1:raise OSError('supabase hiccup')
            hook(sub,token)
        app=H.build_hosted_app(self.dsn,self.auth,SessionStore(self.connect_admin,KEY),proef=True,on_provision=flaky)
        email='opnieuw-%s@example.invalid'%uuid.uuid4().hex[:6];self.auth.add_user(email)
        tokens=self.auth.call('/token?grant_type=password',data={'email':email,'password':'geheim123'})
        sub=self.auth.users[email][0]
        app.workspaces_for({'token':tokens['access_token'],'sub':sub,'csrf':'x'})   # first write fails
        self.assertEqual([m for m in directory.list() if m['user_id']==sub],[])
        app.login({'email':email,'password':'geheim123'})
        self.assertEqual([m['email'] for m in directory.list() if m['user_id']==sub],[email])

    def test_invite_link_goes_to_choose_a_password(self):
        email='uitnodiging-%s@example.invalid'%uuid.uuid4().hex[:6];self.auth.add_user(email)
        self.auth.links['inv-'+email]=('invite',email)
        status,body,_=self.app.public_post('/api/verify',{'token_hash':'inv-'+email,'type':'invite'})
        self.assertEqual((status,body['next']),(200,'/#nieuw-wachtwoord'))

    # --- gebruikersnaam (2026-12-22) -----------------------------------------------
    def signup(self,username,email=None,password='geheim123'):
        email=email or 'g-%s@example.invalid'%uuid.uuid4().hex[:8]
        return email,Client(self.port).req('POST','/api/signup',{'email':email,'password':password,'name':'Lid','username':username,'adult':True,'terms':True})

    # --- R7 (juridische check 2026-12-23): 18+ and the terms/privacy statement, checked by the server ---------------
    def test_signup_needs_18_plus_and_terms(self):
        name='r7'+uuid.uuid4().hex[:8]
        base={'email':'r7-%s@example.invalid'%uuid.uuid4().hex[:6],'password':'geheim123','name':'Lid','username':name}
        for extra in ({},{'adult':True},{'terms':True},{'adult':False,'terms':True},{'adult':True,'terms':False},{'adult':'ja','terms':True},{'adult':True,'terms':1}):
            with self.subTest(extra):
                s,b=Client(self.port).req('POST','/api/signup',{**base,**extra})
                self.assertEqual((s,b['code']),(403,'consent_required'))
        self.assertNotIn(base['email'],self.auth.users,'nothing reaches Supabase')
        s,_=Client(self.port).req('POST','/api/signup',{**base,'adult':True,'terms':True})
        self.assertEqual(s,200,'the username was not claimed by the refused tries')
        c=self.auth.consents[base['email']]
        self.assertEqual((c['adult'],c['terms']),(True,H.TERMS_VERSION))
        self.assertRegex(c['at'],r'^\d{4}-\d{2}-\d{2}T')

    def test_signup_needs_a_username(self):
        s,b=Client(self.port).req('POST','/api/signup',{'email':'zonder@example.invalid','password':'geheim123','name':'Lid','adult':True,'terms':True})
        self.assertEqual((s,b['code']),(403,'payload'))
        _,(s,b)=self.signup('a@b')
        self.assertEqual((s,b['code']),(403,'username_invalid'))

    def test_login_email_with_a_space_around_it(self):
        # Phone keyboards put a space after a suggested address; that must not look like a wrong password.
        email,(s,_)=self.signup('sp'+uuid.uuid4().hex[:8])
        self.assertEqual(s,200)
        for typed in (email+' ',' '+email):
            self.assertEqual(Client(self.port).req('POST','/api/login',{'email':typed,'password':'geheim123'})[0],200,repr(typed))
        # The password itself is never changed.
        self.assertEqual(Client(self.port).req('POST','/api/login',{'email':email,'password':'geheim123 '})[0],403)

    def test_login_with_username_any_case(self):
        name='Yan'+uuid.uuid4().hex[:8]
        email,(s,_)=self.signup('  '+name+' ')
        self.assertEqual(s,200)
        s,_=Client(self.port).req('POST','/api/login',{'email':name.upper(),'password':'geheim123'})
        self.assertEqual(s,200)
        self.assertEqual(Client(self.port).req('POST','/api/login',{'email':email,'password':'geheim123'})[0],200)

    def test_taken_username_never_reaches_supabase(self):
        name='bez'+uuid.uuid4().hex[:8]
        self.signup(name)
        email,(s,b)=self.signup(name.upper())
        self.assertEqual((s,b['code']),(403,'username_taken'))
        self.assertNotIn(email,self.auth.users)

    def test_failed_signup_frees_the_name(self):
        name='fout'+uuid.uuid4().hex[:8]
        original=self.auth.signup
        def refuse(*a):raise Denied('password_weak')
        self.auth.signup=refuse
        try:_,(s,b)=self.signup(name)
        finally:self.auth.signup=original
        self.assertEqual((s,b['code']),(403,'password_weak'))
        self.assertEqual(self.signup(name)[1][0],200)

    def test_unknown_username_looks_like_a_wrong_password(self):
        s,b=Client(self.port).req('POST','/api/login',{'email':'niemand'+uuid.uuid4().hex[:6],'password':'geheim123'})
        self.assertEqual((s,b['code']),(403,'auth_denied'))
        s,b=Client(self.port).req('POST','/api/login',{'email':'ongeldig!!','password':'geheim123'})
        self.assertEqual((s,b['code']),(403,'auth_denied'))


class HostedStoreBoundary(unittest.TestCase):
    def test_hosted_store_requires_verify_full_on_configured_host(self):
        cfg=type('C',(),{'pg_host':'db.example.supabase.com','proef':False})()
        bad=['host=127.0.0.1 dbname=x sslmode=disable','host=other.example.com dbname=x sslmode=verify-full sslrootcert=x']
        for dsn in bad:
            with self.subTest(dsn=dsn),self.assertRaises(Denied):H.HostedStore(dsn,FakeAuth(None),cfg)

if __name__=='__main__':unittest.main()
