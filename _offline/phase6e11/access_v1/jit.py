"""Explicit owner-only PAT/JIT probe, separate from managed CLI password login."""
import ctypes as C
import datetime
import hashlib
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from inventory import NoRedirect, PROJECT, ROOT, sb
from temporary import BIN, CA_SHA, LocalDB, Stop
from ops import write

OWNER_HASH = "28ab32f59133eac400aa5c6ab2e117271f8eb63627b9de3f8fd3833b1fbfe168"
API = "https://api.supabase.com"
APP_NAME = "fmz6e11_owner_jit_readonly_v1"


def owner_id(token):
    value = api(token, "/v1/profile")
    user = value.get("gotrue_id", "")
    if hashlib.sha256(user.encode()).hexdigest() != OWNER_HASH:
        raise Stop("owner_identity_mismatch")
    return user


def api(token, path, method="GET", body=None):
    root = "/v1/projects/" + PROJECT
    allowed = {"/v1/profile", root, root + "/jit-access",
               root + "/ssl-enforcement", root + "/database/jit",
               root + "/database/jit/list"}
    if path not in allowed or method not in ("GET", "PUT"):
        raise Stop("api_boundary")
    if method == "PUT" and path not in (root + "/jit-access", root + "/database/jit"):
        raise Stop("mutation_boundary")
    req = urllib.request.Request(API + path, method=method,
        data=None if body is None else json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + token,
                 "Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=25) as response:
            return json.loads(response.read(100000))
    except urllib.error.HTTPError as error:
        raise Stop("management_http_" + str(error.code)) from None
    except Exception:
        raise Stop("management_transport") from None


def parameters(connect, token, ca):
    expected = {"project": PROJECT, "host": "aws-0-eu-west-2.pooler.supabase.com",
                "port": 5432, "database": "postgres", "user": "postgres." + PROJECT,
                "mode": "session", "source": "staging_dashboard_connect"}
    if connect != expected:
        raise Stop("dashboard_connect_binding")
    if not isinstance(token, str) or not re.fullmatch(r"sbp_[A-Za-z0-9_-]+", token):
        raise Stop("pat_shape")
    if hashlib.sha256(ca.read_bytes()).hexdigest() != CA_SHA:
        raise Stop("ca_changed")
    if any(key.startswith("PG") for key in os.environ):
        raise Stop("implicit_pg_environment")
    return {"host": connect["host"], "port": str(connect["port"]),
            "dbname": connect["database"], "user": connect["user"],
            "password": token, "sslmode": "verify-full", "sslrootcert": str(ca.resolve()),
            "connect_timeout": "5", "application_name": APP_NAME,
            "options": "-c jit=true -c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000"}


class JitReadOnly(LocalDB):
    def __init__(self, connect, token, ca):
        params = parameters(connect, token, ca)
        self.dll_directory = os.add_dll_directory(str(BIN)) if os.name == "nt" else None
        self.lib = C.CDLL(str(BIN / ("libpq.dll" if os.name == "nt" else "libpq.so")))
        signatures = {
            "PQconnectdbParams": (C.c_void_p, [C.POINTER(C.c_char_p), C.POINTER(C.c_char_p), C.c_int]),
            "PQstatus": (C.c_int, [C.c_void_p]), "PQsslInUse": (C.c_int, [C.c_void_p]),
            "PQfinish": (None, [C.c_void_p]), "PQsendQuery": (C.c_int, [C.c_void_p, C.c_char_p]),
            "PQsetSingleRowMode": (C.c_int, [C.c_void_p]), "PQconsumeInput": (C.c_int, [C.c_void_p]),
            "PQisBusy": (C.c_int, [C.c_void_p]), "PQgetResult": (C.c_void_p, [C.c_void_p]),
            "PQresultStatus": (C.c_int, [C.c_void_p]), "PQntuples": (C.c_int, [C.c_void_p]),
            "PQnfields": (C.c_int, [C.c_void_p]), "PQgetisnull": (C.c_int, [C.c_void_p, C.c_int, C.c_int]),
            "PQgetvalue": (C.c_char_p, [C.c_void_p, C.c_int, C.c_int]), "PQcmdTuples": (C.c_char_p, [C.c_void_p]),
            "PQclear": (None, [C.c_void_p]), "PQresultErrorField": (C.c_char_p, [C.c_void_p, C.c_int])}
        for name, (result, args) in signatures.items():
            fn = getattr(self.lib, name)
            fn.restype, fn.argtypes = result, args
        arr = C.c_char_p * (len(params) + 1)
        self.conn = self.lib.PQconnectdbParams(arr(*[k.encode() for k in params], None),
            arr(*[v.encode() for v in params.values()], None), 0)
        if not self.conn or self.lib.PQstatus(self.conn) != 0 or self.lib.PQsslInUse(self.conn) != 1:
            self.close()
            raise Stop("jit_verified_connection_failed")
        self.ledger = None
        self.queries = 0
        self.bytes_received = 0
        self.terminal_count = None


def reserve_attempt(folder):
    for attempt in (1, 2):
        marker = folder / ("jit-attempt-" + str(attempt) + "-started.json")
        try:
            write(marker, {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                           "attempt": attempt, "automatic_retry": False})
            return attempt
        except FileExistsError:
            continue
    raise Stop("two_attempt_limit")


META_SQL = """/* fmz6e11_owner_jit_metadata_v1 */
select jsonb_build_object('database', current_database(), 'role', current_user,
'pg_version', current_setting('server_version_num'),
'instance_sha256', encode(sha256(system_identifier::text::bytea),'hex'),
'read_only', current_setting('transaction_read_only'),
'migrations', (select jsonb_agg(jsonb_build_object('version',version,'name',name)
order by version) from supabase_migrations.schema_migrations))::text
from pg_control_system()"""


def probe(folder, ca):
    token = sb.credential()
    owner_id(token)
    root = "/v1/projects/" + PROJECT
    if api(token, root + "/jit-access").get("state") != "enabled":
        raise Stop("jit_not_enabled")
    mapping = api(token, root + "/database/jit")
    if mapping.get("user_id") != owner_id(token):
        raise Stop("mapping_identity")
    roles = mapping.get("user_roles", [])
    now_ms = int(datetime.datetime.now(datetime.timezone.utc).timestamp() * 1000)
    if len(roles) != 1 or roles[0].get("role") != "postgres":
        raise Stop("mapping_role")
    if not now_ms < roles[0].get("expires_at", 0) <= now_ms + 900000:
        raise Stop("mapping_expiry")
    connect = json.loads((folder / "connect.json").read_text())
    parameters(connect, token, ca)
    attempt = reserve_attempt(folder)
    result = {"project": PROJECT, "attempt": attempt, "status": "NO_GO",
              "at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
              "phase": "jit_tls_connect", "jit": True, "application_writes": 0}
    db = None
    try:
        db = JitReadOnly(connect, token, ca)
        result["phase"] = "readonly_metadata"
        db.query("begin read only", timeout=8)
        rows = db.query(META_SQL, timeout=8)
        if len(rows) != 1 or db.terminal_count != 1:
            raise Stop("metadata_terminal")
        meta = json.loads(rows[0][0])
        result["metadata"] = meta
        if meta["database"] != "postgres" or meta["role"] != "postgres" or meta["read_only"] != "on":
            raise Stop("metadata_mismatch")
        if meta["instance_sha256"] != "d165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15":
            raise Stop("instance_binding")
        db.query("rollback", timeout=8)
        result.update(status="READ_ONLY_JIT_PASS", sslmode="verify-full",
                      ca_and_hostname_verified=True, query_count=db.queries,
                      bytes_received=db.bytes_received)
    except Exception as error:
        result.update(error_type=type(error).__name__,
            reason=str(error) if isinstance(error, Stop) and re.fullmatch(r"[a-zA-Z0-9_]+", str(error)) else "sanitized")
    finally:
        if db:
            db.close()
        del token
        write(folder / ("jit-attempt-" + str(attempt) + "-result.json"), result)
    print(json.dumps(result))
    return result["status"] == "READ_ONLY_JIT_PASS"


if __name__ == "__main__":
    try:
        folder = pathlib.Path(sys.argv[1]).resolve()
        if folder.parent != (ROOT / "supabase/.temp").resolve() or not folder.name.startswith("phase6e11-jit-"):
            raise Stop("evidence_scope")
        sys.exit(0 if probe(folder, pathlib.Path(sys.argv[2])) else 2)
    except Exception as error:
        print(json.dumps({"status": "NO_GO", "error_type": type(error).__name__,
            "reason": str(error) if isinstance(error, Stop) and re.fullmatch(r"[a-zA-Z0-9_]+", str(error)) else "sanitized"}))
        sys.exit(2)
