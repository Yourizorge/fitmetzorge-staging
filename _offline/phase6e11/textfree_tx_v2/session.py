"""Explicit read-only transaction boundary around the unchanged text-free reader."""
import ctypes as C
import hashlib
import json
import pathlib
import sys
import time

HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[2]
sys.path.insert(0,str(HERE.parent/'textfree_v1'))
import monitor as base
from native import Native
from guard import Stop,save,digest

BEGIN='BEGIN TRANSACTION READ ONLY'
CHECK="""/* fmz6e11:qv2:transaction_identity */ select
current_setting('transaction_read_only'),pg_backend_pid()::text,
transaction_timestamp()::text,pg_current_xact_id_if_assigned()::text,
(select virtualxid from pg_locks where pid=pg_backend_pid()
 and locktype='virtualxid' and granted)::text"""


def sources():
    result=base.sources()
    for p in sorted(HERE.glob('*.py')):
        result[p.relative_to(ROOT).as_posix()]=hashlib.sha256(p.read_bytes()).hexdigest()
    for name in ('jit.py','temporary.py','migration_run.py'):
        p=ROOT/'_offline/phase6e11/access_v1'/name
        result[p.relative_to(ROOT).as_posix()]=hashlib.sha256(p.read_bytes()).hexdigest()
    return result


def identity(rows):
    if len(rows)!=1 or len(rows[0])!=5 or rows[0][0]!='on':
        raise Stop('explicit_readonly_check_failed')
    ro,pid,stamp,xid,virtual=rows[0]
    if not pid.isdigit() or not stamp or not virtual or xid is not None:
        raise Stop('readonly_transaction_identity')
    return {'read_only':ro,'backend_pid':pid,'transaction_started_at':stamp,
            'assigned_xid':xid,'virtual_transaction':virtual}


class Transaction(base.Monitor):
    def __init__(self,db,folder,ledger):
        super().__init__(Native(db),folder,ledger)
        self.raw=db
        fn=db.lib.PQtransactionStatus
        fn.restype,fn.argtypes=C.c_int,[C.c_void_p]
        fn=db.lib.PQbackendPID
        fn.restype,fn.argtypes=C.c_int,[C.c_void_p]
        self.connection_pid=db.lib.PQbackendPID(db.conn)
        self.transaction=None
        self.began=False
        self.rollback_result=None
        self.commands_bound=0
        # Reserve rollback before any action, including failed checks/budget stops.
        ledger.reserve_query()
        ledger.event('rollback_budget_reserved')

    def status(self):
        return self.raw.lib.PQtransactionStatus(self.raw.conn) if self.raw.conn else 4

    def command(self,sql,name,keep=True):
        beginning=sql==BEGIN
        first_check=sql==CHECK and self.transaction is None
        before=self.status()
        if beginning:
            if self.began or before!=0:raise Stop('fresh_connection_required')
            self.began=True
        elif before!=2 or (not first_check and not self.transaction):
            raise Stop('query_outside_verified_readonly_transaction')
        if not beginning and sql!=CHECK and not (
            sql in (base.META,base.STREAM,"set local stats_fetch_consistency='none'") or
            sql.startswith(('/* fmz6e11:qv1:','explain ('))):
            raise Stop('unregistered_readonly_query')
        if self.raw.lib.PQbackendPID(self.raw.conn)!=self.connection_pid:
            raise Stop('connection_identity_changed')
        value=super().command(sql,name,keep)
        after=self.status()
        if after!=2:raise Stop('query_left_explicit_transaction')
        self.commands_bound+=1
        self.ledger.event('protocol_transaction_bound',command=self.ledger.queries,
            sql_sha256=hashlib.sha256(sql.encode()).hexdigest(),before=before,after=after,
            connection_pid=self.connection_pid,
            transaction_sha256=digest(self.transaction) if self.transaction else None)
        return value

    def start_readonly(self):
        self.command(BEGIN,'explicit_readonly_begin')
        rows=self.command(CHECK,'immediate_readonly_confirmation')
        self.transaction=identity(rows)
        save(self.path/'transaction-confirmed.json',self.transaction)
        self.readonly_started=True
        self.command("set local stats_fetch_consistency='none'",'uncached_numeric_metadata')

    def verify_same_transaction(self):
        final=identity(self.measured(CHECK,'transaction_final'))
        if final!=self.transaction:raise Stop('transaction_identity_changed')
        save(self.path/'transaction-final.json',final)

    def rollback(self):
        if self.rollback_result is not None:raise Stop('duplicate_rollback')
        result={'attempted':True,'confirmed':False,'before_status':self.status(),
                'pending_pair':self.pending,'cleanup_allowed':False}
        self.rollback_result=result
        try:
            if not self.raw.conn:raise Stop('rollback_transport_unavailable')
            # Drain a failed libpq result, never replay the failed SQL command.
            started=time.monotonic()
            while True:
                while self.raw.lib.PQisBusy(self.raw.conn):
                    if time.monotonic()-started>3:raise Stop('rollback_drain_timeout')
                    if self.raw.lib.PQconsumeInput(self.raw.conn)!=1:raise Stop('rollback_drain_transport')
                    time.sleep(.001)
                r=self.raw.lib.PQgetResult(self.raw.conn)
                if not r:break
                self.raw.lib.PQclear(r)
            result['drained_status']=self.status()
            self.db.query('ROLLBACK',timeout=5)
            result['after_status']=self.status()
            if result['after_status']!=0:raise Stop('rollback_not_idle')
            result['confirmed']=True
        except Exception as error:
            result['reason']=str(error) if isinstance(error,Stop) else type(error).__name__
        finally:save(self.path/'rollback.json',result)
        return result


