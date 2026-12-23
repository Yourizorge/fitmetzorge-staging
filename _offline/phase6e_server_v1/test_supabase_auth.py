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

    # Eindreview 2026-12-20: a Supabase hiccup (5xx, 429, network) is not a verdict on the member.
    def test_outage_is_auth_unavailable_not_denied(self):
        for status in (500,502,503,429):
            a,_=self.auth({('POST','/token'):(status,{}),('GET','/user'):(status,{})})
            with self.assertRaisesRegex(Denied,'auth_unavailable'):a.call('/token?grant_type=refresh_token',data={'refresh_token':'r'})
            with self.assertRaisesRegex(Denied,'auth_unavailable'):a.verify(token())
        closed=SupabaseAuth('http://127.0.0.1:1','anon-key',proef=True)   # nothing listens: network error
        with self.assertRaisesRegex(Denied,'auth_unavailable'):closed.call('/token?grant_type=refresh_token',data={'refresh_token':'r'})
        a,_=self.auth({('GET','/user'):(401,{})})
        with self.assertRaisesRegex(Denied,'auth_binding'):a.verify(token())
        a,_=self.auth({('POST','/token'):(400,{})})
        with self.assertRaisesRegex(Denied,'auth_denied'):a.call('/token?grant_type=refresh_token',data={'refresh_token':'r'})

    def test_verify_is_cached_briefly_per_token(self):
        now=[time.time()];t=token(exp=int(now[0])+3600)
        fake=Fake({('GET','/user'):(200,{'id':USER})});a=SupabaseAuth(URL,'anon-key',request=fake,clock=lambda:now[0])
        a.verify(t);a.verify(t);self.assertEqual(len(fake.calls),1)
        now[0]+=31;a.verify(t);self.assertEqual(len(fake.calls),2)
        a.forget(t);a.verify(t);self.assertEqual(len(fake.calls),3)

    # Traag inloggen (r3, 2026-12-22): login deed /user twee keer (verify + ledenlijst). Het profiel
    # van een zojuist gecontroleerd token wordt hergebruikt; zonder recente controle vraagt user() het zelf.
    def test_user_after_verify_reuses_the_same_user_answer(self):
        now=[time.time()];t=token(exp=int(now[0])+3600)
        fake=Fake({('GET','/user'):(200,{'id':USER,'email':'Anna@Example.nl','user_metadata':{'name':'Anna'}})})
        a=SupabaseAuth(URL,'anon-key',request=fake,clock=lambda:now[0])
        a.verify(t)
        self.assertEqual(a.user(t),{'id':USER,'email':'anna@example.nl','name':'Anna'})
        self.assertEqual(len(fake.calls),1)
        now[0]+=31;a.user(t);self.assertEqual(len(fake.calls),2)       # cache over: vraagt Supabase opnieuw
        a.verify(t);a.forget(t);a.user(t);self.assertEqual(len(fake.calls),4)   # uitgelogd: niet hergebruiken
        a.user('ander-token');self.assertEqual(len(fake.calls),5)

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

    # Browsertest 2026-12-22: signing in before confirming the mail. Supabase says so only with the right password,
    # so telling it reveals nothing to someone without the password.
    def test_login_before_mail_confirmation_says_so(self):
        a,_=self.auth({('POST','/token'):(400,{'error_code':'email_not_confirmed','msg':'Email not confirmed'})})
        with self.assertRaisesRegex(Denied,'email_unconfirmed'):a.call('/token?grant_type=password',data={'email':'a@b.nl','password':'geheim123'})
        a,_=self.auth({('POST','/token'):(400,{'error_code':'email_not_confirmed'})})
        with self.assertRaisesRegex(Denied,'^auth_denied$'):a.call('/token?grant_type=refresh_token',data={'refresh_token':'r'})

    def test_resend_confirmation_mail_is_silent_for_unknown_addresses(self):
        a,f=self.auth({('POST','/resend'):(200,{})})
        self.assertIsNone(a.resend('a@b.nl'));self.assertEqual(f.calls[0]['data'],{'type':'signup','email':'a@b.nl'})
        for status in (400,404,422):
            a,_=self.auth({('POST','/resend'):(status,{})});self.assertIsNone(a.resend('niemand@b.nl'))
        a,_=self.auth({('POST','/resend'):(500,{})})
        with self.assertRaisesRegex(Denied,'auth_unavailable'):a.resend('a@b.nl')
        a,f=self.auth();self.assertIsNone(a.resend('geen-adres'));self.assertEqual(f.calls,[])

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

    # Eindreview 2026-12-20: a refused or failed sign-up must not look like "check your mail".
    def test_signup_failures_are_reported(self):
        for status,body,code in ((429,{'error_code':'over_email_send_rate_limit'},'auth_unavailable'),(500,{},'auth_unavailable'),
                                 (503,{},'auth_unavailable'),(422,{'error_code':'weak_password'},'password_weak'),
                                 (400,{'error_code':'email_address_invalid'},'signup_invalid'),(403,{'error_code':'signup_disabled'},'signup_invalid')):
            a,_=self.auth({('POST','/signup'):(status,body)})
            with self.subTest(status=status),self.assertRaisesRegex(Denied,code):a.signup('a@b.nl','geheim123','Anna')
        for body in ({'error_code':'user_already_exists'},{'error_code':'email_exists'},{'msg':'User already registered'}):
            a,_=self.auth({('POST','/signup'):(422,body)});self.assertIsNone(a.signup('a@b.nl','geheim123','Anna'))

    # 2026-12-22 (Samantha): a second tap within a minute hit Supabase's per-address mail pause. A mail WAS just
    # sent to that address, so "check your mail" is the truth; only the project-wide hourly cap is an outage.
    def test_mail_just_sent_to_this_address_is_not_an_outage(self):
        recent={'error_code':'over_email_send_rate_limit','msg':'For security purposes, you can only request this after 37 seconds.'}
        a,_=self.auth({('POST','/signup'):(429,recent)});self.assertIsNone(a.signup('a@b.nl','geheim123','Anna'))
        a,_=self.auth({('POST','/recover'):(429,recent)});self.assertIsNone(a.recover('a@b.nl'))
        hourly={'error_code':'over_email_send_rate_limit','msg':'email rate limit exceeded'}
        a,_=self.auth({('POST','/signup'):(429,hourly)})
        with self.assertRaisesRegex(Denied,'auth_unavailable'):a.signup('a@b.nl','geheim123','Anna')

    def test_recover_failure_is_reported_but_unknown_address_stays_silent(self):
        for status in (429,500):
            a,_=self.auth({('POST','/recover'):(status,{})})
            with self.assertRaisesRegex(Denied,'auth_unavailable'):a.recover('a@b.nl')
        a,_=self.auth({('POST','/recover'):(200,{})});self.assertIsNone(a.recover('niemand@b.nl'))

    def test_signup_keeps_the_consent_in_the_user_data(self):
        # R7: 18+ and the terms/privacy statement version with the time go along as user data (proof of consent).
        a,f=self.auth({('POST','/signup'):(200,{})})
        a.signup('a@b.nl','geheim123','Anna',{'adult':True,'terms':'AV-v1.1+privacy-v1.1','at':'2026-12-23T10:00:00Z'})
        self.assertEqual(f.calls[0]['data']['data'],{'name':'Anna','adult_18':True,'terms_version':'AV-v1.1+privacy-v1.1','terms_at':'2026-12-23T10:00:00Z'})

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
            def do_POST(self):
                # Read the body first: answering before it is read makes Windows reset the connection
                # (a race: the client then sees a network error, auth_unavailable, instead of the 302).
                self.rfile.read(int(self.headers.get('Content-Length') or 0))
                self.send_response(302);self.send_header('Location','https://example.com/');self.end_headers()
            def log_message(self,*a):pass
        srv=http.server.HTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start()
        try:
            a=SupabaseAuth('http://127.0.0.1:%d'%srv.server_port,'k',proef=True)
            with self.assertRaisesRegex(Denied,'auth_denied'):a.call('/token?grant_type=password',data={'email':'a@b.nl','password':'x'})
        finally:srv.shutdown();srv.server_close()

if __name__=='__main__':unittest.main()
