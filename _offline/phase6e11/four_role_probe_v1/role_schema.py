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
    need(type(values) is dict and len(values)<=103)
    slots={r["slot"] for r in B.register()["rows"]}
    for name,value in values.items():
        if name in ("bootstrap-complete","bootstrap-close"):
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
        if name in ("bootstrap-reservation","bootstrap-complete","bootstrap-close"):
            check(row["binding"])
