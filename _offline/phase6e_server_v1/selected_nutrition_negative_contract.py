"""OFFLINE prepared contract; no actual integration evidence.

Six existing intake/edit denials and one explicit intake reset. Expiry is a
separate synthetic clock contract, NOT permission to change a stored clock.
No SQL, Auth, transport, retries or new food/target policy is implemented here.
"""
import copy
import hashlib
import pathlib

BASE_COMMIT='03897e383ca9d3f4b9eb0eafbb3bba2776415c9a'
PINS={
 '_offline/phase6e_server_v1/domain.cjs':'cc9647a2beab3fdf8c0fa9e25746a70e93ee2a4f91f8d56930d1c183d08ddd11',
 '_offline/phase6e_server_v1/worker.cjs':'377cb2032b92c0df7f1f67cc72bca2b8612c2904ca38fa2f3a88a59d39a2928c',
 'nutrition-rules-demo/model.js':'563e8228f6b0cc6f29252a33535d45ba48f8d4955fdfdb40841b9b06ce148d88',
 'nutrition-rules-demo/catalog.js':'bca6cc1ea0716e8a943c28e5178f7340860cee2afa93f12ff437fe135dd467c5',
 'nutrition-rules-demo/fixtures.js':'bf30c336f8deb49243c01d2c3c059858c890eb8738ac3e05510bd56559ca66b5',
}
DENIALS={'excluded_product':'excluded','allergy_soy':'excluded',
         'missing_allergies':'missing_allergies','missing_target':'missing_target',
         'no_target':'no_target_rule','target_version':'source_conflict'}
PREFIX='B_nutrition_negative_'
RESET=PREFIX+'reset'


def steps(Step):
    result=[]
    for name in DENIALS:
        result.append(Step(PREFIX+name+'_intake','I3','action',slice='intake15',action='intake',data=PREFIX+name+'_intake'))
        result.append(Step(PREFIX+name+'_edit','I5','action',slice='plans16_17',action='edit',data=PREFIX+name+'_edit',outcome='denied'))
    result.append(Step(RESET,'I3','action',slice='intake15',action='intake',data=RESET))
    return tuple(result)


def relevant(step):
    return step.id==RESET or step.id in {PREFIX+n+'_'+suffix for n in DENIALS for suffix in ('intake','edit')}


def denial(step):
    found=[code for name,code in DENIALS.items() if step.id==PREFIX+name+'_edit']
    require(len(found)==1,'negative_denial_unbound')
    return found[0]


def request_for(step, baseline):
    require(baseline is not None,'negative_baseline_missing')
    require(relevant(step) and step.data==step.id and step.mount=='B' and step.role=='b', 'negative_step_binding')
    if step.id==RESET:request=reset_request(baseline)
    else:
        name=next(n for n in DENIALS if step.id in (PREFIX+n+'_intake',PREFIX+n+'_edit'))
        request=request_pair(name,baseline)[1 if step.id.endswith('_edit') else 0]
    is_intake=request['action']=='intake'
    require(step.action==request['action'] and step.outcome==('success' if is_intake else 'denied') and
            step.slice==('intake15' if is_intake else 'plans16_17') and not step.repeat and not step.fault,
            'negative_step_binding')
    return request


class ContractError(ValueError):
    pass


def require(value, code):
    if not value:raise ContractError(code)


def verify_sources(root=None):
    root=pathlib.Path(root) if root is not None else pathlib.Path(__file__).resolve().parents[2]
    for name,expected in PINS.items():
        require(hashlib.sha256((root/name).read_bytes()).hexdigest()==expected,'negative_source_changed')
    return dict(PINS)


def capture(state):
    require(state.get('route')=='B' and state.get('consent') is True and
            state.get('healthLatch') is False and state.get('review') is None,'negative_baseline_scope')
    require(state['history'][-1]['version']==state['active']['version'],'negative_baseline_history')
    return copy.deepcopy(state)


