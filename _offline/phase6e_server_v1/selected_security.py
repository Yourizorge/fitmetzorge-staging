"""Deferred LOCAL-only security matrix using existing Store/protocol/RLS.

No bootstrap or CLI execution entry. Caller supplies an independently admitted
ctx, a dedicated registration12 workspace and two dedicated synthetic sessions.
Unit doubles are labelled explicitly and never produce real integration PASS.
"""
import copy
import hashlib
import json
import pathlib
import re
import threading
import time
import uuid

from protocol import Session, transaction, _secondary, secondary_failures

SCHEMA='fmz6e_integration_private'
CASES=('scope_read','foreign_read','expire_session','expired_read','restore_session',
       'revoke_session','revoked_read','concurrent_cas','commit_not_sent',
       'commit_ack_lost','cleanup_scope','final_scope')
SHA=re.compile(r'[a-f0-9]{64}')
EXPIRED='2000-01-01T00:00:00+00:00'


class SecurityStop(RuntimeError):pass
class CommitOutcomeUnknown(ConnectionError):pass


def sha(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),
        default=lambda x:x.isoformat() if hasattr(x,'isoformat') else str(x)).encode()).hexdigest()


def uid(value):
    try:
        if not isinstance(value,str) or str(uuid.UUID(value))!=value:raise ValueError()
    except (ValueError,TypeError,AttributeError):raise SecurityStop('identity_format') from None
    return value


def source_manifest(root):
    from workday_release import closure
    from selected_integration_runner import source_manifest as selected_sources
    root=pathlib.Path(root)
    paths=['_offline/phase6e_server_v1/'+n for n in ('selected_security.py','test_selected_security.py')]
    return {**selected_sources(root),**closure(root,paths)}


def validate_scope(scope,ctx,source_sha):
    required={'run_id','source_sha256','workspace','actor','foreign_actor','active_session',
              'expired_session','revoked_session','fixture_receipt_sha256','limits','authorization_sha256'}
    if set(scope)!=required:raise SecurityStop('scope_shape')
    for key in ('run_id','workspace','actor','foreign_actor','active_session','expired_session','revoked_session'):uid(scope[key])
    if scope['actor']==scope['foreign_actor']:raise SecurityStop('foreign_actor_collision')
    if len({scope[k] for k in ('active_session','expired_session','revoked_session')})!=3:raise SecurityStop('session_collision')
    if scope['source_sha256']!=source_sha or not isinstance(source_sha,str) or not SHA.fullmatch(source_sha):raise SecurityStop('source_binding')
    if not isinstance(scope['fixture_receipt_sha256'],str) or not SHA.fullmatch(scope['fixture_receipt_sha256']):raise SecurityStop('owned_fixture_receipt')
    expected=sha({k:v for k,v in scope.items() if k!='authorization_sha256'})
    if scope['authorization_sha256']!=expected:raise SecurityStop('authorization_binding')
    if ctx['claims']['b']['sub']!=scope['actor'] or ctx['claims']['a']['sub']!=scope['foreign_actor']:
        raise SecurityStop('actor_binding')
    if ctx['claims']['b']['session_id']!=scope['active_session']:raise SecurityStop('active_session_binding')
    for label in ('expired','revoked'):
        claims=ctx['security_claims'][label]
        if claims!={'sub':scope['actor'],'session_id':scope[label+'_session']}:raise SecurityStop('test_session_binding')


class Limits:
    """Nested meter; outer meter still observes all commands. No refunded calls."""
    def __init__(self,config,clock=time.monotonic):
        if set(config)!={'commands','seconds','safety_commands','safety_seconds','cases'}:raise SecurityStop('limits_shape')
        if any(type(config[k]) is not int or config[k]<=0 for k in ('commands','seconds','safety_commands','safety_seconds')):raise SecurityStop('unknown_limit')
        if config['safety_seconds']>120:raise SecurityStop('safety_duration')
        if set(config['cases'])!=set(CASES) or any(type(v) is not int or v<=0 for v in config['cases'].values()):raise SecurityStop('unknown_case_cost')
        if sum(config['cases'].values())+config['safety_commands']>config['commands']:raise SecurityStop('safety_reserve')
        self.config=copy.deepcopy(config);self.clock=clock;self.start=clock();self.safety_start=None
        self.lock=threading.Lock();self.used=0;self.case=None;self.by_case={k:0 for k in CASES};self.halted=threading.Event()
    def begin(self,case):
        if case not in self.by_case:raise SecurityStop('unregistered_case')
        if self.halted.is_set():raise SecurityStop('producer_halted')
        self.case=case
    def safety(self):
        self.halted.set()
        if self.safety_start is None:self.safety_start=self.clock()
    def remaining(self):
        start=self.safety_start if self.safety_start is not None else self.start
        cap=self.config['safety_seconds'] if self.safety_start is not None else self.config['seconds']
        return max(0,cap-(self.clock()-start))
    def charge(self,cost=1):
        with self.lock:
            if self.case is None:raise SecurityStop('unregistered_dispatch')
            if type(cost) is not int or cost<=0:raise SecurityStop('unknown_dispatch_cost')
            if self.remaining()<=0:raise SecurityStop('deadline')
            safety=self.safety_start is not None
            cap=self.config['commands'] if safety else self.config['commands']-self.config['safety_commands']
            if self.used+cost>cap:raise SecurityStop('command_budget')
            if not safety and self.by_case[self.case]+cost>self.config['cases'][self.case]:raise SecurityStop('case_budget')
            self.used+=cost;self.by_case[self.case]+=cost


