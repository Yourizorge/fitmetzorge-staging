"""Lokale online-proef: de app in online stand (zoals op Render) op deze laptop, zonder Supabase of internet.

    py -3.13 proef_online.py            (of: .\\proef-online.ps1 in de hoofdmap)

- Database: lokale PG, database fmz_staging_lokaal_proef, opgezet met hosted_migrate.py --local-test --apply.
- De app draait als de beperkte gebruiker fmz_app, net als online.
- Inloggen gaat via een nagebootste Supabase Auth (proef_auth.py, alleen 127.0.0.1). Mails worden
  niet verstuurd: de bevestigingslinks staan in deze console.
- Alles is nep: geen echte leden, geen echte sleutels. Youri's proefaccount staat in proef_auth.py.
"""
import hashlib,json,os,pathlib,secrets,subprocess,sys,tempfile
import durable_local as L
import hosted_migrate as M
from proef_auth import FakeGoTrue,OWNER_EMAIL,OWNER_ID,OWNER_PASSWORD

DB='fmz_staging_lokaal_proef'
PORT=int(os.environ.get('FMZ_PROEF_PORT','18795'))
HERE=pathlib.Path(__file__).resolve().parent
FAKE_PEM='-----BEGIN CERTIFICATE-----\nPROEF\n-----END CERTIFICATE-----\n'


def app_password(env):
    """fmz_app's password for the local proef: the same on every start (see hosted_migrate.local_test_app_password)."""
    return M.local_test_app_password(env['PGPASSWORD'])


def prepare(env):
    """Database as Supabase hands it over (auth tables, API roles), then the same migration as online."""
    L.ensure_database(env,DB)
    with L.admin_connect(L.dsn_for(env,DB)) as db:
        for role in ('anon','authenticated','service_role'):
            if not db.execute('select 1 from pg_roles where rolname=%s',[role]).fetchone():db.execute('create role '+role+' nologin')
        db.execute('create schema if not exists auth')
        db.execute('create table if not exists auth.users(id uuid primary key,email text unique not null,encrypted_password text not null,created_at timestamptz not null default now())')
        db.execute('alter table auth.users add column if not exists email_confirmed_at timestamptz')
        db.execute('create table if not exists auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz,created_at timestamptz not null default now())')
    password=app_password(env)
    with tempfile.TemporaryDirectory() as tmp:
        f=pathlib.Path(tmp)/'proef.env'
        f.write_text('\n'.join(['PG_HOST=127.0.0.1','PG_PORT='+str(env.get('PGPORT','5432')),'PG_ADMIN_USER='+env['PGUSER'],
            'ADMIN_DSN_PASSWORD='+env['PGPASSWORD'],'PG_DATABASE='+DB,'PG_CA_FILE=','APP_PASSWORD='+password,'']),encoding='utf-8')
        result=M.run(M.read_env_file(f),apply=True,local_test=True)
    print('[proef] database klaar: %d nieuwe migraties, app-gebruiker fmz_app'%len(result['migrations']),flush=True)
    return password


def proef_foto_key(db):
    """Testronde 4: the photo check said "nu even niet beschikbaar" in the proef (no FMZ_FOTO_KEY). A fixed, fake test key
    per proef database (not a secret, never used online) keeps sealed proef photos readable after a restart. With
    FMZ_PROEF_AI=sim the review uses the fixed rules, so no real AI is called."""
    return hashlib.sha256(('fmz-proef-fotocheck:'+db).encode('utf-8')).hexdigest()


def main():
    env=L.read_env()
    app_password=prepare(env)
    origin='http://127.0.0.1:%d'%PORT
    auth=FakeGoTrue(L.dsn_for(env,DB),origin).serve()
    front_env={k:v for k,v in os.environ.items() if not k.startswith('FMZ_')}
    front_env.update({'FMZ_MODE':'hosted','FMZ_HOSTED_PROEF':'1','PORT':str(PORT),'FMZ_PUBLIC_ORIGIN':origin,
        'FMZ_SUPABASE_URL':auth.base[:-len('/auth/v1')],'FMZ_SUPABASE_ANON_KEY':'proef-anon',
        'FMZ_PG_HOST':'127.0.0.1','FMZ_PG_PORT':str(env.get('PGPORT','5432')),'FMZ_PG_USER':'fmz_app','FMZ_PG_PASSWORD':app_password,
        'FMZ_PG_DATABASE':DB,'FMZ_PG_CA_PEM':FAKE_PEM,'FMZ_SESSION_KEY':secrets.token_hex(32),'FMZ_OWNER_ACTOR':OWNER_ID,
        'FMZ_STRIPE_KEY':'sk_test_proefNietEcht0000','FMZ_FOTO_KEY':proef_foto_key(DB),'FMZ_AI_PROVIDER':os.environ.get('FMZ_PROEF_AI','claude'),'FMZ_PYTHON':sys.executable})
    print('[proef] open %s  —  Youri: %s / %s (nep-account)'%(origin,OWNER_EMAIL,OWNER_PASSWORD),flush=True)
    front=subprocess.Popen(['node','durable_local_front.cjs'],cwd=HERE,env=front_env)
    try:return front.wait()
    except KeyboardInterrupt:front.terminate();return 0


if __name__=='__main__':sys.exit(main())
