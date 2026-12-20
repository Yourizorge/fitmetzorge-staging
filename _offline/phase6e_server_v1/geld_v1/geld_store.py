"""Durable LOCAL store for geld_v1 (PostgreSQL, loopback only).

The mutation contract and its pure apply() live in geld_v1/store.cjs. This driver
stores whole documents ('settings', 'y<YYYY>') with an optimistic revision check,
and receipt files. It is reached only over the backend's private stdin pipe.

Requests:  {"geld":1,"id":n,"op":"load","key":k}
           {"geld":1,"id":n,"op":"put","key":k,"revision":r,"doc":{...}}
           {"geld":1,"id":n,"op":"years"}
           {"geld":1,"id":n,"op":"file_put","name":..,"mime":..,"data":base64}  -> {"ok":true,"file":fid}
           {"geld":1,"id":n,"op":"file_get","file":fid}
Replies:   {"geld":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import os,base64,binascii,hashlib,json,pathlib,re,secrets
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261217_geld.sql'
KEY=re.compile(r'^(settings|y\d{4})$')
ID=re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$')
MIMES={'image/jpeg','image/png','image/webp','application/pdf'}
MAX_DOC=4*1024*1024
MAX_FILE=5*1024*1024


class Invalid(Exception):pass
class Conflict(Exception):pass


def _key(k):
    if not isinstance(k,str) or not KEY.match(k):raise Invalid('request_invalid')
    return k


class GeldStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_geld_local',[MIGRATION])
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_geld_local')
            db.execute('create table if not exists fmz_geld_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_geld_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('geld_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_geld_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def load(self,key):
        with self.connect(autocommit=True) as db:
            row=db.execute('select doc from fmz_geld_local.docs where key=%s',[_key(key)]).fetchone()
        return row['doc'] if row else None

    def put(self,key,revision,doc):
        _key(key)
        if type(revision) is not int or revision<0 or not isinstance(doc,dict) or doc.get('revision')!=revision+1:raise Invalid('mutation_invalid')
        if len(json.dumps(doc))>MAX_DOC:raise Invalid('store_capacity')
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision from fmz_geld_local.docs where key=%s for update',[key]).fetchone()
                if (row['revision'] if row else 0)!=revision:raise Conflict('store_conflict')
                if row:db.execute('update fmz_geld_local.docs set revision=%s,doc=%s,updated_at=now() where key=%s',[revision+1,Jsonb(doc),key])
                else:db.execute('insert into fmz_geld_local.docs(key,revision,doc) values(%s,%s,%s)',[key,revision+1,Jsonb(doc)])
        return revision+1

    def years(self):
        with self.connect(autocommit=True) as db:
            return [int(r['key'][1:]) for r in db.execute("select key from fmz_geld_local.docs where key like 'y%%' order by key").fetchall()]

    def file_put(self,name,mime,data):
        if not isinstance(name,str) or not 1<=len(name)<=120 or mime not in MIMES or not isinstance(data,str):raise Invalid('file_invalid')
        try:raw=base64.b64decode(data,validate=True)
        except (binascii.Error,ValueError):raise Invalid('file_invalid')
        if len(raw)>MAX_FILE:raise Invalid('file_invalid')
        fid='f'+secrets.token_hex(12)
        with self.connect(autocommit=True) as db:
            db.execute('insert into fmz_geld_local.files(id,name,mime,bytes,sha256) values(%s,%s,%s,%s,%s)',[fid,name,mime,raw,hashlib.sha256(raw).hexdigest()])
        return fid

    def file_get(self,fid):
        if not isinstance(fid,str) or not ID.match(fid):raise Invalid('request_invalid')
        with self.connect(autocommit=True) as db:
            row=db.execute('select name,mime,bytes from fmz_geld_local.files where id=%s',[fid]).fetchone()
        if not row:raise Invalid('not_found')
        return {'name':row['name'],'mime':row['mime'],'data':base64.b64encode(bytes(row['bytes'])).decode()}

    def handle_line(self,line):
        """Reply line for a geld request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('geld')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'geld':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op=='load':return reply(ok=True,doc=self.load(request.get('key')))
            if op=='put':return reply(ok=True,revision=self.put(request.get('key'),request.get('revision'),request.get('doc')))
            if op=='years':return reply(ok=True,years=self.years())
            # "id" is the pipe's request id: the new file id travels as "file".
            if op=='file_put':return reply(ok=True,file=self.file_put(request.get('name'),request.get('mime'),request.get('data')))
            if op=='file_get':return reply(ok=True,**self.file_get(request.get('file')))
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
