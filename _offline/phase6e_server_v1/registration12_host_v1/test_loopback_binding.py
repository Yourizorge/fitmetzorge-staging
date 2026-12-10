import copy
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from loopback_binding import Expected, PG, AUTH, BindingBlocked, validate, inspect_commands


class Tests(unittest.TestCase):
    def fixture(self):
        e = Expected('123', 'a'*40, 'b'*32, 'c'*64, 'd'*64, 'e'*64,
                     'sha256:'+'1'*64, 'sha256:'+'2'*64, 55432)
        network = {'id': e.network_id, 'internal': True, 'driver': 'bridge', 'scope': 'local', 'members': [e.pg_id, e.auth_id]}
        def row(identity, image, digest, port, mapped):
            return {'id': identity, 'image': image, 'configured_image': digest, 'running': True, 'paused': False,
                    'restarting': False, 'restarts': 0, 'started': '2026-12-10T12:00:00Z', 'labels': e.labels,
                    'mode': e.network_id, 'network_ids': [e.network_id],
                    'configured_ports': {port: [{'HostIp': '127.0.0.1', 'HostPort': str(mapped)}]},
                    'live_ports': {port: [{'HostIp': '127.0.0.1', 'HostPort': str(mapped)}]}}
        return e, network, row(e.pg_id, e.pg_image_id, PG, '5432/tcp', 55432), row(e.auth_id, e.auth_image_id, AUTH, '9999/tcp', 59999)

    def test_exact_metadata_only_does_not_authorize_context_export(self):
        value = validate(*self.fixture())
        self.assertEqual(value['status'], 'INSPECTION_BINDING_ONLY')
        self.assertEqual(value['required_sslmode'], 'verify-full')
        self.assertTrue(value['required_ca'])
        self.assertFalse(any(value[k] for k in ('READY', 'actual_auth_route_verified', 'postgres_tls_verified', 'postgres_identity_verified')))

    def test_selective_three_commands_no_env_secret_or_service_discovery(self):
        e, *_ = self.fixture()
        commands = inspect_commands(e)
        self.assertEqual(len(commands), 3)
        self.assertEqual([args[-1] for _, args in commands], [e.network_id, e.pg_id, e.auth_id])
        self.assertNotIn('.Config.Env', repr(commands))
        self.assertNotIn('password', repr(commands).lower())

    def test_wide_wrong_v6_extra_or_mismatched_port_binding_denied(self):
        for field in ('configured_ports', 'live_ports'):
            for value in ('0.0.0.0', '::', '127.0.0.2', '', 'localhost'):
                with self.subTest(field=field, value=value):
                    e, n, p, a = self.fixture()
                    a[field]['9999/tcp'][0]['HostIp'] = value
                    with self.assertRaisesRegex(BindingBlocked, 'loopback_port_binding'): validate(e, n, p, a)
        for change in (lambda r: r['live_ports']['9999/tcp'][0].update(HostPort='59998'),
                       lambda r: r['live_ports'].update({'8888/tcp': [{'HostIp':'127.0.0.1','HostPort':'8888'}]}),
                       lambda r: r['live_ports']['9999/tcp'].append({'HostIp':'127.0.0.1','HostPort':'59999'})):
            e, n, p, a = self.fixture(); change(a)
            with self.assertRaises(BindingBlocked): validate(e, n, p, a)

    def test_wrong_owned_network_member_image_label_or_lifetime_denied(self):
        changes = [lambda n, p, a: n['members'].append('f'*64),
                   lambda n, p, a: n.update(internal=False),
                   lambda n, p, a: a.update(id='f'*64),
                   lambda n, p, a: a.update(image=p['image']),
                   lambda n, p, a: a.update(configured_image='supabase/gotrue:latest'),
                   lambda n, p, a: a['labels'].update({'fmz.source':'f'*40}),
                   lambda n, p, a: a.update(mode='host'),
                   lambda n, p, a: a['network_ids'].append('f'*64),
                   lambda n, p, a: a.update(restarts=1),
                   lambda n, p, a: a.update(restarting=True),
                   lambda n, p, a: p.update(running=False),
                   lambda n, p, a: a.update(unexpected='field')]
        for i, change in enumerate(changes):
            with self.subTest(case=i):
                e, n, p, a = self.fixture(); change(n, p, a)
                with self.assertRaises(BindingBlocked): validate(e, n, p, a)

    def test_new_start_time_changes_fingerprint_no_silent_rebinding(self):
        e, n, p, a = self.fixture()
        before = validate(e, n, p, a)['inspection_sha256']
        a['started'] = '2026-12-10T12:01:00Z'
        self.assertNotEqual(validate(e, n, p, a)['inspection_sha256'], before)

    def test_ambiguous_network_metadata_rejected(self):
        e, n, p, a = self.fixture()
        n['members'] = [e.pg_id, e.pg_id]
        with self.assertRaises(BindingBlocked): validate(e, n, p, a)


if __name__ == '__main__': unittest.main()
