"""Exact owned published-port inspection for a FUTURE disposable local stack.

No Docker/HTTP/SQL call, credential, port publisher or default admission. This
validator proves consistency of supplied inspection metadata only. Auth service
identity, CA/hostname validation and PostgreSQL identity need separate originals.
It never returns a positive verify_route result for bootstrap.context().
"""
from dataclasses import dataclass
import hashlib
import json
import re

PG = 'supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb'
AUTH = 'supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'


class BindingBlocked(RuntimeError):
    pass


def need(condition, code):
    if not condition: raise BindingBlocked(code)


def is_hash(value, length=64):
    return type(value) is str and re.fullmatch('[a-f0-9]{'+str(length)+'}', value) is not None


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()


@dataclass(frozen=True)
class Expected:
    run_id: str
    source_commit: str
    nonce: str
    network_id: str
    pg_id: str
    auth_id: str
    pg_image_id: str
    auth_image_id: str
    pg_host_port: int

    def __post_init__(self):
        need(type(self.run_id) is str and re.fullmatch('[1-9][0-9]{0,19}', self.run_id), 'run_binding')
        need(is_hash(self.source_commit, 40) and is_hash(self.nonce, 32), 'source_binding')
        need(all(is_hash(v) for v in (self.network_id, self.pg_id, self.auth_id)) and
             len({self.network_id, self.pg_id, self.auth_id}) == 3, 'owned_ids')
        need(all(type(v) is str and v.startswith('sha256:') and is_hash(v[7:])
                 for v in (self.pg_image_id, self.auth_image_id)), 'image_ids')
        need(type(self.pg_host_port) is int and 1024 <= self.pg_host_port <= 65535 and
             self.pg_host_port != 59999, 'pg_port')

    @property
    def labels(self):
        return {'fmz.run': self.run_id, 'fmz.source': self.source_commit, 'fmz.nonce': self.nonce}


def inspect_commands(expected):
    """Three selective commands keyed by full owned IDs. No .Config.Env."""
    need(type(expected) is Expected, 'expected')
    labels = '{'+','.join('"'+k+'":{{json (index .Config.Labels "'+k+'")}}' for k in expected.labels)+'}'
    container = ('{"id":{{json .Id}},"image":{{json .Image}},"configured_image":{{json .Config.Image}},'
        '"running":{{json .State.Running}},"paused":{{json .State.Paused}},'
        '"restarting":{{json .State.Restarting}},"restarts":{{json .RestartCount}},'
        '"started":{{json .State.StartedAt}},"labels":'+labels+','
        '"mode":{{json .HostConfig.NetworkMode}},"network_ids":[{{$s := ""}}{{range .NetworkSettings.Networks}}{{$s}}{{json .NetworkID}}{{$s = ","}}{{end}}],'
        '"configured_ports":{{json .HostConfig.PortBindings}},"live_ports":{{json .NetworkSettings.Ports}}}')
    network = ('{"id":{{json .Id}},"internal":{{json .Internal}},"driver":{{json .Driver}},'
        '"scope":{{json .Scope}},"members":[{{$s := ""}}{{range $id, $_ := .Containers}}{{$s}}{{json $id}}{{$s = ","}}{{end}}]}')
    return [('owned_network', ['network', 'inspect', '--format', network, expected.network_id]),
            ('owned_pg', ['inspect', '--format', container, expected.pg_id]),
            ('owned_auth', ['inspect', '--format', container, expected.auth_id])]


def validate(expected, network, pg, auth):
    need(type(expected) is Expected, 'expected')
    need(type(network) is dict and set(network) == {'id', 'internal', 'driver', 'scope', 'members'}, 'network_shape')
    need(network['id'] == expected.network_id and network['internal'] is True and
         network['driver'] == 'bridge' and network['scope'] == 'local' and
         type(network['members']) is list and sorted(network['members']) == sorted([expected.pg_id, expected.auth_id]), 'network_binding')
    for row, identity, image, digest, internal, external in (
            (pg, expected.pg_id, expected.pg_image_id, PG, '5432/tcp', expected.pg_host_port),
            (auth, expected.auth_id, expected.auth_image_id, AUTH, '9999/tcp', 59999)):
        need(type(row) is dict and set(row) == {'id', 'image', 'configured_image', 'running', 'paused',
             'restarting', 'restarts', 'started', 'labels', 'mode', 'network_ids', 'configured_ports', 'live_ports'}, 'container_shape')
        need(row['id'] == identity and row['image'] == image and row['configured_image'] == digest and
             row['labels'] == expected.labels and row['mode'] == expected.network_id and
             row['network_ids'] == [expected.network_id], 'container_binding')
        need(row['running'] is True and row['paused'] is False and row['restarting'] is False and
             type(row['restarts']) is int and row['restarts'] == 0 and type(row['started']) is str and
             re.fullmatch('[0-9TZ:.+-]{1,48}', row['started']), 'container_lifetime')
        ports = {internal: [{'HostIp': '127.0.0.1', 'HostPort': str(external)}]}
        need(row['configured_ports'] == ports and row['live_ports'] == ports, 'loopback_port_binding')
    return {'status': 'INSPECTION_BINDING_ONLY', 'inspection_sha256': fingerprint({
                'expected': expected.__dict__, 'network': network, 'pg': pg, 'auth': auth}),
            'auth_url': 'http://127.0.0.1:59999',
            'pg_host': '127.0.0.1', 'pg_hostaddr': '127.0.0.1', 'pg_port': expected.pg_host_port,
            'required_sslmode': 'verify-full', 'required_ca': True,
            'actual_auth_route_verified': False, 'postgres_tls_verified': False,
            'postgres_identity_verified': False, 'READY': False}
