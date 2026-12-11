"""Create-only candidate inventory; no Git/network/execution."""
import argparse
import pathlib
from plan import ORIGINS,encode,sha
HERE=pathlib.Path(__file__).resolve().parent
NAMES=('plan.py','measure.py','admission.py','account_transport.py','closed_readback.py',
       'owned_route.py','role_schema.py','four_roles.py','seal.py','test_probe.py','test_admission.py','test_support.py','workflow.candidate.yml','cleanup_fixture.py','native_session.py','requirements.lock')
def manifest(root):
    names=['_offline/phase6e11/native_session_candidate_v1/'+name for name in NAMES]+ORIGINS+[
        '_offline/phase6e11/intent_readback_v1/intent_readback.py',
        '_offline/phase6e_server_v1/selected_auth_bootstrap.py',
        '_offline/phase6e_server_v1/selected_auth_metadata.py',
        '_offline/phase6e_server_v1/protocol.py',
        '_offline/phase6e_server_v1/registration12_cleanup_v1/guard.py',
        '_offline/phase6e_server_v1/store.py','_offline/phase6e_server_v1/outbox.py',
        '_offline/phase6e_server_v1/planning.py','_offline/phase6e11/native_session_candidate_v1/test_native_session.py']
    return {'format':'single-measurement-sources-v1','files':{name:sha((root/name).read_bytes()) for name in names}}
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',type=pathlib.Path,required=True)
    args=parser.parse_args();raw=encode(manifest(HERE.parents[2]))
    with args.output.open('xb') as f:f.write(raw)
    print(sha(raw))
