"""Durable store for directory_v1: the online member list (name + e-mail per account).

Locally the front knows its members from fixtures; online anyone can sign up, so the
backend records each member here on first use (hosted_backend.HostedApplication.on_provision).
Reached only over the backend's private stdin pipe.

Requests:  {"directory":1,"id":n,"op":"member_put","user_id":u,"email":e,"name":s}
           {"directory":1,"id":n,"op":"member_list"}
Replies:   {"directory":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import os,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261220_directory.sql'
USERNAMES=HERE/'migrations'/'20261222_usernames.sql'
MIGRATIONS=(MIGRATION,USERNAMES)
USERNAME=re.compile(r'^[a-z0-9._]{3,20}$')
UUID=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
EMAIL=re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$')


class Invalid(Exception):pass


def clean_name(name):
    if not isinstance(name,str) or not 0<len(name.strip())<=80:raise Invalid('name')
    return name.strip()


def normalize_username(name):
    """'  Yannick ' -> 'yannick'; anything outside 3-20 of a-z 0-9 . _ is refused."""
    name=name.strip().lower() if isinstance(name,str) else ''
    if not USERNAME.match(name):raise Invalid('username_invalid')
    return name


class DirectoryStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_directory_local',list(MIGRATIONS))
        applied=False
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_directory_local')
            db.execute('create table if not exists fmz_directory_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            for path in MIGRATIONS:
                sha=hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
                row=db.execute('select sha256 from fmz_directory_local.migrations where name=%s',[path.name]).fetchone()
                if row:
                    if row['sha256']!=sha:raise Invalid('directory_migration_changed_after_apply')
                    continue
                with db.transaction():
                    db.execute(path.read_text(encoding='utf-8'))
                    db.execute('insert into fmz_directory_local.migrations(name,sha256) values(%s,%s)',[path.name,sha])
                applied=True
        return applied

    def put(self,user_id,email,name):
        if not isinstance(user_id,str) or not UUID.match(user_id):raise Invalid('request_invalid')
        name=clean_name(name)
        email=email.strip().lower() if isinstance(email,str) else ''
        if not EMAIL.match(email):raise Invalid('email')
        with self.connect(autocommit=True) as db:
            db.execute('insert into fmz_directory_local.members(user_id,email,name) values(%s,%s,%s) '
                       'on conflict(user_id) do update set email=excluded.email,name=excluded.name,updated_at=now()',[user_id,email,name])

    # --- gebruikersnamen ---------------------------------------------------------
    def claim_username(self,username,email):
        """True: newly linked. False: this e-mail already has a name (kept, never revealed). Taken name: Invalid."""
        username=normalize_username(username)
        email=email.strip().lower() if isinstance(email,str) else ''
        if not EMAIL.match(email):raise Invalid('email')
        with self.connect(autocommit=True) as db:
            row=db.execute('insert into fmz_directory_local.usernames(username,email) values(%s,%s) on conflict do nothing returning username',
                           [username,email]).fetchone()
            if row:return True
            if db.execute('select 1 from fmz_directory_local.usernames where username=%s',[username]).fetchone():
                owner=db.execute('select email from fmz_directory_local.usernames where username=%s',[username]).fetchone()['email']
                if owner!=email:raise Invalid('username_taken')
            return False
    def release_username(self,username,email):
        try:username=normalize_username(username)
        except Invalid:return
        email=email.strip().lower() if isinstance(email,str) else ''
        with self.connect(autocommit=True) as db:
            db.execute('delete from fmz_directory_local.usernames where username=%s and email=%s',[username,email])
    def email_for(self,username):
        try:username=normalize_username(username)
        except Invalid:return None
        with self.connect(autocommit=True) as db:
            row=db.execute('select email from fmz_directory_local.usernames where username=%s',[username]).fetchone()
        return row['email'] if row else None

    def list(self):
        with self.connect(autocommit=True) as db:
            return [{'user_id':str(r['user_id']),'email':r['email'],'name':r['name']}
                    for r in db.execute('select user_id,email,name from fmz_directory_local.members order by created_at,user_id').fetchall()]

    def handle_line(self,line):
        """Reply line for a directory request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('directory')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'directory':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op=='member_put':
                self.put(request.get('user_id'),request.get('email'),request.get('name'));return reply(ok=True)
            if op=='member_list':return reply(ok=True,members=self.list())
            return reply(ok=False,code='request_invalid')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')


def main(argv,dsn=None):
    """Koppel een gebruikersnaam aan een bestaand account (bijv. het eigenaarsaccount, gemaakt voor deze functie).
    py -3.13 directory_v1/directory_store.py set-username --env-file <migratie-env> <naam> <e-mail>
    Leest de database-gegevens uit het bestand en print nooit een wachtwoord."""
    args=list(argv);env_file=None
    if '--env-file' in args:
        i=args.index('--env-file');env_file=args[i+1];del args[i:i+2]
    if len(args)!=3 or args[0]!='set-username':raise SystemExit('gebruik: set-username --env-file <bestand> <naam> <e-mail>')
    if dsn is None:
        import sys;sys.path.insert(0,str(HERE.parent))
        from hosted_migrate import admin_dsn,read_env_file
        if not env_file:raise SystemExit('env_file_missing')
        dsn=admin_dsn(read_env_file(env_file))
    store=DirectoryStore(dsn);name,email=args[1],args[2]
    try:store.claim_username(name,email)
    except Invalid as e:raise SystemExit(str(e)) from None
    if store.email_for(name)!=email.strip().lower():raise SystemExit('email_has_other_username')
    print('gebruikersnaam '+normalize_username(name)+' gekoppeld')


if __name__=='__main__':
    import sys;main(sys.argv[1:])
