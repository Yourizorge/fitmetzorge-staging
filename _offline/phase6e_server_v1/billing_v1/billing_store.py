"""Durable LOCAL store for billing_v1 (PostgreSQL, loopback only).

The mutation contract and its pure apply() live in billing_v1/store.cjs. This
driver stores the resulting per-actor document with an optimistic revision
check, plus the new Stripe event ids (idempotency) and customer ids, in ONE
transaction. It is reached only over the backend's private stdin pipe.

Requests:  {"billing":1,"id":n,"op":"load","actor":a}
           {"billing":1,"id":n,"op":"put","actor":a,"revision":r,"doc":{...},"events":[...],"customers":[...]}
           {"billing":1,"id":n,"op":"actor_for_customer","customer":c}
           {"billing":1,"id":n,"op":"list"}
Replies:   {"billing":1,"id":n,"ok":true,...} / {"ok":false,"code":"store_conflict"|...}
"""
import os,hashlib,json,pathlib,re
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

HERE=pathlib.Path(__file__).resolve().parent
MIGRATION=HERE/'migrations'/'20261217_billing.sql'
ACTOR=re.compile(r'^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,127}$')
ID=re.compile(r'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$')
MAX_DOC=512*1024


class Invalid(Exception):pass
class Conflict(Exception):pass


def _actor(a):
    if not isinstance(a,str) or not ACTOR.match(a):raise Invalid('actor_invalid')
    return a


class BillingStore:
    def __init__(self,dsn):
        self.dsn=dsn
        self.ensure()

    def connect(self,autocommit=False):
        return psycopg.connect(self.dsn,autocommit=autocommit,row_factory=dict_row,connect_timeout=5)

    def ensure(self):
        # Online (FMZ_MODE=hosted) the app creates nothing: hosted_migrate.py applied it; only check.
        if os.environ.get('FMZ_MODE')=='hosted':
            from hosted_mode import check_applied
            return check_applied(lambda:self.connect(autocommit=True),'fmz_billing_local',[MIGRATION])
        sha=hashlib.sha256(MIGRATION.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
        with self.connect(autocommit=True) as db:
            db.execute('create schema if not exists fmz_billing_local')
            db.execute('create table if not exists fmz_billing_local.migrations(name text primary key,sha256 text not null,applied_at timestamptz not null default now())')
            row=db.execute('select sha256 from fmz_billing_local.migrations where name=%s',[MIGRATION.name]).fetchone()
            if row:
                if row['sha256']!=sha:raise Invalid('billing_migration_changed_after_apply')
                return False
            with db.transaction():
                db.execute(MIGRATION.read_text(encoding='utf-8'))
                db.execute('insert into fmz_billing_local.migrations(name,sha256) values(%s,%s)',[MIGRATION.name,sha])
            return True

    def load(self,actor):
        with self.connect(autocommit=True) as db:
            row=db.execute('select doc from fmz_billing_local.members where actor=%s',[_actor(actor)]).fetchone()
        return row['doc'] if row else None

    def put(self,actor,revision,doc,events,customers):
        _actor(actor)
        if type(revision) is not int or revision<0 or not isinstance(doc,dict) or doc.get('revision')!=revision+1:raise Invalid('mutation_invalid')
        if not isinstance(events,list) or not isinstance(customers,list) or len(events)>50 or len(customers)>1:raise Invalid('mutation_invalid')
        if not all(isinstance(x,str) and ID.match(x) for x in events+customers):raise Invalid('mutation_invalid')
        if len(json.dumps(doc))>MAX_DOC:raise Invalid('store_capacity')
        with self.connect() as db:
            with db.transaction():
                row=db.execute('select revision from fmz_billing_local.members where actor=%s for update',[actor]).fetchone()
                if (row['revision'] if row else 0)!=revision:raise Conflict('store_conflict')
                if row:db.execute('update fmz_billing_local.members set revision=%s,doc=%s,updated_at=now() where actor=%s',[revision+1,Jsonb(doc),actor])
                else:db.execute('insert into fmz_billing_local.members(actor,revision,doc) values(%s,%s,%s)',[actor,revision+1,Jsonb(doc)])
                for e in events:
                    if db.execute('insert into fmz_billing_local.events(event_id,actor) values(%s,%s) on conflict do nothing',[e,actor]).rowcount!=1:raise Conflict('store_conflict')
                for c in customers:
                    # Stripe sandbox (customer_replace): the member's own customer id may change,
                    # never to an id that belongs to someone else.
                    old=db.execute('select customer from fmz_billing_local.customers where actor=%s',[actor]).fetchone()
                    if old and old['customer']!=c:
                        if doc.get('customer')!=c:raise Conflict('store_conflict')
                        if db.execute('select 1 from fmz_billing_local.customers where customer=%s',[c]).fetchone():raise Conflict('store_conflict')
                        db.execute('update fmz_billing_local.customers set customer=%s where actor=%s',[c,actor]);continue
                    if db.execute('insert into fmz_billing_local.customers(customer,actor) values(%s,%s) on conflict do nothing',[c,actor]).rowcount!=1:raise Conflict('store_conflict')
        return revision+1

    def actor_for_customer(self,customer):
        if not isinstance(customer,str) or not ID.match(customer):raise Invalid('request_invalid')
        with self.connect(autocommit=True) as db:
            row=db.execute('select actor from fmz_billing_local.customers where customer=%s',[customer]).fetchone()
        return row['actor'] if row else None

    def list(self):
        with self.connect(autocommit=True) as db:
            return [{'actor':r['actor'],'state':r['doc']} for r in db.execute('select actor,doc from fmz_billing_local.members order by actor').fetchall()]

    def handle_line(self,line):
        """Reply line for a billing request, or None for any other input."""
        try:request=json.loads(line)
        except ValueError:return None
        if not isinstance(request,dict) or request.get('billing')!=1:return None
        rid=request.get('id')
        reply=lambda **x:json.dumps({'billing':1,'id':rid,**x},separators=(',',':'))
        try:
            op=request.get('op')
            if op=='load':return reply(ok=True,state=self.load(request.get('actor')))
            if op=='put':return reply(ok=True,revision=self.put(request.get('actor'),request.get('revision'),request.get('doc'),request.get('events',[]),request.get('customers',[])))
            if op=='actor_for_customer':return reply(ok=True,actor=self.actor_for_customer(request.get('customer')))
            if op=='list':return reply(ok=True,members=self.list())
            return reply(ok=False,code='request_invalid')
        except Conflict:return reply(ok=False,code='store_conflict')
        except Invalid as e:return reply(ok=False,code=str(e))
        except psycopg.Error as e:
            return reply(ok=False,code='store_conflict' if getattr(e,'sqlstate',None)=='23505' else 'store_unavailable')
