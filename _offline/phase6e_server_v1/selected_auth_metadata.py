"""Narrow PG Auth metadata reader for an already admitted disposable stack.

No connection factory, bootstrap, execution entry, authority or receipt writer.
The caller supplies its metered fresh connection and exact synthetic registry.
Only counts/booleans and hashed bindings leave this reader. This does NOT prove
all Auth internal writes, transaction coverage, full SQL cost or full WAL.
"""
import hashlib
import json
import re
import uuid

from protocol import transaction

ROLES = frozenset(("a", "b", "trainer", "outsider"))

# Parameterized, bounded by one generated email, actor and session. No contents,
# logs, query text statistics or full-table fingerprint is read.
QUERY = """
select
 (select count(*)::int from auth.users where email=%s) email_users,
 (select count(*)::int from auth.users where id=%s::uuid) actor_users,
 exists(select 1 from auth.users where id=%s::uuid and email=%s) identity_matches,
 (select count(*)::int from auth.sessions where user_id=%s::uuid) actor_sessions,
 exists(select 1 from auth.sessions where id=%s::uuid and user_id=%s::uuid) session_matches,
 exists(select 1 from auth.sessions where id=%s::uuid and user_id=%s::uuid
   and coalesce(not_after,'infinity'::timestamptz)>now()) session_live
"""
FIELDS = frozenset(("email_users", "actor_users", "identity_matches",
                    "actor_sessions", "session_matches", "session_live"))


class MetadataBlocked(RuntimeError):
    pass


def need(condition, code):
    if not condition:
        raise MetadataBlocked(code)


def uid(value):
    try:
        return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError, TypeError, AttributeError):
        return False


def sha(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True,
        separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def binding(registry, role, actor=None, session=None):
    need(type(registry) is dict and set(registry) == ROLES, "registry_roles")
    values = list(registry.values())
    need(all(type(v) is str and re.fullmatch(r"fmz-[a-f0-9]{32}@example[.]invalid", v)
             for v in values) and len(set(values)) == 4, "registry_email")
    need(role in ROLES, "registry_role")
    need(actor is None or uid(actor), "actor_format")
    need(session is None or uid(session), "session_format")
    need(session is None or actor is not None, "session_without_actor")
    return {"role": role, "email": registry[role], "actor": actor, "session": session}


def validate(row):
    need(type(row) is dict and set(row) == FIELDS, "metadata_fields")
    for k in ("email_users", "actor_users", "actor_sessions"):
        need(type(row[k]) is int and row[k] >= 0, "metadata_count")
    for k in ("identity_matches", "session_matches", "session_live"):
        need(type(row[k]) is bool, "metadata_boolean")
    need(row["actor_users"] <= 1, "actor_primary_key")
    need(not row["identity_matches"] or row["actor_users"] == 1 and row["email_users"] >= 1,
         "metadata_inconsistent")
    need(not row["session_matches"] or row["actor_sessions"] >= 1, "metadata_inconsistent")
    need(not row["session_live"] or row["session_matches"], "metadata_inconsistent")
    return dict(row)


def read(connect, registry, role, *, actor=None, session=None,
         observer=None, lifecycle_observer=None):
    """Five explicit SQL commands on success; failed COMMIT adds ROLLBACK.

    connect and close lifecycle costs are separate, not free SQL. Callers must
    independently admit source/stack identity and reserve cleanup before entry.
    No retry. protocol.transaction retains a primary failure if close fails.
    """
    scoped = binding(registry, role, actor, session)
    need(callable(connect), "connection_provider")
    with transaction(connect, observer, "four_role_auth_metadata",
                     lifecycle_observer=lifecycle_observer) as db:
        db.execute("SET TRANSACTION READ ONLY")
        status = db.execute("SHOW transaction_read_only").fetchone()
        need(type(status) is dict and status == {"transaction_read_only": "on"},
             "read_only_unconfirmed")
        row = db.execute(QUERY, [scoped["email"], actor, actor, scoped["email"],
                                actor, session, actor, session, actor]).fetchone()
        value = validate(row)
    return {"binding_sha256": sha(scoped), "metadata": value,
            "sql_template_sha256": hashlib.sha256(QUERY.encode()).hexdigest(),
            "scope": "exact_registered_synthetic_identity",
            "full_internal_sql": None, "full_wal": False,
            "all_writes_proven": False}


def expected(value, state):
    """Check a named scoped state, never infer broader admission."""
    need(type(value) is dict and "metadata" in value, "metadata_result")
    row = validate(value["metadata"])
    need(state in ("absent", "created", "session_live", "logged_out", "deleted"), "expected_state")
    if state in ("absent", "deleted"):
        ok = row == dict(email_users=0, actor_users=0, identity_matches=False,
                        actor_sessions=0, session_matches=False, session_live=False)
    elif state in ("created", "logged_out"):
        ok = row == dict(email_users=1, actor_users=1, identity_matches=True,
                        actor_sessions=0, session_matches=False, session_live=False)
    else:
        ok = (row["email_users"] == row["actor_users"] == 1 and row["identity_matches"]
              and row["actor_sessions"] == 1 and row["session_matches"] and row["session_live"])
    need(ok, "auth_scoped_state_mismatch")
    return True
