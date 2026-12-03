"""Synthetic protocol tests; no PG/Auth/hosted execution or PASS receipt."""
import copy
import hashlib
from pathlib import Path
import unittest

import selected_auth_metadata as M
from protocol import secondary_failures

REG = {role: "fmz-" + str(i) * 32 + "@example.invalid"
       for i, role in enumerate(("a", "b", "trainer", "outsider"), 1)}
ACTOR = "10000000-0000-4000-8000-000000000001"
SESSION = "20000000-0000-4000-8000-000000000001"
LIVE = dict(email_users=1, actor_users=1, identity_matches=True,
            actor_sessions=1, session_matches=True, session_live=True)
ABSENT = dict(email_users=0, actor_users=0, identity_matches=False,
              actor_sessions=0, session_matches=False, session_live=False)


class Cursor:
    def __init__(self, value): self.value = value
    def fetchone(self): return copy.deepcopy(self.value)


class Connection:
    def __init__(self):
        self.calls = []; self.row = LIVE; self.mode = {"transaction_read_only": "on"}
        self.fail = {}; self.closed = False; self.close_error = None
    def execute(self, query, parameters=None):
        self.calls.append((query, parameters))
        if query in self.fail: raise self.fail[query]
        return Cursor(self.mode if query.startswith("SHOW") else self.row)
    def close(self):
        self.closed = True
        if self.close_error: raise self.close_error


