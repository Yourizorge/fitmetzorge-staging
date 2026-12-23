"""Durable LOCAL app backend on a real loopback PostgreSQL 17 (Windows service).

Reuses the existing Store / RegistrationStore / ComposedStore / server.py
Application unchanged. Only three local adapters are added here:

1. LoopbackStore / LoopbackRegistrationStore: identical to the originals except
   that the constructor accepts a *plaintext* connection to exactly 127.0.0.1.
   The local Windows service runs with ssl=off; the original Store insists on
   TLS verify-full (CI cluster). No other host is ever accepted.
2. LocalTestAuth: a clearly-labelled LOCAL TEST LOGIN that mirrors the small
   GoTrue surface server.py uses (/token, /logout, verify). Passwords are scrypt
   hashes in a local auth.users table; sessions are real auth.sessions rows, so
   the original Store.bind() session check (expiry/revocation) still applies.
   This is NOT Supabase Auth; real GoTrue is a later hosted step.
3. bootstrap(): create the local database (if missing), the minimal auth schema,
   apply the existing candidate migrations once, and seed synthetic accounts.

The connection password is read at runtime from the private env file and is
never printed, logged or written anywhere.
"""
import argparse,hashlib,hmac,json,os,pathlib,re,secrets,sys,threading,time,uuid
import psycopg
from psycopg.rows import dict_row
from psycopg.conninfo import conninfo_to_dict,make_conninfo
from store import Store,Denied,domain,digest,identifier,SCHEMA
from registration_store import RegistrationStore

HERE=pathlib.Path(__file__).resolve().parent
DEFAULT_ENV=pathlib.Path(r'C:\Users\Fitme\Documents\FitMetZorge\_lokaal\postgres-lokaal.env')
DEFAULT_DATABASE='fmz_staging_lokaal'
# Only databases with this prefix are ever created/dropped by this module.
OWNED_PREFIX='fmz_staging_lokaal'
FIXTURE_PASSWORD='fixture-only'  # public synthetic fixture value, not a secret
FIXTURE_RUN='16000000-0000-4000-8000-000000000900'
REAL_RUN='16000000-0000-4000-8000-0000000009ee'  # echte leden (provision_member)
FAR_FUTURE='2099-12-31T00:00:00Z'
SESSION_SECONDS=900
_uid=lambda n:'16000000-0000-4000-8000-'+str(n).zfill(12)
# Synthetic accounts only. Each member owns one Route B primary workspace and
# one registratie12 workout workspace (journey12: start12/register12/finish12).
ACCOUNTS={
    'member':{'user':_uid(1),'primary':_uid(101),'workout':_uid(201)},
    'member2':{'user':_uid(2),'primary':_uid(102),'workout':_uid(202)},
}
EMAIL=lambda name:name+'@example.invalid'
# Youri AI onboarding (claude/youri-intake): fresh synthetic sign-ups for the
# onboarding demo, seeded separately and idempotently. Primary Route B workspace
# only (no registratie12 workout workspace, so the registration bindings stay 2).
ONBOARDING_ACCOUNTS={
    'member3':{'user':_uid(3),'primary':_uid(103)},
    'member4':{'user':_uid(4),'primary':_uid(104)},
    # billing_v1: the owner (Youri) as a synthetic local login. The front treats
    # exactly this user id as owner (FMZ_OWNER_ACTOR); it is not a trainer role.
    'youri':{'user':_uid(9),'primary':_uid(109)},
}

