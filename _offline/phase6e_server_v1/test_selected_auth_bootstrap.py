"""Pure synthetic producer/transport/PG doubles; never real Auth/session proof."""
import base64
import copy
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import types
import unittest
import uuid
from unittest.mock import patch

import selected_auth_bootstrap as B
import selected_auth_metadata as M
from protocol import secondary_failures

NOW = 2000000000
BINDING = {'run_id': '77000000-0000-4000-8000-000000000001',
           'source_commit': 'b' * 40, 'source_sha256': 'c' * 64}


def uid(seed): return str(uuid.uuid5(uuid.UUID(BINDING['run_id']), seed))


def token(actor, session, exp=NOW + 1000):
    enc = lambda v: base64.urlsafe_b64encode(json.dumps(v).encode()).decode().rstrip('=')
    return enc({'alg': 'HS256'}) + '.' + enc({'sub': actor, 'session_id': session,
        'role': 'authenticated', 'exp': exp}) + '.c3ludGhldGlj'


def payload(value):
    return json.loads(base64.urlsafe_b64decode(value.split('.')[1] + '==='))


class World:
    """Synthetic state machine, explicitly NOT GoTrue/PG semantics evidence."""
    def __init__(self):
        self.accounts = {r: {'email': 'fmz-' + uuid.uuid5(uuid.UUID(BINDING['run_id']), r).hex +
                            '@example.invalid', 'password': 'SYNTHETIC_SECRET_' + r} for r in B.ROLES}
        self.registry = {r: a['email'] for r, a in self.accounts.items()}
        self.users = {}; self.sessions = {}; self.calls = []; self.reads = []; self.charges = []
        self.receipts = {}; self.fail = {}; self.after_fail = {}; self.write_fail = None
        self.duplicate_actor = False; self.duplicate_session = False; self.expired = False
        self.wrong_user = False; self.keep_sessions = False; self.forge_owner = False
        self.bad_binding = False; self.commit_unknown = False; self.sql = []; self.closed = 0
        self.authz = []

    def authorize(self, binding, plan):
        self.authz.append((copy.deepcopy(binding), copy.deepcopy(plan)))
        return True

    def before(self, slot, domain):
        self.charges.append((slot, domain))
        if ('meter', slot) in self.fail: raise self.fail[('meter', slot)]

    def save(self, name, value):
        if self.write_fail == name: raise OSError('SYNTHETIC_SECRET_WRITE')
        if name in self.receipts: raise AssertionError('EXCLUSIVE_RECEIPT')
        self.receipts[name] = copy.deepcopy(value)

    def transport(self, method, path, *, token=None, data=None):
        if path == '/admin/users':
            stage = 'create'; role = next(r for r, email in self.registry.items() if email == data['email'])
        elif path.startswith('/token'):
            stage = 'login'; role = next(r for r, email in self.registry.items() if email == data['email'])
        elif path == '/user' or path.startswith('/logout'):
            stage = 'verify' if path == '/user' else 'revoke'
            actor = payload(token)['sub']; role = next(r for r in B.ROLES if uid(r) == actor)
        else:
            stage = 'delete'; actor = path.rsplit('/', 1)[1]
            role = next(r for r in B.ROLES if uid(r) == actor)
        slot = role + '.' + stage; self.calls.append((slot, method, path))
        if slot in self.fail: raise self.fail[slot]
        if stage == 'create':
            actor = uid(role); self.users[actor] = data['email']
            value = {'id': uid('a') if self.duplicate_actor and role == 'b' else actor, 'email': data['email']}
        elif stage == 'login':
            actor = uid(role)
            session = uid('session-a' if self.duplicate_session else 'session-' + role)
            self.sessions[session] = actor
            value = {'access_token': globals()['token'](actor, session, NOW if self.expired else NOW + 1000)}
        elif stage == 'verify':
            value = {'id': uid('wrong') if self.wrong_user else actor}
        elif stage == 'revoke':
            if not self.keep_sessions: self.sessions = {s: a for s, a in self.sessions.items() if a != actor}
            value = {}
        else:
            self.users.pop(actor, None)
            self.sessions = {s: a for s, a in self.sessions.items() if a != actor}
            value = {}
        if slot in self.after_fail: raise self.after_fail[slot]
        return value

    def evidence(self, stage, *, registry, role, actor=None, session=None):
        slot = role + '.' + stage; self.reads.append(slot)
        if slot in self.fail: raise self.fail[slot]
        row = dict(email_users=sum(email == registry[role] for email in self.users.values()),
            actor_users=int(actor in self.users),
            identity_matches=actor in self.users and self.users[actor] == registry[role],
            actor_sessions=sum(a == actor for a in self.sessions.values()),
            session_matches=session in self.sessions and self.sessions[session] == actor,
            session_live=session in self.sessions and self.sessions[session] == actor)
        if self.forge_owner and stage == 'before_cleanup': row['identity_matches'] = False
        world = self
        class Connection:
            def execute(self, query, parameters=None):
                world.sql.append(query)
                if query == 'COMMIT' and world.commit_unknown: raise OSError('SYNTHETIC_UNKNOWN_COMMIT')
                return types.SimpleNamespace(fetchone=lambda:
                    {'transaction_read_only': 'on'} if query.startswith('SHOW') else copy.deepcopy(row))
            def close(self): world.closed += 1
        result = M.read(Connection, registry, role, actor=actor, session=session)
        if self.bad_binding: result['binding_sha256'] = '0' * 64
        return result

    def producer(self, **kw):
        args = dict(transport=self.transport, evidence=self.evidence, meter=self, save=self.save,
                    authorize=self.authorize, service_token='SYNTHETIC_SERVICE_SECRET',
                    accounts=self.accounts, clock=lambda: NOW)
        args.update(kw)
        return B.Bootstrap(BINDING, **args)


