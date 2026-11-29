"""Export one closed-schema public report; raw component evidence stays local."""
import hashlib
import json
import os
from pathlib import Path
import re
import stat

NAME = 'public-component-summary.json'
LIMIT = 65536


def identity(env):
    specs = {'GITHUB_SHA': '[a-f0-9]{40}', 'GITHUB_RUN_ID': '[1-9][0-9]{0,18}',
             'CANDIDATE_SHA256': '[a-f0-9]{64}'}
    if any(type(env.get(k)) is not str or not re.fullmatch(pattern, env[k])
           for k, pattern in specs.items()) or env.get('GITHUB_RUN_ATTEMPT') != '1':
        raise ValueError('public_summary_identity')
    return {'source_commit': env['GITHUB_SHA'], 'ci_run': env['GITHUB_RUN_ID'],
            'candidate_sha256': env['CANDIDATE_SHA256'], 'attempt': 1}


def unique(pairs):
    value = {}
    for key, item in pairs:
        if key in value: raise ValueError('duplicate')
        value[key] = item
    return value


def report(raw_root, env):
    bound = identity(env)
    outcome = 'ABSENT'
    try:
        root = Path(raw_root)
        if any(p.is_symlink() or (hasattr(p, 'is_junction') and p.is_junction())
               for p in (root, *root.parents)):
            raise ValueError('link')
        path = root / 'result.json'
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > LIMIT:
            raise ValueError('file')
        with path.open('rb') as stream: raw = stream.read(LIMIT + 1)
        if len(raw) > LIMIT: raise ValueError('size')
        result = json.loads(raw, object_pairs_hook=unique)
        if (type(result) is not dict or result.get('commit') != bound['source_commit']
                or result.get('ci_run', result.get('run_id')) != bound['ci_run']
                or result.get('candidate_sha256') != bound['candidate_sha256']
                or result.get('full_chain_admission') is not False
                or result.get('hosted_admitted') is not False):
            raise ValueError('binding')
        status = result.get('status')
        if type(status) is not str or status not in ('NO_GO', 'LOCAL_PG_AUTH_COMPONENT_RECORDED'):
            raise ValueError('status')
        outcome = status
    except FileNotFoundError:
        pass
    except (ValueError, TypeError, OSError, RecursionError):
        outcome = 'INVALID'
    # No source result dictionary, exception text or free-form string is copied.
    return {'format': 'pg-auth-public-summary-v1', **bound,
        'observed_result': outcome, 'status': 'UNVERIFIED', 'READY': False,
        'full_chain_admission': False, 'hosted_admitted': False,
        'numeric_command_total': None, 'command_bound_complete': False,
        'raw_artifacts_exported': False, 'original_evidence_publicly_available': False,
        'raw_retention': 'EPHEMERAL_RUNNER_ONLY',
        'exporter_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}


def main():
    temp = Path(os.environ['RUNNER_TEMP'])
    value = report(temp / 'fmz-db41-evidence', os.environ)
    output = temp / 'fmz-pg-auth-public'
    output.mkdir(mode=0o700, exist_ok=False)
    raw = (json.dumps(value, sort_keys=True, separators=(',', ':')) + '\n').encode('ascii')
    if len(raw) > 4096: raise ValueError('public_summary_limit')
    with (output / NAME).open('xb') as stream:
        stream.write(raw); stream.flush(); os.fsync(stream.fileno())


if __name__ == '__main__': main()
