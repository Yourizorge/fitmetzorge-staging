"""Pure create-only inventory. Main runs after source review, before commit.

No Git calls, network or component execution. Existing sources.json is never
overwritten: a later reviewed revision needs an explicitly different output.
"""
import argparse
import pathlib
from plan import ORIGINS, encode, sha

HERE=pathlib.Path(__file__).resolve().parent
NAMES=('plan.py','measure.py','admission.py','seal.py','health_request.py','test_health_request.py','test_candidate.py','workflow.candidate.yml','route_observation.py','owned_route.py')

def manifest(root):
    names=['_offline/phase6e11/owned_route_candidate_v1/'+name for name in NAMES]+ORIGINS+['_offline/phase6e11/measurement_v1/test_measurement.py',
             '_offline/phase6e11/route_diagnostic_v1/health_request.py',
             '_offline/phase6e11/route_diagnostic_v1/test_candidate.py']
    return {'format':'single-measurement-sources-v1',
            'files':{name:sha((root/name).read_bytes()) for name in names}}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=pathlib.Path,required=True)
    args=parser.parse_args()
    raw=encode(manifest(HERE.parents[2]))
    with args.output.open('xb') as f:f.write(raw)
    print(sha(raw))
