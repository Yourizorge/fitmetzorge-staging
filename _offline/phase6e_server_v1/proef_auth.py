"""Nagebootste Supabase Auth (GoTrue) voor de lokale online-proef. Alleen 127.0.0.1, alleen nepaccounts.

Doet wat de app van Supabase gebruikt: /signup, /recover, /verify, /token (wachtwoord en refresh),
/logout, GET/PUT /user. Accounts en sessies staan, net als bij Supabase, in auth.users en
auth.sessions van de proefdatabase. "Mails" worden niet verstuurd: de link staat in de console
en is op te vragen via GET /proef/mails (alleen voor de browserproef).
"""
import base64,contextlib,hashlib,hmac,json,secrets,threading,time,uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import psycopg

OWNER_EMAIL='youri@example.invalid'
OWNER_ID='16000000-0000-4000-8000-000000000009'
OWNER_PASSWORD='proef-youri-123'  # public synthetic value for the local proef, not a secret


def _enc(d):return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')


def _hash(password,salt=None):
    salt=salt or secrets.token_bytes(16)
    return salt.hex()+':'+hashlib.scrypt(password.encode(),salt=salt,n=2**14,r=8,p=1).hex()


def _check(password,stored):
    salt,digest=stored.split(':',1)
    return hmac.compare_digest(_hash(password,bytes.fromhex(salt)).split(':',1)[1],digest)


