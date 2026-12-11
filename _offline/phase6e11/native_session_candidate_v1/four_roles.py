"""Concrete four-role producer on the separately admitted owned disposable stack.

No product schema, browser, application request or hosted endpoint. The original
bootstrap is used directly, with original scoped SQL metadata retained before
validation. No credentials in checkpoints/exports. Never starts on import.
"""
import copy
import hashlib
import json
from pathlib import Path
import re
import secrets
import sys
import time
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "phase6e_server_v1"))
import selected_auth_bootstrap as B
import selected_auth_metadata as M
import account_transport as T
import cleanup_fixture as C
from plan import LIMITS, sha


def fail(ok, code):
    if not ok: raise B.BootstrapBlocked(code)


def request(m, method, path, payload, token):
    fail(m.auth_target is not None and not m.evidence_failed, "request_evidence")
    if m.role_slot is None:
        fail(m.http_calls == 0 and (method, path) == ("GET", "/health"), "request_slot")
        role = None; action = "health"; actor = None; email = None
    else:
        role, stage = m.role_slot.split(".")
        fail(role in B.ROLES, "request_role")
        action = {"create": "create", "login": "login", "verify": "user",
                  "revoke": "logout", "delete": "delete"}.get(stage)
        fail(action is not None, "request_stage")
        actor = path.rsplit("/", 1)[-1] if action == "delete" else None
        email = m.role_accounts[role]["email"]
        if action in ("create", "login"):
            fail(payload["email"] == email and payload["password"] == m.role_accounts[role]["password"],
                 "request_identity")
        fail(m.role_slot not in m.role_http_slots, "request_replay")
        if action in ("create", "delete"):
            fail(token == m.role_service, "request_service_binding")
        if action in ("user", "logout"):
            fail(m.role_tokens.get(role) == token, "request_token_binding")
    fail((method, path) == T.target(action, actor), "request_path")
    if action == "delete":
        fail(m.role_actors.get(role) == actor, "delete_owned_subject")
    fail(m.http_calls < LIMITS["auth_http"] and m.clock() < m.normal_end, "request_budget")
    if m.role_slot is not None: m.role_http_slots.add(m.role_slot)
    m.http_calls += 1
    event = dict(ordinal=len(m.events)+1, phase="auth_"+str(m.http_calls),
                 domain="auth_http", confirmed=False, outcome_unknown=True)
    m.events.append(event); m.last_phase = event["phase"]
    record = T.fresh(action); m.auth_requests.append(record)
    def persist():
        if record["http_status"] is not None: event["status"] = record["http_status"]
        m.checkpoint()
    deadline=m.normal_end-80 if m.role_slot is not None and m.role_slot.split(".")[1] in B.START else m.normal_end
    fail(m.clock()<deadline,"request_phase_deadline")
    value = T.request(m.auth_target, action, m.docker, record, persist,
                      deadline=deadline, payload=payload, token=token,
                      actor=actor, expected_email=email, clock=m.clock)
    if action == "create":
        fail(type(value) is dict and M.uid(value.get("id")) and value.get("email")==email
             and value["id"] not in m.role_actors.values(), "create_response_binding")
        m.role_actors[role] = value["id"]
    if action == "login":
        fail(type(value) is dict and type(value.get("access_token")) is str, "login_response_binding")
        claim=B.claims(value["access_token"],time.time())
        fail(claim["sub"]==m.role_actors.get(role), "login_subject_binding")
        m.role_tokens[role]=value["access_token"]
    event.update(confirmed=True, outcome_unknown=False, status=record["http_status"])
    m.checkpoint()
    return value


def sql_script(registry, role, actor, session):
    """Five explicit statements in ONE psql/backend session, always fresh.

    All values first pass the exact UUID/generated-address validator. No generic
    SQL interpolation, query input or ordinary account address is accepted.
    ON_ERROR_STOP prevents following statements on failure; connection exit
    rolls back an unfinished read-only transaction but is not a terminal PASS.
    """
    scope = M.binding(registry, role, actor, session)
    values = [scope["email"], actor, actor, scope["email"], actor,
              session, actor, session, actor]
    query = M.QUERY
    for value in values:
        query = query.replace("%s", "NULL" if value is None else "'" + value + "'", 1)
    fail("%s" not in query and ";" not in query, "metadata_template")
    return ("BEGIN;\nSET TRANSACTION READ ONLY;\nSHOW transaction_read_only\n"
            "\\gset\n\\if :transaction_read_only\n\\echo on\n"
            "SELECT row_to_json(m) FROM (" + query + ") m;\n"
            "\\else\n\\quit 3\n\\endif\nROLLBACK;\n"), scope


