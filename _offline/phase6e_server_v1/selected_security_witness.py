"""Offline original-file and numeric-IO adapter. Never opens a connection.

Reuses existing original-byte readers and numeric delta functions. This is NOT a
complete security gate: source admission, Auth row effects, protected control and
producer terminality cannot be inferred from hashes or query statistics.
"""
import copy
import hashlib
import importlib.util
import json
import math
import pathlib
import re
import sys
import uuid

ROOT=pathlib.Path(__file__).resolve().parents[2]
PREFIX='_offline/phase6e11/endchain_v1/'
MODULES={
    'files':PREFIX+'admission_budget_bootstrap_prefix.py',
    'originals':PREFIX+'quota_candidate_v1/runtime_exported_terminal.py',
    'io':PREFIX+'integral_io.py',
    'auth_io':PREFIX+'auth_protocol.py',
}
SHA=re.compile('[a-f0-9]{64}')
QID=re.compile('-?[0-9]{1,20}')
KINDS={'native_io','managed_auth_io','io_intent','security_receipt'}


class WitnessBlocked(ValueError):pass


def need(condition,code):
    if not condition:raise WitnessBlocked(code)


def digest(raw):return hashlib.sha256(raw).hexdigest()


def source_bindings():
    paths=[*MODULES.values(),'_offline/phase6e_server_v1/selected_security_witness.py',
           '_offline/phase6e_server_v1/test_selected_security_witness.py']
    return {p:digest((ROOT/p).read_bytes()) for p in paths}


def _load(key,expected):
    path=ROOT/MODULES[key];raw=path.read_bytes()
    need(expected.get(MODULES[key])==digest(raw),'witness_source_changed')
    name='_fmz_selected_witness_'+key+'_'+digest(raw)
    module=sys.modules.get(name)
    if module is None:
        # Fixed repository source only, never code from evidence/artifacts.
        spec=importlib.util.spec_from_file_location(name,path)
        module=importlib.util.module_from_spec(spec);sys.modules[name]=module
        try:exec(compile(raw,str(path),'exec'),module.__dict__)
        except BaseException:sys.modules.pop(name,None);raise
    return module


def _integer(value):return type(value) is int and value>=0


def _time(value):
    return type(value) is str and 0<len(value)<=128 and re.fullmatch('[0-9Tt:.+ Z-]+',value)


def _stats(value,managed=False):
    keys={'reset','dealloc','statements','track_utility'} if managed else {'reset','dealloc','statements','background','health'}
    need(type(value) is dict and set(value)==keys,'statistics_shape')
    need(_time(value['reset']) and _integer(value['dealloc']),'statistics_epoch')
    need(type(value['statements']) is list and len(value['statements'])<=1024,'statistics_bound')
    if managed:need(value['track_utility']=='on','utility_tracking')
    else:
        bg=value['background'];health=value['health']
        need(type(bg) is dict and set(bg)=={'reset','temp_bytes'} and _time(bg['reset']) and _integer(bg['temp_bytes']),'background_shape')
        need(type(health) is dict and set(health)=={'io_wait','long_active'} and all(_integer(v) for v in health.values()),'health_shape')
    seen=set()
    for row in value['statements']:
        columns={'queryid','calls','since','temp_written','temp_read','exec_ms'}|({'wal_bytes'} if managed else {'wal','wal_records','wal_fpi'})
        need(type(row) is dict and set(row)==columns,'statistics_row')
        qid=row['queryid'];need(type(qid) is str and QID.fullmatch(qid) and qid not in seen,'query_identity');seen.add(qid)
        need(_time(row['since']) and all(_integer(row[k]) for k in ('calls','temp_written','temp_read')),'query_counters')
        need(type(row['exec_ms']) in (int,float) and math.isfinite(row['exec_ms']) and row['exec_ms']>=0,'query_duration')
        for key in ({'wal_bytes'} if managed else {'wal','wal_records','wal_fpi'}):
            need(type(row[key]) is str and re.fullmatch('[0-9]{1,30}',row[key]),'query_wal')
    return value


