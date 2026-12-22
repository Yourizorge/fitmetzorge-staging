"""Testronde 4: the local proef switches the photo check on with a fixed fake key (sim mode, no real AI)."""
import importlib,sys,unittest,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))


class ProefFotoKey(unittest.TestCase):
    def test_key_is_stable_32_bytes_hex_per_database(self):
        P=importlib.import_module('proef_online')
        k=P.proef_foto_key('fmz_staging_lokaal_proef')
        self.assertRegex(k,r'^[0-9a-f]{64}$')
        self.assertEqual(k,P.proef_foto_key('fmz_staging_lokaal_proef'))
        self.assertNotEqual(k,P.proef_foto_key('andere_db'))

    def test_front_gets_the_key(self):
        src=(pathlib.Path(__file__).resolve().parent/'proef_online.py').read_text(encoding='utf-8')
        self.assertIn("'FMZ_FOTO_KEY':proef_foto_key(DB)",src)


if __name__=='__main__':unittest.main()
