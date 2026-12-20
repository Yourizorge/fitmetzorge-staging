"""Small shared helper for the side stores: online they never create tables, they only check.

Online (FMZ_MODE=hosted) the app's database user has no CREATE rights; hosted_migrate.py
applies every migration once, after Youri's yes. A store that finds its migration missing
or changed refuses to start instead of half-working.
"""
import hashlib,os,re

_SCHEMA=re.compile(r'^[a-z_][a-z0-9_]{0,62}$')


def hosted():
    return os.environ.get('FMZ_MODE')=='hosted'


def sha(path):
    return hashlib.sha256(path.read_bytes().replace(b'\r\n',b'\n')).hexdigest()


def check_applied(connect,schema,migrations):
    if not _SCHEMA.match(schema):raise ValueError('schema')
    with connect() as db:
        exists=db.execute('select 1 from pg_namespace where nspname=%s',[schema]).fetchone()
        rows={} if not exists else {r['name']:r['sha256'] for r in db.execute('select name,sha256 from '+schema+'.migrations').fetchall()}
    for path in migrations:
        if path.name not in rows:raise RuntimeError('hosted_migration_missing:'+schema)
        if rows[path.name]!=sha(path):raise RuntimeError('hosted_migration_changed:'+schema)
    return False
