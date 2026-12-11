"""Bounded original-query transport, private readback and numeric pair replay.

No database imports/discovery/default connection. Each explicit call is separately
authorized, precharged and closed. Results remain observations: Auth endpoint
counts are not transaction/delete coverage and numeric WAL is not total WAL.
"""
import ast
import copy
import hashlib
import json
from pathlib import Path
import re
import threading
import uuid

import selected_auth_metadata as M
import selected_security_witness as W

ROOT=Path(__file__).resolve().parents[3]
NATIVE='_offline/phase6e11/endchain_v1/integral_io.py'
AUTH_IO='_offline/phase6e11/endchain_v1/auth_protocol.py'


class MeasurementBlocked(RuntimeError): pass


def need(condition,code):
    if not condition: raise MeasurementBlocked(code)


def raw(value): return (json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n').encode()
def sha(value): return hashlib.sha256(value).hexdigest()


def constant(path,name):
    tree=ast.parse((ROOT/path).read_text(encoding='utf-8'))
    rows=[n for n in tree.body if isinstance(n,ast.Assign) and len(n.targets)==1
          and isinstance(n.targets[0],ast.Name) and n.targets[0].id==name]
    need(len(rows)==1,'measurement_original_query')
    value=ast.literal_eval(rows[0].value)
    need(type(value) is str,'measurement_original_query')
    return value


def query_manifest():
    native=constant(NATIVE,'SNAPSHOT'); managed=constant(AUTH_IO,'STATS')
    # Driver parameter spelling only; retain both source and wire hashes.
    need(native.count('$1')==1,'measurement_parameter_mapping')
    return {
        'auth_metadata':{'source':M.QUERY,'wire':M.QUERY},
        'native_io':{'source':native,'wire':native.replace('$1','%s')},
        'managed_auth_io':{'source':managed,'wire':'select '+managed+' value'},
    }


def sources():
    paths=[str(Path(__file__).resolve().relative_to(ROOT)).replace('\\','/'),NATIVE,AUTH_IO,
           '_offline/phase6e_server_v1/selected_auth_metadata.py',
           '_offline/phase6e_server_v1/protocol.py','_offline/phase6e_server_v1/selected_security_witness.py']
    return {name:sha((ROOT/name).read_bytes()) for name in paths}


class MeasurementCollector:
    def __init__(self, *, binding, registry, identities, slots, query_ids, native_intents, connect,
                 protocol, authorize, verify_sources, expected_sources, charge,
                 record, save_new, read_back):
        need(type(binding) is dict and set(binding)=={'run_id','source_commit','source_sha256','workspace'}
             and M.uid(binding['run_id']) and M.uid(binding['workspace'])
             and re.fullmatch('[a-f0-9]{40}',binding['source_commit'])
             and re.fullmatch('[a-f0-9]{64}',binding['source_sha256']), 'measurement_binding')
        need(type(identities) is dict and set(identities)==M.ROLES, 'measurement_identities')
        for role,claim in identities.items():
            need(type(claim) is dict and set(claim)=={'sub','session_id'} and all(M.uid(v) for v in claim.values()),
                 'measurement_claim')
            M.binding(registry,role,claim['sub'],claim['session_id'])
        need(len({c['sub'] for c in identities.values()})==4 and len({c['session_id'] for c in identities.values()})==4,
             'measurement_distinct_accounts')
        need(type(slots) is dict and 0<len(slots)<=128,'measurement_slots')
        for name,value in slots.items():
            need(type(name) is str and re.fullmatch('[a-z][a-z0-9_]{0,47}',name)
                 and type(value) is dict and set(value)=={'kind','side','pair','role'}
                 and value['kind'] in ('auth_metadata','native_io','managed_auth_io')
                 and value['side'] in ('before','after') and type(value['pair']) is str
                 and re.fullmatch('[a-z][a-z0-9_]{0,47}',value['pair'])
                 and (value['role'] in M.ROLES if value['kind']=='auth_metadata' else value['role'] is None),
                 'measurement_slot')
        pairs={v['pair'] for v in slots.values()}
        for pair in pairs:
            group=[v for v in slots.values() if v['pair']==pair]
            need(len(group)==2 and {v['side'] for v in group}=={'before','after'}
                 and len({(v['kind'],v['role']) for v in group})==1,'measurement_pair_plan')
        need(type(query_ids) is list and 0<len(query_ids)<=128 and len(set(query_ids))==len(query_ids)
             and all(type(v) is str and re.fullmatch('-?[0-9]{1,20}',v) for v in query_ids),'measurement_query_ids')
        native_pairs={v['pair'] for v in slots.values() if v['kind']=='native_io'}
        need(type(native_intents) is dict and set(native_intents)==native_pairs,'measurement_intent_set')
        for intent in native_intents.values():
            need(type(intent) is dict and set(intent)=={'expected_calls','readonly','query_bindings'},'measurement_intent_shape')
            counts=intent['expected_calls']; ro=intent['readonly']; hashes=intent['query_bindings']
            need(type(counts) is dict and 0<len(counts)<=128 and set(counts)<=set(query_ids)
                 and all(type(v) is int and 0<v<=2349 for v in counts.values())
                 and type(ro) is list and len(set(ro))==len(ro) and set(ro)<=set(counts)
                 and type(hashes) is dict and set(hashes)==set(counts)
                 and all(type(v) is str and re.fullmatch('[a-f0-9]{64}',v) for v in hashes.values()),'measurement_call_intent')
        need(expected_sources==sources() and all(callable(v) for v in
             (connect,authorize,verify_sources,charge,record,save_new,read_back)), 'measurement_configuration')
        self.binding=copy.deepcopy(binding); self.registry=copy.deepcopy(registry); self.identities=copy.deepcopy(identities)
        self.slots=copy.deepcopy(slots); self.query_ids=sorted(query_ids); self.queries=query_manifest()
        self.native_intents=copy.deepcopy(native_intents)
        self.connect=connect; self.protocol=protocol; self.authorize=authorize; self.verify_sources=verify_sources
        self.expected_sources=copy.deepcopy(expected_sources); self.charge=charge; self.record=record
        self.save_new=save_new; self.read_back=read_back
        self.lock=threading.Lock(); self.used=set(); self.failed=False; self.results={}; self.connections=[]
        self.configuration=self._configuration()

    def __repr__(self): return '<MeasurementCollector exact-synthetic-scope no-cleanup-authority>'

    def costs(self):
        return {'slots':len(self.slots),'explicit_sql_max':4*len(self.slots),
                'fresh_connections':len(self.slots),'driver_closes':len(self.slots),
                'native_startup_close_sql':None,'internal_auth_sql':None,'full_wal':False}

    def _sources(self):
        need(self.configuration==self._configuration(), 'measurement_configuration_changed')
        need(self.expected_sources==sources() and self.verify_sources(self.binding,self.expected_sources,
             {'connect':self.connect,'protocol':self.protocol}) is True,
             'measurement_sources')

    def _configuration(self):
        return raw({'binding':self.binding,'registry':self.registry,'identities':self.identities,
                    'slots':self.slots,'query_ids':self.query_ids,'native_intents':self.native_intents,'queries':self.queries})

    def _save(self,name,value):
        data=raw(value); need(len(data)<=1048576,'measurement_export_bound')
        need(self.save_new(name,data)==sha(data) and self.read_back(name)==data,'measurement_readback')
        return sha(data)

    def collect(self,slot):
        need(self.lock.acquire(blocking=False),'measurement_parallel')
        conn=db=None; begun=False; primary=None; envelope=None; phase='preflight'
        try:
            need(not self.failed and slot in self.slots and slot not in self.used,'measurement_slot_unavailable')
            plan=self.slots[slot]
            if plan['side']=='after':
                previous=[k for k,v in self.slots.items() if v['pair']==plan['pair'] and v['side']=='before'][0]
                need(previous in self.results,'measurement_before_missing')
                self._original(previous)
            self._sources()
            contract={'slot':slot,'plan':copy.deepcopy(plan),'identities_sha256':sha(raw(self.identities)),
                      'registry_sha256':sha(raw(self.registry)),'native_intents':copy.deepcopy(self.native_intents),
                      'query_ids':list(self.query_ids)}
            need(self.authorize(self.binding,contract,self.costs()) is True,'measurement_not_authorized')
            self.used.add(slot)
            query=self.queries[plan['kind']]
            scope={'query_ids':self.query_ids}
            args=[json.dumps(self.query_ids)] if plan['kind']=='native_io' else None
            if plan['kind']=='auth_metadata':
                role=plan['role']; claim=self.identities[role]; actor=claim['sub']; session=claim['session_id']
                scoped=M.binding(self.registry,role,actor,session); scope={'identity_sha256':M.sha(scoped)}
                args=[scoped['email'],actor,actor,scoped['email'],actor,session,actor,session,actor]
            sample_id=str(uuid.uuid4())
            envelope={'binding':self.binding,'slot':slot,'plan':plan,'sample_id':sample_id,'scope':scope,
                'source_query_sha256':sha(query['source'].encode()),'wire_query_sha256':sha(query['wire'].encode()),
                'contract_sha256':sha(raw(contract)),
                'numeric_intent':copy.deepcopy(self.native_intents.get(plan['pair'])),
                'parameter_mapping':'pg-dollar-to-psycopg-v1' if plan['kind']=='native_io' else 'original-v1'}
            phase='intent'; self._save(sample_id+'-intent.json',{**envelope,'status':'INTENT_ONLY'})
            phase='connect'; self.charge('native_connect',1); self.record({'sample_id':sample_id,'phase':'connect_started'})
            conn=self.connect()
            need(all(c is not conn for c in self.connections),'measurement_connection_reused')
            self.connections.append(conn); self.record({'sample_id':sample_id,'phase':'connect_returned'})
            def observed(event):
                if event['phase']=='started': self.charge('explicit_sql',1)
                self.record(event)
            db=self.protocol.Session(conn,observed,'registration12_measurement',_call_id=sample_id)
            phase='begin'; begun=True; db.execute('BEGIN TRANSACTION READ ONLY')
            phase='read_only'
            need(db.execute('SHOW transaction_read_only').fetchone()=={'transaction_read_only':'on'},'measurement_read_only')
            phase='query'; row=db.execute(query['wire'],args).fetchone()
            phase='shape'
            if plan['kind']=='auth_metadata': value=M.validate(row)
            else:
                need(type(row) is dict and set(row)=={'value'},'measurement_statistics_envelope')
                value=W._stats(row['value'],managed=plan['kind']=='managed_auth_io')
                if plan['kind']=='native_io':
                    need({r['queryid'] for r in value['statements']}<=set(self.query_ids),'measurement_extra_queryid')
            value=copy.deepcopy(value)
        except BaseException as error: primary=error; self.failed=True
        finally:
            if begun and db is not None:
                try: db.execute('ROLLBACK')
                except BaseException as error:
                    self.failed=True
                    if primary is None: primary=error; phase='rollback'
                    else: self.protocol._secondary(primary,'measurement_rollback',error)
            if conn is not None:
                try: self.charge('native_close',1)
                except BaseException as error:
                    self.failed=True
                    if primary is None: primary=error; phase='close_accounting'
                    else: self.protocol._secondary(primary,'measurement_close_accounting',error)
                try: self.protocol._close_observed(conn,self.record,sample_id,db.ordinal if db else 0)
                except BaseException as error:
                    self.failed=True
                    if primary is None: primary=error; phase='close'
                    else: self.protocol._secondary(primary,'measurement_close',error)
            try:
                if primary is not None:
                    if envelope is not None:
                        try: self._save(sample_id+'-failure.json',{**envelope,'status':'INCOMPLETE','phase':phase})
                        except BaseException as error: self.protocol._secondary(primary,'measurement_failure_save',error)
                    raise primary
                self._sources()
                result={**envelope,'value':value,'status':'OBSERVATIONS_ONLY','READY':False,
                        'read_only':True,'rolled_back':True,'driver_close_returned':True,
                        'backend_terminal_proven':False,'all_writes_proven':False,'full_wal':False}
                name=sample_id+'-result.json'; reference=self._save(name,result)
                self.results[slot]={'name':name,'reference':reference,'value':copy.deepcopy(result)}
                return {**result,'reference':reference}
            except BaseException:
                self.failed=True; raise
            finally: self.lock.release()

    def _original(self,slot):
        record=self.results[slot]; data=self.read_back(record['name'])
        need(data==raw(record['value']) and sha(data)==record['reference'],'measurement_original_changed')
        return copy.deepcopy(record['value'])

    def pair(self,name):
        need(self.lock.acquire(blocking=False),'measurement_parallel')
        try:
            need(not self.failed,'measurement_failed'); self._sources()
            slots={v['side']:k for k,v in self.slots.items() if v['pair']==name}
            need(set(slots)=={'before','after'} and all(k in self.results for k in slots.values()),'measurement_pair_incomplete')
            before=self._original(slots['before']); after=self._original(slots['after'])
            need(before['scope']==after['scope'] and before['source_query_sha256']==after['source_query_sha256']
                 and before['wire_query_sha256']==after['wire_query_sha256'],'measurement_pair_binding')
            kind=before['plan']['kind']; result=None
            if kind=='native_io':
                intent=self.native_intents[name]
                expected_calls=intent['expected_calls']; readonly=intent['readonly']; query_bindings=intent['query_bindings']
                need(type(expected_calls) is dict and 0<len(expected_calls)<=128
                     and set(expected_calls)<=set(self.query_ids)
                     and all(type(v) is int and 0<v<=2349 for v in expected_calls.values())
                     and type(readonly) is list and len(set(readonly))==len(readonly) and set(readonly)<=set(expected_calls)
                     and type(query_bindings) is dict and set(query_bindings)==set(expected_calls)
                     and all(type(v) is str and re.fullmatch('[a-f0-9]{64}',v) for v in query_bindings.values()),
                     'measurement_call_intent')
                a={r['queryid']:r for r in before['value']['statements']}; b={r['queryid']:r for r in after['value']['statements']}
                need(set(a)<=set(b),'measurement_disappeared_counter')
                for key in set(b)-set(expected_calls):
                    need(key in a and a[key]==b[key], 'measurement_unplanned_query_activity')
                for key,row in a.items():
                    nxt=b[key]
                    need(row['since']==nxt['since'] and all(nxt[k]>=row[k] for k in ('calls','temp_written','temp_read','exec_ms'))
                         and all(int(nxt[k])>=int(row[k]) for k in ('wal','wal_records','wal_fpi')), 'measurement_regressed_counter')
                result=W._load('io',W.source_bindings()).delta(before['value'],after['value'],expected_calls,readonly)
            elif kind=='managed_auth_io':
                result=W._load('auth_io',W.source_bindings()).difference(before['value'],after['value'])
            else:
                result={'before':before['value'],'after':after['value'],
                        'delete_transaction_proven':False,'unexpected_writes':None}
            # Missing coverage can never be promoted to Consumer._proof complete.
            return {'binding':self.binding,'pair':name,'kind':kind,'status':'OBSERVATIONS_ONLY',
                    'measurement_pair_complete':True,'before_reference':self.results[slots['before']]['reference'],
                    'after_reference':self.results[slots['after']]['reference'],'replayed':result,
                    'READY':False,'full_wal':False,'all_writes_proven':False,'backend_terminal_proven':False}
        except BaseException:
            self.failed=True; raise
        finally: self.lock.release()
