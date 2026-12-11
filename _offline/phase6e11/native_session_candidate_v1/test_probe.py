"""Actual candidate orchestration with synthetic wire/PG doubles; no network."""
import base64
import copy
import io
import json
import os
from pathlib import Path
import re
import socket
import sys
import time
import unittest
import uuid
from unittest.mock import patch
import admission
import four_roles as F
import measure
import plan
import role_schema
import seal
import native_session as N
from test_support import Fake, Wire

ROOT=Path(__file__).resolve().parents[3]
BINDING=dict(source_commit="a"*40,private_commit="b"*40,run_id="123",
    workflow_sha256="c"*64,manifest_sha256="d"*64,repository_id=plan.REPOSITORY_ID,actor="Yourizorge")

def native_fake(v):
    return dict(format='native-session-observation-v1',status='OBSERVATIONS_ONLY',phase='complete',error=None,
        sql_started=5,sql_confirmed=5,rollback_attempted=False,close_confirmed=True,
        identity={'version':170006,'pid':12345,'system_identifier':'123','postmaster_start_us':'456',
        'database_matches':True,'role_matches':True,'ssl':True,'session_live':True},
        template_hashes=[N.sha(q.encode()) for q in ['BEGIN','set transaction read only','SHOW transaction_read_only',N.QUERY,'COMMIT']],
        auth_scope_sha256=v['auth_scope_sha256'],call_id='71000000-0000-4000-8000-000000000001',actor_sha256=N.sha(v['actor'].encode()),session_sha256=N.sha(v['session'].encode()))

class System(Fake):
    def __init__(self):
        super().__init__();self.users={};self.sessions={};self.tokens={};self.http=[]
        self.fail_http=None;self.fail_meta=False;self.fixture_row=None
    def command(self,args,*,timeout,env=None,data=None):
        if args and str(args[-1]).endswith('native_session.py'):
            self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            v=json.loads(data);return plan.encode(native_fake(v))
        if data and b"pg_stat_get_activity(" in data:
            self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            return b'on\n'+plan.encode({'remaining':0,'system_identifier':'123','postmaster_start_us':'456'})
        if data and b"fmz_guard_probe" in data:
            self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            text=data.decode()
            if 'CREATE SCHEMA' in text:return plan.encode({'count':0})
            if 'INSERT INTO' in text:
                self.fixture_row=re.search(r"VALUES \('([a-f0-9-]+)'",text)[1]
                return b''.join(plan.encode(x) for x in [{'count':0},{'count':1,'xid':'10','key_sha256':plan.sha(self.fixture_row.encode())},{'count':1}])
            if 'DELETE FROM' in text:
                actor=re.search(r"WHERE user_id='([a-f0-9-]+)'",text)[1]
                assert self.fixture_row==actor
                self.fixture_row=None
                return b''.join(plan.encode(x) for x in [{'count':1},{'count':1,'xid':'11','key_sha256':plan.sha(actor.encode())},{'count':0}])
            return b'on\n'+plan.encode({'count':int(self.fixture_row is not None)})
        if data and b"row_to_json(m)" in data:
            self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            if self.fail_meta: raise OSError("SYNTHETIC_METADATA_FAILURE")
            text=data.decode()
            email=re.search(r"email='(fmz-[a-f0-9]{32}@example[.]invalid)'",text)[1]
            actor=re.search(r"where id=(NULL|'[a-f0-9-]+')::uuid",text)[1].strip("'")
            sid=re.search(r"auth.sessions where id=(NULL|'[a-f0-9-]+')::uuid",text)[1].strip("'")
            n=sum(u["email"]==email for u in self.users.values())
            value=dict(email_users=n,actor_users=int(actor in self.users),
                identity_matches=actor in self.users and self.users[actor]["email"]==email,
                actor_sessions=sum(a==actor for a in self.sessions.values()),
                session_matches=self.sessions.get(sid)==actor,session_live=self.sessions.get(sid)==actor)
            return b"on\n"+plan.encode(value)
        return super().command(args,timeout=timeout,env=env,data=data)
    def response(self,wire):
        raw=b"".join(wire.sent);header,body=raw.split(b"\r\n\r\n",1)
        method,path,_=header.split(b"\r\n",1)[0].decode().split(" ")
        self.http.append((method,path))
        token=next((x.split(b": ",1)[1][7:].decode() for x in header.split(b"\r\n")
                    if x.startswith(b"Authorization: ")),None)
        payload=json.loads(body) if body else {}
        if path=="/health": value={"version":"v2.197.0"}
        elif path=="/admin/users":
            actor=str(uuid.uuid4());self.users[actor]={"email":payload["email"]}
            value={"id":actor,"email":payload["email"]}
        elif path.startswith("/token"):
            actor=next(a for a,u in self.users.items() if u["email"]==payload["email"])
            sid=str(uuid.uuid4());self.sessions[sid]=actor
            enc=lambda x:base64.urlsafe_b64encode(plan.encode(x).strip()).decode().rstrip("=")
            token=enc({"alg":"HS256"})+"."+enc(dict(sub=actor,session_id=sid,role="authenticated",exp=int(time.time())+600))+".c3ludGhldGlj"
            self.tokens[token]=actor;value={"user":{"id":actor},"access_token":token}
        elif path=="/user": value={"id":self.tokens[token]}
        elif path.startswith("/logout"):
            actor=self.tokens[token]
            self.sessions={s:a for s,a in self.sessions.items() if a!=actor};value={}
        elif path.startswith("/admin/users/"):
            actor=path.rsplit("/",1)[1];assert self.fixture_row!=actor;self.users.pop(actor)
            self.sessions={s:a for s,a in self.sessions.items() if a!=actor};value={}
        else: raise AssertionError(path)
        if self.fail_http==len(self.http):
            return b"HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n{"
        data=plan.encode(value);status=204 if path.startswith("/logout") else 200
        if status==204:data=b""
        return b"HTTP/1.1 "+str(status).encode()+b" Test\r\nContent-Length: "+str(len(data)).encode()+b"\r\n\r\n"+data

