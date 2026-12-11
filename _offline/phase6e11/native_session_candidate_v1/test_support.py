"""Retained SYNTHETIC-only command/socket doubles, never execution proof.
Derived from immutable measurement_v1/test_measurement.py and
account_probe_v1/test_probe.py on proof7a13d7a; no original receipts copied.
"""
import copy,io,json,os,pathlib,socket
from unittest.mock import patch
import plan
SECRET='SYNTHETIC_PRIVATE_SENTINEL'
class FakeExecutor:
    def __init__(self):self.calls=[];self.containers={};self.networks={};self.fail=None;self.failed=False;self.clock=0
    def command(self,args,*,timeout,env=None,data=None):
        self.calls.append({'args':args,'timeout':timeout,'env':env,'data':data})
        if args[0]=='openssl':
            pathlib.Path(args[args.index('-keyout')+1]).write_text('PRIVATE_KEY_TEST_ONLY')
            pathlib.Path(args[args.index('-out')+1]).write_text('LOCAL_CERT_TEST_ONLY')
            return b''
        assert args[:3]==['docker','--context','default']
        cmd=args[3:];op=cmd[0]
        if self.fail and not self.failed and self.fail(cmd,'before'):
            self.failed=True;raise RuntimeError('PRIVATE_ERROR_SENTINEL')
        out=b''
        if op=='context':out=b'unix:///var/run/docker.sock\n'
        elif op=='pull':out=cmd[-1].encode()
        elif op=='image':out=plan.encode({'RepoDigests':[cmd[-1]],'Id':plan.PG_ID if cmd[-1]==plan.PG else 'sha256:'+'1'*64,'Size':100})
        elif op=='ps':
            name=cmd[cmd.index('--filter')+1][7:-1]
            out='\n'.join(c['Id'] for c in self.containers.values() if c['Name']=='/'+name).encode()
        elif op=='network':
            sub=cmd[1]
            if sub=='ls':out='\n'.join(self.networks).encode()
            elif sub=='create':
                labels={cmd[i+1].split('=',1)[0]:cmd[i+1].split('=',1)[1] for i,v in enumerate(cmd) if v=='--label'}
                ident='2'*64;self.networks[ident]={'Id':ident,'Name':cmd[-1],'Internal':True,'Labels':labels,'Containers':{},
                    'IPAM':{'Config':[{'Subnet':'172.22.0.0/16'}]}};out=ident.encode()
            elif sub=='inspect':
                value=copy.deepcopy(next(v for v in self.networks.values() if v['Name']==cmd[-1] or v['Id']==cmd[-1]))
                value['Containers']={k:{} for k in self.containers};out=plan.encode([value])
            elif sub=='rm':self.networks.pop(cmd[-1]);out=cmd[-1].encode()
        elif op=='create':
            name=cmd[cmd.index('--name')+1];ident=plan.sha(name.encode())
            labels={cmd[i+1].split('=',1)[0]:cmd[i+1].split('=',1)[1] for i,v in enumerate(cmd) if v=='--label'}
            self.containers[ident]={'Id':ident,'Name':'/'+name,'Image':plan.PG_ID if name.startswith('fmz-pg-') else 'sha256:'+'1'*64,
                'Config':{'Labels':labels},'HostConfig':{'RestartPolicy':{'Name':'no'}},'Mounts':[],
                'State':{'Running':False,'Pid':0}}
            out=ident.encode()
        elif op=='inspect':out=plan.encode(next(v for v in self.containers.values() if v['Id']==cmd[-1] or v['Name']=='/'+cmd[-1]))
        elif op=='start':self.containers[cmd[-1]]['State']={'Running':True,'Pid':42};out=cmd[-1].encode()
        elif op=='wait':self.containers[cmd[-1]]['State']={'Running':False,'Pid':0};out=b'0\n'
        elif op=='stop':self.containers[cmd[-1]]['State']={'Running':False,'Pid':0};out=cmd[-1].encode()
        elif op=='rm':self.containers.pop(cmd[-1]);out=cmd[-1].encode()
        elif op=='exec':
            if 'pg_isready' in cmd:out=b''
            elif 'psql' in cmd:
                if b'CREATE EXTENSION' in data:out=b''
                elif b"'users'" in data:out=plan.encode({'users':0,'sessions':0})
                else:
                    active=any(c['Name'].startswith('/fmz-auth-') and c['State']['Running'] for c in self.containers.values())
                    out=plan.encode({'version':170006,'calls':len(self.calls),'auth_calls':10,'dealloc':0,
                        'temp_blks_read':0,'temp_blks_written':0,'stats_reset':'2026-12-02 12:00:00+00',
                        'lsn':'0/1234','wal_bytes':'100','auth_backends':int(active),'tls_backends':int(active)})
            else:out=plan.encode({'status':'ready','polls':1})
        else:raise AssertionError(op)
        if self.fail and not self.failed and self.fail(cmd,'after'):
            self.failed=True;raise RuntimeError('PRIVATE_LOST_REPLY')
        return out
