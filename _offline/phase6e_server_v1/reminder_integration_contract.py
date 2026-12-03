"""Offline reminder contract. No runtime entry, admission, clock hook or transport.

Steps use the selected runner's Step shape but deliberately have an UNSELECTED
slice. They are NOT appended to its 205 steps. All tests are synthetic evidence.
"""
import copy
import datetime as dt
import hashlib
import json
import math
import re
from pathlib import Path

import outbox

BASE_COMMIT = '6bad893e7bba8cf021aebb4b96629dd7f2bbd9b8'
SLICE = 'reminders_UNSELECTED'
FAULTS = ('after_head', 'after_revision', 'after_receipt', 'after_outbox')
UNKNOWN = ('Auth_requests_and_internal_SQL', 'native_connect_close', 'app_SQL',
           'authorization_and_snapshot_reads', 'audit_and_outbox', 'WAL_IO',
           'cleanup_and_safety_reserve', 'elapsed_seconds')
# Filled with reviewed current raw bytes; historical source manifests unchanged.
PINS = {'_offline/phase6e_server_v1/' + name: digest for name, digest in {
    'domain.cjs': '903f718fb4e381382021e4339d498867763e3ba1c12f811c2b3c42c3f68b7a0a',
    'worker.cjs': 'e5bdf7c5a0f90ab752e47ba9693aac4de33fb1d87c476b2f1f18709805d13f32',
    'store.py': 'ae9c3ca9ee0545f2f14bf3642cf6a605088d18002de08417cd683d06184978c7',
    'protocol.py': '5bb1221cb2acb06a2186c3e1401d0d7dda757dc5046b4ce1b8136f3cb566227d',
    'outbox.py': 'c79ad43791d3fa852c51887275dada259be242baa0eb1b2851a53cdd4f92163d',
    'reminder_adapter.cjs': '46b96787f1e815dfc7362dc593bd828fefc1f131b6b08afaf99fb2cb9a4197e0',
    'reminder_policy.cjs': '7de750b1bd536471a48dba6fa510ae2913f2c3c806c664a45d760c0af616819b',
    'reminder_fixture.cjs': 'b1b059d30ca7fdc99097e7f46cb3be4eb9baa8ce894e38b87489b048173acd3b',
    'release_selection.py': '2bcf99866c0efb5e7764d12dda6d491bd5d13c0967f43dedf1982d7565ec7528',
    'selected_integration_runner.py': '476464cc77a267b4e8cfc652ae16ae0170f46ed7901604accf4d3975fd71342e',
    'selected_integration_backend.py': 'd616620cbd301615574e7f85dcc7ee35d3fceb3fb584ea7488821fa5d2b836b1',
    'test_reminder_admission.py': '5ea3668f406419ec0822086d990afddf7c49066a002957445c3a8133539efd7e',
}.items()}


class ContractError(ValueError):
    pass


def require(value, code):
    if not value:
        raise ContractError(code)


def _same(left, right, *, dates=False):
    """Strict JSON equality; bool is never an int and object keys are strings.

    Only normalized SQL outbox rows may additionally carry actual datetime
    objects. Compare their exact ISO representation, without type coercion.
    """
    if type(left) is not type(right):
        return False
    if left is None:
        return True
    if type(left) in (str, bool, int):
        return left == right
    if type(left) is float:
        return math.isfinite(left) and math.isfinite(right) and left == right
    if type(left) is list:
        return len(left) == len(right) and all(_same(a, b, dates=dates) for a, b in zip(left, right))
    if type(left) is dict:
        return (all(type(k) is str for k in left) and all(type(k) is str for k in right)
                and left.keys() == right.keys()
                and all(_same(left[k], right[k], dates=dates) for k in left))
    return dates and type(left) is dt.datetime and left.isoformat() == right.isoformat()


def json_equal(left, right):
    return _same(left, right)


