"""Durable LOCAL store for coach_v1 (trainer relations, consent, private notes) (PostgreSQL, loopback only).

The mutation contract and its pure apply() live in coach_v1/store.cjs. This driver
stores whole documents (key = member uuid) with an optimistic
revision check. It is reached only over the backend's private stdin pipe.

Requests:  {"coach":1,"id":n,"op":"load","key":k}
           {"coach":1,"id":n,"op":"put","key":k,"revision":r,"doc":{...}}
           {"coach":1,"id":n,"op":"list"}
           {"coach":1,"id":n,"op":"member_view","trainer":t,"member":m}

member_view is the trainer's read-only window on a member's own app data. It is
checked HERE, against this database: the trainer's own document must hold an
active relation with consent for that member. Only project() fields leave.
Replies:   {"coach":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import os,base64,datetime,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATIONS=[HERE/'migrations'/'20261217_coach.sql',HERE/'migrations'/'20261218_coach_photos.sql',HERE/'migrations'/'20261219_coach_appointments.sql']
MIGRATION=MIGRATIONS[0]
KEY=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
MAX_DOC=2*1024*1024
SMALL_CHANGE,SMALL_RESERVE=512,64*1024
PHOTO_MAX=90*1024
PHOTOS_PER_MEMBER=60
ID=re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$')
MAGIC={'image/jpeg':lambda b:b[:3]==b'\xff\xd8\xff','image/png':lambda b:b[:8]==b'\x89PNG\r\n\x1a\n',
       'image/webp':lambda b:b[:4]==b'RIFF' and b[8:12]==b'WEBP'}
WORKSPACES='fmz6e_integration_private.workspaces'
# 9C appointments (same rules as coach_v1/agenda.cjs + store.cjs).
APPT_COLS='id,member,date,time,duration,type,location,note,private_note,reminder,status,attendance,series,revision,created_at,updated_at'
PLANNED_PER_MEMBER=300
RANGE_DAYS=120


def _date_ok(v):
    if not isinstance(v,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',v):return False
    try:datetime.date.fromisoformat(v);return True
    except ValueError:return False


def _text(v,mx,req=False):return isinstance(v,str) and len(v)<=mx and (not req or v.strip()!='')


APPT_FIELD={'date':_date_ok,'time':lambda v:isinstance(v,str) and re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d',v) is not None,
    'duration':lambda v:type(v) is int and 15<=v<=240 and v%5==0,'type':lambda v:_text(v,40,True),'location':lambda v:_text(v,80),
    'note':lambda v:_text(v,500),'private_note':lambda v:_text(v,1000),'reminder':lambda v:type(v) is int and v in (0,60,1440),
    'status':lambda v:v in ('planned','cancelled'),'attendance':lambda v:v in (None,'attended','no_show','excused')}
APPT_ROW=('id','member','date','time','duration','type','location','note','private_note','reminder','series','at')


def _appt_row_ok(r):
    return isinstance(r,dict) and set(r)==set(APPT_ROW) and isinstance(r['id'],str) and ID.match(r['id']) is not None \
        and isinstance(r['member'],str) and KEY.match(r['member']) is not None and (r['series'] is None or (isinstance(r['series'],str) and ID.match(r['series']) is not None)) \
        and type(r['at']) is int and all(APPT_FIELD[f](r[f]) for f in ('date','time','duration','type','location','note','private_note','reminder'))


def project(state):
    """The only member fields a consented trainer gets (no facts, records, chat or intake answers)."""
    rec=state.get('recovery') or {}
    closures=state.get('workoutClosures') or []
    return {'health':state.get('healthLatch') is True,
            'recovery':{'reported':rec.get('reportedRecovery'),'health':rec.get('health')},
            'workouts':[{'at':c.get('at'),'sets':(c.get('summary') or {}).get('recorded')} for c in closures[-60:]],
            'intakes':len(state.get('intakeHistory') or []),
            'plan_version':(state.get('active') or {}).get('version'),
            'review':state.get('status'),
            'sleep':_series(rec.get('rows'),'sleep','minutes'),
            'scores':_series(rec.get('rows'),'recovery','score'),
            'nutrition':_nutrition(state)}


def _num(v):
    return v if isinstance(v,(int,float)) and not isinstance(v,bool) else None


def _series(rows,metric,name):
    """Last 14 days of one check-in metric (sleep minutes or recovery score 1-10), oldest first."""
    out={}
    for r in rows if isinstance(rows,list) else []:
        if isinstance(r,dict) and r.get('metric')==metric and _num(r.get('day')) is not None and _num(r.get('value')) is not None:
            out[r['day']]=r['value']
    return [{'day':d,name:out[d]} for d in sorted(out)[-14:]]


def _nutrition(state):
    """Totals only (kcal, protein g): never food names or grams per item. Stored values are x1000."""
    k=lambda v:round(v/1000) if _num(v) is not None else None
    items=[i for m in ((state.get('active') or {}).get('nutrition') or {}).get('meals') or [] for i in (m or {}).get('items') or [] if isinstance(i,dict)]
    sums=lambda key:sum(_num((i.get('nutrients') or {}).get(key)) or 0 for i in items)
    target={'kcal':k(sums('energy')),'protein':k(sums('protein'))} if items else None
    food=[r for r in state.get('records') or [] if isinstance(r,dict) and r.get('kind')=='nutrition']
    eaten=sum(1 for r in food if (r.get('actual') or {}).get('state')=='eaten')
    days=[]
    for d in (state.get('dayHistory') or [])[-14:]:
        sm=(d or {}).get('summary') or {};t=sm.get('totals') or {}
        days.append({'recorded':_num(sm.get('recorded')),'total':_num(sm.get('total')),'kcal':k(t.get('energy')),'protein':k(t.get('protein'))})
    return {'target':target,'today':{'eaten':eaten,'total':len(food)},'days':days}


class Invalid(Exception):pass
class Conflict(Exception):pass


def _key(k):
    if not isinstance(k,str) or not KEY.match(k):raise Invalid('request_invalid')
    return k


class CoachStore:
    def __init__(self,dsn,primary=None):
        # primary: {member uuid: primary workspace uuid} (the member's own app data).
        self.dsn=dsn;self.primary=dict(primary or {})
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_coach_local',MIGRATIONS)
        applied=False
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_coach_local')
            db.execute('create table if not exists fmz_coach_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            for migration in MIGRATIONS:
                sha=hashlib.sha256(migration.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
                row=db.execute('select sha256 from fmz_coach_local.migrations where name=%s',[migration.name]).fetchone()
                if row:
                    if row['sha256']!=sha:raise Invalid('coach_migration_changed_after_apply')
                    continue
                with db.transaction():
                    db.execute(migration.read_text(encoding='utf-8'))
                    db.execute('insert into fmz_coach_local.migrations(name,sha256) values(%s,%s)',[migration.name,sha])
                applied=True
        return applied

    def load(self,key):
        with self.connect(autocommit=True) as db:
            row=db.execute('select doc from fmz_coach_local.docs where key=%s',[_key(key)]).fetchone()
        return row['doc'] if row else None

    def put(self,key,revision,doc):
        _key(key)
        if type(revision) is not int or revision<0 or not isinstance(doc,dict) or doc.get('revision')!=revision+1:raise Invalid('mutation_invalid')
        size=len(json.dumps(doc))
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision,doc from fmz_coach_local.docs where key=%s for update',[key]).fetchone()
                if (row['revision'] if row else 0)!=revision:raise Conflict('store_conflict')
                # A full document still takes small changes (a member withdrawing consent), within a small reserve.
                if size>MAX_DOC and (not row or size>MAX_DOC+SMALL_RESERVE or size-len(json.dumps(row['doc']))>SMALL_CHANGE):raise Invalid('store_capacity')
                if row:db.execute('update fmz_coach_local.docs set revision=%s,doc=%s,updated_at=now() where key=%s',[revision+1,Jsonb(doc),key])
                elif not db.execute('insert into fmz_coach_local.docs(key,revision,doc) values(%s,%s,%s) on conflict(key) do nothing returning key',[key,revision+1,Jsonb(doc)]).fetchone():
                    raise Conflict('store_conflict')  # two first writes raced: retry, not an outage
        return revision+1

    def list(self):
        with self.connect(autocommit=True) as db:
            return [{'key':r['key'],'doc':r['doc']} for r in db.execute('select key,doc from fmz_coach_local.docs order by key').fetchall()]

    def member_view(self,trainer,member):
        doc=self.load(_key(trainer));_key(member)
        rel=((doc or {}).get('relations') or {}).get(member)
        if not isinstance(rel,dict) or rel.get('active') is not True:return {'ok':False,'code':'no_relation'}
        if rel.get('consent') is not True:return {'ok':False,'code':'no_consent'}
        workspace=self.primary.get(member)
        if not workspace:return {'ok':False,'code':'not_found'}
        with self.connect(autocommit=True) as db:
            row=db.execute('select state_text from '+WORKSPACES+' where id=%s and member_id=%s',[workspace,member]).fetchone()
        if not row:return {'ok':False,'code':'not_found'}
        return {'ok':True,'view':project(json.loads(row['state_text']))}

    # 9B progress photos. Trainer access: active relation + consent; a member sees only their own.
    def _gate(self,trainer,member,who):
        _key(trainer);_key(member)
        if who=='member':return None
        if who!='trainer':raise Invalid('request_invalid')
        rel=((self.load(trainer) or {}).get('relations') or {}).get(member)
        if not isinstance(rel,dict) or rel.get('active') is not True:return 'no_relation'
        if rel.get('consent') is not True:return 'no_consent'
        return None

    def photo_put(self,r):
        try:
            raw=r.get('data');mime=r.get('mime');note=r.get('note');pid=r.get('photo');at=r.get('at')
            if not (isinstance(raw,str) and re.fullmatch(r'[A-Za-z0-9+/]+={0,2}',raw) and len(raw)%4==0):raise ValueError
            data=base64.b64decode(raw,validate=True)
            ok=0<len(data)<=PHOTO_MAX and MAGIC.get(mime,lambda b:False)(data) and isinstance(note,str) and len(note)<=200 \
                and isinstance(pid,str) and ID.match(pid) and type(at) is int
            if not ok:raise ValueError
        except (ValueError,TypeError,base64.binascii.Error):return {'ok':False,'code':'photo_invalid'}
        g=self._gate(r.get('trainer'),r.get('member'),'trainer')
        if g:return {'ok':False,'code':g}
        with self.connect() as db:
            with db.transaction():
                n=db.execute('select count(*) n from fmz_coach_local.photos where trainer=%s and member=%s',[r['trainer'],r['member']]).fetchone()['n']
                if n>=PHOTOS_PER_MEMBER:return {'ok':False,'code':'store_capacity'}
                if not db.execute('insert into fmz_coach_local.photos(id,trainer,member,at,mime,bytes,sha256,note) values(%s,%s,%s,%s,%s,%s,%s,%s) on conflict(id) do nothing returning id',
                                  [pid,r['trainer'],r['member'],at,mime,data,hashlib.sha256(data).hexdigest(),note]).fetchone():
                    return {'ok':False,'code':'store_conflict'}
        return {'ok':True}

    def photo_list(self,r):
        g=self._gate(r.get('trainer'),r.get('member'),r.get('who'))
        if g:return {'ok':False,'code':g}
        with self.connect(autocommit=True) as db:
            rows=db.execute('select id,at,mime,note,status,comment,reviewed_at from fmz_coach_local.photos where trainer=%s and member=%s order by at desc,id',[r['trainer'],r['member']]).fetchall()
        return {'ok':True,'photos':[dict(x) for x in rows]}

    def photo_get(self,r):
        g=self._gate(r.get('trainer'),r.get('member'),r.get('who'))
        if g:return {'ok':False,'code':g}
        with self.connect(autocommit=True) as db:
            row=db.execute('select mime,bytes from fmz_coach_local.photos where id=%s and trainer=%s and member=%s',[r.get('photo'),r['trainer'],r['member']]).fetchone()
        if not row:return {'ok':False,'code':'not_found'}
        return {'ok':True,'mime':row['mime'],'data':base64.b64encode(bytes(row['bytes'])).decode('ascii')}

    def photo_review(self,r):
        g=self._gate(r.get('trainer'),r.get('member'),'trainer')
        if g:return {'ok':False,'code':g}
        comment=r.get('comment');at=r.get('at')
        if not isinstance(comment,str) or len(comment)>1000 or type(at) is not int:return {'ok':False,'code':'request_invalid'}
        with self.connect(autocommit=True) as db:
            row=db.execute("update fmz_coach_local.photos set status='bekeken',comment=%s,reviewed_at=%s where id=%s and trainer=%s and member=%s returning id",
                           [comment,at,r.get('photo'),r['trainer'],r['member']]).fetchone()
        return {'ok':True} if row else {'ok':False,'code':'not_found'}

    def appt_put(self,r):
        trainer=r.get('trainer');rows=r.get('rows')
        if not (isinstance(trainer,str) and KEY.match(trainer)) or not isinstance(rows,list) or not 1<=len(rows)<=12 or not all(_appt_row_ok(x) for x in rows) \
                or len({x['id'] for x in rows})!=len(rows) or not (r.get('today') is None or _date_ok(r.get('today'))):return {'ok':False,'code':'request_invalid'}
        today=r.get('today')  # the planned limit counts today and later only (past sessions stay 'planned' with attendance)
        with self.connect() as db:
            with db.transaction():
                for m in {x['member'] for x in rows}:
                    n=db.execute("select count(*) n from fmz_coach_local.appointments where trainer=%s and member=%s and status='planned' and (%s::text is null or date>=%s)",[trainer,m,today,today]).fetchone()['n']
                    if n+sum(1 for x in rows if x['member']==m)>PLANNED_PER_MEMBER:return {'ok':False,'code':'store_capacity'}
                for x in rows:
                    if not db.execute('insert into fmz_coach_local.appointments(id,trainer,member,date,time,duration,type,location,note,private_note,reminder,series,created_at,updated_at) '
                                      'values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict(id) do nothing returning id',
                                      [x['id'],trainer,x['member'],x['date'],x['time'],x['duration'],x['type'],x['location'],x['note'],x['private_note'],x['reminder'],x['series'],x['at'],x['at']]).fetchone():
                        raise Conflict('store_conflict')
        return {'ok':True}

    def appt_list(self,r):
        trainer=r.get('trainer');a=r.get('from');b=r.get('to');member=r.get('member')
        if not (isinstance(trainer,str) and KEY.match(trainer)) or not _date_ok(a) or not _date_ok(b) or a>b \
                or (datetime.date.fromisoformat(b)-datetime.date.fromisoformat(a)).days>RANGE_DAYS or not (member is None or (isinstance(member,str) and KEY.match(member))):
            return {'ok':False,'code':'request_invalid'}
        with self.connect(autocommit=True) as db:
            rows=db.execute('select '+APPT_COLS+' from fmz_coach_local.appointments where trainer=%s and date between %s and %s and (%s::text is null or member=%s) order by date,time,id limit 1000',
                            [trainer,a,b,member,member]).fetchall()
        return {'ok':True,'rows':[{**dict(x),'trainer':trainer} for x in rows]}

    def appt_get(self,r):
        trainer=r.get('trainer')
        if not (isinstance(trainer,str) and KEY.match(trainer)) or not isinstance(r.get('appt'),str):return {'ok':False,'code':'request_invalid'}
        with self.connect(autocommit=True) as db:
            row=db.execute('select '+APPT_COLS+' from fmz_coach_local.appointments where trainer=%s and id=%s',[trainer,r['appt']]).fetchone()
        return {'ok':True,'row':{**dict(row),'trainer':trainer}} if row else {'ok':False,'code':'not_found'}

    def appt_update(self,r):
        trainer=r.get('trainer');rev=r.get('revision');at=r.get('at');s=r.get('set')
        if not (isinstance(trainer,str) and KEY.match(trainer)) or type(rev) is not int or type(at) is not int or not isinstance(s,dict) or not s \
                or not all(k in APPT_FIELD and APPT_FIELD[k](v) for k,v in s.items()):return {'ok':False,'code':'request_invalid'}
        cols=sorted(s)
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision from fmz_coach_local.appointments where trainer=%s and id=%s for update',[trainer,r.get('appt')]).fetchone()
                if not row:return {'ok':False,'code':'not_found'}
                if row['revision']!=rev:return {'ok':False,'code':'store_conflict'}
                out=db.execute('update fmz_coach_local.appointments set '+','.join(c+'=%s' for c in cols)+',revision=revision+1,updated_at=%s where trainer=%s and id=%s returning '+APPT_COLS,
                               [*(s[c] for c in cols),at,trainer,r.get('appt')]).fetchone()
        return {'ok':True,'row':{**dict(out),'trainer':trainer}}

    def handle_line(self,line):
        """Reply line for a coach request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('coach')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'coach':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op=='load':return reply(ok=True,doc=self.load(request.get('key')))
            if op=='put':return reply(ok=True,revision=self.put(request.get('key'),request.get('revision'),request.get('doc')))
            if op=='list':return reply(ok=True,docs=self.list())
            if op in ('photo_put','photo_list','photo_get','photo_review','appt_put','appt_list','appt_get','appt_update'):return reply(**getattr(self,op)(request))
            if op=='member_view':return reply(**self.member_view(request.get('trainer'),request.get('member')))
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
