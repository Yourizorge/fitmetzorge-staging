"""One disposable, exact-owned FK row. No app schema or external endpoints."""
import copy
import hashlib
import json
import re
import sys
import time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'phase6e_server_v1'/'registration12_cleanup_v1'))
from guard import GuardedBootstrap,source_hashes
from plan import encode,sha
import selected_auth_bootstrap as B

class PlannedConsumerStop(RuntimeError): pass

class Fixture:
    def __init__(self,m,pg,binding):
        self.m,self.pg,self.binding=m,pg,binding
        self.actor=None;self.initialized=False;self.cleaned=False;self.originals={}
        self.report={'binding':binding,'setup':None,'seed':None,'delete':None,'reads':[],
                     'guard':None,'planned_pre_context_stop_preserved':False}
        m.role_records['guard-fixture']=self.report
    def persist(self):
        self.m.checkpoint()
    def sql(self,phase,script):
        raw=self.m.sql(self.pg,phase,script).decode()
        values=[json.loads(line) for line in raw.splitlines() if line]
        return values
    def initialize(self,actor):
        B.need(self.m.clock()<self.m.normal_end-120,'guard_fixture_closing_reserve')
        B.need(B.M.uid(actor),'guard_fixture_actor');self.actor=actor
        # Each script has exactly five SQL statements, including protocol.
        self.report['setup']=self.sql('guard_setup',
            "BEGIN;CREATE SCHEMA fmz_guard_probe;"
            "CREATE TABLE fmz_guard_probe.subjects(user_id uuid PRIMARY KEY REFERENCES auth.users(id));"
            "SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;COMMIT;")
        self.persist()
        B.need(self.report['setup']==[{'count':0}],'guard_fixture_setup')
        self.report['seed']=self.sql('guard_seed',
            "BEGIN;SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;"
            "WITH d AS (INSERT INTO fmz_guard_probe.subjects VALUES ('"+actor+"'::uuid) RETURNING user_id) "
            "SELECT json_build_object('count',count(*),'xid',txid_current()::text,"
            "'key_sha256',min(encode(extensions.digest(user_id::text,'sha256'),'hex'))) FROM d;"
            "SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;COMMIT;")
        self.persist()
        self.check_change(self.report['seed'],0,1)
        self.initialized=True;self.persist()
    def check_change(self,values,before,after):
        B.need(type(values)is list and len(values)==3 and values[0]=={'count':before}
               and values[2]=={'count':after},'guard_fixture_pair')
        row=values[1]
        B.need(type(row)is dict and set(row)=={'count','xid','key_sha256'}
               and type(row['count'])is int and row['count']==1
               and type(row['xid'])is str and re.fullmatch('[0-9]+',row['xid'])
               and row['key_sha256']==sha(self.actor.encode()),'guard_fixture_write')
    def read(self):
        script=("BEGIN;SET TRANSACTION READ ONLY;SHOW transaction_read_only\n\\gset\n"
            "\\if :transaction_read_only\n\\echo on\n"
            "SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;\n"
            "\\else\n\\quit 3\n\\endif\nROLLBACK;")
        raw=self.m.sql(self.pg,'guard_verify',script).decode().splitlines()
        B.need(len(raw)==2 and raw[0]=='on','guard_fixture_readonly')
        value=json.loads(raw[1]);self.report['reads'].append(value);self.persist()
        B.need(value=={'count':0},'guard_fixture_dependencies')
        return value
    def provide(self,scope):
        B.need(scope['binding']==self.binding and scope['sources']==source_hashes(),
               'guard_fixture_binding')
        B.need(not self.m.native_attempted or self.m.native_terminal,'native_unproven')
        # No app producer is ever created by this profile. Guard runs serially
        # inside close before the old producer can issue logout/delete.
        B.need(self.initialized,'guard_fixture_unprepared')
        if scope['phase']=='close':
            B.need(not self.cleaned,'guard_fixture_replay')
            self.report['delete']=self.sql('guard_delete',
                "BEGIN;SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;"
                "WITH d AS (DELETE FROM fmz_guard_probe.subjects WHERE user_id='"+self.actor+
                "'::uuid RETURNING user_id) SELECT json_build_object('count',count(*),"
                "'xid',txid_current()::text,'key_sha256',min(encode(extensions.digest("
                "user_id::text,'sha256'),'hex'))) FROM d;"
                "SELECT json_build_object('count',count(*)) FROM fmz_guard_probe.subjects;COMMIT;")
            self.persist()
            self.check_change(self.report['delete'],1,0)
            self.cleaned=True
        else:
            B.need(self.cleaned and scope['role'] in B.ROLES,'guard_fixture_order')
        self.read() # fresh independent connection after DELETE and before each role
        proof={'scope_sha256':B.sha(scope),'reference':sha(encode(self.report)),
               'producers_stopped':True,'dependencies_absent':True,
               'before_after_complete':True,'writeset_verified':True,
               'expires_at':int(time.time())+30}
        self.originals[proof['scope_sha256']]=(copy.deepcopy(scope),copy.deepcopy(proof))
        return proof
    def verify(self,scope,proof):
        return self.originals.get(B.sha(scope))==(scope,proof)
    def finish(self,bootstrap,preserved):
        self.report['guard']=bootstrap.guard_diagnostics()
        self.report['planned_pre_context_stop_preserved']=preserved
        self.persist()
        B.need(preserved and self.cleaned and len(self.report['reads'])==5
               and all(c['confirmed'] for c in self.report['guard']['checks'])
               and not self.report['guard']['guard_blocked'],'guard_fixture_incomplete')