class Tests(unittest.TestCase):
    def test_exact_five_commands_and_parameterized_metadata(self):
        c = Connection(); events = []; life = []
        value = M.read(lambda: c, REG, "a", actor=ACTOR, session=SESSION,
                       observer=events.append, lifecycle_observer=life.append)
        self.assertEqual([x[0] for x in c.calls], ["BEGIN", "SET TRANSACTION READ ONLY",
                         "SHOW transaction_read_only", M.QUERY, "COMMIT"])
        self.assertEqual(c.calls[3][1], [REG["a"], ACTOR, ACTOR, REG["a"], ACTOR,
                                       SESSION, ACTOR, SESSION, ACTOR])
        self.assertEqual(len(events), 10)
        self.assertEqual([e["event"] for e in life], ["connect", "connect", "close", "close"])
        self.assertTrue(c.closed); self.assertTrue(M.expected(value, "session_live"))
        for secret in (REG["a"], ACTOR, SESSION):
            self.assertNotIn(secret, repr(value)); self.assertNotIn(secret, repr(events))
        self.assertIsNone(value["full_internal_sql"])
        self.assertFalse(value["all_writes_proven"]); self.assertFalse(value["full_wal"])

    def test_read_only_failure_prevents_metadata_query(self):
        for mode in ({"transaction_read_only": "off"}, {"transaction_read_only": True}, None, ("on",)):
            c = Connection(); c.mode = mode
            with self.assertRaisesRegex(M.MetadataBlocked, "^read_only_unconfirmed$"):
                M.read(lambda: c, REG, "a", actor=ACTOR)
            self.assertNotIn(M.QUERY, [x[0] for x in c.calls])
            self.assertEqual(c.calls[-1][0], "ROLLBACK"); self.assertTrue(c.closed)

    def test_primary_query_failure_survives_rollback_and_close(self):
        c = Connection(); primary = TimeoutError("SYNTHETIC_DO_NOT_EXPORT")
        c.fail = {M.QUERY: primary, "ROLLBACK": OSError("secondary")}
        c.close_error = OSError("close")
        with self.assertRaises(TimeoutError) as found: M.read(lambda: c, REG, "a", actor=ACTOR)
        self.assertIs(found.exception, primary)
        self.assertEqual([x["phase"] for x in secondary_failures(primary)], ["rollback", "connection_close"])
        self.assertTrue(c.closed)

    def test_commit_unknown_is_not_success_and_is_not_retried(self):
        c = Connection(); error = ConnectionError("unknown commit")
        c.fail["COMMIT"] = error
        with self.assertRaises(ConnectionError) as found: M.read(lambda: c, REG, "a", actor=ACTOR)
        self.assertIs(found.exception, error)
        self.assertEqual([x[0] for x in c.calls][-2:], ["COMMIT", "ROLLBACK"])
        self.assertEqual(sum(q == M.QUERY for q, _ in c.calls), 1)

    def test_invalid_identity_never_connects(self):
        def forbidden(): self.fail("connection must not open")
        for role, actor, session in (("owner", ACTOR, None), ("a", "not-uuid", None),
                                      ("a", None, SESSION), ("b", ACTOR, "bad")):
            with self.assertRaises(M.MetadataBlocked):
                M.read(forbidden, REG, role, actor=actor, session=session)
        for bad in ({}, {**REG, "owner": REG["a"]}, {**REG, "b": REG["a"]},
                    {**REG, "b": "ordinary@example.com"}):
            with self.assertRaises(M.MetadataBlocked): M.read(forbidden, bad, "a")

    def test_unknown_create_read_has_no_actor_adoption(self):
        c = Connection(); c.row = {**ABSENT, "email_users": 1}
        value = M.read(lambda: c, REG, "a")
        self.assertEqual(value["metadata"]["email_users"], 1)
        self.assertEqual(c.calls[3][1], [REG["a"], None, None, REG["a"], None,
                                       None, None, None, None])
        with self.assertRaises(M.MetadataBlocked): M.expected(value, "absent")
        self.assertNotIn("id", value["metadata"])

    def test_absence_logout_and_delete_require_full_scoped_counts(self):
        for state, row in (("absent", ABSENT), ("deleted", ABSENT),
                           ("created", {**ABSENT, "email_users": 1, "actor_users": 1, "identity_matches": True}),
                           ("logged_out", {**ABSENT, "email_users": 1, "actor_users": 1, "identity_matches": True}),
                           ("session_live", LIVE)):
            self.assertTrue(M.expected({"metadata": row}, state))
            for key in ("email_users", "actor_sessions"):
                with self.assertRaises(M.MetadataBlocked):
                    M.expected({"metadata": {**row, key: row[key] + 1}}, state)
        with self.assertRaises(M.MetadataBlocked):
            M.expected({"metadata": {**LIVE, "session_live": False}}, "session_live")

    def test_wrong_types_extra_fields_and_inconsistent_rows_fail(self):
        for row in ({**LIVE, "actor_users": True}, {**LIVE, "session_live": 1},
                    {**LIVE, "actor_sessions": -1}, {**LIVE, "actor_users": 2},
                    {**LIVE, "session_matches": False}, {**LIVE, "actor_users": 0},
                    {**LIVE, "actor_sessions": 0}, {**LIVE, "email": "SYNTHETIC"}):
            c = Connection(); c.row = row
            with self.assertRaises(M.MetadataBlocked): M.read(lambda: c, REG, "a", actor=ACTOR)
            self.assertEqual(c.calls[-1][0], "ROLLBACK")

    def test_observer_failure_before_select_does_not_dispatch_select(self):
        c = Connection()
        def observer(e):
            if e["phase"] == "started" and e["ordinal"] == 4: raise OSError("sink")
        with self.assertRaises(OSError):
            M.read(lambda: c, REG, "a", actor=ACTOR, observer=observer)
        self.assertNotIn(M.QUERY, [x[0] for x in c.calls])
        self.assertEqual(c.calls[-1][0], "ROLLBACK"); self.assertTrue(c.closed)

    def test_real_runner_manifest_includes_adapter_producer_and_dynamic_readers(self):
        import selected_integration_runner as R
        import selected_security_witness as W
        root=Path(__file__).resolve().parents[2]
        manifest=R.source_manifest(root)
        paths=["_offline/phase6e_server_v1/"+n for n in
               ("selected_auth_bootstrap.py","selected_auth_metadata.py",
                "selected_context_adapter.py","selected_security_witness.py")]
        paths+=list(W.MODULES.values())
        for path in paths:
            self.assertEqual(manifest[path],hashlib.sha256((root/path).read_bytes()).hexdigest())
        self.assertEqual(len(R.steps()),205)

    def test_legacy_three_five_role_factory_preserved(self):
        raw=Path(__file__).with_name("ci_auth.py").read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),
                         "11fe223404f4a0e1da8388b29ee2cbd71e719f23cacc4bf91ae262173f75588f")


if __name__ == "__main__": unittest.main()
