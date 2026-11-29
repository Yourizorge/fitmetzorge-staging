"""One owner-authorized read-only attempt; separate from all migrations/writes."""
import datetime
import hashlib
import json
import pathlib
import sys
import time
import uuid
import session as s
from guard import Ledger,Stop,save
from connection import Connection,parameters,jit
from migration_run import revoke

GO='phase6e11-explicit-readonly-owner-go-20260927-1'


def lease(token,folder):
    owner=jit.owner_id(token);root='/v1/projects/'+jit.PROJECT
    if jit.api(token,root+'/jit-access').get('state')!='disabled' or jit.api(token,root+'/database/jit/list').get('items')!=[]:
        raise Stop('existing_jit_lease_not_owned')
    expires=int(time.time()*1000)+300000
    save(folder/'lease-request.json',{'owner_sha256':jit.OWNER_HASH,'role':'postgres','expires_at':expires,
        'lifetime_seconds':300,'cidr':None,'reason_no_cidr':'Native TCP egress not independently proven'})
    jit.api(token,root+'/jit-access','PUT',{'state':'enabled'})
    jit.api(token,root+'/database/jit','PUT',{'user_id':owner,'roles':[{'role':'postgres','expires_at':expires}]})
    mapping=jit.api(token,root+'/database/jit')
    if mapping.get('user_id')!=owner or mapping.get('user_roles')!=[{'role':'postgres','expires_at':expires}]:
        roles=mapping.get('user_roles',[])
        if mapping.get('user_id')!=owner or len(roles)!=1 or roles[0].get('role')!='postgres' or roles[0].get('expires_at')!=expires:
            raise Stop('jit_mapping_confirmation')
    save(folder/'lease-confirmed.json',{'owner_sha256':jit.OWNER_HASH,'role':'postgres','expires_at':expires})


def main(reference_file,connect_folder,ca):
    reference=json.loads(reference_file.read_text())
    if not reference.get('passed') or reference['tests']!=9 or reference['sources']!=s.sources():
        raise Stop('local_admission')
    if len(reference['complete'])!=1 or reference['complete'][0]['status']!='EXPLICIT_READONLY_CYCLE_PASS':
        raise Stop('local_cycle_incomplete')
    folder=s.ROOT/'supabase/.temp'/('phase6e11-tx-canary-'+uuid.uuid4().hex)
    folder.mkdir()
    save(s.ROOT/'supabase/.temp'/(GO+'-consumed.json'),{'folder':folder.name,'at':datetime.datetime.now(datetime.timezone.utc).isoformat()})
    save(folder/'preregistration.json',{'go':GO,'sources':s.sources(),'local_admission_sha256':hashlib.sha256(reference_file.read_bytes()).hexdigest(),
        'one_connection':True,'measurement_cycles':1,'maximum_cycles':3,'maximum_queries':128,
        'retries':0,'application_writes':0,'migration_allowed':False,'cleanup_writes':0,
        'explicit_begin':s.BEGIN,'immediate_readonly_check':True,'rollback_reserved':True})
    token=jit.sb.credential();connect=json.loads((connect_folder/'connect.json').read_text())
    parameters(connect,token,ca)
    ledger=db=None
    result={'status':'NO_GO','folder':str(folder),'phase':'admission','project':jit.PROJECT}
    try:
        ledger=Ledger(folder/'ledger')
        lease(token,folder)
        result['phase']='verified_tls_connect'
        db=Connection(connect,token,ca)
        result['cycle']=s.cycle(db,folder,ledger,hosted=True)
        if result['cycle']['status']!='EXPLICIT_READONLY_CYCLE_PASS':
            raise Stop(result['cycle'].get('reason','cycle_no_go'))
        if result['cycle']['tables']!=reference['complete'][0]['tables']:
            raise Stop('local_hosted_fingerprint_mismatch')
        result.update(status='HOSTED_EXPLICIT_READONLY_PASS',phase='cycle_complete',
            sslmode='verify-full',ca_validated=True,hostname_validated=True,jit=True,
            session_readonly_setting=False,member_rows_read=0,application_writes=0,migration_applied=False)
    except Exception as error:
        result.update(reason=str(error) if isinstance(error,Stop) else type(error).__name__)
    finally:
        if db:db.close()
        if ledger:
            result['query_budget_used']=ledger.queries
            ledger.close()
        if (folder/'lease-request.json').exists():
            try:revoke(token,folder);result['jit_revoked']=True
            except Exception as error:
                result['initial_revoke_status']=type(error).__name__
                time.sleep(20)
                try:
                    root='/v1/projects/'+jit.PROJECT
                    state=jit.api(token,root+'/jit-access').get('state')
                    items=jit.api(token,root+'/database/jit/list').get('items')
                    result['jit_revoked']=state=='disabled' and items==[]
                    save(folder/'revocation-confirmation.json',{'jit_state':state,'remaining_mappings':len(items) if isinstance(items,list) else None})
                except Exception:result['jit_revoked']=False
            if not result.get('jit_revoked'):result['status']='NO_GO'
        del token
        save(folder/'result.json',result)
    print(json.dumps(result))
    return result['status']=='HOSTED_EXPLICIT_READONLY_PASS'

if __name__=='__main__':
    try:sys.exit(0 if main(*[pathlib.Path(x) for x in sys.argv[1:]]) else 2)
    except Exception as error:
        print(json.dumps({'status':'NO_GO','reason':str(error) if isinstance(error,Stop) else type(error).__name__}));sys.exit(2)
