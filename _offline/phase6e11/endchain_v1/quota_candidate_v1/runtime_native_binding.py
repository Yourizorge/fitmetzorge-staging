"""Bind actual disposable parameters to the existing native source contract.

No admission, SQL, retry, new driver policy, or serialized private parameters.
Frozen NativeRuntime/RealBackend still perform their own connection checks.
"""
import os
import pathlib
from types import MappingProxyType

import auth_failure as af
from native_runtime import NativeRuntime
from . import runtime_registered_costs as costs

OPTIONS = '-c statement_timeout=5000 -c lock_timeout=1000'
# Exact keyword overrides in the frozen RealBackend.__init__.
BACKEND_OVERRIDES = dict(hostaddr='127.0.0.1', connect_timeout='5', options=OPTIONS)
FIELDS = frozenset(('host', 'hostaddr', 'port', 'dbname', 'user', 'password',
                    'sslmode', 'sslrootcert', 'connect_timeout', 'options', 'target_session_attrs'))
REQUIRED = FIELDS - {'hostaddr', 'target_session_attrs'}


class BindingError(ValueError):
    pass


def require(value, code):
    if not value:
        raise BindingError('native_binding_' + code)


def _environment():
    # Repeat only the existing native_proof/frozen disposable environment rules
    # immediately before dispatch; no ambient service route may appear during proof.
    require(os.environ.get('PGHOSTADDR', '127.0.0.1') == '127.0.0.1'
            and os.environ.get('PGTARGETSESSIONATTRS', 'any') == 'any'
            and not any(os.environ.get(k) for k in ('PGSERVICE', 'PGSERVICEFILE')),
            'environment_changed')


def _parse(dsn):
    from psycopg.conninfo import conninfo_to_dict
    require(type(dsn) is str and bool(dsn), 'dsn_shape')
    try:
        return conninfo_to_dict(dsn)
    except Exception:
        # Parser diagnostics can contain the private input. Never propagate it.
        raise BindingError('native_binding_dsn_parse') from None


def _parameters(parameters):
    from psycopg.conninfo import make_conninfo
    require(type(parameters) is dict and REQUIRED <= parameters.keys()
            and parameters.keys() <= FIELDS, 'parameter_fields')
    require(all(type(value) is str or key in ('port', 'connect_timeout') and type(value) is int
                for key, value in parameters.items()), 'parameter_types')
    try:
        value = _parse(make_conninfo(**parameters))
    except Exception:
        raise BindingError('native_binding_parameter_parse') from None
    value.setdefault('hostaddr', '127.0.0.1')
    value.setdefault('target_session_attrs', 'any')
    require(value['host'] == value['hostaddr'] == '127.0.0.1', 'loopback')
    require(value['dbname'] == value['user'] == 'postgres', 'database_role')
    require(value['sslmode'] == 'verify-full' and value['sslrootcert']
            and pathlib.Path(value['sslrootcert']).is_file(), 'tls')
    require(value['connect_timeout'] == '5' and value['options'] == OPTIONS, 'limits')
    require(value['target_session_attrs'] == 'any', 'target_probe')
    require(value['port'].isascii() and value['port'].isdigit()
            and 1 <= int(value['port']) <= 65535, 'single_port')
    require(bool(value['password']), 'explicit_password')
    return value


def connect_backend(config, expected_parameters):
    """Called INSIDE the original engine.connect precharged action.

    Compare semantic effective conninfo, including frozen keyword overrides.
    Pass one private canonical snapshot to both native_proof and RealBackend.
    A later mutation of the caller's dictionaries cannot redirect this call.
    """
    from psycopg.conninfo import make_conninfo
    require(type(expected_parameters) is dict, 'expected_parameters_type')
    require(type(config) is dict and {'dsn', 'auth_url', 'admin_token'} <= config.keys()
            and config.keys() <= {'dsn', 'auth_url', 'admin_token', 'api_key'}, 'config_fields')
    require(all(type(v) is str or k == 'api_key' and v is None for k, v in config.items()),
            'config_types')
    snapshot = dict(config)
    parsed = expected = actual = None
    try:
        parsed = _parse(snapshot['dsn'])
        # RealBackend rejects these raw routes BEFORE applying its overrides.
        require(parsed.get('host') == '127.0.0.1'
                and parsed.get('hostaddr', '127.0.0.1') == '127.0.0.1'
                and not ({'service', 'servicefile'} & parsed.keys()), 'raw_route')
        expected = _parameters(dict(expected_parameters))
        actual = _parameters({**parsed, **BACKEND_OVERRIDES})
        require(actual == expected, 'effective_parameters_mismatch')
        snapshot['dsn'] = make_conninfo(**actual)
        costs.native_proof(dict(actual))
        _environment()
        return af.RealBackend(snapshot)
    finally:
        snapshot.clear()
        for value in (parsed, expected, actual):
            if value is not None:
                value.clear()


class DisposableRuntime(NativeRuntime):
    """Use frozen disposable(cls, gate) with the exact supplied init parameters.

    Own copy only: no inspection of the frozen base's private attributes and no
    new discovery implementation. Direct raw close stays owned and attempted
    even if a later proof fails; that failure remains the primary exception.
    """
    def __init__(self, parameters, auth_base, *, environment):
        require(type(self) is DisposableRuntime and environment == 'disposable_ci'
                and auth_base == 'http://127.0.0.1:59999', 'disposable_only')
        value = _parameters(dict(parameters))
        super().__init__(value, auth_base, environment=environment)
        self._effective = MappingProxyType(value)
        self._erase = value.clear
        self._terminal = False
        self._connections = {}
        self._close_attempted = set()

    @classmethod
    def staging(cls, *args, **kwargs):
        raise BindingError('native_binding_staging_forbidden')

    def connect(self):
        require(not self._terminal and self.environment == 'disposable_ci', 'runtime_terminal')
        costs.native_proof(dict(self._effective))
        _environment()
        connection = super().connect()
        self._connections[id(connection)] = connection
        return connection

    def close_owned(self, connection):
        require(self._connections.get(id(connection)) is connection, 'foreign_or_repeated_close')
        require(id(connection) not in self._close_attempted, 'close_already_attempted')
        self._close_attempted.add(id(connection))
        primary = None
        try:
            costs.native_proof(dict(self._effective))
        except BaseException as error:
            primary = error
        try:
            connection.close()
            del self._connections[id(connection)]
            self._close_attempted.remove(id(connection))
        except BaseException as error:
            if primary is None:
                primary = error
            else:
                primary.add_note('native_binding_close_secondary:' + type(error).__name__)
        if primary is not None:
            raise primary

    def clear(self):
        # Do not discard an outstanding/failed-close connection or silently retry.
        # close_owned remains available for a not-yet-attempted owned connection.
        self._terminal = True
        self._erase()
        super().clear()
