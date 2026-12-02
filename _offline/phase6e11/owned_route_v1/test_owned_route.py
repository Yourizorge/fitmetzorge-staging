"""Offline: actual HTTP serializer with fake socket, no Docker/process/network."""
import copy
import hashlib
import io
import json
from pathlib import Path
import socket
import unittest
from unittest.mock import patch
import owned_route as route

SECRET='SYNTHETIC_UNEXPORTED_FAILURE'

def fixture():
    expected=route.Expected('a'*64,'sha256:'+'b'*64,'c'*64,'d'*32,'e'*40,'123456',
        'phase6e11-direct-route-proposed-20261202',('a'*64,'1'*64,'2'*64))
    network={'id':expected.network_id,'name':expected.network_name,'internal':True,'driver':'bridge','scope':'local',
      'labels':expected.labels,'subnets':[{'Subnet':'172.18.0.0/16','Gateway':'172.18.0.1'}],
      'member_ids':list(expected.participant_ids),'member':{'name':expected.container_name,'endpoint':'f'*64,'ipv4':'172.18.0.3/16'}}
    container={'id':expected.container_id,'name':'/'+expected.container_name,'image':expected.image_id,
      'labels':expected.labels,'mode':expected.network_name,'running':True,'paused':False,'restarting':False,
      'pid':42,'restarts':0,'started':'2026-12-02T18:16:00.000000000Z','network_count':1,
      'endpoint':{'network':expected.network_id,'endpoint':'f'*64,'ipv4':'172.18.0.3','prefix':16,'gateway':''}}
    return expected,network,container

class Wire:
    def __init__(self):
        body=b'{"version":"2.197.0"}'
        self.response=b'HTTP/1.1 200 OK\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body
        self.peer=('172.18.0.3',9999);self.connects=[];self.sent=[];self.closed=0
        self.connect_error=self.send_error=self.close_error=None
    def settimeout(self,value):assert 0<value<=5
    def connect(self,target):
        self.connects.append(target)
        if self.connect_error:raise self.connect_error
    def getpeername(self):return self.peer
    def sendall(self,raw):
        self.sent.append(raw)
        if self.send_error:raise self.send_error
    def makefile(self,mode,buffering=0):assert mode=='rb' and buffering==0;return io.BytesIO(self.response)
    def close(self):
        self.closed+=1
        if self.close_error:raise self.close_error

class Harness:
    def __init__(self):
        self.expected,self.network,self.container=fixture()
        self.reads=[];self.saved=[];self.reserved=0;self.mutate=None;self.save_error=None;self.clock=0
    def docker(self,phase,args,timeout):
        self.reads.append((phase,args,timeout))
        if self.mutate:self.mutate(self,len(self.reads))
        return json.dumps(self.network if phase=='owned_network' else self.container).encode()
    def reserve(self):self.reserved+=1
    def save(self,record):
        if self.save_error:self.save_error(record)
        self.saved.append(copy.deepcopy(record))
    def run(self):
        return route.health_once(self.expected,self.docker,self.reserve,self.save,deadline=300,clock=lambda:self.clock)

