"""Prepared complete/recovery contract; no runtime evidence or cost grant.

Existing domain.cjs complete/recovery rules only. No imports of DB/Auth clients,
no IO except explicit trusted source verification, no physical-plan transition.
"""
import copy
import hashlib
import json
import pathlib

PINS={
 '_offline/phase6e_server_v1/domain.cjs':'cc9647a2beab3fdf8c0fa9e25746a70e93ee2a4f91f8d56930d1c183d08ddd11',
 '_offline/phase6e_server_v1/worker.cjs':'377cb2032b92c0df7f1f67cc72bca2b8612c2904ca38fa2f3a88a59d39a2928c',
 'recovery-checkin-demo/model.js':'7a6d700ec1c91727d9666f5a8f3795b4b07dfba7bcf07199311868d3b93f0505',
}
NAMES=('missing_record','missing','complete','replay','again','correct','corrected','restore_record','restored')
IDS={r+'_checkin_'+n for r in ('A','B') for n in NAMES}|{'B_checkin_revoked'}


class ContractError(ValueError):
    pass


def require(value,code):
    if not value:raise ContractError(code)


def verify_sources(root=None):
    root=pathlib.Path(root) if root is not None else pathlib.Path(__file__).resolve().parents[2]
    for path,sha in PINS.items():
        require(hashlib.sha256((root/path).read_bytes()).hexdigest()==sha,'checkin_source_changed')


def relevant(step):return step.id in IDS


def before_recovery(Step,route):
    return (Step(route+'_checkin_missing_record','I3','action',route,route.lower(),
                 'recovery19_today20','recovery','checkin_missing_record'),
            Step(route+'_checkin_missing','I5','action',route,route.lower(),
                 'recovery19_today20','complete',outcome='denied'))


def after_recovery(Step,route):
    def step(name,action='complete',data='empty',repeat='',outcome='success'):
        return Step(route+'_checkin_'+name,'I5' if outcome!='success' else 'I3','action',
                    route,route.lower(),'recovery19_today20',action,data,outcome,repeat)
    return (step('complete'),step('replay',repeat=route+'_checkin_complete',outcome='replay'),
            step('again'),step('correct','recovery','checkin_correct'),step('corrected'),
            step('restore_record','recovery','checkin_restore_record'),step('restored'))


def expected_completion(state):
    row=state['recovery']['rows'][-1]
    require(type(row['version']) is int and row['version']>=0 and isinstance(row['id'],str), 'checkin_record_source')
    return {'id':state['recovery']['agenda']['checkin']['id'],'record':row['id'],'version':row['version']}


def data(selector,state):
    require(selector in ('checkin_missing_record','checkin_correct','checkin_restore_record'),'checkin_selector')
    row=state['recovery']['rows'][-1];expected_completion(state)
    value={'checkin_missing_record':None,'checkin_correct':5,'checkin_restore_record':6}[selector]
    if selector=='checkin_correct':require(row['value']==6,'checkin_correction_basis')
    if selector=='checkin_restore_record':require(row['value']==5,'checkin_restore_basis')
    return {'id':row['id'],'version':row['version'],'value':value}


def source_hash(state):
    # Exact domain invalidate() source tuple, not a second assessment rule.
    value={'pair':state['pair'],'recovery':state['recovery'],'records':state['records'],'health':state['healthLatch']}
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()


def check(step,before,actual_after,request):
    require(relevant(step) and step.mount in ('A','B') and before['route']==step.mount and
            step.role==step.mount.lower() and request['action']==step.action,'checkin_step_binding')
    after=actual_after
    if step.outcome in ('denied','replay'):
        require(after==before,'checkin_nonmutation')
        return
    require(step.outcome=='success','checkin_outcome')
    row=before['recovery']['rows'][-1]
    changed={'revision','audit','sourceRevision','sourceGeneration','sourceHash','proposal','review',
             'member','trainer','comparison','facts','notices','status','reason'}
    if step.action=='complete':
        require(request['data']=={} and row['value'] is not None,'checkin_complete_input')
        expected=expected_completion(before)
        if (before.get('completion') or {}).get('version')==row['version']:
            require(before['completion']==expected,'checkin_existing_binding')
            require(after==before,'checkin_noop_mutation')
            return
        changed.add('completion')
        require(after['completion']==expected,'checkin_completion_binding')
    else:
        require(step.action=='recovery' and request['data']==data(step.data,before),'checkin_correction_input')
        if row['value']==request['data']['value']:
            require(after==before,'checkin_noop_mutation');return
        changed.update(('recovery','recoveryHistory'))
        recovery=copy.deepcopy(before['recovery'])
        recovery['rows'][-1].update(value=request['data']['value'],version=row['version']+1)
        require(after['recovery']==recovery,'checkin_correction_binding')
        require(after['recoveryHistory']==before['recoveryHistory']+[recovery['rows']], 'checkin_retained_history')
        # completion is intentionally NOT in changed: the older completion must
        # survive correction; it no longer covers the newer record version.
    for key in before.keys()|after.keys():
        require(key in changed or before.get(key)==after.get(key),'checkin_retained_state')
    require(after['revision']==before['revision']+1 and after['sourceRevision']==before['sourceRevision']+1 and
            after['sourceGeneration']==before['sourceGeneration']+1,'checkin_revision')
    require(after['sourceHash']==source_hash(after),'checkin_source_hash')
    require(after['proposal'] is None and after['member'] is False and after['trainer'] is False and
            after['comparison'] is None,'checkin_invalidation')
    if after['review'] is not None:
        review=after['review']
        require(review['member'] is False and review['trainer'] is False and
                review['base']==after['active']['version'] and review['source']==after['sourceHash'] and
                review['sourceRevision']==after['sourceRevision'],'checkin_review_binding')
    require(after['audit']==before['audit']+[{'revision':after['revision'],'action':step.action,
        'role':'member','source':after['sourceHash'],'plan':after['active']['version']}],'checkin_audit')


def register(steps):
    selected=[s for s in steps if relevant(s)]
    require(len(selected)==19 and {s.id for s in selected}==IDS,'checkin_register_incomplete')
    return {'status':'PREPARED_NOT_EXECUTED','READY':False,'execution_allowed':False,
        'frozen_source_pins':dict(PINS),'candidate_binding':'source_manifest/register_sha256',
        'entries':[{'step':s.id,'action':s.action,'selector':s.data,'outcome':s.outcome,
                    'repeat':s.repeat,'total_bound':None} for s in selected],
        'semantics':'last saved recovery row only; no full-day completion, medical clearance or plan apply',
        'fresh_noop':'unchanged state; new request receipt/outbox accounting still required',
        'required_checks':['durable after snapshot','specific outcome','audit pair','protocol terminal'],
        'unknowns':['Auth/internal SQL','HTTP reads','native lifecycle','measurement','WAL/IO','cleanup/safety','time'],
        'total_bound':None,'unknown_is_zero':False}
