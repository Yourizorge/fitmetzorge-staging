"""Four fixed accountflow actions; exact owned target, no retries or arbitrary URL.

Responses/credentials exist only in process memory. Metadata never contains them.
Caller reserves before entry and supplies the existing charged Docker dispatcher.
"""
import copy
import http.client
import json
import re
import socket
import time
import uuid
import owned_route as route

ACTIONS=('health','create','login','user','logout','delete')
CODES=frozenset(('not_started','in_progress','response_ok','input_invalid','target_invalid',
    'connection_refused','timeout','connection_interrupted','http_status_error',
    'unreadable_response','response_too_large','metadata_store_error','unknown_client_error'))
STAGES=frozenset(('not_started','ownership','connect_entered','peer_checked','request_entered',
    'request_returned','response_entered','headers_received','body_received','decoded'))
class RequestError(RuntimeError):
    def __init__(self,code):
        self.code=code if code in CODES else 'unknown_client_error'
        super().__init__(self.code)
def need(condition,code):
    if not condition:raise RequestError(code)
def classify(error):
    if type(error) is RequestError:return error.code
    if type(error) is route.RouteError:return 'target_invalid'
    if isinstance(error,ConnectionRefusedError):return 'connection_refused'
    if isinstance(error,TimeoutError):return 'timeout'
    if isinstance(error,(http.client.RemoteDisconnected,ConnectionError)):return 'connection_interrupted'
    if isinstance(error,(http.client.HTTPException,ValueError,UnicodeError)):return 'unreadable_response'
    return 'unknown_client_error'
def uuid_value(value):
    try:return type(value) is str and str(uuid.UUID(value))==value
    except (ValueError,TypeError,AttributeError):return False
def target(action,actor=None):
    need(action in ACTIONS,'input_invalid')
    if action=='delete':
        need(uuid_value(actor),'input_invalid');return 'DELETE','/admin/users/'+actor
    return {'health':('GET','/health'),'create':('POST','/admin/users'),
            'login':('POST','/token?grant_type=password'), 'user':('GET','/user'),
            'logout':('POST','/logout?scope=global')}[action]
def fresh(action):
    need(action in ACTIONS,'input_invalid')
    return dict(action=action,category='not_started',last_observed_stage='not_started',
        read_calls=0,binding_sha256=None,peer_verified=False,request_entered=False,
        request_returned=False,headers_received=False,http_status=None,body_bytes=None,
        close_attempted=False,close_confirmed=False,secondary_close=None,
        secondary_response_close=None,secondary_store=None)
def validate(value):
    need(type(value) is dict and value.get('action') in ACTIONS,'input_invalid')
    need(set(value)==set(fresh(value['action'])),'input_invalid')
    need(value['category'] in CODES and value['last_observed_stage'] in STAGES,'input_invalid')
    for key in ('peer_verified','request_entered','request_returned','headers_received','close_attempted','close_confirmed'):
        need(type(value[key]) is bool,'input_invalid')
    need(type(value['read_calls']) is int and 0<=value['read_calls']<=2,'input_invalid')
    for key in ('secondary_close','secondary_response_close','secondary_store'):
        need(value[key] is None or value[key] in CODES,'input_invalid')
    need(value['binding_sha256'] is None or type(value['binding_sha256']) is str and
         re.fullmatch('[a-f0-9]{64}',value['binding_sha256']),'input_invalid')
    for key,low,high in (('http_status',100,599),('body_bytes',0,65537)):
        need(value[key] is None or type(value[key]) is int and low<=value[key]<=high,'input_invalid')
    need(not value['request_returned'] or value['peer_verified'] and value['request_entered'],'input_invalid')
def unique(pairs):
    result={}
    for k,v in pairs:
        need(k not in result,'unreadable_response');result[k]=v
    return result