def verify_sources(root=None):
    root = Path(root) if root is not None else Path(__file__).resolve().parents[2]
    require(bool(PINS), 'reminder_sources_missing')
    for path, digest in PINS.items():
        require(hashlib.sha256((root / path).read_bytes()).hexdigest() == digest,
                'reminder_source_changed')
    return dict(PINS)


def steps(Step):
    """Independent proposed sequence, not accepted by release_selection.

    A due B fixture is an explicit NEW synthetic fixture, not a rewrite of the
    existing historical workspaces. Trainer read uses its separately owned A.
    Session expiry/relogin/clock require future separately admitted producers.
    """
    rows = []
    def add(name, kind='action', action='', data='empty', outcome='success',
            role='b', mount='B', repeat='', fault='', phase='I3'):
        rows.append(Step('reminder_' + name, phase, kind, mount, role, SLICE,
                         action, data, outcome, 'reminder_' + repeat if repeat else '', fault))
    add('default_off_preferences', action='reminder_preferences', data='preferences', outcome='denied')
    add('default_off_seen', action='reminder_seen', data='candidate', outcome='denied')
    add('fixture', kind='fixtures', phase='I2')
    add('member_read', kind='read', phase='I4')
    add('preferences', action='reminder_preferences', data='preferences')
    add('refresh', kind='read', phase='I4')
    add('relogin', kind='relogin', phase='I4')
    add('relogin_read', kind='read', phase='I4')
    add('trainer_read', kind='read', role='trainer', mount='A', phase='I4')
    add('trainer_write', action='reminder_preferences', data='preferences',
        role='trainer', mount='A', outcome='denied')
    add('foreign_read', kind='read', role='b', mount='A', outcome='denied', phase='I5')
    add('foreign_write', action='reminder_preferences', data='preferences',
        role='b', mount='A', outcome='denied', phase='I5')
    add('preferences_noop', action='reminder_preferences', data='preferences')
    add('preferences_replay', action='reminder_preferences', data='preferences',
        outcome='replay', repeat='preferences', phase='I5')
    add('altered_duplicate', action='reminder_preferences', data='disabled',
        outcome='denied', repeat='preferences', phase='I5')
    add('stale_CAS', action='reminder_preferences', data='disabled', outcome='stale', phase='I5')
    for fault in FAULTS:
        add('fault_' + fault, action='reminder_seen', data='candidate',
            outcome='injected', fault=fault, phase='I5')
    add('seen', action='reminder_seen', data='candidate')
    add('seen_replay', action='reminder_seen', data='candidate',
        outcome='replay', repeat='seen', phase='I5')
    add('seen_new_request', action='reminder_seen', data='candidate', outcome='denied', phase='I5')
    add('seen_refresh', kind='read', phase='I4')
    add('session_expired_read', kind='read', outcome='denied', phase='I5')
    add('session_expired_replay', action='reminder_seen', data='candidate',
        outcome='denied', repeat='seen', phase='I5')
    add('session_relogin', kind='relogin', phase='I4')
    add('revoke', action='revoke')
    add('revoked_replay', action='reminder_seen', data='candidate',
        outcome='denied', repeat='seen', phase='I5')
    add('revoked_read', kind='read', phase='I4')
    add('cleanup', kind='cleanup', phase='I6')
    return tuple(rows)


DENIALS = {'default_off_preferences': 'reminders_disabled', 'default_off_seen': 'reminders_disabled',
           'trainer_write': 'actor', 'foreign_read': 'workspace_denied', 'foreign_write': 'workspace_denied',
           'altered_duplicate': 'duplicate_conflict', 'stale_CAS': 'version_conflict',
           'seen_new_request': 'candidate_unavailable', 'session_expired_read': 'session_expired_or_revoked',
           'session_expired_replay': 'session_expired_or_revoked', 'revoked_replay': 'consent',
           **{'fault_' + f: 'injected_failure' for f in FAULTS}}


