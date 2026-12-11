"""Opt-in attachment to original RegistrationStore.read, not a consumer witness.

No driver import, discovery, network, default providers or constructor-side
verification. The returned subclass preserves the original initializer/read.
Its explicit providers must verify the class, runtime and callbacks against the
admitted manifest. The original source files are never patched or copied.
"""
import copy
import sys
import threading
from types import MappingProxyType, FunctionType

import backend_binding as B
import backend_terminal as T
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


def bound_store_type(original_class,*,binding_factory,complete_read,verify_store_sources):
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
    """
    need(isinstance(original_class,type) and original_class.__module__=='registration_store'
         and original_class.__name__=='RegistrationStore','store_binding_original_class')
    need(all(callable(f) for f in (binding_factory,complete_read,verify_store_sources)),
         'store_binding_providers')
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
            need(methods['read'].__globals__.get('transaction') is P.transaction,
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
            raise StoreBindingBlocked('store_binding_read_only_scope')

        def backend_observation(self):
            return copy.deepcopy(self._backend_observation)

        def read(self,workspace,token):
            need(self._backend_lock.acquire(blocking=False),'store_binding_parallel')
            primary=value=binding=None; checked=False
            self._backend_thread=threading.get_ident(); self._backend_observation=None
            try:
                self._source()
                checked=True
                original_connect=methods['connect'].__get__(self,BoundStore)
                candidate=binding_factory(self,workspace,original_connect,costs())
                need(type(candidate) is B.BackendBinding,'store_binding_binding_type')
                binding=candidate
                config=binding.configuration()
                need(config['operation']=='registration12_read' and config['max_target_sql']==9,
                     'store_binding_capacity_or_operation')
                self._backend_current=binding
                self._source()
                # This delegates ALL authorization, SQL, projection, rollback and
                # close to the actual original read and original protocol.
                def work(): return methods['read'](self,workspace,token)
                value=binding.attach(work,connect_target=original_connect,
                    sql_observer=self._backend_sql,lifecycle_observer=self._backend_life)
            except BaseException as error:
                primary=error
            finally:
                try:
                    if checked: self._source()
                    if binding is not None:
                        try: evidence=binding.terminal_input()
                        except B.BindingBlocked:
                            if primary is None: raise
                        else:
                            scope={'workspace':workspace,'operation':'registration12_read',
                                   'binding':binding.configuration()['binding']}
                            observed=complete_read(binding,copy.deepcopy(scope))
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