def request(expected,action,docker,record,checkpoint,*,deadline,payload=None,token=None,
            actor=None,expected_email=None,clock=time.monotonic):
    validate(record);need(record==fresh(action),'input_invalid')
    method,path=target(action,actor)
    need(type(expected) is route.Expected,'input_invalid')
    if action in ('create','login'):
        keys={'email','password'}|({'email_confirm'} if action=='create' else set())
        need(type(payload) is dict and set(payload)==keys,'input_invalid')
        need(type(expected_email) is str and re.fullmatch(r'fmz-[a-f0-9]{32}@example[.]invalid',expected_email) and payload['email']==expected_email and
             type(payload['password']) is str and re.fullmatch('[a-f0-9]{48}',payload['password']),'input_invalid')
        if action=='create':need(payload['email_confirm'] is True,'input_invalid')
    elif action=='logout':need(payload=={} and type(payload) is dict,'input_invalid')
    else:need(payload is None,'input_invalid')
    if action in ('create','delete','user','logout'):
        need(type(token) is str and len(token)<=2048 and re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',token),'input_invalid')
    else:need(token is None,'input_invalid')
    conn=response=primary=traceback=None;storing=False;value=None
    def persist():
        nonlocal storing
        storing=True;validate(record);checkpoint();storing=False
    def remaining():
        left=deadline-clock();need(left>0,'timeout');return min(left,5)
    try:
        record.update(category='in_progress',last_observed_stage='ownership');persist()
        values=[]
        for phase,args in route.inspect_commands(expected):
            record['read_calls']+=1;persist()
            raw=docker(phase,args,timeout=min(3,remaining()))
            need(type(raw) is bytes and len(raw)<=16384,'target_invalid')
            values.append(json.loads(raw,object_pairs_hook=unique))
        bound=route.bind(expected,*values)
        record['binding_sha256']=bound.identity_sha256;persist()
        class Direct(http.client.HTTPConnection):
            def __init__(self):
                super().__init__(bound.address,9999,timeout=remaining());self.used=False
            def set_tunnel(self,*args,**kw):raise RequestError('target_invalid')
            def connect(self):
                need(not self.used and self.host==bound.address and self.port==9999,'target_invalid');self.used=True
                record['last_observed_stage']='connect_entered';persist()
                self.sock=route.DeadlineSocket(socket.socket(socket.AF_INET,socket.SOCK_STREAM),
                    min(deadline,clock()+5),clock)
                self.sock.connect((bound.address,9999))
                need(self.sock.getpeername()==(bound.address,9999),'target_invalid')
                record.update(peer_verified=True,last_observed_stage='peer_checked');persist()
        conn=Direct()
        # Connect explicitly: failed ownership/peer never sends a bearer/body.
        conn.connect()
        headers={'Content-Type':'application/json','Connection':'close'}
        if token is not None:headers['Authorization']='Bearer '+token
        body=None if payload is None else json.dumps(payload,separators=(',',':'),allow_nan=False).encode()
        record.update(last_observed_stage='request_entered',request_entered=True);persist()
        conn.request(method,path,body=body,headers=headers)
        record.update(last_observed_stage='request_returned',request_returned=True);persist()
        record['last_observed_stage']='response_entered'
        response=conn.getresponse()
        need(type(response.status) is int and 100<=response.status<=599,'unreadable_response')
        record.update(last_observed_stage='headers_received',headers_received=True,http_status=response.status);persist()
        need(200<=response.status<300,'http_status_error')  # no redirect/error body
        raw=response.read(65537)
        need(type(raw) is bytes,'unreadable_response')
        record.update(last_observed_stage='body_received',body_bytes=min(len(raw),65537));persist()
        need(len(raw)<=65536,'response_too_large')
        value=json.loads(raw,object_pairs_hook=unique) if raw else {}
        need(type(value) is dict,'unreadable_response')
        record.update(last_observed_stage='decoded',category='response_ok')
    except BaseException as error:
        primary,traceback=error,error.__traceback__
        record['category']='metadata_store_error' if storing else classify(error)
    finally:
        for obj,key in ((response,'secondary_response_close'),(conn,'secondary_close')):
            if obj is None:continue
            if obj is conn:record['close_attempted']=True
            try:
                obj.close()
                if obj is conn:record['close_confirmed']=True
            except BaseException as error:
                if primary is None:
                    primary,traceback=error,error.__traceback__;record['category']=classify(error)
                else:record[key]=classify(error)
        try:validate(record);checkpoint()
        except BaseException as error:
            if primary is None:
                primary,traceback=error,error.__traceback__;record['category']='metadata_store_error'
            else:record['secondary_store']='metadata_store_error'
    if primary is not None:raise primary.with_traceback(traceback)
    return value