def request_for(step, captured_candidate=None):
    require(step in steps(type(step)) and step.kind == 'action', 'reminder_step_binding')
    if step.action == 'reminder_preferences' and step.data in ('preferences', 'disabled'):
        return {'action': step.action, 'data': {'zone': 'Europe/Amsterdam',
                'enabled': {k: step.data == 'preferences' for k in ('training', 'nutrition', 'checkin')}}}
    if step.action == 'reminder_seen' and step.data == 'candidate':
        if step.id == 'reminder_default_off_seen':
            return {'action': step.action, 'data': {}}  # Deliberately unavailable, rejected before Auth/DB.
        require(isinstance(captured_candidate, dict) and isinstance(captured_candidate.get('key'), str)
                and re.fullmatch('[a-f0-9]{64}', captured_candidate['key']), 'reminder_candidate_missing')
        return {'action': step.action, 'data': {'key': captured_candidate['key']}}
    require(step.action == 'revoke' and step.data == 'empty', 'reminder_selector')
    return {'action': 'revoke', 'data': {}}


def namespace(state):
    return copy.deepcopy(state.get('reminders', {'version': 1, 'person': state['person'],
        'link': state['link']['id'], 'route': state['route'],
        'preferences': {'zone': None, 'enabled': dict.fromkeys(('training', 'nutrition', 'checkin'), False)},
        'ledger': []}))


def check_state(before, actual_after, request, *, candidate=None):
    """Independent structural checks against the actual after snapshot.

    No second domain.transition result is used as the observed state. Candidate
    must be captured from the independently scoped BEFORE projection; never
    manufactured from the after ledger. Runtime source/actor binding is separate.
    """
    require(json_equal(before, before) and json_equal(actual_after, actual_after)
            and json_equal(request, request), 'reminder_snapshot_json')
    require(request.get('action') in ('reminder_preferences', 'reminder_seen'), 'reminder_action')
    old = namespace(before)
    expected = copy.deepcopy(old)
    if request['action'] == 'reminder_preferences':
        expected['preferences'] = copy.deepcopy(request['data'])
        changed = not json_equal(expected['preferences'], old['preferences'])
    else:
        require(type(candidate) is dict and json_equal(candidate, candidate)
                and json_equal(request['data'], {'key': candidate.get('key')}),
                'reminder_candidate_binding')
        require(json_equal(candidate['scope'], {'synthetic_only': True, 'actor': before['person'],
                'workspace': before['link']['id'] + ':' + before['route']}), 'reminder_candidate_scope')
        require(json_equal(candidate['version'], before['active']['version']) and
                candidate['scheduledAt'] <= before['clock'] < candidate['deadlineAt'] and
                candidate['reference']['issuedAt'] <= before['clock'] < candidate['reference']['expiresAt'],
                'reminder_candidate_time_version')
        require(not any(x['key'] == candidate['key'] for x in old['ledger']), 'reminder_duplicate_ledger')
        entry = {k: copy.deepcopy(candidate[k]) for k in
                 ('key', 'scope', 'kind', 'id', 'version', 'zone', 'reference')}
        # An eligible candidate belongs to the current local day (policy.evaluate).
        entry.update(localDate=candidate['date'], shownAt=before['clock'])
        expected['ledger'].append(entry)
        changed = True
    expected['version'] += int(changed)
    if not changed:
        require(json_equal(actual_after, before), 'reminder_noop_changed_state')
        return
    require(set(actual_after) == set(before) | {'reminders'}, 'reminder_state_keys')
    for key in before:
        if key not in ('reminders', 'revision', 'audit'):
            require(json_equal(actual_after[key], before[key]), 'reminder_preservation')
    require(json_equal(actual_after['reminders'], expected), 'reminder_namespace_after')
    require(type(actual_after['revision']) is int and actual_after['revision'] == before['revision'] + 1,
            'reminder_revision')
    require(json_equal(actual_after['audit'], before['audit'] + [{'revision': actual_after['revision'],
            'action': request['action'], 'role': 'member', 'source': before['sourceHash'],
            'plan': before['active']['version']}]), 'reminder_audit_history')


