"""Inactive, private intent-only candidate. No PG/Auth/Docker imports or calls."""
import hashlib
import json
import os
import pathlib
import platform
import re
import signal
import sys
import types
import urllib.error
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
PREFIX = '_offline/phase6e11/intent_probe_candidate_v1/'
REPOSITORY = 'Yourizorge/fitmetzorge-staging-evidence'
REPOSITORY_ID = 1479036277
PUBLIC = 'Yourizorge/fitmetzorge-staging'
ATTEMPT = 'phase6e11-intent-readback-20261208'
GO = 'APPROVE_ONE_PRIVATE_INTENT_READBACK_ONLY'
WORKFLOW = '.github/workflows/phase6e-intent-readback.yml'
PINS = {
    '_offline/phase6e11/intent_readback_v1/intent_readback.py': '934ca4cc2a5bdb6e96e72f0330217f4f425407d4aafa952ec96b9c3dd476c94e',
    '_offline/phase6e11/four_role_probe_v1/closed_readback.py': '65d33a9ea4237ecb69fbbfc51086190fa17e6105c117e7675b5d678219b9a549',
}
FILES = tuple(PREFIX + n for n in ('probe.py', 'test_probe.py', 'seal.py', 'workflow.candidate.yml')) + tuple(PINS)
LIMITS = {'producer_files': 1, 'producer_file_bytes': 16384, 'export_bytes': 16384}
sha = lambda raw: hashlib.sha256(raw).hexdigest()
encode = lambda value: (json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False) + '\n').encode()


def need(condition, code):
    if not condition:
        raise RuntimeError(code)


def strict_json(raw):
    def pairs(items):
        value = {}
        for key, item in items:
            need(key not in value, 'duplicate_json')
            value[key] = item
        return value
    def bad(_):
        raise ValueError('json_constant')
    return json.loads(raw, object_pairs_hook=pairs, parse_constant=bad)


def identity(env):
    need(sys.platform == 'linux' and platform.machine() in ('x86_64', 'AMD64'), 'platform')
    expected = {'GITHUB_ACTIONS': 'true', 'GITHUB_REPOSITORY': REPOSITORY,
        'GITHUB_REPOSITORY_ID': str(REPOSITORY_ID), 'GITHUB_REF': 'refs/heads/main',
        'GITHUB_EVENT_NAME': 'workflow_dispatch', 'GITHUB_RUN_ATTEMPT': '1',
        'OWNER_GO': GO, 'GITHUB_ACTOR': 'Yourizorge', 'GITHUB_TRIGGERING_ACTOR': 'Yourizorge'}
    need(all(env.get(k) == v for k, v in expected.items()), 'identity')
    need(re.fullmatch('[1-9][0-9]{0,19}', env.get('GITHUB_RUN_ID', '')), 'run')
    for key in ('SOURCE_COMMIT', 'GITHUB_SHA', 'GITHUB_WORKFLOW_SHA'):
        need(re.fullmatch('[a-f0-9]{40}', env.get(key, '')), 'commit')
    need(env['GITHUB_SHA'] == env['GITHUB_WORKFLOW_SHA'], 'workflow_commit')
    for key in ('SOURCE_MANIFEST_SHA256', 'WORKFLOW_SHA256'):
        need(re.fullmatch('[a-f0-9]{64}', env.get(key, '')), 'hash')
    return {'source_commit': env['SOURCE_COMMIT'], 'private_commit': env['GITHUB_SHA'],
        'run_id': env['GITHUB_RUN_ID'], 'workflow_sha256': env['WORKFLOW_SHA256'],
        'manifest_sha256': env['SOURCE_MANIFEST_SHA256'], 'repository_id': REPOSITORY_ID,
        'actor': 'Yourizorge'}