# Migration practice only: real accounts listed in a JSON file OUTSIDE git, named by
# FMZ_LOCAL_ACCOUNTS. Unset (the default) means none. They get a primary workspace
# and an unusable random password (no login until an invite), never a migrated one.
_UUID=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
_EMAIL=re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$',re.I)
def local_accounts(path=None):
    if path is None:return {}
    path=pathlib.Path(path)
    if not path.exists():return {}
    rows=json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(rows,list):raise ValueError('local_accounts')
    fixed={i for a in {**ACCOUNTS,**ONBOARDING_ACCOUNTS}.values() for i in a.values()}
    out={};seen=set(fixed)
    for r in rows:
        if not isinstance(r,dict) or set(r)!={'user','primary','email','name'}:raise ValueError('local_accounts')
        if not all(isinstance(r[k],str) for k in r) or not _UUID.match(r['user']) or not _UUID.match(r['primary']):raise ValueError('local_accounts')
        if not _EMAIL.match(r['email']) or not 0<len(r['name'].strip())<=80:raise ValueError('local_accounts')
        if r['user'] in seen or r['primary'] in seen or r['user']==r['primary']:raise ValueError('local_accounts')
        seen|={r['user'],r['primary']};out[r['user']]=dict(r)
    return out
def configured_local_accounts():
    return local_accounts(os.environ.get('FMZ_LOCAL_ACCOUNTS') or None)


def read_env(path=None):
    path=pathlib.Path(path or os.environ.get('FMZ_PG_ENV_FILE') or DEFAULT_ENV)
    values={}
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        line=line.strip()
        if line and not line.startswith('#') and '=' in line:
            key,value=line.split('=',1);values[key.strip()]=value.strip()
    if values.get('PGHOST')!='127.0.0.1':raise Denied('local_database_boundary')
    return values


def database_name(name):
    if not re.fullmatch(OWNED_PREFIX+r'[a-z0-9_]{0,32}',name or ''):raise Denied('database_name')
    return name


def dsn_for(env,database):
    # Plaintext, but only ever to the loopback address of this machine.
    return make_conninfo(host='127.0.0.1',hostaddr='127.0.0.1',port=env.get('PGPORT','5432'),
        user=env['PGUSER'],password=env['PGPASSWORD'],dbname=database,sslmode='disable')


def check_plain_loopback(dsn):
    settings=conninfo_to_dict(dsn)
    if settings.get('host')!='127.0.0.1' or settings.get('hostaddr','127.0.0.1')!='127.0.0.1' \
       or settings.get('sslmode')!='disable' or os.environ.get('PGHOSTADDR','127.0.0.1')!='127.0.0.1':
        raise Denied('local_database_boundary')


def _init_store_fields(store,dsn,auth,enabled,observer,full_day21,lifecycle_observer,reminders_enabled):
    """Same attributes and checks as Store.__init__, minus the TLS requirement."""
    if enabled is not True:raise Denied('feature_disabled')
    if type(reminders_enabled) is not bool:raise Denied('reminder_configuration')
    check_plain_loopback(dsn)
    if lifecycle_observer is not None and not callable(lifecycle_observer):raise Denied('lifecycle_observer')
    store.reminders_enabled=reminders_enabled
    store.dsn=dsn;store.auth=auth;store.observer=observer;store.full_day21=full_day21 is True
    store.lifecycle_observer=lifecycle_observer


class LoopbackStore(Store):
    def __init__(self,dsn,auth,enabled=False,observer=None,full_day21=False,*,lifecycle_observer=None,reminders_enabled=False):
        _init_store_fields(self,dsn,auth,enabled,observer,full_day21,lifecycle_observer,reminders_enabled)


class LoopbackRegistrationStore(RegistrationStore):
    def __init__(self,dsn,auth,bindings,enabled=False,observer=None,journey=False,*,lifecycle_observer=None):
        _init_store_fields(self,dsn,auth,enabled,observer,False,lifecycle_observer,False)
        if not isinstance(bindings,dict) or not 1<=len(bindings)<=3:raise Denied('slice_bindings')
        self.bindings={identifier(w):identifier(a) for w,a in bindings.items()}
        self.journey=journey is True


def hash_password(password,salt=None):
    salt=salt or secrets.token_bytes(16)
    value=hashlib.scrypt(password.encode(),salt=salt,n=2**14,r=8,p=1,dklen=32)
    return 'scrypt$'+salt.hex()+'$'+value.hex()


