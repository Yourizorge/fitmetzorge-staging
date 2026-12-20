import base64,http.server,json,threading,time,unittest,uuid
from store import Denied
from supabase_auth import SupabaseAuth

URL='https://abcdefghijklmnopqrst.supabase.co'
USER=str(uuid.uuid4());SESSION=str(uuid.uuid4())

def token(**over):
    claims={'sub':USER,'session_id':SESSION,'role':'authenticated','aud':'authenticated','iss':URL+'/auth/v1','exp':int(time.time())+3600}
    claims.update(over)
    enc=lambda d:base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    return enc({'alg':'HS256'})+'.'+enc(claims)+'.sig'

class Fake:
    def __init__(self,routes=None):
        self.calls=[];self.routes=routes or {}
    def __call__(self,method,path,token,data,headers):
        self.calls.append({'method':method,'path':path,'token':token,'data':data,'headers':headers})
        status,body=self.routes.get((method,path.split('?')[0]),(200,{}))
        return status,(body(data) if callable(body) else body)

class SupabaseAuthTests(unittest.TestCase):
    def auth(self,routes=None):
        fake=Fake(routes);return SupabaseAuth(URL,'anon-key',request=fake),fake

    def test_password_login_and_verify(self):
        t=token()
        a,f=self.auth({('POST','/token'):(200,{'access_token':t,'refresh_token':'r1'}),('GET','/user'):(200,{'id':USER})})
        out=a.call('/token?grant_type=password',data={'email':'a@b.nl','password':'geheim123'})
        self.assertEqual(out['access_token'],t)
        self.assertEqual(f.calls[0]['path'],'/token?grant_type=password')
        claims=a.verify(t)
        self.assertEqual((claims['sub'],claims['session_id']),(USER,SESSION));self.assertIsInstance(claims['exp'],int)

    def test_login_failure_is_auth_denied(self):
        a,_=self.auth({('POST','/token'):(400,{'error':'invalid_grant'})})
        with self.assertRaisesRegex(Denied,'auth_denied'):a.call('/token?grant_type=password',data={'email':'a@b.nl','password':'x'})

    def test_unknown_path_refused(self):
        a,_=self.auth()
        with self.assertRaisesRegex(Denied,'auth_denied'):a.call('/admin/users')

    def test_verify_rejects(self):
        cases={'iss':token(iss='https://evil.supabase.co/auth/v1'),'aud':token(aud='x'),'role':token(role='anon'),
               'exp':token(exp=int(time.time())-1),'sub':token(sub=str(uuid.uuid4())),'long':token()+'x'*16400}
        a,_=self.auth({('GET','/user'):(200,{'id':USER})})
        for name,t in cases.items():
            with self.subTest(name),self.assertRaisesRegex(Denied,'auth_binding'):a.verify(t)
        b,_=self.auth({('GET','/user'):(401,{})})
        with self.assertRaisesRegex(Denied,'auth_binding'):b.verify(token())

    def test_user_profile(self):
        a,_=self.auth({('GET','/user'):(200,{'id':USER,'email':'Anna@Example.nl','user_metadata':{'name':' Anna '}})})
        self.assertEqual(a.user('tok'),{'id':USER,'email':'anna@example.nl','name':'Anna'})
        b,_=self.auth({('GET','/user'):(200,{'id':USER,'email':'bert.devries@example.nl','user_metadata':{}})})
        self.assertEqual(b.user('tok')['name'],'bert.devries')
        c,_=self.auth({('GET','/user'):(401,{})})
        with self.assertRaisesRegex(Denied,'auth_binding'):c.user('tok')

    def test_signup_existing_email_is_silent(self):
        a,f=self.auth({('POST','/signup'):(422,{'msg':'User already registered'})})
        self.assertIsNone(a.signup('a@b.nl','geheim123','Anna'))
        self.assertEqual(f.calls[0]['data'],{'email':'a@b.nl','password':'geheim123','data':{'name':'Anna'}})

    def test_signup_rejects_bad_input(self):
        a,f=self.auth()
        for args in (('geen-mail','geheim123','Anna'),('a@b.nl','kort','Anna'),('a@b.nl','x'*129,'Anna'),('a@b.nl','geheim123',''),('a@b.nl','geheim123','x'*81)):
            with self.subTest(args),self.assertRaisesRegex(Denied,'signup_invalid'):a.signup(*args)
        self.assertEqual(f.calls,[])

    def test_recover_unknown_email_is_silent(self):
        a,f=self.auth({('POST','/recover'):(404,{})})
        self.assertIsNone(a.recover('niemand@b.nl'));self.assertEqual(f.calls[0]['data'],{'email':'niemand@b.nl'})

    def test_verify_link(self):
        a,f=self.auth({('POST','/verify'):(200,{'access_token':'A','refresh_token':'R','user':{'id':USER}})})
        self.assertEqual(a.verify_link('h'*20,'signup'),{'access_token':'A','refresh_token':'R'})
        self.assertEqual(f.calls[0]['data'],{'token_hash':'h'*20,'type':'signup'})

    def test_verify_link_expired(self):
        a,_=self.auth({('POST','/verify'):(403,{'error_code':'otp_expired'})})
        with self.assertRaisesRegex(Denied,'link_invalid'):a.verify_link('h'*20,'recovery')

    def test_verify_link_bad_type(self):
        a,_=self.auth()
        with self.assertRaisesRegex(Denied,'link_type'):a.verify_link('h'*20,'magiclink_admin')

    def test_set_password(self):
        a,f=self.auth({('PUT','/user'):(200,{'id':USER})})
        self.assertIsNone(a.set_password('tok','nieuwwachtwoord'))
        self.assertEqual((f.calls[0]['token'],f.calls[0]['data']),('tok',{'password':'nieuwwachtwoord'}))
        with self.assertRaisesRegex(Denied,'password_invalid'):a.set_password('tok','kort')

    def test_headers(self):
        a,f=self.auth({('GET','/user'):(200,{'id':USER})})
        a.recover('a@b.nl');a.verify(token())
        self.assertEqual(f.calls[0]['headers']['apikey'],'anon-key');self.assertNotIn('Authorization',f.calls[0]['headers'])
        self.assertTrue(f.calls[1]['headers']['Authorization'].startswith('Bearer '))

    def test_refuses_non_https_unless_proef(self):
        with self.assertRaisesRegex(Denied,'auth_url'):SupabaseAuth('http://127.0.0.1:9','k')
        SupabaseAuth('http://127.0.0.1:9','k',proef=True)

    def test_redirect_refused(self):
        class H(http.server.BaseHTTPRequestHandler):
            def do_POST(self):self.send_response(302);self.send_header('Location','https://example.com/');self.end_headers()
            def log_message(self,*a):pass
        srv=http.server.HTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
        try:
            a=SupabaseAuth('http://127.0.0.1:%d'%srv.server_port,'k',proef=True)
            with self.assertRaisesRegex(Denied,'auth_denied'):a.call('/token?grant_type=password',data={'email':'a@b.nl','password':'x'})
        finally:srv.shutdown();srv.server_close()

if __name__=='__main__':unittest.main()
