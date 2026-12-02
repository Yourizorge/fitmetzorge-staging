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
    def __init__(self,connection,observer,operation):
        self.connection=connection;self.observer=observer;self.operation=operation
        self.call_id=str(uuid.uuid4());self.ordinal=0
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

@contextlib.contextmanager
def transaction(connect,observer,operation):
    connection=connect();session=Session(connection,observer,operation);opened=False;primary=None
    try:
        opened=True;session.execute('BEGIN')
        yield session
        session.execute('COMMIT');opened=False
    except BaseException as error:
        primary=error
        if opened:
            try:session.execute('ROLLBACK')
            except BaseException as rollback_error:_secondary(primary,'rollback',rollback_error)
        raise
    finally:
        try:connection.close()
        except BaseException as error:
            if primary is None:raise
            _secondary(primary,'connection_close',error)
