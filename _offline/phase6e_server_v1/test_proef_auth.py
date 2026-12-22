"""Nagebootste Supabase Auth van de lokale proef (proef_auth.py). Geen database nodig: psycopg.connect is nep.

    py -3.13 -m unittest test_proef_auth -v
"""
import unittest
from unittest import mock
import proef_auth as A


class FakeConn:
    def __init__(self,made):self.closed=False;self.broken=False;made.append(self)
    def execute(self,q,p=None):return self
    def fetchone(self):return (1,)
    def close(self):self.closed=True
    def __enter__(self):return self
    def __exit__(self,*a):self.close()


class ProefAuthTests(unittest.TestCase):
    # Traag inloggen (r3, 2026-12-22): elke vraag aan de nep-Auth opende een nieuwe databaseverbinding
    # (~140 ms op Windows; 4 per inlog). Eén verbinding wordt hergebruikt, en vervangen als hij weg is.
    def test_one_database_connection_is_reused_and_replaced_when_closed(self):
        made=[]
        with mock.patch.object(A.psycopg,'connect',side_effect=lambda *a,**k:FakeConn(made)):
            gt=A.FakeGoTrue('dbname=x','http://127.0.0.1:1')
            try:
                for _ in range(3):
                    with gt.db() as c:c.execute('select 1')
                self.assertEqual(len(made),1);self.assertFalse(made[0].closed)
                made[0].closed=True
                with gt.db() as c:c.execute('select 1')
                self.assertEqual(len(made),2)
            finally:gt.server.server_close()

    def test_password_hash_stays_scrypt_with_the_same_strength(self):
        stored=A._hash('proef-youri-123')
        salt,digest=stored.split(':')
        self.assertEqual((len(bytes.fromhex(salt)),len(bytes.fromhex(digest))),(16,64))
        self.assertTrue(A._check('proef-youri-123',stored));self.assertFalse(A._check('fout',stored))


if __name__=='__main__':unittest.main()
