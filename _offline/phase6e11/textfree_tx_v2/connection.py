"""Same pinned JIT/TLS identity, with no session-wide read-only startup option."""
import ctypes as C
import os
import sys
from session import ROOT
sys.path.insert(0,str(ROOT/'_offline/phase6e11/access_v1'))
import jit
from guard import Stop


def parameters(connect,token,ca):
    value=jit.parameters(connect,token,ca)
    value['options']='-c jit=true -c statement_timeout=5000 -c lock_timeout=1000'
    return value


class Connection(jit.JitReadOnly):
    def __init__(self,connect,token,ca):
        params=parameters(connect,token,ca)
        self.dll_directory=os.add_dll_directory(str(jit.BIN)) if os.name=='nt' else None
        self.lib=C.CDLL(str(jit.BIN/('libpq.dll' if os.name=='nt' else 'libpq.so')))
        specs={
            'PQconnectdbParams':(C.c_void_p,[C.POINTER(C.c_char_p),C.POINTER(C.c_char_p),C.c_int]),
            'PQstatus':(C.c_int,[C.c_void_p]),'PQsslInUse':(C.c_int,[C.c_void_p]),
            'PQfinish':(None,[C.c_void_p]),'PQsendQuery':(C.c_int,[C.c_void_p,C.c_char_p]),
            'PQsetSingleRowMode':(C.c_int,[C.c_void_p]),'PQconsumeInput':(C.c_int,[C.c_void_p]),
            'PQisBusy':(C.c_int,[C.c_void_p]),'PQgetResult':(C.c_void_p,[C.c_void_p]),
            'PQresultStatus':(C.c_int,[C.c_void_p]),'PQntuples':(C.c_int,[C.c_void_p]),
            'PQnfields':(C.c_int,[C.c_void_p]),'PQgetisnull':(C.c_int,[C.c_void_p,C.c_int,C.c_int]),
            'PQgetvalue':(C.c_char_p,[C.c_void_p,C.c_int,C.c_int]),'PQcmdTuples':(C.c_char_p,[C.c_void_p]),
            'PQclear':(None,[C.c_void_p]),'PQresultErrorField':(C.c_char_p,[C.c_void_p,C.c_int])}
        for name,(restype,args) in specs.items():
            fn=getattr(self.lib,name);fn.restype=restype;fn.argtypes=args
        arr=C.c_char_p*(len(params)+1)
        self.conn=self.lib.PQconnectdbParams(arr(*[k.encode() for k in params],None),
            arr(*[v.encode() for v in params.values()],None),0)
        if not self.conn or self.lib.PQstatus(self.conn)!=0 or self.lib.PQsslInUse(self.conn)!=1:
            self.close();raise Stop('jit_verified_connection_failed')
        self.ledger=None;self.queries=0;self.bytes_received=0;self.terminal_count=None
