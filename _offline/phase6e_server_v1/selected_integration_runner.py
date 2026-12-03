"""Selected I0-I6 orchestration. No bootstrap, dispatch, migration or retry entry.

An already admitted local context is supplied by the separately approved runner.
Fake adapters exercise this control flow but can never produce integration PASS.
The command-line entry prints a plan only; it cannot start an environment.
"""
import copy
import hashlib
import json
import os
import pathlib
import re
import time
import uuid
from dataclasses import asdict, dataclass

from protocol import secondary_failures, _secondary

PHASES = ('I0', 'I1', 'I2', 'I3', 'I4', 'I5', 'I6')
SLICES = ('registration12', 'workout12', 'recovery19_today20', 'review18',
          'preferences', 'signals13_14', 'intake15', 'plans16_17')
SCHEMA = 'fmz6e_integration_private'
REQUIRED_GATES = ('execution_authorization', 'clean47', 'empty_local_dry_run',
    'private_evidence', 'bootstrap_auth_route', 'internal_sql_budget', 'io_wal',
    'scoped_auth_witness', 'auth_cleanup', 'protected_control')
CLOSURE_FLAGS=('complete','source_unchanged','owned_workspaces_absent','owned_auth_absent',
    'protected_control_preserved','producer_stopped','private_readback_verified','io_complete','wal_complete')


def sha(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'),
                                     ensure_ascii=True).encode()).hexdigest()


class Stop(RuntimeError):
    """Only fixed categories are exported, never arbitrary exception text."""


@dataclass(frozen=True)
class Step:
    id: str
    phase: str
    kind: str
    mount: str = 'B'
    role: str = 'b'
    slice: str = 'review18'
    action: str = ''
    data: str = 'empty'
    outcome: str = 'success'
    repeat: str = ''
    fault: str = ''


def denial_code(step):
    """One expected layer/cause per negative action; no generic 403 success."""
    from selected_nutrition_negative_contract import relevant, denial
    if relevant(step):return denial(step)
    if step.outcome=='injected':return 'injected_failure'
    if step.outcome=='stale':return 'version_conflict'
    if step.kind=='read' and step.outcome=='denied':return 'workspace_denied'
    name=step.id
    if name in ('A_checkin_missing','B_checkin_missing'):return 'missing'
    if name=='B_nutrition_wrong_version':return 'food_source'
    if name=='B_nutrition_item_altered':return 'duplicate_conflict'
    if name.endswith(('_notice_missing','_notice_closed')):return 'notice_unavailable'
    if name.endswith('_notice_trainer'):return 'release_slice_denied' if step.mount=='A' else 'workspace_denied'
    if name.endswith(('_wrong_approver','_no_trainer','_no_start','_no_finish')) or '_21_' in name:return 'release_slice_denied'
    if name.endswith(('_unconfirmed','_trainer_required')) or name=='B_invalidated':return 'approvals'
    if name.endswith('_rebound'):return 'duplicate_conflict'
    if name.endswith(('_not_started','_double_finish')):return 'workout_not_started'
    if name.endswith(('_consent','_revoked')):return 'consent'
    if name=='B_missing':return 'comparison_incomplete'
    if name=='B_health_apply':return 'safety'
    raise Stop('unbound_negative_case')


