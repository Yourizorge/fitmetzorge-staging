"""Durable LOCAL store for fotocheck_v1 (Youri AI progress photos, member-only) (PostgreSQL, loopback only).

Photo bytes arrive already sealed (AES-256-GCM, fotocheck_v1/crypto.cjs); this driver never sees a
plain photo. Every query is scoped by member. Withdrawing consent deletes the consent row, and the
foreign keys cascade to every set, photo and review of that member in one transaction.

Requests:  {"fotocheck":1,"id":n,"op":<op>,"member":uuid,...}
Ops:       consent_get | consent_set{version|null,at} | set_put{set,at,photos[{pose,mime,blob b64}]}
           set_list | photo_get{set,pose} | review_put{set,prev,at,review} | review_list | wipe | sweep{members[]}
Replies:   {"fotocheck":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import os,base64,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATIONS=[HERE/'migrations'/'20261219_fotocheck.sql',HERE/'migrations'/'20261219_fotocheck_marks.sql',HERE/'migrations'/'20261219_fotocheck_marks_backfill.sql']
KEY=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
SET=re.compile(r'^fs-[0-9a-z-]{6,64}$')
POSES=('front','side','back')
MIMES=('image/jpeg','image/png','image/webp')
MAX_SETS=12
BLOB_MAX=90*1024+64
CADENCE=14*86400000
MAX_REVIEW=16*1024


class Invalid(Exception):pass
class Missing(Exception):pass


def _key(k):
    if not isinstance(k,str) or not KEY.match(k):raise Invalid('request_invalid')
    return k
def _int(v):
    if type(v) is not int or v<0:raise Invalid('request_invalid')
    return v
def _set(s):
    if not isinstance(s,str) or not SET.match(s):raise Invalid('request_invalid')
    return s


class FotocheckStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_fotocheck_local',MIGRATIONS)
        applied=False
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_fotocheck_local')
            db.execute('create table if not exists fmz_fotocheck_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            for m in MIGRATIONS:
                sha=hashlib.sha256(m.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
                row=db.execute('select sha256 from fmz_fotocheck_local.migrations where name=%s',[m.name]).fetchone()
                if row:
                    if row['sha256']!=sha:raise Invalid('fotocheck_migration_changed_after_apply')
                    continue
                with db.transaction():
                    db.execute(m.read_text(encoding='utf-8'))
                    db.execute('insert into fmz_fotocheck_local.migrations(name,sha256) values(%s,%s)',[m.name,sha])
                applied=True
        return applied

    def _lock(self,db,member):
        db.execute("select pg_advisory_xact_lock(hashtext('fotocheck:'||%s))",[member])

    def consent_get(self,r):
        m=_key(r.get('member'))
        with self.connect(autocommit=True) as db:
            row=db.execute('select version,at from fmz_fotocheck_local.consents where member=%s',[m]).fetchone()
        return {'consent':dict(row) if row else None}

    def consent_set(self,r):
        m=_key(r.get('member'));v=r.get('version')
        with self.connect() as db:
            with db.transaction():
                self._lock(db,m)
                if v is None:
                    db.execute('delete from fmz_fotocheck_local.consents where member=%s',[m])
                    return {}
                if not isinstance(v,str) or not 0<len(v)<=40:raise Invalid('request_invalid')
                at=_int(r.get('at'))
                db.execute('insert into fmz_fotocheck_local.consents(member,version,at) values(%s,%s,%s) on conflict(member) do update set version=excluded.version,at=excluded.at',[m,v,at])
        return {}

    def set_put(self,r):
        m=_key(r.get('member'));sid=_set(r.get('set'));at=_int(r.get('at'));photos=r.get('photos')
        if not isinstance(photos,list) or len(photos)!=3:raise Invalid('photo_invalid')
        rows=[]
        for p in photos:
            if not isinstance(p,dict) or p.get('pose') not in POSES or p.get('mime') not in MIMES or not isinstance(p.get('blob'),str):raise Invalid('photo_invalid')
            try:b=base64.b64decode(p['blob'],validate=True)
            except ValueError:raise Invalid('photo_invalid')
            if not 30<len(b)<=BLOB_MAX or b[:2]!=b'F1':raise Invalid('photo_invalid')
            rows.append((p['pose'],p['mime'],b))
        if len({x[0] for x in rows})!=3:raise Invalid('photo_invalid')
        with self.connect() as db:
            with db.transaction():
                self._lock(db,m)
                if not db.execute('select 1 from fmz_fotocheck_local.consents where member=%s',[m]).fetchone():raise Invalid('no_consent')
                ids=[x['id'] for x in db.execute('select id from fmz_fotocheck_local.sets where member=%s order by at,id',[m]).fetchall()]
                for old in ids[:max(0,len(ids)-MAX_SETS+1)]:db.execute('delete from fmz_fotocheck_local.sets where id=%s and member=%s',[old,m])
                if not db.execute('insert into fmz_fotocheck_local.sets(id,member,at) values(%s,%s,%s) on conflict(id) do nothing returning id',[sid,m,at]).fetchone():
                    raise Invalid('store_conflict')
                for pose,mime,b in rows:
                    db.execute('insert into fmz_fotocheck_local.photos(set_id,pose,mime,blob) values(%s,%s,%s,%s)',[sid,pose,mime,b])
        return {}

    def set_list(self,r):
        m=_key(r.get('member'))
        with self.connect(autocommit=True) as db:
            rows=db.execute('select s.id,s.at,array_agg(p.pose order by p.pose) poses from fmz_fotocheck_local.sets s join fmz_fotocheck_local.photos p on p.set_id=s.id where s.member=%s group by s.id,s.at order by s.at desc,s.id desc',[m]).fetchall()
        return {'sets':[{'id':x['id'],'at':x['at'],'poses':list(x['poses'])} for x in rows]}

    def photo_get(self,r):
        m=_key(r.get('member'));sid=_set(r.get('set'));pose=r.get('pose')
        if pose not in POSES:raise Invalid('request_invalid')
        with self.connect(autocommit=True) as db:
            row=db.execute('select p.mime,p.blob from fmz_fotocheck_local.photos p join fmz_fotocheck_local.sets s on s.id=p.set_id where s.member=%s and p.set_id=%s and p.pose=%s',[m,sid,pose]).fetchone()
        if not row:raise Missing('not_found')
        return {'mime':row['mime'],'blob':base64.b64encode(bytes(row['blob'])).decode()}

    def review_put(self,r):
        m=_key(r.get('member'));sid=_set(r.get('set'));at=_int(r.get('at'));prev=r.get('prev');review=r.get('review')
        if prev is not None:_set(prev)
        if not isinstance(review,dict) or len(json.dumps(review))>MAX_REVIEW:raise Invalid('request_invalid')
        with self.connect() as db:
            with db.transaction():
                self._lock(db,m)
                if not db.execute('select 1 from fmz_fotocheck_local.sets where id=%s and member=%s',[sid,m]).fetchone():raise Missing('not_found')
                last=db.execute('select at a from fmz_fotocheck_local.review_marks where member=%s',[m]).fetchone()
                last=last['a'] if last else None
                if last is not None and at<last+CADENCE:return {'ok':False,'code':'too_soon','next':last+CADENCE}
                db.execute('insert into fmz_fotocheck_local.review_marks(member,at) values(%s,%s) on conflict(member) do update set at=excluded.at',[m,at])
                if not db.execute('insert into fmz_fotocheck_local.reviews(set_id,member,prev,at,review) values(%s,%s,%s,%s,%s) on conflict(set_id) do nothing returning set_id',[sid,m,prev,at,Jsonb(review)]).fetchone():
                    raise Invalid('store_conflict')
        return {}

    def mark_get(self,r):
        m=_key(r.get('member'))
        with self.connect(autocommit=True) as db:
            row=db.execute('select at from fmz_fotocheck_local.review_marks where member=%s',[m]).fetchone()
        return {'at':row['at'] if row else None}

    def review_list(self,r):
        m=_key(r.get('member'))
        with self.connect(autocommit=True) as db:
            rows=db.execute('select set_id,prev,at,review from fmz_fotocheck_local.reviews where member=%s order by at desc',[m]).fetchall()
        return {'reviews':[{'set':x['set_id'],'prev':x['prev'],'at':x['at'],'review':x['review']} for x in rows]}

    def wipe(self,r):
        m=_key(r.get('member'))
        with self.connect() as db:
            with db.transaction():
                self._lock(db,m)
                db.execute('delete from fmz_fotocheck_local.sets where member=%s',[m])
        return {}

    def members(self,r):
        with self.connect(autocommit=True) as db:
            return {'members':[x['member'] for x in db.execute('select member from fmz_fotocheck_local.consents union select member from fmz_fotocheck_local.review_marks order by member').fetchall()]}

    def sweep(self,r):
        ms=r.get('members')
        if not isinstance(ms,list) or len(ms)>10000:raise Invalid('request_invalid')
        ms=[_key(x) for x in ms]
        with self.connect() as db:
            with db.transaction():
                for m in ms:
                    self._lock(db,m)
                    db.execute('delete from fmz_fotocheck_local.consents where member=%s',[m])
                    db.execute('delete from fmz_fotocheck_local.review_marks where member=%s',[m])
        return {'removed':len(ms)}

    OPS=('consent_get','consent_set','set_put','set_list','photo_get','review_put','mark_get','review_list','wipe','members','sweep')

    def handle_line(self,line):
        """Reply line for a fotocheck request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('fotocheck')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'fotocheck':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op not in self.OPS:return reply(ok=False,code='request_invalid')
            out=getattr(self,op)(request)
            if out.get('ok') is False:return reply(**out)
            return reply(ok=True,**out)
        except Missing as e:return reply(ok=False,code=str(e))
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
