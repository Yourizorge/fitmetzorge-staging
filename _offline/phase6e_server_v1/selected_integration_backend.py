"""Real selected app adapter for an ALREADY admitted disposable PG/Auth context.

No call to ci_auth.environment, Gate.run, database_tests.run or a container tool.
The enclosing proof gate still owns Auth/internal SQL/IO/terminal witnesses and
the lifetime of its context. Missing gate methods are an admission failure.
"""
import copy
import datetime
import json
import re
import threading
import uuid

from selected_integration_runner import Stop, SCHEMA, sha, denial_code

TABLE_COLUMNS = {
    'workspaces': ('id','fixture_run','member_id','trainer_id','owner_id','route','version','consent','state_sha'),
    'revisions': ('workspace_id','version','request_id','state_sha'),
    'requests': ('workspace_id','request_id','actor_id','payload_sha','version'),
    'outbox': ('workspace_id','event_key','source_sha','kind','status','history'),
}
KEYS={'workspaces':('id',),'revisions':('workspace_id','version'),
      'requests':('workspace_id','request_id'),'outbox':('workspace_id','event_key')}
MOUNTS=('A','B','registration12_A','registration12_B','workout12_A','workout12_B')
GATE_METHODS=('verify_original','attach_budget','auth_before','auth_after',
    'identity','io_before','io_after','security','browser_preflight','browser_receipt','stop_producers',
    'finalize_owned_auth','closeout','abort','database_now','protocol_terminal')


def normalized(value):
    if isinstance(value,dict): return {k:normalized(v) for k,v in value.items()}
    if isinstance(value,(list,tuple)): return [normalized(v) for v in value]
    if isinstance(value,uuid.UUID): return str(value)
    if isinstance(value,(datetime.datetime,datetime.date)): return value.isoformat()
    return value


def row_projection(table,row):
    result={k:normalized(row[k]) for k in TABLE_COLUMNS[table]}
    if table=='outbox':
        # Compare ordered semantic event history. Clock timestamps are verified
        # separately by the outer IO/clock witness, never synthesized as evidence.
        result['history']=[{k:v for k,v in x.items() if k!='at'} for x in result['history']]
    return result


def key_sha(table,row):
    import hashlib
    return hashlib.sha256(json.dumps([normalized(row[k]) for k in KEYS[table]]).encode()).hexdigest()


def projection(rows):
    return {table:sorted((row_projection(table,row) for row in values),key=lambda r:key_sha(table,r))
            for table,values in rows.items()}


def scope_sha(rows):return sha(projection(rows))


def notice_data(selector,rows,workspace):
    """Select only existing scoped event keys; no Auth/read/network or new event."""
    scoped=[r for r in rows if str(r['workspace_id'])==workspace]
    if selector=='notice_missing':
        key='0'*64
        if any(r['event_key']==key for r in scoped):raise Stop('notice_fixture_collision')
        return {'id':key}
    statuses={'notice_current':('pending','seen'),'notice_closed':('applied',)}
    if selector not in statuses:raise Stop('unknown_notice_selector')
    choices=[r['event_key'] for r in scoped if r['status'] in statuses[selector]]
    if not choices:raise Stop('notice_fixture_missing')
    if any(not isinstance(key,str) or not re.fullmatch('[a-f0-9]{64}',key) for key in choices):
        raise Stop('notice_key_invalid')
    return {'id':sorted(choices)[0]}


def data_for(name,view,nutrition_baseline=None):
    state=view['state']
    if name.startswith('checkin_'):
        from selected_checkin_contract import data, ContractError
        try:return data(name,state)
        except ContractError as error:raise Stop(str(error)) from None
    if name.startswith('nutrition_'):
        from selected_nutrition_contract import data, NutritionError
        try:return data(name,state,nutrition_baseline)
        except NutritionError as error:raise Stop(str(error)) from None
    if name=='empty':return {}
    if name=='recovery':
        row=state['recovery']['rows'][-1]
        return {'id':row['id'],'version':row['version'],'value':6}
    if name in ('time','time_other'):return {'domain':'time','value':('20:00' if name=='time' else next(v for v in state['recovery']['agenda']['allowedTimes'] if v!='20:00'))}
    if name=='restore2':return {'version':2}
    if name=='preferences':return {**state['preferences'],'language':'de','theme':'dark','units':'imperial'}
    if name in ('draft','corrected_draft'):
        draft=copy.deepcopy(state['draft'])
        draft['sets'][0]['rir']=0;draft['sets'][0]['rpe']=None
        draft['sets'][0]['completed']=True
        if name=='corrected_draft':draft['sets'][0]['reps']=3
        return {'input':draft}
    if name in ('comparison','incomplete_comparison'):
        bundle=copy.deepcopy(state['comparisonExample'])
        if name=='incomplete_comparison':bundle['rows'].pop()
        return {'bundle':bundle}
    if name=='nutrition':return {'domain':'nutrition_portion','value':{'meal':0,'item':0,'grams':225}}
    if name=='intake':
        return {k:state['pair'][k]['fixture']['intake'] for k in ('training','nutrition')}
    if name=='health':return {'value':'current'}
    raise Stop('unknown_data_selector')


