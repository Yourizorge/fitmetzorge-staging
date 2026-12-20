"""Durable LOCAL store for Youri AI notifications (PostgreSQL, loopback only).

Same mutation contract as youri_ai_v1/notify_store.cjs (memory driver). The
durable front (durable_local_front.cjs) sends one JSON line per request over the
backend's PRIVATE stdin pipe; durable_local.py hands it to handle_line() and
writes the JSON reply line to stdout. No extra listening port is opened.

Requests:  {"youri":1,"id":n,"op":"load","actor":...}
           {"youri":1,"id":n,"op":"apply","actor":...,"revision":r,"mutations":[...]}
Replies:   {"youri":1,"id":n,"ok":true,"state":{...}} / {"ok":true,"revision":r+1}
           {"youri":1,"id":n,"ok":false,"code":"store_conflict"|"mutation_invalid"|...}
Every apply runs in ONE transaction with an optimistic per-member revision check.
"""
import os,datetime,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261216_youri_notifications.sql'
CATEGORIES=('training','checkin','mijlpaal','motivatie')
STATUSES=('planned','delivered','seen','cancelled','missed','skipped')
OUTBOX=('queued','simulated_local','cancelled')
LIMITS={'notifications':2000,'dismissals':1000,'subscriptions':5,'outbox':2000}
ACTOR=re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$')
ID=ACTOR
HEX=re.compile(r'^[0-9a-f]{64}$')
DATE=re.compile(r'^\d{4}-\d{2}-\d{2}$')
HHMM=re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')


class Invalid(Exception):pass
class Conflict(Exception):pass


def _ms(x):return type(x) is int and 946684800000<=x<4133980800000
def _keys(x,keys):return isinstance(x,dict) and set(x)==set(keys)
def _need(ok):
    if not ok:raise Invalid('mutation_invalid')


def check(m):
    _need(isinstance(m,dict))
    op=m.get('op')
    if op=='settings':
        s=m.get('settings');_need(_keys(m,['op','settings']) and _keys(s,['version','enabled','push']))
        _need(type(s['version']) is int and s['version']>=0 and type(s['push']) is bool and _keys(s['enabled'],CATEGORIES)
              and all(type(v) is bool for v in s['enabled'].values()))
    elif op=='notification_put':
        r=m.get('record');_need(_keys(m,['op','record']) and _keys(r,['key','category','local_date','local_time','zone','scheduled_at','status','reason','channels','message','history']))
        _need(isinstance(r['key'],str) and HEX.match(r['key']) and r['category'] in CATEGORIES and isinstance(r['local_date'],str) and DATE.match(r['local_date'])
              and isinstance(r['local_time'],str) and HHMM.match(r['local_time']) and isinstance(r['zone'],str) and 0<len(r['zone'])<=100
              and (r['scheduled_at'] is None or _ms(r['scheduled_at'])) and r['status'] in STATUSES and isinstance(r['reason'],str) and ID.match(r['reason'])
              and isinstance(r['channels'],list) and _keys(r['message'],['lang','title','body','template','ref'])
              and isinstance(r['history'],list) and len(r['history'])==1)
    elif op=='notification_status':
        _need((_keys(m,['op','key','status','reason','at']) or _keys(m,['op','key','status','reason','at','channels']))
              and isinstance(m['key'],str) and HEX.match(m['key']) and m['status'] in STATUSES and isinstance(m['reason'],str) and ID.match(m['reason']) and _ms(m['at'])
              and ('channels' not in m or (isinstance(m['channels'],list) and all(c in ('in_app','push') for c in m['channels']))))
    elif op=='dismissal_put':
        r=m.get('record');_need(_keys(m,['op','record']) and _keys(r,['id','kind','local_date','at']) and isinstance(r['id'],str) and ID.match(r['id'])
                               and r['kind'] in ('tip','offer') and isinstance(r['local_date'],str) and DATE.match(r['local_date']) and _ms(r['at']))
    elif op=='subscription_put':
        r=m.get('record');_need(_keys(m,['op','record']) and _keys(r,['id','kind','subscription','at']) and isinstance(r['id'],str) and HEX.match(r['id'])
                               and r['kind'] in ('web_push','local_simulated') and _ms(r['at']))
    elif op=='subscription_delete':
        _need(_keys(m,['op','id']) and isinstance(m['id'],str) and HEX.match(m['id']))
    elif op=='outbox_put':
        r=m.get('record');_need(_keys(m,['op','record']) and _keys(r,['key','notification_key','status','payload','history']) and isinstance(r['key'],str) and HEX.match(r['key'])
                               and (r['notification_key'] is None or (isinstance(r['notification_key'],str) and HEX.match(r['notification_key'])))
                               and r['status'] in OUTBOX and isinstance(r['payload'],dict) and isinstance(r['history'],list) and len(r['history'])==1)
    elif op=='outbox_status':
        _need(_keys(m,['op','key','status','reason','at']) and isinstance(m['key'],str) and HEX.match(m['key']) and m['status'] in OUTBOX
              and isinstance(m['reason'],str) and ID.match(m['reason']) and _ms(m['at']))
    else:raise Invalid('mutation_invalid')


class NotifyStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        """Apply the separate migration once; refuse if its file changed afterwards."""
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_youri_local',[MIGRATION])
        # Line endings normalised: a CRLF checkout must not look like a changed migration.
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_youri_local')
            db.execute('create table if not exists fmz_youri_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_youri_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('youri_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_youri_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def load(self,actor):
        if not isinstance(actor,str) or not ACTOR.match(actor):raise Invalid('actor_invalid')
        with self.connect(autocommit=True) as db:
            m=db.execute('select revision,settings from fmz_youri_local.members where actor=%s',[actor]).fetchone()
            if not m:return {'revision':0,'settings':None,'notifications':[],'dismissals':[],'subscriptions':[],'outbox':[]}
            notes=db.execute('select * from fmz_youri_local.notifications where actor=%s order by local_date,local_time,key',[actor]).fetchall()
            dis=db.execute('select * from fmz_youri_local.dismissals where actor=%s order by local_date,at_ms,id',[actor]).fetchall()
            subs=db.execute('select * from fmz_youri_local.push_subscriptions where actor=%s order by at_ms,id',[actor]).fetchall()
            out=db.execute('select * from fmz_youri_local.push_outbox where actor=%s order by created_at,key',[actor]).fetchall()
        day=lambda d:d.isoformat() if isinstance(d,datetime.date) else d
        return {'revision':m['revision'],'settings':m['settings'],
            'notifications':[{'key':r['key'],'category':r['category'],'local_date':day(r['local_date']),'local_time':r['local_time'],'zone':r['zone'],
                'scheduled_at':r['scheduled_at_ms'],'status':r['status'],'reason':r['reason'],'channels':r['channels'],'message':r['message'],'history':r['history']} for r in notes],
            'dismissals':[{'id':r['id'],'kind':r['kind'],'local_date':day(r['local_date']),'at':r['at_ms']} for r in dis],
            'subscriptions':[{'id':r['id'],'kind':r['kind'],'subscription':r['subscription'],'at':r['at_ms']} for r in subs],
            'outbox':[{'key':r['key'],'notification_key':r['notification_key'],'status':r['status'],'payload':r['payload'],'history':r['history']} for r in out]}

    def apply(self,actor,revision,mutations):
        if not isinstance(actor,str) or not ACTOR.match(actor) or type(revision) is not int or not isinstance(mutations,list) or not 0<len(mutations)<=200:
            raise Invalid('mutation_invalid')
        for m in mutations:check(m)
        with self.connect() as db:
            with db.transaction():
                db.execute('insert into fmz_youri_local.members(actor,revision,settings) values(%s,0,null) on conflict do nothing',[actor])
                row=db.execute('select revision from fmz_youri_local.members where actor=%s for update',[actor]).fetchone()
                if row['revision']!=revision:raise Conflict('store_conflict')
                count=lambda table:db.execute('select count(*) n from fmz_youri_local.'+table+' where actor=%s',[actor]).fetchone()['n']
                for m in mutations:self._one(db,actor,m,count)
                db.execute('update fmz_youri_local.members set revision=revision+1,updated_at=now() where actor=%s',[actor])
        return revision+1

    def _one(self,db,actor,m,count):
        op=m['op']
        if op=='settings':
            db.execute('update fmz_youri_local.members set settings=%s where actor=%s',[Jsonb(m['settings']),actor])
        elif op=='notification_put':
            r=m['record']
            if count('notifications')>=LIMITS['notifications']:raise Invalid('store_capacity')
            done=db.execute('insert into fmz_youri_local.notifications(actor,key,category,local_date,local_time,zone,scheduled_at_ms,status,reason,channels,message,history) '
                            'values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) on conflict do nothing',
                            [actor,r['key'],r['category'],r['local_date'],r['local_time'],r['zone'],r['scheduled_at'],r['status'],r['reason'],
                             Jsonb(r['channels']),Jsonb(r['message']),Jsonb(r['history'])]).rowcount
            if done!=1:raise Conflict('store_conflict')
        elif op=='notification_status':
            entry=Jsonb([{'status':m['status'],'at':m['at'],'reason':m['reason']}])
            channels=Jsonb(m['channels']) if 'channels' in m else None
            done=db.execute('update fmz_youri_local.notifications set status=%s,reason=%s,channels=coalesce(%s::jsonb,channels),history=history||%s where actor=%s and key=%s',
                            [m['status'],m['reason'],channels,entry,actor,m['key']]).rowcount
            if done!=1:raise Conflict('store_conflict')
        elif op=='dismissal_put':
            r=m['record']
            if count('dismissals')>=LIMITS['dismissals']:raise Invalid('store_capacity')
            db.execute('insert into fmz_youri_local.dismissals(actor,id,kind,local_date,at_ms) values(%s,%s,%s,%s,%s) on conflict do nothing',
                       [actor,r['id'],r['kind'],r['local_date'],r['at']])
        elif op=='subscription_put':
            r=m['record']
            db.execute('delete from fmz_youri_local.push_subscriptions where actor=%s and id=%s',[actor,r['id']])
            if count('push_subscriptions')>=LIMITS['subscriptions']:raise Invalid('store_capacity')
            db.execute('insert into fmz_youri_local.push_subscriptions(actor,id,kind,subscription,at_ms) values(%s,%s,%s,%s,%s)',
                       [actor,r['id'],r['kind'],Jsonb(r['subscription']) if r['subscription'] is not None else None,r['at']])
        elif op=='subscription_delete':
            db.execute('delete from fmz_youri_local.push_subscriptions where actor=%s and id=%s',[actor,m['id']])
        elif op=='outbox_put':
            r=m['record']
            if count('push_outbox')>=LIMITS['outbox']:raise Invalid('store_capacity')
            done=db.execute('insert into fmz_youri_local.push_outbox(actor,key,notification_key,status,payload,history) values(%s,%s,%s,%s,%s,%s) on conflict do nothing',
                            [actor,r['key'],r['notification_key'],r['status'],Jsonb(r['payload']),Jsonb(r['history'])]).rowcount
            if done!=1:raise Conflict('store_conflict')
        elif op=='outbox_status':
            entry=Jsonb([{'status':m['status'],'at':m['at'],'reason':m['reason']}])
            done=db.execute('update fmz_youri_local.push_outbox set status=%s,history=history||%s where actor=%s and key=%s',
                            [m['status'],entry,actor,m['key']]).rowcount
            if done!=1:raise Conflict('store_conflict')

    def handle_line(self,line):
        """Returns a reply line for a Youri request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('youri')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'youri':1,'id':rid,**x},separators=(',',':'))
        try:
            if request.get('op')=='load':return reply(ok=True,state=self.load(request.get('actor')))
            if request.get('op')=='apply':return reply(ok=True,revision=self.apply(request.get('actor'),request.get('revision'),request.get('mutations')))
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error as e:
            # Unique/check violations from concurrent writers are conflicts; never echo row data.
            return reply(ok=False,code='store_conflict' if getattr(e,'sqlstate',None)=='23505' else 'store_unavailable')
