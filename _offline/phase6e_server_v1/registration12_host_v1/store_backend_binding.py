"""Opt-in original RegistrationStore transactions, not a consumer witness.

No driver import, discovery, network, default providers or constructor-side
verification. The returned subclass preserves the original initializer/read.
Its explicit providers must verify the class, runtime and callbacks against the
admitted manifest. The original source files are never patched or copied.
"""
import copy
import hashlib
import inspect
import json
import sys
import threading
from types import MappingProxyType, FunctionType

import backend_binding as B
import backend_terminal as T
import backend_endpoint_factory as E
import protocol as P

PINNED={**B.PINNED,
    'registration_store.py':'254c3de235907877ba91b5f32132c4e532183a198e463b2e1562a991d156021e',
    'store.py':'ae9c3ca9ee0545f2f14bf3642cf6a605088d18002de08417cd683d06184978c7'}
METHODS=('__init__','read','execute','authorize','row','bind','connect')


class StoreBindingBlocked(RuntimeError): pass


def need(condition,code):
    if not condition: raise StoreBindingBlocked(code)


def costs():
    # Original read: BEGIN + READ ONLY + bind(4) + row + COMMIT = 8.
    # A failed/unknown COMMIT can still dispatch one ROLLBACK, hence capacity 9.
    return {'operation':'registration12_read','target_sql_normal':8,'target_sql_capacity':9,
        'target_rollback_reserve':1,'capture_sql_normal':4,'capture_sql_capacity':4,
        'terminal_sql_normal':4,'terminal_sql_capacity':4,
        'explicit_sql_normal':16,'explicit_sql_capacity':17,
        'target_charge_owner':'original_observers','target_connect_attempts':1,'target_close_attempts':1,
        'additional_observer_connect_attempts':2,'additional_observer_close_attempts':2,
        'additional_auth_requests':0,'provider_costs':None,'native_internal_sql':None,
        'full_wal':None,'wallclock_bound':None,'complete_budget':False,
        'binding_costs':B.costs(9),'terminal_costs':T.costs()}


def write_costs():
    result=costs()
    result.update(operation='registration12_write',target_sql_normal=12,target_sql_capacity=13,
        target_sql_replay=8,target_sql_after_receipt=11,explicit_sql_normal=20,
        explicit_sql_capacity=21,binding_costs=B.costs(13))
    # Capacity is 13 for EACH admitted call, including replay/planned rollback.
    # Existing phase-specific 13/9/11 reservations need +6 when composed; not 0.
    return result


def _write_request(workspace,request_id,expected,request,fault):
    need(T.uid(workspace) and T.uid(request_id),'store_binding_write_identity')
    need(type(expected) is int and 0<=expected<=250,'store_binding_write_expected')
    need(type(request) is dict and set(request)=={'action','data'}
         and request['action']=='register12' and type(request['data']) is dict,
         'store_binding_write_action')
    need(fault in (None,'after_receipt'),'store_binding_write_fault')
    # Preserve original insertion order for domain/state_text hashing. Sorted
    # JSON is ONLY the original Store's idempotency payload hash, not its input.
    snapshot=copy.deepcopy(request)
    raw=json.dumps({'expected':expected,'request':snapshot},sort_keys=True,separators=(',',':'))
    need(len(raw)<=131072,'store_binding_write_size')
    return snapshot,{'workspace':workspace,'request_id':request_id,
        'expected':expected,'payload_sha256':hashlib.sha256(raw.encode()).hexdigest(),
        'action':'register12','operation':'registration12_write','fault':fault}


