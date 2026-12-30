"""Online stand of the Python backend (FMZ_MODE=hosted).

Only the Node front faces the internet; this backend stays on 127.0.0.1 behind it,
so server.py's Host/Origin checks stay as they are. What changes online:
- login through Supabase Auth (supabase_auth.SupabaseAuth), sessions in the database
  (hosted_sessions.SessionStore) behind a Secure cookie, refreshed server-side;
- each member sees only the workspaces the database links to them; a new member
  gets one on first use (provision_member);
- the database connection is TLS verify-full to the configured host.
"""
import http.cookies,json,os,secrets,sys,threading,time,uuid
import psycopg
from psycopg.conninfo import conninfo_to_dict,make_conninfo
from psycopg.rows import dict_row
from protocol import transaction
from server import Application
from store import SCHEMA,Denied,Store,digest,domain,identifier

REAL_RUN='16000000-0000-4000-8000-0000000009ee'  # durable_local.REAL_RUN
COOKIE='__Host-fmz'
# R7: the terms and privacy statement a new account accepts (www.fitmetzorge.com/documenten, v1.2); kept with the account.
TERMS_VERSION='AV-v1.2+privacy-v1.2'
COOKIE_ATTRS='; HttpOnly; Secure; SameSite=Lax; Path=/'
MAX_AGE=2592000
REFRESH_MARGIN=60


def hosted_dsn(cfg):
    if cfg.proef:
        return make_conninfo(host='127.0.0.1',hostaddr='127.0.0.1',port=cfg.pg_port,user=cfg.pg_user,
                             password=cfg.pg_password,dbname=cfg.pg_database,sslmode='disable')
    return make_conninfo(host=cfg.pg_host,port=cfg.pg_port,user=cfg.pg_user,password=cfg.pg_password,
                         dbname=cfg.pg_database,sslmode='verify-full',sslrootcert=cfg.pg_ca_file)


def check_dsn(dsn,cfg):
    s=conninfo_to_dict(dsn)
    if cfg.proef:
        if s.get('host')!='127.0.0.1' or s.get('hostaddr','127.0.0.1')!='127.0.0.1':raise Denied('hosted_database_boundary')
        return
    if s.get('host')!=cfg.pg_host or s.get('sslmode')!='verify-full' or not s.get('sslrootcert'):
        raise Denied('hosted_database_boundary')


# (idle kept, max open) per pool. Together under the Supabase session pooler's limit per user (15 on small
# compute), with room for a deploy overlap and the start-up checks.
# Online only the latest versions of a member's plan are kept (each is a full copy); older ones are pruned.
KEEP_REVISIONS=20
# Max open per instance: a deploy runs the old and new version side by side on the pooler's 15 (test_pool_limits).
HOSTED_POOLS={'primary':(2,3),'side':(1,2),'stores':(2,2)}


def connect_dsn(dsn):
    # TCP keepalive: notice a connection the pooler or a firewall dropped while idle.
    db=psycopg.connect(dsn,autocommit=True,row_factory=dict_row,prepare_threshold=None,connect_timeout=5,
                       keepalives=1,keepalives_idle=30,keepalives_interval=10,keepalives_count=3)
    # Session settings after connecting: the Supabase pooler does not accept startup options.
    db.execute("select set_config('statement_timeout','5000',false),set_config('lock_timeout','1000',false)")
    return db


class HostedStore(Store):
    """The primary store, online: same reads/writes as Store, different connection boundary."""
    def __init__(self,dsn,auth,cfg,*,reminders_enabled=True,observer=None):
        check_dsn(dsn,cfg)
        self.reminders_enabled=reminders_enabled
        self.dsn=dsn;self.auth=auth;self.observer=observer;self.full_day21=False;self.lifecycle_observer=None
        self.keep_revisions=KEEP_REVISIONS
    def connect(self):return connect_dsn(self.dsn)
    def after_change(self,db,workspace):
        # Only the last KEEP_REVISIONS full copies stay (prune_history, migration 20261220130000).
        db.execute('select '+SCHEMA+'.prune_history(%s,%s)',[workspace,self.keep_revisions])
    def bind(self,db,claims,request):
        # Per transaction: pooled connections are reset with DISCARD ALL between uses.
        db.execute("select set_config('statement_timeout','5000',true),set_config('lock_timeout','1000',true)")
        super().bind(db,claims,request)


class PrimaryLookup:
    """Online stand-in for the coach store's fixed {member: primary workspace} map."""
    def __init__(self,connect):self._connect=connect
    def get(self,member,default=None):
        try:member=identifier(member)
        except Denied:return default
        with self._connect() as db:
            row=db.execute('select id from '+SCHEMA+'.workspaces where member_id=%s and fixture_run=%s order by id limit 1',
                           [member,REAL_RUN]).fetchone()
        return str(row['id']) if row else default


