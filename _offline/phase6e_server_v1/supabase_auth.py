"""Supabase Auth (GoTrue) for the online stand. Same call()/verify() surface as LocalTestAuth.

Only <FMZ_SUPABASE_URL>/auth/v1, only https (loopback http only for the local proef),
never follows redirects, answers capped at 64 KiB. Tokens are never logged.
"""
import base64,hashlib,json,re,ssl,threading,time,urllib.error,urllib.request
from store import Denied,identifier

_EMAIL=re.compile(r'^[^@\s]{1,64}@[^@\s]{1,190}\.[A-Za-z]{2,}$')
LINK_TYPES=('signup','recovery','invite','email')
PATHS=('/token?grant_type=password','/token?grant_type=refresh_token','/logout?scope=local')


# A verified token is trusted for this long without asking Supabase again (each request otherwise makes
# several /user calls). Revocation can therefore lag by at most this many seconds; logout forgets the token.
VERIFY_CACHE_SECONDS=30
VERIFY_CACHE_MAX=5000


def _outage(status):
    """Supabase overloaded or down (5xx, 429): try again later, never sign the member out."""
    return status==429 or status>=500


def _mail_just_sent(status,body):
    """Supabase's pause per address ("For security purposes, you can only request this after N seconds"):
    a mail was sent to this address less than a minute ago, so "check your mail" is true. Not the hourly cap."""
    return (status==429 and str(body.get('error_code') or '')=='over_email_send_rate_limit'
            and 'for security purposes' in str(body.get('msg') or body.get('message') or '').lower())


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
        self._verified={};self._lock=threading.Lock()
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
        except (OSError,ValueError):raise Denied('auth_unavailable') from None   # network: not a verdict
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
        if _outage(status):raise Denied('auth_unavailable')
        if not 200<=status<300:
            # Only with the right password does Supabase say the address is not confirmed yet: safe to tell.
            if path=='/token?grant_type=password' and isinstance(body,dict) and str(body.get('error_code') or '')=='email_not_confirmed':raise Denied('email_unconfirmed')
            raise Denied('auth_denied')
        return body

    def verify(self,token):
        if not isinstance(token,str) or len(token)>16384:raise Denied('auth_binding')
        key=hashlib.sha256(token.encode()).hexdigest();now=self.clock()
        with self._lock:
            hit=self._verified.get(key)
            if hit and hit[0]>now and hit[1]['exp']>now:return dict(hit[1])
        claims,user=self._verify(token)
        with self._lock:
            if len(self._verified)>=VERIFY_CACHE_MAX:self._verified.clear()
            self._verified[key]=(now+VERIFY_CACHE_SECONDS,claims,user)
        return dict(claims)
    def forget(self,token):
        """Drop a token from the short verify cache (logout)."""
        if isinstance(token,str):
            with self._lock:self._verified.pop(hashlib.sha256(token.encode()).hexdigest(),None)
    def _verify(self,token):
        try:
            # Decoding is not authentication: /user checks the same token at Supabase first.
            claims=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'==='))
            status,user=self._send('GET','/user',token)
            if _outage(status):raise Denied('auth_unavailable')
            if status!=200:raise ValueError()
            actor=identifier(user['id']);session=identifier(claims['session_id'])
            if claims['sub']!=actor or claims['role']!='authenticated' or claims.get('aud')!='authenticated':raise ValueError()
            if claims['iss']!=self.issuer or type(claims['exp']) is not int or claims['exp']<=self.clock():raise ValueError()
        except Denied as e:
            raise Denied('auth_unavailable' if str(e)=='auth_unavailable' else 'auth_binding') from None
        except (ValueError,KeyError,IndexError,TypeError):raise Denied('auth_binding') from None
        return {'sub':actor,'session_id':session,'exp':claims['exp']},user

    def user(self,token):
        """Profile for the member list: {'id','email','name'} (name from sign-up, else the part before @).
        Right after verify() of the same token (login) its /user answer is reused: one Supabase call less."""
        user=None
        if isinstance(token,str):
            key=hashlib.sha256(token.encode()).hexdigest();now=self.clock()
            with self._lock:hit=self._verified.get(key)
            if hit and hit[0]>now and hit[1]['exp']>now:user=hit[2]
        status,user=(200,user) if user is not None else self._send('GET','/user',token)
        try:
            if status!=200:raise ValueError()
            email=user['email'].strip().lower();name=((user.get('user_metadata') or {}).get('name') or '').strip()
            return {'id':identifier(user['id']),'email':email,'name':(name or email.split('@')[0])[:80]}
        except (ValueError,KeyError,TypeError,AttributeError,Denied):raise Denied('auth_binding') from None

    def signup(self,email,password,name,consent=None):
        if not (isinstance(email,str) and _EMAIL.match(email) and password_ok(password)
                and isinstance(name,str) and 0<len(name.strip())<=80):raise Denied('signup_invalid')
        meta={'name':name.strip()}
        if consent:   # R7: proof of 18+ and the accepted terms/privacy statement version, with the time
            meta.update({'adult_18':consent.get('adult') is True,'terms_version':str(consent.get('terms') or '')[:60],'terms_at':str(consent.get('at') or '')[:40]})
        status,body=self._send('POST','/signup',data={'email':email,'password':password,'data':meta})
        if _mail_just_sent(status,body):return None
        if _outage(status):raise Denied('auth_unavailable')   # incl. the mail-sending limit: try later
        if 200<=status<300:return None
        code=str(body.get('error_code') or '');text=str(body.get('msg') or body.get('message') or '').lower()
        if code in ('user_already_exists','email_exists') or 'already registered' in text:
            return None  # the address exists: never reveal who is a member
        if code=='weak_password':raise Denied('password_weak')
        raise Denied('signup_invalid')

    def recover(self,email):
        if isinstance(email,str) and _EMAIL.match(email):
            status,body=self._send('POST','/recover',data={'email':email})
            if _mail_just_sent(status,body):return None
            if _outage(status):raise Denied('auth_unavailable')
        return None

    def resend(self,email):
        """Send the sign-up confirmation mail again. Silent for unknown or already confirmed addresses."""
        if isinstance(email,str) and _EMAIL.match(email):
            status,body=self._send('POST','/resend',data={'type':'signup','email':email})
            if _mail_just_sent(status,body):return None
            if _outage(status):raise Denied('auth_unavailable')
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