def check_password(password,stored):
    try:
        kind,salt,value=stored.split('$')
        if kind!='scrypt':return False
        return hmac.compare_digest(hash_password(password,bytes.fromhex(salt)),stored)
    except (ValueError,AttributeError):return False


class LocalTestAuth:
    """LOCAL TEST LOGIN — not Supabase GoTrue. Same call()/verify() surface as store.LocalAuth.

    Tokens are opaque random strings kept in this process only; a server restart
    therefore requires a new login. The session row lives in auth.sessions and is
    checked by the original Store.bind() on every read and write.
    """
    def __init__(self,dsn):
        check_plain_loopback(dsn)
        self.dsn=dsn;self.tokens={};self.lock=threading.Lock()
    def connect(self):
        return psycopg.connect(self.dsn,autocommit=True,row_factory=dict_row,connect_timeout=5)
    def call(self,path,token=None,data=None,method=None):
        if path=='/token?grant_type=password':
            if not isinstance(data,dict) or set(data)!={'email','password'} or not all(isinstance(v,str) and 0<len(v)<=320 for v in data.values()):
                raise Denied('auth_denied')
            with self.connect() as db:
                row=db.execute('select id,encrypted_password from auth.users where email=%s',[data['email'].lower()]).fetchone()
                stored=row['encrypted_password'] if row else hash_password('timing-equaliser')
                if not check_password(data['password'],stored) or not row:raise Denied('auth_denied')
                session=str(uuid.uuid4())
                db.execute("insert into auth.sessions(id,user_id,not_after) values(%s,%s,now()+make_interval(secs=>%s))",
                           [session,row['id'],SESSION_SECONDS])
            token=secrets.token_urlsafe(32)
            with self.lock:
                now=time.time()
                self.tokens={k:v for k,v in self.tokens.items() if v['exp']>now}
                self.tokens[token]={'sub':str(row['id']),'session_id':session,'exp':now+SESSION_SECONDS}
            return {'access_token':token,'token_type':'local_test_only'}
        if path=='/logout?scope=local':
            claims=self.verify(token)
            with self.connect() as db:
                db.execute('update auth.sessions set not_after=now() where id=%s and user_id=%s',[claims['session_id'],claims['sub']])
            with self.lock:self.tokens.pop(token,None)
            return {}
        raise Denied('auth_denied')
    def verify(self,token):
        with self.lock:value=self.tokens.get(token) if isinstance(token,str) else None
        if not value or value['exp']<=time.time():raise Denied('auth_denied')
        return {'sub':identifier(value['sub']),'session_id':identifier(value['session_id'])}


def admin_connect(dsn):
    return psycopg.connect(dsn,autocommit=True,row_factory=dict_row,connect_timeout=5)


def ensure_database(env,database,recreate=False):
    database_name(database)
    with admin_connect(dsn_for(env,'postgres')) as db:
        exists=db.execute('select 1 from pg_database where datname=%s',[database]).fetchone()
        if exists and recreate:
            if not database.startswith(OWNED_PREFIX+'_test'):raise Denied('recreate_only_test_database')
            db.execute('drop database '+database+' with (force)');exists=None
        if not exists:db.execute('create database '+database)
        return not exists


ROLE_LINE='create role fmz6e_integration_server nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;'


def migration_text(db,path):
    text=path.read_text(encoding='utf-8')
    role=db.execute('select rolcanlogin,rolsuper,rolinherit,rolbypassrls,rolcreatedb,rolcreaterole from pg_roles where rolname=%s',
                    ['fmz6e_integration_server']).fetchone()
    if role and ROLE_LINE in text:
        # Roles are cluster-wide. Another local database on this service already
        # created it; accept only the exact restricted attributes, then skip creation.
        if any(role.values()):raise Denied('integration_role_attributes')
        text=text.replace(ROLE_LINE,'-- role already present on this local cluster (checked attributes)')
    return text


def migration_digest(raw):
    """SHA-256 of a migration with CRLF normalised to LF: a Windows vs Unix checkout of
    the same file must not count as 'changed after apply'; any content change still does."""
    return hashlib.sha256(raw.replace(b'\r\n',b'\n')).hexdigest()


