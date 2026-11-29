"""One bounded read-only CLI JIT check; credentials stay in child memory."""
import datetime
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.parse
import jit


def connection_url(connect, ca):
    jit.parameters(connect, "sbp_synthetic_validation_only", ca)
    query = urllib.parse.urlencode({"sslmode": "verify-full", "sslrootcert": str(ca.resolve()),
        "connect_timeout": "5", "options": "-c jit=true -c default_transaction_read_only=on -c statement_timeout=5000 -c lock_timeout=1000",
        "application_name": "fmz6e11_jit_cli_dryrun_v1"})
    return "postgresql://" + connect["user"] + "@" + connect["host"] + ":5432/postgres?" + query


def run(folder, ca, cli):
    connect = json.loads((folder / "connect.json").read_text())
    url = connection_url(connect, ca)
    token = jit.sb.credential()
    owner = jit.owner_id(token)
    root = "/v1/projects/" + jit.PROJECT
    mapping = jit.api(token, root + "/database/jit")
    roles = mapping.get("user_roles", [])
    now = datetime.datetime.now(datetime.timezone.utc)
    if (jit.api(token, root + "/jit-access").get("state") != "enabled" or
        mapping.get("user_id") != owner or len(roles) != 1 or roles[0].get("role") != "postgres" or
        roles[0].get("expires_at", 0) < int(now.timestamp()*1000) + 60000):
        raise jit.Stop("cli_lease_gate")
    attempt = jit.reserve_attempt(folder)
    result = {"status": "NO_GO", "attempt": attempt, "at": now.isoformat(),
        "phase": "cli_readonly_dryrun", "automatic_retry": False, "application_writes": 0,
        "sslmode": "verify-full", "jit": True, "credential_transport": "child_environment_only"}
    env = {k:v for k,v in os.environ.items() if not k.startswith("PG")}
    env.update(PGPASSWORD=token, DO_NOT_TRACK="1")
    try:
        proc = subprocess.run([str(cli), "db", "push", "--db-url", url, "--dry-run", "--skip-vault",
            "--output-format", "json"], cwd=jit.ROOT, env=env, stdin=subprocess.DEVNULL,
            capture_output=True, timeout=30)
        raw = (proc.stdout + proc.stderr).decode("utf-8", "replace")
        result["exit_code"] = proc.returncode
        if token in raw or re.search(r"sbp_[A-Za-z0-9_-]+", raw):
            raise jit.Stop("cli_output_secret_detected_not_saved")
        result["output_sha256"] = hashlib.sha256(raw.encode()).hexdigest()
        result["migration_files"] = sorted(set(re.findall(r"\b[0-9]{14}_[a-z0-9_]+\.sql\b", raw)))
        result["sqlstates"] = sorted(set(re.findall(r"SQLSTATE[ :=]+([0-9A-Z]{5})",raw)))
        result["config_missing"] = "config.toml" in raw and ("not found" in raw or "cannot" in raw.lower())
        expected = ["20260924155822_phase6e11_rpc_bridge.sql"]
        if proc.returncode == 0 and result["migration_files"] == expected:
            result["status"] = "READ_ONLY_CLI_JIT_PASS_ONLY_41_PENDING"
    except Exception as error:
        result["error_type"] = type(error).__name__
        result["reason"] = str(error) if isinstance(error,jit.Stop) else "sanitized"
    finally:
        env.pop("PGPASSWORD", None)
        del token
        jit.write(folder / ("jit-attempt-" + str(attempt) + "-result.json"), result)
    print(json.dumps(result))
    return result["status"] == "READ_ONLY_CLI_JIT_PASS_ONLY_41_PENDING"


if __name__ == "__main__":
    try:
        folder = pathlib.Path(sys.argv[1]).resolve()
        if folder.parent != (jit.ROOT / "supabase/.temp").resolve() or not folder.name.startswith("phase6e11-jit-"):
            raise jit.Stop("evidence_scope")
        sys.exit(0 if run(folder, pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])) else 2)
    except Exception as error:
        print(json.dumps({"status":"NO_GO", "error_type":type(error).__name__,
            "reason":str(error) if isinstance(error,jit.Stop) else "sanitized"}))
        sys.exit(2)