def steps():
    """One fixed sequence, selected actions only. No unregistered late actions."""
    from selected_nutrition_negative_contract import steps as negative_steps
    from selected_checkin_contract import before_recovery, after_recovery
    result = [Step('identity', 'I1', 'identity'), Step('fixtures', 'I2', 'fixtures')]
    for route in ('A', 'B'):
        role = route.lower()
        def add(name, action='', *, slice='review18', data='empty', outcome='success',
                repeat='', fault='', actor=role, kind='action', phase='I3'):
            result.append(Step(route+'_'+name, phase, kind, route, actor, slice,
                               action, data, outcome, repeat, fault))
        add('read', kind='read')
        result.extend(before_recovery(Step,route))
        add('recovery', 'recovery', slice='recovery19_today20', data='recovery')
        result.extend(after_recovery(Step,route))
        for name,outcome,repeat,actor,fault in (
            ('notice_fault','injected','',role,'after_outbox'),
            ('notice_seen','success','',role,''),
            ('notice_replay','replay',route+'_notice_seen',role,''),
            ('notice_again','success','',role,''),
            ('notice_trainer','denied','','trainer',''),
            ('notice_missing','denied','',role,'')):
            add(name,'notice_seen',slice='recovery19_today20',data='notice_missing' if name=='notice_missing' else 'notice_current',
                outcome=outcome,repeat=repeat,actor=actor,fault=fault,phase='I5' if outcome!='success' else 'I3')
        add('unconfirmed', 'apply', outcome='denied')
        add('confirm', 'confirm')
        if route == 'A':
            add('trainer_required', 'apply', outcome='denied')
            add('wrong_approver', 'approve', outcome='denied')
            add('approve', 'approve', actor='trainer')
        else:
            add('no_trainer', 'approve', outcome='denied')
        for fault in ('after_head', 'after_revision', 'after_receipt', 'after_outbox'):
            add('fault_'+fault, 'apply', outcome='injected', fault=fault, phase='I5')
        add('apply', 'apply')
        add('notice_closed','notice_seen',slice='recovery19_today20',data='notice_closed',outcome='denied',phase='I5')
        add('replay', 'apply', repeat=route+'_apply', outcome='replay', phase='I5')
        add('rebound', 'reject', repeat=route+'_apply', outcome='denied', phase='I5')
        add('stale', 'reject', repeat=route+'_apply', outcome='stale', phase='I5')
        add('edit', 'edit', slice='recovery19_today20', data='time')
        add('confirm2', 'confirm')
        if route == 'A': add('approve2', 'approve', actor='trainer')
        add('apply2', 'apply')
        add('restore', 'restore', data='restore2')
        add('restore_unconfirmed', 'apply', outcome='denied')
        add('confirm3', 'confirm')
        if route == 'A': add('approve3', 'approve', actor='trainer')
        add('apply3', 'apply')
        add('history', kind='history', phase='I4')
        add('edit_reject', 'edit', slice='recovery19_today20', data='time_other')
        add('reject', 'reject')
        if route == 'A':
            add('edit_block', 'edit', slice='recovery19_today20', data='time')
            add('block', 'block', actor='trainer')
        add('preferences', 'preferences', slice='preferences', data='preferences')
        add('relogin', kind='relogin', phase='I4')
        for action in ('record', 'finish_day', 'finish_workout'):
            add('21_'+action, action, outcome='denied', phase='I5')
    for slice in ('registration12', 'workout12'):
        for route in ('A', 'B'):
            mount = slice+'_'+route
            def reg(name, action='', data='empty', outcome='success', repeat='', fault='', kind='action'):
                result.append(Step(mount+'_'+name, 'I5' if outcome!='success' else 'I3', kind,
                                   mount, route.lower(), slice, action, data, outcome, repeat, fault))
            reg('read', kind='read')
            if slice == 'workout12':
                reg('not_started', 'register12', 'draft', 'denied')
                reg('start', 'start12')
            else:
                reg('no_start', 'start12', outcome='denied')
                reg('no_finish', 'finish12', outcome='denied')
            reg('register', 'register12', 'draft')
            reg('replay', 'register12', 'draft', 'replay', mount+'_register')
            reg('stale', 'register12', 'draft', 'stale', mount+'_register')
            for fault in ('after_head', 'after_revision', 'after_receipt'):
                reg(fault, 'register12', 'corrected_draft', 'injected', fault=fault)
            reg('correct', 'register12', 'corrected_draft')
            if slice == 'workout12':
                reg('finish', 'finish12')
                reg('double_finish', 'finish12', outcome='denied')
            reg('history', kind='history')
            reg('relogin', kind='relogin')
            reg('revoke', 'revoke')
            reg('consent', 'register12', 'draft', 'denied')
    result += [Step('cross_member', 'I5', 'read', 'A', 'b', outcome='denied'),
        Step('cross_trainer', 'I5', 'read', 'B', 'trainer', outcome='denied'),
        Step('control_denied', 'I5', 'read', 'A', 'outsider', outcome='denied'),
        Step('B_nutrition_item', 'I3', 'action', slice='plans16_17', action='edit', data='nutrition_item'),
        Step('B_nutrition_item_replay', 'I5', 'action', slice='plans16_17', action='edit', data='nutrition_item', repeat='B_nutrition_item', outcome='replay'),
        Step('B_nutrition_item_altered', 'I5', 'action', slice='plans16_17', action='edit', data='nutrition_altered', repeat='B_nutrition_item', outcome='denied'),
        Step('B_nutrition_item_stale', 'I5', 'action', slice='plans16_17', action='edit', data='nutrition_item', repeat='B_nutrition_item', outcome='stale'),
        Step('B_nutrition_wrong_version', 'I5', 'action', slice='plans16_17', action='edit', data='nutrition_wrong_version', outcome='denied'),
        Step('B_nutrition_confirm', 'I3', 'action', action='confirm'),
        Step('B_nutrition', 'I3', 'action', slice='plans16_17', action='edit', data='nutrition'),
        Step('B_invalidated', 'I5', 'action', action='apply', outcome='denied'),
        Step('B_nutrition_confirm2', 'I3', 'action', action='confirm'),
        *[Step('B_nutrition_fault_'+fault, 'I5', 'action', action='apply', outcome='injected', fault=fault)
          for fault in ('after_head', 'after_revision', 'after_receipt', 'after_outbox')],
        Step('B_nutrition_apply', 'I3', 'action', action='apply'),
        Step('B_nutrition_apply_replay', 'I5', 'action', action='apply', repeat='B_nutrition_apply', outcome='replay'),
        Step('B_nutrition_restore', 'I3', 'action', action='restore', data='nutrition_restore'),
        Step('B_nutrition_restore_unconfirmed', 'I5', 'action', action='apply', outcome='denied'),
        Step('B_nutrition_restore_confirm', 'I3', 'action', action='confirm'),
        Step('B_nutrition_restore_apply', 'I3', 'action', action='apply'),
        *negative_steps(Step),
        Step('B_compare', 'I3', 'action', slice='signals13_14', action='compare_window', data='comparison'),
        Step('B_missing', 'I5', 'action', slice='signals13_14', action='compare_window', data='incomplete_comparison', outcome='denied'),
        Step('B_intake', 'I3', 'action', slice='intake15', action='intake', data='intake'),
        Step('B_build', 'I3', 'action', slice='intake15', action='build'),
        Step('B_health', 'I5', 'action', slice='signals13_14', action='health', data='health'),
        Step('B_health_apply', 'I5', 'action', action='apply', outcome='denied'),
        Step('B_revoke', 'I5', 'action', action='revoke'),
        Step('B_checkin_revoked', 'I5', 'action', slice='recovery19_today20', action='complete', outcome='denied'),
        Step('B_revoked', 'I5', 'action', slice='intake15', action='build', outcome='denied'),
        Step('scoped_security', 'I5', 'security'),
        Step('selected_browser', 'I4', 'browser'),
        Step('producer_stop', 'I6', 'stop'), Step('cleanup', 'I6', 'cleanup'),
        Step('final', 'I6', 'final')]
    return tuple(result)


