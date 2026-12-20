"""Supabase Auth (GoTrue) for the online stand. Same call()/verify() surface as LocalTestAuth.

Only <FMZ_SUPABASE_URL>/auth/v1, only https (loopback http only for the local proef),
never follows redirects, answers capped at 64 KiB. Tokens are never logged.
"""
import base64,json,re,ssl,time,urllib.error,urllib.request
from store import Denied,identifier

_EMAIL=re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[A-Za-z]{2,}$')
LINK_TYPES=('signup','recovery','invite','email')
PATHS=('/token?grant_type=password','/token?grant_type=refresh_token','/logout?scope=local')


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise Denied('auth_denied')


def password_ok(password):
    return isinstance(password,str) and 8<=len(password)<=128


class SupabaseAuth:
    def __init__(self,url,anon_key,request=None,clock=time.time,proef=False):
        if not isinstance(url,str) or not (re.fullmatch(r'https://[a-z0-9]{20}\.supabase\.co',url)
                or (proef and re.fullmatch(r'http://127\.0\.0\.1:\d{1,5}',url))):
            raise Denied('auth_url')
        self.base=url+'/auth/v1';self.issuer=self.base
        self._key=anon_key;self.clock=clock
        self._request=request or self._http
    def __repr__(self):return '<SupabaseAuth private configuration>'

    def _http(self,method,path,token,data,headers):
        req=urllib.request.Request(self.base+path,method=method,headers=headers,
            data=None if data is None else json.dumps(data).encode())
        handlers=[_NoRedirect(),urllib.request.ProxyHandler({})]
        if self.base.startswith('https://'):handlers.append(urllib.request.HTTPSHandler(context=ssl.create_default_context()))
        opener=urllib.request.build_opener(*handlers)
        try:
            with opener.open(req,timeout=5) as res:status,raw=res.status,res.read(65537)
        except urllib.error.HTTPError as e:status,raw=e.code,e.read(65537)
        except (OSError,ValueError):raise Denied('auth_denied') from None
        if len(raw)>65536:raise Denied('auth_denied')
        try:body=json.loads(raw) if raw else {}
        except ValueError:body={}
        return status,body if isinstance(body,dict) else {}

    def _send(self,method,path,token=None,data=None):
        headers={'apikey':self._key,'Content-Type':'application/json'}
        if token:headers['Authorization']='Bearer '+token
        return self._request(method,path,token,data,headers)

    def call(self,path,token=None,data=None,method=None):
        if path not in PATHS:raise Denied('auth_denied')
        status,body=self._send(method or 'POST',path,token,data if data is not None else {})
        if not 200<=status<300:raise Denied('auth_denied')
        return body

    def verify(self,token):
        if not isinstance(token,str) or len(token)>16384:raise Denied('auth_binding')
        try:
            # Decoding is not authentication: /user checks the same token at Supabase first.
            claims=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'==='))
            status,user=self._send('GET','/user',token)
            if status!=200:raise ValueError()
            actor=identifier(user['id']);session=identifier(claims['session_id'])
            if claims['sub']!=actor or claims['role']!='authenticated' or claims.get('aud')!='authenticated':raise ValueError()
            if claims['iss']!=self.issuer or type(claims['exp']) is not int or claims['exp']<=self.clock():raise ValueError()
        except (ValueError,KeyError,IndexError,TypeError,Denied):raise Denied('auth_binding') from None
        return {'sub':actor,'session_id':session,'exp':claims['exp']}

    def user(self,token):
        """Profile for the member list: {'id','email','name'} (name from sign-up, else the part before @)."""
        status,user=self._send('GET','/user',token)
        try:
            if status!=200:raise ValueError()
            email=user['email'].strip().lower();name=((user.get('user_metadata') or {}).get('name') or '').strip()
            return {'id':identifier(user['id']),'email':email,'name':(name or email.split('@')[0])[:80]}
        except (ValueError,KeyError,TypeError,AttributeError,Denied):raise Denied('auth_binding') from None

    def signup(self,email,password,name):
        if not (isinstance(email,str) and _EMAIL.match(email) and password_ok(password)
                and isinstance(name,str) and 0<len(name.strip())<=80):raise Denied('signup_invalid')
        self._send('POST','/signup',data={'email':email,'password':password,'data':{'name':name.strip()}})
        return None  # also when the address exists: never reveal who is a member

    def recover(self,email):
        if isinstance(email,str) and _EMAIL.match(email):self._send('POST','/recover',data={'email':email})
        return None

    def verify_link(self,token_hash,kind):
        if kind not in LINK_TYPES:raise Denied('link_type')
        if not isinstance(token_hash,str) or not 10<=len(token_hash)<=512:raise Denied('link_invalid')
        status,body=self._send('POST','/verify',data={'token_hash':token_hash,'type':kind})
        if status!=200 or not body.get('access_token') or not body.get('refresh_token'):raise Denied('link_invalid')
        return {'access_token':body['access_token'],'refresh_token':body['refresh_token']}

    def set_password(self,token,password):
        if not password_ok(password):raise Denied('password_invalid')
        status,_=self._send('PUT','/user',token,{'password':password})
        if status!=200:raise Denied('password_rejected')
        return None