def migration_matches(stored,raw):
    """True when a recorded hash belongs to this file's content in either line-ending form
    (rows recorded before normalisation hold the raw-bytes hash of the checkout then)."""
    lf=raw.replace(b'\r\n',b'\n')
    return stored in {hashlib.sha256(lf).hexdigest(),hashlib.sha256(lf.replace(b'\n',b'\r\n')).hexdigest()}


def ensure_schema(db):
    migration_bookkeeping(db)
    db.execute("comment on schema fmz_local is 'LOCAL durable app bookkeeping only (applied migrations).'")
    for role in ('anon','authenticated','service_role'):
        if not db.execute('select 1 from pg_roles where rolname=%s',[role]).fetchone():
            db.execute('create role '+role+' nologin')
    # LOCAL TEST LOGIN tables. Shape is a strict subset of what Store.bind() needs
    # from Supabase auth (users.id, sessions.id/user_id/not_after) plus email/hash.
    db.execute('create schema if not exists auth')
    db.execute('create table if not exists auth.users(id uuid primary key,email text unique not null,'
               'encrypted_password text not null,created_at timestamptz not null default now())')
    db.execute('create table if not exists auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),'
               'not_after timestamptz,created_at timestamptz not null default now())')
    db.execute("comment on schema auth is 'LOCAL TEST LOGIN ONLY - not Supabase GoTrue'")
    db.execute('revoke all on schema auth from public')
    return apply_migrations(db)


def migration_bookkeeping(db):
    db.execute('create schema if not exists fmz_local')
    db.execute('create table if not exists fmz_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')


def pending_migrations(db):
    """Names of supabase/migrations/*.sql not applied yet (read only; [] bookkeeping absent = all)."""
    have=db.execute("select 1 from information_schema.tables where table_schema='fmz_local' and table_name='migrations'").fetchone()
    applied={r['name'] for r in db.execute('select name from fmz_local.migrations').fetchall()} if have else set()
    return [p.name for p in sorted((HERE/'supabase/migrations').glob('*.sql')) if p.name not in applied]


def apply_migrations(db):
    """Apply supabase/migrations/*.sql in order, recorded in fmz_local.migrations (local and hosted_migrate.py)."""
    applied={r['name']:r['sha256'] for r in db.execute('select name,sha256 from fmz_local.migrations').fetchall()}
    done=[]
    for path in sorted((HERE/'supabase/migrations').glob('*.sql')):
        raw=path.read_bytes();sha=migration_digest(raw)
        if path.name in applied:
            if not migration_matches(applied[path.name],raw):raise Denied('migration_changed_after_apply')
            if applied[path.name]!=sha:
                db.execute('update fmz_local.migrations set sha256=%s where name=%s',[sha,path.name])
            continue
        if path.name.startswith('20261014105919') and db.execute("select 1 from pg_namespace where nspname=%s",[SCHEMA]).fetchone():
            raise Denied('migration_state_unknown')
        db.execute(migration_text(db,path))
        db.execute('insert into fmz_local.migrations(name,sha256) values(%s,%s)',[path.name,sha])
        done.append(path.name)
    return done


def _bind_admin(db,user):
    claims={'sub':user,'session_id':str(uuid.uuid4())}
    db.execute("select set_config('fmz6e.verified_session',%s,true),set_config('request.jwt.claims',%s,true),set_config('fmz6e.request_id',%s,true)",
               [claims['session_id'],json.dumps(claims),str(uuid.uuid4())])