def bound_store_type(original_class,*,binding_factory,complete_read,verify_store_sources,writes=None,
                     target_connect_factory=None):
    """Return an opt-in subclass with exactly one Binding per explicit read.

    binding_factory(store,workspace,original_connect,costs) -> BackendBinding
      with that EXACT bound connect, operation registration12_read, capacity 9.
    verify_store_sources(original_class,methods,hooks) -> literal True, authentic
      local/admitted source verification, never an inferred/default approval.
      hooks contains pins, exact callback objects and incoming consumer observers.
    complete_read(binding,scope) -> original BackendTerminal.observe result. It
      runs only with a seal, including a planned failure with known rollback.
      The result never becomes complete/server_commit/WAL/consumer authority.

    Consumer callbacks own target precharge; Binding owns capture precharge.
    Their source/admission contracts must be verified, not counted a second time.

    Optional writes MUST contain four explicit source-verified callbacks:
      binding_factory(store,technical_scope,original_connect,write_costs)
      admit(scope,write_costs) -> {'scope': exact_scope, 'reference': original_sha}
      verify_original(receipt,scope) -> True (original immutable receipt/readback)
      complete(binding,scope) -> original BackendTerminal.observe result
    Full admission scope adds Binding's run/action/source/register identity.
    Complete's scope additionally includes admission_reference. No callback gets
    registration data/token. No complete receipt or original authority is minted
    here. Missing write providers leave execute blocked, as before.

    Optional target_connect_factory(store,original_connect,technical_scope,costs)
    returns an exact source-verified BackendEndpointFactory of kind target.
    Its effective connect callable is captured ONCE and supplied to the Binding
    factory and attach. Binding factories then receive target_adapter=... and
    must route their target verify_handle to it. Frozen Store/protocol stay intact.
    """
    need(isinstance(original_class,type) and original_class.__module__=='registration_store'
         and original_class.__name__=='RegistrationStore','store_binding_original_class')
    need(all(callable(f) for f in (binding_factory,complete_read,verify_store_sources)),
         'store_binding_providers')
    need(target_connect_factory is None or callable(target_connect_factory),'store_binding_target_factory')
    need(writes is None or type(writes) is dict and set(writes)==
         {'binding_factory','admit','verify_original','complete'} and all(callable(f) for f in writes.values()),
         'store_binding_write_providers')
    writes=None if writes is None else MappingProxyType(dict(writes))
    methods={name:getattr(original_class,name,None) for name in METHODS}
    need(all(isinstance(f,FunctionType) for f in methods.values()),'store_binding_original_methods')
    code={name:f.__code__ for name,f in methods.items()}
    original_mro=original_class.__mro__

    class BoundStore(original_class):
        def __init__(self,*args,**kwargs):
            # Keep original validation; do not instantiate or replace LocalAuth.
            super().__init__(*args,**kwargs)
            self._backend_lock=threading.Lock(); self._backend_current=None
            self._backend_thread=None; self._backend_observation=None
            self._backend_sql=self.observer; self._backend_life=self.lifecycle_observer
            self.observer=self._backend_sql_event; self.lifecycle_observer=self._backend_lifecycle_event

        def _source(self):
            need(sys.modules.get('registration_store') is not None
                 and sys.modules['registration_store'].RegistrationStore is original_class
                 and original_class.__mro__==original_mro
                 and all(getattr(original_class,n) is f and f.__code__ is code[n] for n,f in methods.items()),
                 'store_binding_source_changed')
            need(all(methods[n].__globals__.get('transaction') is P.transaction for n in ('read','execute')),
                 'store_binding_protocol_changed')
            need(all(getattr(getattr(self,n,None),'__self__',None) is self
                     and getattr(getattr(self,n,None),'__func__',None) is methods[n]
                     for n in ('authorize','row','bind')),'store_binding_methods_changed')
            need(callable(self._backend_sql) and callable(self._backend_life),'store_binding_observers')
            need(getattr(self.observer,'__self__',None) is self
                 and getattr(self.observer,'__func__',None) is BoundStore._backend_sql_event
                 and getattr(self.lifecycle_observer,'__self__',None) is self
                 and getattr(self.lifecycle_observer,'__func__',None) is BoundStore._backend_lifecycle_event
                 and getattr(self.connect,'__func__',None) is BoundStore.connect,'store_binding_hooks_changed')
            hooks=MappingProxyType({'pins':MappingProxyType(dict(PINNED)),
                'binding_factory':binding_factory,'complete_read':complete_read,
                'target_connect_factory':target_connect_factory,
                'writes':writes,
                'sql_observer':self._backend_sql,'lifecycle_observer':self._backend_life,
                'bound_class':BoundStore})
            need(verify_store_sources(original_class,MappingProxyType(dict(methods)),hooks) is True,
                 'store_binding_sources')

        def _active(self):
            need(self._backend_current is not None and self._backend_thread==threading.get_ident(),
                 'store_binding_outside_read')
            return self._backend_current

        def connect(self): return self._active().attached_connect()
        def _backend_sql_event(self,event): return self._active().attached_sql(event)
        def _backend_lifecycle_event(self,event): return self._active().attached_lifecycle(event)

        def execute(self,*args,**kwargs):
            if writes is None: raise StoreBindingBlocked('store_binding_read_only_scope')
            need(self.journey is False,'store_binding_write_journey')
            call=inspect.signature(methods['execute']).bind(self,*args,**kwargs);call.apply_defaults()
            values=call.arguments
            request,scope=_write_request(values['workspace'],values['request_id'],values['expected'],
                                         values['request'],values['fault'])
            return self._perform('execute',(values['workspace'],values['token'],values['request_id'],
                values['expected'],request,values['fault']),scope)

        def backend_observation(self):
            return copy.deepcopy(self._backend_observation)

        def read(self,workspace,token):
            return self._perform('read',(workspace,token))

        def _perform(self,method,args,technical=None):
            need(self._backend_lock.acquire(blocking=False),'store_binding_parallel')
            primary=value=binding=None; checked=False
            receipt=scope=None;admitted=False;workspace=args[0];target_adapter=None
            writing=method=='execute';budget=write_costs() if writing else costs()
            self._backend_thread=threading.get_ident(); self._backend_observation=None
            try:
                self._source()
                checked=True
                original_connect=methods['connect'].__get__(self,BoundStore)
                effective_connect=original_connect
                technical_scope=copy.deepcopy(technical if writing else {
                    'workspace':workspace,'operation':'registration12_read'})
                extra={}
                if target_connect_factory is not None:
                    target_adapter=target_connect_factory(self,original_connect,copy.deepcopy(technical_scope),copy.deepcopy(budget))
                    need(type(target_adapter) is E.BackendEndpointFactory
                         and target_adapter.configuration().get('kind')=='target'
                         and target_adapter.uses_original_connect(original_connect) is True,
                         'store_binding_target_adapter')
                    effective_connect=target_adapter.connect
                    extra={'target_adapter':target_adapter}
                candidate=(writes['binding_factory'](self,copy.deepcopy(technical),effective_connect,copy.deepcopy(budget),**extra)
                           if writing else binding_factory(self,workspace,effective_connect,copy.deepcopy(budget),**extra))
                need(type(candidate) is B.BackendBinding,'store_binding_binding_type')
                binding=candidate
                config=binding.configuration()
                need(config['operation']==budget['operation'] and config['max_target_sql']==budget['target_sql_capacity'],
                     'store_binding_capacity_or_operation')
                if target_adapter is not None:
                    need(target_adapter.verify_configuration(config,copy.deepcopy(technical_scope)) is True,
                         'store_binding_target_configuration')
                self._backend_current=binding
                self._source()
                scope={**(technical if writing else {'workspace':workspace,'operation':'registration12_read'}),
                       'binding':config['binding']}
                if writing:
                    supplied=writes['admit'](copy.deepcopy(scope),write_costs())
                    need(type(supplied) is dict and set(supplied)=={'scope','reference'}
                         and supplied['scope']==scope and T.digest(supplied['reference']),
                         'store_binding_write_admission')
                    receipt=copy.deepcopy(supplied)
                    need(writes['verify_original'](copy.deepcopy(receipt),copy.deepcopy(scope)) is True,
                         'store_binding_write_original')
                    admitted=True
                # This delegates ALL authorization, SQL, projection, rollback and
                # close to the actual original read and original protocol.
                def work():
                    self._source()
                    need(binding.configuration()==config,'store_binding_configuration_changed')
                    if target_adapter is not None:
                        need(target_adapter.uses_original_connect(original_connect) is True
                             and target_adapter.verify_configuration(config,copy.deepcopy(technical_scope)) is True,
                             'store_binding_target_configuration')
                    if writing:
                        need(self.journey is False,'store_binding_write_journey')
                    return methods[method](self,*args)
                value=binding.attach(work,connect_target=effective_connect,
                    sql_observer=self._backend_sql,lifecycle_observer=self._backend_life)
            except BaseException as error:
                primary=error
            finally:
                try:
                    if checked: self._source()
                    if admitted:
                        need(writes['verify_original'](copy.deepcopy(receipt),copy.deepcopy(scope)) is True,
                             'store_binding_write_original_after')
                    if binding is not None:
                        try: evidence=binding.terminal_input()
                        except B.BindingBlocked:
                            if primary is None: raise
                        else:
                            completion=({**scope,'admission_reference':receipt['reference']} if writing else scope)
                            observed=(writes['complete'] if writing else complete_read)(binding,copy.deepcopy(completion))
                            need(type(observed) is dict and observed.get('binding')==evidence['binding']
                                 and observed.get('prebinding_reference')==evidence['evidence']['prebinding']['reference']
                                 and observed.get('seal_reference')==evidence['evidence']['seal']['reference']
                                 and observed.get('target_records_sha256')==B.sha(evidence['evidence']['records'])
                                 and observed.get('status')=='TARGET_BACKEND_ABSENT'
                                 and observed.get('target_backend_absent_at_sample') is True
                                 and all(observed.get(k) is False for k in ('complete','full_terminal_verified','READY',
                                     'observer_backend_terminal_proven','auth_complete','full_wal'))
                                 and observed.get('server_commit_confirmed') is None
                                 and observed.get('server_rollback_confirmed') is None
                                 and T.digest(observed.get('reference')),'store_binding_terminal_scope')
                            self._backend_observation=copy.deepcopy(observed)
                except BaseException as error:
                    if binding is not None: binding.invalidate(error)
                    if primary is None: primary=error
                    if primary is not error:
                        # Same closed metadata helper as the unchanged protocol.
                        P._secondary(primary,'store_binding_after',error)
                finally:
                    self._backend_current=None; self._backend_thread=None; self._backend_lock.release()
            if primary is not None: raise primary
            return value

    return BoundStore
