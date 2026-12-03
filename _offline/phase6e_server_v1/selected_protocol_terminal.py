"""Offline native event observation validator, NOT a full terminal/admission gate.

Consumes original recorded streams supplied by the caller. It cannot authenticate
their producer, see internal SQL, or infer server commit/rollback or resource
absence from a driver return. Missing/unpaired records are rejected, never filled.
"""
import hashlib
import re
import uuid


class ProtocolObservationError(ValueError):
    pass


def need(condition, code):
    if not condition:raise ProtocolObservationError(code)


def _uuid(value):
    try:return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError,TypeError,AttributeError):return False


SQL_KEYS={'call_id','operation','ordinal','template_sha256','confirmed','phase'}
LIFE_KEYS={'schema','session_id','event','phase','outcome','error_category','duration_ms','sql_ordinal'}
TERMINALS={hashlib.sha256(q.encode()).hexdigest():q for q in ('BEGIN','COMMIT','ROLLBACK')}


def validate(sql_events, lifecycle_events, *, expected_sessions):
    """Strict recorded-pair validation; expected inventory is externally supplied.

    Streams retain their own order, not a fabricated cross-channel time order.
    A successful result always remains OBSERVATIONS_ONLY and READY=false.
    """
    need(type(expected_sessions) is list and 0<len(expected_sessions)<=128 and
         all(_uuid(s) for s in expected_sessions) and len(set(expected_sessions))==len(expected_sessions),
         'session_inventory')
    need(type(sql_events) is list and len(sql_events)<=8192 and
         type(lifecycle_events) is list and len(lifecycle_events)<=512,'event_capacity')
    sql={s:[] for s in expected_sessions};life={s:[] for s in expected_sessions}
    for row in lifecycle_events:
        need(type(row) is dict and set(row)==LIFE_KEYS,'lifecycle_shape')
        need(row['schema']=='native-lifecycle-v1' and type(row['session_id']) is str and
             row['session_id'] in life,'lifecycle_session')
        need(row['event'] in ('connect','close') and row['phase'] in
             ('lifecycle_started','lifecycle_completed'),'lifecycle_category')
        need(type(row['sql_ordinal']) is int and row['sql_ordinal']>=0 and
             (row['event']!='connect' or row['sql_ordinal']==0),'lifecycle_sql_ordinal')
        if row['phase']=='lifecycle_started':
            need(row['outcome']=='pending' and row['error_category'] is None and
                 row['duration_ms'] is None,'lifecycle_start')
        else:
            need(type(row['duration_ms']) is int and row['duration_ms']>=0,'lifecycle_duration')
            need((row['outcome']=='driver_returned' and row['error_category'] is None) or
                 (row['outcome']=='raised' and row['error_category'] in
                  ('interrupt','timeout','io','exception')),'lifecycle_result')
        life[row['session_id']].append(row)
    for row in sql_events:
        need(type(row) is dict and row.get('phase') in ('started','completed'),'sql_shape')
        completed=row['phase']=='completed'
        need(set(row)==SQL_KEYS|({'duration_ms'} if completed else set()),'sql_shape')
        need(type(row['call_id']) is str and row['call_id'] in sql,'sql_session')
        need(type(row['ordinal']) is int and row['ordinal']>0 and
             type(row['confirmed']) is bool,'sql_scalar')
        need(type(row['operation']) is str and 0<len(row['operation'])<=128 and
             type(row['template_sha256']) is str and
             re.fullmatch('[a-f0-9]{64}',row['template_sha256']) is not None,'sql_identity')
        if completed:need(type(row['duration_ms']) is int and row['duration_ms']>=0,'sql_duration')
        else:need(row['confirmed'] is False,'sql_start_confirmed')
        sql[row['call_id']].append(row)
    sessions=[];dispatches=0
    for session_id in expected_sessions:
        lifecycle=life[session_id];events=sql[session_id]
        need(len(lifecycle)>=2,'lifecycle_pair_missing')
        need([(r['event'],r['phase']) for r in lifecycle[:2]]==
             [('connect','lifecycle_started'),('connect','lifecycle_completed')],'connect_pair')
        connected=lifecycle[1]['outcome']=='driver_returned'
        if not connected:
            need(len(lifecycle)==2 and not events,'failed_connect_extra_events')
            sessions.append({'session_id':session_id,'connect':'raised','close':'not_observed',
                             'commit':'not_dispatched','rollback':'not_dispatched',
                             'sql_dispatches':0,'unconfirmed_dispatches':0})
            continue
        need(len(lifecycle)==4 and [(r['event'],r['phase']) for r in lifecycle[2:]]==
             [('close','lifecycle_started'),('close','lifecycle_completed')],'close_pair')
        need(len(events)%2==0,'sql_pair_missing')
        need(lifecycle[2]['sql_ordinal']==lifecycle[3]['sql_ordinal']==len(events)//2,
             'sql_close_inventory')
        completed=[];operation=None
        for offset in range(0,len(events),2):
            start,end=events[offset:offset+2];ordinal=offset//2+1
            need(start['phase']=='started' and end['phase']=='completed' and
                 start['ordinal']==end['ordinal']==ordinal,'sql_pair_order')
            need(all(start[k]==end[k] for k in ('call_id','operation','template_sha256')),'sql_pair_binding')
            if operation is None:operation=start['operation']
            need(start['operation']==operation,'sql_operation_changed')
            completed.append(end)
        commit='not_dispatched';rollback='not_dispatched';must_rollback=False;closed=False
        for index,row in enumerate(completed):
            command=TERMINALS.get(row['template_sha256'],'SQL')
            need(not closed,'sql_after_rollback')
            if index==0:need(command=='BEGIN','begin_missing')
            else:need(command!='BEGIN','nested_begin')
            if must_rollback:need(command=='ROLLBACK','rollback_missing')
            if command=='COMMIT':
                need(commit=='not_dispatched' and rollback=='not_dispatched','duplicate_commit')
                commit='driver_returned' if row['confirmed'] else 'unknown'
                # An observer exception after a returned COMMIT can cause the
                # existing context manager to attempt ROLLBACK. Never reinterpret
                # that rollback as undoing a possibly committed transaction.
                must_rollback=True
            elif command=='ROLLBACK':
                rollback='driver_returned' if row['confirmed'] else 'unknown';closed=True
            elif not row['confirmed']:must_rollback=True
        if completed:
            need(commit!='not_dispatched' or rollback!='not_dispatched','transaction_terminal_missing')
            if commit=='unknown':need(rollback!='not_dispatched','rollback_missing')
        dispatches+=len(completed)
        sessions.append({'session_id':session_id,'connect':'driver_returned',
                         'close':lifecycle[3]['outcome'],'commit':commit,'rollback':rollback,
                         'sql_dispatches':len(completed),
                         'unconfirmed_dispatches':sum(not r['confirmed'] for r in completed)})
    return {'status':'OBSERVATIONS_ONLY','READY':False,'sessions':sessions,
            'recorded_sql_dispatches':dispatches,'recorded_lifecycle_events':len(lifecycle_events),
            'recorded_pairs_complete':True,'server_commit_confirmed':None,
            'server_rollback_confirmed':None,'server_resource_absence_confirmed':None,
            'internal_sql_commands':None,'auth_complete':False,'wal_complete':False,
            'producer_verified':False,'cross_channel_order_verified':False,
            'full_terminal_verified':False,'execution_allowed':False}
