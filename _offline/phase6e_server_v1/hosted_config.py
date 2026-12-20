"""Online stand (FMZ_MODE=hosted): one validated place for every setting.

Local mode (no FMZ_MODE or FMZ_MODE=local) returns None and changes nothing.
Secrets come only from environment values; they never enter repr() or logs.
"""
import dataclasses,os,re,tempfile,uuid
from urllib.parse import urlsplit

REQUIRED=('FMZ_PUBLIC_ORIGIN','FMZ_SUPABASE_URL','FMZ_SUPABASE_ANON_KEY','FMZ_PG_HOST','FMZ_PG_PORT','FMZ_PG_USER',
          'FMZ_PG_PASSWORD','FMZ_PG_DATABASE','FMZ_PG_CA_PEM','FMZ_SESSION_KEY','FMZ_OWNER_ACTOR')
_SUPABASE=re.compile(r'^https://[a-z0-9]{20}\.supabase\.co$')
_LOOPBACK=re.compile(r'^http://127\.0\.0\.1:\d{2,5}$')


@dataclasses.dataclass(frozen=True)
class HostedConfig:
    public_origin:str
    supabase_url:str
    supabase_anon_key:str=dataclasses.field(repr=False)
    pg_host:str=''
    pg_port:int=5432
    pg_user:str=''
    pg_password:str=dataclasses.field(default='',repr=False)
    pg_database:str=''
    pg_ca_file:str=''
    session_key:bytes=dataclasses.field(default=b'',repr=False)
    owner_actor:str=''
    proef:bool=False


def _origin_ok(value,proef):
    if proef and _LOOPBACK.match(value):return True
    parts=urlsplit(value)
    return parts.scheme=='https' and bool(parts.hostname) and parts.path=='' and not parts.query \
        and not parts.fragment and not parts.username and value==parts.scheme+'://'+parts.netloc


def load(environ=None):
    env=os.environ if environ is None else environ
    mode=env.get('FMZ_MODE','local')
    if mode in ('','local'):return None
    if mode!='hosted':raise ValueError('hosted_mode_invalid')
    if env.get('FMZ_LOCAL_ACCOUNTS'):raise ValueError('hosted_local_accounts_refused')
    proef=env.get('FMZ_HOSTED_PROEF')=='1'
    if proef and env.get('RENDER'):raise ValueError('hosted_proef_on_render')
    for var in REQUIRED:
        if not env.get(var):raise ValueError('hosted_'+var[4:].lower()+'_missing')
    origin=env['FMZ_PUBLIC_ORIGIN']
    if not _origin_ok(origin,proef):raise ValueError('hosted_origin_not_https')
    supabase=env['FMZ_SUPABASE_URL']
    if not (_SUPABASE.match(supabase) or (proef and _LOOPBACK.match(supabase))):raise ValueError('hosted_supabase_url_invalid')
    if not re.fullmatch(r'\d{1,5}',env['FMZ_PG_PORT']) or not 0<int(env['FMZ_PG_PORT'])<65536:raise ValueError('hosted_pg_port_invalid')
    if not re.fullmatch(r'[0-9a-fA-F]{64}',env['FMZ_SESSION_KEY']):raise ValueError('hosted_session_key_invalid')
    try:owner=str(uuid.UUID(env['FMZ_OWNER_ACTOR']))
    except ValueError:raise ValueError('hosted_owner_actor_invalid') from None
    if owner!=env['FMZ_OWNER_ACTOR'].lower():raise ValueError('hosted_owner_actor_invalid')
    pem=env['FMZ_PG_CA_PEM']
    if '-----BEGIN CERTIFICATE-----' not in pem:raise ValueError('hosted_pg_ca_pem_invalid')
    fd,path=tempfile.mkstemp(prefix='fmz-ca-',suffix='.crt')
    with os.fdopen(fd,'w',encoding='ascii',newline='') as f:f.write(pem)
    os.chmod(path,0o600)
    return HostedConfig(public_origin=origin,supabase_url=supabase,supabase_anon_key=env['FMZ_SUPABASE_ANON_KEY'],
        pg_host=env['FMZ_PG_HOST'],pg_port=int(env['FMZ_PG_PORT']),pg_user=env['FMZ_PG_USER'],
        pg_password=env['FMZ_PG_PASSWORD'],pg_database=env['FMZ_PG_DATABASE'],pg_ca_file=path,
        session_key=bytes.fromhex(env['FMZ_SESSION_KEY']),owner_actor=owner,proef=proef)
