"""Offline original-artifact checks; no API, transport implementation or retry.

The caller supplies an archive reader and independent original member bytes.
Only pinned installed validators execute, never code from an artifact. This
module neither repeats nor diagnoses the historical runner's failed readback.
"""
import contextlib
import datetime
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import sys
import threading
import types
import zipfile

SOURCE_COMMIT='a12faac82fdfb8829102d55d3822a40c8bb79bb1'
MANIFEST_SHA='d769bf0c4d5dd8b5a3c223964370698818ea70b55665201f34d7388fd749976f'
WORKFLOW_SHA='3750b6658433778887ca79281d6ee2b7971256d2a9edd286d19d90f1a758bf1f'
ATTEMPT='phase6e11-owned-route-20261202'
REPO_ID=1479036277
ROOT=Path(__file__).resolve().parents[3]
CANDIDATE=ROOT/'_offline/phase6e11/owned_route_candidate_v1'
MEMBERS=frozenset(('intent.json','network-intent.json','pg-intent.json',
                  'migrate-intent.json','auth-intent.json','progress.json','result.json'))
MEMBER_CAP=131072
EXPORT_CAP=1048576
ARCHIVE_CAP=2*EXPORT_CAP
PHASES=('identity','source','artifact_metadata','transport','digest','members',
        'schema','binding','member_bytes','anonymous_denial','receipt_write')
CODES=frozenset([p+'_failed' for p in PHASES]+['duplicate_zip','duplicate_json',
               'nonfinite_json','cached_validator','source_pin','unsafe_zip'])
EVIDENCE_KINDS=('SUPPLIED_ORIGINALS','SYNTHETIC_FIXTURE')
_LOCK=threading.Lock()
_MODULES=('plan','health_request','route_observation','owned_route','measure','admission')


class Rejected(RuntimeError):
    def __init__(self,code):
        self.code=code if code in CODES else 'schema_failed'
        super().__init__(self.code)


def need(condition,code):
    if not condition:raise Rejected(code)


def digest(raw):return hashlib.sha256(raw).hexdigest()


def encode(value):
    return (json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n').encode()


def strict_json(raw):
    need(type(raw) is bytes and len(raw)<=EXPORT_CAP,'schema_failed')
    def pairs(items):
        value={}
        for key,item in items:
            need(key not in value,'duplicate_json');value[key]=item
        return value
    def nonfinite(_):raise Rejected('nonfinite_json')
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=nonfinite)


@contextlib.contextmanager
def installed_validators():
    """Six exact-byte imports, temporarily named as the retained code expects.

    Clean single-purpose interpreter required: no cache clearing or accepting
    preloaded project aliases. Verified bytes compile directly (no .pyc).
    """
    need(_LOCK.acquire(blocking=False),'source_failed')
    loaded={}
    try:
        need(not any(name in sys.modules for name in _MODULES),'cached_validator')
        raw=(CANDIDATE/'sources.json').read_bytes()
        need(digest(raw)==MANIFEST_SHA,'source_pin')
        manifest=strict_json(raw)
        need(set(manifest)=={'files','format'} and manifest['format']=='single-measurement-sources-v1'
             and len(manifest['files'])==16,'source_pin')
        sources={}
        for relative,expected in manifest['files'].items():
            path=ROOT/relative
            need(not path.is_symlink() and path.resolve()==path.absolute(),'source_pin')
            data=path.read_bytes();need(digest(data)==expected,'source_pin')
            sources[relative]=data
        for name in _MODULES:
            path=CANDIDATE/(name+'.py')
            module=types.ModuleType(name);module.__file__=str(path)
            loaded[name]=module;sys.modules[name]=module
            exec(compile(sources[path.relative_to(ROOT).as_posix()],str(path),'exec'),module.__dict__)
        yield loaded['admission'].validate_metadata,loaded['plan'].LIMITS
    finally:
        for name,module in reversed(tuple(loaded.items())):
            if sys.modules.get(name) is module:del sys.modules[name]
        _LOCK.release()