def sources(root, env, http=None):
    raw = (root / PREFIX / 'sources.json').read_bytes()
    need(sha(raw) == env['SOURCE_MANIFEST_SHA256'], 'manifest_hash')
    manifest = strict_json(raw)
    need(type(manifest) is dict and set(manifest) == {'format', 'files'} and
        manifest['format'] == 'intent-only-sources-v1' and type(manifest['files']) is dict and
        set(manifest['files']) == set(FILES), 'manifest_inventory')
    for name in FILES:
        path = root / name
        need(not path.is_symlink() and all(not p.is_symlink() for p in path.parents if p != root.parent), 'source_symlink')
        actual = path.read_bytes()
        need(len(actual) <= 131072 and sha(actual) == manifest['files'][name], 'source_hash')
        if name in PINS:
            need(sha(actual) == PINS[name], 'retained_source_changed')
        if http:
            remote = http.get('https://raw.githubusercontent.com/' + PUBLIC + '/' + env['SOURCE_COMMIT'] + '/' + name, limit=131072)
            need(type(remote) is bytes and sha(remote) == manifest['files'][name], 'public_source')
    workflow = root / WORKFLOW
    need(not workflow.is_symlink() and sha(workflow.read_bytes()) == env['WORKFLOW_SHA256'] and
        workflow.read_bytes() == (root / PREFIX / 'workflow.candidate.yml').read_bytes(), 'workflow_bytes')
    return manifest


def dependencies(root):
    modules = []
    for name, digest in PINS.items():
        raw = (root / name).read_bytes()
        need(sha(raw) == digest, 'dependency_hash')
        module = types.ModuleType(pathlib.Path(name).stem)
        module.__file__ = str(root / name)
        exec(compile(raw, module.__file__, 'exec'), module.__dict__)
        modules.append(module)
    return tuple(modules)  # Exact installed, pinned bytes; never artifact code.


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class HTTP:
    def __init__(self, cap):
        self.cap, self.calls = cap, []

    def get(self, url, *, token=None, limit=1048576, redirect=False):
        parsed = urllib.parse.urlsplit(url)
        need(parsed.scheme == 'https' and not parsed.username and not parsed.password and
            parsed.port in (None, 443) and not parsed.fragment, 'https')
        need(not token or parsed.hostname == 'api.github.com', 'token_origin')
        need(len(self.calls) < self.cap, 'http_cap')
        self.calls.append({'ordinal': len(self.calls) + 1})
        headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'fmz-one-measurement'}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        try:
            response = opener.open(urllib.request.Request(url, headers=headers), timeout=15)
        except urllib.error.HTTPError as error:
            if redirect and error.code == 302:
                location = error.headers['Location']; error.close(); return location
            if error.code == 404:
                error.close(); return None
            error.close(); raise RuntimeError('http_status') from None
        with response:
            raw = response.read(limit + 1)
            need(len(raw) <= limit, 'http_bytes')
            return raw

    def api(self, path, token):
        raw = self.get('https://api.github.com/repos/' + REPOSITORY + path, token=token)
        need(raw is not None, 'api_missing')
        return strict_json(raw)


def temp_root(env):
    root = pathlib.Path(env['RUNNER_TEMP'])
    need(root.is_absolute() and root.is_dir() and not root.is_symlink(), 'temp')
    return root


def intent_path():
    return temp_root(os.environ) / 'fmz-intent-only' / 'intent.json'


def write_once(path, raw):
    need(len(raw) <= 16384 and not path.is_symlink(), 'receipt_size')
    with path.open('xb') as f:
        f.write(raw); f.flush(); os.fsync(f.fileno())
    need(path.read_bytes() == raw, 'receipt_write')


def emit(value):
    # Optional diagnostic output must not replace the primary or durable result.
    try:
        print(encode(value).decode(), end='')
    except BaseException:
        pass


def preflight(root, env, http, closed):
    closed.phase('identity'); binding = identity(env)
    repo = http.api('', env['GH_TOKEN'])
    need(type(repo) is dict and repo.get('private') is True and repo.get('id') == REPOSITORY_ID and
        repo.get('owner', {}).get('login') == 'Yourizorge', 'private_repo')
    closed.phase('source'); sources(root, env, http)
    closed.phase('metadata'); inventory = http.api('/actions/artifacts?per_page=100', env['GH_TOKEN'])
    need(type(inventory) is dict and type(inventory.get('total_count')) is int and
        type(inventory.get('artifacts')) is list and
        0 <= inventory['total_count'] < 100 and len(inventory['artifacts']) == inventory['total_count'], 'inventory_truncated')
    need(all(type(a) is dict and type(a.get('name')) is str for a in inventory['artifacts']), 'inventory_shape')
    need(not any(a['name'].startswith(ATTEMPT + '-') for a in inventory['artifacts']), 'attempt_consumed')
    value = {'format': 'intent-only-original-v1', 'attempt': ATTEMPT, 'binding': binding,
        'accepted_dispatch_consumes_attempt': True, 'READY': False,
        'scope': 'intent_readback_only', 'explicit_preflight_gets': len(http.calls)}
    closed.phase('receiptwrite'); path = intent_path()
    path.parent.mkdir(mode=0o700, exist_ok=False)
    write_once(path, encode(value)); closed.phase('complete')
    return value


