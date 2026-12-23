"""Zet de tabellen van de app veilig op Supabase en maakt de beperkte app-gebruiker fmz_app.

    py -3.13 hosted_migrate.py --env-file <pad>            # alleen tonen wat er zou gebeuren
    py -3.13 hosted_migrate.py --env-file <pad> --apply    # echt uitvoeren

Het env-bestand maakt Youri zelf (in _lokaal, buiten git) met: PG_HOST, PG_PORT, PG_ADMIN_USER,
ADMIN_DSN_PASSWORD, PG_DATABASE, PG_CA_FILE, APP_PASSWORD. Waarden uit dat bestand worden nooit
geprint. De verbinding is altijd TLS met verify-full tegen PG_CA_FILE; alleen --local-test
(voor de tests) staat een loopback-database zonder TLS toe.

Online maakt de app zelf niets aan (FMZ_MODE=hosted): dit commando doet het eenmalig, als beheerder.
"""
import argparse,base64,hashlib,hmac,json,os,pathlib,sys
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from psycopg.rows import dict_row

HERE=pathlib.Path(__file__).resolve().parent
APP_ROLE='fmz_app'


def local_test_app_password(admin_password):
    """Only for the local PG on this laptop (proef_online.py, test_hosted_migrate.py): fmz_app is a role of the
    whole cluster, so a new random password per start locked a proef that was already running out of new
    connections (503 on the first Agenda load, testronde 4). Derived from the local admin password: the same
    on every start, never the admin password itself. Online APP_PASSWORD always comes from Youri's env file."""
    digest=hmac.new(str(admin_password).encode('utf-8'),b'fmz-proef-fmz_app-v1',hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).decode('ascii').rstrip('=')
INTEGRATION_SCHEMA='fmz6e_integration_private'
# Schemas the app reads and writes as itself (sessions, member list and the sidecar stores).
APP_SCHEMAS=('fmz_app_private','fmz_achieve_local','fmz_billing_local','fmz_cijfers_local','fmz_coach_local','fmz_directory_local',
             'fmz_fotocheck_local','fmz_geld_local','fmz_growth_local','fmz_member_local','fmz_youri_local')
NEEDED=('PG_HOST','PG_PORT','PG_ADMIN_USER','ADMIN_DSN_PASSWORD','PG_DATABASE','PG_CA_FILE','APP_PASSWORD')
LOOPBACK=('127.0.0.1','localhost','::1')


class Refused(Exception):
    """A reason code that is safe to print (never contains a value from the env file)."""


def read_env_file(path):
    values={}
    try:text=pathlib.Path(path).read_text(encoding='utf-8-sig')
    except OSError:raise Refused('env_file_unreadable') from None
    for line in text.splitlines():
        line=line.strip()
        if line and not line.startswith('#') and '=' in line:
            k,v=line.split('=',1);values[k.strip()]=v.strip()
    missing=[k for k in NEEDED if k not in values]
    if missing:raise Refused('env_missing:'+','.join(missing))
    for k in ('PG_HOST','PG_ADMIN_USER','ADMIN_DSN_PASSWORD','PG_DATABASE','APP_PASSWORD'):
        if not values[k]:raise Refused('env_empty:'+k)
    if len(values['APP_PASSWORD'])<16:raise Refused('app_password_too_short')
    return values


def admin_dsn(env,local_test=False):
    host=env['PG_HOST'].lower()
    try:port=int(env['PG_PORT'])
    except ValueError:raise Refused('port_invalid') from None
    if local_test:
        if host not in LOOPBACK:raise Refused('local_test_loopback_only')
        return make_conninfo(host='127.0.0.1',hostaddr='127.0.0.1',port=port,user=env['PG_ADMIN_USER'],password=env['ADMIN_DSN_PASSWORD'],
                             dbname=env['PG_DATABASE'],sslmode='disable',connect_timeout=10)
    if not (host.endswith('.supabase.com') or host.endswith('.supabase.co')):raise Refused('host_not_supabase')
    ca=env['PG_CA_FILE']
    if not ca or not pathlib.Path(ca).is_file():raise Refused('ca_file_missing')
    return make_conninfo(host=host,port=port,user=env['PG_ADMIN_USER'],password=env['ADMIN_DSN_PASSWORD'],dbname=env['PG_DATABASE'],
                         sslmode='verify-full',sslrootcert=ca,connect_timeout=10)


