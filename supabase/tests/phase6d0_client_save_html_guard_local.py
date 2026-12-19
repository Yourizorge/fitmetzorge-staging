"""Lokale test voor de opslagfunctie van een client (beveiligingsscan F1-F3).

Draait op een eigen wegwerp-database op de lokale PostgreSQL van deze machine,
met kleine nep-tabellen in plaats van Supabase. Gebruik:

    py -3.13 supabase/tests/phase6d0_client_save_html_guard_local.py <migratiebestand>

De functie fmz_phase6d0_save_own_workspace wordt uit het opgegeven
migratiebestand gehaald. Exit 0 = alle controles geslaagd.
"""
import json, pathlib, re, sys, uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "_offline" / "phase6e_server_v1"))
import durable_local as dl  # noqa: E402

DB = "fmz_staging_lokaal_test_xss_guard"
TRAINER = str(uuid.uuid4())
CLIENT_USER = str(uuid.uuid4())

STUBS = """
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable
 as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create table public.profiles(id uuid primary key, role text, trainer_id uuid, client_id text);
create table public.coach_workspaces(trainer_id uuid primary key, state jsonb, updated_at timestamptz);
"""


def function_sql(path):
    text = pathlib.Path(path).read_text(encoding="utf-8")
    m = re.search(r"create or replace function public\.fmz_phase6d0_save_own_workspace.*?end \$fn\$;", text, re.S)
    if not m:
        sys.exit("functie niet gevonden in " + str(path))
    return m.group(0)


def main(path):
    env = dl.read_env()
    dl.ensure_database(env, DB, recreate=True)
    failures = []
    try:
        with dl.admin_connect(dl.dsn_for(env, DB)) as db:
            db.execute(STUBS)
            db.execute(function_sql(path))
            slot = {"id": "c1", "email": "lid@example.invalid", "name": "Sam", "goal": "fit", "foodLog": []}
            legacy = dict(slot, note="oud <b>vet</b>")  # bestaande gegevens met < >
            db.execute("insert into public.profiles values (%s,'client',%s,'c1')", [CLIENT_USER, TRAINER])
            db.execute("insert into public.coach_workspaces values (%s,%s,now())",
                       [TRAINER, json.dumps({"clients": [legacy]})])
            db.execute("select set_config('test.uid', %s, false)", [CLIENT_USER])

            def revision():
                return db.execute("select encode(sha256(convert_to((c-'password')::text,'UTF8')),'hex') as r "
                                  "from public.coach_workspaces, jsonb_array_elements(state->'clients') c").fetchone()["r"]

            def save(payload):
                try:
                    raw = payload if isinstance(payload, str) else json.dumps(payload)
                    db.execute("select public.fmz_phase6d0_save_own_workspace(%s::jsonb,%s)", [raw, revision()])
                    return "ok"
                except Exception as e:  # noqa: BLE001
                    return getattr(getattr(e, "diag", None), "message_primary", None) or str(e)

            def check(name, got, want):
                print(("OK   " if got == want else "FOUT ") + f"{name}: {got}")
                if got != want:
                    failures.append(name)

            evil = '<img src=x onerror="alert(1)">'
            check("normale wijziging", save(dict(legacy, name="Sam de Vries")), "ok")
            check("HTML in naam", save(dict(legacy, name=evil)), "own_client_payload_markup_rejected")
            check("HTML in doel", save(dict(legacy, goal=evil)), "own_client_payload_markup_rejected")
            check("HTML in eetdagboek", save(dict(legacy, foodLog=[{"name": evil, "note": "x"}])), "own_client_payload_markup_rejected")
            check("HTML als \\u003c-code in de JSON", save(json.dumps(dict(legacy, name="<img>"), ensure_ascii=True).replace("<", "\\u003c").replace(">", "\\u003e")), "own_client_payload_markup_rejected")
            check("oude gegevens met < blokkeren opslaan niet", save(dict(legacy, goal="sterker")), "ok")
            stored = db.execute("select state->'clients'->0->>'name' as n from public.coach_workspaces").fetchone()["n"]
            check("opgeslagen naam bevat geen HTML", "<" in stored, False)
    finally:
        with dl.admin_connect(dl.dsn_for(env, "postgres")) as db:
            db.execute("drop database if exists " + DB + " with (force)")
    print("geslaagd" if not failures else f"{len(failures)} mislukt")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
