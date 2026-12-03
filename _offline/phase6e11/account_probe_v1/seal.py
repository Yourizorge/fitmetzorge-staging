"""Create-only candidate inventory; no Git/network/execution."""
import argparse
import pathlib
from plan import ORIGINS,encode,sha
HERE=pathlib.Path(__file__).resolve().parent
NAMES=('plan.py','measure.py','admission.py','account_transport.py','closed_readback.py',
       'owned_route.py','seal.py','test_probe.py','workflow.candidate.yml')
def manifest(root):
    names=['_offline/phase6e11/account_probe_v1/'+name for name in NAMES]+ORIGINS+[
        '_offline/phase6e11/measurement_v1/test_measurement.py']
    return {'format':'single-measurement-sources-v1','files':{name:sha((root/name).read_bytes()) for name in names}}
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',type=pathlib.Path,required=True)
    args=parser.parse_args();raw=encode(manifest(HERE.parents[2]))
    with args.output.open('xb') as f:f.write(raw)
    print(sha(raw))
