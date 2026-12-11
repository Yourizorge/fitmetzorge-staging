"""Bounded native artifact return-read, exact originals; no raw exception output.

Four explicit GETs: authenticated metadata, redirect, tokenless bytes, anonymous
metadata denial. Native upload's internal HTTP count remains unknown.
"""
import datetime
import hashlib
import io
import json
import os
import pathlib
import re
import urllib.parse
import zipfile

PHASES=frozenset(('initial','identity','source','members','metadata','binding','expiry',
    'redirect','transport','nativehash','membercompare','anon','receiptwrite','complete'))
CODES=frozenset(('unexpected','artifact_id','metadata_invalid','artifact_binding',
    'artifact_expiry','artifact_redirect','artifact_bytes','native_digest',
    'archive_members','member_size','original_bytes','anonymous_denial','receipt_write'))
_phase='initial'
class ReadbackError(RuntimeError):
    def __init__(self,code):
        self.code=code if code in CODES else 'unexpected';super().__init__(self.code)
def phase(value):
    global _phase
    if value not in PHASES:raise ReadbackError('unexpected')
    _phase=value
def need(condition,code):
    if not condition:raise ReadbackError(code)
def encode(value):return (json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n').encode()
def sha(raw):return hashlib.sha256(raw).hexdigest()
def unique(pairs):
    value={}
    for k,v in pairs:
        need(k not in value,'metadata_invalid');value[k]=v
    return value
def strict_json(raw):
    def bad(_):raise ReadbackError('metadata_invalid')
    return json.loads(raw,object_pairs_hook=unique,parse_constant=bad)
def capture(call,*,writer=None):
    """Preserve primary identity even when storing the failure receipt fails."""
    phase('initial')
    try:return call()
    except BaseException as error:
        receipt={'format':'account-probe-closed-readback-v1','status':'NO_GO',
            'last_observed_phase':_phase,'code':error.code if type(error) is ReadbackError else 'unexpected',
            'secondary_receipt_write':False,'READY':False}
        if writer is None:
            def writer(value):
                path=pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-account-readback-failure.json'
                with path.open('xb') as f:f.write(encode(value));f.flush();os.fsync(f.fileno())
                need(path.read_bytes()==encode(value),'receipt_write')
        try:writer(receipt)
        except BaseException:receipt['secondary_receipt_write']=True
        try:print(encode(receipt).decode(),end='')
        except BaseException:pass  # Never replace the primary with stdout failure.
        raise

def read(http,token,artifact_id,expected_name,expected,*,repository,run_id,limits):
    phase('metadata');need(type(artifact_id) is str and re.fullmatch('[1-9][0-9]*',artifact_id),'artifact_id')
    meta=http.api('/actions/artifacts/'+artifact_id,token)
    need(type(meta) is dict,'metadata_invalid')
    phase('binding')
    need(meta.get('name')==expected_name and meta.get('expired') is False
        and type(meta.get('workflow_run')) is dict
        and str(meta['workflow_run'].get('id'))==run_id
        and meta['workflow_run'].get('head_sha')==os.environ['GITHUB_SHA'],'artifact_binding')
    phase('expiry')
    def date(value):
        need(type(value) is str and len(value)<=40,'artifact_expiry')
        result=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
        need(result.tzinfo is not None,'artifact_expiry');return result
    created,expires=date(meta.get('created_at')),date(meta.get('expires_at'))
    need(89.99<=(expires-created).total_seconds()/86400<=90.01
         and expires>datetime.datetime.now(datetime.timezone.utc),'artifact_expiry')
    base='https://api.github.com/repos/'+repository+'/actions/artifacts/'+artifact_id
    phase('redirect');url=http.get(base+'/zip',token=token,redirect=True)
    need(type(url) is str and len(url)<=8192,'artifact_redirect')
    parsed=urllib.parse.urlsplit(url)
    need(parsed.scheme=='https' and parsed.hostname and not parsed.username and not parsed.password
        and parsed.port in (None,443) and not parsed.fragment and
        (parsed.hostname.endswith('.blob.core.windows.net') or parsed.hostname.endswith('.actions.githubusercontent.com')),'artifact_redirect')
    phase('transport');raw=http.get(url,limit=2*limits['export_bytes'])
    need(type(raw) is bytes and 0<len(raw)<=2*limits['export_bytes'],'artifact_bytes')
    phase('nativehash');need(meta.get('digest')=='sha256:'+sha(raw),'native_digest')
    phase('membercompare')
    need(type(expected) is dict and 0<len(expected)<=limits['producer_files'],'archive_members')
    total=0
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        infos=archive.infolist();names=[i.filename for i in infos]
        need(len(names)==len(set(names))==len(expected) and set(names)==set(expected),'archive_members')
        for info in infos:
            need(not info.is_dir() and not info.flag_bits&1 and
                 info.filename==pathlib.PurePosixPath(info.filename).name and
                 0<=info.file_size<=limits['producer_file_bytes'],'member_size')
            total+=info.file_size;need(total<=limits['export_bytes'],'member_size')
            content=archive.read(info)
            need(type(expected[info.filename]) is bytes and content==expected[info.filename],'original_bytes')
            strict_json(content)
    phase('anon');need(http.get(base) is None,'anonymous_denial')  # HTTP helper returns None ONLY for 404.
    phase('complete')
    return {'artifact_id':int(artifact_id),'archive_sha256':sha(raw),'expires_at':meta['expires_at'],
        'native_hash_verified':True,'original_members_equal':True,'anonymous_status':404,
        'explicit_http_calls':len(http.calls),'original_bytes':total,'READY':False}