def check_identity(binding):
    need(type(binding) is dict and set(binding)=={'source_commit','private_commit','run_id',
         'workflow_sha256','manifest_sha256','repository_id','actor'},'identity_failed')
    need(binding['source_commit']==SOURCE_COMMIT and binding['workflow_sha256']==WORKFLOW_SHA
         and binding['manifest_sha256']==MANIFEST_SHA and type(binding['repository_id']) is int
         and binding['repository_id']==REPO_ID and binding['actor']=='Yourizorge','identity_failed')
    need(type(binding['private_commit']) is str and re.fullmatch('[a-f0-9]{40}',binding['private_commit'])
         and type(binding['run_id']) is str and re.fullmatch('[1-9][0-9]{0,19}',binding['run_id']),
         'identity_failed')


def check_metadata(meta,binding):
    """Closed projection of retained API metadata; not a new authenticated GET."""
    need(type(meta) is dict and set(meta)=={'id','name','expired','digest','created_at',
         'expires_at','run_id','private_commit','repository_id'},'artifact_metadata_failed')
    need(type(meta['id']) is int and meta['id']>0 and meta['name']==ATTEMPT+'-metadata'
         and meta['expired'] is False and meta['run_id']==binding['run_id']
         and meta['private_commit']==binding['private_commit']
         and type(meta['repository_id']) is int and meta['repository_id']==REPO_ID,
         'artifact_metadata_failed')
    need(type(meta['digest']) is str and re.fullmatch('sha256:[a-f0-9]{64}',meta['digest']),
         'artifact_metadata_failed')
    def timestamp(value):
        need(type(value) is str and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z',value),
             'artifact_metadata_failed')
        return datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    days=(timestamp(meta['expires_at'])-timestamp(meta['created_at'])).total_seconds()/86400
    need(89.99<=days<=90.01,'artifact_metadata_failed')


