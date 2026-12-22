"""Testronde 4: de eerste keer Agenda laden gaf 503 (OperationalError bij een nieuwe databaseverbinding).
Oorzaak: fmz_app is een rol van het hele lokale PG-cluster; elke start van proef_online.py en elke
test_hosted_migrate gaf die rol een NIEUW willekeurig wachtwoord. Een proef die al draaide kon daarna geen
nieuwe verbinding meer openen (PG-log: password authentication failed for user "fmz_app").
Nu krijgt fmz_app lokaal altijd hetzelfde, uit het lokale beheerderswachtwoord afgeleide wachtwoord."""
import unittest
import hosted_migrate as M
import proef_online as P


class ProefWachtwoord(unittest.TestCase):
    def test_same_password_every_start(self):
        env={'PGPASSWORD':'lokaal-geheim-1234567890'}
        self.assertEqual(M.local_test_app_password(env['PGPASSWORD']),M.local_test_app_password(env['PGPASSWORD']))
        self.assertEqual(P.app_password(env),M.local_test_app_password(env['PGPASSWORD']))
    def test_not_the_admin_password_and_long_enough(self):
        pw=M.local_test_app_password('lokaal-geheim-1234567890')
        self.assertNotIn('lokaal-geheim',pw);self.assertGreaterEqual(len(pw),24)
        self.assertNotEqual(pw,M.local_test_app_password('ander-geheim-1234567890'))
    def test_prepare_does_not_pick_a_random_password(self):
        import inspect
        self.assertNotIn('token_urlsafe',inspect.getsource(P.prepare))


if __name__=='__main__':unittest.main()
