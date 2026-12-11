"""Positive export schema; unknown free text, identities and secrets rejected."""
import re
from four_roles import B, M

def need(ok):
    if not ok: raise ValueError("role_metadata_schema")

def digest(v):
    return type(v) is str and re.fullmatch("[a-f0-9]{64}", v)

def bound(v):
    need(type(v) is dict and set(v) == {"run_id","source_commit","source_sha256"})
    need(M.uid(v["run_id"]) and type(v["source_commit"]) is str and
         re.fullmatch("[a-f0-9]{40}",v["source_commit"]) and digest(v["source_sha256"]))

def event(v):
    keys={"domain","charged","dispatch_entered","returned","outcome"}
    need(type(v) is dict and keys<=set(v)<=keys|{"evidence"})
    need(v["domain"] in ("sql","auth_http"))
    need(all(type(v[k]) is bool for k in ("charged","dispatch_entered","returned")))
    need(v["outcome"] in ("not_dispatched","unknown","returned_unvalidated","confirmed"))
    if "evidence" in v:
        need(v["domain"]=="sql"); metadata(v["evidence"])

def metadata(value):
    need(type(value) is dict and set(value)=={"binding_sha256","metadata","sql_template_sha256",
        "scope","full_internal_sql","full_wal","all_writes_proven"})
    need(digest(value["binding_sha256"]) and value["sql_template_sha256"]==
         __import__("hashlib").sha256(M.QUERY.encode()).hexdigest())
    need(value["scope"]=="exact_registered_synthetic_identity" and value["full_internal_sql"] is None
         and value["full_wal"] is False and value["all_writes_proven"] is False)
    M.validate(value["metadata"])

def diagnostics(v):
    need(type(v) is dict and set(v)=={"schema","binding","status","READY","bootstrap_complete",
        "closed","roles","events","errors","unknown","jwt_revocation_proven",
        "all_auth_objects_absent","remaining_stack_cleanup_owned_by_parent"})
    need(v["schema"]=="selected-four-role-bootstrap-result-v1")
    bound(v["binding"])
    need(v["status"] in ("INCOMPLETE","OBSERVATIONS_ONLY") and v["READY"] is False)
    need(all(type(v[k]) is bool for k in ("bootstrap_complete","closed")))
    need(v["jwt_revocation_proven"] is False and v["all_auth_objects_absent"] is False
         and v["remaining_stack_cleanup_owned_by_parent"] is True)
    need(v["unknown"] == B.UNKNOWN)
    need(type(v["roles"]) is dict and set(v["roles"]) == set(B.ROLES))
    for row in v["roles"].values():
        need(type(row) is dict and set(row)=={"email_sha256","actor_sha256","create_attempted",
            "subject_confirmed","session_verified","outcome_unknown","logout_sessions_absent","after_delete_absent"})
        need(digest(row["email_sha256"]) and (row["actor_sha256"] is None or digest(row["actor_sha256"])))
        need(all(type(x) is bool for k,x in row.items() if not k.endswith("sha256")))
    slots={r["slot"] for r in B.register()["rows"]}
    need(type(v["events"]) is dict and set(v["events"]) <= slots)
    for row in v["events"].values(): event(row)
    phases=slots | {"receipt_write","bootstrap","consumer","cleanup"} | {"cleanup_"+r for r in B.ROLES}
    need(type(v["errors"]) is list and len(v["errors"])<=128)
    for row in v["errors"]:
        need(type(row) is dict and set(row)=={"phase","category"} and row["phase"] in phases
             and row["category"] in ("guard","interrupted","timeout","io","external_error"))
    if v["status"]=="OBSERVATIONS_ONLY":
        need(v["bootstrap_complete"] is True and not v["errors"])
        need(all(r["subject_confirmed"] and r["session_verified"] and not r["outcome_unknown"]
                 for r in v["roles"].values()))
        if v["closed"]:
            need(all(r["logout_sessions_absent"] and r["after_delete_absent"] for r in v["roles"].values()))

def records(values):
    need(type(values) is dict and len(values)<=106)
    slots={r["slot"] for r in B.register()["rows"]}
    for name,value in values.items():
        if name=="native-session":
            from native_session import validate
            validate(value)
        elif name=="native-after":
            need(type(value)is dict and set(value)=={"remaining","system_identifier","postmaster_start_us"})
            need(type(value["remaining"])is int and value["remaining"] in (0,1))
            need(all(type(value[k])is str and re.fullmatch("[1-9][0-9]{0,19}",value[k]) for k in ("system_identifier","postmaster_start_us")))
        elif name=="guard-fixture":
            guard_fixture(value)
        elif name in ("bootstrap-complete","bootstrap-close"):
            diagnostics(value)
        elif name=="bootstrap-reservation":
            need(type(value) is dict and set(value)=={"binding","register","registry_sha256","cleanup_reserved_before_create"})
            bound(value["binding"])
            need(value["register"]==B.register() and digest(value["registry_sha256"])
                 and value["cleanup_reserved_before_create"] is True)
        elif type(name) is str and name.endswith(("-intent","-result")):
            need(name.rsplit("-",1)[0] in slots); event(value)
        elif type(name) is str and name.endswith("-metadata"):
            slot=name[:-9]; need(slot in slots and slot.split(".")[1] in B.SQL)
            metadata(value)
        else: raise ValueError("role_record_name")