def archive_members(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        infos=archive.infolist();names=[item.filename for item in infos]
        need(len(names)==len(set(names)),'duplicate_zip')
        need(0<len(names)<=7 and set(names)<=MEMBERS and 'intent.json' in names
             and bool({'result.json','progress.json'} & set(names)),'members_failed')
        need(sum(item.file_size for item in infos)<=EXPORT_CAP,'members_failed')
        values={}
        for item in infos:
            mode=item.external_attr>>16
            need(not item.is_dir() and not item.flag_bits&1 and
                 (stat.S_IFMT(mode) in (0,stat.S_IFREG)),'unsafe_zip')
            need(0<=item.file_size<=MEMBER_CAP and item.compress_type in
                 (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED),'members_failed')
            # Bounded decompression, including malformed size declarations; no extract.
            with archive.open(item) as stream:data=stream.read(MEMBER_CAP+1)
            need(len(data)==item.file_size and len(data)<=MEMBER_CAP,'members_failed')
            values[item.filename]=data
        return values


def validate_members(values,validator):
    parsed={}
    for name,raw in values.items():
        need(not re.search(rb'-----BEGIN|postgres(?:ql)?://|Bearer |"(?:access_token|refresh_token|password|dsn|private_key)"|eyJ[A-Za-z0-9_-]+\.',raw,re.I),'schema_failed')
        value=strict_json(raw);validator(name,value);parsed[name]=value
    return parsed


def check_bindings(parsed,binding,limits):
    intent=parsed['intent.json']
    need(intent['binding']==binding and intent['attempt']==ATTEMPT and intent['limits']==limits
         and intent['consumes_new_diagnostic_attempt'] is True,'binding_failed')
    labels={'fmz.measurement':ATTEMPT,'fmz.nonce':intent['nonce'],
            'fmz.source':binding['source_commit'],'fmz.run':binding['run_id']}
    for name,value in parsed.items():
        if name in ('intent.json','result.json','progress.json'):
            need(value['binding']==binding and value['READY'] is False,'binding_failed')
        if 'labels' in value:need(value['labels']==labels,'binding_failed')
        if 'name' in value:
            prefix={'network-intent.json':'measure','pg-intent.json':'pg',
                    'migrate-intent.json':'migrate','auth-intent.json':'auth'}[name]
            need(value['name']=='fmz-'+prefix+'-'+intent['nonce'],'binding_failed')


def check_anonymous(proof,meta,binding):
    need(type(proof) is dict and set(proof)=={'artifact_id','run_id','repository_id',
         'status','authenticated','reference_sha256'},'anonymous_denial_failed')
    need(type(proof['artifact_id']) is int and proof['artifact_id']==meta['id']
         and proof['run_id']==binding['run_id'] and type(proof['repository_id']) is int
         and proof['repository_id']==REPO_ID and type(proof['status']) is int
         and proof['status']==404 and proof['authenticated'] is False
         and type(proof['reference_sha256']) is str
         and re.fullmatch('[a-f0-9]{64}',proof['reference_sha256']),'anonymous_denial_failed')


def write_receipt(path,report):
    """Publish exclusively; never overwrite originals or an uncertain prior save."""
    path=Path(path);raw=encode(report);need(len(raw)<=32768,'receipt_write_failed')
    need(path.parent.is_dir() and not path.parent.is_symlink() and
         path.parent.resolve().is_relative_to((ROOT/'supabase/.temp').resolve()),'receipt_write_failed')
    # No replace/link fallback. If any write/fsync/readback fails, retain the
    # possibly partial exclusive file; it is unconfirmed and blocks a retry.
    with path.open('xb') as stream:
        stream.write(raw);stream.flush();os.fsync(stream.fileno())
    need(path.read_bytes()==raw,'receipt_write_failed')
    return digest(raw)


def diagnostic(error):
    """Return closed metadata, never str/repr/error attributes from external code."""
    return BaseException.__getattribute__(error,'__dict__').get('_readback_diagnostic')


def consume(*,binding,metadata,read_archive,original_members,anonymous_proof,
            receipt_path,evidence_kind,writer=write_receipt):
    """One offline read + one receipt attempt. Callback must read local bytes only.

    original_members must be independently retained producer bytes, not ZIP
    members copied back as their own expected values. No runtime authority is
    inferred from the caller's projections/reference hashes.
    """
    report={'format':'offline-readback-diagnostic-v1','status':'INCOMPLETE',
            'evidence_kind':evidence_kind if type(evidence_kind) is str and evidence_kind in EVIDENCE_KINDS else 'INVALID',
            'READY':False,'full_admission':False,'historical_run_reclassified':False,
            'manifest_sha256':MANIFEST_SHA,'archive_sha256':None,
            'original_member_sha256':{},'phases':[],'secondary':[]}
    current='identity';write_started=False
    def supplied(value):return value() if callable(value) else value
    def step(phase,call):
        nonlocal current
        current=phase
        result=call()
        report['phases'].append({'phase':phase,'outcome':'checked','code':None})
        return result
    try:
        need(type(evidence_kind) is str and evidence_kind in EVIDENCE_KINDS,'identity_failed')
        def identity_input():
            value=supplied(binding);check_identity(value);return value
        binding=step('identity',identity_input)
        current='source'
        source_scope=installed_validators()
        validator,limits=source_scope.__enter__()
        try:
            report['phases'].append({'phase':'source','outcome':'checked','code':None})
            def metadata_input():
                value=supplied(metadata);check_metadata(value,binding);return value
            metadata=step('artifact_metadata',metadata_input)
            def transfer():
                raw=read_archive(ARCHIVE_CAP)
                need(type(raw) is bytes and len(raw)<=ARCHIVE_CAP,'transport_failed')
                return raw
            raw=step('transport',transfer)
            step('digest',lambda:need(metadata['digest']=='sha256:'+digest(raw),'digest_failed'))
            report['archive_sha256']=digest(raw)
            values=step('members',lambda:archive_members(raw))
            parsed=step('schema',lambda:validate_members(values,validator))
            step('binding',lambda:check_bindings(parsed,binding,limits))
            def originals():
                originals=supplied(original_members)
                need(type(originals) is dict and set(originals)==set(values),'member_bytes_failed')
                need(all(type(raw) is bytes and len(raw)<=MEMBER_CAP and raw==values[name]
                         for name,raw in originals.items()),'member_bytes_failed')
                return {name:digest(raw) for name,raw in originals.items()}
            report['original_member_sha256']=step('member_bytes',originals)
            step('anonymous_denial',lambda:check_anonymous(supplied(anonymous_proof),metadata,binding))
        finally:
            # Do not pass an external exception through contextlib.__exit__,
            # which assigns __traceback__ and can mask read-only exceptions.
            source_scope.__exit__(None,None,None)
        report['status']='OFFLINE_ORIGINALS_MATCH'
        current='receipt_write';write_started=True
        # A receipt cannot attest its own completed durable write. Return its
        # readback hash separately; on-disk status describes validation only.
        report['phases'].append({'phase':current,'outcome':'requested','code':None})
        receipt_sha=writer(receipt_path,report)
        need(type(receipt_sha) is str and re.fullmatch('[a-f0-9]{64}',receipt_sha),'receipt_write_failed')
        return {'diagnostic':report,'receipt_sha256':receipt_sha}
    except BaseException as primary:
        report['status']='INCOMPLETE'
        code=primary.code if type(primary) is Rejected and primary.code in CODES else current+'_failed'
        report['phases'].append({'phase':current,'outcome':'failed','code':code})
        if not write_started:
            write_started=True
            try:writer(receipt_path,report)
            except BaseException:
                report['secondary'].append({'phase':'receipt_write','code':'receipt_write_failed'})
        # Preserve exception identity and its existing metadata, including on
        # KeyboardInterrupt or a receipt collision. Never export its message.
        BaseException.__getattribute__(primary,'__dict__')['_readback_diagnostic']=report
        raise


def consume_local(*,binding_file,metadata_file,archive_file,originals_dir,
                  anonymous_file,receipt_path,evidence_kind):
    """File-only convenience entry. All supplied evidence paths are read-only."""
    def json_file(path):
        with Path(path).open('rb') as stream:raw=stream.read(EXPORT_CAP+1)
        return strict_json(raw)
    def originals():
        result={};folder=Path(originals_dir)
        need(folder.is_dir() and not folder.is_symlink(),'member_bytes_failed')
        for path in folder.iterdir():
            need(path.name in MEMBERS and path.is_file() and not path.is_symlink(),'member_bytes_failed')
            with path.open('rb') as stream:result[path.name]=stream.read(MEMBER_CAP+1)
        return result
    def read_archive(cap):
        with Path(archive_file).open('rb') as stream:return stream.read(cap+1)
    return consume(binding=lambda:json_file(binding_file),metadata=lambda:json_file(metadata_file),
                   read_archive=read_archive,original_members=originals,
                   anonymous_proof=lambda:json_file(anonymous_file),receipt_path=receipt_path,
                   evidence_kind=evidence_kind)


if __name__=='__main__':
    import argparse
    class ClosedParser(argparse.ArgumentParser):
        def error(self,message):
            # argparse's default error includes arbitrary supplied values.
            print(encode({'format':'offline-readback-argument-error-v1','status':'INCOMPLETE',
                          'phase':'identity','code':'identity_failed','READY':False}).decode(),end='')
            self.exit(2)
    parser=ClosedParser(description='Offline only. No historical run promotion.')
    for argument in ('binding-file','metadata-file','archive-file','originals-dir',
                     'anonymous-file','receipt-path'):
        parser.add_argument('--'+argument,required=True)
    parser.add_argument('--evidence-kind',choices=EVIDENCE_KINDS,required=True)
    arguments=vars(parser.parse_args())
    try:
        result=consume_local(**arguments)
    except BaseException as error:
        report=diagnostic(error)
        # File-load/validation failures also pass through consume's recorder.
        print(encode(report).decode(),end='');raise SystemExit(1)
    print(encode(result).decode(),end='')