def source_manifest(root):
    from workday_release import closure
    prefix = '_offline/phase6e_server_v1/'
    names = ('selected_integration_runner.py', 'selected_integration_backend.py',
        'selected_context_adapter.py', 'test_selected_context_adapter.py',
        'selected_auth_bootstrap.py', 'test_selected_auth_bootstrap.py',
        'selected_auth_metadata.py', 'test_selected_auth_metadata.py',
        'selected_security_witness.py', 'test_selected_security_witness.py',
        'test_selected_integration_runner.py', 'test_selected_integration_backend.py',
        'selected_notice_contract.py', 'test_selected_notices.py',
        'selected_nutrition_contract.py', 'test_selected_nutrition.py',
        'selected_nutrition_negative_contract.py', 'test_selected_nutrition_negative.py',
        'selected_protocol_terminal.py', 'test_selected_protocol_terminal.py',
        'native_observation.py', 'test_native_observation.py',
        'selected_checkin_contract.py', 'test_selected_checkin.py',
        'server.py', 'store.py', 'protocol.py',
        'registration_store.py', 'composed_store.py', 'release_selection.py',
        'release_matrix.py', 'ci_profile.py', 'worker.cjs', 'domain.cjs',
        'registration12.cjs', 'workout12.cjs', 'outbox.py', 'selected_integration_browser.cjs')
    entries = [prefix+n for n in names]
    # OriginalReplay loads these fixed repository modules dynamically. Include
    # their actual closure rather than treating adapter hashes as sufficient.
    from selected_security_witness import MODULES
    entries += list(MODULES.values())
    entries += [p.relative_to(root).as_posix() for p in
                (root/prefix/'supabase/migrations').glob('*.sql')]
    entries += [p.relative_to(root).as_posix() for p in (root/'supabase/migrations').glob('*.sql')]
    return closure(root, entries)