class ValidationTests(unittest.TestCase):
    def test_proposed_costs_and_missing_inventory_fail_closed(self):
        import proposal
        record=proposal.register()
        self.assertEqual(record['docker_work_proposed_cap'],46+4)
        self.assertEqual(record['docker_cli_total_proposed_cap'],50+24)
        self.assertEqual(record['health_http_total_max'],2)
        self.assertEqual(record['hosted_cap'],2349)
        self.assertIsNone(record['total_internal_sql']);self.assertFalse(record['READY'])
        self.assertEqual(proposal.source_http_counts(20),{'preflight_gets':22,'readback_gets':8,'total_explicit_gets':30})
        for value in (None,0,21,True):
            with self.assertRaises(ValueError):proposal.source_http_counts(value)
    def test_exact_owned_bound(self):
        e,n,c=fixture();b=route.bind(e,n,c)
        self.assertEqual(b.address,'172.18.0.3');self.assertEqual(len(b.identity_sha256),64)
    def test_missing_gateway_valid_internal_network(self):
        e,n,c=fixture();self.assertEqual(c['endpoint']['gateway'],'')
        self.assertEqual(route.bind(e,n,c).address,'172.18.0.3')
    def test_foreign_participant_denied_even_with_three_members(self):
        e,n,c=fixture();n['member_ids'][1]='3'*64
        with self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_owned_participants_may_be_absent_not_replaced(self):
        e,n,c=fixture();n['member_ids']=[e.container_id]
        self.assertEqual(route.bind(e,n,c).address,'172.18.0.3')
    def test_malformed_ip_error_is_closed(self):
        e,n,c=fixture();c['endpoint']['ipv4']=SECRET
        with self.assertRaises(route.RouteError) as caught:route.bind(e,n,c)
        self.assertEqual(str(caught.exception),'metadata_invalid')
    def test_wrong_ownership_in_each_side_denied(self):
        for side,key,val in (('n','id','1'*64),('n','name','other'),('c','id','1'*64),
              ('c','image','sha256:'+'1'*64),('c','name','/other')):
            e,n,c=fixture();(n if side=='n' else c)[key]=val
            with self.subTest(side=side,key=key),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_labels_run_and_nonce_not_optional(self):
        for side in ('n','c'):
            for key in ('fmz.measurement','fmz.nonce','fmz.source','fmz.run'):
                e,n,c=fixture();(n if side=='n' else c)['labels'][key]='foreign'
                with self.subTest(side=side,key=key),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_noninternal_bridge_or_host_mode_denied(self):
        for side,key,val in (('n','internal',False),('n','driver','host'),('n','scope','swarm'),
                  ('c','mode','host'),('c','network_count',2)):
            e,n,c=fixture();(n if side=='n' else c)[key]=val
            with self.subTest(key=key),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_stopped_paused_restarted_or_missing_pid_denied(self):
        for key,val in (('running',False),('paused',True),('restarting',True),('pid',0),('restarts',1)):
            e,n,c=fixture();c[key]=val
            with self.subTest(key=key),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_address_never_generic_rfc1918_or_hostname_allowlist(self):
        for value in ('127.0.0.1','169.254.169.254','8.8.8.8','172.19.0.3','172.18.0.0','172.18.255.255',
                      '172.18.0.1','::1','localhost','172.18.0.3:9999',''):
            e,n,c=fixture();c['endpoint']['ipv4']=value
            with self.subTest(value=value),self.assertRaises((route.RouteError,ValueError)):route.bind(e,n,c)
    def test_endpoint_and_member_address_must_match(self):
        for part,key,val in (('member','endpoint','1'*64),('member','ipv4','172.18.0.4/16'),
              ('member','name','other'),('endpoint','network','1'*64),('endpoint','prefix',24)):
            e,n,c=fixture();(n if part=='member' else c)[part][key]=val
            with self.subTest(part=part,key=key),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_public_or_documentation_subnet_denied(self):
        for subnet in ('8.8.0.0/16','192.0.2.0/24','127.0.0.0/16','10.0.0.0/8'):
            e,n,c=fixture();n['subnets'][0]['Subnet']=subnet
            with self.subTest(subnet=subnet),self.assertRaises(route.RouteError):route.bind(e,n,c)
    def test_commands_use_full_ids_select_fields_no_credentials(self):
        e,n,c=fixture();commands=route.inspect_commands(e)
        self.assertEqual(len(commands),2)
        self.assertEqual(commands[0][1][-1],e.network_id);self.assertEqual(commands[1][1][-1],e.container_id)
        raw=json.dumps(commands)
        for token in ('.Config.Env','.State.Error','.Args','docker run','logs'):self.assertNotIn(token,raw)
    def test_retained_health_source_binding(self):
        module=route.load_health();self.assertEqual(module.HOST,'127.0.0.1')
        with patch.object(Path,'read_bytes',return_value=b'wrong'),self.assertRaises(route.RouteError):route.load_health()