def seed(db):
    created=[]
    for name,ids in {**ACCOUNTS,**ONBOARDING_ACCOUNTS}.items():
        user=ids['user']
        with db.transaction():
            if not db.execute('select 1 from auth.users where id=%s',[user]).fetchone():
                db.execute('insert into auth.users(id,email,encrypted_password) values(%s,%s,%s)',
                           [user,EMAIL(name),hash_password(FIXTURE_PASSWORD)])
            if not db.execute('select 1 from '+SCHEMA+'.subjects where user_id=%s',[user]).fetchone():
                db.execute('insert into '+SCHEMA+'.subjects values(%s,true,true,%s)',[user,FAR_FUTURE])
            for kind in ('primary','workout'):
                if kind not in ids:continue  # onboarding accounts: primary only
                workspace=ids[kind]
                if db.execute('select 1 from '+SCHEMA+'.workspaces where id=%s',[workspace]).fetchone():continue
                _bind_admin(db,user)
                state=domain('initial',route='B') if kind=='primary' else domain('registration_initial')
                raw=json.dumps(state,separators=(',',':'))
                db.execute('insert into '+SCHEMA+'.workspaces(id,fixture_run,member_id,trainer_id,owner_id,route,expires_at,state_text,state_sha) '
                           'values(%s,%s,%s,null,%s,%s,%s,%s,%s)',[workspace,FIXTURE_RUN,user,user,'B',FAR_FUTURE,raw,digest(raw)])
                db.execute('insert into '+SCHEMA+'.revisions(workspace_id,version,state_text,state_sha) values(%s,0,%s,%s)',
                           [workspace,raw,digest(raw)])
                created.append(name+':'+kind)
    for a in configured_local_accounts().values():
        user,workspace=a['user'],a['primary']
        with db.transaction():
            if not db.execute('select 1 from auth.users where id=%s',[user]).fetchone():
                db.execute('insert into auth.users(id,email,encrypted_password) values(%s,%s,%s)',
                           [user,a['email'].lower(),hash_password(secrets.token_urlsafe(32))])
            if not db.execute('select 1 from '+SCHEMA+'.subjects where user_id=%s',[user]).fetchone():
                db.execute('insert into '+SCHEMA+'.subjects values(%s,true,true,%s)',[user,FAR_FUTURE])
            if db.execute('select 1 from '+SCHEMA+'.workspaces where id=%s',[workspace]).fetchone():continue
            _bind_admin(db,user)
            raw=json.dumps(domain('initial',route='B'),separators=(',',':'))
            db.execute('insert into '+SCHEMA+'.workspaces(id,fixture_run,member_id,trainer_id,owner_id,route,expires_at,state_text,state_sha) '
                       'values(%s,%s,%s,null,%s,%s,%s,%s,%s)',[workspace,FIXTURE_RUN,user,user,'B',FAR_FUTURE,raw,digest(raw)])
            db.execute('insert into '+SCHEMA+'.revisions(workspace_id,version,state_text,state_sha) values(%s,0,%s,%s)',
                       [workspace,raw,digest(raw)])
            created.append('local:'+user[-4:])
    return created


def remove_local_accounts(db):
    """Undo for migration practice: delete exactly the configured local accounts."""
    gone=[]
    for a in configured_local_accounts().values():
        with db.transaction():
            _bind_admin(db,a['user'])
            db.execute('delete from '+SCHEMA+'.revisions where workspace_id=%s',[a['primary']])
            db.execute('delete from '+SCHEMA+'.workspaces where id=%s',[a['primary']])
            db.execute('delete from '+SCHEMA+'.subjects where user_id=%s',[a['user']])
            db.execute('delete from auth.sessions where user_id=%s',[a['user']])
            db.execute('delete from auth.users where id=%s',[a['user']])
            gone.append('local:'+a['user'][-4:])
    return gone


def primary_workspaces():
    """{member user id: primary workspace id} for the seeded synthetic accounts."""
    out={a['user']:a['primary'] for a in {**ACCOUNTS,**ONBOARDING_ACCOUNTS}.values()}
    out.update({a['user']:a['primary'] for a in configured_local_accounts().values()})
    return out


def bootstrap(env,database,recreate=False):
    created_db=ensure_database(env,database,recreate)
    with admin_connect(dsn_for(env,database)) as db:
        migrations=ensure_schema(db)
        seeded=seed(db)
    return {'database':database,'created_database':created_db,'applied_migrations':migrations,'seeded':seeded}