def plan(root):
    from selected_notice_contract import register
    from selected_nutrition_contract import register as nutrition_register
    from selected_nutrition_negative_contract import register as negative_register
    from selected_checkin_contract import register as checkin_register
    manifest = source_manifest(pathlib.Path(root))
    return {'status': 'PREPARED_NOT_EXECUTED', 'READY': False, 'full_day21': False,
        'sources': manifest, 'source_sha256': sha(manifest),
        'steps': [asdict(s) for s in steps()], 'slices': list(SLICES),
        'notice_cost_register':register(steps()),
        'nutrition_contract':nutrition_register(steps()),
        'nutrition_negative_contract':negative_register(steps()),
        'checkin_contract':checkin_register(steps()),
        'gates': list(REQUIRED_GATES), 'bootstrap': 'NOT_CALLED; admitted ctx required',
        'unknown_internal_sql_is_zero': False, 'new_execution_authorization': False,
        'budget': 'Each step needs a proven positive bound plus suffix cleanup/closure reserves; no default grant',
        'hosted': False}


class Journal:
    """Exclusive run directory; fsynced immutable receipts, verified on readback."""
    def __init__(self, directory, run_id):
        self.path = pathlib.Path(directory)/str(uuid.UUID(run_id))
        self.path.mkdir(parents=True, exist_ok=False)
        self.hashes = {}

    def save(self, name, value):
        if not re.fullmatch(r'[A-Za-z0-9_-]+', name): raise Stop('receipt_name')
        data = json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode()
        if len(data)>4*1024*1024: raise Stop('receipt_size')
        target = self.path/(name+'.json')
        temporary = self.path/(name+'.'+uuid.uuid4().hex+'.part')
        with temporary.open('xb') as f:
            f.write(data); f.flush(); os.fsync(f.fileno())
        # Publish a complete file exclusively. Unlike replace(), a racing writer
        # cannot overwrite original evidence. Failed publications keep the .part.
        os.link(temporary,target)
        temporary.unlink()
        digest = hashlib.sha256(data).hexdigest()
        if hashlib.sha256(target.read_bytes()).hexdigest()!=digest: raise Stop('receipt_readback')
        self.hashes[name] = digest
        return digest


class Budget:
    """Charge dispatches before sending. Failures never credit back capacity."""
    def __init__(self, grant, clock=time.monotonic):
        self.clock=clock; self.started=clock(); self.grant=copy.deepcopy(grant)
        self.used=0; self.phase_used={p:0 for p in PHASES}; self.current=None
        self.step_used=0; self.cleanup=False; self.cleanup_started=None
        if set(grant)!= {'total','seconds','cleanup_seconds','cleanup_reserve','steps','phases'}: raise Stop('budget_shape')
        if any(type(grant[k]) is not int or grant[k]<=0 for k in ('total','seconds','cleanup_reserve')): raise Stop('budget_bound')
        if type(grant['cleanup_seconds']) is not int or not 1<=grant['cleanup_seconds']<=120: raise Stop('cleanup_time_bound')
        if set(grant['phases'])!=set(PHASES): raise Stop('phase_budget')
        if set(grant['steps'])!={s.id for s in steps()}: raise Stop('complete_step_budget')
        if any(type(v) is not int or v<=0 for v in [*grant['steps'].values(),*grant['phases'].values()]): raise Stop('unknown_cost')
        if sum(grant['steps'].values())>grant['total']: raise Stop('normal_budget')
        for p in PHASES:
            if sum(grant['steps'][s.id] for s in steps() if s.phase==p)>grant['phases'][p]: raise Stop('phase_capacity')
        # A failed run can additionally need producer stop, scoped inspection and
        # closure. These are reserved, not presumed to cost zero on an early stop.
        if sum(grant['steps'].values())+grant['cleanup_reserve']>grant['total']: raise Stop('safety_budget')

    def begin(self, step):
        self.current=step; self.step_used=0
        if self.clock()-self.started>=self.grant['seconds']: raise Stop('time_budget')
        if self.used+self.grant['steps'][step.id]+self.grant['cleanup_reserve']>self.grant['total']:
            raise Stop('cleanup_reserve')

    def charge(self, n=1):
        if type(n) is not int or n<=0: raise Stop('unknown_cost')
        if self.current is None: raise Stop('unregistered_dispatch')
        if self.cleanup and self.clock()-self.cleanup_started>=self.grant['cleanup_seconds']: raise Stop('cleanup_time_budget')
        if self.clock()-self.started>=self.grant['seconds'] and not self.cleanup: raise Stop('time_budget')
        limit=self.grant['total'] if self.cleanup else self.grant['total']-self.grant['cleanup_reserve']
        if self.used+n>limit: raise Stop('command_budget')
        if not self.cleanup and self.step_used+n>self.grant['steps'][self.current.id]: raise Stop('step_budget')
        if not self.cleanup and self.phase_used[self.current.phase]+n>self.grant['phases'][self.current.phase]: raise Stop('phase_budget')
        self.used+=n; self.step_used+=n; self.phase_used[self.current.phase]+=n

    def safety_mode(self):
        if not self.cleanup:self.cleanup_started=self.clock()
        self.cleanup=True
        if self.current is None:self.current=Step('safety_close','I6','stop')