class FakeGoTrue:
    def __init__(self,dsn,app_origin,port=0):
        self.dsn=dsn;self.app_origin=app_origin;self.lock=threading.Lock()
        self._conn=None;self._db_lock=threading.RLock()
        self.links={};self.mails=[];self.refresh={};self.meta={}
        handler=self._handler()
        self.server=ThreadingHTTPServer(('127.0.0.1',port),handler)
        self.base='http://127.0.0.1:%d/auth/v1'%self.server.server_port
        self._ensure_owner()

    @contextlib.contextmanager
    def db(self):
        # One reused connection (a new one costs ~140 ms on Windows, and a login asked four times).
        with self._db_lock:
            c=self._conn
            if c is None or c.closed or getattr(c,'broken',False):c=self._conn=psycopg.connect(self.dsn,autocommit=True)
            yield c

    def _ensure_owner(self):
        with self.db() as c:
            if not c.execute('select 1 from auth.users where id=%s',[OWNER_ID]).fetchone():
                c.execute('insert into auth.users(id,email,encrypted_password,email_confirmed_at) values(%s,%s,%s,now())',[OWNER_ID,OWNER_EMAIL,_hash(OWNER_PASSWORD)])
            c.execute('update auth.users set email_confirmed_at=coalesce(email_confirmed_at,now()) where id=%s',[OWNER_ID])
        self.meta[OWNER_ID]={'name':'Youri'}

    def _user_by_email(self,email):
        with self.db() as c:return c.execute('select id,email,encrypted_password,email_confirmed_at from auth.users where email=%s',[email]).fetchone()

    def _tokens(self,user,session):
        claims={'sub':str(user),'session_id':str(session),'role':'authenticated','aud':'authenticated','iss':self.base,'exp':int(time.time())+3600}
        refresh=secrets.token_urlsafe(24)
        with self.lock:self.refresh[refresh]=(str(user),str(session))
        return {'access_token':_enc({'alg':'none','typ':'JWT'})+'.'+_enc(claims)+'.proef','refresh_token':refresh,'token_type':'bearer','expires_in':3600}

    def _new_session(self,user):
        session=str(uuid.uuid4())
        with self.db() as c:c.execute("insert into auth.sessions(id,user_id,not_after) values(%s,%s,now()+interval '30 days')",[session,user])
        return self._tokens(user,session)

    def _claims(self,token):
        try:
            claims=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'=='))
            if claims['exp']<=time.time():return None
            with self.db() as c:
                live=c.execute('select 1 from auth.sessions where id=%s and user_id=%s and not_after>now()',[claims['session_id'],claims['sub']]).fetchone()
            return claims if live else None
        except Exception:return None

    def _mail(self,kind,email):
        token=secrets.token_hex(28)
        with self.lock:self.links[token]=(kind,email);self.mails.append({'to':email,'type':kind,'link':self.app_origin+'/auth/bevestig?token_hash='+token+'&type='+kind})
        print('[proef-mail] aan %s (%s): %s'%(email,kind,self.mails[-1]['link']),flush=True)

    def _handler(self):
        gt=self
        class H(BaseHTTPRequestHandler):
            def log_message(self,*a):pass
            def reply(self,code,body):
                raw=json.dumps(body).encode();self.send_response(code)
                self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
            def body(self):
                n=int(self.headers.get('Content-Length') or 0)
                try:return json.loads(self.rfile.read(n) or b'{}')
                except ValueError:return {}
            def bearer(self):
                h=self.headers.get('Authorization','')
                return gt._claims(h[7:]) if h.startswith('Bearer ') else None
            def do_GET(self):
                if self.path=='/proef/mails':return self.reply(200,gt.mails)
                if self.path=='/auth/v1/user':
                    c=self.bearer()
                    if not c:return self.reply(401,{'msg':'invalid'})
                    with gt.db() as db:u=db.execute('select id,email from auth.users where id=%s',[c['sub']]).fetchone()
                    return self.reply(200,{'id':str(u[0]),'email':u[1],'role':'authenticated','aud':'authenticated','user_metadata':gt.meta.get(str(u[0]),{})})
                self.reply(404,{})
            def do_PUT(self):
                if self.path!='/auth/v1/user':return self.reply(404,{})
                c=self.bearer();b=self.body();pw=b.get('password')
                if not c:return self.reply(401,{})
                if not isinstance(pw,str) or len(pw)<8:return self.reply(422,{'msg':'weak_password'})
                with gt.db() as db:db.execute('update auth.users set encrypted_password=%s where id=%s',[_hash(pw),c['sub']])
                self.reply(200,{'id':c['sub']})
            def do_POST(self):
                b=self.body();p=self.path
                if p=='/auth/v1/signup':
                    email=str(b.get('email','')).strip().lower()
                    if not gt._user_by_email(email):
                        uid=str(uuid.uuid4())
                        with gt.db() as db:db.execute('insert into auth.users(id,email,encrypted_password) values(%s,%s,%s)',[uid,email,_hash(str(b.get('password','')))])
                        gt.meta[uid]=b.get('data') or {};gt._mail('signup',email)
                    return self.reply(200,{})
                if p=='/auth/v1/recover':
                    email=str(b.get('email','')).strip().lower()
                    if gt._user_by_email(email):gt._mail('recovery',email)
                    return self.reply(200,{})
                if p=='/auth/v1/verify':
                    with gt.lock:link=gt.links.pop(str(b.get('token_hash','')),None)
                    if not link or link[0]!=b.get('type'):return self.reply(403,{'msg':'link_invalid'})
                    u=gt._user_by_email(link[1])
                    with gt.db() as db:db.execute('update auth.users set email_confirmed_at=coalesce(email_confirmed_at,now()) where id=%s',[u[0]])
                    return self.reply(200,gt._new_session(u[0]))
                if p=='/auth/v1/token?grant_type=password':
                    u=gt._user_by_email(str(b.get('email','')).strip().lower())
                    if not u or u[3] is None or not _check(str(b.get('password','')),u[2]):return self.reply(400,{'msg':'invalid_grant'})
                    return self.reply(200,gt._new_session(u[0]))
                if p=='/auth/v1/token?grant_type=refresh_token':
                    with gt.lock:r=gt.refresh.pop(str(b.get('refresh_token','')),None)
                    if not r:return self.reply(400,{'msg':'invalid_grant'})
                    return self.reply(200,gt._tokens(*r))
                if p=='/auth/v1/logout?scope=local':
                    c=self.bearer()
                    if c:
                        with gt.db() as db:db.execute('update auth.sessions set not_after=now() where id=%s',[c['session_id']])
                    return self.reply(204 if c else 401,{})
                self.reply(404,{})
        return H

    def serve(self):threading.Thread(target=self.server.serve_forever,daemon=True).start();return self