class OriginalReplay:
    """Use an externally trusted index ref; never self-admits its producer.

    index: format/run_id/source_sha256/environment/records. Records contain exact
    path/SHA256/bytes plus kind/case/phase. Values remain unmodified originals.
    No original is written; finish() re-reads every loaded byte from disk.
    """
    def __init__(self,folder,index_ref,binding,expected_sources):
        need(type(expected_sources) is dict and expected_sources==source_bindings(),'source_inventory')
        self.sources=copy.deepcopy(expected_sources)
        self.files=_load('files',self.sources);self.originals=_load('originals',self.sources)
        self.io=_load('io',self.sources);self.auth_io=_load('auth_io',self.sources)
        need(type(binding) is dict and set(binding)=={'run_id','source_sha256','environment'},'binding_shape')
        try:valid=type(binding['run_id']) is str and str(uuid.UUID(binding['run_id']))==binding['run_id']
        except (ValueError,TypeError,AttributeError):valid=False
        need(valid and type(binding['source_sha256']) is str and SHA.fullmatch(binding['source_sha256']) and binding['environment']=='local_synthetic','local_binding')
        self.binding=copy.deepcopy(binding);root=pathlib.Path(folder)
        need(root.is_absolute() and all(not p.is_symlink() and not getattr(p,'is_junction',lambda:False)() for p in (root,*root.parents)),'evidence_root')
        self.folder=root.resolve(strict=True)
        self.index_ref=self._ref(index_ref);index_raw=self.files._raw(self.folder,self.index_ref['path'])
        self._match(index_raw,self.index_ref);index=self.originals.decode(index_raw)
        need(set(index)=={'format','run_id','source_sha256','environment','records'} and index['format']=='selected-local-witness-index-v1','index_shape')
        need(all(index[k]==v for k,v in binding.items()),'index_binding')
        records=index['records'];need(type(records) is list and 0<len(records)<=128,'index_capacity')
        self.records={};refs=[]
        for record in records:
            need(type(record) is dict and set(record)=={'path','sha256','bytes','kind','case','phase'},'record_shape')
            ref=self._ref({k:record[k] for k in ('path','sha256','bytes')})
            need(record['kind'] in KINDS and type(record['case']) is str and re.fullmatch('[a-z][a-z0-9_]{0,63}',record['case']) and record['phase'] in ('before','after','intent','receipt'),'record_kind')
            need(ref['path']!=index_ref['path'] and ref['path'] not in self.records,'index_alias')
            self.records[ref['path']]=copy.deepcopy(record);refs.append(ref)
        need(sum(r['bytes'] for r in refs)<=self.originals.MAX_TOTAL,'total_capacity')
        values={r['path']:self.files._raw(self.folder,r['path']) for r in refs}
        self.evidence=self.originals.Originals(values,refs)
        # Parse all admitted files strictly, rejecting duplicate/nonfinite JSON.
        for name in values:self.evidence.obj(name)
        self.index_raw=index_raw

    def _ref(self,value):
        need(type(value) is dict and set(value)=={'path','sha256','bytes'},'reference_shape')
        self.originals.path_name(value['path'])
        need(type(value['sha256']) is str and SHA.fullmatch(value['sha256']) and type(value['bytes']) is int and 0<value['bytes']<=1400000,'reference_values')
        return copy.deepcopy(value)

    @staticmethod
    def _match(raw,ref):need(len(raw)==ref['bytes'] and digest(raw)==ref['sha256'],'original_changed')

    def _read(self,name,kind,phase,case):
        record=self.records.get(name)
        need(record is not None and (record['kind'],record['phase'],record['case'])==(kind,phase,case),'record_binding')
        raw=self.files._raw(self.folder,name);self._match(raw,record)
        return self.evidence.obj(name)

    def verify_original(self,receipt):
        """Exact file/value matching only; not semantic or producer admission."""
        need(type(receipt) is dict and len(receipt)>1 and type(receipt.get('reference_sha256')) is str and SHA.fullmatch(receipt['reference_sha256']),'receipt_reference')
        matches=[r for r in self.records.values() if r['kind']=='security_receipt' and r['phase']=='receipt' and r['sha256']==receipt['reference_sha256']]
        need(len(matches)==1,'receipt_original_missing_or_ambiguous')
        record=matches[0];value=self._read(record['path'],'security_receipt','receipt',record['case'])
        expected={k:v for k,v in receipt.items() if k!='reference_sha256'}
        # canonical comparison distinguishes false from zero and true from one.
        need(self.originals.canonical(value)==self.originals.canonical(expected),'receipt_value_changed')
        for key in ('run_id','source_sha256'):
            if key in value:need(value[key]==self.binding[key],'receipt_binding')
        self.finish();return True

    def native_io(self,case,before_name,after_name,intent_name):
        before=_stats(self._read(before_name,'native_io','before',case))
        after=_stats(self._read(after_name,'native_io','after',case))
        intent=self._read(intent_name,'io_intent','intent',case)
        need(set(intent)=={'expected','readonly','bindings'},'io_intent_shape')
        expected=intent['expected'];readonly=intent['readonly'];bindings=intent['bindings']
        need(type(expected) is dict and 0<len(expected)<=128 and all(type(k) is str and QID.fullmatch(k) and type(v) is int and 0<v<=2349 for k,v in expected.items()),'io_intent_counts')
        need(type(readonly) is list and all(type(v) is str and QID.fullmatch(v) for v in readonly) and len(set(readonly))==len(readonly) and set(readonly)<=set(expected),'io_intent_readonly')
        need(type(bindings) is dict and set(bindings)==set(expected) and all(type(v) is str and SHA.fullmatch(v) for v in bindings.values()),'io_intent_sources')
        # Existing delta verifies resets, exact registered calls, spill and health.
        # All observed counters must also remain present and monotone, even if not
        # attributed to these registered query IDs.
        old={r['queryid']:r for r in before['statements']};new={r['queryid']:r for r in after['statements']}
        need(set(old)<=set(new),'counter_disappeared')
        for key,row in old.items():
            next_row=new[key]
            need(row['since']==next_row['since'] and all(next_row[k]>=row[k] for k in ('calls','temp_read','temp_written','exec_ms')) and all(int(next_row[k])>=int(row[k]) for k in ('wal','wal_records','wal_fpi')),'counter_replaced_or_regressed')
        try:result=self.io.delta(before,after,expected,readonly)
        except (ValueError,KeyError,TypeError,OverflowError):raise WitnessBlocked('native_io_replay_failed') from None
        self.finish()
        return {'status':'OBSERVATIONS_ONLY','READY':False,'replayed':result,
                'coverage':'registered_queryids_only','full_io_complete':False,'full_wal_complete':False,
                'producer_authority_verified':False,'additional_SQL_commands':0}

    def managed_auth_io(self,case,before_name,after_name):
        before=_stats(self._read(before_name,'managed_auth_io','before',case),True)
        after=_stats(self._read(after_name,'managed_auth_io','after',case),True)
        try:result=self.auth_io.difference(before,after)
        except (ValueError,KeyError,TypeError,OverflowError):raise WitnessBlocked('managed_auth_io_replay_failed') from None
        self.finish()
        return {'status':'OBSERVATIONS_ONLY','READY':False,'replayed':result,
                'auth_write_coverage_complete':False,'full_wal_complete':False,
                'producer_authority_verified':False,'additional_SQL_commands':0}

    def finish(self):
        self._match(self.files._raw(self.folder,self.index_ref['path']),self.index_ref)
        for record in self.records.values():self._match(self.files._raw(self.folder,record['path']),record)
        need(self.sources==source_bindings(),'witness_sources_changed')
        return {'originals_unchanged':True,'records':len(self.records),'producer_authority_verified':False,'READY':False}

    def before_security(self,*args,**kwargs):raise WitnessBlocked('live_original_producer_not_admitted')
    def after_security(self,*args,**kwargs):raise WitnessBlocked('protected_auth_terminal_gates_unverified')
    def security_closeout(self,*args,**kwargs):raise WitnessBlocked('producer_terminality_unverified')
