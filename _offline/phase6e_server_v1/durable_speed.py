"""Speed-ups for the durable LOCAL app only (durable_local.py), measured 2026-12-17:

* store.domain() starts a new Node process per call (~350 ms on Windows; 4 per
  /api/today). DomainWorkers keeps a few domain_worker.cjs processes running and
  speaks one JSON line per request, with the same reply contract.
* Every read opened a new PostgreSQL connection (~120 ms each, 6 per /api/today).
  ConnectionPool hands out reused connections. A connection is only reused when it
  came back idle (no open or failed transaction) and after DISCARD ALL, which
  resets role, settings and session state; anything else is closed.

The core files (store.py, worker.cjs, protocol.py) are unchanged: install()
swaps the module-level domain() of store and registration_store in this process.
"""
import json,queue,subprocess,threading
from psycopg.pq import TransactionStatus
from store import Denied

MAX_REPLY=10000000


class _Worker:
    def __init__(self,node,script):
        self.proc=subprocess.Popen([node,str(script)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,text=True,encoding='utf-8',bufsize=1,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        self.lines=queue.Queue()
        threading.Thread(target=self._read,daemon=True).start()
    def _read(self):
        try:
            for line in self.proc.stdout:self.lines.put(line)
        finally:self.lines.put(None)
    def alive(self):return self.proc.poll() is None
    def call(self,payload,timeout):
        self.proc.stdin.write(payload.replace('\n',' ')+'\n');self.proc.stdin.flush()
        line=self.lines.get(timeout=timeout)
        if line is None:raise OSError('worker_exit')
        return line.rstrip('\n')
    def kill(self):
        try:self.proc.kill()
        except OSError:pass


class DomainWorkers:
    """A small set of persistent domain workers; one request per worker at a time."""
    def __init__(self,node,script,size=2,timeout=10):
        self.node=node;self.script=script;self.timeout=timeout;self.started=0
        self.idle=queue.LifoQueue();self.all=[];self.lock=threading.Lock();self.size=size
        for _ in range(size):self.idle.put(None)  # tokens; a worker starts on first use
    def _start(self):
        w=_Worker(self.node,self.script)
        with self.lock:self.all.append(w);self.started+=1
        return w
    def processes(self):
        with self.lock:return [w.proc for w in self.all]
    def warm(self):
        """Start every worker that has not started yet and let it load its code (one cheap
        call it refuses), so the first member after a (re)start does not wait for Node."""
        tokens=[]
        try:
            for _ in range(self.size):
                try:tokens.append(self.idle.get_nowait())
                except queue.Empty:break   # in use by a request: that one is already warm
            for i,w in enumerate(tokens):
                if w is not None and w.alive():continue
                try:
                    w=self._start();tokens[i]=w;w.call('{"op":"warm"}',self.timeout)
                except (OSError,ValueError,queue.Empty):
                    if w is not None:w.kill()
                    tokens[i]=None
        finally:
            for w in tokens:self.idle.put(w)
    def call(self,payload):
        w=self.idle.get()
        try:
            for attempt in (1,2):
                if w is None or not w.alive():w=self._start()
                try:
                    raw=w.call(payload,self.timeout)
                    if len(raw)>MAX_REPLY:raise OSError('reply_size')
                    return raw
                except (OSError,ValueError,queue.Empty,BrokenPipeError):
                    w.kill();w=None
                    if attempt==2:raise Denied('domain_transport') from None
        finally:self.idle.put(w)
    def close(self):
        with self.lock:workers=list(self.all);self.all=[]
        for w in workers:
            try:w.proc.stdin.close()
            except OSError:pass
            w.kill()
            try:w.proc.wait(timeout=2);w.proc.stdout.close()
            except (OSError,subprocess.TimeoutExpired):pass


def domain_with(workers):
    """Same contract as store.domain(op,**values): value, or Denied(code)."""
    def domain(op,**values):
        raw=workers.call(json.dumps({'op':op,**values}))
        try:value=json.loads(raw)
        except ValueError:raise Denied('domain_transport') from None
        if not value.get('ok'):raise Denied(value.get('code','domain_error'))
        return value['value']
    return domain


class _Pooled:
    """What protocol.transaction() needs from a connection: execute() and close()."""
    __slots__=('_pool','_conn')
    def __init__(self,pool,conn):self._pool=pool;self._conn=conn
    def execute(self,*args,**kwargs):
        if self._conn is None:raise Denied('connection_returned')
        return self._conn.execute(*args,**kwargs)
    @property
    def closed(self):return self._conn is None
    def close(self):
        conn,self._conn=self._conn,None
        if conn is not None:self._pool._release(conn)


class ConnectionPool:
    """Reused connections. `size` caps the idle ones; online `max_open` also caps how many exist at once
    (the Supabase pooler allows only a few per user): a request then waits up to `wait` seconds for a
    free one, else db_busy. An idle connection older than STALE seconds is checked before reuse, because
    a pooler or firewall may have closed it in the meantime."""
    STALE=30
    def __init__(self,connect,size=4,max_open=None,wait=5,clock=None):
        import time
        self._connect=connect;self.size=size;self._idle=[];self._lock=threading.Lock()
        self._slots=threading.BoundedSemaphore(max_open) if max_open else None;self._wait=wait
        self._clock=clock or time.monotonic
    def _take(self):
        if self._slots is not None and not self._slots.acquire(timeout=self._wait):raise Denied('db_busy')
        try:
            conn=None
            while conn is None:
                with self._lock:
                    if not self._idle:break
                    c,since=self._idle.pop()
                if c.closed or getattr(c,'broken',False):continue
                if self._clock()-since>self.STALE:
                    try:c.execute('select 1')
                    except Exception:
                        try:c.close()
                        except Exception:pass
                        continue
                conn=c
            if conn is None:
                conn=self._connect()
                # DISCARD ALL (on release) drops server-side prepared statements that psycopg
                # would still try to use, so pooled connections never auto-prepare.
                conn.prepare_threshold=None
            return conn
        except BaseException:
            if self._slots is not None:self._slots.release()
            raise
    def connect(self):
        return _Pooled(self,self._take())
    def warm(self):
        """Open idle connections ahead of the first request (up to `size`, within `max_open`).
        Best effort: a database that is not reachable yet is simply tried again on first use."""
        held=[]
        try:
            with self._lock:missing=self.size-len(self._idle)
            for _ in range(max(0,missing)):
                if self._slots is not None and not self._slots.acquire(blocking=False):break
                try:conn=self._connect();conn.prepare_threshold=None
                except Exception:
                    if self._slots is not None:self._slots.release()
                    break
                held.append(conn)
        finally:
            for conn in held:self._release(conn)
    def _release(self,conn):
        try:
            reusable=False
            try:
                if not conn.closed and not getattr(conn,'broken',False) and conn.info.transaction_status==TransactionStatus.IDLE:
                    conn.execute('DISCARD ALL');reusable=True
            except Exception:reusable=False
            if reusable:
                with self._lock:
                    if len(self._idle)<self.size:self._idle.append((conn,self._clock()));return
            try:conn.close()
            except Exception:pass
        finally:
            if self._slots is not None:self._slots.release()
    def close_all(self):
        with self._lock:idle,self._idle=self._idle,[]
        for c,_ in idle:
            try:c.close()
            except Exception:pass


class _StoreSession:
    """`with store.connect(autocommit=...) as db` for the extension stores (*_store.py),
    which use only db.execute() and db.transaction(). The pooled connection itself is
    always autocommit; autocommit=False wraps the block in one transaction, committed
    on success and rolled back on an error, exactly like psycopg's own context manager."""
    __slots__=('_pool','_autocommit','_conn','_tx')
    def __init__(self,pool,autocommit):self._pool=pool;self._autocommit=autocommit;self._conn=None;self._tx=None
    def __enter__(self):
        self._conn=self._pool._take()
        if not self._autocommit:
            try:self._tx=self._conn.transaction();self._tx.__enter__()
            except BaseException:self._pool._release(self._conn);self._conn=None;raise
        return self
    def execute(self,*args,**kwargs):return self._conn.execute(*args,**kwargs)
    def transaction(self):return self._conn.transaction()
    def __exit__(self,kind,error,trace):
        conn,self._conn=self._conn,None
        try:
            if self._tx is not None:tx,self._tx=self._tx,None;tx.__exit__(kind,error,trace)
        finally:self._pool._release(conn)
        return False


class StoreConnections(ConnectionPool):
    def connect(self,autocommit=False):return _StoreSession(self,autocommit)


def serve_lines(lines,handlers,write,workers=6):
    """Handle store request lines side by side (the front matches replies by tag and id).
    The stores are stateless; the database keeps them consistent (revisions, transactions)."""
    from concurrent.futures import ThreadPoolExecutor
    def one(line):
        for handle in handlers:
            reply=handle(line)
            if reply:write(reply);return
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for line in lines:pool.submit(one,line)


def warm_up(*things):
    """Warm domain workers and connection pools in a background thread (best effort, never blocks a start)."""
    def run():
        for thing in things:
            if thing is None:continue
            try:thing.warm()
            except Exception:pass
    t=threading.Thread(target=run,name='fmz-warm-up',daemon=True);t.start()
    return t


def install(workers):
    """Route store/registration_store domain() calls in this process through workers."""
    import store,registration_store
    fast=domain_with(workers)
    store.domain=fast;registration_store.domain=fast
    return fast