class Admission:
    def __init__(self, http, closed):
        self.http, self.closed = http, closed
    identity = staticmethod(identity)
    sources = staticmethod(sources)
    intent_path = staticmethod(intent_path)
    sha = staticmethod(sha)
    encode = staticmethod(encode)
    def HTTP(self):
        return self.http
    def intent_name(self):
        return ATTEMPT + '-intent'
    def artifact_readback(self, http, token, artifact_id, name, expected):
        return self.closed.read(http, token, artifact_id, name, expected,
            repository=REPOSITORY, run_id=os.environ['GITHUB_RUN_ID'], limits=LIMITS)


def result_path():
    return temp_root(os.environ) / 'fmz-intent-only-result' / 'result.json'


def validate_result(value, closed):
    need(type(value) is dict and set(value) == {'format', 'stage', 'status', 'last_observed_phase', 'code',
        'secondary_receipt_write', 'explicit_gets', 'READY', 'PG_Auth_started', 'native_upload_http', 'binding', 'readback'}, 'result_fields')
    need(value['format'] == 'intent-only-result-v1' and value['stage'] in ('preflight', 'intent-upload', 'read-intent') and
        value['status'] in ('READBACK_VERIFIED', 'INCOMPLETE') and value['last_observed_phase'] in closed.PHASES and
        value['code'] in closed.CODES | {'none', 'workflow_step_failed'} and type(value['secondary_receipt_write']) is bool and
        (value['explicit_gets'] is None or type(value['explicit_gets']) is int and
            0 <= value['explicit_gets'] <= {'preflight': 8, 'intent-upload': 0, 'read-intent': 4}[value['stage']]) and
        value['READY'] is False and value['PG_Auth_started'] is False and value['native_upload_http'] is None, 'result_values')
    need(value['status'] != 'INCOMPLETE' or value['code'] != 'none', 'result_failure')
    binding = value['binding']
    if binding is not None:
        need(type(binding) is dict and set(binding) == {'source_commit', 'private_commit', 'run_id',
            'workflow_sha256', 'manifest_sha256', 'repository_id', 'actor'}, 'result_binding')
        need(binding['repository_id'] == REPOSITORY_ID and binding['actor'] == 'Yourizorge' and
            all(type(binding[k]) is str and re.fullmatch('[a-f0-9]{40}', binding[k]) for k in ('source_commit', 'private_commit')) and
            all(type(binding[k]) is str and re.fullmatch('[a-f0-9]{64}', binding[k]) for k in ('workflow_sha256', 'manifest_sha256')) and
            type(binding['run_id']) is str and re.fullmatch('[1-9][0-9]{0,19}', binding['run_id']), 'result_binding')
    proof = value['readback']
    if proof is not None:
        need(type(proof) is dict and set(proof) == {'artifact_id', 'archive_sha256', 'expires_at', 'native_hash_verified',
            'original_members_equal', 'anonymous_status', 'explicit_http_calls', 'original_bytes', 'READY', 'binding', 'intent_sha256'}, 'proof_fields')
        need(binding is not None and proof['binding'] == binding and proof['READY'] is False and
            proof['native_hash_verified'] is True and proof['original_members_equal'] is True and proof['anonymous_status'] == 404 and
            type(proof['explicit_http_calls']) is int and proof['explicit_http_calls'] == 4 and
            type(proof['artifact_id']) is int and proof['artifact_id'] > 0 and
            type(proof['original_bytes']) is int and 0 < proof['original_bytes'] <= 16384 and
            all(type(proof[k]) is str and re.fullmatch('[a-f0-9]{64}', proof[k]) for k in ('archive_sha256', 'intent_sha256')) and
            type(proof['expires_at']) is str and re.fullmatch('[0-9TZ:.+\\-]{10,40}', proof['expires_at']), 'proof_values')
    if value['status'] == 'READBACK_VERIFIED':
        need(value['stage'] == 'read-intent' and value['code'] == 'none' and value['last_observed_phase'] == 'complete' and
            value['explicit_gets'] == 4 and value['secondary_receipt_write'] is False and proof is not None, 'result_success')