class Fake(FakeExecutor):
    def __init__(self):
        super().__init__();self.reads=0;self.mutate=None;self.ready_failures=0
    def command(self,args,*,timeout,env=None,data=None):
        cmd=args[3:] if args[0]=='docker' else []
        if 'pg_isready' in cmd and self.ready_failures:
            self.ready_failures-=1;self.calls.append(dict(args=args,timeout=timeout,env=env,data=data))
            raise RuntimeError(SECRET)
        if not (cmd and '--format' in cmd and ('"member_ids"' in cmd[cmd.index('--format')+1]
            or '"network_count"' in cmd[cmd.index('--format')+1])):
            out=super().command(args,timeout=timeout,env=env,data=data)
            if cmd and cmd[:2]==['network','inspect']:
                v=json.loads(out);v[0]['IPAM']['Config'][0]['Gateway']='172.22.0.1';out=plan.encode(v)
            if cmd and cmd[0]=='inspect' and b'fmz-pg-' in out:
                v=json.loads(out);v['NetworkSettings']={'Ports':{'5432/tcp':[{'HostIp':'127.0.0.1','HostPort':'65432'}]}};out=plan.encode(v)
            return out
        self.calls.append(dict(args=args,timeout=timeout,env=env,data=data));self.reads+=1
        network=next(iter(self.networks.values()))
        auth=next(c for c in self.containers.values() if c['Name'].startswith('/fmz-auth-'))
        endpoint=plan.sha((auth['Id']+network['Id']).encode())
        if cmd[0]=='network':
            value={'id':network['Id'],'name':network['Name'],'internal':network['Internal'],'driver':'bridge','scope':'local',
                'labels':copy.deepcopy(network['Labels']),'subnets':[{'Subnet':'172.22.0.0/16','Gateway':'172.22.0.1'}],
                'member_ids':list(self.containers),'member':{'name':auth['Name'][1:],'endpoint':endpoint,'ipv4':'172.22.0.4/16'}}
        else:
            value={'id':auth['Id'],'name':auth['Name'],'image':auth['Image'],'labels':copy.deepcopy(auth['Config']['Labels']),
                'mode':network['Name'],'running':auth['State']['Running'],'paused':False,'restarting':False,
                'pid':auth['State']['Pid'],'restarts':0,'started':'2026-12-03T12:00:00Z','network_count':1,
                'endpoint':{'network':network['Id'],'endpoint':endpoint,'ipv4':'172.22.0.4','prefix':16,'gateway':''}}
        if self.mutate:self.mutate(value,self.reads)
        return plan.encode(value)

class Wire:
    def __init__(self,body,status=200):
        self.response=b'HTTP/1.1 '+str(status).encode()+b' Test\r\nContent-Length: '+str(len(body)).encode()+b'\r\nConnection: close\r\n\r\n'+body
        self.peer=('172.22.0.4',9999);self.sent=[];self.connects=[];self.closes=0
        self.failure=self.close_failure=None
    def settimeout(self,value):assert 0<value<=5
    def connect(self,target):
        self.connects.append(target)
        if self.failure:raise self.failure
    def getpeername(self):return self.peer
    def sendall(self,data):self.sent.append(data)
    def makefile(self,mode,buffering=0):return io.BytesIO(self.response)
    def close(self):
        self.closes+=1
        if self.close_failure:raise self.close_failure
