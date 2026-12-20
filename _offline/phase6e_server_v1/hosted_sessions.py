"""Online login sessions that survive a restart.

The browser only holds a random session id. The database holds sha256(id) and the
Supabase access/refresh tokens, AES-GCM encrypted with FMZ_SESSION_KEY; the row's
id hash is the associated data, so ciphertext copied to another row does not open.
"""
import hashlib,os,secrets,time
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

TTL=2592000  # 30 days


def _hash(sid):return hashlib.sha256(sid.encode()).hexdigest()


class SessionStore:
    def __init__(self,connect,key,clock=time.time,ttl=TTL):
        if not isinstance(key,bytes) or len(key)!=32:raise ValueError('session_key')
        self._connect=connect;self._aes=AESGCM(key);self.clock=clock;self.ttl=ttl
    def __repr__(self):return '<SessionStore>'

    def _enc(self,text,aad):
        nonce=os.urandom(12);return nonce+self._aes.encrypt(nonce,text.encode(),aad.encode())
    def _dec(self,blob,aad):
        blob=bytes(blob);return self._aes.decrypt(blob[:12],blob[12:],aad.encode()).decode()

    def create(self,user_id,access,refresh):
        sid=secrets.token_urlsafe(32);csrf=secrets.token_urlsafe(32);h=_hash(sid)
        with self._connect() as db:
            db.execute('insert into fmz_app_private.sessions(id_hash,user_id,access_enc,refresh_enc,csrf,expires_at) '
                       'values(%s,%s,%s,%s,%s,to_timestamp(%s))',
                       [h,user_id,self._enc(access,h),self._enc(refresh,h),csrf,self.clock()+self.ttl])
        return sid,csrf

    def get(self,sid):
        if not isinstance(sid,str) or not 20<=len(sid)<=128:return None
        h=_hash(sid)
        with self._connect() as db:
            row=db.execute('select user_id,access_enc,refresh_enc,csrf,extract(epoch from expires_at) exp '
                           'from fmz_app_private.sessions where id_hash=%s',[h]).fetchone()
            if not row:return None
            if float(row['exp'])<=self.clock():
                db.execute('delete from fmz_app_private.sessions where id_hash=%s',[h]);return None
        try:access,refresh=self._dec(row['access_enc'],h),self._dec(row['refresh_enc'],h)
        except (InvalidTag,ValueError):return None
        return {'user_id':str(row['user_id']),'access':access,'refresh':refresh,'csrf':row['csrf']}

    def update_tokens(self,sid,access,refresh):
        h=_hash(sid)
        with self._connect() as db:
            db.execute('update fmz_app_private.sessions set access_enc=%s,refresh_enc=%s where id_hash=%s',
                       [self._enc(access,h),self._enc(refresh,h),h])

    def delete(self,sid):
        if not isinstance(sid,str):return
        with self._connect() as db:db.execute('delete from fmz_app_private.sessions where id_hash=%s',[_hash(sid)])

    def purge(self):
        with self._connect() as db:
            return db.execute('delete from fmz_app_private.sessions where expires_at<=to_timestamp(%s)',[self.clock()]).rowcount