class BootstrapTests(unittest.TestCase):
    def setUp(self): self.w = World()

    def test_normal_four_roles_actual_metadata_reader_and_exact_register(self):
        p = self.w.producer()
        with p.managed():
            self.assertTrue(p.diagnostics()['bootstrap_complete'])
            self.assertEqual(len(self.w.calls), 12); self.assertEqual(len(self.w.sql), 40)
        self.assertEqual(len(self.w.calls), 20); self.assertEqual(len(self.w.sql), 100)
        self.assertEqual(self.w.closed, 20)
        self.assertEqual(len(self.w.charges), 40)
        self.assertEqual(set(slot for slot, domain in self.w.charges),
                         {row['slot'] for row in B.register()['rows']})
        self.assertEqual(self.w.users, {}); self.assertEqual(self.w.sessions, {})
        d = p.diagnostics()
        self.assertEqual(set(d['roles']), set(B.ROLES))
        self.assertTrue(all(v['after_delete_absent'] and v['logout_sessions_absent'] for v in d['roles'].values()))
        self.assertFalse(d['READY']); self.assertFalse(d['jwt_revocation_proven'])
        self.assertFalse(d['all_auth_objects_absent'])
        self.assertTrue(all(v is None for v in d['unknown'].values()))
        self.assertIn('evidence', self.w.receipts['a.live-result'])
        for secret in ['SYNTHETIC_SERVICE_SECRET', 'SYNTHETIC_SECRET', *self.w.registry.values()]:
            self.assertNotIn(secret, repr(p) + json.dumps(d) + json.dumps(self.w.receipts))

    def test_no_default_network_driver_or_store_import(self):
        program = ("import sys; import selected_auth_bootstrap; "
                   "assert 'psycopg' not in sys.modules and 'store' not in sys.modules; "
                   "print('STDLIB_IMPORT_ONLY')")
        result = subprocess.run([sys.executable, '-B', '-c', program], cwd=Path(__file__).parent,
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), 'STDLIB_IMPORT_ONLY')

    def test_roles_missing_extra_duplicate_email_rejected_without_calls(self):
        for accounts in ({r: a for r, a in self.w.accounts.items() if r != 'outsider'},
                         {**self.w.accounts, 'owner': self.w.accounts['a']},
                         {**self.w.accounts, 'b': self.w.accounts['a']}):
            with self.assertRaises((B.BootstrapBlocked, M.MetadataBlocked)):
                self.w.producer(accounts=accounts)
        self.assertEqual(self.w.calls, []); self.assertEqual(self.w.charges, [])

    def test_authorization_truthy_is_not_permission(self):
        for answer in (False, 1, {'status': 'PASS'}, None):
            w = World(); p = w.producer(authorize=lambda *a: answer)
            with self.assertRaisesRegex(B.BootstrapBlocked, 'bootstrap_not_authorized'): p.start()
            self.assertEqual(w.calls, []); self.assertEqual(w.reads, [])

    def test_baseline_collision_blocks_create_without_adopting(self):
        self.w.users[uid('foreign')] = self.w.registry['a']
        p = self.w.producer()
        with self.assertRaises(M.MetadataBlocked): p.start()
        self.assertEqual(self.w.calls, [])
        self.assertEqual(self.w.users[uid('foreign')], self.w.registry['a'])

    def test_duplicate_subject_or_session_is_not_four_roles(self):
        for attr in ('duplicate_actor', 'duplicate_session'):
            w = World(); setattr(w, attr, True); p = w.producer()
            with self.assertRaisesRegex(B.BootstrapBlocked, 'duplicate_(actor|session)'): p.start()
            self.assertFalse(p.diagnostics()['bootstrap_complete'])
            self.assertFalse(any(slot.startswith('trainer.') for slot, _, _ in w.calls))

    def test_expired_token_and_wrong_user_fail_before_live_acceptance(self):
        for attr, code in (('expired', 'token_expired'), ('wrong_user', 'verified_subject')):
            w = World(); setattr(w, attr, True); p = w.producer()
            with self.assertRaisesRegex(B.BootstrapBlocked, code): p.start()
            self.assertNotIn('a.live', w.reads)
            self.assertEqual(w.users, {})  # exact known subject cleanup still runs

    def test_unknown_create_retained_never_discovered_and_deleted(self):
        primary = TimeoutError('SYNTHETIC_SECRET_CREATE')
        self.w.after_fail['a.create'] = primary
        p = self.w.producer()
        with self.assertRaises(TimeoutError) as caught: p.start()
        self.assertIs(caught.exception, primary)
        d = p.diagnostics()['roles']['a']
        self.assertTrue(d['create_attempted']); self.assertTrue(d['outcome_unknown'])
        self.assertFalse(d['subject_confirmed']); self.assertFalse(d['after_delete_absent'])
        self.assertEqual([x[0] for x in self.w.calls], ['a.create'])
        self.assertIn(uid('a'), self.w.users)
        self.assertIn('a.after_delete', self.w.reads)

    def test_unknown_login_preserves_known_owner_without_destructive_race(self):
        self.w.after_fail['a.login'] = TimeoutError('SYNTHETIC_SECRET_LOGIN')
        p = self.w.producer()
        with self.assertRaises(TimeoutError): p.start()
        d = p.diagnostics()['roles']['a']
        self.assertTrue(d['subject_confirmed']); self.assertTrue(d['outcome_unknown'])
        self.assertNotIn('a.delete', [x[0] for x in self.w.calls])
        self.assertIn(uid('a'), self.w.users)

    def test_unknown_delete_after_effect_keeps_error_and_afterproof(self):
        p = self.w.producer().start()
        primary = TimeoutError('SYNTHETIC_SECRET_DELETE'); self.w.after_fail['a.delete'] = primary
        with self.assertRaises(TimeoutError) as caught: p.close()
        self.assertIs(caught.exception, primary)
        d = p.diagnostics()
        self.assertEqual(d['status'], 'INCOMPLETE')
        self.assertTrue(d['roles']['a']['outcome_unknown'])
        self.assertTrue(d['roles']['a']['after_delete_absent'])
        self.assertEqual([x[0] for x in self.w.calls].count('a.delete'), 1)
        count = len(self.w.calls); p.close(); self.assertEqual(len(self.w.calls), count)

    def test_unknown_logout_no_followup_delete_for_that_actor(self):
        p = self.w.producer().start()
        self.w.after_fail['a.revoke'] = TimeoutError('SYNTHETIC_SECRET_REVOKE')
        with self.assertRaises(TimeoutError): p.close()
        self.assertIn(uid('a'), self.w.users)
        self.assertNotIn('a.delete', [x[0] for x in self.w.calls])
        self.assertTrue(all(p.diagnostics()['roles'][r]['after_delete_absent'] for r in B.ROLES[1:]))

    def test_logout_ack_with_sessions_remaining_is_incomplete_but_deletes_owned(self):
        p = self.w.producer().start(); self.w.keep_sessions = True
        with self.assertRaisesRegex(B.BootstrapBlocked, 'revoke_sessions_remain'): p.close()
        self.assertEqual(self.w.users, {})
        self.assertEqual(p.diagnostics()['status'], 'INCOMPLETE')
        self.assertTrue(all(not r['logout_sessions_absent'] for r in p.diagnostics()['roles'].values()))

    def test_bad_evidence_binding_never_accepts_or_mutates(self):
        self.w.bad_binding = True; p = self.w.producer()
        with self.assertRaisesRegex(B.BootstrapBlocked, 'metadata_binding'): p.start()
        self.assertEqual(self.w.calls, [])

    def test_cleanup_rechecks_actor_and_email_before_destructive_calls(self):
        p = self.w.producer().start(); self.w.forge_owner = True
        with self.assertRaisesRegex(B.BootstrapBlocked, 'cleanup_owner'): p.close()
        self.assertEqual(len(self.w.calls), 12)
        self.assertEqual(len(self.w.users), 4)

    def test_create_result_write_failure_keeps_owner_and_cleanup(self):
        self.w.write_fail = 'a.create-result'; p = self.w.producer()
        with self.assertRaises(OSError): p.start()
        self.assertTrue(p.diagnostics()['roles']['a']['subject_confirmed'])
        self.assertTrue(p.diagnostics()['roles']['a']['after_delete_absent'])
        self.assertNotIn('a.login', [x[0] for x in self.w.calls])

    def test_cleanup_journal_failure_does_not_prevent_reserved_physical_cleanup(self):
        p = self.w.producer().start(); self.w.write_fail = 'a.before_cleanup-intent'
        with self.assertRaises(OSError): p.close()
        self.assertEqual(self.w.users, {})
        self.assertTrue(all(r['after_delete_absent'] for r in p.diagnostics()['roles'].values()))

    def test_initial_cleanup_reservation_write_failure_sends_nothing(self):
        self.w.write_fail = 'bootstrap-reservation'; p = self.w.producer()
        with self.assertRaises(OSError): p.start()
        self.assertEqual(self.w.calls, []); self.assertEqual(self.w.charges, [])

    def test_primary_consumer_and_cleanup_errors_preserved(self):
        p = self.w.producer(); primary = ValueError('SYNTHETIC_SECRET_PRIMARY')
        with self.assertRaises(ValueError) as caught:
            with p.managed():
                self.w.fail['a.before_cleanup'] = OSError('SYNTHETIC_SECRET_SECONDARY')
                raise primary
        self.assertIs(caught.exception, primary)
        self.assertTrue(any(x['phase'] == 'cleanup_a' for x in secondary_failures(primary)))
        self.assertNotIn('SYNTHETIC_SECRET', json.dumps(p.diagnostics()))
        self.assertTrue(p.diagnostics()['roles']['b']['after_delete_absent'])

    def test_sql_commit_unknown_is_not_free_and_rollback_preserves_primary(self):
        self.w.commit_unknown = True; p = self.w.producer()
        with self.assertRaises(OSError): p.start()
        self.assertEqual(len(self.w.sql), 6)
        self.assertEqual(self.w.sql[-2:], ['COMMIT', 'ROLLBACK'])
        self.assertEqual(self.w.charges, [('a.before_create', 'sql')])
        self.assertEqual(self.w.calls, [])
        self.assertEqual(p.diagnostics()['events']['a.before_create']['outcome'], 'unknown')

    def test_each_bootstrap_stop_has_no_retry_and_known_limits(self):
        for role in B.ROLES:
            for stage in B.START:
                w = World(); primary = OSError('SYNTHETIC_FAILURE'); w.fail[role + '.' + stage] = primary
                p = w.producer()
                with self.subTest(role=role, stage=stage), self.assertRaises(OSError) as caught: p.start()
                self.assertIs(caught.exception, primary)
                keys = [slot for slot, domain in w.charges]
                self.assertEqual(len(keys), len(set(keys)))
                self.assertLessEqual(len(w.calls), 20)
                self.assertLessEqual(len(w.sql), 120)
                envelope = next(f for f in B.register()['failure_prefixes'] if f['stop'] == role + '.' + stage)
                self.assertTrue(set(keys) <= set(envelope['permitted_slots']))

    def test_each_cleanup_stop_still_attempts_other_owned_roles(self):
        for role in B.ROLES:
            for stage in B.CLOSE:
                w = World(); p = w.producer().start()
                w.fail[role + '.' + stage] = OSError('SYNTHETIC_CLEANUP_FAILURE')
                with self.subTest(role=role, stage=stage), self.assertRaises(OSError): p.close()
                self.assertTrue(all(p.diagnostics()['roles'][r]['after_delete_absent'] for r in B.ROLES if r != role))
                self.assertEqual(len(w.charges), len(set(w.charges)))
                self.assertEqual(len(B.register()['failure_prefixes']), 40)

    def test_expired_cleanup_token_not_sent_but_exact_owned_deletion_still_proven(self):
        p = self.w.producer().start(); p._clock = lambda: NOW + 1001
        p.close()
        self.assertFalse(any(slot.endswith('.revoke') for slot, _, _ in self.w.calls))
        self.assertEqual(self.w.users, {})
        self.assertTrue(all(not r['logout_sessions_absent'] for r in p.diagnostics()['roles'].values()))
        self.assertFalse(p.diagnostics()['jwt_revocation_proven'])

    def test_replay_and_unknown_service_binding_refused(self):
        p = self.w.producer().start()
        with self.assertRaisesRegex(B.BootstrapBlocked, 'bootstrap_replay'): p.start()
        p.close()
        with self.assertRaisesRegex(B.BootstrapBlocked, 'bootstrap_binding'):
            B.Bootstrap({**BINDING, 'source_sha256': None}, transport=lambda: None,
                evidence=lambda: None, meter=self.w, save=self.w.save, authorize=self.w.authorize,
                service_token='SYNTHETIC')

    def test_context_bridge_has_no_service_token_and_remains_route_gated(self):
        import test_product_cohesion_contract  # forbidden connect placeholder
        import store
        from protocol import Session
        p = self.w.producer().start()
        base = {'dsn': 'SYNTHETIC', 'admin': Session(object(), None, 'synthetic'),
                'auth': store.LocalAuth('http://127.0.0.1:59999'), 'playwright': 'synthetic'}
        with patch.object(store, 'Store'):
            with self.assertRaisesRegex(B.BootstrapBlocked, 'context_route_unproven'):
                p.context(base, verify_route=lambda *a: False)
            ctx = p.context(base, verify_route=lambda *a: True)
        self.assertEqual(set(ctx), set(base) | {'accounts', 'claims', 'tokens'})
        self.assertEqual(set(ctx['claims']), set(B.ROLES))
        self.assertNotIn('test_admin_token', ctx)
        with self.assertRaisesRegex(B.BootstrapBlocked, 'application_not_quiescent'): p.close()
        self.assertEqual(len(self.w.calls), 12)  # no destructive racing cleanup

    def test_stdlib_subject_session_checks_match_existing_localauth_contract(self):
        import test_product_cohesion_contract
        from store import LocalAuth
        p = self.w.producer().start()
        for role, owner in p._owners.items():
            receiver = types.SimpleNamespace(call=lambda path, value: {'id': payload(value)['sub']})
            self.assertEqual(LocalAuth.verify(receiver, owner['token']), owner['claim'])
            self.assertEqual(B.claims(owner['token'], NOW), owner['claim'])
        p.close()


if __name__ == '__main__': unittest.main()