def request_pair(name, baseline):
    require(name in DENIALS,'negative_case')
    intake={k:copy.deepcopy(baseline['pair'][k]['fixture']['intake']) for k in ('training','nutrition')}
    catalog=baseline['pair']['nutrition']['fixture']['catalog']
    probe={'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':225}}
    if name in ('excluded_product','allergy_soy'):
        food,item=('potato',0) if name=='excluded_product' else ('tofu',1)
        row=baseline['active']['nutrition']['meals'][0]['items'][item]
        options=[x for x in row['alternatives'] if x['id']==food]
        require(len(options)==1,'negative_option_missing')
        foods=[x for x in catalog['foods'] if x['id']==food and x['version']==options[0]['version']]
        require(len(foods)==1,'negative_food_missing')
        if name=='allergy_soy':
            require('soy' in foods[0]['allergens']+foods[0]['mayContain'],'negative_allergen_missing')
            intake['nutrition']['allergies']={'status':'known','value':['soy']}
        else:intake['nutrition']['excluded']={'status':'known','value':[food]}
        probe={'domain':'nutrition_item','value':{'meal':0,'item':item,'food':food,
              'foodVersion':options[0]['version'],'grams':row['grams']}}
    elif name in ('missing_allergies','missing_target'):
        intake['nutrition'][name.removeprefix('missing_')]={'status':'missing','value':None}
    elif name=='no_target':intake['nutrition']['target']={'status':'not_applicable','value':None}
    else:
        target=intake['nutrition']['target']['value']
        require(type(target['version']) is int,'negative_target_version')
        target['version']+=1
        require(not any(t['id']==target['id'] and t['version']==target['version'] for t in catalog['targets']),
                'negative_target_version_exists')
    return {'action':'intake','data':intake},{'action':'edit','data':probe}


def reset_request(baseline):
    return {'action':'intake','data':{k:copy.deepcopy(baseline['pair'][k]['fixture']['intake'])
                                   for k in ('training','nutrition')}}


def check_intake(before, after, request):
    require(request['action']=='intake','negative_intake_action')
    for key in ('active','history','records','recordHistory','closed','dayClose'):
        require(after[key]==before[key],'negative_intake_preservation')
    expected=copy.deepcopy(before['pair']);expected['revision']+=1
    for key in ('training','nutrition'):
        expected[key]['revision']+=1;expected[key]['fixture']['intake']=copy.deepcopy(request['data'][key])
    require(after['pair']==expected,'negative_intake_binding')
    require(after['revision']==before['revision']+1 and after['sourceGeneration']==before['sourceGeneration']+1 and
            after['sourceRevision']==before['sourceRevision']+1,'negative_intake_revision')
    require(after['intakeHistory']==before['intakeHistory']+[expected],'negative_intake_history')
    require(after['review'] is None and after['proposal'] is None and after['member'] is False and
            after['trainer'] is False and after['status']=='reassess' and after['reason']=='intake',
            'negative_intake_invalidation')


def check_denial(name, before, actual_after, actual_code):
    require(name in DENIALS and actual_code==DENIALS[name],'negative_wrong_denial')
    require(actual_after==before,'negative_denial_mutation')
    # State equality alone does not establish a DB rollback or receipt/outbox absence.
    return {'status':'STATE_CHECKED_REQUIRES_WRITE_PAIR_AND_TERMINAL','READY':False}


def check_after(step,before,after,baseline,request):
    require(request==request_for(step,baseline),'negative_request_binding')
    if step.action=='intake':check_intake(before,after,request)
    else:require(after==before,'negative_denial_mutation')
    # Actual denial code, audit writes and terminal are checked separately by
    # runner validate_outcome/validate_pair, AFTER the measured receipt is saved.