class HostedApplication(Application):
    def __init__(self,store,sessions,*,on_provision=None):
        super().__init__(store,[],enabled=True)
        self.sessions_db=sessions;self.on_provision=on_provision
        self.usernames=None   # directory_v1 DirectoryStore online: username -> e-mail
        self.provision_lock=threading.Lock()

    # --- sessions -------------------------------------------------------------
    @staticmethod
    def cookie(sid):return COOKIE+'='+sid+COOKIE_ATTRS+'; Max-Age='+str(MAX_AGE)
    def session(self,cookie):
        jar=http.cookies.SimpleCookie()
        try:jar.load(cookie or '');sid=jar[COOKIE].value
        except (KeyError,http.cookies.CookieError):raise Denied('login_required') from None
        row=self.sessions_db.get(sid)
        if not row:raise Denied('login_required')
        token=row['access']
        try:
            claims=self.store.auth.verify(token)
            fresh=claims['exp']-time.time()>REFRESH_MARGIN if 'exp' in claims else True
            clock=getattr(self.store.auth,'clock',None)
            if clock and 'exp' in claims:fresh=claims['exp']-clock()>REFRESH_MARGIN
        except Denied as e:
            if str(e)=='auth_unavailable':raise   # Supabase hiccup: keep the session, answer 503
            fresh=False
        if not fresh:
            try:
                out=self.store.auth.call('/token?grant_type=refresh_token',data={'refresh_token':row['refresh']})
                token=out['access_token'];self.store.auth.verify(token)
                self.sessions_db.update_tokens(sid,token,out['refresh_token'])
            except Denied as e:
                if str(e)=='auth_unavailable':raise   # only a definitive refusal ends the session
                self.sessions_db.delete(sid);raise Denied('session_expired') from None
            except (KeyError,TypeError):
                self.sessions_db.delete(sid);raise Denied('session_expired') from None
        return sid,{'token':token,'csrf':row['csrf'],'sub':row['user_id']}

    def login(self,data):
        if set(data)!={'email','password'} or not all(isinstance(v,str) and 0<len(v)<=320 for v in data.values()):
            raise Denied('payload')
        data={'email':data['email'].strip(),'password':data['password']}   # a phone keyboard adds a space after the address
        if '@' not in data['email']:
            # A username: look up its e-mail. Unknown name = same answer as a wrong password.
            email=None
            try:email=self.usernames.email_for(data['email']) if self.usernames else None
            except Exception:email=None
            if not email:raise Denied('auth_denied')
            data={'email':email,'password':data['password']}
        out=self.store.auth.call('/token?grant_type=password',data=data)
        return self._open(out)
    def _open(self,tokens):
        claims=self.store.auth.verify(tokens['access_token'])
        sid,_=self.sessions_db.create(claims['sub'],tokens['access_token'],tokens['refresh_token'])
        if self.on_provision:
            # Every login also refreshes the member list (repairs a missed first write, picks up a new name).
            try:self.on_provision(claims['sub'],tokens['access_token'])
            except Exception:pass
        return {'ok':True},self.cookie(sid)
    def logout(self,sid,session):
        try:self.store.auth.call('/logout?scope=local',session['token'],{},method='POST')
        except Denied:pass
        forget=getattr(self.store.auth,'forget',None)
        if forget:forget(session['token'])
        self.sessions_db.delete(sid)
        return COOKIE+'='+COOKIE_ATTRS+'; Max-Age=0'

    # --- open routes (no session) ------------------------------------------------
    def public_post(self,path,data):
        auth=self.store.auth
        if path=='/api/signup':
            # R7 (juridische check 2026-12-23): only with "Ik ben 18 jaar of ouder" and the terms/privacy box, both ticked (true).
            if set(data)-{'adult','terms'}!={'email','password','name','username'} or not all(isinstance(data[k],str) for k in ('email','password','name','username')):raise Denied('payload')
            if data.get('adult') is not True or data.get('terms') is not True:raise Denied('consent_required')
            if not self.usernames:raise Denied('auth_unavailable')
            try:new=self.usernames.claim_username(data['username'],data['email'])
            except Exception as e:
                if type(e).__name__!='Invalid':raise   # directory_store.Invalid: a refusal, not an outage
                raise Denied(str(e) if str(e) in ('username_taken','username_invalid') else 'signup_invalid') from None
            consent={'adult':True,'terms':TERMS_VERSION,'at':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
            try:auth.signup(data['email'],data['password'],data['name'],consent)
            except Exception:
                if new:self.usernames.release_username(data['username'],data['email'])
                raise
            return 200,{'ok':True}
        if path=='/api/recover':
            if set(data)!={'email'}:raise Denied('payload')
            auth.recover(data['email']);return 200,{'ok':True}
        if path=='/api/resend':
            if set(data)!={'email'} or not isinstance(data['email'],str):raise Denied('payload')
            auth.resend(data['email']);return 200,{'ok':True}   # same answer for every address
        if path=='/api/verify':
            if set(data)!={'token_hash','type'} or not all(isinstance(v,str) for v in data.values()):raise Denied('payload')
            tokens=auth.verify_link(data['token_hash'],data['type'])
            body,cookie=self._open(tokens)
            # Recovery and an invitation (account made by the owner) both need the member to choose a password.
            body['next']='/#nieuw-wachtwoord' if data['type'] in ('recovery','invite') else '/'
            return 200,body,cookie
        return None
    def session_post(self,path,session,data):
        if path=='/api/password':
            if set(data)!={'password'}:raise Denied('payload')
            self.store.auth.set_password(session['token'],data['password']);return 200,{'ok':True}
        return None

    # --- workspaces from the database -------------------------------------------
    def _bound(self,session,query,params):
        claims=self.store.auth.verify(session['token'])
        with transaction(self.store.connect,self.store.observer,'directory') as db:
            self.store.bind(db,{'sub':claims['sub'],'session_id':claims['session_id']},str(uuid.uuid4()))
            return claims,db.execute(query,params).fetchall()
    def workspaces_for(self,session):
        sub=identifier(session['sub'])
        q='select id from '+SCHEMA+'.workspaces where member_id=%s or trainer_id=%s order by id'
        _,rows=self._bound(session,q,[sub,sub])
        if rows:return [str(r['id']) for r in rows]
        state=json.dumps(domain('initial',route='B'),separators=(',',':'))
        with self.provision_lock:
            claims,rows=self._bound(session,'select '+SCHEMA+'.provision_member(%s,%s,%s) w',[sub,state,digest(state)])
        if self.on_provision:
            try:self.on_provision(sub,session['token'])
            except Exception:pass  # the member list is a convenience; never block the member
        return [str(rows[0]['w'])]
    def allows(self,session,workspace):
        return identifier(workspace) in self.workspaces_for(session)


def directory_hook(auth,directory):
    """After a member's first use: put name + e-mail in the online member list (directory_v1)."""
    def record(sub,token):
        profile=auth.user(token)
        if profile['id']==sub:directory.put(sub,profile['email'],profile['name'])
    return record


def build_hosted_app(dsn,auth,sessions,*,proef=False,cfg=None,on_provision=None):
    cfg=cfg or type('ProefConfig',(),{'proef':proef,'pg_host':'127.0.0.1'})()
    store=HostedStore(dsn,auth,cfg)
    return HostedApplication(store,sessions,on_provision=on_provision)


def serve_hosted(port):
    """`durable_local.py serve` with FMZ_MODE=hosted: config from the environment only."""
    import durable_speed,hosted_config
    from durable_local import HERE as APP,run_backend,sidecar_stores
    from hosted_sessions import SessionStore
    from server import serve
    from supabase_auth import SupabaseAuth
    cfg=hosted_config.load(os.environ)
    dsn=hosted_dsn(cfg)
    auth=SupabaseAuth(cfg.supabase_url,cfg.supabase_anon_key,proef=cfg.proef)
    pool=durable_speed.ConnectionPool(lambda:connect_dsn(dsn),size=HOSTED_POOLS['primary'][0],max_open=HOSTED_POOLS['primary'][1])
    # Sessions and the coach lookup use `with connect() as db`: the store-style pool supports that.
    side=durable_speed.StoreConnections(lambda:connect_dsn(dsn),size=HOSTED_POOLS['side'][0],max_open=HOSTED_POOLS['side'][1])
    sessions=SessionStore(lambda:side.connect(autocommit=True),cfg.session_key)
    app=build_hosted_app(dsn,auth,sessions,cfg=cfg)
    app.store.connect=pool.connect
    workers=durable_speed.DomainWorkers(os.environ.get('FMZ_NODE','node'),APP/'domain_worker.cjs',size=3)
    durable_speed.install(workers)
    # The first member after a (re)start otherwise waits for Node workers and new database connections.
    durable_speed.warm_up(workers,pool,side)
    lookup=PrimaryLookup(lambda:side.connect(autocommit=True))
    stores=sidecar_stores(dsn,{},connect=lambda:connect_dsn(dsn),pool=HOSTED_POOLS['stores'])
    for s in stores:
        if type(s).__name__=='CoachStore':s.primary=lookup  # it copies a dict at start; online it asks the database
        if type(s).__name__=='DirectoryStore':app.on_provision=directory_hook(auth,s);app.usernames=s
    sessions.purge()
    server=serve(app,port)
    run_backend(server,stores,{'backend_port':server.server_port,'durable':True,'auth':'supabase','hosted':True})