def cycle(db,folder,ledger,hosted=False,inject=None):
    monitor=Transaction(db,folder,ledger)
    result={'status':'NO_GO','measurement_cycles':1,'full_database_cycles':0,'queries':0}
    initial=sources()
    save(folder/'adapter-sources.json',initial)
    try:
        monitor.start_readonly()
        if inject=='python':raise Stop('injected_python_failure')
        if inject=='sql':
            monitor.command('/* fmz6e11:qv1:injected */ select 1/0','injected_sql_failure')
        before=json.loads(monitor.measured(base.META,'metadata_before')[0][0])
        if before['readonly']!='on' or before['version']!='170006' or before['history_count']!=40:
            raise Stop('metadata_binding')
        if hosted and (before['instance_sha256']!='d165ac49d4d2aaa4733f7f220c351c99ff09493dace033a726f6fd722a573a15'
            or before['role']!='postgres' or before['database']!='postgres'):
            raise Stop('project_binding')
        tables=monitor.synthetic()
        if inject=='missing_pair':
            monitor.pending='injected_missing_after';raise Stop('missing_measurement_pair')
        after=json.loads(monitor.measured(base.META,'metadata_after')[0][0])
        if after!=before:raise Stop('metadata_drift')
        monitor.verify_same_transaction()
        proof=monitor.close_proof()
        if sources()!=initial:raise Stop('source_changed')
        result.update(status='EXPLICIT_READONLY_CYCLE_PASS',proof=proof,tables=tables,
            metadata_before=before,metadata_after=after,transaction=monitor.transaction,
            member_data='No member tables accessed; explicit read-only transaction; rollback')
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__,
                      phase=monitor.phase,pending_pair=monitor.pending)
    finally:
        result['rollback']=monitor.rollback()
        if not result['rollback']['confirmed']:result['status']='NO_GO'
        result.update(queries=ledger.queries,protocol_bound_commands=monitor.commands_bound)
        db.close()
        result['connection_closed']=not bool(db.conn)
        save(folder/'cycle.json',result)
    return result