def build_app(env,database):
    from server import Application
    from composed_store import ComposedStore
    dsn=dsn_for(env,database);auth=LocalTestAuth(dsn)
    primary_workspaces=[a['primary'] for a in ACCOUNTS.values()]+[a['primary'] for a in ONBOARDING_ACCOUNTS.values()]
    primary_workspaces+=[a['primary'] for a in configured_local_accounts().values()]
    bindings={a['workout']:a['user'] for a in ACCOUNTS.values()}
    # Package21/full day registration stays off. Reminders follow the preview UI.
    primary=LoopbackStore(dsn,auth,enabled=True,full_day21=False,reminders_enabled=True)
    registration=LoopbackRegistrationStore(dsn,auth,bindings,enabled=True,journey=True)
    # Local speed-ups (durable_speed.py): reused connections and persistent domain workers.
    import durable_speed
    # Instance attribute only: the store classes keep Store.connect (see test_durable_local UnitBoundaries).
    pool=durable_speed.ConnectionPool(lambda:Store.connect(primary),size=6)
    primary.connect=pool.connect;registration.connect=pool.connect
    workers=durable_speed.DomainWorkers(os.environ.get('FMZ_NODE','node'),HERE/'domain_worker.cjs',size=3)
    durable_speed.install(workers)
    durable_speed.warm_up(workers,pool)   # first request after a start: no wait for Node or new connections
    store=ComposedStore(primary,primary_workspaces,registration)
    return Application(store,primary_workspaces+list(bindings),enabled=True)


def serve_main(env,database,port):
    from server import serve
    app=build_app(env,database)
    server=serve(app,port)
    stores=sidecar_stores(dsn_for(env,database),primary_workspaces())
    run_backend(server,stores,{'backend_port':server.server_port,'database':database,'durable':True,
                               'auth':'local_test_login_not_gotrue','hosted':False})


def sidecar_stores(dsn,primary,connect=None,pool=(8,None)):
    """The 9 extension stores behind the front's private pipe; local and online share this."""
    # Youri AI notifications (youri_ai_v1/notify_store.py): its own schema in this
    # same database, reached only over the front's private stdin/stdout pipe.
    sys.path.insert(0,str(HERE/'youri_ai_v1'))
    import notify_store
    youri=notify_store.NotifyStore(dsn)
    # Subscriptions/trial/grants (billing_v1/billing_store.py): same private pipe,
    # requests tagged "billing":1 instead of "youri":1.
    sys.path.append(str(HERE/'billing_v1'))
    import billing_store
    billing=billing_store.BillingStore(dsn)
    # Owner administration (geld_v1/geld_store.py): requests tagged "geld":1.
    sys.path.append(str(HERE/'geld_v1'))
    import geld_store
    geld=geld_store.GeldStore(dsn)
    # Growth: training log, invite codes, loyalty rewards (growth_v1/growth_store.py): "growth":1.
    sys.path.append(str(HERE/'growth_v1'))
    import growth_store
    growth=growth_store.GrowthStore(dsn)
    # Achievements, week streak, notifications (achieve_v1/achieve_store.py): "achieve":1.
    sys.path.append(str(HERE/'achieve_v1'))
    import achieve_store
    achieve=achieve_store.AchieveStore(dsn)
    # Trainer relations, consent, notes + consent-checked member view (coach_v1/coach_store.py): "coach":1.
    sys.path.append(str(HERE/'coach_v1'))
    import coach_store
    coach=coach_store.CoachStore(dsn,primary)
    # Nieuwe ledenapp: own trackers + chat with Youri (member_v1/member_store.py): "member":1.
    sys.path.append(str(HERE/'member_v1'))
    import member_store
    member=member_store.MemberStore(dsn)
    # Fase 11 owner numbers: anonymous weekly usage counts, cancel reasons (cijfers_v1/cijfers_store.py): "cijfers":1.
    sys.path.append(str(HERE/'cijfers_v1'))
    import cijfers_store
    cijfers=cijfers_store.CijfersStore(dsn)
    # Local speed-up (durable_speed.py): the extension stores share reused connections.
    import durable_speed
    store_conns=durable_speed.StoreConnections(connect or (lambda:psycopg.connect(dsn,autocommit=True,row_factory=dict_row,connect_timeout=5)),size=pool[0],max_open=pool[1])
    # Youri AI progress photos, member-only, sealed bytes (fotocheck_v1/fotocheck_store.py): "fotocheck":1.
    sys.path.append(str(HERE/'fotocheck_v1'))
    import fotocheck_store
    fotocheck=fotocheck_store.FotocheckStore(dsn)
    # Online member list, name + e-mail per account (directory_v1/directory_store.py): "directory":1.
    sys.path.append(str(HERE/'directory_v1'))
    import directory_store
    directory=directory_store.DirectoryStore(dsn)
    # AVG export/wipe of one member: workspaces, login, sessions, member list, coach photos (privacy_v1/privacy_store.py): "privacy":1.
    sys.path.append(str(HERE/'privacy_v1'))
    import privacy_store
    privacy=privacy_store.PrivacyStore(dsn)
    stores=(youri,billing,geld,growth,achieve,coach,member,cijfers,fotocheck,directory,privacy)
    for s in stores:s.connect=store_conns.connect
    return stores


