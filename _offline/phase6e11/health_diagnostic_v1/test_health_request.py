"""Pure tests call the actual request code; no server or socket is opened."""
import copy
import http.client
import io
import json
import os
import socket
import ssl
import unittest
from unittest.mock import patch
import health_request as h

SECRET = 'PRIVATE_SENTINEL_TOKEN_password_postgres://never-export'

class Transport:
    def __init__(self, *, failure=None, at='request', status=200,
                 body=b'{"version":"v2.197.0"}', close_error=None):
        self.failure,self.at,self.status,self.body,self.close_error = failure,at,status,body,close_error
        self.requests=[];self.reads=0;self.closes=0;self.constructions=[]
    def factory(self,host,port,timeout):
        self.constructions.append((host,port,timeout))
        if self.at=='construct' and self.failure is not None:raise self.failure
        return self
    def request(self,method,route,body=None,headers=None):
        self.requests.append((method,route,body,headers))
        if self.at=='request' and self.failure is not None:raise self.failure
    def getresponse(self):
        if self.at=='response' and self.failure is not None:raise self.failure
        return self
    def read(self,limit):
        self.reads+=1
        assert limit==65537
        if self.at=='body' and self.failure is not None:raise self.failure
        return self.body
    def close(self):
        self.closes+=1
        if self.close_error is not None:raise self.close_error

