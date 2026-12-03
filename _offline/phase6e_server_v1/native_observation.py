"""Opt-in durable driver observations; never a server/Auth/WAL admission.

The caller supplies an exclusive immutable Journal and an independent session
inventory. No socket, secret, SQL text, parameter or account content is stored.
Internal startup/Auth/close costs remain unknown, not zero.
"""
import copy
import hashlib
import json
import pathlib
import re
import threading
import uuid

from selected_protocol_terminal import LIFE_KEYS, SQL_KEYS, validate

OPERATIONS = frozenset(('read', 'execute', 'registration12_read',
                       'registration12_write', 'registration12_measure',
                       'selected_rls_read', 'selected_revoked_session'))


class ObservationError(ValueError):
    pass


def need(condition, code):
    if not condition:raise ObservationError(code)


def uid(value):
    try:return type(value) is str and str(uuid.UUID(value)) == value
    except (ValueError,TypeError,AttributeError):return False


def sha(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()


def clean(channel, value):
    need(type(value) is dict, 'event_shape')
    if channel == 'sql':
        complete=value.get('phase') == 'completed'
        need(set(value) == SQL_KEYS | ({'duration_ms'} if complete else set()), 'sql_fields')
        need(value['phase'] in ('started','completed') and uid(value['call_id']), 'sql_identity')
        need(type(value['operation']) is str and value['operation'] in OPERATIONS, 'sql_operation')
        need(type(value['ordinal']) is int and value['ordinal'] > 0 and type(value['confirmed']) is bool, 'sql_scalar')
        need(type(value['template_sha256']) is str and re.fullmatch('[a-f0-9]{64}', value['template_sha256']), 'sql_hash')
        if complete:need(type(value['duration_ms']) is int and value['duration_ms'] >= 0, 'sql_duration')
        else:need(value['confirmed'] is False, 'sql_start')
    else:
        need(channel == 'lifecycle' and set(value) == LIFE_KEYS, 'lifecycle_fields')
        need(value['schema'] == 'native-lifecycle-v1' and uid(value['session_id']), 'lifecycle_identity')
        need(value['event'] in ('connect','close') and value['phase'] in ('lifecycle_started','lifecycle_completed'), 'lifecycle_phase')
        need(type(value['sql_ordinal']) is int and value['sql_ordinal'] >= 0, 'lifecycle_ordinal')
        if value['phase'] == 'lifecycle_started':
            need(value['outcome'] == 'pending' and value['error_category'] is None and value['duration_ms'] is None, 'lifecycle_start')
        else:
            need(type(value['duration_ms']) is int and value['duration_ms'] >= 0, 'lifecycle_duration')
            need((value['outcome'] == 'driver_returned' and value['error_category'] is None) or
                 (value['outcome'] == 'raised' and value['error_category'] in ('interrupt','timeout','io','exception')), 'lifecycle_result')
    return copy.deepcopy(value)


def replay(records, binding, expected_sessions):
    need(type(records) is list and 0<len(records)<=8704, 'record_capacity')
    need(type(binding) is dict and set(binding)=={'run_id','action_id','source_sha256'} and
         uid(binding['run_id']) and uid(binding['action_id']) and
         type(binding['source_sha256']) is str and re.fullmatch('[a-f0-9]{64}',binding['source_sha256']), 'binding')
    sql=[];life=[];state={};previous=None
    for ordinal,row in enumerate(records,1):
        need(type(row) is dict and set(row)=={'binding','ordinal','previous_sha256','channel','event'}, 'record_shape')
        need(row['binding']==binding and type(row['ordinal']) is int and row['ordinal']==ordinal and row['previous_sha256']==previous, 'record_binding')
        channel=row['channel'];event=clean(channel,row['event'])
        sid=event['call_id'] if channel=='sql' else event['session_id']
        if channel=='lifecycle':
            phase=(event['event'],event['phase'])
            if phase==('connect','lifecycle_started'):
                need(sid not in state,'duplicate_connect');state[sid]='connecting'
            elif phase==('connect','lifecycle_completed'):
                need(state.get(sid)=='connecting','connect_order')
                state[sid]='connected' if event['outcome']=='driver_returned' else 'failed'
            elif phase==('close','lifecycle_started'):
                need(state.get(sid)=='connected','close_order');state[sid]='closing'
            else:
                need(state.get(sid)=='closing','close_order');state[sid]='closed'
            life.append(event)
        else:
            need(state.get(sid)=='connected','sql_outside_connection');sql.append(event)
        previous=sha(row)
    result=validate(sql,life,expected_sessions=expected_sessions)
    result['recorded_cross_channel_order_verified']=True
    # These are observed driver events, not original independent server receipts.
    result['cross_channel_order_verified']=False
    result['recorded_event_count']=len(records)
    result['event_chain_sha256']=previous
    return result


def read_original(directory, summary_name, *, expected_binding, expected_sha256, expected_sessions):
    """Verify the original immutable bytes against independently supplied anchors.

    This verifies file/record consistency, not an authenticated producer or server.
    Missing files stay missing. No reconstruction, fallback or network access.
    """
    need(type(expected_binding) is dict and set(expected_binding)=={'run_id','action_id','source_sha256'} and
         uid(expected_binding['run_id']) and uid(expected_binding['action_id']) and
         type(expected_binding['source_sha256']) is str and re.fullmatch('[a-f0-9]{64}',expected_binding['source_sha256']), 'binding')
    prefix='native-'+expected_binding['action_id']
    need(summary_name==prefix+'-summary', 'summary_name')
    requested=pathlib.Path(directory)
    need(requested.is_absolute() and all(not p.is_symlink() and not getattr(p,'is_junction',lambda:False)()
         for p in (requested,*requested.parents)), 'evidence_root')
    root=requested.resolve(strict=True);total=0
    def load(name,digest,maximum=4096):
        nonlocal total
        need(type(digest) is str and re.fullmatch('[a-f0-9]{64}',digest), 'file_hash')
        path=root/(name+'.json')
        need(not path.is_symlink() and not getattr(path,'is_junction',lambda:False)() and path.resolve(strict=True).parent==root, 'file_boundary')
        with path.open('rb') as f:raw=f.read(maximum+1)
        total+=len(raw);need(total<=8*1024*1024,'original_total_capacity')
        need(len(raw)<=maximum and hashlib.sha256(raw).hexdigest()==digest, 'original_file_hash')
        value=json.loads(raw)
        need(sha(value)==digest, 'original_canonical_bytes')
        return value
    summary=load(summary_name,expected_sha256,4*1024*1024)
    need(type(summary) is dict and set(summary)=={'binding','references','observation'} and summary['binding']==expected_binding, 'summary_binding')
    refs=summary['references'];need(type(refs) is list and 0<len(refs)<=8704, 'reference_capacity')
    records=[]
    for i,ref in enumerate(refs,1):
        need(type(ref) is dict and set(ref)=={'name','sha256'} and ref['name']==prefix+'-'+str(i), 'reference_name')
        records.append(load(ref['name'],ref['sha256']))
    result=replay(records,expected_binding,expected_sessions)
    need(summary['observation']==result, 'summary_observation')
    return {'status':'OBSERVATIONS_ONLY','READY':False,'original_bytes_verified':True,
            'producer_verified':False,'execution_allowed':False,'observation':result,
            'summary_sha256':expected_sha256}


class NativeObservation:
    """One source/run/action binding with append-only, readback-checked storage.

    Save is Journal.save (exclusive files + fsync + hash check). Failure taints
    the recorder permanently. Cleanup can still attempt to record its events;
    a failed write is never silently retried under the same evidence filename.
    """
    def __init__(self,journal,*,run_id,action_id,source_sha256,max_events=4096):
        need(uid(run_id) and uid(action_id), 'binding_ids')
        need(type(source_sha256) is str and re.fullmatch('[a-f0-9]{64}',source_sha256), 'binding_source')
        need(type(max_events) is int and 4<=max_events<=8704,'event_capacity')
        need(callable(getattr(journal,'save',None)), 'immutable_journal_required')
        self.journal=journal;self.binding={'run_id':run_id,'action_id':action_id,'source_sha256':source_sha256}
        self.max_events=max_events;self.lock=threading.RLock();self.records=[];self.references=[]
        self.ordinal=0;self.tainted=False;self.finished=False

    def sql(self,event):self._record('sql',event)
    def lifecycle(self,event):self._record('lifecycle',event)

    def _record(self,channel,value):
        with self.lock:
            try:
                need(not self.finished,'observation_finished')
                need(self.ordinal<self.max_events,'event_capacity')
                event=clean(channel,value);self.ordinal+=1
                row={'binding':copy.deepcopy(self.binding),'ordinal':self.ordinal,
                     'previous_sha256':sha(self.records[-1]) if self.records else None,
                     'channel':channel,'event':event}
                name='native-'+self.binding['action_id']+'-'+str(self.ordinal)
                digest=self.journal.save(name,copy.deepcopy(row))
                need(digest==sha(row),'journal_hash')
                self.records.append(row);self.references.append({'name':name,'sha256':digest})
            except BaseException:
                self.tainted=True
                raise

    def finish(self,*,expected_sessions):
        with self.lock:
            try:
                need(not self.finished and not self.tainted,'observation_incomplete')
                result=replay(self.records,self.binding,expected_sessions)
                receipt={'binding':copy.deepcopy(self.binding),'references':copy.deepcopy(self.references),'observation':result}
                digest=self.journal.save('native-'+self.binding['action_id']+'-summary',copy.deepcopy(receipt))
                need(digest==sha(receipt),'journal_hash')
                self.finished=True
                return receipt
            except BaseException:
                self.tainted=True
                raise