class CommitProbe:
    """One fault around the existing driver's COMMIT; no alternate transaction."""
    def __init__(self,connection,mode):
        if mode not in ('not_sent','ack_lost'):raise SecurityStop('commit_probe_mode')
        self.connection=connection;self.mode=mode;self.commit_calls=0
        self.forwarded=False;self.driver_confirmed=False;self.closed=False
    def execute(self,query,parameters=None):
        if query=='COMMIT':
            self.commit_calls+=1
            if self.commit_calls!=1:raise SecurityStop('commit_repeated')
            if self.mode=='not_sent':raise CommitOutcomeUnknown('injected_commit_not_sent')
            self.forwarded=True
            self.connection.execute(query,parameters)
            self.driver_confirmed=True
            raise CommitOutcomeUnknown('injected_commit_return_lost')
        return self.connection.execute(query,parameters)
    def close(self):
        self.connection.close();self.closed=True


def expect_denial(call,code):
    from store import Denied
    try:call()
    except Denied as error:
        if str(error)!=code:raise SecurityStop('wrong_denial_layer') from error
        return {'denial':code}
    raise SecurityStop('missing_denial')


def before_witness(receipt,scope,case,before_sha,expected_writes):
    if not isinstance(before_sha,str) or not SHA.fullmatch(before_sha):raise SecurityStop('before_hash')
    keys={'run_id','source_sha256','case','before_sha256','writeset_sha256','reference_sha256','complete'}
    if not isinstance(receipt,dict) or set(receipt)!=keys:raise SecurityStop('before_witness_shape')
    expected={'run_id':scope['run_id'],'source_sha256':scope['source_sha256'],'case':case,
              'before_sha256':before_sha,'writeset_sha256':sha(expected_writes)}
    if any(receipt[k]!=v for k,v in expected.items()):raise SecurityStop('before_witness_binding')
    if receipt['complete'] is not True or not isinstance(receipt['reference_sha256'],str) or not SHA.fullmatch(receipt['reference_sha256']):raise SecurityStop('before_witness_incomplete')


def witness(receipt,scope,case,before_sha,expected_writes,external_before):
    """Closed mandatory evidence contract. {} or complete=True is insufficient."""
    if any(not isinstance(value,str) or not SHA.fullmatch(value) for value in (before_sha,external_before)):raise SecurityStop('witness_hash')
    mandatory={'run_id','source_sha256','case','before_sha256','reference_sha256',
        'writeset_sha256','before_reference_sha256','complete','control_preserved','auth_coverage_complete',
        'terminal_complete','io_complete','own_temp_writes','extra_writes','missing_writes'}
    if not isinstance(receipt,dict) or set(receipt)!=mandatory:raise SecurityStop('witness_shape')
    if (receipt['run_id'],receipt['source_sha256'],receipt['case'])!=(scope['run_id'],scope['source_sha256'],case):raise SecurityStop('witness_binding')
    if receipt['before_sha256']!=before_sha or receipt['writeset_sha256']!=sha(expected_writes):raise SecurityStop('witness_scope')
    if receipt['before_reference_sha256']!=external_before:raise SecurityStop('witness_before_original')
    if not isinstance(receipt['reference_sha256'],str) or not SHA.fullmatch(receipt['reference_sha256']):raise SecurityStop('witness_original')
    if any(receipt[k] is not True for k in ('complete','control_preserved','auth_coverage_complete','terminal_complete','io_complete')):raise SecurityStop('witness_incomplete')
    if any(type(receipt[k]) is not int or receipt[k]!=0 for k in ('own_temp_writes','extra_writes','missing_writes')):raise SecurityStop('witness_drift')