def expected_outbox(rows, actual_after_state, action, now, expires, request_id):
    """Reuse Store rules on scoped, normalized rows (not unbound raw SQL rows).

    Runtime must independently bind workspace/id/created_at, then provide these
    six columns. Generated INSERT timestamps cannot be predicted by this model.
    """
    fields = {'event_key', 'source_sha', 'kind', 'status', 'expires_at', 'history'}
    require(all(set(r) == fields for r in rows), 'reminder_outbox_shape')
    require(len({x['event_key'] for x in rows}) == len(rows), 'reminder_outbox_duplicate')
    updates = outbox.changes(copy.deepcopy(rows), actual_after_state, action, now, expires, request_id)
    result = {r['event_key']: copy.deepcopy(r) for r in rows}
    for update in updates:
        if update['operation'] == 'UPDATE':
            result[update['event_key']].update(status=update['status'], history=update['history'])
        else:
            result[update['event_key']] = {k: copy.deepcopy(v) for k, v in update.items() if k != 'operation'}
    return updates, result


def check_outbox(rows, actual_after_rows, actual_after_state, action, now, expires, request_id):
    updates, expected = expected_outbox(rows, actual_after_state, action, now, expires, request_id)
    actual = {r['event_key']: copy.deepcopy(r) for r in actual_after_rows}
    require(len(actual) == len(actual_after_rows) and _same(actual, expected, dates=True), 'reminder_outbox_after')
    return [('outbox', x['operation']) for x in updates]


def check_writes(before, after, outbox_before, outbox_after, request, request_id,
                 workspace, actor, audit, now, expires):
    """Independent ordered writeset/key/actor/xid check, using actual after state.

    For successful fresh requests only. Replays/denials/faults instead need an
    unchanged complete scoped row pair + zero NEW committed audit rows; an old
    request's historical audit must not be relabelled as a new write. This
    function does not replace state validation or independently read row pairs.
    """
    require(type(before['revision']) is int and type(after['revision']) is int, 'reminder_write_revision')
    changed = after['revision'] != before['revision']
    pairs = [('workspaces', 'UPDATE'), ('revisions', 'INSERT')] if changed else []
    keys = [[workspace], [workspace, after['revision']]] if changed else []
    pairs.append(('requests', 'INSERT')); keys.append([workspace, request_id])
    updates, _ = expected_outbox(outbox_before, after, request['action'], now, expires, request_id)
    pairs.extend(check_outbox(outbox_before, outbox_after, after, request['action'], now, expires, request_id))
    keys.extend([workspace, event['event_key']] for event in updates)
    digest = lambda value: hashlib.sha256(value.encode()).hexdigest()
    require(json_equal([[r['table_name'], r['operation']] for r in audit],
            [['fmz6e_integration_private.' + table, operation] for table, operation in pairs]), 'reminder_writeset')
    require(json_equal([r['key_sha'] for r in audit], [digest(json.dumps(key)) for key in keys]), 'reminder_write_keys')
    require(all(json_equal(r['actor_sha'], digest(actor)) for r in audit), 'reminder_write_actor')
    # Actual producer: audit.xid TEXT, pg_current_xact_id()::text. The selected
    # backend/runner also carries a positive decimal STRING, never an int/bool.
    require(all(type(r.get('xid')) is str and re.fullmatch('[1-9][0-9]*', r['xid'])
                for r in audit), 'reminder_write_transaction_identity')
    require(len({r['xid'] for r in audit}) == 1, 'reminder_write_transaction')