class LocalBackend:
    simulated=False
    def __init__(self,ctx,gate):
        # Construction has no DB/Auth/network side effect.
        self.ctx=ctx;self.gate=gate;self.http=None;self.thread=None;self.prepared={}
        self.calls={};self.original_admin_observer=None;self.started=False
        self.admin_observer_installed=False
        self.attached=False
        self.fixtures_confirmed=False
        self.nutrition_baseline=None
        self.nutrition_negative_baseline=None
        self.lifecycle_observer=None
        self.sql_observer=None

    def verify_gate(self,name,receipt):
        if any(not callable(getattr(self.gate,key,None)) for key in GATE_METHODS):
            raise Stop('composition_adapter_missing')
        return self.gate.verify_original(name,receipt)

    def attach(self,meter,admission,journal):
        # Optional outer-gate metadata observer; never a terminal PASS gate.
        # An explicitly present invalid value is not silently treated as absent.
        if hasattr(self.gate,'native_sql_observer'):
            observer=self.gate.native_sql_observer
            if not callable(observer):raise Stop('native_sql_observer_invalid')
            self.sql_observer=observer
        if hasattr(self.gate,'native_lifecycle_observer'):
            observer=self.gate.native_lifecycle_observer
            if not callable(observer):raise Stop('native_lifecycle_observer_invalid')
            self.lifecycle_observer=observer
        self.meter=meter;self.run_id=admission['run_id']
        from store import Store, LocalAuth
        from registration_store import RegistrationStore
        from composed_store import ComposedStore
        from protocol import Session
        if type(self.ctx.get('admin')) is not Session:raise Stop('native_admin_not_meterable')
        if not isinstance(self.ctx.get('auth'),LocalAuth):raise Stop('auth_route_not_admitted')
        if set(self.ctx.get('claims',{}))!={'a','b','trainer','outsider'}:raise Stop('synthetic_identity_set')
        if len({v['sub'] for v in self.ctx['claims'].values()})!=4:raise Stop('synthetic_identity_collision')
        actors={k:v['sub'] for k,v in self.ctx['claims'].items()}
        if admission.get('actors')!=actors:raise Stop('registered_actor_mismatch')
        for value in actors.values():
            if str(uuid.UUID(value))!=value:raise Stop('registered_actor_format')
        if set(self.ctx.get('accounts',{}))!=set(actors):raise Stop('synthetic_accounts_missing')
        if any(set(a)!={'email','password'} or not re.fullmatch(r'fmz-[a-f0-9]+@example\.invalid',a['email'])
               for a in self.ctx['accounts'].values()):raise Stop('synthetic_account_only')
        self.verify_sources(admission)
        self.meter=meter;self.admission=admission;self.journal=journal
        self.run_id=admission['run_id'];self.admin=self.ctx['admin']
        self.claims=self.ctx['claims'];self.tokens=dict(self.ctx['tokens'])
        self.ids={name:str(uuid.uuid5(uuid.UUID(self.run_id),name)) for name in MOUNTS}
        # Reject until the outer adapter has instrumented Auth calls/native
        # startup-close/unknown dispatch costs. It must not change endpoints.
        if self.gate.attach_budget(meter,self.ctx) is not True:raise Stop('external_accounting_missing')
        self.events=[]
        self.original_admin_observer=self.admin.observer
        def admin_observer(event):
            self.observe(event)
            if self.original_admin_observer:self.original_admin_observer(event)
        self.admin.observer=admin_observer
        self.admin_observer_installed=True
        self.primary=Store(self.ctx['dsn'],self.ctx['auth'],enabled=True,observer=self.observe_native,full_day21=False,
                           lifecycle_observer=self.lifecycle_observer)
        def historical(prefix,journey):
            return RegistrationStore(self.ctx['dsn'],self.ctx['auth'],
                {self.ids[prefix+'_'+r]:self.claims[r.lower()]['sub'] for r in ('A','B')},
                enabled=True,observer=self.observe_native,journey=journey,lifecycle_observer=self.lifecycle_observer)
        self.minimal=historical('registration12',False);self.workout=historical('workout12',True)
        joined=ComposedStore(self.primary,[self.ids['A'],self.ids['B']],self.workout)
        self.composed=ComposedStore(joined,[self.ids[k] for k in ('A','B','workout12_A','workout12_B')],self.minimal)
        self.original_states={};self.last_result={}
        self.attached=True

    def observe(self,event):
        if event['phase']=='started':self.meter.charge()
        self.events.append(dict(event))

    def observe_native(self,event):
        # App-native sessions only. Retain the precharge/event even if the
        # optional recorder fails; admin accounting stays on observe().
        self.observe(event)
        if self.sql_observer is not None:self.sql_observer(event)

    def snapshot(self):
        # Open the audit interval before any scoped read. This does not resolve
        # transactions with an earlier allocated audit ID that commit later;
        # the independent terminal/control witness remains required.
        cursor=self.admin.execute('select coalesce(max(id),0) cursor from '+SCHEMA+'.audit').fetchone()['cursor']
        rows={}
        for table in TABLE_COLUMNS:
            column='id' if table=='workspaces' else 'workspace_id'
            values=self.admin.execute('select * from '+SCHEMA+'.'+table+' where '+column+'=any(%s::uuid[]) limit 1025',
                                      [list(self.ids.values())]).fetchall()
            if len(values)>1024:raise Stop('scope_row_bound')
            rows[table]=values
        # Control baseline/writes outside the audited app tables are not inferred
        # from this schema's audit. A separately admitted witness supplies them.
        protection=self.gate.io_before()
        if not protection.get('complete'):raise Stop('protection_witness_missing')
        return rows, {'scope_sha':scope_sha(rows),'control_sha':protection['control_sha'],
            'audit_cursor':cursor,'rows':{k:len(v) for k,v in rows.items()},
            'protection_reference':protection['reference']}

    def _write(self,table,operation,row,request_id,actor):
        import hashlib
        workspace=str(row['id'] if table=='workspaces' else row['workspace_id'])
        return {'table':SCHEMA+'.'+table,'operation':operation,'key_sha':key_sha(table,row),
            'actor_sha':hashlib.sha256(actor.encode()).hexdigest(),'workspace':workspace,'request_id':request_id}

    def _bind(self,db,role,request_id):
        db.execute("select set_config('fmz6e.verified_session',%s,true),set_config('request.jwt.claims',%s,true),set_config('fmz6e.request_id',%s,true)",
            [self.claims[role]['session_id'],json.dumps(self.claims[role]),request_id])

    def prepare(self,step):
        from store import domain,digest,checked_head_state,Denied
        import outbox
        request_id=str(uuid.uuid5(uuid.UUID(self.run_id),'request:'+step.id))
        raw,before=self.snapshot();expected=copy.deepcopy(raw);writes=[]
        self.auth_before=self.gate.auth_before(step.id)
        private={'request_id':request_id,'raw':raw,'step':step,'event_start':len(self.events)}
        actor=self.claims[step.role]['sub']
        if step.kind=='fixtures':
            if any(raw.values()):raise Stop('fixture_collision')
            for name,workspace in self.ids.items():
                route=name[-1];member=route.lower()
                state=domain('initial',route=route) if name in ('A','B') else domain('registration_initial',scenario='normal' if route=='A' else 'no_trainer')
                self.original_states[name]=copy.deepcopy(state)
                text=json.dumps(state,separators=(',',':'))
                row={'id':workspace,'fixture_run':self.run_id,'member_id':self.claims[member]['sub'],
                     'trainer_id':self.claims['trainer']['sub'] if route=='A' else None,
                     'owner_id':self.claims[member]['sub'],'route':route,'version':state['revision'],
                     'consent':True,'state_text':text,'state_sha':digest(text)}
                rev={'workspace_id':workspace,'version':state['revision'],'request_id':None,'state_text':text,'state_sha':digest(text)}
                expected['workspaces'].append(row);expected['revisions'].append(rev)
                writes += [self._write('workspaces','INSERT',row,request_id,actor),self._write('revisions','INSERT',rev,request_id,actor)]
        elif step.kind=='action':
            workspace=self.ids[step.mount]
            row=next(r for r in raw['workspaces'] if str(r['id'])==workspace)
            try:state=checked_head_state(row)
            except Denied as error:raise Stop('state_integrity') from error
            import selected_checkin_contract as checkin
            if checkin.relevant(step):
                try:checkin.verify_sources()
                except checkin.ContractError as error:raise Stop(str(error)) from None
            if step.id=='B_nutrition_item':
                from selected_nutrition_contract import capture, NutritionError
                if self.nutrition_baseline is not None:raise Stop('nutrition_baseline_rebound')
                try:self.nutrition_baseline=capture(state)
                except NutritionError as error:raise Stop(str(error)) from None
            historical=step.mount not in ('A','B')
            view={'state':domain('workout12_view' if step.slice=='workout12' else 'registration_view',state=state) if historical else domain('view',state=state)}
            import selected_nutrition_negative_contract as negative
            if negative.relevant(step):
                try:
                    negative.verify_sources()
                    if step.id==negative.PREFIX+'excluded_product_intake':
                        if self.nutrition_negative_baseline is not None:raise Stop('negative_baseline_rebound')
                        self.nutrition_negative_baseline=negative.capture(state)
                    request=negative.request_for(step,self.nutrition_negative_baseline)
                except negative.ContractError as error:raise Stop(str(error)) from None
            else:
                request={'action':step.action,'data':notice_data(step.data,raw['outbox'],workspace)
                          if step.action=='notice_seen' else data_for(step.data,view,self.nutrition_baseline)}
            version=row['version']
            if step.repeat:
                prior=self.prepared[step.repeat]
                version=prior['version']
                if step.outcome!='stale':request_id=prior['request_id']
                if step.outcome=='replay':request=copy.deepcopy(prior['request'])
            private.update(workspace=workspace,request=request,version=version,request_id=request_id)
            if step.outcome=='success':
                role='trainer' if step.role=='trainer' else 'member'
                op='workout12_transition' if step.slice=='workout12' else 'registration_transition' if historical else 'transition'
                # The actual Store treats notice_seen as receipt/outbox only.
                # It never invokes a plan transition or creates a new revision.
                after=state if step.action=='notice_seen' else domain(op,state=state,request=request,**({} if historical else {'role':role}))
                newtext=json.dumps(after,separators=(',',':'),ensure_ascii=True)
                changed=step.action!='notice_seen' and after['revision']!=version
                if changed:
                    updated=next(r for r in expected['workspaces'] if str(r['id'])==workspace)
                    updated.update(version=after['revision'],consent=after['consent'],state_text=newtext,state_sha=digest(newtext))
                    revision={'workspace_id':workspace,'version':after['revision'],'request_id':request_id,'state_text':newtext,'state_sha':digest(newtext)}
                    expected['revisions'].append(revision)
                    writes += [self._write('workspaces','UPDATE',updated,request_id,actor),self._write('revisions','INSERT',revision,request_id,actor)]
                receipt={'workspace_id':workspace,'request_id':request_id,'actor_id':actor,
                    'payload_sha':sha({'expected':version,'request':request}),'version':after['revision']}
                expected['requests'].append(receipt);writes.append(self._write('requests','INSERT',receipt,request_id,actor))
                if not historical:
                    events=[r for r in raw['outbox'] if str(r['workspace_id'])==workspace]
                    now=self.gate.database_now()  # fixed witnessed clock, not machine wall clock
                    for update in outbox.changes(events,after,request['action'],now,row['expires_at'],request_id,
                            request['data']['id'] if step.action=='notice_seen' else None):
                        if update['operation']=='INSERT':
                            event={k:v for k,v in update.items() if k!='operation'};event['workspace_id']=workspace
                            expected['outbox'].append(event)
                        else:
                            event=next(r for r in expected['outbox'] if str(r['workspace_id'])==workspace and r['event_key']==update['event_key'])
                            event.update(status=update['status'],history=update['history'])
                        writes.append(self._write('outbox',update['operation'],event,request_id,actor))
        elif step.kind=='cleanup':
            # Audit rows intentionally survive; original private evidence retains deletes.
            for table in ('outbox','requests','revisions','workspaces'):
                for row in sorted(raw[table],key=lambda r:key_sha(table,r)):
                    writes.append(self._write(table,'DELETE',row,request_id,actor))
            expected={k:[] for k in raw}
        self.prepared[step.id]=private
        # Native trigger order is row-return order for deletes; compare normalized
        # write sets rather than assuming a PostgreSQL DELETE iteration order.
        intent={'run_id':self.run_id,'action_id':step.id,'request_id':request_id,
            'actor_sha':digest(actor),'writes':writes,'after_scope_sha':scope_sha(expected),
            'slice':step.slice,'expected_outcome':step.outcome,'full_day21':False}
        from selected_nutrition_contract import relevant
        if relevant(step):
            if self.nutrition_baseline is None:raise Stop('nutrition_baseline_missing')
            intent['nutrition_baseline']={'step':'B_nutrition_item', 'workspace':self.ids['B'],
                'active_version':self.nutrition_baseline['active']['version'],
                'state_sha256':sha(self.nutrition_baseline)}
        import selected_nutrition_negative_contract as negative
        if negative.relevant(step):
            intent['nutrition_negative_baseline']={'step':negative.PREFIX+'excluded_product_intake',
                'workspace':self.ids['B'],'active_version':self.nutrition_negative_baseline['active']['version'],
                'state_sha256':sha(self.nutrition_negative_baseline)}
        private['expected_rows']=expected
        import selected_checkin_contract as checkin
        if checkin.relevant(step):
            intent['checkin_source']={'workspace':workspace,'before_state_sha256':sha(state),
                'completion':checkin.expected_completion(state),'frozen_source_pins':dict(checkin.PINS)}
        return before,intent

    def _start_http(self):
        import server
        # Existing release client has no account policy of its own; actual
        # Application performs session/CSRF/slice checks on every request.
        from release_matrix import Client
        self.Client=Client
        self.app=server.Application(self.composed,list(self.ids.values()),enabled=True,release_slice='preferences')
        self.http=server.serve(self.app,0)
        self.thread=threading.Thread(target=self.http.serve_forever,daemon=True);self.thread.start()
        self.url='http://127.0.0.1:'+str(self.http.server_port);self.clients={}
        self.started=True

    def client(self,role):
        if not self.started:self._start_http()
        if role not in self.clients:
            client=self.Client(self.url)
            status,_=client.call('login',self.ctx['accounts'][role])
            if status!=200:raise Stop('http_login_failed')
            self.clients[role]=client
        return self.clients[role]

    def perform(self,step,intent):
        from store import Denied
        p=self.prepared[step.id]
        if step.kind=='identity':return self.gate.identity(self.ctx,self.admission)
        if step.kind=='fixtures':
            with self.admin.transaction():
                self._bind(self.admin,step.role,p['request_id'])
                for row in p['expected_rows']['workspaces']:
                    self.admin.execute('insert into '+SCHEMA+'.workspaces(id,fixture_run,member_id,trainer_id,owner_id,route,version,consent,state_text,state_sha,expires_at) values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',
                        [row[k] for k in ('id','fixture_run','member_id','trainer_id','owner_id','route','version','consent','state_text','state_sha')]+[self.admission['fixture_expires_at']])
                    rev=next(r for r in p['expected_rows']['revisions'] if r['workspace_id']==row['id'])
                    self.admin.execute('insert into '+SCHEMA+'.revisions(workspace_id,version,state_text,state_sha) values(%s,%s,%s,%s)',
                        [rev[k] for k in ('workspace_id','version','state_text','state_sha')])
            return {'ok':True}
        if step.kind=='action':
            if step.fault:
                try:
                    self.composed.execute(p['workspace'],self.tokens[step.role],p['request_id'],p['version'],p['request'],step.fault)
                except Denied as e:
                    if str(e)=='injected_failure':return {'denied':True,'code':'injected_failure'}
                    raise
                raise Stop('injection_not_reached')
            client=self.client(step.role);self.app.release_slice=step.slice
            status,today=client.call('today')
            if status!=200:raise Stop('http_view_failed')
            status,value=client.call('action',{'workspace':p['workspace'],'request_id':p['request_id'],
                'version':p['version'],'request':p['request']},today['csrf'])
            if status==403:return {'denied':True,'code':value.get('code')}
            if status!=200:raise Stop('http_action_unknown')
            return value
        if step.kind in ('read','history','relogin'):
            store=self.composed.mounted(self.ids[step.mount])
            # ComposedStore may be nested. Read via the same explicit mount.
            try:before=self.composed.read(self.ids[step.mount],self.tokens[step.role])
            except Denied as error:
                if step.outcome=='denied' and str(error)=='workspace_denied':return {'denied':True,'code':'workspace_denied'}
                raise
            if step.outcome=='denied':raise Stop('expected_access_denial')
            if step.kind=='history':
                initial=self.original_states[step.mount];state=before['state']
                if step.mount in ('A','B'):
                    if state['active']['version']!=4 or state['history'][0]!=initial['history'][0]:raise Stop('history_preservation')
                else:
                    if len(state['registrations'])!=2 or state['registrations'][0]['sets'][0]['rir']!=0 or state['registrations'][0]['sets'][0]['rpe'] is not None:
                        raise Stop('registration_preservation')
                    if step.slice=='workout12' and state['session12']['status']!='finished':raise Stop('explicit_finish')
            if step.kind=='relogin':
                issued=self.ctx['auth'].call('/token?grant_type=password',data=self.ctx['accounts'][step.role])
                token=issued['access_token']
                if self.ctx['auth'].verify(token)['sub']!=self.claims[step.role]['sub']:raise Stop('relogin_identity')
                after=self.composed.read(self.ids[step.mount],token)
                if before!=after:raise Stop('relogin_persistence')
                self.tokens[step.role]=token
            if before['capabilities']['full_day21'] is not False:raise Stop('full_day21_enabled')
            return {'ok':True}
        if step.kind=='security':
            self.rls_checks()
            return self.gate.security(self.ctx,self.composed,self.ids)
        if step.kind=='browser':
            return self.browser_checks()
        if step.kind=='stop':
            self.stop_http();return self.gate.stop_producers()
        if step.kind=='cleanup':
            with self.admin.transaction():
                # Lock all expected parent rows before checking ownership or
                # deleting children. A replaced/rebound fixture must never be
                # deleted merely because it reuses a deterministic workspace ID.
                expected={workspace:self.claims[name[-1].lower()]['sub']
                          for name,workspace in self.ids.items()}
                rows=self.admin.execute('select id,fixture_run,member_id,owner_id from '+SCHEMA+'.workspaces where id=any(%s::uuid[]) order by id for update',
                                        [sorted(expected)]).fetchall()
                if (not expected or len(rows)!=len(expected) or
                    {str(row['id']) for row in rows}!=set(expected) or
                    any(str(row['fixture_run'])!=self.run_id or
                        str(row['member_id'])!=expected[str(row['id'])] or
                        str(row['owner_id'])!=expected[str(row['id'])] for row in rows)):
                    raise Stop('cleanup_ownership')
                self._bind(self.admin,step.role,p['request_id'])
                for table in ('outbox','requests','revisions','workspaces'):
                    key='id' if table=='workspaces' else 'workspace_id'
                    self.admin.execute('delete from '+SCHEMA+'.'+table+' as target where target.'+key+'=any(%s::uuid[]) and exists(select 1 from '+SCHEMA+'.workspaces w where w.id=target.'+key+' and w.fixture_run=%s and w.member_id=w.owner_id and w.member_id=any(%s::uuid[]))',
                                       [sorted(expected),self.run_id,sorted(set(expected.values()))])
            return {'ok':True}
        if step.kind=='final':return self.gate.finalize_owned_auth(self.ctx,self.run_id)
        raise Stop('step_kind')

    def measure(self,step,before,intent):
        raw_after,after=self.snapshot()
        values=self.admin.execute('select table_name,operation,key_sha,actor_sha,workspace_id,request_id,xid from '+SCHEMA+'.audit where id>%s order by id limit 2049',
                                  [before['audit_cursor']]).fetchall()
        if len(values)>2048:raise Stop('audit_row_bound')
        observed=[{'table':r['table_name'],'operation':r['operation'],'key_sha':r['key_sha'],
            'actor_sha':r['actor_sha'],'workspace':str(r['workspace_id']),'request_id':str(r['request_id']),'xid':str(r['xid'])} for r in values]
        # SQL DELETE row ordering is unspecified; compare multisets retaining
        # multiplicity. Normal write ordering remains checked inside each Store.
        io=self.gate.io_after(before['protection_reference'])
        auth=self.gate.auth_after(step.id,self.auth_before)
        if auth.get('complete') is not True:raise Stop('auth_pair_unverified')
        if auth.get('unexpected_writes')!=0:raise Stop('auth_unexpected_write')
        terminal=self.gate.protocol_terminal(self.events[self.prepared[step.id]['event_start']:])
        after.update(own_temp_writes=io['own_temp_writes'],io_complete=io['complete'],
            terminal_confirmed=terminal is True,auth_reference=auth['reference'])
        from selected_nutrition_contract import relevant, check, NutritionError
        import selected_nutrition_negative_contract as negative
        if relevant(step) or negative.relevant(step):
            from store import checked_head_state, Denied
            private=self.prepared[step.id]
            code=None
            try:
                old=[r for r in private['raw']['workspaces'] if str(r['id'])==private['workspace']]
                found=[r for r in raw_after['workspaces'] if str(r['id'])==private['workspace']]
                if len(old)!=1 or len(found)!=1:raise NutritionError('nutrition_after_missing')
                if negative.relevant(step):
                    negative.check_after(step,checked_head_state(old[0]),checked_head_state(found[0]),
                                         self.nutrition_negative_baseline,private['request'])
                else:
                    check(step,checked_head_state(old[0]),checked_head_state(found[0]),
                          self.nutrition_baseline,private['request'])
            except Denied:code='state_integrity'
            except NutritionError as error:
                code=str(error) if re.fullmatch('nutrition_[a-z_]+',str(error)) else 'nutrition_contract_invalid'
            except negative.ContractError as error:
                code=str(error) if re.fullmatch('negative_[a-z_]+',str(error)) else 'negative_contract_invalid'
            except (KeyError,TypeError,ValueError,IndexError,AttributeError):code='nutrition_snapshot_invalid'
            # The runner must durably save the obtained after/audit before stopping.
            private['nutrition_failure']=code
            after['nutrition_contract']={'status':'MISMATCH' if code else 'SNAPSHOT_CHECKED',
                                        'code':code,'requires_pair_and_terminal':True}
        import selected_checkin_contract as checkin
        if checkin.relevant(step):
            from store import checked_head_state, Denied
            private=self.prepared[step.id];code=None
            try:
                old=[r for r in private['raw']['workspaces'] if str(r['id'])==private['workspace']]
                found=[r for r in raw_after['workspaces'] if str(r['id'])==private['workspace']]
                if len(old)!=1 or len(found)!=1:raise checkin.ContractError('checkin_after_missing')
                checkin.check(step,checked_head_state(old[0]),checked_head_state(found[0]),private['request'])
            except Denied:code='state_integrity'
            except checkin.ContractError as error:
                code=str(error) if re.fullmatch('checkin_[a-z_]+',str(error)) else 'checkin_contract_invalid'
            except (KeyError,TypeError,ValueError,IndexError,AttributeError):code='checkin_snapshot_invalid'
            private['checkin_failure']=code
            after['checkin_contract']={'status':'MISMATCH' if code else 'SNAPSHOT_CHECKED',
                                      'code':code,'requires_pair_and_terminal':True}
        return after,observed

    def validate_outcome(self,step,outcome):
        from selected_checkin_contract import relevant as checkin_relevant
        if checkin_relevant(step):
            private=self.prepared[step.id]
            if 'checkin_failure' not in private:raise Stop('checkin_after_unchecked')
            if private['checkin_failure']:raise Stop(private['checkin_failure'])
        from selected_nutrition_contract import relevant
        from selected_nutrition_negative_contract import relevant as negative_relevant
        if relevant(step) or negative_relevant(step):
            private=self.prepared[step.id]
            if 'nutrition_failure' not in private:raise Stop('nutrition_after_unchecked')
            if private['nutrition_failure']:raise Stop(private['nutrition_failure'])
        if not isinstance(outcome,dict):raise Stop('outcome_missing')
        if step.outcome in ('denied','stale','injected'):
            if outcome.get('denied') is not True or outcome.get('code')!=denial_code(step):raise Stop('wrong_denial')
        elif step.outcome=='replay':
            if outcome.get('idempotent') is not True:raise Stop('duplicate_applied')
        elif step.kind=='action':
            if outcome.get('denied') or type(outcome.get('version')) is not int:raise Stop('unexpected_denial')
        elif outcome.get('ok') is not True:raise Stop('outcome_unverified')
        if step.kind=='action' and step.outcome in ('success','replay'):
            p=self.prepared[step.id]
            receipt=next((r for r in p['expected_rows']['requests'] if str(r['request_id'])==p['request_id']),None)
            if receipt is None or outcome.get('version')!=receipt['version']:raise Stop('response_version')

    def stop_http(self):
        if self.http:
            # BaseServer.shutdown waits for serve_forever. Calling it after a
            # failed Thread.start would wait forever, outside every SQL limit.
            if self.thread and self.thread.is_alive():self.http.shutdown()
            self.http.server_close()
            if self.thread and self.thread.ident is not None:self.thread.join(timeout=5)
            if self.thread and self.thread.is_alive():raise Stop('producer_still_active')
            self.http=None;self.started=False

    def rls_checks(self):
        from protocol import transaction
        lifecycle={} if self.lifecycle_observer is None else {'lifecycle_observer':self.lifecycle_observer}
        with transaction(self.primary.connect,self.observe_native,'selected_rls_read',**lifecycle) as db:
            db.execute('set transaction read only')
            self.primary.bind(db,self.claims['b'],str(uuid.uuid4()))
            if db.execute('select id from '+SCHEMA+'.workspaces where id=%s',[self.ids['A']]).fetchall()!=[]:
                raise Stop('rls_cross_member')
        for role in ('anon','authenticated','service_role'):
            try:
                with self.admin.transaction():
                    self.admin.execute('set local role '+role)
                    self.admin.execute('select id from '+SCHEMA+'.workspaces where id=any(%s::uuid[])',[list(self.ids.values())])
            except Exception as error:
                if getattr(error,'sqlstate',None)!='42501':raise
            else:raise Stop('private_schema_exposed')

    def browser_checks(self):
        import os,pathlib,subprocess
        script=pathlib.Path(__file__).with_name('selected_integration_browser.cjs')
        # This preflight binds script/dependency bytes and the login/logout costs;
        # it is not permission to run the old broad browser or install Playwright.
        if self.gate.browser_preflight(script,self.ctx) is not True:raise Stop('browser_not_admitted')
        if not self.started:self._start_http()
        self.app.release_slice='preferences'
        remaining=self.meter.grant['seconds']-(self.meter.clock()-self.meter.started)
        if remaining<1:raise Stop('time_budget')
        payload={'url':self.url,'playwright':self.ctx['playwright'], 'account':self.ctx['accounts']['b']}
        self.meter.charge()
        process=subprocess.run([os.environ.get('FMZ_NODE','node'),str(script)],input=json.dumps(payload),
            text=True,capture_output=True,timeout=min(60,remaining))
        # Output is a bounded closed receipt; raw stderr/config never enters logs.
        if len(process.stdout)>16384:raise Stop('browser_receipt_bound')
        try:receipt=json.loads(process.stdout)
        except ValueError:raise Stop('browser_receipt_invalid') from None
        if process.returncode or receipt.get('status')!='PASS' or receipt.get('app_writes')!=0 or receipt.get('login_logout_requests')!=2:
            raise Stop('browser_incomplete')
        if self.gate.browser_receipt(receipt) is not True:raise Stop('browser_witness_missing')
        return {'ok':True}

    def finish(self):
        self.verify_sources(self.admission)
        result=self.gate.closeout(self.ctx,self.ids,self.run_id)
        self._restore_admin_observer()
        return result

    def _restore_admin_observer(self):
        # attach_budget may fail before this backend installs its wrapper, or
        # may itself install an outer observer. Neither belongs to this backend.
        if self.admin_observer_installed:
            self.admin.observer=self.original_admin_observer
            self.admin_observer_installed=False

    def pair_saved(self,step,receipt_sha):
        if not re.fullmatch('[a-f0-9]{64}',receipt_sha):raise Stop('pair_storage_unconfirmed')
        if step.kind=='fixtures':self.fixtures_confirmed=True

    def verify_sources(self,admission):
        import pathlib
        from selected_integration_runner import source_manifest
        if sha(source_manifest(pathlib.Path(__file__).resolve().parents[2]))!=admission['source_sha256']:
            raise Stop('loaded_source_mismatch')

    def abort(self,*,allow_fixture_delete):
        from protocol import _secondary
        primary=None
        try:self.stop_http()
        except BaseException as error:primary=error
        try:
            result=self.gate.abort(self.ctx,getattr(self,'ids',{}),getattr(self,'run_id',None),
                allow_fixture_delete=allow_fixture_delete and primary is None and self.attached and self.fixtures_confirmed)
        except BaseException as error:
            if primary is None:primary=error
            else:_secondary(primary,'gate_abort',error)
        finally:
            self._restore_admin_observer()
        if primary is not None:raise primary
        return result
