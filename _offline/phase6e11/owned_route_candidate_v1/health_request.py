"""One fixed plaintext loopback health request; no retry/account/raw export."""
import http.client
import json
import socket
import ssl

HOST, PORT, TIMEOUT, BODY_LIMIT = '127.0.0.1', 59999, 5, 65536
CATEGORIES = frozenset(('not_started', 'in_progress', 'health_ok',
    'connection_refused', 'address_resolution_error', 'timeout',
    'connection_interrupted', 'http_status_error', 'unreadable_response',
    'response_too_large', 'health_version_mismatch', 'metadata_store_error',
    'unknown_client_error'))
STAGES = frozenset(('not_started', 'construct_entered', 'request_entered',
    'request_returned', 'response_entered', 'headers_received', 'body_entered',
    'body_received', 'decode_entered', 'version_checked'))

class HealthError(RuntimeError):
    def __init__(self, code):
        if code not in CATEGORIES:
            code = 'unknown_client_error'
        self.code = code
        super().__init__(code)

def fresh_record():
    return {'category':'not_started', 'last_observed_stage':'not_started',
        'request_entered':False, 'request_returned':False, 'headers_received':False,
        'http_status':None, 'body_bytes':None, 'close_attempted':False,
        'close_confirmed':False, 'secondary_close':None, 'secondary_store':None}

def classify(error):
    # Never stringify exceptions or export arbitrary class names/attributes.
    if type(error) is HealthError:
        return error.code
    if isinstance(error, ssl.SSLError):
        return 'unknown_client_error'  # Plain HTTP: do not invent a TLS diagnosis.
    if isinstance(error, ConnectionRefusedError):
        return 'connection_refused'
    if isinstance(error, socket.gaierror):
        return 'address_resolution_error'
    if isinstance(error, TimeoutError):
        return 'timeout'
    if isinstance(error, (http.client.RemoteDisconnected, ConnectionError)):
        return 'connection_interrupted'
    if isinstance(error, (http.client.IncompleteRead, http.client.BadStatusLine,
                          http.client.LineTooLong, json.JSONDecodeError, UnicodeError)):
        return 'unreadable_response'
    return 'unknown_client_error'

def validate_record(value):
    if type(value) is not dict or set(value) != set(fresh_record()):
        raise ValueError('health_fields')
    if value['category'] not in CATEGORIES or value['last_observed_stage'] not in STAGES:
        raise ValueError('health_literals')
    for key in ('request_entered', 'request_returned', 'headers_received',
                'close_attempted', 'close_confirmed'):
        if type(value[key]) is not bool:
            raise ValueError('health_boolean')
    status = value['http_status']
    if status is not None and (type(status) is not int or not 100 <= status <= 599):
        raise ValueError('health_status')
    size = value['body_bytes']
    if size is not None and (type(size) is not int or not 0 <= size <= BODY_LIMIT + 1):
        raise ValueError('health_size')
    for key in ('secondary_close', 'secondary_store'):
        if value[key] is not None and value[key] not in CATEGORIES:
            raise ValueError('health_secondary')

def request_health(record, checkpoint, *, connection_factory=None):
    """Preserve the actual primary exception object across close/store failures.

    Stages mark Python operations entered/returned, NOT network delivery facts.
    Checkpoint receives no response body, headers, message, token or environment.
    Its caller owns durable storage; failed storage never becomes success.
    """
    validate_record(record)
    if record != fresh_record():
        raise ValueError('health_request_already_used')
    factory = http.client.HTTPConnection if connection_factory is None else connection_factory
    conn = None
    primary = traceback = None
    storing = False
    version = None

    def persist():
        nonlocal storing
        storing = True
        validate_record(record)
        checkpoint()
        storing = False

    try:
        record['category'] = 'in_progress'
        persist()  # Failure here prevents construction and dispatch.
        record['last_observed_stage'] = 'construct_entered'
        conn = factory(HOST, PORT, timeout=TIMEOUT)
        persist()  # Durable scheduled request, not an assertion of delivery.
        record.update(last_observed_stage='request_entered', request_entered=True)
        conn.request('GET', '/health', body=None, headers={'Content-Type':'application/json'})
        record.update(last_observed_stage='request_returned', request_returned=True)
        persist()
        record['last_observed_stage'] = 'response_entered'
        response = conn.getresponse()
        status = response.status
        if type(status) is not int or not 100 <= status <= 599:
            raise HealthError('unreadable_response')
        record.update(last_observed_stage='headers_received', headers_received=True, http_status=status)
        persist()  # Retain known status even if reading the body fails later.
        if not 200 <= status < 300:
            raise HealthError('http_status_error')  # No error body or redirect read.
        record['last_observed_stage'] = 'body_entered'
        raw = response.read(BODY_LIMIT + 1)
        if type(raw) is not bytes:
            raise HealthError('unreadable_response')
        record.update(last_observed_stage='body_received', body_bytes=min(len(raw), BODY_LIMIT + 1))
        if len(raw) > BODY_LIMIT:
            raise HealthError('response_too_large')
        record['last_observed_stage'] = 'decode_entered'
        value = json.loads(raw)
        if type(value) is not dict or type(value.get('version')) is not str:
            raise HealthError('unreadable_response')
        if value['version'] not in ('2.197.0', 'v2.197.0'):
            raise HealthError('health_version_mismatch')
        version = value['version']
        record.update(last_observed_stage='version_checked', category='health_ok')
    except BaseException as error:
        primary, traceback = error, error.__traceback__
        record['category'] = 'metadata_store_error' if storing else classify(error)
    finally:
        if conn is not None:
            record['close_attempted'] = True
            try:
                conn.close()
                record['close_confirmed'] = True
            except BaseException as error:
                if primary is None:
                    primary, traceback = error, error.__traceback__
                    record['category'] = classify(error)
                else:
                    record['secondary_close'] = classify(error)
        try:
            validate_record(record)
            checkpoint()
        except BaseException as error:
            if primary is None:
                primary, traceback = error, error.__traceback__
                record['category'] = 'metadata_store_error'
            else:
                record['secondary_store'] = 'metadata_store_error'
    if primary is not None:
        raise primary.with_traceback(traceback)
    return {'version':version}