class HealthTests(unittest.TestCase):
    def setUp(self):
        self.record=h.fresh_record();self.saved=[]
        no_net=patch('socket.socket',side_effect=AssertionError('real_socket_forbidden'))
        no_net.start();self.addCleanup(no_net.stop)
    def checkpoint(self):self.saved.append(copy.deepcopy(self.record))
    def run_request(self,transport,checkpoint=None):
        return h.request_health(self.record,self.checkpoint if checkpoint is None else checkpoint,
                                connection_factory=transport.factory)
    def assert_private(self):
        encoded=json.dumps([self.record,self.saved])
        self.assertNotIn(SECRET,encoded)
        self.assertNotIn('Authorization',encoded)
        self.assertNotIn('access_token',encoded)
        h.validate_record(self.record)
    def test_success_fixed_route_headers_and_no_account_or_retry(self):
        t=Transport(body=b'{"version":"v2.197.0","access_token":"PRIVATE_SENTINEL_TOKEN"}')
        self.assertEqual(self.run_request(t),{'version':'v2.197.0'})
        self.assertEqual(t.constructions,[('127.0.0.1',59999,5)])
        self.assertEqual(t.requests,[('GET','/health',None,{'Content-Type':'application/json'})])
        self.assertEqual(t.closes,1);self.assertEqual(self.record['category'],'health_ok')
        self.assert_private()
        with self.assertRaises(ValueError):self.run_request(t)
        self.assertEqual(len(t.requests),1)
    def test_http_status_and_redirect_never_read_body_or_follow(self):
        for status in (301,401,503):
            with self.subTest(status=status):
                self.record=h.fresh_record();t=Transport(status=status,body=SECRET.encode())
                with self.assertRaises(h.HealthError):self.run_request(t)
                self.assertEqual(self.record['http_status'],status)
                self.assertEqual(self.record['category'],'http_status_error')
                self.assertEqual(t.reads,0);self.assertEqual(len(t.requests),1)
                self.assert_private()
    def test_transport_categories_and_original_identity(self):
        cases=[(ConnectionRefusedError(SECRET),'connection_refused'),
               (socket.gaierror(-2,SECRET),'address_resolution_error'),
               (TimeoutError(SECRET),'timeout'),
               (http.client.RemoteDisconnected(SECRET),'connection_interrupted'),
               (ConnectionResetError(SECRET),'connection_interrupted'),
               (RuntimeError(SECRET),'unknown_client_error'),
               (ssl.SSLError(SECRET),'unknown_client_error')]
        for error,category in cases:
            with self.subTest(category=category):
                self.record=h.fresh_record();t=Transport(failure=error)
                with self.assertRaises(type(error)) as caught:self.run_request(t)
                self.assertIs(caught.exception,error)
                self.assertEqual(self.record['category'],category)
                self.assertTrue(self.record['request_entered'])
                self.assertFalse(self.record['request_returned'])
                self.assertEqual(len(t.requests),1);self.assertEqual(t.closes,1)
                self.assert_private()
    def test_unexpected_error_never_stringified(self):
        class Strange(BaseException):
            def __str__(self):raise AssertionError('must_not_stringify')
        original=Strange()
        with self.assertRaises(Strange) as caught:self.run_request(Transport(failure=original))
        self.assertIs(caught.exception,original)
        self.assertEqual(self.record['category'],'unknown_client_error')
        self.assert_private()
    def test_constructor_failure_is_bounded_and_no_close_or_request(self):
        t=Transport(failure=OSError(SECRET),at='construct')
        with self.assertRaises(OSError):self.run_request(t)
        self.assertEqual(t.requests,[]);self.assertEqual(t.closes,0)
        self.assertFalse(self.record['request_entered'])
    def test_headers_survive_body_error_and_close_error(self):
        original=http.client.IncompleteRead(SECRET.encode(),100)
        t=Transport(failure=original,at='body',close_error=OSError(SECRET))
        with self.assertRaises(http.client.IncompleteRead) as caught:self.run_request(t)
        self.assertIs(caught.exception,original)
        self.assertEqual(self.record['http_status'],200)
        self.assertEqual(self.record['last_observed_stage'],'body_entered')
        self.assertEqual(self.record['secondary_close'],'unknown_client_error')
        self.assertTrue(any(r['headers_received'] for r in self.saved))
        self.assert_private()
    def test_response_error_close_error_and_failed_export_keep_primary(self):
        original=http.client.BadStatusLine(SECRET)
        t=Transport(failure=original,at='response',close_error=OSError(SECRET))
        def persist():
            if self.record['close_attempted']:raise RuntimeError(SECRET)
            self.checkpoint()
        with self.assertRaises(http.client.BadStatusLine) as caught:self.run_request(t,persist)
        self.assertIs(caught.exception,original)
        self.assertEqual(self.record['secondary_store'],'metadata_store_error')
        self.assertEqual(self.record['category'],'unreadable_response')
        self.assert_private()
    def test_checkpoint_error_then_close_error_keeps_primary(self):
        original=OSError(SECRET);t=Transport(close_error=RuntimeError(SECRET))
        def persist():
            if len(t.constructions):raise original
            self.checkpoint()
        with self.assertRaises(OSError) as caught:self.run_request(t,persist)
        self.assertIs(caught.exception,original)
        self.assertEqual(self.record['category'],'metadata_store_error')
        self.assertEqual(t.requests,[]);self.assertEqual(t.closes,1)
        self.assertEqual(self.record['secondary_close'],'unknown_client_error')
        self.assert_private()
    def test_preconstruction_checkpoint_blocks_all_transport(self):
        t=Transport()
        def persist():raise OSError(SECRET)
        with self.assertRaises(OSError):self.run_request(t,persist)
        self.assertEqual(t.constructions,[]);self.assertEqual(t.requests,[])
        self.assertEqual(self.record['category'],'metadata_store_error')
    def test_final_store_failure_cannot_return_health_success(self):
        t=Transport();original=OSError(SECRET)
        def persist():
            if self.record['close_confirmed']:raise original
            self.checkpoint()
        with self.assertRaises(OSError) as caught:self.run_request(t,persist)
        self.assertIs(caught.exception,original)
        self.assertEqual(self.record['category'],'metadata_store_error')
    def test_close_only_failure_cannot_return_success(self):
        original=OSError(SECRET)
        with self.assertRaises(OSError) as caught:self.run_request(Transport(close_error=original))
        self.assertIs(caught.exception,original)
        self.assertFalse(self.record['close_confirmed']);self.assert_private()
    def test_unreadable_or_wrong_version_or_oversize_response(self):
        for body,category in [(b'not-json','unreadable_response'),(b'\xff','unreadable_response'),
            (b'[]','unreadable_response'),(b'{}','unreadable_response'),
            (b'{"version":"not-secret-but-wrong"}','health_version_mismatch'),
            (b'x'*65537,'response_too_large')]:
            with self.subTest(category=category):
                self.record=h.fresh_record()
                with self.assertRaises((ValueError,h.HealthError)):self.run_request(Transport(body=body))
                self.assertEqual(self.record['category'],category);self.assert_private()
    def test_closed_schema_rejects_arbitrary_metadata(self):
        for key,value in [('extra',SECRET),('category',SECRET),('http_status',True),('body_bytes',65538)]:
            with self.subTest(key=key):
                record=h.fresh_record();record[key]=value
                with self.assertRaises(ValueError):h.validate_record(record)
    def test_real_stdlib_wire_builder_ignores_proxy_env(self):
        class WireSocket:
            def __init__(self):self.sent=[];self.closed=0
            def sendall(self,data):self.sent.append(data)
            def setsockopt(self,*args):pass
            def makefile(self,*args):
                body=b'{"version":"v2.197.0"}'
                return io.BytesIO(b'HTTP/1.1 200 OK\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body)
            def close(self):self.closed+=1
        wire=WireSocket();addresses=[]
        def connect(address,timeout,source_address):
            addresses.append((address,timeout,source_address));return wire
        with patch.dict(os.environ,{'HTTP_PROXY':SECRET,'HTTPS_PROXY':SECRET,'ALL_PROXY':SECRET}), \
             patch('socket.create_connection',side_effect=connect):
            h.request_health(self.record,self.checkpoint)
        self.assertEqual(addresses,[(('127.0.0.1',59999),5,None)])
        raw=b''.join(wire.sent)
        self.assertIn(b'GET /health HTTP/1.1\r\n',raw)
        self.assertIn(b'Host: 127.0.0.1:59999\r\n',raw)
        self.assertNotIn(SECRET.encode(),raw);self.assertNotIn(b'Authorization:',raw)
        self.assertEqual(self.record['category'],'health_ok')

if __name__=='__main__':unittest.main()
