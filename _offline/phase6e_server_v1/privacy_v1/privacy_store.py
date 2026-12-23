"""AVG (R7 wissen, 2026-12-23): export and wipe of ONE member in this database, behind the front's private pipe.

The front (privacy_v1/service.cjs) decides who may ask: the member himself (typed confirmation) or the owner. This
driver only does the database part that the Node stores cannot reach:
- the classic-app workspaces, their history and the login (security definer functions from
  supabase/migrations/20261223120000_privacy_wipe.sql),
- the app sessions, the member list (name, e-mail, username), coach photos and appointments, Youri AI notifications.
Payments (billing_v1) and the owner's administration (geld_v1) are NOT touched here: they stay for 7 years.

Requests:  {"privacy":1,"id":n,"op":"export","actor":uuid}
           {"privacy":1,"id":n,"op":"wipe","actor":uuid}
Replies:   {"privacy":1,"id":n,"ok":true,...} / {"ok":false,"code":...}
"""
import base64,json,re
import psycopg
from psycopg.rows import dict_row

KEY=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
SCHEMA='fmz6e_integration_private'
# Appointment columns for the member's own copy: never Youri's private note.
APPT_COLS='id,date,time,duration,type,location,note,status,attendance,created_at,updated_at'


class Invalid(Exception):pass


def _key(k):
    if not isinstance(k,str) or not KEY.match(k):raise Invalid('request_invalid')
    return k


def _exists(db,table):
    schema,name=table.split('.')
    return db.execute('select 1 from information_schema.tables where table_schema=%s and table_name=%s',[schema,name]).fetchone() is not None


class PrivacyStore:
    def __init__(self,dsn):
        self.dsn=dsn

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def export(self,actor):
        _key(actor)
        out={'workspaces':[],'appointments':[],'coach_photos':[],'notifications':[],'profile':None}
        with self.connect(autocommit=True) as db:
            for r in db.execute('select workspace,version,state_text from '+SCHEMA+'.member_export(%s)',[actor]).fetchall():
                out['workspaces'].append({'version':r['version'],'state':json.loads(r['state_text'])})
            if _exists(db,'fmz_coach_local.appointments'):
                out['appointments']=[dict(r) for r in db.execute('select '+APPT_COLS+' from fmz_coach_local.appointments where member=%s order by date,time',[actor]).fetchall()]
            if _exists(db,'fmz_coach_local.photos'):
                out['coach_photos']=[{'id':r['id'],'at':r['at'],'mime':r['mime'],'note':r['note'],'status':r['status'],'comment':r['comment'],
                                      'data_base64':base64.b64encode(bytes(r['bytes'])).decode()}
                                     for r in db.execute('select id,at,mime,note,status,comment,bytes from fmz_coach_local.photos where member=%s order by at',[actor]).fetchall()]
            if _exists(db,'fmz_youri_local.notifications'):
                out['notifications']=[{'category':r['category'],'local_date':str(r['local_date']),'status':r['status'],'message':r['message']}
                                      for r in db.execute('select category,local_date,status,message from fmz_youri_local.notifications where actor=%s order by local_date',[actor]).fetchall()]
            if _exists(db,'fmz_directory_local.members'):
                p=db.execute('select email,name from fmz_directory_local.members where user_id=%s',[actor]).fetchone()
                if p:
                    u=db.execute('select username from fmz_directory_local.usernames where email=%s',[p['email']]).fetchone() if _exists(db,'fmz_directory_local.usernames') else None
                    out['profile']={'email':p['email'],'name':p['name'],'username':u['username'] if u else None}
        return out

    def wipe(self,actor):
        _key(actor)
        with self.connect() as db:
            with db.transaction():
                email=None
                if _exists(db,'fmz_directory_local.members'):
                    row=db.execute('delete from fmz_directory_local.members where user_id=%s returning email',[actor]).fetchone()
                    email=row['email'] if row else None
                if email and _exists(db,'fmz_directory_local.usernames'):
                    db.execute('delete from fmz_directory_local.usernames where email=%s',[email])
                if _exists(db,'fmz_app_private.sessions'):
                    db.execute('delete from fmz_app_private.sessions where user_id=%s',[actor])
                for table in ('fmz_coach_local.photos','fmz_coach_local.appointments'):
                    if _exists(db,table):db.execute('delete from '+table+' where member=%s',[actor])
                if _exists(db,'fmz_youri_local.members'):
                    for table in ('push_outbox','push_subscriptions','dismissals','notifications','members'):
                        db.execute('delete from fmz_youri_local.'+table+' where actor=%s',[actor])
                login=db.execute('select '+SCHEMA+'.member_wipe(%s) gone',[actor]).fetchone()['gone']
        return {'login':login is True}

    def handle_line(self,line):
        """Reply line for a privacy request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('privacy')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'privacy':1,'id':rid,**x},separators=(',',':'),default=str)
        try:
            op=request.get('op')
            if op=='export':return reply(ok=True,**self.export(request.get('actor')))
            if op=='wipe':return reply(ok=True,**self.wipe(request.get('actor')))
            return reply(ok=False,code='request_invalid')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error:return reply(ok=False,code='store_unavailable')
