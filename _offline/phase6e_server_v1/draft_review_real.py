"""Pure source preparation only. Never imports/starts the DB, Auth or server."""
import argparse
import hashlib
import json
import os
import pathlib
import subprocess
from workday_release import closure

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PREFIX = '_offline/phase6e_server_v1/'
ENTRIES = tuple(PREFIX + name for name in (
    'draft_review_real.py', 'draft_review_real.cjs', 'server.py', 'worker.cjs',
    'ci_auth.py', 'database_tests.py', 'domain.cjs', 'draft_review_real.test.cjs',
    'test_draft_review_real.py')) + (
    'assets/training-workout-model.js', 'assets/fit-met-zorge-logo-cropped.png',
    PREFIX + 'supabase/migrations/20261014105919_phase6e_synthetic_server_candidate.sql',
    PREFIX + 'supabase/migrations/20261014160019_phase6e_local_outbox.sql',
    '_offline/phase6e11/endchain_v1/cli_predispatch/package.json')


def build(root=ROOT):
    """Use existing literal-import closure; never reuse historical PASS."""
    root = pathlib.Path(root).resolve()
    sources = closure(root, ENTRIES)
    command = lambda args: subprocess.check_output(
        ['git', '-C', str(root), *args], text=True, timeout=5,
        env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).strip()
    commit = command(['rev-parse', 'HEAD'])
    dirty = bool(command(['status', '--porcelain', '--untracked-files=all']))
    return {'status': 'INTEGRATION-PENDING', 'executed': False,
            'source_commit': commit, 'clean_source': not dirty, 'sources': sources,
            'source_sha256': hashlib.sha256(json.dumps(sources, sort_keys=True,
                separators=(',', ':')).encode()).hexdigest(),
            'local_execution_admitted': False, 'full_day21': False,
            'required_parent': ['bounded local PG17/Auth + actual server',
                'fresh owned fixture + account registration originals',
                'private durable original sink with retrieval/retention',
                'producer stop, exact fixture/Auth cleanup and absence'],
            'direct_observer_query_cap': 24,
            'observer_cap_is_not_total_component_cost': True}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=pathlib.Path, default=ROOT)
    args = parser.parse_args()
    print(json.dumps(build(args.root), sort_keys=True, separators=(',', ':')))