class Matrix:
    """Not an environment owner: supplied gate must meter/witness existing Auth."""
    simulated=False
    def __init__(self,ctx,store,scope,gate,journal,*,clock=time.monotonic):
        self.ctx=ctx;self.store=store;self.scope=copy.deepcopy(scope);self.gate=gate;self.journal=journal
        self.clock=clock;self.limit=Limits(scope['limits'],clock);self.events=[];self.event_lock=threading.Lock()
        self.requests={};self.expiry_original=None;self.expiry_changed=False;self.pending=False
        self.threads=[];self.owned_connections=[];self.original_observers=None;self.last_sample=None
        self.original_connect=None
        self.commit_error=None

    def admit(self):
        from registration_store import RegistrationStore
        validate_scope(self.scope,self.ctx,self.scope['source_sha256'])
        if not self.simulated:
            if type(self.store) is not RegistrationStore or self.store.journey or self.store.full_day21:raise SecurityStop('registration12_only')
            if self.store.bindings!={self.scope['workspace']:self.scope['actor']}:raise SecurityStop('exact_workspace_binding')
            if self.store.auth is not self.ctx['auth']:raise SecurityStop('same_auth_required')
            if type(self.ctx['admin']) is not Session:raise SecurityStop('meterable_admin')
            root=pathlib.Path(__file__).resolve().parents[2]
            if sha(source_manifest(root))!=self.scope['source_sha256']:raise SecurityStop('source_changed')
        required=('verify_security_admission','before_security','after_security','verify_original',
                  'auth_logout_cost','cancel_security_connections','security_closeout')
        if any(not callable(getattr(self.gate,k,None)) for k in required):raise SecurityStop('gate_missing')
        if self.gate.verify_security_admission(self.scope,self.ctx) is not True:raise SecurityStop('admission_unverified')
        self.original_observers=(self.store.observer,self.ctx['admin'].observer)
        def observer(original):
            def observe(event):
                if event['phase']=='started':self.limit.charge()
                with self.event_lock:self.events.append(dict(event))
                if original:original(event)
            return observe
        self.store.observer=observer(self.original_observers[0])
        self.ctx['admin'].observer=observer(self.original_observers[1])
        self.original_connect=self.store.connect
        def tracked_connect():
            connection=self.original_connect()
            with self.event_lock:self.owned_connections.append(connection)
            return connection
        self.store.connect=tracked_connect

    def sample(self):
        """Own metadata only. Every database read runs in explicit READ ONLY."""
        s=self.scope;admin=self.ctx['admin']
        with admin.transaction():
            admin.execute('SET TRANSACTION READ ONLY')
            # Start the audit interval before scoped reads. A later cursor could
            # hide a write arriving between those reads and cursor acquisition.
            cursor=admin.execute('select coalesce(max(id),0) cursor from '+SCHEMA+'.audit').fetchone()['cursor']
            now=admin.execute('select clock_timestamp() now').fetchone()['now']
            row=admin.execute('select id,fixture_run,member_id,version,consent,state_sha,state_text from '+SCHEMA+'.workspaces where id=%s',[s['workspace']]).fetchone()
            if row and (str(row['fixture_run'])!=s['run_id'] or str(row['member_id'])!=s['actor']):raise SecurityStop('fixture_not_owned')
            revisions=admin.execute('select version,state_sha,request_id from '+SCHEMA+'.revisions where workspace_id=%s order by version limit 257',[s['workspace']]).fetchall()
            receipts=admin.execute('select request_id,actor_id,payload_sha,version from '+SCHEMA+'.requests where workspace_id=%s order by request_id limit 257',[s['workspace']]).fetchall()
            if len(revisions)>256 or len(receipts)>256:raise SecurityStop('scope_rows')
            sessions=admin.execute('select id,user_id,not_after from auth.sessions where user_id=%s and id=any(%s::uuid[]) order by id',
                [s['actor'],[s[k] for k in ('active_session','expired_session','revoked_session')]]).fetchall()
        result={'head':row,'revisions':revisions,'receipts':receipts,'sessions':sessions,'cursor':cursor,'database_now':now}
        self.last_sample=result
        return result

    def public_sample(self,sample):
        return {'scope_sha256':sha({k:v for k,v in sample.items() if k not in ('cursor','database_now')}),
            'head_sha256':sha(sample['head']),'version':sample['head']['version'] if sample['head'] else None,
            'revisions':len(sample['revisions']),'receipts':len(sample['receipts']),
            'sessions':len(sample['sessions']),'cursor':sample['cursor'],
            'session_metadata':[{'key_sha256':sha([str(row['id'])]),
                'not_after':row['not_after'].isoformat() if hasattr(row['not_after'],'isoformat') else row['not_after']} for row in sample['sessions']]}

    def audit_since(self,cursor):
        admin=self.ctx['admin']
        with admin.transaction():
            admin.execute('SET TRANSACTION READ ONLY')
            rows=admin.execute('select workspace_id,request_id,table_name,operation,key_sha,actor_sha,xid from '+SCHEMA+'.audit where id>%s order by id limit 257',[cursor]).fetchall()
        if len(rows)>256:raise SecurityStop('audit_rows')
        return [{k:str(v) for k,v in row.items()} for row in rows]

    def request(self,name,version,payload):
        request_id=str(uuid.uuid5(uuid.UUID(self.scope['run_id']),'selected-security:'+name))
        item={'id':request_id,'version':version,'payload':copy.deepcopy(payload),
              'payload_sha':sha({'expected':version,'request':payload})}
        self.requests[name]=item;return item

    def draft(self,before):
        # Pure intent formation: never Store.read/Auth /user before the external
        # before witness. Only the exact privately sampled own state is used.
        from store import domain
        row=before['head']
        if not isinstance(row,dict) or type(row.get('version')) is not int or row['version']<0 or row.get('consent') is not True:raise SecurityStop('intent_head')
        raw=row.get('state_text')
        if not isinstance(raw,str) or len(raw.encode('utf-8'))>1000000 or hashlib.sha256(raw.encode('utf-8')).hexdigest()!=row.get('state_sha'):raise SecurityStop('intent_state_hash')
        def pairs(items):
            result={}
            for key,value in items:
                if key in result:raise SecurityStop('intent_state_duplicate_key')
                result[key]=value
            return result
        def nonfinite(_):raise SecurityStop('intent_state_nonfinite')
        try:state=json.loads(raw,object_pairs_hook=pairs,parse_constant=nonfinite)
        except (ValueError,TypeError,RecursionError):raise SecurityStop('intent_state_json') from None
        if not isinstance(state,dict) or state.get('slice')!='registration12' or state.get('synthetic_only') is not True or type(state.get('revision')) is not int or state['revision']!=row['version'] or state.get('consent') is not True:raise SecurityStop('intent_state_binding')
        view=domain('registration_view',state=state)
        if view.get('slice')!='registration12' or type(view.get('revision')) is not int or view['revision']!=row['version'] or view.get('full_day21') is not False or not isinstance(view.get('draft'),dict):raise SecurityStop('intent_view_binding')
        return row['version'],{'action':'register12','data':{'input':copy.deepcopy(view['draft'])}}

    def write(self,request,store=None):
        target=store or self.store
        return target.execute(self.scope['workspace'],self.ctx['tokens']['b'],request['id'],request['version'],request['payload'])

    def session_change(self,session,expected,new):
        """Exact owned row/value CAS; no managed Auth functions/policies changed."""
        admin=self.ctx['admin'];s=self.scope
        with admin.transaction():
            row=admin.execute('update auth.sessions set not_after=%s where id=%s and user_id=%s and not_after is not distinct from %s returning id,user_id,not_after',
                [new,session,s['actor'],expected]).fetchone()
            if row is None:raise SecurityStop('session_cas')
            xid=admin.execute('select pg_current_xact_id()::text xid').fetchone()['xid']
            if not isinstance(xid,str) or not xid.isdigit() or int(xid)<=0:raise SecurityStop('session_transaction_missing')
        return {'table':'auth.sessions','operation':'UPDATE','key_sha':sha([session]),'actor_sha':hashlib.sha256(s['actor'].encode()).hexdigest(),'xid':xid}

    def concurrent_cas(self,requests):
        """Exactly two calls; bounded join, no retries or background PASS."""
        from store import Denied
        start=threading.Barrier(2);outcomes=[];lock=threading.Lock()
        def worker(request):
            try:
                start.wait(timeout=min(5,self.limit.remaining()))
                result=self.write(request)
                outcome=('ok',request['id'],result)
            except BaseException as error:outcome=('error',request['id'],error)
            with lock:outcomes.append(outcome)
        self.threads=[threading.Thread(target=worker,args=(r,),daemon=True) for r in requests]
        for thread in self.threads:thread.start()
        for thread in self.threads:thread.join(timeout=min(15,self.limit.remaining()))
        if any(t.is_alive() for t in self.threads):
            self.limit.safety()
            primary=SecurityStop('concurrent_outcome_unverified')
            try:self.gate.cancel_security_connections(tuple(self.owned_connections),deadline=self.clock()+self.limit.remaining())
            except BaseException as failure:_secondary(primary,'security_cas_cancel',failure)
            for thread in self.threads:
                try:thread.join(timeout=min(5,self.limit.remaining()))
                except BaseException as failure:_secondary(primary,'security_cas_join',failure)
            raise primary
        successes=[o for o in outcomes if o[0]=='ok'];failures=[o for o in outcomes if o[0]=='error']
        unexpected=[o for o in failures if not isinstance(o[2],Denied) or str(o[2])!='version_conflict']
        if unexpected:
            primary=unexpected[0][2]
            _secondary(primary,'security_cas_outcome',SecurityStop('cas_unexpected_worker_failure'))
            for other in unexpected[1:]:_secondary(primary,'security_cas_other_worker',other[2])
            raise primary
        if len(successes)!=1 or len(failures)!=1:raise SecurityStop('cas_outcomes')
        if not isinstance(failures[0][2],Denied) or str(failures[0][2])!='version_conflict':raise SecurityStop('cas_wrong_failure')
        if successes[0][2].get('idempotent') is not False:raise SecurityStop('cas_replay_not_race')
        return {'winner':successes[0][1],'version':successes[0][2]['version']}

    def unknown_commit(self,request,mode):
        candidate=copy.copy(self.store);probes=[];connect=self.store.connect
        def wrapped():
            probe=CommitProbe(connect(),mode);probes.append(probe)
            return probe
        candidate.connect=wrapped
        try:self.write(request,candidate)
        except CommitOutcomeUnknown as error:
            self.commit_error=error
            if len(probes)!=1 or probes[0].commit_calls!=1:raise SecurityStop('commit_fault_not_reached') from error
            if not probes[0].closed:
                _secondary(error,'security_commit_close',SecurityStop('commit_connection_unclosed'))
                raise
            # The observer's original COMMIT remains unconfirmed. Independent
            # receipt/revision/audit inspection below, never a replay, resolves it.
            return {'caller_outcome':'UNKNOWN','probe':mode,'driver_confirmed':probes[0].driver_confirmed,
                    'error_class':type(error).__name__,'secondary':list(secondary_failures(error))}
        raise SecurityStop('missing_commit_fault')

    def cleanup(self,before):
        """Delete only the separately owned security workspace, retain audit."""
        admin=self.ctx['admin'];s=self.scope;request=str(uuid.uuid5(uuid.UUID(s['run_id']),'selected-security:cleanup'))
        ownership={'id':s['workspace'],'fixture_run':s['run_id'],'member_id':s['actor']}
        if not before['head'] or any(str(before['head'].get(k))!=v for k,v in ownership.items()):raise SecurityStop('cleanup_ownership')
        with admin.transaction():
            locked=admin.execute('select id,fixture_run,member_id from '+SCHEMA+'.workspaces where id=%s and fixture_run=%s and member_id=%s for update',
                [s['workspace'],s['run_id'],s['actor']]).fetchone()
            if not locked or any(str(locked.get(k))!=v for k,v in ownership.items()):raise SecurityStop('cleanup_locked_ownership')
            admin.execute("select set_config('fmz6e.verified_session',%s,true),set_config('request.jwt.claims',%s,true),set_config('fmz6e.request_id',%s,true)",
                [s['active_session'],json.dumps(self.ctx['claims']['b']),request])
            counts={}
            for table,column in (('requests','workspace_id'),('revisions','workspace_id'),('workspaces','id')):
                # The row predicate binds fixture ownership, not just a supplied ID.
                values=admin.execute('delete from '+SCHEMA+'.'+table+' where '+column+'=%s and exists(select 1 from '+SCHEMA+'.workspaces w where w.id=%s and w.fixture_run=%s and w.member_id=%s) returning '+column,
                    [s['workspace'],s['workspace'],s['run_id'],s['actor']]).fetchall()
                counts[table]=len(values)
        return {'request_id':request,'counts':counts}

    def expected(self,case,before):
        s=self.scope
        if case=='expire_session':
            row=next((x for x in before['sessions'] if str(x['id'])==s['expired_session']),None)
            if not row:raise SecurityStop('expiry_session_missing')
            if row['not_after'] is not None and row['not_after']<=before['database_now']:raise SecurityStop('session_already_expired')
            self.expiry_original=row['not_after']
            return {'auth_update_session':sha([s['expired_session']]),'from_sha':sha(self.expiry_original),'to_sha':sha(EXPIRED)}
        if case=='restore_session':return {'auth_update_session':sha([s['expired_session']]),'from_sha':sha(EXPIRED),'to_sha':sha(self.expiry_original)}
        if case=='revoke_session':return {'auth_logout_scope':'local','session_key_sha':sha([s['revoked_session']]),'actor_sha':hashlib.sha256(s['actor'].encode()).hexdigest()}
        if case in ('concurrent_cas','commit_not_sent','commit_ack_lost'):
            version,payload=self.draft(before)
            if version!=before['head']['version']:raise SecurityStop('source_changed_before_action')
            names=('cas_left','cas_right') if case=='concurrent_cas' else (case,)
            requests=[self.request(name,version,payload) for name in names]
            return {'expected':version,'requests':[{'id':r['id'],'payload_sha':r['payload_sha']} for r in requests],
                    'committed_count':0 if case=='commit_not_sent' else 1}
        if case=='cleanup_scope':
            return {'delete_workspace':s['workspace'],'requests':len(before['receipts']),'revisions':len(before['revisions']),
                    'request_id':str(uuid.uuid5(uuid.UUID(s['run_id']),'selected-security:cleanup'))}
        return {'app_writes':0,'auth_writes':0}

    def action(self,case,before):
        s=self.scope
        if case=='scope_read':
            view=self.store.read(s['workspace'],self.ctx['tokens']['b'])
            if view['workspace']!=s['workspace'] or view['actor']!=s['actor'] or view['version']!=before['head']['version']:raise SecurityStop('read_binding')
            return {'version':view['version']}
        if case=='foreign_read':return expect_denial(lambda:self.store.read(s['workspace'],self.ctx['tokens']['a']),'workspace_denied')
        if case=='expire_session':
            # COMMIT may be applied even if its acknowledgement is lost. Mark
            # recovery uncertainty before dispatch, never only after return.
            self.expiry_changed=True
            return self.session_change(s['expired_session'],self.expiry_original,EXPIRED)
        if case=='expired_read':return expect_denial(lambda:self.store.read(s['workspace'],self.ctx['security_tokens']['expired']),'session_expired_or_revoked')
        if case=='restore_session':
            self.expiry_changed=True
            return self.session_change(s['expired_session'],EXPIRED,self.expiry_original)
        if case=='revoke_session':
            token=self.ctx['security_tokens']['revoked']
            cost=self.gate.auth_logout_cost(s,self.ctx['security_claims']['revoked'])
            self.limit.charge(cost)  # Reserve the complete verify+logout route before either request.
            claims=self.ctx['auth'].verify(token)
            if claims!=self.ctx['security_claims']['revoked']:raise SecurityStop('revoke_identity')
            self.ctx['auth'].call('/logout?scope=local',token,{},method='POST')
            return {'logout_requested':True}
        if case=='revoked_read':
            # Verify denial at the Store's exact live-session database binding,
            # with claims originally verified before logout; never issue a token.
            with transaction(self.store.connect,self.store.observer,'selected_revoked_session') as db:
                db.execute('SET TRANSACTION READ ONLY')
                return expect_denial(lambda:self.store.bind(db,self.ctx['security_claims']['revoked'],str(uuid.uuid4())),
                                     'session_expired_or_revoked')
        if case=='concurrent_cas':return self.concurrent_cas([self.requests[k] for k in ('cas_left','cas_right')])
        if case in ('commit_not_sent','commit_ack_lost'):
            return self.unknown_commit(self.requests[case],'not_sent' if case=='commit_not_sent' else 'ack_lost')
        if case=='cleanup_scope':return self.cleanup(before)
        if case=='final_scope':return {'absence_checked':True}
        raise SecurityStop('case_unknown')

    def validate(self,case,before,after,expected,result,audit):
        s=self.scope
        for w in audit:
            if set(w)!={'workspace_id','request_id','table_name','operation','key_sha','actor_sha','xid'}:raise SecurityStop('audit_shape')
            uid(w['workspace_id']);uid(w['request_id'])
            if w['table_name'] not in {SCHEMA+'.'+t for t in ('workspaces','revisions','requests')} or w['operation'] not in ('INSERT','UPDATE','DELETE'):raise SecurityStop('audit_scope')
            if any(not isinstance(w[k],str) or not SHA.fullmatch(w[k]) for k in ('key_sha','actor_sha')):raise SecurityStop('audit_hash')
            if not isinstance(w['xid'],str) or not w['xid'].isdigit() or int(w['xid'])<=0:raise SecurityStop('audit_transaction')
        if any(w['workspace_id']!=s['workspace'] for w in audit):raise SecurityStop('outside_workspace_write')
        if case not in ('concurrent_cas','commit_ack_lost','cleanup_scope'):
            if audit or before['head']!=after['head'] or before['revisions']!=after['revisions'] or before['receipts']!=after['receipts']:
                raise SecurityStop('unexpected_app_write')
        if case in ('expire_session','restore_session'):
            old={str(r['id']):r for r in before['sessions']};new={str(r['id']):r for r in after['sessions']}
            key=s['expired_session'];target=EXPIRED if case=='expire_session' else self.expiry_original
            if set(old)!=set(new) or any(old[k]!=new[k] for k in old if k!=key):raise SecurityStop('other_session_changed')
            if key not in new or any(old[key][k]!=new[key][k] for k in ('id','user_id')):raise SecurityStop('expiry_identity_changed')
            if str(new[key]['not_after'])!=str(target):
                # PostgreSQL datetime repr uses a space; normalize through isoformat.
                actual=new[key]['not_after'];actual=actual.isoformat() if hasattr(actual,'isoformat') else actual
                wanted=target.isoformat() if hasattr(target,'isoformat') else target
                if actual!=wanted:raise SecurityStop('expiry_postcondition')
        elif case=='revoke_session':
            target=s['revoked_session']
            old={str(r['id']):r for r in before['sessions']};new={str(r['id']):r for r in after['sessions']}
            if target not in old or target in new or {k:v for k,v in old.items() if k!=target}!=new:raise SecurityStop('revocation_postcondition')
        elif before['sessions']!=after['sessions']:raise SecurityStop('unexpected_session_write')
        if case in ('concurrent_cas','commit_ack_lost'):
            if not before['head'] or not after['head'] or any(before['head'][k]!=after['head'][k] for k in ('id','fixture_run','member_id','consent')):raise SecurityStop('head_identity_changed')
            known={str(r['request_id']) for r in before['receipts']}
            retained=[r for r in after['receipts'] if str(r['request_id']) in known]
            if retained!=before['receipts']:raise SecurityStop('receipt_history_changed')
            new=[r for r in after['receipts'] if str(r['request_id']) not in known]
            if len(new)!=1 or after['head']['version']!=before['head']['version']+1:raise SecurityStop('commit_cardinality')
            request_id=str(new[0]['request_id']);request=next((r for r in expected['requests'] if r['id']==request_id),None)
            if not request or str(new[0]['actor_id'])!=s['actor'] or new[0]['payload_sha']!=request['payload_sha']:raise SecurityStop('request_binding')
            if new[0]['version']!=after['head']['version']:raise SecurityStop('receipt_version')
            if after['revisions'][:-1]!=before['revisions'] or after['revisions'][-1]['state_sha']!=after['head']['state_sha'] or after['revisions'][-1]['version']!=after['head']['version'] or str(after['revisions'][-1]['request_id'])!=request_id:raise SecurityStop('revision_preservation')
            keys=[hashlib.sha256(json.dumps([s['workspace']]).encode()).hexdigest(),
                hashlib.sha256(json.dumps([s['workspace'],after['head']['version']]).encode()).hexdigest(),
                hashlib.sha256(json.dumps([s['workspace'],request_id]).encode()).hexdigest()]
            if [(w['table_name'],w['operation']) for w in audit]!=[(SCHEMA+'.workspaces','UPDATE'),(SCHEMA+'.revisions','INSERT'),(SCHEMA+'.requests','INSERT')]:raise SecurityStop('app_writeset')
            if [w['key_sha'] for w in audit]!=keys or any(w['request_id']!=request_id or w['actor_sha']!=hashlib.sha256(s['actor'].encode()).hexdigest() for w in audit) or len({w['xid'] for w in audit})!=1:raise SecurityStop('transaction_binding')
            if case=='concurrent_cas' and result['winner']!=request_id:raise SecurityStop('cas_receipt_winner')
        if case=='commit_not_sent' and any(str(r['request_id'])==expected['requests'][0]['id'] for r in after['receipts']):raise SecurityStop('unsent_commit_present')
        if case=='cleanup_scope':
            if after['head'] or after['revisions'] or after['receipts']:raise SecurityStop('cleanup_incomplete')
            wanted=[]
            for r in before['receipts']:wanted.append((SCHEMA+'.requests',hashlib.sha256(json.dumps([s['workspace'],str(r['request_id'])]).encode()).hexdigest()))
            for r in before['revisions']:wanted.append((SCHEMA+'.revisions',hashlib.sha256(json.dumps([s['workspace'],r['version']]).encode()).hexdigest()))
            wanted.append((SCHEMA+'.workspaces',hashlib.sha256(json.dumps([s['workspace']]).encode()).hexdigest()))
            if sorted((r['table_name'],r['key_sha']) for r in audit)!=sorted(wanted) or any(r['operation']!='DELETE' or r['request_id']!=expected['request_id'] or r['actor_sha']!=hashlib.sha256(s['actor'].encode()).hexdigest() for r in audit) or len({r['xid'] for r in audit})!=1:raise SecurityStop('delete_witness')
        if case=='final_scope' and (after['head'] or after['revisions'] or after['receipts']):raise SecurityStop('final_absence')

    def run(self):
        admitted=False;done=[];case=None;error=None
        try:
            self.admit();admitted=True
            for case in CASES:
                self.commit_error=None
                self.limit.begin(case);before=self.sample();expected=self.expected(case,before)
                before_public=self.public_sample(before);prefix='security-'+case
                before_hash=self.journal.save(prefix+'-before',before_public)
                self.journal.save(prefix+'-intent',{'run_id':self.scope['run_id'],'source_sha256':self.scope['source_sha256'],'case':case,'writes':expected})
                external=self.gate.before_security(case,expected,before_hash)
                before_witness(external,self.scope,case,before_hash,expected)
                if self.gate.verify_original(external) is not True:raise SecurityStop('before_original_unverified')
                self.pending=True;primary=None;result=None
                try:result=self.action(case,before)
                except BaseException as failure:primary=failure
                try:
                    after=self.sample();audit=self.audit_since(before['cursor'])
                    self.journal.save(prefix+'-after',self.public_sample(after));self.journal.save(prefix+'-audit',audit)
                    receipt=self.gate.after_security(case,external,before_hash,expected)
                    witness(receipt,self.scope,case,before_hash,expected,external['reference_sha256'])
                    if self.gate.verify_original(receipt) is not True:raise SecurityStop('original_unverified')
                except BaseException as failure:
                    original=primary or self.commit_error
                    if original is not None:_secondary(original,'security_after_measurement',failure);raise original
                    raise
                if primary is not None:raise primary
                try:self.validate(case,before,after,expected,result,audit)
                except BaseException as failure:
                    if self.commit_error is not None:
                        _secondary(self.commit_error,'security_reconciliation',failure);raise self.commit_error
                    raise
                self.journal.save(prefix+'-validated',{'case':case,'before_sha256':before_hash,
                    'after_sha256':sha(self.public_sample(after)),'external_sha256':receipt['reference_sha256'],
                    'commands':self.limit.by_case[case],'outcome':result})
                if case=='restore_session':self.expiry_changed=False
                self.pending=False;done.append(case)
            close=self.gate.security_closeout(self.scope,deadline=self.clock()+self.limit.remaining())
            if not isinstance(close,dict) or set(close)!={'producers_stopped','source_unchanged','originals_retained','reference_sha256'} or any(close[k] is not True for k in ('producers_stopped','source_unchanged','originals_retained')) or not isinstance(close['reference_sha256'],str) or not SHA.fullmatch(close['reference_sha256']) or self.gate.verify_original(close) is not True:
                raise SecurityStop('closeout_unverified')
            return {'status':'FAKE_SECURITY_CONTROL_PASS' if self.simulated else 'LOCAL_SECURITY_MATRIX_PASS',
                    'ok':True,'READY':False,'cases':done,'commands':self.limit.used,'hosted':False,
                    'commit_fault_scope':'injected not-sent and lost-return; not a claim of real network failure',
                    'auth_accounts_deleted':False,'cleanup':'dedicated app workspace only; auth lifecycle remains outer gate'}
        except BaseException as failure:
            error=failure;self.limit.safety()
            if admitted:
                try:
                    self.gate.cancel_security_connections(tuple(self.owned_connections),deadline=self.clock()+self.limit.remaining())
                    for t in self.threads:t.join(timeout=min(5,self.limit.remaining()))
                except BaseException as close_error:_secondary(error,'security_producer_stop',close_error)
            try:self.journal.save('security-stop',{'case':case,'status':'INCOMPLETE','READY':False,
                'error_class':type(error).__name__,'pair_incomplete':self.pending,'commands':self.limit.used,
                'cases':done,'secondary':list(secondary_failures(error)),
                'fixture_cleanup_attempted':False,'expiry_needs_recovery':self.expiry_changed,
                'unresolved_producers':any(t.is_alive() for t in self.threads)})
            except BaseException:pass
            raise error
        finally:
            restoration_error=None
            if not any(t.is_alive() for t in self.threads):
                restore=[]
                if self.original_observers is not None:
                    restore.extend(((self.store,'observer',self.original_observers[0]),(self.ctx['admin'],'observer',self.original_observers[1])))
                if self.original_connect is not None:restore.append((self.store,'connect',self.original_connect))
                for target,attribute,original in restore:
                    try:setattr(target,attribute,original)
                    except BaseException as failure:
                        primary=error if error is not None else restoration_error
                        if primary is not None:_secondary(primary,'security_restore_'+attribute,failure)
                        else:restoration_error=failure
            if restoration_error is not None:raise restoration_error