def expiry_fixture(baseline):
    """Explicit synthetic copies only. Never patches target/other expiry bounds."""
    require(baseline.get('review') is None,'negative_expiry_pending')
    catalog=baseline['pair']['nutrition']['fixture']['catalog']
    ref=baseline['pair']['nutrition']['fixture']['intake']['target']['value']
    targets=[t for t in catalog['targets'] if t['id']==ref['id'] and t['version']==ref['version']]
    require(len(targets)==1,'negative_expiry_target_missing');at=targets[0]['expires']
    other=[catalog['expires'],baseline['pair']['link']['expires'],baseline['pair']['training']['expires'],
           baseline['pair']['nutrition']['expires'],baseline['recovery']['sources']['expires']]
    require(type(at) is int and baseline['clock']<at and all(type(x) is int and x>at for x in other),
            'negative_expiry_masked_by_other_source')
    valid=copy.deepcopy(baseline);expired=copy.deepcopy(baseline)
    valid['clock']=at-1;expired['clock']=at
    return valid,expired,{'action':'edit','data':{'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':225}}}


def proposal(baseline):
    entries=[]
    for name,code in DENIALS.items():
        setup,probe=request_pair(name,baseline)
        for suffix,request,slice_name,outcome in (('intake',setup,'intake15','success'),
                                                ('edit',probe,'plans16_17',code)):
            entries.append({'id':'B_nutrition_negative_'+name+'_'+suffix,'mount':'B','role':'b',
                'slice':slice_name,'request':request,'expected':outcome,'total_bound':None})
    entries.append({'id':'B_nutrition_negative_reset','mount':'B','role':'b','slice':'intake15',
                    'request':reset_request(baseline),'expected':'success','total_bound':None})
    return {'status':'REQUEST_MAPPING_NOT_EXECUTION','READY':False,'execution_allowed':False,
        'base_commit':BASE_COMMIT,'source_pins':dict(PINS),
        'after':'B_nutrition_restore_apply','before':'B_compare','entries':entries,
        'reference_steps':173,'additional_steps':13,
        'expiry':{'status':'PURE_CLOCK_CONTRACT_ONLY','expected':'expired_target',
                  'runtime_blocker':'no admitted clock-advance/source-witness hook in current runner'},
        'required_runtime_checks':['actual after snapshot','exact denial code',
            'audit: no denied-request writes/receipt/outbox','protocol terminal',
            'durable pair before next dispatch','uncertain commit retained, no refund'],
        'unknowns':['Auth/internal SQL','HTTP reads','native lifecycle','measurement',
                    'WAL/IO','cleanup/safety','elapsed time'], 'total_bound':None}


def register(actual_steps):
    selected=[s for s in actual_steps if relevant(s)]
    expected=[PREFIX+n+'_'+suffix for n in DENIALS for suffix in ('intake','edit')]+[RESET]
    require([s.id for s in selected]==expected,'negative_register_incomplete')
    ids=[s.id for s in actual_steps]
    start=ids.index('B_nutrition_restore_apply')+1
    require(ids[start:start+13]==expected and ids[start+13]=='B_compare','negative_register_order')
    return {'status':'PREPARED_NOT_EXECUTED','READY':False,'execution_allowed':False,
        'frozen_source_pins':dict(PINS),'candidate_binding':'runner source_manifest + register_sha256',
        'entries':[{'step':s.id,'selector':s.data,'action':s.action,'outcome':s.outcome,
                    'denial':denial(s) if s.outcome=='denied' else None,'total_bound':None} for s in selected],
        'baseline':'actual B before first negative intake; reset is a new intake, never history rewind',
        'expiry':'PURE_ONLY; no admitted clock hook; other source expiry can mask target expiry',
        'required_checks':['durable after','specific outcome','audit pair','protocol terminal'],
        'unknowns':['Auth/internal SQL','HTTP reads','native lifecycle','measurement','WAL/IO','cleanup/safety','time'],
        'total_bound':None,'unknown_is_zero':False}
