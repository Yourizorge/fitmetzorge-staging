"""Original protocol + explicit Auth/PG doubles; no network or admission."""
import copy
import hashlib
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import protocol
import endpoint_context as E


class Cursor:
    def __init__(self,value): self.value=value
    def fetchone(self): return copy.deepcopy(self.value)


class Tests(unittest.TestCase):
    def make(self,**changes):
        self.calls=[]; self.events=[]; self.charges=[]; self.saved={}; self.clock=1000
        self.claim={'sub':'71000000-0000-4000-8000-000000000001',
                    'session_id':'71000000-0000-4000-8000-000000000002'}
        self.binding={'run_id':'71000000-0000-4000-8000-000000000003',
                      'source_commit':'a'*40,'source_sha256':'b'*64}
        self.identity={'database':'postgres','db_role':'postgres','pg_version_num':170006,'system_identifier':'1234567'}
        self.parameters={'host':'localhost','hostaddr':'127.0.0.1','port':'55432',
                         'sslmode':'verify-full','sslrootcert':'LOCAL-CA'}
        self.inspection={'status':'INSPECTION_BINDING_ONLY','auth_url':'http://127.0.0.1:59999',
                         'pg_hostaddr':'127.0.0.1','pg_port':55432,'required_sslmode':'verify-full',
                         'inspection_sha256':'c'*64}
        self.row={**self.identity,'ssl':True,'session_live':True}; self.ro='on'
        self.fail={}; self.closed=False; owner=self
        class Conn:
            info=SimpleNamespace(get_parameters=lambda:dict(owner.parameters))
            pgconn=SimpleNamespace(ssl_in_use=True)
            def execute(conn,query,params=None):
                owner.calls.append(query)
                if query in owner.fail: raise owner.fail[query]
                return Cursor({'transaction_read_only':owner.ro} if query.startswith('SHOW') else owner.row)
            def close(conn):
                owner.closed=True
                if 'close' in owner.fail: raise owner.fail['close']
        self.conn=Conn()
        class Auth:
            def __init__(auth,url): auth.url=url
            def verify(auth,token):
                owner.calls.append('GET /user')
                if 'auth' in owner.fail: raise owner.fail['auth']
                return copy.deepcopy(owner.claim)
        class Store:
            def __init__(store,dsn,auth,enabled):
                if 'settings' in owner.fail: raise owner.fail['settings']
            def connect(store):
                owner.calls.append('connect')
                if 'connect' in owner.fail: raise owner.fail['connect']
                return owner.conn
        self.diag={'binding':self.binding,'bootstrap_complete':True,'closed':False,
                   'roles':{'b':{'actor_sha256':E.sha(self.claim['sub'].encode()),
                                 'session_verified':True,'outcome_unknown':False}}}
        self.context_claim=copy.deepcopy(self.claim)
        class Bootstrap:
            def diagnostics(boot): return copy.deepcopy(owner.diag)
            def context(boot,base,verify_route):
                if owner.diag['closed']: raise E.EndpointBlocked('original_bootstrap_closed')
                verify_route(owner.binding,base['auth'])
                return {**base,'tokens':{'b':'PRIVATE-ONLY'},'claims':{'b':owner.context_claim}}
        self.bootstrap=Bootstrap()
        self.base={'dsn':'PRIVATE-CONNINFO','auth':Auth(self.inspection['auth_url']),
                   'admin':protocol.Session(self.conn,None,'existing_admin'),'playwright':object()}
        def save(name,data):
            if name in self.saved: raise FileExistsError('exclusive')
            self.saved[name]=data; return E.sha(data)
        args=dict(binding=self.binding,identity=self.identity,runtime={'Store':Store,'LocalAuth':Auth,'protocol':protocol},
                  inspect_owned=lambda:copy.deepcopy(self.inspection),authorize=lambda *a:True,
                  verify_sources=lambda *a:True,expected_sources=E.sources(),
                  charge=lambda unit,n:self.charges.append((unit,n)),record=self.events.append,
                  save_new=save,read_back=self.saved.__getitem__,clock=lambda:self.clock)
        args.update(changes)
        return E.EndpointContext(**args)

    def prepare(self,adapter):
        return adapter.prepare(self.bootstrap,self.base,token='PRIVATE-ONLY',claim=self.claim)

    def export(self,adapter): return adapter.context(self.base,verify_route=adapter.verify_route)

    def test_import_and_constructor_no_network_or_account(self):
        adapter=self.make(); self.assertEqual(self.calls,[]); self.assertEqual(self.charges,[])
        self.assertNotIn('PRIVATE',repr(adapter))

    def test_exact_native_and_auth_challenge_then_original_export(self):
        adapter=self.make(); result=self.prepare(adapter)
        self.assertEqual(self.calls,['GET /user','connect','BEGIN TRANSACTION READ ONLY',
                                    'SHOW transaction_read_only',E.QUERY,'ROLLBACK'])
        self.assertTrue(self.closed); self.assertFalse(result['READY']); self.assertFalse(result['full_wal'])
        self.assertFalse(result['backend_terminal_proven'])
        self.assertEqual(self.export(adapter)['claims']['b'],self.claim)
        self.assertIsNone(adapter.token)
        self.assertEqual(sum(n for u,n in self.charges if u=='explicit_sql'),4)
        for secret in ('PRIVATE-ONLY','PRIVATE-CONNINFO',self.claim['sub'],self.claim['session_id'],'LOCAL-CA'):
            self.assertNotIn(secret,repr(self.saved)+repr(self.events))

    def test_gate_source_or_authorization_false_no_io(self):
        for key in ('verify_sources','authorize'):
            with self.subTest(key=key):
                adapter=self.make(**{key:lambda *a:False})
                with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)
                self.assertEqual(self.calls,[])

    def test_source_inventory_changed(self):
        with self.assertRaisesRegex(E.EndpointBlocked,'source_inventory'): self.make(expected_sources={})

    def test_wrong_bootstrap_actor_or_lifetime_blocks_before_auth(self):
        for change in (lambda:self.diag.update(closed=True), lambda:self.diag.update(bootstrap_complete=False),
                       lambda:self.diag['roles']['b'].update(actor_sha256='e'*64),
                       lambda:self.diag['roles']['b'].update(outcome_unknown=True)):
            adapter=self.make(); change()
            with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)
            self.assertEqual(self.calls,[])

    def test_unowned_endpoint_and_incorrect_port_rejected(self):
        adapter=self.make(); self.inspection['auth_url']='http://example.invalid'
        with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)
        self.assertEqual(self.calls,[])
        adapter=self.make(); self.parameters['port']='5432'
        with self.assertRaisesRegex(E.EndpointBlocked,'tls_parameters'): self.prepare(adapter)
        self.assertTrue(self.closed); self.assertNotIn(E.QUERY,self.calls)

    def test_tls_mode_host_ca_ssl_fail_closed(self):
        for key,val in (('sslmode','require'),('hostaddr','::1'),('host','remote'),('sslrootcert','')):
            with self.subTest(key=key):
                adapter=self.make(); self.parameters[key]=val
                with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)
                self.assertTrue(self.closed); self.assertNotIn(E.QUERY,self.calls)
        adapter=self.make(); self.conn.pgconn.ssl_in_use=False
        with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)

    def test_pg_identity_and_session_revocation_not_assumed_from_http(self):
        for key,val in (('system_identifier','8765432'),('database','other'),('db_role','other'),
                        ('pg_version_num',160006),('ssl',False),('session_live',False)):
            with self.subTest(key=key):
                adapter=self.make(); self.row[key]=val
                with self.assertRaisesRegex(E.EndpointBlocked,'database_identity'): self.prepare(adapter)
                self.assertEqual(self.calls[-1],'ROLLBACK'); self.assertTrue(self.closed)

    def test_readonly_exact_on_and_rollback_after_unknown_begin(self):
        adapter=self.make(); self.ro='off'
        with self.assertRaisesRegex(E.EndpointBlocked,'read_only'): self.prepare(adapter)
        self.assertNotIn(E.QUERY,self.calls); self.assertEqual(self.calls[-1],'ROLLBACK')
        adapter=self.make(); error=TimeoutError('PRIVATE DRIVER DETAILS')
        self.fail['BEGIN TRANSACTION READ ONLY']=error
        with self.assertRaises(TimeoutError) as caught: self.prepare(adapter)
        self.assertIs(caught.exception,error); self.assertEqual(self.calls[-1],'ROLLBACK'); self.assertTrue(self.closed)

    def test_auth_connect_query_rollback_close_failures_preserved_no_retry(self):
        for at,phase in (('auth','auth_request'),('connect','native_connect'),(E.QUERY,'identity_query'),
                         ('ROLLBACK','rollback'),('close','close')):
            with self.subTest(at=at):
                adapter=self.make(); original=TimeoutError('PRIVATE FAILURE'); self.fail[at]=original
                with self.assertRaises(TimeoutError) as caught: self.prepare(adapter)
                self.assertIs(caught.exception,original); self.assertEqual(adapter.failure['phase'],phase)
                self.assertNotIn('PRIVATE',repr(self.saved)); self.assertLessEqual(self.calls.count('GET /user'),1)
                with self.assertRaises(E.EndpointBlocked): self.prepare(adapter)

    def test_original_failure_survives_rollback_close_and_evidence_failure(self):
        adapter=self.make(); primary=ValueError('PRIVATE VALUE'); self.fail[E.QUERY]=primary
        self.fail['ROLLBACK']=OSError('PRIVATE'); self.fail['close']=OSError('PRIVATE')
        original_save=adapter.save_new
        def save(name,data):
            if name.endswith('failure.json'): raise IOError('PRIVATE')
            return original_save(name,data)
        adapter.save_new=save
        with self.assertRaises(ValueError) as caught: self.prepare(adapter)
        self.assertIs(caught.exception,primary); self.assertTrue(self.closed)
        self.assertEqual(len(protocol.secondary_failures(primary)),3)

    def test_failed_close_accounting_still_closes(self):
        adapter=self.make()
        def charge(unit,n):
            if unit=='native_close': raise E.EndpointBlocked('budget')
        adapter.charge=charge
        with self.assertRaisesRegex(E.EndpointBlocked,'budget'): self.prepare(adapter)
        self.assertTrue(self.closed)

    def test_no_positive_callback_outside_original_export(self):
        adapter=self.make(); self.prepare(adapter)
        with self.assertRaisesRegex(E.EndpointBlocked,'export_lifetime'): adapter.verify_route(self.binding,self.base['auth'])
        self.export(adapter)
        with self.assertRaises(E.EndpointBlocked): self.export(adapter)

    def test_context_substitution_and_expiry_fail_before_original_export(self):
        for key in ('dsn','admin','auth','playwright'):
            with self.subTest(key=key):
                adapter=self.make(); self.prepare(adapter); self.base[key]=object()
                with self.assertRaisesRegex(E.EndpointBlocked,'context_handles'): self.export(adapter)
        for now in (999,1031):
            adapter=self.make(); self.prepare(adapter); self.clock=now
            with self.assertRaisesRegex(E.EndpointBlocked,'expired'): self.export(adapter)

    def test_original_claim_mismatch_invalidates_export(self):
        adapter=self.make(); self.prepare(adapter); self.context_claim['session_id']=self.claim['sub']
        with self.assertRaisesRegex(E.EndpointBlocked,'export_challenge'): self.export(adapter)
        self.assertIsNone(adapter.token)

    def test_readback_tamper_blocks_context(self):
        adapter=self.make(); self.prepare(adapter); self.saved[adapter.proof_name]=b'{}'
        with self.assertRaisesRegex(E.EndpointBlocked,'proof_changed'): self.export(adapter)

    def test_expiry_during_readback_and_original_context_blocks_export(self):
        adapter=self.make(); self.prepare(adapter); original=adapter.read_back
        def delayed(name):
            result=original(name); self.clock=1031; return result
        adapter.read_back=delayed
        with self.assertRaisesRegex(E.EndpointBlocked,'expired'): self.export(adapter)
        self.assertIsNone(adapter.token)
        adapter=self.make(); self.prepare(adapter); context=self.bootstrap.context
        def delayed_context(base,verify_route):
            result=context(base,verify_route); self.clock=1031; return result
        self.bootstrap.context=delayed_context
        with self.assertRaisesRegex(E.EndpointBlocked,'expired'): self.export(adapter)
        self.assertIsNone(adapter.token)

    def test_result_persistence_failure_prevents_context(self):
        adapter=self.make(); save=adapter.save_new
        adapter.save_new=lambda name,data: 'd'*64 if name.endswith('result.json') else save(name,data)
        with self.assertRaisesRegex(E.EndpointBlocked,'readback'): self.prepare(adapter)
        self.assertTrue(self.closed)
        with self.assertRaises(E.EndpointBlocked): self.export(adapter)

    def test_parallel_reentry_does_not_dispatch(self):
        adapter=self.make(); adapter.lock.acquire()
        try:
            with self.assertRaisesRegex(E.EndpointBlocked,'parallel'): self.prepare(adapter)
        finally: adapter.lock.release()
        self.assertEqual(self.calls,[])

    def test_original_bootstrap_context_runs_without_edit_or_positive_bypass(self):
        import selected_auth_bootstrap as B
        adapter=self.make()
        accounts={role:{'email':'fmz-'+str(i)*32+'@example.invalid','password':'SYNTHETIC'}
                  for i,role in enumerate(B.ROLES,1)}
        boot=B.Bootstrap(self.binding,transport=lambda *a,**k:None,evidence=lambda *a,**k:None,
                         meter=SimpleNamespace(before=lambda *a:None),save=lambda *a:None,
                         authorize=lambda *a:False,service_token='SYNTHETIC',accounts=accounts)
        # Explicit test double for the already completed bootstrap, no fake receipt.
        boot._ready=True
        for role,owner in boot._owners.items():
            owner.update(actor=self.claim['sub'],claim=dict(self.claim),token='PRIVATE-ONLY')
        self.bootstrap=boot
        fake_module=SimpleNamespace(Store=adapter.runtime['Store'],LocalAuth=adapter.runtime['LocalAuth'])
        with patch.dict(sys.modules,{'store':fake_module}):
            self.prepare(adapter)
            context=self.export(adapter)
        self.assertTrue(boot._exported_context)
        self.assertIs(context['admin'],self.base['admin']); self.assertIs(context['auth'],self.base['auth'])
        self.assertEqual(len([v for v in self.calls if v=='GET /user']),1)
        self.assertEqual(len([v for v in self.calls if v=='connect']),1)


if __name__=='__main__': unittest.main()
