"""Offline follow-up adapter; not installed in the consumed four-role workflow.

Uses the admitted transport and identity/source checks unchanged. Adds precise
closed failure phases around the previously unwrapped intent return-read.
No retries, relaxed checks, or extra network requests. Import does no IO.
"""
import json
import os
import pathlib


def read_intent(root, admission, closed, *, failure_writer=None):
    """Preserve the primary exception even if failure-receipt storage fails.

    admission/closed must be the exact source-bound modules in a future admitted
    candidate. Dependency injection here is for isolated tests, not admission.
    This module alone grants no execution or installation authority.
    """
    def store_failure(value):
        path=pathlib.Path(os.environ['RUNNER_TEMP'])/'fmz-intent-readback-failure.json'
        raw=closed.encode(value)
        with path.open('xb') as f:
            f.write(raw);f.flush();os.fsync(f.fileno())
        closed.need(path.read_bytes()==raw,'receipt_write')

    def perform():
        closed.phase('identity')
        binding=admission.identity(os.environ)
        closed.phase('source')
        admission.sources(root,os.environ)
        closed.phase('members')
        path=admission.intent_path()
        original=path.read_bytes()
        value=closed.strict_json(original)
        closed.need(type(value) is dict and value.get('binding')==binding,'artifact_binding')
        proof=admission.artifact_readback(admission.HTTP(),os.environ['GH_TOKEN'],
            os.environ['ARTIFACT_ID'],admission.intent_name(),{'intent.json':original})
        proof['binding']=binding;proof['intent_sha256']=admission.sha(original)
        closed.phase('receiptwrite')
        target=path.parent/'readback.json'
        raw=admission.encode(proof)
        with target.open('xb') as f:
            f.write(raw);f.flush();os.fsync(f.fileno())
        closed.need(target.read_bytes()==raw,'receipt_write')
        closed.phase('complete')
        return proof

    return closed.capture(perform,writer=failure_writer if failure_writer is not None else store_failure)