def execute(stage, root, env, http, adapter, closed):
    failure = None
    def failure_writer(value):
        nonlocal failure
        failure = value
        write_once(temp_root(env) / 'fmz-intent-readback-failure.json', closed.encode(value))
    error = None
    proof = None
    try:
        if stage == 'preflight':
            closed.capture(lambda: preflight(root, env, http, closed), writer=failure_writer)
            return 0  # Successful preflight is NOT successful readback.
        proof = adapter.read_intent(root, Admission(http, closed), closed, failure_writer=failure_writer)
    except BaseException as caught:
        error = caught
    try:
        binding = identity(env)
    except BaseException:
        binding = None
    value = {'format': 'intent-only-result-v1', 'stage': stage,
        'status': 'INCOMPLETE' if error else 'READBACK_VERIFIED',
        'last_observed_phase': failure['last_observed_phase'] if failure else 'complete',
        'code': failure['code'] if failure else 'none',
        'secondary_receipt_write': failure['secondary_receipt_write'] if failure else False,
        'explicit_gets': len(http.calls), 'READY': False, 'PG_Auth_started': False, 'native_upload_http': None,
        'binding': binding, 'readback': proof}
    try:
        validate_result(value, closed)
        path = result_path(); path.parent.mkdir(mode=0o700, exist_ok=False)
        write_once(path, encode(value))
    except BaseException:
        value['secondary_receipt_write'] = True
        if error is None:
            value.update(status='INCOMPLETE', last_observed_phase='receiptwrite', code='receipt_write')
        emit(value)
        if error is not None:
            raise error
        raise RuntimeError('result_write') from None
    emit(value)
    if error is not None:
        raise error
    return 0


def finalize(root, env, closed):
    binding = identity(env); sources(root, env)
    path = result_path()
    if not path.exists():
        # Native upload/runner interruption can occur outside Python capture.
        # These are observed workflow outcomes, never reconstructed readback.
        outcomes = [env.get(k) for k in ('PREFLIGHT_OUTCOME', 'INTENT_OUTCOME', 'READBACK_OUTCOME')]
        need(all(x in ('success', 'failure', 'cancelled', 'skipped') for x in outcomes), 'step_outcomes')
        if outcomes[0] in ('failure', 'cancelled') and outcomes[1:] == ['skipped', 'skipped']:
            stage, calls = 'preflight', None
        elif outcomes[0] == 'success' and outcomes[1] in ('failure', 'cancelled') and outcomes[2] == 'skipped':
            stage, calls = 'intent-upload', 0  # Zero Python GETs in native upload; its internals UNKNOWN.
        elif outcomes[:2] == ['success', 'success'] and outcomes[2] in ('failure', 'cancelled'):
            stage, calls = 'read-intent', None
        else:
            raise RuntimeError('missing_original_result')
        value = {'format': 'intent-only-result-v1', 'stage': stage, 'status': 'INCOMPLETE',
            'last_observed_phase': 'initial', 'code': 'workflow_step_failed', 'secondary_receipt_write': False,
            'explicit_gets': calls, 'READY': False, 'PG_Auth_started': False, 'native_upload_http': None,
            'binding': binding, 'readback': None}
        validate_result(value, closed)
        path.parent.mkdir(mode=0o700, exist_ok=True)
        need(not path.parent.is_symlink(), 'result_symlink')
        write_once(path, encode(value))
    need(not path.is_symlink() and not path.parent.is_symlink(), 'result_symlink')
    raw = path.read_bytes(); need(len(raw) <= 16384, 'result_size')
    value = strict_json(raw); validate_result(value, closed)
    need(value['binding'] is None or value['binding'] == binding, 'result_current_binding')
    return value


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if args not in (['preflight'], ['read-intent'], ['check-result']):
        return 2
    def terminated(*_):
        raise TimeoutError('deadline')
    previous = signal.signal(signal.SIGTERM, terminated)
    try:
        root = HERE.parents[2]
        adapter, closed = dependencies(root)
        if args == ['check-result']:
            finalize(root, os.environ, closed)
            return 0
        return execute(args[0], root, os.environ, HTTP(8 if args[0] == 'preflight' else 4), adapter, closed)
    except BaseException:
        # Exact failure detail is already closed by execute/capture when reached.
        emit({'status': 'NO_GO', 'code': 'intent_candidate_gate', 'READY': False})
        return 1
    finally:
        signal.signal(signal.SIGTERM, previous)


if __name__ == '__main__':
    sys.exit(main())