def run_backend(server,stores,info):
    import durable_speed
    out_lock=threading.Lock()
    def watch_parent():
        # The front process owns us through stdin: EOF means it is gone. Lines on
        # stdin are Youri, billing or geld store requests; any other input is ignored.
        def write(reply):
            with out_lock:sys.stdout.write(reply+'\n');sys.stdout.flush()
        try:
            # Requests run side by side; replies carry their tag and id.
            durable_speed.serve_lines(sys.stdin,[s.handle_line for s in stores],write,workers=6)
        finally:threading.Thread(target=server.shutdown,daemon=True).start()
    if os.environ.get('FMZ_DURABLE_WATCH_STDIN')=='1':threading.Thread(target=watch_parent,daemon=True).start()
    print(json.dumps(info),flush=True)
    try:server.serve_forever()
    finally:server.server_close()


def main(argv=None):
    parser=argparse.ArgumentParser(description='Durable local FitMetZorge backend (synthetic accounts only).')
    parser.add_argument('command',choices=('bootstrap','serve','accounts-remove'))
    parser.add_argument('--database',default=os.environ.get('FMZ_PG_DATABASE',DEFAULT_DATABASE))
    parser.add_argument('--port',type=int,default=0)
    parser.add_argument('--recreate',action='store_true',help='drop+create first (only *_test databases)')
    args=parser.parse_args(argv)
    if os.environ.get('FMZ_MODE','local')!='local':
        # Online stand: no local env file, bootstrap, seed or test login (hosted_backend.py).
        if args.command!='serve':raise Denied('hosted_serve_only')
        if args.port and not 1024<=args.port<=65535:raise Denied('port')
        import hosted_backend
        hosted_backend.serve_hosted(args.port);return 0
    env=read_env();database=database_name(args.database)
    if args.command=='bootstrap':
        print(json.dumps(bootstrap(env,database,args.recreate)),flush=True);return 0
    if args.command=='accounts-remove':
        if database==DEFAULT_DATABASE:raise Denied('practice_database_only')
        with admin_connect(dsn_for(env,database)) as db:print(json.dumps({'removed':remove_local_accounts(db)}),flush=True)
        return 0
    if args.port and not 1024<=args.port<=65535:raise Denied('port')
    serve_main(env,database,args.port);return 0


if __name__=='__main__':
    try:sys.exit(main())
    except (Denied,psycopg.Error,OSError) as e:
        # Never print connection strings or row contents.
        print(json.dumps({'error':type(e).__name__,'code':str(e) if isinstance(e,Denied) else getattr(e,'sqlstate',None)}),file=sys.stderr)
        sys.exit(2)
