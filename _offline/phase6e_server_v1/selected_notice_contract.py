"""Selected existing notice action cost inventory; NOT an execution grant.

Native counts describe Store.execute's visible SQL branch only. Auth internals,
connection lifecycle, scoped measurements, HTTP reads and terminal witnesses
remain unknown until independently admitted. Unknown is never counted as zero.
"""


def store_dispatches(outcome, outbox_updates=0):
    if type(outbox_updates) is not int or outbox_updates < 0:
        raise ValueError('notice_update_count')
    # BEGIN, four bind commands, head read, request lookup, then branch/terminal.
    if outcome == 'payload':return 0  # Proven early local rejection, no Auth/SQL.
    if outcome == 'state_integrity':return 7  # BEGIN + bind4 + head + ROLLBACK.
    if outcome == 'replay':return 8
    if outcome == 'success':return 11 + outbox_updates
    if outcome == 'unavailable':return 10
    if outcome == 'after_outbox':return 10 + outbox_updates
    raise ValueError('notice_cost_branch')


def register(steps):
    entries=[]
    for step in steps:
        if step.action != 'notice_seen':continue
        entries.append({'step':step.id,'phase':step.phase,'slice':step.slice,
            'request_action':'notice_seen','workspace':step.mount,'role':step.role,
            'native_execute_model':'store_dispatches; outbox updates depend on scoped before state',
            'possible_writes':['requests:INSERT','outbox:UPDATE'],
            'prohibited_writes':['workspaces:UPDATE','revisions:INSERT','outbox:INSERT'],
            'required_costs':['native_execute','http_today_reads','slice_authorization_read',
                'auth_verification_and_internal_sql','connection_start_close',
                'before_after_scoped_measurements','audit_io_terminal','cleanup_and_safety_close'],
            'total_bound':None,'status':'UNBOUNDED_NOT_ADMITTED'})
    return {'entries':entries,'total_bound':None,'unknown_is_zero':False,
            'execution_allowed':False,'READY':False}