def perform(m, pg, service):
    accounts = {r: {"email": "fmz-"+uuid.uuid4().hex+"@example.invalid",
                    "password": secrets.token_hex(24)} for r in B.ROLES}
    m.role_accounts = accounts
    m.role_actors = {}
    m.role_tokens = {}; m.role_http_slots = set(); m.role_service = service
    plan = B.register()
    rows = {r["slot"]: r for r in plan["rows"]}
    used = set()
    binding = {"run_id": str(uuid.uuid5(uuid.NAMESPACE_URL, "fmz-four-role:"+m.binding["run_id"])),
               "source_commit": m.binding["source_commit"],
               "source_sha256": m.binding["manifest_sha256"]}

    class Meter:
        def before(self, slot, domain):
            fail(slot in rows and slot not in used and rows[slot]["domain"] == domain, "slot_binding")
            fail(m.clock() < m.normal_end, "slot_deadline")
            if rows[slot]["phase"] == "bootstrap":
                fail(m.clock() < m.normal_end - 80, "auth_cleanup_time_reserved")
            # Upper bounds include all remaining metadata and owned HTTP
            # inspections. Physical destruction has a separate 24-command bank.
            fail(m.work_calls < LIMITS["docker_work_calls"], "slot_budget")
            used.add(slot); m.role_slot = slot

    def save(name, value):
        fail(name not in m.role_records, "record_rewrite")
        m.role_records[name] = copy.deepcopy(value)
        m.checkpoint()

    def evidence(stage, *, registry, role, actor, session):
        script, scope = sql_script(registry, role, actor, session)
        raw = m.sql(pg, "role_metadata", script)
        lines = raw.decode("utf-8").splitlines()
        fail(len(lines) == 2 and lines[0] == "on", "metadata_readonly_or_output")
        row = M.validate(json.loads(lines[1], object_pairs_hook=T.unique))
        value = {"binding_sha256": M.sha(scope), "metadata": row,
                 "sql_template_sha256": hashlib.sha256(M.QUERY.encode()).hexdigest(),
                 "scope": "exact_registered_synthetic_identity", "full_internal_sql": None,
                 "full_wal": False, "all_writes_proven": False}
        save(role+"."+stage+"-metadata", value)
        return value

    def authorize(actual, register):
        fail(actual == binding and register == plan, "producer_binding")
        fail(m.clock() < m.normal_end-80, "auth_cleanup_time_reserved")
        fail(m.work_calls + 68 <= LIMITS["docker_work_calls"], "auth_cleanup_commands_reserved")
        fail(m.http_calls == 1 and m.sql_calls == 3, "producer_start_state")
        return True

    fixture = C.Fixture(m, pg, binding)
    bootstrap = C.GuardedBootstrap(binding,cleanup_guard=fixture.provide,verify_guard=fixture.verify,guard_sources=C.source_hashes(), transport=lambda method,path,token=None,data=None:
                            m.http(method,path,data,token), evidence=evidence,
                            meter=Meter(), save=save, authorize=authorize,
                            service_token=service, accounts=accounts)
    planned = C.PlannedConsumerStop('planned_pre_context_stop')
    preserved = False
    try:
        try:
            with bootstrap.managed():
                m.role_slot = None  # fixture/guard SQL is not an Auth-start slot
                fixture.initialize(m.role_actors['b'])
                from native_session import perform
                perform(m,pg,m.role_actors['b'],B.claims(m.role_tokens['b'],time.time())['session_id'])
                raise planned
        except C.PlannedConsumerStop as error:
            fail(error is planned, 'guard_primary_changed')
            preserved = True
        fixture.finish(bootstrap,preserved)
        m.account_action = True
    finally:
        fixture.report['guard'] = bootstrap.guard_diagnostics()
        m.role_result = bootstrap.diagnostics()
        m.role_slot = None
        m.role_service = None; m.role_tokens.clear()
        # Clear caller copies as well as producer private credentials.
        for value in accounts.values(): value["password"] = None
    result = m.role_result
    fail(result["bootstrap_complete"] and result["closed"] and result["errors"] == [{"phase":"consumer","category":"external_error"}], "four_roles_incomplete")
    fail(all(v["logout_sessions_absent"] and v["after_delete_absent"]
             for v in result["roles"].values()), "four_roles_cleanup_unproven")
    # Independent final exact-address aggregate, no global Auth count/scan.
    emails = [accounts[r]["email"] for r in B.ROLES]
    fail(all(re.fullmatch(r"fmz-[a-f0-9]{32}@example[.]invalid", e) for e in emails),
         "final_registry")
    literal = ",".join("'"+e+"'" for e in emails)
    fail(set(m.role_actors)==set(B.ROLES) and all(M.uid(a) for a in m.role_actors.values()),
         "final_actors")
    actors = ",".join("'"+a+"'::uuid" for a in m.role_actors.values())
    raw = m.sql(pg, "account_absence",
        "SELECT json_build_object('users',(SELECT count(*) FROM auth.users WHERE email IN ("+
        literal+") OR id IN ("+actors+")),'sessions',(SELECT count(*) FROM auth.sessions WHERE user_id IN ("+
        actors+")));")
    value = json.loads(raw, object_pairs_hook=T.unique)
    fail(type(value) is dict and set(value) == {"users","sessions"} and
         all(type(x) is int and x == 0 for x in value.values()), "final_absence")
    m.account_absent = True; m.absence_original = value
