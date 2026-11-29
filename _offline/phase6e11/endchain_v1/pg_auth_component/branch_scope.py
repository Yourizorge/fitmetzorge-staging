"""Exact manual disposable component branch; no product/root/hosted authority."""
import re

REPOSITORY = 'Yourizorge/fitmetzorge-staging'
PROOF_REF = 'refs/heads/phase6e11-proof'
WORKFLOW_REF = REPOSITORY + '/.github/workflows/phase6e-pg-auth-component.yml@' + PROOF_REF


def proof_allowed(env):
    """Trust only the same-source GitHub invocation tuple; never rewrite it."""
    return (env.get('GITHUB_ACTIONS') == 'true'
        and env.get('GITHUB_REPOSITORY') == REPOSITORY
        and env.get('GITHUB_REF') == PROOF_REF
        and env.get('GITHUB_EVENT_NAME') == 'workflow_dispatch'
        and env.get('GITHUB_JOB') == 'component'
        and env.get('GITHUB_RUN_ATTEMPT') == '1'
        and env.get('GITHUB_WORKFLOW_REF') == WORKFLOW_REF
        and type(env.get('GITHUB_SHA')) is str
        and re.fullmatch('[a-f0-9]{40}', env['GITHUB_SHA']) is not None
        and env.get('GITHUB_WORKFLOW_SHA') == env['GITHUB_SHA'])