def guard_fixture(v):
    need(type(v) is dict and set(v)=={"binding","setup","seed","delete","reads","guard","planned_pre_context_stop_preserved"})
    bound(v["binding"])
    need(type(v["planned_pre_context_stop_preserved"]) is bool)
    def count(row):
        need(type(row) is dict and set(row)=={"count"} and type(row["count"]) is int and row["count"] in (0,1))
    if v["setup"] is not None:
        need(type(v["setup"]) is list and len(v["setup"])==1);count(v["setup"][0])
    for key in ("seed","delete"):
        if v[key] is not None:
            need(type(v[key]) is list and len(v[key])==3)
            count(v[key][0]);count(v[key][2]);row=v[key][1]
            need(type(row) is dict and set(row)=={"count","xid","key_sha256"})
            need(type(row["count"]) is int and row["count"] in (0,1))
            need(type(row["xid"]) is str and re.fullmatch("[0-9]+",row["xid"]) and digest(row["key_sha256"]))
    need(type(v["reads"]) is list and len(v["reads"])<=5)
    for row in v["reads"]:count(row)
    g=v["guard"]
    if g is not None:
        need(type(g) is dict and set(g)=={"schema","READY","checks","guard_blocked","dependency_absence_is_provider_evidence"})
        need(g["schema"]=="unconditional-cleanup-guard-v1" and g["READY"] is False and type(g["guard_blocked"]) is bool and g["dependency_absence_is_provider_evidence"] is True)
        need(type(g["checks"]) is list and len(g["checks"])<=5)
        for row in g["checks"]:
            need(type(row) is dict and set(row)=={"phase","role","scope_sha256","confirmed","reference"})
            need(row["phase"] in ("close","role") and row["role"] in (None,*B.ROLES) and digest(row["scope_sha256"]) and type(row["confirmed"]) is bool)
            need(row["reference"] is None or digest(row["reference"]))

def export(value):
    need(type(value) is dict and set(value)=={"records","result"})
    records(value["records"])
    if value["result"] is not None: diagnostics(value["result"])

def verify_binding(value, outer):
    import uuid
    expected={"run_id":str(uuid.uuid5(uuid.NAMESPACE_URL,"fmz-four-role:"+outer["run_id"])),
              "source_commit":outer["source_commit"],"source_sha256":outer["manifest_sha256"]}
    def check(v):
        bound(v); need(v==expected)
    if value["result"] is not None:check(value["result"]["binding"])
    for name,row in value["records"].items():
        if name in ("bootstrap-reservation","bootstrap-complete","bootstrap-close","guard-fixture"):
            check(row["binding"])

def verify_guard_completion(value):
    import copy
    from cleanup_fixture import source_hashes
    from plan import encode,sha
    from native_session import validate
    native=validate(value["records"].get("native-session"))
    need(native["status"]=="OBSERVATIONS_ONLY" and native["auth_scope_sha256"]==value["records"]["b.live-metadata"]["binding_sha256"])
    need(native["actor_sha256"]==value["result"]["roles"]["b"]["actor_sha256"])
    need(value["records"].get("native-after")=={"remaining":0,"system_identifier":native["identity"]["system_identifier"],"postmaster_start_us":native["identity"]["postmaster_start_us"]})
    role=value["result"];fixture=value["records"].get("guard-fixture")
    need(role is not None and role["status"]=="INCOMPLETE" and role["closed"] is True
         and role["bootstrap_complete"] is True
         and role["errors"]==[{"phase":"consumer","category":"external_error"}])
    need(all(r["subject_confirmed"] and r["session_verified"] and not r["outcome_unknown"]
             and r["logout_sessions_absent"] and r["after_delete_absent"] for r in role["roles"].values()))
    guard_fixture(fixture)
    need(fixture["planned_pre_context_stop_preserved"] is True and fixture["setup"]==[{"count":0}])
    need(fixture["seed"][0]=={"count":0} and fixture["seed"][1]["count"]==1 and fixture["seed"][2]=={"count":1})
    need(fixture["delete"][0]=={"count":1} and fixture["delete"][1]["count"]==1 and fixture["delete"][2]=={"count":0})
    need(fixture["seed"][1]["key_sha256"]==fixture["delete"][1]["key_sha256"]==role["roles"]["b"]["actor_sha256"])
    need(fixture["reads"]==[{"count":0}]*5 and fixture["guard"] is not None and not fixture["guard"]["guard_blocked"])
    checks=fixture["guard"]["checks"];need(len(checks)==5)
    for i,check in enumerate(checks):
        phase,r=("close",None) if i==0 else ("role",B.ROLES[i-1])
        scope={"binding":fixture["binding"],"phase":phase,"role":r,
               "actors":{r:role["roles"][r]["actor_sha256"] for r in B.ROLES},"sources":source_hashes()}
        prefix=copy.deepcopy(fixture);prefix["reads"]=prefix["reads"][:i+1]
        prefix["guard"]=None;prefix["planned_pre_context_stop_preserved"]=False
        need(check=={"phase":phase,"role":r,"scope_sha256":B.sha(scope),"confirmed":True,"reference":sha(encode(prefix))})