def grant_plan(database):
    """(description, statement) pairs; the password never appears in a description."""
    q=sql.Identifier
    out=[('grant connect on database to fmz_app',sql.SQL('grant connect on database {} to {}').format(q(database),q(APP_ROLE))),
         ('grant fmz6e_integration_server to fmz_app (set only, no inherit)',
          sql.SQL('grant fmz6e_integration_server to {} with inherit false, set true').format(q(APP_ROLE)))]
    for s in APP_SCHEMAS:
        out+=[('usage on schema '+s+' to fmz_app',sql.SQL('grant usage on schema {} to {}').format(q(s),q(APP_ROLE))),
              ('select, insert, update, delete on tables in '+s+' to fmz_app',
               sql.SQL('grant select, insert, update, delete on all tables in schema {} to {}').format(q(s),q(APP_ROLE))),
              ('usage on sequences in '+s+' to fmz_app',sql.SQL('grant usage, select on all sequences in schema {} to {}').format(q(s),q(APP_ROLE)))]
    # Store.bind checks the Supabase session through session_live (security definer, yes/no only):
    # Supabase owns schema auth, so a grant there is silently skipped.
    out+=[('execute on '+INTEGRATION_SCHEMA+'.session_live to fmz_app',
           sql.SQL('grant execute on function {}.session_live(uuid,uuid) to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE)))]
    # Primary-workspace lookup for the coach store: read only, three columns (hosted_backend.PrimaryLookup).
    out+=[('usage on schema '+INTEGRATION_SCHEMA+' to fmz_app',sql.SQL('grant usage on schema {} to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE))),
          ('select (id, member_id, fixture_run) on '+INTEGRATION_SCHEMA+'.workspaces to fmz_app',
           sql.SQL('grant select (id, member_id, fixture_run) on {}.workspaces to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE))),
          # Row security is on for workspaces; this policy only lets fmz_app see rows, the column grant above keeps it to 3 columns.
          ('row policy app_primary_lookup (select, fmz_app) on '+INTEGRATION_SCHEMA+'.workspaces',
           sql.SQL('drop policy if exists app_primary_lookup on {}.workspaces').format(q(INTEGRATION_SCHEMA))),
          ('',sql.SQL('create policy app_primary_lookup on {}.workspaces for select to {} using (true)').format(q(INTEGRATION_SCHEMA),q(APP_ROLE))),
          ('execute on '+INTEGRATION_SCHEMA+'.provision_member to fmz_app',
           sql.SQL('grant execute on function {}.provision_member to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE))),
          # AVG (R7): export and wipe of one member (privacy_v1/privacy_store.py; migration 20261223120000_privacy_wipe.sql).
          ('execute on '+INTEGRATION_SCHEMA+'.member_export to fmz_app',
           sql.SQL('grant execute on function {}.member_export(uuid) to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE))),
          ('execute on '+INTEGRATION_SCHEMA+'.member_wipe to fmz_app',
           sql.SQL('grant execute on function {}.member_wipe(uuid) to {}').format(q(INTEGRATION_SCHEMA),q(APP_ROLE)))]
    return out


def ensure_app_role(db,password):
    exists=db.execute('select rolsuper from pg_roles where rolname=%s',[APP_ROLE]).fetchone()
    if exists and exists['rolsuper'] is not False:raise Refused('app_role_is_superuser')
    # Supabase refuses ALTER ROLE ... NOSUPERUSER from postgres, so an existing role is checked above instead.
    attrs=sql.SQL(('' if exists else 'nosuperuser ')+'login noinherit nocreatedb nocreaterole nobypassrls noreplication password {}').format(sql.Literal(password))
    db.execute(sql.SQL('alter role {} with ' if exists else 'create role {} ').format(sql.Identifier(APP_ROLE))+attrs)


def apply_sidecars(dsn):
    """Each sidecar store creates its own schema in its constructor (ensure) when not hosted."""
    import durable_local as L
    previous=os.environ.pop('FMZ_MODE',None)
    try:L.sidecar_stores(dsn,{})
    finally:
        if previous is not None:os.environ['FMZ_MODE']=previous


def run(env,apply=False,local_test=False):
    import durable_local as L
    dsn=admin_dsn(env,local_test)
    grants=grant_plan(env['PG_DATABASE'])
    with psycopg.connect(dsn,autocommit=True,row_factory=dict_row) as db:
        pending=L.pending_migrations(db)
        if not apply:
            return {'applied':False,'migrations':pending,'schemas':list(APP_SCHEMAS),
                    'role':APP_ROLE+' (login, noinherit, no create rights)','grants':[d for d,_ in grants if d]}
        L.migration_bookkeeping(db)
        done=L.apply_migrations(db)
    apply_sidecars(dsn)
    with psycopg.connect(dsn,autocommit=True,row_factory=dict_row) as db:
        missing=[s for s in APP_SCHEMAS if not db.execute('select 1 from pg_namespace where nspname=%s',[s]).fetchone()]
        if missing:raise Refused('schema_missing:'+','.join(missing))
        with db.transaction():
            ensure_app_role(db,env['APP_PASSWORD'])
            for _,statement in grants:db.execute(statement)
    return {'applied':True,'migrations':done,'schemas':list(APP_SCHEMAS),'role':APP_ROLE,'grants':len(grants)}


def main(argv=None):
    p=argparse.ArgumentParser(description='Tabellen en app-gebruiker op Supabase zetten (alleen met --apply echt).')
    p.add_argument('--env-file',required=True)
    p.add_argument('--apply',action='store_true')
    p.add_argument('--local-test',action='store_true',help='alleen voor tests: loopback-database zonder TLS')
    args=p.parse_args(argv)
    try:
        env=read_env_file(args.env_file)
        result=run(env,apply=args.apply,local_test=args.local_test)
    except Refused as e:
        print(json.dumps({'error':str(e)}));return 2
    except psycopg.Error as e:
        # Never print the message: it can contain the host or user. The SQL state is enough.
        print(json.dumps({'error':type(e).__name__,'sqlstate':getattr(e,'sqlstate',None)}));return 2
    print(json.dumps(result,ensure_ascii=False));return 0


if __name__=='__main__':sys.exit(main())
