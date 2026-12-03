"""Explicit transaction accounting; never logs SQL parameters or row contents."""
import contextlib,hashlib,re,time,uuid

def secondary_failures(error):
    """Closed metadata only: never exception messages, SQL or parameters."""
    return tuple(BaseException.__getattribute__(error,'__dict__').get('_fmz_protocol_secondary',()))

def _secondary(primary,phase,error):
    name=type(error).__name__
    if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,63}',name):name='BaseException'
    # Exceptions have a dict even when a custom __setattr__ rejects mutation.
    # Keep the original exception object and traceback; never replace it merely
    # because failure metadata itself cannot be attached.
    try:
        data=BaseException.__getattribute__(primary,'__dict__')
        existing=data.get('_fmz_protocol_secondary',())
        if not isinstance(existing,tuple):existing=()
        data['_fmz_protocol_secondary']=existing[:7]+({'phase':phase,'class':name},)
    except BaseException:pass

class Session:
    def __init__(self,connection,observer,operation,*,_call_id=None):
        self.connection=connection;self.observer=observer;self.operation=operation
        self.call_id=_call_id or str(uuid.uuid4());self.ordinal=0
    def execute(self,query,parameters=None):
        self.ordinal+=1
        event={'call_id':self.call_id,'operation':self.operation,'ordinal':self.ordinal,
            'template_sha256':hashlib.sha256(query.encode()).hexdigest(),'confirmed':False}
        started=time.monotonic()
        if self.observer:self.observer({**event,'phase':'started'})
        primary=None
        try:
            result=self.connection.execute(query,parameters)
            event['confirmed']=True
            return result
        except BaseException as error:
            primary=error
            raise
        finally:
            if self.observer:
                try:self.observer({**event,'phase':'completed','duration_ms':round((time.monotonic()-started)*1000)})
                except BaseException as error:
                    if primary is None:raise
                    _secondary(primary,'observer_completed',error)
    @contextlib.contextmanager
    def transaction(self):
        opened=False
        try:
            opened=True;self.execute('BEGIN');yield self
            self.execute('COMMIT');opened=False
        except BaseException as primary:
            if opened:
                try:self.execute('ROLLBACK')
                except BaseException as error:_secondary(primary,'rollback',error)
            raise

def _lifecycle_event(observer,session_id,event,started,*,completed=False,error=None,sql_ordinal=0):
    if observer is None:return
    category=('interrupt' if isinstance(error,(KeyboardInterrupt,SystemExit)) else
              'timeout' if isinstance(error,TimeoutError) else
              'io' if isinstance(error,OSError) else 'exception') if error is not None else None
    observer({'schema':'native-lifecycle-v1','session_id':session_id,'event':event,
              'phase':'lifecycle_completed' if completed else 'lifecycle_started',
              'outcome':('raised' if error is not None else 'driver_returned') if completed else 'pending',
              'error_category':category,'sql_ordinal':sql_ordinal,
              'duration_ms':round((time.monotonic()-started)*1000) if completed else None})


def _close_observed(connection,observer,session_id,sql_ordinal):
    # Even a failed start-recorder must not prevent release of an owned handle.
    started=time.monotonic();primary=None;driver_error=None
    try:_lifecycle_event(observer,session_id,'close',started,sql_ordinal=sql_ordinal)
    except BaseException as error:primary=error
    try:connection.close()
    except BaseException as error:
        driver_error=error
        if primary is None:primary=error
        else:_secondary(primary,'close_driver',error)
    try:_lifecycle_event(observer,session_id,'close',started,completed=True,error=driver_error,sql_ordinal=sql_ordinal)
    except BaseException as error:
        if primary is None:primary=error
        else:_secondary(primary,'close_observer_completed',error)
    if primary is not None:raise primary


@contextlib.contextmanager
def transaction(connect,observer,operation,*,lifecycle_observer=None):
    # Separate opt-in channel: lifecycle events are NOT SQL dispatches. The
    # caller still owns accounting of implicit connection/Auth/server costs.
    connection=None;session=None;opened=False;primary=None
    session_id=str(uuid.uuid4());started=time.monotonic()
    try:
        _lifecycle_event(lifecycle_observer,session_id,'connect',started)
        try:connection=connect()
        except BaseException as error:
            try:_lifecycle_event(lifecycle_observer,session_id,'connect',started,completed=True,error=error)
            except BaseException as observer_error:_secondary(error,'connect_observer_completed',observer_error)
            raise
        _lifecycle_event(lifecycle_observer,session_id,'connect',started,completed=True)
        session=Session(connection,observer,operation,_call_id=session_id)
        opened=True;session.execute('BEGIN')
        yield session
        session.execute('COMMIT');opened=False
    except BaseException as error:
        primary=error
        if opened and session is not None:
            try:session.execute('ROLLBACK')
            except BaseException as rollback_error:_secondary(primary,'rollback',rollback_error)
        raise
    finally:
        if connection is not None:
            try:_close_observed(connection,lifecycle_observer,session_id,session.ordinal if session else 0)
            except BaseException as error:
                if primary is None:raise
                _secondary(primary,'connection_close',error)