class TransportTests(unittest.TestCase):
    def setUp(self):
        self.h=Harness();self.w=Wire();self.socket_calls=[]
        def make(*args):
            self.socket_calls.append(args);self.assertEqual(args,(socket.AF_INET,socket.SOCK_STREAM));return self.w
        for mock in (patch('socket.socket',side_effect=make),
          patch('socket.getaddrinfo',side_effect=AssertionError('DNS_FORBIDDEN')),
          patch('subprocess.Popen',side_effect=AssertionError('PROCESS_FORBIDDEN'))):
            mock.start();self.addCleanup(mock.stop)
    def test_actual_wire_direct_target_no_proxy_or_old_port(self):
        with patch.dict('os.environ',{'HTTP_PROXY':'http://unapproved.invalid','HTTPS_PROXY':SECRET,'ALL_PROXY':SECRET}):result=self.h.run()
        self.assertEqual(self.w.connects,[('172.18.0.3',9999)])
        wire=b''.join(self.w.sent)
        self.assertIn(b'GET /health HTTP/1.1\r\n',wire);self.assertIn(b'Host: 172.18.0.3:9999\r\n',wire)
        self.assertNotIn(b'59999',wire);self.assertNotIn(SECRET.encode(),wire)
        self.assertEqual(len(self.socket_calls),1);self.assertEqual(len(self.h.reads),4);self.assertEqual(self.h.reserved,1)
        self.assertTrue(result['peer_verified']);self.assertFalse(result['READY']);self.assertEqual(result['health']['category'],'health_ok')
    def test_revalidation_of_changed_endpoint_prevents_socket(self):
        def mutate(h,ordinal):
            if ordinal==3:
                h.network['member']['ipv4']='172.18.0.4/16';h.container['endpoint']['ipv4']='172.18.0.4'
        self.h.mutate=mutate
        with self.assertRaises(route.RouteError) as caught:self.h.run()
        self.assertEqual(caught.exception.code,'target_changed')
        self.assertEqual(self.socket_calls,[]);self.assertEqual(self.h.reserved,1)
    def test_pid_or_starttime_change_prevents_socket(self):
        for field,val in (('pid',43),('started','2026-12-02T18:17:00Z')):
            self.h=Harness()
            self.h.mutate=lambda h,i:h.container.update({field:val}) if i==4 else None
            with self.subTest(field=field),self.assertRaises(route.RouteError):self.h.run()
        self.assertEqual(self.socket_calls,[])
    def test_wrong_peer_sends_no_http(self):
        self.w.peer=('172.18.0.4',9999)
        with self.assertRaises(route.RouteError):self.h.run()
        self.assertEqual(self.w.sent,[]);self.assertEqual(self.w.closed,1)
    def test_refusal_no_retry_primary_preserved_over_close(self):
        primary=ConnectionRefusedError(SECRET);self.w.connect_error=primary;self.w.close_error=OSError(SECRET)
        with self.assertRaises(ConnectionRefusedError) as caught:self.h.run()
        self.assertIs(caught.exception,primary);self.assertEqual(len(self.w.connects),1)
        last=self.h.saved[-1]['health'];self.assertEqual(last['category'],'connection_refused');self.assertIsNotNone(last['secondary_close'])
        self.assertNotIn(SECRET,json.dumps(self.h.saved))
    def test_redirect_not_followed(self):
        self.w.response=b'HTTP/1.1 302 Found\r\nLocation: http://unapproved.invalid\r\nContent-Length: 0\r\n\r\n'
        with self.assertRaises(RuntimeError):self.h.run()
        self.assertEqual(len(self.w.connects),1);self.assertEqual(self.h.saved[-1]['health']['http_status'],302)
    def test_checkpoint_failure_before_refresh_prevents_next_command(self):
        def fail(row):
            if row['read_calls']==3:raise OSError(SECRET)
        self.h.save_error=fail
        with self.assertRaises(OSError):self.h.run()
        self.assertEqual(len(self.h.reads),2);self.assertEqual(self.socket_calls,[]);self.assertEqual(self.h.reserved,1)
    def test_postconnect_store_failure_preserves_primary_over_close(self):
        primary=OSError(SECRET)
        def fail(row):
            if row['peer_verified']:raise primary
        self.h.save_error=fail;self.w.close_error=RuntimeError(SECRET)
        with self.assertRaises(OSError) as caught:self.h.run()
        self.assertIs(caught.exception,primary);self.assertEqual(self.w.sent,[]);self.assertEqual(self.w.closed,1)
    def test_deadline_before_dispatch(self):
        self.h.clock=300
        with self.assertRaises(route.RouteError):self.h.run()
        self.assertEqual(self.h.reads,[]);self.assertEqual(self.socket_calls,[])
    def test_absolute_body_deadline_keeps_status_and_primary_over_close(self):
        wire=self.w;h=self.h
        class Slow(io.BytesIO):
            first=True
            def readinto(self,buffer):
                if self.first:
                    self.first=False
                    data=self.read(wire.response.index(b'\r\n\r\n')+4)
                    buffer[:len(data)]=data;return len(data)
                result=super().readinto(buffer)
                h.clock+=6
                return result
        wire.makefile=lambda mode,buffering=0:Slow(wire.response)
        wire.close_error=OSError(SECRET)
        with self.assertRaises(route.RouteError) as caught:h.run()
        self.assertEqual(caught.exception.code,'deadline')
        self.assertEqual(len(wire.connects),1);self.assertEqual(wire.closed,1)
        self.assertEqual(h.saved[-1]['health']['http_status'],200)
        self.assertNotIn(SECRET,json.dumps(h.saved))
    def test_export_fields_are_closed(self):
        record=self.h.run();route.validate_record(record)
        record['raw_response']=SECRET
        with self.assertRaises(route.RouteError):route.validate_record(record)
    def test_malformed_inspect_json_error_is_closed(self):
        self.h.docker=lambda *a,**kw:SECRET.encode()
        with self.assertRaises(route.RouteError) as caught:self.h.run()
        self.assertEqual(str(caught.exception),'metadata_invalid');self.assertEqual(self.socket_calls,[])
    def test_deadline_during_fresh_inspection_no_socket(self):
        self.h.mutate=lambda h,i:setattr(h,'clock',301) if i==4 else None
        with self.assertRaises(route.RouteError):self.h.run()
        self.assertEqual(self.socket_calls,[]);self.assertEqual(self.h.reserved,1)
    def test_reservation_failure_blocks_transport(self):
        self.h.reserve=lambda:(_ for _ in ()).throw(RuntimeError(SECRET))
        with self.assertRaises(RuntimeError):self.h.run()
        self.assertEqual(self.socket_calls,[]);self.assertEqual(len(self.h.reads),2)
    def test_malformed_header_keeps_closed_metadata(self):
        self.w.response=b'not HTTP '+SECRET.encode()+b'\r\n\r\n'
        with self.assertRaises(Exception):self.h.run()
        self.assertNotIn(SECRET,json.dumps(self.h.saved));self.assertEqual(self.w.closed,1)

if __name__=='__main__':unittest.main()