class Tests(unittest.TestCase):
    def setUp(self):
        out=Path(os.environ["FOUR_ROLE_TEST_ROOT"]).resolve(strict=True)
        if os.name=="nt":
            mkdir=os.mkdir
            p=patch("os.mkdir",side_effect=lambda path,mode=0o777,**kw:mkdir(path,0o777,**kw))
            p.start();self.addCleanup(p.stop)
        self.system=System();self.wires=[]
        patcher=patch.dict(os.environ,NATIVE_PYTHON=sys.executable);patcher.start();self.addCleanup(patcher.stop)
        system=self.system
        class Dynamic(Wire):
            def __init__(self):super().__init__(b"")
            def makefile(self,mode,buffering=0):return io.BytesIO(system.response(self))
        def socket_factory(*args):
            self.assertEqual(args,(socket.AF_INET,socket.SOCK_STREAM))
            w=Dynamic();self.wires.append(w);return w
        for p in (patch("account_transport.socket.socket",side_effect=socket_factory),
                  patch("shutil.disk_usage",return_value=type("Space",(),{"free":20*1024**3})())):
            p.start();self.addCleanup(p.stop)
        self.m=measure.Measurement(self.system,out/("case-"+uuid.uuid4().hex),ROOT,BINDING,
            clock=lambda:self.system.clock,sleep=lambda _:None)
    def exports(self):
        values=admission.export_files(self.m.export)
        raw=b"".join(values.values())
        self.assertNotIn(self.m.password.encode(),raw)
        self.assertNotIn(self.m.secret.encode(),raw)
        self.assertNotIn(b"Bearer ",raw);self.assertNotIn(b"@example.invalid",raw)
        for token in self.system.tokens:self.assertNotIn(token.encode(),raw)
        return values
    def test_complete_real_orchestration_using_doubles_only(self):
        r=self.m.run()
        self.assertEqual(r["status"],"OBSERVATIONS_ONLY",r["errors"])
        self.assertEqual(r["http_auth_attempts"],21)
        self.assertEqual(r["explicit_psql_dispatches"],35)
        self.assertEqual(r["explicit_sql_reserved"],171)
        self.assertEqual(r["docker_work_calls"],104)
        self.assertLessEqual(r["docker_cleanup_calls"],24)
        self.assertEqual(len(self.system.http),21)
        self.assertEqual(self.system.users,{})
        self.assertEqual(self.system.sessions,{})
        self.assertEqual(self.system.containers,{})
        self.assertEqual(self.system.networks,{})
        self.assertEqual(len(self.m.role_result["roles"]),4)
        self.assertTrue(all(x["after_delete_absent"] for x in self.m.role_result["roles"].values()))
        self.assertFalse(r["READY"]);self.assertFalse(r["WAL_complete"])
        self.assertIsNone(r["total_internal_sql"])
        self.assertEqual(len(self.exports()),8)
    def test_native_unknown_child_or_terminal_blocks_logical_cleanup(self):
        # A lost native outcome cannot be replaced with account absence.
        original=self.system.command
        def lost(*args,**kwargs):
            if str(args[0][-1]).endswith('native_session.py'):
                original(*args,**kwargs)
                raise TimeoutError('PRIVATE_SECRET_SENTINEL')
            return original(*args,**kwargs)
        self.system.command=lost;r=self.m.run()
        self.assertEqual(r['status'],'INCOMPLETE')
        self.assertTrue(self.m.native_attempted);self.assertFalse(self.m.native_terminal)
        self.assertFalse(any(p.startswith('/admin/users/') for _,p in self.system.http))
        self.assertTrue(r['containers_absent']);self.exports()
    def test_live_native_backend_blocks_logical_cleanup(self):
        original=self.system.command
        def still_live(*args,**kwargs):
            raw=original(*args,**kwargs)
            if b'pg_stat_get_activity(' in (kwargs.get('data') or b''):
                return raw.replace(b'"remaining":0',b'"remaining":1')
            return raw
        self.system.command=still_live;r=self.m.run()
        self.assertEqual(r['status'],'INCOMPLETE');self.assertFalse(self.m.native_terminal)
        self.assertFalse(any(p.startswith('/admin/users/') for _,p in self.system.http))
        self.assertTrue(r['containers_absent']);self.exports()
    def test_wrong_native_actor_blocks_and_never_uses_other_identity(self):
        original=self.system.command
        def wrong(*args,**kwargs):
            raw=original(*args,**kwargs)
            if str(args[0][-1]).endswith('native_session.py'):
                doc=json.loads(raw);doc['actor_sha256']='0'*64;return plan.encode(doc)
            return raw
        self.system.command=wrong;r=self.m.run()
        self.assertEqual(r['status'],'INCOMPLETE');self.assertFalse(self.m.native_terminal)
        self.assertFalse(any(p.startswith('/admin/users/') for _,p in self.system.http))
        self.exports()
    def test_exact_fk_fixture_before_after_delete_and_guard_originals(self):
        r=self.m.run();self.assertEqual(r["status"],"OBSERVATIONS_ONLY")
        f=self.m.role_records["guard-fixture"]
        self.assertEqual(f["seed"][0],{"count":0});self.assertEqual(f["seed"][2],{"count":1})
        self.assertEqual(f["delete"][0],{"count":1});self.assertEqual(f["delete"][2],{"count":0})
        self.assertEqual(f["seed"][1]["key_sha256"],f["delete"][1]["key_sha256"])
        self.assertEqual(f["reads"],[{"count":0}]*5)
        self.assertTrue(f["planned_pre_context_stop_preserved"])
        value={"records":self.m.role_records,"result":self.m.role_result}
        role_schema.verify_guard_completion(value)
        for field in ("reference","scope_sha256"):
            bad=copy.deepcopy(value);bad["records"]["guard-fixture"]["guard"]["checks"][0][field]="0"*64
            with self.assertRaises(ValueError):role_schema.verify_guard_completion(bad)
        self.exports()
    def test_unknown_seed_result_blocks_auth_cleanup_but_owned_stack_closes(self):
        original=self.system.command
        def lost(*args,**kwargs):
            result=original(*args,**kwargs)
            if b"INSERT INTO fmz_guard_probe" in (kwargs.get("data") or b""):raise TimeoutError("synthetic seed reply")
            return result
        self.system.command=lost;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE")
        self.assertFalse(any(p.startswith("/admin/users/") for _,p in self.system.http))
        self.assertTrue(r["containers_absent"]);self.assertEqual(self.system.networks,{})
        self.assertFalse(r["account_users_sessions_absent"]);self.exports()
    def test_unknown_delete_result_not_retried_or_promoted_to_account_cleanup(self):
        original=self.system.command
        def lost(*args,**kwargs):
            result=original(*args,**kwargs)
            if b"DELETE FROM fmz_guard_probe" in (kwargs.get("data") or b""):raise TimeoutError("synthetic delete reply")
            return result
        self.system.command=lost;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE")
        self.assertEqual(sum(b"DELETE FROM fmz_guard_probe" in (c.get("data") or b"") for c in self.system.calls),1)
        self.assertFalse(any(p.startswith("/admin/users/") for _,p in self.system.http))
        self.assertTrue(r["containers_absent"]);self.assertFalse(r["account_users_sessions_absent"]);self.exports()
    def test_missing_independent_after_blocks_auth_delete(self):
        original=self.system.command
        def failed(*args,**kwargs):
            data=kwargs.get("data") or b""
            if b"fmz_guard_probe" in data and b"SHOW transaction_read_only" in data:raise TimeoutError("synthetic independent read")
            return original(*args,**kwargs)
        self.system.command=failed;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE")
        self.assertFalse(any(p.startswith("/admin/users/") for _,p in self.system.http))
        self.assertTrue(r["containers_absent"]);self.exports()
    def test_tenth_readiness_stays_within_complete_bound(self):
        self.system.ready_failures=9;r=self.m.run()
        self.assertEqual(r["status"],"OBSERVATIONS_ONLY",r["errors"])
        self.assertEqual(r["docker_work_calls"],113)
        self.assertEqual(r["docker_work_calls"],plan.command_register()["normal_docker_max"])
        self.exports()
    def test_lost_create_reply_is_not_retried_or_adopted(self):
        self.system.fail_http=2;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE")
        self.assertEqual(len(self.system.http),2)
        self.assertFalse(self.m.role_result["roles"]["a"]["subject_confirmed"])
        self.assertFalse(self.m.role_result["roles"]["a"]["after_delete_absent"])
        self.assertTrue(r["containers_absent"]);self.assertEqual(self.system.networks,{})
        self.exports()
    def test_lost_delete_keeps_uncertainty_despite_absence(self):
        self.system.fail_http=15;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE")
        self.assertEqual(sum(p.startswith("/admin/users/") for _,p in self.system.http),4)
        self.assertEqual(len(self.system.http),21)
        self.assertTrue(r["containers_absent"]);self.exports()
    def test_foreign_network_blocks_before_health(self):
        self.system.mutate=lambda v,n:v["member_ids"].append("7"*64) if n==1 else None
        r=self.m.run();self.assertEqual(r["status"],"INCOMPLETE")
        self.assertEqual(self.system.http,[]);self.assertEqual(r["http_auth_attempts"],1)
        self.assertTrue(r["containers_absent"]);self.exports()
    def test_cleanup_deadline_is_independent_and_new_auth_is_stopped(self):
        def failure(cmd,when):
            if cmd[0]=="start" and when=="after":self.system.clock=301;return True
            return False
        self.system.fail=failure;r=self.m.run()
        self.assertEqual(r["status"],"INCOMPLETE");self.assertEqual(self.system.http,[])
        self.assertTrue(r["containers_absent"]);self.exports()
    def test_unknown_create_container_is_still_physically_removed(self):
        self.system.fail=lambda cmd,when:cmd[0]=="create" and when=="after"
        r=self.m.run();self.assertEqual(r["status"],"INCOMPLETE")
        self.assertTrue(r["containers_absent"]);self.assertEqual(self.system.networks,{})
        self.exports()
    def test_positive_schema_rejects_secret_and_false_wal_claims(self):
        result=self.m.run();value={"records":self.m.role_records,"result":self.m.role_result}
        role_schema.export(value)
        bad=copy.deepcopy(value);bad["result"]["secret"]="SYNTHETIC"
        with self.assertRaises(ValueError):role_schema.export(bad)
        for field,replacement in (("WAL_complete",True),("total_internal_sql",0),
                                  ("startup_capture_complete",True),("hosted_attempt_used",True),
                                  ("account_users_sessions_absent",False),("containers_absent",False)):
            bad=copy.deepcopy(result);bad[field]=replacement
            with self.assertRaises(RuntimeError):admission.validate_metadata("result.json",bad)
        for field,replacement in (("source_commit","f"*40),("source_sha256","f"*64),
                                  ("run_id",str(uuid.uuid4()))):
            bad=copy.deepcopy(value);bad["result"]["binding"][field]=replacement
            with self.assertRaises(ValueError):role_schema.verify_binding(bad,BINDING)
            bad=copy.deepcopy(value);bad["records"]["bootstrap-reservation"]["binding"][field]=replacement
            with self.assertRaises(ValueError):role_schema.verify_binding(bad,BINDING)
        bad=copy.deepcopy(value);bad["result"]["status"]="OBSERVATIONS_ONLY";bad["result"]["bootstrap_complete"]=False
        with self.assertRaises(ValueError):role_schema.export(bad)
        bad=copy.deepcopy(value);bad["result"]["status"]="OBSERVATIONS_ONLY";bad["result"]["errors"]=[{"phase":"cleanup","category":"io"}]
        with self.assertRaises(ValueError):role_schema.export(bad)
        self.exports()
        bad=copy.deepcopy(value);bad["result"]["unknown"]["full_wal"]=True
        with self.assertRaises(ValueError):role_schema.export(bad)
        bad=copy.deepcopy(value);next(x for k,x in bad["records"].items() if k.endswith("-metadata"))["full_wal"]=True
        with self.assertRaises(ValueError):role_schema.export(bad)
    def test_sql_script_exact_statements_and_scope(self):
        registry={r:"fmz-"+str(i)*32+"@example.invalid" for i,r in enumerate(F.B.ROLES,1)}
        script,scope=F.sql_script(registry,"a",None,None)
        self.assertEqual(script.count(";"),4)  # SHOW dispatched by gset once
        self.assertEqual(script.count("\\gset"),1)
        self.assertLess(script.index("\\if :transaction_read_only"),script.index("SELECT row_to_json"))
        self.assertIn("\\else\n\\quit 3\n\\endif",script)
        self.assertIn("SHOW transaction_read_only",script)
        self.assertTrue(script.endswith("ROLLBACK;\n"))
        with self.assertRaises(F.M.MetadataBlocked):F.sql_script(registry,"owner",None,None)
        with self.assertRaises(F.M.MetadataBlocked):F.sql_script(registry,"a","';DROP",None)

    def test_normal_dispatch_cannot_consume_reserved_auth_closing_time(self):
        self.m.role_slot="a.create";self.system.clock=219
        self.m.docker("context",["context","inspect","default","--format","{{.Endpoints.docker.Host}}"])
        self.assertEqual(self.system.calls[-1]["timeout"],1)
        used=self.m.work_calls;self.system.clock=220
        with self.assertRaises(measure.GuardError):
            self.m.docker("context",["context","inspect","default"])
        self.assertEqual(self.m.work_calls,used)
        self.m.role_slot="a.before_cleanup"
        self.m.docker("context",["context","inspect","default"])
        self.assertEqual(self.system.calls[-1]["timeout"],10)

    def test_repeated_or_wrong_role_delete_is_blocked_before_transport(self):
        self.m.role_slot="a.delete";self.m.role_accounts={"a":{"email":"fmz-"+"1"*32+"@example.invalid"}}
        self.m.role_actors={"a":"10000000-0000-4000-8000-000000000001"}
        self.m.role_tokens={};self.m.role_service="synthetic";self.m.role_http_slots=set()
        self.m.auth_target=object()
        with self.assertRaisesRegex(F.B.BootstrapBlocked,"delete_owned_subject"):
            F.request(self.m,"DELETE","/admin/users/20000000-0000-4000-8000-000000000001",None,"synthetic")
        self.assertEqual(self.m.http_calls,0);self.assertEqual(self.system.calls,[])
        self.m.role_http_slots.add("a.delete")
        with self.assertRaisesRegex(F.B.BootstrapBlocked,"request_replay"):
            F.request(self.m,"DELETE","/admin/users/"+self.m.role_actors["a"],None,"synthetic")
        self.assertEqual(self.m.http_calls,0)

if __name__=="__main__":unittest.main()
