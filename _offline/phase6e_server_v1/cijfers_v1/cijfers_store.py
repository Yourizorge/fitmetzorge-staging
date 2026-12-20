"""Durable LOCAL store for cijfers_v1 (fase 11 owner numbers: anonymous usage counts, cancel reasons) (PostgreSQL, loopback only).

The mutation contract and its pure apply() live in cijfers_v1/store.cjs. This driver
stores whole documents (one owner document, key = fixed uuid) with an optimistic
revision check. It is reached only over the backend's private stdin pipe.

Requests:  {"cijfers":1,"id":n,"op":"load","key":k}
           {"cijfers":1,"id":n,"op":"put","key":k,"revision":r,"doc":{...}}
           {"cijfers":1,"id":n,"op":"list"}
Replies:   {"cijfers":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import os,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261218_cijfers.sql'
KEY=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
MAX_DOC=2*1024*1024


class Invalid(Exception):pass
class Conflict(Exception):pass


def _key(k):
    if not isinstance(k,str) or not KEY.match(k):raise Invalid('request_invalid')
    return k


class CijfersStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_cijfers_local',[MIGRATION])
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_cijfers_local')
            db.execute('create table if not exists fmz_cijfers_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_cijfers_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('cijfers_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_cijfers_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def load(self,key):
        with self.connect(autocommit=True) as db:
            row=db.execute('select doc from fmz_cijfers_local.docs where key=%s',[_key(key)]).fetchone()
        return row['doc'] if row else None

    def put(self,key,revision,doc):
        _key(key)
        if type(revision) is not int or revision<0 or not isinstance(doc,dict) or doc.get('revision')!=revision+1:raise Invalid('mutation_invalid')
        if len(json.dumps(doc))>MAX_DOC:raise Invalid('store_capacity')
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision from fmz_cijfers_local.docs where key=%s for update',[key]).fetchone()
                if (row['revision'] if row else 0)!=revision:raise Conflict('store_conflict')
                if row:db.execute('update fmz_cijfers_local.docs set revision=%s,doc=%s,updated_at=now() where key=%s',[revision+1,Jsonb(doc),key])
                else:db.execute('insert into fmz_cijfers_local.docs(key,revision,doc) values(%s,%s,%s)',[key,revision+1,Jsonb(doc)])
        return revision+1

    def list(self):
        with self.connect(autocommit=True) as db:
            return [{'key':r['key'],'doc':r['doc']} for r in db.execute('select key,doc from fmz_cijfers_local.docs order by key').fetchall()]

    def db_size(self):
        """Size of the whole database in bytes (for the owner's 'database almost full' warning)."""
        with self.connect(autocommit=True) as db:
            return int(db.execute('select pg_database_size(current_database()) as n').fetchone()['n'])

    def handle_line(self,line):
        """Reply line for a cijfers request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('cijfers')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'cijfers':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op=='load':return reply(ok=True,doc=self.load(request.get('key')))
            if op=='put':return reply(ok=True,revision=self.put(request.get('key'),request.get('revision'),request.get('doc')))
            if op=='list':return reply(ok=True,docs=self.list())
            if op=='db_size':return reply(ok=True,bytes=self.db_size())
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