def assess(before, after, request, *, candidate=None):
    """Return closed mismatch metadata; caller must save its after pair BEFORE stop."""
    try:
        check_state(before, after, request, candidate=candidate)
    except ContractError as error:
        return {'status': 'MISMATCH', 'code': str(error), 'READY': False}
    except (KeyError, TypeError, IndexError):
        return {'status': 'MISMATCH', 'code': 'reminder_snapshot_shape', 'READY': False}
    return {'status': 'STATE_CHECKED_NOT_INTEGRATION', 'code': None, 'READY': False}


def require_saved_assessment(assessment, *, after_pair_saved):
    require(after_pair_saved is True, 'reminder_after_not_durable')
    require(assessment.get('status') == 'STATE_CHECKED_NOT_INTEGRATION', 'reminder_after_mismatch')


def check_cleanup(before_owned, remaining, protected_before, protected_after, *, fixture_run, expected_owners,
                  terminal_confirmed=False, auth_absence_confirmed=False):
    """Check independently read rows only; not a delete command or authorization."""
    require(json_equal(before_owned, before_owned) and json_equal(expected_owners, expected_owners),
            'reminder_cleanup_scope')
    require(bool(before_owned) and len({r['id'] for r in before_owned}) == len(before_owned), 'reminder_cleanup_scope')
    require({r['id'] for r in before_owned} == set(expected_owners), 'reminder_cleanup_scope')
    require(all(json_equal(r['fixture_run'], fixture_run) and json_equal(r['member_id'], r['owner_id'])
                and json_equal(r['member_id'], expected_owners[r['id']]) for r in before_owned), 'reminder_cleanup_ownership')
    require(json_equal(remaining, []) and json_equal(protected_after, protected_before), 'reminder_cleanup_readback')
    require(terminal_confirmed is True and auth_absence_confirmed is True, 'reminder_cleanup_unconfirmed')
    return {'status': 'ROWS_CHECKED_REQUIRES_ORIGINAL_EVIDENCE', 'READY': False}


def register(Step):
    entries = []
    for step in steps(Step):
        entries.append({'step': step.id, 'phase': step.phase, 'kind': step.kind, 'role': step.role,
            'mount': step.mount, 'selector': step.data, 'action': step.action, 'repeat': step.repeat,
            'fault': step.fault, 'outcome': step.outcome, 'denial': DENIALS.get(step.id.removeprefix('reminder_')),
            'costs': dict.fromkeys(UNKNOWN), 'total_bound': None})
    return {'status': 'OFFLINE_CONTRACT_NOT_WIRED', 'base_commit': BASE_COMMIT, 'source_pins': dict(PINS),
        'selected_steps_unchanged': 205, 'proposed_steps': len(entries), 'entries': entries,
        'enabled_by_default': False, 'execution_allowed': False, 'READY': False,
        'unknown_is_zero': False, 'total_bound': None,
        'clock_cases': ['not_due', 'source_expired', 'already_shown', 'same_category_day_cap',
                        'timezone_change_no_reset', 'next_local_day', 'DST_gap', 'DST_fold'],
        'clock_case_status': 'PURE_ONLY_NO_ADMITTED_CLOCK_HOOK',
        'missing_runtime_joins': [
            'No reminder slice in release_selection; no selected Store opt-in',
            'New due reminder fixture must have owned Auth/workspace/fixture_run identity, not alias authority',
            'Actual refresh/relogin credentials and live auth.sessions id+user_id+not_after witness',
            'Actual before/after state + requests/revisions/outbox/audit readback with key/actor/xid checks',
            'Unknown commit retains all charges and stops until original reconciliation',
            'Durable after pair before outcome stop; existing protocol terminal remains incomplete',
            'Clock/day cases need separately admitted time/source hook, never stored clock rewrite',
            'Exact-owned locked cleanup + independent absence/protected-control/Auth/terminal evidence',
            'Complete per-phase costs/reserves including all Auth/read/cleanup and WAL observations'],
        'session_rule': 'Store.bind queries live auth.sessions id AND user_id AND not_after on EVERY read/execute/replay; '
                        'user deletion alone is not proof of token revocation'}
