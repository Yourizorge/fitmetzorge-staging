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
UUID=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
EMAIL=re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$')


class Invalid(Exception):pass


def clean_name(name):
    if not isinstance(name,str) or not 0<len(name.strip())<=80:raise Invalid('name')
    return name.strip()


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
            return check_applied(lambda:self.connect(autocommit=True),'fmz_directory_local',[MIGRATION])
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_directory_local')
            db.execute('create table if not exists fmz_directory_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_directory_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('directory_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_directory_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def put(self,user_id,email,name):
        if not isinstance(user_id,str) or not UUID.match(user_id):raise Invalid('request_invalid')
        name=clean_name(name)
        email=email.strip().lower() if isinstance(email,str) else ''
        if not EMAIL.match(email):raise Invalid('email')
        with self.connect(autocommit=True) as db:
            db.execute('insert into fmz_directory_local.members(user_id,email,name) values(%s,%s,%s) '
                       'on conflict(user_id) do update set email=excluded.email,name=excluded.name,updated_at=now()',[user_id,email,name])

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