def validate_pair(before, after, intent, observed):
    """Metadata only; compare exact rows/ops, not count-only or endpoint claims."""
    is_hash=lambda value:isinstance(value,str) and re.fullmatch('[0-9a-f]{64}',value) is not None
    is_uuid=lambda value:isinstance(value,str) and re.fullmatch('[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}',value) is not None
    if not all(isinstance(value,dict) for value in (before,after,intent)):
        raise Stop('pair_shape')
    if not all(is_hash(value.get(key)) for value in (before,after) for key in ('control_sha','scope_sha')) or not is_hash(intent.get('after_scope_sha')):
        raise Stop('pair_hash_missing')
    if not isinstance(observed,list) or not isinstance(intent.get('writes'),list):
        raise Stop('audit_shape')
    required={'table','operation','key_sha','actor_sha','workspace','request_id','xid'}
    if any(not isinstance(w,dict) or set(w)!=required for w in observed): raise Stop('audit_shape')
    expected=intent['writes']
    if any(not isinstance(w,dict) or set(w)!=required-{'xid'} for w in expected): raise Stop('intent_shape')
    tables={SCHEMA+'.'+name for name in ('workspaces','revisions','requests','outbox')}
    for w in [*observed,*expected]:
        if w['table'] not in tables or w['operation'] not in ('INSERT','UPDATE','DELETE') or not all(is_hash(w[k]) for k in ('key_sha','actor_sha')) or not all(is_uuid(w[k]) for k in ('workspace','request_id')):
            raise Stop('write_identity_shape')
    stripped=[{k:v for k,v in w.items() if k!='xid'} for w in observed]
    # Multisets retain duplicates but do not assume PostgreSQL DELETE ordering.
    if sorted(stripped,key=sha)!=sorted(expected,key=sha): raise Stop('unexpected_or_missing_write')
    if observed and len({w['xid'] for w in observed})!=1: raise Stop('transaction_binding')
    if any(not isinstance(w['xid'],str) or re.fullmatch('[1-9][0-9]*',w['xid']) is None for w in observed): raise Stop('transaction_identity')
    if before['control_sha']!=after['control_sha']: raise Stop('protected_drift')
    if after['scope_sha']!=intent['after_scope_sha']: raise Stop('scope_postcondition')
    if not expected and before['scope_sha']!=after['scope_sha']: raise Stop('denial_changed_state')
    if type(after.get('own_temp_writes')) is not int or after['own_temp_writes']!=0 or after.get('io_complete') is not True: raise Stop('io_unverified')
    if after.get('terminal_confirmed') is not True: raise Stop('terminal_unverified')
    return True


