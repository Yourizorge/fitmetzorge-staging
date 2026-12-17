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
import hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261217_coach.sql'
KEY=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
MAX_DOC=2*1024*1024
WORKSPACES='fmz6e_integration_private.workspaces'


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
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_coach_local')
            db.execute('create table if not exists fmz_coach_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_coach_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('coach_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_coach_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def load(self,key):
        with self.connect(autocommit=True) as db:
            row=db.execute('select doc from fmz_coach_local.docs where key=%s',[_key(key)]).fetchone()
        return row['doc'] if row else None

    def put(self,key,revision,doc):
        _key(key)
        if type(revision) is not int or revision<0 or not isinstance(doc,dict) or doc.get('revision')!=revision+1:raise Invalid('mutation_invalid')
        if len(json.dumps(doc))>MAX_DOC:raise Invalid('store_capacity')
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision from fmz_coach_local.docs where key=%s for update',[key]).fetchone()
                if (row['revision'] if row else 0)!=revision:raise Conflict('store_conflict')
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
            if op=='member_view':return reply(**self.member_view(request.get('trainer'),request.get('member')))
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