def execute(admission, backend, journal, *, actual_sources, clock=time.monotonic):
    """No environment construction. Caller cannot promote fake results to PASS."""
    if admission.get('kind')!='LOCAL_SELECTED_DISPOSABLE' or admission.get('full_day21') is not False:
        raise Stop('scope_not_admitted')
    if admission.get('source_sha256')!=sha(actual_sources): raise Stop('source_binding')
    if admission.get('register_sha256')!=sha([asdict(s) for s in steps()]): raise Stop('register_binding')
    if not re.fullmatch(r'[0-9a-f]{40}',admission.get('source_commit','')): raise Stop('source_commit')
    uuid.UUID(admission['run_id'])
    authorization_sha=sha({k:admission.get(k) for k in ('kind','run_id','source_commit',
        'source_sha256','register_sha256','budget','full_day21','fixture_expires_at','actors')})
    if not backend.simulated:
        for name in REQUIRED_GATES:
            receipt=admission.get('gates',{}).get(name,{})
            if receipt.get('run_id')!=admission['run_id'] or receipt.get('source_sha256')!=sha(actual_sources) or receipt.get('status')!='PASS':
                raise Stop('gate_'+name)
            if name=='execution_authorization' and receipt.get('authorization_sha256')!=authorization_sha:
                raise Stop('authorization_budget_binding')
            # The trusted gate verifies original files, not self-asserted JSON.
            if backend.verify_gate(name,receipt) is not True: raise Stop('gate_original_'+name)
    meter=Budget(admission['budget'],clock)
    done=[]; primary=None; secondary=[]; current=None; pending=False; attach_started=False
    try:
        journal.save('admission', {'run_id':admission['run_id'], 'source_commit':admission['source_commit'],
            'sources':actual_sources,'source_sha256':sha(actual_sources),'register_sha256':admission['register_sha256'],
            'simulated':backend.simulated,'budget':admission['budget'],'full_day21':False,'authorization_sha256':authorization_sha})
        attach_started=True
        backend.attach(meter,admission,journal)
        for current in steps():
            meter.begin(current)
            before,intent=backend.prepare(current)
            journal.save(current.id+'-before',before)
            journal.save(current.id+'-intent',intent)
            pending=True
            journal.save(current.id+'-started',{'run_id':admission['run_id'],'step':current.id,'phase':current.phase})
            outcome=None; action_error=None
            try: outcome=backend.perform(current,intent)
            except BaseException as error: action_error=error
            # Even an unknown/failed outcome attempts the independent nameting.
            try:
                after,observed=backend.measure(current,before,intent)
                journal.save(current.id+'-after',after)
                journal.save(current.id+'-observed',observed)
            except BaseException as measurement_error:
                if action_error is not None:
                    _secondary(action_error,'after_measurement',measurement_error)
                    raise action_error
                raise
            if action_error is not None: raise action_error
            backend.validate_outcome(current,outcome)
            validate_pair(before,after,intent,observed)
            pair_hash=journal.save(current.id+'-validated',{'phase':'pair_validated','step':current.id,
                'before':journal.hashes[current.id+'-before'],'after':journal.hashes[current.id+'-after'],
                'writes':len(observed),'commands':meter.step_used})
            backend.pair_saved(current,pair_hash)
            pending=False;done.append(current.id)
        terminal=backend.finish()
        if any(terminal.get(k) is not True for k in CLOSURE_FLAGS): raise Stop('closure_unverified')
        if terminal.get('source_sha256')!=sha(actual_sources): raise Stop('closure_source')
        if any(type(terminal.get(k)) is not int or terminal[k]!=0 for k in ('own_temp_writes','writes_outside_allowlist','unknown_dispatches')):
            raise Stop('closure_accounting')
        result={'status':'FAKE_CONTRACT_PASS' if backend.simulated else 'LOCAL_SELECTED_PASS',
            'READY':False,'hosted':False,'run_id':admission['run_id'],'completed':done,
            'commands':meter.used,'phases':meter.phase_used,'closure':terminal,
            'source_sha256':sha(actual_sources),'scope':'local selected integration only; not 6E-11 or owner acceptance'}
        journal.save('result',result)
        return result
    except BaseException as error:
        primary=error
        meter.safety_mode()
        # Never delete fixtures after a missing pair. Stop producers/close owned
        # handles via the admitted bounded safety path; retain incomplete evidence.
        try:
            if attach_started:backend.abort(allow_fixture_delete=not pending)
        except BaseException as cleanup_error: secondary.append({'phase':'abort','class':type(cleanup_error).__name__})
        secondary += list(secondary_failures(error))
        try: journal.save('stop',{'status':'INCOMPLETE','READY':False,'phase':current.phase if current else 'I0',
            'step':current.id if current else None,'class':type(error).__name__,
            'code':str(error) if isinstance(error,Stop) and re.fullmatch('[a-z_]+',str(error)) else 'execution_failure',
            'pair_incomplete':pending,'commands':meter.used,'completed':done,'secondary':secondary})
        except BaseException: pass  # The primary never becomes a storage/cleanup error.
        raise primary


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plan',action='store_true',required=True)
    parser.parse_args()
    print(json.dumps(plan(pathlib.Path(__file__).resolve().parents[2]),sort_keys=True))
